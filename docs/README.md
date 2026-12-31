# ShopSphere Documentation Index

Welcome to the ShopSphere documentation hub.

## Core Guides

- [Project Overview & Quick Start](../README.md) — GitHub landing page, features, architecture, Docker & local setup, security, and limitations.
- [Daily Product & Image Maintenance Guide](PRODUCT_CATALOG_MAINTENANCE_GUIDE.md) — Supported image directories, upload workflows, naming conventions, daily product entry template, and troubleshooting.
- [Real Product Photography Upload Guide](product-image-catalogue/PRODUCT_IMAGE_UPLOAD_GUIDE.md) — Complete 46-product upload checklist (138 required + 46 optional image slots), search phrases, and synchronization instructions.
- [Product Image Manifest (JSON)](product-image-catalogue/product-image-manifest.json) — Machine-readable manifest mapping all 46 public products to their exact folders, 3 required + 1 optional slots, and image-search phrases.
- [Contributor Guide](../CONTRIBUTING.md) — Coding standards, testing requirements, security/accessibility expectations, and PR checklist.
- [Agent Coding Conventions](../AGENTS.md) — Repository layout and backend/frontend conventions.
- [Backend Documentation](../backend/README.md) — FastAPI architecture, PostgreSQL, Alembic migrations, environment variables, and pytest suite.
- [Frontend Documentation](../frontend/README.md) — TanStack Start routes, API contracts, Tailwind v4, Vitest, and Vite build.
- [Frontend Routing Guide](../frontend/src/routes/README.md) — TanStack Router file-based routing conventions.
- [Playwright E2E Guide](../frontend/tests/e2e/README.md) — Browser E2E setup against `shopsphere_e2e_test`.

## Visual Evidence & Canonical Reports

- [Final Release Screenshots (12 Verified Shots)](reports/screenshots/final-release/) — Live Docker stack screenshots showcasing the 10 verified real-photo published products, 9 preserved departments, empty category handling, mobile/tablet views, Admin Control Center, and Seller Portal.
- [Historical Showcase Screenshots](screenshots/) — Earlier baseline storefront screenshots.
- [Final Cleanup Report](reports/SHOPSPHERE_FINAL_CLEANUP_REPORT.md) — Repository cleanup, privacy hardening, auth refresh fix, ESLint cleanup, npm security audit, and final verification results.
- [Master Auth & Commerce Completion Report](reports/SHOPSPHERE_MASTER_AUTH_COMMERCE_COMPLETION_REPORT.md) — Unified profile dropdown, customer-only registration, seller onboarding, private KYC storage, receipts/PDFs, and verification evidence (`reports/screenshots/master_completion/`).
- [Whole-Project Audit & Cleanup Blueprint](reports/SHOPSPHERE_FINAL_PROJECT_AUDIT_AND_CLEANUP_BLUEPRINT.md) — Pre-cleanup baseline inventory and findings.
