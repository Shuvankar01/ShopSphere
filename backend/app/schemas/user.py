from datetime import UTC, datetime
from typing import Annotated, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


class UserBase(BaseModel):
    # Column lengths: full_name VARCHAR(100), email VARCHAR(255)
    full_name: Annotated[str, Field(min_length=2, max_length=100)]
    email: Annotated[EmailStr, Field(max_length=255)]

class UserCreate(UserBase):
    # Same policy as the frontend: 8-128 characters.
    password: Annotated[str, Field(min_length=8, max_length=128)]
    # Self-registration may only grant customer/seller. Admin accounts are
    # created by scripts/seed.py or scripts/create_admin.py — never via the API
    # (prevents privilege escalation).
    role: Literal["customer", "seller"] = "customer"

class ChangePasswordRequest(BaseModel):
    current_password: Annotated[str, Field(min_length=1, max_length=128)]
    new_password: Annotated[str, Field(min_length=8, max_length=128)]

class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None

class UserResponse(UserBase):
    # Responses only echo what is already stored. Kept as a plain string so
    # reserved local demo domains (e.g. the required `admin@shopsphere.local`)
    # can be returned even though `email-validator` rejects special-use TLDs.
    # Registration input still goes through `UserBase.email` (EmailStr).
    email: str
    id: str
    role: str
    is_active: bool
    status: str
    status_reason: Optional[str] = None
    status_changed_at: Optional[datetime] = None
    created_at: datetime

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
