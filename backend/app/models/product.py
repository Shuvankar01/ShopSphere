"""Product domain models: Category, Brand, Product, ProductVariant, ProductImage, Review."""
import uuid
from decimal import Decimal
from sqlalchemy import (
    Column, String, Integer, ForeignKey, Text, DateTime, Numeric,
    Boolean, UniqueConstraint, CheckConstraint, Index,
)
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.models.base import Base


class Category(Base):
    __tablename__ = "categories"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    name = Column(String(100), nullable=False, unique=True)
    slug = Column(String(100), nullable=True, unique=True, index=True)
    description = Column(Text, nullable=True)
    parent_id = Column(String, ForeignKey("categories.id"), nullable=True, index=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # self-referential hierarchy
    parent = relationship("Category", remote_side="Category.id", back_populates="children")
    children = relationship("Category", back_populates="parent")
    products = relationship("Product", back_populates="category")

    __table_args__ = (
        CheckConstraint("id != parent_id", name="ck_category_no_self_parent"),
    )


class Brand(Base):
    __tablename__ = "brands"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    name = Column(String(100), nullable=False, unique=True)
    description = Column(Text, nullable=True)
    logo_url = Column(String(1000), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    products = relationship("Product", back_populates="brand")


class CatalogRequest(Base):
    """Seller-initiated request to add a category or brand.

    Category/brand mutation stays admin-only; sellers submit a request that an
    admin can approve (creating the taxonomy row) or reject. Names are stored
    verbatim for display plus a normalized form for case-insensitive duplicate
    detection.
    """

    __tablename__ = "catalog_requests"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    request_type = Column(String(20), nullable=False)  # category / brand
    name = Column(String(100), nullable=False)
    normalized_name = Column(String(100), nullable=False, index=True)
    description = Column(Text, nullable=True)
    status = Column(String(20), nullable=False, default="pending")  # pending / approved / rejected
    requested_by = Column(String, ForeignKey("users.id"), nullable=False, index=True)
    reviewed_by = Column(String, ForeignKey("users.id"), nullable=True)
    review_note = Column(Text, nullable=True)
    created_category_id = Column(String, ForeignKey("categories.id"), nullable=True)
    created_brand_id = Column(String, ForeignKey("brands.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    requester = relationship("User", foreign_keys=[requested_by], lazy="joined")

    __table_args__ = (
        CheckConstraint(
            "request_type IN ('category', 'brand')",
            name="ck_catalog_request_type",
        ),
        CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="ck_catalog_request_status",
        ),
        Index("ix_catalog_requests_status", "status"),
    )


class Product(Base):
    __tablename__ = "products"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    name = Column(String(200), nullable=False, index=True)
    slug = Column(String(255), nullable=True, unique=True, index=True)
    description = Column(Text, nullable=False)
    short_description = Column(Text, nullable=True)
    sku = Column(String(100), nullable=True, unique=True, index=True)
    # Money contract: `price` is the selling price in INR, `mrp` is the
    # original/list price in INR (nullable), and `discount_percentage` is the
    # derived saving. `discount_price` is retained only as a legacy input
    # column for backward compatibility; new writes leave it NULL.
    price = Column(Numeric(10, 2), nullable=False)
    mrp = Column(Numeric(10, 2), nullable=True)
    discount_percentage = Column(Numeric(5, 2), nullable=True)
    discount_price = Column(Numeric(10, 2), nullable=True)
    stock = Column(Integer, nullable=False, default=0)
    image_url = Column(String(1000), nullable=True)
    specifications = Column(Text, nullable=True)         # JSON string of key/value specs
    highlights = Column(Text, nullable=True)             # JSON string of highlights
    rating = Column(Numeric(3, 2), nullable=True)
    review_count = Column(Integer, nullable=False, default=0)
    is_active = Column(Boolean, nullable=False, default=True)

    category_id = Column(String, ForeignKey("categories.id"), nullable=False, index=True)
    brand_id = Column(String, ForeignKey("brands.id"), nullable=True, index=True)
    seller_id = Column(String, ForeignKey("users.id"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    category = relationship("Category", back_populates="products")
    brand = relationship("Brand", back_populates="products")
    seller = relationship("User", foreign_keys=[seller_id], viewonly=True)
    reviews = relationship("Review", back_populates="product", cascade="all, delete-orphan")
    variants = relationship("ProductVariant", back_populates="product", cascade="all, delete-orphan")
    images = relationship("ProductImage", back_populates="product", cascade="all, delete-orphan", order_by="ProductImage.sort_order")
    inventory = relationship("Inventory", back_populates="product", uselist=False, cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("price > 0", name="ck_product_price_positive"),
        CheckConstraint("mrp IS NULL OR mrp > price", name="ck_product_mrp_gt_price"),
        CheckConstraint(
            "discount_percentage IS NULL OR "
            "(discount_percentage >= 0 AND discount_percentage <= 100)",
            name="ck_product_discount_pct_range",
        ),
        CheckConstraint("discount_price IS NULL OR discount_price < price", name="ck_product_discount_lt_price"),
        CheckConstraint("stock >= 0", name="ck_product_stock_nonneg"),
        # category_id / seller_id already indexed via index=True on the columns —
        # redeclaring them as explicit Index objects causes duplicate CREATE INDEX.
        Index("ix_products_is_active", "is_active"),
        # Filter/sort support (matching the Part 2 migration).
        Index("ix_products_rating", "rating"),
        Index("ix_products_mrp", "mrp"),
        Index("ix_products_discount_price", "discount_price"),
        # PostgreSQL trigram GIN indexes make '%term%' ILIKE search fast.
        # Requires the pg_trgm extension (created in the migration and in the
        # test conftest before Base.metadata.create_all).
        Index(
            "ix_products_name_trgm",
            "name",
            postgresql_using="gin",
            postgresql_ops={"name": "gin_trgm_ops"},
        ),
        Index(
            "ix_products_description_trgm",
            "description",
            postgresql_using="gin",
            postgresql_ops={"description": "gin_trgm_ops"},
        ),
    )


class ProductVariant(Base):
    __tablename__ = "product_variants"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    product_id = Column(String, ForeignKey("products.id"), nullable=False, index=True)
    sku = Column(String(100), nullable=False, unique=True)
    name = Column(String(200), nullable=False)          # e.g. "Red / XL"
    price_override = Column(Numeric(10, 2), nullable=True)  # None = use product price
    stock = Column(Integer, nullable=False, default=0)
    attributes = Column(Text, nullable=True)            # JSON string: {"color":"Red","size":"XL"}
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    product = relationship("Product", back_populates="variants")

    __table_args__ = (
        CheckConstraint("stock >= 0", name="ck_variant_stock_nonneg"),
    )


class ProductImage(Base):
    __tablename__ = "product_images"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    product_id = Column(String, ForeignKey("products.id"), nullable=False, index=True)
    url = Column(String(1000), nullable=False)
    alt_text = Column(String(500), nullable=True)
    sort_order = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    product = relationship("Product", back_populates="images")


class Review(Base):
    """Product review with moderation. `is_verified` is derived from backend
    order data (a paid order containing the product), never from the client.
    Only `approved` reviews are shown publicly / counted in the rating."""

    __tablename__ = "reviews"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String, ForeignKey("users.id"), nullable=False, index=True)
    user_name = Column(String(100), nullable=False)
    product_id = Column(String, ForeignKey("products.id"), nullable=False, index=True)
    rating = Column(Integer, nullable=False)
    # Text is optional: buyers may submit a star rating with images only.
    comment = Column(Text, nullable=True)
    is_verified = Column(Boolean, nullable=False, default=False)
    moderation_status = Column(String(20), nullable=False, default="pending")  # pending / approved / rejected
    moderation_reason = Column(Text, nullable=True)  # admin-recorded reason for approve/reject
    seller_response = Column(Text, nullable=True)  # seller reply to the customer review
    seller_response_at = Column(DateTime(timezone=True), nullable=True)
    helpful_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    product = relationship("Product", back_populates="reviews")
    images = relationship("ReviewImage", back_populates="review", cascade="all, delete-orphan")
    helpful_votes = relationship("ReviewVote", back_populates="review", cascade="all, delete-orphan")

    __table_args__ = (
        UniqueConstraint("user_id", "product_id", name="uq_one_review_per_user_product"),
        CheckConstraint("rating >= 1 AND rating <= 5", name="ck_review_rating_range"),
        CheckConstraint(
            "moderation_status IN ('pending', 'approved', 'rejected')",
            name="ck_review_moderation_status",
        ),
    )


class ReviewImage(Base):
    __tablename__ = "review_images"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    review_id = Column(String, ForeignKey("reviews.id"), nullable=False, index=True)
    url = Column(String(1000), nullable=False)
    sort_order = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    review = relationship("Review", back_populates="images")


class ReviewVote(Base):
    """Helpful votes on reviews: one vote per user per review."""
    __tablename__ = "review_votes"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    review_id = Column(String, ForeignKey("reviews.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    review = relationship("Review", back_populates="helpful_votes")
    user = relationship("User")

    __table_args__ = (
        UniqueConstraint("review_id", "user_id", name="uq_review_votes_review_user"),
    )


class ReviewReport(Base):
    """Flagging/reporting reviews for moderation."""
    __tablename__ = "review_reports"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    review_id = Column(String, ForeignKey("reviews.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    reason = Column(String(50), nullable=False)  # spam, inappropriate, fake, irrelevant, other
    details = Column(Text, nullable=True)
    status = Column(String(20), nullable=False, default="pending")  # pending, reviewed, dismissed
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    review = relationship("Review")
    reporter = relationship("User")

    __table_args__ = (
        UniqueConstraint("review_id", "user_id", name="uq_review_reports_review_user"),
        CheckConstraint(
            "reason IN ('spam', 'inappropriate', 'fake', 'irrelevant', 'other')",
            name="ck_review_reports_reason",
        ),
        CheckConstraint(
            "status IN ('pending', 'reviewed', 'dismissed')",
            name="ck_review_reports_status",
        ),
    )


class ProductQuestion(Base):
    """Customer questions on products."""
    __tablename__ = "product_questions"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    product_id = Column(String, ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    user_name = Column(String(100), nullable=False)
    question = Column(Text, nullable=False)
    status = Column(String(20), nullable=False, default="approved")  # approved, pending, rejected
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    product = relationship("Product")
    user = relationship("User")
    answers = relationship("ProductAnswer", back_populates="question", cascade="all, delete-orphan", order_by="ProductAnswer.created_at")

    __table_args__ = (
        CheckConstraint("status IN ('approved', 'pending', 'rejected')", name="ck_product_questions_status"),
    )


class ProductAnswer(Base):
    """Answers to product questions (by owning sellers or admins)."""
    __tablename__ = "product_answers"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    question_id = Column(String, ForeignKey("product_questions.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    user_name = Column(String(100), nullable=False)
    user_role = Column(String(20), nullable=False)  # seller, admin
    answer = Column(Text, nullable=False)
    status = Column(String(20), nullable=False, default="approved")  # approved, pending, rejected
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    question = relationship("ProductQuestion", back_populates="answers")
    user = relationship("User")

    __table_args__ = (
        CheckConstraint("user_role IN ('seller', 'admin')", name="ck_product_answers_user_role"),
        CheckConstraint("status IN ('approved', 'pending', 'rejected')", name="ck_product_answers_status"),
    )


class SellerApplication(Base):
    """Seller application workflow: not_applied -> pending -> approved / rejected.

    A row exists once a user has applied. Absence of a row means `not_applied`.
    At most one `pending` application per user is enforced by a partial unique
    index (see migration). Approval sets users.role = 'seller' and syncs
    user_roles; role activation happens ONLY through this approval path.
    """

    __tablename__ = "seller_applications"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    store_name = Column(String(200), nullable=False)
    business_name = Column(String(200), nullable=True)
    contact_email = Column(String(255), nullable=False)
    contact_phone = Column(String(50), nullable=True)
    address = Column(Text, nullable=True)
    tax_identifier = Column(String(100), nullable=True)  # PAN / GSTIN / Tax ID (masked on ordinary views)
    document_url = Column(String(1000), nullable=True)   # KYC verification document (private)
    status = Column(String(20), nullable=False, default="pending", index=True)  # not_applied / pending / approved / rejected
    admin_reason = Column(Text, nullable=True)
    reviewed_by = Column(String, ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=True)

    user = relationship("User", foreign_keys=[user_id])
    reviewer = relationship("User", foreign_keys=[reviewed_by])

    __table_args__ = (
        CheckConstraint(
            "status IN ('not_applied', 'pending', 'approved', 'rejected')",
            name="ck_seller_application_status",
        ),
    )
