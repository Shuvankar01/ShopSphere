"""Phase D/E/F governance: user account status, seller applications, category slug

Revision ID: 4e6f8a2c1d3b
Revises: d9e4b7c1f2a3
Create Date: 2026-11-05 00:00:00.000000

Additive, non-destructive migration:
- users gain account-governance columns: status (active/suspended/deactivated),
  status_reason, status_changed_at, status_changed_by. Existing rows are
  backfilled to status='active'. is_active stays synchronized with status.
- categories gain a nullable unique slug column (auto-generated on write).
- seller_applications table added for the dedicated seller application workflow
  (not_applied -> pending -> approved / rejected). One pending application per
  user is enforced with a partial unique index.

No existing rows are deleted; all changes are additive.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "4e6f8a2c1d3b"
down_revision: Union[str, None] = "d9e4b7c1f2a3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # --- users: account governance columns --------------------------------
    op.add_column(
        "users",
        sa.Column("status", sa.String(length=20), nullable=False, server_default="active"),
    )
    op.add_column(
        "users",
        sa.Column("status_reason", sa.Text(), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("status_changed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("status_changed_by", sa.String(), nullable=True),
    )
    op.create_foreign_key(
        "fk_users_status_changed_by_users",
        "users",
        "users",
        ["status_changed_by"],
        ["id"],
    )
    op.create_check_constraint(
        "ck_users_status_valid",
        "users",
        "status IN ('active', 'suspended', 'deactivated')",
    )
    op.create_index("ix_users_status", "users", ["status"], unique=False)

    # Backfill existing rows to 'active' (server_default only covers new rows).
    op.execute("UPDATE users SET status = 'active' WHERE status IS NULL")

    # --- categories: slug column ------------------------------------------
    op.add_column(
        "categories",
        sa.Column("slug", sa.String(length=100), nullable=True, unique=True, index=True),
    )

    # --- seller_applications table ----------------------------------------
    op.create_table(
        "seller_applications",
        sa.Column("id", sa.String(), nullable=False),
        sa.Column("user_id", sa.String(), nullable=False, index=True),
        sa.Column("store_name", sa.String(length=200), nullable=False),
        sa.Column("business_name", sa.String(length=200), nullable=True),
        sa.Column("contact_email", sa.String(length=255), nullable=False),
        sa.Column("contact_phone", sa.String(length=50), nullable=True),
        sa.Column("address", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False, default="pending",
                  index=True),
        sa.Column("admin_reason", sa.Text(), nullable=True),
        sa.Column("reviewed_by", sa.String(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True),
                  server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True),
                  server_default=sa.func.now(), onupdate=sa.func.now(), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewed_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint(
            "status IN ('not_applied', 'pending', 'approved', 'rejected')",
            name="ck_seller_application_status",
        ),
    )
    op.create_index(
        "ux_seller_applications_user_pending",
        "seller_applications",
        ["user_id"],
        unique=True,
        postgresql_where=sa.text("status = 'pending'"),
    )


def downgrade() -> None:
    op.drop_index("ux_seller_applications_user_pending", table_name="seller_applications")
    op.drop_index(op.f("ix_seller_applications_user_id"), table_name="seller_applications")
    op.drop_table("seller_applications")

    op.drop_index("ix_users_status", table_name="users")
    op.drop_constraint("ck_users_status_valid", "users", type_="check")
    op.drop_constraint("fk_users_status_changed_by_users", "users", type_="foreignkey")
    op.drop_column("users", "status_changed_by")
    op.drop_column("users", "status_changed_at")
    op.drop_column("users", "status_reason")
    op.drop_column("users", "status")

    op.drop_column("categories", "slug")
