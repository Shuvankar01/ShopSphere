"""Phase 20I: organize categories into 9-department two-level hierarchy

Revision ID: 9e5f6a7b8c9d
Revises: 8d4e5f6a7b8c
Create Date: 2026-12-20 19:30:00.000000

Additive, idempotent, data-preserving migration:
- Preserves every existing category ID, name, and product association.
- Never deletes category or product records in upgrade().
- Creates missing top-level departments ('Electronics & Computers',
  'Clothing & Fashion', 'Books & Education', plus any of the other 6
  departments missing on minimal databases) and 'Kids'' Clothing'.
- Re-parents existing categories into the approved two-level structure.
- Soft-deactivates legacy smoke-test root rows ('SmokeCat*') without deletion.
- Populates unique URL-friendly slugs only where slug IS NULL.
"""

from __future__ import annotations

import re
import uuid

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = "9e5f6a7b8c9d"
down_revision = "8d4e5f6a7b8c"
branch_labels = None
depends_on = None

# Stable deterministic namespace UUIDs for newly created taxonomy rows
_NS = uuid.UUID("c4a8d9e2-201e-4b7a-9c5d-112233445566")

DEPARTMENTS = [
    (
        "Electronics & Computers",
        "electronics-and-computers",
        "Laptops, audio, smartphones, monitors and smart devices",
    ),
    (
        "Clothing & Fashion",
        "clothing-and-fashion",
        "Men's, women's and kids' apparel, hoodies, jeans and everyday wear",
    ),
    (
        "Footwear",
        "footwear",
        "Sneakers, running shoes, casual footwear and sandals",
    ),
    (
        "Bags & Accessories",
        "bags-and-accessories",
        "Backpacks, wallets, sunglasses, travel gear and everyday carry",
    ),
    (
        "Home & Kitchen",
        "home-and-kitchen",
        "Cookware, kitchen appliances and modern living essentials",
    ),
    (
        "Sports & Fitness",
        "sports-and-fitness",
        "Cricket, football, outdoor gear and fitness equipment",
    ),
    (
        "Beauty & Personal Care",
        "beauty-and-personal-care",
        "Skincare, hair care and everyday personal essentials",
    ),
    (
        "Grocery",
        "grocery",
        "Pantry staples, beverages and everyday snacks",
    ),
    (
        "Books & Education",
        "books-and-education",
        "Fiction, programming, study guides and learning essentials",
    ),
]

# Child name -> target department name (strictly two levels)
CHILD_TO_PARENT = {
    # Electronics & Computers
    "Audio": "Electronics & Computers",
    "Computer Accessories": "Electronics & Computers",
    "Computers": "Electronics & Computers",
    "Electronics": "Electronics & Computers",
    "Laptops": "Electronics & Computers",
    "Monitors": "Electronics & Computers",
    "Networking": "Electronics & Computers",
    "Smartphones": "Electronics & Computers",
    "Smartwatches": "Electronics & Computers",
    "Storage": "Electronics & Computers",
    "Technology": "Electronics & Computers",
    # Clothing & Fashion
    "Clothing": "Clothing & Fashion",
    "Fashion": "Clothing & Fashion",
    "Hoodies": "Clothing & Fashion",
    "Jeans": "Clothing & Fashion",
    "Men's Clothing": "Clothing & Fashion",
    "Shirts": "Clothing & Fashion",
    "T-Shirts": "Clothing & Fashion",
    "Women's Clothing": "Clothing & Fashion",
    "Kids' Clothing": "Clothing & Fashion",
    # Footwear
    "Casual Shoes": "Footwear",
    "Running Shoes": "Footwear",
    "Sandals": "Footwear",
    "Sneakers": "Footwear",
    # Bags & Accessories
    "Accessories": "Bags & Accessories",
    "Backpacks": "Bags & Accessories",
    "Sunglasses": "Bags & Accessories",
    "Travel Accessories": "Bags & Accessories",
    "Wallets": "Bags & Accessories",
    # Home & Kitchen
    "Cookware": "Home & Kitchen",
    "Home Accessories": "Home & Kitchen",
    "Kitchen Appliances": "Home & Kitchen",
    # Sports & Fitness
    "Cricket": "Sports & Fitness",
    "Fitness Equipment": "Sports & Fitness",
    "Football": "Sports & Fitness",
    "Outdoor": "Sports & Fitness",
    # Beauty & Personal Care
    "Hair Care": "Beauty & Personal Care",
    "Personal Care": "Beauty & Personal Care",
    "Skincare": "Beauty & Personal Care",
    # Grocery
    "Beverages": "Grocery",
    "Snacks": "Grocery",
    "Staples": "Grocery",
    # Books & Education
    "Books": "Books & Education",
    "Education": "Books & Education",
    "Fiction": "Books & Education",
    "Programming": "Books & Education",
}

SMOKE_CATS = ["SmokeCat", "SmokeCat2133", "SmokeCat2145", "SmokeCat2221"]

NEW_CHILDREN = [
    ("Kids' Clothing", "kids-clothing", "Apparel and essentials for kids", "Clothing & Fashion"),
]

# Previous parent names for reversible downgrade on shopsphere seed taxonomy
PREVIOUS_PARENT_FOR_DOWNGRADE = {
    "Computers": None,
    "Electronics": None,
    "Clothing": None,
    "Fashion": None,
    "Books": None,
    "Technology": "Books",
    "Accessories": "Electronics",
}


def _slugify(name: str) -> str:
    slug = name.strip().lower().replace("&", " and ").replace("'", "")
    slug = re.sub(r"[^a-z0-9]+", "-", slug)
    slug = re.sub(r"-+", "-", slug).strip("-")
    return slug or "category"


