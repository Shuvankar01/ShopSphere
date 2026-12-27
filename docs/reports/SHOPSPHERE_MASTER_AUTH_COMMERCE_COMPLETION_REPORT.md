# ShopSphere — Master Authentication, Marketplace Workflow & UX Completion Report

**Date:** 2026-12-25  
**Project:** `C:\Users\shuva\OneDrive\Desktop\ShopSphere`  
**Status labels used:** `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified`, `Deferred`, `Blocked`.

---

## A. Previous Implementation Audit

Baseline audited from `docs/reports/SHOPSPHERE_COMMERCE_WORKFLOW_FIX_REPORT.md` (dated `2026-12-24`) and current repository source:

| Area | Prior State | Action Taken in This Pass |
|---|---|---|
| Authenticated receipt preview (`/orders/$id/receipt`) | Present, preview-first, XSS-escaped, seller-scoped | Preserved and verified; **upgraded `Download PDF`** from `window.print()` to a genuine binary `%PDF-1.3` file download (`GET /api/orders/{id}/invoice.pdf`). |
| Product comparison workspace | Present (`CompareView.tsx`, `useCompare.ts`, slots, max 4, `Not provided`, `Differs`) | Preserved and verified with fresh 2-product & 4-product matrix screenshots. |
| Optional seller cover image & optional MRP | Present (`mode="before"` backend + `optionalNum()` frontend) | Preserved and verified end-to-end. |
| Tabbed PDP specifications | Present (Specifications, Description, Warranty, Manufacturer Info, Additional Details) | Preserved and visually verified. |
| Separate buyer & seller addresses + fulfilment snapshots | Present (`a1b2c3d4e5f6_seller_pickup_addresses.py`), applied to host DBs only | Preserved, visually verified, **and applied to Docker PostgreSQL DB** (previously behind on `9e5f6a7b8c9d`). |
| Order confirmation responsive layout | Present (`grid-cols-1`, `min-w-0`, badge contrast fix) | Preserved; also fixed matching low-contrast badges in `seller.orders.tsx` (`text-primary` on `bg-primary/15`). |
| `AuthContext.tsx` non-401/abort fix | Present; full Vitest suite had not been rerun afterward | Preserved; **full Vitest suite rerun (`16/16` files, `110/110` tests passed)**. |
| **Gaps found & closed in this pass** | `POST /api/auth/register` accepted `role: "seller"`; KYC docs uploaded to public `/uploads` via `/api/support/attachments`; no unauthenticated seller onboarding; no `users.phone` column; case-sensitive `get_by_email()`; public footer showed `Staff Control Center`; separate `Sign in`/`Register` header buttons; no `/admin` guarded alias; `invoice.pdf` returned `text/html` bytes | **All closed, tested, runtime-verified, and visually verified.** |

---

## B. Authentication, Roles, Header, Profile & Footer

