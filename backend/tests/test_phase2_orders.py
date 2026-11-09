"""Phase 2 tests: order tracking timeline, delivery estimates, seller scope,
customer cancellation, returns/refunds, notifications, audit, and snapshots."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from app.core.config import settings
from app.models.order import Order

AUTH = lambda token: {"Authorization": f"Bearer {token}"}  # noqa: E731


def register(client, email, role="customer", name="Phase2 User"):
    r = client.post(
        "/api/auth/register",
        json={
            "full_name": name,
            "email": email,
            "password": "Password123!",
            "role": role,
        },
    )
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def make_product(client, token, category, price="100.00", stock=10):
    r = client.post(
        "/api/products",
        json={
            "name": f"P2 Product {uuid.uuid4().hex[:6]}",
            "description": "phase two product",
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
        "shipping_address": "42 Phase Two Road, Testville",
        "payment_method": "card",
    }
    payload.update(overrides)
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


def advance(client, admin_token, order_id, status):
    return client.put(
        f"/api/orders/{order_id}/status",
        json={"status": status},
        headers=AUTH(admin_token),
    )


def advance_to_delivered(client, admin_token, order_id):
    for status in ("processing", "packed", "shipped", "out_for_delivery", "delivered"):
        r = advance(client, admin_token, order_id, status)
        assert r.status_code == 200, r.text
    return client.get(f"/api/orders/{order_id}", headers=AUTH(admin_token)).json()


def delivered_order(client, seller_token, customer_token, admin_token, category):
    product = make_product(client, seller_token, category)
    order = buy(client, customer_token, product)
    advance_to_delivered(client, admin_token, order["id"])
    return product, order


# ---------------------------------------------------------------------------
# Delivery estimates + tracking timeline
# ---------------------------------------------------------------------------


class TestDeliveryAndTimeline:
    def test_expected_delivery_is_persisted_and_never_recalculated(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product, shipping_method="express")
        assert order["expected_delivery_date"], "estimate must be persisted at creation"

        original = order["expected_delivery_date"]
        advance(client, admin_token, order["id"], "processing")
        advance(client, admin_token, order["id"], "packed")
        advance(client, admin_token, order["id"], "shipped")
        advance(client, admin_token, order["id"], "out_for_delivery")

        got = client.get(
            f"/api/orders/{order['id']}", headers=AUTH(customer_token)
        ).json()
        assert got["expected_delivery_date"] == original
        # Passing the estimate must never auto-deliver the order.
        assert got["order_status"] == "out_for_delivery"
        assert got["delivered_at"] is None

    def test_timeline_is_persisted_with_descriptions(
        self, client, seller_token, customer_token, admin_token, category
    ):
        _, order = delivered_order(
            client, seller_token, customer_token, admin_token, category
        )
        got = client.get(
            f"/api/orders/{order['id']}", headers=AUTH(customer_token)
        ).json()
        statuses = [h["to_status"] for h in got["status_history"]]
        assert statuses == [
            "pending",
            "confirmed",
            "processing",
            "packed",
            "shipped",
            "out_for_delivery",
            "delivered",
        ]
        for event in got["status_history"]:
            assert event["created_at"]
            assert event["location"]
            assert event["description"]
        assert got["delivered_at"] is not None

    def test_tracking_number_assigned_only_on_shipment(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)
        assert order["tracking_number"] is None
        advance(client, admin_token, order["id"], "processing")
        advance(client, admin_token, order["id"], "packed")
        shipped = advance(client, admin_token, order["id"], "shipped").json()
        assert shipped["tracking_number"].startswith("DEMO")


# ---------------------------------------------------------------------------
# Seller scope + transitions
# ---------------------------------------------------------------------------


class TestSellerOrderScope:
    def test_seller_sees_only_orders_with_their_products(
        self, client, seller_token, customer_token, admin_token, category
    ):
        seller2 = register(client, f"s2.{uuid.uuid4().hex[:6]}@test.com", "seller")
        p1 = make_product(client, seller_token, category)
        p2 = make_product(client, seller2, category)
        o1 = buy(client, customer_token, p1)
        buy(client, customer_token, p2)

        listing = client.get("/api/seller/orders", headers=AUTH(seller_token))
        assert listing.status_code == 200, listing.text
        ids = [o["id"] for o in listing.json()]
        assert o1["id"] in ids
        assert len(ids) == 1
        # Only their own line items are exposed.
        assert {i["product_id"] for i in listing.json()[0]["items"]} == {p1["id"]}

        foreign = client.get(
            f"/api/seller/orders/{o1['id']}", headers=AUTH(seller2)
        )
        assert foreign.status_code == 404

    def test_seller_can_advance_own_single_seller_order(
        self, client, seller_token, customer_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)
        for status in ("processing", "packed", "shipped"):
            r = client.put(
                f"/api/seller/orders/{order['id']}/status",
                json={"status": status},
                headers=AUTH(seller_token),
            )
            assert r.status_code == 200, r.text
            assert r.json()["order_status"] == status
        # Payment state is never changed by a seller.
        assert r.json()["payment_status"] == "paid"

    def test_seller_cannot_skip_or_mark_delivered(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)
        skip = client.put(
            f"/api/seller/orders/{order['id']}/status",
            json={"status": "packed"},
            headers=AUTH(seller_token),
        )
        assert skip.status_code == 400
        # Sellers may not cancel or move an order out for delivery (admin-only).
        cancelled = client.put(
            f"/api/seller/orders/{order['id']}/status",
            json={"status": "cancelled"},
            headers=AUTH(seller_token),
        )
        assert cancelled.status_code == 403
        for status in ("processing", "packed", "shipped"):
            assert advance(client, admin_token, order["id"], status).status_code == 200
        delivered = client.put(
            f"/api/seller/orders/{order['id']}/status",
            json={"status": "out_for_delivery"},
            headers=AUTH(seller_token),
        )
        assert delivered.status_code == 403

    def test_seller_cannot_confirm_unpaid_order(
        self, client, seller_token, customer_token, category
    ):
        product = make_product(client, seller_token, category)
        add_to_cart(client, customer_token, product["id"])
        order = checkout(client, customer_token).json()  # pending, unpaid
        r = client.put(
            f"/api/seller/orders/{order['id']}/status",
            json={"status": "confirmed"},
            headers=AUTH(seller_token),
        )
        assert r.status_code == 400

    def test_multi_seller_order_is_admin_only(
        self, client, seller_token, customer_token, admin_token, category
    ):
        seller2 = register(client, f"s3.{uuid.uuid4().hex[:6]}@test.com", "seller")
        p1 = make_product(client, seller_token, category)
        p2 = make_product(client, seller2, category)
        add_to_cart(client, customer_token, p1["id"])
        add_to_cart(client, customer_token, p2["id"])
        order = checkout(client, customer_token).json()
        pay_success(client, customer_token, order["id"])

        r = client.put(
            f"/api/seller/orders/{order['id']}/status",
            json={"status": "processing"},
            headers=AUTH(seller_token),
        )
        assert r.status_code == 400
        admin_ok = advance(client, admin_token, order["id"], "processing")
        assert admin_ok.status_code == 200

    def test_customer_cannot_use_seller_endpoints(
        self, client, customer_token
    ):
        r = client.get("/api/seller/orders", headers=AUTH(customer_token))
        assert r.status_code == 403


# ---------------------------------------------------------------------------
# Cancellation
# ---------------------------------------------------------------------------


class TestCancellation:
    def test_cancel_persists_reason_and_restores_stock_once(
        self, client, seller_token, customer_token, category
    ):
        product = make_product(client, seller_token, category, stock=4)
        add_to_cart(client, customer_token, product["id"], qty=2)
        order = checkout(client, customer_token).json()
        pay_success(client, customer_token, order["id"])

        r = client.post(
            f"/api/orders/{order['id']}/cancel",
            json={"reason": "better_price"},
            headers=AUTH(customer_token),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["order_status"] == "cancelled"
        assert body["cancellation_reason"] == "Found a better price elsewhere"
        assert body["cancelled_at"] is not None
        assert body["payment_status"] == "refunded"

        stock = client.get(
            f"/api/inventory/products/{product['id']}", headers=AUTH(seller_token)
        ).json()["available_stock"]
        assert stock == 4

        again = client.post(
            f"/api/orders/{order['id']}/cancel", headers=AUTH(customer_token)
        )
        assert again.status_code == 400
        stock_after = client.get(
            f"/api/inventory/products/{product['id']}", headers=AUTH(seller_token)
        ).json()["available_stock"]
        assert stock_after == 4  # released exactly once

    def test_cannot_cancel_after_shipment(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)
        for status in ("processing", "packed", "shipped"):
            assert advance(client, admin_token, order["id"], status).status_code == 200
        r = client.post(
            f"/api/orders/{order['id']}/cancel", headers=AUTH(customer_token)
        )
        assert r.status_code == 400


# ---------------------------------------------------------------------------
# Returns + refunds
# ---------------------------------------------------------------------------


class TestReturnsPhase2:
    def test_return_requires_delivery_and_enforces_window(
        self, client, seller_token, customer_token, admin_token, category, db
    ):
        product = make_product(client, seller_token, category)
        not_delivered = buy(client, customer_token, product)
        r = client.post(
            "/api/returns",
            json={
                "order_id": not_delivered["id"],
                "reason": "changed my mind",
                "items": [
                    {
                        "order_item_id": not_delivered["items"][0]["id"],
                        "quantity": 1,
                    }
                ],
            },
            headers=AUTH(customer_token),
        )
        assert r.status_code == 400

        _, order = delivered_order(
            client, seller_token, customer_token, admin_token, category
        )
        row = db.query(Order).filter(Order.id == order["id"]).first()
        row.delivered_at = datetime.now(timezone.utc) - timedelta(days=10)
        db.commit()

        late = client.post(
            "/api/returns",
            json={
                "order_id": order["id"],
                "reason": "too late now",
                "items": [{"order_item_id": order["items"][0]["id"], "quantity": 1}],
            },
            headers=AUTH(customer_token),
        )
        assert late.status_code == 400

    def test_return_duplicate_prevented_and_images_persisted(
        self, client, seller_token, customer_token, admin_token, category
    ):
        _, order = delivered_order(
            client, seller_token, customer_token, admin_token, category
        )
        payload = {
            "order_id": order["id"],
            "reason": "damaged in transit",
            "description": "The box was crushed on arrival.",
            "images": ["/uploads/demo-return.jpg"],
            "items": [{"order_item_id": order["items"][0]["id"], "quantity": 1}],
        }
        created = client.post("/api/returns", json=payload, headers=AUTH(customer_token))
        assert created.status_code == 201, created.text
        ret = created.json()
        assert ret["description"] == "The box was crushed on arrival."
        assert ret["images"] == ["/uploads/demo-return.jpg"]
        assert ret["status"] == "requested"

        duplicate = client.post(
            "/api/returns", json=payload, headers=AUTH(customer_token)
        )
        assert duplicate.status_code == 400

        order_after = client.get(
            f"/api/orders/{order['id']}", headers=AUTH(customer_token)
        ).json()
        assert order_after["order_status"] == "return_requested"

    def test_full_return_pickup_and_mock_refund(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category, price="250.00")
        order = buy(client, customer_token, product)
        advance_to_delivered(client, admin_token, order["id"])

        ret = client.post(
            "/api/returns",
            json={
                "order_id": order["id"],
                "reason": "defective unit",
                "items": [{"order_item_id": order["items"][0]["id"], "quantity": 1}],
            },
            headers=AUTH(customer_token),
        ).json()

        assert client.post(
            f"/api/admin/returns/{ret['id']}/approve", headers=AUTH(admin_token)
        ).json()["status"] == "approved"
        picked = client.post(
            f"/api/admin/returns/{ret['id']}/pickup", headers=AUTH(admin_token)
        )
        assert picked.status_code == 200, picked.text
        assert picked.json()["status"] == "picked_up"
        assert picked.json()["pickup_at"] is not None

        assert client.post(
            f"/api/admin/returns/{ret['id']}/receive", headers=AUTH(admin_token)
        ).json()["status"] == "received"
        completed = client.post(
            f"/api/admin/returns/{ret['id']}/complete", headers=AUTH(admin_token)
        ).json()
        assert completed["status"] == "completed"
        assert completed["completed_at"] is not None

        result = client.post(
            f"/api/admin/returns/{ret['id']}/refund", headers=AUTH(admin_token)
        )
        assert result.status_code == 200, result.text
        assert result.json()["refund"]["status"] == "completed"

        detail = client.get(f"/api/returns/{ret['id']}", headers=AUTH(customer_token)).json()
        assert detail["refund_status"] == "completed"
        assert Decimal(str(detail["refund_amount"])) == Decimal("250.00")

        # The refund is DEMO-only and partial (tax/shipping are not returned).
        order_after = client.get(
            f"/api/orders/{order['id']}", headers=AUTH(customer_token)
        ).json()
        assert order_after["payment_status"] == "partially_refunded"
        assert order_after["order_status"] == "refunded"

    def test_non_admin_cannot_moderate_returns(
        self, client, seller_token, customer_token, admin_token, category
    ):
        _, order = delivered_order(
            client, seller_token, customer_token, admin_token, category
        )
        ret = client.post(
            "/api/returns",
            json={
                "order_id": order["id"],
                "reason": "not needed",
                "items": [{"order_item_id": order["items"][0]["id"], "quantity": 1}],
            },
            headers=AUTH(customer_token),
        ).json()
        for actor in (customer_token, seller_token):
            r = client.post(
                f"/api/admin/returns/{ret['id']}/approve", headers=AUTH(actor)
            )
            assert r.status_code == 403


# ---------------------------------------------------------------------------
# Admin scope, INR math, snapshots, notifications
# ---------------------------------------------------------------------------


class TestAdminAndIntegrity:
    def test_admin_order_detail_and_non_admin_denied(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)
        admin = client.get(
            f"/api/admin/orders/{order['id']}", headers=AUTH(admin_token)
        )
        assert admin.status_code == 200, admin.text
        assert admin.json()["items"][0]["product_name"] == product["name"]

        for actor in (customer_token, seller_token):
            denied = client.get(
                f"/api/admin/orders/{order['id']}", headers=AUTH(actor)
            )
            assert denied.status_code == 403

    def test_inr_math_and_price_snapshot_survive_catalog_changes(
        self, client, seller_token, customer_token, category, db
    ):
        product = make_product(client, seller_token, category, price="199.00", stock=5)
        order = buy(client, customer_token, product, qty=2, shipping_method="standard")

        subtotal = Decimal(str(order["subtotal"]))
        discount = Decimal(str(order["discount_amount"]))
        tax = Decimal(str(order["tax_amount"]))
        shipping = Decimal(str(order["shipping_cost"]))
        total = Decimal(str(order["total_amount"]))
        expected_tax = (
            (subtotal - discount) * Decimal(str(settings.TAX_RATE))
        ).quantize(Decimal("0.01"))
        assert subtotal == Decimal("398.00")
        assert tax == expected_tax
        assert total == subtotal - discount + tax + shipping

        # Catalog price changes must not rewrite historical order snapshots.
        from app.models.product import Product

        db.query(Product).filter(Product.id == product["id"]).update({"price": "999.00"})
        db.commit()
        got = client.get(
            f"/api/orders/{order['id']}", headers=AUTH(customer_token)
        ).json()
        assert Decimal(str(got["items"][0]["price"])) == Decimal("199.00")
        assert Decimal(str(got["total_amount"])) == total

    def test_order_notifications_created(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)
        notes = client.get("/api/notifications", headers=AUTH(customer_token)).json()
        assert any(n["title"] == "Payment confirmed" for n in notes)

        advance(client, admin_token, order["id"], "processing")
        advance(client, admin_token, order["id"], "packed")
        advance(client, admin_token, order["id"], "shipped")
        notes = client.get("/api/notifications", headers=AUTH(customer_token)).json()
        assert any(n["title"] == "Order shipped" for n in notes)

    def test_admin_status_changes_are_audited(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        order = buy(client, customer_token, product)
        advance(client, admin_token, order["id"], "processing")
        logs = client.get("/api/admin/audit-logs", headers=AUTH(admin_token))
        assert logs.status_code == 200, logs.text
        entries = logs.json()
        if isinstance(entries, dict):
            entries = entries.get("items", [])
        assert any(
            entry.get("action") == "order.status_update"
            and entry.get("entity_id") == order["id"]
            for entry in entries
        )
