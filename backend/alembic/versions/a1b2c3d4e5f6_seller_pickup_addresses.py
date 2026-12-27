"""Add seller_pickup_addresses table and order_items pickup snapshot columns.

Revision ID: a1b2c3d4e5f6
Revises: 9e5f6a7b8c9d
Create Date: 2026-12-24
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = "9e5f6a7b8c9d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "seller_pickup_addresses",
        sa.Column("id", sa.String(), nullable=False),
        sa.Column("seller_id", sa.String(), nullable=False),
        sa.Column("label", sa.String(length=60), nullable=False, server_default="Warehouse"),
        sa.Column("contact_name", sa.String(length=120), nullable=False),
        sa.Column("phone", sa.String(length=30), nullable=False),
        sa.Column("line1", sa.String(length=255), nullable=False),
        sa.Column("line2", sa.String(length=255), nullable=True),
        sa.Column("city", sa.String(length=100), nullable=False),
        sa.Column("state", sa.String(length=100), nullable=True),
        sa.Column("postal_code", sa.String(length=20), nullable=False),
        sa.Column("country", sa.String(length=100), nullable=False, server_default="India"),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True),
        sa.ForeignKeyConstraint(["seller_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_seller_pickup_addresses_id", "seller_pickup_addresses", ["id"], unique=False)
    op.create_index("ix_seller_pickup_addresses_seller_id", "seller_pickup_addresses", ["seller_id"], unique=False)

    op.add_column(
        "order_items",
        sa.Column("pickup_address_id", sa.String(), nullable=True),
    )
    op.add_column(
        "order_items",
        sa.Column("pickup_address_snapshot", sa.Text(), nullable=True),
    )
    op.create_index("ix_order_items_pickup_address_id", "order_items", ["pickup_address_id"], unique=False)
    op.create_foreign_key(
        "fk_order_items_pickup_address_id",
        "order_items",
        "seller_pickup_addresses",
        ["pickup_address_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint("fk_order_items_pickup_address_id", "order_items", type_="foreignkey")
    op.drop_index("ix_order_items_pickup_address_id", table_name="order_items")
    op.drop_column("order_items", "pickup_address_snapshot")
    op.drop_column("order_items", "pickup_address_id")
    op.drop_index("ix_seller_pickup_addresses_seller_id", table_name="seller_pickup_addresses")
    op.drop_index("ix_seller_pickup_addresses_id", table_name="seller_pickup_addresses")
    op.drop_table("seller_pickup_addresses")
