"""Seller-scoped order management.

A seller only ever sees orders that contain at least one of their products, and
only the line items belonging to them. Fulfillment transitions are validated on
the server (see `OrderService.SELLER_TRANSITIONS`); sellers cannot touch
payments, delivery marking, or orders that mix multiple sellers.
"""
from __future__ import annotations

from decimal import Decimal
from typing import List

from app.core.exceptions import ForbiddenException, NotFoundException
from app.models.order import Order
from app.models.user import User
from app.repositories.order_repo import OrderRepository
from app.schemas.order import (
    SellerOrderItemResponse,
    SellerOrderResponse,
    SellerOrderStatusUpdate,
)
from app.services.order_service import OrderService


class SellerOrderService:
    def __init__(
        self,
        order_repo: OrderRepository,
        order_service: OrderService,
    ):
        self.order_repo = order_repo
        self.order_service = order_service

    def _require_seller(self, current_user: User) -> None:
        if current_user.role not in ("seller", "admin"):
            raise ForbiddenException("Seller access required")

    def _to_response(self, order: Order, seller_id: str) -> SellerOrderResponse:
        items = self.order_repo.get_seller_line_items(order.id, seller_id)
        subtotal = sum(
            (Decimal(str(item.price)) * item.quantity for item in items),
            Decimal("0.00"),
        )
        first_pickup_id = next(
            (i.pickup_address_id for i in items if i.pickup_address_id), None
        )
        first_pickup_snapshot = next(
            (i.pickup_address_snapshot for i in items if i.pickup_address_snapshot), None
        )
        return SellerOrderResponse(
            id=order.id,
            order_status=order.order_status,
            payment_status=order.payment_status,
            created_at=order.created_at,
            updated_at=order.updated_at,
            shipping_address=order.shipping_address,
            expected_delivery_date=order.expected_delivery_date,
            delivered_at=order.delivered_at,
            cancelled_at=order.cancelled_at,
            cancellation_reason=order.cancellation_reason,
            tracking_number=order.tracking_number,
            shipment_status=order.shipment_status,
            customer_name=order.customer_name,
            pickup_address_id=first_pickup_id,
            pickup_address_snapshot=first_pickup_snapshot,
            items=[SellerOrderItemResponse.model_validate(i) for i in items],
            seller_subtotal=subtotal,
        )

    def list_orders(self, current_user: User) -> List[SellerOrderResponse]:
        self._require_seller(current_user)
        if current_user.role == "admin":
            orders = self.order_repo.get_all_orders()
        else:
            orders = self.order_repo.get_seller_orders(current_user.id)
        result = []
        for order in orders:
            seller_id = (
                current_user.id
                if current_user.role != "admin"
                else (next(iter(self.order_repo.get_all_seller_ids(order.id)), ""))
            )
            result.append(self._to_response(order, seller_id))
        return result

    def get_order(self, order_id: str, current_user: User) -> SellerOrderResponse:
        self._require_seller(current_user)
        order = self.order_repo.get_order(order_id)
        if not order:
            raise NotFoundException("Order not found")
        seller_ids = self.order_repo.get_all_seller_ids(order.id)
        if current_user.role != "admin" and current_user.id not in seller_ids:
            raise NotFoundException("Order not found")
        seller_id = (
            current_user.id
            if current_user.role != "admin"
            else next(iter(seller_ids), "")
        )
        return self._to_response(order, seller_id)

    def update_status(
        self,
        order_id: str,
        update: SellerOrderStatusUpdate,
        current_user: User,
    ) -> SellerOrderResponse:
        self._require_seller(current_user)
        order = self.order_service.seller_update_order_status(
            order_id,
            update,
            current_user,
        )
        seller_id = (
            current_user.id
            if current_user.role != "admin"
            else next(iter(self.order_repo.get_all_seller_ids(order.id)), "")
        )
        return self._to_response(order, seller_id)
