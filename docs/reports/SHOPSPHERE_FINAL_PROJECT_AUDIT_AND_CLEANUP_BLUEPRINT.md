# ShopSphere — Final Whole-Project Technical Audit, Complete Inventory & Cleanup Blueprint

**Audit Date:** December 27, 2026  
**Project Root:** `C:\Users\shuva\OneDrive\Desktop\ShopSphere`  
**Phase:** Feature Freeze & Final Technical Documentation (Read-Only Audit — zero source, schema, lockfile, Docker, image, or database record changes performed)  
**Source of Truth:** Direct inspection of repository source files, OpenAPI schema (`132` paths / `160` operations), SQLAlchemy `Base.metadata` (`39` tables), Alembic history (`19` revisions, head `b2c3d4e5f6a7`), PostgreSQL read-only queries, `pip check`, `npm audit`, `eslint .`, `tsc --noEmit`, `vitest run`, `vite build`, full `pytest -q`, and single-pass 14-suite Playwright regression (`36` tests).

> **Note on sensitive data:** Zero secrets, passwords, JWT/HMAC keys, PAN/GSTIN values, real user emails/phones, or private KYC document names/contents are included anywhere in this document.

---

## 1. Executive Summary

ShopSphere is a complete, buildable multi-vendor demo e-commerce marketplace built with **FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL (`16`/`18`)** on the backend and **React 19 + TypeScript + TanStack Start/Router/Query + Vite 8 + Tailwind CSS v4 + shadcn/Radix UI** on the frontend.

### Top Newly Verified Findings (Dec 27, 2026)

| Priority | Finding | Verified Evidence |
|---|---|---|
| **P1 (Privacy/Git)** | **`backend/private_uploads/` is NOT in `.gitignore`** (only `backend/uploads/` is ignored), and currently holds **`10`** local KYC test files. | `.gitignore` lines 36–37; `backend/private_uploads/kyc/` exists with `10` files. |
| **P1 (Auth Bug)** | **`AuthContext.refresh()` and `client.ts refreshAccessToken()` still wipe `localStorage` tokens / call `logout()` on ANY error (including aborted requests during rapid reload)**. | Clean single-pass Playwright failure: `master-auth-completion.test.ts:133` redirected to `/login` immediately after saving profile phone + calling `page.reload()`. Confirmed at `frontend/src/lib/auth/AuthContext.tsx:88-95` and `frontend/src/lib/api/client.ts:45-47`. |
| **P1 (Docs Drift)** | **Root `README.md` is stale** — lists Alembic head `8d4e5f6a7b8c` (actual: `b2c3d4e5f6a7`), `368` backend tests (actual: `386`), omits the `9` local category JPEGs, unified profile dropdown, private KYC storage, `users.phone`, and genuine binary PDF receipts. | `README.md` lines 74, 77, 114, 211 vs live DB/code. |
| **P1 (Security Advisories)** | **`npm audit` reports `24` vulnerabilities (`10` moderate, `6` high, `8` critical)** including critical advisories in `@tanstack/react-start`, `@tanstack/start-server-core`, `seroval`, `vite`, and `cross-spawn`, plus high in `zod`, `brace-expansion`, `browserslist`, `nanoid`, `source-map-js`. | Read-only `npm audit --audit-level=critical` executed Dec 27, 2026. |
| **P2 (Repo Clutter)** | **`11` stale root-level markdown reports** + **`37` reports in `docs/reports/`** (including 3 Phase 20H.3 reports), **`73` duplicate test PNGs** in `backend/uploads/` (2 hashes: `20` + `53` copies), **`8` duplicate PNGs** across `phase20j/` vs `phase20j1/`, **`1` duplicate SVG** (`categories/placeholder.svg` === `products/placeholder.svg`), **`9` empty directories**, **`1` unreferenced placeholder PNG** (`frontend/public/images/placeholders/product.png`), **`1` unused home component** (`HeroCarousel.tsx`), **`17` unused shadcn UI primitives**, and **`1` unused helper constant** (`lib/admin-panel.ts`). | Automated cross-reference + DB URL cross-check (`audit_inventory.json`, `audit_deep.json`). |
| **P2 (Lint Hygiene)** | Full `eslint .` (`207` files): **`36` errors, `16` warnings** across `17` files (mostly `seller.dashboard.tsx`, `master-auth-completion.test.ts`, `control-center.tickets.tsx`, `tickets.ts`). | `eslint_report.json` (read-only). |
| **P2 (Honest AI Stub)** | **`backend/app/services/ai_provider.py`** reads `GEMINI_API_KEY` / `GEMINI_MODEL` but **never invokes the Gemini API** — always returns rule-based mock output. | Direct source inspection of `ai_provider.py` (72 lines). |
| **Info (Docker State)** | Docker Compose containers are **currently stopped** on Dec 27, 2026 (`shopsphere_pgdata`, `shopsphere_uploads_data`, `shopsphere_private_uploads_data` volumes are all intact). Last runtime verification was Dec 25, 2026 (`b2c3d4e5f6a7`, `53` products, `55` categories, `24` orders, `/health` `200`). | `docker compose -f docker-compose.yml ps` + `docker volume ls`. |

### Clean Dec 27, 2026 Test Snapshot

| Check | Result | Exit | Duration |
|---|---|---:|---:|
| Backend `python -m pytest -q` (`shopsphere_backend_test`) | **`386 passed, 0 failed, 0 skipped, 5 warnings`** (single clean full run!) | **`0`** | `220.24s` |
| Frontend `npx tsc --noEmit` | **`0` errors** | **`0`** | — |
| Frontend `npx vitest run` | **`16/16` files, `110/110` tests passed** | **`0`** | `10.12s` |
| Frontend `npm run build` | **Client + SSR built cleanly** | **`0`** | `1.82s` SSR |
| Frontend `npx eslint .` (read-only full repo) | `207` files — **`36` errors, `16` warnings** (`17` files) | `1` | `18s` |
| Backend `pip check` | **`No broken requirements found.`** | **`0`** | — |
| Playwright 14-suite regression (`36` tests, single pass) | **`35 passed, 1 failed` (`master-auth-completion.test.ts:133` P1 `refresh()` bug), `0` skipped** | `1` | `2m55s` |
| Frontend `npm audit --audit-level=critical` | `24` advisories (`10` moderate, `6` high, `8` critical) | `1` | — |

---

## 2. Project Structure & Folder Inventory

Total project-authored/runtime files scanned (excluding `SKIP_DIRS`): **`954` files**. Skipped third-party/cache/build directories: **`26`** (full size breakdown in **Appendix A**; exact per-directory file counts in **Appendix B**).

