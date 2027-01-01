"""Executive analytics endpoint: real-data aggregation, scoping and RBAC."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal

AUTH = lambda token: {"Authorization": f"Bearer {token}"}  # noqa: E731


def register(client, email, role="customer", name="Analytics User"):
    response = client.post(
        "/api/auth/register",
        json={
            "full_name": name,
            "email": email,
            "password": "Password123!",
            "role": role,
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def create_order(client, token, product_id):
    response = client.post(
        "/api/cart/add",
        json={"product_id": product_id, "quantity": 2},
        headers=AUTH(token),
    )
    assert response.status_code in (200, 201), response.text
    q_res = client.post(
        "/api/orders/quote",
        json={"shipping_method": "standard", "shipping_address": "1 Analytics Street, Testville"},
        headers=AUTH(token),
    )
    assert q_res.status_code == 200, q_res.text
    response = client.post(
        "/api/orders/create",
        json={
            "shipping_address": "1 Analytics Street, Testville",
            "payment_method": "card",
            "quote_id": q_res.json()["quote_id"],
        },
        headers=AUTH(token),
    )
    assert response.status_code == 201, response.text
    return response.json()


class TestAnalyticsAccess:
    def test_admin_can_read_analytics(self, client, admin_token):
        response = client.get("/api/admin/analytics", headers=AUTH(admin_token))
        assert response.status_code == 200, response.text
        body = response.json()
        for key in (
            "range",
            "definitions",
            "accounts",
            "catalog",
            "orders",
            "money",
            "order_trends",
            "status_distribution",
            "category_sales",
            "top_products",
            "top_sellers",
            "registration_trends",
            "recent_orders",
            "has_data",
        ):
            assert key in body, f"missing {key}"
        assert body["range"]["granularity"] == "day"

    def test_customer_and_seller_are_denied(self, client, customer_token, seller_token):
        assert (
            client.get("/api/admin/analytics", headers=AUTH(customer_token)).status_code
            == 403
        )
        assert (
            client.get("/api/admin/analytics", headers=AUTH(seller_token)).status_code
            == 403
        )

    def test_invalid_granularity_is_rejected(self, client, admin_token):
        response = client.get(
            "/api/admin/analytics?granularity=hour", headers=AUTH(admin_token)
        )
        assert response.status_code == 422

    def test_start_after_end_is_rejected(self, client, admin_token):
        response = client.get(
            "/api/admin/analytics?start_date=2026-11-05&end_date=2026-11-01",
            headers=AUTH(admin_token),
        )
        assert response.status_code == 400, response.text


class TestAnalyticsAggregation:
    def test_empty_platform_returns_zeroes_and_empty_charts(self, client, admin_token):
        response = client.get(
            "/api/admin/analytics?start_date=2020-01-01&end_date=2020-01-03",
            headers=AUTH(admin_token),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["orders"]["total"] == 0
        assert Decimal(str(body["money"]["gmv"])) == Decimal("0")
        assert body["status_distribution"] == []
        assert body["category_sales"] == []
        assert body["top_products"] == []
        assert body["top_sellers"] == []
        # Empty buckets are still returned so charts render a flat line.
        assert len(body["order_trends"]) == 3
        assert all(point["orders"] == 0 for point in body["order_trends"])

    def test_gmv_discounts_and_completed_revenue_come_from_orders(
        self, client, db, admin_token, product
    ):
        from app.models.order import Order

        buyer = register(client, "analytics_buyer@test.com")
        order = create_order(client, buyer["access_token"], product["id"])
        order_id = order["id"]

        response = client.get(
            f"/api/admin/analytics?start_date={datetime.now(UTC).date()}"
            f"&end_date={datetime.now(UTC).date()}",
            headers=AUTH(admin_token),
        )
        assert response.status_code == 200, response.text
        money = response.json()["money"]
        assert Decimal(str(money["gmv"])) == Decimal(str(order["subtotal"]))
        assert Decimal(str(money["discounts"])) == Decimal("0")
        # Pending orders are GMV but not completed revenue.
        assert Decimal(str(money["completed_revenue"])) == Decimal("0")

        # Mark the order delivered + paid, then completed revenue must reflect
        # sub-total minus discount.
        db.query(Order).filter(Order.id == order_id).update(
            {"order_status": "delivered", "payment_status": "paid"}
        )
        db.commit()

        response = client.get("/api/admin/analytics", headers=AUTH(admin_token))
        body = response.json()
        assert body["orders"]["delivered"] == 1
        expected = Decimal(str(order["subtotal"])) - Decimal(
            str(order["discount_amount"])
        )
        assert Decimal(str(body["money"]["completed_revenue"])) == expected

    def test_cancelled_orders_are_excluded_from_gmv(
        self, client, db, admin_token, product
    ):
        from app.models.order import Order

        buyer = register(client, "cancel_buyer@test.com")
        order = create_order(client, buyer["access_token"], product["id"])
        db.query(Order).filter(Order.id == order["id"]).update(
            {"order_status": "cancelled", "payment_status": "failed"}
        )
        db.commit()

        response = client.get("/api/admin/analytics", headers=AUTH(admin_token))
        body = response.json()
        assert Decimal(str(body["money"]["gmv"])) == Decimal("0")
        assert body["orders"]["cancelled"] == 1

    def test_refunds_reduce_net_completed_sales(self, client, db, admin_token, product):
        from app.models.order import Order
        from app.models.payment import Payment, Refund

        buyer = register(client, "refund_buyer@test.com")
        order = create_order(client, buyer["access_token"], product["id"])
        db.query(Order).filter(Order.id == order["id"]).update(
            {"order_status": "delivered", "payment_status": "paid"}
        )
        payment = Payment(
            order_id=order["id"],
            user_id=buyer["user"]["id"],
            payment_method="card",
            amount=Decimal(str(order["total_amount"])),
            status="succeeded",
        )
        db.add(payment)
        db.flush()
        db.add(
            Refund(
                payment_id=payment.id,
                order_id=order["id"],
                amount=Decimal("5.00"),
                status="completed",
            )
        )
        db.commit()

        response = client.get("/api/admin/analytics", headers=AUTH(admin_token))
        money = response.json()["money"]
        completed = Decimal(str(money["completed_revenue"]))
        net = Decimal(str(money["net_completed_sales"]))
        assert Decimal(str(money["refunds"])) == Decimal("5.00")
        assert net == completed - Decimal("5.00")

    def test_date_range_excludes_older_orders(self, client, db, admin_token, product):
        from app.models.order import Order

        buyer = register(client, "range_buyer@test.com")
        order = create_order(client, buyer["access_token"], product["id"])
        db.query(Order).filter(Order.id == order["id"]).update(
            {"created_at": datetime.now(UTC) - timedelta(days=90)}
        )
        db.commit()

        today = datetime.now(UTC).date()
        response = client.get(
            f"/api/admin/analytics?start_date={today - timedelta(days=6)}"
            f"&end_date={today}",
            headers=AUTH(admin_token),
        )
        assert response.status_code == 200, response.text
        assert response.json()["orders"]["total"] == 0

    def test_breakdowns_use_real_sales(self, client, db, admin_token, product):
        from app.models.order import Order

        buyer = register(client, "breakdown_buyer@test.com")
        order = create_order(client, buyer["access_token"], product["id"])
        db.query(Order).filter(Order.id == order["id"]).update(
            {"order_status": "delivered", "payment_status": "paid"}
        )
        db.commit()

        response = client.get("/api/admin/analytics", headers=AUTH(admin_token))
        body = response.json()
        assert body["category_sales"][0]["category"] == "Electronics"
        assert body["category_sales"][0]["units"] == 2
        assert body["top_products"][0]["product_id"] == product["id"]
        assert body["top_products"][0]["units"] == 2
        assert body["top_sellers"][0]["seller_name"] == "Test Seller"
        assert body["status_distribution"] == [{"status": "delivered", "count": 1}]
