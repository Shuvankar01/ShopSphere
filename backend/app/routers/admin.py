from __future__ import annotations
from datetime import date
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.models.user import User
from app.schemas.admin import AdminStatsResponse
from app.schemas.analytics import AnalyticsResponse
from app.schemas.seller_application import (
    SellerApplicationReview,
    SellerApplicationResponse,
    PaginatedSellerApplications,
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
from app.schemas.order import OrderResponse, OrderStatusUpdate
from app.schemas.product import PaginatedProducts, ProductResponse, ReviewModerationUpdate, ReviewResponse
from app.schemas.coupon import CouponCreate, CouponResponse
from app.schemas.refund import RefundResponse
from app.schemas.return_request import ReturnActionRequest, ReturnResponse
from app.services.admin_service import AdminService
from app.services.analytics_service import AnalyticsService
from app.services.return_service import ReturnService
from app.services.refund_service import RefundService
from app.services.product_service import ProductService
from app.services.coupon_service import CouponService
from app.services.order_service import OrderService
from app.repositories.user_repo import UserRepository
from app.repositories.analytics_repo import AnalyticsRepository
from app.repositories.product_repo import ProductRepository
from app.repositories.order_repo import OrderRepository
from app.repositories.return_repo import ReturnRepository
from app.repositories.payment_repo import PaymentRepository
from app.repositories.inventory_repo import InventoryRepository
from app.repositories.cart_repo import CartRepository
from app.repositories.coupon_repo import CouponRepository
from app.repositories.address_repo import AddressRepository
from app.database.session import get_db
from app.dependencies.auth import get_current_active_user
from app.dependencies.roles import require_admin
from app.repositories.audit_repo import AuditLogRepository
from app.repositories.notification_repo import NotificationRepository
from app.services.audit_service import AuditService

router = APIRouter(prefix="/admin", tags=["admin"])

def get_admin_service(db: Session = Depends(get_db)) -> AdminService:
    return AdminService(
        user_repo=UserRepository(db),
        product_repo=ProductRepository(db),
        order_repo=OrderRepository(db)
    )


def get_analytics_service(db: Session = Depends(get_db)) -> AnalyticsService:
    return AnalyticsService(AnalyticsRepository(db))


def get_coupon_service(db: Session = Depends(get_db)) -> CouponService:
    return CouponService(
        CouponRepository(db),
        audit_service=AuditService(AuditLogRepository(db)),
    )


def get_order_service(db: Session = Depends(get_db)) -> OrderService:
    return OrderService(
        OrderRepository(db),
        CartRepository(db),
        InventoryRepository(db),
        CouponRepository(db),
        PaymentRepository(db),
        AddressRepository(db),
        NotificationRepository(db),
        AuditService(AuditLogRepository(db)),
    )


def get_return_service(db: Session = Depends(get_db)) -> ReturnService:
    return ReturnService(
        return_repo=ReturnRepository(db),
        order_repo=OrderRepository(db),
        payment_repo=PaymentRepository(db),
        refund_service=RefundService(OrderRepository(db), PaymentRepository(db)),
        notification_repo=NotificationRepository(db),
        audit_service=AuditService(AuditLogRepository(db)),
        inventory_repo=InventoryRepository(db),
    )


def get_refund_service(db: Session = Depends(get_db)) -> RefundService:
    return RefundService(OrderRepository(db), PaymentRepository(db))


def get_audit_service(db: Session = Depends(get_db)) -> AuditService:
    return AuditService(AuditLogRepository(db))


def get_moderation_service(db: Session = Depends(get_db)) -> ProductService:
    return ProductService(
        ProductRepository(db),
        InventoryRepository(db),
        order_repo=OrderRepository(db),
        user_repo=UserRepository(db),
        notification_repo=NotificationRepository(db),
        audit_service=AuditService(AuditLogRepository(db)),
    )


@router.get("/dashboard", response_model=AdminStatsResponse, dependencies=[Depends(require_admin)])
def get_dashboard(
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service)
):
    return admin_service.get_dashboard_stats(current_user)