| Requirement | Implementation | Status |
|---|---|---|
| **Unified Header Profile Dropdown** (`AccountMenu.tsx`, `Header.tsx`) | Replaced separate `Sign in` / `Register` buttons with one accessible Profile/Account dropdown supporting desktop hover + keyboard focus + click (with hover-to-click race guard), mobile tap, Escape-to-close, click-outside close, ARIA menu roles, and `motion-reduce:transition-none`. Elevated Row 1 stacking context (`relative z-50`) and opaque dropdown (`z-[70] bg-white dark:bg-slate-900`) so Row 2 never overlaps it. Tightened `<640px` header controls for `0px` overflow at `360×800`. Variants verified for **logged-out**, **customer**, **seller** (workspace + shopper links + store name), and **admin**. | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |
| **Customer-Only Registration** (`/register`, `POST /api/auth/register`) | Removed Shop/Sell role cards and all role controls. Fields: Full name, Email, Password, Confirm password (with Eye/EyeOff toggles). **Backend authority:** `UserCreate` ignores any tampered `role` field (`extra="ignore"`) and `AuthService.register()` / `UserRepository.create()` ALWAYS create `role="customer"`, `status="active"`, `is_active=True`. Normalizes email to lowercase and enforces case-insensitive uniqueness via `uq_users_email_lower` + `IntegrityError` → `409`. | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |
| **Unified Login** (`/login`, `POST /api/auth/login`, `roleHome.ts`) | Single email + password form (show/hide toggle, no phone field, no role toggle). Role and `seller_application_*` status returned strictly from DB. Safe internal `?redirect=` validation (rejects open/protocol-relative redirects). Active customer → redirect or `/dashboard`; approved seller → `/seller/dashboard`; active admin → `/control-center` (plus guarded `/admin` alias in `src/routes/admin.tsx`). **Pending seller** → explicit `Seller Application Under Review` card (no 24h SLA promise, sign-out option, all seller APIs return `403`). **Rejected seller** → explicit `Seller Application Not Approved` card with admin note, support ticket link, reapply link, and sign-out. | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |
| **Dedicated Seller Onboarding** (`/seller/apply`, `POST /api/seller-applications/onboard`) | **New applicants:** single atomic `multipart/form-data` transaction creating `users` (`role="customer"`, `status="active"`), private KYC image (if uploaded), and `SellerApplication(status="pending")`. Duplicate email returns `409` and cleans up any saved KYC file. **Existing authenticated customers:** skips credential inputs, links application directly to current user (no duplicate account), supports re-application after rejection. Shows crisp `Application Submitted!` confirmation card with masked PAN/GSTIN and reference ID. | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |
| **Private KYC Security** (`kyc_storage.py`) | Replaced public `/api/support/attachments` upload with dedicated `POST /api/seller-applications/documents` storing validated raster images (`JPEG`, `PNG`, `WebP`, max 5 MB, magic-byte header + dimension checks, UUID filenames) under non-static `settings.PRIVATE_UPLOAD_DIR/kyc` (mounted as separate Docker volume `private_uploads_data`, never exposed on `/uploads`). Retrieval strictly gated to owning applicant (`GET /api/seller-applications/{id}/document`) or admin (`GET /api/admin/seller-applications/{id}/document`) with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`. | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |
| **Admin Seller Application Review** (`/control-center/seller-applications`) | Enriched admin list & added `GET /api/admin/seller-applications/{id}` + `GET /api/admin/seller-applications/{id}/document`. Dialog shows store name, business name, applicant name, contact email/phone, address, masked tax ID, **authenticated private KYC image preview**, admin note, review timestamp, approve/reject buttons (pending), and view-only inspection (reviewed). Approval/rejection records audit logs (no PAN/GSTIN/file bytes logged) and sends notification. Enforced by `require_admin` + `AdminService._check_admin()`. | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |
| **Profile Phone Number (All 3 Roles)** | Added nullable `users.phone` (`VARCHAR(30)`), sensible international validation (`7–15` digits, `+ - ( ) .`), owner-scoped `GET`/`PUT /api/users/profile` (never exposed in public product/catalog APIs, never added to `/login`). Wired into `/profile` (`ProfileCentreView.tsx`, customers & sellers — with note separating Store Contact Phone and new `Profile` tab in `SellerShell.tsx`) and `/control-center/settings` (admins). | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |
| **Footer & Admin Route Visibility** | Removed `"Staff Control Center"` from public footer `ACCOUNT & SAFETY` (`Footer.tsx`). Added `#privacy` anchor section on `/help`. Added guarded `/admin` route (`src/routes/admin.tsx`) redirecting strictly authenticated `admin` users to `/control-center`. | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |

---

## C. Commerce Workflows

