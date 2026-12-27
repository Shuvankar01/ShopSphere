# ShopSphere Asset Placement & Media Guide

This document defines the asset structure, specifications, security rules, and exact directory paths where developers and store operators should place static imagery.

---

## 1. Directory Structure & Placement Handoff

Place final photography and branding assets in the designated directories under `frontend/public/images/`:

| Directory Path | Purpose / Description | Allowed Formats | Recommended Dimensions | Aspect Ratio | Fit Strategy |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `frontend/public/images/branding/` | Store logos, wordmarks, email headers | WebP, PNG | 400×200px (logo), 800×200px (wordmark) | ~2:1 or ~4:1 | `object-contain` |
| `frontend/public/images/banners/hero/` | Homepage hero banners (desktop & mobile) | WebP, JPEG | Desktop: 1920×600px<br>Mobile: 768×900px | 16:5 (desktop)<br>6:7 (mobile) | `object-cover` |
| `frontend/public/images/banners/promotions/` | Category promotions & campaign strip banners | WebP, JPEG | 1200×400px | 3:1 | `object-cover` |
| `frontend/public/images/banners/seasonal/` | Seasonal / flash-sale showcase banners | WebP, JPEG | 1200×400px or 1600×500px | 3:1 | `object-cover` |
| `frontend/public/images/categories/` | Category card thumbnails & grid tiles | WebP, JPEG, PNG | 600×600px | 1:1 (Square) | `object-cover` |
| `frontend/public/images/products/electronics/` | Electronics packshots & gallery images | WebP, JPEG, PNG | 1000×1000px (hero), 400×400px (thumb) | 1:1 or 4:5 | `object-contain` |
| `frontend/public/images/products/fashion/` | Apparel, apparel models, shoes & accessories | WebP, JPEG, PNG | 1000×1250px (portrait) | 4:5 (Portrait) | `object-contain` / `cover` |
| `frontend/public/images/products/home/` | Home goods, kitchenware, furniture | WebP, JPEG, PNG | 1000×1000px | 1:1 (Square) | `object-contain` |
| `frontend/public/images/products/beauty/` | Cosmetics, skincare bottles & packages | WebP, JPEG, PNG | 1000×1000px | 1:1 (Square) | `object-contain` |
| `frontend/public/images/products/appliances/` | Home & kitchen electrical appliances | WebP, JPEG, PNG | 1000×1000px | 1:1 (Square) | `object-contain` |
| `frontend/public/images/products/accessories/` | Bags, wallets, sunglasses, gadgets | WebP, JPEG, PNG | 1000×1000px | 1:1 (Square) | `object-contain` |
| `frontend/public/images/brands/` | Brand and partner company logos | WebP, PNG | 400×200px | 2:1 | `object-contain` |
| `frontend/public/images/placeholders/` | Neutral system fallbacks (`product.jpg`, `product.png`) | JPEG, PNG, WebP | 400×400px | 1:1 (Square) | `object-contain` |
| `frontend/public/images/avatars/` | Default user & customer profile avatars | WebP, PNG, JPEG | 256×256px | 1:1 (Square) | `object-cover` |

---

## 2. Media Compliance & Security Standards

### Strict Format Enforcement
- **Approved Formats:** WebP, AVIF, JPEG/JPG, PNG.
- **Strictly Prohibited:** SVG artwork or illustration files, inline decorative SVGs in uploaded content, video files / players, and base64-encoded binary payloads in product listings.

### Backend Upload Hardening (`app/services/image_service.py`)
1. **Magic Byte Signature Inspection:** Binary file headers are checked for genuine JPEG (`\xFF\xD8\xFF`), PNG (`\x89PNG\r\n\x1a\n`), WebP (`RIFF...WEBP`), or AVIF (`ftyp avif`). Mismatched extensions and MIME types are immediately rejected with HTTP 400.
2. **Rejection of SVG / XML / Executables:** Any file containing `<svg`, `<?xml`, `<!DOCTYPE html`, `<html`, or executable markers (`MZ`, `\x7fELF`, `#!`) is blocked.
3. **Decompression Bomb Protection:** Dimension metadata is extracted from image headers without loading whole bitmaps into memory. Max dimensions are capped at 8,192px width/height and 32 megapixels total resolution.
4. **Path Traversal Prevention:** Client-provided filenames are stripped and rejected if they contain path separators (`/`, `\`) or traversal sequences (`..`). Files are saved with server-generated cryptographic UUIDs (`uuid.uuid4().hex.<ext>`).
5. **Enforced File Size Limit:** Hard cap at 5MB (`settings.MAX_IMAGE_SIZE_MB`).

---

## 3. Frontend Component Conventions

### `<ProductImage />`
- **Location:** `frontend/src/components/products/ProductImage.tsx`
- **Aspect Ratio Reservation:** Provides fixed CSS aspect ratios (`aspect-[1/1]`, `aspect-[4/5]`, `aspect-[16/9]`) to avoid Cumulative Layout Shift (CLS).
- **Fit Strategy:** Uses `object-contain` for packshots to avoid product distortion.
- **Loading & Decoding:** `loading="lazy"` and `decoding="async"` for standard catalog items; `loading="eager"`, `decoding="sync"`, and `fetchPriority="high"` when `priority={true}` (LCP images).
- **Fallback Guard:** If an image fails to load, `onError` safely swaps to `/images/placeholders/product.jpg` with a single-flight guard to prevent infinite re-render loops.
