# BuildHub — Implementation Guide (Phase 1 Foundation)

Ин ҳуҷҷат тарзи роҳандозӣ, ичро ва санҷиши **Phase 1 (Foundation)**-ро тавзеҳ медиҳад. Меъморӣ → [ARCHITECTURE_INDEX.md](archi/ARCHITECTURE_INDEX.md); ҳисоботи иҷро → [implementation-reports/](implementation-reports/).

> **Ҳолат (навшуда):** Phase 1 **ва** Phase 2 анҷом ёфта, аудит ва validation шудаанд.
> **177 backend tests** сабз (ҳам SQLite, ҳам PostgreSQL-и Docker; coverage 86%),
> frontend: 14 тест + typecheck/lint/build тоза, `npm audit --omit=dev --audit-level=high` → exit 0,
> `pip-audit -r requirements/base.txt` → 0 осебпазирӣ. Docker: 9/9 healthy; smoke 3/3 PASS.
>
> Ҳисоботи ҳоким (authoritative):
> [PHASE_1_2_REQUIREMENTS_MATRIX.md](implementation-reports/PHASE_1_2_REQUIREMENTS_MATRIX.md) ·
> [PHASE_1_FINAL_ACCEPTANCE.md](implementation-reports/PHASE_1_FINAL_ACCEPTANCE.md) ·
> [PHASE_2_FINAL_ACCEPTANCE.md](implementation-reports/PHASE_2_FINAL_ACCEPTANCE.md) ·
> [PHASE_1_2_GAP_FIX_REPORT.md](implementation-reports/PHASE_1_2_GAP_FIX_REPORT.md) ·
> [PHASE_1_2_SECURITY_REVIEW.md](implementation-reports/PHASE_1_2_SECURITY_REVIEW.md) ·
> [PHASE_1_2_TEST_REPORT.md](implementation-reports/PHASE_1_2_TEST_REPORT.md) ·
> [PHASE_1_2_CI_REPORT.md](implementation-reports/PHASE_1_2_CI_REPORT.md) ·
> [PHASE_1_2_HANDOFF.md](implementation-reports/PHASE_1_2_HANDOFF.md)
>
> Рақамҳои кӯҳнаи поёнӣ (57 тест ва ғ.) ба ҳолати Phase 1 тааллуқ доранд.

## 1. Prerequisites

- **Docker Desktop** (тавсияшаванда — стеки пурра) ё:
- **Python 3.11**, **Node 20+**, **PostgreSQL 16**, **Redis 7**, (ихтиёрӣ **MinIO**) барои коркарди маҳаллӣ бе Docker.
- Windows: PowerShell 5.1+ (скриптҳо дар `infrastructure/scripts/dev.ps1`).

## 2. Роҳи тез — Docker (стеки пурра)

```bash
cp .env.example .env          # секретҳои воқеиро пур кунед (dev пешфарзҳо кор мекунанд)
docker compose up -d --build  # postgres, redis, minio, mailpit, backend, celery, beat, frontend, nginx
```

Хидматҳо (host ports configurable дар `.env`; ҳама `127.0.0.1`):
- API (мустақим): http://localhost:8001/api/v1/ · Swagger: http://localhost:8001/api/docs/
- Дашборд: http://localhost:3001 · Тавассути nginx (API+UI): http://localhost:8081
- MinIO console: http://localhost:9003 · Mailpit: http://localhost:8026
- Health: http://localhost:8001/api/v1/health/live/ · `/ready/`
- Smoke: `powershell -File infrastructure/scripts/smoke.ps1` ва `infrastructure/scripts/api-smoke.ps1`
- Production overlay: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`

Backend entrypoint худкор migrate + seed (permissions/roles) мекунад. Demo tenant + superuser:

```bash
docker compose exec backend python manage.py createsuperuser
docker compose exec backend python manage.py seed_foundation --demo   # demo tenant
```

## 3. Роҳи маҳаллӣ — Backend бе Docker (SQLite)

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\python -m pip install -r requirements/dev.txt
# bez DATABASE_URL -> SQLite (local settings)
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py seed_foundation --demo
.venv\Scripts\python manage.py runserver
```

Windows helper (ҳамон командаҳо):

```powershell
./infrastructure/scripts/dev.ps1 install
./infrastructure/scripts/dev.ps1 migrate
./infrastructure/scripts/dev.ps1 seed
./infrastructure/scripts/dev.ps1 runserver
```

Celery (dev, дар терминалҳои ҷудо):

```bash
.venv/Scripts/celery -A config worker -l info
.venv/Scripts/celery -A config beat -l info
```

## 4. Frontend

```bash
cd frontend
npm install
npm run dev        # dashboard дар http://localhost:3000
npm run build      # production build (dashboard)
npm run typecheck
npm run lint
npm run test       # vitest (i18n/error-mapping)
```

`NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:8000/api/v1`) ба backend ишора мекунад.

## 5. Санҷиш ва сифат (backend)

```bash
cd backend
.venv/Scripts/python -m pytest --cov=apps --cov-report=term-missing   # 57 tests
.venv/Scripts/ruff check .
.venv/Scripts/ruff format --check .
.venv/Scripts/mypy apps                     # advisory (ниг. test report)
.venv/Scripts/python manage.py makemigrations --check --dry-run --settings=config.settings.test
.venv/Scripts/python manage.py spectacular --file openapi.yaml --validate --settings=config.settings.local
```

## 6. Санҷиши tenant isolation (дастӣ)

```bash
# ду ширкат созед, бо корбари A ба branch-и B-и бо UUID дастрасӣ кӯшиш кунед -> 404
cd backend && .venv/Scripts/python -m pytest tests/test_tenant_isolation.py -v
```

## 7. Troubleshooting

| Мушкил | Ҳал |
|---|---|
| `no such table` дар тест | тестҳо SQLite-и in-memory доранд; `pytest` худаш месозад |
| `psycopg` хатои пайвастшавӣ (Docker) | `docker compose ps` — postgres `healthy`-ро интизор шавед |
| Frontend `Module not found @buildhub/*` | `npm install` дар `frontend/` (workspaces); `transpilePackages` дар next.config |
| OTP код дар dev | `OTP_EXPOSE_CODE=true` танҳо dev/test; ҳеҷ гоҳ prod |
| `TENANT_HEADER_TRUSTED` | танҳо dev/test `true`; production `false` (subdomain/JWT) |

## 8. Сохтор

```
backend/    Django modular monolith (apps/*, config/*, tests/*)
frontend/   Next.js monorepo (apps/dashboard + 3 shells, packages/*)
infrastructure/  docker/, nginx/, scripts/
implementation-reports/  Phase 1 review/implementation/security/test/handoff
```

Ниг. [backend/README.md](backend/README.md), [frontend/README.md](frontend/README.md), [infrastructure/README.md](infrastructure/README.md).
