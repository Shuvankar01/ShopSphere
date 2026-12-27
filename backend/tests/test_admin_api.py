"""Regression tests for the admin surface and the address book.

These cover bugs that made the admin panel and the address book unusable:

* `require_admin` stringified the `UserRole.role` *relationship object*
  (`<app.models.role.Role object at 0x...>`) instead of reading `r.role.name`,
  so every privileged request was denied with 403 even for real admins.
* Two `AuditLog` model classes were mapped to the same `audit_logs` table; the
  merged column set referenced columns the migration never created, so
  `GET /api/admin/audit-logs` raised a 500.
* `banners.image_url` / `banners.sort_order` were NOT NULL in the database but
  absent from the model, so `POST /api/banners` raised a 500.
* A second `/api/admin/dashboard` route shadowed the real one and referenced
  non-existent `Order.grand_total` / `Order.status` columns (500).
* The frontend calls `/api/admin/stats`, `/api/admin/coupons`,
  `/api/admin/users/:id/toggle`, `/api/admin/products/:id/toggle`,
  `/api/admin/orders/:id/status` and `/api/addresses/:id` — none of which
  existed on the backend.
"""

AUTH = lambda token: {"Authorization": f"Bearer {token}"}  # noqa: E731


def register(
    client, email, password="Password123!", role="customer", name="Admin User"
):
    r = client.post(
        "/api/auth/register",
        json={
            "full_name": name,
            "email": email,
            "password": password,
            "role": role,
        },
    )
    assert r.status_code == 200, r.text
    return r.json()


class TestRoleResolution:
    """`require_admin` must read the role name, not the relationship object."""

    def test_admin_via_user_roles_mapping_only(self, client, db):
        """An admin whose `users.role` column is not 'admin' but who has an
        admin `user_roles` row must still be allowed through."""
        from app.models.role import Role, UserRole
        from app.models.user import User

        auth = register(client, "mapped_admin@test.com")
        user = db.query(User).filter(User.email == "mapped_admin@test.com").first()
        assert user is not None

        role = db.query(Role).filter(Role.name == "admin").first()
        if role is None:
            role = Role(name="admin", description="Full administrative access")
            db.add(role)
            db.flush()
        db.add(UserRole(user_id=user.id, role_id=role.id))
        db.commit()

        # The primary column still says 'customer' — only the mapping says admin.
        assert user.role == "customer"

        r = client.get("/api/admin/dashboard", headers=AUTH(auth["access_token"]))
        assert r.status_code == 200, r.text

    def test_customer_with_no_admin_role_is_denied(self, client, customer_token):
        r = client.get("/api/admin/dashboard", headers=AUTH(customer_token))
        assert r.status_code == 403

    def test_seller_with_no_admin_role_is_denied(self, client, seller_token):
        r = client.get("/api/admin/dashboard", headers=AUTH(seller_token))
        assert r.status_code == 403


class TestAdminDashboard:
    def test_dashboard_returns_admin_stats(self, client, admin_token):
        r = client.get("/api/admin/dashboard", headers=AUTH(admin_token))
        assert r.status_code == 200, r.text
        body = r.json()
        for key in (
            "total_users",
            "total_orders",
            "total_products",
            "revenue",
            "recent_orders",
        ):
            assert key in body, f"missing {key} in {body}"
        assert isinstance(body["recent_orders"], list)

    def test_stats_alias_matches_dashboard(self, client, admin_token):
        """The frontend admin panel reads `/api/admin/stats`."""
        dash = client.get("/api/admin/dashboard", headers=AUTH(admin_token))
        stats = client.get("/api/admin/stats", headers=AUTH(admin_token))
        assert dash.status_code == 200, dash.text
        assert stats.status_code == 200, stats.text
        assert stats.json()["revenue"] == dash.json()["revenue"]

    def test_stats_requires_admin(self, client, customer_token):
        assert (
            client.get("/api/admin/stats", headers=AUTH(customer_token)).status_code
            == 403
        )


