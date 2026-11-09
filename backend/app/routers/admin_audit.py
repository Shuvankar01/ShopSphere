from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.roles import require_admin
from app.repositories.audit_repo import AuditLogRepository
from app.schemas.audit import AuditLogResponse
from app.services.audit_service import AuditService

router = APIRouter(prefix="/admin", tags=["admin"])


def get_audit_service(db: Session = Depends(get_db)) -> AuditService:
    return AuditService(AuditLogRepository(db))


@router.get("/audit-logs", response_model=list[AuditLogResponse], dependencies=[Depends(require_admin)])
def list_audit_logs(
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    action: Optional[str] = Query(None, description="Filter by action type (e.g. order.status_update)"),
    actor_id: Optional[str] = Query(None, description="Filter by actor user ID"),
    entity: Optional[str] = Query(None, description="Filter by resource type (e.g. order, user)"),
    entity_id: Optional[str] = Query(None, description="Filter by resource ID"),
    from_date: Optional[str] = Query(None, description="Filter from date (ISO 8601)"),
    to_date: Optional[str] = Query(None, description="Filter to date (ISO 8601)"),
    svc: AuditService = Depends(get_audit_service),
):
    return svc.list(
        limit=limit, offset=offset,
        action=action, actor_id=actor_id, entity=entity, entity_id=entity_id,
        from_date=from_date, to_date=to_date,
    )
