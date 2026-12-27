"""Master authentication, seller onboarding, KYC security, profile phone, and PDF receipt tests."""
from __future__ import annotations

import io
import uuid

from app.models.product import SellerApplication
from app.models.user import User

# Minimal valid 1x1 PNG bytes
_TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0"
    b"\x00\x00\x03\x01\x01\x00\x18\xdd\x8d\xb0\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_registration_ignores_privileged_roles_and_normalizes_email(client):
    for attempted_role in ("admin", "ADMIN", "seller", "SELLER", "owner"):
        email = f"Tamper_{uuid.uuid4().hex[:8]}@Example.COM"
        r = client.post(
            "/api/auth/register",
            json={
                "full_name": "  Tamper Test  ",
                "email": f"  {email}  ",
                "password": "Password123!",
                "confirm_password": "Password123!",
                "role": attempted_role,
            },
        )
        assert r.status_code == 200, r.text
        user = r.json()["user"]
        assert user["role"] == "customer"
        assert user["status"] == "active"
        assert user["is_active"] is True
        assert user["email"] == email.lower()
        assert user["full_name"] == "Tamper Test"


def test_case_insensitive_email_uniqueness_and_confirm_password(client):
    email = f"Unique_{uuid.uuid4().hex[:8]}@Example.com"
    r1 = client.post(
        "/api/auth/register",
        json={
            "full_name": "First User",
            "email": email,
            "password": "Password123!",
            "confirm_password": "Password123!",
        },
    )
    assert r1.status_code == 200

    # Same email different case -> 409 Conflict
    r2 = client.post(
        "/api/auth/register",
        json={
            "full_name": "Second User",
            "email": email.lower(),
            "password": "Password123!",
            "confirm_password": "Password123!",
        },
    )
    assert r2.status_code == 409

    # Mismatched confirm_password -> 422
    r3 = client.post(
        "/api/auth/register",
        json={
            "full_name": "Third User",
            "email": f"third_{uuid.uuid4().hex[:8]}@example.com",
            "password": "Password123!",
            "confirm_password": "DifferentPassword!",
        },
    )
    assert r3.status_code == 422


