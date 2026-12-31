# ShopSphere — Product Image Upload Guide

This guide matches `docs/product-image-catalogue/product-image-manifest.json` (version `3.0`). **Current verified release state: 10 products published publicly with 34 verified WebP images synced (`6` optional slots pending), 11 mismatched-photo folders (`34` WebP files) held hidden/unassociated, and 25 planned categories awaiting authentic photographs.**

---

## Section 1 — Overview

| Metric | Count |
| :--- | ---: |
| Departments preserved | 9 |
| Active leaf categories preserved | 46 |
| **Currently published verified products** | **10** |
| **Active synced WebP photographs (on published products)** | **34** |
| Optional gallery slots pending (on published products) | 6 |
| Hidden mismatched-photo products (files kept unassociated) | 11 (34 `.webp` files) |
| Missing-photo planned products (removed/archived until photographed) | 25 |
| Total `.webp` files on disk under `frontend/public/images/products/` | 68 |
| Host PostgreSQL (`shopsphere`) total / archived historical rows | 67 / 57 |
| Docker PostgreSQL (`shopsphere-db`) total / archived legacy rows | 63 / 53 |

### Publishing Rule (`REQUIRE_MAIN_IMAGE_FOR_PUBLIC=true`)

- **One valid matching main photograph (`01-main.webp`) is sufficient to publish a product.** Optional gallery slots (`02`–`04`) are not required.
- Verify image files read-only at any time with:
  ```powershell
  Set-Location backend
  .venv\Scripts\python.exe scripts/sync_product_images.py --check
  ```
- Publish verified matching SKUs after visually checking the uploaded files using `backend/scripts/publish_verified_photos.py`.
- Inside Docker, `./frontend/public/images` is bind-mounted read-only to `/app/public_images` with `PUBLIC_IMAGES_DIR=/app/public_images`.
- Seller Portal runtime uploads (`backend/uploads/`) remain strictly separate from `frontend/public/images/products/`.

### Currently Published Verified Products (`10`)

`BAG-BPK-001` (4/4), `BAG-SNG-001` (3/4), `BKS-EDU-001` (3/4 — note: cover shows *11th Edition*), `BTY-PRC-001` (3/4), `BTY-SKN-001` (3/4), `CLO-FSH-001` (3/4 — note: zip-front denim jacket shown), `CLO-GEN-001` (4/4), `CLO-JNS-001` (4/4), `CLO-SHR-001` (3/4), `CLO-WMN-001` (4/4).

---

## Section 2 — How to Find Authentic Product Photographs

Use each product's exact name, brand, model number, and recommended search phrase listed in Section 4.

Source priority:
1. Manufacturer official websites.
2. Official brand product pages.
3. Authorised retailer listings.
4. Reputable product catalogues.

Always confirm the photograph matches the **exact model** listed — never use a similar-looking substitute, and never duplicate one photo under multiple filenames.

---

## Section 3 — Exact Folder Structure

```text
frontend/
  public/
    images/
      products/
        {department-slug}/
          {category-slug}/
            {product-slug}/
              01-main.webp       # required (primary front/hero view)
              02-alternate.webp  # required (alternate/rear/side view)
              03-detail.webp     # required (close-up feature/material detail)
              04-lifestyle.webp  # optional (real-world/in-use view)
```

Example:
```text
frontend/public/images/products/electronics-and-computers/computer-accessories/logitech-m185-wireless-mouse/
  01-main.webp
  02-alternate.webp
  03-detail.webp
  04-lifestyle.webp
```

---

## Section 4 — Complete 46-Product Upload Checklist

### Bags & Accessories (5 categories / 5 products)

