# ShopSphere — Multi-Vendor E-Commerce Marketplace

ShopSphere is a full-stack multi-vendor e-commerce marketplace built as a portfolio and staging-ready reference application using **FastAPI + PostgreSQL + SQLAlchemy + Alembic** on the backend and **React 19 + TypeScript + TanStack Start/Router/Query + Vite + Tailwind CSS v4** on the frontend.

It implements end-to-end customer shopping, multi-attribute product variants, side-by-side comparison, signed checkout quotes, order snapshots, binary PDF receipts, seller onboarding with private KYC document review, multi-address fulfilment, and an administrator control center.

> **Portfolio / Demo Boundary:** ShopSphere is **not** a live commercial store. Payments, tax calculations, courier tracking, seller settlements, and AI helper endpoints operate in local demo/simulation mode with no external payment gateway, tax engine, courier API, or live LLM calls.

---

## Screenshots

All screenshots below show synthetic test data captured from the running local application.

### Storefront & Department Discovery

| Homepage & Unified Account Menu | Nine-Department Discovery Grid |
| :---: | :---: |
| ![ShopSphere homepage desktop](docs/reports/screenshots/final-release/01_homepage_desktop.png) | ![ShopSphere Explore Categories 3x3 grid](docs/reports/screenshots/final-release/03_explore_categories.png) |

| Product Catalog (10 Verified Products) | Product Detail Gallery (`Levi's 501`) |
| :---: | :---: |
| ![ShopSphere product catalog desktop](docs/reports/screenshots/final-release/04_product_listing_desktop.png) | ![ShopSphere product detail gallery](docs/reports/screenshots/final-release/07_product_detail_gallery.png) |

### Discovery, Search & Empty Category Handling

| Search Results (`Ray-Ban`) | Empty Category State |
| :---: | :---: |
| ![ShopSphere search results](docs/reports/screenshots/final-release/08_product_search_results.png) | ![ShopSphere empty category state](docs/reports/screenshots/final-release/09_empty_category_state.png) |

| Mobile Storefront (`390×844`) | Tablet Catalog (`768×1024`) |
| :---: | :---: |
| ![ShopSphere mobile homepage](docs/reports/screenshots/final-release/02_homepage_mobile.png) | ![ShopSphere tablet product catalog](docs/reports/screenshots/final-release/12_final_responsive_tablet.png) |

### Seller & Administrator Workspaces

| Seller Product Management | Admin Control Center |
| :---: | :---: |
| ![ShopSphere seller product management](docs/reports/screenshots/final-release/11_seller_product_management.png) | ![ShopSphere admin product management](docs/reports/screenshots/final-release/10_admin_product_management.png) |

---

## Key Features

### Customer & Marketplace
- **Discovery & Navigation:** Two-row header with Ctrl+K search suggestions, nine-department horizontal navigation, desktop mega menus, mobile department accordion, and unified Account dropdown.
- **Catalog & Product Details:** Search, department/brand/price/stock/sale filtering, sorting, image gallery, multi-attribute variants (e.g., color/size), specifications tab, and review/Q&A tabs.
- **Wishlist & Comparison:** Persistent wishlist and up to 4-product side-by-side comparison matrix highlighting differing attributes.
- **Cart & Hardened Checkout:** Variant-aware cart, server-authoritative pricing, coupon validation, configurable estimated tax, shipping method selection, and HMAC-SHA256 signed checkout quotes (`POST /api/orders/quote` → mandatory `quote_id` on order creation) with canonical 7-field destination fingerprinting and saved-address row locking.
- **Post-Purchase:** Order history, order confirmation, cancellation (with inventory restoration), return requests, notifications, customer support tickets, and buyer delivery address book.
- **Receipts & PDF Export:** Authenticated HTML receipt preview (`/orders/$id/receipt`) plus genuine binary PDF download via `GET /api/orders/{id}/invoice.pdf` (`fpdf2`).

### Seller
- **Onboarding:** Atomic seller application submission (`/seller/apply` → `POST /api/seller-applications/onboard`) with private KYC document upload.
- **Workspace (`/seller/*`):** Operations hub dashboard, product creation & editing (with optional cover image and optional MRP validation), variant/inventory management, and order fulfilment tracking.
- **Fulfilment Locations:** Multiple seller pickup/dispatch addresses with historical fulfilment pickup-address snapshots persisted on orders.
- **Profile:** Seller profile management including optional phone number.