def test_new_seller_onboarding_kyc_privacy_and_approval_lifecycle(
    client, db, admin_token, customer_token, category
):
    applicant_email = f"onboard_{uuid.uuid4().hex[:8]}@example.com"

    # 1. Unauthenticated new applicant submits credentials + store + private KYC PNG
    r = client.post(
        "/api/seller-applications/onboard",
        data={
            "full_name": "Riya Sharma",
            "email": applicant_email.upper(),
            "password": "Password123!",
            "confirm_password": "Password123!",
            "store_name": "Riya Artisans",
            "business_name": "Riya Artisans LLP",
            "contact_email": applicant_email,
            "contact_phone": "+91 98765 00001",
            "address": "42 Craft Street, Jaipur, RJ 302001",
            "tax_identifier": "ABCDE1234F",
        },
        files={"document": ("kyc.png", io.BytesIO(_TINY_PNG), "image/png")},
    )
    assert r.status_code == 201, r.text
    payload = r.json()
    app_data = payload["application"]
    applicant_token = payload["access_token"]
    app_id = app_data["id"]

    # Role remains customer until admin approval; KYC stored privately
    assert payload["user"]["role"] == "customer"
    assert payload["user"]["seller_application_status"] == "pending"
    assert app_data["status"] == "pending"
    assert app_data["has_document"] is True
    assert app_data["document_url"].startswith("kyc:")
    assert app_data["tax_identifier_masked"] != "ABCDE1234F"
    assert "****" in app_data["tax_identifier_masked"]

    # 2. Duplicate onboarding email rejected (case-insensitive)
    dup = client.post(
        "/api/seller-applications/onboard",
        data={
            "full_name": "Dup User",
            "email": applicant_email.lower(),
            "password": "Password123!",
            "confirm_password": "Password123!",
            "store_name": "Dup Store",
            "contact_email": applicant_email.lower(),
        },
    )
    assert dup.status_code == 409

    # 3. Private KYC file is NOT publicly served under /uploads
    raw_name = app_data["document_url"].replace("kyc:", "")
    assert client.get(f"/uploads/{raw_name}").status_code == 404
    assert client.get(f"/uploads/kyc/{raw_name}").status_code == 404

    # 4. KYC endpoint authorization: unauth=401, other customer=403, owner=200, admin=200
    assert client.get(f"/api/seller-applications/{app_id}/document").status_code == 401
    assert (
        client.get(f"/api/seller-applications/{app_id}/document", headers=_auth(customer_token)).status_code
        == 403
    )
    owner_doc = client.get(
        f"/api/seller-applications/{app_id}/document", headers=_auth(applicant_token)
    )
    assert owner_doc.status_code == 200
    assert owner_doc.headers["content-type"] == "image/png"
    assert "no-store" in owner_doc.headers.get("cache-control", "")
    assert owner_doc.headers.get("x-content-type-options") == "nosniff"

    admin_doc = client.get(
        f"/api/admin/seller-applications/{app_id}/document", headers=_auth(admin_token)
    )
    assert admin_doc.status_code == 200

    # 5. Pending seller login exposes pending status & denies all seller/admin APIs
    login_r = client.post(
        "/api/auth/login",
        json={"email": applicant_email, "password": "Password123!"},
    )
    assert login_r.status_code == 200
    assert login_r.json()["user"]["role"] == "customer"
    assert login_r.json()["user"]["seller_application_status"] == "pending"

    assert client.get("/api/seller/orders", headers=_auth(applicant_token)).status_code == 403
    assert client.get("/api/seller/analytics", headers=_auth(applicant_token)).status_code == 403
    assert client.get("/api/seller/pickup-addresses", headers=_auth(applicant_token)).status_code == 403
    assert (
        client.post(
            "/api/products",
            json={
                "name": "Blocked Draft",
                "description": "Pending sellers cannot publish products",
                "price": "199.00",
                "stock": 5,
                "category_id": category["id"],
            },
            headers=_auth(applicant_token),
        ).status_code
        == 403
    )
    assert client.get("/api/admin/seller-applications", headers=_auth(applicant_token)).status_code == 403

    # 6. Admin rejects first -> seller stays denied, rejection reason visible
    rej = client.post(
        f"/api/admin/seller-applications/{app_id}/review",
        json={"action": "reject", "admin_reason": "Please re-upload a clearer document"},
        headers=_auth(admin_token),
    )
    assert rej.status_code == 200
    assert rej.json()["status"] == "rejected"

    login_rej = client.post(
        "/api/auth/login",
        json={"email": applicant_email, "password": "Password123!"},
    )
    assert login_rej.json()["user"]["seller_application_status"] == "rejected"
    assert login_rej.json()["user"]["seller_application_reason"] == "Please re-upload a clearer document"
    assert client.get("/api/seller/orders", headers=_auth(applicant_token)).status_code == 403

    # 7. Existing user reapplies without creating duplicate User row
    user_count_before = db.query(User).filter(User.email == applicant_email).count()
    assert user_count_before == 1
    reapply = client.post(
        "/api/seller-applications",
        json={
            "store_name": "Riya Artisans Official",
            "business_name": "Riya Artisans LLP",
            "contact_email": applicant_email,
            "contact_phone": "+91 98765 00001",
            "address": "42 Craft Street, Jaipur, RJ 302001",
        },
        headers=_auth(applicant_token),
    )
    assert reapply.status_code == 201
    assert reapply.json()["status"] == "pending"
    assert db.query(User).filter(User.email == applicant_email).count() == 1

    # 8. Admin cannot be bypassed by customer or seller
    assert (
        client.post(
            f"/api/admin/seller-applications/{app_id}/review",
            json={"action": "approve"},
            headers=_auth(customer_token),
        ).status_code
        == 403
    )

    # 9. Admin approves -> next login grants seller role and unlocks seller APIs
    appr = client.post(
        f"/api/admin/seller-applications/{app_id}/review",
        json={"action": "approve", "admin_reason": "KYC verified manually"},
        headers=_auth(admin_token),
    )
    assert appr.status_code == 200
    assert appr.json()["status"] == "approved"

    login_appr = client.post(
        "/api/auth/login",
        json={"email": applicant_email, "password": "Password123!"},
    )
    assert login_appr.status_code == 200
    assert login_appr.json()["user"]["role"] == "seller"
    assert login_appr.json()["user"]["seller_application_status"] == "approved"
    seller_token = login_appr.json()["access_token"]
    assert client.get("/api/seller/orders", headers=_auth(seller_token)).status_code == 200
    assert client.get("/api/seller/pickup-addresses", headers=_auth(seller_token)).status_code == 200
    # Approved seller STILL cannot access admin control center APIs
    assert client.get("/api/admin/seller-applications", headers=_auth(seller_token)).status_code == 403


