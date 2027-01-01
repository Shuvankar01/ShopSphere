"""Phase 2: order tracking, delivery estimates, cancellation, richer returns

Revision ID: d9e4b7c1f2a3
Revises: b7f2c9d4e6a1
Create Date: 2026-11-04 12:00:00.000000

Additive, non-destructive migration:
- orders gain persisted delivery/cancellation timestamps (existing rows are
  backfilled once from their current timestamps; no orders are deleted).
- order_status_history gains the mock-logistics location/description fields.
- returns gain description/images/review/pickup timestamps and the `picked_up`
  state. The existing return-status check constraint is widened.

Historical order totals and item price snapshots are intentionally untouched.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "d9e4b7c1f2a3"
down_revision: Union[str, None] = "b7f2c9d4e6a1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # --- orders: persisted delivery/cancellation journey ------------------
    op.add_column(
        "orders",
        sa.Column("expected_delivery_date", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "orders", sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column(
        "orders", sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column("orders", sa.Column("cancellation_reason", sa.Text(), nullable=True))
    op.create_index(
        "ix_orders_expected_delivery_date",
        "orders",
        ["expected_delivery_date"],
        unique=False,
    )

    # One-time backfill for historical rows only. New orders store the estimate
    # computed at creation time; this is never recalculated on read.
    op.execute(
        """
        UPDATE orders
        SET expected_delivery_date = created_at + INTERVAL '5 days'
        WHERE expected_delivery_date IS NULL AND created_at IS NOT NULL
        """
    )
    op.execute(
        """
        UPDATE orders
        SET delivered_at = updated_at
        WHERE order_status = 'delivered' AND delivered_at IS NULL
        """
    )
    op.execute(
        """
        UPDATE orders
        SET cancelled_at = updated_at
        WHERE order_status = 'cancelled' AND cancelled_at IS NULL
        """
    )

    # --- order status history: grounded mock-logistics context -----------
    op.add_column(
        "order_status_history", sa.Column("location", sa.String(length=200), nullable=True)
    )
    op.add_column(
        "order_status_history",
        sa.Column("description", sa.String(length=500), nullable=True),
    )

    # --- returns: richer RMA flow ----------------------------------------
    op.add_column("returns", sa.Column("description", sa.Text(), nullable=True))
    op.add_column("returns", sa.Column("images_json", sa.Text(), nullable=True))
    op.add_column("returns", sa.Column("admin_note", sa.Text(), nullable=True))
    op.add_column("returns", sa.Column("reviewed_by", sa.String(), nullable=True))
    op.add_column(
        "returns", sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column(
        "returns", sa.Column("pickup_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column(
        "returns", sa.Column("received_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column(
        "returns", sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.create_foreign_key(
        "fk_returns_reviewed_by_users",
        "returns",
        "users",
        ["reviewed_by"],
        ["id"],
    )

    op.drop_constraint("ck_return_status", "returns", type_="check")
    op.create_check_constraint(
        "ck_return_status",
        "returns",
        "status IN ('requested', 'approved', 'rejected', 'picked_up', "
        "'received', 'completed', 'cancelled')",
    )


def downgrade() -> None:
    # Keep the data valid for the narrower constraint before reverting it.
    op.execute("UPDATE returns SET status = 'received' WHERE status = 'picked_up'")

    op.drop_constraint("ck_return_status", "returns", type_="check")
    op.create_check_constraint(
        "ck_return_status",
        "returns",
        "status IN ('requested', 'approved', 'rejected', 'received', "
        "'completed', 'cancelled')",
    )

    op.drop_constraint("fk_returns_reviewed_by_users", "returns", type_="foreignkey")
    op.drop_column("returns", "completed_at")
    op.drop_column("returns", "received_at")
    op.drop_column("returns", "pickup_at")
    op.drop_column("returns", "reviewed_at")
    op.drop_column("returns", "reviewed_by")
    op.drop_column("returns", "admin_note")
    op.drop_column("returns", "images_json")
    op.drop_column("returns", "description")

    op.drop_column("order_status_history", "description")
    op.drop_column("order_status_history", "location")

    op.drop_index("ix_orders_expected_delivery_date", table_name="orders")
    op.drop_column("orders", "cancellation_reason")
    op.drop_column("orders", "cancelled_at")
    op.drop_column("orders", "delivered_at")
    op.drop_column("orders", "expected_delivery_date")
