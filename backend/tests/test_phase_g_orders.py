"""Phase G — Order and fulfillment governance tests."""
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.order import Order
from app.models.user import User


def _make_admin(client: TestClient, db: Session, email: str) -> str:
    from app.models.role import Role, UserRole
    r = client.post("/api/auth/register", json={
        "full_name": "Order Admin",
        "email": email,
        "password": "Password123!",
        "role": "customer",
    })
    assert r.status_code == 200, r.text
    u = db.query(User).filter(User.email == email).first()
    u.role = "admin"
    ar = db.query(Role).filter(Role.name == "admin").first()
    if not ar:
        ar = Role(name="admin")
        db.add(ar)
        db.flush()
    ur = db.query(UserRole).filter(UserRole.user_id == u.id, UserRole.role_id == ar.id).first()
    if not ur:
        db.add(UserRole(user_id=u.id, role_id=ar.id))
    db.commit()
    r = client.post("/api/auth/login", json={"email": email, "password": "Password123!"})
    return r.json()["access_token"]


def _place_order(client: TestClient, customer_token: str, category_id: str, seller_token: str) -> str:
    """Create a product as seller, add to cart as customer, checkout."""
    # Create product
    r = client.post(
        "/api/products",
        json={
            "name": "Order Test Product",
            "description": "desc",
            "price": "100.00",
            "stock": 10,
            "category_id": category_id,
        },
        headers={"Authorization": f"Bearer {seller_token}"},
    )
    assert r.status_code == 201, r.text
    product_id = r.json()["id"]

    # Add to cart as customer
    r = client.post(
        "/api/cart/add",
        json={"product_id": product_id, "quantity": 1},
        headers={"Authorization": f"Bearer {customer_token}"},
    )
    assert r.status_code in (200, 201), r.text

    # Checkout via signed quote
    q_r = client.post(
        "/api/orders/quote",
        json={"shipping_method": "standard", "shipping_address": "123 Test St, Test City"},
        headers={"Authorization": f"Bearer {customer_token}"},
    )
    assert q_r.status_code == 200, q_r.text
    r = client.post(
        "/api/orders/create",
        json={
            "shipping_address": "123 Test St, Test City",
            "shipping_method": "standard",
            "payment_method": "card",
            "quote_id": q_r.json()["quote_id"],
        },
        headers={"Authorization": f"Bearer {customer_token}"},
    )
    assert r.status_code == 201, r.text
    return r.json()["id"]


# ---------------------------------------------------------------------------
# Phase G: admin order listing with search/filter
# ---------------------------------------------------------------------------

