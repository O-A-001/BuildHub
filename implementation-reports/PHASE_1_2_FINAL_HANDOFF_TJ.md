# Phase 1 + 2 — Ҳисоботи ниҳоии супоридан (Handoff)

## Ҳолати умумӣ

| | |
|---|---|
| Шоха | `feat/phase-2-property-inventory` |
| Нуқтаи оғоз | `fd028d8` |
| Tag-и бехатарӣ | `audit/pre-phase12-final-validation` |
| Backend | **352 тест сабз**, coverage 87%, lint/format/migration/**mypy** тоза, OpenAPI 0 огоҳӣ |
| Frontend | 34 route, typecheck/lint/build тоза, 62 unit + 123 component + 28 E2E тест |
| Docker | dev 9/9 healthy; production 8/8 healthy |
| Амният | токен дар cookie-и HttpOnly, CSRF, CSP, 0 CVE |
| Backup | dump + restore drill — PASS |
| `main` HEAD | `8c9ce36afc50b3df2aad097d3c73cdb2d607493f` |
| CI-и `main` | run **`30199109063`** — **6/6 job success** |
| Tag | `phase-2-property-inventory-complete` → `8c9ce36` |
| Merge commit (таърихӣ) | `e3f03e7` |

## Чӣ анҷом ёфт

### Backend — пурра

| § | Мавзӯъ | Натиҷа |
|---|--------|--------|
| 3 | `expected_version` ҳатмӣ, санҷиш дар дохили қулф | 28 тест |
| 4 | Матритсаи пурраи ҳолатҳо + reverse-sale-и ҳифзшуда | `sold → available` танҳо тавассути amali алоҳида |
| 5 | Ягонагии ошёна дар САТҲИ БАЗА | 4 partial unique (ҳар чор комбинатсияи NULL) |
| 6 | ~30 майдони домении Unit + 12 CheckConstraint | migration `0006`, `0007` |
| 7 | UnitFeature (таъриф + қимат) | 29 тест |
| 8 | Таърихи васеъ ва тағйирнопазир | `source`, `metadata`, `version_before/after` |
| 9 | API-и allowed-actions | Frontend дигар ҳолатҳоро hardcode намекунад |
| 10 | Медиа/ҳуҷҷати Лоиҳа ва Бино | 4 модели нав |
| 15 | Throttling per-user ва per-company | 429 `rate_limit_exceeded` |
| 16 | Нигоҳдории audit | Бо нобаёнӣ ХОМӮШ, dry-run дорад |
| 17 | Cookie-и HttpOnly + CSRF | Токен дигар дар localStorage нест |
| 18 | OpenAPI | «unable to guess» = **0**, exit 0 |

### Амалиёт — пурра

| § | Мавзӯъ | Натиҷа |
|---|--------|--------|
| 19 | Healthcheck барои ҳама | dev 9/9 |
| 20 | Stack-и production ВОҚЕАН бархост | 8/8 healthy, smoke PASS |
| 21 | Backup + restore drill | Ҳамаи шумораҳо баробар |
| 22 | CI-и remote | `gh` насб шуд; run воқеан хонда мешавад |
| 23 | CI васеъ шуд | 6 job (2 job-и нав) |

### Frontend — пурра

34 route (аз 10), i18n дар се забон, саҳифабандӣ, auth-и cookie,
123 тести component ва 28 тести Playwright.

## Ҳолати гейтҳо

Ҳамаи гейтҳо сабзанд. Се банде, ки дар нусхаи қаблии ҳамин ҳисобот PARTIAL
буданд, ислоҳ ва бо иҷрои воқеӣ тасдиқ шуданд:

| Банд | Ҳолати ниҳоӣ | Чӣ ислоҳ шуд |
|------|--------------|--------------|
| Playwright E2E | **PASS** | 14/14. Камбудии воқеӣ, ки suite ошкор кард: throttle-и login (10/min) suite-ро мешикаст. `THROTTLE_LOGIN` барои dev/E2E ба `200/min` гузашт; дар production бетағйир (`10/min`). |
| Job-и `frontend-e2e` дар CI | **PASS** | `E2E_BASE_URL` ба `127.0.0.1` ишора мекард, вале API ба `localhost` — origin-ҳои гуногун барои браузер, бинобар ин CORS ва cookie-и `SameSite=Lax` воридшавиро мешикастанд. Ислоҳ + муҳофизи регрессия дар `playwright.config.ts`. |
| Job-и `production-smoke` дар CI | **PASS** | `cp .env.example .env` пеш аз оғози stack. |

Run-и тасдиқкунандаи расмӣ: **`30199109063`** дар `main`
(`headSha=8c9ce36`) — 6/6 job success. Таърихи расидан ба ин ҳолат дар
[`PHASE_1_2_FINAL_CI_REPORT_TJ.md`](./PHASE_1_2_FINAL_CI_REPORT_TJ.md).

## Фармонҳо

```powershell
# Stack-и development
docker compose up -d
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py seed_foundation --demo
docker compose exec backend python manage.py seed_property_inventory --demo

# Гейти backend
cd backend
.venv/Scripts/ruff check .
.venv/Scripts/ruff format --check .
.venv/Scripts/python manage.py makemigrations --check --dry-run --settings=config.settings.test
.venv/Scripts/python -m pytest -q
.venv/Scripts/python -m pip_audit -r requirements/base.txt

# Тестҳо дар PostgreSQL
docker compose -f docker-compose.test.yml up --build --abort-on-container-exit --exit-code-from backend-test

# Гейти frontend
cd frontend
npm ci; npm run test; npm run typecheck; npm run lint; npm run build
npm run test:components --workspace=@buildhub/dashboard
npx playwright test
npm audit --omit=dev --audit-level=high

# Smoke
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/smoke.ps1
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/api-smoke.ps1
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/phase2-smoke.ps1

# Production-и ҷудогона + smoke
docker compose -p buildhub-prodtest --env-file .env.prodtest `
  -f docker-compose.yml -f docker-compose.prod.yml -f docker-compose.prod.test.yml up -d
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/production-smoke.ps1

# Backup ва санҷиши барқарорсозӣ
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/backup.ps1
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/restore-test.ps1
```

## Нуктаҳои муҳими амалиётӣ

1. **`docker compose down -v` ҳеҷ гоҳ иҷро накунед** — он volume-и Postgres ва
   MinIO-ро нест мекунад. Дар тамоми ин кор он истифода нашуд.
2. Production секретҳои воқеӣ талаб мекунад (`DJANGO_SECRET_KEY`,
   `JWT_SIGNING_KEY`, `TOTP_ENCRYPTION_KEY` — ҳар яке ≥ 32 аломат, бе
   `dev-`/`change-me`/`insecure`). Ин қасдан аст.
3. `S3_PUBLIC_ENDPOINT_URL` бояд хости барои браузер дастрас бошад — SigV4
   имзоро ба ҳамон хост мебандад.
4. `THROTTLE_LOGIN` дар dev `200/min` аст (барои E2E). Дар production онро
   ба `10/min` баргардонед.
5. Файлҳои `.ps1` бо **UTF-8 BOM** нигоҳ дошта мешаванд — PowerShell 5.1
   вагарна матни кириллиро нодуруст мехонад.

## Барои Phase 3

1. Ҷадвали `backup.ps1` ва `restore-test.ps1`-ро автоматӣ кунед.
2. Индекси базаро зери филтрҳои нави `UnitFilter` дар ҳаҷми воқеии маълумот
   чен кунед — ҳоло индекси зиёдатӣ қасдан илова нашудааст.