#### Accessories — Bellroy Key Cover Plus (Second Edition)
- **Brand:** Bellroy · **SKU:** `BAG-ACC-001` · **Product ID:** `41f80343-73ce-473b-884e-7c84a001e541`
- **Search (primary):** `Bellroy Key Cover Plus Second Edition official product images`
- **Search (secondary):** `Bellroy Key Cover Plus open interior keys product photo`
- **Folder:** `frontend/public/images/products/bags-and-accessories/accessories/bellroy-key-cover-plus-second-edition/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Backpacks — American Tourister Valex 28L Laptop Backpack
- **Brand:** American Tourister · **SKU:** `BAG-BPK-001` · **Product ID:** `eb39f72e-79bc-496f-aecd-7afc478f5bdf`
- **Search (primary):** `American Tourister Valex 28L laptop backpack official product images`
- **Search (secondary):** `American Tourister Valex backpack back strap and interior detail`
- **Folder:** `frontend/public/images/products/bags-and-accessories/backpacks/american-tourister-valex-28l-laptop-backpack/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Sunglasses — Ray-Ban Aviator Classic Sunglasses (RB3025)
- **Brand:** Ray-Ban · **SKU:** `BAG-SNG-001` · **Product ID:** `6053c8ff-ae63-4316-8f60-bab0452a91c5`
- **Search (primary):** `Ray-Ban RB3025 Aviator Classic official product images`
- **Search (secondary):** `Ray-Ban RB3025 side hinge nose pads detail photo`
- **Folder:** `frontend/public/images/products/bags-and-accessories/sunglasses/ray-ban-aviator-classic-sunglasses-rb3025/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Travel Accessories — Peak Design Tech Pouch
- **Brand:** Peak Design · **SKU:** `BAG-TRV-001` · **Product ID:** `937683da-e16d-4cb5-b1ff-f8e28fd6a9b7`
- **Search (primary):** `Peak Design Tech Pouch BTP-BK-2 official product images`
- **Search (secondary):** `Peak Design Tech Pouch open origami interior detail`
- **Folder:** `frontend/public/images/products/bags-and-accessories/travel-accessories/peak-design-tech-pouch/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Wallets — Bellroy Hide & Seek Leather Bifold Wallet
- **Brand:** Bellroy · **SKU:** `BAG-WLT-001` · **Product ID:** `66ff44e5-aa68-445b-834d-bfa35dd0ae71`
- **Search (primary):** `Bellroy Hide and Seek wallet WHSA official product images`
- **Search (secondary):** `Bellroy Hide and Seek open interior card slots detail`
- **Folder:** `frontend/public/images/products/bags-and-accessories/wallets/bellroy-hide-seek-leather-bifold-wallet/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

### Beauty & Personal Care (3 categories / 3 products)

#### Hair Care — L'Oréal Paris Hyaluron Moisture Shampoo (340ml)
- **Brand:** L'Oréal Paris · **SKU:** `BTY-HAR-001` · **Product ID:** `a219044a-b8e0-41ac-80d7-a59499240107`
- **Search (primary):** `L'Oreal Paris Hyaluron Moisture Shampoo 340ml official product images`
- **Search (secondary):** `L'Oreal Hyaluron Moisture Shampoo back label bottle photo`
- **Folder:** `frontend/public/images/products/beauty-and-personal-care/hair-care/l-or-al-paris-hyaluron-moisture-shampoo-340ml/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Personal Care — Nivea Soft Light Moisturizing Cream (200ml)
- **Brand:** Nivea · **SKU:** `BTY-PRC-001` · **Product ID:** `267c6ddb-8488-4085-9d2f-501f21e4038b`
- **Search (primary):** `Nivea Soft Light Moisturizing Cream 200ml tub official product images`
- **Search (secondary):** `Nivea Soft 200ml open jar cream texture photo`
- **Folder:** `frontend/public/images/products/beauty-and-personal-care/personal-care/nivea-soft-light-moisturizing-cream-200ml/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Skincare — CeraVe Moisturising Lotion (236ml)
- **Brand:** CeraVe · **SKU:** `BTY-SKN-001` · **Product ID:** `b6983edd-d969-4c8a-8c4a-d45623ac4877`
- **Search (primary):** `CeraVe Moisturising Lotion 236ml pump official product images`
- **Search (secondary):** `CeraVe Moisturising Lotion 236ml back label pump detail`
- **Folder:** `frontend/public/images/products/beauty-and-personal-care/skincare/cerave-moisturising-lotion-236ml/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

### Books & Education (4 categories / 4 products)

#### Books — Atomic Habits by James Clear (Paperback)
- **Brand:** Avery · **SKU:** `BKS-GEN-001` · **Product ID:** `4bd2585d-1878-489b-8103-d4b6b6f4d8b0`
- **Search (primary):** `Atomic Habits James Clear paperback book cover product images`
- **Search (secondary):** `Atomic Habits paperback back cover spine detail photo`
- **Folder:** `frontend/public/images/products/books-and-education/books/atomic-habits-by-james-clear-paperback/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Education — Oxford Advanced Learner's Dictionary (10th Edition)
- **Brand:** Oxford University Press · **SKU:** `BKS-EDU-001` · **Product ID:** `36781725-4186-4382-9a67-56c747848bc4`
- **Search (primary):** `Oxford Advanced Learners Dictionary 10th Edition official product images`
- **Search (secondary):** `Oxford Advanced Learners Dictionary back cover pages detail`
- **Folder:** `frontend/public/images/products/books-and-education/education/oxford-advanced-learner-s-dictionary-10th-edition/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Fiction — The Alchemist by Paulo Coelho (Paperback)
- **Brand:** HarperCollins · **SKU:** `BKS-FIC-001` · **Product ID:** `51fba1fa-b196-453c-807a-1c00adbd6723`
- **Search (primary):** `The Alchemist Paulo Coelho paperback book official cover images`
- **Search (secondary):** `The Alchemist paperback back cover spine detail`
- **Folder:** `frontend/public/images/products/books-and-education/fiction/the-alchemist-by-paulo-coelho-paperback/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Programming — Clean Code by Robert C. Martin (Paperback)
- **Brand:** Pearson · **SKU:** `BKS-PRG-001` · **Product ID:** `288daad6-9179-465c-97ef-a450fa27ac2c`
- **Search (primary):** `Clean Code Robert C Martin paperback book cover images`
- **Search (secondary):** `Clean Code book back cover spine and sample page photo`
- **Folder:** `frontend/public/images/products/books-and-education/programming/clean-code-by-robert-c-martin-paperback/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

### Clothing & Fashion (9 categories / 9 products)

#### Clothing — Tommy Hilfiger Men's Slim Fit Cotton Chino Trousers
- **Brand:** Tommy Hilfiger · **SKU:** `CLO-GEN-001` · **Product ID:** `d773955c-3966-4492-9ca0-5beef2a53af0`
- **Search (primary):** `Tommy Hilfiger mens slim fit cotton chino trousers official product images`
- **Search (secondary):** `Tommy Hilfiger chino trousers back pockets fabric close up`
- **Folder:** `frontend/public/images/products/clothing-and-fashion/clothing/tommy-hilfiger-men-s-slim-fit-cotton-chino-trousers/`
  - [ ] `01-main.webp` — **main** (Required: Front view) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Rear view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Fabric/stitching close-up) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Worn/styled lifestyle view) — status: `pending`

#### Fashion — Levi's Original Trucker Denim Jacket
- **Brand:** Levi's · **SKU:** `CLO-FSH-001` · **Product ID:** `13febddb-7db2-4fa3-aab3-95886bdcc8f5`
- **Search (primary):** `Levis Original Trucker Jacket mens denim official product images`
- **Search (secondary):** `Levis Trucker Jacket back view stitching button detail`
- **Folder:** `frontend/public/images/products/clothing-and-fashion/fashion/levi-s-original-trucker-denim-jacket/`
  - [ ] `01-main.webp` — **main** (Required: Front view) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Rear view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Denim/hardware detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Worn/styled lifestyle view) — status: `pending`

#### Hoodies — Nike Sportswear Club Fleece Pullover Hoodie (BV2654)
- **Brand:** Nike · **SKU:** `CLO-HOD-001` · **Product ID:** `2f0fe321-be6c-47d8-9234-115a9cbb8cc3`
- **Search (primary):** `Nike Sportswear Club Fleece Pullover Hoodie BV2654 official product images`
- **Search (secondary):** `Nike Club Fleece Hoodie BV2654 back view fabric detail`
- **Folder:** `frontend/public/images/products/clothing-and-fashion/hoodies/nike-sportswear-club-fleece-pullover-hoodie-bv2654/`
  - [ ] `01-main.webp` — **main** (Required: Front view) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Rear view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Fleece/hood/logo detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Worn/styled lifestyle view) — status: `pending`

#### Jeans — Levi's 501 Original Fit Men's Jeans
- **Brand:** Levi's · **SKU:** `CLO-JNS-001` · **Product ID:** `f96de8c1-5c9c-4817-9404-02e720d21bd2`
- **Search (primary):** `Levis 501 Original Fit mens jeans official product images`
- **Search (secondary):** `Levis 501 jeans rear pockets button fly detail photo`
- **Folder:** `frontend/public/images/products/clothing-and-fashion/jeans/levi-s-501-original-fit-men-s-jeans/`
  - [ ] `01-main.webp` — **main** (Required: Front view) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Rear pockets view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Button fly & denim weave detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Worn/styled lifestyle view) — status: `pending`

#### Kids' Clothing — Adidas Essentials 3-Stripes Cotton Tracksuit (Kids)
- **Brand:** Adidas · **SKU:** `CLO-KID-001` · **Product ID:** `21a8546f-2dfe-49d1-8bc7-913a0fe66629`
- **Search (primary):** `Adidas Essentials 3-Stripes kids tracksuit official product images`
- **Search (secondary):** `Adidas kids 3-stripes tracksuit back and fabric detail`
- **Folder:** `frontend/public/images/products/clothing-and-fashion/kids-clothing/adidas-essentials-3-stripes-cotton-tracksuit-kids/`
  - [ ] `01-main.webp` — **main** (Required: Front set view) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Back set view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Stripes/fabric detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Styled lifestyle view) — status: `pending`

#### Men's Clothing — Lacoste L.12.12 Classic Fit Cotton Polo Shirt
- **Brand:** Lacoste · **SKU:** `CLO-MEN-001` · **Product ID:** `35b8b121-45ca-4708-810d-65aff60c0df4`
- **Search (primary):** `Lacoste L.12.12 classic fit polo shirt official product images`
- **Search (secondary):** `Lacoste L.12.12 polo back collar pique fabric close up`
- **Folder:** `frontend/public/images/products/clothing-and-fashion/mens-clothing/lacoste-l-12-12-classic-fit-cotton-polo-shirt/`
  - [ ] `01-main.webp` — **main** (Required: Front view) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Back view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Collar/piqué fabric detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Worn/styled lifestyle view) — status: `pending`

#### Shirts — Van Heusen Men's Classic Fit Cotton Formal Shirt
- **Brand:** Van Heusen · **SKU:** `CLO-SHR-001` · **Product ID:** `94332c71-d15e-4b9c-aa91-31065b96d96b`
- **Search (primary):** `Van Heusen mens solid white formal shirt official product images`
- **Search (secondary):** `Van Heusen formal shirt collar cuff fabric close up`
- **Folder:** `frontend/public/images/products/clothing-and-fashion/shirts/van-heusen-men-s-classic-fit-cotton-formal-shirt/`
  - [ ] `01-main.webp` — **main** (Required: Front view) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Back view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Collar/cuff/weave detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Worn/styled lifestyle view) — status: `pending`

#### T-Shirts — Uniqlo Crew Neck Short Sleeve T-Shirt (U)
- **Brand:** Uniqlo · **SKU:** `CLO-TSH-001` · **Product ID:** `c5d57f4f-896b-45ac-a68f-0d09291ac2aa`
- **Search (primary):** `Uniqlo U Crew Neck Short Sleeve T-Shirt official product images`
- **Search (secondary):** `Uniqlo U crew neck t-shirt back collar fabric close up`
- **Folder:** `frontend/public/images/products/clothing-and-fashion/t-shirts/uniqlo-crew-neck-short-sleeve-t-shirt-u/`
  - [ ] `01-main.webp` — **main** (Required: Front view) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Back view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Neckline & jersey weave detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Worn/styled lifestyle view) — status: `pending`

#### Women's Clothing — Marks & Spencer Pure Cotton Everyday Midi Dress
- **Brand:** Marks & Spencer · **SKU:** `CLO-WMN-001` · **Product ID:** `39447f36-fe00-4e4f-b89f-d1ba1b0c5bd4`
- **Search (primary):** `Marks and Spencer pure cotton midi dress official product images`
- **Search (secondary):** `Marks and Spencer cotton midi dress back view fabric detail`
- **Folder:** `frontend/public/images/products/clothing-and-fashion/womens-clothing/marks-spencer-pure-cotton-everyday-midi-dress/`
  - [ ] `01-main.webp` — **main** (Required: Front view) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Back view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Fabric/hem detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Worn/styled lifestyle view) — status: `pending`

### Electronics & Computers (11 categories / 11 products)

#### Audio — Samsung Galaxy Buds FE Wireless Earbuds (SM-R400N)
- **Brand:** Samsung · **SKU:** `ELC-AUD-001` · **Product ID:** `b38e6a4a-eb65-4564-8222-e7c26610fa4e`
- **Search (primary):** `Samsung Galaxy Buds FE SM-R400N official product images`
- **Search (secondary):** `Samsung Galaxy Buds FE charging case earbuds detail photo`
- **Folder:** `frontend/public/images/products/electronics-and-computers/audio/samsung-galaxy-buds-fe-wireless-earbuds-sm-r400n/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Computer Accessories — Logitech M185 Wireless Mouse
- **Brand:** Logitech · **SKU:** `ELC-ACC-001` · **Product ID:** `f4694485-83c1-44a9-94ec-ba58415745f6`
- **Search (primary):** `Logitech M185 wireless mouse official product images`
- **Search (secondary):** `Logitech M185 bottom sensor USB receiver detail photo`
- **Folder:** `frontend/public/images/products/electronics-and-computers/computer-accessories/logitech-m185-wireless-mouse/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Computers — Apple Mac mini (M2 Chip, 8GB RAM, 256GB SSD)
- **Brand:** Apple · **SKU:** `ELC-CMP-001` · **Product ID:** `9910bed9-390a-4d4f-b4c4-5c91f5aa3914`
- **Search (primary):** `Apple Mac mini M2 official product images`
- **Search (secondary):** `Apple Mac mini M2 rear ports aluminum enclosure detail`
- **Folder:** `frontend/public/images/products/electronics-and-computers/computers/apple-mac-mini-m2-chip-8gb-ram-256gb-ssd/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Electronics — Anker 511 Nano 3 USB-C 30W Charger (A2147)
- **Brand:** Anker · **SKU:** `ELC-GEN-001` · **Product ID:** `31ac27de-9b82-4d1d-a1e9-37ec85627157`
- **Search (primary):** `Anker 511 Nano 3 30W USB-C charger A2147 official product images`
- **Search (secondary):** `Anker Nano 3 A2147 port prongs size comparison detail`
- **Folder:** `frontend/public/images/products/electronics-and-computers/electronics/anker-511-nano-3-usb-c-30w-charger-a2147/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Laptops — Apple MacBook Air 13-inch (M2 Chip, 8GB, 256GB)
- **Brand:** Apple · **SKU:** `ELC-LAP-001` · **Product ID:** `b4f35669-f7da-40da-9927-f2b90feb3f9a`
- **Search (primary):** `Apple MacBook Air 13-inch M2 official product images`
- **Search (secondary):** `Apple MacBook Air M2 side ports keyboard detail photo`
- **Folder:** `frontend/public/images/products/electronics-and-computers/laptops/apple-macbook-air-13-inch-m2-chip-8gb-256gb/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Monitors — Dell UltraSharp 27 4K USB-C Hub Monitor (U2723QE)
- **Brand:** Dell · **SKU:** `ELC-MON-001` · **Product ID:** `7da4d3a6-a215-448c-a0fa-b92b1b0449ea`
- **Search (primary):** `Dell UltraSharp U2723QE 27 4K monitor official product images`
- **Search (secondary):** `Dell U2723QE rear ports stand profile detail photo`
- **Folder:** `frontend/public/images/products/electronics-and-computers/monitors/dell-ultrasharp-27-4k-usb-c-hub-monitor-u2723qe/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Networking — TP-Link Archer AX55 AX3000 Dual-Band Wi-Fi 6 Router
- **Brand:** TP-Link · **SKU:** `ELC-NET-001` · **Product ID:** `55ec9af0-a09e-4194-b243-2d9067f39342`
- **Search (primary):** `TP-Link Archer AX55 Wi-Fi 6 router official product images`
- **Search (secondary):** `TP-Link Archer AX55 rear ports antennas detail photo`
- **Folder:** `frontend/public/images/products/electronics-and-computers/networking/tp-link-archer-ax55-ax3000-dual-band-wi-fi-6-router/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Smartphones — Samsung Galaxy S24 5G Smartphone (8GB, 256GB)
- **Brand:** Samsung · **SKU:** `ELC-PHN-001` · **Product ID:** `735ed4ad-7ffc-4325-8a4a-14b417465152`
- **Search (primary):** `Samsung Galaxy S24 5G official product images`
- **Search (secondary):** `Samsung Galaxy S24 rear cameras aluminum frame detail photo`
- **Folder:** `frontend/public/images/products/electronics-and-computers/smartphones/samsung-galaxy-s24-5g-smartphone-8gb-256gb/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Smartwatches — Apple Watch SE (2nd Generation, GPS, 40mm)
- **Brand:** Apple · **SKU:** `ELC-WTC-001` · **Product ID:** `c8c8858e-92fb-46c3-8e90-b3fa00d81306`
- **Search (primary):** `Apple Watch SE 2nd Gen 40mm GPS official product images`
- **Search (secondary):** `Apple Watch SE back sensor crown band detail photo`
- **Folder:** `frontend/public/images/products/electronics-and-computers/smartwatches/apple-watch-se-2nd-generation-gps-40mm/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Storage — Samsung T7 Shield Portable SSD (1TB)
- **Brand:** Samsung · **SKU:** `ELC-STR-001` · **Product ID:** `ecbdbf7e-cd1d-4846-a921-4f65ec118e26`
- **Search (primary):** `Samsung T7 Shield 1TB portable SSD MU-PE1T0S official product images`
- **Search (secondary):** `Samsung T7 Shield SSD USB-C port rubber grip detail photo`
- **Folder:** `frontend/public/images/products/electronics-and-computers/storage/samsung-t7-shield-portable-ssd-1tb/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Technology — Amazon Kindle Paperwhite (11th Generation, 8GB)
- **Brand:** Amazon · **SKU:** `ELC-TCH-001` · **Product ID:** `db543dac-cb55-45b3-abf7-7e6baa54a66e`
- **Search (primary):** `Amazon Kindle Paperwhite 11th Generation official product images`
- **Search (secondary):** `Kindle Paperwhite 11th Gen back USB-C port display detail`
- **Folder:** `frontend/public/images/products/electronics-and-computers/technology/amazon-kindle-paperwhite-11th-generation-8gb/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

