# AGENTS.md

Two independent projects, no workspace tooling, no CI:
- `backend/` — FastAPI + SQLAlchemy + Alembic + pytest (Python 3.14)
- `frontend/` — TanStack Start + React 19 + Vite + Tailwind v4 (TypeScript)

**Run every command from inside the project directory.** There is no root-level task runner.

## Backend

- **Source of truth for deps:** `backend/requirements.txt`. The `pyproject.toml` declares no dependencies. Install with `pip install -r requirements.txt` from `backend/`.
- **Python env:** `backend/.venv` (Python 3.14.5).
- **Dev server (from `backend/`):** `uvicorn app.main:app --reload --port 8000`.
- **Tests (from `backend/`):** `python -m pytest`. Tests run against **PostgreSQL** (`shopsphere_test` DB by default via `tests/conftest.py`; SQLite URLs are rejected). Requires the `shopsphere_test` database to exist. Run a single test: `python -m pytest tests/test_auth.py::test_register_user`. Override with `TEST_DATABASE_URL`. **Do not run pytest from repo root** — it fails with `ModuleNotFoundError: No module named 'app'` due to import resolution; always `cd backend` first.
- **Lint/format (from `backend/`):** `ruff check .`, `black .`, `isort .` (pyproject.toml, line length 88). Pre-commit: `pre-commit install` then `pre-commit run --all-files` (hooks in `.pre-commit-config.yaml` pin `language_version: python3.12` which may differ from the 3.14 venv). **Baseline has pre-existing issues** (~400 ruff errors, ~58 files black would reformat) — only fix files you modify.
- **Migrations (from `backend/`):** `alembic upgrade head`, `alembic revision --autogenerate -m "..."`. `alembic/env.py` reads `DATABASE_URL` from `.env` via pydantic-settings. **PostgreSQL only** — `DATABASE_URL` is required (no SQLite fallback); create the DB first (`CREATE DATABASE shopsphere`). Note: alembic autogenerate does not compare CHECK constraints or server defaults — verify manually if you add them.
- **Tables:** Created only by Alembic in real environments. `app/main.py` never calls `Base.metadata.create_all()` (tests call it against the PostgreSQL `shopsphere_test` DB, dropping tables before/after).
- **Seed data (from `backend/`):** `python scripts/seed.py` (admin: `admin@shopsphere.com` / `admin123`), `python scripts/create_admin.py`.

- **Seller application workflow:** Implemented and active. Customers submit via `POST /api/seller-applications` (frontend `/seller/apply`). Admins review via `GET /api/admin/seller-applications` and `POST /api/admin/seller-applications/{app_id}/review` (frontend `/control-center/seller-applications`). Approval sets `users.role = "seller"` and activates the account. Direct customer→seller promotion is blocked; the application flow is the only path to seller role.

### Backend conventions

- **Layering:** `routers/` → `services/` → `repositories/` → `models/`, with Pydantic `schemas/`.
- **Routing registration:** Routers are registered **manually** in `app/main.py` with `app.include_router(..., prefix=settings.API_V1_STR)`. Each router defines its own sub-prefix (e.g., `/auth`, `/cart`). API routes are under `/api/*` by default (`settings.API_V1_STR = "/api"`).
- **Model registration (critical):** When adding a new SQLAlchemy model, add it to `app/models/__init__.py` (import + `__all__`) and also mirror the explicit imports in `app/main.py` and `alembic/env.py`. Otherwise `Base.metadata` misses it (autogenerate/tests break).
- **Index gotcha:** Never declare both `index=True` on a column **and** an explicit `Index("ix_<table>_<col>", ...)` for the same column — `create_all()` will fail with "index already exists" and tests will error.

## Frontend

- **Package manager:** npm with `package-lock.json` present. Don't switch to yarn/pnpm.
- **Dev server (from `frontend/`):** `npm run dev` → http://localhost:5173.
- **Build/preview (from `frontend/`):** `npm run build`, `npm run build:dev`, `npm run preview`.
- **Lint/format (from `frontend/`):** `npm run lint` (ESLint + Prettier rules), `npm run format` (Prettier write). Baseline has pre-existing issues (~80 lint problems) — many fixed by `npm run lint -- --fix`. Only fix files you touch.
- **Type checking:** `npx tsc --noEmit` (no `typecheck` script in package.json; currently passes).
- **No test runner configured.**
- **API config:** `VITE_API_BASE_URL` env var (see `frontend/.env.example`); fallback is `http://localhost:8000` in `src/lib/api/client.ts`. Backend CORS allows `http://localhost:5173` and `http://localhost:3000`.
- **File-based routing:** Pages in `src/routes/`. Read `src/routes/README.md` before adding routes (`$id` dynamic segments; `__root.tsx` is the only layout). `src/routeTree.gen.ts` is auto-generated — **never edit by hand**.
- **Server-only code:** Don't import `server-only` (Next.js-ism) — ESLint bans it. Use `*.server.ts` files or `@tanstack/react-start/server-only` instead.
- **API contract:** Keep `src/lib/types.ts` and the endpoint table in `frontend/README.md` in sync with backend changes.

## Docs vs Reality (trust code)

- Root `README.md`: uvicorn entrypoint is correct (`app.main:app`).
- `frontend/README.md`: port is correct (5173); correct the "frontend only" claim (repo includes `backend/`).
- `backend/README.md`: describes PostgreSQL setup; now matches reality (PostgreSQL is required — SQLite support was removed).