| Path | Purpose | Classification | Action |
|---|---|---|---|
| `.` (root) | Root config (`docker-compose*.yml`, `.gitignore`, `.env.example`, `AGENTS.md`, `CONTRIBUTING.md`, `README.md`) + `11` legacy report `.md` files | REQUIRED (config/docs) + CLEANUP CANDIDATE (11 root reports) | Keep configs; archive/remove stale root reports |
| `.vscode/` | Shared workspace settings (2 files) | REQUIRED FOR DEVELOPMENT | Keep |
| `backend/` | FastAPI project root (`requirements.txt`, `Dockerfile`, `pyproject.toml`, `alembic.ini`, `.env`, `.env.example`, `reset_db.py`) | REQUIRED | Keep |
| `backend/app/core/` | Config, security (bcrypt/JWT), exceptions, logging, rate limit (5 files) | REQUIRED | Keep |
| `backend/app/config/` | Additional config helper (1 file) | REQUIRED | Keep |
| `backend/app/database/` | SQLAlchemy session/connection (2 files) | REQUIRED | Keep |
| `backend/app/dependencies/` | `auth.py`, `roles.py` (2 files) | REQUIRED | Keep |
| `backend/app/middleware/` | Error handler, logging, security headers (3 files) | REQUIRED | Keep |
| `backend/app/models/` | `17` model modules + `__init__.py` = `39` tables | REQUIRED | Keep |
| `backend/app/repositories/` | `15` repository modules | REQUIRED | Keep |
| `backend/app/schemas/` | `20` Pydantic schema modules | REQUIRED | Keep |
| `backend/app/services/` | `28` business logic services incl. `kyc_storage.py`, `invoice_service.py`, `ai_provider.py` | REQUIRED | Keep |
| `backend/app/routers/` | `23` FastAPI routers (registered manually in `app/main.py`) | REQUIRED | Keep |
| `backend/app/utils/` | Shared helpers (1 file) | REQUIRED | Keep |
| `backend/alembic/versions/` | `19` sequential PostgreSQL migrations (head `b2c3d4e5f6a7`) | REQUIRED | Keep (never rewrite) |
| `backend/scripts/` | `create_admin.py`, `seed.py`, `seed_catalog.py`, `generate_product_svgs.py`, `migrate_image_urls.py`, `e2e_verify.py` | REQUIRED FOR DEVELOPMENT | Keep seed/admin; inspect `migrate_image_urls.py`/`e2e_verify.py` |
| `backend/tests/` | `27` pytest files (`386` tests) | REQUIRED FOR DEVELOPMENT / TEST | Keep |
| `backend/uploads/` | Gitignored local runtime public upload dir (**currently `73` duplicate test PNGs**) | CACHE / GENERATED (runtime) | Safe to prune unreferenced test PNGs; keep dir |
| `backend/private_uploads/kyc/` | Private non-static KYC storage (**currently `10` test files; MISSING from `.gitignore`!**) | REQUIRED (runtime) | **Add to `.gitignore` immediately (P1)** |
| `frontend/` | TanStack Start + React 19 + Vite 8 app (`package.json`, `package-lock.json`, `Dockerfile`, `server.mjs`, `vite.config.ts`, `tsconfig.json`, `playwright.config.ts`, `eslint.config.js`) | REQUIRED | Keep |
| `frontend/public/images/categories/` | `9` editorial department JPEGs (`1152×864`) + `placeholder.svg` | REQUIRED | Keep all 9 JPEGs |
| `frontend/public/images/products/` | `10` category subdirs of seeded SVG product graphics + `placeholder.svg` | REQUIRED (demo catalog) | Keep until replaced by real photos |
| `frontend/public/images/placeholders/` | `product.png` (unreferenced) + 1 other | CLEANUP CANDIDATE | Inspect before removal |
| `frontend/src/components/layout/` | `Header`, `AccountMenu`, `CategoryNavigation`, `SearchCombobox`, `Footer`, `AppShell`, `SellerShell`, `AdminLayout`, `categoryIcons`, test | REQUIRED | Keep |
| `frontend/src/components/account/` | Account hub, ProfileCentreView, AddressBookView, OrdersHistoryView, tests | REQUIRED | Keep |
| `frontend/src/components/products/` | ProductCard, ProductGrid, ProductImage, CompareView, tests | REQUIRED | Keep |
| `frontend/src/components/home/` | Homepage merchandising (`6` active + `HeroCarousel.tsx` unused) | REQUIRED (1 OBSOLETE) | Inspect/remove `HeroCarousel.tsx` |
| `frontend/src/components/admin/` | Admin components (1 file) | REQUIRED | Keep |
| `frontend/src/components/ui/` | `48` shadcn/Radix UI files (`17` unused primitives) | REQUIRED / OPTIONAL | Trim unused only if desired |
| `frontend/src/lib/` | `api/` (`27` files), `auth/` (`5`), `compare/` (`1`), schemas/types/format/media/buyNow (`11`, incl. unused `admin-panel.ts`) | REQUIRED | Keep (`admin-panel.ts` optional/unused) |
| `frontend/src/routes/` | `46` `.tsx` route files + `README.md` | REQUIRED | Keep |
| `frontend/tests/e2e/` | `14` active Playwright specs + `helpers.ts` + `5` historical/superseded specs | TEST/EVIDENCE | Keep 14 active + `helpers.ts`; archive 5 historical |
| `docs/` | Guides (`PRODUCT_CATALOG_MAINTENANCE_GUIDE.md`, etc.) + `37` reports + `7` screenshot subdirs (`183` files + `63` root screenshots) | DOCUMENTATION / TEST/EVIDENCE | Keep canonical docs & `master_completion/`; archive old phase reports/dups |
| `scripts/` | Docker PostgreSQL test DB init script (`init-test-db.sh`) | REQUIRED FOR DEPLOYMENT | Keep |

**Empty directories (`9`):** `backend/app/docs`, `backend/logs`, `frontend/public/images/avatars`, `frontend/public/images/banners/hero`, `frontend/public/images/banners/promotions`, `frontend/public/images/banners/seasonal`, `frontend/public/images/branding`, `frontend/public/images/brands`, `frontend/public/images/products/appliances`.

**Third-party/cache/build directories (excluded from file-by-file listing):** `frontend/node_modules` (`322.33 MB`), `backend/.venv` (`202.99 MB`), `frontend/dist` (`8.91 MB`), `__pycache__` trees (~`2.5 MB`), `frontend/playwright-report` (`0.52 MB`), `.pytest_cache`/`.ruff_cache`/`.tanstack`/`test-results` (<`0.1 MB`). See **Appendix A**.

---

## 3. Notable File Inventory Findings (Unused / Duplicate / Legacy)

- **Backend `app/` unreferenced Python modules:** **`0`** (every module under `backend/app/` is referenced).
- **Frontend `src/` unreferenced candidates (`20`):**
  - `frontend/src/components/home/HeroCarousel.tsx` *(superseded by `HeroCampaign.tsx` — verify & remove)*
  - `frontend/src/lib/admin-panel.ts` *(defines `ADMIN_PANEL_PATH = "/control-center"`, not imported anywhere)*
  - `frontend/src/setupTests.ts` *(referenced by Vitest config — **KEEP**, false positive from regex scan)*
  - `17` unused shadcn primitives under `frontend/src/components/ui/`: `alert-dialog.tsx`, `aspect-ratio.tsx`, `avatar.tsx`, `breadcrumb.tsx`, `calendar.tsx`, `command.tsx`, `context-menu.tsx`, `hover-card.tsx`, `input-otp.tsx`, `menubar.tsx`, `navigation-menu.tsx`, `pagination.tsx`, `progress.tsx`, `resizable.tsx`, `scroll-area.tsx`, `slider.tsx`, `toggle-group.tsx`.
- **Root-level legacy markdown reports (`11`):** `AUDIT_REPORT.md`, `FINAL_DEPLOYMENT_REPORT.md`, `FINAL_MANUAL_QA.md`, `FINAL_RELEASE_AUDIT.md`, `FINAL_REVIEW.md`, `FORENSIC_AUDIT.md`, `FRONTEND_TEST_REPORT.md`, `IMAGE_ASSET_VERIFICATION.md`, `LINT_CLOSURE_REPORT.md`, `RELEASE_CANDIDATE_REPORT.md`, `TECHNICAL_CLEANUP_REPORT.md` (superseded by `docs/reports/`).
- **Superseded / duplicate `docs/reports/` files:** 3 Phase 20H.3 reports (`SHOPSPHERE_PHASE20H3_CONTROLLED_ROLLBACK_REPORT.md`, `SHOPSPHERE_PHASE20H3_PREVIOUS_STOREFRONT_RESTORATION_REPORT.md`, `SHOPSPHERE_PHASE20H3_STOREFRONT_RESTORATION_REPORT.md`) + earlier interim reports.
- **Duplicate media hashes (`11` SHA-256 groups):**
  - `20` identical PNGs in `backend/uploads/` (`884e3101227f9af2`)
  - `53` identical PNGs in `backend/uploads/` (`c5fa16f55a57c04f`)
  - `8` identical PNGs duplicated between `docs/reports/screenshots/phase20j/` and `docs/reports/screenshots/phase20j1/`
  - `1` identical placeholder SVG (`frontend/public/images/categories/placeholder.svg` === `frontend/public/images/products/placeholder.svg`).
- **`package.json` dependency scan notes:**
  - `react-dom`, `@tanstack/router-plugin`, `vite-tsconfig-paths`, `@types/node`, `@types/react`, `@types/react-dom`, `eslint-config-prettier`, `nitro` — **REQUIRED** (framework/plugin/types/build peer deps; false positives from import-text scan).
  - `date-fns` and `@testing-library/user-event` — genuinely unused candidates worth checking before removal (keep unless verified unreferenced by transitive shadcn components like `react-day-picker`).

---

## 4. Application Feature Matrix (Verified Dec 27, 2026)