### Footwear (4 categories / 4 products)

#### Casual Shoes — Clarks Desert Boot Suede Casual Shoes
- **Brand:** Clarks · **SKU:** `FTW-CSL-001` · **Product ID:** `d2423fdb-55d9-469f-af8e-2e535e848ab9`
- **Search (primary):** `Clarks Desert Boot suede official product images`
- **Search (secondary):** `Clarks Desert Boot top view crepe sole detail photo`
- **Folder:** `frontend/public/images/products/footwear/casual-shoes/clarks-desert-boot-suede-casual-shoes/`
  - [ ] `01-main.webp` — **main** (Required: Side profile) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Top-down view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Sole & suede close-up) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: On-foot lifestyle view) — status: `pending`

#### Running Shoes — ASICS Gel-Kayano 30 Running Shoes
- **Brand:** ASICS · **SKU:** `FTW-RUN-001` · **Product ID:** `0a47ce36-8eb3-4b1c-b020-9e58eb2fde75`
- **Search (primary):** `ASICS Gel-Kayano 30 running shoes official product images`
- **Search (secondary):** `ASICS Gel-Kayano 30 top outsole heel detail photo`
- **Folder:** `frontend/public/images/products/footwear/running-shoes/asics-gel-kayano-30-running-shoes/`
  - [ ] `01-main.webp` — **main** (Required: Side profile) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Top-down view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Outsole & knit mesh close-up) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: On-foot/running view) — status: `pending`