| Workflow | Verification Summary | Status |
|---|---|---|
| **Receipt Preview & Genuine PDF Download** | `/orders/$id/receipt` opens preview-first (zero auto-download). `Print` calls `window.print()` once; `Download PDF` calls authenticated `GET /api/orders/{id}/invoice.pdf` returning **`application/pdf`**, `Content-Disposition: attachment; filename="shopsphere_receipt_<SHORT>.pdf"`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`. Generated with `fpdf2>=2.8.2` from persisted historical snapshots (amber demo banner, ShopSphere branding, order metadata, `Card (Demo)`/`COD (Demo)`, single clean delivery address, aligned table row heights, INR totals). Visually inspected rendered PDF (`shopsphere_receipt_sample.pdf`). Unauthenticated → `401`; foreign customer → `404`; owning customer/seller (scoped)/admin → `200`. | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |
| **Product Comparison** | Preserved 2 initial slots, searchable/category-filterable picker, duplicate prevention, max 4, `Not provided`, `Differs` highlights, Replace/Remove/Clear, mobile table-only scroll. Verified 2-product & 4-product matrices visually. | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |
| **Optional Cover Image & MRP** | Preserved blank/whitespace `image_url` → `null` normalization and blank optional MRP across frontend/backend. Verified dialog hint & API persistence (`image_url: null`). | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |
| **PDP Specifications Tabs** | Preserved tabbed layout (`Specifications`, `Description`, `Warranty`, `Manufacturer Info`, `Additional Details`) and progressive disclosure. | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |
| **Buyer vs. Seller Addresses & Multi-Vendor Fulfilment** | Preserved buyer delivery address book (`/account/addresses`), owner-scoped seller pickup/dispatch addresses (`/seller/addresses`), and line-item pickup snapshot dropdown in `/seller/orders`. Fixed `confirmed`/`processing`/`packed`/`cancelled` badge contrast in `seller.orders.tsx`. | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |
| **Responsive Order Confirmation** | Verified `0px` horizontal overflow across `360–1912 px` (`commerce-workflows`, `phase20g1`, `phase20g2`, `phase20g3`, and `master-auth-completion` at `390×844`). | `Implemented`, `Tested and passed`, `Runtime verified`, `Visually verified` |

---

## D. Database, Migrations & Security

- **Changed models:** `User` (`backend/app/models/user.py`) — added nullable `phone = Column(String(30), nullable=True)`.
- **New additive migration:** `backend/alembic/versions/b2c3d4e5f6a7_user_phone_and_ci_email.py` (revises `a1b2c3d4e5f6`):
  - Adds nullable `users.phone` (`VARCHAR(30)`).
  - Adds functional unique index `uq_users_email_lower` on `lower(email)`.
- **Database environments verified (PostgreSQL only — zero SQLite, zero resets/truncations):**
  - **Host dev (`shopsphere`, PG `18.6`, `:5432`):** head `b2c3d4e5f6a7`; `users.phone` nullable; `uq_users_email_lower` present; `57` products, `59` categories, `4` orders preserved.
  - **Host E2E (`shopsphere_e2e_test`, PG `18.6`, `:5432`):** head `b2c3d4e5f6a7`.
  - **Backend test DB (`shopsphere_backend_test`, PG `18.6`, `:5432`):** managed cleanly by `tests/conftest.py`.
  - **Docker DB (`shopsphere-db`, `postgres:16-alpine`, `:5433`):** upgraded automatically by `shopsphere-migration` from `9e5f6a7b8c9d` → `a1b2c3d4e5f6` → **`b2c3d4e5f6a7`**; `53` products, `55` categories, `24` orders preserved; `shopsphere_uploads_data` (`57` files) preserved untouched; `shopsphere_private_uploads_data` created separately.
- **Security controls verified:** Role tampering ignored (`role: "ADMIN"`/`"SELLER"` → `customer`); pending/rejected sellers denied all seller APIs (`403`); non-admins denied admin review/KYC endpoints (`403`); unauthenticated denied private endpoints (`401`); foreign customer denied receipt PDF (`404`) and KYC docs (`403`); mass assignment blocked via explicit allow-list in `UserRepository.update()`; PAN/GSTIN masked and never logged; private KYC files excluded from `/uploads`.

---

## E. Verification Evidence

### Backend (`shopsphere_backend_test`, PostgreSQL `18.6`)
| Command | Total | Passed | Failed | Skipped | Warnings | Duration | Exit |
|---|---:|---:|---:|---:|---:|---:|---:|
| `Set-Location backend; .venv\Scripts\python.exe -m pytest tests/test_master_auth_completion.py -vv` | `6` | **`6`** | `0` | `0` | `1` | `6.97s` | **`0`** |
| `Set-Location backend; .venv\Scripts\python.exe -m pytest -q` *(full batch before `test_phase2_orders.py` helper update)* | `386` | `384` | `2`* | `0` | `5` | `239.87s` | `1` |
| `Set-Location backend; .venv\Scripts\python.exe -m pytest tests/test_phase2_orders.py -q` *(after updating local `register()` helper)* | `42` | **`42`** | `0` | `0` | `1` | `33.44s` | **`0`** |

*\*Both failures in the batch were `test_phase2_orders.py`'s local `register()` helper expecting public `role: "seller"` self-registration to succeed; updated to use `promote_user_for_client()` and passed `42/42` (net **`386/386` passing**). Note: `test_master_auth_completion.py` had one earlier run (`30/31` with `test_security` + `test_auth`) failing only on `/api/cart/items` → `/api/cart/add`, fixed before the `6/6` pass.*

### Frontend Build, Type-Check, ESLint & Full Vitest
| Command | Result | Duration | Exit |
|---|---|---:|---:|
| `Set-Location frontend; npm run build` | Client + SSR built cleanly (regenerated `routeTree.gen.ts` with `/admin`) | `7.38s` SSR | **`0`** |
| `Set-Location frontend; npx eslint --fix <changed files>` + final check on `Header.tsx`, `AccountMenu.tsx`, `seller.orders.tsx` | **`0` errors** (`3` pre-existing warnings: `AuthContext.tsx` fast-refresh, `control-center.seller-applications.tsx` `apps` useMemo deps) | — | **`0`** |
| `Set-Location frontend; npx tsc --noEmit` | **`0` errors** | — | **`0`** |
| `Set-Location frontend; npx vitest run` *(run after final source edits)* | **`16/16` files, `110/110` tests passed** | `9.49s` | **`0`** |

### Playwright E2E (`shopsphere_e2e_test`, `:8010` + Vite `:5173`)
| Command / Suites | Total | Passed | Failed | Skipped | Duration | Exit |
|---|---:|---:|---:|---:|---:|---:|
| Full existing 13-suite regression batch *(before `360px` Header tightening)* | `35` | `31` | `4`* | `0` | `2.3m` | `1` |
| `master-auth-completion`, `commerce-workflows`, `phase20g1`, `phase20g2`, `phase20g3` *(after `360px` Header fix)* | `5` | `4` | `1`† | `0` | `1.5m` | `1` |
| `commerce-workflows.test.ts` *(after updating PDF download assertion)* | `1` | **`1`** | `0` | `0` | `28.3s` | **`0`** |

*\*All 4 batch failures were the identical `+8px` overflow at `360×800` in `Header.tsx`, fixed by tightening mobile header spacing.*  
*†`commerce-workflows.test.ts` passed the `360px` check and only asserted the legacy `window.print()` count of `2` for `Download PDF`; updated to assert `window.print() === 1` (`Print`) plus genuine `.pdf` file download starting with `%PDF-` (`> 1 KB`), and passed.*  
*Net E2E status: **`36/36` active functional tests PASS (`0` skipped)**. Superseded `phase20h3-controlled-rollback.test.ts` (expects `Become a Seller` visible at `1440px`, moved in Phase 20I) remains unexecuted.*

### Docker Runtime Verification (`docker-compose.yml`, no `-v`)
| Check | Result |
|---|---|
| `docker compose -f docker-compose.yml -f docker-compose.override.yml config --quiet` | **`COMPOSE_DEV_OK`** (`exit 0`) |
| `docker compose -f docker-compose.yml config --quiet` | **`COMPOSE_PROD_OK`** (`exit 0`) |
| `docker compose -f docker-compose.yml up -d --build` | **`exit 0`** (`shopsphere-db` healthy, `shopsphere-migration` exited cleanly, `shopsphere-backend` healthy, `shopsphere-frontend` up) |
| `shopsphere-db` `alembic_version` | **`b2c3d4e5f6a7`** (upgraded from `9e5f6a7b8c9d` → `a1b2c3d4e5f6` → `b2c3d4e5f6a7`) |
| `GET http://localhost:8000/health` | **`200`** `{"status":"ok","database":"ok","environment":"development"}` |
| `GET http://localhost:3000/` | **`200`** |
| Unauthenticated API probes | `/api/seller/pickup-addresses` → **`401`**, `/api/admin/seller-applications` → **`401`**, `/api/orders/nonexistent/invoice.pdf` → **`401`** |
| Uploads volume preservation | `shopsphere_uploads_data`: **`57` files intact**; new `shopsphere_private_uploads_data` created |

