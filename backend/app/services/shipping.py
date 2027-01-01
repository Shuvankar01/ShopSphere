"""Demo shipping — a local, credential-free implementation.

No Shiprocket / Delhivery / Blue Dart or any real carrier API is ever called.
Methods are static demo data with charges and mock estimated-delivery windows;
tracking numbers are generated locally when an order ships.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Dict, Optional

from app.core.exceptions import BadRequestException
from app.schemas.shipping import ShippingMethodResponse

DEFAULT_SHIPPING_METHOD = "standard"

# The mock journey always starts at the ShopSphere demo seller warehouse.
ORIGIN_HUB = "ShopSphere seller warehouse, Bhubaneswar"
REGIONAL_HUB = "Bhubaneswar regional hub"
DESTINATION_HUB = "Destination city delivery hub"

# Status -> (location, grounded description) for the persisted tracking
# timeline. This is an explicitly labelled DEMO simulation — no GPS, no real
# courier API and no live coordinates are involved.
TRACKING_EVENTS: Dict[str, tuple[str, str]] = {
    "pending": (
        ORIGIN_HUB,
        "Order received by ShopSphere. Awaiting payment confirmation.",
    ),
    "confirmed": (
        ORIGIN_HUB,
        "Payment confirmed. The seller has been notified.",
    ),
    "processing": (
        ORIGIN_HUB,
        "The seller is preparing your items for dispatch.",
    ),
    "packed": (
        ORIGIN_HUB,
        "Items packed at the seller warehouse and ready for pickup.",
    ),
    "shipped": (
        REGIONAL_HUB,
        "Dispatched from the seller warehouse and scanned at the regional hub.",
    ),
    "out_for_delivery": (
        DESTINATION_HUB,
        "Reached the destination city and is out for delivery.",
    ),
    "delivered": (
        "Customer delivery address",
        "Delivered successfully. Thank you for shopping with ShopSphere.",
    ),
    "cancelled": (
        ORIGIN_HUB,
        "Order cancelled. Reserved inventory has been released.",
    ),
    "return_requested": (
        "Customer delivery address",
        "Return requested by the customer.",
    ),
    "return_approved": (
        ORIGIN_HUB,
        "Return approved. A demo pickup will be arranged.",
    ),
    "return_rejected": (
        "Customer delivery address",
        "Return request was reviewed and rejected.",
    ),
    "return_picked_up": (
        DESTINATION_HUB,
        "Return parcel picked up from the customer.",
    ),
    "returned": (
        ORIGIN_HUB,
        "Returned item received at the seller warehouse.",
    ),
    "refunded": (
        ORIGIN_HUB,
        "DEMO refund completed for the returned item(s).",
    ),
}


def tracking_event_for(status: str) -> tuple[Optional[str], Optional[str]]:
    """Return (location, description) for a status, or (None, None)."""
    return TRACKING_EVENTS.get(status, (None, None))


# code -> demo shipping method definition.
_SHIPPING_METHODS: Dict[str, dict] = {
    "standard": {
        "code": "standard",
        "name": "Standard Delivery",
        "charge": Decimal("39.00"),
        "estimated_days_min": 4,
        "estimated_days_max": 7,
        "description": "Estimated delivery: 4–7 business days",
    },
    "express": {
        "code": "express",
        "name": "Express Delivery",
        "charge": Decimal("89.00"),
        "estimated_days_min": 1,
        "estimated_days_max": 2,
        "description": "Estimated delivery: 1–2 business days",
    },
    "priority": {
        "code": "priority",
        "name": "Priority Delivery",
        "charge": Decimal("149.00"),
        "estimated_days_min": 0,
        "estimated_days_max": 1,
        "description": "Estimated delivery: 0–1 business days",
    },
}


def get_shipping_methods() -> list[ShippingMethodResponse]:
    return [ShippingMethodResponse(**m) for m in _SHIPPING_METHODS.values()]


def get_shipping_method(code: str) -> Optional[dict]:
    return _SHIPPING_METHODS.get(code)


def require_shipping_method(code: str) -> dict:
    method = _SHIPPING_METHODS.get(code)
    if not method:
        raise BadRequestException(f"Unknown shipping method '{code}'")
    return method


def charge_for(code: str) -> Decimal:
    return require_shipping_method(code)["charge"]


def estimate_delivery(code: str) -> str:
    method = require_shipping_method(code)
    if method["estimated_days_min"] == 0:
        return "Next business day"
    return (
        f"{method['estimated_days_min']}–{method['estimated_days_max']} business days"
    )


def add_business_days(start: datetime, days: int) -> datetime:
    """Add whole business days (Mon–Fri) to a UTC datetime.

    Weekends are skipped so a "4–7 business day" demo window is deterministic.
    No holiday calendar is involved (this is a local demo, not real logistics).
    """
    current = start
    added = 0
    while added < days:
        current += timedelta(days=1)
        if current.weekday() < 5:
            added += 1
    return current


def expected_delivery_at(code: str, start: Optional[datetime] = None) -> datetime:
    """Deterministic expected-delivery datetime computed ONCE at order creation.

    Uses the upper bound of the chosen demo shipping window. Never call this
    when rendering an existing order — the persisted value must not drift.
    """
    method = require_shipping_method(code)
    base = start or datetime.now(timezone.utc)
    if base.tzinfo is None:
        base = base.replace(tzinfo=timezone.utc)
    days = max(int(method["estimated_days_max"]), 1)
    return add_business_days(base, days)


def generate_tracking_number(order_id: str) -> str:
    """Mock tracking number: DEMO + short order id + random suffix."""
    return f"DEMO{order_id[:8].upper()}{uuid.uuid4().hex[:6].upper()}"