@router.get("/stats", response_model=AdminStatsResponse, dependencies=[Depends(require_admin)])
def get_stats(
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service)
):
    """Alias of `/dashboard` — the frontend admin panel reads `/admin/stats`."""
    return admin_service.get_dashboard_stats(current_user)


@router.get("/analytics", response_model=AnalyticsResponse, dependencies=[Depends(require_admin)])
def get_analytics(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    granularity: Literal["day", "week", "month"] = "day",
    current_user: User = Depends(get_current_active_user),
    svc: AnalyticsService = Depends(get_analytics_service),
):
    """Database-driven executive dashboard metrics.

    Omitting both dates defaults to the last 30 days. Every aggregate is
    computed from persisted orders, users, products, inventory, returns and
    refunds for the requested window.
    """
    return svc.get_analytics(
        current_user,
        start_date=start_date,
        end_date=end_date,
        granularity=granularity,
    )


@router.get("/analytics/seller", response_model=dict, dependencies=[Depends(require_admin)])
def get_seller_analytics(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_active_user),
    svc: AnalyticsService = Depends(get_analytics_service),
):
    """Seller-scoped analytics: only this seller's products/orders."""
    return svc.get_seller_analytics(
        current_user,
        start_date=start_date,
        end_date=end_date,
    )

@router.get("/users", response_model=PaginatedUsers, dependencies=[Depends(require_admin)])
def get_users(
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service),
    q: Optional[str] = None,
    role: Optional[str] = None,
    status: Optional[str] = None,
    page: int = 1,
    limit: int = 24,
):
    """List users with search and role/status filters."""
    return admin_service.list_users_filtered(
        current_user,
        UserFilter(q=q, role=role, status=status, page=page, limit=limit),
    )


@router.get("/users/{user_id}", response_model=UserDetail, dependencies=[Depends(require_admin)])
def get_user_detail(
    user_id: str,
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service),
):
    """Full user profile: orders, products, activity, application status."""
    return admin_service.get_user_detail(current_user, user_id)


@router.put("/users/{user_id}/status", response_model=UserResponse, dependencies=[Depends(require_admin)])
def change_user_status(
    user_id: str,
    status_in: UserStatusChange,
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service),
):
    """Suspend / reactivate / deactivate an account with a required reason."""
    return admin_service.change_user_status(current_user, user_id, status_in)


@router.put("/users/{user_id}/role", response_model=UserResponse, dependencies=[Depends(require_admin)])
def change_user_role(
    user_id: str,
    role_in: UserRoleChange,
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service),
):
    """Change a user's role (admin-only, no self-change, no last-admin demotion,
    no direct customer→seller promotion)."""
    return admin_service.change_user_role(current_user, user_id, role_in)

@router.get("/orders", response_model=dict, dependencies=[Depends(require_admin)])
def get_orders(
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service),
    q: Optional[str] = None,
    order_status: Optional[str] = None,
    payment_status: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    page: int = 1,
    limit: int = 24,
):
    """List all orders across all sellers with search and filters."""
    return admin_service.get_all_orders(
        current_user,
        q=q,
        order_status=order_status,
        payment_status=payment_status,
        from_date=from_date,
        to_date=to_date,
        page=page,
        limit=limit,
    )


@router.get("/orders/{order_id}", response_model=OrderResponse, dependencies=[Depends(require_admin)])
def get_order_detail(
    order_id: str,
    current_user: User = Depends(get_current_active_user),
    svc: OrderService = Depends(get_order_service),
):
    """Full order inspection: items, snapshots, delivery, cancellation and
    tracking history (admin scope)."""
    return svc.get_order(order_id, current_user)

@router.get("/products", response_model=PaginatedProducts, dependencies=[Depends(require_admin)])
def get_products(
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service),
    q: Optional[str] = None,
    page: int = Query(1, ge=1, description="1-based page number"),
    page_size: int = Query(24, ge=1, le=100, description="Page size (1-100)"),
):
    """Catalog-wide product listing for admins with server-side pagination.

    Admins can view and enable/disable listings; editing product content is
    done by the seller. Search (`q`) is applied server-side.
    """
    return admin_service.get_all_products(
        current_user, q=q, page=page, page_size=page_size
    )


