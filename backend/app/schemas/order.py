"""Order Pydantic schemas with the controlled state machine and Decimal pricing.

All money fields are Decimals and serialize as JSON strings on the wire — the
frontend must never compute or supply order totals.
"""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import ClassVar, List, Optional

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
    supplies the shipping address (either a saved address id or free text) and
    the chosen shipping/payment methods."""

    shipping_address: Optional[str] = Field(default=None, max_length=1000)
    shipping_address_id: Optional[str] = None
    shipping_method: str = DEFAULT_SHIPPING_METHOD
    payment_method: str = "card"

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
        if not self.shipping_address and not self.shipping_address_id:
            raise ValueError("Either shipping_address or shipping_address_id is required")
        if self.shipping_address and self.shipping_address_id:
            raise ValueError("Provide exactly one of shipping_address / shipping_address_id")
        return self


class OrderItemResponse(BaseModel):
    id: str
    product_id: str
    product_name: str
    quantity: int
    price: Decimal
    image_url: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class OrderStatusHistoryResponse(BaseModel):
    from_status: Optional[str] = None
    to_status: str
    changed_by: Optional[str] = None
    note: Optional[str] = None
    location: Optional[str] = None
    description: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CheckoutQuoteRequest(BaseModel):
    """Pre-checkout pricing request. Only the shipping method is supplied — the
    backend recomputes every amount from the cart and current coupon."""

    shipping_method: str = DEFAULT_SHIPPING_METHOD

    @field_validator("shipping_method")
    @classmethod
    def valid_shipping_method(cls, v: str) -> str:
        if v not in SHIPPING_METHODS:
            raise ValueError(f"shipping_method must be one of {sorted(SHIPPING_METHODS)}")
        return v


class CheckoutQuoteResponse(BaseModel):
    subtotal: Decimal
    discount_amount: Decimal
    tax_amount: Decimal
    shipping_cost: Decimal
    total_amount: Decimal
    shipping_method: str
    shipping_method_name: str
    estimated_delivery: str
    coupon_code: Optional[str] = None
    currency: str


class OrderResponse(BaseModel):
    id: str
    user_id: str
    items: List[OrderItemResponse]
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
    shipping_address_snapshot: Optional[str] = None
    tracking_number: Optional[str] = None
    shipment_status: str
    expected_delivery_date: Optional[datetime] = None
    delivered_at: Optional[datetime] = None
    cancelled_at: Optional[datetime] = None
    cancellation_reason: Optional[str] = None
    coupon_id: Optional[str] = None
    status_history: List[OrderStatusHistoryResponse] = []
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class OrderStatusUpdate(BaseModel):
    status: str
    reason: Optional[str] = None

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
    explanation: Optional[str] = Field(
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
    items: List[OrderResponse] = []
    total: int = 0
    page: int = 1
    limit: int = 24

    model_config = ConfigDict(from_attributes=True)


class SellerOrderItemResponse(BaseModel):
    id: str
    product_id: str
    product_name: str
    quantity: int
    price: Decimal
    image_url: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class SellerOrderResponse(BaseModel):
    """Seller-scoped view: only this seller's line items are exposed and no
    payment mutation is possible."""

    id: str
    order_status: str
    payment_status: str
    created_at: datetime
    updated_at: Optional[datetime] = None
    shipping_address: str
    expected_delivery_date: Optional[datetime] = None
    delivered_at: Optional[datetime] = None
    cancelled_at: Optional[datetime] = None
    cancellation_reason: Optional[str] = None
    tracking_number: Optional[str] = None
    shipment_status: str
    customer_name: Optional[str] = None
    items: List[SellerOrderItemResponse] = []
    seller_subtotal: Decimal

    model_config = ConfigDict(from_attributes=True)


class SellerOrderStatusUpdate(BaseModel):
    """Sellers may only advance their single-seller orders through the
    fulfillment steps handled in SellerOrderService."""

    status: str
    reason: Optional[str] = Field(default=None, max_length=500)

    @field_validator("status")
    @classmethod
    def valid_status(cls, v: str) -> str:
        if v not in ORDER_STATUSES:
            raise ValueError(f"status must be one of {sorted(ORDER_STATUSES)}")
        return v