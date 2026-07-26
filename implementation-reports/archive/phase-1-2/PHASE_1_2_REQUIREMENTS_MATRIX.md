# Phase 1 + 2 — Requirements Matrix (SUPERSEDED — audit snapshot)

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

> **This document is a historical snapshot of the audit pass, not the current
> state.** It is kept for the audit trail. The authoritative matrix is
> [`PHASE_1_2_FINAL_REQUIREMENTS_MATRIX_TJ.md`](../../PHASE_1_2_FINAL_REQUIREMENTS_MATRIX_TJ.md).
>
> Two rows below were resolved after this snapshot was written:
>
> - **1.18** — refresh tokens are no longer in `localStorage`. They now live in
>   an HttpOnly `bh_refresh` cookie with double-submit CSRF; the access token is
>   held in memory only. See `PHASE_1_2_SECURITY_FINAL_TJ.md`.
> - **2H.7** — the dedicated `/units/[id]/history`, `/units/[id]/pricing`,
>   media, document and bulk routes now exist (34 pages total). See
>   `PHASE_1_2_FRONTEND_FINAL_TJ.md`.

Status vocabulary: **PASS** (verified by file + test + command), **PARTIAL**,
**MISSING**, **BROKEN**, **DEFERRED**, **N/A**. Nothing is marked PASS on the
strength of an earlier report — every row was re-verified against the code and a
test run in this audit. Items that were PARTIAL/BROKEN at the start of the audit
are marked PASS only where the fix landed in this pass (fix commit shown).

Evidence commands (results in `PHASE_1_2_TEST_REPORT.md` / `PHASE_1_2_CI_REPORT.md`):
`pytest -q` → 177 passed · PostgreSQL suite → 177 passed, 86% · frontend chain →
green · smoke ×3 → PASS.

## Phase 1 — Foundation

