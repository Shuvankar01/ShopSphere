import re
from datetime import UTC, datetime
from typing import Annotated, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

_PHONE_ALLOWED_RE = re.compile(r"^[0-9+\-\s().]+$")


def normalize_email_str(v: str) -> str:
    return v.strip().lower()


def normalize_phone_str(v: Optional[str]) -> Optional[str]:
    if v is None:
        return None
    cleaned = " ".join(v.strip().split())
    if not cleaned:
        return None
    if len(cleaned) > 30:
        raise ValueError("Phone number must be at most 30 characters")
    if not _PHONE_ALLOWED_RE.match(cleaned):
        raise ValueError("Phone number may only contain digits, spaces, +, -, (, ), and .")
    digits = re.sub(r"\D", "", cleaned)
    if len(digits) < 7 or len(digits) > 15:
        raise ValueError("Phone number must contain between 7 and 15 digits")
    return cleaned


class UserBase(BaseModel):
    # Column lengths: full_name VARCHAR(100), email VARCHAR(255)
    full_name: Annotated[str, Field(min_length=2, max_length=100)]
    email: Annotated[EmailStr, Field(max_length=255)]

    @field_validator("full_name")
    @classmethod
    def clean_full_name(cls, v: str) -> str:
        cleaned = " ".join(v.strip().split())
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters")
        return cleaned

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v: object) -> object:
        if isinstance(v, str):
            return v.strip().lower()
        return v


class UserCreate(UserBase):
    # Same policy as the frontend: 8-128 characters.
    password: Annotated[str, Field(min_length=8, max_length=128)]
    confirm_password: Optional[str] = Field(default=None, max_length=128)
    # Any client-supplied role is strictly ignored on public registration;
    # self-registration ALWAYS creates an active 'customer' account.
    model_config = ConfigDict(extra="ignore")

    @model_validator(mode="after")
    def validate_confirm_password(self):
        if self.confirm_password is not None and self.password != self.confirm_password:
            raise ValueError("Passwords do not match")
        return self


class ChangePasswordRequest(BaseModel):
    current_password: Annotated[str, Field(min_length=1, max_length=128)]
    new_password: Annotated[str, Field(min_length=8, max_length=128)]


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    email: Optional[EmailStr] = Field(default=None, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=30)

    @field_validator("full_name")
    @classmethod
    def clean_full_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = " ".join(v.strip().split())
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters")
        return cleaned

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v: object) -> object:
        if isinstance(v, str):
            cleaned = v.strip().lower()
            return cleaned or None
        return v

    @field_validator("phone", mode="before")
    @classmethod
    def clean_phone(cls, v: object) -> object:
        if v is None:
            return None
        if isinstance(v, str):
            return normalize_phone_str(v)
        return v


class UserResponse(UserBase):
    # Responses only echo what is already stored. Kept as a plain string so
    # reserved local demo domains (e.g. the required `admin@shopsphere.local`)
    # can be returned even though `email-validator` rejects special-use TLDs.
    # Registration input still goes through `UserBase.email` (EmailStr).
    email: str
    id: str
    phone: Optional[str] = None
    role: str
    is_active: bool
    status: str
    status_reason: Optional[str] = None
    status_changed_at: Optional[datetime] = None
    created_at: datetime
    # Populated on self/auth/admin responses only (never public catalog endpoints)
    seller_application_id: Optional[str] = None
    seller_application_status: Optional[str] = None
    seller_application_store_name: Optional[str] = None
    seller_application_reason: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class Token(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "bearer"


class AuthResponse(Token):
    user: UserResponse


# ---------------------------------------------------------------------------
# Admin user governance schemas
# ---------------------------------------------------------------------------

class UserListItem(UserResponse):
    """Flattened row for the admin users table."""
    pass


class UserStatusChange(BaseModel):
    status: Literal["active", "suspended", "deactivated"]
    reason: Annotated[str, Field(min_length=1, max_length=1000)]
    # Optional suspension expiry for temporary suspensions. Required when
    # status == "suspended" and the suspension should auto-expire.
    suspended_until: Optional[datetime] = None

    @field_validator("reason")
    @classmethod
    def trim_reason(cls, v: str) -> str:
        return v.strip()

    @model_validator(mode="after")
    def validate_suspension(self):
        if self.status == "suspended" and self.suspended_until is not None:
            if self.suspended_until <= datetime.now(UTC):
                raise ValueError("Suspension expiry must be in the future")
        return self


class UserRoleChange(BaseModel):
    role: Literal["customer", "seller", "admin"]
    reason: Annotated[str, Field(min_length=1, max_length=1000)]

    @field_validator("role")
    @classmethod
    def valid_role(cls, v: str) -> str:
        if v not in ("customer", "seller", "admin"):
            raise ValueError("role must be customer, seller, or admin")
        return v

    @field_validator("reason")
    @classmethod
    def trim_reason(cls, v: str) -> str:
        return v.strip()


class UserDetail(UserResponse):
    """Full user profile for admin inspection, including related activity."""
    order_count: int = 0
    product_count: int = 0
    active_listing_count: int = 0
    application_status: Optional[str] = None
    store_name: Optional[str] = None


class UserFilter(BaseModel):
    q: Optional[str] = None
    role: Optional[Literal["customer", "seller", "admin"]] = None
    status: Optional[Literal["active", "suspended", "deactivated"]] = None
    page: int = Field(default=1, ge=1)
    limit: int = Field(default=24, ge=1, le=100)


class PaginatedUsers(BaseModel):
    items: List[UserListItem] = []
    total: int = 0
    page: int = 1
    limit: int = 24

    model_config = ConfigDict(from_attributes=True)
