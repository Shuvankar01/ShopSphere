# ShopSphere — Final Production-Quality Cleanup Report

**Date:** December 27, 2026  
**Phase:** Feature freeze · Final cleanup · GitHub safety · Security hardening · Professional README  
**Git Ownership:** Zero Git commands were executed. All staging, committing, and pushing remain strictly with the repository owner.

---

## A. Executive Summary

ShopSphere has been cleaned, hardened, documented, and re-verified for public GitHub portfolio publication and controlled staging/demo deployment. No new marketplace features were introduced and no working architecture was rewritten.

Key outcomes:
- **Privacy & GitHub safety hardened:** Root `.gitignore`, `backend/.dockerignore`, and `frontend/.dockerignore` now explicitly exclude `backend/private_uploads/`, `backend/uploads/`, local `.env*` files, private keys, dumps, caches, logs, and Playwright artifacts while keeping all required static images, lockfiles, migrations, and safe `.env.example` templates trackable.
- **Authentication refresh defect fixed:** Single-flight token refresh in `frontend/src/lib/api/client.ts` and `frontend/src/lib/auth/AuthContext.tsx` now preserves valid session tokens across `AbortError`, reload/unmount cancellations, network errors, and non-401/403 server errors. Only genuine `401`/`403` authentication rejections clear credentials. Verified by 9 new unit tests and the full Playwright regression (`master-auth-completion.test.ts` now passes!).
- **ESLint cleaned:** Dropped from **`36` errors / `16` warnings** to **`0` errors / `8` warnings** (`react-refresh/only-export-components` only).
- **npm security advisories reduced:** Dropped from **`24` advisories (`8` critical, `6` high, `10` moderate)** to **`7` advisories (`1` critical, `4` high, `2` moderate)** without using `npm audit fix --force`.
- **Dead code, duplicates, & clutter removed:** `19` unused frontend modules, `2` redundant/unreferenced placeholder images, `75` synthetic unreferenced test PNGs in `backend/uploads/`, `10` empty obsolete directories, `11` stale root reports, `36` superseded interim reports, `5` historical E2E specs, and redundant screenshot archives (retaining `11` curated showcase screenshots in `docs/screenshots/` and `25` canonical evidence files in `docs/reports/screenshots/master_completion/`).
- **Root `README.md` rewritten:** Comprehensive, accurate, portfolio-grade landing page covering all 22 required sections with verified screenshots, Mermaid architecture diagram, honest demo/SVG/AI disclosures, and zero broken links.
- **Full verification PASSED:** Backend **`386/386`**, `pip check` clean, Vitest **`119/119`**, TypeScript **`0` errors**, ESLint **`0` errors**, production build **`2.08s`**, and Playwright E2E **`36/36` across all 14 active suites** in one single pass (`exit 0`).

---

## B. GitHub Privacy and Security

### Ignore Rules Updated
- **Root `.gitignore`:** Reorganized into clear sections covering:
  - Secrets & local env files (`.env`, `.env.*`, `**/.env`, `**/.env.*`, keeping `!.env.example` and `!**/.env.example`, plus `*.pem`, `*.p12`, `*.pfx`, `*.key`, `*.crt`, `*.jks`, `secrets/`, `credentials.json`).
  - Runtime upload storage: **`backend/private_uploads/`** and `backend/uploads/` (local directories preserved).
  - Backend/Python caches & venvs (`.venv/`, `venv/`, `__pycache__/`, `.pytest_cache/`, `.ruff_cache/`, `.mypy_cache/`, `.coverage`, `htmlcov/`).
  - Frontend/Node build & test artifacts (`node_modules/`, `frontend/dist/`, `frontend/build/`, `.output/`, `.nitro/`, `.tanstack/`, `coverage/`, `frontend/test-results/`, `frontend/playwright-report/`, `frontend/blob-report/`, `*.trace.zip`).
  - Databases, backups, dumps & logs (`*.db`, `*.sqlite*`, `*.dump`, `*.bak`, `*.sql.gz`, `*.sql.bak`, `*.log`, `backend/logs/`).
  - OS/editor artifacts (preserving `.vscode/settings.json` and `.vscode/extensions.json`).
  - **No blanket image ignore rules** (`*.svg`, `*.png`, `*.jpg`, `*.jpeg`, `*.webp` are NOT ignored), preserving trackable static assets under `frontend/public/images/`.