def test_admin_list_all_orders_paginated(client: TestClient, db: Session,
                                         seller_token, customer_token, category):
    admin_token = _make_admin(client, db, "orderadmin@test.com")
    _place_order(client, customer_token, category["id"], seller_token)
    _place_order(client, customer_token, category["id"], seller_token)

    r = client.get(
        "/api/admin/orders",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert "items" in data
    assert "total" in data
    assert data["total"] >= 2
    assert len(data["items"]) <= 24


def test_admin_search_orders_by_id_and_customer(client: TestClient, db: Session,
                                                seller_token, customer_token, category):
    admin_token = _make_admin(client, db, "searchadmin@test.com")
    order_id = _place_order(client, customer_token, category["id"], seller_token)

    # Search by order id prefix
    r = client.get(
        f"/api/admin/orders?q={order_id[:8]}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["total"] >= 1

    # Search by customer email
    r = client.get(
        "/api/admin/orders?q=customer@test.com",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["total"] >= 1


def test_admin_filter_orders_by_status_and_payment(client: TestClient, db: Session,
                                                    seller_token, customer_token, category):
    admin_token = _make_admin(client, db, "filteradmin@test.com")
    _place_order(client, customer_token, category["id"], seller_token)

    r = client.get(
        "/api/admin/orders?order_status=pending",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    for o in r.json()["items"]:
        assert o["order_status"] == "pending"

    r = client.get(
        "/api/admin/orders?payment_status=pending",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    for o in r.json()["items"]:
        assert o["payment_status"] == "pending"


def test_admin_filter_orders_by_date(client: TestClient, db: Session,
                                      seller_token, customer_token, category):
    admin_token = _make_admin(client, db, "dateadmin@test.com")
    _place_order(client, customer_token, category["id"], seller_token)

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    r = client.get(
        f"/api/admin/orders?from_date={today}&to_date={today}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["total"] >= 1


# ---------------------------------------------------------------------------
# Phase G: exceptional override requires reason
# ---------------------------------------------------------------------------

def test_admin_normal_transition_no_reason_required(client: TestClient, db: Session,
                                                      seller_token, customer_token, category):
    admin_token = _make_admin(client, db, "normaladmin@test.com")
    order_id = _place_order(client, customer_token, category["id"], seller_token)

    # Normal forward step: pending -> confirmed (no reason needed)
    r = client.put(
        f"/api/admin/orders/{order_id}/status",
        json={"status": "confirmed"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["order_status"] == "confirmed"


def test_admin_exceptional_override_requires_reason(client: TestClient, db: Session,
                                                      seller_token, customer_token, category):
    admin_token = _make_admin(client, db, "overrideadmin@test.com")
    order_id = _place_order(client, customer_token, category["id"], seller_token)

    # Confirm first (normal), then cancel from confirmed (exceptional - needs reason)
    client.put(
        f"/api/admin/orders/{order_id}/status",
        json={"status": "confirmed"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # Cancellation without reason should fail
    r = client.put(
        f"/api/admin/orders/{order_id}/status",
        json={"status": "cancelled"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 400, r.text
    assert "reason" in r.json()["detail"].lower()

    # Cancellation with reason should succeed
    r = client.put(
        f"/api/admin/orders/{order_id}/status",
        json={"status": "cancelled", "reason": "Customer requested cancellation"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["order_status"] == "cancelled"
    assert r.json()["cancellation_reason"] == "Customer requested cancellation"


def test_admin_invalid_transition_rejected(client: TestClient, db: Session,
                                             seller_token, customer_token, category):
    admin_token = _make_admin(client, db, "invalidadmin@test.com")
    order_id = _place_order(client, customer_token, category["id"], seller_token)

    # Jump from pending directly to delivered (invalid)
    r = client.put(
        f"/api/admin/orders/{order_id}/status",
        json={"status": "delivered", "reason": "skip"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 400, r.text


def test_admin_order_override_is_audited(client: TestClient, db: Session,
                                          seller_token, customer_token, category):
    admin_token = _make_admin(client, db, "auditadmin@test.com")
    order_id = _place_order(client, customer_token, category["id"], seller_token)

    client.put(
        f"/api/admin/orders/{order_id}/status",
        json={"status": "confirmed", "reason": "Admin confirmed after payment"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # Check audit log
    r = client.get(
        "/api/admin/audit-logs",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    logs = r.json()
    order_logs = [l for l in logs if l.get("entity") == "order" and l.get("entity_id") == order_id]
    assert len(order_logs) >= 1
    assert any("confirmed" in (l.get("details") or "") for l in order_logs)


# ---------------------------------------------------------------------------
# Phase G: seller notification on order status change
# ---------------------------------------------------------------------------

def test_admin_status_change_notifies_customer(client: TestClient, db: Session,
                                                seller_token, customer_token, category):
    admin_token = _make_admin(client, db, "notifyadmin@test.com")
    order_id = _place_order(client, customer_token, category["id"], seller_token)

    client.put(
        f"/api/admin/orders/{order_id}/status",
        json={"status": "confirmed"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # Customer should have a notification
    r = client.get(
        "/api/notifications",
        headers={"Authorization": f"Bearer {customer_token}"},
    )
    assert r.status_code == 200, r.text
    notifs = r.json()
    assert any("order" in (n.get("title") or "").lower() or "order" in (n.get("body") or "").lower()
               for n in notifs)


# ---------------------------------------------------------------------------
# Phase G: order detail inspection (item snapshots, shipping, history)
# ---------------------------------------------------------------------------

def test_admin_order_detail_inspection(client: TestClient, db: Session,
                                         seller_token, customer_token, category):
    admin_token = _make_admin(client, db, "detailadmin@test.com")
    order_id = _place_order(client, customer_token, category["id"], seller_token)

    r = client.get(
        f"/api/admin/orders/{order_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["id"] == order_id
    assert len(data["items"]) >= 1
    # Item snapshot includes product name and price (immutable)
    assert data["items"][0]["product_name"]
    assert data["items"][0]["price"] is not None
    # Shipping info present
    assert data["shipping_address"]
    assert data["tracking_number"] is None or isinstance(data["tracking_number"], str)
    # Status history present
    assert len(data["status_history"]) >= 1
    # Delivery estimate persisted
    assert data["expected_delivery_date"] is not None
    # Fulfillment and payment status are distinct
    assert data["order_status"] != data["payment_status"] or data["order_status"] == "pending"
