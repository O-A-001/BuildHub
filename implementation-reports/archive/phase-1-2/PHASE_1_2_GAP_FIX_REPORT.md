# Phase 1 + 2 — Gap Fix Report

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

Audit performed on branch `feat/phase-2-property-inventory` starting at commit
`6e3e633`. Nine parallel auditor agents read the actual code (not the reports)
across tenant isolation, auth/security, RBAC wiring, Phase-2 domain logic,
Docker/CI, frontend, test quality, docs, and code smells. **53 findings** were
returned; every confirmed one was fixed in this pass.

Safety tag before changes: `audit/pre-phase12-final-validation`.

## Fixed — security (highest severity first)

| # | Severity | Finding | Root cause | Fix | Test | Commit |
|---|----------|---------|-----------|-----|------|--------|
| 1 | HIGH | Self-elevation to owner via `role.assign` (proven at runtime: a `director` POSTed `memberships/<own id>/roles/ {"roles":["owner"]}` → 200, gained all permissions) | `can_assign_role` only checked the permission + company; nothing stopped granting a higher role, or granting to self | `can_assign_role` now requires an actual owner for the owner role, forbids granting permissions the actor lacks (subset rule), and forbids self-granting for non-owners. A grant that assigns nothing 403s instead of silently succeeding | `test_privilege_escalation.py::test_director_cannot_self_assign_owner`, `::test_director_cannot_grant_owner_to_another_member`, `test_authz_unit.py` (7 branch tests) | `2644be5` |
| 2 | HIGH | Escalation via invitation `intended_roles` (proven: a `branch_manager` with only `membership.invite` created an invitation with `roles:["owner"]`; accepting it produced an owner) | `accept_invitation` looped `intended_roles` straight into `assign_role` with no authz check at all | Invitation creation validates every pre-assigned role; `accept_invitation` re-validates against the inviter's current authority. New `can_invite_with_role` still allows the baseline `employee` role so the legitimate flow works | `test_privilege_escalation.py::test_inviter_cannot_preassign_owner_role` | `2644be5` |
| 3 | HIGH | Custom role with code `owner` granted full owner | authz short-circuited on role **code** without checking `is_system`; `RoleViewSet.create` accepted any code | Owner short-circuit (`has_permission`/`permission_codes`/`is_owner`/`active_owner_count`) requires a system role; reserved template codes rejected at creation (400 `reserved_system_code`) | `test_authz_hardening.py` (4 tests) | `f5ad1a1` |
| 4 | HIGH | `ImportJob` persisted a client-supplied cross-tenant `project` id (proven at runtime) | `project` was a bare `UUIDField`, never tenant-validated | Resolved via `for_company` and required to match the building's project (404 / `hierarchy_mismatch`) | `test_privilege_escalation.py::test_import_rejects_cross_tenant_project` | `2644be5` |
| 5 | HIGH | 12 CVEs in runtime dependencies, none able to fail CI | backend audit step ended in `\|\| echo ::warning` | Django 5.1.5→5.1.15, simplejwt 5.3.1→5.5.1, daphne 4.1.2→4.2.2; CI now runs `pip-audit -r requirements/base.txt` as a **blocking** step | `pip-audit` → "No known vulnerabilities found" | `3262c1d` |
| 6 | MEDIUM | `HEAD` bypassed RBAC on method-keyed APIViews | `get_required_permission` returned `None` for `HEAD`, and a `None` code means "allowed" | `HEAD` mapped to the `GET` permission | `test_authz_hardening.py::test_head_requires_get_permission` | `f5ad1a1` |
| 7 | MEDIUM | `ConstructionStage.responsible_user` accepted any user in the platform (cross-tenant assignment + user-existence oracle) | default `PrimaryKeyRelatedField` over `User.objects.all()` | Queryset restricted to active members of the request company | `test_privilege_escalation.py::test_construction_stage_rejects_foreign_responsible_user` | `2644be5` |
| 8 | MEDIUM | Production booted with the repo-committed `TOTP_ENCRYPTION_KEY` placeholder | only the SECRET_KEY dev default was checked | `production.py` rejects any placeholder-looking/short value for `DJANGO_SECRET_KEY`, `JWT_SIGNING_KEY`, `TOTP_ENCRYPTION_KEY` | Verified: blocks placeholder, boots with real secrets | `dc376cd` |
| 9 | MEDIUM | Production published MinIO/Mailpit/backend/dashboard on the host | `ports: []` is a **no-op** — Compose merges port lists | `ports: !reset []`; verified via `docker compose ... config`: 5 services published before, only nginx after | compose config diff | `378f63f` |

## Fixed — correctness / data integrity

