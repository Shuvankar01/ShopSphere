"""Tests for Phase 20E.2: Variant-aware cart, checkout, stock reservation, and order item snapshots."""
import json
from decimal import Decimal


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def _checkout(client, headers, payload):
    p = dict(payload)
    if "quote_id" not in p:
        q_r = client.post(
            "/api/orders/quote",
            json={
                "shipping_method": p.get("shipping_method", "standard"),
                "shipping_address": p.get("shipping_address"),
                "shipping_address_id": p.get("shipping_address_id"),
            },
            headers=headers,
        )
        if q_r.status_code != 200:
            return q_r
        p["quote_id"] = q_r.json().get("quote_id")
    return client.post("/api/orders/create", json=p, headers=headers)


class TestVariantCartCheckout:
    def test_cart_requires_variant_when_active_variants_exist(
        self, client, seller_token, customer_token, category
    ):
        sh = _auth(seller_token)
        ch = _auth(customer_token)

        # Create product with variants
        r = client.post(
            "/api/products",
            json={
                "name": "Variant Sweater",
                "description": "Wool sweater with variants",
                "price": "100.00",
                "stock": 10,
                "category_id": category["id"],
            },
            headers=sh,
        )
        assert r.status_code == 201
        pid = r.json()["id"]

        v1 = client.post(
            f"/api/products/{pid}/variants",
            json={"name": "Small / Red", "sku": "SW-S-RED", "stock": 5, "price_override": "110.00"},
            headers=sh,
        ).json()

        # Attempting to add without variant_id is rejected
        r = client.post("/api/cart/add", json={"product_id": pid, "quantity": 1}, headers=ch)
        assert r.status_code == 400
        assert "select an option" in r.json()["detail"].lower()

        # Attempting with invalid variant_id is rejected
        r = client.post(
            "/api/cart/add",
            json={"product_id": pid, "variant_id": "nonexistent-var-id", "quantity": 1},
            headers=ch,
        )
        assert r.status_code == 400

        # Adding with correct variant_id succeeds and captures price_override
        r = client.post(
            "/api/cart/add",
            json={"product_id": pid, "variant_id": v1["id"], "quantity": 1},
            headers=ch,
        )
        assert r.status_code == 200
        cart = r.json()
        assert len(cart["items"]) == 1
        item = cart["items"][0]
        assert item["variant_id"] == v1["id"]
        assert Decimal(str(item["unit_price"])) == Decimal("110.00")
        assert Decimal(str(cart["subtotal"])) == Decimal("110.00")

    def test_distinct_variants_create_separate_cart_lines_and_merge(
        self, client, seller_token, customer_token, category
    ):
        sh = _auth(seller_token)
        ch = _auth(customer_token)

        # Clear cart first
        r = client.get("/api/cart", headers=ch)
        for item in r.json().get("items", []):
            v_param = f"&variant_id={item['variant_id']}" if item.get("variant_id") else ""
            client.delete(f"/api/cart/remove?product_id={item['product_id']}{v_param}", headers=ch)

        r = client.post(
            "/api/products",
            json={
                "name": "Shoes",
                "description": "Shoes with variants",
                "price": "80.00",
                "stock": 10,
                "category_id": category["id"],
            },
            headers=sh,
        )
        pid = r.json()["id"]

        v_blue = client.post(
            f"/api/products/{pid}/variants",
            json={"name": "Size 9 Blue", "sku": "SHOE-9-BLU", "stock": 5, "price_override": "85.00"},
            headers=sh,
        ).json()
        v_red = client.post(
            f"/api/products/{pid}/variants",
            json={"name": "Size 10 Red", "sku": "SHOE-10-RED", "stock": 5, "price_override": "90.00"},
            headers=sh,
        ).json()

        # Add blue
        client.post(
            "/api/cart/add",
            json={"product_id": pid, "variant_id": v_blue["id"], "quantity": 1},
            headers=ch,
        )
        # Add red
        r = client.post(
            "/api/cart/add",
            json={"product_id": pid, "variant_id": v_red["id"], "quantity": 2},
            headers=ch,
        )
        assert r.status_code == 200
        cart = r.json()
        assert len(cart["items"]) == 2

        # Re-add blue (should merge quantity to 2)
        r = client.post(
            "/api/cart/add",
            json={"product_id": pid, "variant_id": v_blue["id"], "quantity": 1},
            headers=ch,
        )
        assert r.status_code == 200
        cart = r.json()
        assert len(cart["items"]) == 2
        blue_item = next(i for i in cart["items"] if i["variant_id"] == v_blue["id"])
        assert blue_item["quantity"] == 2
        # subtotal: 2 * 85.00 + 2 * 90.00 = 170 + 180 = 350.00
        assert Decimal(str(cart["subtotal"])) == Decimal("350.00")

    def test_variant_checkout_and_order_item_snapshot(
        self, client, seller_token, customer_token, category
    ):
        sh = _auth(seller_token)
        ch = _auth(customer_token)

        # Clear cart
        r = client.get("/api/cart", headers=ch)
        for item in r.json().get("items", []):
            v_param = f"&variant_id={item['variant_id']}" if item.get("variant_id") else ""
            client.delete(f"/api/cart/remove?product_id={item['product_id']}{v_param}", headers=ch)

        r = client.post(
            "/api/products",
            json={
                "name": "Jacket",
                "description": "Jacket with variants",
                "price": "200.00",
                "stock": 10,
                "category_id": category["id"],
            },
            headers=sh,
        )
        pid = r.json()["id"]

        v_attr = json.dumps({"Size": "XL", "Color": "Black"})
        v = client.post(
            f"/api/products/{pid}/variants",
            json={
                "name": "XL / Black",
                "sku": "JKT-XL-BLK",
                "stock": 5,
                "price_override": "220.00",
                "attributes": v_attr,
            },
            headers=sh,
        ).json()

        # Add to cart
        client.post(
            "/api/cart/add",
            json={"product_id": pid, "variant_id": v["id"], "quantity": 2},
            headers=ch,
        )

        # Checkout
        r = _checkout(
            client,
            ch,
            {
                "shipping_address": "123 Test St, Test City, TS 12345, India",
                "shipping_method": "standard",
                "payment_method": "card",
            },
        )
        assert r.status_code == 201, r.text
        order = r.json()
        assert len(order["items"]) == 1
        item = order["items"][0]
        assert item["variant_id"] == v["id"]
        assert item["variant_name"] == "XL / Black"
        assert item["variant_sku"] == "JKT-XL-BLK"
        assert item["variant_attributes"] == v_attr
        assert Decimal(str(item["price"])) == Decimal("220.00")
        assert item["quantity"] == 2

        # Verify variant stock decreased
        r = client.get(f"/api/products/{pid}")
        assert r.status_code == 200
        var_after = next(va for va in r.json()["variants"] if va["id"] == v["id"])
        assert var_after["stock"] == 3  # 5 - 2 = 3

    def test_non_variant_product_checkout_backwards_compatibility(
        self, client, seller_token, customer_token, category
    ):
        sh = _auth(seller_token)
        ch = _auth(customer_token)

        # Clear cart
        r = client.get("/api/cart", headers=ch)
        for item in r.json().get("items", []):
            v_param = f"&variant_id={item['variant_id']}" if item.get("variant_id") else ""
            client.delete(f"/api/cart/remove?product_id={item['product_id']}{v_param}", headers=ch)

        r = client.post(
            "/api/products",
            json={
                "name": "Standard Mug",
                "description": "Non-variant product",
                "price": "15.00",
                "stock": 20,
                "category_id": category["id"],
            },
            headers=sh,
        )
        pid = r.json()["id"]

        # Add to cart without variant_id
        r = client.post(
            "/api/cart/add",
            json={"product_id": pid, "quantity": 3},
            headers=ch,
        )
        assert r.status_code == 200
        cart = r.json()
        assert len(cart["items"]) == 1
        assert cart["items"][0]["variant_id"] is None
        assert Decimal(str(cart["subtotal"])) == Decimal("45.00")

        # Checkout
        r = _checkout(
            client,
            ch,
            {
                "shipping_address": "456 Mug Ave, Coffee City, CF 67890, India",
                "shipping_method": "standard",
                "payment_method": "card",
            },
        )
        assert r.status_code == 201, r.text
        order = r.json()
        assert len(order["items"]) == 1
        item = order["items"][0]
        assert item["variant_id"] is None
        assert item["variant_name"] is None
        assert Decimal(str(item["price"])) == Decimal("15.00")

    def test_cart_price_update_when_variant_price_changes(
        self, client, seller_token, customer_token, category
    ):
        sh = _auth(seller_token)
        ch = _auth(customer_token)

        # Clear cart
        r = client.get("/api/cart", headers=ch)
        for item in r.json().get("items", []):
            v_param = f"&variant_id={item['variant_id']}" if item.get("variant_id") else ""
            client.delete(f"/api/cart/remove?product_id={item['product_id']}{v_param}", headers=ch)

        r = client.post(
            "/api/products",
            json={
                "name": "Dynamic Price Item",
                "description": "Price changes test",
                "price": "50.00",
                "stock": 10,
                "category_id": category["id"],
            },
            headers=sh,
        )
        pid = r.json()["id"]

        v = client.post(
            f"/api/products/{pid}/variants",
            json={"name": "Option 1", "sku": "DYN-OPT-1", "stock": 10, "price_override": "60.00"},
            headers=sh,
        ).json()

        # Add to cart at 60.00
        client.post(
            "/api/cart/add",
            json={"product_id": pid, "variant_id": v["id"], "quantity": 1},
            headers=ch,
        )

        # Seller updates variant price override to 75.00
        client.put(
            f"/api/products/{pid}/variants/{v['id']}",
            json={"price_override": "75.00"},
            headers=sh,
        )

        # Customer views cart — subtotal and item unit_price must reflect updated 75.00
        r = client.get("/api/cart", headers=ch)
        assert r.status_code == 200
        cart = r.json()
        assert len(cart["items"]) == 1
        assert Decimal(str(cart["items"][0]["unit_price"])) == Decimal("75.00")
        assert Decimal(str(cart["subtotal"])) == Decimal("75.00")

    def test_stale_or_deleted_variant_rejected_at_checkout(
        self, client, seller_token, customer_token, category
    ):
        sh = _auth(seller_token)
        ch = _auth(customer_token)

        # Clear cart
        r = client.get("/api/cart", headers=ch)
        for item in r.json().get("items", []):
            v_param = f"&variant_id={item['variant_id']}" if item.get("variant_id") else ""
            client.delete(f"/api/cart/remove?product_id={item['product_id']}{v_param}", headers=ch)

        r = client.post(
            "/api/products",
            json={
                "name": "Archived Variant Item",
                "description": "Variant gets deleted test",
                "price": "30.00",
                "stock": 10,
                "category_id": category["id"],
            },
            headers=sh,
        )
        pid = r.json()["id"]

        v = client.post(
            f"/api/products/{pid}/variants",
            json={"name": "Discontinued", "sku": "DISC-VAR", "stock": 5},
            headers=sh,
        ).json()

        # Add to cart
        client.post(
            "/api/cart/add",
            json={"product_id": pid, "variant_id": v["id"], "quantity": 1},
            headers=ch,
        )

        # Seller deactivates variant
        client.put(
            f"/api/products/{pid}/variants/{v['id']}",
            json={"is_active": False},
            headers=sh,
        )

        # Checkout attempt MUST fail — cannot silently convert to base product
        r = _checkout(
            client,
            ch,
            {
                "shipping_address": "789 Stale St, City, ST 11111, India",
                "shipping_method": "standard",
                "payment_method": "card",
            },
        )
        assert r.status_code == 400
        assert "no longer available" in r.json()["detail"].lower()

    def test_order_cancellation_restores_stock_and_is_idempotent(
        self, client, seller_token, customer_token, category
    ):
        sh = _auth(seller_token)
        ch = _auth(customer_token)

        # Clear cart
        r = client.get("/api/cart", headers=ch)
        for item in r.json().get("items", []):
            v_param = f"&variant_id={item['variant_id']}" if item.get("variant_id") else ""
            client.delete(f"/api/cart/remove?product_id={item['product_id']}{v_param}", headers=ch)

        r = client.post(
            "/api/products",
            json={
                "name": "Cancel Test Jacket",
                "description": "Cancellation restore test",
                "price": "120.00",
                "stock": 10,
                "category_id": category["id"],
            },
            headers=sh,
        )
        pid = r.json()["id"]

        v = client.post(
            f"/api/products/{pid}/variants",
            json={"name": "Medium", "sku": "CAN-MED", "stock": 5},
            headers=sh,
        ).json()

        # Buy 2 units
        client.post(
            "/api/cart/add",
            json={"product_id": pid, "variant_id": v["id"], "quantity": 2},
            headers=ch,
        )
        r = _checkout(
            client,
            ch,
            {
                "shipping_address": "100 Cancel Rd, City, CR 22222, India",
                "shipping_method": "standard",
                "payment_method": "card",
            },
        )
        assert r.status_code == 201
        order_id = r.json()["id"]

        # Stock should be 3
        r = client.get(f"/api/products/{pid}")
        var_after = next(va for va in r.json()["variants"] if va["id"] == v["id"])
        assert var_after["stock"] == 3

        # Cancel order
        r = client.post(
            f"/api/orders/{order_id}/cancel",
            json={"reason": "change_of_mind", "explanation": "Cancelling my test order"},
            headers=ch,
        )
        assert r.status_code == 200

        # Variant stock should be restored to 5
        r = client.get(f"/api/products/{pid}")
        var_restored = next(va for va in r.json()["variants"] if va["id"] == v["id"])
        assert var_restored["stock"] == 5

        # Repeated cancellation attempt MUST fail (cannot restore stock twice)
        r = client.post(
            f"/api/orders/{order_id}/cancel",
            json={"reason": "change_of_mind"},
            headers=ch,
        )
        assert r.status_code == 400

        # Stock remains 5
        r = client.get(f"/api/products/{pid}")
        var_final = next(va for va in r.json()["variants"] if va["id"] == v["id"])
        assert var_final["stock"] == 5

    def test_variant_overselling_rejected(
        self, client, seller_token, customer_token, category
    ):
        sh = _auth(seller_token)
        ch = _auth(customer_token)

        # Clear cart
        r = client.get("/api/cart", headers=ch)
        for item in r.json().get("items", []):
            v_param = f"&variant_id={item['variant_id']}" if item.get("variant_id") else ""
            client.delete(f"/api/cart/remove?product_id={item['product_id']}{v_param}", headers=ch)

        r = client.post(
            "/api/products",
            json={
                "name": "Limited Stock Item",
                "description": "Overselling test",
                "price": "40.00",
                "stock": 2,
                "category_id": category["id"],
            },
            headers=sh,
        )
        pid = r.json()["id"]

        v = client.post(
            f"/api/products/{pid}/variants",
            json={"name": "Rare", "sku": "RARE-1", "stock": 2},
            headers=sh,
        ).json()

        # Attempt to add 3 units when only 2 available -> rejected
        r = client.post(
            "/api/cart/add",
            json={"product_id": pid, "variant_id": v["id"], "quantity": 3},
            headers=ch,
        )
        assert r.status_code == 400
        assert "insufficient stock" in r.json()["detail"].lower()

    def test_single_variant_deletion_prevents_silent_fallback_to_base_product(
        self, client, seller_token, customer_token, category
    ):
        """Phase 20E.3.1 Acceptance:
        1. Product has exactly one variant.
        2. Customer adds that variant to cart.
        3. Variant is deleted / deactivated.
        4. Customer attempts checkout -> MUST NOT silently buy base product.
           Must reject with clear error requiring cart update.
        """
        sh = _auth(seller_token)
        ch = _auth(customer_token)

        # Clear cart
        r = client.get("/api/cart", headers=ch)
        for item in r.json().get("items", []):
            v_param = f"&variant_id={item['variant_id']}" if item.get("variant_id") else ""
            client.delete(f"/api/cart/remove?product_id={item['product_id']}{v_param}", headers=ch)

        # Create product with 1 variant
        r = client.post(
            "/api/products",
            json={
                "name": "Single Variant Jacket",
                "description": "Product with only one variant",
                "price": "150.00",
                "stock": 10,
                "category_id": category["id"],
            },
            headers=sh,
        )
        assert r.status_code == 201
        pid = r.json()["id"]

        v = client.post(
            f"/api/products/{pid}/variants",
            json={"name": "Only Size Medium", "sku": "JACKET-M", "stock": 5, "price_override": "175.00"},
            headers=sh,
        ).json()
        vid = v["id"]

        # Customer adds the single variant to cart
        r = client.post(
            "/api/cart/add",
            json={"product_id": pid, "variant_id": vid, "quantity": 1},
            headers=ch,
        )
        assert r.status_code == 200
        cart = r.json()
        assert len(cart["items"]) == 1
        assert cart["items"][0]["variant_id"] == vid
        assert cart["items"][0]["variant_name"] == "Only Size Medium"

        # Seller deletes the variant via API (which triggers soft-deactivation because cart item references it)
        r = client.delete(f"/api/products/{pid}/variants/{vid}", headers=sh)
        assert r.status_code in (200, 204)

        # Verify variant is deactivated
        r = client.get(f"/api/products/{pid}")
        assert r.status_code == 200
        variants = r.json().get("variants", [])
        # If soft-deactivated, is_active is False
        for va in variants:
            if va["id"] == vid:
                assert va["is_active"] is False

        # Customer attempts checkout
        r = _checkout(
            client,
            ch,
            {
                "shipping_address": "123 Test St, Test City, TS 12345, India",
                "shipping_method": "standard",
                "payment_method": "card",
            },
        )
        # Checkout MUST fail! Not convert to base product at $150
        assert r.status_code == 400
        err_msg = r.json()["detail"].lower()
        assert "no longer available" in err_msg or "unavailable" in err_msg or "select an option" in err_msg

    def test_variant_hard_delete_set_null_retains_intent_and_rejects_checkout(
        self, client, seller_token, customer_token, category, db
    ):
        """Phase 20E.3.1 Acceptance:
        If ON DELETE SET NULL fires on cart_items.variant_id in the database,
        the cart item's persisted `variant_name` snapshot prevents silent conversion
        to base product purchase.
        """
        from sqlalchemy import select

        from app.models.cart import CartItem

        sh = _auth(seller_token)
        ch = _auth(customer_token)

        # Clear cart
        r = client.get("/api/cart", headers=ch)
        for item in r.json().get("items", []):
            v_param = f"&variant_id={item['variant_id']}" if item.get("variant_id") else ""
            client.delete(f"/api/cart/remove?product_id={item['product_id']}{v_param}", headers=ch)

        r = client.post(
            "/api/products",
            json={
                "name": "Cascade Fallback Watch",
                "description": "Watch with variant",
                "price": "200.00",
                "stock": 5,
                "category_id": category["id"],
            },
            headers=sh,
        )
        pid = r.json()["id"]

        v = client.post(
            f"/api/products/{pid}/variants",
            json={"name": "Leather Strap", "sku": "WATCH-LTHR", "stock": 5, "price_override": "250.00"},
            headers=sh,
        ).json()
        vid = v["id"]

        # Customer adds to cart
        r = client.post(
            "/api/cart/add",
            json={"product_id": pid, "variant_id": vid, "quantity": 1},
            headers=ch,
        )
        assert r.status_code == 200

        # Simulate ON DELETE SET NULL by nulling variant_id while keeping variant_name
        item = db.execute(
            select(CartItem).where(CartItem.product_id == pid)
        ).scalars().first()
        assert item is not None
        assert item.variant_name == "Leather Strap"
        item.variant_id = None
        db.flush()

        # Customer attempts checkout
        r = _checkout(
            client,
            ch,
            {
                "shipping_address": "456 Cascade Way, Cascade City, CS 45678, India",
                "shipping_method": "standard",
                "payment_method": "card",
            },
        )
        # Checkout MUST fail with clear message mentioning option is no longer available
        assert r.status_code == 400
        assert "no longer available" in r.json()["detail"].lower()

