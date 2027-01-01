"""Service for owner-scoped seller pickup / dispatch addresses."""
from __future__ import annotations

import json
from typing import List

from sqlalchemy.orm import Session

from app.core.exceptions import ForbiddenException, NotFoundException
from app.models.order import OrderItem
from app.models.seller_pickup_address import SellerPickupAddress
from app.models.user import User
from app.schemas.seller_pickup_address import (
    SellerPickupAddressCreate,
    SellerPickupAddressUpdate,
)


def serialize_pickup_snapshot(addr: SellerPickupAddress) -> str:
    return json.dumps(
        {
            "id": addr.id,
            "label": addr.label,
            "contact_name": addr.contact_name,
            "phone": addr.phone,
            "line1": addr.line1,
            "line2": addr.line2,
            "city": addr.city,
            "state": addr.state,
            "postal_code": addr.postal_code,
            "country": addr.country,
        },
        sort_keys=True,
    )


class SellerPickupAddressService:
    def __init__(self, db: Session):
        self.db = db

    def _require_seller(self, user: User) -> None:
        if user.role not in ("seller", "admin"):
            raise ForbiddenException("Seller access required")

    def list_addresses(self, user: User) -> List[SellerPickupAddress]:
        self._require_seller(user)
        return (
            self.db.query(SellerPickupAddress)
            .filter(
                SellerPickupAddress.seller_id == user.id,
                SellerPickupAddress.is_active == True,  # noqa: E712
            )
            .order_by(
                SellerPickupAddress.is_default.desc(),
                SellerPickupAddress.created_at.desc(),
            )
            .all()
        )

    def get_owned(self, addr_id: str, user: User) -> SellerPickupAddress:
        self._require_seller(user)
        addr = (
            self.db.query(SellerPickupAddress)
            .filter(
                SellerPickupAddress.id == addr_id,
                SellerPickupAddress.is_active == True,  # noqa: E712
            )
            .first()
        )
        if not addr or addr.seller_id != user.id:
            raise NotFoundException("Pickup address not found")
        return addr

    def get_default_for_seller(self, seller_id: str) -> SellerPickupAddress | None:
        return (
            self.db.query(SellerPickupAddress)
            .filter(
                SellerPickupAddress.seller_id == seller_id,
                SellerPickupAddress.is_active == True,  # noqa: E712
            )
            .order_by(
                SellerPickupAddress.is_default.desc(),
                SellerPickupAddress.created_at.asc(),
            )
            .first()
        )

    def create_address(
        self, data: SellerPickupAddressCreate, user: User
    ) -> SellerPickupAddress:
        self._require_seller(user)
        existing = self.list_addresses(user)
        make_default = data.is_default or len(existing) == 0
        if make_default:
            (
                self.db.query(SellerPickupAddress)
                .filter(
                    SellerPickupAddress.seller_id == user.id,
                    SellerPickupAddress.is_active == True,  # noqa: E712
                )
                .update({"is_default": False}, synchronize_session=False)
            )
        addr = SellerPickupAddress(
            seller_id=user.id,
            label=data.label,
            contact_name=data.contact_name,
            phone=data.phone,
            line1=data.line1,
            line2=data.line2,
            city=data.city,
            state=data.state,
            postal_code=data.postal_code,
            country=data.country,
            is_default=make_default,
            is_active=True,
        )
        self.db.add(addr)
        self.db.commit()
        self.db.refresh(addr)
        return addr

    def update_address(
        self, addr_id: str, data: SellerPickupAddressUpdate, user: User
    ) -> SellerPickupAddress:
        addr = self.get_owned(addr_id, user)
        payload = data.model_dump(exclude_unset=True)
        make_default = payload.pop("is_default", None)
        for field, value in payload.items():
            setattr(addr, field, value)
        if make_default is True:
            (
                self.db.query(SellerPickupAddress)
                .filter(
                    SellerPickupAddress.seller_id == user.id,
                    SellerPickupAddress.id != addr.id,
                    SellerPickupAddress.is_active == True,  # noqa: E712
                )
                .update({"is_default": False}, synchronize_session=False)
            )
            addr.is_default = True
        self.db.commit()
        self.db.refresh(addr)
        return addr

    def set_default(self, addr_id: str, user: User) -> SellerPickupAddress:
        addr = self.get_owned(addr_id, user)
        (
            self.db.query(SellerPickupAddress)
            .filter(
                SellerPickupAddress.seller_id == user.id,
                SellerPickupAddress.id != addr.id,
                SellerPickupAddress.is_active == True,  # noqa: E712
            )
            .update({"is_default": False}, synchronize_session=False)
        )
        addr.is_default = True
        self.db.commit()
        self.db.refresh(addr)
        return addr

    def delete_address(self, addr_id: str, user: User) -> None:
        addr = self.get_owned(addr_id, user)
        in_use = (
            self.db.query(OrderItem.id)
            .filter(OrderItem.pickup_address_id == addr.id)
            .first()
            is not None
        )
        was_default = addr.is_default
        # Always soft-delete so historical order references and snapshots remain intact.
        addr.is_active = False
        addr.is_default = False
        if in_use:
            self.db.flush()
        if was_default:
            replacement = (
                self.db.query(SellerPickupAddress)
                .filter(
                    SellerPickupAddress.seller_id == user.id,
                    SellerPickupAddress.id != addr.id,
                    SellerPickupAddress.is_active == True,  # noqa: E712
                )
                .order_by(SellerPickupAddress.created_at.asc())
                .first()
            )
            if replacement:
                replacement.is_default = True
        self.db.commit()
