from typing import List, Dict, Any
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.order import Order, OrderItem
from app.models.product import Product
from app.models.user import User
from app.repositories.product_repo import ProductRepository
from app.utils.product_visibility import is_valid_main_image_url


class RecommendationService:
    def __init__(self, db: Session):
        self.db = db

    def _public_query(self):
        q = (
            self.db.query(Product)
            .join(User, User.id == Product.seller_id)
            .filter(Product.is_active == True, User.status == "active")  # noqa: E712
        )
        if settings.REQUIRE_MAIN_IMAGE_FOR_PUBLIC:
            q = q.filter(ProductRepository._has_valid_main_image_sql())
        return q

    def get_recommendations(
        self,
        user_id: str | None = None,
        product_id: str | None = None,
        limit: int = 10,
    ) -> List[Dict[str, Any]]:
        # Simple rule-based recommendations enforcing centralized public visibility
        products: List[Product] = []
        if product_id:
            p = self.db.query(Product).filter(Product.id == product_id).first()
            if p and p.category_id:
                products = (
                    self._public_query()
                    .filter(Product.category_id == p.category_id, Product.id != p.id)
                    .limit(limit * 2)
                    .all()
                )
        if not products and user_id:
            ordered = (
                self._public_query()
                .join(OrderItem, OrderItem.product_id == Product.id)
                .join(Order, Order.id == OrderItem.order_id)
                .filter(Order.user_id == user_id)
                .distinct()
                .limit(limit * 2)
                .all()
            )
            products = list(ordered)
        if not products:
            products = (
                self._public_query()
                .order_by(Product.created_at.desc())
                .limit(limit * 2)
                .all()
            )

        if settings.REQUIRE_MAIN_IMAGE_FOR_PUBLIC:
            products = [
                pr for pr in products if is_valid_main_image_url(pr.image_url, verify_file_on_disk=True)
            ]

        return [
            {
                "id": pr.id,
                "name": pr.name,
                "price": float(pr.price),
                "category_id": pr.category_id,
                "image_url": pr.image_url,
            }
            for pr in products[:limit]
        ]
