"""Tests for the catalog/pricing/review/inventory enhancements.

Covers the INR money contract, optional review text + images, product image
limits/reordering, the seller catalog-request workflow, seller inventory
adjustment, Buy Now cart semantics, public browsing with stale tokens, and the
CORS headers attached to auth failures.
"""
from __future__ import annotations

import uuid
from decimal import Decimal

AUTH = lambda token: {"Authorization": f"Bearer {token}"}  # noqa: E731
ALLOWED_ORIGIN = "http://localhost:5173"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def register(client, email, role="customer", name="Enhancement User"):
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


def make_product(client, token, category, **overrides):
    payload = {
        "name": overrides.pop("name", f"Enhancement Product {uuid.uuid4().hex[:6]}"),
        "description": "enhancement product",
        "price": overrides.pop("price", "1000.00"),
        "stock": overrides.pop("stock", 50),
        "category_id": category["id"],
    }
    payload.update(overrides)
    r = client.post("/api/products", json=payload, headers=AUTH(token))
    assert r.status_code == 201, r.text
    return r.json()


def add_to_cart(client, token, product_id, qty=1):
    r = client.post(
        "/api/cart/add",
        json={"product_id": product_id, "quantity": qty},
        headers=AUTH(token),
    )
    assert r.status_code == 200, r.text
    return r


def buy(client, token, product, qty=1):
    """Cart -> order -> demo payment success. Returns the order dict."""
    add_to_cart(client, token, product["id"], qty)
    q_r = client.post(
        "/api/orders/quote",
        json={"shipping_method": "standard", "shipping_address": "1 Test Street, Testville"},
        headers=AUTH(token),
    )
    assert q_r.status_code == 200, q_r.text
    created = client.post(
        "/api/orders/create",
        json={
            "shipping_address": "1 Test Street, Testville",
            "payment_method": "card",
            "quote_id": q_r.json()["quote_id"],
        },
        headers=AUTH(token),
    )
    assert created.status_code == 201, created.text
    order = created.json()
    pay = client.post(
        "/api/payment/create",
        json={"order_id": order["id"], "payment_method": "card"},
        headers=AUTH(token),
    )
    assert pay.status_code == 200, pay.text
    done = client.post(
        f"/api/payment/{pay.json()['transaction_id']}/complete",
        json={"result": "success"},
        headers=AUTH(token),
    )
    assert done.status_code == 200, done.text
    return order


def advance_to_delivered(client, admin_token, order_id):
    for status in ("processing", "packed", "shipped", "out_for_delivery", "delivered"):
        r = client.put(
            f"/api/orders/{order_id}/status",
            json={"status": status},
            headers=AUTH(admin_token),
        )
        assert r.status_code == 200, r.text


def as_decimal(value) -> Decimal:
    return Decimal(str(value))


def png_upload(name="review.png"):
    return (name, b"\x89PNG\r\n\x1a\n fake image", "image/png")


# ---------------------------------------------------------------------------
# 1. INR pricing contract
# ---------------------------------------------------------------------------

