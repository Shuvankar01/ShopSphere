"""Product service — business logic for catalog, search, variants, images, reviews."""
from __future__ import annotations

from decimal import Decimal
from typing import List, Optional

from sqlalchemy.exc import IntegrityError

from app.core.exceptions import (
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
    UnauthorizedException,
)
from app.core.logging import logger
from app.models.user import User
from app.repositories.inventory_repo import InventoryRepository
from app.repositories.order_repo import OrderRepository
from app.repositories.product_repo import ProductRepository
from app.repositories.user_repo import UserRepository
from app.schemas.product import (
    BrandCreate,
    BrandResponse,
    BrandUpdate,
    CatalogRequestCreate,
    CatalogRequestModeration,
    CatalogRequestResponse,
    CategoryCreate,
    CategoryResponse,
    CategoryUpdate,
    PaginatedProducts,
    ProductCreate,
    ProductImageCreate,
    ProductImageResponse,
    ProductResponse,
    ProductUpdate,
    ProductVariantCreate,
    ProductVariantResponse,
    ProductVariantUpdate,
    ReviewCreate,
    ReviewResponse,
    discount_percentage_for,
)
from app.services.image_service import ImageStorage
from app.services.notification_service import NotificationService

MAX_PRODUCT_IMAGES = 5
MAX_REVIEW_IMAGES = 5


