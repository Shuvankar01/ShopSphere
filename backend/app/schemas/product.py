"""Product-domain Pydantic schemas."""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


def discount_percentage_for(mrp: Optional[Decimal], price: Decimal) -> Optional[Decimal]:
    """Derive the display discount percentage from the list and selling price."""
    if mrp is None:
        return None
    mrp_d = Decimal(str(mrp))
    price_d = Decimal(str(price))
    if mrp_d <= 0 or mrp_d <= price_d:
        return None
    pct = ((mrp_d - price_d) / mrp_d) * Decimal("100")
    return pct.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

# ---------------------------------------------------------------------------
# Category
# ---------------------------------------------------------------------------

class CategoryCreate(BaseModel):
    name: str
    description: Optional[str] = None
    parent_id: Optional[str] = None
    slug: Optional[str] = None


class CategoryUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    parent_id: Optional[str] = None
    slug: Optional[str] = None
    is_active: Optional[bool] = None


class CategoryResponse(BaseModel):
    id: str
    name: str
    slug: Optional[str] = None
    description: Optional[str] = None
    parent_id: Optional[str] = None
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# Brand
# ---------------------------------------------------------------------------

class BrandCreate(BaseModel):
    name: str
    description: Optional[str] = None
    logo_url: Optional[str] = None


class BrandUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    logo_url: Optional[str] = None
    is_active: Optional[bool] = None


