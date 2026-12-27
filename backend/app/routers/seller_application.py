"""Seller application router — onboarding, customer submit, private KYC docs, and history.

Endpoints:
  POST   /api/seller-applications/onboard         create new applicant account + pending application
  POST   /api/seller-applications/documents       upload private KYC document (authenticated)
  POST   /api/seller-applications                 submit a seller application (authenticated customer)
  GET    /api/seller-applications                 get the caller's own application
  GET    /api/seller-applications/history         application history (latest row)
  GET    /api/seller-applications/{app_id}/document retrieve KYC doc (owner or admin only)
"""
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.auth import get_current_active_user
from app.models.user import User
from app.repositories.user_repo import UserRepository
from app.schemas.seller_application import (
    SellerApplicationCreate,
    SellerApplicationOnboardResponse,
    SellerApplicationResponse,
)
from app.services.kyc_storage import PrivateKycStorage
from app.services.seller_application_service import SellerApplicationService

router = APIRouter(prefix="/seller-applications", tags=["seller-applications"])


def get_seller_application_service(db: Session = Depends(get_db)) -> SellerApplicationService:
    return SellerApplicationService(UserRepository(db))


@router.post("/onboard", response_model=SellerApplicationOnboardResponse, status_code=201)
def onboard_seller_application(
    full_name: str = Form(...),
    email: str = Form(...),
    password: str = Form(...),
    confirm_password: str = Form(...),
    store_name: str = Form(...),
    contact_email: str = Form(...),
    business_name: Optional[str] = Form(None),
    contact_phone: Optional[str] = Form(None),
    address: Optional[str] = Form(None),
    tax_identifier: Optional[str] = Form(None),
    document: Optional[UploadFile] = File(None),
    svc: SellerApplicationService = Depends(get_seller_application_service),
):
    """Create a new applicant account (role='customer') and submit a PENDING seller application."""
    return svc.onboard_new_applicant(
        full_name=full_name,
        email=email,
        password=password,
        confirm_password=confirm_password,
        store_name=store_name,
        business_name=business_name,
        contact_email=contact_email,
        contact_phone=contact_phone,
        address=address,
        tax_identifier=tax_identifier,
        document=document,
    )


@router.post("/documents", status_code=201)
def upload_kyc_document(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user),
):
    """Upload a private KYC verification document (JPEG, PNG, WebP; max 5MB). Never served publicly."""
    ref = PrivateKycStorage().save(file)
    return {"document_url": ref, "has_document": True}


@router.post("", response_model=SellerApplicationResponse, status_code=201)
def submit_seller_application(
    data: SellerApplicationCreate,
    current_user: User = Depends(get_current_active_user),
    svc: SellerApplicationService = Depends(get_seller_application_service),
):
    """Submit a seller application for the authenticated customer. Only one pending application per user."""
    return svc.submit(current_user, data)


@router.get("", response_model=SellerApplicationResponse)
def get_my_seller_application(
    current_user: User = Depends(get_current_active_user),
    svc: SellerApplicationService = Depends(get_seller_application_service),
):
    """Get the caller's own seller application (if any)."""
    app = svc.get_for_user(current_user.id, viewer=current_user)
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


@router.get("/{app_id}/document")
def download_kyc_document(
    app_id: str,
    current_user: User = Depends(get_current_active_user),
    svc: SellerApplicationService = Depends(get_seller_application_service),
):
    """Retrieve a seller application's KYC document (strictly owning applicant or admin)."""
    path, media_type = svc.get_document_path(app_id, current_user)
    return FileResponse(
        path=path,
        media_type=media_type,
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