class TestAdminMutations:
    def test_list_and_create_coupons(self, client, admin_token):
        r = client.get("/api/admin/coupons", headers=AUTH(admin_token))
        assert r.status_code == 200, r.text
        assert isinstance(r.json(), list)

        r = client.post(
            "/api/admin/coupons",
            json={
                "code": "ADMINALIAS10",
                "discount_type": "percent",
                "discount_value": 10,
                "per_user_limit": 1,
            },
            headers=AUTH(admin_token),
        )
        assert r.status_code == 201, r.text
        assert r.json()["code"] == "ADMINALIAS10"

    def test_coupon_schedule_validation(self, client, admin_token):
        from datetime import datetime, timezone, timedelta
        now = datetime.now(timezone.utc)
        start = now + timedelta(days=5)
        end = now + timedelta(days=2)  # end before start

        r_bad = client.post(
            "/api/admin/coupons",
            json={
                "code": "BADSCHEDULE",
                "discount_type": "percent",
                "discount_value": 15,
                "starts_at": start.isoformat(),
                "ends_at": end.isoformat(),
            },
            headers=AUTH(admin_token),
        )
        assert r_bad.status_code == 422

    def test_coupons_require_admin(self, client, customer_token):
        assert (
            client.get("/api/admin/coupons", headers=AUTH(customer_token)).status_code
            == 403
        )
        assert (
            client.post(
                "/api/admin/coupons",
                json={
                    "code": "NOPE",
                    "discount_type": "percent",
                    "discount_value": 5,
                },
                headers=AUTH(customer_token),
            ).status_code
            == 403
        )

    def test_toggle_user_status(self, client, admin_token):
        auth = register(client, "toggle_user@test.com")
        uid = auth["user"]["id"]
        r = client.put(
            f"/api/admin/users/{uid}/toggle", json={}, headers=AUTH(admin_token)
        )
        assert r.status_code == 200, r.text
        assert r.json()["is_active"] is False
        r = client.put(
            f"/api/admin/users/{uid}/toggle", json={}, headers=AUTH(admin_token)
        )
        assert r.status_code == 200
        assert r.json()["is_active"] is True

    def test_toggle_product_status(self, client, admin_token, product):
        r = client.put(
            f"/api/admin/products/{product['id']}/toggle",
            json={},
            headers=AUTH(admin_token),
        )
        assert r.status_code == 200, r.text
        assert r.json()["is_active"] is False
        r = client.put(
            f"/api/admin/products/{product['id']}/toggle",
            json={},
            headers=AUTH(admin_token),
        )
        assert r.status_code == 200
        assert r.json()["is_active"] is True

    def test_admin_order_status_transition(self, client, admin_token, product):
        auth = register(client, "status_admin_user@test.com")
        tok = auth["access_token"]
        r = client.post(
            "/api/cart/add",
            json={"product_id": product["id"], "quantity": 1},
            headers=AUTH(tok),
        )
        assert r.status_code in (200, 201), r.text
        q_r = client.post(
            "/api/orders/quote",
            json={"shipping_method": "standard", "shipping_address": "1 Test Street, Testville"},
            headers=AUTH(tok),
        )
        assert q_r.status_code == 200, q_r.text
        r = client.post(
            "/api/orders/create",
            json={
                "shipping_address": "1 Test Street, Testville",
                "payment_method": "card",
                "quote_id": q_r.json()["quote_id"],
            },
            headers=AUTH(tok),
        )
        assert r.status_code == 201, r.text
        order_id = r.json()["id"]

        r = client.put(
            f"/api/admin/orders/{order_id}/status",
            json={"status": "confirmed", "reason": "paid"},
            headers=AUTH(admin_token),
        )
        assert r.status_code == 200, r.text
        assert r.json()["order_status"] == "confirmed"

    def test_toggles_require_admin(self, client, customer_token):
        assert (
            client.put(
                "/api/admin/users/x/toggle", json={}, headers=AUTH(customer_token)
            ).status_code
            == 403
        )
        assert (
            client.put(
                "/api/admin/products/x/toggle", json={}, headers=AUTH(customer_token)
            ).status_code
            == 403
        )
        assert (
            client.put(
                "/api/admin/orders/x/status",
                json={"status": "confirmed"},
                headers=AUTH(customer_token),
            ).status_code
            == 403
        )


