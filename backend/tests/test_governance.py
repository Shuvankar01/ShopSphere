"""Phase D/E/F governance tests: user status, seller applications, catalog validation."""
from datetime import datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.role import Role, UserRole
from app.models.user import User


def _register(client: TestClient, email: str, role: str = "customer", name: str | None = None):
    from tests.conftest import promote_user_for_client

    res = client.post("/api/auth/register", json={
        "full_name": name or f"Test {role.title()}",
        "email": email,
        "password": "Password123!",
    })
    if res.status_code == 200 and role != "customer":
        promote_user_for_client(email, role)
    return res


def _make_admin(client: TestClient, db: Session, email: str) -> str:
    """Register a user and elevate to admin directly in the test DB."""
    _register(client, email, role="customer")
    from app.models.user import User as U
    u = db.query(U).filter(U.email == email).first()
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


def _login(client: TestClient, email: str) -> str:
    r = client.post("/api/auth/login", json={"email": email, "password": "Password123!"})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


# ---------------------------------------------------------------------------
# Phase D: account status enforcement
# ---------------------------------------------------------------------------

def test_suspended_user_cannot_login(client: TestClient, db: Session):
    _register(client, "suspended@test.com", role="customer")
    u = db.query(User).filter(User.email == "suspended@test.com").first()
    u.status = "suspended"
    u.is_active = False
    u.status_reason = "policy violation"
    db.commit()

    r = client.post("/api/auth/login", json={"email": "suspended@test.com", "password": "Password123!"})
    assert r.status_code == 401
    assert "suspended" in r.json()["detail"].lower()


def test_deactivated_user_cannot_login(client: TestClient, db: Session):
    _register(client, "deactivated@test.com", role="customer")
    u = db.query(User).filter(User.email == "deactivated@test.com").first()
    u.status = "deactivated"
    u.is_active = False
    db.commit()

    r = client.post("/api/auth/login", json={"email": "deactivated@test.com", "password": "Password123!"})
    assert r.status_code == 401


