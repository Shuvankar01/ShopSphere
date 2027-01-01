"""Coupon service — admin lifecycle for discount coupons."""
from __future__ import annotations

from typing import List

from app.core.exceptions import BadRequestException, ConflictException, ForbiddenException, NotFoundException
from app.core.logging import logger
from app.dependencies.roles import collect_role_names
from app.models.user import User
from app.repositories.audit_repo import AuditLogRepository
from app.repositories.coupon_repo import CouponRepository
from app.schemas.coupon import CouponCreate, CouponResponse, CouponUpdate
from app.services.audit_service import AuditService


class CouponService:
    def __init__(
        self,
        coupon_repo: CouponRepository,
        audit_service: AuditService | None = None,
    ):
        self.coupon_repo = coupon_repo
        self.audit_service = audit_service or AuditService(AuditLogRepository(coupon_repo.db))

    def _require_admin(self, user: User) -> None:
        if "admin" not in collect_role_names(user):
            raise ForbiddenException("Only admins can manage coupons")

    def list_coupons(self, current_user: User) -> List[CouponResponse]:
        self._require_admin(current_user)
        return [CouponResponse.model_validate(c) for c in self.coupon_repo.list_all()]

    def create_coupon(self, data: CouponCreate, current_user: User) -> CouponResponse:
        self._require_admin(current_user)
        if self.coupon_repo.get_by_code(data.code):
            raise ConflictException(f"Coupon code '{data.code}' already exists")
        return CouponResponse.model_validate(self.coupon_repo.create(data))

    def update_coupon(self, coupon_id: str, data: CouponUpdate, current_user: User) -> CouponResponse:
        self._require_admin(current_user)
        coupon = self.coupon_repo.get(coupon_id)
        if not coupon:
            raise NotFoundException("Coupon not found")
        if data.per_user_limit is not None and data.per_user_limit <= 0:
            raise BadRequestException("per_user_limit must be positive")
        if data.max_discount_amount is not None and data.max_discount_amount <= 0:
            raise BadRequestException("max_discount_amount must be positive")
        return CouponResponse.model_validate(self.coupon_repo.update(coupon, data))

    def deactivate_coupon(self, coupon_id: str, current_user: User) -> None:
        """Soft deactivation — historical usage rows must survive. A deactivated
        coupon cannot be applied to new orders (enforced in CouponRepository.is_usable)."""
        self._require_admin(current_user)
        coupon = self.coupon_repo.get(coupon_id)
        if not coupon:
            raise NotFoundException("Coupon not found")
        coupon.is_active = False
        self.coupon_repo.db.commit()
        self._audit(current_user, "coupon.deactivate", coupon_id, f"Coupon {coupon.code} deactivated")

    def _audit(self, actor: User, action: str, entity_id: str, details: str) -> None:
        if self.audit_service is None:
            return
        try:
            self.audit_service.create(
                actor=actor,
                action=action,
                entity="coupon",
                entity_id=entity_id,
                details=details,
            )
        except Exception:  # never let audit logging break a committed action
            logger.exception("Failed to write audit log for %s", action)