class ProductService:
    def __init__(
        self,
        product_repo: ProductRepository,
        inventory_repo: Optional[InventoryRepository] = None,
        image_storage: Optional[ImageStorage] = None,
        order_repo: Optional[OrderRepository] = None,
        user_repo: Optional[UserRepository] = None,
        notification_repo=None,
        audit_service=None,
    ):
        self.product_repo = product_repo
        self.inventory_repo = inventory_repo
        self.image_storage = image_storage or ImageStorage()
        self.order_repo = order_repo
        self.user_repo = user_repo
        self.notification_repo = notification_repo
        self.audit_service = audit_service

    # ------------------------------------------------------------------
    # Categories
    # ------------------------------------------------------------------

    def get_categories(self) -> List[CategoryResponse]:
        cats = self.product_repo.get_categories()
        return [CategoryResponse.model_validate(c) for c in cats]

    def create_category(self, data: CategoryCreate, current_user: User) -> CategoryResponse:
        if current_user.role != "admin":
            raise ForbiddenException("Only admins can manage categories")
        name = " ".join(data.name.split())
        if not name:
            raise BadRequestException("Category name is required")
        if self.product_repo.get_category_by_name(name):
            raise ConflictException(f"Category '{name}' already exists")
        if data.parent_id:
            parent = self.product_repo.get_category(data.parent_id)
            if not parent:
                raise NotFoundException("Parent category not found")
        slug = data.slug or self._slugify(name)
        cat = self.product_repo.create_category(
            CategoryCreate(name=name, description=data.description, parent_id=data.parent_id, slug=slug)
        )
        return CategoryResponse.model_validate(cat)

    @staticmethod
    def _slugify(name: str) -> str:
        import re
        slug = name.strip().lower()
        slug = re.sub(r"[^a-z0-9]+", "-", slug)
        slug = re.sub(r"-+", "-", slug).strip("-")
        return slug or "category"

    def update_category(self, cat_id: str, data: CategoryUpdate, current_user: User) -> CategoryResponse:
        if current_user.role != "admin":
            raise ForbiddenException("Only admins can manage categories")
        cat = self.product_repo.get_category(cat_id)
        if not cat:
            raise NotFoundException("Category not found")
        update_data = data.model_dump(exclude_unset=True)
        # Validate duplicate name (case-insensitive) if changing.
        if "name" in update_data and update_data["name"] is not None:
            new_name = " ".join(update_data["name"].split())
            if not new_name:
                raise BadRequestException("Category name is required")
            existing = self.product_repo.get_category_by_name(new_name)
            if existing and existing.id != cat_id:
                raise ConflictException(f"Category '{new_name}' already exists")
            update_data["name"] = new_name
        # Auto-generate slug if name changed and no slug given.
        if "name" in update_data and ("slug" not in update_data or update_data.get("slug") is None):
            update_data["slug"] = self._slugify(update_data["name"])
        # Validate cycle prevention if changing parent.
        if "parent_id" in update_data and update_data["parent_id"] is not None:
            if update_data["parent_id"] == cat_id:
                raise BadRequestException("A category cannot be its own parent")
            parent = self.product_repo.get_category(update_data["parent_id"])
            if not parent:
                raise NotFoundException("Parent category not found")
            descendants = self.product_repo.get_category_descendant_ids(cat_id)
            if update_data["parent_id"] in descendants:
                raise BadRequestException(
                    "Cannot set a descendant category as this category's parent"
                )
        from app.schemas.product import CategoryUpdate as _CU
        update_schema = _CU(**update_data)
        updated = self.product_repo.update_category(cat, update_schema)
        return CategoryResponse.model_validate(updated)

    # ------------------------------------------------------------------
    # Brands
    # ------------------------------------------------------------------

    def get_brands(self) -> List[BrandResponse]:
        brands = self.product_repo.get_brands()
        return [BrandResponse.model_validate(b) for b in brands]

    def create_brand(self, data: BrandCreate, current_user: User) -> BrandResponse:
        if current_user.role != "admin":
            raise ForbiddenException("Only admins can manage brands")
        name = " ".join(data.name.split())
        if not name:
            raise BadRequestException("Brand name is required")
        if self.product_repo.get_brand_by_name(name):
            raise ConflictException(f"Brand '{name}' already exists")
        brand = self.product_repo.create_brand(
            BrandCreate(name=name, description=data.description, logo_url=data.logo_url)
        )
        return BrandResponse.model_validate(brand)

    # ------------------------------------------------------------------
    # Catalog requests (sellers propose, admins approve)
    # ------------------------------------------------------------------

    def create_catalog_request(
        self, data: CatalogRequestCreate, current_user: User
    ) -> CatalogRequestResponse:
        if current_user.role not in ("seller", "admin"):
            raise ForbiddenException("Seller or admin access required")
        existing = (
            self.product_repo.get_category_by_name(data.name)
            if data.request_type == "category"
            else self.product_repo.get_brand_by_name(data.name)
        )
        if existing:
            raise ConflictException(
                f"{data.request_type.title()} '{data.name}' already exists"
            )
        pending = self.product_repo.find_pending_catalog_request(
            data.request_type, data.name
        )
        if pending:
            raise ConflictException(
                f"A pending request for this {data.request_type} already exists"
            )
        request = self.product_repo.create_catalog_request(data, current_user.id)
        return self._catalog_request_response(request)

    def list_catalog_requests(
        self,
        current_user: User,
        status: Optional[str] = None,
    ) -> List[CatalogRequestResponse]:
        if current_user.role not in ("seller", "admin"):
            raise ForbiddenException("Seller or admin access required")
        seller_id = current_user.id if current_user.role == "seller" else None
        requests = self.product_repo.list_catalog_requests(
            seller_id=seller_id, status=status
        )
        return [self._catalog_request_response(r) for r in requests]

    def moderate_catalog_request(
        self,
        request_id: str,
        data: CatalogRequestModeration,
        current_user: User,
    ) -> CatalogRequestResponse:
        if current_user.role != "admin":
            raise ForbiddenException("Only admins can review catalog requests")
        request = self.product_repo.get_catalog_request(request_id)
        if not request:
            raise NotFoundException("Catalog request not found")
        if request.status != "pending":
            raise ConflictException("This request has already been reviewed")

        if data.action == "approve":
            if request.request_type == "category":
                if self.product_repo.get_category_by_name(request.name):
                    raise ConflictException(f"Category '{request.name}' already exists")
                created = self.product_repo.create_category(
                    CategoryCreate(name=request.name, description=request.description)
                )
                request.created_category_id = created.id
            else:
                if self.product_repo.get_brand_by_name(request.name):
                    raise ConflictException(f"Brand '{request.name}' already exists")
                created = self.product_repo.create_brand(
                    BrandCreate(name=request.name, description=request.description)
                )
                request.created_brand_id = created.id
            request.status = "approved"
        else:
            request.status = "rejected"

        request.reviewed_by = current_user.id
        request.review_note = data.review_note
        self.product_repo.db.commit()
        self.product_repo.db.refresh(request)
        # Notify the requesting seller of the outcome.
        if self.notification_repo is not None:
            from app.services.notification_service import NotificationService
            notif_svc = NotificationService(self.notification_repo)
            notif_svc.notification_repo.create(
                user_id=request.requested_by,
                title=f"Catalog request {request.status}",
                body=f"Your {request.request_type} request '{request.name}' was {request.status}."
                + (f" Note: {data.review_note}" if data.review_note else ""),
                type_="catalog_request",
            )
            self.notification_repo.db.commit()
        return self._catalog_request_response(request)

    @staticmethod
    def _catalog_request_response(request) -> CatalogRequestResponse:
        response = CatalogRequestResponse.model_validate(request)
        response.requested_by_name = (
            request.requester.full_name if request.requester else None
        )
        return response

    def update_brand(self, brand_id: str, data: BrandUpdate, current_user: User) -> BrandResponse:
        if current_user.role != "admin":
            raise ForbiddenException("Only admins can manage brands")
        brand = self.product_repo.get_brand(brand_id)
        if not brand:
            raise NotFoundException("Brand not found")
        # Admins may only enable/disable (toggle is_active) — they must not
        # edit brand name, description, or logo.
        updates = data.model_dump(exclude_unset=True)
        allowed_fields = {"is_active"}
        non_allowed = set(updates.keys()) - allowed_fields
        if non_allowed:
            raise ForbiddenException(
                "Admins may only enable or disable brands. "
                f"Cannot modify: {', '.join(sorted(non_allowed))}"
            )
        if "is_active" not in updates:
            raise ForbiddenException(
                "Admins may only enable or disable brands."
            )
        from app.schemas.product import BrandUpdate as _BU
        update_schema = _BU(**updates)
        updated = self.product_repo.update_brand(brand, update_schema)
        return BrandResponse.model_validate(updated)

    # ------------------------------------------------------------------
    # Products
    # ------------------------------------------------------------------

    def list_products(
        self,
        q: Optional[str] = None,
        category: Optional[str] = None,
        brand_id: Optional[str] = None,
        min_price: Optional[float] = None,
        max_price: Optional[float] = None,
        min_rating: Optional[float] = None,
        in_stock: Optional[bool] = None,
        has_discount: Optional[bool] = None,
        sort: str = "newest",
        page: int = 1,
        limit: int = 24,
        seller_id: Optional[str] = None,
        include_inactive: bool = False,
        current_user: Optional[User] = None,
    ) -> PaginatedProducts:
        # Server-side scoping for inactive (unpublished) products:
        # - anonymous / customer: never
        # - seller: only their own catalog (any client-supplied seller_id is ignored)
        # - admin: any catalog
        if include_inactive:
            if current_user is None:
                raise UnauthorizedException("Authentication required")
            if current_user.role == "seller":
                seller_id = current_user.id
            elif current_user.role != "admin":
                raise ForbiddenException("Not authorized to list inactive products")

        skip = (page - 1) * limit
        min_d = Decimal(str(min_price)) if min_price is not None else None
        max_d = Decimal(str(max_price)) if max_price is not None else None
        products, total = self.product_repo.list_products(
            q=q, category=category, brand_id=brand_id,
            min_price=min_d, max_price=max_d, min_rating=min_rating,
            in_stock=in_stock, has_discount=has_discount,
            sort=sort, skip=skip, limit=limit,
            seller_id=seller_id, include_inactive=include_inactive,
        )
        return PaginatedProducts(
            items=[ProductResponse.model_validate(p) for p in products],
            total=total,
            page=page,
            page_size=limit,
            total_pages=(total + limit - 1) // limit if total > 0 else 0,
        )

    def get_product(self, product_id: str, current_user: Optional[User] = None) -> ProductResponse:
        product = self.product_repo.get_product(product_id)
        if not product:
            raise NotFoundException("Product not found")
        # Inactive products are hidden from the public catalog — only the
        # owning seller (or an admin) may still fetch them.
        if not product.is_active:
            if current_user is None or (
                product.seller_id != current_user.id
                and current_user.role != "admin"
            ):
                raise NotFoundException("Product not found")
        return ProductResponse.model_validate(product)

    def create_product(self, data: ProductCreate, current_user: User) -> ProductResponse:
        if current_user.role not in ("seller", "admin"):
            raise ForbiddenException("Only sellers and admins can create products")
        # Block suspended/deactivated sellers from publishing listings.
        if current_user.role == "seller" and current_user.status != "active":
            raise ForbiddenException(
                f"Account is {current_user.status} — cannot create listings"
            )
        cat = self.product_repo.get_category(data.category_id)
        if not cat:
            raise NotFoundException("Category not found")
        if data.brand_id:
            brand = self.product_repo.get_brand(data.brand_id)
            if not brand:
                raise NotFoundException("Brand not found")
        product = None
        try:
            product = self.product_repo.create_product(data, seller_id=current_user.id)
        except IntegrityError:
            self.product_repo.db.rollback()
            raise ConflictException("A product with this SKU already exists") from None
        # Every product needs its inventory row: without it the seller inventory
        # endpoints 404 and checkout silently skips stock reservation.
        if self.inventory_repo is not None:
            try:
                self.inventory_repo.create_for_product(
                    product.id, initial_stock=data.stock
                )
            except IntegrityError:
                # Concurrent creation of the same row — it already exists.
                self.inventory_repo.db.rollback()
        return ProductResponse.model_validate(product)

    def update_product(self, product_id: str, data: ProductUpdate, current_user: User) -> ProductResponse:
        product = self.product_repo.get_product(product_id)
        if not product:
            raise NotFoundException("Product not found")
        if product.seller_id != current_user.id and current_user.role != "admin":
            raise ForbiddenException("Not authorized to update this product")
        # Block suspended/deactivated sellers from modifying listings.
        if current_user.role == "seller" and current_user.status != "active":
            raise ForbiddenException(
                f"Account is {current_user.status} — cannot modify listings"
            )
        # Admins may only enable/disable (toggle is_active) — they must not
        # edit seller-owned product content (name, price, stock, images, etc.).
        if current_user.role == "admin":
            updates = data.model_dump(exclude_unset=True)
            allowed_fields = {"is_active"}
            non_allowed = set(updates.keys()) - allowed_fields
            if non_allowed:
                raise ForbiddenException(
                    "Admins may only enable or disable product listings. "
                    f"Cannot modify: {', '.join(sorted(non_allowed))}"
                )
            if "is_active" not in updates:
                raise ForbiddenException(
                    "Admins may only enable or disable product listings."
                )

        # When a product has active variants, its stock is derived from them
        # (variant stock linkage). Editing product.stock directly would fight
        # that derivation, so sellers must change stock on the variants.
        if data.stock is not None and any(v.is_active for v in product.variants):
            raise BadRequestException(
                "This product has active variants — set stock on the variants instead"
            )

        # Validate the stock change against reservations BEFORE committing, so
        # product.stock and inventory.physical_stock cannot diverge on failure.
        if data.stock is not None and self.inventory_repo is not None:
            inv = self.inventory_repo.get_by_product(product.id)
            if inv is not None and data.stock < inv.reserved_stock:
                raise BadRequestException(
                    f"Cannot set stock to {data.stock}: {inv.reserved_stock} units are reserved"
                )

        updates = data.model_dump(exclude_unset=True)
        if {"price", "mrp", "discount_price"} & set(updates):
            updates.update(
                self._resolve_pricing_update(
                    product, updates.get("price"), updates.get("mrp"), updates.get("discount_price")
                )
            )
        if updates:
            data = ProductUpdate(**updates)

        updated = None
        try:
            updated = self.product_repo.update_product(product, data)
        except IntegrityError:
            self.product_repo.db.rollback()
            raise ConflictException("A product with this SKU already exists") from None

        # Mirror catalog stock changes into the inventory ledger.
        if data.stock is not None and self.inventory_repo is not None:
            inv = self.inventory_repo.get_by_product(updated.id)
            if inv is None:
                try:
                    self.inventory_repo.create_for_product(
                        updated.id, initial_stock=updated.stock
                    )
                except IntegrityError:
                    self.inventory_repo.db.rollback()
            elif updated.stock != inv.physical_stock:
                self.inventory_repo.set_stock(
                    inv,
                    physical_stock=updated.stock,
                    actor_id=current_user.id,
                    note="Synced from product update",
                )
        return ProductResponse.model_validate(updated)

    @staticmethod
    def _resolve_pricing_update(product, price, mrp, legacy_discount):
        """Validate/derive the INR money contract for a partial update.

        Returns the fields to persist. The legacy `discount_price` input is
        accepted only together with `price` (where price is the MRP, matching
        the old create payload) and is never stored on the updated row.
        """
        selling = Decimal(str(price)) if price is not None else Decimal(str(product.price))
        list_price = Decimal(str(mrp)) if mrp is not None else (
            Decimal(str(product.mrp)) if product.mrp is not None else None
        )

        if legacy_discount is not None:
            if price is None:
                raise BadRequestException(
                    "Legacy discount_price must be sent together with price"
                )
            legacy = Decimal(str(legacy_discount))
            if legacy >= selling:
                raise BadRequestException("Discount price must be less than price")
            list_price = selling
            selling = legacy

        if selling <= 0:
            raise BadRequestException("Price must be greater than zero")
        if list_price is not None and list_price <= selling:
            raise BadRequestException("MRP must be greater than the selling price")

        return {
            "price": selling,
            "mrp": list_price,
            "discount_percentage": discount_percentage_for(list_price, selling),
            "discount_price": None,
        }

    def delete_product(self, product_id: str, current_user: User) -> None:
        product = self.product_repo.get_product(product_id)
        if not product:
            raise NotFoundException("Product not found")
        if product.seller_id != current_user.id and current_user.role != "admin":
            raise ForbiddenException("Not authorized to delete this product")
        if current_user.role == "seller" and current_user.status != "active":
            raise ForbiddenException(
                f"Account is {current_user.status} — cannot modify listings"
            )
        self.product_repo.delete_product(product)

    def search_suggestions(self, q: str) -> List[str]:
        if not q or len(q) < 2:
            return []
        return self.product_repo.search_suggestions(q, limit=8)

    # ------------------------------------------------------------------
    # Images
    # ------------------------------------------------------------------

    def get_images(
        self, product_id: str, current_user: Optional[User] = None
    ) -> List[ProductImageResponse]:
        product = self.product_repo.get_product(product_id)
        if not product:
            raise NotFoundException("Product not found")
        if not product.is_active:
            if current_user is None or (
                product.seller_id != current_user.id and current_user.role != "admin"
            ):
                raise NotFoundException("Product not found")
        return [
            ProductImageResponse.model_validate(image)
            for image in self.product_repo.get_images(product_id)
        ]

    def add_image(self, product_id: str, data: ProductImageCreate, current_user: User) -> ProductImageResponse:
        product = self.product_repo.get_product(product_id)
        if not product:
            raise NotFoundException("Product not found")
        if product.seller_id != current_user.id and current_user.role != "admin":
            raise ForbiddenException("Not authorized")
        if current_user.role == "seller" and current_user.status != "active":
            raise ForbiddenException(
                f"Account is {current_user.status} — cannot modify listings"
            )
        self._ensure_upload_capacity(product_id)
        if not (
            data.url.startswith("/uploads/")
            or data.url.startswith("http://")
            or data.url.startswith("https://")
        ):
            raise BadRequestException(
                "Image URL must be an uploaded file or an http(s) URL"
            )
        count = self.product_repo.count_images(product_id)
        payload = data.model_copy(
            update={"sort_order": data.sort_order if data.sort_order > 0 else count}
        )
        img = self.product_repo.add_image(product_id, payload)
        return ProductImageResponse.model_validate(img)

    def _ensure_upload_capacity(self, product_id: str) -> None:
        if self.product_repo.count_images(product_id) >= MAX_PRODUCT_IMAGES:
            raise BadRequestException(
                f"A product can have at most {MAX_PRODUCT_IMAGES} images"
            )

    def upload_image(self, product_id: str, file, current_user: User) -> ProductImageResponse:
        """Upload a local image file for a product (seller/admin only)."""
        product = self.product_repo.get_product(product_id)
        if not product:
            raise NotFoundException("Product not found")
        if product.seller_id != current_user.id and current_user.role != "admin":
            raise ForbiddenException("Not authorized")
        if current_user.role == "seller" and current_user.status != "active":
            raise ForbiddenException(
                f"Account is {current_user.status} — cannot modify listings"
            )
        # Check capacity before writing the file so we never orphan an upload.
        self._ensure_upload_capacity(product_id)
        count = self.product_repo.count_images(product_id)
        url = self.image_storage.save(file)
        img = self.product_repo.add_image(
            product_id, ProductImageCreate(url=url, sort_order=count)
        )
        return ProductImageResponse.model_validate(img)

    def reorder_images(
        self,
        product_id: str,
        image_ids: List[str],
        primary_image_id: Optional[str],
        current_user: User,
    ) -> List[ProductImageResponse]:
        product = self.product_repo.get_product(product_id)
        if not product:
            raise NotFoundException("Product not found")
        if product.seller_id != current_user.id and current_user.role != "admin":
            raise ForbiddenException("Not authorized")
        if current_user.role == "seller" and current_user.status != "active":
            raise ForbiddenException(
                f"Account is {current_user.status} — cannot modify listings"
            )
        try:
            images = self.product_repo.reorder_images(
                product_id, image_ids, primary_image_id
            )
        except ValueError as exc:
            self.product_repo.db.rollback()
            raise BadRequestException(str(exc)) from None
        return [ProductImageResponse.model_validate(image) for image in images]

    def delete_image(self, image_id: str, current_user: User) -> None:
        img = self.product_repo.get_image(image_id)
        if not img:
            raise NotFoundException("Image not found")
        product = self.product_repo.get_product(img.product_id)
        if product.seller_id != current_user.id and current_user.role != "admin":
            raise ForbiddenException("Not authorized")
        if current_user.role == "seller" and current_user.status != "active":
            raise ForbiddenException(
                f"Account is {current_user.status} — cannot modify listings"
            )
        url = img.url
        self.product_repo.delete_image(img)
        self.image_storage.delete(url)

    def upload_review_image(self, product_id: str, file, current_user: User) -> str:
        """Upload an optional review photo. Eligibility matches review creation:
        the caller must be a verified purchaser of this product."""
        product = self.product_repo.get_product(product_id)
        if not product:
            raise NotFoundException("Product not found")
        if self.order_repo is None:
            raise BadRequestException("Review eligibility is unavailable")
        if not self.order_repo.has_paid_purchase(current_user.id, product_id):
            raise BadRequestException("Only verified purchasers can add review images")
        return self.image_storage.save(file)

    # ------------------------------------------------------------------
    # Variants
    # ------------------------------------------------------------------

    def create_variant(self, product_id: str, data: ProductVariantCreate, current_user: User) -> ProductVariantResponse:
        product = self.product_repo.get_product(product_id)
        if not product:
            raise NotFoundException("Product not found")
        if product.seller_id != current_user.id and current_user.role != "admin":
            raise ForbiddenException("Not authorized")
        if current_user.role == "seller" and current_user.status != "active":
            raise ForbiddenException(
                f"Account is {current_user.status} — cannot modify listings"
            )
        variant = self.product_repo.create_variant(product_id, data)
        self._recompute_variant_stock(product, current_user)
        return ProductVariantResponse.model_validate(variant)

    def update_variant(self, variant_id: str, data: ProductVariantUpdate, current_user: User) -> ProductVariantResponse:
        variant = self.product_repo.get_variant(variant_id)
        if not variant:
            raise NotFoundException("Variant not found")
        product = self.product_repo.get_product(variant.product_id)
        if product.seller_id != current_user.id and current_user.role != "admin":
            raise ForbiddenException("Not authorized")
        if current_user.role == "seller" and current_user.status != "active":
            raise ForbiddenException(
                f"Account is {current_user.status} — cannot modify listings"
            )
        updated = self.product_repo.update_variant(variant, data)
        self._recompute_variant_stock(product, current_user)
        return ProductVariantResponse.model_validate(updated)

    def delete_variant(self, variant_id: str, current_user: User) -> None:
        variant = self.product_repo.get_variant(variant_id)
        if not variant:
            raise NotFoundException("Variant not found")
        product = self.product_repo.get_product(variant.product_id)
        if product.seller_id != current_user.id and current_user.role != "admin":
            raise ForbiddenException("Not authorized")
        if current_user.role == "seller" and current_user.status != "active":
            raise ForbiddenException(
                f"Account is {current_user.status} — cannot modify listings"
            )
        self.product_repo.delete_variant(variant)
        self._recompute_variant_stock(product, current_user)

    def _recompute_variant_stock(self, product, current_user: User) -> None:
        """Variant stock linkage: product.stock mirrors the sum of ACTIVE
        variant stocks, and the inventory physical stock follows."""
        if self.inventory_repo is None:
            return
        fresh = self.product_repo.get_product(product.id)
        total = sum(v.stock for v in fresh.variants if v.is_active)
        if fresh.stock == total:
            return
        # Reserved units must not be lost when shrinking stock.
        inv = self.inventory_repo.get_by_product(fresh.id)
        reserved = inv.reserved_stock if inv else 0
        if total < reserved:
            raise BadRequestException(
                f"Cannot reduce stock to {total}: {reserved} units are reserved"
            )
        fresh.stock = total
        self.product_repo.db.commit()
        inv = self.inventory_repo.get_by_product(fresh.id)
        if inv is not None:
            self.inventory_repo.set_stock(
                inv,
                physical_stock=total,
                actor_id=current_user.id,
                note="Synced from variant stock",
            )
        else:
            try:
                self.inventory_repo.create_for_product(fresh.id, initial_stock=total)
            except IntegrityError:
                self.inventory_repo.db.rollback()

    # ------------------------------------------------------------------
    # Related products
    # ------------------------------------------------------------------

    def get_related_products(self, product_id: str, limit: int = 8) -> List[ProductResponse]:
        product = self.product_repo.get_product(product_id)
        if not product:
            raise NotFoundException("Product not found")
        related = self.product_repo.get_related_products(product, limit=limit)
        return [ProductResponse.model_validate(p) for p in related]

    # ------------------------------------------------------------------
    # Reviews (eligibility is derived from backend order data; moderation is
    # admin-controlled; `is_verified` is never client-supplied)
    # ------------------------------------------------------------------

    def get_reviews(self, product_id: str, current_user: Optional[User] = None) -> List[ReviewResponse]:
        product = self.product_repo.get_product(product_id)
        if not product:
            raise NotFoundException("Product not found")
        viewer_id = current_user.id if current_user else None
        reviews = self.product_repo.get_reviews(product_id, viewer_id=viewer_id)
        return [ReviewResponse.model_validate(r) for r in reviews]

    def add_review(self, product_id: str, data: ReviewCreate, current_user: User) -> ReviewResponse:
        product = self.product_repo.get_product(product_id)
        if not product:
            raise NotFoundException("Product not found")

        # One review per user per product.
        existing = self.product_repo.get_review_by_user_product(current_user.id, product_id)
        if existing:
            raise ConflictException("You have already reviewed this product")

        # Eligibility + verified badge come from backend order data, never from
        # the client.
        if self.order_repo is None:
            raise BadRequestException("Review eligibility is unavailable")
        purchased = self.order_repo.has_paid_purchase(current_user.id, product_id)
        if not purchased:
            raise BadRequestException(
                "Only verified purchasers can review this product"
            )
        delivered = self.order_repo.has_paid_purchase(
            current_user.id, product_id, delivered=True
        )

        review = self.product_repo.create_review(
            data=data,
            product_id=product_id,
            user_id=current_user.id,
            user_name=current_user.full_name,
            is_verified=delivered,
        )
        # Pending reviews are not yet part of the published rating.
        self.product_repo.db.commit()
        return ReviewResponse.model_validate(review)

    # --- moderation (admin) ---

    def list_reviews_for_moderation(
        self, current_user: User, moderation_status: Optional[str] = None
    ) -> List[ReviewResponse]:
        if current_user.role != "admin":
            raise ForbiddenException("Only admins can moderate reviews")
        reviews = self.product_repo.get_all_reviews(moderation_status)
        return [ReviewResponse.model_validate(r) for r in reviews]

    def moderate_review(
        self, review_id: str, action: str, current_user: User,
        reason: Optional[str] = None,
    ) -> ReviewResponse:
        if current_user.role != "admin":
            raise ForbiddenException("Only admins can moderate reviews")
        review = self.product_repo.get_review(review_id)
        if not review:
            raise NotFoundException("Review not found")
        if review.moderation_status != "pending":
            raise ConflictException("This review has already been moderated")

        # Map API action verbs to persisted moderation statuses.
        status_map = {"approve": "approved", "reject": "rejected"}
        new_status = status_map.get(action)
        if new_status is None:
            raise BadRequestException(
                f"Invalid moderation action '{action}'. Use 'approve' or 'reject'."
            )

        old_status = review.moderation_status
        review.moderation_status = new_status
        review.moderation_reason = reason
        self.product_repo.db.flush()

        product = self.product_repo.get_product(review.product_id)
        if product:
            # Recompute the published aggregate (approved only).
            self.product_repo.update_product_rating(product)
        else:
            self.product_repo.db.commit()

        # Notify the reviewer of the moderation decision.
        if self.notification_repo is not None:
            from app.services.notification_service import NotificationService
            notif_svc = NotificationService(self.notification_repo)
            notif_svc.notification_repo.create(
                user_id=review.user_id,
                title=f"Review {new_status}",
                body=(
                    f"Your review for product {product.name if product else 'unknown'} "
                    f"was {new_status}."
                    + (f" Reason: {reason}" if reason else "")
                ),
                type_="review_moderation",
            )
            self.notification_repo.db.commit()

        # Audit the moderation decision.
        if self.audit_service is not None:
            try:
                self.audit_service.create(
                    actor=current_user,
                    action="review.moderate",
                    entity="review",
                    entity_id=review.id,
                    details=(
                        f"{old_status} -> {new_status}"
                        + (f". Reason: {reason}" if reason else "")
                    ),
                )
            except Exception:
                logger.exception("Failed to write audit log for review.moderate")

        return ReviewResponse.model_validate(review)