#### Sandals — Crocs Classic Clog Sandals
- **Brand:** Crocs · **SKU:** `FTW-SND-001` · **Product ID:** `fb3f7c8d-d83f-41e0-85e0-b16f62bd5445`
- **Search (primary):** `Crocs Classic Clog 10001 official product images`
- **Search (secondary):** `Crocs Classic Clog top view outsole strap detail photo`
- **Folder:** `frontend/public/images/products/footwear/sandals/crocs-classic-clog-sandals/`
  - [ ] `01-main.webp` — **main** (Required: Side profile) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Top-down view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Strap/sole detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Casual worn view) — status: `pending`

#### Sneakers — Adidas Stan Smith Classic White Sneakers
- **Brand:** Adidas · **SKU:** `FTW-SNK-001` · **Product ID:** `c0e82cc3-c69e-4542-91ca-54bd91de39e4`
- **Search (primary):** `Adidas Stan Smith white green official product images`
- **Search (secondary):** `Adidas Stan Smith heel tab sole perforated side detail`
- **Folder:** `frontend/public/images/products/footwear/sneakers/adidas-stan-smith-classic-white-sneakers/`
  - [ ] `01-main.webp` — **main** (Required: Side profile) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Top-down view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Heel tab/cupsole detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: On-foot lifestyle view) — status: `pending`