class BrandResponse(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    logo_url: Optional[str] = None
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# Product Image
# ---------------------------------------------------------------------------

class ProductImageResponse(BaseModel):
    id: str
    product_id: str
    url: str
    alt_text: Optional[str] = None
    sort_order: int

    model_config = ConfigDict(from_attributes=True)


class ProductImageCreate(BaseModel):
    url: str
    alt_text: Optional[str] = None
    sort_order: int = 0


class ProductImageReorder(BaseModel):
    """Reorder an existing gallery. The order of `image_ids` becomes the
    gallery order. `primary_image_id`, when supplied, is moved to the front and
    therefore becomes the cover image."""

    image_ids: List[str]
    primary_image_id: Optional[str] = None


# ---------------------------------------------------------------------------
# Product Variant
# ---------------------------------------------------------------------------

class ProductVariantCreate(BaseModel):
    sku: str
    name: str
    price_override: Optional[Decimal] = None
    stock: int = 0
    attributes: Optional[str] = None  # JSON string


class ProductVariantUpdate(BaseModel):
    name: Optional[str] = None
    price_override: Optional[Decimal] = None
    stock: Optional[int] = None
    attributes: Optional[str] = None
    is_active: Optional[bool] = None


class ProductVariantResponse(BaseModel):
    id: str
    product_id: str
    sku: str
    name: str
    price_override: Optional[Decimal] = None
    stock: int
    attributes: Optional[str] = None
    is_active: bool

    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# Product
# ---------------------------------------------------------------------------

class ProductBase(BaseModel):
    name: str
    slug: Optional[str] = None
    description: str
    short_description: Optional[str] = None
    sku: Optional[str] = None
    # Money contract: `price` is the selling price in INR; `mrp` is the
    # original/list price in INR. `discount_price` is accepted only for legacy
    # clients that send price=MRP + discount_price=selling price.
    price: Decimal
    mrp: Optional[Decimal] = None
    discount_percentage: Optional[Decimal] = None
    discount_price: Optional[Decimal] = None
    stock: int = 0
    image_url: Optional[str] = None
    specifications: Optional[str] = None  # JSON string of key/value specs
    highlights: Optional[str] = None  # JSON string of highlights
    category_id: str
    brand_id: Optional[str] = None

    @field_validator("price", "mrp")
    @classmethod
    def price_must_be_positive(cls, v: Optional[Decimal]) -> Optional[Decimal]:
        if v is not None and v <= 0:
            raise ValueError("Price must be greater than zero")
        return v

    @field_validator("image_url", mode="before")
    @classmethod
    def normalize_optional_image_url(cls, v):
        if v is None:
            return None
        if isinstance(v, str):
            s = v.strip()
            return s or None
        return v

    @field_validator("discount_percentage")
    @classmethod
    def discount_pct_range(cls, v: Optional[Decimal]) -> Optional[Decimal]:
        if v is not None and not (0 <= v <= 100):
            raise ValueError("Discount percentage must be between 0 and 100")
        return v

    @model_validator(mode="after")
    def normalize_pricing(self):
        # Legacy create payload: price was the MRP and discount_price the
        # selling price. Map it deterministically to the INR contract and never
        # persist discount_price for new rows.
        if self.discount_price is not None:
            if self.mrp is not None and self.mrp != self.price:
                raise ValueError("Send either 'mrp' or the legacy 'discount_price', not both")
            if self.discount_price >= self.price:
                raise ValueError("Discount price must be less than price")
            self.mrp = self.price
            self.price = self.discount_price
            self.discount_price = None

        if self.mrp is not None:
            if self.mrp <= self.price:
                raise ValueError("MRP must be greater than the selling price")
            self.discount_percentage = discount_percentage_for(self.mrp, self.price)
        else:
            # A percentage without an original price cannot be displayed.
            self.discount_percentage = None
        return self


class ProductCreate(ProductBase):
    pass


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    slug: Optional[str] = None
    description: Optional[str] = None
    short_description: Optional[str] = None
    sku: Optional[str] = None
    price: Optional[Decimal] = None
    mrp: Optional[Decimal] = None
    discount_percentage: Optional[Decimal] = None
    discount_price: Optional[Decimal] = None
    stock: Optional[int] = None
    image_url: Optional[str] = None
    specifications: Optional[str] = None
    highlights: Optional[str] = None
    category_id: Optional[str] = None
    brand_id: Optional[str] = None
    is_active: Optional[bool] = None

    @field_validator("image_url", mode="before")
    @classmethod
    def normalize_update_image_url(cls, v):
        if v is None:
            return None
        if isinstance(v, str):
            s = v.strip()
            return s or None
        return v

    @field_validator("price", "mrp")
    @classmethod
    def price_must_be_positive(cls, v: Optional[Decimal]) -> Optional[Decimal]:
        if v is not None and v <= 0:
            raise ValueError("Price must be greater than zero")
        return v


class ProductResponse(BaseModel):
    id: str
    name: str
    slug: Optional[str] = None
    description: str
    short_description: Optional[str] = None
    sku: Optional[str] = None
    price: Decimal
    mrp: Optional[Decimal] = None
    discount_percentage: Optional[Decimal] = None
    discount_price: Optional[Decimal] = None
    stock: int
    image_url: Optional[str] = None
    specifications: Optional[str] = None
    highlights: Optional[str] = None
    category_id: str
    brand_id: Optional[str] = None
    seller_id: str
    seller_name: Optional[str] = None
    is_active: bool
    created_at: datetime
    updated_at: Optional[datetime] = None
    rating: Optional[Decimal] = None
    review_count: int = 0
    category: Optional[CategoryResponse] = None
    brand: Optional[BrandResponse] = None
    images: List[ProductImageResponse] = []
    variants: List[ProductVariantResponse] = []

    model_config = ConfigDict(from_attributes=True)


class PaginatedProducts(BaseModel):
    items: List[ProductResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


# ---------------------------------------------------------------------------
# Review
# ---------------------------------------------------------------------------

class ReviewCreate(BaseModel):
    rating: int
    # Text is optional: a star rating with optional images is a valid review.
    comment: Optional[str] = None
    # Optional already-uploaded image URLs (via the review upload endpoint).
    image_urls: List[str] = []

    @field_validator("rating")
    @classmethod
    def rating_range(cls, v: int) -> int:
        if not (1 <= v <= 5):
            raise ValueError("Rating must be between 1 and 5")
        return v

    @field_validator("comment")
    @classmethod
    def trim_comment(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if len(cleaned) > 2000:
            raise ValueError("Review text must be at most 2000 characters")
        return cleaned or None

    @field_validator("image_urls")
    @classmethod
    def validate_images(cls, v: List[str]) -> List[str]:
        if len(v) > 5:
            raise ValueError("A review can have at most 5 images")
        if len(set(v)) != len(v):
            raise ValueError("Duplicate review images are not allowed")
        for url in v:
            if not (url.startswith("/uploads/") or url.startswith("http://") or url.startswith("https://")):
                raise ValueError("Review image URLs must be uploaded files or http(s) URLs")
        return v


class ReviewImageResponse(BaseModel):
    id: str
    url: str
    sort_order: int

    model_config = ConfigDict(from_attributes=True)


class ReviewResponse(BaseModel):
    id: str
    user_id: str
    user_name: str
    product_id: str
    rating: int
    comment: Optional[str] = None
    is_verified: bool = False
    moderation_status: str = "approved"
    moderation_reason: Optional[str] = None
    seller_response: Optional[str] = None
    seller_response_at: Optional[datetime] = None
    helpful_count: int = 0
    images: List[ReviewImageResponse] = []
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ReviewSellerReply(BaseModel):
    response: str = Field(min_length=2, max_length=2000)

    @field_validator("response")
    @classmethod
    def clean_response(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Response cannot be blank")
        return cleaned


class ReviewReportCreate(BaseModel):
    reason: Literal["spam", "inappropriate", "fake", "irrelevant", "other"]
    details: Optional[str] = Field(default=None, max_length=1000)


class ReviewReportResponse(BaseModel):
    id: str
    review_id: str
    user_id: str
    reason: str
    details: Optional[str] = None
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ProductAnswerCreate(BaseModel):
    answer: str = Field(min_length=2, max_length=2000)

    @field_validator("answer")
    @classmethod
    def clean_answer(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Answer cannot be blank")
        return cleaned


class ProductAnswerResponse(BaseModel):
    id: str
    question_id: str
    user_id: str
    user_name: str
    user_role: str
    answer: str
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ProductQuestionCreate(BaseModel):
    question: str = Field(min_length=5, max_length=1000)

    @field_validator("question")
    @classmethod
    def clean_question(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Question cannot be blank")
        return cleaned


class ProductQuestionResponse(BaseModel):
    id: str
    product_id: str
    user_id: str
    user_name: str
    question: str
    status: str
    created_at: datetime
    answers: List[ProductAnswerResponse] = []

    model_config = ConfigDict(from_attributes=True)


class ReviewModerationUpdate(BaseModel):
    action: str  # approve / reject
    reason: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("action")
    @classmethod
    def valid_action(cls, v: str) -> str:
        if v not in ("approve", "reject"):
            raise ValueError("action must be 'approve' or 'reject'")
        return v

    @field_validator("reason")
    @classmethod
    def trim_reason(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return v.strip() or None


# ---------------------------------------------------------------------------
# Catalog requests (seller-initiated category/brand creation)
# ---------------------------------------------------------------------------

class CatalogRequestCreate(BaseModel):
    request_type: Literal["category", "brand"]
    name: str
    description: Optional[str] = None

    @field_validator("name")
    @classmethod
    def normalize_name(cls, v: str) -> str:
        cleaned = " ".join(v.split())
        if len(cleaned) < 2:
            raise ValueError("Name must be at least 2 characters")
        if len(cleaned) > 100:
            raise ValueError("Name must be at most 100 characters")
        return cleaned

    @field_validator("description")
    @classmethod
    def trim_description(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None


class CatalogRequestResponse(BaseModel):
    id: str
    request_type: str
    name: str
    description: Optional[str] = None
    status: str
    requested_by: str
    requested_by_name: Optional[str] = None
    reviewed_by: Optional[str] = None
    review_note: Optional[str] = None
    created_category_id: Optional[str] = None
    created_brand_id: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class CatalogRequestModeration(BaseModel):
    action: Literal["approve", "reject"]
    review_note: Optional[str] = None

    @field_validator("review_note")
    @classmethod
    def trim_note(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None
