# Phase 1 — Final Acceptance

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

**Verdict: PASS** (after the fixes listed below landed in this audit).

Verified on `feat/phase-2-property-inventory`; Phase 1 is fully contained in
this branch (`main` @ `391d809` is an ancestor).

## Requirements

30/30 Phase-1 requirements PASS, with one accepted risk. Per-requirement
evidence: `PHASE_1_2_REQUIREMENTS_MATRIX.md`.

| Area | Result |
|------|--------|
| Architecture, settings split, ASGI/Celery/Channels | PASS |
| Tenant isolation (queryset, object, FK, Celery, WebSocket) | PASS — 3 gaps fixed |
| Authentication (login, refresh, rotation, OTP/TOTP, sessions) | PASS |
| RBAC (registry, roles, enforcement on every action) | PASS — 3 escalation paths fixed |
| Audit (append-only, actor, company, request id, masking) | PASS |
| Notifications (persisted, realtime, tenant-owned) | PASS |
| Files / MinIO (private bucket, presign, ownership, validation) | PASS |
| Docker (multi-stage, non-root, healthchecks, networks) | PASS — prod exposure fixed |
| PostgreSQL / Redis / Celery / WebSocket runtime | PASS |
| Frontend foundation (monorepo, packages, prod build) | PASS |

## Gaps found and closed in this audit

1. `HEAD` bypassed RBAC on method-keyed APIViews — `f5ad1a1`
2. Custom role named `owner` granted full owner — `f5ad1a1`
3. `role.assign` allowed self-elevation to owner (runtime-proven) — `2644be5`
4. Invitation `intended_roles` bypassed authorization entirely (runtime-proven) — `2644be5`
5. `ConstructionStage.responsible_user` accepted any platform user — `2644be5`
6. Production booted with placeholder TOTP/JWT secrets — `dc376cd`
7. Production published MinIO/Mailpit/backend/dashboard on the host — `378f63f`
8. 12 runtime dependency CVEs, unblockable in CI — `3262c1d`
9. WebSocket auth + tenant isolation untested through the real stack — `265098e`

## Accepted risk

JWT access + refresh tokens live in `localStorage` (XSS-exfiltratable). Cookie
migration is a breaking cross-cutting change; compensating controls and the
Phase-3 recommendation are documented in `PHASE_1_2_SECURITY_REVIEW.md`.

## Evidence

```
pytest -q                                   177 passed
PostgreSQL suite (docker-compose.test.yml)  177 passed, exit 0, coverage 86%
ruff / ruff format / makemigrations --check clean
pip-audit -r requirements/base.txt          No known vulnerabilities found
frontend: test/typecheck/lint/build/audit   all green
docker compose ps                           9/9 healthy
smoke.ps1 / api-smoke.ps1                   PASS / PASS
```
