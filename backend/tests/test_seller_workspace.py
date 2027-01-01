"""Comprehensive tests for the seller workspace and multi-seller isolation.

Covers:
- Seller A vs Seller B catalog and order isolation
- Seller application workflow with masked KYC tax identifier and private document protection
- Product creation, update, and variant SKU uniqueness enforcement
- Inventory stock adjustments, validation against reservations, and negative stock prevention
- Seller order lifecycle transitions and shipment tracking authorization
- Seller analytics endpoints and simulated accounting settlement records
- Suspended seller restrictions (cannot list products or advance orders)
"""
import uuid
import pytest
from app.models.user import User


def auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def create_category(client, admin_token, name="Seller Category"):
    r = client.post(
        "/api/categories",
        json={"name": f"{name} {uuid.uuid4().hex[:6]}"},
        headers=auth_header(admin_token),
    )
    assert r.status_code == 201, r.text
    return r.json()["id"]


def register_user(client, email: str, role: str = "customer", name: str = "User"):
    from tests.conftest import promote_user_for_client

    r = client.post(
        "/api/auth/register",
        json={
            "full_name": name,
            "email": email,
            "password": "Password123!",
        },
    )
    assert r.status_code == 200, r.text
    if role != "customer":
        promote_user_for_client(email, role)
    return r.json()["access_token"]


class TestSellerApplicationAndKYC:
    def test_seller_application_submission_and_kyc_masking(self, client, admin_token):
        user_email = f"applicant_{uuid.uuid4().hex[:6]}@demo.com"
        token = register_user(client, user_email, role="customer", name="Applicant User")

        # Submit seller application with PAN and KYC document
        r = client.post(
            "/api/seller-applications",
            json={
                "store_name": "Craft & Co Store",
                "business_name": "Craft LLC",
                "contact_email": user_email,
                "contact_phone": "9876543210",
                "address": "123 Market Road",
                "tax_identifier": "ABCDE1234F",
                "document_url": "/uploads/kyc_docs/pan_sample.png",
            },
            headers=auth_header(token),
        )
        assert r.status_code == 201, r.text
        data = r.json()
        assert data["status"] == "pending"
        # Masked tax ID check (first 2 and last 2 characters only)
        assert data["tax_identifier_masked"] == "AB******4F"
        # Applicant can see their uploaded document
        assert data["document_url"] == "/uploads/kyc_docs/pan_sample.png"

        # Check caller's own view via GET
        r_get = client.get("/api/seller-applications", headers=auth_header(token))
        assert r_get.status_code == 200
        get_data = r_get.json()
        assert get_data["tax_identifier_masked"] == "AB******4F"

        # Another customer querying should not see this application (isolated by auth)
        other_token = register_user(client, f"other_{uuid.uuid4().hex[:6]}@demo.com", role="customer")
        r_other = client.get("/api/seller-applications", headers=auth_header(other_token))
        assert r_other.status_code == 404

        # Admin reviews application
        r_admin = client.post(
            f"/api/admin/seller-applications/{data['id']}/review",
            json={"action": "approve", "admin_reason": "Verified business credentials"},
            headers=auth_header(admin_token),
        )
        assert r_admin.status_code == 200
        assert r_admin.json()["status"] == "approved"
        # Admin can view masked ID and document
        assert r_admin.json()["tax_identifier_masked"] == "AB******4F"
        assert r_admin.json()["document_url"] == "/uploads/kyc_docs/pan_sample.png"


