"""INR pricing contract, optional review text/images, catalog requests

Revision ID: b7f2c9d4e6a1
Revises: a5364838f320
Create Date: 2026-11-04 10:00:00.000000

One-time data migration
-----------------------
Before this revision the catalog stored USD-ish amounts where `price` was the
list price and `discount_price` (when present) was the selling price. This
revision establishes the INR contract:

    price               = selling price in INR
    mrp                 = original/list price in INR (nullable)
    discount_percentage = derived saving (nullable)
    discount_price      = legacy input column only; NULL for new/updated rows

Existing rows are converted exactly once at the documented fixed rate
`83.00` INR per legacy unit. There is no runtime FX and no repeated
conversion. Historical order snapshots are intentionally left untouched.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "b7f2c9d4e6a1"
down_revision: Union[str, None] = "a5364838f320"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

LEGACY_USD_TO_INR = "83.00"


def upgrade() -> None:
    # --- pricing columns -------------------------------------------------
    op.add_column("products", sa.Column("mrp", sa.Numeric(10, 2), nullable=True))
    op.add_column(
        "products", sa.Column("discount_percentage", sa.Numeric(5, 2), nullable=True)
    )

    # --- one-time legacy conversion -------------------------------------
    # Single statement per row set so the temporary legacy discount_price and
    # the new selling price never coexist in a constraint-violating state.
    op.execute(
        f"""
        UPDATE products
        SET price = ROUND(
                (CASE WHEN discount_price IS NOT NULL THEN discount_price ELSE price END)
                * {LEGACY_USD_TO_INR}, 2),
            mrp = CASE
                WHEN discount_price IS NOT NULL THEN ROUND(price * {LEGACY_USD_TO_INR}, 2)
                ELSE NULL
            END,
            discount_price = NULL
        """
    )
    op.execute(
        """
        UPDATE products
        SET discount_percentage = ROUND(((mrp - price) / mrp) * 100, 2)
        WHERE mrp IS NOT NULL AND mrp > price
        """
    )
    # Defensive: never leave an invalid MRP <= selling price behind.
    op.execute("UPDATE products SET mrp = NULL WHERE mrp IS NOT NULL AND mrp <= price")

    # --- pricing constraints / indexes ----------------------------------
    op.create_check_constraint(
        "ck_product_mrp_gt_price", "products", "mrp IS NULL OR mrp > price"
    )
    op.create_check_constraint(
        "ck_product_discount_pct_range",
        "products",
        "discount_percentage IS NULL OR "
        "(discount_percentage >= 0 AND discount_percentage <= 100)",
    )
    op.create_index("ix_products_mrp", "products", ["mrp"])

    # --- review text is optional (stars-only / image-only reviews) -------
    op.alter_column(
        "reviews",
        "comment",
        existing_type=sa.Text(),
        nullable=True,
    )

    # --- seller category/brand requests ---------------------------------
    op.create_table(
        "catalog_requests",
        sa.Column("id", sa.String(), nullable=False),
        sa.Column("request_type", sa.String(length=20), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("normalized_name", sa.String(length=100), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("requested_by", sa.String(), nullable=False),
        sa.Column("reviewed_by", sa.String(), nullable=True),
        sa.Column("review_note", sa.Text(), nullable=True),
        sa.Column("created_category_id", sa.String(), nullable=True),
        sa.Column("created_brand_id", sa.String(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()
        ),
        sa.ForeignKeyConstraint(["created_brand_id"], ["brands.id"]),
        sa.ForeignKeyConstraint(["created_category_id"], ["categories.id"]),
        sa.ForeignKeyConstraint(["requested_by"], ["users.id"]),
        sa.ForeignKeyConstraint(["reviewed_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint(
            "request_type IN ('category', 'brand')",
            name="ck_catalog_request_type",
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="ck_catalog_request_status",
        ),
    )
    op.create_index(
        op.f("ix_catalog_requests_id"), "catalog_requests", ["id"], unique=False
    )
    op.create_index(
        op.f("ix_catalog_requests_normalized_name"),
        "catalog_requests",
        ["normalized_name"],
        unique=False,
    )
    op.create_index(
        op.f("ix_catalog_requests_requested_by"),
        "catalog_requests",
        ["requested_by"],
        unique=False,
    )
    op.create_index(
        op.f("ix_catalog_requests_status"), "catalog_requests", ["status"], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_catalog_requests_status"), table_name="catalog_requests")
    op.drop_index(
        op.f("ix_catalog_requests_requested_by"), table_name="catalog_requests"
    )
    op.drop_index(
        op.f("ix_catalog_requests_normalized_name"), table_name="catalog_requests"
    )
    op.drop_index(op.f("ix_catalog_requests_id"), table_name="catalog_requests")
    op.drop_table("catalog_requests")

    op.execute("UPDATE reviews SET comment = '' WHERE comment IS NULL")
    op.alter_column(
        "reviews",
        "comment",
        existing_type=sa.Text(),
        nullable=False,
    )

    op.drop_index("ix_products_mrp", table_name="products")
    op.drop_constraint("ck_product_discount_pct_range", "products", type_="check")
    op.drop_constraint("ck_product_mrp_gt_price", "products", type_="check")

    # Best-effort reversal of the documented fixed rate. The legacy split
    # between list and selling price cannot be reconstructed for rows created
    # under the INR contract.
    op.execute(
        f"""
        UPDATE products
        SET price = ROUND(price / {LEGACY_USD_TO_INR}, 2),
            mrp = NULL,
            discount_percentage = NULL,
            discount_price = NULL
        """
    )
    op.drop_column("products", "discount_percentage")
    op.drop_column("products", "mrp")
