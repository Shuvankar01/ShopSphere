from sqlalchemy.exc import IntegrityError

from app.core.exceptions import ConflictException
from app.models.user import User
from app.repositories.user_repo import UserRepository
from app.schemas.user import UserUpdate


class UserService:
    def __init__(self, user_repo: UserRepository):
        self.user_repo = user_repo

    def update_profile(self, current_user: User, user_in: UserUpdate) -> User:
        if user_in.email and user_in.email.strip().lower() != (current_user.email or "").lower():
            existing = self.user_repo.get_by_email(user_in.email.strip().lower())
            if existing and existing.id != current_user.id:
                raise ConflictException("An account with this email already exists")
        try:
            return self.user_repo.update(current_user, user_in)
        except IntegrityError:
            self.user_repo.db.rollback()
            raise ConflictException("An account with this email already exists") from None
