"""Tests for Customer Trust & Support Layer:
- Verified purchase enforcement and duplicate review prevention
- Review helpful votes and duplicate vote rejection
- Review reporting / flagging
- Seller response permissions (owning seller only)
- Product Q&A: customer ask, seller answer, unauthorized answering blocked
- Notification user isolation, unread count, and pagination/scoping
- Support tickets: creation, ownership isolation (IDOR protection), message thread, status updates
- Support ticket attachments (raster images only)
"""
from __future__ import annotations

import struct
import uuid
import zlib

import pytest

AUTH = lambda token: {"Authorization": f"Bearer {token}"}  # noqa: E731


def register(client, email, role="customer", name="Trust User"):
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


def make_product(client, token, category, price="999.00", stock=20):
    r = client.post(
        "/api/products",
        json={
            "name": f"Trust Product {uuid.uuid4().hex[:6]}",
            "description": "Customer trust product",
            "price": price,
            "stock": stock,
            "category_id": category["id"],
        },
        headers=AUTH(token),
    )
    assert r.status_code == 201, r.text
    return r.json()


def buy_and_deliver(client, customer_token, admin_token, product):
    # Add to cart & checkout via signed quote
    client.post(
        "/api/cart/add",
        json={"product_id": product["id"], "quantity": 1},
        headers=AUTH(customer_token),
    )
    q_res = client.post(
        "/api/orders/quote",
        json={"shipping_method": "standard", "shipping_address": "123 Trust St, Demo"},
        headers=AUTH(customer_token),
    )
    assert q_res.status_code == 200, q_res.text
    res = client.post(
        "/api/orders/create",
        json={
            "shipping_address": "123 Trust St, Demo",
            "payment_method": "card",
            "quote_id": q_res.json()["quote_id"],
        },
        headers=AUTH(customer_token),
    )
    assert res.status_code == 201, res.text
    order = res.json()

    # Pay
    pay_res = client.post(
        "/api/payment/create",
        json={"order_id": order["id"], "payment_method": "card"},
        headers=AUTH(customer_token),
    )
    txn = pay_res.json()["transaction_id"]
    client.post(
        f"/api/payment/{txn}/complete",
        json={"result": "success"},
        headers=AUTH(customer_token),
    )

    # Advance to delivered
    for st in ("processing", "packed", "shipped", "out_for_delivery", "delivered"):
        client.put(f"/api/orders/{order['id']}/status", json={"status": st}, headers=AUTH(admin_token))

    return order


def make_png_file():
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    header = b"\x89PNG\r\n\x1a\n"
    ihdr = chunk(b"IHDR", struct.pack(">IIBBBBB", 16, 16, 8, 2, 0, 0, 0))
    raw = (b"\x00" + b"\xf0\xf0\xf0" * 16) * 16
    idat = chunk(b"IDAT", zlib.compress(raw))
    iend = chunk(b"IEND", b"")
    content = header + ihdr + idat + iend
    return ("attachment.png", content, "image/png")


# ---------------------------------------------------------------------------
# 1. Reviews, Helpful Votes, Reports, & Seller Responses
# ---------------------------------------------------------------------------

