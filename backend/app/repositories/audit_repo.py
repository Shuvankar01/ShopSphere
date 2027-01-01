from datetime import datetime
from typing import Optional

from sqlalchemy.orm import Session
from app.models.audit import AuditLog


class AuditLogRepository:
    def __init__(self, db: Session):
        self.db = db

    def create(self, actor_id: str | None = None, actor_email: str | None = None,
               action: str = "", entity: str | None = None, entity_id: str | None = None,
               details: str | None = None, ip_address: str | None = None,
               user_agent: str | None = None) -> AuditLog:
        log = AuditLog(
            actor_id=actor_id,
            actor_email=actor_email,
            action=action,
            entity=entity,
            entity_id=entity_id,
            detail=details,  # keep legacy column in sync
            details=details,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        self.db.add(log)
        self.db.flush()
        return log

    def list(self, limit: int = 100, offset: int = 0,
             action: Optional[str] = None,
             actor_id: Optional[str] = None,
             entity: Optional[str] = None,
             entity_id: Optional[str] = None,
             from_date: Optional[str] = None,
             to_date: Optional[str] = None):
        query = self.db.query(AuditLog)
        if action:
            query = query.filter(AuditLog.action == action)
        if actor_id:
            query = query.filter(AuditLog.actor_id == actor_id)
        if entity:
            query = query.filter(AuditLog.entity == entity)
        if entity_id:
            query = query.filter(AuditLog.entity_id == entity_id)
        if from_date:
            query = query.filter(AuditLog.created_at >= from_date)
        if to_date:
            query = query.filter(AuditLog.created_at <= to_date)
        return (query.order_by(AuditLog.created_at.desc())
                .offset(offset)
                .limit(limit)
                .all())

    def count(self, action: Optional[str] = None,
              actor_id: Optional[str] = None,
              entity: Optional[str] = None,
              entity_id: Optional[str] = None,
              from_date: Optional[str] = None,
              to_date: Optional[str] = None) -> int:
        query = self.db.query(AuditLog)
        if action:
            query = query.filter(AuditLog.action == action)
        if actor_id:
            query = query.filter(AuditLog.actor_id == actor_id)
        if entity:
            query = query.filter(AuditLog.entity == entity)
        if entity_id:
            query = query.filter(AuditLog.entity_id == entity_id)
        if from_date:
            query = query.filter(AuditLog.created_at >= from_date)
        if to_date:
            query = query.filter(AuditLog.created_at <= to_date)
        return query.count()