# Phase 3 — Ҳисоботи CI

Шоха: `fix/phase-3-final-acceptance` (таърихи пешина: `feat/phase-3-sales-crm`
→ `feat/phase-3-frontend-integration`, ки дар `9f128f3` CI 6/6 дошт).

## Ҳолати расмӣ

| | |
|---|---|
| Baseline-и сабз | `632efaa` — 6/6 success (шохаи `feat/phase-3-sales-crm`) |
| Commit-ҳои шоха | `d9cf3ba` (foundation) → `c4e6500` (realtime) → `48fe8a3` (display names) → `148f03c` (OpenAPI 0) → `7cfe73d` (frontend-и пурраи CRM) → `0cf891b` → `9f128f3` → `a33cd10` (merge) → мавҷи acceptance-и ниҳоӣ |
| Run-и охирини шоха | 30362715176 (sha 9f128f3, 6/6 success) |
| Run-и CI дар main | (пас аз merge ба main ворид мешавад: MAIN_RUN) |

## Job-ҳо — ҳамон 6, ҳама блоккунанда

Аз `.github/workflows/ci.yml`:

| Job | Мазмун |
|-----|--------|
| `backend` | `ruff format --check`, `ruff check`, `mypy apps`, `makemigrations --check`, `pytest` + coverage, OpenAPI validate, `pip-audit` |
| `backend-tests-postgres` | тамоми маҷмӯа дар PostgreSQL-и воқеӣ (`docker-compose.test.yml`) |
| `frontend` | `npm ci`, `verify-required-scripts.mjs`, unit, component, typecheck, lint, build, `npm audit --omit=dev --audit-level=high` |
| `frontend-e2e` | stack-и зинда + migrate + **3 seed** + seed-contract preflight + Playwright (ҳатмӣ, бе if-exists) + `check-playwright-results.mjs` + қадами ҷудогонаи `@slow-ci` бо `E2E_CPU_THROTTLE=20`; артефакт ҳангоми нокомӣ |
| `production-smoke` | stack-и production воқеан бархоста: healthy, сарлавҳаҳо, DEBUG хомӯш, 401, схема + migrate + 3 seed + `phase3-smoke.ps1 -BaseUrl` (порти 8091) |
| `docker-build` | валидатсияи compose-config + build-и ҳарду тасвир |

Ҳеҷ `|| true`, `continue-on-error` ё қадами advisory нест — ҳамон қоидаи
Phase 1+2 нигоҳ дошта шуд.

## Hardening-и acceptance-и ниҳоӣ: чӣ гуна false PASS баста шуд (G1–G7)

Мавҷи acceptance-и ниҳоӣ 7 роҳи «CI сабз, вале чизе санҷида намешавад»-ро
ёфт ва ҳамаашро дар худи `ci.yml` баст:

| G | Роҳи false PASS (пештара) | Чӣ гуна баста шуд |
|---|---------------------------|-------------------|
| G1 | Playwright танҳо `if [ -f playwright.config.ts ]` иҷро мешуд — нест шудани config job-ро сабз мегузошт | Playwright **ҳатмӣ**, бе if-exists: набудани config = нокомии job |
| G2 | Гейтҳои frontend бо `--if-present` — нест шудани script аз `package.json` гейтро хомӯшона ғайб мезад | фармонҳои **ошкоро** ба ҷои `--if-present` + `verify-required-scripts.mjs` (бо self-test), ки мавҷудияти ҳар script-и ҳатмиро месанҷад |
| G3 | E2E ҳангоми набудани seed хомӯшона холӣ мегузашт | `seed-contract.spec.ts` (5 тест) ҳамчун **preflight**: қарордоди маркерҳои demo пеш аз маҷмӯаи асосӣ санҷида мешавад |
| G4 | натиҷаи Playwright танҳо аз рӯи exit code — кам шудани тестҳо ё skip-и оммавӣ ноаён мемонд | `check-playwright-results.mjs`: full-режим min-total **86** / min-crm **58**; slow-режим **13/13**; max-flaky **0**; skip манъ |
| G5 | режими CPU-throttled танҳо маҳаллӣ буд | қадами ҷудогонаи `@slow-ci` дар CI бо `E2E_CPU_THROTTLE=20` (13 тест) |
| G6 | `production-smoke` танҳо health/header/401/schema месанҷид | акнун migrate + 3 seed + `phase3-smoke.ps1 -BaseUrl` (8091) — занҷири пурраи CRM дар муҳити production-like |
| G7 | `S3_PUBLIC_ENDPOINT_URL` дар `.env.prodtest`-и CI бе `/storage` — PUT-и presigned cross-origin мешуд | `S3_PUBLIC=…/storage` дар `.env.prodtest`-и CI — MinIO same-origin тавассути nginx |

