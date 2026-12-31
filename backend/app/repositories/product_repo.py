"""Product repository — all DB operations for products, categories, brands, reviews, images, variants."""
from __future__ import annotations

from decimal import Decimal
from typing import List, Optional, Tuple

from sqlalchemy import and_, asc, case, desc, exists, func, or_
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.config import settings
from app.models.product import (
    Brand,
    CatalogRequest,
    Category,
    Product,
    ProductImage,
    ProductVariant,
    Review,
    ReviewImage,
    ReviewVote,
    ReviewReport,
    ProductQuestion,
    ProductAnswer,
    SellerApplication,
)
from app.models.user import User
from app.schemas.product import (
    BrandCreate,
    BrandUpdate,
    CatalogRequestCreate,
    CategoryCreate,
    CategoryUpdate,
    ProductCreate,
    ProductImageCreate,
    ProductUpdate,
    ProductVariantCreate,
    ProductVariantUpdate,
    ReviewCreate,
)


def normalize_catalog_name(name: str) -> str:
    """Canonical case/whitespace form used for duplicate detection."""
    return " ".join(name.split()).strip().casefold()


class ProductRepository:
    def __init__(self, db: Session):
        self.db = db

    # ------------------------------------------------------------------
    # Categories
    # ------------------------------------------------------------------

    def get_categories(self, include_inactive: bool = False) -> List[Category]:
        q = self.db.query(Category)
        if not include_inactive:
            q = q.filter(Category.is_active == True)
        return q.order_by(Category.name).all()

    def get_category(self, category_id: str) -> Optional[Category]:
        return self.db.query(Category).filter(Category.id == category_id).first()

    def get_category_by_name(self, name: str) -> Optional[Category]:
        return (
            self.db.query(Category)
            .filter(func.lower(Category.name) == normalize_catalog_name(name))
            .first()
        )

    def get_category_by_id_or_slug(self, ref: str) -> Optional[Category]:
        """Resolve a category by primary key ID or case-insensitive slug."""
        normalized = ref.strip()
        if not normalized:
            return None
        return (
            self.db.query(Category)
            .filter(
                or_(
                    Category.id == normalized,
                    func.lower(Category.slug) == normalized.lower(),
                )
            )
            .first()
        )

    def get_category_descendant_ids(self, category_id_or_slug: str) -> List[str]:
        """All ids in the category's subtree (the category itself first), for
        hierarchical filtering. Accepts either category ID or slug.

        Uses a visited set to stay cycle-safe and returns [] when no matching
        category exists so callers never match unintended records.
        """
        root = self.get_category_by_id_or_slug(category_id_or_slug)
        if not root:
            return []
        ids: List[str] = [root.id]
        seen = {root.id}
        frontier = [root.id]
        while frontier:
            nxt = (
                self.db.query(Category.id)
                .filter(Category.parent_id.in_(frontier))
                .all()
            )
            next_frontier: List[str] = []
            for row in nxt:
                cid = row[0]
                if cid not in seen:
                    seen.add(cid)
                    ids.append(cid)
                    next_frontier.append(cid)
            frontier = next_frontier
        return ids

    def create_category(self, data: CategoryCreate) -> Category:
        cat = Category(**data.model_dump())
        self.db.add(cat)
        self.db.commit()
        self.db.refresh(cat)
        return cat

    def update_category(self, cat: Category, data: CategoryUpdate) -> Category:
        update_data = data.model_dump(exclude_unset=True)
        # Validate slug uniqueness if changing.
        if "slug" in update_data and update_data["slug"] is not None:
            existing = (
                self.db.query(Category)
                .filter(Category.slug == update_data["slug"], Category.id != cat.id)
                .first()
            )
            if existing:
                raise ValueError(f"Slug '{update_data['slug']}' is already in use")
        # Validate name uniqueness (case-insensitive) if changing.
        if "name" in update_data and update_data["name"] is not None:
            normalized = normalize_catalog_name(update_data["name"])
            existing = (
                self.db.query(Category)
                .filter(func.lower(Category.name) == normalized, Category.id != cat.id)
                .first()
            )
            if existing:
                raise ValueError(f"Category '{update_data['name']}' already exists")
        # Auto-generate slug from name if name changed and no slug provided.
        if "name" in update_data and update_data["name"] is not None:
            if "slug" not in update_data or update_data["slug"] is None:
                update_data["slug"] = self._slugify(update_data["name"])
        for field, value in update_data.items():
            setattr(cat, field, value)
        self.db.commit()
        self.db.refresh(cat)
        return cat

    @staticmethod
    def _slugify(name: str) -> str:
        import re

        slug = name.strip().lower()
        slug = re.sub(r"[^a-z0-9]+", "-", slug)
        slug = re.sub(r"-+", "-", slug).strip("-")
        return slug or "category"

    # ------------------------------------------------------------------
    # Brands
    # ------------------------------------------------------------------

    def get_brands(self, include_inactive: bool = False) -> List[Brand]:
        q = self.db.query(Brand)
        if not include_inactive:
            q = q.filter(Brand.is_active == True)
        return q.order_by(Brand.name).all()

    def get_brand(self, brand_id: str) -> Optional[Brand]:
        return self.db.query(Brand).filter(Brand.id == brand_id).first()

    def get_brand_by_name(self, name: str) -> Optional[Brand]:
        return (
            self.db.query(Brand)
            .filter(func.lower(Brand.name) == normalize_catalog_name(name))
            .first()
        )

    def create_brand(self, data: BrandCreate) -> Brand:
        brand = Brand(**data.model_dump())
        self.db.add(brand)
        self.db.commit()
        self.db.refresh(brand)
        return brand

    def update_brand(self, brand: Brand, data: BrandUpdate) -> Brand:
        update_data = data.model_dump(exclude_unset=True)
        # Validate name uniqueness (case-insensitive) if changing.
        if "name" in update_data and update_data["name"] is not None:
            normalized = normalize_catalog_name(update_data["name"])
            existing = (
                self.db.query(Brand)
                .filter(func.lower(Brand.name) == normalized, Brand.id != brand.id)
                .first()
            )
            if existing:
                raise ValueError(f"Brand '{update_data['name']}' already exists")
        for field, value in update_data.items():
            setattr(brand, field, value)
        self.db.commit()
        self.db.refresh(brand)
        return brand

    # ------------------------------------------------------------------
    # Products
    # ------------------------------------------------------------------

    def get_product(self, product_id: str) -> Optional[Product]:
        return (
            self.db.query(Product)
            .options(
                joinedload(Product.category),
                joinedload(Product.brand),
                joinedload(Product.seller),
                joinedload(Product.images),
                joinedload(Product.variants),
            )
            .filter(Product.id == product_id)
            .first()
        )

    def get_total_count(self) -> int:
        return self.db.query(Product).count()

    @staticmethod
    def _has_valid_image_clause():
        """SQL predicate ensuring a product has at least one non-empty, non-whitespace image URL."""
        ws_chars = " \t\r\n"
        has_pi = exists().where(
            and_(
                ProductImage.product_id == Product.id,
                ProductImage.url.isnot(None),
                func.length(func.btrim(ProductImage.url, ws_chars)) > 0,
            )
        )
        has_main = and_(
            Product.image_url.isnot(None),
            func.length(func.btrim(Product.image_url, ws_chars)) > 0,
        )
        return or_(has_main, has_pi)

    @staticmethod
    def _has_valid_main_image_sql():
        """SQL predicate requiring a non-empty raster main image URL (`products.image_url`)."""
        ws_chars = " \t\r\n"
        lower_url = func.lower(func.btrim(Product.image_url, ws_chars))
        return and_(
            Product.image_url.isnot(None),
            func.length(func.btrim(Product.image_url, ws_chars)) > 0,
            or_(
                lower_url.like("%.webp"),
                lower_url.like("%.webp?%"),
                lower_url.like("%.jpg"),
                lower_url.like("%.jpg?%"),
                lower_url.like("%.jpeg"),
                lower_url.like("%.jpeg?%"),
                lower_url.like("%.png"),
                lower_url.like("%.png?%"),
            ),
        )

    def list_products(
        self,
        q: Optional[str] = None,
        category: Optional[str] = None,
        brand_id: Optional[str] = None,
        min_price: Optional[Decimal] = None,
        max_price: Optional[Decimal] = None,
        min_rating: Optional[float] = None,
        in_stock: Optional[bool] = None,
        has_discount: Optional[bool] = None,
        has_image: Optional[bool] = None,
        sort: str = "newest",
        skip: int = 0,
        limit: int = 24,
        seller_id: Optional[str] = None,
        include_inactive: bool = False,
    ) -> Tuple[List[Product], int]:
        query = (
            self.db.query(Product)
            .options(
                joinedload(Product.category),
                joinedload(Product.brand),
                joinedload(Product.seller),
                selectinload(Product.images),
                selectinload(Product.variants),
            )
        )

        if not include_inactive:
            query = query.filter(Product.is_active == True)  # noqa: E712
            # Hide listings from sellers whose account is not active, so
            # suspended/deactivated sellers cannot sell through the public catalog.
            query = query.join(User, User.id == Product.seller_id).filter(
                User.status == "active"
            )
            if settings.REQUIRE_MAIN_IMAGE_FOR_PUBLIC:
                query = query.filter(self._has_valid_main_image_sql())
        if q:
            query = query.filter(
                or_(
                    Product.name.ilike(f"%{q}%"),
                    Product.description.ilike(f"%{q}%"),
                    Product.sku.ilike(f"%{q}%"),
                )
            )
        if category:
            # Category filter includes every descendant of the chosen category.
            cat_ids = self.get_category_descendant_ids(category)
            query = query.filter(Product.category_id.in_(cat_ids))
        if brand_id:
            query = query.filter(Product.brand_id == brand_id)
        if min_price is not None:
            query = query.filter(Product.price >= min_price)
        if max_price is not None:
            query = query.filter(Product.price <= max_price)
        if min_rating is not None:
            query = query.filter(Product.rating >= min_rating)
        if in_stock is True:
            query = query.filter(Product.stock > 0)
        if has_discount is True:
            # New rows express discounts via MRP + selling price; legacy rows
            # may still carry discount_price.
            query = query.filter(
                or_(Product.mrp != None, Product.discount_price != None)
            )
        if has_image is True:
            query = query.filter(self._has_valid_image_clause())
        if seller_id:
            query = query.filter(Product.seller_id == seller_id)

        total = query.count()

        if sort == "newest":
            query = query.order_by(desc(Product.created_at), desc(Product.id))
        elif sort == "price_asc":
            query = query.order_by(asc(Product.price), desc(Product.id))
        elif sort == "price_desc":
            query = query.order_by(desc(Product.price), desc(Product.id))
        elif sort == "rating":
            query = query.order_by(desc(Product.rating).nullslast(), desc(Product.id))
        elif sort == "popularity":
            query = query.order_by(desc(Product.review_count), desc(Product.created_at), desc(Product.id))
        elif sort == "discount":
            query = query.order_by(desc(Product.discount_percentage).nullslast(), desc(Product.id))
        else:
            # Deterministic default fallback for unknown/arbitrary sort keys
            query = query.order_by(desc(Product.created_at), desc(Product.id))

        if not include_inactive and settings.REQUIRE_MAIN_IMAGE_FOR_PUBLIC:
            from app.utils.product_visibility import is_valid_main_image_url

            candidates = query.all()
            valid_products = [
                p
                for p in candidates
                if is_valid_main_image_url(p.image_url, verify_file_on_disk=True)
            ]
            total = len(valid_products)
            products = valid_products[skip : skip + limit]
            return products, total

        products = query.offset(skip).limit(limit).all()
        return products, total

    def create_product(self, data: ProductCreate, seller_id: str) -> Product:
        payload = data.model_dump()
        product = Product(**payload, seller_id=seller_id)
        self.db.add(product)
        self.db.commit()
        self.db.refresh(product)
        return product

    def update_product(self, product: Product, data: ProductUpdate) -> Product:
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(product, field, value)
        self.db.commit()
        self.db.refresh(product)
        return product

    def delete_product(self, product: Product) -> None:
        # Soft deactivation: products are referenced by order_items/reviews and
        # historical records must survive. The row is kept, just hidden.
        product.is_active = False
        self.db.commit()
        self.db.refresh(product)

    def search_suggestions(self, q: str, limit: int = 10) -> List[str]:
        query = (
            self.db.query(Product.name, Product.image_url)
            .join(User, User.id == Product.seller_id)
            .filter(
                Product.name.ilike(f"%{q}%"),
                Product.is_active == True,  # noqa: E712
                User.status == "active",
            )
        )
        if settings.REQUIRE_MAIN_IMAGE_FOR_PUBLIC:
            from app.utils.product_visibility import is_valid_main_image_url

            query = query.filter(self._has_valid_main_image_sql())
            results = [
                name
                for name, img_url in query.all()
                if is_valid_main_image_url(img_url, verify_file_on_disk=True)
            ]
            return results[:limit]
        return [r[0] for r in query.limit(limit).all()]

    def get_related_products(
        self, product: Product, limit: int = 8, has_image: Optional[bool] = None
    ) -> List[Product]:
        """Active products prioritizing same subcategory first, then sibling
        categories in the same parent department, same brand first."""
        cat_ids: List[str] = [product.category_id]
        parent_id = getattr(product.category, "parent_id", None)
        if parent_id:
            siblings = (
                self.db.query(Category.id)
                .filter(Category.parent_id == parent_id, Category.is_active == True)  # noqa: E712
                .all()
            )
            for row in siblings:
                if row[0] not in cat_ids:
                    cat_ids.append(row[0])
            if parent_id not in cat_ids:
                cat_ids.append(parent_id)

        query = (
            self.db.query(Product)
            .options(
                joinedload(Product.category),
                joinedload(Product.brand),
                joinedload(Product.seller),
                selectinload(Product.images),
            )
            .join(User, User.id == Product.seller_id)
            .filter(
                Product.is_active == True,  # noqa: E712
                User.status == "active",
                Product.id != product.id,
                Product.category_id.in_(cat_ids),
            )
        )
        if has_image is True:
            query = query.filter(self._has_valid_image_clause())
        if settings.REQUIRE_MAIN_IMAGE_FOR_PUBLIC:
            from app.utils.product_visibility import is_valid_main_image_url

            query = query.filter(self._has_valid_main_image_sql())
            ordered = query.order_by(
                case((Product.category_id == product.category_id, 0), else_=1),
                case((Product.brand_id == product.brand_id, 0), else_=1),
                desc(Product.review_count),
                desc(Product.created_at),
            ).all()
            return [
                p for p in ordered if is_valid_main_image_url(p.image_url, verify_file_on_disk=True)
            ][:limit]

        return (
            query.order_by(
                case((Product.category_id == product.category_id, 0), else_=1),
                case((Product.brand_id == product.brand_id, 0), else_=1),
                desc(Product.review_count),
                desc(Product.created_at),
            )
            .limit(limit)
            .all()
        )

    # ------------------------------------------------------------------
    # Product Images
    # ------------------------------------------------------------------

    def add_image(self, product_id: str, data: ProductImageCreate) -> ProductImage:
        img = ProductImage(product_id=product_id, **data.model_dump())
        self.db.add(img)
        self.db.commit()
        self.db.refresh(img)
        return img

    def delete_image(self, image: ProductImage) -> None:
        self.db.delete(image)
        self.db.commit()

    def get_image(self, image_id: str) -> Optional[ProductImage]:
        return self.db.query(ProductImage).filter(ProductImage.id == image_id).first()

    def get_images(self, product_id: str) -> List[ProductImage]:
        return (
            self.db.query(ProductImage)
            .filter(ProductImage.product_id == product_id)
            .order_by(ProductImage.sort_order, ProductImage.created_at)
            .all()
        )

    def count_images(self, product_id: str) -> int:
        return (
            self.db.query(func.count(ProductImage.id))
            .filter(ProductImage.product_id == product_id)
            .scalar()
            or 0
        )

    def reorder_images(
        self, product_id: str, image_ids: List[str], primary_image_id: Optional[str] = None
    ) -> List[ProductImage]:
        images = self.get_images(product_id)
        by_id = {img.id: img for img in images}
        # Reject ids that do not belong to this product (IDOR-safe).
        if any(image_id not in by_id for image_id in image_ids):
            raise ValueError("One or more images do not belong to this product")
        if len(set(image_ids)) != len(image_ids):
            raise ValueError("Duplicate image ids are not allowed")
        if primary_image_id is not None and primary_image_id not in by_id:
            raise ValueError("Primary image does not belong to this product")

        ordered = [by_id[image_id] for image_id in image_ids]
        # Any image omitted from the payload keeps its relative order after the
        # explicitly ordered ones (the seller UI always sends the full list).
        omitted = [img for img in images if img.id not in set(image_ids)]
        ordered.extend(omitted)

        if primary_image_id is not None:
            primary = by_id[primary_image_id]
            ordered = [primary] + [img for img in ordered if img.id != primary.id]

        for index, image in enumerate(ordered):
            image.sort_order = index
        self.db.commit()
        return ordered

    # ------------------------------------------------------------------
    # Catalog requests
    # ------------------------------------------------------------------

    def create_catalog_request(
        self, data: CatalogRequestCreate, seller_id: str
    ) -> CatalogRequest:
        request = CatalogRequest(
            request_type=data.request_type,
            name=data.name,
            normalized_name=normalize_catalog_name(data.name),
            description=data.description,
            requested_by=seller_id,
            status="pending",
        )
        self.db.add(request)
        self.db.commit()
        self.db.refresh(request)
        return request

    def get_catalog_request(self, request_id: str) -> Optional[CatalogRequest]:
        return (
            self.db.query(CatalogRequest)
            .filter(CatalogRequest.id == request_id)
            .first()
        )

    def list_catalog_requests(
        self, seller_id: Optional[str] = None, status: Optional[str] = None
    ) -> List[CatalogRequest]:
        query = self.db.query(CatalogRequest)
        if seller_id is not None:
            query = query.filter(CatalogRequest.requested_by == seller_id)
        if status:
            query = query.filter(CatalogRequest.status == status)
        return query.order_by(desc(CatalogRequest.created_at)).all()

    def find_pending_catalog_request(self, request_type: str, name: str) -> Optional[CatalogRequest]:
        return (
            self.db.query(CatalogRequest)
            .filter(
                CatalogRequest.request_type == request_type,
                CatalogRequest.normalized_name == normalize_catalog_name(name),
                CatalogRequest.status == "pending",
            )
            .first()
        )

    # ------------------------------------------------------------------
    # Product Variants
    # ------------------------------------------------------------------

    def create_variant(self, product_id: str, data: ProductVariantCreate) -> ProductVariant:
        variant = ProductVariant(product_id=product_id, **data.model_dump())
        self.db.add(variant)
        self.db.commit()
        self.db.refresh(variant)
        return variant

    def update_variant(self, variant: ProductVariant, data: ProductVariantUpdate) -> ProductVariant:
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(variant, field, value)
        self.db.commit()
        self.db.refresh(variant)
        return variant

    def get_variant(self, variant_id: str) -> Optional[ProductVariant]:
        return self.db.query(ProductVariant).filter(ProductVariant.id == variant_id).first()

    def delete_variant(self, variant: ProductVariant) -> None:
        self.db.delete(variant)
        self.db.commit()

    # ------------------------------------------------------------------
    # Reviews
    # ------------------------------------------------------------------

    def get_reviews(self, product_id: str, viewer_id: Optional[str] = None) -> List[Review]:
        """Approved reviews, plus (for the logged-in viewer) their own pending /
        rejected rows so authors can see moderation status.""" 
        query = self.db.query(Review).options(joinedload(Review.images)).filter(
            Review.product_id == product_id
        )
        query = query.filter(
            (Review.moderation_status == "approved") | (Review.user_id == viewer_id)
        )
        return query.order_by(desc(Review.created_at)).all()

    def get_all_reviews(self, moderation_status: Optional[str] = None) -> List[Review]:
        query = self.db.query(Review).options(joinedload(Review.images))
        if moderation_status:
            query = query.filter(Review.moderation_status == moderation_status)
        return query.order_by(desc(Review.created_at)).all()

    def get_review(self, review_id: str) -> Optional[Review]:
        return self.db.query(Review).filter(Review.id == review_id).first()

    def get_review_by_user_product(self, user_id: str, product_id: str) -> Optional[Review]:
        return (
            self.db.query(Review)
            .filter(Review.user_id == user_id, Review.product_id == product_id)
            .first()
        )

    def create_review(
        self, data: ReviewCreate, product_id: str, user_id: str, user_name: str, is_verified: bool
    ) -> Review:
        review = Review(
            product_id=product_id,
            user_id=user_id,
            user_name=user_name,
            rating=data.rating,
            comment=data.comment,
            is_verified=is_verified,
            moderation_status="pending",
        )
        self.db.add(review)
        self.db.flush()
        for index, url in enumerate(data.image_urls or []):
            self.db.add(ReviewImage(review_id=review.id, url=url, sort_order=index))
        self.db.flush()
        return review

    def set_review_moderation(self, review: Review, status: str) -> None:
        review.moderation_status = status
        # autoflush is disabled on the session factory; flush so downstream
        # queries (rating aggregate recompute) observe the new status.
        self.db.flush()

    def update_product_rating(self, product: Product) -> None:
        """Rating aggregate counts APPROVED reviews only."""
        reviews = (
            self.db.query(Review)
            .filter(
                Review.product_id == product.id,
                Review.moderation_status == "approved",
            )
            .all()
        )
        if reviews:
            product.review_count = len(reviews)
            product.rating = round(
                sum(r.rating for r in reviews) / len(reviews), 2
            )
        else:
            product.review_count = 0
            product.rating = None
        self.db.commit()

    # ------------------------------------------------------------------
    # Helpful votes & reports on reviews
    # ------------------------------------------------------------------

    def get_review_vote(self, review_id: str, user_id: str) -> Optional[ReviewVote]:
        return (
            self.db.query(ReviewVote)
            .filter(ReviewVote.review_id == review_id, ReviewVote.user_id == user_id)
            .first()
        )

    def add_review_vote(self, review: Review, user_id: str) -> ReviewVote:
        vote = ReviewVote(review_id=review.id, user_id=user_id)
        self.db.add(vote)
        review.helpful_count = (review.helpful_count or 0) + 1
        self.db.commit()
        return vote

    def get_review_report(self, review_id: str, user_id: str) -> Optional[ReviewReport]:
        return (
            self.db.query(ReviewReport)
            .filter(ReviewReport.review_id == review_id, ReviewReport.user_id == user_id)
            .first()
        )

    def create_review_report(
        self, review_id: str, user_id: str, reason: str, details: Optional[str] = None
    ) -> ReviewReport:
        report = ReviewReport(
            review_id=review_id,
            user_id=user_id,
            reason=reason,
            details=details,
            status="pending",
        )
        self.db.add(report)
        self.db.commit()
        self.db.refresh(report)
        return report

    def add_seller_response(self, review: Review, response: str) -> Review:
        review.seller_response = response
        review.seller_response_at = func.now()
        self.db.commit()
        self.db.refresh(review)
        return review

    # ------------------------------------------------------------------
    # Product Q&A
    # ------------------------------------------------------------------

    def get_product_questions(self, product_id: str) -> List[ProductQuestion]:
        return (
            self.db.query(ProductQuestion)
            .options(selectinload(ProductQuestion.answers))
            .filter(
                ProductQuestion.product_id == product_id,
                ProductQuestion.status == "approved",
            )
            .order_by(desc(ProductQuestion.created_at))
            .all()
        )

    def get_question(self, question_id: str) -> Optional[ProductQuestion]:
        return (
            self.db.query(ProductQuestion)
            .options(selectinload(ProductQuestion.answers))
            .filter(ProductQuestion.id == question_id)
            .first()
        )

    def create_question(self, product_id: str, user_id: str, user_name: str, question: str) -> ProductQuestion:
        q = ProductQuestion(
            product_id=product_id,
            user_id=user_id,
            user_name=user_name,
            question=question,
            status="approved",
        )
        self.db.add(q)
        self.db.commit()
        self.db.refresh(q)
        return q

    def create_answer(
        self, question: ProductQuestion, user_id: str, user_name: str, user_role: str, answer: str
    ) -> ProductAnswer:
        ans = ProductAnswer(
            question_id=question.id,
            user_id=user_id,
            user_name=user_name,
            user_role=user_role,
            answer=answer,
            status="approved",
        )
        self.db.add(ans)
        self.db.commit()
        self.db.refresh(ans)
        return ans
