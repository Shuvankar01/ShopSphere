"""Executive dashboard service: assembles aggregated PostgreSQL reads into a
single, explicit analytics contract for the admin UI.

Metric definitions (also returned to the client):

* GMV                  — merchandise value (order subtotal) for placed,
                         non-cancelled / non-refunded orders. Before discounts,
                         tax and shipping. Not revenue and not profit.
* Gross order value     — order total actually billed (after discounts, before
                         refunds) for the same order scope.
* Discounts             — order-level discount amounts for the same scope.
* Refunds               — completed refunds created in the selected window.
* Completed revenue     — delivered orders with collected payment, net of
                         order discounts; excludes refunded orders.
* Net completed sales   — completed revenue minus completed refunds on those
                         delivered orders.
"""

from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal

from app.core.exceptions import BadRequestException, ForbiddenException
from app.dependencies.roles import collect_role_names
from app.models.product import Product
from app.models.user import User
from app.repositories.analytics_repo import AnalyticsRepository
from app.schemas.analytics import (
    AccountKpisResponse,
    AnalyticsDefinitionsResponse,
    AnalyticsRangeResponse,
    AnalyticsResponse,
    CatalogKpisResponse,
    CategorySalesResponse,
    MoneyKpisResponse,
    OrderKpisResponse,
    OrderTrendPointResponse,
    RegistrationTrendPointResponse,
    StatusDistributionResponse,
    TopProductResponse,
    TopSellerResponse,
)
from app.schemas.order import OrderResponse

VALID_GRANULARITIES = ("day", "week", "month")

DEFINITIONS = AnalyticsDefinitionsResponse(
    gmv=(
        "Gross merchandise value: sum of order subtotals for placed orders that "
        "are not cancelled, returned or refunded. Before discounts, tax and shipping. "
        "Legacy orders whose subtotal snapshot is zero are reconstructed from their "
        "stored total, discount, tax and shipping columns (no invented values)."
    ),
    gross_order_value=(
        "Sum of billed order totals (after discounts, including tax and shipping) "
        "for the same non-cancelled order scope. Not revenue and not profit."
    ),
    discounts="Order-level discount amounts applied to non-cancelled orders.",
    refunds="Completed refund records created in the selected date range.",
    completed_revenue=(
        "Delivered orders with collected payment, measured as subtotal minus order "
        "discount. Cancelled and fully refunded orders are excluded."
    ),
    net_completed_sales=(
        "Completed revenue minus completed refunds belonging to those delivered "
        "orders. This is the closest figure to net sales (still before cost of goods)."
    ),
    low_stock=(
        "Active products whose available stock (physical minus reserved) is above "
        "zero but at or below the inventory threshold; products without an inventory "
        "row fall back to product stock with a threshold of 5."
    ),
)

STATUS_LABELS = {
    "pending": "Pending",
    "confirmed": "Confirmed",
    "processing": "Processing",
    "packed": "Packed",
    "shipped": "Shipped",
    "out_for_delivery": "Out for delivery",
    "delivered": "Delivered",
    "cancelled": "Cancelled",
    "return_requested": "Return requested",
    "return_approved": "Return approved",
    "return_rejected": "Return rejected",
    "return_picked_up": "Return picked up",
    "returned": "Returned",
    "refunded": "Refunded",
}


def _utc_day_start(value: date) -> datetime:
    return datetime.combine(value, time.min, tzinfo=UTC)


def _utc_day_end(value: date) -> datetime:
    return datetime.combine(value, time.max, tzinfo=UTC)


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _key(value: datetime) -> datetime:
    return _as_utc(value).replace(tzinfo=None)


def _floor_period(value: datetime, granularity: str) -> datetime:
    value = _as_utc(value)
    if granularity == "month":
        return value.replace(
            day=1, hour=0, minute=0, second=0, microsecond=0, tzinfo=UTC
        )
    if granularity == "week":
        start = value - timedelta(days=value.weekday())
        return start.replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=UTC)
    return value.replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=UTC)


def _next_period(value: datetime, granularity: str) -> datetime:
    if granularity == "month":
        if value.month == 12:
            return value.replace(year=value.year + 1, month=1)
        return value.replace(month=value.month + 1)
    if granularity == "week":
        return value + timedelta(days=7)
    return value + timedelta(days=1)


def _period_label(value: datetime, granularity: str) -> str:
    if granularity == "month":
        return value.strftime("%b %Y")
    if granularity == "week":
        return f"Week of {value.strftime('%d %b')}"
    return value.strftime("%d %b")


