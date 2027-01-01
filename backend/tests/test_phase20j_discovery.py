"""Phase 20J tests: has_image discovery filter, seller_name, hierarchical related products."""

from decimal import Decimal

from app.models.product import Brand, Category, Product, ProductImage
from app.models.user import User


def _make_seller(db, email="p20j_seller@example.com", name="Artisan Studio"):
    user = User(
        full_name=name,
        email=email,
        hashed_password="hashed-test-password",
        role="seller",
        is_active=True,
        status="active",
    )
    db.add(user)
    db.flush()
    return user


def _make_product(
    db,
    seller_id,
    category_id,
    name,
    image_url=None,
    price="1200.00",
    mrp=None,
    brand_id=None,
):
    p = Product(
        name=name,
        description=f"Detailed description for {name}",
        price=Decimal(price),
        mrp=Decimal(mrp) if mrp else None,
        stock=12,
        image_url=image_url,
        category_id=category_id,
        brand_id=brand_id,
        seller_id=seller_id,
        is_active=True,
    )
    db.add(p)
    db.flush()
    return p


def test_has_image_filter_excludes_imageless_from_discovery_but_preserves_for_seller_admin(
    client, db
):
    seller = _make_seller(db, name="Northwind Goods")
    brand = Brand(name="P20JBrand", is_active=True)
    db.add(brand)
    db.flush()

    dept = Category(
        name="Electronics & Computers",
        slug="electronics-and-computers",
        parent_id=None,
        is_active=True,
    )
    db.add(dept)
    db.flush()

    sub_laptops = Category(name="Laptops", slug="laptops", parent_id=dept.id, is_active=True)
    sub_audio = Category(name="Audio", slug="audio", parent_id=dept.id, is_active=True)
    db.add_all([sub_laptops, sub_audio])
    db.flush()

    p_main_img = _make_product(
        db,
        seller.id,
        sub_laptops.id,
        "Ultrabook Pro 14",
        image_url="/images/products/computers/laptop-probook14.svg",
        mrp="2000.00",
        brand_id=brand.id,
    )
    p_gallery_only = _make_product(
        db,
        seller.id,
        sub_audio.id,
        "Studio Buds",
        image_url=None,
        brand_id=brand.id,
    )
    db.add(
        ProductImage(
            product_id=p_gallery_only.id,
            url="/images/products/electronics/earbuds-soundwave.svg",
            sort_order=0,
        )
    )
    p_no_img = _make_product(
        db,
        seller.id,
        sub_laptops.id,
        "Draft Laptop No Photo",
        image_url=None,
    )
    db.commit()

    # Customer discovery with has_image=true excludes p_no_img
    res_filtered = client.get("/api/products?category=electronics-and-computers&has_image=true")
    assert res_filtered.status_code == 200
    data = res_filtered.json()
    ids = {item["id"] for item in data["items"]}
    assert data["total"] == 2
    assert ids == {p_main_img.id, p_gallery_only.id}
    assert p_no_img.id not in ids

    # seller_name is returned accurately without exposing private user fields
    item_ultrabook = next(i for i in data["items"] if i["id"] == p_main_img.id)
    assert item_ultrabook["seller_name"] == "Northwind Goods"
    assert "email" not in item_ultrabook

    # Seller / unfiltered listing still exposes p_no_img so it can be edited
    res_all = client.get(f"/api/products?seller_id={seller.id}")
    assert res_all.status_code == 200
    assert p_no_img.id in {item["id"] for item in res_all.json()["items"]}

    # Related products with has_image=true exclude self and imageless products, include sibling subcategory
    res_rel = client.get(f"/api/products/{p_main_img.id}/related?has_image=true")
    assert res_rel.status_code == 200
    rel_items = res_rel.json()
    rel_ids = {item["id"] for item in rel_items}
    assert p_main_img.id not in rel_ids
    assert p_no_img.id not in rel_ids
    assert p_gallery_only.id in rel_ids
    assert rel_items[0]["seller_name"] == "Northwind Goods"


