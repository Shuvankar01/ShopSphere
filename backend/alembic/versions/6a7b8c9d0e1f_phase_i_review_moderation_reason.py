"""Phase I: add moderation_reason to reviews table

Revision ID: 6a7b8c9d0e1f
Revises: 4e6f8a2c1d3b
Create Date: 2026-11-05 00:00:00.000000

Adds a nullable moderation_reason text column to the reviews table so
administrators can record why a review was approved or rejected.
Additive only — no existing data is modified.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "6a7b8c9d0e1f"
down_revision: Union[str, None] = "4e6f8a2c1d3b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "reviews",
        sa.Column("moderation_reason", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("reviews", "moderation_reason")
