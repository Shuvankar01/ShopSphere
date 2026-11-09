"""Return (RMA) service — controlled states, separate from payment state.

Customer: request / view / cancel. Admin: approve / reject / mark picked up /
receive / complete and initiate a DEMO refund for the returned items. Refund
state lives on the Refund/Payment domain — it never mixes with the return
state. Every milestone also advances the order's return timeline so the
customer sees one coherent story.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import List, Optional

from app.core.exceptions import (
    BadRequestException,
    ForbiddenException,
    NotFoundException,
)
from app.core.logging import logger
from app.models.return_request import ReturnRequest as Return
from app.models.user import User
from app.repositories.inventory_repo import InventoryRepository
from app.repositories.notification_repo import NotificationRepository
from app.repositories.order_repo import OrderRepository
from app.repositories.payment_repo import PaymentRepository
from app.repositories.return_repo import ReturnRepository
from app.schemas.refund import RefundCreate, RefundResponse
from app.schemas.return_request import (
    RETURN_TRANSITIONS,
    ReturnCreate,
    ReturnResponse,
)
from app.services import shipping
from app.services.refund_service import RefundService

# Demo return window measured from actual delivery.
RETURN_WINDOW_DAYS = 7

# Return status -> order milestone shown on the tracking timeline.
_ORDER_STATUS_FOR_RETURN = {
    "requested": "return_requested",
    "approved": "return_approved",
    "rejected": "return_rejected",
    "picked_up": "return_picked_up",
    "received": "returned",
    "completed": "returned",
    "cancelled": "delivered",
}


def _as_aware(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


class ReturnService:
    def __init__(
        self,
        return_repo: ReturnRepository,
        order_repo: OrderRepository,
        payment_repo: PaymentRepository,
        refund_service: Optional[RefundService] = None,
        notification_repo: Optional[NotificationRepository] = None,
        audit_service=None,
        inventory_repo: Optional[InventoryRepository] = None,
    ):
        self.return_repo = return_repo
        self.order_repo = order_repo
        self.payment_repo = payment_repo
        self.refund_service = refund_service
        self.notification_repo = notification_repo
        self.audit_service = audit_service
        self.inventory_repo = inventory_repo

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _notify(self, ret: "Return", title: str, body: str) -> None:
        if self.notification_repo is None:
            return
        self.notification_repo.create(ret.user_id, title, body, type_="return")

    def _audit(self, actor: User, action: str, ret: "Return", details: str) -> None:
        if self.audit_service is None:
            return
        try:
            self.audit_service.create(
                actor=actor,
                action=action,
                entity="return",
                entity_id=ret.id,
                details=details,
            )
        except Exception:  # audit must never break a committed business action
            logger.exception("Failed to write audit log for %s", action)

    def _response(self, ret: "Return") -> ReturnResponse:
        data = ReturnResponse.model_validate(ret)
        refund = self.payment_repo.get_refund_by_idempotency_key(f"return:{ret.id}")
        if refund is not None:
            data = data.model_copy(
                update={
                    "refund_status": refund.status,
                    "refund_amount": Decimal(str(refund.amount)),
                }
            )
        return data

    def _sync_order(self, ret: "Return", new_status: str, actor_id: Optional[str], note: str) -> None:
        order = ret.order or self.order_repo.get_order(ret.order_id)
        if order is None:
            return
        target = _ORDER_STATUS_FOR_RETURN.get(new_status)
        if target is None or order.order_status == target:
            return
        old_status = order.order_status
        location, description = shipping.tracking_event_for(target)
        self.order_repo.add_status_history(
            order_id=order.id,
            from_status=old_status,
            to_status=target,
            changed_by=actor_id,
            note=note,
            location=location,
            description=description,
        )
        self.order_repo.update_order_status(order, target)
        shipment_map = {
            "return_requested": "return_requested",
            "return_approved": "return_approved",
            "return_rejected": "delivered",
            "return_picked_up": "return_in_transit",
            "returned": "returned",
            "delivered": "delivered",
        }
        shipment_status = shipment_map.get(target)
        if shipment_status:
            self.order_repo.set_shipment_status(order, shipment_status)

    def _get_owned(self, return_id: str, current_user: User) -> "Return":
        ret = self.return_repo.get(return_id)
        if not ret:
            raise NotFoundException("Return request not found")
        if ret.user_id != current_user.id and current_user.role != "admin":
            raise NotFoundException("Return request not found")
        return ret

    def _require_admin(self, user: User) -> None:
        if user.role != "admin":
            raise ForbiddenException("Only admins can moderate returns")

    def _transition(
        self,
        ret: "Return",
        new_status: str,
        actor: str,
        reason: Optional[str] = None,
    ) -> None:
        allowed = RETURN_TRANSITIONS.get(ret.status, set())
        if new_status not in allowed:
            raise BadRequestException(
                f"Cannot move return from '{ret.status}' to '{new_status}'. "
                f"Allowed: {sorted(allowed) or 'none'}"
            )
        old_status = ret.status
        self.return_repo.set_status(ret, new_status)
        self._sync_order(
            ret,
            new_status,
            actor,
            reason or f"Return {old_status} → {new_status}",
        )
        logger.info(
            f"Return {ret.id}: {old_status} -> {new_status} by {actor} "
            f"({reason or 'no reason'})"
        )

    # ------------------------------------------------------------------
    # Customer
    # ------------------------------------------------------------------

    def create_return(self, data: ReturnCreate, current_user: User) -> ReturnResponse:
        order = self.order_repo.get_order(data.order_id)
        if not order or order.user_id != current_user.id:
            raise NotFoundException("Order not found")
        if order.order_status != "delivered":
            raise BadRequestException("Returns are only accepted for delivered orders")

        # Demo window: 7 days from actual delivery (never from the estimate).
        delivered_at = _as_aware(order.delivered_at) or _as_aware(order.updated_at)
        if delivered_at and datetime.now(timezone.utc) - delivered_at > timedelta(
            days=RETURN_WINDOW_DAYS
        ):
            raise BadRequestException(
                f"Return requests are only accepted within {RETURN_WINDOW_DAYS} days "
                "of delivery"
            )

        existing = self.return_repo.get_active_for_order(order.id)
        if existing is not None:
            raise BadRequestException(
                "This order already has an active return request"
            )

        order_items = {item.id: item for item in order.items}
        ret = self.return_repo.create(
            current_user.id,
            order.id,
            data.reason,
            description=data.description,
            images=data.images,
        )
        for line in data.items:
            item = order_items.get(line.order_item_id)
            if item is None:
                raise BadRequestException(
                    f"Order item '{line.order_item_id}' is not part of this order"
                )
            already = self.return_repo.returned_quantity(item.id)
            remaining = item.quantity - already
            if line.quantity > remaining:
                raise BadRequestException(
                    f"Only {remaining} unit(s) of '{item.product_name}' can be returned"
                )
            self.return_repo.add_item(ret.id, item.id, line.quantity, line.reason)

        self.return_repo.set_status(ret, "requested")
        self._sync_order(
            ret, "requested", current_user.id, "Return requested by customer"
        )
        self.payment_repo.db.commit()
        self._notify(
            ret,
            "Return requested",
            f"Your return for order {order.id[:8].upper()} has been requested.",
        )
        self._audit(
            current_user,
            "return.create",
            ret,
            f"Return requested for order {ret.order_id}",
        )
        if self.notification_repo is not None:
            self.notification_repo.db.commit()
        return self._response(ret)

    def list_returns(self, current_user: User) -> List[ReturnResponse]:
        return [
            self._response(r)
            for r in self.return_repo.get_user_returns(current_user.id)
        ]

    def get_return(self, return_id: str, current_user: User) -> ReturnResponse:
        ret = self._get_owned(return_id, current_user)
        return self._response(ret)

    def cancel_return(self, return_id: str, current_user: User) -> ReturnResponse:
        ret = self._get_owned(return_id, current_user)
        if ret.user_id != current_user.id and current_user.role != "admin":
            raise ForbiddenException("Not authorized to cancel this return")
        old_status = ret.status
        self._transition(ret, "cancelled", current_user.id, "Customer cancelled")
        self.payment_repo.db.commit()
        self._notify(
            ret,
            "Return cancelled",
            f"Your return for order {ret.order_id[:8].upper()} was cancelled.",
        )
        self._audit(
            current_user,
            "return.cancel",
            ret,
            f"{old_status} -> cancelled",
        )
        if self.notification_repo is not None:
            self.notification_repo.db.commit()
        return self._response(ret)

    # ------------------------------------------------------------------
    # Admin
    # ------------------------------------------------------------------

    def list_all(self, current_user: User, order_id: Optional[str] = None) -> List[ReturnResponse]:
        self._require_admin(current_user)
        returns = (
            self.return_repo.get_returns_for_order(order_id)
            if order_id
            else self.return_repo.get_all()
        )
        return [self._response(r) for r in returns]

    def approve(self, return_id: str, current_user: User, reason: Optional[str] = None) -> ReturnResponse:
        self._require_admin(current_user)
        ret = self.return_repo.get(return_id)
        if not ret:
            raise NotFoundException("Return request not found")
        self._transition(ret, "approved", current_user.id, reason or "Approved by admin")
        self.return_repo.set_review(
            ret, current_user.id, datetime.now(timezone.utc), reason
        )
        self.payment_repo.db.commit()
        self._notify(
            ret,
            "Return approved",
            f"Your return for order {ret.order_id[:8].upper()} was approved. "
            "A demo pickup will be arranged.",
        )
        self._audit(current_user, "return.approve", ret, reason or "approved")
        if self.notification_repo is not None:
            self.notification_repo.db.commit()
        return self._response(ret)

    def reject(self, return_id: str, current_user: User, reason: Optional[str] = None) -> ReturnResponse:
        self._require_admin(current_user)
        ret = self.return_repo.get(return_id)
        if not ret:
            raise NotFoundException("Return request not found")
        self._transition(ret, "rejected", current_user.id, reason or "Rejected by admin")
        self.return_repo.set_review(
            ret, current_user.id, datetime.now(timezone.utc), reason
        )
        self.payment_repo.db.commit()
        self._notify(
            ret,
            "Return rejected",
            f"Your return for order {ret.order_id[:8].upper()} was rejected."
            + (f" Reason: {reason}" if reason else ""),
        )
        self._audit(current_user, "return.reject", ret, reason or "rejected")
        if self.notification_repo is not None:
            self.notification_repo.db.commit()
        return self._response(ret)

    def mark_picked_up(self, return_id: str, current_user: User, reason: Optional[str] = None) -> ReturnResponse:
        self._require_admin(current_user)
        ret = self.return_repo.get(return_id)
        if not ret:
            raise NotFoundException("Return request not found")
        self._transition(ret, "picked_up", current_user.id, reason or "Picked up (demo)")
        self.return_repo.set_pickup(ret, datetime.now(timezone.utc))
        self.payment_repo.db.commit()
        self._notify(
            ret,
            "Return picked up",
            f"Your return for order {ret.order_id[:8].upper()} was picked up.",
        )
        self._audit(current_user, "return.pickup", ret, "picked up")
        if self.notification_repo is not None:
            self.notification_repo.db.commit()
        return self._response(ret)

    def mark_received(self, return_id: str, current_user: User, reason: Optional[str] = None) -> ReturnResponse:
        self._require_admin(current_user)
        ret = self.return_repo.get(return_id)
        if not ret:
            raise NotFoundException("Return request not found")
        self._transition(ret, "received", current_user.id, reason or "Item received")
        self.return_repo.set_received(ret, datetime.now(timezone.utc))
        self.payment_repo.db.commit()
        self._notify(
            ret,
            "Return received",
            f"Your returned items for order {ret.order_id[:8].upper()} reached the warehouse.",
        )
        self._audit(current_user, "return.receive", ret, "received")
        if self.notification_repo is not None:
            self.notification_repo.db.commit()
        return self._response(ret)

    def complete(self, return_id: str, current_user: User, reason: Optional[str] = None) -> ReturnResponse:
        self._require_admin(current_user)
        ret = self.return_repo.get(return_id)
        if not ret:
            raise NotFoundException("Return request not found")

        # Restore inventory exactly once when the return workflow completes
        # (items are back with the seller). This is idempotent because
        # "completed" is a terminal state — the transition below rejects repeats.
        if self.inventory_repo is not None and ret.status != "completed":
            order = ret.order or self.order_repo.get_order(ret.order_id)
            if order:
                order_items = {item.id: item for item in order.items}
                for line in ret.items:
                    item = order_items.get(line.order_item_id)
                    if item is None:
                        continue
                    inv = self.inventory_repo.get_by_product(item.product_id)
                    if inv is not None:
                        self.inventory_repo.adjust_stock(
                            inv,
                            line.quantity,
                            actor_id=current_user.id,
                            note=f"Restored from completed return {ret.id}",
                        )

        self._transition(ret, "completed", current_user.id, reason or "Return processed")
        self.return_repo.set_completed(ret, datetime.now(timezone.utc))
        self.payment_repo.db.commit()
        self._notify(
            ret,
            "Return completed",
            f"Your return for order {ret.order_id[:8].upper()} has been completed.",
        )
        self._audit(current_user, "return.complete", ret, "completed")
        if self.notification_repo is not None:
            self.notification_repo.db.commit()
        return self._response(ret)

    def refund_amount(self, ret: "Return") -> Decimal:
        """Total value of the returned lines, from the immutable order snapshot."""
        items_by_id = {i.id: i for i in ret.order.items}
        total = Decimal("0.00")
        for line in ret.items:
            item = items_by_id.get(line.order_item_id)
            if item:
                total += Decimal(str(item.price)) * line.quantity
        return total

    def initiate_refund(self, return_id: str, current_user: User) -> dict:
        """Admin: initiate a DEMO refund for a completed return. Idempotent via a
        per-return idempotency key (no double refund)."""
        self._require_admin(current_user)
        ret = self.return_repo.get(return_id)
        if not ret:
            raise NotFoundException("Return request not found")
        if ret.status != "completed":
            raise BadRequestException("Refunds are only issued for completed returns")

        amount = self.refund_amount(ret)
        if amount <= 0:
            raise BadRequestException("Return has no refundable amount")

        # Idempotent replay: a retry must not duplicate side effects (timeline
        # events, notifications, audit rows) or move the order backwards. The
        # refund row itself is unique via the per-return idempotency key.
        existing = self.payment_repo.get_refund_by_idempotency_key(f"return:{ret.id}")
        if existing is not None:
            return {
                "refund": RefundResponse.model_validate(existing).model_dump(mode="json"),
                "return_status": ret.status,
            }

        refund = self.refund_service.create_refund(
            RefundCreate(
                order_id=ret.order_id,
                amount=amount,
                reason=f"Refund for return {ret.id}",
                idempotency_key=f"return:{ret.id}",
            ),
            current_user,
        )
        self._sync_order(ret, "completed", current_user.id, "DEMO refund issued")
        order = ret.order or self.order_repo.get_order(ret.order_id)
        if order is not None and order.order_status == "returned":
            self.order_repo.update_order_status(order, "refunded")
            location, description = shipping.tracking_event_for("refunded")
            self.order_repo.add_status_history(
                order_id=order.id,
                from_status="returned",
                to_status="refunded",
                changed_by=current_user.id,
                note="DEMO refund completed",
                location=location,
                description=description,
            )
        self.payment_repo.db.commit()
        self._notify(
            ret,
            "Refund completed (demo)",
            f"A demo refund of ₹{amount} was completed for order "
            f"{ret.order_id[:8].upper()}.",
        )
        self._audit(
            current_user,
            "return.refund",
            ret,
            f"DEMO refund amount={amount} status={refund.status}",
        )
        if self.notification_repo is not None:
            self.notification_repo.db.commit()
        return {
            "refund": refund.model_dump(mode="json"),
            "return_status": ret.status,
        }
