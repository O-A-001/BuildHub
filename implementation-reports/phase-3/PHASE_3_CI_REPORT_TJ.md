# Phase 3 — Ҳисоботи CI

Шоха: `feat/phase-3-frontend-integration` (аз `feat/phase-3-sales-crm`, ки дар
`632efaa` CI 6/6 дошт) · HEAD-и маҳаллӣ `7cfe73d`; commit-и ниҳоии E2E дар пеш.

## Ҳолати расмӣ

| | |
|---|---|
| Baseline-и сабз | `632efaa` — 6/6 success (шохаи `feat/phase-3-sales-crm`) |
| Commit-ҳои шоха | `d9cf3ba` (foundation) → `c4e6500` (realtime) → `48fe8a3` (display names) → `148f03c` (OpenAPI 0) → `7cfe73d` (frontend-и пурраи CRM) |
| Run-и ниҳоии шоха | (пас аз тасдиқи CI ворид мешавад: ID-и run-и ниҳоӣ) |

## Job-ҳо — ҳамон 6, ҳама блоккунанда

Аз `.github/workflows/ci.yml` (сатрҳои job: 13, 45, 58, 87, 165, 233):

| Job | Мазмун |
|-----|--------|
| `backend` | `ruff format --check`, `ruff check`, `mypy apps`, `makemigrations --check`, `pytest` + coverage, OpenAPI validate, `pip-audit` |
| `backend-tests-postgres` | тамоми маҷмӯа дар PostgreSQL-и воқеӣ (`docker-compose.test.yml`) |
| `frontend` | `npm ci`, unit, component, typecheck, lint, build, `npm audit --omit=dev --audit-level=high` |
| `frontend-e2e` | stack-и зинда + migrate + **3 seed** + Playwright; артефакт ҳангоми нокомӣ |
| `production-smoke` | stack-и production воқеан бархоста: healthy, сарлавҳаҳо, DEBUG хомӯш, 401, схема |
| `docker-build` | валидатсияи compose-config + build-и ҳарду тасвир |

Ҳеҷ `|| true`, `continue-on-error` ё қадами advisory нест — ҳамон қоидаи
Phase 1+2 нигоҳ дошта шуд.

## Қадами нави Phase 3: `seed_sales_crm` дар `frontend-e2e`

```yaml
- name: Seed demo data
  run: |
    docker compose exec -T backend python manage.py migrate --noinput
    docker compose exec -T backend python manage.py seed_foundation --demo
    docker compose exec -T backend python manage.py seed_property_inventory --demo
    docker compose exec -T backend python manage.py seed_sales_crm --demo
```

Ду нуктаи муҳим, ки бе онҳо gate дурӯғ мегуфт:

1. **`migrate` ошкоро иҷро мешавад**: `/health/ready/` метавонад пеш аз анҷоми
   migration ҷавоб диҳад ва seed бо «relation permissions_permission does not
   exist» меафтод.
2. **Бе `seed_sales_crm` ҳар 15 spec-и `e2e/crm/` хомӯшона мегузашт**:
   маркерҳои устувор (DEMO-LEAD-001, RES-DEMO-001, ...) ёфт намешуданд ва
   spec-ҳо skip мешуданд — gate сабз менамуд, вале ҳеҷ чизи CRM-ро
   насанҷидааст. Ин камбудии воқеии №7-и рӯйхати фазаст ва акнун баста аст.

## Он чи ин job-ҳо ҳоло воқеан месанҷанд (иҷроҳои маҳаллии тасдиқшуда)

```
# backend
pytest                          -> 1698 passed
mypy apps                       -> Success, 245 файл
ruff format/check               -> тоза
makemigrations --check          -> No changes detected
spectacular --validate          -> 0 огоҳӣ / 0 хато  (буд: 58 огоҳӣ)

# PostgreSQL
docker-compose.test.yml         -> сабз дар CI (632efaa)

# frontend
npm run test (пакетҳо)          -> 95 passed
npm run test:components         -> 1147 passed (65 файл)
npm run typecheck               -> 0 хато
npm run lint                    -> 0/0
npm run build                   -> 71 route (42 static, 29 динамикӣ), аз он 36 route-и CRM
i18n                            -> 2029 калид × tg/ru/en (parity мустақилона тасдиқшуда)

# E2E (бар зидди stack-и ЗИНДА)
npx playwright test e2e/crm     -> 58/58, ду иҷрои пайдарпай (15 файли spec)
```

Сабзкунии OpenAPI ба сифр: `ENUM_NAME_OVERRIDES` бо 22 номи маънодор (ҳисоби
мустақим аз `base.py`), муттаҳидсозии `AllowedActionItem`, 4 type hint ва
ҳуҷҷатноксозии 5 параметри audit-events.

## Ду сабақи CI-и ин фаза

### 1. Буҷети latency бояд ба муҳит вобаста бошад

`test_crm_analytics_performance.py` дар runner-и дуядрагии CI меафтод: funnel
то ~15s кашол ёфт, дар ҳоле ки EXPLAIN ҳамон query-ҳоро **зери 1ms** нишон
медиҳад ва дар PostgreSQL-и маҳаллӣ ҳар 8 endpoint зери 5s аст. Суст runner
буд, на код. Ислоҳ (commit `632efaa`) — ҳамон намунаи мӯҳлатҳои Playwright:

```python
LATENCY_BUDGET_SECONDS = 30.0 if os.environ.get("CI") else 5.0
```

Муҳофиз мемонад (таназзули тартибан-калон ҳадди 30s-ро ҳам мешиканад), flake
намемонад.

### 2. Env-и runner ба контейнер худкор намегузарад

Буҷети банди 1 бе қадами дуюм кор намекард: `CI` env-и runner аст, вале
тестҳо ДАР ДОХИЛИ контейнери `backend-test` иҷро мешаванд. Дар
`docker-compose.test.yml`:

```yaml
# CI-и runner ба контейнер худкор намегузарад; онро ошкоро pass-through
# мекунем, то тестҳои performance буҷети вақти CI-ро истифода баранд.
CI: ${CI:-}
```

Дарси умумӣ: ҳар танзими «танҳо дар CI» бояд то ҷои воқеии иҷро расонида
шавад, вагарна ду муҳит хомӯшона аз ҳам ҷудо мешаванд.

## Таърихи расидан ба сабз

| Марҳила | Далел |
|---------|-------|
| Baseline: `feat/phase-3-sales-crm` | CI 6/6 дар `632efaa`, аз ҷумла suite-и пурраи PostgreSQL |
| Frontend-и CRM (5 commit) | ҳамаи гейтҳои маҳаллӣ сабз (рақамҳо дар боло) |
| Қадами seed дар `frontend-e2e` | 15 spec-и CRM акнун воқеан иҷро мешаванд, на skip |
| E2E бар зидди stack-и зинда | 58/58, ду иҷрои пайдарпай (санҷиши устуворӣ) |
| Run-и ниҳоии remote | (пас аз тасдиқи CI ворид мешавад: ID-и run-и ниҳоӣ) |

## Ҳукм

Сохтори 6-ҷобаи Phase 1+2 бе тағйири шакл ба Phase 3 хизмат кард; ягона
тағйири воҷиб — қадами seed-и CRM буд, ки бе он gate-и E2E сабзи бардурӯғ
медод. Ҳолати расмии шоха баъди run-и ниҳоии remote дар ҷадвали боло сабт
мешавад.