- **`backend/.dockerignore`:** Excludes `uploads/`, `private_uploads/`, `.env*` (keeping `!.env.example`), `*.pem`, `*.key`, `*.p12`, `*.pfx`, `.venv/`, caches, `logs/`, `*.log`, `*.dump`, `*.bak`, `*.sqlite*`, `*.db`, and `tests/`.
- **`frontend/.dockerignore`:** Excludes `node_modules/`, `dist/`, `build/`, `.output/`, `.nitro/`, `.tanstack/`, `.cache/`, `.env*` (keeping `!.env.example`), `*.pem`, `*.key`, `tests/`, `test-results/`, `playwright-report/`, `blob-report/`, `coverage/`, `*.trace.zip`, and `*.log`.

### Secrets & Privacy Scan Outcome
- Automated regex scan across intended public project files (skipping `.git`, `.venv`, `node_modules`, `private_uploads`, `uploads`, `.env`, caches, and `package-lock.json`) checked AWS keys, Google API keys, GitHub tokens, Slack tokens, private key blocks, JWT literals, Stripe keys, OpenAI keys, hardcoded secret assignments, and local Windows user paths.
- **Result:** `0` real credentials, API keys, private keys, or live tokens found.
  - The `5` `hardcoded_secret_assign` hits (`backend/tests/test_phase2_orders.py:832,1206,1219,1625` and `backend/tests/test_security.py:217`) are verified synthetic weak-secret validation test assertions (e.g., `"short-secret-key-too-short"`, `"dev-secret-key-change-in-prod"`).
  - `5` occurrences of local Windows user path appeared only inside historical `docs/reports/` documents (`3` of which were removed during consolidation; remaining `2` retained historical reports predate this cleanup).
- `.env.example`, `backend/.env.example`, and `frontend/.env.example` contain placeholders only.
- Owner's actual local `backend/.env` remains **preserved on disk** and ignored.

### Private KYC Protection
- `backend/private_uploads/kyc/` exists locally (`11` files pre-test; `13` files post-test after backend pytest and Playwright E2E created synthetic applicant test uploads).
- Contents and filenames were **not** inspected, printed, renamed, or deleted.
- Directory is excluded from future untracked commits via `.gitignore` and excluded from Docker images via `backend/.dockerignore`.
- Separate Docker volume (`shopsphere_private_uploads_data`) remains isolated from public `shopsphere_uploads_data`.

> **IMPORTANT `.gitignore` Limitation:** Adding patterns to `.gitignore` **does not** remove files that were already staged or committed to Git's index or history. Before pushing to a public repository, you must manually verify that `backend/.env`, `backend/private_uploads/`, `backend/uploads/`, and any historical reports with private data are **not** already tracked in Git. If any real secret was ever committed in history, rotate it immediately.

---

## C. Files and Directories Deleted

Every deletion was preceded by import/reference checks across frontend source, backend source, configs, tests, and PostgreSQL (`shopsphere` and `shopsphere_e2e_test`).

### Frontend Dead Code (`19` files)
- `frontend/src/components/home/HeroCarousel.tsx` (`0` refs; replaced by `HeroCampaign.tsx`)
- `frontend/src/lib/admin-panel.ts` (`0` refs)
- `17` unused shadcn/Radix UI primitives (`0` source/test/indirect imports each):
  `alert-dialog.tsx`, `aspect-ratio.tsx`, `avatar.tsx`, `breadcrumb.tsx`, `calendar.tsx`, `command.tsx`, `context-menu.tsx`, `hover-card.tsx`, `input-otp.tsx`, `menubar.tsx`, `navigation-menu.tsx`, `pagination.tsx`, `progress.tsx`, `resizable.tsx`, `scroll-area.tsx`, `slider.tsx`, `toggle-group.tsx` (all under `frontend/src/components/ui/`).

