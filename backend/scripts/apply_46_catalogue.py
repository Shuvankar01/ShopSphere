"""
Controlled correction script: simplify ShopSphere public catalogue to
EXACTLY 1 recognizable real-world public product per active leaf category
(46 active public products across 9 departments / 46 leaf categories).

SAFETY GUARANTEES:
- NEVER deletes ANY product, order, cart, wishlist, variant, category, or inventory record.
- Marks non-representative products (and legacy SmokeCat* products) as is_active=False.
- Selects 1 existing unreferenced product row per leaf category to update in place
  (preserving its stable product_id and avoiding any order_item/cart_item mutations!).
- Upserts real Brand rows without deleting or modifying existing brands.
- Clears mrp/discount_percentage on the 46 public products (no invented discounts!).
- Leaves rating=None, review_count=0, image_url=None (no fabricated ratings or photos!).
- Fully transactional (--dry-run rolls back cleanly; --apply commits atomically).

Usage (from backend/):
  python scripts/apply_46_catalogue.py --dry-run
  python scripts/apply_46_catalogue.py --apply
"""

import argparse
import json
import re
import sys
import uuid
from decimal import Decimal
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import func
from app.database.session import SessionLocal
from app.models import (  # noqa: F401
    Brand,
    CartItem,
    Category,
    Inventory,
    OrderItem,
    Product,
    ProductImage,
    ProductVariant,
    User,
    WishlistItem,
)
from scripts.catalogue_46_real import PRODUCTS_46


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (text or "").lower().strip())
    return s.strip("-") or "item"


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply 46-product public catalogue safely.")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if not args.dry_run and not args.apply:
        parser.error("Specify --dry-run or --apply")

    db = SessionLocal()
    try:
        cats = db.query(Category).filter(Category.is_active.is_(True)).all()
        cat_map = {c.id: c for c in cats}
        parent_ids = {c.parent_id for c in cats if c.parent_id}
        leaves = sorted([c for c in cats if c.id not in parent_ids], key=lambda c: c.slug or c.name)

        assert len(leaves) == 46, f"Expected 46 active leaf categories, found {len(leaves)}"

        # Identify products with order/cart/wishlist references so we NEVER mutate historical links
        oi_pids = {r[0] for r in db.query(OrderItem.product_id).distinct().all()}
        ci_pids = {r[0] for r in db.query(CartItem.product_id).distinct().all()}
        wi_pids = {r[0] for r in db.query(WishlistItem.product_id).distinct().all()}
        protected_pids = oi_pids | ci_pids | wi_pids

        # Ensure seller exists
        seller = (
            db.query(User)
            .filter(User.role == "seller", User.status == "active", User.full_name == "Demo Seller")
            .first()
            or db.query(User).filter(User.role == "admin", User.status == "active").first()
        )
        if not seller:
            raise RuntimeError("No active Demo Seller or Admin found.")

        # Map existing brands (case-insensitive)
        existing_brands = {b.name.lower(): b for b in db.query(Brand).all()}
        brands_created = []

        def get_or_create_brand(name: str) -> Brand:
            key = name.lower()
            if key in existing_brands:
                return existing_brands[key]
            b = Brand(
                id=str(uuid.uuid4()),
                name=name,
                description=f"{name} — real-world catalogue brand",
                is_active=True,
            )
            db.add(b)
            db.flush()
            existing_brands[key] = b
            brands_created.append(name)
            return b

        # First, free up SKUs/slugs that could collide across updated rows by checking conflicts
        all_products = db.query(Product).all()
        used_skus = {p.sku for p in all_products if p.sku}
        used_slugs = {p.slug for p in all_products if p.slug}

        # Group existing products per leaf category
        by_leaf: dict[str, list[Product]] = {lf.id: [] for lf in leaves}
        for p in all_products:
            if p.category_id in by_leaf:
                by_leaf[p.category_id].append(p)

        selected_ids = set()
        deactivated_log = []
        updated_log = []

        # Pass 1: deactivate ALL products first in memory (will re-activate exactly 46!)
        # Actually, better to pick the 46 rows first, then deactivate the rest so we log cleanly.
        plan = []
        for lf in leaves:
            lf_slug = lf.slug or slugify(lf.name)
            spec = PRODUCTS_46.get(lf_slug)
            if not spec:
                raise RuntimeError(f"Missing PRODUCTS_46 definition for leaf '{lf_slug}'")

            candidates = by_leaf[lf.id]
            # Prefer an already-selected product matching the target SKU (for idempotency!),
            # else an unreferenced product with fewest variants so we keep history pristine.
            exact_match = next((p for p in candidates if p.sku == spec["sku"]), None)
            if exact_match:
                chosen = exact_match
            else:
                unprotected = [p for p in candidates if p.id not in protected_pids]
                if not unprotected:
                    raise RuntimeError(f"No unprotected product candidate in leaf '{lf_slug}'")
                # Prefer deterministic choice (oldest/first by SKU then name)
                unprotected.sort(key=lambda p: (0 if p.sku else 1, p.sku or "", p.name))
                chosen = unprotected[0]

            selected_ids.add(chosen.id)
            plan.append((lf, lf_slug, chosen, spec))

        # Avoid unique SKU/slug collision on non-selected legacy rows (append -ARCH if a deactivated row holds the exact target SKU!)
        target_skus = {spec["sku"] for _, _, _, spec in plan}
        target_slugs = {slugify(spec["name"]) for _, _, _, spec in plan}
        for p in all_products:
            if p.id not in selected_ids:
                if p.sku in target_skus:
                    old_sku = p.sku
                    p.sku = f"{old_sku}-ARCH-{p.id[:4].upper()}"
                    db.flush()
                if p.slug in target_slugs:
                    old_slug = p.slug
                    p.slug = f"{old_slug}-arch-{p.id[:4]}"
                    db.flush()

        # Pass 2: deactivate all non-selected products (including legacy SmokeCat* active products!)
        for p in all_products:
            if p.id not in selected_ids:
                if p.is_active:
                    p.is_active = False
                    cat_obj = cat_map.get(p.category_id)
                    reason = (
                        "inactive_legacy_category"
                        if cat_obj is None
                        else f"superseded_by_single_product_policy ({cat_obj.slug})"
                    )
                    deactivated_log.append(
                        {"id": p.id, "name": p.name, "sku": p.sku, "reason": reason}
                    )

        db.flush()

        # Pass 3: update the 46 chosen rows with authoritative real-world product metadata
        for lf, lf_slug, chosen, spec in plan:
            brand = get_or_create_brand(spec["brand"])
            desired_slug = slugify(spec["name"])
            if chosen.slug != desired_slug:
                # Guarantee uniqueness
                if db.query(Product).filter(Product.slug == desired_slug, Product.id != chosen.id).first():
                    desired_slug = f"{desired_slug}-{lf_slug}"
            chosen.name = spec["name"]
            chosen.slug = desired_slug
            chosen.sku = spec["sku"]
            chosen.brand_id = brand.id
            chosen.seller_id = seller.id
            chosen.price = Decimal(str(spec["price"])).quantize(Decimal("0.01"))
            chosen.mrp = None
            chosen.discount_percentage = None
            chosen.discount_price = None
            chosen.stock = int(spec["stock"])
            chosen.short_description = spec["short_desc"]
            chosen.description = spec["full_desc"]
            chosen.highlights = json.dumps(spec["highlights"], ensure_ascii=False)
            chosen.specifications = json.dumps(spec["specs"], ensure_ascii=False)
            chosen.image_url = None
            chosen.rating = None
            chosen.review_count = 0
            chosen.is_active = True

            # Deactivate old unrelated variants on the reused row (NEVER delete!)
            for pv in db.query(ProductVariant).filter(ProductVariant.product_id == chosen.id).all():
                pv.is_active = False

            # Ensure matching Inventory row exists & matches stock safely
            inv = db.query(Inventory).filter(Inventory.product_id == chosen.id).first()
            if inv:
                if inv.reserved_stock <= int(spec["stock"]):
                    inv.physical_stock = int(spec["stock"])
            else:
                db.add(
                    Inventory(
                        id=str(uuid.uuid4()),
                        product_id=chosen.id,
                        physical_stock=int(spec["stock"]),
                        reserved_stock=0,
                        low_stock_threshold=5,
                    )
                )

            updated_log.append(
                {
                    "product_id": chosen.id,
                    "sku": chosen.sku,
                    "name": chosen.name,
                    "brand": spec["brand"],
                    "category": lf.name,
                    "category_slug": lf_slug,
                    "slug": chosen.slug,
                    "price": float(chosen.price),
                }
            )

        db.flush()

        # Verify exact invariants before commit!
        active_total = db.query(func.count(Product.id)).filter(Product.is_active.is_(True)).scalar()
        total_rows = db.query(func.count(Product.id)).scalar()
        assert active_total == 46, f"Invariant failed: active_total={active_total} (expected 46)"
        for lf in leaves:
            c = db.query(func.count(Product.id)).filter(Product.category_id == lf.id, Product.is_active.is_(True)).scalar()
            assert c == 1, f"Invariant failed: leaf {lf.slug} has {c} active products (expected 1)"

        # Save audit report to scratch
        out_path = Path(r"C:\Users\shuva\.gemini\antigravity\brain\13fdbb7c-d962-4c8b-9241-00e082e4743a\scratch\apply_46_log.json")
        out_path.write_text(
            json.dumps(
                {
                    "mode": "dry-run" if args.dry_run else "apply",
                    "total_rows_preserved": total_rows,
                    "active_public_products": active_total,
                    "deactivated_this_run": len(deactivated_log),
                    "brands_created": brands_created,
                    "selected_46": updated_log,
                    "deactivated_products": deactivated_log,
                },
                indent=2,
                ensure_ascii=False,
            ),
            encoding="utf-8",
        )

        if args.dry_run:
            db.rollback()
            print(f"[DRY-RUN OK] Preserved {total_rows} rows. Public active={active_total} (1 per 46 leaves). Would deactivate {len(deactivated_log)}. New brands={len(brands_created)}: {brands_created}")
        else:
            db.commit()
            print(f"[APPLY OK] Preserved {total_rows} rows. Public active={active_total} (1 per 46 leaves). Deactivated {len(deactivated_log)}. New brands={len(brands_created)}: {brands_created}")
        return 0
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
