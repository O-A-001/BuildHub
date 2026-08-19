# BuildHub — рушди маҳаллӣ

Ин лоиҳа **local-first** аст: **CI-и дурдаст вуҷуд надорад** — ҳеҷ
`.github/workflows` ва ҳеҷ `.gitlab-ci.yml`; тамоми тест ва build дар ҳамин
компютер бо Docker иҷро мешаванд. Вале Git ва GitHub **истифода мешаванд**:
remote-и `origin` → `https://github.com/O-A-001/BuildHub.git`, таърих 323 commit.

## 1. Талабот

* Docker Desktop (Windows, WSL2 backend)
* Node.js 20+ (барои frontend-и берун аз Docker)
* Python 3.11 (муҳити виртуалӣ дар `backend/.venv` аллакай ҳаст)

## 2. Фармонҳои асосӣ

```powershell
# оғоз (Docker + миграция + санҷиши тандурустӣ)
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/start-local.ps1

# ҳолати хизматрасониҳо
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/status-local.ps1

# санҷиши тандурустии HTTP
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/health-local.ps1

# маълумоти намоишӣ (demo tenant)
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/seed-local.ps1

# қатъ кардан (volume-ҳо ЛАМС НАМЕШАВАНД)
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/stop-local.ps1
```

> **ҲЕҶ ГОҲ** `docker compose down -v` иҷро накунед — он базаи додаҳо ва
> файлҳои MinIO-ро нест мекунад.

## 3. Корҳои ҳаррӯза дар Docker

```powershell
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py createsuperuser
docker compose exec backend python manage.py shell
docker compose logs -f backend
docker compose restart backend
```

Пас аз тағйири коди backend контейнерро аз нав созед:

```powershell
docker compose build backend; docker compose up -d backend
```

## 4. Frontend

Dashboard дар Docker кор мекунад, вале барои рушди зуд hot-reload беҳтар аст:

```powershell
cd frontend
npm install            # як бор
npm run dev            # dashboard дар http://localhost:3000
npm run build          # билди истеҳсолӣ
npm run typecheck      # ҳамаи workspace-ҳо
npm run lint
```

## 5. Тестҳо — сабук будан ҳадаф аст

### Ҳаррӯза (тезу мақсаднок)

```powershell
# backend — танҳо домени тағйирёфта
cd backend
.venv\Scripts\python -m pytest tests/test_warehouse_stock.py -q
.venv\Scripts\python -m pytest tests/ -k "supplier" -q

# frontend — танҳо компоненти тағйирёфта
cd frontend
npx vitest run --root apps/dashboard app/features/warehouse
npx tsc --noEmit -p apps/dashboard

# E2E-и сабук (танҳо login/logout/навигатсия — 4 тест)
npx playwright test
```

### QA-и дастӣ (пеш аз релиз, вазнин)

```powershell
# backend-и пурра
cd backend
.venv\Scripts\python -m pytest -q

# PostgreSQL-и воқеӣ
docker compose -f docker-compose.test.yml run --rm backend-test python -m pytest -q

# performance/stress (пешфарз НАМЕДАВАД)
.venv\Scripts\python -m pytest tests/manual -q

# регрессияи пурраи E2E (287 тест — пешфарз НАМЕДАВАД)
cd frontend
$env:E2E_MANUAL=1; npx playwright test e2e/manual
$env:E2E_MANUAL=1; npx playwright test e2e/manual/warehouse   # як домен
Remove-Item Env:E2E_MANUAL

# smoke-и acceptance-и фазаҳо (вазнин, дастӣ)
powershell -File infrastructure/scripts/manual/phase6-smoke.ps1 -BaseUrl http://localhost:8081
```

## 6. Нусхабардорӣ ва барқарорсозӣ

```powershell
powershell -File infrastructure/scripts/backup.ps1        # дамп ба backups/
powershell -File infrastructure/scripts/restore-test.ps1  # санҷиши барқарорсозӣ
```

## 7. Файлҳое, ки худкор сохта мешаванд

Инҳо коди сарчашма НЕСТАНД ва бехатар нест кардан мумкин аст (аз нав сохта
мешаванд). Ин рӯйхат аз `.gitignore`-и кӯҳна кӯчонида шуд:

```
backend/.venv/           муҳити виртуалӣ
backend/staticfiles/     collectstatic
backend/media/           файлҳои маҳаллӣ
.coverage, htmlcov/      coverage
.pytest_cache/, .mypy_cache/, .ruff_cache/, __pycache__/
frontend/node_modules/   вобастагиҳо (npm install)
frontend/apps/*/.next/   билди Next.js
frontend/e2e/.artifacts/, playwright-report/, test-results/
*.log, *.tmp, *.bak
```

**Ламс нашаванд:** `.env` (сирри маҳаллӣ), `backups/*.dump`, volume-ҳои Docker.

## 8. Портҳо

Ниг. [PROJECT_OVERVIEW_TJ.md](./PROJECT_OVERVIEW_TJ.md) § «URL-ҳои маҳаллӣ».
Портҳоро дар `.env` тағйир додан мумкин (`BUILDHUB_*_PORT`).
