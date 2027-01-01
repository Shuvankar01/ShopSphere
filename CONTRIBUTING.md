# Contributing to ShopSphere

Thank you for contributing to **ShopSphere**, a multi-vendor e-commerce marketplace built with FastAPI + PostgreSQL and TanStack Start + React 19 + TypeScript.

---

## 1. Local Development Setup

- **Backend (`backend/`):** Python 3.12+ (tested on 3.14.5), PostgreSQL 16+ (verified on 18.6), `pip install -r requirements.txt`, `alembic upgrade head`.
- **Frontend (`frontend/`):** Node.js 20+, `npm ci`, `npm run dev`.
- **Docker Compose:** `docker compose -f docker-compose.yml up -d --build` (uses PostgreSQL 16-alpine, Alembic migration container, FastAPI backend, and Node 22 SSR frontend).
- See [README.md](README.md), [backend/README.md](backend/README.md), and [frontend/README.md](frontend/README.md) for detailed commands.

---

## 2. Architecture & Coding Conventions

### Backend (`backend/`)
- **Layering:** `routers/` → `services/` → `repositories/` → `models/`, with Pydantic `schemas/`.
- **PostgreSQL Only:** Never introduce SQLite fallbacks in app code or tests.
- **Model Registration:** Register new SQLAlchemy models in `app/models/__init__.py`, `app/main.py`, and `alembic/env.py`.
- **Migrations:** Create migrations with `alembic revision --autogenerate -m "..."` and inspect generated CHECK constraints/defaults manually.
- **Formatting & Linting:** `ruff check .`, `black .`, `isort .` (line length 88). Fix all lint issues in files you modify.

### Frontend (`frontend/`)
- **File-Based Routing:** Routes live in `src/routes/`. Never edit `src/routeTree.gen.ts` by hand.
- **API Contracts:** Keep `src/lib/types.ts` and `src/lib/api/` synchronized with backend schemas. Monetary fields are serialized as strings by FastAPI and normalized in `src/lib/api/normalize.ts`.
- **Styling:** Tailwind CSS v4 CSS-first syntax in `src/styles.css`. Use `.vscode/settings.json` + Tailwind CSS IntelliSense for editor support.
- **Formatting & Linting:** `npm run lint`, `npx tsc --noEmit`.

---

## 3. Security, Accessibility & Media Rules

- **Checkout Integrity:** Never bypass `POST /api/orders/quote` (`quote_id` is mandatory for customer order creation). Never trust client-side prices, discounts, tax, or stock.
- **Secrets:** Never commit `.env` files, API keys, JWT secrets, or database credentials. Keep `.env.example` placeholder-only.
- **Accessibility:** Maintain semantic headings, `htmlFor`/`id` label associations, keyboard focus-visible rings, and `44x44` px touch targets.
- **Product Images:** Follow [docs/PRODUCT_CATALOG_MAINTENANCE_GUIDE.md](docs/PRODUCT_CATALOG_MAINTENANCE_GUIDE.md). Do not upload SVG/HTML or unrelated hotlinked imagery.

---

## 4. Test & Verification Requirements

Before submitting changes, run and verify:

```bash
# Backend (against shopsphere_backend_test)
cd backend
python -m pytest -v

# Frontend
cd frontend
npx vitest run
npx tsc --noEmit
npm run lint
npm run build
```

For end-to-end UI changes, run Playwright against the isolated `shopsphere_e2e_test` database:

```bash
cd frontend
npx playwright test --project=chromium
```

---

## 5. Pull Request & Issue Checklist

- [ ] Scope is focused; no unrelated rewrites or generated build artifacts committed.
- [ ] Backend pytest suite passes against PostgreSQL (`shopsphere_backend_test`).
- [ ] Frontend Vitest, `tsc --noEmit`, ESLint on modified files, and `npm run build` pass.
- [ ] No secrets, `.env` files, or `backend/uploads/` files are included.
- [ ] Bug reports include reproduction steps, expected vs. actual behavior, and environment details.
- [ ] Security issues should be reported privately to repository maintainers rather than posted publicly with exploit payloads.