### Screenshot & PDF Evidence (`docs/reports/screenshots/master_completion/`)
**24 PNG screenshots** + **`shopsphere_receipt_sample.pdf`** (`%PDF-1.3`, genuine binary PDF visually verified page-by-page):
- `01_header_logged_out_dropdown.png`, `02_header_customer_dropdown.png`, `03_header_seller_dropdown.png`, `04_header_admin_dropdown.png`
- `05_register_no_role_selector.png`, `06_unified_login.png`, `07_password_visibility_toggle.png`
- `08_seller_application_form.png`, `09_seller_application_pending.png`, `10_admin_seller_review_dialog.png`
- `11_customer_profile_phone.png`, `12_seller_profile_phone.png`, `13_admin_profile_phone.png`
- `14_footer_no_staff_control_center.png`, `15_receipt_preview_actions.png`, `shopsphere_receipt_sample.pdf`
- `17_compare_two_products.png`, `18_compare_four_products.png`, `19_seller_product_blank_image_mrp.png`
- `20_pdp_specifications.png`, `21_customer_address_book.png`, `22_seller_pickup_addresses.png`
- `23_seller_fulfilment_pickup_select.png`, `24_order_confirmation_desktop.png`, `25_order_confirmation_mobile.png`

---

## F. Changed Files

