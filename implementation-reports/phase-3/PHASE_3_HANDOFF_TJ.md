# Phase 3 — Ҳисоботи супурд (Handoff)

## Ҳолати умумӣ

| | |
|---|---|
| Шоха | `feat/phase-3-frontend-integration` (аз `feat/phase-3-sales-crm`, ки дар `632efaa` CI 6/6 дошт) |
| Commit-ҳо то ҳол | `d9cf3ba` (foundation) → `c4e6500` (realtime) → `48fe8a3` (display names) → `148f03c` (OpenAPI 0) → `7cfe73d` (frontend-и пурраи CRM); commit-и ниҳоии E2E дар навбат |
| Backend | **1698 тест сабз**; mypy тоза (245 файл); ruff тоза; makemigrations тоза; OpenAPI 0 огоҳӣ / 0 хато |
| PostgreSQL | suite сабз дар CI (`632efaa`) |
| Frontend | 36 route-и CRM (build: 71 route умумӣ); 1147 тести component (65 файл); 95 тести пакет; typecheck 0; lint 0/0 |
| i18n | 2029 калид × tg/ru/en, parity мустақилона тасдиқшуда |
| E2E | 58/58 сенарияи CRM бар stack-и ЗИНДА — ду иҷрои пайдарпай |
| CI | 6 job; ба `frontend-e2e` қадами `seed_sales_crm --demo` илова шуд |
| Run-и ниҳоии CI | (пас аз тасдиқи CI ворид мешавад: ID-и run) |
| Throttled/smoke | (пас аз тасдиқи CI ворид мешавад: натиҷаи throttled/smoke) |

## Чӣ тайёр аст

### Backend — доменҳои CRM

| Домен | Мазмун |
|-------|--------|
| Contacts | нормализатсия, duplicate → 409, merge бо кӯчонидани пайвандҳо |
| Leads | матритсаи гузариш дар service, таърих, conversion-и идемпотент, `assign_lead` |
| Opportunities | stage-ҳо, талаботи ҳар stage дар server, `mark_won` бо reason + `external_reference` |
| Unit interests + matching | детерминистӣ, вазнҳо 30/20/15/10/10/15, ҳадди 0.8, шарҳдодашаванда |
| Activities · Notes · Showings · Timeline | timeline-и ягона; ёддиҳонии намоишҳо |
| Reservations | инварианти DB-и «як банди фаъол ба ҳар объект» (`uq_reservation_active_unit`), expiry-и идемпотент |
| Dictionaries + meta | 4 луғат + `SalesTeam`, endpoint-и meta |
| Analytics | funnel аз таърих, 8 endpoint, 21 тести performance (баробарии query) |
| Attachments | presigned MinIO болои pipeline-и мавҷуда |
| Imports / Exports | CSV/XLSX, 4 стратегияи дубликат, checkpoint-и retry; 6 навъи содирот, ҳимояи formula injection |
| Seed | `seed_sales_crm --demo`: 50 контакт, 60 lead, 35 deal, 15 банд, 80 interest, 25 намоиш, 50 фаъолият |
| Celery | 10 сабти beat, ҳамааш бо тести runtime; муҳофизи registry (`test_celery_task_registry.py`) |
| RBAC | 147 иҷозати умумӣ, аз он 71 иҷозати CRM/reservations; бе escalation |

### Frontend

36 route-и CRM дар `app/(protected)/crm/**`: contacts, leads, opportunities,
pipeline, activities, showings, reservations, calendar, matching
(unit-interests), analytics, dashboard, import, exports, settings.
Ҳеҷ mock, ҳеҷ fetch-и мустақим, ҳеҷ enum-и хом, ҳеҷ матни сахткодшуда.

### E2E ва smoke

15 файли spec дар `frontend/e2e/crm/` (58 сенария) + ёридиҳандаҳо дар
`frontend/e2e/support/crm.ts`. Smoke-и фаза:
`infrastructure/scripts/phase3-smoke.ps1` (UTF-8 BOM).

## Камбудиҳои воқеии ёфта ва басташуда (бо муҳофизи регрессия)

| # | Камбудӣ | Ислоҳ |
|---|---------|-------|
| 1 | `tasks_imports`/`tasks_exports` берун аз autodiscovery — worker `KeyError` медод, job абадӣ processing | autodiscovery ислоҳ; `test_celery_task_registry.py` ҳар task-ро месанҷад |
| 2 | Ду татбиқи номи корбар — корбари беном сатри холӣ медод | `user_display_name` ба `apps/common/serializers.py`; mutation test 4/4 |
| 3 | `LeadForm`: `useState` танҳо як бор мехонад — корбар UUID-и хом медид | ислоҳ + тест |
| 4 | Хронология: `keepPreviousData` сатрҳои саҳифаи 1-ро ду бор илова мекард | ислоҳ + тест |
| 5 | Саҳифаи deal: select-и такрории марҳила — deal ба марҳилаи ғайр аз пахшкардашуда мерафт | select ҳазф, ҳадаф қулфшуда |
| 6 | Spec-и showings соати UTC-ро маҳаллӣ мегузошт (5 соат фарқ дар Asia/Dushanbe) — тест тасодуфан сабз буд | ислоҳи timezone дар spec |
| 7 | CI `seed_sales_crm`-ро намедавонд — 15 spec-и CRM хомӯшона мегузаштанд | қадами seed дар `ci.yml` (сатри 118) |
| 8 | `aria-selected` дар `role=button`; нишони «ҳатмӣ» дар label («Ном *Ҳатмист» хонда мешуд) | ислоҳи accessibility |
| 9 | Serializer-ҳои рӯйхат UUID-и хом медоданд | 7 serializer майдонҳои намоишӣ гирифтанд — сифр query-и иловагӣ; mutation test 10/10 |

