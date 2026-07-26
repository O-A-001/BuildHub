# PHASE 1 — HANDOFF

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

> Ҳама чизе, ки барои роҳандозӣ, санҷиш ва идомаи кор лозим аст.

## 1. Система чӣ гуна оғоз мешавад

**Docker (стеки пурра):**
```bash
cp .env.example .env
docker compose up -d --build
# API :8000 · Dashboard :3000 · nginx :8080 · MinIO :9001 · Mailpit :8025
```
**Локалӣ (backend, SQLite):**
```bash
cd backend && python -m venv .venv
.venv/Scripts/python -m pip install -r requirements/dev.txt
.venv/Scripts/python manage.py migrate
.venv/Scripts/python manage.py runserver
```
**Frontend:** `cd frontend && npm install && npm run dev` (→ :3000).

## 2. Superuser чӣ гуна сохта мешавад
```bash
# Docker:
docker compose exec backend python manage.py createsuperuser
# Локалӣ:
cd backend && .venv/Scripts/python manage.py createsuperuser
```
Admin: `http://localhost:8000/admin/`.

## 3. Demo company чӣ гуна seed мешавад
```bash
python manage.py seed_foundation --demo
# -> company slug=demo, owner=owner@demo.buildhub.local / password=DemoOwner!2026
# (idempotent; permissions + 17 system roles ҳамеша seed мешаванд)
```

## 4. Login чӣ гуна санҷида мешавад
```bash
# 1) login
curl -s -X POST localhost:8000/api/v1/auth/login/ \
  -H 'Content-Type: application/json' \
  -d '{"identifier":"owner@demo.buildhub.local","password":"DemoOwner!2026"}'
# -> {access, refresh, user, companies:[...]}
# 2) select company (аз companies[0].id)
curl -s -X POST localhost:8000/api/v1/auth/select-company/ \
  -H "Authorization: Bearer <access>" -H 'Content-Type: application/json' \
  -d '{"company_id":"<company_id>"}'
# 3) me (access-и нав аз select-company)
curl -s localhost:8000/api/v1/auth/me/ -H "Authorization: Bearer <access2>"
```
Ё дар Dashboard: `http://localhost:3000/login`.

## 5. Tenant isolation чӣ гуна санҷида мешавад
```bash
cd backend && .venv/Scripts/python -m pytest tests/test_tenant_isolation.py -v
# ё дастӣ: бо access-и Company A, GET /api/v1/branches/<branch_id_of_company_B>/ -> 404
```

## 6. API docs куҷост
- Swagger: `http://localhost:8000/api/docs/`
- ReDoc: `http://localhost:8000/api/redoc/`
- Schema: `http://localhost:8000/api/schema/` (ё файли `backend/openapi.yaml`)

## 7. MinIO ва Mailpit
- MinIO console: `http://localhost:9001` (user/pass аз `.env`: `S3_ACCESS_KEY`/`S3_SECRET_KEY`).
- Mailpit (email dev): `http://localhost:8025` — даъватномаҳо/огоҳиномаҳо инҷо меоянд.
- Локалӣ бе Docker: email `console` backend; OTP бо `OTP_EXPOSE_CODE=true` (танҳо dev) дар response `debug_code`.

## 8. Test command-ҳо
```bash
# backend
cd backend
.venv/Scripts/python -m pytest --cov=apps --cov-report=term-missing
.venv/Scripts/ruff check . && .venv/Scripts/ruff format --check .
.venv/Scripts/python manage.py makemigrations --check --dry-run --settings=config.settings.test
.venv/Scripts/python manage.py spectacular --file openapi.yaml --validate --settings=config.settings.local
# frontend
cd frontend && npm run test && npm run typecheck && npm run lint && npm run build
```

## 9. Known limitations
- Docker stack акнун воқеан build/up/smoke шуд (ниг. [DOCKER_SMOKE_TEST_REPORT.md](DOCKER_SMOKE_TEST_REPORT.md)); host ports: backend **8001**, frontend **3001**, nginx **8081**, MinIO **9002/9003**, Mailpit **8026/1026** (configurable, 127.0.0.1).
- 1 build-time npm high (postcss дар Next 14) боқӣ — Next 16 breaking (deferred).
- mypy 38 advisory finding (stub-strictness) — non-blocking.
- Frontend: dashboard коркунанда; customer-portal/public-site/super-admin минималӣ; component tests Phase 2.
- DB RLS, virus scan, PDF, payment/CRM/unit модулҳо — Phase 2+.
- `TENANT_HEADER_TRUSTED=true` танҳо dev/test; production `false`.

## 10. Rollback / recovery notes
- Migrations forward-only; барои rollback-и dev: `manage.py migrate <app> <prev>` ё DB-ро аз нав созед (SQLite: `rm db.sqlite3 && migrate`).
- Ҳеҷ секрет дар repo нест (`.gitignore`); `.env` локалист.
- Backup/restore-и Postgres → [../10-infrastructure/backup-restore.md](../../../archi/10-infrastructure/backup-restore.md) (сиёсат; drill дар ops phase).

## 11. Commit plan (амалишуда дар `feat/phase-1-foundation`)
`chore: tooling` → `feat: config/settings` → `feat: common foundation` → `feat: custom user + auth` →
`feat: company/branch/subscription` → `feat: memberships/invitations` → `feat: rbac + scope` →
`feat: tenant middleware + isolation` → `feat: audit` → `feat: idempotency/errors/request-id` →
`feat: files/minio` → `feat: notifications/celery/channels` → `feat: frontend foundation` →
`chore: docker compose + scripts` → `test: isolation/security/api` → `ci: pipeline` → `docs: phase-1 reports`.

## 12. Қадами оянда
[PHASE_1_IMPLEMENTATION_REPORT.md](PHASE_1_IMPLEMENTATION_REPORT.md) §19 → Phase 2 Property inventory.
