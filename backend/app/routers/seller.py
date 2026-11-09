"""Seller order management — scoped to the seller's own products.

The backend decides which orders and line items a seller may see. Status
changes are validated server-side; payment state, delivery marking and
multi-seller orders stay admin-only.
"""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.auth import get_current_active_user
from app.models.user import User
from app.repositories.address_repo import AddressRepository
from app.repositories.audit_repo import AuditLogRepository
from app.repositories.cart_repo import CartRepository
from app.repositories.coupon_repo import CouponRepository
from app.repositories.inventory_repo import InventoryRepository
from app.repositories.notification_repo import NotificationRepository
from app.repositories.order_repo import OrderRepository
from app.repositories.payment_repo import PaymentRepository
from app.schemas.order import SellerOrderResponse, SellerOrderStatusUpdate
from app.services.audit_service import AuditService
from app.services.order_service import OrderService
from app.services.seller_order_service import SellerOrderService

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