def _generate_periods(
    start: datetime, end: datetime, granularity: str
) -> list[datetime]:
    cursor = _floor_period(start, granularity)
    last = _floor_period(end, granularity)
    periods: list[datetime] = []
    # Hard safety cap so an accidental decade-long daily request cannot build an
    # unbounded payload.
    while cursor <= last and len(periods) < 1500:
        periods.append(cursor)
        cursor = _next_period(cursor, granularity)
    return periods


class AnalyticsService:
    def __init__(self, analytics_repo: AnalyticsRepository):
        self.repo = analytics_repo

    def _check_admin(self, current_user: User) -> None:
        if "admin" not in collect_role_names(current_user):
            raise ForbiddenException("Admin access required")

    def _resolve_range(
        self,
        start_date: date | None,
        end_date: date | None,
    ) -> tuple[datetime, datetime]:
        today = datetime.now(UTC).date()
        if end_date is None:
            end_date = today
        if start_date is None:
            start_date = end_date - timedelta(days=29)

        if start_date > end_date:
            raise BadRequestException("start_date must be on or before end_date")

        return _utc_day_start(start_date), _utc_day_end(end_date)

    def get_analytics(
        self,
        current_user: User,
        *,
        start_date: date | None = None,
        end_date: date | None = None,
        granularity: str = "day",
    ) -> AnalyticsResponse:
        self._check_admin(current_user)
        if granularity not in VALID_GRANULARITIES:
            raise BadRequestException("granularity must be one of: day, week, month")

        start, end = self._resolve_range(start_date, end_date)
        periods = _generate_periods(start, end, granularity)

        users = self.repo.user_counts()
        new_users = self.repo.new_registrations(start, end)
        catalog = self.repo.catalog_counts()
        status_counts = self.repo.order_status_counts(start, end)
        money = self.repo.money_totals(start, end)
        awaiting_returns = self.repo.returns_awaiting_review()

        order_trends = self._build_order_trends(start, end, granularity, periods)
        registration_trends = self._build_registration_trends(
            start, end, granularity, periods
        )

        status_distribution = [
            StatusDistributionResponse(status=status, count=count)
            for status, count in sorted(
                status_counts.items(), key=lambda item: (-item[1], item[0])
            )
            if count > 0
        ]

        category_sales = [
            CategorySalesResponse(
                category_id=category_id,
                category=name,
                units=units,
                orders=orders,
                revenue=revenue,
            )
            for category_id, name, units, orders, revenue in self.repo.category_sales(
                start, end
            )
        ]
        top_products = [
            TopProductResponse(
                product_id=product_id,
                product_name=name,
                units=units,
                revenue=revenue,
            )
            for product_id, name, units, revenue in self.repo.top_products(start, end)
        ]
        top_sellers = [
            TopSellerResponse(
                seller_id=seller_id,
                seller_name=name,
                units=units,
                orders=orders,
                revenue=revenue,
            )
            for seller_id, name, units, orders, revenue in self.repo.top_sellers(
                start, end
            )
        ]

        order_kpis = OrderKpisResponse(
            total=sum(status_counts.values()),
            pending=status_counts.get("pending", 0),
            confirmed=status_counts.get("confirmed", 0),
            processing=status_counts.get("processing", 0),
            packed=status_counts.get("packed", 0),
            shipped=status_counts.get("shipped", 0),
            out_for_delivery=status_counts.get("out_for_delivery", 0),
            delivered=status_counts.get("delivered", 0),
            cancelled=status_counts.get("cancelled", 0),
            returned=status_counts.get("returned", 0),
            refunded=status_counts.get("refunded", 0),
            return_requests_awaiting_review=awaiting_returns,
        )

        money_kpis = MoneyKpisResponse(
            gmv=money["gmv"],
            gross_order_value=money["gross_order_value"],
            discounts=money["discounts"],
            refunds=money["refunds"],
            completed_revenue=money["completed_revenue"],
            net_completed_sales=money["net_completed_sales"],
            average_order_value=money["average_order_value"],
        )

        recent_orders = [
            OrderResponse.model_validate(order)
            for order in self.repo.recent_orders(start, end, limit=5)
        ]

        has_data = bool(
            order_kpis.total
            or users["total_users"]
            or catalog["total_products"]
            or category_sales
        )

        return AnalyticsResponse(
            range=AnalyticsRangeResponse(
                start=start,
                end=end,
                granularity=granularity,
                label=f"{start.strftime('%d %b %Y')} – {end.strftime('%d %b %Y')}",
            ),
            definitions=DEFINITIONS,
            accounts=AccountKpisResponse(
                total_users=users["total_users"],
                customers=users["customers"],
                sellers=users["sellers"],
                active_sellers=users["active_sellers"],
                admins=users["admins"],
                deactivated_accounts=users["deactivated_accounts"],
                deactivated_customers=users["deactivated_customers"],
                deactivated_sellers=users["deactivated_sellers"],
                new_customers=new_users["new_customers"],
                new_sellers=new_users["new_sellers"],
            ),
            catalog=CatalogKpisResponse(**catalog),
            orders=order_kpis,
            money=money_kpis,
            order_trends=order_trends,
            status_distribution=status_distribution,
            category_sales=category_sales,
            top_products=top_products,
            top_sellers=top_sellers,
            registration_trends=registration_trends,
            recent_orders=recent_orders,
            has_data=has_data,
        )

    def get_seller_analytics(
        self,
        current_user: User,
        *,
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> dict:
        """Seller-scoped analytics: only this seller's products/orders."""
        if "seller" not in collect_role_names(current_user) and "admin" not in collect_role_names(
            current_user
        ):
            raise ForbiddenException("Seller or admin access required")

        seller_id = current_user.id

        start, end = self._resolve_range(start_date, end_date)
        metrics = self.repo.seller_order_metrics(seller_id, start, end)

        # Top products for this seller
        top_products = [
            TopProductResponse(
                product_id=pid,
                product_name=name,
                units=units,
                revenue=revenue,
            )
            for pid, name, units, revenue in self.repo.top_products(
                start, end, limit=10
            )
            # Filter to this seller's products only
            if any(
                p.id == pid
                for p in self.repo.db.query(Product.id)
                .filter(Product.seller_id == seller_id)
                .all()
            )
        ]

        # Status counts
        status_counts = metrics.get("status_counts", {})
        status_distribution = [
            StatusDistributionResponse(status=s, count=c)
            for s, c in sorted(status_counts.items(), key=lambda x: (-x[1], x[0]))
        ]

        return {
            "total_orders": metrics["total_orders"],
            "total_units": metrics["total_units"],
            "revenue": metrics["revenue"],
            "completed_revenue": metrics["completed_revenue"],
            "refunds_on_completed": metrics["refunds_on_completed"],
            "net_completed_sales": metrics["net_completed_sales"],
            "status_distribution": status_distribution,
            "top_products": top_products[:5],
            "has_data": metrics["total_orders"] > 0,
        }

    def _build_order_trends(
        self,
        start: datetime,
        end: datetime,
        granularity: str,
        periods: list[datetime],
    ) -> list[OrderTrendPointResponse]:
        buckets: dict[datetime, dict[str, Decimal | int]] = {
            _key(period): {
                "orders": 0,
                "gmv": Decimal("0.00"),
                "gross_order_value": Decimal("0.00"),
                "discounts": Decimal("0.00"),
                "completed_revenue": Decimal("0.00"),
                "refunds": Decimal("0.00"),
            }
            for period in periods
        }

        for period, values in self.repo.order_trends(start, end, granularity):
            bucket = buckets.get(_key(period))
            if bucket is None:
                continue
            bucket.update(values)

        for period, refunds in self.repo.refund_trends(start, end, granularity):
            bucket = buckets.get(_key(period))
            if bucket is not None:
                bucket["refunds"] = refunds

        return [
            OrderTrendPointResponse(
                period=period,
                label=_period_label(period, granularity),
                orders=int(buckets[_key(period)]["orders"]),
                gmv=buckets[_key(period)]["gmv"],
                gross_order_value=buckets[_key(period)]["gross_order_value"],
                discounts=buckets[_key(period)]["discounts"],
                completed_revenue=buckets[_key(period)]["completed_revenue"],
                refunds=buckets[_key(period)]["refunds"],
            )
            for period in periods
        ]

    def _build_registration_trends(
        self,
        start: datetime,
        end: datetime,
        granularity: str,
        periods: list[datetime],
    ) -> list[RegistrationTrendPointResponse]:
        buckets: dict[datetime, dict[str, int]] = {
            _key(period): {"customers": 0, "sellers": 0} for period in periods
        }
        for period, role, count in self.repo.registration_trends(
            start, end, granularity
        ):
            bucket = buckets.get(_key(period))
            if bucket is None:
                continue
            if role == "customer":
                bucket["customers"] += count
            elif role == "seller":
                bucket["sellers"] += count

        return [
            RegistrationTrendPointResponse(
                period=period,
                label=_period_label(period, granularity),
                customers=buckets[_key(period)]["customers"],
                sellers=buckets[_key(period)]["sellers"],
            )
            for period in periods
        ]