### Grocery (3 categories / 3 products)

#### Beverages — Tata Tea Gold Leaf Black Tea (500g)
- **Brand:** Tata Tea · **SKU:** `GRC-BEV-001` · **Product ID:** `43cb72ae-b0c7-4d42-b505-67eac2ea5eb2`
- **Search (primary):** `Tata Tea Gold 500g pack official product images`
- **Search (secondary):** `Tata Tea Gold back nutrition label loose tea leaves detail`
- **Folder:** `frontend/public/images/products/grocery/beverages/tata-tea-gold-leaf-black-tea-500g/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Snacks — Lay's Classic Salted Potato Chips
- **Brand:** Lay's · **SKU:** `GRC-SNK-001` · **Product ID:** `a34cc01f-9807-4e6e-8488-cbe7f975f049`
- **Search (primary):** `Lays Classic Salted potato chips yellow bag official product images`
- **Search (secondary):** `Lays Classic Salted back nutrition panel chips detail`
- **Folder:** `frontend/public/images/products/grocery/snacks/lay-s-classic-salted-potato-chips/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Staples — Aashirvaad Shudh Chakki Whole Wheat Atta (5kg)
- **Brand:** Aashirvaad · **SKU:** `GRC-STP-001` · **Product ID:** `00df110b-22e9-4920-9f40-1fde53b6631c`
- **Search (primary):** `Aashirvaad Shudh Chakki Atta 5kg pack official product images`
- **Search (secondary):** `Aashirvaad Atta 5kg back nutrition panel flour texture photo`
- **Folder:** `frontend/public/images/products/grocery/staples/aashirvaad-shudh-chakki-whole-wheat-atta-5kg/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

### Home & Kitchen (3 categories / 3 products)

#### Cookware — Lodge 10.25-Inch Pre-Seasoned Cast Iron Skillet (L8SK3)
- **Brand:** Lodge · **SKU:** `HMK-CKW-001` · **Product ID:** `a0423f20-8138-4afd-9f1a-34e893a449e6`
- **Search (primary):** `Lodge L8SK3 10.25 inch cast iron skillet official product images`
- **Search (secondary):** `Lodge L8SK3 bottom logo handle pour spout detail photo`
- **Folder:** `frontend/public/images/products/home-and-kitchen/cookware/lodge-10-25-inch-pre-seasoned-cast-iron-skillet-l8sk3/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Home Accessories — Milton Thermosteel Flip Lid Flask (1000ml)
- **Brand:** Milton · **SKU:** `HMK-ACC-001` · **Product ID:** `0249e150-0fc0-4b2c-aed4-2a20a17d71e9`
- **Search (primary):** `Milton Thermosteel Flip Lid 1000ml flask official product images`
- **Search (secondary):** `Milton Thermosteel Flip Lid cap open spout detail photo`
- **Folder:** `frontend/public/images/products/home-and-kitchen/home-accessories/milton-thermosteel-flip-lid-flask-1000ml/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Kitchen Appliances — Philips HD7432 Daily Collection Coffee Maker
- **Brand:** Philips · **SKU:** `HMK-APL-001` · **Product ID:** `17d7511d-f56e-4262-8572-76ba1e16d22f`
- **Search (primary):** `Philips HD7432 Daily Collection coffee maker official product images`
- **Search (secondary):** `Philips HD7432 glass jug filter basket detail photo`
- **Folder:** `frontend/public/images/products/home-and-kitchen/kitchen-appliances/philips-hd7432-daily-collection-coffee-maker/`
  - [ ] `01-main.webp` — **main** (Required: Front view) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Alternate / side view) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Control panel / carafe detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Kitchen counter in-use view) — status: `pending`

### Sports & Fitness (4 categories / 4 products)

#### Cricket — SG Sierra Plus Kashmir Willow Cricket Bat
- **Brand:** SG · **SKU:** `SPT-CRK-001` · **Product ID:** `59b4e5ca-4986-4216-95b1-5e5c1fdfd3cf`
- **Search (primary):** `SG Sierra Plus Kashmir Willow cricket bat official product images`
- **Search (secondary):** `SG Sierra Plus bat back spine handle grip detail photo`
- **Folder:** `frontend/public/images/products/sports-and-fitness/cricket/sg-sierra-plus-kashmir-willow-cricket-bat/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Fitness Equipment — Domyos Comfort Yoga Mat (8mm)
- **Brand:** Domyos · **SKU:** `SPT-FIT-001` · **Product ID:** `53e1260a-126b-40f6-8a0c-05a065181aa1`
- **Search (primary):** `Decathlon Domyos comfort yoga mat 8mm official product images`
- **Search (secondary):** `Domyos 8mm yoga mat rolled strap surface texture detail`
- **Folder:** `frontend/public/images/products/sports-and-fitness/fitness-equipment/domyos-comfort-yoga-mat-8mm/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Football — Adidas Al Rihla League Football (Size 5)
- **Brand:** Adidas · **SKU:** `SPT-FTB-001` · **Product ID:** `5e5358a3-d82a-4bee-b202-0b0f30b53f9e`
- **Search (primary):** `Adidas Al Rihla League football size 5 official product images`
- **Search (secondary):** `Adidas Al Rihla League panel valve surface texture detail`
- **Folder:** `frontend/public/images/products/sports-and-fitness/football/adidas-al-rihla-league-football-size-5/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