| Domain | Feature | Frontend Route(s) | Key API Endpoints | Status | Notes / Limitations |
|---|---|---|---|---|---|
| **Public** | Homepage & merchandising | `/` | `GET /api/banners`, `/api/categories`, `/api/products`, `/api/recommendations` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | Demo SVG product graphics |
| **Public** | 9-department nav & mega menu | Header / `CategoryNavigation` | `GET /api/categories` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | 9 active roots, 46 active children |
| **Public** | Catalog, search, suggestions, filters | `/products` | `GET /api/products`, `/api/products/search/suggestions`, `/api/brands` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | `has_image=true` filters discovery shelves |
| **Public** | Product detail, gallery, variants, tabbed specs, Q&A, reviews | `/products/$id` | `GET /api/products/{id}`, `/related`, `/reviews`, `/questions` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | No live reviews seeded in dev DB (`0` rows) |
| **Public** | Product comparison (max 4) | `/compare` | `GET /api/products`, `/api/categories` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | `localStorage["shopsphere.compare_ids"]` |
| **Public** | Help, FAQ, Privacy Policy | `/help` (`#privacy`) | Static | `IMPLEMENTED`, `VISUALLY VERIFIED` | No public `Staff Control Center` link in footer |
| **Auth** | Unified Profile Dropdown | `AccountMenu.tsx` | — | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | Logged-out, customer, seller, admin states |
| **Auth** | Customer-only registration | `/register` | `POST /api/auth/register` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | Role tampering ignored; CI unique email |
| **Auth** | Unified login + role/status routing | `/login` | `POST /api/auth/login`, `/api/auth/refresh` | `IMPLEMENTED`, `PARTIALLY IMPLEMENTED` (**P1 reload bug**) | Pending/rejected seller cards work; `refresh()` clears token on abort/non-401 |
| **Customer** | Account hub, profile & phone | `/dashboard`, `/profile` | `GET`/`PUT /api/users/profile`, `POST /api/auth/change-password` | `IMPLEMENTED`, `TESTED AND PASSED` (reload bug noted) | `users.phone` nullable across all 3 roles |
| **Customer** | Buyer delivery address book | `/account/addresses` | `/api/addresses` CRUD + `/default` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | Separate from seller pickup locations |
| **Customer** | Wishlist, Notifications, Support Tickets | `/wishlist`, `/notifications`, `/support/tickets` | `/api/wishlist/*`, `/api/notifications/*`, `/api/support/*` | `IMPLEMENTED`, `TESTED AND PASSED` | In-app notifications only |
| **Checkout** | Cart, coupons, signed quotes, simulated payment | `/cart`, `/checkout` | `/api/cart/*`, `/api/orders/quote`, `/api/orders/create`, `/api/payment/*` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | HMAC-SHA256 15-min quote; **demo payment only** |
| **Orders** | History, details, cancellation, 7-day returns | `/orders`, `/orders/$id` | `/api/orders/*`, `/api/returns/*` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | Simulated tracking & refunds |
| **Receipts** | Receipt preview + genuine PDF download | `/orders/$id/receipt` | `GET /api/orders/{id}/invoice.html`, `/invoice.pdf` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | Real `fpdf2` `%PDF-1.3`, historical snapshot |
| **Seller** | Onboarding (new + existing customer) & private KYC | `/seller/apply` | `POST /api/seller-applications/onboard`, `POST /api/seller-applications`, `/documents`, `GET /{id}/document` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | `backend/private_uploads/` missing from `.gitignore` (**P1**) |
| **Seller** | Dashboard, products (optional image/MRP), inventory | `/seller/dashboard`, `/seller/products`, `/seller/inventory` | `/api/seller/analytics`, `/settlements`, `/api/products/*`, `/api/inventory/*` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | Simulated 10% commission demo settlements |
| **Seller** | Pickup addresses & order fulfilment snapshots | `/seller/addresses`, `/seller/orders` | `/api/seller/pickup-addresses/*`, `/api/seller/orders/*` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | No live courier booking |
| **Admin** | Control Center (18 screens + `/admin` alias) | `/control-center/*`, `/admin` | `/api/admin/*`, `/api/support/admin/tickets`, `/api/banners/*`, `/api/coupons/*` | `IMPLEMENTED`, `TESTED AND PASSED`, `VISUALLY VERIFIED` | Enforced server-side via `require_admin` |
| **AI** | Filter/review/desc drafts | API only (no prominent UI) | `/api/ai/*` | `PARTIALLY IMPLEMENTED` (mock only) | Never invokes external Gemini API |

---

## 5. Authentication & Role-Based Access Map

- **Authoritative model:** `users.role` (`customer`, `seller`, `admin`) synchronized with `user_roles` table; `users.status` (`active`, `suspended`, `deactivated`, plus `suspended_until` auto-expiry). **Seller approval is tracked separately** in `seller_applications.status` (`pending`, `approved`, `rejected`) — new applicants remain `users.role = "customer"` and `users.status = "active"` until an administrator approves them.
- **Public signup (`POST /api/auth/register`):** Ignores any client-supplied `role` (`extra="ignore"`); forces `role="customer"`, `status="active"`. Email normalized lowercase + unique DB index `uq_users_email_lower`.
- **Login (`POST /api/auth/login`):** Brute-force rate limited (`5` failures / `60s` per IP+email). Returns JWT access (`30m` default / `60m` Compose) + refresh (`7d`) tokens plus `seller_application_*` status (no KYC secrets).
- **Protected seller APIs:** Strictly reject `role="customer"` (including pending & rejected seller applicants) with `403`.
- **Protected admin APIs:** Enforced via `require_admin` dependency + `AdminService._check_admin()`. Unauthenticated → `401`; non-admin → `403`.
- **Access Matrix:**

| Account State | Public Storefront | Customer Routes/APIs | Seller Dashboard/APIs | Admin Control Center/APIs |
|---|---|---|---|---|
| Logged out | Allowed | `401` / redirect `/login` | `401` / redirect `/login` | `401` / redirect `/login` |
| Active `customer` | Allowed | Allowed | `403` / redirect `/dashboard` | `403` / redirect `/dashboard` |
| `customer` + `pending` app | Allowed | Allowed + status card | **`403` Denied** | `403` Denied |
| `customer` + `rejected` app | Allowed | Allowed + rejected card | **`403` Denied** | `403` Denied |
| Approved `seller` | Allowed | Supported shopper routes | Allowed (own scope) | `403` / redirect `/seller/dashboard` |
| Active `admin` | Allowed | Admin-scoped reads | Admin-scoped reads where coded | Allowed |

---

## 6. Frontend-to-Backend Connection Summary

