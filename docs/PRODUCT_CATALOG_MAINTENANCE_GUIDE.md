# ShopSphere — Daily Product & Image Maintenance Guide

This guide explains how to add, update, and maintain products, variants, and product images in ShopSphere every day using the supported Seller/Admin UI and REST APIs.

---

## 1. Image Directories & Asset Separation

ShopSphere separates images into four distinct locations:

| Directory | Purpose | Tracked in Git? |
|---|---|---|
| `frontend/public/images/products/` | Verified real WebP product photographs organized by `{department}/{category}/{product}/` (68 files total: 34 active across 10 published products, 34 unassociated in 11 mismatched folders held off-storefront) | Yes |
| `backend/uploads/` (`UPLOAD_DIR`) | Runtime media uploaded via `/api/products/{id}/images/upload`, `/api/products/{id}/reviews/images`, and `/api/support/attachments`, served at `/uploads/<uuid>.<ext>` (strictly separate from static product folders) | No (ignored in `.gitignore`) |
| `frontend/tests/e2e/` | Test-generated temporary PNG buffers used during automated Playwright runs | No |
| `docs/reports/screenshots/final-release/` | 12 verified final release screenshots captured against the live Docker stack | Yes |

> **Important:** Do **not** manually drop files into `backend/uploads/` expecting them to appear on products. Always upload via the Seller/Admin UI or API so `product_images` rows in PostgreSQL are created and ordered properly.

---

## 2. Image Requirements & Backend Limits

Enforced by `backend/app/services/image_service.py`:

- **Supported Formats (Upload Endpoints):** `JPEG` (`.jpg`, `.jpeg`), `PNG` (`.png`), `WebP` (`.webp`), `AVIF` (`.avif`).
- **Strictly Prohibited:** `SVG`, `HTML`, `XML`, and executable binaries are rejected by magic-byte inspection on upload endpoints. Product SVGs have been removed from the catalogue, and `REQUIRE_MAIN_IMAGE_FOR_PUBLIC=true` hides any product without a valid raster main image on disk.
- **Maximum File Size:** `5 MB` (`MAX_IMAGE_SIZE_MB = 5`).
- **Decompression Bomb Limits:** Max `8192` px width or height; max `32,000,000` total pixels (32 MP).
- **Gallery Limit:** Up to `5` images per product (`PUT /api/products/{id}/images/reorder`).
- **Recommended Commercial Photo Dimensions:** Square `1000x1000` to `1600x1600` WebP or JPEG (`1:1` aspect ratio).

---

## 3. Recommended File Naming Convention (Source Media)

Before uploading commercial photos, organize your local source files using lowercase, hyphen-separated names without spaces:

```text
<brand>-<product>-<variant>-<view>-<nn>.<ext>
```

Examples:
- `northstar-polo-navy-front-01.webp`
- `northstar-polo-navy-back-02.webp`
- `aurora-watch-black-side-01.webp`

*(Note: Once uploaded, `ImageStorage.save()` assigns a UUID filename under `backend/uploads/` and stores the URL in PostgreSQL `product_images.url`.)*

---

## 4. Product Image Workflow

### Option A — Seller / Admin Web UI
1. Sign in as an active **Seller** (`/seller/products`) or **Admin** (`/control-center/products`).
2. Create or edit a product.
3. Upload images (up to 5) or attach a safe image URL.
4. Set the primary cover image and sort order (`sort_order`), then save.
5. Open `/products/<product_id>` in the storefront to confirm the gallery renders in order.

### Option B — Supported REST API
1. **Upload local image file:**
   - `POST /api/products/{id}/images/upload` (multipart `file`, Seller owner or Admin) → returns `ProductImageResponse` with `id` and `url` (`/uploads/<uuid>.<ext>`).
2. **Attach external/static URL:**
   - `POST /api/products/{id}/images` with JSON `{"url": "...", "alt_text": "...", "sort_order": 0}`.
3. **Reorder gallery / set primary image:**
   - `PUT /api/products/{id}/images/reorder` with JSON `{"image_ids": ["..."], "primary_image_id": "..."}`.
