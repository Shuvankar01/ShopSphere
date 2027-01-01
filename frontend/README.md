# ShopSphere — Frontend

Production-grade React + TypeScript + Tailwind storefront for the **ShopSphere** e-commerce platform. Part of a monorepo with a Python/FastAPI backend under `backend/` — talks to it over REST via `VITE_API_BASE_URL` (default `http://localhost:8000`).

## Stack

- **TanStack Start** (React 19 + Vite) with file-based routing
- **TypeScript**, **Tailwind v4**, **shadcn/ui**
- **TanStack Query** for server state, **react-hook-form + Zod** for forms
- **JWT auth** (access + refresh) with automatic refresh on 401
- Role-based UI guards: `customer`, `seller`, `admin`

## Pages

| Surface  | Routes                                                                                                                                                                                                                                                         |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public   | `/`, `/products`, `/products/:id`, `/login`, `/register`                                                                                                                                                                                                       |
| Customer | `/dashboard`, `/cart`, `/checkout`, `/orders`, `/orders/:id`, `/wishlist`, `/profile`                                                                                                                                                                          |
| Seller   | `/seller/apply` (submit seller application), `/seller/products` (CRUD listings, SKU/brand/specs, variants, multi-image gallery, category/brand requests), `/seller/inventory` (stock tracking), `/seller/orders` (own order items), `/seller/dashboard` (KPIs) |
| Admin    | `/control-center`, `/control-center/users`, `/control-center/orders`, `/control-center/products`, `/control-center/coupons`, `/control-center/catalog-requests` (private; not linked from public UI)                                                           |

## Setup

```bash
npm ci
cp .env.example .env       # set VITE_API_BASE_URL
npm run dev
```

Open http://localhost:5173.

### Environment

| Var                 | Description                                                    |
| ------------------- | -------------------------------------------------------------- |
| `VITE_API_BASE_URL` | Base URL of your FastAPI backend, e.g. `http://localhost:8000` |

## Expected backend contract

The frontend talks to these endpoints (all JSON, JWT bearer auth except where noted). Match these in your FastAPI app — see the type contracts in `src/lib/types.ts`.

### Auth

- `POST /api/auth/register` → `{ access_token, refresh_token, token_type:"bearer", user }` (role: `customer`|`seller` only)
- `POST /api/auth/login` → same shape (rate-limited: 429 after 5 failed attempts/min per IP+email)
- `POST /api/auth/refresh` body `{ refresh_token }` → `{ access_token, refresh_token? }`
- `POST /api/auth/logout` (auth) → `204` — client discards its tokens; JWTs are stateless
- `POST /api/auth/change-password` (auth) body `{ current_password, new_password }` → `204`

### Users

- `GET /api/users/profile` → `User`
- `PUT /api/users/profile` body `{ full_name, email }` → `User`

### Products

- `GET /api/products?q=&category=&brand_id=&min=&max=&min_rating=&in_stock=&has_discount=&sort=&seller_id=&page=&limit=&include_inactive=` → `Paginated<Product>` (public: active only; a missing or stale bearer token is ignored, so browsing never 401s). `include_inactive=true` requires seller/admin auth and is scoped server-side. `q` also matches SKU; `category` includes descendant categories; `sort` = `newest`|`price_asc`|`price_desc`|`rating`
- `GET /api/products/:id` → `Product` (404 for inactive products unless owner/admin; public)
- `GET /api/products/:id/related?limit=` → `Product[]` (same category, same brand first, max 24)
- `POST/PUT/DELETE /api/products[/:id]` (seller/admin; delete is a soft deactivation)
- `GET /api/products/:id/reviews` → `Review[]` (public; includes reviewer name and uploaded images)
- `POST /api/products/:id/reviews` body `{ rating, comment?, image_urls?: string[] }` → `Review` (auth + verified purchase; one review per product per user; text optional, up to 5 previously uploaded image URLs)
- `POST /api/products/:id/reviews/images` — multipart `file` → `{ url }` (auth + verified purchase, JPEG/PNG/WebP ≤ 5 MB). Upload first, then pass the returned `url`s as `image_urls` when posting the review.
- `GET /api/products/search/suggestions?q=` → `string[]`
- Images (public read; seller/admin write, own product):
  - `GET /api/products/:id/images` → `ProductImage[]` (public, ordered by `sort_order`; safe to call with no/stale token)
  - `POST /api/products/:id/images/upload` — multipart `file` (PNG/JPEG/WebP/GIF, ≤ 5 MB) → `ProductImage`
  - `POST /api/products/:id/images` body `{ url, alt_text?, sort_order? }` → `ProductImage` (safe external URL)
  - `PUT /api/products/:id/images/reorder` body `{ image_ids: string[], primary_image_id? }` → `ProductImage[]` (owner only, max 5 images, rejects foreign ids)
  - `DELETE /api/products/:id/images/:image_id` → `204`
