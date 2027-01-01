"""Cart Pydantic schemas using Decimal for monetary values."""
from __future__ import annotations

from decimal import Decimal

from pydantic import BaseModel, ConfigDict

from app.schemas.product import ProductResponse, ProductVariantResponse


class CartItemAdd(BaseModel):
    product_id: str
    variant_id: str | None = None
    quantity: int = 1


class CartItemUpdate(BaseModel):
    product_id: str
    variant_id: str | None = None
    quantity: int


class CartItemResponse(BaseModel):
    id: str
    product_id: str
    variant_id: str | None = None
    variant_name: str | None = None
    product: ProductResponse
    variant: ProductVariantResponse | None = None
    quantity: int
    unit_price: Decimal

    model_config = ConfigDict(from_attributes=True)


class CartResponse(BaseModel):
    id: str
    user_id: str
    items: list[CartItemResponse]
    subtotal: Decimal
    discount_amount: Decimal = Decimal("0.00")
    total: Decimal = Decimal("0.00")
    coupon_code: str | None = None
    item_count: int = 0

    model_config = ConfigDict(from_attributes=True)