#### Outdoor — Quechua NH Arpenaz 100 Hiking Backpack (20L)
- **Brand:** Quechua · **SKU:** `SPT-OUT-001` · **Product ID:** `10711bf2-e031-42c2-9b67-96e21b6046d3`
- **Search (primary):** `Quechua NH Arpenaz 100 20L hiking backpack official product images`
- **Search (secondary):** `Quechua NH Arpenaz 100 back straps interior pocket detail`
- **Folder:** `frontend/public/images/products/sports-and-fitness/outdoor/quechua-nh-arpenaz-100-hiking-backpack-20l/`
  - [ ] `01-main.webp` — **main** (Required: Primary front or three-quarter product photograph) — status: `pending`
  - [ ] `02-alternate.webp` — **alternate** (Required: Different angle, rear, or side view of the same model) — status: `pending`
  - [ ] `03-detail.webp` — **detail** (Required: Close-up of material, ports, buttons, label, or design detail) — status: `pending`
  - [ ] `04-lifestyle.webp` — **lifestyle** (Optional: Optional real-world, worn, or in-use photograph) — status: `pending`

---

## Section 5 — Image Quality Requirements

- Use genuine product photographs matching the exact model.
- Prefer **WebP** (`.webp`). `.jpg`, `.jpeg`, and `.png` (transparency only) are also accepted.
- Aim for sharp, high-resolution images (~`1200 × 1200 px`, `1:1` square framing where practical).
- Preserve natural product proportions (do not stretch or crop off product edges).
- Avoid watermarks, shopping-page screenshots, and promotional text overlays.
- Avoid collages unless specifically intended for that slot.
- Keep lighting and background framing consistent across products.

