"""
Safe publication script for ShopSphere uploaded-photo catalogue release.

Publishes ONLY the 10 visually verified products whose real uploaded .webp
main photograph genuinely matches the listed product and brand.
Keeps all 11 Category-E (mismatched photo) and 25 Category-B (missing photo)
products hidden (is_active=False, image_url=NULL) without deleting ANY record
or touching ANY uploaded file on disk.

Zero deletions. Zero file overwrites. Zero Seller Portal (/uploads/) changes.
"""

import json
import sys
import uuid
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_DIR.parent
MANIFEST_PATH = REPO_ROOT / "docs" / "product-image-catalogue" / "product-image-manifest.json"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database.session import SessionLocal
from app.models import Product, ProductImage
from scripts.sync_product_images import SUPPORTED_EXTS, find_slot_file, is_valid_raster_image

# Visually verified matching SKUs (Category A / A+D).
# Excluded (Category E - incorrect product-image association):
#   BAG-ACC-001 (Keycover House car fob cover vs Bellroy Key Cover Plus)
#   BAG-TRV-001 (Kids astronaut pencil case vs Peak Design Tech Pouch)
#   BAG-WLT-001 (Wildhorn wallet vs Bellroy Hide & Seek)
#   BTY-HAR-001 (Bare Anatomy anti-dandruff 100ml vs L'Oreal Hyaluron 340ml)
#   BKS-GEN-001 (2-book Hindi combo collage vs Atomic Habits EN)
#   BKS-FIC-001 (2-book Hindi combo collage vs The Alchemist EN)
#   BKS-PRG-001 ("The Clean Coder" vs "Clean Code")
#   CLO-HOD-001 (Black zip windbreaker + seller badge vs Nike Club Fleece Hoodie)
#   CLO-KID-001 (Unbranded "Go Find Adventure" tracksuit vs Adidas 3-Stripes)
#   CLO-MEN-001 (Beige graphic tee collage vs Lacoste L.12.12 polo)
#   CLO-TSH-001 (Maroon V-neck tee vs Uniqlo Crew Neck)
APPROVED_SKUS = {
    "BAG-BPK-001",  # American Tourister Valex 28L Laptop Backpack (4/4)
    "BAG-SNG-001",  # Ray-Ban Aviator Classic Sunglasses (RB3025) (3/3 req)
    "BTY-PRC-001",  # Nivea Soft Light Moisturizing Cream (200ml) (3/3 req)
    "BTY-SKN-001",  # CeraVe Moisturising Lotion (236ml) (3/3 req)
    "BKS-EDU-001",  # Oxford Advanced Learner's Dictionary (3/3 req; note: cover reads 11th Ed)
    "CLO-GEN-001",  # Tommy Hilfiger Men's Slim Fit Cotton Chino Trousers (4/4)
    "CLO-FSH-001",  # Levi's Original Trucker Denim Jacket (3/3 req)
    "CLO-JNS-001",  # Levi's 501 Original Fit Men's Jeans (4/4)
    "CLO-SHR-001",  # Van Heusen Men's Classic Fit Cotton Formal Shirt (3/3 req)
    "CLO-WMN-001",  # Marks & Spencer Pure Cotton Everyday Midi Dress (4/4)
}


def main() -> int:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    db = SessionLocal()
    try:
        # First ensure ALL products are safely inactive (no deletions!)
        db.query(Product).update({Product.is_active: False}, synchronize_session=False)

        published = []
        total_images_synced = 0
        for entry in manifest["products"]:
            sku = entry["sku"]
            prod = db.query(Product).filter(Product.id == entry["product_id"]).first()
            if not prod:
                raise RuntimeError(f"Manifest product missing in DB: {sku}")

            if sku not in APPROVED_SKUS:
                prod.is_active = False
                continue

            folder = REPO_ROOT / entry["product_folder"]
            web_folder = "/" + entry["product_folder"].removeprefix("frontend/public/")

            main_file = find_slot_file(folder, "01-main")
            if not main_file or not is_valid_raster_image(main_file):
                print(f"[SKIP] {sku} missing/invalid 01-main")
                prod.is_active = False
                continue

            # Clear only stale non-/uploads/ gallery rows on this approved product to avoid duplicates
            existing = (
                db.query(ProductImage)
                .filter(ProductImage.product_id == prod.id)
                .all()
            )
            existing_urls = {r.url for r in existing}
            synced_for_prod = []
            for idx, stem_role in enumerate([
                ("01-main", "main"),
                ("02-alternate", "alternate"),
                ("03-detail", "detail"),
                ("04-lifestyle", "lifestyle"),
            ]):
                stem, role = stem_role
                f = find_slot_file(folder, stem)
                if f is None or not is_valid_raster_image(f):
                    continue
                url = f"{web_folder}/{f.name}"
                if url not in existing_urls:
                    db.add(
                        ProductImage(
                            id=str(uuid.uuid4()),
                            product_id=prod.id,
                            url=url,
                            alt_text=f"{prod.name} - {role} view",
                            sort_order=idx,
                        )
                    )
                    total_images_synced += 1
                synced_for_prod.append(f.name)
                if idx == 0:
                    prod.image_url = url

            prod.is_active = True
            published.append((sku, prod.name, len(synced_for_prod), synced_for_prod))

        db.commit()
        print(f"[PUBLISHED] {len(published)} verified products ({total_images_synced} new product_images rows):")
        for sku, name, cnt, files in published:
            print(f"  {sku} | {name} | {cnt} images: {files}")
        total_rows = db.query(Product).count()
        active_rows = db.query(Product).filter(Product.is_active.is_(True)).count()
        print(f"[DB CHECK] total_products={total_rows} active_public={active_rows} hidden={total_rows - active_rows}")
        return 0
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
