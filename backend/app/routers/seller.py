"""Seller order management — scoped to the seller's own products.

The backend decides which orders and line items a seller may see. Status
changes are validated server-side; payment state, delivery marking and
multi-seller orders stay admin-only.
"""
from __future__ import annotations

from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.auth import get_current_active_user
from app.models.user import User
from app.repositories.address_repo import AddressRepository
from app.repositories.analytics_repo import AnalyticsRepository
from app.repositories.audit_repo import AuditLogRepository
from app.repositories.cart_repo import CartRepository
from app.repositories.coupon_repo import CouponRepository
from app.repositories.inventory_repo import InventoryRepository
from app.repositories.notification_repo import NotificationRepository
from app.repositories.order_repo import OrderRepository
from app.repositories.payment_repo import PaymentRepository
from app.repositories.product_repo import ProductRepository
from app.schemas.order import SellerOrderResponse, SellerOrderStatusUpdate
from app.schemas.return_request import ReturnResponse
from app.schemas.seller_pickup_address import (
    SellerPickupAddressCreate,
    SellerPickupAddressResponse,
    SellerPickupAddressUpdate,
)
from app.services.analytics_service import AnalyticsService
from app.services.audit_service import AuditService
from app.services.order_service import OrderService
from app.services.seller_order_service import SellerOrderService
from app.services.seller_pickup_address_service import SellerPickupAddressService

router = APIRouter(prefix="/seller", tags=["seller"])


def get_seller_order_service(db: Session = Depends(get_db)) -> SellerOrderService:
    order_repo = OrderRepository(db)
    order_service = OrderService(
        order_repo,
        CartRepository(db),
        InventoryRepository(db),
        CouponRepository(db),
        PaymentRepository(db),
        AddressRepository(db),
        NotificationRepository(db),
        AuditService(AuditLogRepository(db)),
    )
    return SellerOrderService(order_repo, order_service)


def get_analytics_service(db: Session = Depends(get_db)) -> AnalyticsService:
    return AnalyticsService(AnalyticsRepository(db))


@router.get("/orders", response_model=List[SellerOrderResponse])
def list_seller_orders(
    current_user: User = Depends(get_current_active_user),
    svc: SellerOrderService = Depends(get_seller_order_service),
):
    return svc.list_orders(current_user)


@router.get("/orders/{order_id}", response_model=SellerOrderResponse)
def get_seller_order(
    order_id: str,
    current_user: User = Depends(get_current_active_user),
    svc: SellerOrderService = Depends(get_seller_order_service),
):
    return svc.get_order(order_id, current_user)


@router.put("/orders/{order_id}/status", response_model=SellerOrderResponse)
def update_seller_order_status(
    order_id: str,
    update: SellerOrderStatusUpdate,
    current_user: User = Depends(get_current_active_user),
    svc: SellerOrderService = Depends(get_seller_order_service),
):
    return svc.update_status(order_id, update, current_user)


@router.get("/analytics", response_model=dict)
def get_seller_analytics(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_active_user),
    svc: AnalyticsService = Depends(get_analytics_service),
):
    """Seller-scoped operational analytics with net revenue, commission estimates, and status distribution."""
    return svc.get_seller_analytics(
        current_user,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/returns", response_model=List[ReturnResponse])
def list_seller_returns(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """List return requests that contain items sold by this seller."""
    from app.core.exceptions import ForbiddenException
    from app.models.order import OrderItem
    from app.models.product import Product
    from app.models.return_request import ReturnItem, ReturnRequest

    if current_user.role not in ("seller", "admin"):
        raise ForbiddenException("Seller access required")

    query = (
        db.query(ReturnRequest)
        .join(ReturnItem, ReturnItem.return_id == ReturnRequest.id)
        .join(OrderItem, OrderItem.id == ReturnItem.order_item_id)
        .join(Product, Product.id == OrderItem.product_id)
    )
    if current_user.role != "admin":
        query = query.filter(Product.seller_id == current_user.id)

    returns = query.distinct().order_by(ReturnRequest.created_at.desc()).all()
    return [ReturnResponse.model_validate(r) for r in returns]


@router.get("/settlements", response_model=dict)
def get_seller_settlements(
    current_user: User = Depends(get_current_active_user),
    svc: AnalyticsService = Depends(get_analytics_service),
):
    """Simulated accounting settlements and commission breakdown (DEMO records)."""
    analytics = svc.get_seller_analytics(current_user)
    gross_sales = float(analytics["completed_revenue"] or 0)
    refunds = float(analytics["refunds_on_completed"] or 0)
    net_sales = float(analytics["net_completed_sales"] or 0)
    # Transparent demo commission rule: 10% marketplace fee on net completed sales
    commission_rate = 0.10
    estimated_commission = round(net_sales * commission_rate, 2)
    estimated_payout = round(net_sales - estimated_commission, 2)

    return {
        "is_simulation": True,
        "disclaimer": "All figures are estimated accounting records in the ShopSphere Demo environment. No actual banking transfers or financial payouts occur.",
        "period": "All-Time Completed Fulfillment",
        "gross_sales": gross_sales,
        "refunds_deducted": refunds,
        "net_sales": net_sales,
        "commission_rate_percentage": 10.0,
        "estimated_commission": estimated_commission,
        "estimated_settlement_balance": estimated_payout,
        "currency": "INR",
        "settlement_status": "demo_simulated",
    }


# ---------------------------------------------------------------------------
# Seller pickup / dispatch addresses (separate from buyer delivery addresses)
# ---------------------------------------------------------------------------


@router.get("/pickup-addresses", response_model=List[SellerPickupAddressResponse])
def list_pickup_addresses(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return SellerPickupAddressService(db).list_addresses(current_user)


@router.post("/pickup-addresses", response_model=SellerPickupAddressResponse, status_code=201)
def create_pickup_address(
    data: SellerPickupAddressCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return SellerPickupAddressService(db).create_address(data, current_user)


@router.put("/pickup-addresses/{address_id}", response_model=SellerPickupAddressResponse)
def update_pickup_address(
    address_id: str,
    data: SellerPickupAddressUpdate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return SellerPickupAddressService(db).update_address(address_id, data, current_user)


@router.put("/pickup-addresses/{address_id}/default", response_model=SellerPickupAddressResponse)
def set_default_pickup_address(
    address_id: str,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return SellerPickupAddressService(db).set_default(address_id, current_user)


@router.delete("/pickup-addresses/{address_id}", status_code=204)
def delete_pickup_address(
    address_id: str,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    SellerPickupAddressService(db).delete_address(address_id, current_user)
    return None
