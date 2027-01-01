from datetime import datetime
from typing import Optional

from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.order import Order
from app.models.product import Product, SellerApplication
from app.models.role import Role, UserRole
from app.models.user import User
from app.schemas.user import UserCreate, UserUpdate


ROLE_DESCRIPTIONS = {
    "customer": "Shop and place orders",
    "seller": "Manage own products and inventory",
    "admin": "Full administrative access",
}


class UserRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_email(self, email: str) -> User | None:
        normalized = (email or "").strip().lower()
        return self.db.query(User).filter(func.lower(User.email) == normalized).first()

    def get_by_id(self, id: str) -> User | None:
        return self.db.query(User).filter(User.id == id).first()

    def get_all(self) -> list[User]:
        return self.db.query(User).all()

    def get_total_count(self) -> int:
        return self.db.query(User).count()

    # ------------------------------------------------------------------
    # Filtered admin user listing
    # ------------------------------------------------------------------

    def list_users(
        self,
        q: Optional[str] = None,
        role: Optional[str] = None,
        status: Optional[str] = None,
        skip: int = 0,
        limit: int = 24,
    ) -> tuple[list[User], int]:
        query = self.db.query(User)
        if q:
            like = f"%{q}%"
            query = query.filter(
                or_(
                    User.full_name.ilike(like),
                    User.email.ilike(like),
                )
            )
        if role:
            query = query.filter(User.role == role)
        if status:
            query = query.filter(User.status == status)
        total = query.count()
        users = query.order_by(User.created_at.desc()).offset(skip).limit(limit).all()
        return users, total

    def count_by_role(self) -> dict[str, int]:
        rows = (
            self.db.query(User.role, func.count(User.id))
            .group_by(User.role)
            .all()
        )
        return {role or "customer": count for role, count in rows}

    def count_active_admins(self) -> int:
        return (
            self.db.query(User)
            .filter(User.role == "admin", User.status == "active", User.is_active == True)  # noqa: E712
            .count()
        )

    # ------------------------------------------------------------------
    # User detail with related activity
    # ------------------------------------------------------------------

    def get_user_detail(self, user_id: str) -> User | None:
        return self.db.query(User).filter(User.id == user_id).first()

    def get_user_orders(self, user_id: str) -> list[Order]:
        return (
            self.db.query(Order)
            .filter(Order.user_id == user_id)
            .order_by(Order.created_at.desc())
            .all()
        )

    def get_user_products(self, user_id: str) -> list[Product]:
        return (
            self.db.query(Product)
            .filter(Product.seller_id == user_id)
            .order_by(Product.created_at.desc())
            .all()
        )

    def get_user_product_count(self, user_id: str) -> int:
        return (
            self.db.query(Product)
            .filter(Product.seller_id == user_id)
            .count()
        )

    def get_user_active_product_count(self, user_id: str) -> int:
        return (
            self.db.query(Product)
            .filter(Product.seller_id == user_id, Product.is_active == True)  # noqa: E712
            .count()
        )

    # ------------------------------------------------------------------
    # Seller applications
    # ------------------------------------------------------------------

    def get_seller_application(self, user_id: str) -> SellerApplication | None:
        return (
            self.db.query(SellerApplication)
            .filter(SellerApplication.user_id == user_id)
            .order_by(SellerApplication.created_at.desc())
            .first()
        )

    def get_seller_application_by_id(self, app_id: str) -> SellerApplication | None:
        return (
            self.db.query(SellerApplication)
            .filter(SellerApplication.id == app_id)
            .first()
        )

    def create_seller_application(
        self,
        user_id: str,
        store_name: str,
        business_name: Optional[str],
        contact_email: str,
        contact_phone: Optional[str],
        address: Optional[str],
        tax_identifier: Optional[str] = None,
        document_url: Optional[str] = None,
    ) -> SellerApplication:
        app = SellerApplication(
            user_id=user_id,
            store_name=store_name,
            business_name=business_name,
            contact_email=contact_email,
            contact_phone=contact_phone,
            address=address,
            tax_identifier=tax_identifier,
            document_url=document_url,
            status="pending",
        )
        self.db.add(app)
        self.db.commit()
        self.db.refresh(app)
        return app

    def list_seller_applications(
        self,
        status: Optional[str] = None,
        skip: int = 0,
        limit: int = 24,
    ) -> tuple[list[SellerApplication], int]:
        query = self.db.query(SellerApplication)
        if status:
            query = query.filter(SellerApplication.status == status)
        total = query.count()
        apps = (
            query.order_by(SellerApplication.created_at.desc())
            .offset(skip)
            .limit(limit)
            .all()
        )
        return apps, total

    def update_seller_application(
        self,
        app: SellerApplication,
        status: str,
        admin_reason: Optional[str],
        reviewed_by: str | None,
    ) -> SellerApplication:
        from datetime import datetime

        app.status = status
        app.admin_reason = admin_reason
        app.reviewed_by = reviewed_by
        app.reviewed_at = datetime.now()
        self.db.commit()
        self.db.refresh(app)
        return app

    # ------------------------------------------------------------------
    # Role / status governance
    # ------------------------------------------------------------------

    def _get_or_create_role(self, role_name: str) -> Role:
        role = self.db.query(Role).filter(Role.name == role_name).first()
        if role is not None:
            return role
        role = Role(name=role_name, description=ROLE_DESCRIPTIONS.get(role_name))
        self.db.add(role)
        try:
            self.db.flush()
        except IntegrityError:
            # Another request created the same role concurrently.
            self.db.rollback()
            role = self.db.query(Role).filter(Role.name == role_name).first()
            if role is None:
                raise
        return role

    def create(self, user_in: UserCreate, *, force_role: str = "customer") -> User:
        # Public registration always creates active customer accounts.
        # Privileged roles can only be assigned through controlled internal workflows.
        role_name = force_role if force_role in ("customer", "seller", "admin") else "customer"
        role = self._get_or_create_role(role_name)

        hashed_password = get_password_hash(user_in.password)
        db_user = User(
            full_name=user_in.full_name.strip(),
            email=user_in.email.strip().lower(),
            hashed_password=hashed_password,
            role=role_name,
            status="active",
            is_active=True,
        )
        self.db.add(db_user)
        self.db.flush()
        self.db.add(UserRole(user_id=db_user.id, role_id=role.id))
        self.db.commit()
        self.db.refresh(db_user)
        return db_user

    def update(self, db_user: User, user_in: UserUpdate) -> User:
        update_data = user_in.model_dump(exclude_unset=True)
        # Strict allow-list prevents mass assignment of role/status/is_active.
        allowed_fields = {"full_name", "email", "phone"}
        for field, value in update_data.items():
            if field in allowed_fields:
                if field == "email" and isinstance(value, str):
                    value = value.strip().lower()
                setattr(db_user, field, value)
        self.db.commit()
        self.db.refresh(db_user)
        return db_user

    def set_user_status(
        self,
        user: User,
        status: str,
        reason: str,
        changed_by: str | None,
        suspended_until: Optional[datetime] = None,
    ) -> User:
        """Set account status and keep is_active synchronized."""
        user.status = status
        user.is_active = status == "active"
        user.status_reason = reason if status != "active" else None
        user.status_changed_at = self._now()
        user.status_changed_by = changed_by
        if status == "suspended":
            user.suspended_until = suspended_until
        else:
            # Reactivating or deactivating clears any suspension expiry.
            user.suspended_until = None
        self.db.commit()
        self.db.refresh(user)
        return user

    def set_user_role(
        self,
        user: User,
        role_name: str,
    ) -> User:
        """Change the user's primary role and sync the normalized user_roles row."""
        user.role = role_name
        role = self._get_or_create_role(role_name)
        existing = (
            self.db.query(UserRole)
            .filter(UserRole.user_id == user.id)
            .first()
        )
        if existing:
            existing.role_id = role.id
        else:
            self.db.add(UserRole(user_id=user.id, role_id=role.id))
        self.db.commit()
        self.db.refresh(user)
        return user

    @staticmethod
    def _now():
        from sqlalchemy.sql import func as _func
        return _func.now()
