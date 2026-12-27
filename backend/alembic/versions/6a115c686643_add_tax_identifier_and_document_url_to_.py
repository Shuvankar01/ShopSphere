"""add tax_identifier and document_url to seller_applications

Revision ID: 6a115c686643
Revises: 0e0b399b565a
Create Date: 2026-11-21 20:02:29.555739

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '6a115c686643'
down_revision: Union[str, None] = '0e0b399b565a'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('seller_applications', sa.Column('tax_identifier', sa.String(length=100), nullable=True))
    op.add_column('seller_applications', sa.Column('document_url', sa.String(length=1000), nullable=True))


def downgrade() -> None:
    op.drop_column('seller_applications', 'document_url')
    op.drop_column('seller_applications', 'tax_identifier')