def _unique_slug(base: str, used: set[str]) -> str:
    candidate = base
    n = 2
    while candidate in used:
        candidate = f"{base}-{n}"
        n += 1
    used.add(candidate)
    return candidate


def _deterministic_id(key: str) -> str:
    return str(uuid.uuid5(_NS, f"shopsphere-cat:{key}"))


def upgrade() -> None:
    bind = op.get_bind()

    # Load existing categories
    existing_rows = bind.execute(
        sa.text("SELECT id, name, slug, parent_id, is_active FROM categories")
    ).fetchall()
    by_name_lower = {r.name.strip().lower(): r for r in existing_rows}
    used_slugs = {r.slug for r in existing_rows if r.slug}

    dept_ids: dict[str, str] = {}

    # 1. Ensure all 9 top-level departments exist (preserving existing rows & IDs)
    for dept_name, dept_slug, dept_desc in DEPARTMENTS:
        existing = by_name_lower.get(dept_name.lower())
        if existing:
            dept_ids[dept_name] = existing.id
            slug_to_set = existing.slug or _unique_slug(dept_slug, used_slugs)
            bind.execute(
                sa.text(
                    "UPDATE categories "
                    "SET parent_id = NULL, is_active = TRUE, slug = :slug "
                    "WHERE id = :id"
                ),
                {"id": existing.id, "slug": slug_to_set},
            )
        else:
            new_id = _deterministic_id(dept_slug)
            slug_to_set = _unique_slug(dept_slug, used_slugs)
            bind.execute(
                sa.text(
                    "INSERT INTO categories (id, name, slug, description, parent_id, is_active) "
                    "VALUES (:id, :name, :slug, :description, NULL, TRUE)"
                ),
                {
                    "id": new_id,
                    "name": dept_name,
                    "slug": slug_to_set,
                    "description": dept_desc,
                },
            )
            dept_ids[dept_name] = new_id

    # 2. Ensure genuinely missing child categories exist (Kids' Clothing)
    for child_name, child_slug, child_desc, parent_name in NEW_CHILDREN:
        if child_name.lower() not in by_name_lower:
            new_id = _deterministic_id(child_slug)
            slug_to_set = _unique_slug(child_slug, used_slugs)
            bind.execute(
                sa.text(
                    "INSERT INTO categories (id, name, slug, description, parent_id, is_active) "
                    "VALUES (:id, :name, :slug, :description, :parent_id, TRUE)"
                ),
                {
                    "id": new_id,
                    "name": child_name,
                    "slug": slug_to_set,
                    "description": child_desc,
                    "parent_id": dept_ids[parent_name],
                },
            )

    # 3. Re-parent existing child categories cleanly into the two-level hierarchy
    refreshed_rows = bind.execute(
        sa.text("SELECT id, name, slug, parent_id FROM categories")
    ).fetchall()
    for row in refreshed_rows:
        target_parent_name = CHILD_TO_PARENT.get(row.name)
        if target_parent_name and target_parent_name in dept_ids:
            target_parent_id = dept_ids[target_parent_name]
            if row.id != target_parent_id and row.parent_id != target_parent_id:
                bind.execute(
                    sa.text("UPDATE categories SET parent_id = :pid WHERE id = :id"),
                    {"pid": target_parent_id, "id": row.id},
                )

    # 4. Soft-deactivate legacy smoke-test root rows (preserve rows & product links)
    for smoke_name in SMOKE_CATS:
        bind.execute(
            sa.text("UPDATE categories SET is_active = FALSE WHERE name = :name"),
            {"name": smoke_name},
        )

    # 5. Populate unique slugs only where slug IS NULL
    all_rows = bind.execute(
        sa.text("SELECT id, name, slug FROM categories ORDER BY name")
    ).fetchall()
    for row in all_rows:
        if not row.slug:
            slug = _unique_slug(_slugify(row.name), used_slugs)
            bind.execute(
                sa.text("UPDATE categories SET slug = :slug WHERE id = :id"),
                {"slug": slug, "id": row.id},
            )


def downgrade() -> None:
    bind = op.get_bind()
    rows = bind.execute(sa.text("SELECT id, name FROM categories")).fetchall()
    id_by_name = {r.name: r.id for r in rows}

    # 1. Reactivate smoke-test categories
    for smoke_name in SMOKE_CATS:
        bind.execute(
            sa.text("UPDATE categories SET is_active = TRUE WHERE name = :name"),
            {"name": smoke_name},
        )

    # 2. Restore previous parent relationships
    for cat_name, prev_parent_name in PREVIOUS_PARENT_FOR_DOWNGRADE.items():
        if cat_name in id_by_name:
            prev_pid = id_by_name.get(prev_parent_name) if prev_parent_name else None
            bind.execute(
                sa.text("UPDATE categories SET parent_id = :pid WHERE id = :id"),
                {"pid": prev_pid, "id": id_by_name[cat_name]},
            )

    # 3. Remove newly inserted deterministic rows only if unreferenced
    removable_ids = [
        _deterministic_id("kids-clothing"),
        _deterministic_id("books-and-education"),
        _deterministic_id("clothing-and-fashion"),
        _deterministic_id("electronics-and-computers"),
    ]
    for cid in removable_ids:
        prod_count = bind.execute(
            sa.text("SELECT COUNT(*) FROM products WHERE category_id = :id"),
            {"id": cid},
        ).scalar()
        child_count = bind.execute(
            sa.text("SELECT COUNT(*) FROM categories WHERE parent_id = :id"),
            {"id": cid},
        ).scalar()
        if (prod_count or 0) == 0 and (child_count or 0) == 0:
            bind.execute(
                sa.text("DELETE FROM categories WHERE id = :id"),
                {"id": cid},
            )
