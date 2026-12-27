"""Order service — atomic checkout with backend-authoritative totals, a
controlled order lifecycle, and DEMO payment coordination.

The frontend never supplies amounts: subtotal, coupon discount, tax, shipping
and the grand total are all computed here. Order creation, inventory
reservation, coupon usage recording and the cart clear share one transaction.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import unicodedata
from datetime import UTC, datetime, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal

from app.core.config import settings
from app.core.exceptions import (
    BadRequestException,
    ForbiddenException,
    NotFoundException,
)
from app.core.logging import logger
from app.models.order import Order
from app.models.product import Product, ProductVariant
from app.models.user import User
from app.repositories.address_repo import AddressRepository
from app.repositories.cart_repo import CartRepository
from app.repositories.coupon_repo import CouponLine, CouponRepository
from app.repositories.inventory_repo import InventoryRepository
from app.repositories.notification_repo import NotificationRepository
from app.repositories.order_repo import OrderRepository
from app.repositories.payment_repo import PaymentRepository
from app.schemas.order import (
    CancelOrderRequest,
    OrderCreate,
    OrderResponse,
    OrderStatusUpdate,
)
from app.services import shipping

# Controlled order lifecycle. No arbitrary strings — every move must be in the table.
# Return milestones are included so the order detail can narrate them; they are
# driven by the returns domain (ReturnService), not typed in by the client.
VALID_TRANSITIONS = {
    "pending": {"confirmed", "cancelled"},
    "confirmed": {"processing", "cancelled"},
    "processing": {"packed", "cancelled"},
    "packed": {"shipped", "cancelled"},
    "shipped": {"out_for_delivery"},
    "out_for_delivery": {"delivered"},
    "delivered": {"return_requested"},
    "return_requested": {"return_approved", "return_rejected"},
    "return_approved": {"return_picked_up"},
    "return_picked_up": {"returned"},
    "returned": {"refunded"},
    "return_rejected": set(),
    "refunded": set(),
    "cancelled": set(),
}

# Customers may cancel only before the order ships.
CUSTOMER_CANCELLABLE = {"pending", "confirmed", "processing", "packed"}

# The normal forward fulfillment path. Transitions off this path (cancellation,
# return milestones, any backward/skip move initiated by an admin) are
# "exceptional overrides" and require a recorded reason.
NORMAL_FULFILLMENT_PATH = [
    "pending",
    "confirmed",
    "processing",
    "packed",
    "shipped",
    "out_for_delivery",
    "delivered",
]

_SHIPMENT_STATUS_BY_ORDER = {
    "shipped": "shipped",
    "out_for_delivery": "out_for_delivery",
    "delivered": "delivered",
    "cancelled": "cancelled",
}


def _money(value) -> Decimal:
    return Decimal(str(value))


def compute_tax(taxable_amount: Decimal) -> Decimal:
    rate = Decimal(str(settings.TAX_RATE))
    return (taxable_amount * rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def compute_canonical_cart_fingerprint(items) -> str:
    """Computes a deterministic, canonical SHA-256 fingerprint of current cart items.
    Uses canonical JSON serialization with stable Decimal formatting and deterministic sorting."""
    lines = []
    for item in items:
        p = item.product
        if not p:
            continue
        v_id = str(item.variant_id) if item.variant_id else None
        if item.variant_id and item.variant and item.variant.price_override is not None:
            unit_price = Decimal(str(item.variant.price_override)).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
        else:
            unit_price = Decimal(str(p.price)).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
        lines.append({
            "cart_item_id": str(item.id),
            "product_id": str(item.product_id),
            "variant_id": v_id,
            "quantity": int(item.quantity),
            "unit_price": f"{unit_price:.2f}",
        })
    # Deterministic sorting by cart_item_id, product_id, and variant_id
    lines.sort(key=lambda x: (x["cart_item_id"], x["product_id"], x["variant_id"] or ""))
    canonical_json = json.dumps(lines, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical_json.encode("utf-8")).hexdigest()[:32]


# Backward-compatible alias
compute_cart_fingerprint = compute_canonical_cart_fingerprint


def compute_canonical_destination_fingerprint(
    address_id: str | None = None,
    recipient_name: str | None = None,
    line1: str | None = None,
    line2: str | None = None,
    city: str | None = None,
    state: str | None = None,
    postal_code: str | None = None,
    country: str | None = None,
    raw_address: str | None = None,
) -> str:
    """Computes a deterministic, canonical SHA-256 fingerprint of destination fields.
    Normalizes whitespace and Unicode (NFKC) independently for each named field,
    then serializes deterministically as sorted JSON keys without delimiter ambiguity."""
    def _norm(val: str | None) -> str:
        if val is None:
            return ""
        norm_val = unicodedata.normalize("NFKC", str(val))
        return " ".join(norm_val.strip().split())

    eff_line1 = _norm(line1)
    if not eff_line1 and raw_address:
        eff_line1 = _norm(raw_address)

    canonical_data = {
        "address_id": _norm(address_id),
        "recipient_name": _norm(recipient_name),
        "line1": eff_line1,
        "line2": _norm(line2),
        "city": _norm(city),
        "state": _norm(state),
        "postal_code": _norm(postal_code),
        "country": _norm(country),
    }
    canon_json = json.dumps(canonical_data, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canon_json.encode("utf-8")).hexdigest()[:32]


# Backward-compatible alias
def compute_destination_fingerprint(
    shipping_address_id: str | None = None,
    postal_code: str | None = None,
    country: str | None = None,
    city: str | None = None,
) -> str:
    return compute_canonical_destination_fingerprint(
        address_id=shipping_address_id,
        postal_code=postal_code,
        country=country,
        city=city,
    )


def generate_quote_token(
    user_id: str,
    cart_hash: str,
    shipping_method: str,
    dest_fingerprint: str,
    pricing: dict,
    issued_at: datetime,
    expires_at: datetime,
    key_id: str = "v1",
) -> str:
    payload = {
        "v": "v1",
        "kid": key_id,
        "u": str(user_id),
        "ch": cart_hash,
        "sm": str(shipping_method),
        "df": dest_fingerprint,
        "cp": pricing["coupon"].code if pricing.get("coupon") else None,
        "sub": f"{Decimal(str(pricing['subtotal'])):.2f}",
        "disc": f"{Decimal(str(pricing['discount'])):.2f}",
        "tax": f"{Decimal(str(pricing['tax_amount'])):.2f}",
        "ship": f"{Decimal(str(pricing['shipping_cost'])):.2f}",
        "tot": f"{Decimal(str(pricing['total'])):.2f}",
        "iat": int(issued_at.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    payload_json = json.dumps(payload, separators=(",", ":"), sort_keys=True)
    payload_b64 = base64.urlsafe_b64encode(payload_json.encode("utf-8")).decode().rstrip("=")
    signing_key = settings.get_quote_signing_key(key_id)
    sig = hmac.new(
        signing_key,
        payload_b64.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"quot_v1_{payload_b64}.{sig}"


def verify_and_decode_quote_token(quote_id: str) -> dict:
    if not isinstance(quote_id, str) or not quote_id.strip():
        raise BadRequestException("Quote identity (quote_id) is required.")

    quote_id = quote_id.strip()
    if not quote_id.startswith("quot_v1_") or "." not in quote_id:
        raise BadRequestException("Invalid quote identity format or unsupported version.")

    body = quote_id[8:]
    parts = body.split(".")
    if len(parts) != 2:
        raise BadRequestException("Invalid quote identity format.")

    payload_b64, provided_sig = parts
    try:
        padding = 4 - (len(payload_b64) % 4)
        if padding != 4:
            payload_b64 += "=" * padding
        payload_bytes = base64.urlsafe_b64decode(payload_b64)
        payload = json.loads(payload_bytes)
        if not isinstance(payload, dict):
            raise ValueError("Payload is not a dict")
    except Exception:
        raise BadRequestException("Malformed quote payload.")

    # Validate version & key identifier
    if payload.get("v") != "v1":
        raise BadRequestException("Unsupported quote token version.")

    kid = payload.get("kid")
    if not kid or kid not in settings.get_supported_quote_key_ids():
        raise BadRequestException("Unknown quote key identifier.")

    try:
        signing_key = settings.get_quote_signing_key(kid)
    except KeyError:
        raise BadRequestException("Unknown quote key identifier.")

    expected_sig = hmac.new(
        signing_key,
        parts[0].encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(provided_sig, expected_sig):
        raise BadRequestException("Tampered or invalid quote identity.")

    # Time checks
    now_ts = int(datetime.now(timezone.utc).timestamp())
    iat = payload.get("iat")
    exp = payload.get("exp")
    if not isinstance(iat, int) or not isinstance(exp, int):
        raise BadRequestException("Invalid quote timestamp claims.")
    if iat > now_ts + 60:
        raise BadRequestException("Quote token issued in the future.")
    if exp < now_ts:
        raise BadRequestException("Quote has expired. Please review updated pricing before placing your order.")

    return payload


class OrderService:
    def __init__(
        self,
        order_repo: OrderRepository,
        cart_repo: CartRepository,
        inventory_repo: InventoryRepository,
        coupon_repo: CouponRepository | None = None,
        payment_repo: PaymentRepository | None = None,
        address_repo: AddressRepository | None = None,
        notification_repo: NotificationRepository | None = None,
        audit_service=None,
    ):
        self.order_repo = order_repo
        self.cart_repo = cart_repo
        self.inventory_repo = inventory_repo
        self.coupon_repo = coupon_repo
        self.payment_repo = payment_repo
        self.address_repo = address_repo
        self.notification_repo = notification_repo
        self.audit_service = audit_service

    # ------------------------------------------------------------------
    # Notifications / audit
    # ------------------------------------------------------------------

    def _notify(self, order: Order, title: str, body: str) -> None:
        if self.notification_repo is None or not order.user_id:
            return
        self.notification_repo.create(
            order.user_id, title, body, type_="order"
        )

    def _audit(self, actor: User, action: str, order: Order, details: str) -> None:
        if self.audit_service is None:
            return
        try:
            self.audit_service.create(
                actor=actor,
                action=action,
                entity="order",
                entity_id=order.id,
                details=details,
            )
        except Exception:  # never let audit logging break a committed action
            logger.exception("Failed to write audit log for %s", action)

    # ------------------------------------------------------------------
    # Checkout
    # ------------------------------------------------------------------

    @staticmethod
    def format_address_snapshot(snapshot: dict) -> str:
        parts = [
            snapshot.get("recipient_name"),
            snapshot.get("line1"),
            snapshot.get("line2"),
        ]
        city_state = ", ".join(x for x in [snapshot.get("city"), snapshot.get("state")] if x)
        line = ", ".join(x for x in [city_state, snapshot.get("postal_code")] if x)
        parts.append(line)
        if snapshot.get("country"):
            parts.append(snapshot["country"])
        return ", ".join(x for x in parts if x)

    def _resolve_address(
        self, order_in: OrderCreate, user_id: str
    ) -> tuple[str, str | None]:
        """Return (formatted_address, snapshot_json). The snapshot is immutable:
        later address-book edits cannot alter historical orders."""
        if order_in.shipping_address_id:
            if self.address_repo is None:
                raise BadRequestException("Address lookup unavailable")
            address = self.address_repo.get_user_address(
                user_id, order_in.shipping_address_id, for_update=True
            )
            if not address:
                raise BadRequestException("Saved shipping address not found")
            snapshot = {
                "label": address.label,
                "recipient_name": address.recipient_name,
                "phone": address.phone,
                "line1": address.line1,
                "line2": address.line2,
                "city": address.city,
                "state": address.state,
                "postal_code": address.postal_code,
                "country": address.country,
            }
            return self.format_address_snapshot(snapshot), json.dumps(snapshot, ensure_ascii=False)

        # Structured or raw manual address
        has_structured = bool(
            order_in.recipient_name
            or order_in.line1
            or order_in.line2
            or order_in.city
            or order_in.state
            or order_in.postal_code
            or order_in.country
        )
        if has_structured:
            snapshot = {
                "label": "Manual address",
                "recipient_name": order_in.recipient_name or "",
                "phone": None,
                "line1": order_in.line1 or order_in.shipping_address or "",
                "line2": order_in.line2 or "",
                "city": order_in.city or "",
                "state": order_in.state or "",
                "postal_code": order_in.postal_code or "",
                "country": order_in.country or "",
            }
            formatted = self.format_address_snapshot(snapshot)
            if not formatted.strip():
                formatted = order_in.shipping_address or ""
            return formatted, json.dumps(snapshot, ensure_ascii=False)

        formatted = order_in.shipping_address or ""
        snapshot = {
            "label": "Manual address",
            "recipient_name": "",
            "phone": None,
            "line1": formatted,
            "line2": "",
            "city": "",
            "state": "",
            "postal_code": "",
            "country": "",
        }
        return formatted, json.dumps(snapshot, ensure_ascii=False)

    def _compute_pricing(self, cart, user_id: str, shipping_method: str) -> dict:
        """Single source of truth for checkout money math, shared by order
        creation and the pre-checkout quote. The client never supplies amounts:
        line prices are reloaded from the product rows and every total is
        recomputed here."""
        method = shipping.require_shipping_method(shipping_method)
        shipping_cost = method["charge"]

        item_total = Decimal("0.00")
        items_data = []
        coupon_lines: list[CouponLine] = []
        for item in cart.items:
            product = item.product
            if not product or not product.is_active:
                raise BadRequestException(
                    f"Product '{item.product_id}' is no longer available"
                )

            variant_id = None
            variant_name = None
            variant_sku = None
            variant_attributes = None

            if item.variant_id:
                variant = item.variant
                if not variant:
                    variant = self.cart_repo.db.query(ProductVariant).filter(
                        ProductVariant.id == item.variant_id
                    ).first()
                if not variant or not variant.is_active or variant.product_id != product.id:
                    raise BadRequestException(
                        f"Selected variant for '{product.name}' is no longer available"
                    )
                if variant.stock < item.quantity:
                    raise BadRequestException(
                        f"Insufficient stock for '{product.name}' ({variant.name}): {variant.stock} available"
                    )
                price = _money(variant.price_override) if variant.price_override is not None else _money(product.price)
                variant_id = variant.id
                variant_name = variant.name
                variant_sku = variant.sku
                variant_attributes = variant.attributes
            else:
                # If variant_id is missing:
                # 1. Did this cart item originally specify a variant that was deleted?
                item_var_name = getattr(item, "variant_name", None)
                if item_var_name:
                    raise BadRequestException(
                        f"Option '{item_var_name}' for '{product.name}' is no longer available. Please remove it from your cart."
                    )
                # 2. Does this product have any variants (active or inactive)?
                if product.variants:
                    active_variants = [v for v in product.variants if v.is_active]
                    if not active_variants:
                        raise BadRequestException(
                            f"All options for '{product.name}' are currently unavailable"
                        )
                    raise BadRequestException(
                        f"Please select an available option for '{product.name}' before completing purchase"
                    )
                # 3. Base product purchase
                inv = self.inventory_repo.get_by_product(product.id)
                available = inv.available_stock if inv else product.stock
                if available < item.quantity:
                    raise BadRequestException(
                        f"Insufficient stock for '{product.name}': {available} available"
                    )
                price = _money(product.price)

            item_total += price * item.quantity
            items_data.append(
                {
                    "product_id": product.id,
                    "product_name": product.name,
                    "quantity": item.quantity,
                    "price": price,
                    "variant_id": variant_id,
                    "variant_name": variant_name,
                    "variant_sku": variant_sku,
                    "variant_attributes": variant_attributes,
                }
            )
            coupon_lines.append(
                CouponLine(
                    id=product.id,
                    category_id=product.category_id,
                    price=price,
                    discount_price=None,
                    quantity=item.quantity,
                    is_active=product.is_active,
                )
            )

        # Re-validate the cart coupon at checkout (expiry/limits/restrictions).
        discount = Decimal("0.00")
        coupon = cart.coupon
        coupon_id = None
        if coupon is not None and self.coupon_repo is not None:
            if self.coupon_repo.is_usable(coupon, user_id, item_total, coupon_lines):
                discount = self.coupon_repo.discount_for(coupon, item_total, coupon_lines)
                coupon_id = coupon.id
            else:
                logger.info(
                    f"Coupon {coupon.code} no longer usable at checkout for user {user_id}"
                )

        # Backend-computed totals: subtotal, tax on (subtotal - discount), shipping.
        taxable = item_total - discount
        tax_amount = compute_tax(taxable)
        total = taxable + tax_amount + shipping_cost
        return {
            "method": method,
            "shipping_cost": shipping_cost,
            "items_data": items_data,
            "coupon_lines": coupon_lines,
            "coupon": coupon if coupon_id else None,
            "coupon_id": coupon_id,
            "subtotal": item_total,
            "discount": discount,
            "tax_amount": tax_amount,
            "total": total,
        }

    def quote_checkout(
        self,
        shipping_method: str,
        current_user: User,
        quote_req: CheckoutQuoteRequest | None = None,
    ) -> dict:
        """Pre-checkout totals for the current cart + chosen shipping method and destination.
        Generates a cryptographic quote identity bound to the current cart composition and pricing."""
        cart = self.cart_repo.get_cart_by_user(current_user.id)
        if not cart.items:
            raise BadRequestException("Cart is empty")
        pricing = self._compute_pricing(cart, current_user.id, shipping_method)
        method = pricing["method"]

        dest_fp = "none"
        if quote_req:
            if quote_req.shipping_address_id:
                if self.address_repo is None:
                    raise BadRequestException("Address lookup unavailable")
                address = self.address_repo.get_user_address(
                    current_user.id, quote_req.shipping_address_id
                )
                if not address:
                    raise BadRequestException("Saved shipping address not found or not owned by customer.")
                dest_fp = compute_canonical_destination_fingerprint(
                    address_id=address.id,
                    recipient_name=address.recipient_name,
                    line1=address.line1,
                    line2=address.line2,
                    city=address.city,
                    state=address.state,
                    postal_code=address.postal_code,
                    country=address.country,
                )
            elif (
                quote_req.shipping_address
                or quote_req.postal_code
                or quote_req.country
                or quote_req.city
                or quote_req.state
                or quote_req.line1
                or quote_req.line2
                or quote_req.recipient_name
            ):
                dest_fp = compute_canonical_destination_fingerprint(
                    recipient_name=quote_req.recipient_name,
                    line1=quote_req.line1,
                    line2=quote_req.line2,
                    city=quote_req.city,
                    state=quote_req.state,
                    postal_code=quote_req.postal_code,
                    country=quote_req.country,
                    raw_address=quote_req.shipping_address,
                )

        cart_hash = compute_canonical_cart_fingerprint(cart.items)
        now = datetime.now(timezone.utc)
        expires_at = now + timedelta(minutes=15)

        quote_id = generate_quote_token(
            user_id=current_user.id,
            cart_hash=cart_hash,
            shipping_method=method["code"],
            dest_fingerprint=dest_fp,
            pricing=pricing,
            issued_at=now,
            expires_at=expires_at,
            key_id=settings.QUOTE_KEY_ID,
        )

        return {
            "quote_id": quote_id,
            "subtotal": pricing["subtotal"],
            "discount_amount": pricing["discount"],
            "tax_amount": pricing["tax_amount"],
            "shipping_cost": pricing["shipping_cost"],
            "total_amount": pricing["total"],
            "shipping_method": method["code"],
            "shipping_method_name": method["name"],
            "estimated_delivery": shipping.estimate_delivery(method["code"]),
            "coupon_code": pricing["coupon"].code if pricing["coupon"] else None,
            "currency": settings.CURRENCY,
            "expires_at": expires_at,
        }

    def create_order(
        self,
        order_in: OrderCreate,
        current_user: User,
        require_quote: bool = True,
    ) -> OrderResponse:
        # Atomic cart locking and revalidation (concurrency & replay protection)
        cart = self.cart_repo.get_cart_by_user(current_user.id, for_update=True)
        self.cart_repo.db.expire(cart, ["items"])
        if not cart.items:
            raise BadRequestException("Cart is empty")

        # 1. Require quote_id for customer order creation
        if require_quote:
            if not order_in.quote_id or not str(order_in.quote_id).strip():
                raise BadRequestException(
                    "Quote identity (quote_id) is required for customer order creation."
                )

        # 2. Resolve + snapshot the shipping address (immutable for the order).
        shipping_address, snapshot_json = self._resolve_address(order_in, current_user.id)

        # 3. Server-authoritative quote identity and freshness verification
        if order_in.quote_id is not None and str(order_in.quote_id).strip():
            payload = verify_and_decode_quote_token(order_in.quote_id)

            # Customer ownership
            if payload.get("u") != str(current_user.id):
                raise BadRequestException("Quote does not belong to the authenticated customer.")

            # Shipping method consistency
            if payload.get("sm") != order_in.shipping_method:
                raise BadRequestException(
                    "Shipping method has changed since quote was reviewed. Please review updated pricing."
                )

            # Destination binding consistency
            if order_in.shipping_address_id:
                if self.address_repo is None:
                    raise BadRequestException("Address lookup unavailable")
                address = self.address_repo.get_user_address(
                    current_user.id, order_in.shipping_address_id, for_update=True
                )
                if not address:
                    raise BadRequestException("Saved shipping address not found or not owned by customer.")
                current_dest_fp = compute_canonical_destination_fingerprint(
                    address_id=address.id,
                    recipient_name=address.recipient_name,
                    line1=address.line1,
                    line2=address.line2,
                    city=address.city,
                    state=address.state,
                    postal_code=address.postal_code,
                    country=address.country,
                )
            else:
                current_dest_fp = compute_canonical_destination_fingerprint(
                    recipient_name=order_in.recipient_name,
                    line1=order_in.line1,
                    line2=order_in.line2,
                    city=order_in.city,
                    state=order_in.state,
                    postal_code=order_in.postal_code,
                    country=order_in.country,
                    raw_address=order_in.shipping_address,
                )

            if payload.get("df") != "none" and payload.get("df") != current_dest_fp:
                raise BadRequestException(
                    "Shipping destination has changed since quote was reviewed. Please review updated pricing."
                )

            # Cart composition consistency (catches item replacements, qty, variant, or unit price changes)
            current_cart_hash = compute_canonical_cart_fingerprint(cart.items)
            if payload.get("ch") != current_cart_hash:
                raise BadRequestException(
                    "Cart items, options, or quantities have changed since quote was reviewed. Please review your cart."
                )

            # Coupon code consistency
            current_coupon_code = cart.coupon.code if cart.coupon else None
            if payload.get("cp") != current_coupon_code:
                raise BadRequestException(
                    "Coupon state has changed since quote was reviewed. Please review updated pricing."
                )

        # Backend-authoritative pricing (shared with the quote endpoint).
        pricing = self._compute_pricing(cart, current_user.id, order_in.shipping_method)
        items_data = pricing["items_data"]
        coupon_lines = pricing["coupon_lines"]
        coupon = pricing["coupon"]
        coupon_id = pricing["coupon_id"]

        # Validate quote monetary consistency against live server-reloaded pricing
        if order_in.quote_id is not None and str(order_in.quote_id).strip():
            quoted_total = Decimal(payload["tot"]).quantize(Decimal("0.01"))
            if abs(pricing["total"] - quoted_total) > Decimal("0.00"):
                raise BadRequestException(
                    f"Order total has changed (quoted: ₹{quoted_total}, current: ₹{pricing['total']}). "
                    "Please review the updated price breakdown before placing your order."
                )
            quoted_subtotal = Decimal(payload["sub"]).quantize(Decimal("0.01"))
            if abs(pricing["subtotal"] - quoted_subtotal) > Decimal("0.00"):
                raise BadRequestException(
                    f"Items subtotal has changed (quoted: ₹{payload['sub']}, current: ₹{pricing['subtotal']}). "
                    "Please review the updated price breakdown before placing your order."
                )
            quoted_discount = Decimal(payload["disc"]).quantize(Decimal("0.01"))
            if abs(pricing["discount"] - quoted_discount) > Decimal("0.00"):
                raise BadRequestException(
                    f"Discount calculation has changed (quoted: ₹{payload['disc']}, current: ₹{pricing['discount']}). "
                    "Please review the updated price breakdown before placing your order."
                )
            quoted_tax = Decimal(payload["tax"]).quantize(Decimal("0.01"))
            if abs(pricing["tax_amount"] - quoted_tax) > Decimal("0.00"):
                raise BadRequestException(
                    f"Tax calculation has changed (quoted: ₹{payload['tax']}, current: ₹{pricing['tax_amount']}). "
                    "Please review the updated price breakdown before placing your order."
                )
            quoted_shipping = Decimal(payload["ship"]).quantize(Decimal("0.01"))
            if abs(pricing["shipping_cost"] - quoted_shipping) > Decimal("0.00"):
                raise BadRequestException(
                    f"Shipping cost has changed (quoted: ₹{payload['ship']}, current: ₹{pricing['shipping_cost']}). "
                    "Please review the updated price breakdown before placing your order."
                )

        # Validate client expected_total assertion (exact Decimal match, zero paise drift)
        if order_in.expected_total is not None:
            expected_dec = Decimal(str(order_in.expected_total)).quantize(Decimal("0.01"))
            if abs(pricing["total"] - expected_dec) > Decimal("0.00"):
                raise BadRequestException(
                    f"Order total has changed (reviewed: ₹{order_in.expected_total}, current: ₹{pricing['total']}). "
                    "Please review the updated price breakdown before placing your order."
                )

        order = self.order_repo.create_order(
            order_in,
            current_user.id,
            subtotal=pricing["subtotal"],
            discount_amount=pricing["discount"],
            tax_amount=pricing["tax_amount"],
            shipping_cost=pricing["shipping_cost"],
            total_amount=pricing["total"],
            shipping_method=order_in.shipping_method,
            shipping_address=shipping_address,
            shipping_address_snapshot=snapshot_json,
            coupon_id=coupon_id,
            # Deterministic estimate stored once; never recomputed on read.
            expected_delivery_date=shipping.expected_delivery_at(
                order_in.shipping_method
            ),
        )
        location, description = shipping.tracking_event_for(order.order_status)
        self.order_repo.add_status_history(
            order_id=order.id,
            from_status=None,
            to_status=order.order_status,
            changed_by=current_user.id,
            note="Order placed",
            location=location,
            description=description,
        )

        # Reserve inventory for each item atomically (row-level locks prevent
        # two simultaneous customers from buying the last unit).
        # Sort items deterministically by (product_id, variant_id or "") to prevent deadlocks under concurrent multi-item checkouts
        sorted_for_locking = sorted(
            items_data,
            key=lambda x: (x["product_id"], x.get("variant_id") or ""),
        )
        reserved = []
        try:
            for item_data in sorted_for_locking:
                inv = self.inventory_repo.get_by_product(
                    item_data["product_id"], for_update=True
                )
                if inv is None:
                    raise BadRequestException(
                        f"Product '{item_data['product_id']}' has no inventory record"
                    )
                self.inventory_repo.reserve(
                    inv,
                    quantity=item_data["quantity"],
                    reference_id=order.id,
                    reference_type="order",
                )
                reserved.append((inv, item_data["quantity"]))

                # Variant-level stock reservation
                if item_data.get("variant_id"):
                    var = (
                        self.inventory_repo.db.query(ProductVariant)
                        .filter(
                            ProductVariant.id == item_data["variant_id"],
                            ProductVariant.product_id == item_data["product_id"],
                        )
                        .populate_existing()
                        .with_for_update()
                        .first()
                    )
                    if not var or not var.is_active:
                        raise BadRequestException(
                            f"Variant for '{item_data['product_name']}' is no longer available"
                        )
                    if var.stock < item_data["quantity"]:
                        raise BadRequestException(
                            f"Insufficient stock for variant '{var.name}' ({var.stock} available)"
                        )
                    var.stock = max(0, var.stock - item_data["quantity"])
                    parent_prod = (
                        self.inventory_repo.db.query(Product)
                        .filter(Product.id == item_data["product_id"])
                        .populate_existing()
                        .with_for_update()
                        .first()
                    )
                    if parent_prod:
                        parent_prod.stock = sum(v.stock for v in parent_prod.variants if v.is_active)
        except (ValueError, BadRequestException) as e:
            self.inventory_repo.db.rollback()
            raise BadRequestException(str(e)) from None

        for item_data in items_data:
            self.order_repo.add_order_item(
                order_id=order.id,
                product_id=item_data["product_id"],
                product_name=item_data["product_name"],
                quantity=item_data["quantity"],
                price=item_data["price"],
                variant_id=item_data.get("variant_id"),
                variant_name=item_data.get("variant_name"),
                variant_sku=item_data.get("variant_sku"),
                variant_attributes=item_data.get("variant_attributes"),
            )

        # Consume the coupon under a row lock (concurrency-safe against overuse).
        if coupon_id and self.coupon_repo is not None:
            try:
                self.coupon_repo.record_usage(
                    coupon,
                    current_user.id,
                    pricing["discount"],
                    subtotal=pricing["subtotal"],
                    items=coupon_lines,
                    order_id=order.id,
                )
            except BadRequestException:
                self.inventory_repo.db.rollback()
                raise

        self.cart_repo.clear_cart(cart)
        # Single commit: order, items, history, usage, reservations, cart clear.
        self.inventory_repo.db.commit()

        # Fire internal notifications for order placement
        self._notify(order, "Order placed", f"Your order #{order.id[:8]} has been placed.")
        self._notify_sellers(order, "New order placed", f"Order #{order.id[:8]} has been placed.")

        logger.info(
            f"Order {order.id} created for user {current_user.id} "
            f"subtotal={pricing['subtotal']} discount={pricing['discount']} "
            f"tax={pricing['tax_amount']} shipping={pricing['shipping_cost']} "
            f"total={pricing['total']} method={order_in.shipping_method}"
        )
        return OrderResponse.model_validate(order)

    # ------------------------------------------------------------------
    # Reads
    # ------------------------------------------------------------------

    def get_user_orders(self, current_user: User) -> list[OrderResponse]:
        orders = self.order_repo.get_user_orders(current_user.id)
        return [OrderResponse.model_validate(o) for o in orders]

    def get_order(self, order_id: str, current_user: User) -> OrderResponse:
        order = self.order_repo.get_order(order_id)
        if not order:
            raise NotFoundException("Order not found")
        # Owner or admin only (IDOR-safe: foreign orders look like missing ones).
        if order.user_id != current_user.id and current_user.role != "admin":
            raise NotFoundException("Order not found")
        return OrderResponse.model_validate(order)

    def get_all_orders_admin(
        self,
        current_user: User,
        q: str | None = None,
        order_status: str | None = None,
        payment_status: str | None = None,
        from_date: str | None = None,
        to_date: str | None = None,
        page: int = 1,
        limit: int = 24,
    ) -> dict:
        """Admin listing of all orders across all sellers, with search and filters."""
        if current_user.role != "admin":
            raise ForbiddenException("Admin access required")
        skip = (page - 1) * limit
        orders, total = self.order_repo.get_all_orders_filtered(
            q=q,
            order_status=order_status,
            payment_status=payment_status,
            from_date=from_date,
            to_date=to_date,
            skip=skip,
            limit=limit,
        )
        return {
            "items": [OrderResponse.model_validate(o) for o in orders],
            "total": total,
            "page": page,
            "limit": limit,
        }

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    def can_transition(self, current_status: str, new_status: str) -> bool:
        return new_status in VALID_TRANSITIONS.get(current_status, set())

    def _is_exceptional_override(self, old_status: str, new_status: str) -> bool:
        """An admin override is "exceptional" when it leaves the normal forward
        fulfillment path — i.e. cancellation, return/refund milestones driven
        directly by admin, or any non-sequential move. Those require a reason."""
        try:
            old_idx = NORMAL_FULFILLMENT_PATH.index(old_status)
            new_idx = NORMAL_FULFILLMENT_PATH.index(new_status)
        except ValueError:
            # Return/refund milestones or cancelled — always exceptional.
            return True
        # Normal forward step on the fulfillment path is not exceptional.
        return new_idx != old_idx + 1

    def _notify_sellers(self, order: Order, title: str, body: str) -> None:
        """Notify every seller with items in this order (demo: one notification
        per seller; never touches real courier/GPS data)."""
        if self.notification_repo is None:
            return
        seller_ids = self.order_repo.get_all_seller_ids(order.id)
        for seller_id in seller_ids:
            self.notification_repo.create(seller_id, title, body, type_="order")

    def _leave_admin_only(self, current_user: User) -> None:
        if current_user.role != "admin":
            raise ForbiddenException("Not authorized to update order status")

    def _release_stock(self, order: Order, reference_type: str = "order_cancel") -> None:
        for item in order.items:
            inv = self.inventory_repo.get_by_product(item.product_id, for_update=True)
            if inv:
                self.inventory_repo.release(
                    inv, item.quantity, reference_id=order.id, reference_type=reference_type
                )
            if item.variant_id:
                var = (
                    self.inventory_repo.db.query(ProductVariant)
                    .filter(ProductVariant.id == item.variant_id)
                    .populate_existing()
                    .with_for_update()
                    .first()
                )
                if var:
                    var.stock += item.quantity
                    parent_prod = (
                        self.inventory_repo.db.query(Product)
                        .filter(Product.id == item.product_id)
                        .populate_existing()
                        .with_for_update()
                        .first()
                    )
                    if parent_prod:
                        parent_prod.stock = sum(v.stock for v in parent_prod.variants if v.is_active)

    def _deduct_stock(self, order: Order) -> None:
        for item in order.items:
            inv = self.inventory_repo.get_by_product(item.product_id, for_update=True)
            if inv:
                try:
                    self.inventory_repo.deduct(
                        inv, item.quantity, reference_id=order.id, reference_type="order_shipped"
                    )
                except ValueError as e:
                    raise BadRequestException(str(e)) from None

    def _auto_refund_if_paid(self, order: Order) -> None:
        """Cancelling an already-paid order returns the money via the DEMO
        provider automatically (no real money moves)."""
        if order.payment_status != "paid" or self.payment_repo is None:
            return
        payment = next(
            (p for p in self.payment_repo.get_payments_for_order(order.id) if p.status == "succeeded"),
            None,
        )
        if payment is None:
            return
        refund = self.payment_repo.create_refund(payment, _money(order.total_amount), reason="Order cancelled")
        self.payment_repo.complete_refund(refund, payment, order)

    def cancel_order(
        self,
        order_id: str,
        current_user: User,
        reason: str | None = None,
        explanation: str | None = None,
    ) -> OrderResponse:
        order = self.order_repo.get_order(order_id, for_update=True)
        if not order:
            raise NotFoundException("Order not found")
        owner = order.user_id == current_user.id
        admin = current_user.role == "admin"
        if not (owner or admin):
            raise NotFoundException("Order not found")
        if not owner and not admin:
            raise ForbiddenException("Not authorized to cancel this order")
        if order.order_status not in CUSTOMER_CANCELLABLE:
            raise BadRequestException(
                f"Order cannot be cancelled from state '{order.order_status}'"
            )
        if not reason:
            raise BadRequestException("Cancellation reason is required")

        old_status = order.order_status
        # Build a human-readable reason from the structured key + optional explanation
        reason_map = CancelOrderRequest.CANCELLATION_REASONS
        reason_label = reason_map.get(reason, reason)
        persisted_reason = reason_label
        if explanation:
            persisted_reason += f": {explanation}"
        if admin and not owner:
            persisted_reason = f"Admin override: {persisted_reason}"

        self._release_stock(order)
        self._auto_refund_if_paid(order)
        self.order_repo.set_shipment_status(order, "cancelled")
        self.order_repo.set_cancellation(
            order, datetime.now(UTC), persisted_reason
        )
        self.order_repo.update_order_status(order, "cancelled")
        location, description = shipping.tracking_event_for("cancelled")
        self.order_repo.add_status_history(
            order_id=order.id,
            from_status=old_status,
            to_status="cancelled",
            changed_by=current_user.id,
            note=persisted_reason,
            location=location,
            description=description,
        )
        self.inventory_repo.db.commit()
        self._notify(
            order,
            "Order cancelled",
            f"{order.id[:8].upper()} was cancelled. Reason: {persisted_reason}",
        )
        if self.notification_repo is not None:
            self.notification_repo.db.commit()
        self._audit(
            current_user,
            "order.cancel",
            order,
            f"Cancelled from '{old_status}'. Reason: {persisted_reason}",
        )
        logger.info(f"Order {order.id} cancelled by user {current_user.id}")
        return OrderResponse.model_validate(order)

    def sync_return_status(
        self,
        order: Order,
        new_status: str,
        actor_id: str | None,
        note: str,
    ) -> None:
        """Advance the order's return milestone from the returns domain.

        Called only by ReturnService; no client can post these transitions
        directly to the admin order-status endpoint for a return they do not
        own through a Return row.
        """
        allowed = VALID_TRANSITIONS.get(order.order_status, set())
        if new_status not in allowed and order.order_status != new_status:
            logger.warning(
                "Return sync skipped: order %s cannot move %s -> %s",
                order.id,
                order.order_status,
                new_status,
            )
            return
        old_status = order.order_status
        location, description = shipping.tracking_event_for(new_status)
        self.order_repo.add_status_history(
            order_id=order.id,
            from_status=old_status,
            to_status=new_status,
            changed_by=actor_id,
            note=note,
            location=location,
            description=description,
        )
        self.order_repo.update_order_status(order, new_status)
        if new_status in ("return_requested", "return_approved", "return_picked_up",
                          "returned", "refunded", "return_rejected"):
            shipment_map = {
                "return_requested": "return_requested",
                "return_approved": "return_approved",
                "return_picked_up": "return_in_transit",
                "returned": "returned",
                "refunded": "returned",
                "return_rejected": "delivered",
            }
            self.order_repo.set_shipment_status(order, shipment_map[new_status])

    def update_order_status(
        self, order_id: str, status_update: OrderStatusUpdate, current_user: User
    ) -> OrderResponse:
        # Admin only: sellers may not touch orders for other sellers' products,
        # and customers may not move fulfillment state themselves (they cancel).
        self._leave_admin_only(current_user)

        order = self.order_repo.get_order(order_id, for_update=True)
        if not order:
            raise NotFoundException("Order not found")

        new_status = status_update.status
        if not self.can_transition(order.order_status, new_status):
            allowed = VALID_TRANSITIONS.get(order.order_status, set())
            raise BadRequestException(
                f"Cannot transition order from '{order.order_status}' to '{new_status}'. "
                f"Allowed: {sorted(allowed) or 'none'}"
            )

        # Exceptional administrative overrides (cancellation, return/refund
        # milestones driven directly by admin, or any non-sequential move)
        # require a recorded reason — never a silent state change.
        if self._is_exceptional_override(order.order_status, new_status):
            if not status_update.reason or not status_update.reason.strip():
                raise BadRequestException(
                    f"An administrative reason is required to override the order "
                    f"from '{order.order_status}' to '{new_status}'."
                )

        old_status = order.order_status
        payment_changed = False
        location, description = shipping.tracking_event_for(new_status)

        if new_status == "cancelled":
            self._release_stock(order)
            self._auto_refund_if_paid(order)
            self.order_repo.set_cancellation(
                order,
                datetime.now(UTC),
                status_update.reason or "Cancelled by admin",
            )
            payment_changed = True
        if new_status == "shipped":
            self._deduct_stock(order)
            assigned_tracking = (
                status_update.tracking_number.strip()
                if getattr(status_update, "tracking_number", None) and status_update.tracking_number.strip()
                else shipping.generate_tracking_number(order.id)
            )
            self.order_repo.set_tracking(order, assigned_tracking)
        if new_status == "delivered":
            self.order_repo.set_delivered_at(order, datetime.now(UTC))
        shipment_status = _SHIPMENT_STATUS_BY_ORDER.get(new_status)
        if shipment_status:
            self.order_repo.set_shipment_status(order, shipment_status)

        self.order_repo.add_status_history(
            order_id=order.id,
            from_status=old_status,
            to_status=new_status,
            changed_by=current_user.id,
            note=status_update.reason,
            location=location,
            description=description,
        )
        self.order_repo.update_order_status(order, new_status)
        self.inventory_repo.db.commit()

        label = new_status.replace("_", " ")
        self._notify(
            order,
            f"Order {label}",
            f"Order {order.id[:8].upper()} is now {label}.",
        )
        # Notify affected sellers of material order changes.
        self._notify_sellers(
            order,
            f"Order {label}",
            f"Order {order.id[:8].upper()} is now {label}."
            + (f" Reason: {status_update.reason}" if status_update.reason else ""),
        )
        if self.notification_repo is not None:
            self.notification_repo.db.commit()
        self._audit(
            current_user,
            "order.status_update",
            order,
            f"{old_status} -> {new_status}"
            + (f". Reason: {status_update.reason}" if status_update.reason else "")
            + (". Payment records touched." if payment_changed else ""),
        )
        logger.info(f"Order {order.id} status → {new_status} by user {current_user.id}")
        return OrderResponse.model_validate(order)

    # ------------------------------------------------------------------
    # Seller fulfillment (scoped, server-enforced)
    # ------------------------------------------------------------------

    SELLER_TRANSITIONS = {
        "pending": {"confirmed"},
        "confirmed": {"processing"},
        "processing": {"packed"},
        "packed": {"shipped"},
    }

    def seller_update_order_status(
        self, order_id: str, status_update: OrderStatusUpdate, current_user: User
    ) -> Order:
        if current_user.role not in ("seller", "admin"):
            raise ForbiddenException("Seller access required")

        order = self.order_repo.get_order(order_id, for_update=True)
        if not order:
            raise NotFoundException("Order not found")

        seller_ids = self.order_repo.get_all_seller_ids(order.id)
        if current_user.role != "admin" and current_user.id not in seller_ids:
            # IDOR-safe: a foreign order looks like a missing one.
            raise NotFoundException("Order not found")
        if len(seller_ids) > 1:
            raise BadRequestException(
                "This order contains items from multiple sellers and must be "
                "managed by an administrator"
            )

        new_status = status_update.status
        allowed = self.SELLER_TRANSITIONS.get(order.order_status, set())
        if new_status not in allowed:
            if new_status in VALID_TRANSITIONS.get(order.order_status, set()):
                raise ForbiddenException(
                    "Sellers cannot perform that transition; contact an administrator"
                )
            raise BadRequestException(
                f"Cannot transition order from '{order.order_status}' to '{new_status}'. "
                f"Allowed: {sorted(allowed) or 'none'}"
            )
        if new_status == "confirmed" and order.payment_status != "paid":
            raise BadRequestException(
                "An unpaid order cannot be confirmed; payment must succeed first"
            )

        if new_status == "shipped":
            self._deduct_stock(order)
            assigned_tracking = (
                status_update.tracking_number.strip()
                if getattr(status_update, "tracking_number", None) and status_update.tracking_number.strip()
                else shipping.generate_tracking_number(order.id)
            )
            self.order_repo.set_tracking(order, assigned_tracking)
            self.order_repo.set_shipment_status(order, "shipped")

        # Attach seller pickup / dispatch address snapshot to this seller's line items only.
        from app.services.seller_pickup_address_service import (
            SellerPickupAddressService,
            serialize_pickup_snapshot,
        )

        owner_seller_id = (
            current_user.id
            if current_user.role != "admin"
            else next(iter(seller_ids), None)
        )
        pickup_svc = SellerPickupAddressService(self.inventory_repo.db)
        requested_pickup_id = getattr(status_update, "pickup_address_id", None)
        if owner_seller_id:
            seller_items = self.order_repo.get_seller_line_items(order.id, owner_seller_id)
            chosen_pickup = None
            if requested_pickup_id:
                from app.models.seller_pickup_address import SellerPickupAddress

                chosen_pickup = (
                    self.inventory_repo.db.query(SellerPickupAddress)
                    .filter(
                        SellerPickupAddress.id == requested_pickup_id,
                        SellerPickupAddress.seller_id == owner_seller_id,
                        SellerPickupAddress.is_active == True,  # noqa: E712
                    )
                    .first()
                )
                if not chosen_pickup:
                    raise NotFoundException("Pickup address not found")
            elif any(not item.pickup_address_snapshot for item in seller_items):
                chosen_pickup = pickup_svc.get_default_for_seller(owner_seller_id)

            if chosen_pickup:
                snapshot = serialize_pickup_snapshot(chosen_pickup)
                for item in seller_items:
                    if requested_pickup_id or not item.pickup_address_snapshot:
                        item.pickup_address_id = chosen_pickup.id
                        item.pickup_address_snapshot = snapshot

        old_status = order.order_status
        location, description = shipping.tracking_event_for(new_status)
        self.order_repo.add_status_history(
            order_id=order.id,
            from_status=old_status,
            to_status=new_status,
            changed_by=current_user.id,
            note=status_update.reason,
            location=location,
            description=description,
        )
        self.order_repo.update_order_status(order, new_status)
        self.inventory_repo.db.commit()

        label = new_status.replace("_", " ")
        self._notify(
            order,
            f"Order {label}",
            f"Order {order.id[:8].upper()} is now {label}.",
        )
        if self.notification_repo is not None:
            self.notification_repo.db.commit()
        self._audit(
            current_user,
            "seller.order_status_update",
            order,
            f"{old_status} -> {new_status}",
        )
        return order
