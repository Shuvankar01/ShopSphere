"""Support ticket service with strict authorization and notification triggers."""
from __future__ import annotations

from typing import List, Optional

from app.core.exceptions import BadRequestException, ForbiddenException, NotFoundException
from app.models.ticket import SupportTicket
from app.models.user import User
from app.repositories.notification_repo import NotificationRepository
from app.repositories.order_repo import OrderRepository
from app.repositories.ticket_repo import TicketRepository
from app.schemas.ticket import (
    PaginatedTickets,
    SupportTicketCreate,
    SupportTicketResponse,
    TicketMessageCreate,
    TicketMessageResponse,
)


class TicketService:
    def __init__(
        self,
        ticket_repo: TicketRepository,
        order_repo: Optional[OrderRepository] = None,
        notification_repo: Optional[NotificationRepository] = None,
        audit_service=None,
    ):
        self.ticket_repo = ticket_repo
        self.order_repo = order_repo
        self.notification_repo = notification_repo
        self.audit_service = audit_service

    def _to_response(self, ticket: SupportTicket) -> SupportTicketResponse:
        messages = [
            TicketMessageResponse(
                id=m.id,
                ticket_id=m.ticket_id,
                sender_id=m.sender_id,
                sender_role=m.sender_role,
                sender_name=m.sender.full_name if m.sender else None,
                message=m.message,
                attachment_url=m.attachment_url,
                created_at=m.created_at,
            )
            for m in ticket.messages
        ]
        return SupportTicketResponse(
            id=ticket.id,
            user_id=ticket.user_id,
            user_name=ticket.user.full_name if ticket.user else None,
            order_id=ticket.order_id,
            subject=ticket.subject,
            category=ticket.category,
            status=ticket.status,
            priority=ticket.priority,
            assigned_to=ticket.assigned_to,
            assigned_agent_name=ticket.assigned_agent.full_name if ticket.assigned_agent else None,
            created_at=ticket.created_at,
            updated_at=ticket.updated_at,
            messages=messages,
        )

    def create_ticket(self, data: SupportTicketCreate, current_user: User) -> SupportTicketResponse:
        if current_user.status != "active":
            raise ForbiddenException(f"Account is {current_user.status} — cannot create tickets")

        # If order_id is provided, verify it belongs to this user
        if data.order_id and self.order_repo:
            order = self.order_repo.get_order(data.order_id)
            if not order or (order.user_id != current_user.id and current_user.role != "admin"):
                raise NotFoundException("Associated order not found")

        ticket = self.ticket_repo.create_ticket(
            user_id=current_user.id,
            subject=data.subject,
            category=data.category,
            initial_message=data.initial_message,
            order_id=data.order_id,
            priority=data.priority,
            attachment_url=data.attachment_url,
        )

        if self.audit_service:
            try:
                self.audit_service.create(
                    actor=current_user,
                    action="ticket.create",
                    entity="support_ticket",
                    entity_id=ticket.id,
                    details=f"Created ticket: {ticket.subject}",
                )
            except Exception:
                pass

        return self._to_response(ticket)

    def list_my_tickets(self, current_user: User) -> List[SupportTicketResponse]:
        tickets = self.ticket_repo.list_for_user(current_user.id)
        return [self._to_response(t) for t in tickets]

    def get_ticket(self, ticket_id: str, current_user: User) -> SupportTicketResponse:
        ticket = self.ticket_repo.get_ticket(ticket_id)
        if not ticket:
            raise NotFoundException("Ticket not found")
        # IDOR check: only the owner or an admin (or a seller if related to their order) can view
        if ticket.user_id != current_user.id and current_user.role != "admin":
            raise NotFoundException("Ticket not found")
        return self._to_response(ticket)

    def reply_ticket(self, ticket_id: str, data: TicketMessageCreate, current_user: User) -> TicketMessageResponse:
        ticket = self.ticket_repo.get_ticket(ticket_id)
        if not ticket:
            raise NotFoundException("Ticket not found")

        # Check permission: owner or admin
        is_owner = ticket.user_id == current_user.id
        is_admin = current_user.role == "admin"
        if not (is_owner or is_admin):
            raise NotFoundException("Ticket not found")

        sender_role = "admin" if is_admin else "customer"
        msg = self.ticket_repo.add_message(
            ticket=ticket,
            sender_id=current_user.id,
            sender_role=sender_role,
            message=data.message,
            attachment_url=data.attachment_url,
        )

        # Notify recipient: if admin replied, notify customer; if customer replied, notify assigned agent or admin
        if self.notification_repo:
            recipient_id = ticket.user_id if is_admin else ticket.assigned_to
            if recipient_id and recipient_id != current_user.id:
                self.notification_repo.create(
                    user_id=recipient_id,
                    title="New reply on support ticket",
                    body=f"New response on #{ticket.id[:8]}: {ticket.subject}",
                    type_="support_ticket",
                )
                self.notification_repo.db.commit()

        if self.audit_service:
            try:
                self.audit_service.create(
                    actor=current_user,
                    action="ticket.reply",
                    entity="support_ticket",
                    entity_id=ticket.id,
                    details=f"Reply by {sender_role}",
                )
            except Exception:
                pass

        return TicketMessageResponse(
            id=msg.id,
            ticket_id=msg.ticket_id,
            sender_id=msg.sender_id,
            sender_role=msg.sender_role,
            sender_name=current_user.full_name,
            message=msg.message,
            attachment_url=msg.attachment_url,
            created_at=msg.created_at,
        )

    def update_ticket_status(self, ticket_id: str, status: str, current_user: User) -> SupportTicketResponse:
        ticket = self.ticket_repo.get_ticket(ticket_id)
        if not ticket:
            raise NotFoundException("Ticket not found")

        # Customers can only close their own tickets
        if current_user.role != "admin":
            if ticket.user_id != current_user.id:
                raise NotFoundException("Ticket not found")
            if status != "closed":
                raise ForbiddenException("Customers can only close tickets")

        old_status = ticket.status
        self.ticket_repo.update_status(ticket, status, assigned_to=current_user.id if current_user.role == "admin" else None)

        if self.notification_repo and ticket.user_id != current_user.id:
            self.notification_repo.create(
                user_id=ticket.user_id,
                title=f"Support ticket {status}",
                body=f"Your ticket #{ticket.id[:8]} was marked as {status}.",
                type_="support_ticket",
            )
            self.notification_repo.db.commit()

        if self.audit_service:
            try:
                self.audit_service.create(
                    actor=current_user,
                    action="ticket.status_update",
                    entity="support_ticket",
                    entity_id=ticket.id,
                    details=f"Status: {old_status} -> {status}",
                )
            except Exception:
                pass

        return self._to_response(ticket)

    def list_admin_tickets(
        self,
        current_user: User,
        status: Optional[str] = None,
        category: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedTickets:
        if current_user.role != "admin":
            raise ForbiddenException("Admin access required")
        skip = (page - 1) * page_size
        items, total = self.ticket_repo.list_all(status=status, category=category, skip=skip, limit=page_size)
        return PaginatedTickets(
            items=[self._to_response(t) for t in items],
            total=total,
            page=page,
            page_size=page_size,
        )
