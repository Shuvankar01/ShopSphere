"""Support Ticket repository for persistence and queries."""
from __future__ import annotations

from typing import List, Optional, Tuple
from sqlalchemy import desc
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.ticket import SupportTicket, TicketMessage
from app.models.user import User


class TicketRepository:
    def __init__(self, db: Session):
        self.db = db

    def create_ticket(
        self,
        user_id: str,
        subject: str,
        category: str,
        initial_message: str,
        order_id: Optional[str] = None,
        priority: str = "normal",
        attachment_url: Optional[str] = None,
    ) -> SupportTicket:
        ticket = SupportTicket(
            user_id=user_id,
            subject=subject,
            category=category,
            order_id=order_id,
            priority=priority,
            status="open",
        )
        self.db.add(ticket)
        self.db.flush()

        msg = TicketMessage(
            ticket_id=ticket.id,
            sender_id=user_id,
            sender_role="customer",
            message=initial_message,
            attachment_url=attachment_url,
        )
        self.db.add(msg)
        self.db.commit()
        self.db.refresh(ticket)
        return ticket

    def get_ticket(self, ticket_id: str) -> Optional[SupportTicket]:
        return (
            self.db.query(SupportTicket)
            .options(
                joinedload(SupportTicket.user),
                joinedload(SupportTicket.assigned_agent),
                selectinload(SupportTicket.messages).joinedload(TicketMessage.sender),
            )
            .filter(SupportTicket.id == ticket_id)
            .first()
        )

    def list_for_user(self, user_id: str) -> List[SupportTicket]:
        return (
            self.db.query(SupportTicket)
            .options(
                joinedload(SupportTicket.user),
                selectinload(SupportTicket.messages).joinedload(TicketMessage.sender),
            )
            .filter(SupportTicket.user_id == user_id)
            .order_by(desc(SupportTicket.updated_at))
            .all()
        )

    def list_all(
        self,
        status: Optional[str] = None,
        category: Optional[str] = None,
        skip: int = 0,
        limit: int = 50,
    ) -> Tuple[List[SupportTicket], int]:
        query = self.db.query(SupportTicket).options(
            joinedload(SupportTicket.user),
            joinedload(SupportTicket.assigned_agent),
            selectinload(SupportTicket.messages).joinedload(TicketMessage.sender),
        )
        if status:
            query = query.filter(SupportTicket.status == status)
        if category:
            query = query.filter(SupportTicket.category == category)
        total = query.count()
        items = query.order_by(desc(SupportTicket.updated_at)).offset(skip).limit(limit).all()
        return items, total

    def add_message(
        self,
        ticket: SupportTicket,
        sender_id: str,
        sender_role: str,
        message: str,
        attachment_url: Optional[str] = None,
    ) -> TicketMessage:
        msg = TicketMessage(
            ticket_id=ticket.id,
            sender_id=sender_id,
            sender_role=sender_role,
            message=message,
            attachment_url=attachment_url,
        )
        self.db.add(msg)
        # Re-open or update ticket timestamp
        if sender_role == "customer" and ticket.status in ("resolved", "closed"):
            ticket.status = "open"
        self.db.commit()
        self.db.refresh(msg)
        return msg

    def update_status(self, ticket: SupportTicket, status: str, assigned_to: Optional[str] = None) -> SupportTicket:
        ticket.status = status
        if assigned_to is not None:
            ticket.assigned_to = assigned_to
        self.db.commit()
        self.db.refresh(ticket)
        return ticket