def test_has_image_excludes_blank_urls_and_keeps_pagination_totals_consistent(client, db):
    """Phase 20J.2: blank/whitespace URLs excluded; pagination totals match across pages."""
    seller = _make_seller(db, email="p20j2_seller@example.com", name="Pagination Studio")
    dept = Category(
        name="Clothing & Fashion",
        slug="clothing-and-fashion-p20j2",
        parent_id=None,
        is_active=True,
    )
    db.add(dept)
    db.flush()

    p_valid_1 = _make_product(
        db,
        seller.id,
        dept.id,
        "Oxford Button Shirt One",
        image_url="/images/products/fashion/shirt-oxford.svg",
    )
    p_valid_2 = _make_product(
        db,
        seller.id,
        dept.id,
        "Oxford Button Shirt Two",
        image_url="/images/products/fashion/shirt-oxford-alt.svg",
    )
    p_empty = _make_product(db, seller.id, dept.id, "Empty URL Shirt", image_url="")
    p_ws = _make_product(db, seller.id, dept.id, "Whitespace URL Shirt", image_url="   \t ")
    p_ws_gallery = _make_product(
        db, seller.id, dept.id, "Whitespace Gallery Shirt", image_url=None
    )
    db.add(
        ProductImage(
            product_id=p_ws_gallery.id,
            url="   ",
            sort_order=0,
        )
    )
    p_valid_1_id = p_valid_1.id
    p_valid_2_id = p_valid_2.id
    p_empty_id = p_empty.id
    p_ws_id = p_ws.id
    p_ws_gallery_id = p_ws_gallery.id
    db.commit()

    page1 = client.get(
        f"/api/products?category={dept.slug}&has_image=true&page=1&limit=1"
    )
    page2 = client.get(
        f"/api/products?category={dept.slug}&has_image=true&page=2&limit=1"
    )
    assert page1.status_code == 200
    assert page2.status_code == 200
    d1, d2 = page1.json(), page2.json()
    assert d1["total"] == 2
    assert d2["total"] == 2
    assert len(d1["items"]) == 1
    assert len(d2["items"]) == 1
    seen = {d1["items"][0]["id"], d2["items"][0]["id"]}
    assert seen == {p_valid_1_id, p_valid_2_id}

    # Unfiltered listing preserves blank/imageless rows for seller/admin workflows
    unfiltered = client.get(f"/api/products?seller_id={seller.id}&limit=20")
    assert unfiltered.status_code == 200
    udata = unfiltered.json()
    assert udata["total"] == 5
    uids = {item["id"] for item in udata["items"]}
    assert {p_empty_id, p_ws_id, p_ws_gallery_id}.issubset(uids)


def test_product_svg_illustrations_removed_and_manifest_valid():
    """Simplified 46-product real-photo migration: verify product SVGs removed, non-product assets preserved, and 46-product manifest valid."""
    import json
    from pathlib import Path

    repo_root = Path(__file__).resolve().parents[2]
    prod_img_root = repo_root / "frontend" / "public" / "images" / "products"
    remaining_svgs = list(prod_img_root.rglob("*.svg")) if prod_img_root.exists() else []
    assert remaining_svgs == [], f"Unexpected product SVGs remain: {remaining_svgs[:5]}"

    # Non-product SVG & category JPEGs must remain preserved
    assert (repo_root / "frontend" / "public" / "favicon.svg").is_file()
    cat_jpgs = list((repo_root / "frontend" / "public" / "images" / "categories").glob("*.jpg"))
    assert len(cat_jpgs) == 9

    # Machine-readable manifest v3.0 must cover all 46 planned leaf categories & match published verified products
    manifest_path = repo_root / "docs" / "product-image-catalogue" / "product-image-manifest.json"
    assert manifest_path.is_file()
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    products = manifest["products"]
    assert manifest["summary"]["total_departments"] == 9
    assert manifest["summary"]["total_active_leaf_categories"] == 46
    assert manifest["summary"]["published_verified_products"] == 10
    assert manifest["summary"]["hidden_mismatched_products"] == 11
    assert manifest["summary"]["missing_photo_products"] == 25
    assert manifest["summary"]["require_main_image_for_public"] is True
    assert len(products) == 46

    seen_skus = set()
    seen_folders = set()
    seen_cats = set()
    for prod in products:
        assert prod["sku"] not in seen_skus
        seen_skus.add(prod["sku"])
        assert prod["product_folder"] not in seen_folders
        seen_folders.add(prod["product_folder"])
        assert prod["category_slug"] not in seen_cats
        seen_cats.add(prod["category_slug"])
        slots = prod["image_slots"]
        assert len(slots) == 4
        assert sum(1 for s in slots if s["required"]) == 3
        assert sum(1 for s in slots if not s["required"]) == 1
        assert [s["filename"] for s in slots] == [
            "01-main.webp",
            "02-alternate.webp",
            "03-detail.webp",
            "04-lifestyle.webp",
        ]
        assert prod["image_search"]["primary"]
        assert prod["image_search"]["secondary"]


def test_backend_test_suite_uses_isolated_postgres_db(db):
    """Phase 20J.2: guarantee pytest runs against PostgreSQL test DB, never shopsphere dev."""
    from sqlalchemy import text

    db_name = db.execute(text("SELECT current_database()")).scalar_one()
    assert db_name != "shopsphere"
    assert "test" in db_name.lower()
    assert db.bind.dialect.name == "postgresql"
