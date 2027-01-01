"""Executive analytics response schemas.

Every number in this payload is derived from persisted PostgreSQL rows. The
`definitions` block is shipped to the client so the dashboard can explain
exactly how GMV, discounts, refunds and completed revenue are calculated.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel

from app.schemas.order import OrderResponse


class AnalyticsRangeResponse(BaseModel):
    start: datetime
    end: datetime
    granularity: str
    label: str


class AnalyticsDefinitionsResponse(BaseModel):
    gmv: str
    gross_order_value: str
    discounts: str
    refunds: str
    completed_revenue: str
    net_completed_sales: str
    low_stock: str


class AccountKpisResponse(BaseModel):
    total_users: int
    customers: int
    sellers: int
    active_sellers: int
    admins: int
    deactivated_accounts: int
    deactivated_customers: int
    deactivated_sellers: int
    new_customers: int
    new_sellers: int


class CatalogKpisResponse(BaseModel):
    total_products: int
    active_products: int
    disabled_products: int
    low_stock_products: int
    out_of_stock_products: int


class OrderKpisResponse(BaseModel):
    total: int
    pending: int
    confirmed: int
    processing: int
    packed: int
    shipped: int
    out_for_delivery: int
    delivered: int
    cancelled: int
    returned: int
    refunded: int
    return_requests_awaiting_review: int


class MoneyKpisResponse(BaseModel):
    gmv: Decimal
    gross_order_value: Decimal
    discounts: Decimal
    refunds: Decimal
    completed_revenue: Decimal
    net_completed_sales: Decimal
    average_order_value: Decimal


class OrderTrendPointResponse(BaseModel):
    period: datetime
    label: str
    orders: int
    gmv: Decimal
    gross_order_value: Decimal
    discounts: Decimal
    completed_revenue: Decimal
    refunds: Decimal


class StatusDistributionResponse(BaseModel):
    status: str
    count: int


class CategorySalesResponse(BaseModel):
    category_id: str
    category: str
    units: int
    orders: int
    revenue: Decimal


class TopProductResponse(BaseModel):
    product_id: str
    product_name: str
    units: int
    revenue: Decimal


class TopSellerResponse(BaseModel):
    seller_id: str
    seller_name: str
    units: int
    orders: int
    revenue: Decimal


class RegistrationTrendPointResponse(BaseModel):
    period: datetime
    label: str
    customers: int
    sellers: int


class AnalyticsResponse(BaseModel):
    range: AnalyticsRangeResponse
    definitions: AnalyticsDefinitionsResponse
    accounts: AccountKpisResponse
    catalog: CatalogKpisResponse
    orders: OrderKpisResponse
    money: MoneyKpisResponse
    order_trends: list[OrderTrendPointResponse]
    status_distribution: list[StatusDistributionResponse]
    category_sales: list[CategorySalesResponse]
    top_products: list[TopProductResponse]
    top_sellers: list[TopSellerResponse]
    registration_trends: list[RegistrationTrendPointResponse]
    recent_orders: list[OrderResponse]
    has_data: bool