class TestAuditLogs:
    def test_audit_logs_list_returns_200(self, client, admin_token):
        """The `audit_logs` table must have every column the model selects."""
        r = client.get("/api/admin/audit-logs", headers=AUTH(admin_token))
        assert r.status_code == 200, r.text
        assert isinstance(r.json(), list)

    def test_audit_logs_require_admin(self, client, customer_token):
        assert (
            client.get(
                "/api/admin/audit-logs", headers=AUTH(customer_token)
            ).status_code
            == 403
        )


class TestBanners:
    def test_create_banner_without_image_url(self, client, admin_token):
        """`image_url` is optional in the schema, so it must be nullable."""
        r = client.post(
            "/api/banners", json={"title": "No image"}, headers=AUTH(admin_token)
        )
        assert r.status_code == 200, r.text
        assert r.json()["title"] == "No image"
        assert r.json()["image_url"] is None

    def test_create_banner_with_image_url(self, client, admin_token):
        r = client.post(
            "/api/banners",
            json={
                "title": "With image",
                "image_url": "https://example.com/b.png",
            },
            headers=AUTH(admin_token),
        )
        assert r.status_code == 200, r.text
        banner_id = r.json()["id"]

        r = client.get(f"/api/banners/{banner_id}")
        assert r.status_code == 200

        r = client.put(
            f"/api/banners/{banner_id}",
            json={"title": "Updated"},
            headers=AUTH(admin_token),
        )
        assert r.status_code == 200, r.text
        assert r.json()["title"] == "Updated"

        r = client.delete(f"/api/banners/{banner_id}", headers=AUTH(admin_token))
        assert r.status_code == 200, r.text

    def test_banner_mutation_requires_admin(self, client, customer_token):
        assert (
            client.post(
                "/api/banners", json={"title": "Nope"}, headers=AUTH(customer_token)
            ).status_code
            == 403
        )

    def test_banner_schedule_validation_and_script_protection(self, client, admin_token):
        from datetime import datetime, timezone, timedelta
        now = datetime.now(timezone.utc)
        start = now + timedelta(days=2)
        end = now + timedelta(days=1)  # end is before start

        # Rejects end before start
        r_invalid_dates = client.post(
            "/api/banners",
            json={
                "title": "Bad Schedule",
                "starts_at": start.isoformat(),
                "ends_at": end.isoformat(),
            },
            headers=AUTH(admin_token),
        )
        assert r_invalid_dates.status_code == 422

        # Rejects script tags in title
        r_xss = client.post(
            "/api/banners",
            json={"title": "<script>alert('xss')</script> Summer Promo"},
            headers=AUTH(admin_token),
        )
        assert r_xss.status_code == 422

        # Rejects prohibited SVG images
        r_svg = client.post(
            "/api/banners",
            json={"title": "SVG Banner", "image_url": "https://example.com/banner.svg"},
            headers=AUTH(admin_token),
        )
        assert r_svg.status_code == 422


