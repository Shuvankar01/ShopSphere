from app.core.exceptions import NotFoundException
from app.repositories.audit_repo import AuditLogRepository
from app.repositories.banner_repo import BannerRepository
from app.schemas.banner import BannerCreate, BannerResponse, BannerUpdate
from app.services.audit_service import AuditService
from app.models.user import User


class BannerService:
    def __init__(self, banner_repo: BannerRepository, audit_service: AuditService | None = None):
        self.banner_repo = banner_repo
        self.audit_service = audit_service or AuditService(AuditLogRepository(banner_repo.db))

    def list(self, active_only: bool = False) -> list[BannerResponse]:
        return [BannerResponse.model_validate(b) for b in self.banner_repo.list(active_only=active_only)]

    def get(self, banner_id: str) -> BannerResponse:
        b = self.banner_repo.get(banner_id)
        if not b:
            raise NotFoundException("Banner not found")
        return BannerResponse.model_validate(b)

    def create(self, data: BannerCreate, current_user: User | None = None) -> BannerResponse:
        b = self.banner_repo.create(**data.model_dump())
        self.banner_repo.db.commit()
        if current_user:
            self._audit(current_user, "banner.create", b.id, f"Created banner '{b.title}'")
        return BannerResponse.model_validate(b)

    def update(self, banner_id: str, data: BannerUpdate, current_user: User | None = None) -> BannerResponse:
        b = self.banner_repo.get(banner_id)
        if not b:
            raise NotFoundException("Banner not found")
        self.banner_repo.update(b, **data.model_dump(exclude_unset=True))
        self.banner_repo.db.commit()
        if current_user:
            self._audit(current_user, "banner.update", b.id, f"Updated banner '{b.title}'")
        return BannerResponse.model_validate(b)

    def delete(self, banner_id: str, current_user: User | None = None) -> dict:
        b = self.banner_repo.get(banner_id)
        if not b:
            raise NotFoundException("Banner not found")
        title = b.title
        self.banner_repo.delete(b)
        self.banner_repo.db.commit()
        if current_user:
            self._audit(current_user, "banner.delete", banner_id, f"Deleted banner '{title}'")
        return {"message": "Banner deleted"}

    def _audit(self, actor: User, action: str, entity_id: str, details: str) -> None:
        try:
            self.audit_service.create(
                actor=actor,
                action=action,
                entity="banner",
                entity_id=entity_id,
                details=details,
            )
        except Exception:
            pass
