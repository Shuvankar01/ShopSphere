"""One-time, idempotent repair of stored product image URLs.

The catalog originally stored ``.jpg`` paths whose files were fake SVGs (or did
not exist), plus two ``/uploads/*.png`` rows pointing at placeholder copies.
This script aligns existing databases with the real local SVG assets:

* ``/images/products/**.jpg`` -> ``/images/products/**.svg``
* the two legacy placeholder products -> their real local illustrations
* removes ``/uploads/...`` gallery rows whose file is absent from
  ``settings.UPLOAD_DIR`` (stale test/placeholder artifacts)

It only rewrites URLs; it never writes or copies image files.

Usage (from ``backend/``)::

    python scripts/migrate_image_urls.py
"""

from __future__ import annotations

import os
from pathlib import Path
import sys

from sqlalchemy import text

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from app.core.config import settings
from app.database.session import SessionLocal

LEGACY_PLACEHOLDERS = {
    "Smartphone X": "/images/products/electronics/smartphone-x.svg",
    "Cotton T-Shirt": "/images/products/fashion/cotton-tshirt.svg",
}


def _svg_url(url: str) -> str:
    if url.lower().endswith(".jpg"):
        return f"{url[:-4]}.svg"
    return url


def main() -> None:
    db = SessionLocal()
    try:
        product_updates = 0
        rows = db.execute(
            text("SELECT id, name, image_url FROM products WHERE image_url IS NOT NULL")
        ).fetchall()
        for product_id, name, url in rows:
            new_url = LEGACY_PLACEHOLDERS.get(name, _svg_url(url))
            if new_url != url:
                db.execute(
                    text("UPDATE products SET image_url = :url WHERE id = :id"),
                    {"url": new_url, "id": product_id},
                )
                product_updates += 1

        image_updates = 0
        image_deletes = 0
        rows = db.execute(text("SELECT id, url FROM product_images")).fetchall()
        for image_id, url in rows:
            if not url:
                continue
            if url.startswith("/uploads/"):
                filename = Path(url).name
                if not (settings.UPLOAD_DIR / filename).exists():
                    db.execute(
                        text("DELETE FROM product_images WHERE id = :id"),
                        {"id": image_id},
                    )
                    image_deletes += 1
                continue
            new_url = _svg_url(url)
            if new_url != url:
                db.execute(
                    text("UPDATE product_images SET url = :url WHERE id = :id"),
                    {"url": new_url, "id": image_id},
                )
                image_updates += 1

        db.commit()
        print(
            "Image URL migration complete: "
            f"{product_updates} products, {image_updates} gallery rows updated, "
            f"{image_deletes} stale upload rows removed"
        )
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
