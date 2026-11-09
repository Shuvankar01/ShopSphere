"""Seller application router — customer-facing submit and history.

Endpoints:
  POST   /api/seller-applications        submit a seller application
  GET    /api/seller-applications        get the caller's own application
  GET    /api/seller-applications/history application history (same row)
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.auth import get_current_active_user
from app.models.user import User
from app.repositories.user_repo import UserRepository
from app.schemas.seller_application import (
    SellerApplicationCreate,
    SellerApplicationResponse,
)
from app.services.seller_application_service import SellerApplicationService

router = APIRouter(prefix="/seller-applications", tags=["seller-applications"])


def get_seller_application_service(db: Session = Depends(get_db)) -> SellerApplicationService:
    return SellerApplicationService(UserRepository(db))


@router.post("", response_model=SellerApplicationResponse, status_code=201)
def submit_seller_application(
    data: SellerApplicationCreate,
    current_user: User = Depends(get_current_active_user),
    svc: SellerApplicationService = Depends(get_seller_application_service),
):
    """Submit a seller application. Only one pending application per user."""
    return svc.submit(current_user, data)


@router.get("", response_model=SellerApplicationResponse)
def get_my_seller_application(
    current_user: User = Depends(get_current_active_user),
    svc: SellerApplicationService = Depends(get_seller_application_service),
):
    """Get the caller's own seller application (if any)."""
    app = svc.get_for_user(current_user.id)
    if not app:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="No seller application found"
        )
    return app


@router.get("/history", response_model=SellerApplicationResponse)
def get_my_seller_application_history(
    current_user: User = Depends(get_current_active_user),
    svc: SellerApplicationService = Depends(get_seller_application_service),
):
    """Get the caller's seller application history (same row, latest state)."""
    return get_my_seller_application(current_user, svc)
