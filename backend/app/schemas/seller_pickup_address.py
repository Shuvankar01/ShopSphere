"""Pydantic schemas for seller pickup / dispatch addresses."""
from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class SellerPickupAddressBase(BaseModel):
    label: str = Field(min_length=1, max_length=60)
    contact_name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=6, max_length=30)
    line1: str = Field(min_length=3, max_length=255)
    line2: str | None = Field(default=None, max_length=255)
    city: str = Field(min_length=2, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    postal_code: str = Field(min_length=2, max_length=20)
    country: str = Field(min_length=2, max_length=100, default="India")
    is_default: bool = False

    @field_validator("label", "contact_name", "phone", "line1", "city", "postal_code", "country")
    @classmethod
    def strip_required(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Field cannot be blank")
        return s

    @field_validator("line2", "state")
    @classmethod
    def strip_optional(cls, v: str | None) -> str | None:
        if v is None:
            return None
        s = v.strip()
        return s or None


class SellerPickupAddressCreate(SellerPickupAddressBase):
    pass


class SellerPickupAddressUpdate(BaseModel):
    label: str | None = Field(default=None, min_length=1, max_length=60)
    contact_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, min_length=6, max_length=30)
    line1: str | None = Field(default=None, min_length=3, max_length=255)
    line2: str | None = Field(default=None, max_length=255)
    city: str | None = Field(default=None, min_length=2, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    postal_code: str | None = Field(default=None, min_length=2, max_length=20)
    country: str | None = Field(default=None, min_length=2, max_length=100)
    is_default: bool | None = None

    @field_validator("line2", "state")
    @classmethod
    def strip_optional(cls, v: str | None) -> str | None:
        if v is None:
            return None
        s = v.strip()
        return s or None


class SellerPickupAddressResponse(SellerPickupAddressBase):
    id: str
    seller_id: str
    is_active: bool
    created_at: datetime
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)