### Empty Obsolete Directories (`10` removed)
- `backend/app/docs`
- `backend/logs`
- `frontend/public/images/avatars`
- `frontend/public/images/banners/hero`
- `frontend/public/images/banners/promotions`
- `frontend/public/images/banners/seasonal`
- `frontend/public/images/banners`
- `frontend/public/images/branding`
- `frontend/public/images/brands`
- `frontend/public/images/products/appliances`

*(Preserved: `backend/uploads/`, `backend/private_uploads/`, and `frontend/public/images/placeholders/` because `product.jpg` resides inside it.)*

### Stale Root-Level Reports (`11` removed)
`AUDIT_REPORT.md`, `FINAL_DEPLOYMENT_REPORT.md`, `FINAL_MANUAL_QA.md`, `FINAL_RELEASE_AUDIT.md`, `FINAL_REVIEW.md`, `FORENSIC_AUDIT.md`, `FRONTEND_TEST_REPORT.md`, `IMAGE_ASSET_VERIFICATION.md`, `LINT_CLOSURE_REPORT.md`, `RELEASE_CANDIDATE_REPORT.md`, `TECHNICAL_CLEANUP_REPORT.md`.

### Superseded Interim Reports (`36` removed from `docs/reports/`)
All superseded phase reports (including all three Phase 20H.3 duplicates and interim 17–20J.2 reports) were removed after confirming the authoritative consolidated state lives in `SHOPSPHERE_MASTER_AUTH_COMMERCE_COMPLETION_REPORT.md`, `SHOPSPHERE_FINAL_PROJECT_AUDIT_AND_CLEANUP_BLUEPRINT.md`, and this report.

### Superseded Historical E2E Specs (`5` removed from `frontend/tests/e2e/`)
- `phase20h3-controlled-rollback.test.ts`
- `phase20j-full-verification.test.ts`
- `phase20j1-screenshots.test.ts`
- `visual-verification.test.ts`
- `visual-verification-full.test.ts`

*(All `14` active functional E2E specs + `helpers.ts` + `README.md` preserved and executed.)*

### Old / Duplicate Screenshot Evidence
- Removed `6` superseded screenshot folders (`commerce_workflows`: `11`, `final_acceptance`: `13`, `phase20i`: `25`, `phase20j`: `54`, `phase20j1`: `45`, `phase20j2`: `10`) and `63` loose PNGs in `docs/reports/screenshots/` (`221` files total).
- After running Playwright (which re-wrote `commerce_workflows/`, `phase20i/`, and `63` loose files), those regenerated historical artifacts were removed again so the repo stays clean.
- Preserved: `docs/reports/screenshots/master_completion/` (`25` files referenced by the master completion report) and `docs/screenshots/` (`11` curated screenshots linked from `README.md`).

---

## D. Duplicate Assets Removed

| Asset / Group | Hash Prefix (SHA-256) | Size / Count | Evidence | Action / Canonical Retained |
| :--- | :--- | :--- | :--- | :--- |
| `frontend/public/images/placeholders/product.png` | `61c6942ba313c788` | `1,389 B` (`1` file) | `0` refs in DB (`shopsphere`, `shopsphere_e2e_test`), frontend src, backend, tests | Deleted |
| `frontend/public/images/categories/placeholder.svg` | `94d44c5efa22933a` | `257 B` (`1` file) | Exact duplicate of `products/placeholder.svg`; `0` DB/src/backend/test refs | Deleted; retained `frontend/public/images/products/placeholder.svg` as canonical |
| `backend/uploads/*.png` (group 1) | `c5fa16f55a57c04f` | `19 B` (`54` files) | Truncated synthetic PNG test bytes; `0` DB/src refs across both DBs | Deleted (`backend/uploads/` dir preserved) |
| `backend/uploads/*.png` (group 2) | `884e3101227f9af2` | `78 B` (`21` files) | Tiny `16×16` synthetic test PNG; `0` DB/src refs across both DBs | Deleted (`backend/uploads/` dir preserved; note post-run `pytest`+E2E recreated `2` test PNGs, ignored by `.gitignore`) |
| `phase20j/` vs `phase20j1/` exact duplicates | `8` shared hashes (`1b14a05787b36137`, `c5301186f9dfbaba`, `88d4b09fb5591034`, `63ea718247f2127a`, `68675166db40b03a`, `3f3e56aeda2474f4`, `b478cc57256f7da3`, `6e2ca48ab9333853`) | `8` pairs | Exact byte-for-byte duplicate PNGs verified by SHA-256 | Pruned with old phase screenshot folders; curated showcase copies live in `docs/screenshots/` |

