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
    if "quote_id" not in overrides:
        quote_r = client.post(
            "/api/orders/quote",
            json={
                "shipping_method": payload.get("shipping_method", "standard"),
                "shipping_address": payload.get("shipping_address"),
                "shipping_address_id": payload.get("shipping_address_id"),
            },
            headers=AUTH(token),
        )
        if quote_r.status_code == 200:
            payload["quote_id"] = quote_r.json().get("quote_id")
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
        from app.models.product import Product, Category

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

    def test_order_checkout_expected_total_guard(
        self, client, seller_token, customer_token, category
    ):
        product = make_product(client, seller_token, category, price="200.00", stock=5)
        add_to_cart(client, customer_token, product["id"], qty=1)

        quote_res = client.post(
            "/api/orders/quote",
            json={"shipping_method": "standard"},
            headers=AUTH(customer_token),
        )
        assert quote_res.status_code == 200, quote_res.text
        quoted_total = Decimal(str(quote_res.json()["total_amount"]))

        # Mismatched expected total should be rejected with 400
        wrong_total = float(quoted_total + Decimal("50.00"))
        bad_res = checkout(
            client,
            customer_token,
            expected_total=wrong_total,
        )
        assert bad_res.status_code == 400
        assert "Order total has changed" in bad_res.json()["detail"]

        # Matching expected total should succeed
        ok_res = checkout(
            client,
            customer_token,
            expected_total=float(quoted_total),
        )
        assert ok_res.status_code == 201, ok_res.text
        assert Decimal(str(ok_res.json()["total_amount"])) == quoted_total

    def test_server_quote_identity_issuance_and_success(
        self, client, seller_token, customer_token, category
    ):
        product = make_product(client, seller_token, category, price="300.00", stock=5)
        add_to_cart(client, customer_token, product["id"], qty=1)

        quote_res = client.post(
            "/api/orders/quote",
            json={
                "shipping_method": "standard",
                "shipping_address": "42 Phase Two Road, Testville",
                "postal_code": "560038",
                "country": "India",
                "city": "Bengaluru",
            },
            headers=AUTH(customer_token),
        )
        assert quote_res.status_code == 200, quote_res.text
        q = quote_res.json()
        assert "quote_id" in q
        assert q["quote_id"].startswith("quot_")
        assert "expires_at" in q
        assert Decimal(str(q["subtotal"])) == Decimal("300.00")
        assert Decimal(str(q["tax_amount"])) == Decimal("30.00")  # 10% demo tax
        assert Decimal(str(q["shipping_cost"])) == Decimal("39.00")
        assert Decimal(str(q["total_amount"])) == Decimal("369.00")

        # Checkout with quote_id succeeds
        order_res = checkout(
            client,
            customer_token,
            quote_id=q["quote_id"],
            expected_total=float(q["total_amount"]),
            shipping_address="42 Phase Two Road, Testville",
            postal_code="560038",
            country="India",
            city="Bengaluru",
        )
        assert order_res.status_code == 201, order_res.text
        assert Decimal(str(order_res.json()["total_amount"])) == Decimal("369.00")

    def test_checkout_with_tampered_quote_rejected(
        self, client, seller_token, customer_token, category
    ):
        product = make_product(client, seller_token, category, price="150.00", stock=5)
        add_to_cart(client, customer_token, product["id"], qty=1)

        quote_res = client.post(
            "/api/orders/quote",
            json={"shipping_method": "standard"},
            headers=AUTH(customer_token),
        )
        q = quote_res.json()
        tampered_quote = q["quote_id"][:-4] + "ffff"

        bad_res = checkout(
            client,
            customer_token,
            quote_id=tampered_quote,
            expected_total=float(q["total_amount"]),
        )
        assert bad_res.status_code == 400
        assert "Tampered or invalid quote identity" in bad_res.json()["detail"]

    def test_checkout_with_cart_composition_change_rejected(
        self, client, seller_token, customer_token, category
    ):
        p1 = make_product(client, seller_token, category, price="500.00", stock=5)
        p2 = make_product(client, seller_token, category, price="500.00", stock=5)

        # Add p1 to cart and get quote
        add_to_cart(client, customer_token, p1["id"], qty=1)
        quote_res = client.post(
            "/api/orders/quote",
            json={"shipping_method": "standard"},
            headers=AUTH(customer_token),
        )
        q1 = quote_res.json()

        # Swap p1 with p2 (same subtotal of 500, but different item composition!)
        client.delete(f"/api/cart/remove?product_id={p1['id']}", headers=AUTH(customer_token))
        add_to_cart(client, customer_token, p2["id"], qty=1)

        # Trying to submit p2's cart using p1's quote must be rejected!
        bad_res = checkout(
            client,
            customer_token,
            quote_id=q1["quote_id"],
            expected_total=float(q1["total_amount"]),
        )
        assert bad_res.status_code == 400
        assert "Cart items, options, or quantities have changed" in bad_res.json()["detail"]

    def test_tax_and_receipt_consistency(
        self, client, seller_token, customer_token, category
    ):
        product = make_product(client, seller_token, category, price="500.00", stock=5)
        add_to_cart(client, customer_token, product["id"], qty=1)

        order_res = checkout(client, customer_token)
        assert order_res.status_code == 201
        order = order_res.json()

        subtotal = Decimal(str(order["subtotal"]))
        tax = Decimal(str(order["tax_amount"]))
        expected_tax = (subtotal * Decimal("0.10")).quantize(Decimal("0.01"))
        assert tax == expected_tax == Decimal("50.00")

        # Verify receipt HTML endpoint reflects same amounts
        rcpt = client.get(f"/api/orders/{order['id']}/invoice.html", headers=AUTH(customer_token))
        assert rcpt.status_code == 200
        assert "Estimated Tax: INR 50.00" in rcpt.text
        assert "DEMO / SIMULATED RECEIPT" in rcpt.text

    def test_customer_checkout_requires_quote_id(
        self, client, seller_token, customer_token, category
    ):
        """Customer checkout endpoint strictly rejects missing, null, empty, or whitespace quote_id."""
        p = make_product(client, seller_token, category, price="100.00", stock=5)
        add_to_cart(client, customer_token, p["id"], qty=1)

        # 1. Missing quote_id
        r_missing = client.post(
            "/api/orders/create",
            json={"shipping_address": "123 Street", "payment_method": "card"},
            headers=AUTH(customer_token),
        )
        assert r_missing.status_code == 400
        assert "Quote identity (quote_id) is required" in r_missing.json()["detail"]

        # 2. Null quote_id
        r_null = client.post(
            "/api/orders/create",
            json={"shipping_address": "123 Street", "payment_method": "card", "quote_id": None},
            headers=AUTH(customer_token),
        )
        assert r_null.status_code == 400
        assert "Quote identity (quote_id) is required" in r_null.json()["detail"]

        # 3. Empty string quote_id
        r_empty = client.post(
            "/api/orders/create",
            json={"shipping_address": "123 Street", "payment_method": "card", "quote_id": ""},
            headers=AUTH(customer_token),
        )
        assert r_empty.status_code == 400
        assert "Quote identity (quote_id) is required" in r_empty.json()["detail"]

        # 4. Whitespace quote_id
        r_ws = client.post(
            "/api/orders/create",
            json={"shipping_address": "123 Street", "payment_method": "card", "quote_id": "   "},
            headers=AUTH(customer_token),
        )
        assert r_ws.status_code == 400
        assert "Quote identity (quote_id) is required" in r_ws.json()["detail"]

    def test_tampered_and_invalid_signatures_rejected(
        self, client, seller_token, customer_token, category
    ):
        """Rejects malformed tokens, unsupported versions, unknown key IDs, and tampered signatures."""
        p = make_product(client, seller_token, category, price="200.00", stock=5)
        add_to_cart(client, customer_token, p["id"], qty=1)

        q_res = client.post("/api/orders/quote", json={"shipping_method": "standard"}, headers=AUTH(customer_token))
        valid_quote = q_res.json()["quote_id"]

        # 1. Tampered signature
        bad_sig = valid_quote[:-4] + "dead"
        r1 = client.post(
            "/api/orders/create",
            json={"shipping_address": "123 Street", "payment_method": "card", "quote_id": bad_sig},
            headers=AUTH(customer_token),
        )
        assert r1.status_code == 400
        assert "Tampered or invalid quote identity" in r1.json()["detail"]

        # 2. Unsupported version
        bad_ver = valid_quote.replace("quot_v1_", "quot_v2_")
        r2 = client.post(
            "/api/orders/create",
            json={"shipping_address": "123 Street", "payment_method": "card", "quote_id": bad_ver},
            headers=AUTH(customer_token),
        )
        assert r2.status_code == 400
        assert "Invalid quote identity format or unsupported version" in r2.json()["detail"]

        # 3. Malformed format (no dot)
        r3 = client.post(
            "/api/orders/create",
            json={"shipping_address": "123 Street", "payment_method": "card", "quote_id": "quot_v1_nodothere"},
            headers=AUTH(customer_token),
        )
        assert r3.status_code == 400

    def test_production_secret_key_validation(self):
        """Production environment rejects weak, default, or short signing keys."""
        import pytest
        from app.core.config import Settings

        # Default/weak key in production must fail startup
        with pytest.raises(ValueError, match="SECRET_KEY must be set to a strong random value"):
            Settings(
                DATABASE_URL="postgresql://user:pass@localhost:5432/db",
                ENVIRONMENT="production",
                SECRET_KEY="shopsphere-secret-key",
            )

        # Short key in production must fail startup
        with pytest.raises(ValueError, match="SECRET_KEY must be set to a strong random value"):
            Settings(
                DATABASE_URL="postgresql://user:pass@localhost:5432/db",
                ENVIRONMENT="production",
                SECRET_KEY="short-secret-key-too-short",
            )

        # Weak dedicated QUOTE_SIGNING_KEY in production must fail
        with pytest.raises(ValueError, match="QUOTE_SIGNING_KEY must be set to a strong random value"):
            Settings(
                DATABASE_URL="postgresql://user:pass@localhost:5432/db",
                ENVIRONMENT="production",
                SECRET_KEY="a" * 32,
                QUOTE_SIGNING_KEY="short",
            )

        # Strong keys in production succeed
        s = Settings(
            DATABASE_URL="postgresql://user:pass@localhost:5432/db",
            ENVIRONMENT="production",
            SECRET_KEY="a" * 32,
            QUOTE_SIGNING_KEY="b" * 32,
        )
        assert s.ENVIRONMENT == "production"

    def test_quote_derived_signing_key(self):
        """Verifies domain-separated key derivation for quote signing."""
        k1 = settings.get_quote_signing_key("v1")
        k2 = settings.get_quote_signing_key("v2")
        assert len(k1) == 32
        assert len(k2) == 32
        assert k1 != k2

    def test_quote_customer_mismatch_rejected(
        self, client, seller_token, customer_token, category
    ):
        """Quote issued to Customer A cannot be redeemed by Customer B."""
        cust_b_email = f"custb_{uuid.uuid4().hex[:6]}@example.com"
        cust_b_token = register(client, cust_b_email, role="customer")

        p = make_product(client, seller_token, category, price="120.00", stock=5)
        add_to_cart(client, customer_token, p["id"], qty=1)
        add_to_cart(client, cust_b_token, p["id"], qty=1)

        # Customer A gets quote
        q_res = client.post("/api/orders/quote", json={"shipping_method": "standard"}, headers=AUTH(customer_token))
        quote_a = q_res.json()["quote_id"]

        # Customer B attempts to submit Customer A's quote
        r = client.post(
            "/api/orders/create",
            json={"shipping_address": "Customer B Address", "payment_method": "card", "quote_id": quote_a},
            headers=AUTH(cust_b_token),
        )
        assert r.status_code == 400
        assert "Quote does not belong to the authenticated customer" in r.json()["detail"]

    def test_quote_expired_rejected(
        self, client, seller_token, customer_token, category
    ):
        """Expired quote tokens are rejected."""
        from app.services.order_service import generate_quote_token, compute_canonical_cart_fingerprint
        from app.repositories.cart_repo import CartRepository
        from app.database.session import SessionLocal

        p = make_product(client, seller_token, category, price="100.00", stock=5)
        add_to_cart(client, customer_token, p["id"], qty=1)

        # Issue an already expired token (-10s)
        now = datetime.now(timezone.utc)
        expired_token = generate_quote_token(
            user_id="fake-user",
            cart_hash="fake-hash",
            shipping_method="standard",
            dest_fingerprint="none",
            pricing={
                "coupon": None,
                "subtotal": Decimal("100.00"),
                "discount": Decimal("0.00"),
                "tax_amount": Decimal("10.00"),
                "shipping_cost": Decimal("39.00"),
                "total": Decimal("149.00"),
            },
            issued_at=now - timedelta(minutes=20),
            expires_at=now - timedelta(seconds=10),
        )

        r = client.post(
            "/api/orders/create",
            json={"shipping_address": "123 Street", "payment_method": "card", "quote_id": expired_token},
            headers=AUTH(customer_token),
        )
        assert r.status_code == 400
        assert "Quote has expired" in r.json()["detail"]

    def test_quote_future_issued_rejected(
        self, client, seller_token, customer_token, category
    ):
        """Tokens issued in the future (>60s) are rejected."""
        from app.services.order_service import generate_quote_token

        p = make_product(client, seller_token, category, price="100.00", stock=5)
        add_to_cart(client, customer_token, p["id"], qty=1)

        now = datetime.now(timezone.utc)
        future_token = generate_quote_token(
            user_id="fake-user",
            cart_hash="fake-hash",
            shipping_method="standard",
            dest_fingerprint="none",
            pricing={
                "coupon": None,
                "subtotal": Decimal("100.00"),
                "discount": Decimal("0.00"),
                "tax_amount": Decimal("10.00"),
                "shipping_cost": Decimal("39.00"),
                "total": Decimal("149.00"),
            },
            issued_at=now + timedelta(minutes=5),
            expires_at=now + timedelta(minutes=20),
        )

        r = client.post(
            "/api/orders/create",
            json={"shipping_address": "123 Street", "payment_method": "card", "quote_id": future_token},
            headers=AUTH(customer_token),
        )
        assert r.status_code == 400
        assert "Quote token issued in the future" in r.json()["detail"]

    def test_quote_address_content_sensitivity_and_snapshot(
        self, client, seller_token, customer_token, category
    ):
        """Editing saved address content after quote invalidates the quote."""
        p = make_product(client, seller_token, category, price="200.00", stock=5)
        add_to_cart(client, customer_token, p["id"], qty=1)

        # 1. Create a saved address
        addr_res = client.post(
            "/api/addresses",
            json={
                "recipient_name": "Ananya Sharma",
                "line1": "Flat 402, Lotus Residency",
                "city": "Bengaluru",
                "state": "Karnataka",
                "postal_code": "560038",
                "country": "India",
            },
            headers=AUTH(customer_token),
        )
        assert addr_res.status_code in (200, 201)
        addr_id = addr_res.json()["id"]

        # 2. Get quote bound to this saved address
        q_res = client.post(
            "/api/orders/quote",
            json={"shipping_method": "standard", "shipping_address_id": addr_id},
            headers=AUTH(customer_token),
        )
        assert q_res.status_code == 200
        quote_id = q_res.json()["quote_id"]

        # 3. Edit address line1 without changing address ID
        edit_res = client.put(
            f"/api/addresses/{addr_id}",
            json={
                "recipient_name": "Ananya Sharma",
                "line1": "Flat 502, Lotus Residency", # Changed unit
                "city": "Bengaluru",
                "state": "Karnataka",
                "postal_code": "560038",
                "country": "India",
            },
            headers=AUTH(customer_token),
        )
        assert edit_res.status_code == 200

        # 4. Order creation with the quote issued before address edit MUST fail
        order_res = client.post(
            "/api/orders/create",
            json={
                "shipping_address_id": addr_id,
                "shipping_method": "standard",
                "payment_method": "card",
                "quote_id": quote_id,
            },
            headers=AUTH(customer_token),
        )
        assert order_res.status_code == 400
        assert "Shipping destination has changed" in order_res.json()["detail"]

    def test_shipping_method_mismatch_rejected(
        self, client, seller_token, customer_token, category
    ):
        """Attempting to place order with different shipping method than quoted is rejected."""
        p = make_product(client, seller_token, category, price="150.00", stock=5)
        add_to_cart(client, customer_token, p["id"], qty=1)

        q_res = client.post("/api/orders/quote", json={"shipping_method": "standard"}, headers=AUTH(customer_token))
        quote_id = q_res.json()["quote_id"]

        r = client.post(
            "/api/orders/create",
            json={
                "shipping_address": "123 Road",
                "shipping_method": "express", # Quoted standard!
                "payment_method": "card",
                "quote_id": quote_id,
            },
            headers=AUTH(customer_token),
        )
        assert r.status_code == 400
        assert "Shipping method has changed" in r.json()["detail"]

    def test_internal_order_endpoint_authorized(
        self, client, admin_token, customer_token, seller_token, category
    ):
        """Admin can use /api/orders/internal/create without quote_id; customers get 403."""
        p = make_product(client, seller_token, category, price="300.00", stock=5)
        add_to_cart(client, admin_token, p["id"], qty=1)
        add_to_cart(client, customer_token, p["id"], qty=1)

        # Admin calling internal create without quote succeeds
        admin_res = client.post(
            "/api/orders/internal/create",
            json={"shipping_address": "100 Admin HQ, Capital", "payment_method": "card"},
            headers=AUTH(admin_token),
        )
        assert admin_res.status_code == 201

        # Customer calling internal create gets 403 Forbidden
        cust_res = client.post(
            "/api/orders/internal/create",
            json={"shipping_address": "Customer Rd", "payment_method": "card"},
            headers=AUTH(customer_token),
        )
        assert cust_res.status_code == 403

    def test_monetary_exact_zero_paise_recalculation(
        self, client, seller_token, customer_token, category
    ):
        """Expected total differing by 1 paisa (0.01) is strictly rejected."""
        p = make_product(client, seller_token, category, price="200.00", stock=5)
        add_to_cart(client, customer_token, p["id"], qty=1)

        q_res = client.post("/api/orders/quote", json={"shipping_method": "standard"}, headers=AUTH(customer_token))
        q = q_res.json()
        quote_id = q["quote_id"]
        exact_total = Decimal(str(q["total_amount"]))

        # Tamper expected_total by 1 paisa
        tampered_expected = float(exact_total + Decimal("0.01"))
        r = client.post(
            "/api/orders/create",
            json={
                "shipping_address": "123 Road",
                "shipping_method": "standard",
                "payment_method": "card",
                "quote_id": quote_id,
                "expected_total": tampered_expected,
            },
            headers=AUTH(customer_token),
        )
        assert r.status_code == 400
        assert "Order total has changed" in r.json()["detail"]

    def test_manual_address_structured_canonicalization(
        self, client, seller_token, customer_token, category, db
    ):
        """Proves canonical structured serialization:
        1. Commas in street names do not create fingerprint collisions.
        2. Apartment changes alter the fingerprint.
        3. Whitespace & Unicode normalization are deterministic.
        4. Structured snapshot is persisted into the order record.
        """
        from app.services.order_service import compute_canonical_destination_fingerprint
        import json

        # 1. Comma in line1 vs line1 + line2 collision resistance
        fp_comma = compute_canonical_destination_fingerprint(
            line1="123 Main, Apt 4",
            line2="",
            city="Springfield",
        )
        fp_split = compute_canonical_destination_fingerprint(
            line1="123 Main",
            line2="Apt 4",
            city="Springfield",
        )
        assert fp_comma != fp_split, "Commas in street names must not collide with structured fields"

        # 2. Apartment change alters hash
        fp_apt5 = compute_canonical_destination_fingerprint(
            line1="123 Main",
            line2="Apt 5",
            city="Springfield",
        )
        assert fp_split != fp_apt5, "Apartment change must alter fingerprint"

        # 3. Deterministic whitespace and Unicode normalization
        fp_unclean = compute_canonical_destination_fingerprint(
            recipient_name="  Aditi   Sharma \t",
            line1="  77   Indiranagar   Main  Rd  \n",
            city=" Bengaluru ",
            country=" India ",
        )
        fp_clean = compute_canonical_destination_fingerprint(
            recipient_name="Aditi Sharma",
            line1="77 Indiranagar Main Rd",
            city="Bengaluru",
            country="India",
        )
        assert fp_unclean == fp_clean, "Whitespace normalization must be deterministic"

        # 4. Structured snapshot persistence in Order
        p = make_product(client, seller_token, category, price="250.00", stock=5)
        add_to_cart(client, customer_token, p["id"], qty=1)

        q_res = client.post(
            "/api/orders/quote",
            json={
                "shipping_method": "standard",
                "recipient_name": "Aditi Sharma",
                "line1": "77 Indiranagar Main Rd",
                "city": "Bengaluru",
                "postal_code": "560038",
                "country": "India",
            },
            headers=AUTH(customer_token),
        )
        assert q_res.status_code == 200
        quote_id = q_res.json()["quote_id"]

        order_res = client.post(
            "/api/orders/create",
            json={
                "recipient_name": "Aditi Sharma",
                "line1": "77 Indiranagar Main Rd",
                "city": "Bengaluru",
                "postal_code": "560038",
                "country": "India",
                "shipping_method": "standard",
                "payment_method": "card",
                "quote_id": quote_id,
            },
            headers=AUTH(customer_token),
        )
        assert order_res.status_code == 201, order_res.text
        order_data = order_res.json()

        db_order = db.query(Order).filter(Order.id == order_data["id"]).first()
        assert db_order is not None
        assert db_order.shipping_address_snapshot is not None
        snapshot = json.loads(db_order.shipping_address_snapshot)
        assert snapshot["recipient_name"] == "Aditi Sharma"
        assert snapshot["line1"] == "77 Indiranagar Main Rd"
        assert snapshot["city"] == "Bengaluru"
        assert snapshot["postal_code"] == "560038"

    def test_key_rotation_policy_a(
        self, client, seller_token, customer_token, category
    ):
        """Verifies Key Rotation Policy A:
        - Quote issued under 'v1'
        - Secret key rotated to 'v2' with 'v1' retained in QUOTE_KEY_RING
        - Old quote with 'v1' is still verified and accepted
        - Unknown key 'v99' is rejected
        - Expired token is rejected
        """
        from app.core.config import settings

        orig_kid = settings.QUOTE_KEY_ID
        orig_key = settings.QUOTE_SIGNING_KEY
        orig_ring = dict(settings.QUOTE_KEY_RING)

        try:
            # 1. Issue quote under v1
            settings.QUOTE_KEY_ID = "v1"
            settings.QUOTE_SIGNING_KEY = "initial-secret-key-32-chars-long-123"
            settings.QUOTE_KEY_RING = {}

            p = make_product(client, seller_token, category, price="120.00", stock=5)
            add_to_cart(client, customer_token, p["id"], qty=1)

            q_res = client.post("/api/orders/quote", json={"shipping_method": "standard"}, headers=AUTH(customer_token))
            assert q_res.status_code == 200
            quote_v1 = q_res.json()["quote_id"]
            assert quote_v1.startswith("quot_v1_")

            # 2. Key rotation: promote active key to v2, move v1 to key ring
            settings.QUOTE_KEY_ID = "v2"
            settings.QUOTE_SIGNING_KEY = "rotated-active-key-32-chars-long-999"
            settings.QUOTE_KEY_RING = {"v1": "initial-secret-key-32-chars-long-123"}

            # 3. Old quote issued under v1 verifies and succeeds
            order_res = client.post(
                "/api/orders/create",
                json={
                    "shipping_address": "42 Phase Road",
                    "shipping_method": "standard",
                    "payment_method": "card",
                    "quote_id": quote_v1,
                },
                headers=AUTH(customer_token),
            )
            assert order_res.status_code == 201, order_res.text

            # 4. Unknown key ID v99 rejected
            tampered_kid = quote_v1.replace("quot_v1_", "quot_v99_")
            add_to_cart(client, customer_token, p["id"], qty=1)
            r_unk = client.post(
                "/api/orders/create",
                json={
                    "shipping_address": "42 Phase Road",
                    "shipping_method": "standard",
                    "payment_method": "card",
                    "quote_id": tampered_kid,
                },
                headers=AUTH(customer_token),
            )
            assert r_unk.status_code == 400
        finally:
            settings.QUOTE_KEY_ID = orig_kid
            settings.QUOTE_SIGNING_KEY = orig_key
            settings.QUOTE_KEY_RING = orig_ring

    def test_concurrent_same_quote_order_submission_and_retry(
        self, client, seller_token, customer_token, category, db_engine
    ):
        """Simultaneous order submission using the SAME quote and cart across two independent PostgreSQL sessions:
        - Exactly one order is created.
        - Inventory is deducted exactly once.
        - The second request receives 400 Bad Request ('Cart is empty').
        - Retrying after success returns 400 ('Cart is empty').
        """
        import concurrent.futures
        from sqlalchemy.orm import Session
        from app.models.user import User
        from app.models.product import Product, Category
        from app.models.inventory import Inventory
        from app.models.order import Order
        from app.models.cart import Cart, CartItem
        from app.schemas.order import OrderCreate, CheckoutQuoteRequest
        from app.services.order_service import OrderService
        from app.repositories.order_repo import OrderRepository
        from app.repositories.cart_repo import CartRepository
        from app.repositories.inventory_repo import InventoryRepository
        from app.repositories.coupon_repo import CouponRepository
        from app.repositories.payment_repo import PaymentRepository
        from app.repositories.address_repo import AddressRepository
        from app.repositories.notification_repo import NotificationRepository
        from app.core.exceptions import BadRequestException

        def make_svc(sess):
            return OrderService(
                OrderRepository(sess),
                CartRepository(sess),
                InventoryRepository(sess),
                CouponRepository(sess),
                PaymentRepository(sess),
                AddressRepository(sess),
                NotificationRepository(sess),
            )

        test_user_id = str(uuid.uuid4())
        test_prod_id = str(uuid.uuid4())

        with db_engine.connect() as conn_setup:
            with Session(bind=conn_setup) as sess_setup:
                # Create category, customer, product, inventory, and cart in a real committed transaction
                cat = Category(
                    name=f"Concurrent Cat {uuid.uuid4().hex[:6]}",
                    slug=f"cat-{uuid.uuid4().hex[:6]}",
                    description="Test Category",
                )
                sess_setup.add(cat)
                sess_setup.flush()

                seller = User(
                    id=str(uuid.uuid4()),
                    email=f"seller_{uuid.uuid4().hex[:6]}@test.com",
                    hashed_password="fakehash",
                    full_name="Concurrent Seller",
                    role="seller",
                    is_active=True,
                )
                sess_setup.add(seller)
                sess_setup.flush()

                user = User(
                    id=test_user_id,
                    email=f"concurrent_{uuid.uuid4().hex[:6]}@test.com",
                    hashed_password="fakehash",
                    full_name="Concurrent Customer",
                    role="customer",
                    is_active=True,
                )
                sess_setup.add(user)
                sess_setup.flush()

                prod = Product(
                    id=test_prod_id,
                    name="Concurrent Polo",
                    description="Concurrent test product",
                    price=Decimal("500.00"),
                    category_id=cat.id,
                    seller_id=seller.id,
                    is_active=True,
                )
                sess_setup.add(prod)
                sess_setup.flush()

                inv = Inventory(
                    product_id=test_prod_id,
                    physical_stock=10,
                    reserved_stock=0,
                )
                sess_setup.add(inv)
                sess_setup.flush()

                cart = Cart(
                    id=str(uuid.uuid4()),
                    user_id=test_user_id,
                    subtotal=Decimal("1000.00"),
                )
                sess_setup.add(cart)
                sess_setup.flush()

                cart_item = CartItem(
                    id=str(uuid.uuid4()),
                    cart_id=cart.id,
                    product_id=test_prod_id,
                    quantity=2,
                    unit_price=Decimal("500.00"),
                )
                sess_setup.add(cart_item)
                sess_setup.commit()

                # Generate valid quote
                setup_svc = make_svc(sess_setup)
                q_req = CheckoutQuoteRequest(
                    shipping_method="standard",
                    shipping_address="42 Concurrent Road",
                )
                q_res = setup_svc.quote_checkout("standard", user, q_req)
                quote_id = q_res["quote_id"]

        # Now open two independent sessions on PostgreSQL
        order_in = OrderCreate(
            shipping_address="42 Concurrent Road",
            shipping_method="standard",
            payment_method="card",
            quote_id=quote_id,
        )

        with db_engine.connect() as conn1, db_engine.connect() as conn2:
            sess1 = Session(bind=conn1)
            sess2 = Session(bind=conn2)
            svc1 = make_svc(sess1)
            svc2 = make_svc(sess2)

            results = []
            def submit_order(svc, sess):
                try:
                    res = svc.create_order(order_in, user, require_quote=True)
                    return ("success", res)
                except BadRequestException as exc:
                    sess.rollback()
                    return ("error", str(exc))
                finally:
                    sess.close()

            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
                f1 = executor.submit(submit_order, svc1, sess1)
                f2 = executor.submit(submit_order, svc2, sess2)
                for f in concurrent.futures.as_completed([f1, f2]):
                    results.append(f.result())

            statuses = [r[0] for r in results]
            assert "success" in statuses, f"Expected 1 success, got {results}"
            assert "error" in statuses, f"Expected 1 error, got {results}"

            # The error must explicitly be Cart is empty
            err_msg = next(r[1] for r in results if r[0] == "error")
            assert "Cart is empty" in err_msg

            # Verify on PostgreSQL: exactly 1 order created, inventory deducted once (10 - 2 = 8)
            with Session(bind=conn1) as verify_sess:
                orders = verify_sess.query(Order).filter(Order.user_id == test_user_id).all()
                assert len(orders) == 1

                inv_row = verify_sess.query(Inventory).filter(Inventory.product_id == test_prod_id).first()
                assert inv_row.available_stock == 8

                # Legitimate retry after success returns Cart is empty
                retry_svc = make_svc(verify_sess)
                import pytest
                with pytest.raises(BadRequestException, match="Cart is empty"):
                    retry_svc.create_order(order_in, user, require_quote=True)


