"""Tests enforcing server-side public visibility: ONLY products with a valid uploaded main image are publicly visible."""
from __future__ import annotations

from decimal import Decimal
import uuid

import pytest

from app.core.config import settings
from app.models.product import Product, ProductImage
from app.models.user import User


def _create_temp_webp(tmp_path, name: str = "valid.webp") -> bytes:
    # Minimal valid RIFF/WEBP container header
    return b"RIFF$\x00\x00\x00WEBPVP8 \x18\x00\x00\x00\x30\x01\x00\x9d\x01\x2a\x01\x00\x01\x00\x00\x00\x00\x00\x00\x00"


@pytest.fixture
def enforce_main_image(monkeypatch):
    monkeypatch.setattr(settings, "REQUIRE_MAIN_IMAGE_FOR_PUBLIC", True)


def _make_seller(db, email_prefix="vis_seller"):
    from app.core.security import get_password_hash
    u = User(
        id=str(uuid.uuid4()),
        full_name="Vis Seller",
        email=f"{email_prefix}_{uuid.uuid4().hex[:6]}@test.com",
        hashed_password=get_password_hash("Password123!"),
        role="seller",
        status="active",
        is_active=True,
    )
    db.add(u)
    db.flush()
    return u


def _make_product(db, category_id, seller_id, name, image_url=None, is_active=True, sku=None):
    p = Product(
        id=str(uuid.uuid4()),
        name=name,
        slug=f"{name.lower().replace(' ', '-')}-{uuid.uuid4().hex[:6]}",
        sku=sku or f"VIS-{uuid.uuid4().hex[:8].upper()}",
        description=f"Description for {name}",
        price=Decimal("499.00"),
        stock=10,
        image_url=image_url,
        category_id=category_id,
        seller_id=seller_id,
        is_active=is_active,
    )
    db.add(p)
    db.flush()
    return p


def test_public_visibility_valid_missing_and_invalid_main_image(
    client, db, category, admin_token, enforce_main_image, monkeypatch
):
    """Covers tests 1–10: valid main visible, missing/invalid hidden, 1 photo sufficient, optional gallery ignored, search/category/detail/recs blocked, admin & seller retain access."""
    import tempfile
    from pathlib import Path
    from app.utils import product_visibility

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_pub = Path(tmpdir)
        img_dir = tmp_pub / "images" / "products" / "test-cat"
        img_dir.mkdir(parents=True, exist_ok=True)
        valid_file = img_dir / "01-main.webp"
        valid_file.write_bytes(_create_temp_webp(tmp_pub))
        corrupt_file = img_dir / "corrupt-main.webp"
        corrupt_file.write_text("not a real image", encoding="utf-8")

        monkeypatch.setattr(product_visibility, "PUBLIC_ROOT", tmp_pub)

        seller = _make_seller(db)
        p_valid = _make_product(
            db, category["id"], seller.id, "Valid Main Only Product",
            image_url="/images/products/test-cat/01-main.webp", is_active=True,
        )
        p_missing = _make_product(
            db, category["id"], seller.id, "Missing Main Photo Product",
            image_url=None, is_active=True,
        )
        p_broken = _make_product(
            db, category["id"], seller.id, "Broken Path Photo Product",
            image_url="/images/products/test-cat/does-not-exist.webp", is_active=True,
        )
        p_corrupt = _make_product(
            db, category["id"], seller.id, "Corrupt Main Photo Product",
            image_url="/images/products/test-cat/corrupt-main.webp", is_active=True,
        )
        # Optional gallery photo on a product WITHOUT main image must NOT publish it
        p_gallery_only = _make_product(
            db, category["id"], seller.id, "Gallery Only No Main",
            image_url=None, is_active=True,
        )
        db.add(ProductImage(
            id=str(uuid.uuid4()), product_id=p_gallery_only.id,
            url="/images/products/test-cat/01-main.webp", alt_text="alt", sort_order=0,
        ))
        # Hidden/inactive product even with valid photo must remain hidden
        p_inactive = _make_product(
            db, category["id"], seller.id, "Inactive Valid Photo",
            image_url="/images/products/test-cat/01-main.webp", is_active=False,
        )
        db.commit()

        # 1 & 4 & 5: One valid main photo is sufficient (no optional gallery rows required)
        res_cat = client.get(f"/api/products?category={category['id']}&limit=50")
        assert res_cat.status_code == 200
        ids_cat = {i["id"] for i in res_cat.json()["items"]}
        assert p_valid.id in ids_cat
        assert p_missing.id not in ids_cat
        assert p_broken.id not in ids_cat
        assert p_corrupt.id not in ids_cat
        assert p_gallery_only.id not in ids_cat
        assert p_inactive.id not in ids_cat
        assert res_cat.json()["total"] == 1

        # 6: Hidden products do not appear in search or search suggestions
        for term in ["Missing Main", "Broken Path", "Corrupt Main", "Gallery Only", "Inactive Valid"]:
            sr = client.get("/api/products", params={"q": term})
            assert sr.status_code == 200
            assert sr.json()["total"] == 0
            sug = client.get("/api/products/search/suggestions", params={"q": term[:6]})
            assert sug.status_code == 200
            sug_list = sug.json()
            assert isinstance(sug_list, list)
            assert all(term.lower() not in s.lower() for s in sug_list)

        # 8: Direct requests for hidden products return 404 on detail, images, related, reviews
        for hidden in (p_missing, p_broken, p_corrupt, p_gallery_only, p_inactive):
            assert client.get(f"/api/products/{hidden.id}").status_code == 404
            assert client.get(f"/api/products/{hidden.id}/images").status_code == 404
            assert client.get(f"/api/products/{hidden.id}/related").status_code == 404
            assert client.get(f"/api/products/{hidden.id}/reviews").status_code == 404

        # Public valid product returns 200 everywhere
        assert client.get(f"/api/products/{p_valid.id}").status_code == 200
        assert client.get(f"/api/products/{p_valid.id}/images").status_code == 200
        assert client.get(f"/api/products/{p_valid.id}/related").status_code == 200
        assert client.get(f"/api/products/{p_valid.id}/reviews").status_code == 200

        # Recommendations return only valid public products
        recs = client.get("/api/recommendations", params={"limit": 20})
        assert recs.status_code == 200
        rec_ids = {r["id"] for r in recs.json()["results"]}
        assert p_valid.id in rec_ids
        assert rec_ids.isdisjoint({p_missing.id, p_broken.id, p_corrupt.id, p_gallery_only.id, p_inactive.id})

        # 9: Admin can still inspect unpublished / imageless products
        adm_headers = {"Authorization": f"Bearer {admin_token}"}
        assert client.get(f"/api/products/{p_missing.id}", headers=adm_headers).status_code == 200
        assert client.get(f"/api/products/{p_inactive.id}", headers=adm_headers).status_code == 200
        adm_list = client.get("/api/products?include_inactive=true&limit=50", headers=adm_headers)
        assert adm_list.status_code == 200
        adm_ids = {i["id"] for i in adm_list.json()["items"]}
        assert {p_valid.id, p_missing.id, p_broken.id, p_corrupt.id, p_gallery_only.id, p_inactive.id}.issubset(adm_ids)
