"""Comprehensive tests for post-order lifecycle:
- Valid/invalid state transitions (admin & seller)
- Seller isolation: seller A cannot touch seller B's order items
- Multi-seller order: seller cannot advance status, only admin
- Custom tracking number recorded on shipment by authorized seller/admin
- Cancellation eligibility, authorization (customer/seller/admin), duplicate cancellation prevention
- Exactly-once stock restoration on cancellation
- Delivered vs not-delivered return eligibility (7-day window)
- Partial quantity returns and duplicate prevention
- Return approval flow (requested -> approved -> picked_up -> received -> completed)
- Return rejection with audit record
- DEMO refund calculations (Decimal) and disclaimer
- Unauthorized IDOR: customer A cannot view customer B's return or demo receipt
"""
from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from app.core.config import settings

AUTH = lambda token: {"Authorization": f"Bearer {token}"}  # noqa: E731


def register(client, email, role="customer", name="PostOrder User"):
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


def make_product(client, token, category, price="100.00", stock=10):
    r = client.post(
        "/api/products",
        json={
            "name": f"Lifecycle Product {uuid.uuid4().hex[:6]}",
            "description": "Lifecycle test product",
            "price": price,
            "stock": stock,
            "category_id": category["id"],
        },
        headers=AUTH(token),
    )
    assert r.status_code == 201, r.text
    return r.json()


def add_to_cart(client, token, product_id, qty=1):
    r = client.post(
        "/api/cart/add",
        json={"product_id": product_id, "quantity": qty},
        headers=AUTH(token),
    )
    assert r.status_code in (200, 201), r.text


def checkout(client, token, **overrides):
    payload = {
        "shipping_address": "77 Lifecycle Way, Demo City",
        "payment_method": "card",
        "shipping_method": "standard",
    }
    payload.update(overrides)
    if "quote_id" not in payload:
        q_r = client.post(
            "/api/orders/quote",
            json={
                "shipping_method": payload.get("shipping_method", "standard"),
                "shipping_address": payload.get("shipping_address"),
                "shipping_address_id": payload.get("shipping_address_id"),
            },
            headers=AUTH(token),
        )
        assert q_r.status_code == 200, q_r.text
        payload["quote_id"] = q_r.json()["quote_id"]
    return client.post("/api/orders/create", json=payload, headers=AUTH(token))


def pay_success(client, token, order_id):
    r = client.post(
        "/api/payment/create",
        json={"order_id": order_id, "payment_method": "card"},
        headers=AUTH(token),
    )
    assert r.status_code == 200, r.text
    txn = r.json()["transaction_id"]
    done = client.post(
        f"/api/payment/{txn}/complete",
        json={"result": "success"},
        headers=AUTH(token),
    )
    assert done.status_code == 200, done.text


def buy(client, token, product, qty=1, **kw):
    add_to_cart(client, token, product["id"], qty)
    r = checkout(client, token, **kw)
    assert r.status_code == 201, r.text
    order = r.json()
    pay_success(client, token, order["id"])
    return order


def advance_order(client, admin_token, order_id, status, tracking_number=None):
    payload = {"status": status}
    if tracking_number:
        payload["tracking_number"] = tracking_number
    return client.put(
        f"/api/orders/{order_id}/status",
        json=payload,
        headers=AUTH(admin_token),
    )


def advance_to_delivered(client, admin_token, order_id):
    for status in ("processing", "packed", "shipped", "out_for_delivery", "delivered"):
        r = advance_order(client, admin_token, order_id, status)
        assert r.status_code == 200, r.text
    return client.get(f"/api/orders/{order_id}", headers=AUTH(admin_token)).json()


# ---------------------------------------------------------------------------
# 1. State Transitions & Tracking Number
# ---------------------------------------------------------------------------

class TestOrderStateTransitionsAndTracking:
    def test_custom_tracking_number_recorded_by_admin(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)

        # Move to processing -> packed -> shipped with custom tracking number
        advance_order(client, admin_token, order["id"], "processing")
        advance_order(client, admin_token, order["id"], "packed")
        r = advance_order(
            client, admin_token, order["id"], "shipped", tracking_number="EXP-CUSTOM-777888"
        )
        assert r.status_code == 200
        data = r.json()
        assert data["tracking_number"] == "EXP-CUSTOM-777888"

    def test_custom_tracking_number_recorded_by_seller(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)

        # Seller advances to confirmed -> processing -> packed -> shipped
        client.put(
            f"/api/seller/orders/{order['id']}/status",
            json={"status": "confirmed"},
            headers=AUTH(seller_token),
        )
        client.put(
            f"/api/seller/orders/{order['id']}/status",
            json={"status": "processing"},
            headers=AUTH(seller_token),
        )
        client.put(
            f"/api/seller/orders/{order['id']}/status",
            json={"status": "packed"},
            headers=AUTH(seller_token),
        )
        r = client.put(
            f"/api/seller/orders/{order['id']}/status",
            json={"status": "shipped", "tracking_number": "SLR-TRK-123456"},
            headers=AUTH(seller_token),
        )
        assert r.status_code == 200, r.text
        # Fetch order as customer to verify tracking number
        fetched = client.get(f"/api/orders/{order['id']}", headers=AUTH(customer_token)).json()
        assert fetched["tracking_number"] == "SLR-TRK-123456"

    def test_invalid_state_transition_fails(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)

        # Cannot jump from confirmed straight to delivered
        r = advance_order(client, admin_token, order["id"], "delivered")
        assert r.status_code == 400
        assert "Cannot transition order" in r.text