- Variants (seller/admin, own product):
  - `POST /api/products/:id/variants` body `{ sku, name, price_override?, stock, attributes? }` → `ProductVariant` (duplicate SKU → 409)
  - `PUT /api/products/:id/variants/:variant_id` → `ProductVariant`
  - `DELETE /api/products/:id/variants/:variant_id` → `204`
  - When active variants exist, `product.stock` = sum of active variant stock (editing `product.stock` directly is then blocked)

> **Money contract:** all catalog and order amounts are INR. `price` is the **selling price**, `mrp` is the optional original/list price, and `discount_percentage` is the derived saving; `discount_price` is a legacy input column kept only for backward compatibility and is `NULL` for new/updated rows. Display goes through `formatCurrency` (`src/lib/format.ts`, en-IN), e.g. `₹1,44,900.00`.
>
> All monetary/rating fields (`price`, `mrp`, `discount_percentage`, `rating`, `subtotal`, `discount_amount`, `total`, `unit_price`, `total_amount`, `discount_value`, `min_order_amount`, `price_override`) are serialized as **JSON strings** by the backend and normalized to numbers by the API layer (`src/lib/api/normalize.ts`). `specifications` is a JSON-object string (`{"Color":"Black"}`).

### Categories

- `GET /api/categories` → `Category[]` (`parent_id` supports nesting; category list includes descendants in product filters)
- `POST /api/categories` (admin) body `{ name, description?, parent_id? }` → `Category` (cycle-creating parent → 400/409)
- `PUT /api/categories/:id` (admin) body `{ name?, description?, parent_id?, is_active? }` → `Category`

### Brands

- `GET /api/brands` → `Brand[]`
- `POST /api/brands` (admin) body `{ name, description?, logo_url? }` → `Brand`
- `PUT /api/brands/:id` (admin) body `{ name?, description?, logo_url?, is_active? }` → `Brand`

### Catalog requests

- `GET /api/catalog-requests?status=` → `CatalogRequest[]` (sellers see their own; admins see all, optional `pending|approved|rejected` filter)
- `POST /api/catalog-requests` (seller/admin) body `{ request_type: category|brand, name, description? }` → `CatalogRequest` (201; duplicate/normalized-existing name → 409)
- `POST /api/catalog-requests/:id/review` (admin) body `{ action: approve|reject, review_note? }` → `CatalogRequest` (approval creates the category/brand and exposes its id on the request)

### Cart

