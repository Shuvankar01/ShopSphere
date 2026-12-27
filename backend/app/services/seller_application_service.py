"""Seller application service — secure onboarding and role activation only after approval."""
from __future__ import annotations

from typing import Optional

from fastapi import UploadFile
from sqlalchemy.exc import IntegrityError

from app.core.exceptions import (
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
)
from app.core.security import (
    create_access_token,
    create_refresh_token,
    get_password_hash,
)
from app.models.product import SellerApplication
from app.models.role import UserRole
from app.models.user import User
from app.repositories.user_repo import UserRepository
from app.schemas.seller_application import (
    SellerApplicationCreate,
    SellerApplicationListItem,
    SellerApplicationOnboardResponse,
    SellerApplicationResponse,
)
from app.services.auth_service import build_user_response
from app.services.kyc_storage import PrivateKycStorage


def mask_tax_identifier(tax_id: str | None) -> str | None:
    if not tax_id:
        return None
    s = tax_id.strip()
    if len(s) <= 4:
        return "****"
    # Show first 2 and last 2 characters (e.g. 27********1Z or AB****1F)
    return s[:2] + ("*" * (len(s) - 4)) + s[-2:]


def build_application_response(
    app: SellerApplication,
    viewer: User | None = None,
) -> SellerApplicationResponse:
    """Build SellerApplicationResponse masking sensitive fields per caller authorization."""
    raw_doc = getattr(app, "document_url", None)
    is_authorized = bool(viewer and (viewer.role == "admin" or viewer.id == app.user_id))
    has_doc = bool(raw_doc)
    applicant = getattr(app, "user", None)
    return SellerApplicationResponse(
        id=app.id,
        user_id=app.user_id,
        store_name=app.store_name,
        business_name=app.business_name,
        contact_email=app.contact_email,
        contact_phone=app.contact_phone if is_authorized else None,
        address=app.address if is_authorized else None,
        tax_identifier_masked=mask_tax_identifier(getattr(app, "tax_identifier", None)),
        has_document=has_doc,
        document_endpoint=f"/api/seller-applications/{app.id}/document" if (has_doc and is_authorized) else None,
        document_url=raw_doc if is_authorized else None,
        status=app.status,
        admin_reason=app.admin_reason,
        reviewed_by=app.reviewed_by,
        reviewed_at=app.reviewed_at,
        created_at=app.created_at,
        updated_at=app.updated_at,
        requested_by_name=applicant.full_name if applicant else None,
    )


def build_application_list_item(app: SellerApplication) -> SellerApplicationListItem:
    """Admin-only list item with masked tax ID and secure document retrieval endpoint."""
    raw_doc = getattr(app, "document_url", None)
    applicant = getattr(app, "user", None)
    return SellerApplicationListItem(
        id=app.id,
        user_id=app.user_id,
        store_name=app.store_name,
        business_name=app.business_name,
        contact_email=app.contact_email,
        contact_phone=app.contact_phone,
        address=app.address,
        tax_identifier_masked=mask_tax_identifier(getattr(app, "tax_identifier", None)),
        has_document=bool(raw_doc),
        document_endpoint=f"/api/admin/seller-applications/{app.id}/document" if raw_doc else None,
        status=app.status,
        admin_reason=app.admin_reason,
        reviewed_by=app.reviewed_by,
        reviewed_at=app.reviewed_at,
        created_at=app.created_at,
        requested_by_name=applicant.full_name if applicant else None,
    )


