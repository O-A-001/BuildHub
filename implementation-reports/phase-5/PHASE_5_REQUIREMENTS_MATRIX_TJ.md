# Phase 5 — Матритсаи талабот

**Шоха:** `feat/phase-5-construction-management`
Ҳолат: `PASS` (бо далели `файл:сатр`/тест) · `PARTIAL` · `MISSING`.

---

## 5.1 WBS ва локатсия

| Талабот | Ҳолат | Далел |
|---|---|---|
| Дарахти WBS (self-referencing) | PASS | `models.py:40` `WorkBreakdownNode` |
| Истинод ба `ConstructionStage` мавҷуда (такрор НАШуд) | PASS | `models.py` `stage` FK; `apps/projects/models.py:93` |
| Reorder cycle-safe | PASS | `services_wbs.py`; `test_construction_wbs.py` |
| Локатсияи ягона (project→unit→zone) | PASS | `models.py:132` `ConstructionLocation`; `services_location.py` |
| Шаблони WBS | PASS | `models_template.py`; `test_construction_wbs.py` |

## 5.2 Ҷадвал

| Талабот | Ҳолат | Далел |
|---|---|---|
| Schedule entry, milestone, dependency (FS/SS/FF/SF), baseline | PASS | `models_schedule.py`; `test_construction_schedule.py` |
| Critical path | PASS | `views_schedule.py:215` `critical_path`; `services_calendar.py` |
| Тақвими рӯзҳои корӣ | PASS | `services_calendar.py` |

## 5.3 Вазифаҳо

| Талабот | Ҳолат | Далел |
|---|---|---|
| Task + assignee/checklist/comment/attachment/follower | PASS | `models_task.py:56–350` |
| Гардиши ҳолат тавассути `change-status` (на PUT-и хом) | PASS | `views_task.py`; гейти routing банди 3 |
| `expected_version` дар ҳар mutation | PASS | `services_task.py`; `test_construction_tasks.py` |

## 5.4 Ҳисоботи рӯзона

| Талабот | Ҳолат | Далел |
|---|---|---|
| DailyReport (обу ҳаво, қувваи корӣ, техника, ҳодиса) | PASS | `models_daily.py`; `test_construction_daily_reports.py` |
| Ёфтани ҳисоботи гумшуда | PASS | `tasks_maintenance.py` `find_missing_daily_reports` |

## 5.5 Пешрафт

| Талабот | Ҳолат | Далел |
|---|---|---|
| ProgressUpdate + Measurement | PASS | `models_progress.py`; `test_construction_progress.py` |
| Rollup task→WBS→stage | PASS | `services_rollup.py` |
| Snapshot-и пешрафт | PASS | `views_progress.py` `capture_snapshot` |

## 5.6 Санҷиш ва сифат

| Талабот | Ҳолат | Далел |
|---|---|---|
| Inspection + template + certificate | PASS | `models_inspection.py`; `test_construction_inspections.py` |
| Тасдиқ (`construction.approve`) | PASS | `views_inspection.py` |

## 5.7 Нуқсҳо

| Талабот | Ҳолат | Далел |
|---|---|---|
| Defect бо гардиши пурра | PASS | `models_defect.py`; `test_construction_defects.py` |
| Огоҳии нуқсони мӯҳлатгузашта | PASS | `tasks_maintenance.py` `notify_overdue_defects` |

## 5.8 Ҳуҷҷатҳо

| Талабот | Ҳолат | Далел |
|---|---|---|
| Document + Transmittal | PASS | `models_document.py`; `test_construction_documents.py` |
| Ҳама файл private | PASS | `FileObject.is_private=True`; `services_document.py` |
| Огоҳии баррасии интизор | PASS | `tasks_maintenance.py` `notify_pending_document_reviews` |

## Кӯндаланг: analytics, realtime, celery, permissions

| Талабот | Ҳолат | Далел |
|---|---|---|
| 9 analytics endpoint + кэш | PASS | `views_analytics.py:316`; `test_construction_analytics.py` |
| 25 рӯйдоди realtime дар `company.<id>` | PASS | `events.py`, `notifications.py`; `test_construction_realtime.py` |
| 9 Celery task сабтшуда дар registry | PASS | `tasks.py` re-export; `test_celery_task_registry.py` (9 сабт) |
| 7 иҷозати `construction.*` | PASS | `apps/permissions/constants.py:460–502` |
| Гейти routing (production URLconf) | PASS | `test_construction_routing.py` |

## Frontend

| Талабот | Ҳолат | Далел |
|---|---|---|
| api-client `api.construction.*` | PASS | `packages/api-client/src/construction/`; 337 тест |
| i18n намунаи `construction` (tg/ru/en) | PASS | `packages/i18n/src/construction/`; 179 тест |
| Саҳифаҳо (plan/work/quality/docs) | PASS | `apps/dashboard/app/(protected)/construction/**`; 24 саҳифа |
| 409-обработка (stale version dialog) | PASS | ниг. FRONTEND report |
| Component тест | PASS | 493 тест |

**Хулоса:** ҳамаи бандҳои 5.1–5.8 PASS. Ягон MISSING/BROKEN боқӣ намонд.
Carryover-и dev-dependency (vitest 4, pytest 9) — қарори бошуурона, ниг. HANDOFF.
