# Phase 1 + 2 — Ҳисоботи ниҳоии тестҳо

Ҳамаи рақамҳо аз иҷрои воқеии фармонҳо дар ҳамин ҷаласа гирифта шудаанд.

## Backend

### SQLite (гейти зуди маҳаллӣ)

```
$ cd backend && .venv/Scripts/python -m pytest -q
294 passed, 0 failed, 0 skipped
```

Афзоиш дар ҳамин ҷаласа: **177 → 294** (117 тести нав).

### PostgreSQL (ҳокимӣ)

```
$ docker compose -f docker-compose.test.yml up --build \
    --abort-on-container-exit --exit-code-from backend-test
```

Тасвири тестӣ пеш аз `pytest` гейти сифатро иҷро мекунад: `ruff check .`,
`ruff format --check .`, `makemigrations --check --dry-run`. Базаи додаҳо —
PostgreSQL 16-и зудгузар дар `tmpfs`; volume-и dev/prod ламс намешавад.

## Файлҳои нави тест дар ин ҷаласа

| Файл | Тест | Чиро мустаҳкам мекунад |
|------|------|------------------------|
| `test_locking_and_reversal.py` | 28 | `expected_version` ҳатмӣ (400), қимати нодуруст (400), version-и кӯҳна (409 `stale_version`), дархости кӯҳна ҳеҷ майдонро тағйир намедиҳад, version танҳо ЯК бор зиёд мешавад, archive/restore-и такрорӣ 409, `sold → available` манъ, `cancelled` терминалӣ, сабаби ҳатмӣ, иҷозати иловагӣ барои бекор кардани booking, reverse-sale (4), allowed-actions (4), қулфи нарх, тахфифи фоизӣ ва собит |
| `test_auth_cookies.py` | 8 | `refresh` дар бадан НЕСТ, cookie HttpOnly, CSRF-и double-submit (403 бе сарлавҳа ва бо сарлавҳаи нодуруст), 401 бе токен, logout cookie-ро тоза мекунад, reuse-detection |
| `test_unit_features.py` | 29 | Ҳар навъи қимат, навъи нодуруст рад мешавад, `choice` берун аз рӯйхат, такрори (unit, feature), upsert, изолятсияи tenant, гейти иҷозат, таърифи глобалӣ |
| `test_project_building_media.py` | ~20 | Боркунӣ + URL, cover сиблингҳоро паст мекунад, файли ноомода рад мешавад, гейти иҷозат, 404-и cross-tenant, ҳуҷҷати махфӣ |
| `test_throttling.py` | — | 429 `rate_limit_exceeded`; маҳдудият per-company аст |
| `test_audit_retention.py` | — | Бо нобаёнӣ хомӯш, dry-run, ҳодисаҳои ҳифзшуда нест намешаванд |
| `test_openapi_schema.py` | — | Схема бо payload-и ВОҚЕӢ муқоиса мешавад (маҳз ҳамин тест номувофиқатии `refresh`/`csrf_token`-ро ошкор кард) |

## Фарқияти рафтор, ки тестҳо мустаҳкам мекунанд

1. **`expected_version` ҳатмӣ шуд.** Ҳамаи тестҳо ва smoke-ҳои мавҷуда
   мутобиқ карда шуданд — ҳеҷ тест нест ва хомӯш карда нашуд.
2. **`stale_version` коди алоҳида гирифт** (пештар `conflict`-и умумӣ).
3. **`restore` ҳолати ПЕШИНАро бармегардонад**, на ҳамеша `draft` — тест ба
   рафтори нав мутобиқ шуд.
4. **Version аввал санҷида мешавад**, баъд матритсаи гузариш — тест ҳарду
   қабатро алоҳида месанҷад.

## Пӯшиши модулҳои асосӣ (аз иҷрои PostgreSQL)

| Модул | Пӯшиш |
|-------|-------|
| `apps/properties/models.py` | 97% |
| `apps/properties/tasks.py` | 94% |
| `apps/properties/serializers.py` | 91% |
| `apps/properties/import_units.py` | 90% |
| `apps/permissions/services/authz.py` | 88% |
| `apps/properties/views.py` | 88% |
| `apps/properties/bulk.py` | 86% |
| `apps/properties/services.py` | 83% |

## Маҳдудияти query (муҳофизат аз N+1)

| Endpoint | Маълумот | Query | Ҳадди иҷозат |
|----------|----------|-------|--------------|
| `buildings/{id}/chessboard/` | 120 объект | < 25 | 25 |
| `inventory/stats/` | 120 объект | < 25 | 25 |

## Frontend

```
npm run test        -> 47 сабз (api-client 21, i18n 26)
npm run typecheck   -> exit 0 (ҳар 4 app)
npm run lint        -> No ESLint warnings or errors
npm run build       -> муваффақ, 20 саҳифаи статикӣ
npm run test:components -> 59/59 сабз
npx playwright test     -> 14/14 сабз (маҳаллӣ ва дар CI)
```

Component: 59 тест дар 5 файл — Pagination, `useQueryState`, рӯйхати лоиҳаҳо
ва объектҳо (loading / error / empty), ActionsPanel (амалҳо аз
`allowed-actions` меоянд, на аз рӯйхати hardcode; сабаби ҳатмӣ submit-ро манъ
мекунад; 409 `stale_version` паёми маҳаллисозидашуда нишон медиҳад),
пинҳонкунӣ аз рӯи иҷозат.

E2E: 14 тест дар 8 файл — воридшавӣ, барқарорсозии сессия аз cookie баъди
навсозии саҳифа, хуруҷ ва бастани route-ҳо, рӯйхати лоиҳаҳо, сохтани лоиҳа,
рӯйхати объектҳо бо саҳифабандӣ, кушодани объект, тағйири нарх, тағйири
ҳолат, ихтилофи version ва иваз кардани забон.

Ду камбудии ВОҚЕӢ, ки маҳз E2E ошкор кард:

1. Throttle-и login (10/min) suite-ро мешикаст, зеро фикстура барои ҳар тест
   сессияи тоза месозад. `THROTTLE_LOGIN` барои dev/E2E ба `200/min` гузашт;
   дар production қимати бехатари `10/min` боқӣ мемонад.
2. Дар CI `E2E_BASE_URL` ба `127.0.0.1` ишора мекард, вале API ба `localhost`
   — origin-ҳои гуногун барои браузер, бинобар ин CORS ва cookie-и
   `SameSite=Lax` воридшавиро мешикастанд. Ислоҳ + муҳофизи регрессия дар
   `playwright.config.ts`.

## Smoke (stack-и зинда)

| Скрипт | Натиҷа |
|--------|--------|
| `smoke.ps1` | PASS |
| `api-smoke.ps1` | PASS |
| `phase2-smoke.ps1` | **PASS — 22 қадам** (аз ҷумла allowed-actions ва stale-version 409) |
| `production-smoke.ps1` | **PASS — 10 санҷиш** |
| `backup.ps1` + `restore-test.ps1` | **PASS** |