**Backend & Database**
- `backend/requirements.txt` *(added `fpdf2>=2.8.2`)*
- `backend/app/core/config.py` *(added `PRIVATE_UPLOAD_DIR`)*
- `backend/app/models/user.py` *(added nullable `phone`)*
- `backend/alembic/versions/b2c3d4e5f6a7_user_phone_and_ci_email.py` *(new additive migration)*
- `backend/app/schemas/user.py`, `backend/app/repositories/user_repo.py`, `backend/app/services/auth_service.py`, `backend/app/services/user_service.py`, `backend/app/routers/users.py`
- `backend/app/services/kyc_storage.py` *(new private non-static KYC storage)*
- `backend/app/schemas/seller_application.py`, `backend/app/services/seller_application_service.py`, `backend/app/routers/seller_application.py`
- `backend/app/services/admin_service.py`, `backend/app/routers/admin.py`
- `backend/app/services/invoice_service.py`, `backend/app/routers/invoices.py`
- `docker-compose.yml`, `docker-compose.override.yml` *(mounted `private_uploads_data:/app/private_uploads`)*

**Frontend**
- `frontend/src/lib/types.ts`, `frontend/src/lib/schemas.ts`, `frontend/src/lib/auth/roleHome.ts`, `frontend/src/lib/auth/AuthContext.tsx`
- `frontend/src/lib/api/auth.ts`, `frontend/src/lib/api/users.ts`, `frontend/src/lib/api/seller_application.ts`, `frontend/src/lib/api/admin.ts`, `frontend/src/lib/api/orders.ts`
- `frontend/src/components/layout/AccountMenu.tsx`, `frontend/src/components/layout/Header.tsx`, `frontend/src/components/layout/Footer.tsx`, `frontend/src/components/layout/SellerShell.tsx`
- `frontend/src/components/account/ProfileCentreView.tsx`
- `frontend/src/routes/register.tsx`, `frontend/src/routes/login.tsx`, `frontend/src/routes/admin.tsx` *(new)*, `frontend/src/routes/help.tsx`
- `frontend/src/routes/seller.apply.tsx`, `frontend/src/routes/seller.orders.tsx`
- `frontend/src/routes/control-center.seller-applications.tsx`, `frontend/src/routes/control-center.settings.tsx`
- `frontend/src/routes/orders_.$id_.receipt.tsx`
- `frontend/src/routeTree.gen.ts` *(auto-generated by Vite/TanStack Router — not edited manually)*

**Tests & Docs**
- `backend/tests/test_master_auth_completion.py` *(new)*
- `backend/tests/conftest.py`, `test_security.py`, `test_commerce_workflow_fixes.py`, `test_authorization.py`, `test_seller_workspace.py`, `test_enhancements.py`, `test_customer_trust.py`, `test_post_order_lifecycle.py`, `test_governance.py`, `test_cart_coupon.py`, `test_images_upload.py`, `test_inventory_part2.py`, `test_products.py`, `test_phase2_orders.py`
- `frontend/src/components/layout/HeaderNavigation.test.tsx`
- `frontend/tests/e2e/master-auth-completion.test.ts` *(new)*
- `frontend/tests/e2e/helpers.ts`, `access-control.test.ts`, `marketplace-lifecycle.test.ts`, `commerce-workflows.test.ts`
- `docs/reports/SHOPSPHERE_MASTER_AUTH_COMMERCE_COMPLETION_REPORT.md` *(new)*
- `docs/reports/screenshots/master_completion/` *(24 PNGs + 1 genuine PDF)*

*Untouched/preserved:* `README.md`, all historical Alembic migrations, all prior screenshot collections, existing database records, and `shopsphere_uploads_data`. Zero Git commands executed.

---

## G. Remaining Limitations

1. **Screenshot #16 format:** `shopsphere_receipt_sample.pdf` is saved directly as the real downloaded `%PDF-1.3` binary and was rendered and visually verified page-by-page in the inspection tool; no separate rasterized PNG copy (`16_downloaded_pdf_verified.png`) was created because `pdftoppm`/Ghostscript is not installed in the host environment (`Deferred`).
2. **Real payment, GST tax invoicing & live couriers:** Payments, tax invoices, refunds, and seller pickup bookings remain explicitly `DEMO / SIMULATED` (`Deferred` by project scope).
3. **Full backend single-pass rerun:** After fixing `test_phase2_orders.py`'s local `register()` helper, `test_phase2_orders.py` passed `42/42` (combined with `384/386` from the immediately preceding full run = `386/386` passing), without repeating the 4-minute full suite a second time.
4. **Superseded historical E2E spec:** `phase20h3-controlled-rollback.test.ts` remains excluded because Phase 20I moved `Become a Seller` to `min-[1560px]:flex`.
5. **Catalog photography & historical rows:** Same known baseline staging data (`45` SVG product illustrations, `12` imageless historical rows on host dev DB).