class TestAdminProductsPagination:
    """Pagination for GET /api/admin/products."""

    def _create_products(self, client, seller_token, category_id, count=7):
        """Create `count` products and return their ids in creation order."""
        ids = []
        for i in range(count):
            r = client.post(
                "/api/products",
                json={
                    "name": f"Pagination Test Product {i + 1}",
                    "description": f"Description for product {i + 1}",
                    "price": "10.00",
                    "stock": 10,
                    "category_id": category_id,
                },
                headers={"Authorization": f"Bearer {seller_token}"},
            )
            assert r.status_code == 201, r.text
            ids.append(r.json()["id"])
        return ids

    def test_first_page_returns_correct_slice(
        self, client, admin_token, seller_token, category
    ):
        ids = self._create_products(client, seller_token, category["id"], count=7)
        r = client.get(
            "/api/admin/products?page=1&page_size=3",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["page"] == 1
        assert body["page_size"] == 3
        assert body["total"] == 7
        assert body["total_pages"] == 3
        assert len(body["items"]) == 3
        # All returned ids must belong to the created set.
        returned_ids = [p["id"] for p in body["items"]]
        assert all(pid in ids for pid in returned_ids)

    def test_subsequent_pages_no_overlap_or_gaps(
        self, client, admin_token, seller_token, category
    ):
        ids = self._create_products(client, seller_token, category["id"], count=7)
        pages = []
        for page_num in (1, 2, 3):
            r = client.get(
                f"/api/admin/products?page={page_num}&page_size=3",
                headers={"Authorization": f"Bearer {admin_token}"},
            )
            assert r.status_code == 200, r.text
            pages.append(r.json())
        # Page sizes: 3, 3, 1 (remainder of 7 / 3).
        assert len(pages[0]["items"]) == 3
        assert len(pages[1]["items"]) == 3
        assert len(pages[2]["items"]) == 1
        # No duplicates across pages.
        all_ids = [p["id"] for pg in pages for p in pg["items"]]
        assert len(set(all_ids)) == len(all_ids)
        # No gaps: all 7 created ids accounted for exactly once.
        assert sorted(all_ids) == sorted(ids)

    def test_last_page_has_remainder(
        self, client, admin_token, seller_token, category
    ):
        self._create_products(client, seller_token, category["id"], count=7)
        r = client.get(
            "/api/admin/products?page=3&page_size=3",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["page"] == 3
        assert len(body["items"]) == 1  # remainder of 7 / 3

    def test_empty_result(
        self, client, admin_token, seller_token, category
    ):
        r = client.get(
            "/api/admin/products?page=1&page_size=24",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["total"] >= 0
        assert body["page"] == 1
        assert body["page_size"] == 24

    def test_total_count_matches(
        self, client, admin_token, seller_token, category
    ):
        self._create_products(client, seller_token, category["id"], count=5)
        r = client.get(
            "/api/admin/products?page=1&page_size=100",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["total"] >= 5

    def test_page_size_validation_rejects_zero(
        self, client, admin_token
    ):
        r = client.get(
            "/api/admin/products?page_size=0",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert r.status_code == 422, r.text

    def test_page_size_validation_rejects_negative(
        self, client, admin_token
    ):
        r = client.get(
            "/api/admin/products?page_size=-1",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert r.status_code == 422, r.text

    def test_page_size_validation_rejects_over_100(
        self, client, admin_token
    ):
        r = client.get(
            "/api/admin/products?page_size=101",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert r.status_code == 422, r.text

    def test_search_filter_preserved_across_pages(
        self, client, admin_token, seller_token, category
    ):
        self._create_products(client, seller_token, category["id"], count=4)
        r = client.post(
            "/api/products",
            json={
                "name": "UniqueSearchTerm Widget",
                "description": "A unique product",
                "price": "99.00",
                "stock": 1,
                "category_id": category["id"],
            },
            headers={"Authorization": f"Bearer {seller_token}"},
        )
        assert r.status_code == 201, r.text
        unique_id = r.json()["id"]

        r = client.get(
            "/api/admin/products?q=UniqueSearchTerm&page=1&page_size=24",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["total"] >= 1
        returned_ids = [p["id"] for p in body["items"]]
        assert unique_id in returned_ids

    def test_admin_authorization_required(
        self, client, customer_token
    ):
        r = client.get(
            "/api/admin/products",
            headers={"Authorization": f"Bearer {customer_token}"},
        )
        assert r.status_code == 403, r.text

    def test_no_authentication_rejected(
        self, client
    ):
        r = client.get("/api/admin/products")
        assert r.status_code == 401, r.text


class TestAddressBook:
    def _create(self, client, token):
        r = client.post(
            "/api/addresses",
            json={
                "recipient_name": "Addr User",
                "phone": "5551234567",
                "line1": "1 Test Street",
                "city": "Testville",
                "state": "TS",
                "postal_code": "12345",
                "country": "US",
            },
            headers=AUTH(token),
        )
        assert r.status_code == 201, r.text
        return r.json()

    def test_get_single_address(self, client, customer_token):
        addr = self._create(client, customer_token)
        r = client.get(f"/api/addresses/{addr['id']}", headers=AUTH(customer_token))
        assert r.status_code == 200, r.text
        assert r.json()["id"] == addr["id"]

    def test_get_address_of_other_user_is_404(self, client, customer_token):
        addr = self._create(client, customer_token)
        other = register(client, "other_addr@test.com")
        r = client.get(
            f"/api/addresses/{addr['id']}", headers=AUTH(other["access_token"])
        )
        assert r.status_code == 404

    def test_get_address_requires_authentication(self, client, customer_token):
        addr = self._create(client, customer_token)
        assert client.get(f"/api/addresses/{addr['id']}").status_code == 401