@router.put("/users/{user_id}/toggle", response_model=UserResponse, dependencies=[Depends(require_admin)])
def toggle_user(
    user_id: str,
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service)
):
    """Activate / deactivate a user (legacy toggle endpoint)."""
    return admin_service.toggle_user_status(user_id, current_user)


@router.get("/seller-applications", response_model=PaginatedSellerApplications, dependencies=[Depends(require_admin)])
def list_seller_applications(
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service),
    status: Optional[str] = None,
    page: int = 1,
    limit: int = 24,
):
    """Admin review queue for seller applications."""
    skip = (page - 1) * limit
    return admin_service.list_seller_applications(current_user, status=status, skip=skip, limit=limit)


@router.get("/seller-applications/{app_id}", response_model=SellerApplicationResponse, dependencies=[Depends(require_admin)])
def get_seller_application_detail(
    app_id: str,
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service),
):
    """Admin detail view for a seller application."""
    return admin_service.get_seller_application(current_user, app_id)


@router.get("/seller-applications/{app_id}/document", dependencies=[Depends(require_admin)])
def get_seller_application_document(
    app_id: str,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Admin retrieval of private KYC verification document."""
    from fastapi.responses import FileResponse
    from app.services.seller_application_service import SellerApplicationService
    path, media_type = SellerApplicationService(UserRepository(db)).get_document_path(app_id, current_user)
    return FileResponse(
        path=path,
        media_type=media_type,
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("/seller-applications/{app_id}/review", response_model=SellerApplicationResponse, dependencies=[Depends(require_admin)])
def review_seller_application(
    app_id: str,
    review_in: SellerApplicationReview,
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service),
):
    """Approve or reject a seller application. Approval activates the seller role."""
    return admin_service.review_seller_application(
        current_user, app_id, review_in.action, review_in.admin_reason
    )


@router.get("/sellers", response_model=List[UserDetail], dependencies=[Depends(require_admin)])
def list_sellers_directory(
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service),
    q: Optional[str] = None,
    status: Optional[str] = None,
):
    """Seller directory: sellers with store details and metrics."""
    return admin_service.list_sellers_directory(current_user, q=q, status=status)


@router.put("/products/{product_id}/toggle", response_model=ProductResponse, dependencies=[Depends(require_admin)])
def toggle_product(
    product_id: str,
    current_user: User = Depends(get_current_active_user),
    admin_service: AdminService = Depends(get_admin_service)
):
    """Activate / deactivate a product (soft delete)."""
    return admin_service.toggle_product_status(product_id, current_user)


@router.put("/orders/{order_id}/status", response_model=OrderResponse, dependencies=[Depends(require_admin)])
def update_order_status(
    order_id: str,
    status_update: OrderStatusUpdate,
    current_user: User = Depends(get_current_active_user),
    svc: OrderService = Depends(get_order_service),
):
    """Move an order through the fulfillment lifecycle (same rules as
    `PUT /api/orders/{id}/status`, which is admin-only too)."""
    return svc.update_order_status(order_id, status_update, current_user)


# ---------------------------------------------------------------------------
# Coupons (admin lifecycle — mirrors /api/coupons, which is admin-gated too)
# ---------------------------------------------------------------------------

@router.get("/coupons", response_model=List[CouponResponse], dependencies=[Depends(require_admin)])
def list_coupons(
    current_user: User = Depends(get_current_active_user),
    svc: CouponService = Depends(get_coupon_service),
):
    return svc.list_coupons(current_user)


@router.post("/coupons", response_model=CouponResponse, status_code=201, dependencies=[Depends(require_admin)])
def create_coupon(
    data: CouponCreate,
    current_user: User = Depends(get_current_active_user),
    svc: CouponService = Depends(get_coupon_service),
):
    return svc.create_coupon(data, current_user)


# ---------------------------------------------------------------------------
# Returns (admin moderation — controlled states, separate from payment state)
# ---------------------------------------------------------------------------

@router.get("/returns", response_model=List[ReturnResponse], dependencies=[Depends(require_admin)])
def list_returns(
    order_id: Optional[str] = None,
    current_user: User = Depends(get_current_active_user),
    svc: ReturnService = Depends(get_return_service),
):
    return svc.list_all(current_user, order_id=order_id)


@router.get("/returns/{return_id}", response_model=ReturnResponse, dependencies=[Depends(require_admin)])
def get_return(
    return_id: str,
    current_user: User = Depends(get_current_active_user),
    svc: ReturnService = Depends(get_return_service),
):
    return svc.get_return(return_id, current_user)


@router.post("/returns/{return_id}/approve", response_model=ReturnResponse, dependencies=[Depends(require_admin)])
def approve_return(
    return_id: str,
    payload: Optional[ReturnActionRequest] = None,
    current_user: User = Depends(get_current_active_user),
    svc: ReturnService = Depends(get_return_service),
):
    return svc.approve(return_id, current_user, reason=payload.reason if payload else None)


@router.post("/returns/{return_id}/reject", response_model=ReturnResponse, dependencies=[Depends(require_admin)])
def reject_return(
    return_id: str,
    payload: Optional[ReturnActionRequest] = None,
    current_user: User = Depends(get_current_active_user),
    svc: ReturnService = Depends(get_return_service),
):
    return svc.reject(return_id, current_user, reason=payload.reason if payload else None)


@router.post("/returns/{return_id}/pickup", response_model=ReturnResponse, dependencies=[Depends(require_admin)])
def pickup_return(
    return_id: str,
    payload: Optional[ReturnActionRequest] = None,
    current_user: User = Depends(get_current_active_user),
    svc: ReturnService = Depends(get_return_service),
):
    """Mark an approved return as picked up (mock reverse logistics)."""
    return svc.mark_picked_up(return_id, current_user, reason=payload.reason if payload else None)


@router.post("/returns/{return_id}/receive", response_model=ReturnResponse, dependencies=[Depends(require_admin)])
def receive_return(
    return_id: str,
    current_user: User = Depends(get_current_active_user),
    svc: ReturnService = Depends(get_return_service),
):
    return svc.mark_received(return_id, current_user)


@router.post("/returns/{return_id}/complete", response_model=ReturnResponse, dependencies=[Depends(require_admin)])
def complete_return(
    return_id: str,
    current_user: User = Depends(get_current_active_user),
    svc: ReturnService = Depends(get_return_service),
):
    return svc.complete(return_id, current_user)


@router.post("/returns/{return_id}/refund", dependencies=[Depends(require_admin)])
def initiate_return_refund(
    return_id: str,
    current_user: User = Depends(get_current_active_user),
    svc: ReturnService = Depends(get_return_service),
):
    """Initiate the DEMO refund for a completed return (idempotent)."""
    return svc.initiate_refund(return_id, current_user)


@router.get("/refunds", response_model=List[RefundResponse], dependencies=[Depends(require_admin)])
def list_admin_refunds(
    order_id: Optional[str] = None,
    current_user: User = Depends(get_current_active_user),
    svc: RefundService = Depends(get_refund_service),
):
    """List all DEMO refunds with idempotency keys (audit trail)."""
    return svc.list_refunds(current_user, order_id=order_id)


# ---------------------------------------------------------------------------
# Review moderation (approved reviews drive the published rating)
# ---------------------------------------------------------------------------

@router.get("/reviews", response_model=List[ReviewResponse], dependencies=[Depends(require_admin)])
def list_reviews_for_moderation(
    status: Optional[str] = None,
    current_user: User = Depends(get_current_active_user),
    svc: ProductService = Depends(get_moderation_service),
):
    if status not in (None, "pending", "approved", "rejected"):
        from fastapi import HTTPException
        raise HTTPException(422, "status must be pending / approved / rejected")
    return svc.list_reviews_for_moderation(current_user, status)


@router.post("/reviews/{review_id}/moderate", response_model=ReviewResponse, dependencies=[Depends(require_admin)])
def moderate_review(
    review_id: str,
    payload: ReviewModerationUpdate,
    current_user: User = Depends(get_current_active_user),
    svc: ProductService = Depends(get_moderation_service),
):
    """approve / reject a review; approved reviews affect the product rating."""
    return svc.moderate_review(review_id, payload.action, current_user, reason=payload.reason)