### Administrator
- **Control Center (`/control-center`, guarded `/admin` alias):** Executive analytics dashboard, user & seller management, catalog (products, categories, brands, catalog requests), orders, returns/refunds, reviews, coupons, banners, support tickets, notifications, audit logs, and store settings.
- **Seller Review & Private KYC:** Pending/approved/rejected application review dialog with authenticated preview of private KYC files (non-static storage), masked tax IDs, and decision audit logging.

---

## Technology Stack

### Backend (`backend/`)
- **Runtime:** Python 3.14.5 (minimum Python 3.12+)
- **API Framework:** FastAPI `0.139.2` + Uvicorn
- **Validation & Settings:** Pydantic `2.13.4`, `pydantic-settings`, `email-validator`
- **Database & Migrations:** PostgreSQL (local PG 18.6; Docker `postgres:16-alpine`), SQLAlchemy `2.0.51`, Alembic `1.18.5`, `psycopg[binary]` `3.3.4`
- **Security & Auth:** `PyJWT` `2.13.0`, `passlib[bcrypt]`, `bcrypt` (`<5`), `cryptography`
- **Documents & Uploads:** `fpdf2` `2.9.0` (PDF receipts), `python-multipart`
- **Testing & Quality:** `pytest`, `pytest-asyncio`, `pytest-cov`, `httpx`, `ruff`, `black`, `isort`, `pre-commit`

### Frontend (`frontend/`)
- **Core:** React `19.2.x`, TypeScript `5.8.x`, Node.js `24.13.1` (Docker `node:22` SSR; minimum Node 20+)
- **Routing & State:** TanStack Start, TanStack Router, TanStack Query `5.x`
- **Build & Styling:** Vite `8.x`, Nitro, Tailwind CSS v4, `tw-animate-css`, shadcn/Radix UI primitives, Lucide icons, Recharts, Embla Carousel, Sonner
- **Forms & Validation:** React Hook Form, `@hookform/resolvers`, Zod `3.x`
- **Testing & Quality:** Vitest, Testing Library, Playwright (Chromium), ESLint, Prettier

### Infrastructure
- **Containerization:** Docker Engine & Docker Compose (`docker-compose.yml` production-style build + `docker-compose.override.yml` Vite HMR dev override)

> **Note:** Redis is **not** used in runtime code (an in-memory rate limiter is used instead; the unused `redis` package was removed from `requirements.txt`). The AI helper service (`backend/app/services/ai_provider.py`) is currently **mock/rule-based** and does not call Gemini or any external LLM API.

---

## Architecture

```mermaid
flowchart LR
    Browser["Browser (Customer / Seller / Admin)"]
    Frontend["Frontend<br/>React 19 + TanStack Start<br/>(Vite Dev :5173 / SSR :3000)"]
    Backend["Backend API<br/>FastAPI (:8000)<br/>Routers -> Services -> Repositories"]
    DB[("PostgreSQL<br/>40 Tables · Alembic head b2c3d4e5f6a7")]
    PubUploads[("Public Uploads Volume<br/>/app/uploads")]
    PrivKYC[("Private KYC Volume<br/>/app/private_uploads<br/>(non-static, auth-only)")]
    PDF["fpdf2<br/>Binary PDF Receipt Generator"]

    Browser -->|HTTP| Frontend
    Browser -->|REST + Bearer JWT| Backend
    Frontend -->|SSR / API Base URL| Backend
    Backend -->|SQLAlchemy / psycopg| DB
    Backend -->|Product Images| PubUploads
    Backend -->|Admin-only Stream| PrivKYC
    Backend -->|GET /api/orders/:id/invoice.pdf| PDF
```

---

## Role & Permission Model

Account **role** (`customer`, `seller`, `admin`) and account **status** (`active`, `pending`, `rejected`, `suspended`) are enforced on the server:

