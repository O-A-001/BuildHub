# Phase 1 + 2 — Test Report

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

All numbers below come from commands run against this working tree at the end of
the final audit. No figure is carried over from an earlier report.

## Backend

### SQLite (fast local gate)

```
$ cd backend && .venv/Scripts/python -m pytest -q
177 passed, 0 failed, 0 skipped
```

### PostgreSQL (authoritative)

```
$ docker compose -f docker-compose.test.yml up --build \
    --abort-on-container-exit --exit-code-from backend-test
...
177 passed
TOTAL   4583 stmts   530 miss   720 branch   154 partial   86%
compose exit code: 0
```

The test image runs the full quality gate before pytest: `ruff check .`,
`ruff format --check .`, `python manage.py makemigrations --check --dry-run`.
The DB is a throwaway Postgres 16 on tmpfs — dev/prod volumes are never touched.

### Coverage of the modules changed in this audit

| Module | Coverage |
|--------|----------|
| `apps/properties/models.py` | 97% |
| `apps/properties/tasks.py` | 94% |
| `apps/properties/serializers.py` | 91% |
| `apps/properties/import_units.py` | 90% |
| `apps/properties/views.py` | 88% |
| `apps/permissions/services/authz.py` | 88% (was 51%) |
| `apps/properties/bulk.py` | 86% |
| `apps/properties/services.py` | 83% |
| `apps/memberships/views.py` | 90% |
| **Project total** | **86%** |

## Test suites (backend)

| File | Tests | Pins |
|------|-------|------|
| `test_auth.py`, `test_authentication_*.py` | Phase 1 | login, refresh, logout, OTP/TOTP, sessions |
| `test_companies.py`, `test_memberships.py`, `test_permissions.py` | Phase 1 | tenancy, invitations, RBAC seeding |
| `test_audit.py`, `test_notifications.py`, `test_files.py` | Phase 1 | audit immutability, notifications, presigned upload |
| `test_tasks_and_ws.py` | Phase 1 | Celery maintenance tasks |
| **`test_websocket_e2e.py`** | **6** | real JWT middleware; anonymous/garbage token refused; non-member and suspended refused; **company B never receives company A's broadcast** |
| **`test_authz_unit.py`** | **11** | every `can_assign_role` / `can_invite_with_role` branch, scope helpers, last-owner protection |
| **`test_authz_hardening.py`** | **4** | fake `owner` role grants nothing; reserved codes 400; HEAD enforces GET permission |
| **`test_privilege_escalation.py`** | **6** | self-assign owner 403, grant-owner 403, owner flow still works, invite-owner 403 + employee 201, cross-tenant import project 404, foreign `responsible_user` 400 |
| **`test_concurrency_hardening.py`** | **4** | stale-instance transition rejected, price snapshot from DB state, double import confirm creates no duplicates, history tamper rejected |
| **`test_import_hardening.py`** | **3** | global + company-specific unit types, late-duplicate row error, cancel-while-importing 409 |
| **`test_inventory_gaps.py`** | **7** | chessboard 404/403, floor uniqueness with NULL entrance, restore end-state, **N+1 guards** |
| `test_projects.py`, `test_properties.py`, `test_units.py` | Phase 2A/2B | hierarchy, tenant isolation, optimistic locking, price bounds |
| `test_unit_pricing_status.py` | Phase 2C | transitions, histories, permission separation |
| `test_inventory_analytics.py` | Phase 2D | chessboard grouping, stats aggregates |
| `test_unit_bulk.py` | Phase 2E | preview/commit, limits, sub-permission enforcement, input validation |
| `test_unit_import.py` | Phase 2F | CSV/XLSX, formula injection, duplicates, permissions |
| `test_unit_media_documents.py` | Phase 2G | media/documents, confidential hiding, MinIO public endpoint |
| `test_inventory_events.py` | Phase 2I | broadcast on create/status/price/bulk/import |
| `test_seed_property_inventory.py` | Phase 2J | idempotent seed |

## Performance / query bounds

`test_inventory_gaps.py` asserts hard query-count ceilings so an N+1 regression
fails the build:

| Endpoint | Data | Queries | Ceiling |
|----------|------|---------|---------|
| `buildings/{id}/chessboard/` | 120 units | < 25 | 25 |
| `inventory/stats/` | 120 units | < 25 | 25 |

## Frontend

```
$ cd frontend
$ npm ci
$ npm run test        # 14 tests across @buildhub/api-client (8) and @buildhub/i18n (6)
$ npm run typecheck   # exit 0 (all four apps)
$ npm run lint        # ✔ No ESLint warnings or errors
$ npm run build       # ✓ 13 routes, Next.js 15.5.21
$ npm audit --omit=dev --audit-level=high   # exit 0
```

New frontend tests: single-flight token refresh (three parallel 401s issue
exactly one refresh) and non-JSON error bodies surfacing as `ApiClientError`.

## Smoke (live Docker stack)

| Script | Result |
|--------|--------|
| `infrastructure/scripts/smoke.ps1` | PASS — health, nginx→API, nginx→UI, MinIO, Mailpit |
| `infrastructure/scripts/api-smoke.ps1` | PASS — login, select-company, me, branches, notifications, audit |
| `infrastructure/scripts/phase2-smoke.ps1` | **PASS — 20/20** |

The Phase-2 script previously reported a false PASS on import confirm
(`created=0`, read before the worker ran). It now polls to a terminal state and
asserts `completed / created=2`, and additionally covers status & price history,
stale-version 409, bulk preview + commit, and stats after bulk.

## Known gaps

- Frontend has unit tests for the API client and i18n but **no component/E2E
  tests** (no Playwright/RTL harness in the repo). UI workflows are verified
  manually and through the API smoke scripts. Adding a component test harness is
  a Phase-3 task.
- `apps/memberships/services.py` sits at 71% — the uncovered paths are
  invitation expiry/revocation branches already covered indirectly at the API
  level.