- `GET /api/cart` → `Cart` (`{ id, user_id, items[], subtotal, discount_amount, total, coupon_code?, item_count }`)
- `POST /api/cart/add` body `{ product_id, quantity }` → `Cart`
- `POST /api/cart/buy-now` body `{ product_id, quantity }` → `Cart` (Buy Now: sets that line's quantity exactly instead of adding a second line; stock/auth checked)
- `PUT /api/cart/update` body `{ product_id, quantity }` → `Cart`
- `DELETE /api/cart/remove?product_id=…` → `Cart`
- `POST /api/cart/coupon` body `{ code }` → `Cart` (applies coupon; discount re-derived on every cart change)
- `DELETE /api/cart/coupon` → `Cart` (removes coupon)

### Coupons

- `GET /api/coupons` → `Coupon[]` (admin)
- `POST /api/coupons` (admin) body `{ code, discount_type: percent|fixed, discount_value, min_order_amount?, max_uses?, starts_at?, ends_at?, is_active? }` → `Coupon`
- `PUT /api/coupons/:id` (admin) `CouponUpdate` → `Coupon`
- `DELETE /api/coupons/:id` (admin) → `204` (deactivates)
- Usage is recorded at checkout (bound to the order), max once per user; the discount flows into `order.discount_amount` / `order.total_amount`

### Inventory

- `GET /api/inventory/mine` → `LowStockItem[]` (seller: own products; admin: all)
- `GET /api/inventory/low-stock?limit=` → `LowStockItem[]` (below threshold)
- `GET /api/inventory/products/:product_id` → `Inventory` (`{ physical_stock, reserved_stock, available_stock, low_stock_threshold, is_low_stock }`)
- `PUT /api/inventory/products/:product_id` body `{ physical_stock, low_stock_threshold? }` → `Inventory` (seller, own product)
- `POST /api/inventory/products/:product_id/adjust` body `{ quantity, note? }` → `Inventory` (seller: ±own stock; admin: any; negative result → 400)

### Wishlist

- `GET /api/wishlist` → `Wishlist` (`{ id, user_id, items[] }`)
- `POST /api/wishlist/add` body `{ product_id }` → `Wishlist` (no duplicates; inactive product → 400)
- `DELETE /api/wishlist/remove/:product_id` → `Wishlist`
- `POST /api/wishlist/move-to-cart` body `{ product_id, quantity? }` → `Cart` (adds to cart; respects the cart's applied coupon; inactive product → 400)

### Orders

- `POST /api/orders/create` body `{ shipping_address, payment_method }` → `Order` (card/paypal/cod/…; 201; atomic stock reserve/coupon record)
- `GET /api/orders` → `Order[]` (own orders only)
- `GET /api/orders/:id` → `Order` (owner or admin; 404 otherwise — no existence leak)
- `PUT /api/orders/:id/status` body `{ status }` → `Order` (admin only)

### Payments

- `POST /api/payment/create` body `{ order_id, payment_method }` → `{ transaction_id, status, redirect_url? }` (owner only; 404 unknown/foreign order, 409 already paid/cancelled, 422 invalid method)

### Admin

- `GET /api/admin/dashboard` → `AdminStats` (alias: `GET /api/admin/stats`)
- `GET /api/admin/analytics?start_date=&end_date=&granularity=day|week|month` → `AdminAnalytics` (defaults to the last 30 days; every KPI, trend and breakdown is aggregated from persisted PostgreSQL rows)
- `GET /api/admin/users` → `User[]`
- `GET /api/admin/orders` → `Order[]`
- `GET /api/admin/products` → `Product[]`
- `PUT /api/admin/users/:id/toggle` → `User` (activate/deactivate)
- `PUT /api/admin/products/:id/toggle` → `Product` (activate/deactivate, soft delete)
- `PUT /api/admin/orders/:id/status` body `{ status, reason? }` → `Order` (same rules as `PUT /api/orders/:id/status`)
- `GET /api/admin/coupons` → `Coupon[]`, `POST /api/admin/coupons` → `Coupon` (admin aliases of `/api/coupons`)
- `GET /api/admin/reviews[?status=]` → `Review[]`, `POST /api/admin/reviews/:id/moderate` body `{ action }` → `Review`
- `GET /api/admin/audit-logs` → `AuditLog[]`
- Coupon/brand/category management live under `POST/PUT/DELETE /api/coupons`, `/api/brands`, `/api/categories` (admin-only, see above)

### CORS

The backend registers `CORSMiddleware` as the outermost middleware with an explicit origin allow-list (`BACKEND_CORS_ORIGINS`), `allow_credentials=True`, `allow_methods=["*"]`, and `allow_headers=["*"]`. Never combine a `*` origin with credentials. Public catalog endpoints (`GET /api/products`, `/api/products/:id`, `/api/products/:id/images`, `/api/products/:id/reviews`) accept anonymous requests and ignore stale bearer tokens; protected endpoints still return 401. See `frontend/src/lib/api/client.ts` for the client base URL.

## Project layout

```
src/
  routes/                       # File-based pages (TanStack Router)
  components/
    layout/    Header, Footer, AppShell
    products/  ProductCard, ProductGrid
    ui/        shadcn primitives
  lib/
    api/       Typed REST modules (auth, products, cart, coupons, inventory, wishlist, orders, payments, users, admin, normalize)
    auth/      AuthContext, RequireAuth guard, tokenStore
    types.ts   Shared TypeScript contracts
    schemas.ts Zod form schemas
    format.ts  Currency / date helpers
  hooks/       useCart
```

## Auth flow

1. `login` / `register` stores `access_token` + `refresh_token` in `localStorage`.
2. Every API call attaches `Authorization: Bearer <access>`.
3. On `401`, the client transparently calls `/api/auth/refresh` once and retries. If refresh fails, the user is signed out.
4. Role-gated routes use `<RequireAuth roles={['admin']}>`.

## Building the FastAPI backend

The backend lives in this repo under `backend/` (FastAPI + SQLAlchemy + Alembic + PostgreSQL + bcrypt + JWT). Match the endpoints above and the types in `src/lib/types.ts`. With CORS enabled and `VITE_API_BASE_URL` set, the frontend is plug-and-play.

## E2E Testing (Playwright)

End-to-end tests run against the Vite dev server and a locally running FastAPI backend. They use a dedicated PostgreSQL test database (`shopsphere_test`) — never production data.

### Prerequisites

- PostgreSQL running locally with the `shopsphere_test` database available.
- FastAPI backend running on `http://localhost:8000` with `DATABASE_URL` pointing to `shopsphere_test`.
- Test database seeded (see `backend/scripts/seed.py`).
- Browser binaries installed (handled automatically by Playwright on first run).

### Installation & Browser Setup

```bash
cd frontend
npm install
npx playwright install chromium
```

### Commands

| Command                  | Description                             |
| ------------------------ | --------------------------------------- |
| `npm run test:e2e`       | Run all Playwright E2E tests headlessly |
| `npm run test:e2e:ui`    | Run Playwright in interactive UI mode   |
| `npm run test:e2e:debug` | Run in debug mode (step through tests)  |

### Test Environment Safety

- Tests must **never** point at production URLs or credentials.
- Base URL is `http://localhost:5173` (Vite dev server).
- API base is `http://localhost:8000` (FastAPI backend).
- Test users are created via the public register API, not via direct DB inserts.
- Do not reset, drop, truncate, or overwrite databases.
- Do not delete existing user data.

### E2E Scenarios Covered

- **Public storefront**: homepage, product listing, product detail page, search/filter behavior.
- **Customer journey**: registration/login, invalid login rejection (API-level), authenticated dashboard access, cart add-to-cart, demo checkout flow (create order → simulated payment → order confirmation), order history.
- **Seller access**: seller registration/login, seller dashboard/products access, customer rejection from seller routes.
- **Admin access**: admin login, control center access, admin-only route enforcement, customer denial of admin routes.

### Known Limitations

- E2E tests use API-based authentication (setting tokens in `localStorage` directly) rather than simulating UI form submission, due to React form handling complexities with Playwright.
- Tests that depend on product availability will skip if no products exist in the catalog.
- The `shopsphere_test` database must be created and seeded before running E2E tests.
