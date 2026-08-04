# Phase 5 — Ҳисоботи CI

**Шоха:** `feat/phase-5-construction-management` · Файл: `.github/workflows/ci.yml`.
CI run-и main: 30954133301 — 6/6 PASS (8388130); feature: 30947115354 — 6/6 PASS (e4f8fab).

---

## 1. Гейтҳои backend

| Қадам | Фармон |
|---|---|
| Ruff format | `ruff format --check .` |
| Ruff lint | `ruff check .` |
| Type check | `mypy apps` (348 файл тоза) |
| Migrations up-to-date | `makemigrations --check --dry-run` |
| Тестҳо + coverage (SQLite) | `pytest --cov=apps` |
| OpenAPI validate | `spectacular --file openapi.yaml --validate` (Errors 0) |
| Production CVE audit | `pip-audit` — 0 CVE |
| PostgreSQL suite (docker) | backend бар зидди Postgres |
| Phase 5 performance gates | `pytest tests/test_construction_performance.py` (Postgres) |

## 2. Count-guard-и Phase 5 (пешгирии «false pass»)

Қадами «Phase 5 — construction suite must exist» 13 файли `test_construction_*`-ро
ОШКОРО номбар мекунад ва `pytest --collect-only` мезанад (`ci.yml:108–146`):

```
if [ "$collected" -lt 1400 ]; then exit 1   # кам шудани тест → СУРХ
if [ "$files" -lt 13 ]; then exit 1          # кам шудани файл → СУРХ
```

Чаро: `pytest` ХОМӮШОНА мегузарад — файли набударо намебинад ва танҳо камтар тест
ҷамъ мекунад. Ошкоро номбар кардан + ҳадди поён ин синфи камбудиро мегирад. Ҳадди
`1400` каме аз `1499`-и воқеӣ пасттар аст, то илова кардани тест гейтро нашиканад,
вале кам шудан ҳатман сурх шавад.

## 3. Гейти routing (алоҳида)

`tests/test_construction_routing.py` дар suite-и умумӣ иҷро мешавад ва ROOT_URLCONF-и
production-ро месанҷад (ниг. TEST report §2). Ин камбудиеро мегирад, ки count-guard
намебинад: 725 тест «сабз» дар ҳоле ки endpoint 500 медод.

## 4. Гейтҳои frontend

| Қадам | Фармон |
|---|---|
| Guard — required scripts | `verify-required-scripts.mjs` (манъи `--if-present` false pass) |
| api-client | vitest (337) |
| i18n | vitest (179) |
| Component (Phase 5 construction, ошкоро) | `app/features/construction` + `app/(protected)/construction` + `src/construction/__tests__` (493) |
| Type check | `tsc` dashboard + api-client |
| Lint | dashboard + public-site |
| Build | dashboard, public-site |

## 5. E2E (Playwright) — construction

`ci.yml:419–431` — иҷрои ҶУДОГОНАи `e2e/construction` бо ҳисоботи худӣ. Seed
тавассути `e2e/support/construction.ts` (API-и ВОҚЕӢ, идемпотент — на fixture-и
файлӣ). Гейт:

```
check-playwright-results.mjs results-construction.json --min-total 30 --min-crm 0 --max-flaky 0
```

`check-playwright-results.mjs` дутарафа аст: skip, кам шудани шумора ва flaky ҳама
FAIL. `--max-flaky 0` — ягон flaky иҷозат нест.

## 6. Хулосаи гейтҳо

| Гейт | Ҳад |
|---|---|
| Backend pytest | 1499 (count-guard ≥1400, ≥13 файл) |
| mypy | 348 файл тоза |
| ruff | тоза |
| spectacular | Errors 0 |
| production CVE | 0 |
| Routing gate | 4 санҷиш PASS |
| api-client / i18n / component | 337 / 179 / 493 |
| E2E construction | ≥30, flaky 0 |