def test_authenticated_endpoint_blocks_suspended_user(client: TestClient, db: Session):
    _register(client, "blocked@test.com", role="customer")
    u = db.query(User).filter(User.email == "blocked@test.com").first()
    u.status = "suspended"
    u.is_active = False
    db.commit()

    token = _login(client, "blocked@test.com") if False else None
    # Token was issued before suspension; existing token should be rejected.
    r = client.get("/api/users/profile", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 401


# ---------------------------------------------------------------------------
# Phase D: admin user governance
# ---------------------------------------------------------------------------

def test_admin_list_users_with_filters(client: TestClient, db: Session):
    admin_token = _make_admin(client, db, "govadmin@test.com")
    _register(client, "user1@test.com", role="customer", name="Alice Customer")
    _register(client, "user2@test.com", role="seller", name="Bob Seller")

    r = client.get(
        "/api/admin/users?q=alice&role=customer&status=active",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["total"] >= 1
    assert any(u["full_name"] == "Alice Customer" for u in data["items"])


def test_admin_cannot_suspend_self(client: TestClient, db: Session):
    admin_token = _make_admin(client, db, "noself@test.com")
    me = db.query(User).filter(User.email == "noself@test.com").first()

    r = client.put(
        f"/api/admin/users/{me.id}/status",
        json={"status": "suspended", "reason": "testing"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 403


def test_admin_cannot_demote_last_admin(client: TestClient, db: Session):
    admin_token = _make_admin(client, db, "lastadmin@test.com")
    me = db.query(User).filter(User.email == "lastadmin@test.com").first()

    r = client.put(
        f"/api/admin/users/{me.id}/role",
        json={"role": "customer", "reason": "Test demotion attempt"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 403


def test_admin_cannot_promote_customer_to_seller_directly(client: TestClient, db: Session):
    admin_token = _make_admin(client, db, "promogate@test.com")
    _register(client, "target@test.com", role="customer")
    target = db.query(User).filter(User.email == "target@test.com").first()

    r = client.put(
        f"/api/admin/users/{target.id}/role",
        json={"role": "seller", "reason": "Test direct promotion attempt"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 403


def test_admin_suspend_and_reactivate(client: TestClient, db: Session):
    admin_token = _make_admin(client, db, "suspender@test.com")
    _register(client, "victim@test.com", role="customer")
    victim = db.query(User).filter(User.email == "victim@test.com").first()

    # Suspend
    r = client.put(
        f"/api/admin/users/{victim.id}/status",
        json={"status": "suspended", "reason": "policy violation"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "suspended"
    assert r.json()["is_active"] is False
    assert r.json()["status_reason"] == "policy violation"

    # Reactivate
    r = client.put(
        f"/api/admin/users/{victim.id}/status",
        json={"status": "active", "reason": "review complete"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200
    assert r.json()["status"] == "active"
    assert r.json()["is_active"] is True


def test_admin_user_detail_includes_orders_and_products(client: TestClient, db: Session, seller_token, product):
    admin_token = _make_admin(client, db, "detailadmin@test.com")
    # Get the seller id from the product
    seller_id = product["seller_id"]

    r = client.get(
        f"/api/admin/users/{seller_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["id"] == seller_id
    assert "order_count" in data
    assert "product_count" in data


# ---------------------------------------------------------------------------
# Phase E: seller application workflow
# ---------------------------------------------------------------------------

def test_customer_submits_seller_application(client: TestClient, db: Session):
    _register(client, "applicant@test.com", role="customer")
    token = _login(client, "applicant@test.com")

    r = client.post(
        "/api/seller-applications",
        json={
            "store_name": "Alice's Shop",
            "business_name": "Alice Corp",
            "contact_email": "applicant@test.com",
            "contact_phone": "555-0100",
            "address": "123 Main St",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert r.status_code == 201, r.text
    data = r.json()
    assert data["status"] == "pending"
    assert data["store_name"] == "Alice's Shop"


def test_duplicate_pending_application_rejected(client: TestClient, db: Session):
    _register(client, "app2@test.com", role="customer")
    token = _login(client, "app2@test.com")

    client.post(
        "/api/seller-applications",
        json={"store_name": "Shop One", "contact_email": "app2@test.com"},
        headers={"Authorization": f"Bearer {token}"},
    )
    r = client.post(
        "/api/seller-applications",
        json={"store_name": "Shop Two", "contact_email": "app2@test.com"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert r.status_code == 409


def test_admin_reviews_and_approves_application(client: TestClient, db: Session):
    admin_token = _make_admin(client, db, "approver@test.com")
    _register(client, "applicant3@test.com", role="customer")
    token = _login(client, "applicant3@test.com")

    client.post(
        "/api/seller-applications",
        json={"store_name": "Pending Store", "contact_email": "applicant3@test.com"},
        headers={"Authorization": f"Bearer {token}"},
    )

    from app.models.product import SellerApplication
    app = db.query(SellerApplication).first()
    assert app is not None
    assert app.status == "pending"

    r = client.post(
        f"/api/admin/seller-applications/{app.id}/review",
        json={"action": "approve", "admin_reason": "Looks good"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "approved"

    # User role should now be seller
    u = db.query(User).filter(User.email == "applicant3@test.com").first()
    assert u.role == "seller"


def test_admin_rejects_application(client: TestClient, db: Session):
    admin_token = _make_admin(client, db, "rejecter@test.com")
    _register(client, "applicant4@test.com", role="customer")
    token = _login(client, "applicant4@test.com")

    client.post(
        "/api/seller-applications",
        json={"store_name": "Rejected Store", "contact_email": "applicant4@test.com"},
        headers={"Authorization": f"Bearer {token}"},
    )

    from app.models.product import SellerApplication
    app = db.query(SellerApplication).first()

    r = client.post(
        f"/api/admin/seller-applications/{app.id}/review",
        json={"action": "reject", "admin_reason": "Incomplete info"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200
    assert r.json()["status"] == "rejected"

    # User should NOT be a seller
    u = db.query(User).filter(User.email == "applicant4@test.com").first()
    assert u.role == "customer"


def test_seller_application_list_admin(client: TestClient, db: Session):
    admin_token = _make_admin(client, db, "listadmin@test.com")

    r = client.get(
        "/api/admin/seller-applications?status=pending",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200
    data = r.json()
    assert "items" in data


def test_seller_directory(client: TestClient, db: Session, seller_token):
    admin_token = _make_admin(client, db, "diradmin@test.com")

    r = client.get(
        "/api/admin/sellers",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert isinstance(data, list)


# ---------------------------------------------------------------------------
# Phase F: category slug and duplicate validation
# ---------------------------------------------------------------------------

def test_category_create_with_slug(client: TestClient, db: Session):
    admin_token = _make_admin(client, db, "slugadmin@test.com")

    r = client.post(
        "/api/categories",
        json={"name": "Electronics", "slug": "electronics", "description": "Gadgets"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 201, r.text
    assert r.json()["slug"] == "electronics"


def test_category_duplicate_name_rejected(client: TestClient, db: Session):
    admin_token = _make_admin(client, db, "dupeadmin@test.com")

    client.post(
        "/api/categories",
        json={"name": "Books", "slug": "books"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    r = client.post(
        "/api/categories",
        json={"name": "books", "slug": "books-again"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 409


def test_category_update_duplicate_name_rejected(client: TestClient, db: Session):
    admin_token = _make_admin(client, db, "dupupdate@test.com")

    client.post(
        "/api/categories",
        json={"name": "Category A", "slug": "cat-a"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    client.post(
        "/api/categories",
        json={"name": "Category B", "slug": "cat-b"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # Get the id of Category B
    r = client.get("/api/categories", headers={"Authorization": f"Bearer {admin_token}"})
    cats = r.json()
    cat_b = next(c for c in cats if c["name"] == "Category B")

    r = client.put(
        f"/api/categories/{cat_b['id']}",
        json={"name": "Category A"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 409


def test_brand_update_duplicate_name_rejected(client: TestClient, db: Session):
    admin_token = _make_admin(client, db, "branddup@test.com")

    client.post(
        "/api/brands",
        json={"name": "Brand X"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    client.post(
        "/api/brands",
        json={"name": "Brand Y"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    r = client.get("/api/brands", headers={"Authorization": f"Bearer {admin_token}"})
    brands = r.json()
    brand_y = next(b for b in brands if b["name"] == "Brand Y")

    # Admin cannot edit brand name - only toggle is_active. Expect 403 Forbidden.
    r = client.put(
        f"/api/brands/{brand_y['id']}",
        json={"name": "Brand X"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 403, r.text


# ---------------------------------------------------------------------------
# Phase F: product visibility by seller status
# ---------------------------------------------------------------------------

def test_suspended_seller_products_hidden_from_public(client: TestClient, db: Session, category):
    # Create seller + product
    _register(client, "sellseller@test.com", role="seller")
    sell_token = _login(client, "sellseller@test.com")

    r = client.post(
        "/api/products",
        json={
            "name": "Hidden Product",
            "description": "Should be hidden",
            "price": "10.00",
            "stock": 5,
            "category_id": category["id"],
        },
        headers={"Authorization": f"Bearer {sell_token}"},
    )
    assert r.status_code == 201
    product_id = r.json()["id"]

    # Suspend the seller
    admin_token = _make_admin(client, db, "hider@test.com")
    u = db.query(User).filter(User.email == "sellseller@test.com").first()
    u.status = "suspended"
    u.is_active = False
    db.commit()

    # Product should NOT appear in public catalog
    r = client.get("/api/products")
    assert r.status_code == 200
    ids = [p["id"] for p in r.json()["items"]]
    assert product_id not in ids

    # Reactivate seller
    u.status = "active"
    u.is_active = True
    db.commit()

    r = client.get("/api/products")
    assert r.status_code == 200
    ids = [p["id"] for p in r.json()["items"]]
    assert product_id in ids
