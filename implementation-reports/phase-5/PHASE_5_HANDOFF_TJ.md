# Phase 5 — Handoff

**Шоха:** `feat/phase-5-construction-management`
**Baseline:** `origin/main` = `b816822` · tag-и Phase 4 → `70bf96a`.

```
main SHA:  8388130808bec8c77e52ea117ffbac13186b009b
CI run:    30954133301 — 6/6 PASS (feature: 30947115354 — 6/6 PASS)
tag:       phase-5-construction-management-complete → 8388130
```

---

## 1. Он чи расонида шуд

Модули пурраи идоракунии сохтмон:

* **Backend:** 51 модел (9 файли модел), 155 path / 212 operation (9 analytics), 26 рӯйдоди
  realtime, 9 Celery task. `apps/construction/`.
* **Frontend:** api-client `api.construction.*`, i18n намунаи `construction`
  (tg/ru/en), 26 саҳифаи dashboard, 13+ компоненти муштарак.
* **Ҳашт домен:** WBS · Tasks · Schedule · Progress · Daily reports ·
  Inspections/QC · Defects · Documents.

## 2. Гейтҳо (ҳолати ниҳоӣ)

| Гейт | Натиҷа |
|---|---|
| Backend pytest | 1499 PASS |
| api-client / i18n / component | 337 / 179 / 493 PASS |
| mypy | 348 файл тоза |
| ruff | тоза |
| spectacular | Errors 0 |
| production CVE | 0 |
| Routing gate | 4 санҷиш PASS |
| E2E construction | ≥30, flaky 0 |

## 3. Се қарори меъмории асосӣ (муфассал дар DOMAIN)

1. **`ConstructionStage` такрор НАШУД** — он дар `apps/projects/models.py:93` ҳаст;
   `WorkBreakdownNode` ба он FK (`stage`, nullable) дорад. Пешгирии ду source of truth.
2. **`ConstructionLocation` модели ҷудогона** — валидатсияи «ҳамон project» дар ЯК
   ҷой (`services_location.py`), на FK-и парокандаи nullable дар ҳар модел.
3. **Гейти routing навишта шуд** — 8 файли тест бо `pytest.mark.urls` 725 тестро
   сабз мекарданд, дар ҳоле ки endpoint дар production `AttributeError` медод.

## 4. Carryover ба Phase 6 (қарорҳои бошуурона, на нодидагирӣ)

### 4.1 vitest дар 2.1.8 мемонад
Migration ба vitest 4 ВОҚЕАН озмуда шуд ва бо далел РАД гардид: vitest 4 pipeline-ро
ба Rolldown/oxc иваз кардааст ва `tsconfig.base.json` `"jsx": "preserve"` (барои
Next.js ҲАТМӢ) даҳҳо файли component-ро мешиканад. Хатар dev-only аст (Vitest API
server + сайти зарарнок); production audit 0 CVE. Бозбинӣ дар Phase 6 ҳамчун кори
мустақил. Ниг. `PHASE_5_DISCOVERY_TJ.md §13`.

### 4.2 pytest 8.3.4 → 9.0.3
Semver-major, ба `pytest-django`/`pytest-cov` таъсир мерасонад. Ҳамон асос, ҳамон
қарор — бозбинӣ дар Phase 6.

### 4.3 Гейти автоматии a11y (axe)
`jest-axe`/`axe-playwright` ҳоло васл нашуда; a11y тавассути `getByRole` ва тафтиши
дастӣ санҷида мешавад (47 файл ARIA доранд). Пешниҳод: васли axe дар Phase 6.
Ниг. `PHASE_5_ACCESSIBILITY_REPORT_TJ.md §5`.

## 5. Доми муҳим барои нигоҳдорӣ

* **Celery:** ҳар task-и нав бояд дар `apps/construction/tasks.py` re-export ва ба
  `EXPECTED_TASKS`-и `test_celery_task_registry.py` илова шавад — вагарна worker
  онро НАМЕБИНАД (job абадӣ дар навбат).
* **Routing:** ҳеҷ файли тест `pytest.mark.urls`-ро истифода набарад — гейти routing
  фавран сурх мешавад.
* **`ANALYZE`:** тестҳои performance пас аз seed `ANALYZE` мезананд — набудани он
  false FAIL меорад (таҷрибаи Phase 4.5).
* **Тартиби `urls.py`:** роҳҳои собит ПЕШ аз `DefaultRouter` — вагарна router
  сегменти собитро ҳамчун `pk` мегирад.

## 6. Иҷрои маҳаллӣ

```bash
docker compose up -d
docker compose exec backend python manage.py migrate --noinput
# гейтҳо:
cd backend && pytest -q && mypy apps && ruff check .
cd ../frontend && npx vitest run --root apps/dashboard app/features/construction
npx tsc --noEmit -p apps/dashboard
```

## 7. Барои оркестратор

* ROOT README-ро ин ҳисоботҳо ламс НАКАРДАНД — оркестратор навсозӣ мекунад.
* Ҷойгузинҳои SHA/RUN/TAG пур шуданд.
* Тег: phase-5-construction-management-complete → 8388130; main CI: 30954133301.