No private document names are listed.

---

## E. Required Assets Preserved

Verified against PostgreSQL (`shopsphere`: `45` distinct `products.image_url`, `129` distinct `product_images.url`; `shopsphere_e2e_test`: `4` distinct product URLs) and frontend source:
- **All `9` department category JPEGs** (`frontend/public/images/categories/*.jpg`, `1152×864`, 4:3, `468–662 KB`): `bags-and-accessories.jpg`, `beauty-and-personal-care.jpg`, `books-and-education.jpg`, `clothing-and-fashion.jpg`, `electronics-and-computers.jpg`, `footwear.jpg`, `grocery.jpg`, `home-and-kitchen.jpg`, `sports-and-fitness.jpg`.
- **All `131+` database-referenced product SVGs** under `frontend/public/images/products/` (including `-alt.svg` and `-detail.svg` gallery views referenced in `product_images.url`).
- **Canonical fallback placeholders:** `frontend/public/images/products/placeholder.svg` and `frontend/public/images/placeholders/product.jpg`.
- **Brand/crawler static assets:** `frontend/public/favicon.svg`, `frontend/public/manifest.json`, and existing public metadata.
- **Database/migration/lock files:** All `19` Alembic revisions, `backend/requirements.txt`, `frontend/package-lock.json`, Dockerfiles, Compose files, and `.env.example` templates.

---

## F. Code Cleanup & Defect Fixes

1. **Authentication Refresh Bug Fix (P1 Defect):**
   - Root cause: `refreshAccessToken()` (`frontend/src/lib/api/client.ts`) and `AuthContext.refresh()` (`frontend/src/lib/auth/AuthContext.tsx`) cleared persisted tokens / called `logout()` unconditionally on **any** error, including `AbortError` when `page.reload()` ran immediately after `ProfileCentreView` triggered `await refresh()`.
   - Fix: Exported `isAuthRejectionStatus(status)` (`401` or `403`). Both `refreshAccessToken()` and `AuthContext.refresh()` now clear credentials **only** on explicit `401`/`403` authentication rejections; `AbortError`, transient network failures, `5xx` responses, and component unmounts preserve valid tokens. Added `mountedRef` + `refreshInFlightRef` single-flight deduplication in `AuthContext.tsx`.
   - Unit tests added (`9` new tests across `client.test.ts` and `AuthContext.test.tsx`): abort preservation, network failure preservation, `500` preservation, genuine `401` rejection logout, single-flight concurrent deduplication.
   - E2E confirmation: `master-auth-completion.test.ts` (including profile phone save + reload persistence) **PASSED**.
2. **TypeScript Compatibility for TanStack Router `1.170.3`:**
   - Updated `ErrorComponent` parameter typing in `frontend/src/routes/__root.tsx` from `{ error: Error }` to `{ error: unknown }` to match `ErrorComponentProps`.
3. **Unused Dependencies Removed:**
   - Removed unused `redis>=6.4.0` from `backend/requirements.txt` (`0` runtime/config/test references; app uses in-memory rate limiting).
   - Removed unused direct frontend dependencies `date-fns` and `@testing-library/user-event` from `frontend/package.json`.
   - Kept `backend/app/services/ai_provider.py` intact (explicitly documented as mock/rule-based in `README.md`).