| Role / State | Public Registration | Key Access |
| :--- | :--- | :--- |
| **Customer** (`customer`, `active`) | Yes (`/register` always creates `customer` + `active`; client role tampering is ignored) | Browse, compare, wishlist, cart, checkout, orders, receipts, returns, address book, notifications, support tickets, submit seller application |
| **Pending Seller Applicant** (`seller`/`customer`, application `pending`) | Via `/seller/apply` onboarding endpoint | Sees explicit pending-review state on `/login` and `/seller/apply`; cannot access seller catalog/order endpoints until approved |
| **Approved Seller** (`seller`, `active`) | Admin approval only (`POST /api/admin/seller-applications/{id}/review`) | Customer features plus `/seller/dashboard`, product/variant/inventory CRUD, pickup addresses, seller order fulfilment |
| **Rejected Applicant** (application `rejected`) | N/A | Sees explicit rejection status and reason on `/login`; no seller privileges |
| **Administrator** (`admin`, `active`) | CLI script only (`backend/scripts/create_admin.py` or `seed.py`) | `/control-center` (and guarded `/admin` alias): user/seller management, private KYC review, catalog, orders, returns, coupons, banners, audit logs, settings |

---

## Repository Structure

```text
ShopSphere/
├── README.md                              # Project overview & setup (this file)
├── AGENTS.md                              # Repo coding & workflow conventions
├── CONTRIBUTING.md                        # Contribution guidelines
├── .gitignore                             # Secrets, uploads, private KYC, builds, caches
├── .env.example                           # Safe root environment template
├── docker-compose.yml                     # Production-style Compose stack
├── docker-compose.override.yml            # Local dev override (Vite HMR + uvicorn reload)
├── backend/
│   ├── Dockerfile                         # Backend container image
│   ├── .dockerignore                      # Excludes secrets, uploads, private_uploads, tests
│   ├── .env.example                       # Safe backend environment template
│   ├── requirements.txt                   # Python dependency manifest
│   ├── alembic.ini & alembic/versions/    # 19 Alembic migrations (head: b2c3d4e5f6a7)
│   ├── app/                               # FastAPI routers, services, repositories, models, schemas
│   ├── scripts/                           # seed.py, create_admin.py, maintenance utilities
│   ├── tests/                             # PostgreSQL-backed pytest suite
│   ├── uploads/                           # Local runtime product uploads (ignored by Git)
│   └── private_uploads/                   # Local private KYC files (ignored by Git, non-static)
├── frontend/
│   ├── Dockerfile                         # Multi-stage dev & production SSR targets
│   ├── .dockerignore                      # Excludes node_modules, secrets, test reports
│   ├── .env.example                       # Safe frontend environment template
│   ├── package.json & package-lock.json   # npm manifest & lockfile
│   ├── public/images/                     # 9 category JPEGs + 68 WebP product photos (10 active = 34 synced) + placeholder
│   ├── src/
│   │   ├── routes/                        # TanStack Router file-based pages
│   │   ├── components/                    # Layout, account, products, home, admin, UI primitives
│   │   ├── hooks/                         # Shared React hooks
│   │   └── lib/                           # API clients, AuthContext, compare, types, utilities
│   └── tests/e2e/                         # 14 active Playwright E2E suites + helpers
├── docs/
│   ├── README.md                          # Documentation index
│   ├── PRODUCT_CATALOG_MAINTENANCE_GUIDE.md
│   ├── screenshots/                       # 11 historical baseline screenshots
│   └── reports/                           # Completion reports + final-release/ (12 verified screenshots)
└── scripts/
    └── init-test-db.sh                    # Docker PostgreSQL test DB initializer
```

---

## Prerequisites

- **Python:** 3.12+ (tested on `3.14.5`)
- **Node.js & npm:** Node.js 20+ (tested on `24.13.1`, npm `11.8.0`)
- **PostgreSQL:** 16+ (local dev tested on `18.6`; Docker uses `postgres:16-alpine`) — *SQLite is not supported and is rejected by both app startup and tests*
- **Docker Engine & Compose v2** (optional, for containerized runs)

---

## Environment Configuration

Copy the safe example templates and fill in local values. **Never commit `.env` files or real credentials.**

