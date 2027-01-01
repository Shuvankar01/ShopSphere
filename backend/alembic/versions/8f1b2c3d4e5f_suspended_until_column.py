"""Add suspended_until column to users for temporary suspension expiry

Revision ID: 8f1b2c3d4e5f
Revises: 6a7b8c9d0e1f
Create Date: 2026-11-05 00:00:00.000000

Adds a nullable suspended_until timestamp to the users table. When set and
status == 'suspended', the suspension automatically lapses at this time and
the account may log in again. NULL means no automatic expiry.

Additive only — no existing data is modified.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "8f1b2c3d4e5f"
down_revision: Union[str, None] = "6a7b8c9d0e1f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("suspended_until", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("users", "suspended_until")
