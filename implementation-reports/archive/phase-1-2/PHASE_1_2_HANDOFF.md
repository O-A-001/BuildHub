# Phase 1 + 2 — Handoff

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

State of the codebase after the final audit, gap-fix and validation pass.

## Where things stand

| | |
|---|---|
| Branch | `feat/phase-2-property-inventory` |
| Base | `main` @ `391d809` (Next.js security fix) is an ancestor — merge is conflict-free |
| Safety tag | `audit/pre-phase12-final-validation` (state before this audit) |
| Phase 1 | **PASS** — `PHASE_1_FINAL_ACCEPTANCE.md` |
| Phase 2 | **PASS** — `PHASE_2_FINAL_ACCEPTANCE.md` |
| Backend tests | 177 passed (SQLite and PostgreSQL), coverage 86% |
| Frontend | 14 tests, typecheck/lint/build clean, prod audit exit 0 |
| Vulnerabilities | 0 known in runtime deps (both ecosystems), both gated in CI |
| Docker | 9/9 healthy; production publishes only nginx |

## Reports

| File | Contents |
|------|----------|
| `PHASE_1_2_REQUIREMENTS_MATRIX.md` | Every Phase-1 and Phase-2 requirement with status, evidence, gap and fix |
| `PHASE_1_FINAL_ACCEPTANCE.md` | Phase 1 verdict |
| `PHASE_2_FINAL_ACCEPTANCE.md` | Phase 2 verdict, subphase by subphase |
| `PHASE_1_2_GAP_FIX_REPORT.md` | All 53 audit findings: fixed (root cause → fix → test → commit) or accepted with reason |
| `PHASE_1_2_SECURITY_REVIEW.md` | Security posture, escalation paths closed, residual risks |
| `PHASE_1_2_TEST_REPORT.md` | Test inventory, coverage, query-bound guards, smoke results |
| `PHASE_1_2_CI_REPORT.md` | CI jobs, local reproduction of every step, Docker/runtime evidence |

Earlier reports (`PHASE_1_*`, `PHASE_2_PROPERTY_INVENTORY.md`, `DOCKER_*`) remain
as historical records; where they disagree with the files above, **these are
authoritative**.

## How to run everything

```powershell
# Dev stack
docker compose up -d
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py seed_foundation --demo
docker compose exec backend python manage.py seed_property_inventory --demo

# Backend gate
cd backend
.venv/Scripts/ruff check .
.venv/Scripts/ruff format --check .
.venv/Scripts/python manage.py makemigrations --check --dry-run --settings=config.settings.test
.venv/Scripts/python -m pytest -q
.venv/Scripts/python -m pip_audit -r requirements/base.txt

# PostgreSQL suite (authoritative)
docker compose -f docker-compose.test.yml up --build --abort-on-container-exit --exit-code-from backend-test

# Frontend gate
cd frontend
npm ci; npm run test; npm run typecheck; npm run lint; npm run build
npm audit --omit=dev --audit-level=high

# Smoke
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/smoke.ps1
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/api-smoke.ps1
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/phase2-smoke.ps1
```

## Carried into Phase 3

Ordered by priority. None of these block the Phase 1–2 acceptance.

1. **Cookie-based auth (security).** Move JWTs out of `localStorage` into
   HttpOnly/Secure/SameSite cookies. Breaking change across backend auth,
   API client, CORS and CSRF. Details and current mitigations in
   `PHASE_1_2_SECURITY_REVIEW.md`.
2. **Dedicated inventory UI routes.** `/units/[id]`, `/units/[id]/edit`,
   `/units/[id]/history`, `/projects/[id]/edit`,
   `/projects/[id]/buildings`. The APIs exist and are tested; only the pages are
   missing (today: inline editing on `/inventory`).
3. **Frontend component/E2E test harness.** No Playwright/RTL in the repo; UI is
   currently covered only by API-client unit tests plus the smoke scripts.
4. **List pagination controls.** Lists show the first page (units capped at
   200 with an explicit "N of M" notice); members/branches/audit show 25 with no
   pager.
5. **Audit log retention/rotation.** Append-only storage exists; retention is an
   operational task.
6. **Static file serving.** `/static/` is not served by nginx (only needed for
   the browsable API/admin, which are not exposed in production).

## Operational notes

- **Never** run `docker compose down -v` — it destroys the Postgres and MinIO
  volumes. This audit never used it; a pre-Phase-2 dump exists at
  `backups/phase-1-foundation.dump`.
- Production requires real `DJANGO_SECRET_KEY`, `JWT_SIGNING_KEY` and
  `TOTP_ENCRYPTION_KEY` (≥ 32 chars, no placeholder markers) — `production.py`
  refuses to boot otherwise, by design.
- `S3_PUBLIC_ENDPOINT_URL` must be the browser-reachable MinIO/S3 host; SigV4
  binds the signature to that host.