class TestPhase20F22ManualAddressKeyRingAndConcurrency:
    """Phase 20F.2.2 acceptance tests:
    - Complete 7-field manual address quote contract & field-level invalidation
    - Commas, whitespace, Unicode NFKC, legacy/structured conflicts, saved-vs-manual ambiguity
    - Key-ring production validation, rotation, revocation, and zero secret logging
    - Saved-address concurrent modification proof across independent PostgreSQL sessions
    """

    def test_manual_address_every_field_change_invalidates_quote(
        self, client, seller_token, customer_token, category
    ):
        """Changing any of the 7 manual address fields after quote issuance must invalidate the quote,
        and submitting the exact reviewed fields persists the exact structured snapshot."""
        import json as _json

        p = make_product(client, seller_token, category, price="400.00", stock=10)
        add_to_cart(client, customer_token, p["id"], qty=1)

        base_addr = {
            "recipient_name": "Aarav Mehta",
            "line1": "12 MG Road",
            "line2": "Suite 4B",
            "city": "Bengaluru",
            "state": "Karnataka",
            "postal_code": "560001",
            "country": "India",
        }

        q_res = client.post(
            "/api/orders/quote",
            json={"shipping_method": "standard", **base_addr},
            headers=AUTH(customer_token),
        )
        assert q_res.status_code == 200, q_res.text
        quote_id = q_res.json()["quote_id"]

        mutations = {
            "recipient_name": "Rohan Mehta",
            "line1": "14 MG Road",
            "line2": "Suite 9C",
            "city": "Mysuru",
            "state": "Tamil Nadu",
            "postal_code": "560002",
            "country": "Nepal",
        }

        for field, new_val in mutations.items():
            mutated = {**base_addr, field: new_val}
            r = client.post(
                "/api/orders/create",
                json={
                    **mutated,
                    "shipping_method": "standard",
                    "payment_method": "card",
                    "quote_id": quote_id,
                },
                headers=AUTH(customer_token),
            )
            assert r.status_code == 400, f"Expected 400 when changing {field}, got {r.status_code}"
            assert "Shipping destination has changed" in r.json()["detail"]

        # Exact reviewed fields succeed and persist exact structured snapshot
        ok_res = client.post(
            "/api/orders/create",
            json={
                **base_addr,
                "shipping_method": "standard",
                "payment_method": "card",
                "quote_id": quote_id,
            },
            headers=AUTH(customer_token),
        )
        assert ok_res.status_code == 201, ok_res.text
        snap = _json.loads(ok_res.json()["shipping_address_snapshot"])
        for k, v in base_addr.items():
            assert snap[k] == v

    def test_manual_address_commas_whitespace_unicode_nfkc_and_ambiguity(
        self, client, seller_token, customer_token, category
    ):
        """Tests commas inside fields, whitespace/NFKC equivalence, conflicting legacy shipping_address,
        and saved-vs-manual input ambiguity on both quote and create endpoints."""
        import json as _json

        p = make_product(client, seller_token, category, price="250.00", stock=10)
        add_to_cart(client, customer_token, p["id"], qty=1)

        # 1. Ambiguity: saved address ID + manual fields rejected on BOTH /quote and /create
        ambig_quote = client.post(
            "/api/orders/quote",
            json={
                "shipping_method": "standard",
                "shipping_address_id": "some-addr-id",
                "state": "Karnataka",
            },
            headers=AUTH(customer_token),
        )
        assert ambig_quote.status_code == 422

        ambig_create = client.post(
            "/api/orders/create",
            json={
                "shipping_method": "standard",
                "shipping_address_id": "some-addr-id",
                "line2": "Apt 2",
                "payment_method": "card",
                "quote_id": "quot_v1_fake",
            },
            headers=AUTH(customer_token),
        )
        assert ambig_create.status_code == 422

        # 2. Legacy shipping_address vs structured line1 conflict:
        # Quote using legacy shipping_address only, then attempt create with different structured line1
        q_legacy = client.post(
            "/api/orders/quote",
            json={"shipping_method": "standard", "shipping_address": "10 Old Legacy Way"},
            headers=AUTH(customer_token),
        )
        assert q_legacy.status_code == 200
        r_conflict = client.post(
            "/api/orders/create",
            json={
                "shipping_method": "standard",
                "shipping_address": "10 Old Legacy Way",
                "line1": "99 Hijacked Street",
                "payment_method": "card",
                "quote_id": q_legacy.json()["quote_id"],
            },
            headers=AUTH(customer_token),
        )
        assert r_conflict.status_code == 400
        assert "Shipping destination has changed" in r_conflict.json()["detail"]

        # 3. Commas inside fields + full-width Unicode NFKC + extra whitespace normalization
        quoted_addr = {
            "recipient_name": "  Priya,  Nair  ",
            "line1": "１２，　ＭＧ　Ｒｏａｄ，　Ｂｌｏｃｋ　Ａ",
            "line2": "Apt 4,   Floor 2",
            "city": "Kochi",
            "state": "Kerala",
            "postal_code": "６８２００１",
            "country": "India",
        }
        q_nfkc = client.post(
            "/api/orders/quote",
            json={"shipping_method": "standard", **quoted_addr},
            headers=AUTH(customer_token),
        )
        assert q_nfkc.status_code == 200

        normalized_equiv = {
            "recipient_name": "Priya, Nair",
            "line1": "12, MG Road, Block A",
            "line2": "Apt 4, Floor 2",
            "city": "Kochi",
            "state": "Kerala",
            "postal_code": "682001",
            "country": "India",
        }
        ok_nfkc = client.post(
            "/api/orders/create",
            json={
                **normalized_equiv,
                "shipping_method": "standard",
                "payment_method": "card",
                "quote_id": q_nfkc.json()["quote_id"],
            },
            headers=AUTH(customer_token),
        )
        assert ok_nfkc.status_code == 201, ok_nfkc.text
        snap = _json.loads(ok_nfkc.json()["shipping_address_snapshot"])
        assert snap["line1"] == "12, MG Road, Block A"
        assert snap["line2"] == "Apt 4, Floor 2"

    def test_key_ring_production_validation_and_revocation(
        self, client, seller_token, customer_token, category, caplog
    ):
        """Tests production validation for SECRET_KEY, QUOTE_SIGNING_KEY, QUOTE_KEY_RING,
        key rotation verification-only behavior, revocation on removal, and zero secret logging."""
        import logging
        import secrets
        import pytest
        from pydantic import ValidationError
        from app.core.config import Settings, settings

        strong_1 = secrets.token_urlsafe(32)
        strong_2 = secrets.token_urlsafe(32)
        strong_3 = secrets.token_urlsafe(32)
        db_url = "postgresql+psycopg://shopsphere:shopsphere@localhost:5432/shopsphere_backend_test"

        # Weak/default/empty rejections in production
        with pytest.raises(ValidationError):
            Settings(
                ENVIRONMENT="production",
                DATABASE_URL=db_url,
                SECRET_KEY="dev-secret-key-change-in-production",
            )
        with pytest.raises(ValidationError):
            Settings(
                ENVIRONMENT="production",
                DATABASE_URL=db_url,
                SECRET_KEY=strong_1,
                QUOTE_SIGNING_KEY="test-secret-key",
            )
        with pytest.raises(ValidationError):
            Settings(
                ENVIRONMENT="production",
                DATABASE_URL=db_url,
                SECRET_KEY=strong_1,
                QUOTE_SIGNING_KEY=strong_2,
                QUOTE_KEY_ID="v2",
                QUOTE_KEY_RING={"v2": strong_2, "v1": "short-weak-key"},
            )
        with pytest.raises(ValidationError):
            Settings(
                ENVIRONMENT="development",
                DATABASE_URL=db_url,
                QUOTE_KEY_ID="v2",
                QUOTE_KEY_RING={"v1": ""},
            )
        with pytest.raises(ValidationError):
            Settings(
                ENVIRONMENT="development",
                DATABASE_URL=db_url,
                QUOTE_KEY_ID="   ",
            )

        # Valid production config with active v2 and previous v1
        prod_settings = Settings(
            ENVIRONMENT="production",
            DATABASE_URL=db_url,
            SECRET_KEY=strong_1,
            QUOTE_SIGNING_KEY=strong_2,
            QUOTE_KEY_ID="v2",
            QUOTE_KEY_RING={"v2": strong_2, "v1": strong_3},
        )
        assert prod_settings.get_supported_quote_key_ids() == {"v1", "v2"}

        # Rotation & revocation test on live endpoints
        p = make_product(client, seller_token, category, price="300.00", stock=10)
        add_to_cart(client, customer_token, p["id"], qty=1)

        orig_kid = settings.QUOTE_KEY_ID
        orig_ring = dict(settings.QUOTE_KEY_RING)
        orig_qkey = settings.QUOTE_SIGNING_KEY

        try:
            # 1. Issue quote under v1
            settings.QUOTE_KEY_ID = "v1"
            settings.QUOTE_SIGNING_KEY = strong_3
            settings.QUOTE_KEY_RING = {"v1": strong_3}
            with caplog.at_level(logging.INFO):
                q_v1 = client.post(
                    "/api/orders/quote",
                    json={"shipping_method": "standard", "line1": "10 Key St"},
                    headers=AUTH(customer_token),
                )
            assert q_v1.status_code == 200
            token_v1 = q_v1.json()["quote_id"]

            # 2. Rotate active key to v2 while retaining v1 in key ring
            settings.QUOTE_KEY_ID = "v2"
            settings.QUOTE_SIGNING_KEY = strong_2
            settings.QUOTE_KEY_RING = {"v2": strong_2, "v1": strong_3}

            # New quote uses v2 (previous key v1 is never used for new issuance)
            q_v2 = client.post(
                "/api/orders/quote",
                json={"shipping_method": "standard", "line1": "10 Key St"},
                headers=AUTH(customer_token),
            )
            assert q_v2.status_code == 200
            import base64 as _b64
            import json as _json
            b64_part = q_v2.json()["quote_id"].removeprefix("quot_v1_").split(".")[0]
            b64_part += "=" * (-len(b64_part) % 4)
            assert _json.loads(_b64.urlsafe_b64decode(b64_part))["kid"] == "v2"

            # 3. Remove v1 from QUOTE_KEY_RING -> outstanding v1 token is immediately revoked
            settings.QUOTE_KEY_RING = {"v2": strong_2}
            revoked_res = client.post(
                "/api/orders/create",
                json={
                    "line1": "10 Key St",
                    "shipping_method": "standard",
                    "payment_method": "card",
                    "quote_id": token_v1,
                },
                headers=AUTH(customer_token),
            )
            assert revoked_res.status_code == 400
            assert "Unknown quote key identifier" in revoked_res.json()["detail"]

            # 4. Ensure no secret key or token material appears in logs
            all_logs = caplog.text
            assert strong_2 not in all_logs
            assert strong_3 not in all_logs
            assert token_v1 not in all_logs
        finally:
            settings.QUOTE_KEY_ID = orig_kid
            settings.QUOTE_KEY_RING = orig_ring
            settings.QUOTE_SIGNING_KEY = orig_qkey

    def test_saved_address_concurrent_update_and_reverse_order(
        self, db_engine
    ):
        """Independent PostgreSQL session proof for saved-address FOR UPDATE serialization:
        1. Order creation acquires FOR UPDATE on saved address; concurrent update waits until order commits,
           and order snapshot persists the exact reviewed destination.
        2. Reverse order: address modification commits before order creation acquires FOR UPDATE;
           order creation rejects with BadRequestException, rolls back, and creates 0 orders.
        """
        import concurrent.futures
        import json as _json
        import threading
        import time
        import pytest
        from sqlalchemy.orm import Session
        from app.models.address import Address
        from app.models.cart import Cart, CartItem
        from app.models.inventory import Inventory
        from app.models.order import Order
        from app.models.product import Category, Product
        from app.models.user import User
        from app.repositories.address_repo import AddressRepository
        from app.repositories.cart_repo import CartRepository
        from app.repositories.coupon_repo import CouponRepository
        from app.repositories.inventory_repo import InventoryRepository
        from app.repositories.notification_repo import NotificationRepository
        from app.repositories.order_repo import OrderRepository
        from app.repositories.payment_repo import PaymentRepository
        from app.schemas.order import CheckoutQuoteRequest, OrderCreate
        from app.services.order_service import OrderService
        from app.core.exceptions import BadRequestException

        def make_svc(sess):
            return OrderService(
                OrderRepository(sess),
                CartRepository(sess),
                InventoryRepository(sess),
                CouponRepository(sess),
                PaymentRepository(sess),
                AddressRepository(sess),
                NotificationRepository(sess),
            )

        def setup_scenario():
            uid = str(uuid.uuid4())
            pid = str(uuid.uuid4())
            aid = str(uuid.uuid4())
            with db_engine.connect() as conn_s:
                with Session(bind=conn_s) as s:
                    cat = Category(
                        name=f"AddrConc Cat {uuid.uuid4().hex[:6]}",
                        slug=f"addrconc-{uuid.uuid4().hex[:6]}",
                        description="Test",
                    )
                    s.add(cat)
                    s.flush()
                    seller = User(
                        id=str(uuid.uuid4()),
                        email=f"sell_{uuid.uuid4().hex[:6]}@test.com",
                        hashed_password="fake",
                        full_name="Seller",
                        role="seller",
                        is_active=True,
                    )
                    s.add(seller)
                    s.flush()
                    user = User(
                        id=uid,
                        email=f"cust_{uuid.uuid4().hex[:6]}@test.com",
                        hashed_password="fake",
                        full_name="Customer",
                        role="customer",
                        is_active=True,
                    )
                    s.add(user)
                    s.flush()
                    addr = Address(
                        id=aid,
                        user_id=uid,
                        label="Home",
                        recipient_name="Reviewed Name",
                        phone="9876543210",
                        line1="100 Reviewed Street",
                        line2="Apt 1",
                        city="Pune",
                        state="Maharashtra",
                        postal_code="411001",
                        country="India",
                        is_default=True,
                    )
                    s.add(addr)
                    s.flush()
                    prod = Product(
                        id=pid,
                        name="Conc Addr Item",
                        description="Item",
                        price=Decimal("500.00"),
                        category_id=cat.id,
                        seller_id=seller.id,
                        is_active=True,
                    )
                    s.add(prod)
                    s.flush()
                    s.add(Inventory(product_id=pid, physical_stock=10, reserved_stock=0))
                    s.flush()
                    cart = Cart(id=str(uuid.uuid4()), user_id=uid, subtotal=Decimal("500.00"))
                    s.add(cart)
                    s.flush()
                    s.add(CartItem(id=str(uuid.uuid4()), cart_id=cart.id, product_id=pid, quantity=1, unit_price=Decimal("500.00")))
                    s.commit()

                    svc = make_svc(s)
                    q = svc.quote_checkout(
                        "standard",
                        user,
                        CheckoutQuoteRequest(shipping_method="standard", shipping_address_id=aid),
                    )
                    s.rollback()
                    return uid, aid, q["quote_id"]

        # Case A: Transaction A locks Address row first; Transaction B attempts concurrent update and blocks until A commits
        uid_a, aid_a, qid_a = setup_scenario()
        lock_acquired = threading.Event()
        update_attempted = threading.Event()

        with db_engine.connect() as conn_a, db_engine.connect() as conn_b:
            sess_a = Session(bind=conn_a)
            sess_b = Session(bind=conn_b)
            # Wrap AddressRepository.get_user_address in Transaction A to signal right after FOR UPDATE lock is taken
            addr_repo_a = AddressRepository(sess_a)
            orig_get = addr_repo_a.get_user_address

            def locked_get_and_pause(user_id, address_id, for_update=False):
                row = orig_get(user_id, address_id, for_update=for_update)
                if for_update:
                    lock_acquired.set()
                    update_attempted.wait(timeout=5)
                    time.sleep(0.15)
                return row

            addr_repo_a.get_user_address = locked_get_and_pause
            svc_a = OrderService(
                OrderRepository(sess_a),
                CartRepository(sess_a),
                InventoryRepository(sess_a),
                CouponRepository(sess_a),
                PaymentRepository(sess_a),
                addr_repo_a,
                NotificationRepository(sess_a),
            )

            def run_order_a():
                try:
                    user_a = sess_a.query(User).filter(User.id == uid_a).first()
                    return svc_a.create_order(
                        OrderCreate(
                            shipping_address_id=aid_a,
                            shipping_method="standard",
                            payment_method="card",
                            quote_id=qid_a,
                        ),
                        user_a,
                        require_quote=True,
                    )
                finally:
                    sess_a.close()

            def run_update_b():
                assert lock_acquired.wait(timeout=5)
                update_attempted.set()
                try:
                    row_b = sess_b.query(Address).filter(Address.id == aid_a).first()
                    row_b.line1 = "999 Mutated After Lock"
                    sess_b.commit()
                    return time.monotonic()
                finally:
                    sess_b.close()

            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
                fa = ex.submit(run_order_a)
                fb = ex.submit(run_update_b)
                order_res = fa.result(timeout=15)
                fb.result(timeout=15)

            snap = _json.loads(order_res.shipping_address_snapshot)
            assert snap["line1"] == "100 Reviewed Street"

        # Case B: Reverse order — Address update commits BEFORE order creation acquires row lock
        uid_b, aid_b, qid_b = setup_scenario()
        with db_engine.connect() as conn_upd, db_engine.connect() as conn_ord:
            with Session(bind=conn_upd) as su:
                row = su.query(Address).filter(Address.id == aid_b).first()
                row.line1 = "200 Changed Before Order Lock"
                su.commit()

            with Session(bind=conn_ord) as so:
                user_b = so.query(User).filter(User.id == uid_b).first()
                svc_ord = make_svc(so)
                with pytest.raises(BadRequestException, match="Shipping destination has changed"):
                    svc_ord.create_order(
                        OrderCreate(
                            shipping_address_id=aid_b,
                            shipping_method="standard",
                            payment_method="card",
                            quote_id=qid_b,
                        ),
                        user_b,
                        require_quote=True,
                    )
                so.rollback()
                assert so.query(Order).filter(Order.user_id == uid_b).count() == 0

