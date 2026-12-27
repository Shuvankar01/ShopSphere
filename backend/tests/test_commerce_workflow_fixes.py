"""Tests for consolidated commerce workflow fixes:
- Optional product cover image URL (None / blank / whitespace -> None)
- Order receipt authorization, seller scoping, XSS escaping, demo wording
- Seller pickup/dispatch address CRUD, default policy, ownership & soft-delete
- Seller order fulfilment pickup-address snapshot integration
"""
import json
from decimal import Decimal

from app.models.order import Order, OrderItem
from app.models.product import Category, Product
from app.models.user import User


def _auth_headers(client, email: str, password: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _register_user(client, email: str, full_name: str, role: str = "customer", password: str = "StrongPass123!"):
    from tests.conftest import promote_user_for_client

    res = client.post(
        "/api/auth/register",
        json={"email": email, "password": password, "full_name": full_name},
    )
    assert res.status_code == 200, res.text
    if role != "customer":
        promote_user_for_client(email, role)
    return res.json()["access_token"], res.json()["user"]["id"]


def test_product_creation_allows_missing_empty_and_whitespace_image_url(client, db):
    cat = Category(name="Workflow Cat", slug="workflow-cat", is_active=True)
    db.add(cat)
    db.commit()

    seller_token, _ = _register_user(client, "img_opt_seller@example.com", "Opt Seller", role="seller")
    headers = {"Authorization": f"Bearer {seller_token}"}

    for idx, img_val in enumerate([None, "", "   \t  "]):
        payload = {
            "name": f"Imageless Item {idx}",
            "description": "Valid product description with optional cover image omitted.",
            "price": "499.00",
            "stock": 5,
            "category_id": cat.id,
        }
        if img_val is not None:
            payload["image_url"] = img_val
        res = client.post("/api/products", json=payload, headers=headers)
        assert res.status_code == 201, res.text
        assert res.json()["image_url"] is None

    # Supplying a valid image URL continues to work
    res_with_img = client.post(
        "/api/products",
        json={
            "name": "Image Backed Item",
            "description": "Valid product description with a cover image provided.",
            "price": "799.00",
            "stock": 5,
            "category_id": cat.id,
            "image_url": "/images/products/fashion/shirt-oxford.svg",
        },
        headers=headers,
    )
    assert res_with_img.status_code == 201, res_with_img.text
    assert res_with_img.json()["image_url"] == "/images/products/fashion/shirt-oxford.svg"


def test_seller_pickup_addresses_crud_ownership_and_default_promotion(client):
    cust_token, _ = _register_user(client, "pickup_cust@example.com", "Cust User", role="customer")
    seller_a_token, _ = _register_user(client, "pickup_sa@example.com", "Seller A", role="seller")
    seller_b_token, _ = _register_user(client, "pickup_sb@example.com", "Seller B", role="seller")

    h_cust = {"Authorization": f"Bearer {cust_token}"}
    h_a = {"Authorization": f"Bearer {seller_a_token}"}
    h_b = {"Authorization": f"Bearer {seller_b_token}"}

    # Customers cannot access seller pickup addresses
    assert client.get("/api/seller/pickup-addresses", headers=h_cust).status_code == 403

    # First address automatically becomes default
    r1 = client.post(
        "/api/seller/pickup-addresses",
        json={
            "label": "Main Warehouse",
            "contact_name": "Seller A Logistics",
            "phone": "9876543210",
            "line1": "12 Industrial Estate",
            "city": "Bengaluru",
            "state": "Karnataka",
            "postal_code": "560001",
            "country": "India",
        },
        headers=h_a,
    )
    assert r1.status_code == 201, r1.text
    a1 = r1.json()
    assert a1["is_default"] is True

    # Second address
    r2 = client.post(
        "/api/seller/pickup-addresses",
        json={
            "label": "City Store",
            "contact_name": "Seller A Retail",
            "phone": "9876500000",
            "line1": "44 MG Road",
            "city": "Bengaluru",
            "state": "Karnataka",
            "postal_code": "560002",
            "country": "India",
            "is_default": False,
        },
        headers=h_a,
    )
    assert r2.status_code == 201, r2.text
    a2 = r2.json()
    assert a2["is_default"] is False

    # Seller B cannot see, update, set-default, or delete Seller A's pickup address
    assert client.get("/api/seller/pickup-addresses", headers=h_b).json() == []
    assert (
        client.put(
            f"/api/seller/pickup-addresses/{a1['id']}",
            json={"label": "Hijacked"},
            headers=h_b,
        ).status_code
        == 404
    )
    assert (
        client.put(f"/api/seller/pickup-addresses/{a1['id']}/default", headers=h_b).status_code
        == 404
    )
    assert client.delete(f"/api/seller/pickup-addresses/{a1['id']}", headers=h_b).status_code == 404

    # Deleting default promotes a2 to default
    assert client.delete(f"/api/seller/pickup-addresses/{a1['id']}", headers=h_a).status_code == 204
    remaining = client.get("/api/seller/pickup-addresses", headers=h_a).json()
    assert len(remaining) == 1
    assert remaining[0]["id"] == a2["id"]
    assert remaining[0]["is_default"] is True


def test_receipt_authorization_seller_scoping_and_xss_escaping(client, db):
    cat = Category(name="Receipt Cat", slug="receipt-cat", is_active=True)
    db.add(cat)
    db.commit()

    buyer_token, buyer_id = _register_user(client, "rcpt_buyer@example.com", "Buyer One", role="customer")
    other_token, _ = _register_user(client, "rcpt_other@example.com", "Buyer Two", role="customer")
    seller_a_token, seller_a_id = _register_user(client, "rcpt_sa@example.com", "Seller A", role="seller")
    seller_b_token, seller_b_id = _register_user(client, "rcpt_sb@example.com", "Seller B", role="seller")

    p_a = Product(
        name="Widget <script>alert(1)</script>",
        description="Test product A description.",
        price=Decimal("500.00"),
        stock=10,
        category_id=cat.id,
        seller_id=seller_a_id,
        is_active=True,
    )
    p_b = Product(
        name="Secret Seller B Item",
        description="Test product B description.",
        price=Decimal("300.00"),
        stock=10,
        category_id=cat.id,
        seller_id=seller_b_id,
        is_active=True,
    )
    db.add_all([p_a, p_b])
    db.flush()

    order = Order(
        user_id=buyer_id,
        subtotal=Decimal("800.00"),
        discount_amount=Decimal("0.00"),
        tax_amount=Decimal("80.00"),
        shipping_cost=Decimal("39.00"),
        total_amount=Decimal("919.00"),
        order_status="confirmed",
        payment_status="paid",
        payment_method="card",
        shipping_address="10 Buyer Lane, Mumbai, 400001, India",
    )
    db.add(order)
    db.flush()
    db.add_all([
        OrderItem(order_id=order.id, product_id=p_a.id, product_name=p_a.name, quantity=1, price=Decimal("500.00")),
        OrderItem(order_id=order.id, product_id=p_b.id, product_name=p_b.name, quantity=1, price=Decimal("300.00")),
    ])
    db.commit()

    # Buyer sees full order receipt with escaped HTML
    rb = client.get(f"/api/orders/{order.id}/invoice.html", headers={"Authorization": f"Bearer {buyer_token}"})
    assert rb.status_code == 200
    assert "<script>alert(1)</script>" not in rb.text
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in rb.text
    assert "Secret Seller B Item" in rb.text
    assert "DEMO / SIMULATED" in rb.text

    # Unrelated customer is blocked (404 IDOR-safe)
    assert (
        client.get(f"/api/orders/{order.id}/invoice.html", headers={"Authorization": f"Bearer {other_token}"}).status_code
        == 404
    )

    # Seller A sees ONLY Seller A's line item, never Seller B's
    rsa = client.get(f"/api/orders/{order.id}/invoice.html", headers={"Authorization": f"Bearer {seller_a_token}"})
    assert rsa.status_code == 200
    assert "Widget" in rsa.text
    assert "Secret Seller B Item" not in rsa.text

    # Seller B sees ONLY Seller B's line item
    rsb = client.get(f"/api/orders/{order.id}/invoice.html", headers={"Authorization": f"Bearer {seller_b_token}"})
    assert rsb.status_code == 200
    assert "Secret Seller B Item" in rsb.text
    assert "Widget" not in rsb.text


def test_seller_fulfilment_snapshots_owned_pickup_address_and_rejects_foreign(client, db):
    cat = Category(name="Fulfil Cat", slug="fulfil-cat", is_active=True)
    db.add(cat)
    db.commit()

    buyer_token, buyer_id = _register_user(client, "ful_buyer@example.com", "Buyer F", role="customer")
    sa_token, sa_id = _register_user(client, "ful_sa@example.com", "Seller Ful A", role="seller")
    sb_token, _ = _register_user(client, "ful_sb@example.com", "Seller Ful B", role="seller")
    h_a = {"Authorization": f"Bearer {sa_token}"}
    h_b = {"Authorization": f"Bearer {sb_token}"}

    pa_default = client.post(
        "/api/seller/pickup-addresses",
        json={
            "label": "Default Dock",
            "contact_name": "Dock A",
            "phone": "9000000001",
            "line1": "1 Dock Road",
            "city": "Pune",
            "postal_code": "411001",
            "country": "India",
        },
        headers=h_a,
    ).json()
    pb_foreign = client.post(
        "/api/seller/pickup-addresses",
        json={
            "label": "Foreign Dock",
            "contact_name": "Dock B",
            "phone": "9000000002",
            "line1": "9 Other Road",
            "city": "Delhi",
            "postal_code": "110001",
            "country": "India",
        },
        headers=h_b,
    ).json()

    prod = Product(
        name="Fulfilment Lamp",
        description="Lamp for pickup snapshot test.",
        price=Decimal("1000.00"),
        stock=10,
        category_id=cat.id,
        seller_id=sa_id,
        is_active=True,
    )
    db.add(prod)
    db.flush()

    order = Order(
        user_id=buyer_id,
        subtotal=Decimal("1000.00"),
        discount_amount=Decimal("0.00"),
        tax_amount=Decimal("100.00"),
        shipping_cost=Decimal("39.00"),
        total_amount=Decimal("1139.00"),
        order_status="confirmed",
        payment_status="paid",
        payment_method="card",
        shipping_address="Buyer Home 99, Chennai, 600001, India",
    )
    db.add(order)
    db.flush()
    db.add(OrderItem(order_id=order.id, product_id=prod.id, product_name=prod.name, quantity=1, price=Decimal("1000.00")))
    db.commit()

    # Reject Seller B's pickup address
    bad = client.put(
        f"/api/seller/orders/{order.id}/status",
        json={"status": "processing", "pickup_address_id": pb_foreign["id"]},
        headers=h_a,
    )
    assert bad.status_code == 404

    # Omitting pickup_address_id snapshots Seller A's default pickup location
    ok = client.put(
        f"/api/seller/orders/{order.id}/status",
        json={"status": "processing"},
        headers=h_a,
    )
    assert ok.status_code == 200, ok.text
    body = ok.json()
    assert body["pickup_address_id"] == pa_default["id"]
    snap = json.loads(body["pickup_address_snapshot"])
    assert snap["label"] == "Default Dock"
    assert snap["city"] == "Pune"
    # Buyer delivery address remains completely untouched
    assert body["shipping_address"] == "Buyer Home 99, Chennai, 600001, India"

    # Soft-deleting the pickup address preserves the historical snapshot
    assert client.delete(f"/api/seller/pickup-addresses/{pa_default['id']}", headers=h_a).status_code == 204
    reloaded = client.get(f"/api/seller/orders/{order.id}", headers=h_a).json()
    assert json.loads(reloaded["pickup_address_snapshot"])["line1"] == "1 Dock Road"