| # | Requirement | Status | Evidence (implementation → test) | Gap found | Fix |
|---|-------------|--------|----------------------------------|-----------|-----|
| 1.1 | Modular Django project, app boundaries, service layer | PASS | `backend/apps/*/{models,services,views}.py`; `config/settings/{base,local,test,production}.py` → `manage.py check` clean | — | — |
| 1.2 | API versioning + unified error envelope | PASS | `apps/common/api/{errors,urls_v1}.py`, `apps/common/exceptions.py` → `test_errors.py`, every API test asserts `error.code` | — | — |
| 1.3 | Request ID, structured logging | PASS | `apps/common/middleware.py` → request_id present in every error body (smoke) | — | — |
| 1.4 | Pagination, filtering, OpenAPI | PASS | `apps/common/pagination.py`, drf-spectacular → `spectacular --validate` exit 0 | — | — |
| 1.5 | ASGI + Channels + Celery + Redis | PASS | `config/asgi.py`, `config/celery.py` → `test_tasks_and_ws.py`, live worker executed the import task | — | — |
| 1.6 | Tenant model + context + queryset scoping | PASS | `apps/common/{models,mixins,tenancy}.py` → `test_companies.py`, `test_units.py::test_unit_tenant_isolation` | — | — |
| 1.7 | Object-level isolation (404, not 403) | PASS | `TenantScopedViewSetMixin.get_queryset` → cross-tenant detail 404 in projects/properties/units/media/import tests | — | — |
| 1.8 | Foreign-key isolation on writes | **PASS** (was BROKEN) | `apps/common/serializers.py::TenantPrimaryKeyRelatedField` → `test_privilege_escalation.py` | `ImportJob.project` and `ConstructionStage.responsible_user` accepted cross-tenant ids | `2644be5` |
| 1.9 | Celery tenant context | PASS | `import_units_from_job` derives company from the job row → `test_import_hardening.py` | — | — |
| 1.10 | WebSocket tenant groups | **PASS** (was PARTIAL) | `apps/notifications/consumers.py` → `test_websocket_e2e.py::test_company_b_never_receives_company_a_events` | isolation was never tested through the real stack | `265098e` |
| 1.11 | Audit ownership + immutability | PASS | `apps/audit/*` → `test_audit.py`; Phase-2 histories append-only (`0be3da4`) | history rows were editable | `0be3da4` |
| 1.12 | Notification ownership | PASS | `apps/notifications/*` → `test_notifications.py`, import completion notification test | — | — |
| 1.13 | File/media tenant ownership | PASS | `apps/files/*` → `test_files.py`, `test_unit_media_documents.py` | — | — |
| 1.14 | Login / refresh / logout / revocation | PASS | `apps/authentication/*` → `test_auth.py`, api-smoke | — | — |
| 1.15 | Argon2, JWT expiry, rotation + blacklist | PASS | `config/settings/base.py` (`PASSWORD_HASHERS`, `SIMPLE_JWT`) → `test_authentication_*.py` | — | — |
| 1.16 | Brute-force / rate limiting | PASS | DRF throttle scopes on auth + invitation endpoints → `test_auth.py` throttle test | — | — |
| 1.17 | Inactive user / revoked membership rejected | PASS | `auth_backends.py`, consumer gate → `test_websocket_e2e.py::test_suspended_membership_is_rejected` | — | — |
| 1.18 | Refresh token storage risk assessed | **PARTIAL (accepted)** | `frontend/packages/auth/src/index.tsx` — tokens in `localStorage` | XSS-exfiltratable | Accepted with compensating controls + single-flight refresh (`04252bd`); documented in `PHASE_1_2_SECURITY_REVIEW.md`; cookie migration recommended for Phase 3 |
| 1.19 | Permission registry + role templates + seeding | PASS | `apps/permissions/constants.py`, `services/seeding.py` → `test_permissions.py`, seed idempotency verified live | — | — |
| 1.20 | Endpoint permission enforcement (every action) | **PASS** (was BROKEN) | `apps/common/permissions_drf.py` + `required_permissions` on every viewset → `test_authz_hardening.py::test_head_requires_get_permission` | `HEAD` returned `None` → RBAC skipped on method-keyed views | `f5ad1a1` |
| 1.21 | No privilege escalation through role assignment | **PASS** (was BROKEN) | `services/authz.py::can_assign_role` → `test_privilege_escalation.py` (6), `test_authz_unit.py` (11) | 3 independent paths to full owner, 2 reproduced at runtime | `f5ad1a1`, `2644be5` |
| 1.22 | Backend is authoritative (frontend guards not the only control) | PASS | every guarded page's endpoint returns 403 for a bare member → `test_authz_hardening.py`, `test_inventory_gaps.py::test_chessboard_requires_unit_view` | — | — |
| 1.23 | MinIO private bucket + presigned up/download | PASS | `apps/files/storage.py`, `minio-init` (`mc anonymous set none`) → `test_unit_media_documents.py::test_presigned_urls_use_public_endpoint` | — | — |
| 1.24 | MIME / size validation, unsafe filename | PASS | `apps/files/services.py`, object keys are UUIDs (never the filename) → `test_files.py` | — | — |
| 1.25 | Docker: multi-stage, non-root, healthchecks, networks, no fixed container_name | PASS | `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml` → `docker compose ps` 9/9 healthy | — | — |
| 1.26 | Production exposes only the edge | **PASS** (was BROKEN) | `docker-compose.prod.yml` → `docker compose … config` shows nginx only | `ports: []` was a no-op; 5 services were published | `378f63f` |
| 1.27 | PostgreSQL-backed test suite | PASS | `docker-compose.test.yml` → 177 passed, exit 0, 86% | — | — |
| 1.28 | Celery worker + beat + retry/idempotency | PASS | `config/celery.py`, `apps/*/tasks.py` → live task executed; `test_concurrency_hardening.py` pins import idempotency | double-confirm could duplicate | `0be3da4` |
| 1.29 | Frontend monorepo, packages, production build | PASS | `frontend/` workspaces → `npm run build` 13 routes, `tsc --noEmit` clean | — | — |
| 1.30 | No duplicated auth logic in frontend | PASS | single `@buildhub/auth` + `@buildhub/api-client` → `index.test.ts` | — | — |

## Phase 2 — Property Inventory