Ба ин илова: `forbidOnly: true` дар `playwright.config.ts` акнун бешарт аст —
`test.only`-и фаромӯшшуда дар ҲАР муҳит (на танҳо CI) хато медиҳад.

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

## Он чи ин job-ҳо ҳоло воқеан месанҷанд (валидатсияи пурраи тасдиқшуда)

```
# backend
pytest                          -> 1717 passed (coverage 91%, 0 skip)
mypy apps                       -> Success, 246 файл
ruff format/check               -> тоза
makemigrations --check          -> No changes detected
spectacular --validate          -> 0 огоҳӣ / 0 хато  (буд: 58 огоҳӣ)
pip-audit                       -> 0 CVE

# PostgreSQL
docker-compose.test.yml         -> ҳамон 1717 passed дар PostgreSQL-и воқеӣ

# frontend
npm run test (пакетҳо)          -> 95 passed (api-client 49 + i18n 46)
npm run test:components         -> 1153 passed (68 файл)
npm run typecheck               -> 0 хато
npm run lint                    -> 0/0
npm run build                   -> 71 route (42 static, 29 динамикӣ), аз он 36 route-и CRM
npm audit (prod, high)          -> 0
i18n                            -> 2030 калиди crm.* × tg/ru/en (ҷамъ 2441 дар як забон)

# E2E (бар зидди stack-и ЗИНДА)
npx playwright test             -> 103/103 (29 файл; checker: 0 failed/flaky/skipped)
  аз он e2e/crm                 -> 75 тест / 17 файл (seed-contract 5, ui-acceptance 12)
  бо CPU 20× (пурраи CRM)       -> 75 passed (48.1m), 0 flaky, 0 retry
  @slow-ci                      -> 13 тест (дар CI бо E2E_CPU_THROTTLE=20)

# smoke
phase3-smoke.ps1 (8081)         -> PASS ×2, 68 қадам; -FailAfterStep 20 -> exit 1 + cleanup, 0 боқимонда
phase3-smoke.ps1 (8091, prod)   -> PASS, 68 қадам (MinIO /storage, WS-ticket, import/export)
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
| Frontend-и CRM (5 commit) | ҳамаи гейтҳои маҳаллии он лаҳза сабз |
| Қадами seed дар `frontend-e2e` | spec-ҳои CRM (он лаҳза 15 файл) акнун воқеан иҷро мешаванд, на skip |
| E2E бар зидди stack-и зинда | дар он лаҳза 58/58, ду иҷрои пайдарпай (санҷиши устуворӣ) |
| Run-и охирини remote (шоха) | 30362715176 (sha 9f128f3, 6/6 success) |
| Мавҷи acceptance-и ниҳоӣ | hardening G1–G7 + валидатсияи пурра: 1717 backend, 103/103 Playwright, 75/75 CRM бо CPU 20×, smoke 68 қадам ×2 + prod-like 8091 |

## Ҳукм

Сохтори 6-ҷобаи Phase 1+2 бе тағйири шакл ба Phase 3 хизмат кард. Ду мавҷи
воҷиб: аввал қадами seed-и CRM (бе он gate-и E2E сабзи бардурӯғ медод),
баъд hardening-и G1–G7, ки ҳамаи роҳҳои боқимондаи false PASS-ро баст —
акнун нест шудани config/script/seed, кам шудани тестҳо, skip-и оммавӣ ё
flake job-ро месӯзонад, на хомӯшона мегузарад.