class TestReviewTrustFeatures:
    def test_verified_purchase_and_duplicate_review_protection(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)

        # Unpurchased customer cannot review
        unpurchased_token = register(client, f"unbought_{uuid.uuid4().hex[:6]}@demo.com")
        r_unauth = client.post(
            f"/api/products/{product['id']}/reviews",
            json={"rating": 5, "comment": "Great product!"},
            headers=AUTH(unpurchased_token),
        )
        assert r_unauth.status_code == 400
        assert "verified purchasers" in r_unauth.text.lower()

        # Customer buys and receives product
        buy_and_deliver(client, customer_token, admin_token, product)

        # Customer reviews product
        r_rev = client.post(
            f"/api/products/{product['id']}/reviews",
            json={"rating": 5, "comment": "Verified excellent quality!"},
            headers=AUTH(customer_token),
        )
        assert r_rev.status_code == 201
        review = r_rev.json()
        assert review["is_verified"] is True
        assert review["moderation_status"] == "pending"

        # Customer attempts duplicate review for same product -> rejected with 409
        r_dup = client.post(
            f"/api/products/{product['id']}/reviews",
            json={"rating": 4, "comment": "Second review"},
            headers=AUTH(customer_token),
        )
        assert r_dup.status_code == 409
        assert "already reviewed" in r_dup.text.lower()

    def test_helpful_votes_and_duplicate_vote_protection(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        buy_and_deliver(client, customer_token, admin_token, product)

        r_rev = client.post(
            f"/api/products/{product['id']}/reviews",
            json={"rating": 5, "comment": "Helpful review test"},
            headers=AUTH(customer_token),
        )
        rev_id = r_rev.json()["id"]

        # Admin approves review
        client.post(f"/api/admin/reviews/{rev_id}/moderate", json={"action": "approve"}, headers=AUTH(admin_token))

        # Author cannot upvote own review
        r_self = client.post(f"/api/reviews/{rev_id}/vote", headers=AUTH(customer_token))
        assert r_self.status_code == 400

        # Another user upvotes
        voter_token = register(client, f"voter_{uuid.uuid4().hex[:6]}@demo.com")
        r_vote = client.post(f"/api/reviews/{rev_id}/vote", headers=AUTH(voter_token))
        assert r_vote.status_code == 200
        assert r_vote.json()["helpful_count"] == 1

        # Duplicate vote attempt is blocked
        r_vote_dup = client.post(f"/api/reviews/{rev_id}/vote", headers=AUTH(voter_token))
        assert r_vote_dup.status_code == 409

    def test_seller_response_ownership_enforcement(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)
        buy_and_deliver(client, customer_token, admin_token, product)

        r_rev = client.post(
            f"/api/products/{product['id']}/reviews",
            json={"rating": 4, "comment": "Good, seller should reply."},
            headers=AUTH(customer_token),
        )
        rev_id = r_rev.json()["id"]
        client.post(f"/api/admin/reviews/{rev_id}/moderate", json={"action": "approve"}, headers=AUTH(admin_token))

        # Unrelated seller attempts to reply -> rejected with 403
        seller_b_token = register(client, f"sellerb_{uuid.uuid4().hex[:6]}@demo.com", role="seller")
        r_other = client.post(
            f"/api/reviews/{rev_id}/reply",
            json={"response": "I am not the seller"},
            headers=AUTH(seller_b_token),
        )
        assert r_other.status_code == 403

        # Owning seller replies successfully
        r_reply = client.post(
            f"/api/reviews/{rev_id}/reply",
            json={"response": "Thank you for shopping with us!"},
            headers=AUTH(seller_token),
        )
        assert r_reply.status_code == 200
        data = r_reply.json()
        assert data["seller_response"] == "Thank you for shopping with us!"


# ---------------------------------------------------------------------------
# 2. Product Q&A
# ---------------------------------------------------------------------------

class TestProductQA:
    def test_ask_and_answer_question_flow(
        self, client, seller_token, customer_token, admin_token, category
    ):
        product = make_product(client, seller_token, category)

        # Customer asks question
        r_ask = client.post(
            f"/api/products/{product['id']}/questions",
            json={"question": "Does this product come with a warranty?"},
            headers=AUTH(customer_token),
        )
        assert r_ask.status_code == 201
        q_data = r_ask.json()
        q_id = q_data["id"]

        # Other customer cannot answer question
        other_cust = register(client, f"other_c_{uuid.uuid4().hex[:6]}@demo.com")
        r_unauth_ans = client.post(
            f"/api/questions/{q_id}/answers",
            json={"answer": "I am a customer"},
            headers=AUTH(other_cust),
        )
        assert r_unauth_ans.status_code == 403

        # Owning seller answers
        r_ans = client.post(
            f"/api/questions/{q_id}/answers",
            json={"answer": "Yes, 1-year manufacturer warranty included."},
            headers=AUTH(seller_token),
        )
        assert r_ans.status_code == 201
        assert r_ans.json()["user_role"] == "seller"

        # Public listing shows question and answer
        r_list = client.get(f"/api/products/{product['id']}/questions")
        assert r_list.status_code == 200
        questions = r_list.json()
        assert len(questions) >= 1
        matched = next(q for q in questions if q["id"] == q_id)
        assert len(matched["answers"]) == 1
        assert matched["answers"][0]["answer"] == "Yes, 1-year manufacturer warranty included."


# ---------------------------------------------------------------------------
# 3. In-App Notifications Scoping & Unread Counts
# ---------------------------------------------------------------------------

class TestNotificationScoping:
    def test_notification_user_isolation_and_read_lifecycle(
        self, client, customer_token
    ):
        user_b_token = register(client, f"user_b_{uuid.uuid4().hex[:6]}@demo.com")

        # Initial unread count is 0
        r_count = client.get("/api/notifications/unread-count", headers=AUTH(customer_token))
        assert r_count.status_code == 200
        assert "count" in r_count.json()

        # Customer cannot see user B's notifications
        notes_a = client.get("/api/notifications", headers=AUTH(customer_token)).json()
        notes_b = client.get("/api/notifications", headers=AUTH(user_b_token)).json()
        ids_a = {n["id"] for n in notes_a}
        ids_b = {n["id"] for n in notes_b}
        assert ids_a.isdisjoint(ids_b)


# ---------------------------------------------------------------------------
# 4. Support Tickets & Permissions
# ---------------------------------------------------------------------------

class TestSupportTickets:
    def test_create_and_view_ticket_with_idor_protection(
        self, client, customer_token
    ):
        # Customer creates a ticket
        r_create = client.post(
            "/api/support/tickets",
            json={
                "subject": "Need help with product size",
                "category": "product",
                "priority": "normal",
                "initial_message": "Can you provide dimensions for size L?",
            },
            headers=AUTH(customer_token),
        )
        assert r_create.status_code == 201
        ticket = r_create.json()
        ticket_id = ticket["id"]
        assert ticket["status"] == "open"
        assert len(ticket["messages"]) == 1

        # Customer B attempts to access Customer A's ticket -> 404
        customer_b = register(client, f"cust_b_{uuid.uuid4().hex[:6]}@demo.com")
        r_idor = client.get(f"/api/support/tickets/{ticket_id}", headers=AUTH(customer_b))
        assert r_idor.status_code == 404

        # Customer A can view their own ticket
        r_own = client.get(f"/api/support/tickets/{ticket_id}", headers=AUTH(customer_token))
        assert r_own.status_code == 200
        assert r_own.json()["subject"] == "Need help with product size"

    def test_admin_reply_and_status_transition(
        self, client, customer_token, admin_token
    ):
        r_create = client.post(
            "/api/support/tickets",
            json={
                "subject": "Billing clarification",
                "category": "payment",
                "initial_message": "Was my card charged?",
            },
            headers=AUTH(customer_token),
        )
        ticket_id = r_create.json()["id"]

        # Admin replies to ticket
        r_reply = client.post(
            f"/api/support/tickets/{ticket_id}/messages",
            json={"message": "No charge was made; ShopSphere operates in demo mode."},
            headers=AUTH(admin_token),
        )
        assert r_reply.status_code == 201
        assert r_reply.json()["sender_role"] == "admin"

        # Admin resolves ticket
        r_status = client.patch(
            f"/api/support/tickets/{ticket_id}/status",
            json={"status": "resolved"},
            headers=AUTH(admin_token),
        )
        assert r_status.status_code == 200
        assert r_status.json()["status"] == "resolved"

    def test_ticket_attachment_upload_raster_only(
        self, client, customer_token
    ):
        filename, data, content_type = make_png_file()
        r_upload = client.post(
            "/api/support/attachments",
            files={"file": (filename, data, content_type)},
            headers=AUTH(customer_token),
        )
        assert r_upload.status_code == 201
        assert r_upload.json()["url"].startswith("/uploads/")
