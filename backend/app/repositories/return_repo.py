"""Return (RMA) repository."""
from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from sqlalchemy.orm import Session

from app.models.return_request import Return, ReturnItem
from app.schemas.return_request import ACTIVE_RETURN_STATUSES


class ReturnRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self, return_id: str) -> Optional[Return]:
        return self.db.query(Return).filter(Return.id == return_id).first()

    def get_user_returns(self, user_id: str) -> List[Return]:
        return (
            self.db.query(Return)
            .filter(Return.user_id == user_id)
            .order_by(Return.created_at.desc())
            .all()
        )

    def get_returns_for_order(self, order_id: str) -> List[Return]:
        return (
            self.db.query(Return)
            .filter(Return.order_id == order_id)
            .order_by(Return.created_at.desc())
            .all()
        )

    def get_active_for_order(self, order_id: str) -> Optional[Return]:
        return (
            self.db.query(Return)
            .filter(
                Return.order_id == order_id,
                Return.status.in_(sorted(ACTIVE_RETURN_STATUSES)),
            )
            .order_by(Return.created_at.desc())
            .first()
        )

    def get_all(self) -> List[Return]:
        return self.db.query(Return).order_by(Return.created_at.desc()).all()

    def create(
        self,
        user_id: str,
        order_id: str,
        reason: str,
        description: Optional[str] = None,
        images: Optional[List[str]] = None,
    ) -> Return:
        ret = Return(user_id=user_id, order_id=order_id, reason=reason)
        if description:
            ret.description = description
        if images:
            ret.images = images
        self.db.add(ret)
        self.db.flush()
        return ret

    def add_item(
        self, return_id: str, order_item_id: str, quantity: int, reason: Optional[str]
    ) -> ReturnItem:
        item = ReturnItem(return_id=return_id, order_item_id=order_item_id, quantity=quantity, reason=reason)
        self.db.add(item)
        self.db.flush()
        return item

    def returned_quantity(self, order_item_id: str) -> int:
        """Already-requested quantity for an order line (rejected/cancelled
        returns are ignored so the item can be requested again)."""
        from sqlalchemy import func
        from sqlalchemy.sql import select

        total = (
            self.db.execute(
                select(func.coalesce(func.sum(ReturnItem.quantity), 0)).where(
                    ReturnItem.order_item_id == order_item_id,
                    ReturnItem.return_request.has(
                        Return.status.in_(
                            ["requested", "approved", "picked_up", "received", "completed"]
                        )
                    ),
                )
            )
            .scalar()
        )
        return int(total or 0)

    def set_status(self, ret: Return, status: str) -> None:
        ret.status = status

    def set_review(
        self,
        ret: Return,
        reviewer_id: str,
        when: datetime,
        note: Optional[str] = None,
    ) -> None:
        ret.reviewed_by = reviewer_id
        ret.reviewed_at = when
        if note:
            ret.admin_note = note

    def set_admin_note(self, ret: Return, note: Optional[str]) -> None:
        if note:
            ret.admin_note = note

    def set_pickup(self, ret: Return, when: datetime) -> None:
        ret.pickup_at = when

    def set_received(self, ret: Return, when: datetime) -> None:
        ret.received_at = when

    def set_completed(self, ret: Return, when: datetime) -> None:
        ret.completed_at = when