| # | Requirement | Status | Evidence (implementation → test) | Gap found | Fix |
|---|-------------|--------|----------------------------------|-----------|-----|
| 2A.1 | Project → Building → Block → Entrance → Floor hierarchy | PASS | `apps/projects/models.py`, `apps/properties/models.py` → `test_projects.py`, `test_properties.py` | — | — |
| 2A.2 | Migrations, constraints, indexes | PASS | `properties/migrations/0001…0005` → `makemigrations --check` clean; applied to a live DB | — | — |
| 2A.3 | Hierarchy consistency validation | PASS | `properties/services.py::validate_*` → `test_properties.py::test_entrance_block_must_match_building` | — | — |
| 2A.4 | Archive / restore | PASS | viewset actions → `test_projects.py::test_archive_and_restore`, `test_inventory_gaps.py::test_unit_restore_…` | restore end-state untested | `17b5523` |
| 2A.5 | Floor uniqueness incl. NULL entrance | **PASS** (was PARTIAL) | `services.assert_floor_number_unique` → `test_inventory_gaps.py` (both cases) | NULL-entrance case untested | `17b5523` |
| 2B.1 | Unit model, number uniqueness, Decimal money | PASS | `properties/models.py::Unit` → `test_units.py` | — | — |
| 2B.2 | Price/status frozen on the ordinary update | PASS | `UnitWriteSerializer` → `test_units.py::test_update_cannot_change_price_or_status` | — | — |
| 2B.3 | Money bounds on create | **PASS** (was BROKEN) | serializer `validate()` → `test_units.py` (3 new) | negative price / discount>100 accepted; `base_price=0` skipped `current_price` | `dc376cd` |
| 2B.4 | Filters, search, ordering, pagination | PASS | `UnitViewSet` → `test_units.py`, api-smoke | — | — |
| 2C.1 | Status transition matrix + service layer | PASS | `services.change_unit_status` → `test_unit_pricing_status.py` | — | — |
| 2C.2 | Concurrency: `select_for_update`, no lost update | **PASS** (was MISSING) | `services.py` (locked read + validate against DB state) → `test_concurrency_hardening.py` (2) | no locking; stale instance could bypass the matrix | `0be3da4` |
| 2C.3 | `expected_version` → 409 | PASS | `InventoryViewSetMixin.check_optimistic_version` → `test_units.py`, phase2-smoke step | — | — |
| 2C.4 | UnitStatusHistory / UnitPriceHistory immutable | **PASS** (was BROKEN) | `_AppendOnlyModel` → `test_concurrency_hardening.py::test_history_rows_are_append_only` | rows were editable | `0be3da4` |
| 2C.5 | `unit.update` ≠ `change_price` ≠ `change_status`, single **and** bulk | PASS | `UnitViewSet.required_permissions`, `bulk.py` → `test_units.py`, `test_unit_bulk.py::…requires_change_status_permission` | — | — |
| 2D.1 | Chessboard endpoint + filters + ordering | PASS | `analytics.building_chessboard` → `test_inventory_analytics.py` | — | — |
| 2D.2 | Chessboard access control | **PASS** (was MISSING) | → `test_inventory_gaps.py` (404 cross-tenant, 403 without `unit.view`) | endpoint had no access test | `17b5523` |
| 2D.3 | Inventory stats, Decimal-safe aggregates | PASS | `analytics.inventory_stats` → `test_inventory_analytics.py` | — | — |
| 2D.4 | No N+1 / bounded queries | **PASS** (was UNVERIFIED) | → `test_inventory_gaps.py`: chessboard and stats < 25 queries at 120 units | never measured | `17b5523` |
| 2D.5 | Frontend chessboard, status not colour-only | PASS | `app/(protected)/inventory/page.tsx` — each cell shows number + price text, `title` attribute, legend with labels | — | — |
| 2E.1 | Bulk create/update preview + commit, atomic | PASS | `bulk.py` → `test_unit_bulk.py`, phase2-smoke (preview + commit) | — | — |
| 2E.2 | Preview and commit agree | **PASS** (was BROKEN) | `_validate_change_values` runs in both modes → `test_unit_bulk.py` (garbage/negative) | preview said valid, commit 500'd | `dc376cd` |
| 2E.3 | Batch limit, duplicate detection, tenant isolation | PASS | `bulk.py` → `test_unit_bulk.py` incl. cross-tenant `unit_ids` match nothing | — | — |
| 2F.1 | ImportJob lifecycle, CSV + XLSX, header validation | PASS | `import_units.py` → `test_unit_import.py` | — | — |
| 2F.2 | Global unit types resolvable | **PASS** (was BROKEN) | `Q(company=…) \| Q(company__isnull=True)` → `test_import_hardening.py` | `company__in=[c, None]` can never match NULL | `7806964` |
| 2F.3 | Confirm idempotent / no duplicates | **PASS** (was BROKEN) | atomic claim in `tasks.py` → `test_concurrency_hardening.py` | double confirm could duplicate | `0be3da4` |
| 2F.4 | Per-row errors surfaced, no silent drops | **PASS** (was BROKEN) | `create_from_job` records confirm-time errors → `test_import_hardening.py` | rows silently dropped, job still COMPLETED | `7806964` |
| 2F.5 | Cancellation | PASS | 409 while IMPORTING → `test_import_hardening.py` | cancel raced the worker | `7806964` |
| 2F.6 | Celery execution + completion notification | PASS | `tasks.py` → `test_inventory_events.py`, live worker log | — | — |
| 2F.7 | Formula injection / no macro execution | PASS | `sanitize_cell`, `read_only+data_only` → `test_unit_import.py::test_formula_injection_sanitized` | — | — |
| 2G.1 | Unit media + documents, cover rule | PASS | `UnitMedia`/`UnitDocument` → `test_unit_media_documents.py` | — | — |
| 2G.2 | Confidential documents gated | PASS | queryset filter on `view_confidential` → same file (list/detail/download all 404) | — | — |
| 2G.3 | Private MinIO + browser-reachable signed URL | PASS | `S3_PUBLIC_ENDPOINT_URL` → `test_presigned_urls_use_public_endpoint` | — | — |
| 2H.1 | Projects list/create | PASS | `app/(protected)/projects/page.tsx` → build + manual | — | — |
| 2H.2 | Inventory: units table, status change, price change, chessboard | PASS | `app/(protected)/inventory/page.tsx` → build; API paths covered by backend tests | stale project data on switch; silent truncation | `04252bd` |
| 2H.3 | Import wizard: upload → preview → confirm → result | PASS | `app/(protected)/inventory/import/page.tsx` → polls to terminal state | confirm never showed completion | `04252bd` |
| 2H.4 | Permission-gated nav and actions | PASS | `(protected)/layout.tsx`, `hasPermission` guards → backend 403s are authoritative | — | — |
| 2H.5 | Localization tg/ru incl. error codes | PASS | `@buildhub/i18n` → `i18n.test.ts` | domain error codes had no keys (RU saw Tajik) | `04252bd` |
| 2H.6 | Loading / error / empty states | PASS | all three pages render loading, `error` block, and `—` empty rows | — | — |
| 2H.7 | Dedicated detail/edit/history **routes** | **PARTIAL (accepted)** | Functionality exists on `/inventory` (inline status/price edit) and via the API (`status-history`, `price-history`); there is no `/units/[id]/history` page | UI surface is thinner than the route list in the brief | Deferred to Phase 3 UI work — no backend capability is missing; documented in `PHASE_1_2_HANDOFF.md` |
| 2I.1 | Realtime inventory events | PASS | `events.broadcast_inventory` → `test_inventory_events.py` (5) | — | — |
| 2I.2 | WebSocket auth + tenant isolation | **PASS** (was MISSING) | → `test_websocket_e2e.py` (6) | never tested through the real middleware | `265098e` |
| 2J.1 | `seed_property_inventory --demo`, idempotent | PASS | management command → `test_seed_property_inventory.py`; run live twice | — | — |
| 2J.2 | Smoke scripts cover the Phase-2 workflows | **PASS** (was BROKEN) | `phase2-smoke.ps1` → 20/20 | confirm step was a false PASS (`created=0`) | `7531be2` |
| 2J.3 | OpenAPI generation + validation | PASS | `spectacular --validate` exit 0 | — | — |
| 2J.4 | Docs match reality | **PASS** (was PARTIAL) | this matrix + 5 refreshed reports | stale counts/claims | this pass |

## Global gates

| Gate | Status | Evidence |
|------|--------|----------|
| No unresolved high/critical production vulnerability | PASS | `pip-audit -r requirements/base.txt` → none; `npm audit --omit=dev --audit-level=high` → exit 0 |
| No test failure, none skipped/xfailed to go green | PASS | 177 passed, 0 failed, 0 skipped (SQLite and PostgreSQL) |
| No migration drift | PASS | `makemigrations --check` → No changes detected |
| No crash loop | PASS | 9/9 healthy, 51+ min uptime, restart recovery 22s |
| No tenant leak | PASS | isolation tests at API, service and WebSocket level |
| No secret committed | PASS | `git diff --cached` reviewed on every commit; `.env`, dumps, logs, media all gitignored |
| Working tree clean, commits pushed | PASS | see `PHASE_1_2_HANDOFF.md` |
