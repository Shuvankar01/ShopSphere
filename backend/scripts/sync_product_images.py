"""
Idempotent product-image manifest generator, validator, and DB sync tool for ShopSphere.

Architecture (46-product single-product-per-leaf-category catalogue):
  - 9 parent departments
  - 46 active leaf categories
  - 46 public catalogue products (1 per leaf)
  - 3 required image slots + 1 optional slot per product = 138 required / 184 max

Directory pattern:
  frontend/public/images/products/{department-slug}/{category-slug}/{product-slug}/

Standard filenames (also accepts .jpg, .jpeg, .png with valid raster signatures):
  01-main.webp       (required — primary front / hero view)
  02-alternate.webp  (required — alternate angle / rear / side view)
  03-detail.webp     (required — close-up material / feature / port detail)
  04-lifestyle.webp  (optional — real-world / in-use context)

Safety guarantees:
  - --check is strictly read-only.
  - --create-folders never overwrites existing content.
  - --apply validates raster image magic bytes, preserves unrelated DB records,
    never touches Seller Portal uploads (backend/uploads/), never overwrites
    existing DB URLs unless --overwrite is explicitly passed, and runs inside
    a single transaction.
  - DO NOT run --apply until authentic photographs have been uploaded.

Usage (from backend/):
  python scripts/sync_product_images.py --generate-docs
  python scripts/sync_product_images.py --check
  python scripts/sync_product_images.py --create-folders
  python scripts/sync_product_images.py --apply
"""

import argparse
import json
import re
import sys
import uuid
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_DIR.parent
PUBLIC_IMG_ROOT = REPO_ROOT / "frontend" / "public" / "images"
PRODUCT_IMG_ROOT = PUBLIC_IMG_ROOT / "products"
DOCS_DIR = REPO_ROOT / "docs" / "product-image-catalogue"
MANIFEST_PATH = DOCS_DIR / "product-image-manifest.json"
GUIDE_PATH = DOCS_DIR / "PRODUCT_IMAGE_UPLOAD_GUIDE.md"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database.session import SessionLocal
from app.models import Brand, Category, Product, ProductImage
from scripts.catalogue_46_real import PRODUCTS_46

SUPPORTED_EXTS = (".webp", ".jpg", ".jpeg", ".png")

STANDARD_SLOTS = [
    ("01-main", "main", True, "Primary front or three-quarter product photograph"),
    ("02-alternate", "alternate", True, "Different angle, rear, or side view of the same model"),
    ("03-detail", "detail", True, "Close-up of material, ports, buttons, label, or design detail"),
    ("04-lifestyle", "lifestyle", False, "Optional real-world, worn, or in-use photograph"),
]

CATEGORY_ROLE_NOTES: dict[str, dict[str, str]] = {
    "clothing": {"main": "Front view", "alternate": "Rear view", "detail": "Fabric/stitching close-up", "lifestyle": "Worn/styled lifestyle view"},
    "fashion": {"main": "Front view", "alternate": "Rear view", "detail": "Denim/hardware detail", "lifestyle": "Worn/styled lifestyle view"},
    "hoodies": {"main": "Front view", "alternate": "Rear view", "detail": "Fleece/hood/logo detail", "lifestyle": "Worn/styled lifestyle view"},
    "jeans": {"main": "Front view", "alternate": "Rear pockets view", "detail": "Button fly & denim weave detail", "lifestyle": "Worn/styled lifestyle view"},
    "kids-clothing": {"main": "Front set view", "alternate": "Back set view", "detail": "Stripes/fabric detail", "lifestyle": "Styled lifestyle view"},
    "mens-clothing": {"main": "Front view", "alternate": "Back view", "detail": "Collar/piqué fabric detail", "lifestyle": "Worn/styled lifestyle view"},
    "shirts": {"main": "Front view", "alternate": "Back view", "detail": "Collar/cuff/weave detail", "lifestyle": "Worn/styled lifestyle view"},
    "t-shirts": {"main": "Front view", "alternate": "Back view", "detail": "Neckline & jersey weave detail", "lifestyle": "Worn/styled lifestyle view"},
    "womens-clothing": {"main": "Front view", "alternate": "Back view", "detail": "Fabric/hem detail", "lifestyle": "Worn/styled lifestyle view"},
    "casual-shoes": {"main": "Side profile", "alternate": "Top-down view", "detail": "Sole & suede close-up", "lifestyle": "On-foot lifestyle view"},
    "running-shoes": {"main": "Side profile", "alternate": "Top-down view", "detail": "Outsole & knit mesh close-up", "lifestyle": "On-foot/running view"},
    "sandals": {"main": "Side profile", "alternate": "Top-down view", "detail": "Strap/sole detail", "lifestyle": "Casual worn view"},
    "sneakers": {"main": "Side profile", "alternate": "Top-down view", "detail": "Heel tab/cupsole detail", "lifestyle": "On-foot lifestyle view"},
    "kitchen-appliances": {"main": "Front view", "alternate": "Alternate / side view", "detail": "Control panel / carafe detail", "lifestyle": "Kitchen counter in-use view"},
}


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (text or "").lower().strip())
    return s.strip("-") or "item"


