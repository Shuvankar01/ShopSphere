import uuid
from sqlalchemy import Column, String, Boolean, DateTime, CheckConstraint, ForeignKey, Text
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.models.base import Base


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    full_name = Column(String(100), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    phone = Column(String(30), nullable=True)
    hashed_password = Column(String(128), nullable=False)
    role = Column(String(20), default="customer") # "customer", "seller", "admin"
    is_active = Column(Boolean, default=True)
    # Account governance: status is the authoritative account state.
    # is_active stays synchronized (status == "active" <=> is_active == True).
    # suspended / deactivated accounts are blocked from all authenticated actions.
    status = Column(String(20), default="active", nullable=False)  # active / suspended / deactivated
    status_reason = Column(Text, nullable=True)
    status_changed_at = Column(DateTime(timezone=True), nullable=True)
    status_changed_by = Column(String, ForeignKey("users.id"), nullable=True)
    # Temporary suspension expiry. When set and status == "suspended", the
    # suspension automatically lapses at this time and the account may log in
    # again. NULL means no automatic expiry (permanent suspension).
    suspended_until = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    addresses = relationship("Address", back_populates="user", cascade="all, delete-orphan")
    user_roles = relationship("UserRole", back_populates="user", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")


    __table_args__ = (
        CheckConstraint(
            "role IN ('customer', 'seller', 'admin')",
            name="ck_users_role_valid",
        ),
        CheckConstraint(
            "status IN ('active', 'suspended', 'deactivated')",
            name="ck_users_status_valid",
        ),
    )
