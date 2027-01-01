"""Order Pydantic schemas with the controlled state machine and Decimal pricing.

All money fields are Decimals and serialize as JSON strings on the wire — the
frontend must never compute or supply order totals.
"""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import ClassVar

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

# Controlled order lifecycle. Transitions are enforced in
# order_service.VALID_TRANSITIONS.
ORDER_STATUSES = {
    "pending",
    "confirmed",
    "processing",
    "packed",
    "shipped",
    "out_for_delivery",
    "delivered",
    "cancelled",
    # Return exception states. Fulfillment and returns are separate domains,
    # but the order carries the return milestone so the customer-facing order
    # detail can tell one coherent story.
    "return_requested",
    "return_approved",
    "return_rejected",
    "return_picked_up",
    "returned",
    "refunded",
}

# The normal fulfillment path (used for timeline/progress rendering).
FULFILLMENT_STATUSES = [
    "pending",
    "confirmed",
    "processing",
    "packed",
    "shipped",
    "out_for_delivery",
    "delivered",
]

# Order-level payment status is kept SEPARATE from order status.
PAYMENT_STATUSES = {"pending", "paid", "failed", "refunded", "partially_refunded"}

# Single source of truth for payment methods accepted by the API.
# (DEMO only — no real gateway is ever contacted.)
ALLOWED_PAYMENT_METHODS = {"card", "paypal", "cod", "upi", "netbanking", "wallet"}

# Demo shipping methods (see app.services.shipping). "standard" is the default.
DEFAULT_SHIPPING_METHOD = "standard"
SHIPPING_METHODS = {"standard", "express", "priority"}


class OrderCreate(BaseModel):
    """Checkout request. The backend computes every total; the client only
    supplies the shipping address (either a saved address id or structured/free text) and
    the chosen shipping/payment methods. Optionally, expected_total and
    quote_id bind the order to a server-reviewed quote."""

    shipping_address: str | None = Field(default=None, max_length=1000)
    shipping_address_id: str | None = None
    recipient_name: str | None = Field(default=None, max_length=200)
    line1: str | None = Field(default=None, max_length=300)
    line2: str | None = Field(default=None, max_length=300)
    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    postal_code: str | None = Field(default=None, max_length=20)
    country: str | None = Field(default=None, max_length=100)
    shipping_method: str = DEFAULT_SHIPPING_METHOD
    payment_method: str = "card"
    expected_total: Decimal | None = None
    quote_id: str | None = None

    @field_validator("shipping_method")
    @classmethod
    def valid_shipping_method(cls, v: str) -> str:
        if v not in SHIPPING_METHODS:
            raise ValueError(f"shipping_method must be one of {sorted(SHIPPING_METHODS)}")
        return v

    @field_validator("payment_method")
    @classmethod
    def valid_payment_method(cls, v: str) -> str:
        if v not in ALLOWED_PAYMENT_METHODS:
            raise ValueError(f"payment_method must be one of {ALLOWED_PAYMENT_METHODS}")
        return v

    @model_validator(mode="after")
    def exactly_one_address(self):
        has_manual = bool(
            self.shipping_address
            or self.line1
            or self.line2
            or self.recipient_name
            or self.city
            or self.state
            or self.postal_code
            or self.country
        )
        if not has_manual and not self.shipping_address_id:
            raise ValueError("Either shipping_address or shipping_address_id is required")
        if has_manual and self.shipping_address_id:
            raise ValueError("Provide exactly one of shipping_address / shipping_address_id")
        return self


class OrderItemResponse(BaseModel):
    id: str
    product_id: str
    variant_id: str | None = None
    product_name: str
    variant_name: str | None = None
    variant_sku: str | None = None
    variant_attributes: str | None = None
    quantity: int
    price: Decimal
    image_url: str | None = None

    model_config = ConfigDict(from_attributes=True)


class OrderStatusHistoryResponse(BaseModel):
    from_status: str | None = None
    to_status: str
    changed_by: str | None = None
    note: str | None = None
    location: str | None = None
    description: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CheckoutQuoteRequest(BaseModel):
    """Pre-checkout pricing request. The client supplies the chosen shipping method
    and optional destination coordinates to bind a server-signed quote."""

    shipping_method: str = DEFAULT_SHIPPING_METHOD
    shipping_address_id: str | None = None
    shipping_address: str | None = None
    postal_code: str | None = None
    country: str | None = None
    city: str | None = None
    state: str | None = None
    line1: str | None = None
    line2: str | None = None
    recipient_name: str | None = None

    @field_validator("shipping_method")
    @classmethod
    def valid_shipping_method(cls, v: str) -> str:
        if v not in SHIPPING_METHODS:
            raise ValueError(f"shipping_method must be one of {sorted(SHIPPING_METHODS)}")
        return v

    @model_validator(mode="after")
    def no_ambiguous_address(self):
        has_manual = bool(
            self.shipping_address
            or self.recipient_name
            or self.line1
            or self.line2
            or self.city
            or self.state
            or self.postal_code
            or self.country
        )
        if has_manual and self.shipping_address_id:
            raise ValueError("Provide either shipping_address_id or manual address fields, not both")
        return self