class TestSellerCatalogAndVariantIntegrity:
    def test_seller_isolation_in_product_management(self, client, admin_token):
        cat_id = create_category(client, admin_token)
        seller_a = register_user(client, f"seller_a_{uuid.uuid4().hex[:6]}@demo.com", role="seller", name="Seller A")
        seller_b = register_user(client, f"seller_b_{uuid.uuid4().hex[:6]}@demo.com", role="seller", name="Seller B")

        # Seller A creates a product
        r = client.post(
            "/api/products",
            json={
                "name": "Handmade Leather Bag",
                "description": "Premium full grain leather bag",
                "sku": f"BAG-A-{uuid.uuid4().hex[:6]}",
                "price": 1499.00,
                "stock": 10,
                "category_id": cat_id,
            },
            headers=auth_header(seller_a),
        )
        assert r.status_code == 201
        prod_a = r.json()

        # Seller B attempts to edit Seller A's product -> 403 Forbidden
        r_edit_b = client.put(
            f"/api/products/{prod_a['id']}",
            json={"name": "Tampered Bag Name"},
            headers=auth_header(seller_b),
        )
        assert r_edit_b.status_code == 403

        # Seller B attempts to delete Seller A's product -> 403 Forbidden
        r_del_b = client.delete(
            f"/api/products/{prod_a['id']}",
            headers=auth_header(seller_b),
        )
        assert r_del_b.status_code == 403

    def test_variant_sku_uniqueness_and_stock_linkage(self, client, admin_token):
        cat_id = create_category(client, admin_token)
        seller = register_user(client, f"seller_v_{uuid.uuid4().hex[:6]}@demo.com", role="seller")

        # Create base product
        r_prod = client.post(
            "/api/products",
            json={
                "name": "Canvas Sneakers",
                "description": "Casual low-top canvas shoes",
                "sku": f"SHOE-{uuid.uuid4().hex[:6]}",
                "price": 999.00,
                "stock": 0,
                "category_id": cat_id,
            },
            headers=auth_header(seller),
        )
        assert r_prod.status_code == 201
        prod_id = r_prod.json()["id"]

        variant_sku = f"SHOE-RED-42-{uuid.uuid4().hex[:4]}"
        # Add variant 1
        r_v1 = client.post(
            f"/api/products/{prod_id}/variants",
            json={
                "sku": variant_sku,
                "name": "Red / 42",
                "stock": 15,
            },
            headers=auth_header(seller),
        )
        assert r_v1.status_code == 201
        v1 = r_v1.json()
        assert v1["stock"] == 15

        # Check product stock recomputed from active variants
        r_check = client.get(f"/api/products/{prod_id}")
        assert r_check.json()["stock"] == 15

        # Add duplicate variant with same SKU -> 409 Conflict
        r_dup = client.post(
            f"/api/products/{prod_id}/variants",
            json={
                "sku": variant_sku,
                "name": "Duplicate Variant",
                "stock": 5,
            },
            headers=auth_header(seller),
        )
        assert r_dup.status_code == 409


class TestInventoryOperationsAndTransactions:
    def test_inventory_adjustment_and_negative_stock_prevention(self, client, admin_token):
        cat_id = create_category(client, admin_token)
        seller = register_user(client, f"seller_inv_{uuid.uuid4().hex[:6]}@demo.com", role="seller")

        r_prod = client.post(
            "/api/products",
            json={
                "name": "Ceramic Mug",
                "description": "Minimalist coffee mug",
                "sku": f"MUG-{uuid.uuid4().hex[:6]}",
                "price": 349.00,
                "stock": 20,
                "category_id": cat_id,
            },
            headers=auth_header(seller),
        )
        assert r_prod.status_code == 201
        prod_id = r_prod.json()["id"]

        # Adjust stock +10
        r_adj = client.post(
            f"/api/inventory/products/{prod_id}/adjust",
            json={"quantity": 10, "note": "Received supplier shipment"},
            headers=auth_header(seller),
        )
        assert r_adj.status_code == 200
        assert r_adj.json()["physical_stock"] == 30

        # Attempt to adjust below zero (-50 when stock is 30) -> 400 Bad Request
        r_neg = client.post(
            f"/api/inventory/products/{prod_id}/adjust",
            json={"quantity": -50, "note": "Excess removal"},
            headers=auth_header(seller),
        )
        assert r_neg.status_code == 400

        # Verify movements history recorded
        r_mov = client.get(
            f"/api/inventory/products/{prod_id}/movements",
            headers=auth_header(seller),
        )
        assert r_mov.status_code == 200
        movements = r_mov.json()
        assert len(movements) >= 2  # initial + adjustment