- **Root (`.env.example`):** Used by Docker Compose (`POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`, `SECRET_KEY`, `QUOTE_SIGNING_KEY`, `QUOTE_KEY_ID`, `ENVIRONMENT`, `BACKEND_CORS_ORIGINS`, `VITE_API_BASE_URL`).
- **Backend (`backend/.env.example` → `backend/.env`):**
  - **Required:** `DATABASE_URL` (format: `postgresql+psycopg://<user>:<password>@<host>:<port>/<dbname>`).
  - **Security:** `SECRET_KEY` (generate with `python -c "import secrets; print(secrets.token_hex(32))"` — production mode refuses weak/short defaults under 32 chars), optional `QUOTE_SIGNING_KEY`, `QUOTE_KEY_ID`, `ALGORITHM` (`HS256`), `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS`.
  - **App & Storage:** `ENVIRONMENT` (`development` | `production`), `BACKEND_CORS_ORIGINS` (comma-separated origins), `REQUIRE_MAIN_IMAGE_FOR_PUBLIC` (`true` by default), optional `PUBLIC_IMAGES_DIR` (set to `/app/public_images` inside Docker), optional `UPLOAD_DIR`, `PRIVATE_UPLOAD_DIR`, `MAX_IMAGE_SIZE_MB` (`5`).
  - **Demo Pricing:** `TAX_RATE` (default `0.10`, flat demo calculation), `CURRENCY` (`INR`).
- **Frontend (`frontend/.env.example` → `frontend/.env`):**
  - `VITE_API_BASE_URL` (default fallback in client: `http://localhost:8000`).

---

## Local Development Setup

### Windows PowerShell (Primary Developer Workflow)

**1. Create PostgreSQL databases** (development + dedicated test databases):
```sql
CREATE DATABASE shopsphere;
CREATE DATABASE shopsphere_backend_test;
CREATE DATABASE shopsphere_e2e_test;
```

**2. Backend (`backend/`):**
```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend\.env with your local DATABASE_URL and generated SECRET_KEY
alembic upgrade head
python scripts/seed.py
uvicorn app.main:app --reload --port 8000
```

**3. Frontend (`frontend/` in a second terminal):**
```powershell
Set-Location frontend
npm ci
Copy-Item .env.example .env
# Confirm VITE_API_BASE_URL=http://localhost:8000
npm run dev
```

Visit `http://localhost:5173` (frontend) and `http://localhost:8000/docs` (Swagger OpenAPI UI).

### macOS / Linux Equivalent

Replace `.\.venv\Scripts\Activate.ps1` with `source .venv/bin/activate` and `Copy-Item` with `cp`.

---

## Docker Development & Production

| Mode | Command | Frontend | Backend | PostgreSQL |
| :--- | :--- | :--- | :--- | :--- |
| **Development** (`docker-compose.yml` + `docker-compose.override.yml`) | `docker compose up -d --build` | Vite HMR on `:5173` (`target: dev`) | `uvicorn --reload` on `:8000` | `postgres:16-alpine` on host `:5433` |
| **Production-style** (`docker-compose.yml` only) | `docker compose -f docker-compose.yml up -d --build` | Node 22 SSR server on `:3000` | `uvicorn` on `:8000` | `postgres:16-alpine` on host `:5433` |

**Services & Persistent Volumes:**
- `db` (`shopsphere-db`): PostgreSQL 16-alpine with `pg_isready` health check and persistent `pgdata` volume.
- `migration` (`shopsphere-migration`): One-shot container running `alembic upgrade head` before backend startup.
- `backend` (`shopsphere-backend`): FastAPI with `/health` health check, `REQUIRE_MAIN_IMAGE_FOR_PUBLIC=true`, read-only `./frontend/public/images:/app/public_images:ro` mount (`PUBLIC_IMAGES_DIR=/app/public_images`), public `uploads_data` (`/app/uploads`, external volume `shopsphere_uploads_data`), and separate private `private_uploads_data` (`/app/private_uploads`).
- `frontend` (`shopsphere-frontend`): Builds and serves the TanStack Start SSR app.

```powershell
# Inspect container status and health
docker compose ps
curl http://localhost:8000/health

# Stop containers safely (NEVER add -v unless you intend to wipe volumes)
docker compose down
```

**Production Deployment Checklist:** Do not deploy the default Compose configuration directly to the public internet. Set `ENVIRONMENT=production`, supply strong external `SECRET_KEY` and `QUOTE_SIGNING_KEY` values (>=32 chars), restrict `BACKEND_CORS_ORIGINS` to your HTTPS domains, configure TLS termination, replace local disk uploads with durable backup/object storage, and integrate real payment/tax/courier providers.

