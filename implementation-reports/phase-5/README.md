# Phase 5 — Идоракунии сохтмон (индекси каноникӣ)

> **ҲОЛАТИ РАСМӢ: Phase 5 — construction management.**
>
> ```
> main SHA:  8388130808bec8c77e52ea117ffbac13186b009b
> CI run:    30954133301 — 6/6 PASS
> tag:       phase-5-construction-management-complete → 8388130
> ```
>
> Шоха: `feat/phase-5-construction-management`.
> Baseline: `origin/main` = `b816822` (tag-и Phase 4 `phase-4-public-sales-website-complete` → `70bf96a`).

Ин файл **нуқтаи ягонаи вуруд** ба ҳуҷҷатҳои Phase 5 аст. Ҳар ҳисоботи нав бояд
аз ин ҷо истинод гирад — вагарна он гум мешавад.

Phase 5 як маҳсули комил месозад: **модули идоракунии сохтмон** — аз нақшаи кор
(WBS) то назорати сифат, нуқсонҳо ва ҳуҷҷатгузорӣ, бо backend-и tenant-scoped
(`/api/v1/construction/`) ва саҳифаҳои dashboard-и Next.js
(`apps/dashboard/app/(protected)/construction/**`).

---

## 1. Рақамҳои каноникӣ (ҳамаашон аз коди ВОҚЕӢ)

| Ченак | Қимат | Манбаъ |
|---|---|---|
| Backend тестҳо | **1499** | `pytest backend/tests/test_construction_*.py` + suite-и умумӣ |
| Моделҳо | **51** | `apps/construction/models*.py` (9 файли модел) |
| Endpoint-ҳо | **155 path / 212 operation** | `backend/openapi.yaml` (`/api/v1/construction`) |
| Analytics endpoint | **9** | `apps/construction/views_analytics.py` |
| Рӯйдодҳои realtime | **26** | `apps/construction/events.py`, `notifications.py` (`construction.*`) |
| Celery task | **9** | `apps/construction/tasks_maintenance.py` (re-export дар `tasks.py`) |
| api-client тест | **337** | `frontend/packages/api-client` |
| i18n тест | **179** | `frontend/packages/i18n` |
| Component тест | **493** | `frontend/apps/dashboard` (construction) |
| mypy | **348 файл тоза** | `mypy` дар backend |
| ruff | **тоза** | `ruff check` |
| spectacular | **Errors 0** | `manage.py spectacular --validate` |

Ҷойгузинҳои SHA/RUN/TAG пур шуданд (main CI 30954133301 — 6/6 PASS).

---

## 2. Ҳашт домени сохтмон

| # | Домен | Модел/сервис | Роутер |
|---|---|---|---|
| 1 | **WBS** (сохтори тақсими кор) | `models.py` `WorkBreakdownNode` · `services_wbs.py` | `wbs`, `projects/<id>/wbs` |
| 2 | **Tasks** (вазифаҳо) | `models_task.py` · `services_task.py` | `tasks` |
| 3 | **Schedule** (ҷадвал, милстон, вобастагӣ, baseline) | `models_schedule.py` · `services_schedule.py`, `services_calendar.py` | `schedules`, `schedule-entries`, `milestones`, `dependencies`, `baselines` |
| 4 | **Progress** (пешрафт ва ченкунӣ) | `models_progress.py` · `services_progress.py`, `services_rollup.py` | `progress-updates`, `measurements` |
| 5 | **Daily reports** (ҳисоботи рӯзона) | `models_daily.py` · `services_daily.py` | `daily-reports` |
| 6 | **Inspections/QC** (санҷиш ва сертификат) | `models_inspection.py` · `services_inspection.py` | `inspections`, `certificates` |
| 7 | **Defects** (нуқсонҳо) | `models_defect.py` · `services_defect.py` | `defects` |
| 8 | **Documents** (ҳуҷҷат ва transmittal) | `models_document.py` · `services_document.py` | `documents`, `transmittals` |

Ҷузъҳои кӯндаланг: **Templates** (`models_template.py`, `services_wbs`),
**Locations** (`ConstructionLocation`, `services_location.py`), **Analytics**
(`services_analytics.py`, `views_analytics.py`).

