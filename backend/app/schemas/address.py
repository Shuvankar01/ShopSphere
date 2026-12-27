"""Customer address-book schemas."""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _strip_optional(v: Optional[str]) -> Optional[str]:
    if v is None:
        return None
    stripped = v.strip()
    return stripped or None


def _strip_required(v: Optional[str]) -> Optional[str]:
    if v is None:
        return None
    return v.strip()


class AddressCreate(BaseModel):
    label: str = Field(default="home", min_length=1, max_length=50)
    recipient_name: str = Field(min_length=2, max_length=100)
    phone: Optional[str] = Field(default=None, max_length=30)
    line1: str = Field(min_length=2, max_length=255)
    line2: Optional[str] = Field(default=None, max_length=255)
    city: str = Field(min_length=2, max_length=100)
    state: Optional[str] = Field(default=None, max_length=100)
    postal_code: str = Field(min_length=2, max_length=20)
    country: str = Field(min_length=2, max_length=100)
    is_default: bool = False

    @field_validator("label", "recipient_name", "line1", "city", "postal_code", "country", mode="before")
    @classmethod
    def normalize_required_strings(cls, v):
        return _strip_required(v) if isinstance(v, str) else v

    @field_validator("phone", "line2", "state", mode="before")
    @classmethod
    def normalize_optional_strings(cls, v):
        return _strip_optional(v) if isinstance(v, str) else v


class AddressUpdate(BaseModel):
    label: Optional[str] = Field(default=None, min_length=1, max_length=50)
    recipient_name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    phone: Optional[str] = Field(default=None, max_length=30)
    line1: Optional[str] = Field(default=None, min_length=2, max_length=255)
    line2: Optional[str] = Field(default=None, max_length=255)
    city: Optional[str] = Field(default=None, min_length=2, max_length=100)
    state: Optional[str] = Field(default=None, max_length=100)
    postal_code: Optional[str] = Field(default=None, min_length=2, max_length=20)
    country: Optional[str] = Field(default=None, min_length=2, max_length=100)
    is_default: Optional[bool] = None

    @field_validator("label", "recipient_name", "line1", "city", "postal_code", "country", mode="before")
    @classmethod
    def normalize_required_strings(cls, v):
        return _strip_required(v) if isinstance(v, str) else v

    @field_validator("phone", "line2", "state", mode="before")
    @classmethod
    def normalize_optional_strings(cls, v):
        return _strip_optional(v) if isinstance(v, str) else v


class AddressResponse(BaseModel):
    id: str
    user_id: str
    label: str
    recipient_name: str
    phone: Optional[str] = None
    line1: str
    line2: Optional[str] = None
    city: str
    state: Optional[str] = None
    postal_code: str
    country: str
    is_default: bool
    is_active: bool
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class DefaultAddressRequest(BaseModel):
    address_id: str