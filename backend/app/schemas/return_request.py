"""Return (RMA) schemas. Return state is kept SEPARATE from payment state."""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

# Controlled return lifecycle. `picked_up` is the mock reverse-logistics step
# between approval and warehouse receipt.
RETURN_STATUSES = {
    "requested",
    "approved",
    "picked_up",
    "rejected",
    "received",
    "completed",
    "cancelled",
}

RETURN_TRANSITIONS = {
    "requested": {"approved", "rejected", "cancelled"},
    "approved": {"picked_up", "received", "cancelled"},
    "picked_up": {"received"},
    "received": {"completed"},
    "completed": set(),
    "rejected": set(),
    "cancelled": set(),
}

# Statuses that still occupy returned units (used for duplicate prevention).
ACTIVE_RETURN_STATUSES = {"requested", "approved", "picked_up", "received"}


class ReturnItemCreate(BaseModel):
    order_item_id: str
    quantity: int
    reason: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("quantity")
    @classmethod
    def quantity_positive(cls, v: int) -> int:
        if v <= 0:
            raise ValueError("Quantity must be positive")
        return v


class ReturnCreate(BaseModel):
    order_id: str
    reason: str = Field(min_length=5, max_length=2000)
    description: Optional[str] = Field(default=None, max_length=2000)
    # Local `/uploads/...` URLs or external image URLs (demo only).
    images: List[str] = Field(default_factory=list, max_length=6)
    items: List[ReturnItemCreate] = Field(min_length=1, max_length=50)


class ReturnItemResponse(BaseModel):
    id: str
    order_item_id: str
    quantity: int
    reason: Optional[str] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class ReturnResponse(BaseModel):
    id: str
    order_id: str
    user_id: str
    status: str
    reason: str
    description: Optional[str] = None
    images: List[str] = []
    admin_note: Optional[str] = None
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    pickup_at: Optional[datetime] = None
    received_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    # DEMO refund state derived from the Refund domain (never real money).
    refund_status: Optional[str] = None
    refund_amount: Optional[Decimal] = None
    items: List[ReturnItemResponse] = []
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class ReturnActionRequest(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=1000)
