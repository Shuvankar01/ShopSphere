from datetime import datetime, timedelta
from decimal import Decimal

from sqlalchemy import desc, or_
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.order import Order, OrderItem, OrderStatusHistory
from app.models.product import Product
from app.models.user import User
from app.schemas.order import OrderCreate


class OrderRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_order(self, order_id: str, for_update: bool = False) -> Order | None:
        q = self.db.query(Order).filter(Order.id == order_id)
        if for_update:
            q = q.with_for_update()
        return q.first()

    def get_user_orders(self, user_id: str) -> list[Order]:
        return self.db.query(Order).filter(Order.user_id == user_id).order_by(desc(Order.created_at)).all()

    def get_all_orders(self) -> list[Order]:
        return self.db.query(Order).order_by(desc(Order.created_at)).all()

    def get_all_orders_filtered(
        self,
        q: str | None = None,
        order_status: str | None = None,
        payment_status: str | None = None,
        from_date: str | None = None,
        to_date: str | None = None,
        skip: int = 0,
        limit: int = 24,
    ) -> tuple[list[Order], int]:
        """Admin listing of all orders with search and filters.

        `q` matches order id (prefix) or customer name/email.
        Date bounds are inclusive on `created_at` (ISO strings accepted).
        """
        query = (
            self.db.query(Order)
            .options(
                joinedload(Order.customer),
                selectinload(Order.items).selectinload(OrderItem.product),
            )
        )

        if q:
            like = f"%{q}%"
            query = query.join(User, User.id == Order.user_id, isouter=True).filter(
                or_(
                    Order.id.ilike(f"{q}%"),
                    User.full_name.ilike(like),
                    User.email.ilike(like),
                )
            )
        if order_status:
            query = query.filter(Order.order_status == order_status)
        if payment_status:
            query = query.filter(Order.payment_status == payment_status)
        if from_date:
            query = query.filter(Order.created_at >= datetime.fromisoformat(from_date))
        if to_date:
            # Inclusive end of day.
            end = datetime.fromisoformat(to_date) + timedelta(days=1)
            query = query.filter(Order.created_at < end)

        total = query.count()
        orders = (
            query.order_by(desc(Order.created_at))
            .offset(skip)
            .limit(limit)
            .all()
        )
        return orders, total

    def get_total_count(self) -> int:
        return self.db.query(Order).count()

    def get_total_revenue(self) -> Decimal:
        from sqlalchemy.sql import func
        total = self.db.query(func.sum(Order.total_amount)).filter(Order.payment_status == 'paid').scalar()
        return Decimal(total) if total is not None else Decimal("0.00")

    def get_recent_orders(self, limit: int = 5) -> list[Order]:
        return self.db.query(Order).order_by(desc(Order.created_at)).limit(limit).all()

    def get_order_items(self, order_id: str) -> list[OrderItem]:
        return self.db.query(OrderItem).filter(OrderItem.order_id == order_id).all()

    # ------------------------------------------------------------------
    # Seller-scoped reads. Ownership is always enforced with a JOIN on
    # products.seller_id, never by trusting a client-supplied id.
    # ------------------------------------------------------------------

    def get_seller_orders(self, seller_id: str) -> list[Order]:
        return (
            self.db.query(Order)
            .join(OrderItem, OrderItem.order_id == Order.id)
            .join(Product, Product.id == OrderItem.product_id)
            .filter(Product.seller_id == seller_id)
            .distinct()
            .order_by(desc(Order.created_at))
            .all()
        )

    def get_seller_order(self, order_id: str, seller_id: str) -> Order | None:
        return (
            self.db.query(Order)
            .join(OrderItem, OrderItem.order_id == Order.id)
            .join(Product, Product.id == OrderItem.product_id)
            .filter(Order.id == order_id, Product.seller_id == seller_id)
            .distinct()
            .first()
        )

    def get_seller_line_items(self, order_id: str, seller_id: str) -> list[OrderItem]:
        return (
            self.db.query(OrderItem)
            .join(Product, Product.id == OrderItem.product_id)
            .filter(OrderItem.order_id == order_id, Product.seller_id == seller_id)
            .all()
        )

    def get_all_seller_ids(self, order_id: str) -> set[str]:
        rows = (
            self.db.query(Product.seller_id)
            .join(OrderItem, OrderItem.product_id == Product.id)
            .filter(OrderItem.order_id == order_id)
            .distinct()
            .all()
        )
        return {row[0] for row in rows if row[0]}

    def has_paid_purchase(self, user_id: str, product_id: str, delivered: bool = False) -> bool:
        """Backend order-data check used for review eligibility / verified badge."""
        query = (
            self.db.query(Order.id)
            .join(OrderItem)
            .filter(
                Order.user_id == user_id,
                Order.payment_status.in_(["paid", "refunded", "partially_refunded"]),
                Order.order_status.notin_(["pending", "cancelled"]),
                OrderItem.product_id == product_id,
            )
        )
        if delivered:
            query = query.filter(Order.order_status == "delivered")
        return query.first() is not None

    def create_order(
        self,
        order_in: OrderCreate,
        user_id: str,
        *,
        subtotal: Decimal,
        discount_amount: Decimal,
        tax_amount: Decimal,
        shipping_cost: Decimal,
        total_amount: Decimal,
        shipping_method: str,
        shipping_address: str,
        shipping_address_snapshot: str | None = None,
        coupon_id: str | None = None,
        expected_delivery_date=None,
    ) -> Order:
        """Build and persist the order row (no commit — caller commits so that
        inventory reservations and order creation are atomic)."""
        db_order = Order(
            user_id=user_id,
            subtotal=subtotal,
            discount_amount=discount_amount,
            tax_amount=tax_amount,
            shipping_cost=shipping_cost,
            total_amount=total_amount,
            payment_method=order_in.payment_method,  # Stored until the demo payment settles
            shipping_method=shipping_method,
            shipping_address=shipping_address,
            shipping_address_snapshot=shipping_address_snapshot,
            coupon_id=coupon_id,
            expected_delivery_date=expected_delivery_date,
        )
        self.db.add(db_order)
        self.db.flush()
        self.db.refresh(db_order)
        return db_order

    def add_order_item(
        self,
        order_id: str,
        product_id: str,
        product_name: str,
        quantity: int,
        price: Decimal,
        variant_id: str | None = None,
        variant_name: str | None = None,
        variant_sku: str | None = None,
        variant_attributes: str | None = None,
    ):
        item = OrderItem(
            order_id=order_id,
            product_id=product_id,
            product_name=product_name,
            quantity=quantity,
            price=price,
            variant_id=variant_id,
            variant_name=variant_name,
            variant_sku=variant_sku,
            variant_attributes=variant_attributes,
        )
        self.db.add(item)
        self.db.flush()
        return item

    def update_order_status(self, order: Order, status: str) -> None:
        order.order_status = status

    def update_payment_status(self, order: Order, status: str) -> None:
        order.payment_status = status

    def set_tracking(self, order: Order, tracking_number: str) -> None:
        order.tracking_number = tracking_number

    def set_shipment_status(self, order: Order, shipment_status: str) -> None:
        order.shipment_status = shipment_status

    def set_expected_delivery(self, order: Order, when) -> None:
        """Persist the estimate computed once at creation (never on read)."""
        order.expected_delivery_date = when

    def set_delivered_at(self, order: Order, when) -> None:
        order.delivered_at = when

    def set_cancellation(self, order: Order, when, reason: str | None) -> None:
        order.cancelled_at = when
        order.cancellation_reason = reason

    def add_status_history(
        self,
        order_id: str,
        from_status: str | None,
        to_status: str,
        changed_by: str | None = None,
        note: str | None = None,
        location: str | None = None,
        description: str | None = None,
    ) -> OrderStatusHistory:
        """Append an order status history row (no commit — caller commits)."""
        row = OrderStatusHistory(
            order_id=order_id,
            from_status=from_status,
            to_status=to_status,
            changed_by=changed_by,
            note=note,
            location=location,
            description=description,
        )
        self.db.add(row)
        return row
