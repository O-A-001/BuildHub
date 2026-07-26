# Phase 2 — Property Inventory

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

Production-oriented, tenant-safe, tested implementation of the property hierarchy
**Company → Project → Building → Block → Entrance → Floor → Unit**, with pricing
and status lifecycles, chessboard/analytics, bulk operations, CSV/XLSX import,
media/documents, a dashboard UI, and realtime events.

Built on the Phase-1 foundation (tenant isolation, optimistic locking, append-only
audit, unified error envelope, RBAC) — nothing there was duplicated.

## Subphases (each its own commit)

| Sub | Scope | Key tests |
|-----|-------|-----------|
| 2A | `projects` + `properties` apps: Project, ConstructionStage, Building, Block, Entrance, Floor, UnitType; hierarchy validation; RBAC codes; shared `InventoryModel` / `InventoryViewSetMixin` | 12 |
| 2B | Unit model + CRUD; price/status frozen on ordinary update | 9 |
| 2C | Status-transition + pricing services; UnitStatusHistory, UnitPriceHistory | 9 |
| 2D | Building chessboard + inventory stats | 5 |
| 2E | Bulk create/update (preview + commit) | 10 |
| 2F | CSV/XLSX import (ImportJob) + Celery; formula-injection guard | 11 |
| 2G | Unit media + documents; MinIO public-endpoint signing fix | 9 |
| 2H | Dashboard frontend (projects, inventory, chessboard, import) | 6 FE |
| 2I | Realtime WebSocket inventory events + import notification | 5 |
| 2J | Seed command, OpenAPI, Postgres run, smoke, docs | 3 |

Backend: **130 tests**, green on SQLite and on **PostgreSQL** (Docker test stack,
83% coverage at the time of writing). Frontend: vitest suites green, `tsc --noEmit` and `next lint` clean.

> **Superseded numbers:** a later audit pass added fixes and tests. Current
> authoritative figures live in `PHASE_1_2_TEST_REPORT.md` (177 tests, 86%
> coverage) and `PHASE_1_2_REQUIREMENTS_MATRIX.md`.

## Data model

`InventoryModel` (abstract) = `TenantOwnedModel` + `VersionedModel` +
`created_by`/`updated_by` + `archived_at` (business archive, distinct from the
soft-delete `deleted_at`). Money is always `Decimal`; `current_price` is derived
via `services.effective_price(base, discount)` (ROUND_HALF_UP).

- **Project** (`projects_project`) — code unique per company, status/type enums,
  location, dates, areas, currency, `default_price_per_m2`.
- **Building / Block / Entrance** — codes unique within parent (partial unique on
  `deleted_at IS NULL`).
- **Floor** — number unique within `(building, entrance)`; authoritative check in
  the service layer (covers the null-entrance case; dual-DB safe) with a
  best-effort partial DB unique.
- **Unit** — number unique within building; status enum (draft/available/reserved/
  booked/sold/blocked/unavailable/archived); geometry + pricing fields; discount
  0–100 CHECK constraint.
- **UnitStatusHistory / UnitPriceHistory** — append-only, tenant-owned.
- **ImportJob** — upload/validate/confirm state + per-row results (JSON).
- **UnitMedia / UnitDocument** — reference an uploaded `files.FileObject`.

## Business rules

- **Status transitions** go through `services.change_unit_status`, enforcing an
  explicit matrix (no-ops and disallowed moves → `409 invalid_status_transition`).
  Archive/restore are separate flows, never `change_status` targets.
- **Pricing** goes through `services.change_unit_price`: non-negative prices
  (`422 invalid_price`), discount 0–100 (`422 discount_out_of_range`), recomputes
  `current_price`, writes a `UnitPriceHistory` row.
- **Permission separation** (enforced, tested): `unit.update` cannot change price
  or status — those require `unit.change_price` / `unit.change_status`. Bulk update
  honours the same rule: a status/price change in a bulk payload additionally
  requires the corresponding permission.
