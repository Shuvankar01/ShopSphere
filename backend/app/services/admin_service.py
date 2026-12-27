from typing import List, Optional, Tuple

from app.core.exceptions import ForbiddenException, NotFoundException
from app.dependencies.roles import collect_role_names
from app.models.order import Order
from app.models.product import Product, SellerApplication
from app.models.user import User
from app.repositories.order_repo import OrderRepository
from app.repositories.product_repo import ProductRepository
from app.repositories.user_repo import UserRepository
from app.schemas.admin import AdminStatsResponse
from app.schemas.order import OrderResponse
from app.schemas.seller_application import (
    PaginatedSellerApplications,
    SellerApplicationListItem,
    SellerApplicationResponse,
)
from app.schemas.user import (
    PaginatedUsers,
    UserDetail,
    UserFilter,
    UserListItem,
    UserResponse,
    UserRoleChange,
    UserStatusChange,
)
from app.schemas.product import PaginatedProducts, ProductResponse


class AdminService:
    def __init__(
        self,
        user_repo: UserRepository,
        product_repo: ProductRepository,
        order_repo: OrderRepository,
    ):
        self.user_repo = user_repo
        self.product_repo = product_repo
        self.order_repo = order_repo

    def _check_admin(self, current_user: User):
        if "admin" not in collect_role_names(current_user):
            raise ForbiddenException("Admin access required")

    def _check_not_self(self, current_user: User, target_user: User):
        if current_user.id == target_user.id:
            raise ForbiddenException("Cannot act on your own account")

    def _check_last_admin(self, target_user: User):
        """Prevent demotion/deactivation of the last active admin."""
        if target_user.role == "admin" and target_user.status == "active":
            if self.user_repo.count_active_admins() <= 1:
                raise ForbiddenException(
                    "Cannot deactivate or demote the last active administrator"
                )

    # ------------------------------------------------------------------
    # Dashboard / stats
    # ------------------------------------------------------------------

    def get_dashboard_stats(self, current_user: User) -> AdminStatsResponse:
        self._check_admin(current_user)

        return AdminStatsResponse(
            total_users=self.user_repo.get_total_count(),
            total_orders=self.order_repo.get_total_count(),
            total_products=self.product_repo.get_total_count(),
            revenue=self.order_repo.get_total_revenue(),
            recent_orders=[OrderResponse.model_validate(o) for o in self.order_repo.get_recent_orders()],
        )

    def get_all_users(self, current_user: User) -> List[UserResponse]:
        self._check_admin(current_user)
        from app.schemas.user import UserResponse
        return [UserResponse.model_validate(u) for u in self.user_repo.get_all()]

    def get_all_orders(self, current_user: User, q: Optional[str] = None,
                       order_status: Optional[str] = None,
                       payment_status: Optional[str] = None,
                       from_date: Optional[str] = None,
                       to_date: Optional[str] = None,
                       page: int = 1, limit: int = 24) -> dict:
        self._check_admin(current_user)
        skip = (page - 1) * limit
        orders, total = self.order_repo.get_all_orders_filtered(
            q=q, order_status=order_status, payment_status=payment_status,
            from_date=from_date, to_date=to_date, skip=skip, limit=limit,
        )
        return {
            "items": [OrderResponse.model_validate(o) for o in orders],
            "total": total,
            "page": page,
            "limit": limit,
        }

    def get_all_products(
        self,
        current_user: User,
        q: Optional[str] = None,
        page: int = 1,
        page_size: int = 24,
    ) -> PaginatedProducts:
        self._check_admin(current_user)
        # Clamp page to >= 1.
        if page < 1:
            page = 1
        # Clamp page_size to [1, 100].
        if page_size < 1:
            page_size = 1
        elif page_size > 100:
            page_size = 100
        skip = (page - 1) * page_size
        products, total = self.product_repo.list_products(
            q=q, skip=skip, limit=page_size, include_inactive=True
        )
        total_pages = (total + page_size - 1) // page_size if total > 0 else 0
        return PaginatedProducts(
            items=[ProductResponse.model_validate(p) for p in products],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    # ------------------------------------------------------------------
    # User governance
    # ------------------------------------------------------------------

    def list_users_filtered(
        self,
        current_user: User,
        filter_in: UserFilter,
    ) -> PaginatedUsers:
        self._check_admin(current_user)
        skip = (filter_in.page - 1) * filter_in.limit
        users, total = self.user_repo.list_users(
            q=filter_in.q,
            role=filter_in.role,
            status=filter_in.status,
            skip=skip,
            limit=filter_in.limit,
        )
        items = [UserListItem.model_validate(u) for u in users]
        return PaginatedUsers(items=items, total=total, page=filter_in.page, limit=filter_in.limit)

    def get_user_detail(
        self,
        current_user: User,
        user_id: str,
    ) -> UserDetail:
        self._check_admin(current_user)
        user = self.user_repo.get_user_detail(user_id)
        if not user:
            raise NotFoundException("User not found")
        orders = self.user_repo.get_user_orders(user_id)
        products = self.user_repo.get_user_products(user_id)
        product_count = self.user_repo.get_user_product_count(user_id)
        active_listing_count = self.user_repo.get_user_active_product_count(user_id)
        app_status = None
        store_name = None
        app = self.user_repo.get_seller_application(user_id)
        if app:
            app_status = app.status
            store_name = app.store_name
        return UserDetail(
            **UserResponse.model_validate(user).model_dump(),
            order_count=len(orders),
            product_count=product_count,
            active_listing_count=active_listing_count,
            application_status=app_status,
            store_name=store_name,
        )

    def change_user_status(
        self,
        current_user: User,
        user_id: str,
        status_in: UserStatusChange,
    ) -> UserResponse:
        self._check_admin(current_user)
        target = self.user_repo.get_by_id(user_id)
        if not target:
            raise NotFoundException("User not found")
        self._check_not_self(current_user, target)
        self._check_last_admin(target)

        from app.schemas.user import UserResponse
        updated = self.user_repo.set_user_status(
            target, status_in.status, status_in.reason, current_user.id,
            suspended_until=status_in.suspended_until,
        )
        # Notify the affected user.
        from app.repositories.notification_repo import NotificationRepository
        from app.services.notification_service import NotificationService
        notif_repo = NotificationRepository(self.user_repo.db)
        notif_svc = NotificationService(notif_repo)
        notif_repo.create(
            user_id=target.id,
            title=f"Account {status_in.status}",
            body=f"Your account has been {status_in.status}. Reason: {status_in.reason}"
            + (f" It expires at {status_in.suspended_until.isoformat()}." if status_in.suspended_until else ""),
            type_="account_status",
        )
        notif_repo.db.commit()
        return UserResponse.model_validate(updated)

    def change_user_role(
        self,
        current_user: User,
        user_id: str,
        role_in: UserRoleChange,
    ) -> UserResponse:
        self._check_admin(current_user)
        target = self.user_repo.get_by_id(user_id)
        if not target:
            raise NotFoundException("User not found")
        self._check_not_self(current_user, target)
        # Prevent direct customer->seller promotion; must use the application flow.
        if target.role == "customer" and role_in.role == "seller":
            raise ForbiddenException(
                "Customers cannot be promoted directly to seller — they must submit a seller application"
            )
        # Prevent demotion of last active admin.
        if target.role == "admin" and role_in.role != "admin":
            self._check_last_admin(target)
        previous_role = target.role
        from app.schemas.user import UserResponse
        updated = self.user_repo.set_user_role(target, role_in.role)
        # Record audit log.
        from app.repositories.audit_repo import AuditLogRepository
        from app.services.audit_service import AuditService
        audit_repo = AuditLogRepository(self.user_repo.db)
        audit_svc = AuditService(audit_repo)
        audit_svc.create(
            actor=current_user,
            action="user.role_change",
            entity="user",
            entity_id=target.id,
            details=f"Role changed from '{previous_role}' to '{role_in.role}'. Reason: {role_in.reason}",
        )
        # Notify the affected user.
        from app.repositories.notification_repo import NotificationRepository
        from app.services.notification_service import NotificationService
        notif_repo = NotificationRepository(self.user_repo.db)
        notif_svc = NotificationService(notif_repo)
        notif_repo.create(
            user_id=target.id,
            title="Account role changed",
            body=f"Your account role has been changed from '{previous_role}' to '{role_in.role}'. Reason: {role_in.reason}",
            type_="role_change",
        )
        notif_repo.db.commit()
        return UserResponse.model_validate(updated)

    def toggle_user_status(self, user_id: str, current_user: User) -> UserResponse:
        """Activate / deactivate a user. Deactivating keeps the row so orders,
        reviews and audit history stay intact."""
        self._check_admin(current_user)
        user = self.user_repo.get_by_id(user_id)
        if not user:
            raise NotFoundException("User not found")
        self._check_not_self(current_user, user)
        self._check_last_admin(user)
        new_status = "deactivated" if user.status == "active" else "active"
        updated = self.user_repo.set_user_status(
            user, new_status, "Toggled by admin", current_user.id
        )
        from app.schemas.user import UserResponse
        return UserResponse.model_validate(updated)

    # ------------------------------------------------------------------
    # Seller directory
    # ------------------------------------------------------------------

    def list_sellers_directory(
        self,
        current_user: User,
        q: Optional[str] = None,
        status: Optional[str] = None,
    ) -> List[UserDetail]:
        self._check_admin(current_user)
        from app.schemas.user import UserResponse
        users, _ = self.user_repo.list_users(q=q, role="seller", status=status, skip=0, limit=1000)
        details: List[UserDetail] = []
        for u in users:
            orders = self.user_repo.get_user_orders(u.id)
            product_count = self.user_repo.get_user_product_count(u.id)
            active_count = self.user_repo.get_user_active_product_count(u.id)
            app_status = None
            store_name = None
            app = self.user_repo.get_seller_application(u.id)
            if app:
                app_status = app.status
                store_name = app.store_name
            details.append(UserDetail(
                **UserResponse.model_validate(u).model_dump(),
                order_count=len(orders),
                product_count=product_count,
                active_listing_count=active_count,
                application_status=app_status,
                store_name=store_name,
            ))
        return details

    # ------------------------------------------------------------------
    # Seller applications (admin review)
    # ------------------------------------------------------------------

    def list_seller_applications(
        self,
        current_user: User,
        status: Optional[str] = None,
        skip: int = 0,
        limit: int = 24,
    ) -> PaginatedSellerApplications:
        self._check_admin(current_user)
        apps, total = self.user_repo.list_seller_applications(
            status=status, skip=skip, limit=limit
        )
        from app.services.seller_application_service import build_application_list_item
        items = [build_application_list_item(a) for a in apps]
        return PaginatedSellerApplications(
            items=items, total=total, page=skip // limit + 1, limit=limit
        )

    def get_seller_application(
        self,
        current_user: User,
        app_id: str,
    ) -> SellerApplicationResponse:
        self._check_admin(current_user)
        app = self.user_repo.get_seller_application_by_id(app_id)
        if not app:
            raise NotFoundException("Seller application not found")
        from app.services.seller_application_service import build_application_response
        return build_application_response(app, current_user)

    def review_seller_application(
        self,
        current_user: User,
        app_id: str,
        action: str,
        admin_reason: Optional[str],
    ) -> SellerApplicationResponse:
        self._check_admin(current_user)
        app = self.user_repo.get_seller_application_by_id(app_id)
        if not app:
            raise NotFoundException("Seller application not found")
        if app.status != "pending":
            raise ForbiddenException("This application has already been reviewed")

        new_status = "approved" if action == "approve" else "rejected"
        updated = self.user_repo.update_seller_application(
            app, new_status, admin_reason, current_user.id
        )

        if action == "approve":
            # Activate seller role only after approval.
            user = self.user_repo.get_by_id(app.user_id)
            if user:
                self.user_repo.set_user_role(user, "seller")
                # Ensure account is active.
                if user.status != "active":
                    self.user_repo.set_user_status(user, "active", None, current_user.id)

        # Record audit log (never log PAN, GSTIN, or document contents).
        from app.repositories.audit_repo import AuditLogRepository
        from app.services.audit_service import AuditService
        audit_repo = AuditLogRepository(self.user_repo.db)
        AuditService(audit_repo).create(
            actor=current_user,
            action=f"seller_application.{new_status}",
            entity="seller_application",
            entity_id=app.id,
            details=f"Seller application for '{app.store_name}' {new_status}."
            + (f" Reason: {admin_reason}" if admin_reason else ""),
        )

        # Notify the applicant.
        from app.repositories.notification_repo import NotificationRepository
        notif_repo = NotificationRepository(self.user_repo.db)
        notif_repo.create(
            user_id=app.user_id,
            title=f"Seller application {new_status}",
            body=f"Your seller application for '{app.store_name}' has been {new_status}."
            + (f" Reason: {admin_reason}" if admin_reason else ""),
            type_="seller_application",
        )
        notif_repo.db.commit()

        from app.services.seller_application_service import build_application_response
        return build_application_response(updated, current_user)

    # ------------------------------------------------------------------
    # Products
    # ------------------------------------------------------------------

    def toggle_product_status(self, product_id: str, current_user: User) -> ProductResponse:
        """Activate / deactivate a product (soft delete — the row survives)."""
        self._check_admin(current_user)
        product = self.product_repo.get_product(product_id)
        if not product:
            raise NotFoundException("Product not found")
        from app.schemas.product import ProductUpdate
        updated = self.product_repo.update_product(
            product, ProductUpdate(is_active=not product.is_active)
        )
        return ProductResponse.model_validate(updated)