- **Transport:** Native `fetch` wrapper in `frontend/src/lib/api/client.ts` reading `VITE_API_BASE_URL` (fallback `http://localhost:8000`).
- **Auth injection:** `tokenStore.getAccess()` from `localStorage["shopsphere.access"]` attached as `Authorization: Bearer <token>`. Single-flight `refreshAccessToken()` handles `401` retry via `POST /api/auth/refresh`.
- **State/cache:** TanStack Query v5 (`QueryClient`). Logout clears cache (`qc.clear()`).
- **CORS:** Explicit origin allow-list via `BACKEND_CORS_ORIGINS`; production validator rejects wildcard `*`.
- **Static & private files:** Product images served via `StaticFiles` at `/uploads` (`UPLOAD_DIR`); **private KYC docs served solely via authenticated `FileResponse`** from `PRIVATE_UPLOAD_DIR/kyc` with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`; PDFs streamed from `GET /api/orders/{id}/invoice.pdf` as `application/pdf`.
- **Complete 160-operation OpenAPI route list:** See **Appendix C**.

---

## 7. External Integrations & Environment Variables

| Integration | Provider / File | Env Vars | Status |
|---|---|---|---|
| PostgreSQL database | `psycopg` + SQLAlchemy 2 | `DATABASE_URL`, `TEST_DATABASE_URL`, `POSTGRES_*` | **ACTIVE AND WORKING** |
| PDF generation | `fpdf2>=2.8.2` (`invoice_service.py`) | None (pure Python local) | **ACTIVE AND WORKING** |
| Payments & refunds | `mock_payment_provider.py` (`payments.py`) | `CURRENCY` | **DEMO / SIMULATED** |
| Courier / tracking | `order_service.py`, `seller_pickup_address_service.py` | None | **DEMO / SIMULATED** |
| Tax calculation | `order_service.py` | `TAX_RATE` (`0.10`) | **DEMO / SIMULATED** |
| AI assistant | `ai_provider.py` (`ai.py`) | `GEMINI_API_KEY`, `GEMINI_MODEL` | **CONFIGURED AS STUB / MOCK ONLY** (no HTTP call to Gemini) |
| Redis | Listed in `requirements.txt` (`redis>=6.4.0`) | None wired | **UNUSED / OPTIONAL** (in-memory rate limiter used) |
| Email / SMS / Push | None | None | **NOT IMPLEMENTED** (in-app notifications only) |
| Cloud object storage | None | `UPLOAD_DIR`, `PRIVATE_UPLOAD_DIR` | **NOT IMPLEMENTED** (local disk / Docker volumes) |

Zero external product-image hotlinks exist in active source code. All `27` referenced environment variable names are listed in **Appendix F** (no values).

---

## 8. Media, Product & Category Asset Audit

- **Public assets total:** **`145`** files under `frontend/public/` (all verified readable, `0` broken local DB references).
- **Category photography (`9` editorial JPEGs — all `1152×864`, 4:3, `468 KB – 662 KB`):** `bags-and-accessories.jpg`, `beauty-and-personal-care.jpg`, `books-and-education.jpg`, `clothing-and-fashion.jpg`, `electronics-and-computers.jpg`, `footwear.jpg`, `grocery.jpg`, `home-and-kitchen.jpg`, `sports-and-fitness.jpg` (+ duplicate `placeholder.svg`).
- **Host dev DB `shopsphere` product image audit (verified Dec 27, 2026):**
  - Total products: **`57`** | Active: **`57`**
  - With non-blank `image_url`: **`45`** — **ALL `45` are local SVG illustrations** (`0` real raster product photos, `0` external hotlinks)
  - Imageless historical rows: **`12`**
  - Broken local file references: **`0`**
  - `84` `-alt.svg` / `-detail.svg` files not hardcoded in frontend TS/TSX **ARE actively referenced in PostgreSQL `product_images`** (`129` rows) — **do NOT delete them!**
  - Truly unreferenced public image file: **`frontend/public/images/placeholders/product.png`** (`robots.txt` and `sitemap.xml` are static crawler assets).
- **Runtime uploads (local disk):**
  - `backend/uploads/`: **`73`** files (**all `73` are exact duplicates of 2 test PNG hashes**: `20× 884e3101227f9af2` + `53× c5fa16f55a57c04f`).
  - `backend/private_uploads/kyc/`: **`10`** files (contents/names not inspected per privacy rules; **missing from `.gitignore`**!).
- **Screenshots/PDF evidence:** `docs/reports/screenshots/` (`63` root files + `7` subdirs: `commerce_workflows` `11`, `final_acceptance` `13`, `master_completion` `25` [24 PNGs + `shopsphere_receipt_sample.pdf`], `phase20i` `25`, `phase20j` `54`, `phase20j1` `45`, `phase20j2` `10`).

---

## 9. Database & Alembic Audit (PostgreSQL Only)

- **Tables:** **`39`** SQLAlchemy tables across `Base.metadata` (complete table/FK/index/row-count matrix in **Appendix D**).
- **Alembic chain:** **`19`** sequential migrations, **single head `b2c3d4e5f6a7`** (complete chain in **Appendix E**).
  - `a1b2c3d4e5f6_seller_pickup_addresses.py`: creates `seller_pickup_addresses` + adds nullable `pickup_address_id` (`ON DELETE SET NULL`) & `pickup_address_snapshot` to `order_items`.
  - `b2c3d4e5f6a7_user_phone_and_ci_email.py`: adds nullable `users.phone` (`VARCHAR(30)`) + unique index `uq_users_email_lower` on `lower(email)`.
- **Host `shopsphere` (PG `18.6`, `:5432`) integrity checks (read-only):**
  - Head: **`b2c3d4e5f6a7`**
  - Orphan products (missing category): **`0`**
  - Orphan `product_images`: **`0`**
  - Orphan `order_items`: **`0`**
  - Case-insensitive duplicate emails: **`0`**
  - Categories: `59` total, `55` active (**`9` active roots, `46` active children**)
  - Users: `10` active customers, `10` active sellers, `2` active admins (`phone` populated: `0` on dev seed)
  - Orders: `4` (`1` cancelled/refunded, `1` confirmed/paid, `2` pending/pending)
- **Host `shopsphere_e2e_test`:** Head **`b2c3d4e5f6a7`**, `195` products (`114` active), `108` orders, `25` seller apps, `32` pickup addresses.
- **Host `shopsphere_backend_test`:** Managed dynamically by `tests/conftest.py` (clean schema per pytest session, PostgreSQL-only enforcement).
- **Docker `shopsphere-db`:** Currently **stopped** on Dec 27, 2026 (volume `shopsphere_pgdata` intact; last verified Dec 25, 2026 at **`b2c3d4e5f6a7`** with `53` products, `55` categories, `24` orders).

---

## 10. Docker & Storage Audit

| Service | Build/Image | Ports | Depends On | Healthcheck | Volumes | Dec 27 Status |
|---|---|---|---|---|---|---|
| `db` | `postgres:16-alpine` | `${POSTGRES_PORT:-5433}:5432` | — | `pg_isready` | `pgdata`, `./scripts/init-test-db.sh` | Stopped (volume intact) |
| `migration` | `./backend/Dockerfile` | — | `db` (healthy) | Exits `0` | — | Stopped (ran Dec 25) |
| `backend` | `./backend/Dockerfile` (non-root `appuser`) | `8000:8000` | `db` (healthy), `migration` (completed) | `urllib` `/health` | `uploads_data` (`external: true`), `private_uploads_data` | Stopped (volumes intact) |
| `frontend` | `./frontend/Dockerfile` (`production` default / `dev` override, non-root `node`) | `3000:3000` (prod) / `5173:5173` (dev) | `backend` (healthy) | None configured | Anonymous `/app/node_modules` in dev | Stopped |

- **Development (`docker-compose.override.yml`):** Uses `target: dev` (preserves Vite HMR & devDependencies), mounts `./backend:/app` and `./frontend:/app`, sets `ENVIRONMENT=development`.
- **Production (`docker-compose.yml`):** Uses `target: production` (`npm prune --omit=dev`, `node server.mjs`), **but note default `ENVIRONMENT=${ENVIRONMENT:-development}` and `SECRET_KEY=${SECRET_KEY:-dev-secret-key-change-in-prod}`** — production deployments MUST supply strong secrets & `ENVIRONMENT=production` explicitly.
- **Persistent volumes verified via `docker volume ls`:** `shopsphere_pgdata`, `shopsphere_uploads_data` (`external: true`), `shopsphere_private_uploads_data`.

---

## 11. Security & Privacy Audit Summary

| Severity | Finding | Location | Verified? | Demo / Launch Impact |
|---|---|---|---|---|
| **HIGH** (local privacy) | `backend/private_uploads/` missing from `.gitignore` (`10` files present locally) | `.gitignore` | **Verified** | Fix in cleanup before any Git commit! |
| **HIGH** (dependencies) | `24` npm advisories (`8` critical, `6` high, `10` moderate) incl. `@tanstack/react-start`, `seroval`, `vite`, `cross-spawn`, `zod` | `frontend/package-lock.json` | **Verified** | Evaluate targeted upgrades before public launch |
| **MEDIUM** | `AuthContext.refresh()` and `client.ts refreshAccessToken()` wipe tokens on ANY error (incl. aborted reload fetches) | `AuthContext.tsx:88-95`, `client.ts:45-47` | **Verified (reproduced by Playwright)** | Fix in cleanup! |
| **MEDIUM** | `POST /api/payment/webhook` is unauthenticated with no signature verification | `backend/app/routers/payments.py:63-71` | **Verified** | Demo-only; disable or sign before real payments |
| **MEDIUM** | JWT access/refresh tokens stored in `localStorage` (XSS exposure); stateless logout has no server revocation | `tokenStore.ts`, `auth.py:82` | **Verified** | Acceptable for portfolio demo; use `HttpOnly` cookies + revocation for commercial launch |
| **LOW** | No `Content-Security-Policy` header in `SecurityHeadersMiddleware` | `security_headers.py` | **Verified** | Add CSP before public commercial launch |
| **LOW** | `docker-compose.yml` defaults `ENVIRONMENT=development` and weak `SECRET_KEY` fallback | `docker-compose.yml` | **Verified** | Override via env in staging/prod; prod validator blocks weak keys when `ENVIRONMENT=production` |
| **INFO** | Role-tampering protection, CI email uniqueness, private KYC auth (`no-store`/`nosniff`), IDOR-safe `404` on orders/receipts, masked PAN/GSTIN, and SQLAlchemy parameterized queries are all intact | Verified by `386/386` pytest | **Verified** | Good |

*(Note: This is a targeted code/configuration review, not an external penetration test.)*

---

## 12. Prioritized Cleanup Blueprint (For the Final Cleanup Pass)

### P0 — Blockers
- *None blocking build, backend tests, or local demo startup.*

### P1 — Must Resolve Before Final Portfolio Handover
1. **Add `backend/private_uploads/` to `.gitignore`** (prevents accidental commit of sensitive KYC documents).
2. **Fix `AuthContext.refresh()` (`AuthContext.tsx:88-95`) and `refreshAccessToken()` (`client.ts:45-47`)** to clear tokens / logout **only** on genuine `401` (not aborted/reload errors), eliminating the single intermittent Playwright failure (`master-auth-completion.test.ts:133`).
3. **Update root `README.md`** to reflect actual head `b2c3d4e5f6a7`, `386` backend tests, `9` editorial JPEG category photos, unified Profile dropdown, private KYC storage, `users.phone`, and genuine binary PDF receipts.

### P2 — Cleanup & Maintainability
4. **Archive/remove `11` stale root-level markdown reports** (keep `README.md`, `AGENTS.md`, `CONTRIBUTING.md`).
5. **Consolidate/remove duplicate historical reports** under `docs/reports/` (especially superseded Phase 20H.3 variants) and **`8` duplicate PNGs** across `phase20j/` vs `phase20j1/`.
6. **Prune `73` duplicate test PNGs** from gitignored `backend/uploads/` (after confirming zero DB refs) and **`10` local test KYC files** from `backend/private_uploads/kyc/`.
7. **Remove/inspect verified dead code:** `HeroCarousel.tsx`, `lib/admin-panel.ts`, `frontend/public/images/placeholders/product.png`, duplicate `placeholder.svg`, and `9` empty directories.
8. **Fix remaining ESLint errors (`36` errors / `16` warnings)** in `seller.dashboard.tsx`, `master-auth-completion.test.ts`, `control-center.tickets.tsx`, `tickets.ts`, `helpers.ts`, `banners.ts`.
9. **Archive `5` historical/superseded E2E specs** (`phase20h3-controlled-rollback`, `phase20j-full-verification`, `phase20j1-screenshots`, `visual-verification`, `visual-verification-full`).
10. **Honesty check on AI stub & unused Redis:** Note in docs or remove unused `redis` if not planned.

### P3 — Deferred Commercial / Production Work
- Upgrade vulnerable npm packages (`npm audit` `24` advisories — test carefully due to TanStack/Zod majors).
- Replace `45` SVG product illustrations with real product photography & add real images to `12` imageless historical rows.
- Integrate real payment gateway (remove/sign `/api/payment/webhook`), live courier API, GST tax engine, email/SMS provider, cloud object storage, `HttpOnly` cookie sessions + token revocation, and CSP header.

---

## 13. Final Project Status Classification

| Area | Final Status |
|---|---|
| Frontend functionality | `IMPLEMENTED`, `TESTED AND PASSED` (`110/110` Vitest, `0` TS errors, clean build) |
| Backend functionality | `IMPLEMENTED`, `TESTED AND PASSED` (`386/386` pytest single pass) |
| Authentication | `PARTIALLY IMPLEMENTED` (P1 `refresh()` abort-clears-token bug reproduced) |
| Role permissions | `TESTED AND PASSED` (role tampering blocked; strict RBAC on seller/admin/KYC/PDF) |
| Customer experience | `TESTED AND PASSED`, `VISUALLY VERIFIED` |
| Seller experience | `TESTED AND PASSED`, `VISUALLY VERIFIED` |
| Admin experience | `TESTED AND PASSED`, `VISUALLY VERIFIED` |
| Product discovery | `TESTED AND PASSED`, `VISUALLY VERIFIED` (9 real category JPEGs; 45 SVG products) |
| Product details | `TESTED AND PASSED`, `VISUALLY VERIFIED` |
| Comparison | `TESTED AND PASSED`, `VISUALLY VERIFIED` |
| Cart and checkout | `TESTED AND PASSED`, `VISUALLY VERIFIED` (demo payment & flat demo tax) |
| Orders and receipts | `TESTED AND PASSED`, `VISUALLY VERIFIED` (genuine `fpdf2` `%PDF-1.3`) |
| Buyer/seller addresses | `TESTED AND PASSED`, `VISUALLY VERIFIED` |
| Database | `RUNTIME VERIFIED` (host `shopsphere` & `shopsphere_e2e_test` clean, `0` orphans) |
| Alembic migrations | `RUNTIME VERIFIED` (`19` revisions, single head `b2c3d4e5f6a7`) |
| Docker development | `NOT VERIFIED` on Dec 27 (containers stopped; config valid) |
| Docker production configuration | `NOT VERIFIED` on Dec 27 (containers stopped; last runtime verified Dec 25 at `b2c3d4e5f6a7`) |
| Product/category images | `RUNTIME VERIFIED` (`9` real JPEGs, `45` SVGs, `12` imageless, `0` broken local refs) |
| Storage/uploads | `PARTIALLY IMPLEMENTED` (private KYC secured in app, **missing from `.gitignore`**) |
| Security | `PARTIALLY IMPLEMENTED` (app RBAC strong; `24` npm advisories + `.gitignore` + demo webhook) |
| Tests/build | `TESTED AND PASSED` (backend `386/386`, Vitest `110/110`, E2E `35/36` single pass) |
| Documentation | `PARTIALLY IMPLEMENTED` (this report accurate; root `README.md` stale) |
| Cleanup readiness | **`READY`** |

### Explicit Answers to the 17 Audit Questions

1. **Is the application currently buildable?** Yes (`npm run build` exit `0`, `tsc --noEmit` exit `0`, backend imports clean).
2. **Can the frontend start?** Yes (Vite dev server ran cleanly on `:5173` during Playwright).
3. **Can the backend start?** Yes (uvicorn ran cleanly on `:8010` during Playwright).
4. **Can the development Docker configuration start?** Config valid (`COMPOSE_DEV_OK` Dec 25); containers currently stopped on Dec 27 (`NOT VERIFIED` running today).
5. **Can the production Docker configuration build and start?** Yes (built and verified healthy Dec 25 with `b2c3d4e5f6a7`); currently stopped on Dec 27.
6. **Are all database environments on their expected migration heads?** Yes — host `shopsphere`, host `shopsphere_e2e_test`, and last-verified Docker `shopsphere` are all on `b2c3d4e5f6a7`.
7. **Are the main customer workflows functional?** Yes (all customer E2E suites passed; one reload `refresh()` race in `master-auth-completion.test.ts:133`).
8. **Are the seller workflows functional?** Yes (onboarding, pending/rejected gating, approved login, optional image/MRP, pickup addresses, fulfilment snapshots).
9. **Are the administrator workflows functional?** Yes (`control-center/*`, private KYC preview, approve/reject, audit logs, users/orders/products/settings).
10. **Are existing tests passing in a clean full-suite execution?** Backend **`386/386`** PASS; Vitest **`110/110`** PASS; Playwright **`35/36`** PASS (1 real P1 `refresh()` abort bug).
11. **Are there critical security issues?** No critical app-logic RBAC/SQLi/IDOR bugs found; **P1** `backend/private_uploads/` missing from `.gitignore`, **P1** `AuthContext.refresh()` token wipe on abort, and `8` critical npm advisories (for pre-commercial hardening).
12. **Are there files that can safely be removed?** Yes — `11` stale root reports, `73` duplicate test PNGs in `backend/uploads/`, `10` local test KYC files, `HeroCarousel.tsx`, `lib/admin-panel.ts`, `product.png`, `8` dup PNGs in `phase20j/`, `9` empty dirs.
13. **Which files must absolutely be preserved?** All `backend/app/`, `backend/alembic/versions/` (`19` files), `backend/scripts/seed*.py`/`create_admin.py`, `backend/tests/`, `frontend/src/routes/`, active components/lib/API clients, `frontend/public/images/categories/*.jpg` (`9`), SVG product files referenced in DB (`84`+`45`), `docker-compose*.yml`, Dockerfiles, lockfiles, `.env.example`, `docs/reports/screenshots/master_completion/`, and Docker volumes.
14. **What remains before the final cleanup?** Nothing — repository is frozen and fully inventoried.
15. **What is the safest order for the final cleanup?** (1) `.gitignore` fix → (2) `AuthContext.refresh()` / `client.ts` non-401 guard → (3) remove dead files/empty dirs/test uploads → (4) fix ESLint errors → (5) update `README.md` → (6) re-run full backend + Vitest + 36-test Playwright once.
16. **Is the project suitable for a controlled portfolio demonstration?** **Yes**, once the two quick P1 fixes (`.gitignore` + `refresh()`) and `README.md` sync are done.
17. **Which issues still block a genuine public commercial launch?** Real payment gateway (and removing/signing demo webhook), live courier integration, legally valid tax/GST engine, commercial product photography, email/SMS delivery, cloud object storage, `HttpOnly` cookie auth + token revocation, CSP header, npm dependency upgrades (`24` advisories), and strong production secrets/monitoring.

---

## APPENDIX A — SKIPPED CACHE / DEPENDENCY / BUILD DIRECTORIES
| Directory | Approx Size (MB) | Classification |
|---|---:|---|
| `frontend/node_modules` | 322.33 | Regenerable / Third-Party / Cache |
| `backend/.venv` | 202.99 | Regenerable / Third-Party / Cache |
| `frontend/dist` | 8.91 | Regenerable / Third-Party / Cache |
| `backend/tests/__pycache__` | 1.44 | Regenerable / Third-Party / Cache |
| `.git` | 1.16 | Regenerable / Third-Party / Cache |
| `frontend/playwright-report` | 0.52 | Regenerable / Third-Party / Cache |
| `backend/app/services/__pycache__` | 0.38 | Regenerable / Third-Party / Cache |
| `backend/alembic/versions/__pycache__` | 0.20 | Regenerable / Third-Party / Cache |
| `backend/app/repositories/__pycache__` | 0.20 | Regenerable / Third-Party / Cache |
| `backend/app/routers/__pycache__` | 0.14 | Regenerable / Third-Party / Cache |
| `backend/app/schemas/__pycache__` | 0.11 | Regenerable / Third-Party / Cache |
| `backend/scripts/__pycache__` | 0.09 | Regenerable / Third-Party / Cache |
| `backend/app/models/__pycache__` | 0.07 | Regenerable / Third-Party / Cache |
| `backend/.pytest_cache` | 0.04 | Regenerable / Third-Party / Cache |
| `backend/.ruff_cache` | 0.02 | Regenerable / Third-Party / Cache |
| `backend/app/core/__pycache__` | 0.02 | Regenerable / Third-Party / Cache |
| `backend/app/__pycache__` | 0.01 | Regenerable / Third-Party / Cache |
| `backend/app/dependencies/__pycache__` | 0.01 | Regenerable / Third-Party / Cache |
| `backend/app/middleware/__pycache__` | 0.01 | Regenerable / Third-Party / Cache |
| `.pytest_cache` | 0.00 | Regenerable / Third-Party / Cache |
| `backend/alembic/__pycache__` | 0.00 | Regenerable / Third-Party / Cache |
| `backend/app/config/__pycache__` | 0.00 | Regenerable / Third-Party / Cache |
| `backend/app/database/__pycache__` | 0.00 | Regenerable / Third-Party / Cache |
| `backend/app/utils/__pycache__` | 0.00 | Regenerable / Third-Party / Cache |
| `frontend/.tanstack` | 0.00 | Regenerable / Third-Party / Cache |
| `frontend/test-results` | 0.00 | Regenerable / Third-Party / Cache |

## APPENDIX B — FULL AUTHORED DIRECTORY FILE COUNTS
| Directory | Files |
|---|---:|
| `.` | 18 |
| `.vscode` | 2 |
| `backend` | 12 |
| `backend/alembic` | 2 |
| `backend/alembic/versions` | 19 |
| `backend/app` | 2 |
| `backend/app/config` | 1 |
| `backend/app/core` | 5 |
| `backend/app/database` | 2 |
| `backend/app/dependencies` | 2 |
| `backend/app/middleware` | 3 |
| `backend/app/models` | 18 |
| `backend/app/repositories` | 15 |
| `backend/app/routers` | 23 |
| `backend/app/schemas` | 20 |
| `backend/app/services` | 28 |
| `backend/app/utils` | 1 |
| `backend/private_uploads/kyc` | 10 |
| `backend/scripts` | 6 |
| `backend/tests` | 27 |
| `backend/uploads` | 73 |
| `docs` | 12 |
| `docs/reports` | 37 |
| `docs/reports/screenshots` | 63 |
| `docs/reports/screenshots/commerce_workflows` | 11 |
| `docs/reports/screenshots/final_acceptance` | 13 |
| `docs/reports/screenshots/master_completion` | 25 |
| `docs/reports/screenshots/phase20i` | 25 |
| `docs/reports/screenshots/phase20j` | 54 |
| `docs/reports/screenshots/phase20j1` | 45 |
| `docs/reports/screenshots/phase20j2` | 10 |
| `frontend` | 16 |
| `frontend/public` | 4 |
| `frontend/public/images/categories` | 10 |
| `frontend/public/images/placeholders` | 2 |
| `frontend/public/images/products` | 1 |
| `frontend/public/images/products/accessories` | 12 |
| `frontend/public/images/products/beauty` | 9 |
| `frontend/public/images/products/books` | 12 |
| `frontend/public/images/products/computers` | 18 |
| `frontend/public/images/products/electronics` | 13 |
| `frontend/public/images/products/fashion` | 19 |
| `frontend/public/images/products/footwear` | 12 |
| `frontend/public/images/products/grocery` | 9 |
| `frontend/public/images/products/home` | 12 |
| `frontend/public/images/products/sports` | 15 |
| `frontend/src` | 6 |
| `frontend/src/components/account` | 10 |
| `frontend/src/components/admin` | 1 |
| `frontend/src/components/home` | 7 |
| `frontend/src/components/layout` | 10 |
| `frontend/src/components/products` | 8 |
| `frontend/src/components/ui` | 48 |
| `frontend/src/hooks` | 3 |
| `frontend/src/lib` | 11 |
| `frontend/src/lib/api` | 27 |
| `frontend/src/lib/auth` | 5 |
| `frontend/src/lib/compare` | 1 |
| `frontend/src/routes` | 47 |
| `frontend/tests/e2e` | 21 |
| `scripts` | 1 |

## APPENDIX C — ALL 160 FASTAPI OPERATIONS (132 OPENAPI PATHS)
| Method | Path | Tag | Auth (Bearer) | Summary |
|---|---|---|---|---|
| `GET` | `/` | Root | No/Optional | Root |
| `GET` | `/api/addresses` | addresses | Yes | List Addresses |
| `POST` | `/api/addresses` | addresses | Yes | Create Address |
| `DELETE` | `/api/addresses/{address_id}` | addresses | Yes | Delete Address |
| `GET` | `/api/addresses/{address_id}` | addresses | Yes | Get Address |
| `PUT` | `/api/addresses/{address_id}` | addresses | Yes | Update Address |
| `PUT` | `/api/addresses/{address_id}/default` | addresses | Yes | Set Default Address |
| `GET` | `/api/admin/analytics` | admin | Yes | Get Analytics |
| `GET` | `/api/admin/analytics/seller` | admin | Yes | Get Seller Analytics |
| `GET` | `/api/admin/audit-logs` | admin | Yes | List Audit Logs |
| `GET` | `/api/admin/coupons` | admin | Yes | List Coupons |
| `POST` | `/api/admin/coupons` | admin | Yes | Create Coupon |
| `GET` | `/api/admin/dashboard` | admin | Yes | Get Dashboard |
| `GET` | `/api/admin/orders` | admin | Yes | Get Orders |
| `GET` | `/api/admin/orders/{order_id}` | admin | Yes | Get Order Detail |
| `PUT` | `/api/admin/orders/{order_id}/status` | admin | Yes | Update Order Status |
| `GET` | `/api/admin/products` | admin | Yes | Get Products |
| `PUT` | `/api/admin/products/{product_id}/toggle` | admin | Yes | Toggle Product |
| `GET` | `/api/admin/refunds` | admin | Yes | List Admin Refunds |
| `GET` | `/api/admin/returns` | admin | Yes | List Returns |
| `GET` | `/api/admin/returns/{return_id}` | admin | Yes | Get Return |
| `POST` | `/api/admin/returns/{return_id}/approve` | admin | Yes | Approve Return |
| `POST` | `/api/admin/returns/{return_id}/complete` | admin | Yes | Complete Return |
| `POST` | `/api/admin/returns/{return_id}/pickup` | admin | Yes | Pickup Return |
| `POST` | `/api/admin/returns/{return_id}/receive` | admin | Yes | Receive Return |
| `POST` | `/api/admin/returns/{return_id}/refund` | admin | Yes | Initiate Return Refund |
| `POST` | `/api/admin/returns/{return_id}/reject` | admin | Yes | Reject Return |
| `GET` | `/api/admin/reviews` | admin | Yes | List Reviews For Moderation |
| `POST` | `/api/admin/reviews/{review_id}/moderate` | admin | Yes | Moderate Review |
| `GET` | `/api/admin/seller-applications` | admin | Yes | List Seller Applications |
| `GET` | `/api/admin/seller-applications/{app_id}` | admin | Yes | Get Seller Application Detail |
| `GET` | `/api/admin/seller-applications/{app_id}/document` | admin | Yes | Get Seller Application Document |
| `POST` | `/api/admin/seller-applications/{app_id}/review` | admin | Yes | Review Seller Application |
| `GET` | `/api/admin/sellers` | admin | Yes | List Sellers Directory |
| `GET` | `/api/admin/stats` | admin | Yes | Get Stats |
| `GET` | `/api/admin/users` | admin | Yes | Get Users |
| `GET` | `/api/admin/users/{user_id}` | admin | Yes | Get User Detail |
| `PUT` | `/api/admin/users/{user_id}/role` | admin | Yes | Change User Role |
| `PUT` | `/api/admin/users/{user_id}/status` | admin | Yes | Change User Status |
| `PUT` | `/api/admin/users/{user_id}/toggle` | admin | Yes | Toggle User |
| `POST` | `/api/ai/assistant/filters` | ai | Yes | Assistant Filters |
| `POST` | `/api/ai/products/description/draft` | ai | Yes | Product Description Draft |
| `POST` | `/api/ai/reviews/summary` | ai | Yes | Review Summary |
| `POST` | `/api/auth/change-password` | auth | Yes | Change Password |
| `POST` | `/api/auth/login` | auth | No/Optional | Login |
| `POST` | `/api/auth/logout` | auth | Yes | Logout |
| `POST` | `/api/auth/refresh` | auth | No/Optional | Refresh |
| `POST` | `/api/auth/register` | auth | No/Optional | Register |
| `GET` | `/api/banners` | banners | No/Optional | List Banners |
| `POST` | `/api/banners` | banners | Yes | Create Banner |
| `DELETE` | `/api/banners/{banner_id}` | banners | Yes | Delete Banner |
| `GET` | `/api/banners/{banner_id}` | banners | No/Optional | Get Banner |
| `PUT` | `/api/banners/{banner_id}` | banners | Yes | Update Banner |
| `GET` | `/api/brands` | products | No/Optional | Get Brands |
| `POST` | `/api/brands` | products | Yes | Create Brand |
| `PUT` | `/api/brands/{brand_id}` | products | Yes | Update Brand |
| `GET` | `/api/cart` | cart | Yes | Get Cart |
| `POST` | `/api/cart/add` | cart | Yes | Add To Cart |
| `POST` | `/api/cart/buy-now` | cart | Yes | Buy Now |
| `DELETE` | `/api/cart/coupon` | cart | Yes | Remove Coupon |
| `POST` | `/api/cart/coupon` | cart | Yes | Apply Coupon |
| `DELETE` | `/api/cart/remove` | cart | Yes | Remove Cart Item |
| `PUT` | `/api/cart/update` | cart | Yes | Update Cart Item |
| `GET` | `/api/catalog-requests` | products | Yes | List Catalog Requests |
| `POST` | `/api/catalog-requests` | products | Yes | Create Catalog Request |
| `POST` | `/api/catalog-requests/{request_id}/review` | products | Yes | Review Catalog Request |
| `GET` | `/api/categories` | products | No/Optional | Get Categories |
| `POST` | `/api/categories` | products | Yes | Create Category |
| `PUT` | `/api/categories/{cat_id}` | products | Yes | Update Category |
| `GET` | `/api/coupons` | coupons | Yes | List Coupons |
| `POST` | `/api/coupons` | coupons | Yes | Create Coupon |
| `DELETE` | `/api/coupons/{coupon_id}` | coupons | Yes | Deactivate Coupon |
| `PUT` | `/api/coupons/{coupon_id}` | coupons | Yes | Update Coupon |
| `GET` | `/api/inventory/low-stock` | inventory | Yes | Get Low Stock |
| `GET` | `/api/inventory/mine` | inventory | Yes | Get My Inventory |
| `GET` | `/api/inventory/products/{product_id}` | inventory | Yes | Get Inventory |
| `PUT` | `/api/inventory/products/{product_id}` | inventory | Yes | Set Stock |
| `POST` | `/api/inventory/products/{product_id}/adjust` | inventory | Yes | Adjust Stock |
| `GET` | `/api/inventory/products/{product_id}/movements` | inventory | Yes | Get Movements |
| `GET` | `/api/notifications` | notifications | Yes | List Notifications |
| `POST` | `/api/notifications/mark-all-read` | notifications | Yes | Mark All Read |
| `GET` | `/api/notifications/unread-count` | notifications | Yes | Unread Count |
| `POST` | `/api/notifications/{notification_id}/read` | notifications | Yes | Mark Read |
| `GET` | `/api/orders` | orders | Yes | Get User Orders |
| `POST` | `/api/orders/create` | orders | Yes | Create Order |
| `POST` | `/api/orders/internal/create` | orders | Yes | Create Internal Order |
| `POST` | `/api/orders/quote` | orders | Yes | Quote Checkout |
| `GET` | `/api/orders/{id}` | orders | Yes | Get Order |
| `POST` | `/api/orders/{id}/cancel` | orders | Yes | Cancel Order |
| `PUT` | `/api/orders/{id}/status` | orders | Yes | Update Order Status |
| `GET` | `/api/orders/{order_id}/invoice.html` | invoices | Yes | Invoice Html |
| `GET` | `/api/orders/{order_id}/invoice.pdf` | invoices | Yes | Invoice Pdf |
| `POST` | `/api/payment/create` | payment | Yes | Create Payment |
| `POST` | `/api/payment/webhook` | payment | No/Optional | Payment Webhook |
| `POST` | `/api/payment/{transaction_id}/complete` | payment | Yes | Complete Payment |
| `GET` | `/api/products` | products | Yes | List Products |
| `POST` | `/api/products` | products | Yes | Create Product |
| `GET` | `/api/products/search/suggestions` | products | No/Optional | Search Suggestions |
| `DELETE` | `/api/products/{id}` | products | Yes | Delete Product |
| `GET` | `/api/products/{id}` | products | Yes | Get Product |
| `PUT` | `/api/products/{id}` | products | Yes | Update Product |
| `GET` | `/api/products/{id}/images` | products | Yes | Get Images |
| `POST` | `/api/products/{id}/images` | products | Yes | Add Image |
| `PUT` | `/api/products/{id}/images/reorder` | products | Yes | Reorder Images |
| `POST` | `/api/products/{id}/images/upload` | products | Yes | Upload Image |
| `DELETE` | `/api/products/{id}/images/{image_id}` | products | Yes | Delete Image |
| `GET` | `/api/products/{id}/questions` | products | No/Optional | Get Product Questions |
| `POST` | `/api/products/{id}/questions` | products | Yes | Ask Product Question |
| `GET` | `/api/products/{id}/related` | products | No/Optional | Get Related Products |
| `GET` | `/api/products/{id}/reviews` | products | Yes | Get Reviews |
| `POST` | `/api/products/{id}/reviews` | products | Yes | Add Review |
| `POST` | `/api/products/{id}/reviews/images` | products | Yes | Upload Review Image |
| `POST` | `/api/products/{id}/variants` | products | Yes | Create Variant |
| `DELETE` | `/api/products/{id}/variants/{variant_id}` | products | Yes | Delete Variant |
| `PUT` | `/api/products/{id}/variants/{variant_id}` | products | Yes | Update Variant |
| `POST` | `/api/questions/{question_id}/answers` | products | Yes | Answer Product Question |
| `GET` | `/api/recommendations` | recommendations | No/Optional | Recommendations |
| `GET` | `/api/refunds` | refunds | Yes | List Refunds |
| `POST` | `/api/refunds` | refunds | Yes | Create Refund |
| `GET` | `/api/refunds/{refund_id}` | refunds | Yes | Get Refund |
| `POST` | `/api/refunds/{refund_id}/process` | refunds | Yes | Process Refund |
| `GET` | `/api/returns` | returns | Yes | List Returns |
| `POST` | `/api/returns` | returns | Yes | Create Return |
| `GET` | `/api/returns/{return_id}` | returns | Yes | Get Return |
| `POST` | `/api/returns/{return_id}/cancel` | returns | Yes | Cancel Return |
| `POST` | `/api/reviews/{review_id}/reply` | products | Yes | Reply To Review |
| `POST` | `/api/reviews/{review_id}/report` | products | Yes | Report Review |
| `POST` | `/api/reviews/{review_id}/vote` | products | Yes | Vote Helpful |
| `GET` | `/api/seller-applications` | seller-applications | Yes | Get My Seller Application |
| `POST` | `/api/seller-applications` | seller-applications | Yes | Submit Seller Application |
| `POST` | `/api/seller-applications/documents` | seller-applications | Yes | Upload Kyc Document |
| `GET` | `/api/seller-applications/history` | seller-applications | Yes | Get My Seller Application History |
| `POST` | `/api/seller-applications/onboard` | seller-applications | No/Optional | Onboard Seller Application |
| `GET` | `/api/seller-applications/{app_id}/document` | seller-applications | Yes | Download Kyc Document |
| `GET` | `/api/seller/analytics` | seller | Yes | Get Seller Analytics |
| `GET` | `/api/seller/orders` | seller | Yes | List Seller Orders |
| `GET` | `/api/seller/orders/{order_id}` | seller | Yes | Get Seller Order |
| `PUT` | `/api/seller/orders/{order_id}/status` | seller | Yes | Update Seller Order Status |
| `GET` | `/api/seller/pickup-addresses` | seller | Yes | List Pickup Addresses |
| `POST` | `/api/seller/pickup-addresses` | seller | Yes | Create Pickup Address |
| `DELETE` | `/api/seller/pickup-addresses/{address_id}` | seller | Yes | Delete Pickup Address |
| `PUT` | `/api/seller/pickup-addresses/{address_id}` | seller | Yes | Update Pickup Address |
| `PUT` | `/api/seller/pickup-addresses/{address_id}/default` | seller | Yes | Set Default Pickup Address |
| `GET` | `/api/seller/returns` | seller | Yes | List Seller Returns |
| `GET` | `/api/seller/settlements` | seller | Yes | Get Seller Settlements |
| `GET` | `/api/shipping/methods` | shipping | No/Optional | List Shipping Methods |
| `GET` | `/api/support/admin/tickets` | support | Yes | Admin List Tickets |
| `POST` | `/api/support/attachments` | support | Yes | Upload Ticket Attachment |
| `GET` | `/api/support/tickets` | support | Yes | List My Tickets |
| `POST` | `/api/support/tickets` | support | Yes | Create Ticket |
| `GET` | `/api/support/tickets/{ticket_id}` | support | Yes | Get Ticket |
| `POST` | `/api/support/tickets/{ticket_id}/messages` | support | Yes | Reply Ticket |
| `PATCH` | `/api/support/tickets/{ticket_id}/status` | support | Yes | Update Ticket Status |
| `GET` | `/api/users/profile` | users | Yes | Get Profile |
| `PUT` | `/api/users/profile` | users | Yes | Update Profile |
| `GET` | `/api/wishlist` | wishlist | Yes | Get Wishlist |
| `POST` | `/api/wishlist/add` | wishlist | Yes | Add To Wishlist |
| `POST` | `/api/wishlist/move-to-cart` | wishlist | Yes | Move To Cart |
| `DELETE` | `/api/wishlist/remove/{product_id}` | wishlist | Yes | Remove From Wishlist |
| `GET` | `/health` | Health | No/Optional | Health |

## APPENDIX D — ALL 39 SQLALCHEMY TABLES & HOST `shopsphere` ROW COUNTS
| Table | Cols | PK | Foreign Keys | Indexes | Dev Rows | E2E Rows |
|---|---:|---|---|---|---:|---:|
| `addresses` | 15 | `id` | user_id->users.id | 2 | 0 | 110 |
| `audit_logs` | 13 | `id` | actor_user_id->users.id | 3 | 1 | 141 |
| `banners` | 9 | `id` | — | 1 | 0 | 0 |
| `brands` | 6 | `id` | — | 1 | 15 | 0 |
| `cart_items` | 8 | `id` | cart_id->carts.id; product_id->products.id; variant_id->product_variants.id (ON DELETE SET NULL) | 3 | 6 | 57 |
| `carts` | 6 | `id` | coupon_id->coupons.id; user_id->users.id | 3 | 9 | 436 |
| `catalog_requests` | 13 | `id` | created_brand_id->brands.id; created_category_id->categories.id; requested_by->users.id; reviewed_by->users.id | 4 | 0 | 0 |
| `categories` | 7 | `id` | parent_id->categories.id | 3 | 59 | 32 |
| `coupon_usages` | 6 | `id` | coupon_id->coupons.id; order_id->orders.id; user_id->users.id | 5 | 2 | 20 |
| `coupons` | 16 | `id` | — | 2 | 5 | 1 |
| `inventory` | 6 | `id` | product_id->products.id | 1 | 57 | 195 |
| `inventory_movements` | 9 | `id` | created_by->users.id; inventory_id->inventory.id | 3 | 78 | 411 |
| `notifications` | 7 | `id` | user_id->users.id | 3 | 2 | 311 |
| `order_items` | 12 | `id` | order_id->orders.id; pickup_address_id->seller_pickup_addresses.id (ON DELETE SET NULL); product_id->products.id; variant_id->product_variants.id (ON DELETE SET NULL) | 5 | 5 | 112 |
| `order_status_history` | 9 | `id` | changed_by->users.id; order_id->orders.id | 2 | 7 | 320 |
| `orders` | 22 | `id` | coupon_id->coupons.id; user_id->users.id | 3 | 4 | 108 |
| `payment_transactions` | 8 | `id` | payment_id->payments.id | 2 | 3 | 121 |
| `payments` | 9 | `id` | order_id->orders.id; user_id->users.id | 4 | 2 | 104 |
| `product_answers` | 8 | `id` | question_id->product_questions.id (ON DELETE CASCADE); user_id->users.id (ON DELETE CASCADE) | 3 | 0 | 0 |
| `product_images` | 6 | `id` | product_id->products.id | 2 | 129 | 66 |
| `product_questions` | 7 | `id` | product_id->products.id (ON DELETE CASCADE); user_id->users.id (ON DELETE CASCADE) | 3 | 0 | 0 |
| `product_variants` | 9 | `id` | product_id->products.id | 2 | 12 | 68 |
| `products` | 22 | `id` | brand_id->brands.id; category_id->categories.id; seller_id->users.id | 13 | 57 | 195 |
| `refunds` | 10 | `id` | order_id->orders.id; payment_id->payments.id | 5 | 1 | 17 |
| `return_items` | 6 | `id` | order_item_id->order_items.id; return_id->returns.id | 3 | 0 | 12 |
| `returns` | 15 | `id` | order_id->orders.id; reviewed_by->users.id; user_id->users.id | 3 | 0 | 12 |
| `review_images` | 5 | `id` | review_id->reviews.id | 2 | 0 | 0 |
| `review_reports` | 7 | `id` | review_id->reviews.id (ON DELETE CASCADE); user_id->users.id (ON DELETE CASCADE) | 3 | 0 | 0 |
| `review_votes` | 4 | `id` | review_id->reviews.id (ON DELETE CASCADE); user_id->users.id (ON DELETE CASCADE) | 3 | 0 | 0 |
| `reviews` | 13 | `id` | product_id->products.id; user_id->users.id | 3 | 0 | 0 |
| `roles` | 6 | `id` | — | 1 | 3 | 3 |
| `seller_applications` | 15 | `id` | reviewed_by->users.id; user_id->users.id (ON DELETE CASCADE) | 3 | 0 | 25 |
| `seller_pickup_addresses` | 15 | `id` | seller_id->users.id | 2 | 0 | 32 |
| `support_tickets` | 10 | `id` | assigned_to->users.id (ON DELETE SET NULL); order_id->orders.id (ON DELETE SET NULL); user_id->users.id (ON DELETE CASCADE) | 5 | 0 | 8 |
| `ticket_messages` | 7 | `id` | sender_id->users.id (ON DELETE CASCADE); ticket_id->support_tickets.id (ON DELETE CASCADE) | 3 | 0 | 8 |
| `user_roles` | 4 | `id` | role_id->roles.id; user_id->users.id | 3 | 22 | 636 |
| `users` | 14 | `id` | status_changed_by->users.id | 2 | 22 | 636 |
| `wishlist_items` | 4 | `id` | product_id->products.id; wishlist_id->wishlists.id | 2 | 0 | 13 |
| `wishlists` | 3 | `id` | user_id->users.id | 2 | 7 | 436 |

## APPENDIX E — ALEMBIC MIGRATION CHAIN (19 REVISIONS, HEAD: `b2c3d4e5f6a7`)
| Order | Revision | Down Revision | Description | File |
|---:|---|---|---|---|
| 1 | `b2c3d4e5f6a7` | `a1b2c3d4e5f6` | Add nullable users.phone column and case-insensitive unique email index. | `backend/alembic/versions/b2c3d4e5f6a7_user_phone_and_ci_email.py` |
| 2 | `a1b2c3d4e5f6` | `9e5f6a7b8c9d` | Add seller_pickup_addresses table and order_items pickup snapshot columns. | `backend/alembic/versions/a1b2c3d4e5f6_seller_pickup_addresses.py` |
| 3 | `9e5f6a7b8c9d` | `8d4e5f6a7b8c` | Phase 20I: organize categories into 9-department two-level hierarchy | `backend/alembic/versions/9e5f6a7b8c9d_phase20i_nine_department_hierarchy.py` |
| 4 | `8d4e5f6a7b8c` | `7b229c8e11a4` | add variant_name snapshot to cart_items for deletion safety | `backend/alembic/versions/8d4e5f6a7b8c_add_variant_name_to_cart_items.py` |
| 5 | `7b229c8e11a4` | `6a115c686643` | add variant_id and option snapshots to cart_items and order_items | `backend/alembic/versions/7b229c8e11a4_add_variant_id_to_cart_and_order_items.py` |
| 6 | `6a115c686643` | `0e0b399b565a` | add tax_identifier and document_url to seller_applications | `backend/alembic/versions/6a115c686643_add_tax_identifier_and_document_url_to_.py` |
| 7 | `0e0b399b565a` | `8f1b2c3d4e5f` | add customer trust and support tables | `backend/alembic/versions/0e0b399b565a_add_customer_trust_and_support_tables.py` |
| 8 | `8f1b2c3d4e5f` | `6a7b8c9d0e1f` | Add suspended_until column to users for temporary suspension expiry | `backend/alembic/versions/8f1b2c3d4e5f_suspended_until_column.py` |
| 9 | `6a7b8c9d0e1f` | `4e6f8a2c1d3b` | Phase I: add moderation_reason to reviews table | `backend/alembic/versions/6a7b8c9d0e1f_phase_i_review_moderation_reason.py` |
| 10 | `4e6f8a2c1d3b` | `d9e4b7c1f2a3` | Phase D/E/F governance: user account status, seller applications, category slug | `backend/alembic/versions/4e6f8a2c1d3b_governance_user_status_seller_apps.py` |
| 11 | `d9e4b7c1f2a3` | `b7f2c9d4e6a1` | Phase 2: order tracking, delivery estimates, cancellation, richer returns | `backend/alembic/versions/d9e4b7c1f2a3_phase2_order_tracking_returns.py` |
| 12 | `b7f2c9d4e6a1` | `a5364838f320` | INR pricing contract, optional review text/images, catalog requests | `backend/alembic/versions/b7f2c9d4e6a1_inr_pricing_review_images_catalog_requests.py` |
| 13 | `a5364838f320` | `a0eb780e918c` | add slug short_description highlights to products | `backend/alembic/versions/a5364838f320_add_slug_short_description_highlights_.py` |
| 14 | `a0eb780e918c` | `f7c3a9d2e4b6` | align audit_logs / banners / notifications with the SQLAlchemy models | `backend/alembic/versions/a0eb780e918c_align_schemas_with_models.py` |
| 15 | `f7c3a9d2e4b6` | `e6118c11ebbc` | part3_checkout_payments_refunds_returns_reviews | `backend/alembic/versions/f7c3a9d2e4b6_part3_checkout_payments_refunds_.py` |
| 16 | `e6118c11ebbc` | `3b81ac6fe22a` | part2_catalog_search_cart_wishlist_completion | `backend/alembic/versions/e6118c11ebbc_part2_catalog_search_cart_wishlist_.py` |
| 17 | `3b81ac6fe22a` | `8fafffaf09fa` | part1_foundation_models_auth_security | `backend/alembic/versions/3b81ac6fe22a_part1_foundation_models_auth_security.py` |
| 18 | `8fafffaf09fa` | `93a52b37f71d` | part2_catalog_inventory_wishlist | `backend/alembic/versions/8fafffaf09fa_part2_catalog_inventory_wishlist.py` |
| 19 | `93a52b37f71d` | `*(root)*` | PostgreSQL_Migration | `backend/alembic/versions/93a52b37f71d_postgresql_migration.py` |

## APPENDIX F — ENVIRONMENT VARIABLE NAMES (NO VALUES)
| Variable Name | Consumed By |
|---|---|
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `backend/app/core/security.py` |
| `ALGORITHM` | `backend/app/core/security.py`, `backend/app/dependencies/auth.py`, `backend/app/routers/auth.py` |
| `API_BASE_URL` | `backend/scripts/e2e_verify.py` |
| `API_V1_STR` | `backend/app/dependencies/auth.py`, `backend/app/main.py` |
| `BACKEND_CORS_ORIGINS` | `backend/app/main.py`, `backend/app/middleware/error_handler.py` |
| `CI` | `frontend/playwright.config.ts` |
| `CURRENCY` | `backend/app/services/order_service.py`, `backend/app/services/payment_service.py` |
| `DATABASE_URL` | `backend/alembic/env.py`, `backend/app/database/connection.py`, `backend/reset_db.py` |
| `ENVIRONMENT` | `backend/app/main.py` |
| `GEMINI_API_KEY` | `backend/app/services/ai_provider.py` |
| `GEMINI_MODEL` | `backend/app/services/ai_provider.py` |
| `HOST` | `frontend/server.mjs` |
| `MAX_IMAGE_SIZE_MB` | `backend/app/services/image_service.py` |
| `PG_HOST` | `backend/reset_db.py` |
| `PG_PASSWORD` | `backend/reset_db.py` |
| `PG_PORT` | `backend/reset_db.py` |
| `PG_USER` | `backend/reset_db.py` |
| `PORT` | `frontend/server.mjs` |
| `PRIVATE_UPLOAD_DIR` | `backend/app/services/kyc_storage.py` |
| `PROJECT_NAME` | `backend/app/main.py` |
| `QUOTE_KEY_ID` | `backend/app/services/order_service.py` |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `backend/app/core/security.py` |
| `SECRET_KEY` | `backend/app/core/security.py`, `backend/app/dependencies/auth.py`, `backend/app/routers/auth.py` |
| `TAX_RATE` | `backend/app/services/order_service.py` |
| `TEST_DATABASE_URL` | `backend/reset_db.py` |
| `UPLOAD_DIR` | `backend/app/main.py`, `backend/app/services/image_service.py`, `backend/app/services/kyc_storage.py`, `backend/scripts/migrate_image_urls.py` |
| `VITE_API_BASE_URL` | `frontend/src/lib/api/client.ts` |