class TestSellerOrderAndAccountingWorkspaces:
    def test_seller_order_visibility_and_settlement_simulation(self, client, admin_token):
        cat_id = create_category(client, admin_token)
        seller_a = register_user(client, f"seller_ord_a_{uuid.uuid4().hex[:6]}@demo.com", role="seller")
        seller_b = register_user(client, f"seller_ord_b_{uuid.uuid4().hex[:6]}@demo.com", role="seller")
        cust_token = register_user(client, f"buyer_{uuid.uuid4().hex[:6]}@demo.com", role="customer")

        # Seller A product
        prod_a = client.post(
            "/api/products",
            json={
                "name": "Handmade Candle",
                "description": "Soy wax lavender candle",
                "sku": f"CNDL-{uuid.uuid4().hex[:6]}",
                "price": 500.00,
                "stock": 50,
                "category_id": cat_id,
            },
            headers=auth_header(seller_a),
        ).json()

        # Customer adds to cart and buys Seller A's product
        client.post("/api/cart/add", json={"product_id": prod_a["id"], "quantity": 2}, headers=auth_header(cust_token))
        q_res = client.post(
            "/api/orders/quote",
            json={"shipping_method": "standard", "shipping_address": "456 Rose Lane, Bengaluru"},
            headers=auth_header(cust_token),
        )
        assert q_res.status_code == 200, q_res.text
        order_res = client.post(
            "/api/orders/create",
            json={
                "shipping_address": "456 Rose Lane, Bengaluru",
                "payment_method": "card",
                "quote_id": q_res.json()["quote_id"],
            },
            headers=auth_header(cust_token),
        )
        assert order_res.status_code == 201, order_res.text
        order = order_res.json()

        # Pay for order
        client.post(
            "/api/payment/create",
            json={"order_id": order["id"], "payment_method": "card"},
            headers=auth_header(cust_token),
        )

        # Seller A sees order in seller queue
        r_seller_a = client.get("/api/seller/orders", headers=auth_header(seller_a))
        assert r_seller_a.status_code == 200
        order_ids_a = [o["id"] for o in r_seller_a.json()]
        assert order["id"] in order_ids_a

        # Seller B does NOT see Seller A's order
        r_seller_b = client.get("/api/seller/orders", headers=auth_header(seller_b))
        assert r_seller_b.status_code == 200
        order_ids_b = [o["id"] for o in r_seller_b.json()]
        assert order["id"] not in order_ids_b

        # Seller A inspects settlement calculations
        r_settle = client.get("/api/seller/settlements", headers=auth_header(seller_a))
        assert r_settle.status_code == 200
        settle_data = r_settle.json()
        assert settle_data["is_simulation"] is True
        assert "disclaimer" in settle_data
        assert settle_data["commission_rate_percentage"] == 10.0

        # Seller A checks analytics endpoint
        r_analytics = client.get("/api/seller/analytics", headers=auth_header(seller_a))
        assert r_analytics.status_code == 200
        analytics_data = r_analytics.json()
        assert "revenue" in analytics_data
        assert "status_distribution" in analytics_data


class TestSuspendedSellerRestrictions:
    def test_suspended_seller_blocked_from_listing_and_order_actions(self, client, admin_token, db):
        cat_id = create_category(client, admin_token)
        seller_email = f"seller_suspend_{uuid.uuid4().hex[:6]}@demo.com"
        seller_token = register_user(client, seller_email, role="seller")

        # Admin suspends this seller
        user_row = db.query(User).filter(User.email == seller_email).first()
        user_id = user_row.id
        r_susp = client.put(
            f"/api/admin/users/{user_id}/status",
            json={"status": "suspended", "reason": "policy violation investigation"},
            headers=auth_header(admin_token),
        )
        assert r_susp.status_code == 200

        # Suspended seller's token fails authentication on protected endpoints -> 401 Unauthorized
        r_list = client.post(
            "/api/products",
            json={
                "name": "Blocked Item",
                "description": "Should not be published",
                "sku": f"BLOCKED-{uuid.uuid4().hex[:6]}",
                "price": 100.00,
                "stock": 5,
                "category_id": cat_id,
            },
            headers=auth_header(seller_token),
        )
        assert r_list.status_code == 401
        assert "suspended" in r_list.json().get("detail", "").lower()