4. **ESLint Cleanup:**
   - Fixed all `36` original Prettier/ESLint errors across `banners.ts`, `tickets.ts`, `control-center.tickets.tsx`, `seller.dashboard.tsx`, `helpers.ts`, and `master-auth-completion.test.ts`.
   - Fixed all `7` `react-hooks/exhaustive-deps` warnings across `control-center.brands.tsx`, `control-center.seller-applications.tsx`, `control-center.sellers.tsx`, and `seller.dashboard.tsx` using `useMemo()`.
   - Deleting unused `ui/navigation-menu.tsx` eliminated `1` additional `react-refresh` warning.
   - Remaining: **`0` errors, `8` warnings** (all `react-refresh/only-export-components` in standard shadcn/Radix exports and `AuthContext.tsx`).

---

## G. Dependency Security

### Frontend (`npm audit`) — Before vs. After
| Severity | Before | After | Change |
| :--- | :---: | :---: | :---: |
| Critical | `8` | **`1`** | `-7` |
| High | `6` | **`4`** | `-2` |
| Moderate | `10` | **`2`** | `-8` |
| Low | `0` | `0` | `0` |
| **Total** | **`24`** | **`7`** | **`-17` (`-70.8%`)** |

**Safe upgrades applied (no `--force` used):**
- `vite`: `^8.0.16` → `^8.4.6`
- `@tanstack/react-start`: `^1.167.50` → `^1.170.3`
- `@tanstack/react-router`: `^1.168.25` → `^1.170.3`
- `@tanstack/router-plugin`: `^1.167.28` → `^1.170.3`
- `typescript-eslint`: `^8.56.1` → `^8.77.0`

**Remaining `7` advisories (honestly disclosed):**
1. **`zod` (direct, High, `<4.6.6` → `4.6.7`, `isSemVerMajor: true`)** — **DEFERRED.** Requires a breaking v3 → v4 migration affecting `@hookform/resolvers` and form validation schemas across the frontend.
2. **Transitive dev/build-time packages (`fixAvailable: true`):**
   - `cross-spawn` (Critical, via `eslint@9.39.5`)
   - `brace-expansion` (High, via `eslint@9.39.5` → `minimatch@3.1.5`)
   - `browserslist` (High, via `@tanstack/router-plugin` → `@babel/core`)
   - `js-yaml` (High, via `eslint@9.39.5` & `@tanstack/start-plugin-core` → `xmlbuilder2`)
   - `baseline-browser-mapping` (Moderate, via `browserslist`)
   - `semver` (Moderate, via `@babel/core` / `typescript-eslint`)

*Note:* None of the remaining 6 transitive packages run untrusted user input in the browser bundle. `npm audit fix` without `--force` stalled on Windows/OneDrive sync, so direct critical/high upgrades were applied cleanly via targeted `npm install` and verified against `tsc`, `eslint`, `vitest`, `vite build`, and all `36` Playwright tests.

### Backend (`pip check`)
- `No broken requirements found.` (`exit 0`).

---

## H. README Rewrite & Link Validation

Rewrote root [README.md](../../README.md) covering all 22 required sections:
1. Project identity & demo boundary
2. `10` curated, synthetic-data screenshots (`docs/screenshots/`)
3. Customer, Seller, and Admin key features
4. Exact technology stack versions (Python `3.14.5`, FastAPI `0.139.2`, SQLAlchemy `2.0.51`, Alembic `1.18.5`, Pydantic `2.13.4`, `psycopg` `3.3.4`, `PyJWT` `2.13.0`, `fpdf2` `2.9.0`, Node `24.13.1`, React `19.2.x`, Vite `8.4.x`)
5. Mermaid architecture diagram matching real runtime connectivity
6. Role & permission model
7. Clean post-cleanup repository structure
8. Prerequisites
9. Environment configuration (safe placeholders only)
10. Windows PowerShell + macOS/Linux local setup
11. Docker dev vs. production modes, volumes, and prod checklist
12. PostgreSQL-only database & migration head `b2c3d4e5f6a7`
13. Testing & quality commands
14. API documentation (`/docs`, `/redoc`, **`/api/openapi.json`**)
15. Honest file storage & media section (9 category JPEGs + SVG product illustrations)
16. Simulated payment, tax, logistics, and settlement disclosures
17. Honest mock/rule-based AI provider disclosure
18. Security highlights
19. Known limitations
20. Troubleshooting table
21. Verified documentation links
22. Project status & explicit no-`LICENSE` notice