- Every mutation bumps `row_version`; `expected_version` in the payload gives
  optimistic locking (`409 conflict`). All queries are company-scoped;
  cross-tenant FK ids fail validation (`400`), cross-tenant lookups return `404`.

## API surface (`/api/v1`)

`projects/`, `buildings/` (+ `{id}/chessboard/`), `blocks/`, `entrances/`,
`floors/`, `unit-types/`, `units/` (+ `change-status/`, `change-price/`,
`status-history/`, `price-history/`, `bulk-create/`, `bulk-update/`, `archive/`,
`restore/`), `unit-imports/` (+ `confirm/`, `cancel/`), `unit-media/` &
`unit-documents/` (+ `download/`), `inventory/stats/`.

New RBAC codes seeded (project/building/block/entrance/floor/unit/unit_*_history/
unit_media/unit_document/unit_import/inventory_stats) and mapped into the system
role templates.

## Import (2F)

Upload parses CSV (stdlib) or XLSX (openpyxl), validates every row through
`UnitWriteSerializer` under the job's building/project, and stores per-row
results — `validated`, or `failed` on a bad header / oversized file. Confirm
enqueues `import_units_from_job` (Celery, `files` queue) which creates units
atomically and marks the job completed. **Security:** text cells beginning with
`= + - @` are prefixed with `'` to neutralize CSV/Excel formula injection; numeric
cells are parsed (a formula there simply fails validation). Row count is bounded
by `INVENTORY_BULK_LIMIT` (default 1000), upload by 5 MB.

## Media / documents + MinIO fix (2G)

Media/documents link a **ready** `FileObject`. Confidential documents are hidden
(list/retrieve/download → 404) from anyone without `unit_document.view_confidential`.

**MinIO public-endpoint fix:** presigned up/download URLs are now signed against
`AWS_S3_PUBLIC_ENDPOINT_URL` (env `S3_PUBLIC_ENDPOINT_URL`, defaults to the
internal endpoint) because SigV4 binds the `Host` — the browser must hit the same
host the URL was signed for. Server-side operations keep using the internal
endpoint.

## Realtime (2I)

`events.broadcast_inventory` pushes to the `company.{id}` channel group
(best-effort). `NotificationConsumer.inventory_event` forwards them. Emitted on
unit created / status-changed / price-changed / bulk-changed / import-completed.
Import completion also creates an in-app notification for the uploader.

## Frontend (2H)

Next.js dashboard: `/projects` (list + create), `/inventory` (project/building
pickers, stat cards, units table with inline status/price change, colour-coded
chessboard), `/inventory/import` (upload → validation preview → confirm). Typed
`@buildhub/api-client` methods and `@buildhub/types`, permission-gated nav,
tg/ru i18n.

## Validation (2J)

- `seed_property_inventory --demo` — idempotent demo project/buildings/units.
- OpenAPI schema generates for all new endpoints (only pre-existing auth APIViews
  emit the usual "unable to guess serializer" notices).
- **PostgreSQL**: `docker compose -f docker-compose.test.yml up --build
  --abort-on-container-exit --exit-code-from backend-test` → ruff, `ruff format
  --check`, `makemigrations --check`, and **130 passed** on Postgres *(at the
  time of writing; now 177 — see `PHASE_1_2_TEST_REPORT.md`)*.
- Live smoke: `infrastructure/scripts/phase2-smoke.ps1`.

## How to run

```bash
# backend quality gate (SQLite)
cd backend && ruff check . && ruff format --check . \
  && python manage.py makemigrations --check --dry-run --settings=config.settings.test \
  && pytest -q

# PostgreSQL-backed run
docker compose -f docker-compose.test.yml up --build --abort-on-container-exit --exit-code-from backend-test

# seed + smoke (dev stack running)
docker compose exec backend python manage.py seed_foundation --demo
docker compose exec backend python manage.py seed_property_inventory --demo
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/phase2-smoke.ps1

# frontend
cd frontend && npm test && npm run typecheck --workspace=@buildhub/dashboard
```
