import jwt
from datetime import UTC, datetime
from fastapi import Depends
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import UnauthorizedException
from app.database.session import get_db
from app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_STR}/auth/login")

oauth2_scheme_optional = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_STR}/auth/login", auto_error=False
)


def get_current_user_optional(
    db: Session = Depends(get_db), token: str | None = Depends(oauth2_scheme_optional)
) -> User | None:
    """Like get_current_user but never blocks public browsing.

    A missing, expired, or otherwise invalid token resolves to anonymous
    access on optional-auth endpoints (public catalog, product detail,
    reviews, images). Protected endpoints still use get_current_user and
    reject bad credentials with 401.
    """
    if token is None:
        return None
    try:
        return get_current_user(db=db, token=token)
    except UnauthorizedException:
        return None


def get_current_user(
    db: Session = Depends(get_db), token: str = Depends(oauth2_scheme)
) -> User:
    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM]
        )
        user_id: str = payload.get("sub")
        token_type: str = payload.get("type")
        if user_id is None or token_type != "access":
            raise UnauthorizedException()
    except jwt.InvalidTokenError:
        raise UnauthorizedException() from None

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise UnauthorizedException()

    # Auto-expire temporary suspensions: if a suspended account's
    # suspended_until has passed, treat it as active again. Deactivated
    # accounts (no suspended_until) remain blocked permanently.
    if user.status == "suspended" and user.suspended_until is not None:
        if user.suspended_until.tzinfo is None:
            suspended_until = user.suspended_until.replace(tzinfo=UTC)
        else:
            suspended_until = user.suspended_until
        if datetime.now(UTC) >= suspended_until:
            user.status = "active"
            user.is_active = True
            user.suspended_until = None
            user.status_reason = None
            db.commit()

    if not user.is_active:
        # Stateless JWTs cannot be revoked, so we enforce account status on
        # every authenticated request. Suspended/deactivated users are blocked
        # immediately regardless of token validity.
        detail = f"Account is {user.status}" + (
            f" — {user.status_reason}" if user.status_reason else ""
        )
        raise UnauthorizedException(detail=detail)
    return user

def get_current_active_user(
    current_user: User = Depends(get_current_user),
) -> User:
    if not current_user.is_active:
        raise UnauthorizedException()
    return current_user