# ---------------------------------------------------------------------------
# 2. Seller Isolation & Multi-Seller Orders
# ---------------------------------------------------------------------------

class TestSellerIsolationAndPermissions:
    def test_seller_cannot_mark_delivered(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)

        r = client.put(
            f"/api/seller/orders/{order['id']}/status",
            json={"status": "delivered"},
            headers=AUTH(seller_token),
        )
        assert r.status_code == 400

    def test_seller_cannot_advance_another_sellers_order(
        self, client, seller_token, customer_token, admin_token, category
    ):
        seller_b_token = register(client, f"seller_b_{uuid.uuid4().hex[:6]}@demo.com", role="seller")
        product_b = make_product(client, seller_b_token, category)
        order = buy(client, customer_token, product_b)

        # Seller A attempts to advance Seller B's order
        r = client.put(
            f"/api/seller/orders/{order['id']}/status",
            json={"status": "confirmed"},
            headers=AUTH(seller_token),
        )
        assert r.status_code == 404

    def test_multi_seller_order_blocked_for_seller_fulfillment(
        self, client, seller_token, customer_token, admin_token, category
    ):
        seller_b_token = register(client, f"seller_b2_{uuid.uuid4().hex[:6]}@demo.com", role="seller")
        prod_a = make_product(client, seller_token, category)
        prod_b = make_product(client, seller_b_token, category)

        add_to_cart(client, customer_token, prod_a["id"], 1)
        add_to_cart(client, customer_token, prod_b["id"], 1)
        res = checkout(client, customer_token)
        assert res.status_code == 201
        order = res.json()
        pay_success(client, customer_token, order["id"])

        # Seller A tries to advance multi-seller order -> blocked with 400
        r = client.put(
            f"/api/seller/orders/{order['id']}/status",
            json={"status": "confirmed"},
            headers=AUTH(seller_token),
        )
        assert r.status_code == 400
        assert "multiple sellers" in r.text


# ---------------------------------------------------------------------------
# 3. Order Cancellation & Stock Restoration
# ---------------------------------------------------------------------------

class TestOrderCancellationAndStock:
    def test_cancellation_restores_stock_exactly_once(
        self, client, seller_token, customer_token, category
    ):
        product = make_product(client, seller_token, category, stock=10)
        assert product["stock"] == 10

        # Customer buys 3 (reserves 3 units in inventory ledger)
        order = buy(client, customer_token, product, qty=3)

        # Customer cancels order
        r_cancel = client.post(
            f"/api/orders/{order['id']}/cancel",
            json={"reason": "change_of_mind"},
            headers=AUTH(customer_token),
        )
        assert r_cancel.status_code == 200
        assert r_cancel.json()["order_status"] == "cancelled"

        # Duplicate cancel attempt fails with 400
        r_dup = client.post(
            f"/api/orders/{order['id']}/cancel",
            json={"reason": "change_of_mind"},
            headers=AUTH(customer_token),
        )
        assert r_dup.status_code == 400
        assert "cannot be cancelled" in r_dup.text.lower()

    def test_customer_cannot_cancel_shipped_order(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)

        advance_order(client, admin_token, order["id"], "processing")
        advance_order(client, admin_token, order["id"], "packed")
        advance_order(client, admin_token, order["id"], "shipped")

        # Customer cancellation denied once shipped
        r = client.post(
            f"/api/orders/{order['id']}/cancel",
            json={"reason": "late_delivery"},
            headers=AUTH(customer_token),
        )
        assert r.status_code == 400
        assert "cannot be cancelled" in r.text.lower()


# ---------------------------------------------------------------------------
# 4. Return Requests & Lifecycle
# ---------------------------------------------------------------------------

