# Phase 5 — Ҳисоботи домен ва меъморӣ

**Шоха:** `feat/phase-5-construction-management` · Ниг. [`PHASE_5_DISCOVERY_TJ.md`](PHASE_5_DISCOVERY_TJ.md).

Ин ҳуҷҷат ҳашт домени сохтмон, 51 модел ва ҚАРОРҲОИ МЕЪМОРИИ онҳоро шарҳ медиҳад.
Ҳар модели асосӣ аз `InventoryModel` (`apps/common/domain.py:23`) мерос мегирад —
яъне `TenantOwnedModel` + `VersionedModel` + `created_by/updated_by/archived_at`.

---

## 1. Зинанизоми асосӣ

```
Project (МАВҶУДА — apps/projects)
  └── ConstructionStage (МАВҶУДА — apps/projects/models.py:93, ламс намешавад)
        └── WorkBreakdownNode (НАВ — models.py:40, дарахти self-referencing)
              type: phase | category | work_package | milestone_group
              └── ConstructionTask (НАВ — models_task.py:56)
```

Локатсия ба таври МУВОЗӢ ба зинанизоми кор ҷойгир мешавад
(`ConstructionLocation`, `models.py:132`): ҳар кор ба яке аз сатҳҳо пайваст
мешавад — project · building · block · entrance · floor · unit · zone-и озод.

---

## 2. Се қарори меъмории калидӣ

### 2.1 Чаро `ConstructionStage` такрор НАШУД

Модел аллакай дар `apps/projects/models.py:93` вуҷуд дорад:
`ConstructionStage(TenantOwnedModel, VersionedModel)` бо `project`, `name`,
`code`, `sequence`, `planned/actual_start/end_date`, `progress_percent`
(check 0–100), `status` (5 ҳолат), `responsible_user`. Views:
`apps/projects/stage_views.py`; router: `construction-stages`.

**Қарор.** Сохтани модели дуюми «phase» ду манбаи ҳақиқат (source of truth)
меовард ва ба ҳисоботи пешрафти сатҳи лоиҳа зид меомад. Ба ҷои он
`WorkBreakdownNode` майдони `stage` FK (nullable) дорад ва ба `ConstructionStage`
ҳамчун lifecycle-и сатҳи БОЛО истинод мекунад. Зинанизоми амиқтар (work package
→ task) дар дарахти нав меравад. Ин талаботи §7-и супориш аст: «Existing
Project/Building/Floor models-ро duplicate накун».

### 2.2 Чаро `ConstructionLocation` модели ҶУДОГОНА аст

Ҳар кор, ҳисоботи рӯзона, санҷиш ва нуқсон бояд «дар куҷо»-и худро дошта бошад.
Ду роҳ буд:

* **Роҳи рад:** дар ҳар модел маҷмӯи FK-и nullable — `building`, `floor`,
  `unit`, ... . Ин валидатсияи «ҳамон project»-ро дар ҲАР сервис такрор мекард ва
  ҳар combination-и нодуруст (building аз project-и дигар) як ҷои нави хатогӣ буд.
* **Роҳи қабулшуда:** як модели `ConstructionLocation` (`models.py:132`), ки
  сатҳ (`kind`), реф ба объекти воқеӣ ва зан­ҷираи родителро нигоҳ медорад.
  Валидатсияи «ҳамон project» дар `services_location.py` дар ЯК ҷой мемонад; ҳар
  домен танҳо як FK ба `ConstructionLocation` дорад.

Ин интихоб сарбории query-ро низ кам мекунад: `select_related("location")` кофист
ба ҷои чор join-и шартӣ.

### 2.3 Чаро гейти routing навишта шуд

Ҳангоми сохтани Phase 5 ҳашт файли тест бо `pytest.mark.urls` URLconf-и ХУСУСИИ
худро эълон мекарданд. Натиҷа: **725 тест сабз** буд, вале endpoint-и ВОҚЕИИ
`GET /api/v1/construction/projects/<uuid>/wbs/` дар production
`AttributeError: 'ConstructionProjectWbsViewSet' object has no attribute 'list'`
медод — зеро дар `urls.py`-и воқеӣ action-и дигар васл шуда буд. Ҳамин
`manage.py spectacular`-ро низ меафтонд.