| # | Severity | Finding | Fix | Test | Commit |
|---|----------|---------|-----|------|--------|
| 10 | MEDIUM | Concurrent status change race — no locking, validated against a stale in-memory instance | `change_unit_status`/`change_unit_price` `SELECT … FOR UPDATE` the row and validate against DB state | `test_concurrency_hardening.py` (2) | `0be3da4` |
| 11 | MEDIUM | Double import confirm could enqueue two tasks and duplicate units | Task claims the job atomically (lock + `VALIDATED`→`IMPORTING` in one transaction) | `test_concurrency_hardening.py::test_import_double_confirm_creates_no_duplicates` | `0be3da4` |
| 12 | MEDIUM | History rows were editable | `UnitStatusHistory`/`UnitPriceHistory` inherit an append-only base (UPDATE/instance DELETE raise) | `test_concurrency_hardening.py::test_history_rows_are_append_only` | `0be3da4` |
| 13 | MEDIUM | Import could **never** resolve global unit types | `company__in=[company, None]` drops NULL in SQL → replaced with `Q(company=…) \| Q(company__isnull=True)`, nulls-last ordering | `test_import_hardening.py::test_import_resolves_global_unit_type` | `7806964` |
| 14 | MEDIUM | Rows that became duplicates between validate and confirm were silently dropped | Recorded as per-row `confirm` errors; valid/error counts recomputed | `test_import_hardening.py::test_confirm_records_row_error_for_late_duplicate` | `7806964` |
| 15 | MEDIUM | `bulk_update` 500'd on garbage money (preview called it valid) | All values coerced/validated before any DB work: 400 for non-numeric, 422 for negative/over-range | `test_unit_bulk.py` (3 new) | `dc376cd` |
| 16 | MEDIUM | Unit create accepted negative prices / discount > 100; `base_price=0` skipped `current_price` | Same bounds as the change-price endpoint; `is not None` instead of truthiness | `test_units.py` (3 new) | `dc376cd` |
| 17 | MEDIUM | `cancel` on an IMPORTING job raced the worker | 409 while IMPORTING | `test_import_hardening.py::test_cancel_rejected_while_importing` | `7806964` |
| 18 | MEDIUM | `minio-init` exited 0 even when bucket creation failed | `set -e` + bounded 60s wait | Re-ran: bucket created, ACL private, exit 0 | `378f63f` |
| 19 | MEDIUM | Backend healthcheck would 301 under production SSL redirect → stack never healthy | `SECURE_REDIRECT_EXEMPT` for the health path | settings boot check | `dc376cd` |

## Fixed — frontend

| # | Finding | Fix | Test | Commit |
|---|---------|-----|------|--------|
| 20 | Three parallel 401s issued three refreshes; rotation+blacklist logged the user out | Single-flight refresh | `index.test.ts::single-flights concurrent refreshes` | `04252bd` |
| 21 | Non-JSON error body threw a raw `SyntaxError`, bypassing the error envelope | Wrapped in `ApiClientError` | `index.test.ts::wraps a non-JSON error body` | `04252bd` |
| 22 | Import confirm never showed completion (async task, no polling) | Polls to a terminal state | manual + smoke | `04252bd` |
| 23 | Changing project kept the previous building's units/chessboard/stats | Building selection reset | manual | `04252bd` |
| 24 | `page_size=500` silently clamped to 200 | Request 200 and show "N of M" when truncated | manual | `04252bd` |
| 25 | Locale persisted but never restored | Restored after hydration | manual | `04252bd` |
| 26 | 409/domain errors shown as raw Tajik text to RU users | tg/ru i18n keys for all domain codes | — | `04252bd` |

## Fixed — test gaps (audit found these untested)

| Area | Added | Commit |
|------|-------|--------|
| WebSocket | 6 e2e tests through the **real** JWT middleware: no/garbage token refused, member connects and receives own events, **company B never receives company A's broadcast**, non-member refused, suspended membership refused | `265098e` |
| Chessboard | cross-tenant 404, `unit.view` enforcement | `17b5523` |
| Floor uniqueness | NULL-entrance duplicate 409 + same number allowed per entrance | `17b5523` |
| Unit restore | end-state pinned (draft, `archived_at` cleared, active) | `17b5523` |
| N+1 | query-count guards: chessboard and stats over 120 units stay < 25 queries | `17b5523` |
| authz | 11 branch tests; coverage 51% → 88% | `1e0f0ba` |
| Smoke | Phase-2 script completed: confirm polled to `completed created=2` (was a false PASS at `created=0`), status/price history, stale-version 409, bulk preview+commit, stats after bulk — 20/20 steps | `7531be2` |

## Accepted / not changed (with reason)

| Finding | Decision |
|---------|----------|
| JWT access+refresh in `localStorage` (XSS-exfiltratable) | **Accepted risk, documented.** Moving to HttpOnly cookies is a breaking auth-architecture change across backend, frontend, CORS and CSRF, outside this audit's scope. Mitigations in place: short access TTL, refresh rotation + blacklist, strict CSP-less surface with no `dangerouslySetInnerHTML`, no third-party scripts. Tracked in `PHASE_1_2_SECURITY_REVIEW.md`. |
| `OPTIONS` (`metadata` action) not in `required_permissions` | Accepted: DRF's metadata response exposes no tenant data, only the schema of the endpoint the user already reached. |
| `unit.export` permission seeded with no endpoint | Accepted: the code is reserved for the Phase-3 export endpoint; it grants nothing today. |
| `/static/` not served by nginx | Accepted for the current deployment: DRF/admin static is only needed for the browsable API and admin, which are not exposed through nginx in production. |
| Chessboard cells ordered lexicographically when `position` is unset | Accepted: `position` is populated by seed/import/bulk paths; lexicographic order is a deterministic fallback, not a correctness bug. |

## Verification after all fixes

```
backend (SQLite)     177 passed, 0 failed
backend (PostgreSQL) see PHASE_1_2_TEST_REPORT.md — docker-compose.test.yml, exit 0
ruff / ruff format   clean
makemigrations       No changes detected
pip-audit (runtime)  No known vulnerabilities found
frontend             14 tests, tsc --noEmit clean, next lint clean, build 13 routes
npm audit (prod)     exit 0
docker               9/9 services healthy, restart+recovery 22s, data persisted
smoke                smoke.ps1 PASS, api-smoke.ps1 PASS, phase2-smoke.ps1 20/20 PASS
```