## Чӣ тавр иҷро ва санҷида мешавад

```powershell
# Stack-и development + seed
docker compose up -d
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py seed_foundation --demo
docker compose exec backend python manage.py seed_property_inventory --demo
docker compose exec backend python manage.py seed_sales_crm --demo

# Гейти backend
cd backend
.venv/Scripts/ruff check .
.venv/Scripts/ruff format --check .
.venv/Scripts/python -m mypy apps
.venv/Scripts/python manage.py makemigrations --check --dry-run --settings=config.settings.test
.venv/Scripts/python -m pytest -q
.venv/Scripts/python manage.py spectacular --validate --file /dev/null

# Тестҳо дар PostgreSQL
docker compose -f docker-compose.test.yml up --build --abort-on-container-exit --exit-code-from backend-test

# Гейти frontend
cd frontend
npm ci; npm run test; npm run typecheck; npm run lint; npm run build
npm run test:components
npm run test:e2e          # stack-и зинда + seed лозим аст

# Smoke-и Phase 3
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/phase3-smoke.ps1
```

`phase3-smoke.ps1` худаш ҳар се seed-ро месанҷад ва ҳангоми набудани
маълумоти demo бо паёми дақиқ меафтад — false PASS намедиҳад.

## Маҳдудиятҳои маълум

1. **Шартнома ва пардохт вуҷуд надоранд** — қасдан. `mark_won` маҳз барои
   ҳамин reason ва `external_reference`-и беруна талаб мекунад. Рӯйхати
   пурраи бандҳои берун аз доира дар
   [`PHASE_3_REQUIREMENTS_MATRIX_TJ.md`](./PHASE_3_REQUIREMENTS_MATRIX_TJ.md).
2. **Intake-и оммавӣ нест** — lead танҳо дастӣ ё тавассути import ворид
   мешавад; app-и `public-website` сохта нашудааст.
3. **Auto-assignment нест** — таъинот дастист (`assign_lead`); round-robin
   ва load-based ба оянда монда шудаанд.
4. Ҳамаи нуктаҳои амалиётии Phase 1–2 эътибор доранд: `down -v` ҳеҷ гоҳ,
   секретҳои воқеии production, `S3_PUBLIC_ENDPOINT_URL`-и барои браузер
   дастрас, `THROTTLE_LOGIN` дар dev `200/min` (дар production `10/min`),
   файлҳои `.ps1` бо UTF-8 BOM
   ([`../PHASE_1_2_FINAL_HANDOFF_TJ.md`](../PHASE_1_2_FINAL_HANDOFF_TJ.md)).
5. Ду қимати ҳисоботӣ то run-и ниҳоии CI кушодаанд (ниг. ҷадвали боло).
6. **Коди мурда:** `ErrorCode.RESERVATION_ALREADY_CONFIRMED`
   (`backend/apps/common/api/errors.py:116`) ҳеҷ ҷо партофта намешавад —
   `confirm_reservation` банди аллакай тасдиқшударо ҚАСДАН идемпотентона
   (200, бе тағйири `row_version`) бармегардонад. Код барои мутобиқати
   реестр нигоҳ дошта шудааст; ҳангоми тозакунии оянда ё нест карда шавад,
   ё истифода гардад.
7. **Пас аз иҷрои нокоми аввалини smoke** дар базаи demo якчанд сатри
   тестӣ монданд («Тест… Смоук», 1 lead, 1 deal, 2 interest). Ба ҳеҷ тест
   халал намерасонанд (телефонҳо беназиранд); барои базаи комилан тоза
   `seed_sales_crm --demo`-ро аз нав давондан кифоя аст.

## Қадамҳои тавсияшаванда

1. Commit-и ниҳоии E2E → push → run-и CI дар
   `feat/phase-3-frontend-integration`; пас аз 6/6 ду қимати кушодаи ин
   ҳуҷҷат ва матритса пур карда шаванд.
2. Merge ба `main` ва tag (мисли `phase-2-property-inventory-complete`),
   то нуқтаи барқароршавии расмӣ пайдо шавад.
3. Пас аз merge `README.md`-и решагии `implementation-reports/` нав карда
   шавад (Phase 3 → CLOSED, SHA ва run-и нав).
4. Ду тавсияи кушодаи Phase 2 ҳанӯз эътибор доранд: автоматикунонии
   ҷадвали `backup.ps1`/`restore-test.ps1` ва ченкунии индексҳо зери
   филтрҳо дар ҳаҷми воқеии маълумот — акнун бо ҷадвалҳои CRM якҷоя.