Ин АЙНАН синфи камбудии Phase 4.5 буд: ҳар тараф fixture/конфигуратсияи ШАКЛИ
ХУДРО истифода мебурд ва қарордоди байни онҳоро ҳеҷ кас намесанҷид.

Гейти `tests/test_construction_routing.py` ROOT_URLCONF-и воқеиро мегирад ва барои
ҲАР роҳи `construction` месанҷад:

1. роҳ ҳал мешавад (`resolve`, ≥100 pattern);
2. ҳар action-и дар `as_view({...})` эълоншуда дар view ВУҶУД дорад;
3. ҳар action-и навишт иҷозати ошкоро дорад (fail-open манъ);
4. ҳеҷ файли тест `pytest.mark.urls`-ро истифода намебарад.

Он фавран ду камбудии зиндаро гирифт: роҳи `progress` ба action-и мавҷуднабудаи
`retrieve` ишора мекард, ва `milestones` PUT-и БЕ иҷозат мекушод (`status`
тавассути `change-status` идора мешавад).

---

## 3. Ҳашт домен — моделҳо

### 3.1 WBS — `models.py`
`WorkBreakdownNode(InventoryModel)` — дарахти self-referencing (`parent` FK,
`stage` FK nullable, `type`, `sequence`, `path`/`depth` барои rollup).
`ConstructionRoleAssignment` — таъини нақш ба гиреҳ. `services_wbs.py` reorder ва
валидатсияи давр (cycle) дорад.

### 3.2 Tasks — `models_task.py`
`ConstructionTask` + `TaskAssignee`, `TaskChecklistItem`, `TaskComment`,
`TaskAttachment`, `TaskFollower`. Ҳолат тавассути `change-status` (на PUT-и хом).

### 3.3 Schedule — `models_schedule.py`
`ScheduleEntry`, `Milestone`, `Dependency` (FS/SS/FF/SF), `Baseline`.
`services_calendar.py` рӯзҳои кориро ҳисоб мекунад.

### 3.4 Progress — `models_progress.py`
`ProgressUpdate`, `Measurement`. `services_rollup.py` пешрафтро аз task → WBS →
stage боло меғелонад (rollup).

### 3.5 Daily reports — `models_daily.py`
`DailyReport` (обу ҳаво, қувваи корӣ, техника, ҳодиса). Celery task-и
`find_missing_daily_reports` набудани онро меёбад.

### 3.6 Inspections/QC — `models_inspection.py`
`Inspection`, `Certificate`. Гардиши тасдиқ (`construction.approve`).

### 3.7 Defects — `models_defect.py`
`Defect` бо гардиши open → in_progress → resolved → verified/closed.

### 3.8 Documents — `models_document.py`
`Document`, `Transmittal`. Ҳамаи файлҳо **private** (`FileObject.is_private=True`).

---

## 4. Қарордодҳои муштарак (аз Discovery)

* **Optimistic locking:** ҳар mutation `expected_version` дорад; занҷир
  `lock_and_check` → `StaleVersion` (409) бо `details.current_version`
  (`apps/common/versioning.py`).
* **Audit:** `audit.record(...)` append-only; дар viewset `_record()`.
* **StatusHistory:** `ConstructionStatusHistory` аз намунаи `_AppendOnlyModel`.
* **Realtime:** `construction.event` дар канали `company.<id>` — ҳамон намунаи
  `broadcast_inventory`, изолятсияи tenant аллакай санҷидашуда.
* **Celery:** ҳама 9 task дар `tasks_maintenance.py`, аммо дар `tasks.py`
  re-export шуда ва ба `EXPECTED_TASKS`-и registry васл шудаанд — вагарна worker
  онҳоро НАМЕБИНАД (доми Phase 3).