---

## Section 6 — Upload & Synchronization Procedure

All commands are verified scripts under `backend/scripts/`:

1. **Create empty folders** (optional; never overwrites existing files):
   ```powershell
   Set-Location backend
   .venv\Scripts\python.exe scripts\sync_product_images.py --create-folders
   ```
2. **Collect and save your real photographs** into each product's exact folder using `01-main.webp`, `02-alternate.webp`, `03-detail.webp`, and optional `04-lifestyle.webp`.
3. **Read-only validation** (checks formats, signatures, missing slots, and stray files; makes ZERO database writes):
   ```powershell
   .venv\Scripts\python.exe scripts\sync_product_images.py --check
   ```
4. **Database synchronization** *(run ONLY AFTER you have uploaded real photographs and `--check` reports valid files)*:
   ```powershell
   .venv\Scripts\python.exe scripts\sync_product_images.py --apply
   ```
5. **Refresh manifest and this guide** to update upload statuses:
   ```powershell
   .venv\Scripts\python.exe scripts\sync_product_images.py --generate-docs
   ```

---

## Section 7 — Missing Image Handling

- **0 images uploaded:** Product card and PDP show an honest neutral *"Image currently unavailable"* state (no fake photos, no broken icons). The PDP displays the 3 required + 1 optional planned slots.
- **1 image (`01-main`) uploaded:** Displays as the primary card and PDP hero image.
- **2 images (`01-main`, `02-alternate`) uploaded:** Hero image + 2-thumbnail gallery (card swaps on hover).
- **3 required images uploaded:** Full required gallery (`main`, `alternate`, `detail`).
- **4 images uploaded:** Complete gallery including the optional `lifestyle` image.

---

## Section 8 — Public Catalogue vs. Seller Portal Uploads

- **Public catalogue photographs (this guide):** Manually collected and placed under `frontend/public/images/products/{department-slug}/{category-slug}/{product-slug}/`.
- **Seller-uploaded photographs:** Uploaded through the Seller Portal UI (`POST /api/products/{id}/images`) and stored separately inside `backend/uploads/` (ignored by Git).
- `sync_product_images.py` strictly reads `frontend/public/images/products/` and **never** modifies or deletes Seller Portal files under `backend/uploads/`.

---

### Preserved Non-Product Assets
Never delete: `frontend/public/images/categories/*.jpg` (all 9 department photos), `frontend/public/favicon.svg`, `frontend/public/images/placeholders/product.jpg`, or any screenshot under `docs/screenshots/` and `docs/reports/screenshots/`.