def test_existing_customer_seller_application_no_duplicate(client, db, customer_token):
    me = client.get("/api/users/profile", headers=_auth(customer_token)).json()
    email = me["email"]
    r = client.post(
        "/api/seller-applications",
        json={
            "store_name": "Customer Shop",
            "contact_email": email,
        },
        headers=_auth(customer_token),
    )
    assert r.status_code == 201
    assert db.query(User).filter(User.email == email).count() == 1
    assert db.query(SellerApplication).filter(SellerApplication.user_id == me["id"]).count() == 1


def test_profile_phone_crud_for_all_three_roles(client, customer_token, seller_token, admin_token, product):
    for label, token, phone in (
        ("customer", customer_token, "+91 98765 43210"),
        ("seller", seller_token, "+1 (415) 555-0199"),
        ("admin", admin_token, "+44 20 7946 0958"),
    ):
        upd = client.put(
            "/api/users/profile",
            json={"phone": phone},
            headers=_auth(token),
        )
        assert upd.status_code == 200, f"{label}: {upd.text}"
        assert upd.json()["phone"] == phone

        fetched = client.get("/api/users/profile", headers=_auth(token))
        assert fetched.status_code == 200
        assert fetched.json()["phone"] == phone

    # Invalid phone rejected
    bad = client.put(
        "/api/users/profile",
        json={"phone": "abc12"},
        headers=_auth(customer_token),
    )
    assert bad.status_code == 422

    # Private phone must NOT leak in public product API
    pub_prod = client.get(f"/api/products/{product['id']}").json()
    assert "+1 (415) 555-0199" not in str(pub_prod)


def test_genuine_binary_pdf_receipt_and_authorization(client, customer_token, seller_token, admin_token, product):
    # Add item to cart and place an order
    add_r = client.post(
        "/api/cart/add",
        json={"product_id": product["id"], "quantity": 2},
        headers=_auth(customer_token),
    )
    assert add_r.status_code in (200, 201), add_r.text

    dest = {
        "recipient_name": "PDF Buyer",
        "line1": "10 Market Road",
        "city": "Bengaluru",
        "state": "Karnataka",
        "postal_code": "560001",
        "country": "India",
        "shipping_method": "standard",
    }
    q = client.post("/api/orders/quote", json=dest, headers=_auth(customer_token))
    assert q.status_code == 200, q.text
    quote = q.json()

    order_r = client.post(
        "/api/orders/create",
        json={
            **dest,
            "payment_method": "cod",
            "expected_total": float(quote["total_amount"]),
            "quote_id": quote["quote_id"],
        },
        headers=_auth(customer_token),
    )
    assert order_r.status_code == 201, order_r.text
    order_id = order_r.json()["id"]

    # Unauthenticated denied
    assert client.get(f"/api/orders/{order_id}/invoice.pdf").status_code == 401

    # Another customer denied (IDOR-safe 404)
    other_r = client.post(
        "/api/auth/register",
        json={
            "full_name": "Other Buyer",
            "email": f"other_{uuid.uuid4().hex[:8]}@example.com",
            "password": "Password123!",
        },
    )
    other_token = other_r.json()["access_token"]
    assert client.get(f"/api/orders/{order_id}/invoice.pdf", headers=_auth(other_token)).status_code == 404

    # Owner receives genuine binary PDF
    pdf_r = client.get(f"/api/orders/{order_id}/invoice.pdf", headers=_auth(customer_token))
    assert pdf_r.status_code == 200
    assert pdf_r.headers["content-type"] == "application/pdf"
    assert "attachment" in pdf_r.headers.get("content-disposition", "")
    assert ".pdf" in pdf_r.headers.get("content-disposition", "")
    assert pdf_r.content.startswith(b"%PDF-")
    assert len(pdf_r.content) > 1000

    # Seller & Admin also receive valid PDFs
    seller_pdf = client.get(f"/api/orders/{order_id}/invoice.pdf", headers=_auth(seller_token))
    assert seller_pdf.status_code == 200
    assert seller_pdf.content.startswith(b"%PDF-")

    admin_pdf = client.get(f"/api/orders/{order_id}/invoice.pdf", headers=_auth(admin_token))
    assert admin_pdf.status_code == 200
    assert admin_pdf.content.startswith(b"%PDF-")
