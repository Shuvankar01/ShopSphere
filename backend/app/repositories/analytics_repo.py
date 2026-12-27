"""Read-only SQL aggregations for the executive dashboard.

All queries are scoped by the caller-supplied UTC window and operate on
persisted rows only. No sampled/mock values are used anywhere.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from sqlalchemy import and_, case, desc, distinct, func, or_
from sqlalchemy.orm import Session

from app.models.inventory import Inventory
from app.models.order import Order, OrderItem
from app.models.payment import Refund
from app.models.product import Category, Product
from app.models.return_request import ReturnRequest
from app.models.user import User

# Orders in these states never count towards merchandise value or sales.
NON_SALE_ORDER_STATUSES = ("cancelled", "refunded", "returned")

# Payment states that mean money was actually collected. `refund_pending` is
# still collected revenue until the refund itself completes (refunds are then
# subtracted explicitly in net completed sales).
COMPLETED_PAYMENT_STATUSES = ("paid", "partially_refunded", "refund_pending")


def as_decimal(value) -> Decimal:
    if value is None:
        return Decimal("0.00")
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def _range_filters(column, start: datetime | None, end: datetime | None):
    filters = []
    if start is not None:
        filters.append(column >= start)
    if end is not None:
        filters.append(column <= end)
    return filters


def _saleable_order_filter():
    """Placed, non-cancelled, non-refunded orders (GMV scope)."""
    return and_(
        or_(
            Order.order_status.is_(None),
            Order.order_status.notin_(NON_SALE_ORDER_STATUSES),
        ),
        or_(Order.payment_status.is_(None), Order.payment_status != "refunded"),
    )


def _completed_order_filter():
    """Delivered orders with collected payment (completed sales scope)."""
    return and_(
        Order.order_status == "delivered",
        Order.payment_status.in_(COMPLETED_PAYMENT_STATUSES),
    )


def _effective_subtotal():
    """Persisted merchandise subtotal for an order.

    Legacy order rows can carry a zero subtotal snapshot even though their
    price breakdown is intact. For those rows only, reconstruct the same
    merchandise value from the persisted breakdown
    (total + discount − tax − shipping). No new numbers are invented; this is
    simple algebra over the columns already stored on the order.
    """
    return case(
        (Order.subtotal > 0, Order.subtotal),
        else_=(
            Order.total_amount
            + Order.discount_amount
            - Order.tax_amount
            - Order.shipping_cost
        ),
    )


class AnalyticsRepository:
    def __init__(self, db: Session):
        self.db = db

    # ------------------------------------------------------------------
    # Accounts & catalog
    # ------------------------------------------------------------------

    def user_counts(self) -> dict[str, int]:
        rows = (
            self.db.query(User.role, User.is_active, func.count(User.id))
            .group_by(User.role, User.is_active)
            .all()
        )
        result = {
            "total_users": 0,
            "customers": 0,
            "sellers": 0,
            "active_sellers": 0,
            "admins": 0,
            "deactivated_accounts": 0,
            "deactivated_customers": 0,
            "deactivated_sellers": 0,
        }
        for role, is_active, count in rows:
            role = role or "customer"
            count = int(count or 0)
            result["total_users"] += count
            if role == "customer":
                result["customers"] += count
                if not is_active:
                    result["deactivated_customers"] += count
            elif role == "seller":
                result["sellers"] += count
                if is_active:
                    result["active_sellers"] += count
                else:
                    result["deactivated_sellers"] += count
            elif role == "admin":
                result["admins"] += count
            if not is_active:
                result["deactivated_accounts"] += count
        return result

    def new_registrations(
        self, start: datetime | None, end: datetime | None
    ) -> dict[str, int]:
        query = (
            self.db.query(User.role, func.count(User.id))
            .filter(User.role.in_(("customer", "seller")))
            .filter(*_range_filters(User.created_at, start, end))
            .group_by(User.role)
        )
        counts = {"new_customers": 0, "new_sellers": 0}
        for role, count in query.all():
            if role == "customer":
                counts["new_customers"] = int(count or 0)
            elif role == "seller":
                counts["new_sellers"] = int(count or 0)
        return counts

    def catalog_counts(self) -> dict[str, int]:
        total = int(self.db.query(func.count(Product.id)).scalar() or 0)
        active = int(
            self.db.query(func.count(Product.id))
            .filter(Product.is_active.is_(True))
            .scalar()
            or 0
        )

        available = func.coalesce(
            Inventory.physical_stock - Inventory.reserved_stock, Product.stock
        )
        threshold = func.coalesce(Inventory.low_stock_threshold, 5)
        stock_query = (
            self.db.query(Product.id)
            .outerjoin(Inventory, Inventory.product_id == Product.id)
            .filter(Product.is_active.is_(True))
        )
        out_of_stock = int(stock_query.filter(available <= 0).count() or 0)
        low_stock = int(
            stock_query.filter(available > 0, available <= threshold).count() or 0
        )

        return {
            "total_products": total,
            "active_products": active,
            "disabled_products": max(total - active, 0),
            "low_stock_products": low_stock,
            "out_of_stock_products": out_of_stock,
        }

    # ------------------------------------------------------------------
    # Orders & money
    # ------------------------------------------------------------------

    def order_status_counts(
        self, start: datetime | None, end: datetime | None
    ) -> dict[str, int]:
        rows = (
            self.db.query(Order.order_status, func.count(Order.id))
            .filter(*_range_filters(Order.created_at, start, end))
            .group_by(Order.order_status)
            .all()
        )
        return {(status or "pending"): int(count or 0) for status, count in rows}

    def returns_awaiting_review(self) -> int:
        return int(
            self.db.query(func.count(ReturnRequest.id))
            .filter(ReturnRequest.status == "requested")
            .scalar()
            or 0
        )

    def money_totals(
        self, start: datetime | None, end: datetime | None
    ) -> dict[str, Decimal | int]:
        saleable = _saleable_order_filter()
        completed = _completed_order_filter()
        subtotal = _effective_subtotal()
        row = (
            self.db.query(
                func.coalesce(func.sum(case((saleable, subtotal), else_=0)), 0).label(
                    "gmv"
                ),
                func.coalesce(
                    func.sum(case((saleable, Order.total_amount), else_=0)), 0
                ).label("gross_order_value"),
                func.coalesce(
                    func.sum(case((saleable, Order.discount_amount), else_=0)), 0
                ).label("discounts"),
                func.coalesce(
                    func.sum(
                        case(
                            (
                                completed,
                                subtotal - Order.discount_amount,
                            ),
                            else_=0,
                        )
                    ),
                    0,
                ).label("completed_revenue"),
                func.coalesce(func.sum(case((saleable, 1), else_=0)), 0).label(
                    "saleable_orders"
                ),
            )
            .filter(*_range_filters(Order.created_at, start, end))
            .one()
        )

        refunds_total = as_decimal(
            self.db.query(func.coalesce(func.sum(Refund.amount), 0))
            .filter(Refund.status == "completed")
            .filter(*_range_filters(Refund.created_at, start, end))
            .scalar()
        )
        refunds_on_completed = as_decimal(
            self.db.query(func.coalesce(func.sum(Refund.amount), 0))
            .join(Order, Order.id == Refund.order_id)
            .filter(
                Refund.status == "completed",
                Order.order_status == "delivered",
                Order.payment_status.in_(COMPLETED_PAYMENT_STATUSES),
            )
            .filter(*_range_filters(Refund.created_at, start, end))
            .scalar()
        )

        gmv = as_decimal(row.gmv)
        gross = as_decimal(row.gross_order_value)
        completed_revenue = as_decimal(row.completed_revenue)
        saleable_orders = int(row.saleable_orders or 0)
        return {
            "gmv": gmv,
            "gross_order_value": gross,
            "discounts": as_decimal(row.discounts),
            "refunds": refunds_total,
            "refunds_on_completed_orders": refunds_on_completed,
            "completed_revenue": completed_revenue,
            "net_completed_sales": completed_revenue - refunds_on_completed,
            "average_order_value": (
                (gross / saleable_orders) if saleable_orders else Decimal("0.00")
            ),
            "saleable_orders": saleable_orders,
        }

    # ------------------------------------------------------------------
    # Time series
    # ------------------------------------------------------------------

    def order_trends(
        self,
        start: datetime,
        end: datetime,
        granularity: str,
    ) -> list[tuple[datetime, dict[str, Decimal | int]]]:
        bucket = func.date_trunc(granularity, func.timezone("UTC", Order.created_at))
        saleable = _saleable_order_filter()
        completed = _completed_order_filter()
        subtotal = _effective_subtotal()
        rows = (
            self.db.query(
                bucket.label("period"),
                func.count(Order.id).label("orders"),
                func.coalesce(func.sum(case((saleable, subtotal), else_=0)), 0).label(
                    "gmv"
                ),
                func.coalesce(
                    func.sum(case((saleable, Order.total_amount), else_=0)), 0
                ).label("gross_order_value"),
                func.coalesce(
                    func.sum(case((saleable, Order.discount_amount), else_=0)), 0
                ).label("discounts"),
                func.coalesce(
                    func.sum(
                        case(
                            (completed, subtotal - Order.discount_amount),
                            else_=0,
                        )
                    ),
                    0,
                ).label("completed_revenue"),
            )
            .filter(Order.created_at >= start, Order.created_at <= end)
            .group_by(bucket)
            .order_by(bucket)
            .all()
        )
        return [
            (
                row.period,
                {
                    "orders": int(row.orders or 0),
                    "gmv": as_decimal(row.gmv),
                    "gross_order_value": as_decimal(row.gross_order_value),
                    "discounts": as_decimal(row.discounts),
                    "completed_revenue": as_decimal(row.completed_revenue),
                },
            )
            for row in rows
        ]

    def refund_trends(
        self,
        start: datetime,
        end: datetime,
        granularity: str,
    ) -> list[tuple[datetime, Decimal]]:
        bucket = func.date_trunc(granularity, func.timezone("UTC", Refund.created_at))
        rows = (
            self.db.query(bucket.label("period"), func.sum(Refund.amount))
            .filter(
                Refund.status == "completed",
                Refund.created_at >= start,
                Refund.created_at <= end,
            )
            .group_by(bucket)
            .order_by(bucket)
            .all()
        )
        return [(period, as_decimal(total)) for period, total in rows]

    def registration_trends(
        self,
        start: datetime,
        end: datetime,
        granularity: str,
    ) -> list[tuple[datetime, str, int]]:
        bucket = func.date_trunc(granularity, func.timezone("UTC", User.created_at))
        rows = (
            self.db.query(bucket.label("period"), User.role, func.count(User.id))
            .filter(
                User.role.in_(("customer", "seller")),
                User.created_at >= start,
                User.created_at <= end,
            )
            .group_by(bucket, User.role)
            .order_by(bucket)
            .all()
        )
        return [(period, role, int(count or 0)) for period, role, count in rows]

    # ------------------------------------------------------------------
    # Breakdowns
    # ------------------------------------------------------------------

    def category_sales(
        self, start: datetime | None, end: datetime | None, limit: int = 12
    ) -> list[tuple[str, str, int, int, Decimal]]:
        revenue = func.sum(OrderItem.price * OrderItem.quantity)
        rows = (
            self.db.query(
                Category.id,
                Category.name,
                func.sum(OrderItem.quantity),
                func.count(distinct(Order.id)),
                revenue,
            )
            .select_from(OrderItem)
            .join(Order, Order.id == OrderItem.order_id)
            .join(Product, Product.id == OrderItem.product_id)
            .join(Category, Category.id == Product.category_id)
            .filter(*_range_filters(Order.created_at, start, end))
            .filter(_saleable_order_filter())
            .group_by(Category.id, Category.name)
            .order_by(desc(revenue))
            .limit(limit)
            .all()
        )
        return [
            (
                str(category_id),
                name,
                int(units or 0),
                int(orders or 0),
                as_decimal(total),
            )
            for category_id, name, units, orders, total in rows
        ]

    def top_products(
        self, start: datetime | None, end: datetime | None, limit: int = 8
    ) -> list[tuple[str, str, int, Decimal]]:
        revenue = func.sum(OrderItem.price * OrderItem.quantity)
        rows = (
            self.db.query(
                OrderItem.product_id,
                func.max(OrderItem.product_name),
                func.sum(OrderItem.quantity),
                revenue,
            )
            .select_from(OrderItem)
            .join(Order, Order.id == OrderItem.order_id)
            .filter(*_range_filters(Order.created_at, start, end))
            .filter(_saleable_order_filter())
            .group_by(OrderItem.product_id)
            .order_by(desc(revenue))
            .limit(limit)
            .all()
        )
        return [
            (str(product_id), str(name), int(units or 0), as_decimal(total))
            for product_id, name, units, total in rows
        ]

    def top_sellers(
        self, start: datetime | None, end: datetime | None, limit: int = 8
    ) -> list[tuple[str, str, int, int, Decimal]]:
        revenue = func.sum(OrderItem.price * OrderItem.quantity)
        rows = (
            self.db.query(
                User.id,
                User.full_name,
                func.sum(OrderItem.quantity),
                func.count(distinct(Order.id)),
                revenue,
            )
            .select_from(OrderItem)
            .join(Order, Order.id == OrderItem.order_id)
            .join(Product, Product.id == OrderItem.product_id)
            .join(User, User.id == Product.seller_id)
            .filter(*_range_filters(Order.created_at, start, end))
            .filter(_saleable_order_filter())
            .group_by(User.id, User.full_name)
            .order_by(desc(revenue))
            .limit(limit)
            .all()
        )
        return [
            (
                str(seller_id),
                str(name),
                int(units or 0),
                int(orders or 0),
                as_decimal(total),
            )
            for seller_id, name, units, orders, total in rows
        ]

    def recent_orders(
        self, start: datetime | None, end: datetime | None, limit: int = 5
    ) -> list[Order]:
        return (
            self.db.query(Order)
            .filter(*_range_filters(Order.created_at, start, end))
            .order_by(desc(Order.created_at))
            .limit(limit)
            .all()
        )

    # ------------------------------------------------------------------
    # Seller-scoped analytics
    # ------------------------------------------------------------------

    def seller_order_metrics(
        self, seller_id: str, start: datetime | None, end: datetime | None
    ) -> dict[str, int | Decimal]:
        """Aggregate order metrics for a single seller's products."""
        saleable = _saleable_order_filter()
        completed = _completed_order_filter()
        subtotal = _effective_subtotal()

        # Base query: order items for this seller's products in the time window
        base = (
            self.db.query(OrderItem)
            .join(Order, Order.id == OrderItem.order_id)
            .filter(Product.seller_id == seller_id)
            .join(Product, Product.id == OrderItem.product_id)
            .filter(*_range_filters(Order.created_at, start, end))
        )

        total_orders = (
            self.db.query(func.count(distinct(Order.id)))
            .select_from(OrderItem)
            .join(Order, Order.id == OrderItem.order_id)
            .join(Product, Product.id == OrderItem.product_id)
            .filter(Product.seller_id == seller_id)
            .filter(*_range_filters(Order.created_at, start, end))
            .scalar()
            or 0
        )

        total_units = int(
            self.db.query(func.coalesce(func.sum(OrderItem.quantity), 0))
            .select_from(OrderItem)
            .join(Order, Order.id == OrderItem.order_id)
            .join(Product, Product.id == OrderItem.product_id)
            .filter(Product.seller_id == seller_id)
            .filter(*_range_filters(Order.created_at, start, end))
            .scalar()
            or 0
        )

        item_subtotal = OrderItem.price * OrderItem.quantity

        revenue = as_decimal(
            self.db.query(func.coalesce(func.sum(item_subtotal), 0))
            .select_from(OrderItem)
            .join(Order, Order.id == OrderItem.order_id)
            .join(Product, Product.id == OrderItem.product_id)
            .filter(Product.seller_id == seller_id)
            .filter(saleable)
            .filter(*_range_filters(Order.created_at, start, end))
            .scalar()
            or 0
        )

        completed_revenue = as_decimal(
            self.db.query(func.coalesce(func.sum(item_subtotal), 0))
            .select_from(OrderItem)
            .join(Order, Order.id == OrderItem.order_id)
            .join(Product, Product.id == OrderItem.product_id)
            .filter(Product.seller_id == seller_id)
            .filter(completed)
            .filter(*_range_filters(Order.created_at, start, end))
            .scalar()
            or 0
        )

        refunds_on_completed = as_decimal(
            self.db.query(func.coalesce(func.sum(Refund.amount), 0))
            .select_from(Refund)
            .join(Order, Order.id == Refund.order_id)
            .join(OrderItem, OrderItem.order_id == Order.id)
            .join(Product, Product.id == OrderItem.product_id)
            .filter(Product.seller_id == seller_id)
            .filter(Refund.status == "completed")
            .filter(Order.order_status == "delivered")
            .filter(Order.payment_status.in_(COMPLETED_PAYMENT_STATUSES))
            .filter(*_range_filters(Refund.created_at, start, end))
            .scalar()
            or 0
        )

        # Status counts for this seller's orders
        status_rows = (
            self.db.query(Order.order_status, func.count(distinct(Order.id)))
            .select_from(OrderItem)
            .join(Order, Order.id == OrderItem.order_id)
            .join(Product, Product.id == OrderItem.product_id)
            .filter(Product.seller_id == seller_id)
            .filter(*_range_filters(Order.created_at, start, end))
            .group_by(Order.order_status)
            .all()
        )
        status_counts: dict[str, int] = {}
        for status, count in status_rows:
            status_counts[str(status or "pending")] = int(count or 0)

        return {
            "total_orders": int(total_orders),
            "total_units": total_units,
            "revenue": revenue,
            "completed_revenue": completed_revenue,
            "refunds_on_completed": refunds_on_completed,
            "net_completed_sales": completed_revenue - refunds_on_completed,
            "status_counts": status_counts,
        }
