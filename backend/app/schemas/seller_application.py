"""Seller application Pydantic schemas."""
from __future__ import annotations

from datetime import datetime
from typing import Annotated, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.schemas.user import UserResponse


class SellerApplicationCreate(BaseModel):
    store_name: Annotated[str, Field(min_length=2, max_length=200)]
    business_name: Optional[str] = Field(default=None, max_length=200)
    contact_email: Annotated[EmailStr, Field(max_length=255)]
    contact_phone: Optional[str] = Field(default=None, max_length=50)
    address: Optional[str] = Field(default=None, max_length=1000)
    tax_identifier: Optional[str] = Field(default=None, max_length=100)  # PAN or GSTIN
    document_url: Optional[str] = Field(default=None, max_length=1000)  # Private kyc:<uuid>.<ext> ref

    @field_validator("store_name")
    @classmethod
    def trim_store_name(cls, v: str) -> str:
        cleaned = " ".join(v.split())
        if len(cleaned) < 2:
            raise ValueError("Store name must be at least 2 characters")
        return cleaned

    @field_validator("contact_email", mode="before")
    @classmethod
    def normalize_contact_email(cls, v: object) -> object:
        if isinstance(v, str):
            return v.strip().lower()
        return v

    @field_validator("business_name")
    @classmethod
    def trim_business_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return " ".join(v.split()) or None

    @field_validator("contact_phone")
    @classmethod
    def trim_phone(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = " ".join(v.split())
        return cleaned or None

    @field_validator("address")
    @classmethod
    def trim_address(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = " ".join(v.split())
        return cleaned or None

    @field_validator("tax_identifier")
    @classmethod
    def trim_tax_identifier(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip().upper()
        return cleaned or None

    @field_validator("document_url")
    @classmethod
    def trim_document_url(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            return None
        if not (
            cleaned.startswith("kyc:")
            or cleaned.startswith("/uploads/")
            or cleaned.startswith("http")
        ):
            raise ValueError("document_url must be a valid uploaded document reference")
        return cleaned


class SellerApplicationResponse(BaseModel):
    id: str
    user_id: str
    store_name: str
    business_name: Optional[str] = None
    contact_email: str
    contact_phone: Optional[str] = None
    address: Optional[str] = None
    tax_identifier_masked: Optional[str] = None  # Masked display (e.g. AB******1F)
    has_document: bool = False
    document_endpoint: Optional[str] = None      # Authenticated retrieval route (owner/admin only)
    document_url: Optional[str] = None           # Opaque ref only for owner/admin (never public)
    status: str  # not_applied / pending / approved / rejected
    admin_reason: Optional[str] = None
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: Optional[datetime] = None
    requested_by_name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class SellerApplicationOnboardResponse(BaseModel):
    application: SellerApplicationResponse
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "bearer"
    user: UserResponse


class SellerApplicationReview(BaseModel):
    action: Literal["approve", "reject"]
    admin_reason: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("admin_reason")
    @classmethod
    def trim_reason(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return v.strip() or None


class SellerApplicationListItem(BaseModel):
    id: str
    user_id: str
    store_name: str
    business_name: Optional[str] = None
    contact_email: str
    contact_phone: Optional[str] = None
    address: Optional[str] = None
    tax_identifier_masked: Optional[str] = None
    has_document: bool = False
    document_endpoint: Optional[str] = None
    status: str
    admin_reason: Optional[str] = None
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime
    requested_by_name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class PaginatedSellerApplications(BaseModel):
    items: List[SellerApplicationListItem] = []
    total: int = 0
    page: int = 1
    limit: int = 24

    model_config = ConfigDict(from_attributes=True)
