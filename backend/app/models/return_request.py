"""Returns domain: return requests and their line items (foundation for RMA flow)."""
import json
import uuid
from sqlalchemy import (
    Column, String, Integer, ForeignKey, DateTime, Text, CheckConstraint,
)
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.models.base import Base


class ReturnRequest(Base):
    __tablename__ = "returns"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    order_id = Column(String, ForeignKey("orders.id"), nullable=False, index=True)
    user_id = Column(String, ForeignKey("users.id"), nullable=False, index=True)
    status = Column(String(20), nullable=False, default="requested")
    reason = Column(Text, nullable=False)
    description = Column(Text, nullable=True)
    # JSON array of local `/uploads/...` URLs or external image URLs.
    images_json = Column(Text, nullable=True)
    admin_note = Column(Text, nullable=True)
    reviewed_by = Column(String, ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    pickup_at = Column(DateTime(timezone=True), nullable=True)
    received_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    items = relationship("ReturnItem", back_populates="return_request", cascade="all, delete-orphan")
    order = relationship("Order")
    reviewer = relationship("User", foreign_keys=[reviewed_by])

    @property
    def images(self) -> list[str]:
        if not self.images_json:
            return []
        try:
            value = json.loads(self.images_json)
        except (TypeError, ValueError):
            return []
        return [str(v) for v in value] if isinstance(value, list) else []

    @images.setter
    def images(self, value) -> None:
        self.images_json = json.dumps(list(value or []))

    __table_args__ = (
        CheckConstraint(
            "status IN ('requested', 'approved', 'rejected', 'picked_up', "
            "'received', 'completed', 'cancelled')",
            name="ck_return_status",
        ),
    )


# Backward compatibility
Return = ReturnRequest


class ReturnItem(Base):
    __tablename__ = "return_items"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    return_id = Column(String, ForeignKey("returns.id"), nullable=False, index=True)
    order_item_id = Column(String, ForeignKey("order_items.id"), nullable=False, index=True)
    quantity = Column(Integer, nullable=False)
    reason = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    return_request = relationship("ReturnRequest", back_populates="items")

    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_return_item_qty_positive"),
    )