4. **Remove an image:**
   - `DELETE /api/products/{id}/images/{image_id}`.

---

## 5. Product & Variant Creation Rules

Actual fields supported by `ProductCreate` (`backend/app/schemas/product.py`):

- **Required:** `name`, `description`, `price` (selling price in INR, `> 0`), `category_id`
- **Optional:** `slug`, `short_description`, `sku` (unique), `mrp`, `stock` (integer `>= 0`), `image_url`, `specifications` (JSON object string, e.g. `{"Color":"Black","Weight":"250g"}`), `highlights` (JSON array string), `brand_id`

### Pricing & MRP Integrity
- `price` is the **selling price**.
- `mrp` is the **optional original/list price**.
- Backend automatically derives `discount_percentage` **only when `mrp > price`**.
- **Never** invent a fake discount by inflating `mrp` or sending `mrp <= price` (rejected with `422`/`400`).

### Variants (`ProductVariantCreate`)
- Fields: `sku` (globally unique; duplicate returns `409`), `name` (e.g. `"Size M / Navy"`), `price_override` (optional), `stock` (`>= 0`), `attributes` (JSON string, e.g. `{"Size":"M","Color":"Navy"}`).
- When active variants exist on a product, `product.stock` equals the sum of active variant stocks — update stock on the **variants**, not directly on the parent product.

---

## 6. Daily Product Entry Template

Prepare new listings using this JSON template before entering them in `/seller/products`:

```json
{
  "name": "Example Product Name",
  "short_description": "Concise 1-sentence summary",
  "description": "Full product details, materials, and care instructions.",
  "category_id": "<category-uuid>",
  "brand_id": "<brand-uuid-or-null>",
  "sku": "BRAND-ITEM-001",
  "price": "1499.00",
  "mrp": "1999.00",
  "stock": 25,
  "specifications": "{\"Material\":\"Cotton\",\"Country of Origin\":\"India\"}",
  "highlights": "[\"Breathable fabric\",\"Pre-shrunk\"]"
}
```

Variant template:
```json
{
  "sku": "BRAND-ITEM-001-M-NVY",
  "name": "M / Navy",
  "price_override": "1499.00",
  "stock": 10,
  "attributes": "{\"Size\":\"M\",\"Color\":\"Navy\"}"
}
```

---

## 7. Daily Maintenance Checklist

- [ ] Image matches the exact product and variant.
- [ ] Image resolution is crisp, <= 5 MB, and JPEG/PNG/WebP/AVIF.
- [ ] Selling `price` is accurate and `mrp` (if set) is strictly `> price`.
- [ ] `sku` is unique across products and variants.
- [ ] Stock counts are accurate (`> 0` for active purchasable items).
- [ ] `specifications` is valid JSON (so `/compare` renders clean attributes instead of `"Not specified"`).
- [ ] Preview `/products/<id>`, test Add to Cart, Wishlist, and `/compare`.
- [ ] Keep unfinished products inactive (`is_active: false`) until verified.

---

## 8. Troubleshooting

| Issue | Cause & Fix |
|---|---|
| Image upload fails (`400`) | File exceeds 5 MB, is SVG/HTML, or magic bytes do not match extension. Re-export as JPEG/PNG/WebP/AVIF. |
| Image does not appear | Ensure upload succeeded and `product_images` row exists; check `/uploads/...` is served by backend. |
| Duplicate SKU (`409`) | Another product or variant already uses that SKU; choose a unique SKU. |
| Product missing in `/products` | Product has `is_active = false` or seller account is not active. |
| Cannot edit `product.stock` | Product has active variants; edit stock on each variant instead. |
| Invalid specs on `/compare` | Ensure `specifications` is a valid JSON object string (e.g. `{"Color":"Black"}`). |

---

## 9. Demo vs. Live Data Separation

- Never run E2E tests or `seed.py` against a live catalog database.
- Keep `shopsphere` (main), `shopsphere_backend_test` (pytest), and `shopsphere_e2e_test` (Playwright) strictly separate.