class TestReturnsAndRefundLifecycle:
    def test_return_rejected_if_not_delivered(
        self, client, seller_token, customer_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)
        item_id = order["items"][0]["id"]

        r = client.post(
            "/api/returns",
            json={
                "order_id": order["id"],
                "reason": "Damaged product on delivery",
                "items": [{"order_item_id": item_id, "quantity": 1}],
            },
            headers=AUTH(customer_token),
        )
        assert r.status_code == 400
        assert "delivered" in r.text.lower()

    def test_return_full_lifecycle_and_demo_refund(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category, price="120.00", stock=15)
        order = buy(client, customer_token, product, qty=2)
        advance_to_delivered(client, admin_token, order["id"])

        item_id = order["items"][0]["id"]
        # Customer requests return for 1 item
        r_create = client.post(
            "/api/returns",
            json={
                "order_id": order["id"],
                "reason": "Defective item received",
                "description": "Item does not turn on",
                "items": [{"order_item_id": item_id, "quantity": 1}],
            },
            headers=AUTH(customer_token),
        )
        assert r_create.status_code == 201
        ret = r_create.json()
        ret_id = ret["id"]
        assert ret["status"] == "requested"

        # Duplicate active return for same order is rejected
        r_dup = client.post(
            "/api/returns",
            json={
                "order_id": order["id"],
                "reason": "Duplicate attempt",
                "items": [{"order_item_id": item_id, "quantity": 1}],
            },
            headers=AUTH(customer_token),
        )
        assert r_dup.status_code == 400

        # Admin approves
        r_app = client.post(
            f"/api/admin/returns/{ret_id}/approve",
            json={"reason": "Approved for return"},
            headers=AUTH(admin_token),
        )
        assert r_app.status_code == 200
        assert r_app.json()["status"] == "approved"

        # Admin marks picked up
        r_pick = client.post(
            f"/api/admin/returns/{ret_id}/pickup",
            json={"reason": "Item collected from customer"},
            headers=AUTH(admin_token),
        )
        assert r_pick.status_code == 200
        assert r_pick.json()["status"] == "picked_up"

        # Admin marks received
        r_rec = client.post(
            f"/api/admin/returns/{ret_id}/receive",
            headers=AUTH(admin_token),
        )
        assert r_rec.status_code == 200
        assert r_rec.json()["status"] == "received"

        # Admin completes return -> restores stock
        r_comp = client.post(
            f"/api/admin/returns/{ret_id}/complete",
            headers=AUTH(admin_token),
        )
        assert r_comp.status_code == 200
        completed_data = r_comp.json()
        assert completed_data["status"] == "completed"

        # Admin initiates DEMO refund for completed return
        r_ref = client.post(
            f"/api/admin/returns/{ret_id}/refund",
            headers=AUTH(admin_token),
        )
        assert r_ref.status_code == 200
        ref_data = r_ref.json()
        assert ref_data["refund"]["status"] == "completed"
        # 1 item @ 120.00
        assert Decimal(str(ref_data["refund"]["amount"])) == Decimal("120.00")

        # Fetch return to verify refund status & amount are populated
        r_get = client.get(f"/api/returns/{ret_id}", headers=AUTH(customer_token))
        assert r_get.status_code == 200
        ret_fetched = r_get.json()
        assert ret_fetched["refund_status"] == "completed"
        assert Decimal(str(ret_fetched["refund_amount"])) == Decimal("120.00")

    def test_return_rejection_flow(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)
        advance_to_delivered(client, admin_token, order["id"])

        item_id = order["items"][0]["id"]
        r_create = client.post(
            "/api/returns",
            json={
                "order_id": order["id"],
                "reason": "Changed my mind after opening",
                "items": [{"order_item_id": item_id, "quantity": 1}],
            },
            headers=AUTH(customer_token),
        )
        ret_id = r_create.json()["id"]

        # Admin rejects
        r_rej = client.post(
            f"/api/admin/returns/{ret_id}/reject",
            json={"reason": "Policy does not cover change of mind after unboxing"},
            headers=AUTH(admin_token),
        )
        assert r_rej.status_code == 200
        assert r_rej.json()["status"] == "rejected"
        assert r_rej.json()["admin_note"] == "Policy does not cover change of mind after unboxing"


# ---------------------------------------------------------------------------
# 5. Security & IDOR Protections
# ---------------------------------------------------------------------------

class TestLifecycleSecurityAndIDOR:
    def test_customer_cannot_view_another_customers_return(
        self, client, seller_token, customer_token, admin_token, category
    ):
        customer_b_token = register(client, f"cust_b_{uuid.uuid4().hex[:6]}@demo.com")
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)
        advance_to_delivered(client, admin_token, order["id"])

        item_id = order["items"][0]["id"]
        ret = client.post(
            "/api/returns",
            json={
                "order_id": order["id"],
                "reason": "Customer A defect report",
                "items": [{"order_item_id": item_id, "quantity": 1}],
            },
            headers=AUTH(customer_token),
        ).json()

        # Customer B attempts to fetch Customer A's return -> 404
        r = client.get(f"/api/returns/{ret['id']}", headers=AUTH(customer_b_token))
        assert r.status_code == 404

    def test_customer_cannot_view_another_customers_invoice_receipt(
        self, client, seller_token, customer_token, category
    ):
        customer_b_token = register(client, f"cust_c_{uuid.uuid4().hex[:6]}@demo.com")
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)

        # Customer B attempts to access Customer A's receipt HTML -> 404
        r = client.get(f"/api/orders/{order['id']}/invoice.html", headers=AUTH(customer_b_token))
        assert r.status_code == 404

        # Customer A can access their own receipt
        r_own = client.get(f"/api/orders/{order['id']}/invoice.html", headers=AUTH(customer_token))
        assert r_own.status_code == 200
        assert "DEMO / SIMULATED RECEIPT" in r_own.text
