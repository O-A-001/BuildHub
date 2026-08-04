# Phase 5 — Ҳисоботи тестҳо

**Шоха:** `feat/phase-5-construction-management`
Ҳар рақам бо фармони ВОҚЕАН иҷрошуда гирифта шудааст.

---

## 1. Backend — 1499 тест

```bash
cd backend
pytest tests/test_construction_*.py tests/perf_construction.py -q
# suite-и умумӣ:
pytest -q
```

| Файл | Домен |
|---|---|
| `test_construction_wbs.py` | WBS, локатсия, шаблон |
| `test_construction_schedule.py` | Ҷадвал, милстон, вобастагӣ, baseline, critical path |
| `test_construction_tasks.py` | Вазифаҳо + гардиши ҳолат |
| `test_construction_daily_reports.py` | Ҳисоботи рӯзона |
| `test_construction_progress.py` | Пешрафт, measurement, rollup, snapshot |
| `test_construction_inspections.py` | Санҷиш, сертификат, тасдиқ |
| `test_construction_defects.py` | Нуқсҳо |
| `test_construction_documents.py` | Ҳуҷҷат, transmittal |
| `test_construction_analytics.py` | 9 analytics endpoint + кэш |
| `test_construction_realtime.py` | 25 рӯйдоди `construction.*` + изолятсия |
| `test_construction_celery.py` | Мантиқи 9 task |
| `test_construction_routing.py` | **Гейти routing** (production URLconf) |
| `test_construction_performance.py`, `perf_construction.py` | Буҷети query, N+1 |

Ҷамъи функсияҳои тест дар ин файлҳо ≈1008; бо параметризатсия ва suite-и умумӣ
адади коллексияи backend **1499**.

## 2. Гейти routing — чаро ҳалкунанда аст

`test_construction_routing.py` синфи камбудиеро мегирад, ки 725 тести дигар
намедиданд: онҳо бо `pytest.mark.urls` URLconf-и худро эълон мекарданд ва endpoint-и
production дар воқеъ `AttributeError` медод. Чор санҷиш:

1. `test_construction_routes_are_registered` — ≥100 pattern дар ROOT_URLCONF.
2. `test_every_wired_action_exists_on_the_view` — ҳар action дар view вуҷуд дорад.
3. `test_every_write_action_declares_a_permission` — fail-open манъ.
4. `test_no_construction_test_file_overrides_the_urlconf` — `pytest.mark.urls` манъ.

## 3. Celery registry

```bash
pytest tests/test_celery_task_registry.py -q
```
`EXPECTED_TASKS` 9 номи `apps.construction.tasks_maintenance.*` дорад. Бе re-export
дар `tasks.py` worker онҳоро НАМЕБИНАД (job абадӣ дар навбат мемонад — доми Phase 3).

## 4. Frontend

```bash
cd frontend
npx vitest run --root packages/api-client   # 337
npx vitest run --root packages/i18n         # 179
npx vitest run --root apps/dashboard app/features/construction   # 493
npx tsc --noEmit -p apps/dashboard
npm run --workspace=@buildhub/dashboard lint
```

| Маҷмӯа | Тест |
|---|---|
| api-client | 337 |
| i18n | 179 |
| dashboard (construction) | 493 |

## 5. Санҷиши сифати статикӣ

```bash
cd backend
mypy .                       # 348 файл тоза
ruff check .                 # тоза
python manage.py spectacular --validate   # Errors 0
```

## 6. Хулоса

| Гейт | Натиҷа |
|---|---|
| Backend pytest | 1499 PASS |
| api-client vitest | 337 PASS |
| i18n vitest | 179 PASS |
| component vitest | 493 PASS |
| mypy | 348 файл тоза |
| ruff | тоза |
| spectacular | Errors 0 |
| Routing gate | PASS (4 санҷиш) |