---

## Database & Migrations

- **Engine:** PostgreSQL only (SQLite URLs are explicitly rejected).
- **Models:** `backend/app/models/` (`40` tables, registered in `app/models/__init__.py`, `app/main.py`, and `alembic/env.py`).
- **Migrations:** `backend/alembic/versions/` (`19` revisions; current head: `b2c3d4e5f6a7`). No new migration is required for image-verified publication.
- **Catalogue State (Image-Verified Release):** Only **10 verified image-backed products** (`34` synced WebP gallery images across 4 active departments: Clothing & Fashion `5`, Bags & Accessories `2`, Beauty & Personal Care `2`, Books & Education `1`) are published publicly. Historical records with order/cart/inventory-movement references are preserved archived (`is_active=false` — `57` on host `shopsphere`, `53` on Docker `shopsphere-db`). `170` unreferenced image-less rows were safely removed on host DB after verified `pg_dump` backups.
- **Scripts:** `backend/scripts/seed.py` (demo catalog & initial admin) and `backend/scripts/create_admin.py` (interactive/env admin creation). Check those scripts locally for dev-only seed behavior — never use default seed passwords in any shared or deployed environment.

```powershell
Set-Location backend
alembic current        # Inspect applied revision
alembic heads          # Inspect repository head
alembic upgrade head   # Apply pending migrations
```

**Database Isolation:**
- `shopsphere` — main local development database.
- `shopsphere_backend_test` — pytest integration test database (tables reset per test run).
- `shopsphere_e2e_test` — isolated Playwright E2E database.
- Docker `shopsphere-db` (`:5433`) — containerized database on persistent volume `shopsphere_pgdata`.

---

## Testing & Quality Checks

Run all commands from inside `backend/` or `frontend/` — there is no root task runner. **Never point test suites at `shopsphere`.**

### Backend (`backend/`)
```powershell
Set-Location backend
$env:TEST_DATABASE_URL="postgresql+psycopg://<user>:<password>@localhost:5432/shopsphere_backend_test"
python -m pytest -q                                    # Full suite
python -m pytest tests/test_auth.py::test_register_user  # Single test
python -m pip check                                    # Dependency consistency
```

### Frontend (`frontend/`)
```powershell
Set-Location frontend
npx vitest run       # Unit & component tests
npx tsc --noEmit     # TypeScript strict check
npx eslint .         # ESLint + Prettier rules
npm run build        # Production SSR + client build
```

### Playwright E2E (`frontend/`)
Requires PostgreSQL running with `shopsphere_e2e_test` migrated to head, a backend uvicorn instance pointed at `shopsphere_e2e_test`, and the Vite dev server on `:5173`.
```powershell
Set-Location frontend
npx playwright test --project=chromium
```

*Latest verified run (final image-verified release):* Backend pytest **`387 passed, 0 failed`** (`5` pre-existing warnings, `shopsphere_backend_test`) · Frontend Vitest **`16/16` files, `119 passed`** · TypeScript **`0` errors** · ESLint **`0` errors** (`8` pre-existing warnings) · Vite client + SSR production build **succeeded** · Playwright E2E **`36 passed, 0 failed`** (`14` suites, `shopsphere_e2e_test`) · Docker Compose (`db`, `migration`, `backend`, `frontend`) **healthy**, `/api/products` returns `10` verified products and `34/34` HTTP `200` WebP URLs.

---

## API Documentation

When the backend is running (`ENVIRONMENT=development`), interactive OpenAPI docs are available at:
- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`
- OpenAPI JSON: `http://localhost:8000/api/openapi.json`

Main API route groups under `/api/*`:
- **Auth & Users:** `/api/auth`, `/api/users`, `/api/addresses`
- **Catalog:** `/api/products`, `/api/categories`, `/api/brands`, `/api/banners`, `/api/reviews`, `/api/questions`
- **Shopping:** `/api/cart`, `/api/wishlist`, `/api/coupons`, `/api/orders` (including `/quote`, `/{id}/invoice.pdf`), `/api/returns`
- **Engagement:** `/api/notifications`, `/api/tickets`, `/api/ai` (mock/rule-based)
- **Seller & Admin:** `/api/seller-applications`, `/api/seller/*`, `/api/admin/*`