def is_valid_raster_image(path: Path) -> bool:
    try:
        head = path.read_bytes()[:16]
    except OSError:
        return False
    if len(head) < 12:
        return False
    if head.startswith(b"\x89PNG\r\n\x1a\n") and path.suffix.lower() == ".png":
        return True
    if head.startswith(b"\xff\xd8\xff") and path.suffix.lower() in (".jpg", ".jpeg"):
        return True
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP" and path.suffix.lower() == ".webp":
        return True
    return False


def find_slot_file(folder: Path, stem: str) -> Path | None:
    for ext in SUPPORTED_EXTS:
        cand = folder / f"{stem}{ext}"
        if cand.exists() and cand.is_file():
            return cand
    return None


def load_public_catalogue(db):
    cats = db.query(Category).filter(Category.is_active.is_(True)).all()
    cat_map = {c.id: c for c in cats}
    parent_ids = {c.parent_id for c in cats if c.parent_id}

    def root_of(cat: Category) -> Category:
        seen = set()
        cur = cat
        while cur.parent_id and cur.parent_id in cat_map and cur.id not in seen:
            seen.add(cur.id)
            cur = cat_map[cur.parent_id]
        return cur

    products = (
        db.query(Product)
        .filter(Product.is_active.is_(True))
        .order_by(Product.name.asc())
        .all()
    )
    brands = {b.id: b.name for b in db.query(Brand).all()}
    pimgs_by_pid: dict[str, list[ProductImage]] = defaultdict(list)
    for pi in db.query(ProductImage).order_by(ProductImage.sort_order.asc()).all():
        pimgs_by_pid[pi.product_id].append(pi)

    entries = []
    for p in products:
        cat = cat_map.get(p.category_id)
        if not cat:
            continue
        dept = root_of(cat)
        dept_slug = dept.slug or slugify(dept.name)
        cat_slug = cat.slug or slugify(cat.name)
        prod_slug = p.slug or slugify(p.name)

        product_folder = f"frontend/public/images/products/{dept_slug}/{cat_slug}/{prod_slug}"
        product_folder_abs = REPO_ROOT / product_folder
        web_folder = f"/images/products/{dept_slug}/{cat_slug}/{prod_slug}"

        existing_rows = pimgs_by_pid.get(p.id, [])
        existing_urls = [r.url for r in existing_rows]
        if p.image_url and p.image_url not in existing_urls:
            existing_urls.insert(0, p.image_url)

        role_notes = CATEGORY_ROLE_NOTES.get(cat_slug, {})
        image_slots = []
        uploaded_req = 0
        uploaded_opt = 0
        for idx, (stem, role, required, default_desc) in enumerate(STANDARD_SLOTS):
            expected_filename = f"{stem}.webp"
            found = find_slot_file(product_folder_abs, stem) if product_folder_abs.exists() else None
            existing_url = existing_urls[idx] if idx < len(existing_urls) else None

            if found is not None:
                valid = is_valid_raster_image(found)
                status = "uploaded" if valid else "invalid_file_format"
                actual_filename = found.name
                actual_url = f"{web_folder}/{found.name}"
                if valid:
                    if required:
                        uploaded_req += 1
                    else:
                        uploaded_opt += 1
            elif existing_url:
                status = "missing_db_file"
                actual_filename = expected_filename
                actual_url = existing_url
            else:
                status = "pending"
                actual_filename = expected_filename
                actual_url = f"{web_folder}/{expected_filename}"

            image_slots.append(
                {
                    "filename": actual_filename,
                    "role": role,
                    "description": role_notes.get(role, default_desc),
                    "required": required,
                    "upload_status": status,
                    "expected_url": actual_url,
                    "existing_url": existing_url,
                }
            )

        meta = PRODUCTS_46.get(cat_slug, {})
        search_primary = meta.get("search_primary") or f"{p.name} official product images"
        search_secondary = meta.get("search_secondary") or f"{p.name} alternate angle and detail photo"

        entries.append(
            {
                "product_id": p.id,
                "sku": p.sku,
                "product_name": p.name,
                "brand": brands.get(p.brand_id),
                "model_number": meta.get("model_number"),
                "department": dept.name,
                "department_slug": dept_slug,
                "category": cat.name,
                "category_slug": cat_slug,
                "product_slug": prod_slug,
                "product_folder": product_folder,
                "uploaded_required": uploaded_req,
                "uploaded_optional": uploaded_opt,
                "image_slots": image_slots,
                "image_search": {
                    "primary": search_primary,
                    "secondary": search_secondary,
                },
            }
        )

    entries.sort(key=lambda e: (e["department"], e["category"], e["product_name"]))
    return entries, cats, parent_ids


