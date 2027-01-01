"""Phase 20I tests: 9-department hierarchy and parent-child product filtering."""

from decimal import Decimal

from app.models.product import Brand, Category, Product
from app.models.user import User


def _make_seller(db, email="p20i_seller@example.com"):
    user = User(
        full_name="Phase20I Seller",
        email=email,
        hashed_password="hashed-test-password",
        role="seller",
        is_active=True,
        status="active",
    )
    db.add(user)
    db.flush()
    return user


def _make_product(db, seller_id, category_id, name, price="999.00", brand_id=None):
    p = Product(
        name=name,
        description=f"Test description for {name}",
        price=Decimal(price),
        stock=10,
        category_id=category_id,
        brand_id=brand_id,
        seller_id=seller_id,
        is_active=True,
    )
    db.add(p)
    db.flush()
    return p


def test_parent_and_child_filtering_by_id_and_slug(client, db):
    seller = _make_seller(db)
    brand_a = Brand(name="P20IBrandA", is_active=True)
    brand_b = Brand(name="P20IBrandB", is_active=True)
    db.add_all([brand_a, brand_b])
    db.flush()

    elec_dept = Category(
        name="Electronics & Computers",
        slug="electronics-and-computers",
        parent_id=None,
        is_active=True,
    )
    footwear_dept = Category(
        name="Footwear",
        slug="footwear",
        parent_id=None,
        is_active=True,
    )
    db.add_all([elec_dept, footwear_dept])
    db.flush()

    laptops = Category(
        name="Laptops",
        slug="laptops",
        parent_id=elec_dept.id,
        is_active=True,
    )
    audio = Category(
        name="Audio",
        slug="audio",
        parent_id=elec_dept.id,
        is_active=True,
    )
    sneakers = Category(
        name="Sneakers",
        slug="sneakers",
        parent_id=footwear_dept.id,
        is_active=True,
    )
    db.add_all([laptops, audio, sneakers])
    db.flush()

    p_parent = _make_product(db, seller.id, elec_dept.id, "Direct Hub Dock", brand_id=brand_a.id)
    p_laptop = _make_product(db, seller.id, laptops.id, "Studio Ultrabook", brand_id=brand_a.id)
    p_audio = _make_product(db, seller.id, audio.id, "Reference Headphones", brand_id=brand_b.id)
    p_sneaker = _make_product(db, seller.id, sneakers.id, "Daily Runner Sneaker", brand_id=brand_b.id)
    db.commit()

    # 1. Parent filter by ID returns parent + all child products (no duplicates)
    res_parent_id = client.get(f"/api/products?category={elec_dept.id}")
    assert res_parent_id.status_code == 200
    data_pid = res_parent_id.json()
    ids_pid = [item["id"] for item in data_pid["items"]]
    assert data_pid["total"] == 3
    assert set(ids_pid) == {p_parent.id, p_laptop.id, p_audio.id}
    assert len(ids_pid) == len(set(ids_pid))

    # 2. Parent filter by SLUG returns identical parent + child set
    res_parent_slug = client.get("/api/products?category=electronics-and-computers")
    assert res_parent_slug.status_code == 200
    data_pslug = res_parent_slug.json()
    assert data_pslug["total"] == 3
    assert {item["id"] for item in data_pslug["items"]} == {p_parent.id, p_laptop.id, p_audio.id}

    # 3. Child filter by ID returns only child products
    res_child_id = client.get(f"/api/products?category={laptops.id}")
    assert res_child_id.status_code == 200
    assert [item["id"] for item in res_child_id.json()["items"]] == [p_laptop.id]

    # 4. Child filter by SLUG returns only child products
    res_child_slug = client.get("/api/products?category=audio")
    assert res_child_slug.status_code == 200
    assert [item["id"] for item in res_child_slug.json()["items"]] == [p_audio.id]

    # 5. Combined parent department + brand + search + pagination
    res_combined = client.get(
        f"/api/products?category=electronics-and-computers&brand_id={brand_a.id}&q=Ultrabook&limit=10"
    )
    assert res_combined.status_code == 200
    assert res_combined.json()["total"] == 1
    assert res_combined.json()["items"][0]["id"] == p_laptop.id

    # 6. Footwear stays isolated from Electronics & Computers
    res_footwear = client.get("/api/products?category=footwear")
    assert res_footwear.status_code == 200
    assert [item["id"] for item in res_footwear.json()["items"]] == [p_sneaker.id]

    # 7. Unknown category ID or slug returns zero results (no crash, no leak)
    res_unknown = client.get("/api/products?category=nonexistent-category-slug")
    assert res_unknown.status_code == 200
    assert res_unknown.json()["total"] == 0
    assert res_unknown.json()["items"] == []


def test_categories_endpoint_returns_slug_and_parent_relationship(client, db):
    parent = Category(
        name="Home & Kitchen",
        slug="home-and-kitchen",
        parent_id=None,
        is_active=True,
    )
    db.add(parent)
    db.flush()
    child = Category(
        name="Cookware",
        slug="cookware",
        parent_id=parent.id,
        is_active=True,
    )
    inactive = Category(
        name="SmokeHiddenCat",
        slug="smokehiddencat",
        parent_id=None,
        is_active=False,
    )
    db.add_all([child, inactive])
    db.commit()

    res = client.get("/api/categories")
    assert res.status_code == 200
    cats = res.json()
    names = {c["name"] for c in cats}
    assert "Home & Kitchen" in names
    assert "Cookware" in names
    assert "SmokeHiddenCat" not in names

    cookware = next(c for c in cats if c["name"] == "Cookware")
    assert cookware["slug"] == "cookware"
    assert cookware["parent_id"] == parent.id