---

## File Storage & Media

- **Department Category Photos (`frontend/public/images/categories/*.jpg`):** 9 local editorial JPEG images (`1152×864`, 4:3) powering the Explore Categories grid across all 9 departments.
- **Verified Product Photography (`frontend/public/images/products/`):** **68** uploaded `.webp` files on disk — **34** actively synced and publicly displayed across the **10** verified published products (`BAG-BPK-001`, `BAG-SNG-001`, `BKS-EDU-001`, `BTY-PRC-001`, `BTY-SKN-001`, `CLO-FSH-001`, `CLO-GEN-001`, `CLO-JNS-001`, `CLO-SHR-001`, `CLO-WMN-001`), and **34** unassociated files in 11 mismatched-photo folders kept safely on disk and **never** displayed publicly.
- **Server-Side Visibility Rule:** `REQUIRE_MAIN_IMAGE_FOR_PUBLIC=true` (enforced in `backend/app/utils/product_visibility.py`, `product_repo.py`, `product_service.py`, and `recommendation_service.py`) ensures only active products with a valid matching raster main image on disk appear in public listings, search, suggestions, detail, images, related, reviews, or recommendations. One valid main image is sufficient; optional gallery slots are not required.
- **Fallback Placeholder:** Single canonical `frontend/public/images/placeholders/product.jpg`.
- **Public Runtime Uploads (`backend/uploads/`):** Seller Portal uploads through the API (separate from `frontend/public/images/products/`); ignored by Git and mounted on Docker volume `shopsphere_uploads_data`.
- **Private KYC Uploads (`backend/private_uploads/`):** Sensitive seller verification documents; **never** mounted with `StaticFiles`, ignored by Git & Docker builds, served only via authenticated admin endpoints, and mounted separately on `shopsphere_private_uploads_data`.
- **PDF Receipts:** Generated on demand in memory via `fpdf2` from persisted order snapshots.

For daily product and image workflows, see [docs/PRODUCT_CATALOG_MAINTENANCE_GUIDE.md](docs/PRODUCT_CATALOG_MAINTENANCE_GUIDE.md).

---

## Payment, Taxes & Logistics Limitations

- **Simulated Payments:** Card/UPI/COD checkout records simulated payment statuses only. No real money is collected and no card/bank credentials are stored.
- **Demo Tax Calculation:** `TAX_RATE` (default `0.10`, labeled *Estimated Tax*) is a flat configurable demo multiplier on discounted item subtotals — **not** a legally compliant GST/VAT tax engine.
- **Simulated Logistics:** Expected delivery dates, shipment milestones, and seller fulfilment pickup addresses are persisted locally without courier APIs, shipping labels, or live GPS tracking.
- **Simulated Settlements:** Seller accounting figures and the 10% platform commission shown in the Seller Operations Hub are demo calculations with no real payouts.

---

## AI Functionality

`backend/app/services/ai_provider.py` inspects `GEMINI_API_KEY` and `GEMINI_MODEL` environment variables, but currently executes **local rule-based / mock logic** for natural-language filter parsing, review summaries, and product description drafts. It does **not** make external HTTP calls to the Gemini API or any third-party LLM.

---

## Security Highlights

- **Customer-Only Public Registration:** `/api/auth/register` enforces `role="customer"`, `status="active"`, and case-insensitive unique email constraint (`uq_users_email_lower`).
- **Checkout Quote Integrity:** Customer order creation requires a valid HMAC-SHA256 signed `quote_id` bound to user ID, cart fingerprint, canonical 7-field destination fingerprint, and key rotation support (`QUOTE_KEY_RING`).
- **Saved-Address Locking:** Row-level lock during order creation prevents race conditions between quote review and address mutation.
- **Token Handling:** Single-flight refresh logic in `frontend/src/lib/api/client.ts` and `AuthContext.tsx` preserves valid tokens across aborted requests, page reloads, network blips, and 5xx errors; only explicit `401`/`403` authentication rejections clear session credentials.
- **Private KYC Storage:** Non-static directory with authenticated admin-only preview streaming and masked tax IDs.
- **Production Secret Guard:** `Settings` refuses startup with `ENVIRONMENT=production` if `SECRET_KEY` (or configured `QUOTE_SIGNING_KEY`) is weak, default, or shorter than 32 characters.
- **Dependency Health:** Safe non-breaking npm advisories are tracked and updated without `--force`; see the cleanup report for any remaining deferred major-version advisories.