class SellerApplicationService:
    def __init__(self, user_repo: UserRepository, kyc_storage: PrivateKycStorage | None = None):
        self.user_repo = user_repo
        self.kyc_storage = kyc_storage or PrivateKycStorage()

    def _to_response(self, app: SellerApplication, viewer: User | None = None) -> SellerApplicationResponse:
        return build_application_response(app, viewer)

    def submit(
        self,
        current_user: User,
        data: SellerApplicationCreate,
    ) -> SellerApplicationResponse:
        # Block suspended/deactivated users from applying.
        if current_user.status != "active":
            raise ForbiddenException(
                f"Account is {current_user.status} — cannot submit a seller application"
            )
        # Only customers (or not-yet-approved applicants) can apply.
        if current_user.role == "admin":
            raise ForbiddenException("Admins cannot submit seller applications")
        if current_user.role == "seller":
            raise ConflictException("You are already an approved seller")

        existing = self.user_repo.get_seller_application(current_user.id)
        if existing:
            if existing.status == "pending":
                raise ConflictException("A pending seller application already exists")
            if existing.status == "approved":
                raise ConflictException("You are already an approved seller")
            # Re-applied after rejection — allowed; update details and reset to pending.
            existing.store_name = data.store_name
            existing.business_name = data.business_name
            existing.contact_email = data.contact_email.strip().lower()
            existing.contact_phone = data.contact_phone
            existing.address = data.address
            if data.tax_identifier is not None:
                existing.tax_identifier = data.tax_identifier
            if data.document_url is not None:
                existing.document_url = data.document_url
            updated = self.user_repo.update_seller_application(
                existing, "pending", None, None
            )
            return self._to_response(updated, current_user)

        app = self.user_repo.create_seller_application(
            user_id=current_user.id,
            store_name=data.store_name,
            business_name=data.business_name,
            contact_email=data.contact_email.strip().lower(),
            contact_phone=data.contact_phone,
            address=data.address,
            tax_identifier=data.tax_identifier,
            document_url=data.document_url,
        )
        return self._to_response(app, current_user)

    def onboard_new_applicant(
        self,
        *,
        full_name: str,
        email: str,
        password: str,
        confirm_password: str,
        store_name: str,
        business_name: Optional[str] = None,
        contact_email: str,
        contact_phone: Optional[str] = None,
        address: Optional[str] = None,
        tax_identifier: Optional[str] = None,
        document: Optional[UploadFile] = None,
    ) -> SellerApplicationOnboardResponse:
        """Atomically register a new applicant as role='customer' and create a PENDING SellerApplication."""
        cleaned_name = " ".join(full_name.strip().split())
        if len(cleaned_name) < 2:
            raise BadRequestException("Full name must be at least 2 characters")
        normalized_email = email.strip().lower()
        if len(password) < 8 or len(password) > 128:
            raise BadRequestException("Password must be between 8 and 128 characters")
        if password != confirm_password:
            raise BadRequestException("Passwords do not match")

        if self.user_repo.get_by_email(normalized_email):
            raise ConflictException(
                "An account with this email already exists. Please sign in to apply with your existing account."
            )

        # Validate application store fields through the canonical schema first.
        app_data = SellerApplicationCreate(
            store_name=store_name,
            business_name=business_name,
            contact_email=contact_email,
            contact_phone=contact_phone,
            address=address,
            tax_identifier=tax_identifier,
            document_url=None,
        )

        # Save optional KYC document privately (cleaned up if DB transaction fails).
        saved_doc_ref: Optional[str] = None
        if document is not None and (document.filename or "").strip():
            saved_doc_ref = self.kyc_storage.save(document)

        db = self.user_repo.db
        try:
            customer_role = self.user_repo._get_or_create_role("customer")
            db_user = User(
                full_name=cleaned_name,
                email=normalized_email,
                hashed_password=get_password_hash(password),
                role="customer",  # Seller role activates ONLY after admin approval.
                status="active",
                is_active=True,
            )
            db.add(db_user)
            db.flush()
            db.add(UserRole(user_id=db_user.id, role_id=customer_role.id))

            app = SellerApplication(
                user_id=db_user.id,
                store_name=app_data.store_name,
                business_name=app_data.business_name,
                contact_email=app_data.contact_email.strip().lower(),
                contact_phone=app_data.contact_phone,
                address=app_data.address,
                tax_identifier=app_data.tax_identifier,
                document_url=saved_doc_ref,
                status="pending",
            )
            db.add(app)
            db.commit()
            db.refresh(db_user)
            db.refresh(app)
        except IntegrityError:
            db.rollback()
            self.kyc_storage.delete(saved_doc_ref)
            raise ConflictException(
                "An account with this email already exists. Please sign in to apply with your existing account."
            ) from None
        except Exception:
            db.rollback()
            self.kyc_storage.delete(saved_doc_ref)
            raise

        access_token = create_access_token(subject=db_user.id)
        refresh_token = create_refresh_token(subject=db_user.id)
        return SellerApplicationOnboardResponse(
            application=self._to_response(app, db_user),
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            user=build_user_response(db_user, self.user_repo),
        )

    def get_for_user(self, user_id: str, viewer: User | None = None) -> SellerApplicationResponse | None:
        app = self.user_repo.get_seller_application(user_id)
        if not app:
            return None
        return self._to_response(app, viewer)

    def get_document_path(self, app_id: str, viewer: User):
        """Return (Path, media_type) for the KYC document if viewer is owner or admin."""
        app = self.user_repo.get_seller_application_by_id(app_id)
        if not app:
            raise NotFoundException("Seller application not found")
        if viewer.role != "admin" and viewer.id != app.user_id:
            raise ForbiddenException("Not authorized to view this verification document")
        return self.kyc_storage.resolve_path(app.document_url)
