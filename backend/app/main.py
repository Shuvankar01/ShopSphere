from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import BaseAPIException
from app.database.session import get_db

# Database
from app.middleware.error_handler import (
    api_exception_handler,
    general_exception_handler,
)
from app.middleware.logging_middleware import LoggingMiddleware
from app.middleware.security_headers import SecurityHeadersMiddleware

# Import ALL models so SQLAlchemy registers them with Base.metadata
from app.models import (  # noqa: F401
    Address,
    SellerPickupAddress,
    AuditLog,
    Banner,
    Brand,
    Cart,
    CartItem,
    CatalogRequest,
    Category,
    Coupon,
    CouponUsage,
    SellerApplication,
    Inventory,
    InventoryMovement,
    Notification,
    Order,
    OrderItem,
    OrderStatusHistory,
    Payment,
    PaymentTransaction,
    Product,
    ProductImage,
    ProductVariant,
    Refund,
    Return,
    ReturnItem,
    Review,
    ReviewImage,
    ReviewVote,
    ReviewReport,
    ProductQuestion,
    ProductAnswer,
    SupportTicket,
    TicketMessage,
    Role,
    User,
    UserRole,
    Wishlist,
    WishlistItem,
)

# Routers
from app.routers import (
    addresses,
    admin,
    admin_audit,
    auth,
    banners,
    cart,
    coupons,
    inventory,
    invoices,
    notifications,
    orders,
    payments,
    products,
    refunds,
    returns,
    seller,
    seller_application,
    shipping,
    users,
    wishlist,
    ai,
    recommendations,
    tickets,
)

_is_production = settings.ENVIRONMENT.lower() == "production"

app = FastAPI(
    title=settings.PROJECT_NAME,
    docs_url=None if _is_production else "/docs",
    redoc_url=None if _is_production else "/redoc",
    openapi_url=None if _is_production else f"{settings.API_V1_STR}/openapi.json",
)

# NOTE: Tables are created by Alembic migrations.
# Do NOT call Base.metadata.create_all in production.

# Middlewares are added outside-in: the last one added is the outermost.
# Logging/security sit inside CORS so CORS can decorate their responses too.
app.add_middleware(LoggingMiddleware)
app.add_middleware(SecurityHeadersMiddleware)

# CORS is outermost so error responses (including unhandled 500s and auth
# failures) still carry the browser-visible CORS headers. Explicit origins
# only — credentials cannot be combined with a wildcard.
if settings.BACKEND_CORS_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[str(origin) for origin in settings.BACKEND_CORS_ORIGINS],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

# Exception Handlers
app.add_exception_handler(BaseAPIException, api_exception_handler)
app.add_exception_handler(Exception, general_exception_handler)

# Routers
app.include_router(auth.router, prefix=settings.API_V1_STR)
app.include_router(users.router, prefix=settings.API_V1_STR)
app.include_router(addresses.router, prefix=settings.API_V1_STR)
app.include_router(products.router, prefix=settings.API_V1_STR)
app.include_router(cart.router, prefix=settings.API_V1_STR)
app.include_router(shipping.router, prefix=settings.API_V1_STR)
app.include_router(orders.router, prefix=settings.API_V1_STR)
app.include_router(payments.router, prefix=settings.API_V1_STR)
app.include_router(refunds.router, prefix=settings.API_V1_STR)
app.include_router(returns.router, prefix=settings.API_V1_STR)
app.include_router(seller.router, prefix=settings.API_V1_STR)
app.include_router(seller_application.router, prefix=settings.API_V1_STR)
app.include_router(notifications.router, prefix=settings.API_V1_STR)
app.include_router(banners.router, prefix=settings.API_V1_STR)
app.include_router(invoices.router, prefix=settings.API_V1_STR)
app.include_router(ai.router, prefix=settings.API_V1_STR)
app.include_router(recommendations.router, prefix=settings.API_V1_STR)
app.include_router(admin_audit.router, prefix=settings.API_V1_STR)
app.include_router(admin.router, prefix=settings.API_V1_STR)
app.include_router(inventory.router, prefix=settings.API_V1_STR)
app.include_router(wishlist.router, prefix=settings.API_V1_STR)
app.include_router(coupons.router, prefix=settings.API_V1_STR)
app.include_router(tickets.router, prefix=settings.API_V1_STR)

# Local (development) image storage: files uploaded for product images are
# served from settings.UPLOAD_DIR. Metadata lives in PostgreSQL.
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")


@app.get("/", tags=["Root"])
def root():
    if settings.ENVIRONMENT.lower() == "production":
        return {"message": "Welcome to ShopSphere API"}
    return {
        "message": "Welcome to ShopSphere API",
        "docs": "/docs",
        "openapi": f"{settings.API_V1_STR}/openapi.json",
        "environment": settings.ENVIRONMENT,
    }


@app.get("/health", tags=["Health"])
def health(db: Session = Depends(get_db)):
    """Liveness/readiness probe — also verifies database connectivity."""
    db.execute(text("SELECT 1"))
    if settings.ENVIRONMENT.lower() == "production":
        return {"status": "ok", "database": "ok"}
    return {
        "status": "ok",
        "database": "ok",
        "environment": settings.ENVIRONMENT,
    }