---

## Known Limitations

- **Demo-only commerce integrations:** No live payment gateway, legal tax/GST engine, courier booking, email/SMS delivery, or external LLM calls.
- **Partial department photography coverage:** All 9 parent departments remain in navigation and Explore Categories, with verified real product photographs currently live for 10 products across 4 departments (Electronics & Computers, Footwear, Grocery, Home & Kitchen, and Sports & Fitness show clean empty states until authentic photographs are uploaded).
- **In-memory rate limiting:** Not distributed across multiple backend worker processes.
- **Token storage:** Browser auth tokens currently use `localStorage` rather than `HttpOnly` secure cookies.
- **No CI/CD pipeline:** Automated tests are run locally; no GitHub Actions workflows are configured.
- **Deferred major dependency upgrades:** Check [SHOPSPHERE_FINAL_CLEANUP_REPORT.md](docs/reports/SHOPSPHERE_FINAL_CLEANUP_REPORT.md) for any advisory requiring a breaking major upgrade (such as `zod` v3 → v4).

---

## Troubleshooting

| Issue | Resolution |
| :--- | :--- |
| PostgreSQL connection refused | Ensure PostgreSQL is running (`5432` locally or `5433` for Docker) and `DATABASE_URL` in `backend/.env` matches user, password, port, and database name. |
| `alembic upgrade head` fails | Verify `backend/.env` exists, `DATABASE_URL` uses `postgresql+psycopg://`, and the target DB exists before migrating. |
| Frontend cannot reach API / CORS error | Confirm backend is running on `:8000`, `VITE_API_BASE_URL` matches, and the frontend origin (`http://localhost:5173` or `:3000`) is listed in `BACKEND_CORS_ORIGINS`. |
| Production startup `ValueError: SECRET_KEY` | Generate a 32+ character random secret (`python -c "import secrets; print(secrets.token_hex(32))"`) and set it in the environment. |
| Docker `uploads_data` external volume missing | Create once with `docker volume create shopsphere_uploads_data` before running `docker compose up`. |
| Missing product images | Verify `frontend/public/images/products/` files exist (and Docker bind-mounts `./frontend/public/images:/app/public_images:ro` with `PUBLIC_IMAGES_DIR=/app/public_images`), then run `python backend/scripts/sync_product_images.py --check`. See [docs/PRODUCT_CATALOG_MAINTENANCE_GUIDE.md](docs/PRODUCT_CATALOG_MAINTENANCE_GUIDE.md). |
| Playwright fails or hits wrong DB | Start a separate uvicorn process pointed at `shopsphere_e2e_test` (`alembic upgrade head` first) and ensure Vite is listening on `:5173`. |
| Upload permission errors (Linux/Docker) | Ensure the container user owns `/app/uploads` and `/app/private_uploads`. |

---

## Documentation

- [Documentation Index](docs/README.md)
- [Final Cleanup Report](docs/reports/SHOPSPHERE_FINAL_CLEANUP_REPORT.md)
- [Master Auth & Commerce Completion Report](docs/reports/SHOPSPHERE_MASTER_AUTH_COMMERCE_COMPLETION_REPORT.md)
- [Whole-Project Audit & Cleanup Blueprint](docs/reports/SHOPSPHERE_FINAL_PROJECT_AUDIT_AND_CLEANUP_BLUEPRINT.md)
- [Daily Product & Image Maintenance Guide](docs/PRODUCT_CATALOG_MAINTENANCE_GUIDE.md)
- [Contributing Guide](CONTRIBUTING.md) · [Agent Conventions](AGENTS.md)
- [Backend Guide](backend/README.md) · [Frontend Guide](frontend/README.md) · [Playwright E2E Guide](frontend/tests/e2e/README.md)

---

## Project Status & License

**Status:** Cleaned, feature-frozen, portfolio- and staging/demo-ready full-stack marketplace. Not intended for live commercial launch without payment, tax, logistics, HTTPS/cookie-auth, and observability upgrades.

**License:** No `LICENSE` file is currently present in this repository. Add an explicit open-source or proprietary license before public distribution if required.
