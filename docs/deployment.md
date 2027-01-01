# ShopSphere Containerization & Deployment Guide

This document outlines the container architecture, configuration, and execution workflows for ShopSphere.

---

## 1. Architectural Overview

The containerized stack consists of four core services orchestrated by Docker Compose:
- **`db` (PostgreSQL 16 Alpine):** Primary database running with persistent volume `pgdata`. Automatically provisions the development database (`shopsphere`) and the isolated pytest test database (`shopsphere_backend_test`) on initial startup via `scripts/init-test-db.sh`.
- **`migration` (Ephemeral Alembic Runner):** Container built from `backend/Dockerfile` that executes `alembic upgrade head` before backend startup and shuts down gracefully upon completion (`restart: "no"`).
- **`backend` (FastAPI + psycopg3):** Runs non-root (`appuser`), mounts persistent media volume `uploads_data` at `/app/uploads`, and waits for `db: service_healthy` and `migration: service_completed_successfully`.
- **`frontend` (TanStack Start SSR):** Runs non-root (`node`) on Node 22 Alpine, serving server-side rendered routes with `node server.mjs` on port `3000`.

---

## 2. Docker Compose File Structure

- **`docker-compose.yml`:** The base/production specification with non-root images, migration init-runner, and proper health dependencies.
- **`docker-compose.override.yml`:** Automatically merged for local development. Adds host bind mounts for backend hot-reload (`uvicorn --reload`) and runs Vite dev server (`npm run dev`) on port `5173` with anonymous volume protection for `node_modules`.

---

## 3. Getting Started with Docker

### Prerequisites
- Docker Engine / Docker Desktop (Windows / macOS / Linux) with Docker Compose v2.

### Step-by-Step Commands (PowerShell & Bash)

#### First-Time Build & Startup
```powershell
# Copy environment file if not already present
Copy-Item .env.example .env

# Build and start services in detached mode
docker-compose up --build -d
```

#### Viewing Logs
```powershell
# Follow all container logs
docker-compose logs -f

# Follow backend logs specifically
docker-compose logs -f backend
```

#### Checking Health Status
```powershell
docker-compose ps
```

#### Stopping Services Without Losing Data
```powershell
# Stops and removes containers while preserving database volume 'pgdata' and uploads 'uploads_data'
docker-compose down
```

> [!CAUTION]
> **Data Persistence Warning:** Never run `docker-compose down -v` unless you intentionally want to delete all local database records and uploaded media.

#### Rebuilding a Single Service
```powershell
docker-compose build backend
docker-compose up -d backend
```

---

## 4. Native Development (Without Docker)

The native non-Docker development workflow remains completely supported:
- **Backend:**
  ```powershell
  cd backend
  .\.venv\Scripts\Activate.ps1
  pip install -r requirements.txt
  uvicorn app.main:app --reload --port 8000
  ```
- **Frontend:**
  ```powershell
  cd frontend
  npm install
  npm run dev
  ```
- **Backend Tests:**
  ```powershell
  cd backend
  python -m pytest
  ```
