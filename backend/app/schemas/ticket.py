"""Support ticket schemas for customer trust and support layer."""
from __future__ import annotations

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


TICKET_CATEGORIES = {"order", "return", "payment", "product", "account", "general"}
TICKET_STATUSES = {"open", "in_progress", "resolved", "closed"}
TICKET_PRIORITIES = {"low", "normal", "high", "urgent"}


class TicketMessageCreate(BaseModel):
    message: str = Field(min_length=1, max_length=5000)
    attachment_url: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("message")
    @classmethod
    def clean_message(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Message cannot be blank")
        return cleaned

    @field_validator("attachment_url")
    @classmethod
    def validate_attachment(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            v = v.strip()
            if not v:
                return None
            if not (v.startswith("/uploads/") or v.startswith("https://") or v.startswith("http://")):
                raise ValueError("Attachment URL must be an uploaded file or valid URL")
        return v


class TicketMessageResponse(BaseModel):
    id: str
    ticket_id: str
    sender_id: str
    sender_role: str
    sender_name: Optional[str] = None
    message: str
    attachment_url: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class SupportTicketCreate(BaseModel):
    subject: str = Field(min_length=3, max_length=200)
    category: str
    order_id: Optional[str] = None
    priority: str = "normal"
    initial_message: str = Field(min_length=1, max_length=5000)
    attachment_url: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("category")
    @classmethod
    def valid_category(cls, v: str) -> str:
        if v not in TICKET_CATEGORIES:
            raise ValueError(f"Category must be one of {sorted(TICKET_CATEGORIES)}")
        return v

    @field_validator("priority")
    @classmethod
    def valid_priority(cls, v: str) -> str:
        if v not in TICKET_PRIORITIES:
            raise ValueError(f"Priority must be one of {sorted(TICKET_PRIORITIES)}")
        return v


class SupportTicketStatusUpdate(BaseModel):
    status: str
    note: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("status")
    @classmethod
    def valid_status(cls, v: str) -> str:
        if v not in TICKET_STATUSES:
            raise ValueError(f"Status must be one of {sorted(TICKET_STATUSES)}")
        return v


class SupportTicketResponse(BaseModel):
    id: str
    user_id: str
    user_name: Optional[str] = None
    order_id: Optional[str] = None
    subject: str
    category: str
    status: str
    priority: str
    assigned_to: Optional[str] = None
    assigned_agent_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    messages: List[TicketMessageResponse] = []

    model_config = ConfigDict(from_attributes=True)


class PaginatedTickets(BaseModel):
    items: List[SupportTicketResponse]
    total: int
    page: int
    page_size: int