class TestPricingContract:
    def test_new_contract_stores_selling_price_and_derives_discount(
        self, client, seller_token, category
    ):
        product = make_product(
            client,
            seller_token,
            category,
            price="144900.00",
            mrp="199900.00",
        )
        assert as_decimal(product["price"]) == Decimal("144900.00")
        assert as_decimal(product["mrp"]) == Decimal("199900.00")
        assert as_decimal(product["discount_percentage"]) == Decimal("27.51")
        assert product["discount_price"] is None

    def test_no_mrp_means_no_discount(self, client, seller_token, category):
        product = make_product(client, seller_token, category, price="999.00")
        assert product["mrp"] is None
        assert product["discount_percentage"] is None

    def test_mrp_not_above_selling_price_is_rejected(
        self, client, seller_token, category
    ):
        r = client.post(
            "/api/products",
            json={
                "name": "Bad MRP",
                "description": "invalid pricing",
                "price": "500.00",
                "mrp": "500.00",
                "stock": 1,
                "category_id": category["id"],
            },
            headers=AUTH(seller_token),
        )
        assert r.status_code == 422, r.text

    def test_legacy_payload_maps_discount_price_to_selling_price(
        self, client, seller_token, category
    ):
        product = make_product(
            client,
            seller_token,
            category,
            price="2000.00",
            discount_price="1500.00",
        )
        assert as_decimal(product["price"]) == Decimal("1500.00")
        assert as_decimal(product["mrp"]) == Decimal("2000.00")
        assert as_decimal(product["discount_percentage"]) == Decimal("25.00")
        assert product["discount_price"] is None

    def test_update_recomputes_discount_and_clears_legacy_column(
        self, client, seller_token, category
    ):
        product = make_product(client, seller_token, category, price="100.00")
        r = client.put(
            f"/api/products/{product['id']}",
            json={"price": "800.00", "mrp": "1000.00"},
            headers=AUTH(seller_token),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert as_decimal(body["price"]) == Decimal("800.00")
        assert as_decimal(body["mrp"]) == Decimal("1000.00")
        assert as_decimal(body["discount_percentage"]) == Decimal("20.00")
        assert body["discount_price"] is None

    def test_cart_reports_inr_selling_price(self, client, seller_token, customer_token, category):
        product = make_product(
            client, seller_token, category, price="144900.00", mrp="199900.00"
        )
        cart = add_to_cart(client, customer_token, product["id"], 1).json()
        assert as_decimal(cart["items"][0]["unit_price"]) == Decimal("144900.00")
        assert as_decimal(cart["subtotal"]) == Decimal("144900.00")


# ---------------------------------------------------------------------------
# 2. Product gallery: limits, ordering, public access
# ---------------------------------------------------------------------------

class TestProductGallery:
    def _add_urls(self, client, token, product_id, count, prefix=""):
        ids = []
        for index in range(count):
            r = client.post(
                f"/api/products/{product_id}/images",
                json={"url": f"https://example.com/{prefix}{index}.jpg"},
                headers=AUTH(token),
            )
            assert r.status_code == 201, r.text
            ids.append(r.json()["id"])
        return ids

    def test_gallery_stops_at_five_images(self, client, seller_token, product):
        self._add_urls(client, seller_token, product["id"], 5)
        r = client.post(
            f"/api/products/{product['id']}/images",
            json={"url": "https://example.com/overflow.jpg"},
            headers=AUTH(seller_token),
        )
        assert r.status_code == 400, r.text

    def test_reorder_and_set_cover_image(self, client, seller_token, product):
        ids = self._add_urls(client, seller_token, product["id"], 3)
        r = client.put(
            f"/api/products/{product['id']}/images/reorder",
            json={"image_ids": list(reversed(ids)), "primary_image_id": ids[1]},
            headers=AUTH(seller_token),
        )
        assert r.status_code == 200, r.text
        ordered = r.json()
        assert ordered[0]["id"] == ids[1]
        assert [image["sort_order"] for image in ordered] == [0, 1, 2]

        listing = client.get(f"/api/products/{product['id']}/images")
        assert listing.status_code == 200
        assert [image["id"] for image in listing.json()] == [image["id"] for image in ordered]

    def test_reorder_rejects_foreign_image_ids(self, client, seller_token, product, category):
        ids = self._add_urls(client, seller_token, product["id"], 1)
        other = make_product(client, seller_token, category)
        foreign = self._add_urls(client, seller_token, other["id"], 1)
        r = client.put(
            f"/api/products/{product['id']}/images/reorder",
            json={"image_ids": ids + foreign},
            headers=AUTH(seller_token),
        )
        assert r.status_code == 400, r.text

    def test_gallery_mutations_are_owner_only(self, client, seller_token, product):
        other_seller = register(
            client, f"other-seller-{uuid.uuid4().hex[:6]}@test.com", role="seller"
        )
        r = client.post(
            f"/api/products/{product['id']}/images",
            json={"url": "https://example.com/nope.jpg"},
            headers=AUTH(other_seller),
        )
        assert r.status_code == 403, r.text

    def test_public_gallery_accepts_stale_token(self, client, seller_token, product):
        self._add_urls(client, seller_token, product["id"], 1)
        r = client.get(
            f"/api/products/{product['id']}/images",
            headers={"Authorization": "Bearer stale-or-invalid-token"},
        )
        assert r.status_code == 200, r.text
        assert len(r.json()) == 1


# ---------------------------------------------------------------------------
# 3. Reviews: optional text + images, moderation aggregate
# ---------------------------------------------------------------------------

class TestReviewImages:
    def test_review_without_text_persists_images(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        buy(client, customer_token, product)

        upload = client.post(
            f"/api/products/{product['id']}/reviews/images",
            files={"file": png_upload()},
            headers=AUTH(customer_token),
        )
        assert upload.status_code == 201, upload.text
        url = upload.json()["url"]
        assert url.startswith("/uploads/")

        created = client.post(
            f"/api/products/{product['id']}/reviews",
            json={"rating": 5, "image_urls": [url]},
            headers=AUTH(customer_token),
        )
        assert created.status_code == 201, created.text
        review = created.json()
        assert review["comment"] is None
        assert review["moderation_status"] == "pending"
        assert [image["url"] for image in review["images"]] == [url]

        # Author still sees their pending review with its images.
        mine = client.get(
            f"/api/products/{product['id']}/reviews", headers=AUTH(customer_token)
        )
        assert mine.status_code == 200
        assert any(item["id"] == review["id"] for item in mine.json())

        # Approving publishes the review and updates the product aggregate.
        moderate = client.post(
            f"/api/admin/reviews/{review['id']}/moderate",
            json={"action": "approve"},
            headers=AUTH(admin_token),
        )
        assert moderate.status_code == 200, moderate.text
        refreshed = client.get(f"/api/products/{product['id']}").json()
        assert as_decimal(refreshed["rating"]) == Decimal("5.00")
        assert refreshed["review_count"] == 1

        public = client.get(f"/api/products/{product['id']}/reviews").json()
        assert len(public) == 1
        assert public[0]["images"][0]["url"] == url

    def test_review_image_upload_requires_purchase(
        self, client, seller_token, customer_token, category
    ):
        product = make_product(client, seller_token, category)
        r = client.post(
            f"/api/products/{product['id']}/reviews/images",
            files={"file": png_upload()},
            headers=AUTH(customer_token),
        )
        assert r.status_code == 400, r.text

    def test_review_rejects_more_than_five_images(
        self, client, seller_token, customer_token, category
    ):
        product = make_product(client, seller_token, category)
        buy(client, customer_token, product)
        r = client.post(
            f"/api/products/{product['id']}/reviews",
            json={
                "rating": 4,
                "image_urls": [f"https://example.com/review-{i}.jpg" for i in range(6)],
            },
            headers=AUTH(customer_token),
        )
        assert r.status_code == 422, r.text


# ---------------------------------------------------------------------------
# 4. Catalog requests (seller proposes, admin approves)
# ---------------------------------------------------------------------------

class TestCatalogRequests:
    def test_seller_request_and_admin_approval_creates_category(
        self, client, seller_token, admin_token, category
    ):
        name = f"Home & Kitchen {uuid.uuid4().hex[:6]}"
        created = client.post(
            "/api/catalog-requests",
            json={"request_type": "category", "name": name, "description": "Cookware"},
            headers=AUTH(seller_token),
        )
        assert created.status_code == 201, created.text
        request = created.json()
        assert request["status"] == "pending"
        assert request["requested_by_name"] == "Test Seller"

        # Duplicate pending request (case-insensitive) is rejected.
        duplicate = client.post(
            "/api/catalog-requests",
            json={"request_type": "category", "name": name.upper()},
            headers=AUTH(seller_token),
        )
        assert duplicate.status_code == 409, duplicate.text

        # Sellers cannot self-approve.
        forbidden = client.post(
            f"/api/catalog-requests/{request['id']}/review",
            json={"action": "approve"},
            headers=AUTH(seller_token),
        )
        assert forbidden.status_code == 403, forbidden.text

        approved = client.post(
            f"/api/catalog-requests/{request['id']}/review",
            json={"action": "approve", "review_note": "Looks good"},
            headers=AUTH(admin_token),
        )
        assert approved.status_code == 200, approved.text
        body = approved.json()
        assert body["status"] == "approved"
        assert body["created_category_id"]
        assert body["review_note"] == "Looks good"

        # The new category is immediately selectable.
        categories = client.get("/api/categories").json()
        assert any(item["id"] == body["created_category_id"] for item in categories)

        # Reviewing twice is a conflict.
        again = client.post(
            f"/api/catalog-requests/{request['id']}/review",
            json={"action": "reject"},
            headers=AUTH(admin_token),
        )
        assert again.status_code == 409, again.text

    def test_request_for_existing_taxonomy_is_rejected(
        self, client, seller_token, category
    ):
        r = client.post(
            "/api/catalog-requests",
            json={"request_type": "category", "name": category["name"]},
            headers=AUTH(seller_token),
        )
        assert r.status_code == 409, r.text

    def test_rejection_records_note(self, client, seller_token, admin_token):
        created = client.post(
            "/api/catalog-requests",
            json={"request_type": "brand", "name": f"Brand {uuid.uuid4().hex[:6]}"},
            headers=AUTH(seller_token),
        )
        assert created.status_code == 201, created.text
        rejected = client.post(
            f"/api/catalog-requests/{created.json()['id']}/review",
            json={"action": "reject", "review_note": "Already covered"},
            headers=AUTH(admin_token),
        )
        assert rejected.status_code == 200, rejected.text
        assert rejected.json()["status"] == "rejected"
        assert rejected.json()["created_brand_id"] is None

    def test_sellers_only_see_their_own_requests(self, client, seller_token):
        other_seller = register(
            client, f"seller-{uuid.uuid4().hex[:6]}@test.com", role="seller"
        )
        name = f"Private Brand {uuid.uuid4().hex[:6]}"
        r = client.post(
            "/api/catalog-requests",
            json={"request_type": "brand", "name": name},
            headers=AUTH(seller_token),
        )
        assert r.status_code == 201, r.text

        mine = client.get("/api/catalog-requests", headers=AUTH(other_seller))
        assert mine.status_code == 200
        assert all(item["name"] != name for item in mine.json())


# ---------------------------------------------------------------------------
# 5. Seller inventory adjustments
# ---------------------------------------------------------------------------

class TestSellerInventory:
    def test_seller_can_adjust_own_stock_and_negative_is_blocked(
        self, client, seller_token, product
    ):
        added = client.post(
            f"/api/inventory/products/{product['id']}/adjust",
            json={"quantity": 10, "note": "restock"},
            headers=AUTH(seller_token),
        )
        assert added.status_code == 200, added.text
        assert added.json()["physical_stock"] == 110

        removed = client.post(
            f"/api/inventory/products/{product['id']}/adjust",
            json={"quantity": -5},
            headers=AUTH(seller_token),
        )
        assert removed.status_code == 200, removed.text
        assert removed.json()["physical_stock"] == 105

        movements = client.get(
            f"/api/inventory/products/{product['id']}/movements",
            headers=AUTH(seller_token),
        )
        assert movements.status_code == 200
        assert len(movements.json()) >= 2

    def test_seller_adjustment_cannot_go_negative(self, client, seller_token, product):
        # Kept separate: the service rolls the session back on rejection, which
        # would otherwise discard the fixture rows for the rest of the test.
        too_many = client.post(
            f"/api/inventory/products/{product['id']}/adjust",
            json={"quantity": -9999},
            headers=AUTH(seller_token),
        )
        assert too_many.status_code == 400, too_many.text

    def test_seller_cannot_adjust_another_sellers_stock(self, client, product):
        other_seller = register(
            client, f"other-{uuid.uuid4().hex[:6]}@test.com", role="seller"
        )
        r = client.post(
            f"/api/inventory/products/{product['id']}/adjust",
            json={"quantity": 1},
            headers=AUTH(other_seller),
        )
        assert r.status_code == 403, r.text

    def test_set_stock_below_reserved_is_rejected(
        self, client, seller_token, customer_token, product
    ):
        add_to_cart(client, customer_token, product["id"], 5)
        q_r = client.post(
            "/api/orders/quote",
            json={"shipping_method": "standard", "shipping_address": "1 Test Street, Testville"},
            headers=AUTH(customer_token),
        )
        assert q_r.status_code == 200, q_r.text
        created = client.post(
            "/api/orders/create",
            json={
                "shipping_address": "1 Test Street, Testville",
                "payment_method": "cod",
                "quote_id": q_r.json()["quote_id"],
            },
            headers=AUTH(customer_token),
        )
        assert created.status_code == 201, created.text
        reserved = client.get(
            f"/api/inventory/products/{product['id']}", headers=AUTH(seller_token)
        ).json()["reserved_stock"]
        assert reserved > 0

        r = client.put(
            f"/api/inventory/products/{product['id']}",
            json={"physical_stock": 0, "low_stock_threshold": 5},
            headers=AUTH(seller_token),
        )
        assert r.status_code == 400, r.text


# ---------------------------------------------------------------------------
# 6. Buy Now cart semantics
# ---------------------------------------------------------------------------

class TestBuyNow:
    def test_buy_now_sets_quantity_without_duplicating_line(
        self, client, seller_token, customer_token, category
    ):
        product = make_product(client, seller_token, category, stock=10)
        add_to_cart(client, customer_token, product["id"], 3)

        r = client.post(
            "/api/cart/buy-now",
            json={"product_id": product["id"], "quantity": 1},
            headers=AUTH(customer_token),
        )
        assert r.status_code == 200, r.text
        cart = r.json()
        lines = [item for item in cart["items"] if item["product_id"] == product["id"]]
        assert len(lines) == 1
        assert lines[0]["quantity"] == 1

    def test_buy_now_respects_stock(self, client, seller_token, customer_token, category):
        product = make_product(client, seller_token, category, stock=2)
        r = client.post(
            "/api/cart/buy-now",
            json={"product_id": product["id"], "quantity": 3},
            headers=AUTH(customer_token),
        )
        assert r.status_code == 400, r.text

    def test_buy_now_requires_auth(self, client, product):
        r = client.post(
            "/api/cart/buy-now",
            json={"product_id": product["id"], "quantity": 1},
        )
        assert r.status_code == 401, r.text


# ---------------------------------------------------------------------------
# 7. Public browsing with stale tokens + CORS on failures
# ---------------------------------------------------------------------------

class TestPublicBrowsingAndCors:
    def test_products_list_works_without_or_with_stale_token(self, client, product):
        anonymous = client.get("/api/products", params={"sort": "rating", "limit": 8})
        assert anonymous.status_code == 200, anonymous.text

        stale = client.get(
            "/api/products",
            params={"sort": "rating", "limit": 8},
            headers={"Authorization": "Bearer stale-or-invalid-token"},
        )
        assert stale.status_code == 200, stale.text

    def test_product_detail_works_without_auth(self, client, product):
        r = client.get(f"/api/products/{product['id']}")
        assert r.status_code == 200, r.text

    def test_protected_endpoint_still_rejects_bad_token(self, client):
        r = client.get(
            "/api/cart", headers={"Authorization": "Bearer stale-or-invalid-token"}
        )
        assert r.status_code == 401, r.text

    def test_preflight_allows_configured_origin(self, client):
        r = client.options(
            "/api/products",
            headers={
                "Origin": ALLOWED_ORIGIN,
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "authorization",
            },
        )
        assert r.status_code == 200, r.text
        assert r.headers["access-control-allow-origin"] == ALLOWED_ORIGIN
        assert r.headers["access-control-allow-credentials"] == "true"

    def test_auth_failure_carries_cors_header(self, client):
        r = client.post(
            "/api/auth/login",
            json={"email": "nobody@test.com", "password": "wrong-password"},
            headers={"Origin": ALLOWED_ORIGIN},
        )
        assert r.status_code == 401, r.text
        assert r.headers.get("access-control-allow-origin") == ALLOWED_ORIGIN

    def test_unconfigured_origin_is_not_echoed(self, client):
        r = client.get("/api/products", headers={"Origin": "http://evil.example"})
        assert r.status_code == 200
        assert "access-control-allow-origin" not in r.headers
