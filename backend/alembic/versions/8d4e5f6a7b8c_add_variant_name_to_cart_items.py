"""add variant_name snapshot to cart_items for deletion safety

Revision ID: 8d4e5f6a7b8c
Revises: 7b229c8e11a4
Create Date: 2026-11-23 16:30:00.000000

"""
import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = "8d4e5f6a7b8c"
down_revision = "7b229c8e11a4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("cart_items", sa.Column("variant_name", sa.String(200), nullable=True))


def downgrade() -> None:
    op.drop_column("cart_items", "variant_name")
