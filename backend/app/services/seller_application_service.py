"""Seller application service — secure role activation only after approval."""
from app.core.exceptions import ConflictException, ForbiddenException, NotFoundException
from app.models.user import User
from app.repositories.user_repo import UserRepository
from app.schemas.seller_application import (
    SellerApplicationCreate,
    SellerApplicationResponse,
)


class SellerApplicationService:
    def __init__(self, user_repo: UserRepository):
        self.user_repo = user_repo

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
        # Only customers or not-yet-approved sellers can apply.
        if current_user.role == "admin":
            raise ForbiddenException("Admins cannot submit seller applications")
        existing = self.user_repo.get_seller_application(current_user.id)
        if existing:
            if existing.status == "pending":
                raise ConflictException("A pending seller application already exists")
            if existing.status == "approved":
                raise ConflictException("You are already an approved seller")
            # Re-applied after rejection — allowed; reset to pending.
            updated = self.user_repo.update_seller_application(
                existing, "pending", None, None
            )
            return SellerApplicationResponse.model_validate(updated)

        app = self.user_repo.create_seller_application(
            user_id=current_user.id,
            store_name=data.store_name,
            business_name=data.business_name,
            contact_email=data.contact_email,
            contact_phone=data.contact_phone,
            address=data.address,
        )
        return SellerApplicationResponse.model_validate(app)

    def get_for_user(self, user_id: str) -> SellerApplicationResponse | None:
        app = self.user_repo.get_seller_application(user_id)
        if not app:
            return None
        return SellerApplicationResponse.model_validate(app)
