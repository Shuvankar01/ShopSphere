"""Support Ticket router — customer ticket creation, view, reply, and admin ticket moderation."""
from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, Query, UploadFile, File
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.auth import get_current_active_user
from app.dependencies.roles import require_admin
from app.models.user import User
from app.repositories.audit_repo import AuditLogRepository
from app.repositories.notification_repo import NotificationRepository
from app.repositories.order_repo import OrderRepository
from app.repositories.ticket_repo import TicketRepository
from app.schemas.ticket import (
    PaginatedTickets,
    SupportTicketCreate,
    SupportTicketResponse,
    SupportTicketStatusUpdate,
    TicketMessageCreate,
    TicketMessageResponse,
)
from app.services.audit_service import AuditService
from app.services.image_service import ImageStorage
from app.services.ticket_service import TicketService

router = APIRouter(prefix="/support", tags=["support"])


def get_ticket_service(db: Session = Depends(get_db)) -> TicketService:
    return TicketService(
        ticket_repo=TicketRepository(db),
        order_repo=OrderRepository(db),
        notification_repo=NotificationRepository(db),
        audit_service=AuditService(AuditLogRepository(db)),
    )


@router.post("/tickets", response_model=SupportTicketResponse, status_code=201)
def create_ticket(
    data: SupportTicketCreate,
    current_user: User = Depends(get_current_active_user),
    svc: TicketService = Depends(get_ticket_service),
):
    """Customer submits a support ticket."""
    return svc.create_ticket(data, current_user)


@router.get("/tickets", response_model=List[SupportTicketResponse])
def list_my_tickets(
    current_user: User = Depends(get_current_active_user),
    svc: TicketService = Depends(get_ticket_service),
):
    """Customer views their own tickets."""
    return svc.list_my_tickets(current_user)


@router.get("/tickets/{ticket_id}", response_model=SupportTicketResponse)
def get_ticket(
    ticket_id: str,
    current_user: User = Depends(get_current_active_user),
    svc: TicketService = Depends(get_ticket_service),
):
    """Get single ticket with message history (scoped to owner or admin)."""
    return svc.get_ticket(ticket_id, current_user)


@router.post("/tickets/{ticket_id}/messages", response_model=TicketMessageResponse, status_code=201)
def reply_ticket(
    ticket_id: str,
    data: TicketMessageCreate,
    current_user: User = Depends(get_current_active_user),
    svc: TicketService = Depends(get_ticket_service),
):
    """Customer or Admin adds a message/reply to the ticket."""
    return svc.reply_ticket(ticket_id, data, current_user)


@router.patch("/tickets/{ticket_id}/status", response_model=SupportTicketResponse)
def update_ticket_status(
    ticket_id: str,
    data: SupportTicketStatusUpdate,
    current_user: User = Depends(get_current_active_user),
    svc: TicketService = Depends(get_ticket_service),
):
    """Update ticket status (Admin can set any status; Customer can only close)."""
    return svc.update_ticket_status(ticket_id, data.status, current_user)


@router.post("/attachments", status_code=201)
def upload_ticket_attachment(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user),
):
    """Upload a support ticket attachment (PNG, JPG, WEBP raster images only; max 5MB)."""
    storage = ImageStorage()
    url = storage.save(file)
    return {"url": url}


# Admin ticket management endpoints
@router.get("/admin/tickets", response_model=PaginatedTickets, dependencies=[Depends(require_admin)])
def admin_list_tickets(
    status: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_active_user),
    svc: TicketService = Depends(get_ticket_service),
):
    """Admin views all support tickets with filtering."""
    return svc.list_admin_tickets(current_user, status=status, category=category, page=page, page_size=page_size)