Updated [docs/README.md](../README.md) to remove links to deleted interim reports. Verified **0 broken relative Markdown links/images** across `README.md`, `docs/README.md`, and `SHOPSPHERE_MASTER_AUTH_COMMERCE_COMPLETION_REPORT.md` (see post-report check).

---

## I. Project Organization

- **Root:** Clean (`README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `.gitignore`, `.env.example`, `docker-compose.yml`, `docker-compose.override.yml`, `backend/`, `frontend/`, `docs/`, `scripts/`). Zero stale report clutter.
- **`docs/screenshots/`:** `11` curated screenshots (`homepage.png` updated to the latest unified Account dropdown capture, `explore-categories.png`, `catalogue.png`, `product-detail.png`, `compare-products.png`, `customer-orders.png`, `order-confirmation.png`, `receipt-preview.png`, `seller-dashboard.png`, `admin-dashboard.png`, `mobile-homepage.png`).
- **`docs/reports/`:** Only `3` canonical reports (`SHOPSPHERE_MASTER_AUTH_COMMERCE_COMPLETION_REPORT.md`, `SHOPSPHERE_FINAL_PROJECT_AUDIT_AND_CLEANUP_BLUEPRINT.md`, `SHOPSPHERE_FINAL_CLEANUP_REPORT.md`) plus `screenshots/master_completion/` (`25` files referenced by the master completion report).

---

## J. Performance Observations

- **Production build (`vite build`):** Completed in **`2.08s`** (`2,795` client modules transformed).
- **Total client assets (`dist/client/assets`):** **`2,843.3 KB`** (includes all self-hosted Inter and Outfit `.woff`/`.woff2` subsets).
- **Largest chunks:**
  - `index-C5MV-haX.js`: `669.1 KB`
  - `ExecutiveDashboard-Bd1JsVWJ.js`: `397.8 KB` (lazy route containing Recharts)
  - `styles-BGjLzyre.css`: `156.9 KB`
  - `schemas-kUOYUUpP.js`: `63.8 KB`
  - `routes-3WaScmuP.js`: `43.0 KB`
- **Backend query hygiene:** `product_repo.py` already applies `joinedload`/`selectinload` eager loading for listing/detail/related queries and bounded default `limit=24` pagination.
- **Asset hygiene:** Removed `75` duplicate synthetic upload PNGs, `2` unreferenced/duplicate placeholder images, and `221` redundant historical screenshots.
- **No speculative optimization or new caching infrastructure introduced.** Note: `index-*.js` (`669.1 KB`) could be split further in a future maintenance pass if desired; `ExecutiveDashboard` is already route-split.

---

## K. Docker and PostgreSQL

- **Compose validation:**
  - Dev (`docker compose config --quiet`): **exit `0`**
  - Prod (`docker compose -f docker-compose.yml config --quiet`): **exit `0`**
- **Docker daemon:** Running (`29.10.2`).
- **Containers:** All `4` containers (`shopsphere-frontend`, `shopsphere-backend`, `shopsphere-migration`, `shopsphere-db`) were exited (`0`) from the prior session and left untouched (no `down -v`, no resets).
- **Persistent volumes intact:** `shopsphere_pgdata`, `shopsphere_uploads_data`, `shopsphere_private_uploads_data`.
- **Host PostgreSQL verified:**
  - `shopsphere`: Alembic head **`b2c3d4e5f6a7`**, `57` active products (`45` local SVG URLs), `129` `product_images` rows, `55` active categories.
  - `shopsphere_e2e_test`: Alembic head **`b2c3d4e5f6a7`**, `121` active products, `70` `product_images` rows.
- **Docker container runtime startup:** **NOT RE-RUN** during this cleanup pass (last verified healthy Dec 25, 2026; left stopped to avoid port conflicts with host verification).

---

## L. Final Full Test & Verification Results

| Check | Command | Result | Duration | Exit Code |
| :--- | :--- | :--- | :---: | :---: |
| **Backend `pytest`** | `.venv\Scripts\python.exe -m pytest -q` (`shopsphere_backend_test`) | **`386 passed, 0 failed, 0 skipped, 5 warnings`** | `225.25s` | `0` |
| **Backend `pip check`** | `.venv\Scripts\python.exe -m pip check` | `No broken requirements found.` | — | `0` |
| **Frontend Vitest** | `npx vitest run` | **`16/16` files, `119/119` tests passed** | `12.05s` | `0` |
| **TypeScript** | `npx tsc --noEmit` | **`0` errors** | — | `0` |
| **ESLint** | `npx eslint .` | **`0` errors, `8` warnings** (`react-refresh` only) | — | `0` |
| **Production Build** | `npm run build` | Client + SSR built cleanly (`2,843.3 KB` client assets) | `2.08s` | `0` |
| **Playwright E2E (14 suites)** | `npx playwright test --project=chromium --workers=1 --retries=0` (`shopsphere_e2e_test` on `:8010`, Vite on `:5173`) | **`36 passed, 0 failed, 0 skipped`** | `318.5s` | `0` |
| **Compose Config (Dev/Prod)** | `docker compose config --quiet` / `-f docker-compose.yml config --quiet` | Valid | — | `0` / `0` |
| **Fresh `npm audit`** | `npm audit --json` | `7` advisories (`1` crit, `4` high, `2` mod) | `28s` | `1` (expected with remaining advisories) |

*Notable Windows dev finding:* Vite `8.4.6` SSR dev mode must be launched from canonical uppercase `C:\Users\...` path on Windows — launching from lowercase `c:\Users\...` caused React to load twice (`Cannot read properties of null (reading 'useEffect')`). Using canonical `C:\` resolved it immediately (`HTTP 200`, `36/36` Playwright pass).

---

## M. Remaining Limitations

### Portfolio-Demo Limitations
- Payments, taxes (`TAX_RATE = 0.10`), courier tracking, and seller settlements are simulated.
- `backend/app/services/ai_provider.py` is rule-based/mock (no external Gemini calls).
- Seeded product catalog uses vector SVG illustrations (9 department cards use raster JPEGs).

### Commercial Deployment Blockers
- Requires real payment gateway, legal tax/GST engine, courier API, email/SMS provider, durable object storage, HTTPS termination, `HttpOnly` cookie sessions, distributed rate limiting (e.g., Redis), CI/CD, and externally injected `ENVIRONMENT=production` secrets (`>=32` chars).
- Resolve remaining `zod` v3 → v4 major upgrade and transitive dev/build npm advisories before public commercial use.
- No `LICENSE` file is currently committed.

### Unverified Checks
- Fresh live startup of the Docker Compose stack was **not** re-run in this pass (validated configs + preserved volumes + containers cleanly exited `0`).

---

## N. Final Manual Commit Readiness Checklist

Before staging, committing, or pushing manually:

- [ ] Inspect the working tree yourself (`git status` / `git diff`).
- [ ] **Verify `.gitignore` against already-tracked files:** Confirm `backend/.env`, `backend/private_uploads/`, `backend/uploads/`, and any private exports are **NOT** already tracked in Git history or index (`git ls-files backend/.env backend/private_uploads backend/uploads`).
- [ ] Confirm `backend/.env.example`, `frontend/.env.example`, `.env.example`, `frontend/package-lock.json`, `backend/requirements.txt`, `backend/alembic/versions/*`, all `9` category JPEGs, and all DB-referenced product SVGs are included.
- [ ] Spot-check the rewritten root `README.md` on GitHub preview and confirm all screenshots render cleanly.
- [ ] Consider adding a `LICENSE` file if publishing publicly.
- [ ] All automated tests passed (`386/386` backend, `119/119` Vitest, `0` TS errors, `0` ESLint errors, build clean, `36/36` Playwright E2E).
- [ ] Note deferred `npm audit` items (`zod` v3 → v4 + `6` transitive dev/build advisories) and Docker runtime status honestly if summarizing the release externally.

**No Git operations were performed. Ready for your manual review and commit.**
