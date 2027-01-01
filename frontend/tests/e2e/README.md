# ShopSphere Playwright E2E Test Configuration

These tests run against a locally running FastAPI backend and the Vite dev server using a dedicated PostgreSQL test database (`shopsphere_e2e_test`) — never main development or production data.

## Prerequisites

1. PostgreSQL running locally with the `shopsphere_e2e_test` database migrated (`alembic upgrade head`) and seeded.
2. FastAPI backend running on `http://localhost:8000` with `DATABASE_URL` pointing to `shopsphere_e2e_test`.

## Commands (from `frontend/`)

- `npx playwright test --project=chromium` — Run all Playwright E2E tests headlessly
- `npx playwright test --ui` — Run Playwright in interactive UI mode
- `npx playwright test --debug` — Run in debug mode (step through tests)

## Environment Safety

- Tests must never point at production URLs or credentials.
- Base URL is `http://localhost:5173` (Vite dev server).
- API base is `http://localhost:8000` (FastAPI backend).
- Test users are created via the public register API or dedicated test helpers.
