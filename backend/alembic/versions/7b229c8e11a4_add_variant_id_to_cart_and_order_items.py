"""add variant_id and option snapshots to cart_items and order_items

Revision ID: 7b229c8e11a4
Revises: 6a115c686643
Create Date: 2026-11-23 12:45:00.000000

"""
import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision = "7b229c8e11a4"
down_revision = "6a115c686643"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. cart_items: add nullable variant_id column referencing product_variants.id
    op.add_column("cart_items", sa.Column("variant_id", sa.String(), nullable=True))
    op.create_foreign_key(
        "fk_cart_items_variant_id",
        "cart_items",
        "product_variants",
        ["variant_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_cart_items_variant_id", "cart_items", ["variant_id"])

    # 2. order_items: add nullable variant_id and immutable snapshot columns
    op.add_column("order_items", sa.Column("variant_id", sa.String(), nullable=True))
    op.add_column("order_items", sa.Column("variant_name", sa.String(200), nullable=True))
    op.add_column("order_items", sa.Column("variant_sku", sa.String(100), nullable=True))
    op.add_column("order_items", sa.Column("variant_attributes", sa.Text(), nullable=True))
    op.create_foreign_key(
        "fk_order_items_variant_id",
        "order_items",
        "product_variants",
        ["variant_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_order_items_variant_id", "order_items", ["variant_id"])


def downgrade() -> None:
    # Reverse order_items additions
    op.drop_index("ix_order_items_variant_id", table_name="order_items")
    op.drop_constraint("fk_order_items_variant_id", "order_items", type_="foreignkey")
    op.drop_column("order_items", "variant_attributes")
    op.drop_column("order_items", "variant_sku")
    op.drop_column("order_items", "variant_name")
    op.drop_column("order_items", "variant_id")

    # Reverse cart_items additions
    op.drop_index("ix_cart_items_variant_id", table_name="cart_items")
    op.drop_constraint("fk_cart_items_variant_id", "cart_items", type_="foreignkey")
    op.drop_column("cart_items", "variant_id")