class CheckoutQuoteResponse(BaseModel):
    quote_id: str
    subtotal: Decimal
    discount_amount: Decimal
    tax_amount: Decimal
    shipping_cost: Decimal
    total_amount: Decimal
    shipping_method: str
    shipping_method_name: str
    estimated_delivery: str
    coupon_code: str | None = None
    currency: str
    expires_at: datetime


class OrderResponse(BaseModel):
    id: str
    user_id: str
    items: list[OrderItemResponse]
    subtotal: Decimal
    discount_amount: Decimal
    tax_amount: Decimal
    shipping_cost: Decimal
    total_amount: Decimal
    order_status: str
    payment_status: str
    payment_method: str
    shipping_method: str
    shipping_address: str
    shipping_address_snapshot: str | None = None
    tracking_number: str | None = None
    shipment_status: str
    expected_delivery_date: datetime | None = None
    delivered_at: datetime | None = None
    cancelled_at: datetime | None = None
    cancellation_reason: str | None = None
    coupon_id: str | None = None
    status_history: list[OrderStatusHistoryResponse] = []
    created_at: datetime
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class OrderStatusUpdate(BaseModel):
    status: str
    reason: str | None = None
    tracking_number: str | None = Field(default=None, max_length=100)

    @field_validator("status")
    @classmethod
    def valid_status(cls, v: str) -> str:
        if v not in ORDER_STATUSES:
            raise ValueError(f"status must be one of {sorted(ORDER_STATUSES)}")
        return v


class CancelOrderRequest(BaseModel):
    """Customer cancellation with structured reason."""

    CANCELLATION_REASONS: ClassVar[dict[str, str]] = {
        "change_of_mind": "Ordered by mistake / changed my mind",
        "better_price": "Found a better price elsewhere",
        "late_delivery": "Expected delivery is too late",
        "wrong_item": "Incorrect product, specification, or size selected",
        "duplicate": "Duplicate order",
        "other": "Other",
    }

    reason: str = Field(
        min_length=1,
        max_length=1000,
        description="Cancellation reason key: change_of_mind, better_price, late_delivery, wrong_item, duplicate, or other",
    )
    explanation: str | None = Field(
        default=None,
        max_length=2000,
        description="Optional additional explanation when reason is 'other'",
    )

    @field_validator("reason")
    @classmethod
    def valid_reason(cls, v: str) -> str:
        if v not in cls.CANCELLATION_REASONS:
            raise ValueError(
                f"reason must be one of {sorted(cls.CANCELLATION_REASONS.keys())}"
            )
        return v


class PaginatedOrders(BaseModel):
    items: list[OrderResponse] = []
    total: int = 0
    page: int = 1
    limit: int = 24

    model_config = ConfigDict(from_attributes=True)


class SellerOrderItemResponse(BaseModel):
    id: str
    product_id: str
    product_name: str
    variant_name: str | None = None
    variant_sku: str | None = None
    quantity: int
    price: Decimal
    image_url: str | None = None
    pickup_address_id: str | None = None
    pickup_address_snapshot: str | None = None

    model_config = ConfigDict(from_attributes=True)


class SellerOrderResponse(BaseModel):
    """Seller-scoped view: only this seller's line items are exposed and no
    payment mutation is possible."""

    id: str
    order_status: str
    payment_status: str
    created_at: datetime
    updated_at: datetime | None = None
    shipping_address: str
    expected_delivery_date: datetime | None = None
    delivered_at: datetime | None = None
    cancelled_at: datetime | None = None
    cancellation_reason: str | None = None
    tracking_number: str | None = None
    shipment_status: str
    customer_name: str | None = None
    pickup_address_id: str | None = None
    pickup_address_snapshot: str | None = None
    items: list[SellerOrderItemResponse] = []
    seller_subtotal: Decimal

    model_config = ConfigDict(from_attributes=True)


class SellerOrderStatusUpdate(BaseModel):
    """Sellers may only advance their single-seller orders through the
    fulfillment steps handled in SellerOrderService."""

    status: str
    reason: str | None = Field(default=None, max_length=500)
    tracking_number: str | None = Field(default=None, max_length=100)
    pickup_address_id: str | None = Field(default=None, max_length=100)

    @field_validator("status")
    @classmethod
    def valid_status(cls, v: str) -> str:
        if v not in ORDER_STATUSES:
            raise ValueError(f"status must be one of {sorted(ORDER_STATUSES)}")
        return v