def write_docs(entries):
    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    req_slots = sum(1 for e in entries for s in e["image_slots"] if s["required"])
    opt_slots = sum(1 for e in entries for s in e["image_slots"] if not s["required"])
    up_req = sum(e["uploaded_required"] for e in entries)
    up_opt = sum(e["uploaded_optional"] for e in entries)

    manifest = {
        "schema_version": "2.0",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "catalogue_policy": "1 public product per active leaf category; 3 required + 1 optional image slot",
        "image_root": "frontend/public/images/products",
        "supported_formats": list(SUPPORTED_EXTS),
        "recommended_resolution": "1200x1200",
        "summary": {
            "total_departments": len({e["department_slug"] for e in entries}),
            "total_active_leaf_categories": len({e["category_slug"] for e in entries}),
            "total_public_products": len(entries),
            "required_images_per_product": 3,
            "optional_images_per_product": 1,
            "required_image_slots": req_slots,
            "optional_image_slots": opt_slots,
            "max_image_slots": req_slots + opt_slots,
            "uploaded_required_images": up_req,
            "uploaded_optional_images": up_opt,
            "pending_required_slots": req_slots - up_req,
            "pending_optional_slots": opt_slots - up_opt,
        },
        "products": entries,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    # Build matching README (Sections 1-8)
    by_dept: dict[str, list[dict]] = defaultdict(list)
    for e in entries:
        by_dept[e["department"]].append(e)

    lines = [
        "# ShopSphere — Product Image Upload Guide",
        "",
        "This guide matches `docs/product-image-catalogue/product-image-manifest.json` exactly. **No product photographs have been uploaded yet — all 138 required slots and 46 optional slots are currently `pending`.**",
        "",
        "---",
        "",
        "## Section 1 — Overview",
        "",
        "| Metric | Count |",
        "| :--- | ---: |",
        f"| Departments | {manifest['summary']['total_departments']} |",
        f"| Active leaf categories | {manifest['summary']['total_active_leaf_categories']} |",
        f"| Public products (1 per leaf category) | {manifest['summary']['total_public_products']} |",
        f"| Required images per product | {manifest['summary']['required_images_per_product']} |",
        f"| Optional additional image per product | {manifest['summary']['optional_images_per_product']} |",
        f"| **Required image slots** | **{req_slots}** |",
        f"| Optional image slots | {opt_slots} |",
        f"| **Maximum image slots** | **{req_slots + opt_slots}** |",
        f"| Currently uploaded photographs | {up_req + up_opt} |",
        f"| Pending required slots | {req_slots - up_req} |",
        "",
        "*(All other historical product records remain safely preserved in PostgreSQL with `is_active = false` so no orders, carts, inventory history, or seller relationships were lost.)*",
        "",
        "---",
        "",
        "## Section 2 — How to Find Authentic Product Photographs",
        "",
        "Use each product's exact name, brand, model number, and recommended search phrase listed in Section 4.",
        "",
        "Source priority:",
        "1. Manufacturer official websites.",
        "2. Official brand product pages.",
        "3. Authorised retailer listings.",
        "4. Reputable product catalogues.",
        "",
        "Always confirm the photograph matches the **exact model** listed — never use a similar-looking substitute, and never duplicate one photo under multiple filenames.",
        "",
        "---",
        "",
        "## Section 3 — Exact Folder Structure",
        "",
        "```text",
        "frontend/",
        "  public/",
        "    images/",
        "      products/",
        "        {department-slug}/",
        "          {category-slug}/",
        "            {product-slug}/",
        "              01-main.webp       # required (primary front/hero view)",
        "              02-alternate.webp  # required (alternate/rear/side view)",
        "              03-detail.webp     # required (close-up feature/material detail)",
        "              04-lifestyle.webp  # optional (real-world/in-use view)",
        "```",
        "",
        "Example:",
        "```text",
        "frontend/public/images/products/electronics-and-computers/computer-accessories/logitech-m185-wireless-mouse/",
        "  01-main.webp",
        "  02-alternate.webp",
        "  03-detail.webp",
        "  04-lifestyle.webp",
        "```",
        "",
        "---",
        "",
        "## Section 4 — Complete 46-Product Upload Checklist",
        "",
    ]

    for dept_name in sorted(by_dept.keys()):
        d_items = by_dept[dept_name]
        lines.append(f"### {dept_name} ({len(d_items)} categories / {len(d_items)} products)")
        lines.append("")
        for e in d_items:
            lines.append(f"#### {e['category']} — {e['product_name']}")
            lines.append(f"- **Brand:** {e['brand'] or '—'} · **SKU:** `{e['sku']}` · **Product ID:** `{e['product_id']}`")
            lines.append(f"- **Search (primary):** `{e['image_search']['primary']}`")
            lines.append(f"- **Search (secondary):** `{e['image_search']['secondary']}`")
            lines.append(f"- **Folder:** `{e['product_folder']}/`")
            for s in e["image_slots"]:
                req_label = "Required" if s["required"] else "Optional"
                lines.append(f"  - [ ] `{s['filename']}` — **{s['role']}** ({req_label}: {s['description']}) — status: `{s['upload_status']}`")
            lines.append("")

    lines.extend(
        [
            "---",
            "",
            "## Section 5 — Image Quality Requirements",
            "",
            "- Use genuine product photographs matching the exact model.",
            "- Prefer **WebP** (`.webp`). `.jpg`, `.jpeg`, and `.png` (transparency only) are also accepted.",
            "- Aim for sharp, high-resolution images (~`1200 × 1200 px`, `1:1` square framing where practical).",
            "- Preserve natural product proportions (do not stretch or crop off product edges).",
            "- Avoid watermarks, shopping-page screenshots, and promotional text overlays.",
            "- Avoid collages unless specifically intended for that slot.",
            "- Keep lighting and background framing consistent across products.",
            "",
            "---",
            "",
            "## Section 6 — Upload & Synchronization Procedure",
            "",
            "All commands are verified scripts under `backend/scripts/`:",
            "",
            "1. **Create empty folders** (optional; never overwrites existing files):",
            "   ```powershell",
            "   Set-Location backend",
            "   .venv\\Scripts\\python.exe scripts\\sync_product_images.py --create-folders",
            "   ```",
            "2. **Collect and save your real photographs** into each product's exact folder using `01-main.webp`, `02-alternate.webp`, `03-detail.webp`, and optional `04-lifestyle.webp`.",
            "3. **Read-only validation** (checks formats, signatures, missing slots, and stray files; makes ZERO database writes):",
            "   ```powershell",
            "   .venv\\Scripts\\python.exe scripts\\sync_product_images.py --check",
            "   ```",
            "4. **Database synchronization** *(run ONLY AFTER you have uploaded real photographs and `--check` reports valid files)*:",
            "   ```powershell",
            "   .venv\\Scripts\\python.exe scripts\\sync_product_images.py --apply",
            "   ```",
            "5. **Refresh manifest and this guide** to update upload statuses:",
            "   ```powershell",
            "   .venv\\Scripts\\python.exe scripts\\sync_product_images.py --generate-docs",
            "   ```",
            "",
            "---",
            "",
            "## Section 7 — Missing Image Handling",
            "",
            "- **0 images uploaded:** Product card and PDP show an honest neutral *\"Image currently unavailable\"* state (no fake photos, no broken icons). The PDP displays the 3 required + 1 optional planned slots.",
            "- **1 image (`01-main`) uploaded:** Displays as the primary card and PDP hero image.",
            "- **2 images (`01-main`, `02-alternate`) uploaded:** Hero image + 2-thumbnail gallery (card swaps on hover).",
            "- **3 required images uploaded:** Full required gallery (`main`, `alternate`, `detail`).",
            "- **4 images uploaded:** Complete gallery including the optional `lifestyle` image.",
            "",
            "---",
            "",
            "## Section 8 — Public Catalogue vs. Seller Portal Uploads",
            "",
            "- **Public catalogue photographs (this guide):** Manually collected and placed under `frontend/public/images/products/{department-slug}/{category-slug}/{product-slug}/`.",
            "- **Seller-uploaded photographs:** Uploaded through the Seller Portal UI (`POST /api/products/{id}/images`) and stored separately inside `backend/uploads/` (ignored by Git).",
            "- `sync_product_images.py` strictly reads `frontend/public/images/products/` and **never** modifies or deletes Seller Portal files under `backend/uploads/`.",
            "",
            "---",
            "",
            "### Preserved Non-Product Assets",
            "Never delete: `frontend/public/images/categories/*.jpg` (all 9 department photos), `frontend/public/favicon.svg`, `frontend/public/images/placeholders/product.jpg`, or any screenshot under `docs/screenshots/` and `docs/reports/screenshots/`.",
            "",
        ]
    )
    GUIDE_PATH.write_text("\n".join(lines), encoding="utf-8")
    return manifest["summary"]


def main() -> int:
    parser = argparse.ArgumentParser(description="Manage 46-product image manifest and safe DB sync.")
    parser.add_argument("--generate-docs", action="store_true")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--create-folders", action="store_true")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--overwrite", action="store_true")
    args = parser.parse_args()
    if not any([args.generate_docs, args.check, args.create_folders, args.apply]):
        parser.error("Specify at least one of --generate-docs, --check, --create-folders, --apply")

    db = SessionLocal()
    try:
        entries, _, _ = load_public_catalogue(db)

        if args.create_folders:
            created = 0
            for e in entries:
                d = REPO_ROOT / e["product_folder"]
                if not d.exists():
                    d.mkdir(parents=True, exist_ok=True)
                    created += 1
            print(f"[FOLDERS] Created {created} empty product folders (existing content untouched).")

        if args.generate_docs:
            summary = write_docs(entries)
            print(f"[DOCS OK] {summary}")

        if args.check:
            counts = defaultdict(int)
            known_files = set()
            for e in entries:
                folder = REPO_ROOT / e["product_folder"]
                for s in e["image_slots"]:
                    counts[s["upload_status"]] += 1
                    if s["upload_status"] == "uploaded":
                        known_files.add((folder / s["filename"]).resolve())
            unassociated = []
            if PRODUCT_IMG_ROOT.exists():
                for f in PRODUCT_IMG_ROOT.rglob("*"):
                    if f.is_file() and f.resolve() not in known_files:
                        unassociated.append(f.relative_to(REPO_ROOT).as_posix())
            print(
                f"[CHECK] products={len(entries)} uploaded={counts['uploaded']} "
                f"pending={counts['pending']} missing_db_file={counts['missing_db_file']} "
                f"invalid_format={counts['invalid_file_format']} unassociated={len(unassociated)}"
            )

        if args.apply:
            synced_products = 0
            synced_slots = 0
            for e in entries:
                uploaded = [s for s in e["image_slots"] if s["upload_status"] == "uploaded"]
                if not uploaded:
                    continue
                prod = db.query(Product).filter(Product.id == e["product_id"]).first()
                if not prod:
                    continue
                existing_rows = (
                    db.query(ProductImage)
                    .filter(ProductImage.product_id == prod.id)
                    .order_by(ProductImage.sort_order.asc())
                    .all()
                )
                by_order = {r.sort_order: r for r in existing_rows}
                changed = False
                for idx, s in enumerate(e["image_slots"]):
                    if s["upload_status"] != "uploaded":
                        continue
                    url = s["expected_url"]
                    if url.startswith("/uploads/"):
                        continue  # Never touch Seller Portal uploads
                    alt = f"{prod.name} - {s['role']} view"
                    row = by_order.get(idx)
                    if row:
                        if args.overwrite and not row.url.startswith("/uploads/") and row.url != url:
                            row.url = url
                            row.alt_text = alt
                            changed = True
                            synced_slots += 1
                    else:
                        db.add(
                            ProductImage(
                                id=str(uuid.uuid4()),
                                product_id=prod.id,
                                url=url,
                                alt_text=alt,
                                sort_order=idx,
                            )
                        )
                        changed = True
                        synced_slots += 1
                    if idx == 0 and (not prod.image_url or (args.overwrite and not prod.image_url.startswith("/uploads/"))):
                        if prod.image_url != url:
                            prod.image_url = url
                            changed = True
                if changed:
                    synced_products += 1
            db.commit()
            print(f"[APPLY OK] Synced {synced_slots} slots across {synced_products} products.")
        return 0
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
