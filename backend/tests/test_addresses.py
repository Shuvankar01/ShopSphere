"""Phase 20G.2 — PostgreSQL integration tests for Address Book ownership,
validation, default-address invariant, soft-deactivation checkout blocking,
quote invalidation on edit, and immutable historical order snapshots."""
import json
import uuid


def _auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _register(client, email: str, full_name: str = "Address User") -> str:
    r = client.post(
        "/api/auth/register",
        json={
            "full_name": full_name,
            "email": email,
            "password": "Password123!",
            "role": "customer",
        },
    )
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


class TestAddressBookPhase20G2:
    def test_owner_isolation_and_invalid_id(self, client, customer_token):
        other_token = _register(client, f"other_{uuid.uuid4().hex[:6]}@test.com", "Other User")

        create_res = client.post(
            "/api/addresses",
            json={
                "label": "Home",
                "recipient_name": "Primary User",
                "line1": "10 Owner St",
                "city": "Pune",
                "postal_code": "411001",
                "country": "India",
                "is_default": True,
            },
            headers=_auth(customer_token),
        )
        assert create_res.status_code == 201
        addr_id = create_res.json()["id"]

        # Customer B cannot read, update, set default, or delete Customer A's address
        assert client.get(f"/api/addresses/{addr_id}", headers=_auth(other_token)).status_code == 404
        assert (
            client.put(
                f"/api/addresses/{addr_id}",
                json={"line1": "Hijacked"},
                headers=_auth(other_token),
            ).status_code
            == 404
        )
        assert (
            client.put(f"/api/addresses/{addr_id}/default", headers=_auth(other_token)).status_code
            == 404
        )
        assert client.delete(f"/api/addresses/{addr_id}", headers=_auth(other_token)).status_code == 404

        # Unknown address ID returns 404 safely
        assert client.get("/api/addresses/nonexistent-id", headers=_auth(customer_token)).status_code == 404

    def test_crud_whitespace_validation_and_single_default_invariant(self, client, customer_token):
        # Whitespace-only required fields fail validation
        bad = client.post(
            "/api/addresses",
            json={
                "label": "Home",
                "recipient_name": "   ",
                "line1": "10 Valid St",
                "city": "Pune",
                "postal_code": "411001",
                "country": "India",
            },
            headers=_auth(customer_token),
        )
        assert bad.status_code == 422

        # Create address 1 (default) with leading/trailing whitespace -> normalized
        a1 = client.post(
            "/api/addresses",
            json={
                "label": "  Home ",
                "recipient_name": "  Asha Rao  ",
                "line1": " 11 First St ",
                "line2": "   ",
                "city": " Bengaluru ",
                "state": " Karnataka ",
                "postal_code": " 560001 ",
                "country": " India ",
                "is_default": True,
            },
            headers=_auth(customer_token),
        )
        assert a1.status_code == 201
        a1_data = a1.json()
        assert a1_data["recipient_name"] == "Asha Rao"
        assert a1_data["line2"] is None
        assert a1_data["is_default"] is True

        # Create address 2 as default -> address 1 is no longer default
        a2 = client.post(
            "/api/addresses",
            json={
                "label": "Work",
                "recipient_name": "Asha Rao",
                "line1": "22 Work Ave",
                "city": "Bengaluru",
                "postal_code": "560025",
                "country": "India",
                "is_default": True,
            },
            headers=_auth(customer_token),
        )
        assert a2.status_code == 201
        a2_id = a2.json()["id"]

        listed = client.get("/api/addresses", headers=_auth(customer_token)).json()
        defaults = [x for x in listed if x["is_default"]]
        assert len(defaults) == 1
        assert defaults[0]["id"] == a2_id

        # Toggle default back to address 1
        swapped = client.put(f"/api/addresses/{a1_data['id']}/default", headers=_auth(customer_token))
        assert swapped.status_code == 200
        assert swapped.json()["is_default"] is True

        listed2 = client.get("/api/addresses", headers=_auth(customer_token)).json()
        defaults2 = [x for x in listed2 if x["is_default"]]
        assert len(defaults2) == 1
        assert defaults2[0]["id"] == a1_data["id"]

    def test_deactivated_address_blocked_from_checkout_and_preserves_order_snapshot(
        self, client, seller_token, customer_token, category
    ):
        # Create product & add to cart
        p_res = client.post(
            "/api/products",
            json={
                "name": "Address Snapshot Product",
                "description": "Item for address snapshot verification",
                "price": "500.00",
                "stock": 10,
                "category_id": category["id"],
            },
            headers=_auth(seller_token),
        )
        assert p_res.status_code == 201
        prod_id = p_res.json()["id"]

        add_res = client.post(
            "/api/cart/add",
            json={"product_id": prod_id, "quantity": 1},
            headers=_auth(customer_token),
        )
        assert add_res.status_code == 200

        # Create saved address
        a_res = client.post(
            "/api/addresses",
            json={
                "label": "Home",
                "recipient_name": "Snapshot Customer",
                "line1": "100 Original Snapshot Rd",
                "city": "Chennai",
                "state": "Tamil Nadu",
                "postal_code": "600001",
                "country": "India",
                "is_default": True,
            },
            headers=_auth(customer_token),
        )
        assert a_res.status_code == 201
        addr_id = a_res.json()["id"]

        # Issue quote and place order
        q1 = client.post(
            "/api/orders/quote",
            json={"shipping_method": "standard", "shipping_address_id": addr_id},
            headers=_auth(customer_token),
        )
        assert q1.status_code == 200
        o1 = client.post(
            "/api/orders/create",
            json={
                "shipping_address_id": addr_id,
                "shipping_method": "standard",
                "payment_method": "card",
                "quote_id": q1.json()["quote_id"],
            },
            headers=_auth(customer_token),
        )
        assert o1.status_code == 201
        order_id = o1.json()["id"]

        # Re-add item to cart, quote with same address, then EDIT the address -> old quote invalid
        client.post(
            "/api/cart/add",
            json={"product_id": prod_id, "quantity": 1},
            headers=_auth(customer_token),
        )
        q2 = client.post(
            "/api/orders/quote",
            json={"shipping_method": "standard", "shipping_address_id": addr_id},
            headers=_auth(customer_token),
        )
        assert q2.status_code == 200

        edit_res = client.put(
            f"/api/addresses/{addr_id}",
            json={"line1": "200 Edited Rd"},
            headers=_auth(customer_token),
        )
        assert edit_res.status_code == 200

        stale_order = client.post(
            "/api/orders/create",
            json={
                "shipping_address_id": addr_id,
                "shipping_method": "standard",
                "payment_method": "card",
                "quote_id": q2.json()["quote_id"],
            },
            headers=_auth(customer_token),
        )
        assert stale_order.status_code == 400
        assert "Shipping destination has changed" in stale_order.json()["detail"]

        # Soft-delete the address -> blocked from quote, create, get, update, set-default
        del_res = client.delete(f"/api/addresses/{addr_id}", headers=_auth(customer_token))
        assert del_res.status_code == 204
        assert client.get(f"/api/addresses/{addr_id}", headers=_auth(customer_token)).status_code == 404
        assert (
            client.put(f"/api/addresses/{addr_id}/default", headers=_auth(customer_token)).status_code
            == 404
        )
        assert (
            client.post(
                "/api/orders/quote",
                json={"shipping_method": "standard", "shipping_address_id": addr_id},
                headers=_auth(customer_token),
            ).status_code
            == 400
        )

        # Historical order still retains the original snapshot!
        hist = client.get(f"/api/orders/{order_id}", headers=_auth(customer_token))
        assert hist.status_code == 200
        snap = json.loads(hist.json()["shipping_address_snapshot"])
        assert snap["line1"] == "100 Original Snapshot Rd"
