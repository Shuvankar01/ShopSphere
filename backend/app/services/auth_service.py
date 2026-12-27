from datetime import UTC, datetime
from sqlalchemy.exc import IntegrityError

from app.core.exceptions import (
    BadRequestException,
    ConflictException,
    UnauthorizedException,
)
from app.core.security import (
    create_access_token,
    create_refresh_token,
    get_password_hash,
    verify_password,
)
from app.repositories.user_repo import UserRepository
from app.schemas.user import AuthResponse, Token, UserCreate, UserResponse
from app.models.user import User


def build_user_response(user: User, user_repo: UserRepository) -> UserResponse:
    """Build UserResponse enriched with caller's seller application status (no KYC secrets)."""
    resp = UserResponse.model_validate(user)
    app = user_repo.get_seller_application(user.id)
    if app is not None:
        resp.seller_application_id = app.id
        resp.seller_application_status = app.status
        resp.seller_application_store_name = app.store_name
        resp.seller_application_reason = app.admin_reason if app.status == "rejected" else None
    return resp


class AuthService:
    def __init__(self, user_repo: UserRepository):
        self.user_repo = user_repo

    def _check_account_blocked(self, user: User) -> None:
        """Raise UnauthorizedException if the account is blocked.

        A deactivated account is always blocked. A suspended account is
        blocked unless its temporary suspension has expired.
        """
        if user.status == "deactivated":
            detail = f"Account is {user.status}" + (
                f" — {user.status_reason}" if user.status_reason else ""
            )
            raise UnauthorizedException(detail=detail)

        if user.status == "suspended":
            if user.suspended_until is not None:
                if user.suspended_until.tzinfo is None:
                    suspended_until = user.suspended_until.replace(tzinfo=UTC)
                else:
                    suspended_until = user.suspended_until
                if datetime.now(UTC) >= suspended_until:
                    # Suspension has expired — treat as active.
                    user.status = "active"
                    user.is_active = True
                    user.suspended_until = None
                    user.status_reason = None
                    self.user_repo.db.commit()
                    return
                detail = f"Account is suspended until {suspended_until.isoformat()}" + (
                    f" — {user.status_reason}" if user.status_reason else ""
                )
                raise UnauthorizedException(detail=detail)
            # Suspended with no expiry — permanent suspension, block access.
            detail = f"Account is {user.status}" + (
                f" — {user.status_reason}" if user.status_reason else ""
            )
            raise UnauthorizedException(detail=detail)

    def register(self, user_in: UserCreate) -> AuthResponse:
        normalized_email = user_in.email.strip().lower()
        existing = self.user_repo.get_by_email(normalized_email)
        if existing:
            raise ConflictException("User with this email already exists")

        try:
            # Always force customer role on public registration regardless of payload.
            user = self.user_repo.create(user_in, force_role="customer")
        except IntegrityError:
            self.user_repo.db.rollback()
            raise ConflictException("User with this email already exists") from None

        access_token = create_access_token(subject=user.id)
        refresh_token = create_refresh_token(subject=user.id)

        return AuthResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            user=build_user_response(user, self.user_repo),
        )

    def login(self, email: str, password: str) -> AuthResponse:
        user = self.user_repo.get_by_email(email.strip().lower())
        if not user or not verify_password(password, user.hashed_password):
            raise UnauthorizedException("Incorrect email or password")
        self._check_account_blocked(user)

        access_token = create_access_token(subject=user.id)
        refresh_token = create_refresh_token(subject=user.id)

        return AuthResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            user=build_user_response(user, self.user_repo),
        )

    def refresh(self, user_id: str) -> Token:
        user = self.user_repo.get_by_id(user_id)
        if not user:
            raise UnauthorizedException()
        self._check_account_blocked(user)

        access_token = create_access_token(subject=user.id)
        # Normally we'd rotate refresh tokens, but keeping it simple for frontend expectations

        return Token(
            access_token=access_token,
            token_type="bearer"
        )

    def change_password(
        self, user, current_password: str, new_password: str
    ) -> None:
        """Verify the current password then set the new one.

        Tokens remain valid until expiry (stateless JWT — see README notes).
        """
        if not verify_password(current_password, user.hashed_password):
            raise UnauthorizedException("Current password is incorrect")
        if current_password == new_password:
            raise BadRequestException(
                "New password must differ from the current password"
            )
        user.hashed_password = get_password_hash(new_password)
        self.user_repo.db.commit()