---

## 3. Ҳисоботҳои каноникии Phase 5

| Ҳуҷҷат | Чӣ дар он аст |
|---|---|
| [`PHASE_5_DISCOVERY_TJ.md`](PHASE_5_DISCOVERY_TJ.md) | Discovery-и ПЕШ аз код: чӣ мавҷуд аст ва такрор намешавад |
| [`PHASE_5_REQUIREMENTS_MATRIX_TJ.md`](PHASE_5_REQUIREMENTS_MATRIX_TJ.md) | Матритсаи талабот бо ҳолати `PASS/PARTIAL/MISSING` ва далели `файл:сатр`/тест |
| [`PHASE_5_DOMAIN_REPORT_TJ.md`](PHASE_5_DOMAIN_REPORT_TJ.md) | Ҳашт домен, моделҳо ва қарорҳои меъморӣ |
| [`PHASE_5_API_REPORT_TJ.md`](PHASE_5_API_REPORT_TJ.md) | Ҳар endpoint: method, path, auth, permission, мақсад |
| [`PHASE_5_FRONTEND_REPORT_TJ.md`](PHASE_5_FRONTEND_REPORT_TJ.md) | api-client, i18n, саҳифаҳо, 409-обработка, гейти иҷозат |
| [`PHASE_5_SECURITY_REPORT_TJ.md`](PHASE_5_SECURITY_REPORT_TJ.md) | Изолятсияи tenant, иҷозат, файлҳои private, audit, realtime auth |
| [`PHASE_5_TEST_REPORT_TJ.md`](PHASE_5_TEST_REPORT_TJ.md) | Рақамҳои ВОҚЕИИ тестҳо бо фармони ҳосилкунанда |
| [`PHASE_5_PERFORMANCE_REPORT_TJ.md`](PHASE_5_PERFORMANCE_REPORT_TJ.md) | Буҷети query, N+1, index, кэши analytics |
| [`PHASE_5_ACCESSIBILITY_REPORT_TJ.md`](PHASE_5_ACCESSIBILITY_REPORT_TJ.md) | a11y-и саҳифаҳо ва компонентҳо |
| [`PHASE_5_CI_REPORT_TJ.md`](PHASE_5_CI_REPORT_TJ.md) | Гейтҳои CI, гейти routing, ҳадҳои шумора |
| [`PHASE_5_HANDOFF_TJ.md`](PHASE_5_HANDOFF_TJ.md) | Ҳолати ниҳоӣ, carryover ба Phase 6, корҳои кушода |

---

## 4. Се қарори меъмории калидӣ (муфассал дар DOMAIN)

1. **`ConstructionStage` такрор НАШУД.** Он аллакай дар `apps/projects/models.py:93`
   вуҷуд дорад; `WorkBreakdownNode`-и нав ба он ҳамчун lifecycle-и сатҳи БОЛО
   истинод мекунад (`stage` FK, nullable).
2. **`ConstructionLocation` модели ҶУДОГОНА аст** — на FK-и парокандаи nullable дар
   ҳар модел, балки як реф, то валидатсияи «ҳамон project» дар ЯК ҷой бимонад.
3. **Гейти routing навишта шуд** (`tests/test_construction_routing.py`) — зеро 8
   файли тест бо `pytest.mark.urls` URLconf-и ХУДРО эълон мекарданд ва 725 тест
   сабз буд, дар ҳоле ки endpoint дар production `AttributeError` медод.

---

## 5. Қоидаҳои ҳуҷҷатнигорӣ

1. Ҳар рақам бо фармони ВОҚЕАН иҷрошуда гирифта мешавад; фармон дар худи ҳисобот навишта мешавад.
2. Ҳолати `PASS` танҳо бо далели `файл:сатр` ё номи тест.
3. Матн — тоҷикӣ; номҳои техникӣ (endpoint, класс, файл) — англисӣ.
4. ROOT README-ро ин ҳисоботҳо ламс НАМЕКУНАНД (оркестратор мекунад).
