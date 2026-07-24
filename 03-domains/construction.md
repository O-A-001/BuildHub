# Domain: Construction (Иҷрои лоиҳа / сохтмон — график, прогресс, сифат)

> Домени `construction` фазаи **Operations** аст — **НЕ дар MVP (Phase 1)**. Ин ҳуҷҷат
> модел ва қоидаҳоро **ҳозир** сабт мекунад, то истилоҳ ва схема устувор монад ва ҳангоми
> сохтани домен рекор набошад. Аслан бо иерархияи амвол ([`./properties.md`](./properties.md))
> ва графики иҷрои корҳо (WBS: ProjectStage → WorkPackage → Task) кор мекунад.
>
> Истилоҳ — сарчашмаи ягона: [`../GLOSSARY.md`](../GLOSSARY.md) (§6 «Иҷрои лоиҳа / сохтмон»).
> Қарорҳо → [`../DECISIONS.md`](../DECISIONS.md) + [`../14-decisions/`](../14-decisions/).
>
> **Фарқи ҳатмӣ:** **Project (амволӣ) ≠ ProjectStage (сохтмонӣ)**; **Task (сохтмон) ≠
> Activity (CRM)**; **ProjectStage (interval) ≠ Milestone (нуқтаи як лаҳза)**;
> **Contractor (кор) ≠ Supplier (мол)**.

Домени `construction` як Django app дар доираи **modular monolith** аст. Ӯ ба `common`,
`companies` (tenant) ва `properties` вобаста аст (`construction → properties`). Ба домени
`properties` танҳо тавассути **domain events + service layer** дастрасӣ дорад — direct ORM
reach-in манъ (ниг. [dependency rule](../04-architecture/event-architecture.md) ва
[`../DECISIONS.md`](../DECISIONS.md)). Ба `finance`/`sales` бевосита вобаста нест: прогресси
сохтмон **худкор ба Unit.status ё фурӯш таъсир намекунад** (ниг. Decision D-8).

---

## 1. Purpose (Ҳадаф)

Домени Construction ҷавобгӯ аст барои:

1. **График/WBS** (Work Breakdown Structure) — иерархияи қатъии сеқабата:
   **ProjectStage → WorkPackage → Task**, ба Project/Building/Block/Floor/Unit бастамешаванда.
2. **Planned vs actual** — санаҳои ба нақшагирифта, baseline (нусхаи тасдиқшуда) ва санаҳои
   воқеӣ; таҳлили план-факт.
3. **Прогресс (progress)** — фоизи иҷро дар ҳар сатҳ: дастӣ (manual) дар Task-и барг ё
   **derived roll-up** ба WorkPackage/ProjectStage/Building.
4. **Dependency (вобастагӣ)** — робитаҳои пешрафт (FS/SS/FF/SF + lag) байни элементҳои график
   барои муайян кардани тартиб, slack ва паҳншавии таъхир (delay propagation).
5. **Delay detection (ошкори таъхир)** — муқоисаи forecast/actual бо baseline; ошкори
   at-risk/overdue; ҳушдор ба масъулон.
6. **DailyReport (ҳисоботи рӯзона / отчёт прораба)** — воқеаи майдон: корҳо, коргарон,
   масолеҳ, обу ҳаво, Issue.
7. **Сифат ва қабул** — **Inspection (проверка/приёмка)** ва **Issue (замечание/дефект)**
   бо checklist ва натиҷа.
8. **Evidence & approval** — **Media (фото-отчёт)** ҳамчун далел; ProgressUpdate/Inspection/
   DailyReport approval мегузаранд; сабтҳои тасдиқшуда **ledger-like immutable** (сторно, на
   таҳрири хомӯш).

Домен **соҳиби ҳолати иҷрои кор** аст; ҳолати дағали бино (`Building.construction_stage` дар
[`./properties.md`](./properties.md#62-building)) аз ин ҷо тавассути event нав карда мешавад
(D-8), вале модели тафсилӣ ин ҷо мемонад.

---

## 2. Scope (Доира)

> **Муҳим:** тамоми домен **Future (Operations phase)** аст — ниг.
> [`../02-product/modules.md`](../02-product/modules.md#43-construction-future--operations-phase).
> «Дар доира» = доираи домен ҳангоми сохтан; «MVP-lite» ишора мекунад, ки чӣ аввалин навбат
> ва чӣ баъдтар.

**Дар доира (домени construction, вақти иҷро):**

- WBS CRUD: `ProjectStage`, `WorkPackage`, `Task` (иерархияи сеқабата, D-2).
- `Milestone` (нуқтаҳои марзӣ), `Dependency` (робитаҳои пешрафт).
- Planned/baseline/actual санаҳо + re-baseline versioned (`ScheduleBaseline`).
- Progress: manual (Task) + derived roll-up (D-3); `ProgressUpdate` append-only ledger (D-4).
- `DailyReport` (submit → approve), `Issue` (дефект/замечание), `Inspection` (проверка/приёмка).
- `Media` (photo/video/document evidence) — metadata ин ҷо, binary дар object storage
  ([`../04-architecture/files.md`](../04-architecture/file-storage.md)).
- Delay detection (Celery Beat) + notification.
- Read API барои Gantt/schedule + progress board.

**Берун аз доира (ҷудо нигоҳ дор):**

- Booking / Contract / Sale / Payment — [`./bookings.md`](./bookings.md),
  [`./contracts.md`](./contracts.md), [`./finance.md`](./finance.md). Прогресс ба онҳо
  худкор дахл намекунад (D-8).
- Warehouse/StockMovement/MaterialIssue, PurchaseOrder/Supplier — домени `inventory`
  (future, ниг. [`../GLOSSARY.md`](../GLOSSARY.md#7-анбор-ва-таъминот)); ин ҷо танҳо **точки
  интеграции** (MaterialIssue → WorkPackage).
- Employee/HR, Attendance/табель — домени `workforce` (future). Дар DailyReport танҳо
  `crew_count` ва ихтиёран пайванд ба Employee.
- **Handover (сдача-приёмка → Customer)** — ба [`./properties.md`](./properties.md) ва
  Customer Portal мепайвандад; ин ҷо танҳо event `construction.handover.ready` (future).
- **CPM auto-scheduling** (пуроптимизатсияи график, forward/backward pass худкор), BIM,
  4D/5D, Digital Twin, drone survey — **future** ([`../13-future/`](../13-future/)). MVP-lite =
  санаҳои дастӣ + валидатсияи dependency (Decision D-6).
- Cost/EVM тафсилӣ (Earned Value: CPI/SPI бо пул) — future; ин ҷо танҳо schedule-variance
  (фоиз/рӯз), на бюҷети пулӣ.

---

## 3. Actors (Иштироккунандагон)

Нақшҳо — сарчашмаи ягона: [`../02-product/user-roles.md`](../02-product/user-roles.md).

| Actor | Scope | Кор бо Construction |
|---|---|---|
| **Project Manager (роҳбари лоиҳа)** | project | Идораи WBS/график, тасдиқи progress/report, baseline, milestone. |
| **Site Foreman / Прораб (устои майдон)** | project/building | DailyReport, ProgressUpdate (submit), Issue (report), фото. |
| **PTO / Construction Engineer (муҳандиси ПТО)** | project | Сохтани WBS, planned dates, dependency, тасдиқи прогресс/ҳаҷм. |
| **QC Inspector / Технадзор (назорати сифат)** | project/company | Inspection (conduct/sign-off), Issue verify/close. |
| **Contractor (пудратчӣ)** | own work (лимит) | Прогресс/фото аз рӯи Task-и худ (Contractor portal — **future**). |
| **Company Admin** | company | Танзими шаблонҳои stage, checklist, permission, re-baseline approval. |
| **Customer (харидор)** | own unit | Танҳо Handover/милстонҳои оммавии unit-и худ (**future**, portal). |
| **System / Celery** | company (`actor=system`) | Delay sweep, roll-up recompute, milestone check, notification. |

> **Multi-tenancy:** ҳар сатр `company_id` дорад; cross-tenant query = **CRITICAL** манъи
> қатъӣ. Ҳама query аз tenant-scoped base manager мегузарад; `company_id` ҳеҷ гоҳ аз client
> қабул намешавад (аз JWT/membership) — ниг. §14 ва [`../08-security/threat-model.md`](../08-security/threat-model.md).

---

## 4. Definitions (Таърифҳо)

Таърифи каноникӣ → [`../GLOSSARY.md`](../GLOSSARY.md#6-иҷрои-лоиҳа--сохтмон); ин ҷо контексти домен.

- **WBS (Work Breakdown Structure / структураи корҳо)** — тақсими иерархии кор:
  ProjectStage → WorkPackage → Task (сеқабата, D-2).
- **ProjectStage (марҳилаи лоиҳа / этап, стадия строительства)** — блоки калони график,
  фосилаи давомдор (interval): масалан «пойдевор», «каркас», «оростан».
- **WorkPackage (бастаи корӣ / пакет работ)** — гурӯҳи Task-ҳои ба ҳам алоқаманд дар як
  ProjectStage (масалан «деворчинии ошёнаи 3»).
- **Task (вазифа / задача, работа)** — воҳиди хурдтарини иҷрошаванда бо масъул, мӯҳлат,
  ҳолат ва прогресс. **Task ≠ Activity (CRM)**.
- **Milestone (нуқтаи марзӣ / веха, контрольная точка)** — санаи муҳими назоратӣ, **бе
  давомнокӣ** (масалан «санади қабули давлатӣ / акт ввода», «супоридани калид»).
- **Dependency (вобастагӣ / зависимость, связь)** — робитаи пешрафт байни ду элементи
  график: `FS/SS/FF/SF` + `lag`.
- **Baseline (базиси план / базовый план)** — нусхаи тасдиқ ва фикс-кардашудаи график
  (санаҳо); мӯҳтарами муқоисаи план-факт.
- **Planned vs Actual** — `planned_*` = нақшаи ҷорӣ (метавонад тағйир ёбад); `baseline_*` =
  фикс; `actual_*` = воқеӣ; `forecast_*` = пешбинии ҷорӣ.
- **ProgressUpdate (сабти прогресс)** — воқеаи ченкунии иҷро (фоиз/ҳаҷм) бо далел; append-only.
- **DailyReport (ҳисоботи рӯзона / отчёт прораба, суточный отчёт)** — воқеаи майдон дар як рӯз.
- **Issue (масъала/нуқсон / замечание, дефект)** — мушкил/дефекти майдон, ки ислоҳ талаб мекунад.
- **Inspection (санҷиш/қабул / проверка, приёмка)** — санҷиши сифат/қабул бо checklist ва натиҷа.
- **Media (далели медиа / фото-отчёт)** — акс/видео/ҳуҷҷат ҳамчун далел, дар object storage.
- **Schedule variance (SV / отклонение по срокам)** — фарқи иҷрои воқеӣ аз baseline (фоиз ё рӯз).
- **Critical path (роҳи бӯҳронӣ / критический путь)** — занҷири Task-ҳое, ки slack=0 доранд;
  таъхири онҳо → таъхири лоиҳа (MVP-lite ҳисоб намекунад, ниг. D-6/OQ).

---

## 5. Business rules (Қоидаҳои корӣ)

> Reference-и умумӣ: [`../02-product/business-rules.md`](../02-product/business-rules.md).
> Инвариантҳо → [`../05-data/invariants.md`](../05-data/invariants.md).

**BR-CONS-01.** Ҳар сатр `company_id NOT NULL` дорад ва `company_id`-и фарзанд ===
`company_id`-и падар (ProjectStage → WorkPackage → Task) ва === `company_id`-и Project-и
пайваст. Tenant омехта = **CRITICAL** (INV-C8, §14).

**BR-CONS-02.** WBS қатъӣ сеқабата: Task → як WorkPackage; WorkPackage → як ProjectStage;
ProjectStage → як Project (D-2). Иерархияи худдорпайванди (n-level) **манъ**.

**BR-CONS-03.** Ҳар элементи график `planned_start ≤ planned_finish`; агар actual вуҷуд
дошта бошад: `actual_start ≤ actual_finish` ва `actual_start` танҳо агар status ≥ `in_progress`
(INV-C3).

**BR-CONS-04.** **Progress:** `progress_pct ∈ [0,100]`. Дар Task-и барг метавонад **manual**
ё аз рӯи ҳаҷм (`quantity`) ё **binary** (аз status) бошад (`progress_method`). Дар
WorkPackage/ProjectStage прогресс **ҳамеша derived** (weighted roll-up) — дастӣ set намешавад
(D-3, INV-C2).

**BR-CONS-05.** Ҳар тағйири прогресс **сатри нав дар `ProgressUpdate`** (append-only)
месозад; таърих таҳрир/нест намешавад — ислоҳ = сатри reversal (сторно) (D-4, INV-C5). Танҳо
ProgressUpdate-и **approved** ба derived roll-up дохил мешавад.

**BR-CONS-06.** Task ба `done` (100%) гузаштан танҳо агар `requires_inspection=false`
**ё** Inspection-и марбут `passed`/`passed_with_remarks` бошад (INV-C6). Task-и дорои Issue-и
`critical`-и кушода ба `done` намегузарад (guard, §7).

**BR-CONS-07.** Task-ро оғоз кардан (`in_progress`) танҳо агар ҳамаи dependency-и навъи
`FS` (finish-to-start)-и он анҷом ёфта бошанд (default hard-constraint) **ё** override бо
`construction.schedule.manage` + reason (BR — soft override, audit-шаванда).

**BR-CONS-08.** `Dependency` граф **бидуни давр (acyclic)** аст; илова кардани яле, ки давр
месозад → рад (INV-C4).

**BR-CONS-09.** **Baseline** тасдиқшуда **immutable** аст; тағйири нақша = сохтани нусхаи
нави `ScheduleBaseline` (versioned), нусхаи кӯҳна нигоҳ дошта мешавад (D-5). План-факт ҳамеша
нисбат ба baseline-и **фаъол** ҳисоб мешавад.

**BR-CONS-10.** `DailyReport` як рӯз/як (project × building) → **як** submitted report
(unique). Пас аз `approved` immutable; ислоҳ = report-и иловагӣ ё reversal бо reason.

**BR-CONS-11.** `Issue`-и `critical`-и safety метавонад кори марбутро **блок** кунад
(`blocks_work=true` → Task/WorkPackage → status `blocked`, §7).

**BR-CONS-12.** `Inspection`-и `failed` **ҳатман** якчанд `Issue` месозад (deficiency list)
ва элементи марбутро ба `done` намегузаронад.

**BR-CONS-13.** `Media` барои ProgressUpdate ва Inspection **ҳатмист**, агар
`evidence_required=true` (танзими Company). Бе далел submit → рад (BR — evidence gate, §12).

**BR-CONS-14.** Milestone `target_date` дорад ва давомнокӣ **надорад**; `reached` танҳо бо
`actual_date` set мешавад (INV-C7). `reached_date > target_date` → milestone `missed` (ё
reached-late) → event.

**BR-CONS-15.** Тағйири ҳолат/прогресс/тасдиқ ҳама аз **service layer** мегузарад; direct
`task.status = x; task.save()` дар домени дигар манъ (BR-CONS-01 паралель ба
[`./properties.md`](./properties.md) BR-9).

---

## 6. Data model (Модели маълумот)

> Каталоги пурраи entity → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md).
> ER-диаграмма → [`../05-data/domain-diagrams/`](../05-data/domain-diagrams/).
> Ҳамаи PK = `UUID`. Ҳамаи ҷадвал `company_id UUID FK→Company NOT NULL` +
> `created_at/updated_at/created_by` доранд (дар зер такрор намешавад). Танҳо field-ҳои калидӣ
> (не DDL-и production).

> **Эзоҳ (нав дар ин домен):** `ProgressUpdate`, `Inspection`, `Media`, `Dependency`,
> `ScheduleBaseline` ҳанӯз дар [`../GLOSSARY.md`](../GLOSSARY.md) ба таври алоҳида сабт
> нашудаанд — бояд ба GLOSSARY §6 ва entity-catalog илова шаванд (**Open Question OQ-1**).

### 6.1 `ProjectStage` (марҳила / этап)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | FK Company | tenant |
| `project_id` | FK Project (properties) | падари ҳатмӣ; scope |
| `building_id` | FK Building null | агар марҳила ба як бино |
| `code` | varchar(50) | machine code (`foundation`, `structure`…), unique per project |
| `name` | varchar(150) | localized (TJ/RU) |
| `order` | smallint | тартиб дар график |
| `planned_start`, `planned_finish` | date | нақшаи ҷорӣ (BR-CONS-03) |
| `baseline_start`, `baseline_finish` | date null | аз baseline-и фаъол (D-5) |
| `actual_start`, `actual_finish` | date null | воқеӣ |
| `forecast_finish` | date null | пешбинии ҷорӣ (delay detection) |
| `status` | enum `WorkStatus` | §6.11 |
| `progress_pct` | numeric(5,2) | **derived** roll-up (BR-CONS-04) |
| `weight` | numeric(8,3) | вазн дар roll-up ба Project (D-3) |
| `maps_building_stage` | enum null | нуқтаи sync бо `Building.construction_stage` (D-8) |
| `row_version` | int | optimistic lock |

### 6.2 `WorkPackage` (бастаи корӣ / пакет работ)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `project_id` | | denormalized project барои scope/фильтр |
| `stage_id` | FK ProjectStage | падар (BR-CONS-02) |
| `building_id`, `block_id`, `floor_id` | FK null | ҷойгиршавӣ (locational scope) |
| `code`, `name` | varchar | |
| `discipline` | enum `Discipline` null | `civil/structure/facade/mep/finishing/landscaping/other` |
| `contractor_id` | FK Contractor null | пудратчии масъул (`inventory`/counterparty, future) |
| `planned_start/finish`, `baseline_*`, `actual_*`, `forecast_finish` | date | ниг. §6.1 |
| `status` | enum `WorkStatus` | |
| `progress_pct` | numeric(5,2) | **derived** аз Task-ҳо |
| `weight_basis` | enum `WeightBasis` | `duration/cost/quantity/equal` (D-3) |
| `weight` | numeric(8,3) | вазн дар roll-up ба Stage |
| `planned_qty`, `qty_unit` | numeric / varchar null | ҳаҷми умумӣ (м², м³, дона) |
| `budget_amount`, `currency` | Decimal null / char(3) | барои weight_basis=cost (Decimal, D-4 money rule) |
| `row_version` | int | |

### 6.3 `Task` (вазифа / задача) — барги WBS

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `project_id` | | |
| `work_package_id` | FK WorkPackage | падар (BR-CONS-02) |
| `building_id`, `block_id`, `floor_id`, `unit_id` | FK null | ҷойгиршавӣ; `unit_id` барои корҳои дохили воҳид |
| `code`, `name` | varchar | |
| `assignee_type` | enum | `employee/contractor/crew` (Employee → workforce future) |
| `assignee_id` | UUID null | масъул |
| `planned_start/finish`, `baseline_*`, `actual_*`, `forecast_finish` | date | |
| `planned_duration_days` | smallint | барои weight_basis=duration ва delay |
| `status` | enum `WorkStatus` | §6.11 |
| `progress_method` | enum `ProgressMethod` | `manual/quantity/binary` (BR-CONS-04) |
| `progress_pct` | numeric(5,2) | аз охирин ProgressUpdate-и approved (D-4) |
| `planned_qty`, `done_qty`, `qty_unit` | numeric null / varchar | барои method=quantity |
| `weight` | numeric(8,3) | вазн дар roll-up ба WorkPackage |
| `requires_inspection` | bool | BR-CONS-06 |
| `blocks_work` (derived) | bool | ҳаст Issue-и critical кушода? |
| `row_version` | int | |

### 6.4 `Milestone` (нуқтаи марзӣ / веха)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `project_id` | | |
| `building_id`, `unit_id` | FK null | milestone метавонад ба unit (handover) |
| `code`, `name` | varchar | `state_acceptance`, `keys_handover`… |
| `target_date` | date | нақша |
| `baseline_date` | date null | фикс |
| `actual_date` | date null | вақти воқеан «reached» (INV-C7) |
| `status` | enum `MilestoneStatus` | `pending/reached/missed/cancelled` |
| `is_public` | bool | ба Customer нишон дода шавад (future portal) |
| `linked_stage_id` | FK ProjectStage null | милстон аксар охири як марҳила |

> Milestone **давомнокӣ надорад** — танҳо як сана (BR-CONS-14). Ин фарқи асосии он аз
> ProjectStage (interval) аст.

### 6.5 `Dependency` (вобастагӣ / связь)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `project_id` | | |
| `predecessor_type`, `predecessor_id` | enum + UUID | `stage/work_package/task` |
| `successor_type`, `successor_id` | enum + UUID | |
| `dep_type` | enum `DependencyType` | `FS/SS/FF/SF` |
| `lag_days` | smallint | метавонад манфӣ (lead) |
| `is_hard` | bool | hard = блоки оғоз/анҷом (BR-CONS-07); soft = танҳо тартиб |

**Индексҳо/қоидаҳо:** `(company_id, project_id)`; илова → санҷиши **acyclic** (INV-C4);
predecessor ва successor ҳамон `company_id`/`project_id`.

### 6.6 `ProgressUpdate` (сабти прогресс — append-only ledger)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `project_id` | | |
| `task_id` | FK Task | subject (прогресс дар сатҳи Task сабт мешавад) |
| `reported_pct` | numeric(5,2) null | барои method=manual |
| `reported_qty` | numeric null | барои method=quantity (илова ба done_qty) |
| `delta_qty` | numeric null | ҳаҷми ҳамин ҳисобот (incremental) |
| `method` | enum `ProgressMethod` | snapshot |
| `note` | text | тавзеҳ |
| `status` | enum `ApprovalStatus` | `submitted/approved/rejected/reversed` (D-4) |
| `reverses_id` | FK ProgressUpdate null | барои сторно |
| `reported_by` | FK User | одатан прораб |
| `approved_by` | FK User null | муҳандис/PM |
| `approved_at` | timestamptz null | |
| `reject_reason` | text null | |
| `reported_at` | timestamptz | вақти воқеӣ дар майдон |
| `created_at` | timestamptz | **immutable** — UPDATE/DELETE манъ (INV-C5) |

> Далел (Media) ба ProgressUpdate тавассути `Media.subject=progress_update` мепайвандад
> (BR-CONS-13).

### 6.7 `DailyReport` (ҳисоботи рӯзона / отчёт прораба)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `project_id` | | |
| `building_id` | FK null | одатан як бино |
| `report_date` | date | (project,building,date) unique дар submitted (BR-CONS-10) |
| `weather` | enum `Weather` null | `clear/cloudy/rain/snow/frost/wind/heat` |
| `temp_c` | smallint null | ҳарорат |
| `crew_count` | smallint | шумораи коргарон (Employee link — workforce future) |
| `equipment_note` | text null | техника дар майдон |
| `work_summary` | text | корҳои иҷрошуда |
| `materials_note` | text null | масолеҳ (integration → MaterialIssue, future) |
| `status` | enum `ReportStatus` | `draft/submitted/approved/rejected` |
| `submitted_by` | FK User | прораб |
| `approved_by` | FK User null | PM |
| `blockers` | text null | монеаҳо |

### 6.8 `Issue` (масъала/нуқсон / замечание, дефект)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `project_id` | | |
| `subject_type`, `subject_id` | enum + UUID null | `work_package/task/unit/floor/inspection` |
| `building_id`, `unit_id` | FK null | ҷойгиршавӣ |
| `title`, `description` | varchar/text | |
| `category` | enum `IssueCategory` | `quality/safety/supply/design/schedule/other` |
| `severity` | enum `Severity` | `low/medium/high/critical` |
| `blocks_work` | bool | BR-CONS-11 (critical safety → блок) |
| `status` | enum `IssueStatus` | §6.11 |
| `reported_by` | FK User | |
| `assigned_to` | FK User/Contractor null | масъули ислоҳ |
| `due_date` | date null | мӯҳлати ислоҳ |
| `resolved_by`, `resolved_at` | | |
| `verified_by`, `verified_at` | | технадзор тасдиқ |
| `resolution_note` | text null | |
| `source_inspection_id` | FK Inspection null | агар аз deficiency list (BR-CONS-12) |

### 6.9 `Inspection` (санҷиш/қабул / проверка, приёмка)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `project_id` | | |
| `subject_type`, `subject_id` | enum + UUID | `work_package/task/unit/milestone/building` |
| `type` | enum `InspectionType` | `quality/safety/acceptance/technical_supervision` |
| `checklist_template_id` | FK null | шаблони checklist (Company config) |
| `scheduled_at` | timestamptz null | |
| `conducted_at` | timestamptz null | |
| `inspector_id` | FK User | QC/технадзор |
| `result` | enum `InspectionResult` | `pending/passed/passed_with_remarks/failed` |
| `status` | enum `InspectionStatus` | `scheduled/in_progress/completed/cancelled` |
| `score` | numeric null | агар балл дошта бошад |
| `signoff_by`, `signoff_at` | | имзои қабул |
| `remarks` | text null | |

**`InspectionItem` (сатри checklist):** `inspection_id, code, label, result(pass/fail/na),
comment, media_required(bool)`. Ҳар `fail` → Issue-и марбут (BR-CONS-12).

### 6.10 `Media` (далели медиа / фото-отчёт) ва `ScheduleBaseline`

**`Media`:**

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `project_id` | | |
| `subject_type`, `subject_id` | enum + UUID | `daily_report/progress_update/issue/inspection/task/milestone` |
| `file_id` | FK File | binary дар object storage ([`../04-architecture/files.md`](../04-architecture/file-storage.md)) |
| `media_type` | enum `MediaType` | `photo/video/document/audio` |
| `caption` | varchar null | |
| `taken_at` | timestamptz null | аз EXIF (санҷиши далел) |
| `geo_lat`, `geo_lng` | Decimal(9,6) null | GPS-и акс — анти-фрод (акс воқеан аз майдон?) |
| `uploaded_by` | FK User | |

**`ScheduleBaseline` (нусхаи график, versioned — D-5):**

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `project_id` | | |
| `version` | smallint | version-и афзоянда |
| `name`, `reason` | varchar/text | сабаби re-baseline (ҳатмӣ) |
| `is_active` | bool | танҳо як фаъол ба project |
| `approved_by`, `approved_at` | | |
| `snapshot` | JSONB | санаҳои planned-и ҳама элемент дар лаҳзаи фикс (immutable) |

> **Assumption A-CONS-1:** baseline ҳамчун snapshot (JSONB) + денормализатсияи
> `baseline_start/finish` дар ҳар элемент нигоҳ дошта мешавад — қулай барои query-и план-факт
> бе restore-и snapshot. Алтернатива (сатрҳои baseline-и алоҳида per element per version)
> ҳангоми таҳлили таърихи чуқур беҳтар — Open Question OQ-2.

### 6.11 Enum-ҳои асосӣ

```
WorkStatus       : not_started | in_progress | on_hold | blocked | done | cancelled
MilestoneStatus  : pending | reached | missed | cancelled
ApprovalStatus   : submitted | approved | rejected | reversed        # ProgressUpdate
ReportStatus     : draft | submitted | approved | rejected           # DailyReport
IssueStatus      : open | in_progress | resolved | verified | closed | wont_fix | reopened
IssueCategory    : quality | safety | supply | design | schedule | other
Severity         : low | medium | high | critical
InspectionType   : quality | safety | acceptance | technical_supervision
InspectionResult : pending | passed | passed_with_remarks | failed
InspectionStatus : scheduled | in_progress | completed | cancelled
DependencyType   : FS | SS | FF | SF
ProgressMethod   : manual | quantity | binary
WeightBasis      : duration | cost | quantity | equal
Discipline       : civil | structure | facade | mep | finishing | landscaping | other
MediaType        : photo | video | document | audio
Weather          : clear | cloudy | rain | snow | frost | wind | heat
```

### 6.12 Invariants (муҳим)

| ID | Invariant | Enforcement |
|---|---|---|
| **INV-C1** | WBS занҷир бутун (Task→WP→Stage→Project) | FK + validation ҳангоми create |
| **INV-C2** | `progress_pct ∈ [0,100]`; parent = weighted roll-up (не дастӣ) | service guard + DB CHECK |
| **INV-C3** | `planned_start ≤ planned_finish`; `actual_start ≤ actual_finish` | DB CHECK + serializer |
| **INV-C4** | Dependency граф **acyclic** | cycle-check пеш аз insert (DFS) |
| **INV-C5** | `ProgressUpdate` append-only; approved → immutable | UPDATE/DELETE манъ; сторно = reversal |
| **INV-C6** | Task `done` танҳо агар inspection passed (агар required) | service guard (BR-CONS-06) |
| **INV-C7** | Milestone `target_date` дорад, давомнокӣ надорад; `reached`⇒`actual_date` | serializer + guard |
| **INV-C8** | `company_id` дар тамоми занҷир ва бо Project якхела | tenant-scoped manager + validation |
| **INV-C9** | Media/attachment ҳамон `company_id`; authz пеш аз signed URL | manager scope + files authz |

Пурра → [`../05-data/invariants.md`](../05-data/invariants.md).

---

## 7. Workflow (Ҷараёнҳо ва ҳолатҳо)

### 7.1 WorkStatus — state transition table (Stage/WorkPackage/Task)

| # | From | To | Trigger | Guard | Actor |
|---|---|---|---|---|---|
| W1 | `not_started` | `in_progress` | `start` | dependency FS анҷом (BR-CONS-07) ё override | Foreman/Engineer |
| W2 | `in_progress` | `on_hold` | `hold` | `reason` ҳатмӣ | PM |
| W3 | `on_hold` | `in_progress` | `resume` | — | PM |
| W4 | `in_progress` | `blocked` | ⟵ Issue-и critical `blocks_work` | — | System |
| W5 | `blocked` | `in_progress` | ⟵ Issue resolved/verified | ягон blocking issue нест | System |
| W6 | `in_progress` | `done` | `complete` | progress=100 + inspection passed (BR-CONS-06) | Engineer/PM |
| W7 | `not_started`/`in_progress`/`on_hold`/`blocked` | `cancelled` | `cancel` | ягон фарзанди фаъол/actual нест | PM/Admin |
| W8 | `done` | `in_progress` | `reopen` | permission + reason (rework) | PM/Admin |

**Манъшуда (намуна):** `not_started → done` (бе прогресс), `cancelled → *` (ниҳоӣ ба ҷуз
restore-и алоҳида), `done → cancelled`. Ҳама transition-и номавҷуд → `422`
`construction.status.transition_forbidden`. Диаграмма → [`../05-data/status-transitions.md`](../05-data/status-transitions.md).

### 7.2 ProgressUpdate approval (evidence gate)

```
Foreman: submit ProgressUpdate(reported_pct/qty, media[])   # BR-CONS-13 далел ҳатмӣ агар required
        │  status=submitted
        ▼
Engineer/PM review ──► approve  ──► Task.progress recompute ──► roll-up (WP→Stage→Project)
        │                            emit construction.progress.approved
        └──────────► reject (reason) ──► ProgressUpdate.status=rejected (Task бетағйир)
Correction: reversal ProgressUpdate(reverses_id=…) ──► recompute (D-4, сторно)
```

### 7.3 Inspection & Issue

```
Inspection.scheduled ─► conduct (checklist items pass/fail, media) ─► complete
        ├─ result=passed / passed_with_remarks ─► signoff ─► Task/Milestone eligible → done
        └─ result=failed ─► deficiency list ─► auto-create Issue[]  (BR-CONS-12)

Issue: open ─► in_progress ─► resolved ─► verified (технадзор) ─► closed
        │                               └─(rework fail)─► reopened
        └─ severity=critical & category=safety & blocks_work ─► Task/WP → blocked (W4)
```

### 7.4 Milestone

`pending` → (`actual_date` set) → `reached` (агар `actual_date ≤ target`) ё `missed`/reached-late
(агар `actual_date > target`). `cancelled` — агар scope тағйир ёбад. Event
`construction.milestone.reached`/`.missed` (BR-CONS-14).

### 7.5 DailyReport

`draft` → `submitted` (BR-CONS-10 unique per project×building×date) → `approved`/`rejected`
(PM). Пас аз approved immutable.

---

## 8. Sample stage templates (Марҳилаҳои намунавӣ)

> Ин **шаблони пешфарз** аст (Company метавонад таҳрир кунад). Ҳар stage `code` машинӣ ва
> `name` (TJ/RU) дорад; `maps_building_stage` бо enum-и дағали
> `Building.construction_stage` (foundation/structure/finishing/commissioned дар
> [`./properties.md`](./properties.md#62-building)) мувофиқ мешавад (D-8).

| # | `code` | Ном (TJ) | Русӣ | maps_building_stage |
|---|---|---|---|---|
| 1 | `pre_construction` | Омодагӣ / лоиҳакашӣ | подготовка, ПИР | — |
| 2 | `site_prep` | Корҳои хокӣ / майдон | земляные работы, котлован | foundation |
| 3 | `foundation` | Пойдевор | фундамент | foundation |
| 4 | `structure` | Каркас / монолит | каркас, монолит, коробка | structure |
| 5 | `envelope` | Фасад / берун | фасад, ограждающие конструкции | structure |
| 6 | `mep` | Шабакаҳои муҳандисӣ | инженерные сети (ОВ, ВК, ЭОМ) | finishing |
| 7 | `finishing` | Оростани дохилӣ | внутренняя отделка | finishing |
| 8 | `landscaping` | Ободонӣ | благоустройство | finishing |
| 9 | `commissioning` | Қабул / ба истифода | сдача, ввод в эксплуатацию | commissioned |

Милстонҳои намунавии марбут: `permit_issued` (иҷозати сохтмон), `foundation_done`,
`topping_out` (верхняя отметка), `state_acceptance` (акт ввода / санади қабули давлатӣ),
`keys_handover` (супоридани калид → Customer).

---

## 9. Progress calculation (Ҳисоби прогресс — manual vs derived)

### 9.1 Task (барг)

`progress_method` муайян мекунад:

| method | Ҳисоб | Кай |
|---|---|---|
| `manual` | `progress_pct` аз охирин ProgressUpdate-и **approved** | корҳое, ки ҳаҷми ягона надоранд |
| `quantity` | `progress_pct = clamp(0,100, done_qty / planned_qty × 100)`; `done_qty = Σ approved delta_qty` | корҳои ченшаванда (м², м³, дона) |
| `binary` | `0` агар `status≠done`, `100` агар `done` | корҳои «шуд/нашуд» |

### 9.2 Roll-up (derived — WorkPackage, Stage, Project)

Прогресси падар = **миёнаи вазндор (weighted average)** -и фарзандон:

```
parent.progress = Σ(child.weight × child.progress) / Σ(child.weight)
```

`weight` аз `weight_basis` (D-3):

| basis | `weight` | Trade-off |
|---|---|---|
| `duration` (default) | `planned_duration_days` | оддӣ, вале кори кӯтоҳи гарон ноодилона |
| `cost` | `budget_amount` (Decimal) | ба арзиш одилона; талаб мекунад бюҷет |
| `quantity` | `planned_qty` (агар воҳиди ягона) | физикӣ дақиқ; танҳо ҳамҷинс |
| `equal` | 1 | сода/тахминӣ |

**Recompute:** ҳангоми approve-и ProgressUpdate ё тағйири status/weight → job (Celery)
Task → WorkPackage → Stage → Project → (event ба `properties` барои `Building.construction_stage`)
роҳро боло recompute мекунад. Дар як транзаксия/idempotent.

> **Decision D-3 — прогресс derived roll-up бо manual override танҳо дар барг.**
> **Rationale:** як сарчашмаи ҳақиқат; параметрҳои болоӣ ҳамеша мувофиқ. **Trade-off:** интихоби
> `weight_basis` натиҷаро тағйир медиҳад. **Risk:** weight-и нодуруст → прогресси гумроҳ →
> mitigations: basis намоён, тағйир audit-шаванда, re-baseline. **Alternative (рад шуд):**
> дастӣ дар ҳар сатҳ — зуд, вале ноҳамоҳанг ва бе аудит.

### 9.3 Physical vs schedule progress

`progress_pct` = иҷрои **физикӣ** аст (на аз рӯи вақти гузашта). Прогресси ба нақшагирифта
(planned/earned) алоҳида барои delay ҳисоб мешавад (§10). Ин фарқро дар UI намоён нигоҳ доред
(«60% иҷро, вале 75% вақт гузашт» → таъхир).

---

## 10. Delay detection (Ошкори таъхир — планируемое vs факт)

### 10.1 Ченакҳо

Барои ҳар элементи график:

| Metric | Формула | Маъно |
|---|---|---|
| `days_delay` | `forecast_finish − baseline_finish` (рӯз) | таъхири пешбинишаванда |
| `schedule_slip` | `actual_finish − baseline_finish` (агар done) | таъхири воқеӣ |
| `planned_pct` | иҷрои ба нақшагирифта то `now` (аз planned_start/finish) | earned reference |
| `SV%` | `progress_pct − planned_pct` | манфӣ = ақибмонӣ |
| `is_overdue` | `status≠done AND now > planned_finish` | гузаштаи мӯҳлат |
| `is_at_risk` | `SV% < −threshold` ё `days_delay > 0` | хатари таъхир |

`threshold` Company-configurable (**Assumption A-CONS-2:** default `SV% < −10`).

### 10.2 Delay propagation (паҳншавӣ бо dependency)

Агар элемент таъхир кунад, тавассути `Dependency` (FS/SS/FF/SF + lag) таъхир ба successor-ҳо
паҳн мешавад (forward pass). MVP-lite: ин ҳисоби **forecast** аст, на auto-reschedule-и
planned. Агар занҷир ба `Milestone` расад ва санаро гузаронад → `milestone.missed`.

### 10.3 Sweep (Celery Beat)

- Ҳар шаб (ё ҳар N соат): recompute `forecast_finish`, `SV%`, `is_overdue/is_at_risk`.
- Emit `construction.delay.detected {element, days_delay, on_critical?}` ва notification ба
  PM/Foreman ([`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)).
- **Idempotency:** ҳар элемент барои ҳар threshold-level **як маротиба** огоҳ (флаги
  `delay_notified_level`), то дубора-notification набошад (паралель ба CRM SLA sweep).

> **Decision D-6 — MVP-lite: санаҳои дастӣ + валидатсияи dependency; CPM auto-schedule = future.**
> **Rationale:** механизми пурраи forward/backward pass бо levelling мураккаб аст ва аввалин
> навбат лозим нест; PM санаҳоро дастӣ мегузорад, система тартиб/давр/таъхирро месанҷад.
> **Trade-off:** critical path ва auto-reschedule нест. **Risk:** графики калон дастӣ хато
> дорад → mitigations: dependency validation, delay sweep, warning. **Alternative (рад/future):**
> CPM engine (slack, critical path) — [`../13-future/`](../13-future/).

---

## 11. Dependencies (Вобастагиҳо)

- Навъҳо: `FS` (finish→start, маъмултарин), `SS` (start→start), `FF` (finish→finish),
  `SF` (кам). `lag_days` (метавонад манфӣ = lead).
- `is_hard=true`: guard-и оғоз/анҷом (BR-CONS-07: FS-и hard → successor то анҷоми predecessor
  оғоз намешавад, override бо permission+reason).
- **Cycle detection (INV-C4):** пеш аз insert DFS/topological check; давр → рад
  `construction.dependency.cycle`.
- Cross-project dependency **манъ** (ҳар ду ҳамон `project_id`/`company_id`).
- Мисол (JSON):

```json
{"predecessor": {"type": "task", "id": "T-foundation-pour"},
 "successor":   {"type": "task", "id": "T-structure-lvl1"},
 "dep_type": "FS", "lag_days": 7, "is_hard": true}
```

---

## 12. Evidence & approval (Далел ва тасдиқ)

- **Evidence gate (BR-CONS-13):** агар `Company.evidence_required=true`, ProgressUpdate ва
  Inspection бе ҳадди ақал як `Media` submit намешаванд → `422 construction.evidence_required`.
- **Approval chain:** ProgressUpdate (submit→approve), DailyReport (submit→approve),
  Inspection (conduct→signoff). Танҳо approved/passed ба прогресс/қабул таъсир мекунад.
- **Immutability (ledger-like):** approved ProgressUpdate ва approved DailyReport таҳрир
  намешаванд; ислоҳ = reversal/иловагӣ бо reason (мувофиқи фалсафаи Payment/StockMovement,
  ниг. [`../DECISIONS.md`](../DECISIONS.md)).
- **Anti-fraud (акси майдон):** `Media.taken_at` (EXIF) + `geo_lat/lng` (GPS) метавонанд бо
  ҷойгиршавии лоиҳа муқоиса шаванд (акс воқеан аз майдон?) — **Assumption A-CONS-3:** санҷиш
  тавсиявӣ, дар MVP-lite маҷбурӣ не (Open Question OQ-3).
- **Authorization пеш аз signing:** дастрасӣ ба Media танҳо баъди authz, сипас signed URL
  (private bucket) — [`../04-architecture/files.md`](../04-architecture/file-storage.md), §14.

---

## 13. Permissions (Салоҳиятҳо)

> Матритсаи пурра: [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).
> Формат = `"domain.action"` (RBAC + scope, [`../DECISIONS.md`](../DECISIONS.md)).

| Permission code | Тавсиф | Scope |
|---|---|---|
| `construction.schedule.view` | дидани WBS/Gantt/прогресс | project/company |
| `construction.schedule.manage` | сохтан/таҳрири Stage/WP/Task/Dependency, override | project |
| `construction.baseline.set` | тасдиқи baseline / re-baseline | project (Admin/PM) |
| `construction.task.assign` | таъини масъул | project |
| `construction.progress.report` | submit ProgressUpdate | project/own-work |
| `construction.progress.approve` | тасдиқ/рад ProgressUpdate | project (Engineer/PM) |
| `construction.dailyreport.submit` | сабти DailyReport | project |
| `construction.dailyreport.approve` | тасдиқ DailyReport | project |
| `construction.issue.report` | сохтани Issue | project |
| `construction.issue.resolve` | ислоҳ/закрытие Issue | project |
| `construction.issue.verify` | тасдиқи ислоҳ (технадзор) | project/company |
| `construction.inspection.conduct` | гузаронидани Inspection | project |
| `construction.inspection.signoff` | имзои қабул | project/company |
| `construction.milestone.manage` | Milestone CRUD/reach | project |
| `construction.config.manage` | шаблони stage/checklist/threshold | company (Admin) |

**SoD (ҷудосозии ваколат):** `progress.report` ва `progress.approve` ба нақшҳои гуногун
(прораб submit, муҳандис approve) — то касе прогресси худро худаш тасдиқ накунад (mitigates
progress-inflation, §14). Ҳамин барои `dailyreport.submit/approve` ва
`inspection.conduct/signoff`.

---

## 14. Security (Амният)

> Threat model: [`../08-security/threat-model.md`](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL):** ҳар query аз tenant-scoped base manager; `company_id`
  ҳеҷ гоҳ аз client. Cross-tenant reach-in = хатари №1; тести автоматии scope (§17). Дастрасӣ
  ба элементи tenant-и дигар → `404` (на `403`, то мавҷудият ошкор нашавад — IDOR).
- **Progress/inspection fraud:** SoD (report vs approve, §13); evidence gate (Media); EXIF/GPS
  тавсиявӣ (A-CONS-3); ҳар approve дар `audit_log` бо actor/reason.
- **Media authz:** binary дар private bucket; **authorization пеш аз signed URL**; акси
  Company A ба корбари Company B → `404`. Signed URL кӯтоҳмуддат.
- **Contractor access (future):** пудратчии беруна танҳо Task/WorkPackage-и худро мебинад
  (scope=own-work), ҳеҷ маълумоти молиявӣ/фурӯш; least-privilege.
- **Immutability:** approved ProgressUpdate/DailyReport/baseline таҳрирнашаванда — пешгирии
  бознависии таърих; сторно танҳо бо permission ва reason.
- **Rate-limit:** upload-и Media ва submit-и public/mobile (future foreman app) rate-limited.

---

## 15. Audit (Аудит)

> Формати `audit_log` → [`../DECISIONS.md`](../DECISIONS.md).

Амалҳои ҳатман audit-шаванда (append-only): create/update/delete-и Stage/WP/Task/Dependency/
Milestone, `status_changed`, ProgressUpdate submit/approve/reject/reverse, DailyReport
submit/approve, Issue lifecycle, Inspection conduct/signoff, baseline set/re-baseline,
schedule override (BR-CONS-07). Ҳар сабт: `actor, company, branch, role, action,
entity_type, entity_id, old, new, reason, request_id, ip, user_agent, ts, source`.

`reason` барои: `hold`, `cancel`, `reopen`, `reject`, schedule override, re-baseline —
**ҳатмист**. `ProgressUpdate`/`InspectionItem` ledger паралели махсуси dev-friendly-и
transition-ҳо (мисли `LeadStatusHistory` дар CRM).

---

## 16. Events (Ҳодисаҳо)

> Event bus + шакли умумӣ: [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md).
> WS payload (Gantt/board live): [`../06-api/websocket-events.md`](../06-api/websocket-events.md).
> Cross-domain **танҳо** тавассути event/service (direct ORM reach-in манъ).

**Produced:**

| Event | Кай | Consumers (намуна) |
|---|---|---|
| `construction.stage.started` / `.completed` | status Stage | Gantt(WS), notif, milestone check |
| `construction.task.status_changed` | Task transition | roll-up, board(WS), audit |
| `construction.progress.reported` | ProgressUpdate submit | notif ба approver |
| `construction.progress.approved` | approve | roll-up recompute, dashboard, WS |
| `construction.milestone.reached` / `.missed` | milestone | notif, dashboard, (public portal future) |
| `construction.issue.opened` / `.resolved` / `.closed` | Issue lifecycle | notif, quality dashboard |
| `construction.inspection.passed` / `.failed` | Inspection | Issue auto-create (failed), notif |
| `construction.delay.detected` | delay sweep | escalation, notif, dashboard |
| `construction.building.stage_changed` | roll-up → дараҷаи бино | **`properties`** consume → `Building.construction_stage` (D-8) |
| `construction.handover.ready` | unit тайёр ба супоридан | **future** → Customer Portal / properties |

**Consumed (намуна):** `property.building.created` (seed WBS ихтиёрӣ), `property.unit.created`
(scoping барои finishing tasks). Огоҳиномаҳо → [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md).

Envelope (намуна):

```json
{
  "event": "construction.progress.approved",
  "version": 1,
  "company_id": "…",
  "occurred_at": "2026-07-25T09:12:00Z",
  "request_id": "…",
  "actor": {"type": "user", "id": "…"},
  "data": {"task_id": "…", "work_package_id": "…", "progress_pct": 62.5, "approved_by": "…"}
}
```

> **Атомият:** roll-up ва emit баъд аз commit (transactional outbox) — то прогресси нимкора
> ба дигар домен нарасад.

> **Decision D-8 — прогресси сохтмон бо фурӯш decoupled; `Building.construction_stage` тавассути event.**
> **Rationale:** сохтмон ва фурӯш давраҳои мустақил; drift-и мустақим байни онҳо хатарнок.
> **Trade-off:** дараҷаи бино дар `properties` denormalized ва бо каме таъхир нав мешавад.
> **Risk:** event гум → mitigations: reconciliation job (Celery Beat) `construction_stage`-ро
> бо roll-up муқоиса. **Alternative (рад шуд):** сохтмон бевосита `Unit.status`/`Building`-ро
> тағйир диҳад — вайронкунандаи dependency rule ва хатари coupling.

---

## 17. API considerations (Мулоҳизаҳои API)

> Endpoint-ҳои дақиқ → [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md).
> REST, `/api/v1/`, unified error envelope, drf-spectacular OpenAPI.

Намунаи роҳҳо (ба таври contract, на код):

| Method | Path | Мақсад |
|---|---|---|
| `GET` | `/api/v1/construction/projects/{id}/schedule?view=gantt` | WBS + санаҳо + прогресс (read-model) |
| `POST` | `/api/v1/construction/stages` \| `/work-packages` \| `/tasks` | сохтани WBS |
| `PATCH` | `/api/v1/construction/tasks/{id}` | таҳрир (`If-Match: row_version` → `409`) |
| `POST` | `/api/v1/construction/tasks/{id}:transition` | start/hold/complete/cancel (body: `reason?`) |
| `POST` | `/api/v1/construction/tasks/{id}/progress` | submit ProgressUpdate (`Idempotency-Key`) |
| `POST` | `/api/v1/construction/progress/{id}:approve` \| `:reject` | тасдиқ/рад |
| `POST` | `/api/v1/construction/dependencies` | илова (cycle-check → `422`) |
| `POST` | `/api/v1/construction/daily-reports` | submit (unique per project×building×date) |
| `POST` | `/api/v1/construction/issues` \| `/inspections` | Issue/Inspection |
| `POST` | `/api/v1/construction/baselines` | re-baseline (versioned, `reason` ҳатмӣ) |
| `POST` | `/api/v1/construction/media` | attach (метадата; upload → files, signed) |
| `GET` | `/api/v1/construction/projects/{id}/delays` | at-risk/overdue рӯйхат |

- **Optimistic locking** (`row_version`) барои `PATCH`/`:transition` → `409
  construction.version_conflict`.
- **Idempotency-Key** барои `progress` submit, `:approve`, `media` attach (unsafe repeatable).
- **Pagination:** cursor барои list-ҳои калон (tasks, issues, media).
- **Schedule response** = read-model projection (Gantt cell-ҳои сабук), на entity-и пурра
  (паралели chessboard дар [`./properties.md`](./properties.md#73-chessboard-шахматка--read-model)).
- **Realtime:** прогресс/статус тағйир → WS channel `schedule:{project_id}` барои Gantt live.

---

## 18. Edge cases & Failure scenarios

### 18.1 Edge cases

| # | Ҳолат | Рафтори интизорӣ |
|---|---|---|
| E1 | ProgressUpdate бе Media (evidence required) | Рад: `construction.evidence_required` |
| E2 | Progress derived конфликт бо manual override дар барг | манфиатовар барги ProgressUpdate-и охирини approved; parent derived |
| E3 | Dependency давр месозад | Рад: `construction.dependency.cycle` (INV-C4) |
| E4 | Task `done` вале inspection required кушода | Рад: `construction.inspection_required` (BR-CONS-06) |
| E5 | Ду DailyReport барои як project×building×date | Дуюм рад: `construction.dailyreport.duplicate` |
| E6 | Милстон бо `actual_date > target` | `missed`/reached-late + event |
| E7 | Re-baseline пас аз оғози корҳо | версияи нав; actual нигоҳ, планфакт нисбат ба baseline-и фаъол |
| E8 | Task-и cancelled бо ProgressUpdate-и қаблӣ | ProgressUpdate ledger боқӣ (immutable); progress аз roll-up хориҷ |
| E9 | Issue critical safety блоки WorkPackage | WP → `blocked` то resolve/verify (W4/W5) |
| E10 | Прогресс аз 100 зиёд (qty > planned) | clamp 100; warning «over-quantity»; note дар ProgressUpdate |
| E11 | Reopen Task-и `done` (rework) | иҷозат бо permission+reason; inspection дубора |
| E12 | Building `construction_stage` бо roll-up мувофиқ нест | reconciliation job ислоҳ (D-8) |

### 18.2 Failure scenarios

| # | Нокомӣ | Таъсир | Mitigation |
|---|---|---|---|
| F1 | Event `construction.progress.approved` гум (broker down) | roll-up/дараҷаи бино stale | reconciliation job (Celery Beat) recompute; alert |
| F2 | Double-delivery (at-least-once) | roll-up такрорӣ | consumer idempotent (`event_id` dedup); recompute idempotent |
| F3 | Delay sweep (Celery) down | таъхир огоҳ намешавад | sweep idempotent, catch-up дар restart; monitoring alert |
| F4 | Media upload нимкора (S3 timeout) | Media бе binary | upload-first → attach баъди confirm; orphan cleanup job |
| F5 | `PATCH` version conflict | тағйир гум | `409` → client refetch + retry (INV-C2 паралель) |
| F6 | Cross-tenant filter фаромӯш | **CRITICAL leak** | base manager tenant-scoped + CI gate тест (§17) |
| F7 | Re-baseline ҳангоми recompute | план-факт нодуруст | baseline set атомӣ + snapshot фикс; recompute баъди commit |

---

## 19. Performance (Ҳосилнокӣ)

- **Индексҳо:** `(company_id, project_id, status)` барои board/фильтр; `(work_package_id)`,
  `(stage_id)` барои roll-up; `(company_id, project_id, planned_finish) WHERE status<>'done'`
  барои overdue/delay sweep (partial, арзон); `(subject_type, subject_id)` барои Media/Issue.
- **Roll-up:** incremental (танҳо роҳи боло аз Task-и тағйирёфта), на recompute-и пурраи
  project; кэши Redis `schedule:{project}` бо invalidation дар progress event.
- **Gantt/schedule** = read-model projection + WS delta (мисли chessboard).
- **Delay sweep** partial index → scan-и хурд, на full-table.
- **Cursor pagination** барои tasks/issues/media (метавонанд ҳазорон).
- **N+1:** `select_related`/`prefetch_related` барои WBS tree; агрегати count кэш/counter.
- **Assumption A-CONS-4:** масштаб ~10²–10⁴ task/project; агар 10⁵+ → schedule virtualization
  (Open Question OQ-4).

---

## 20. Testing (Санҷиш)

- **Tenant isolation (CRITICAL):** элементи Company A аз JWT-и Company B → `404`; CI **gate**.
- **WBS integrity (INV-C1):** Task→WP→Stage→Project якхела company/project.
- **State machine (§7.1):** ҳар transition-и иҷозат сабз, ҳар манъшуда `422`.
- **Progress roll-up (D-3):** барги manual/quantity/binary → weighted parent дуруст; approve
  ledger; reversal recompute.
- **Evidence gate (BR-CONS-13):** ProgressUpdate/Inspection бе Media (агар required) рад.
- **Inspection→done (INV-C6):** Task бе inspection passed ба `done` намегузарад.
- **Dependency cycle (INV-C4):** илова кардани давр → рад.
- **Delay detection (§10):** clock-injection — overdue/at-risk level-ҳо, як-маротибагӣ notif.
- **Immutability (INV-C5):** UPDATE/DELETE-и approved ProgressUpdate/DailyReport рад.
- **Event consumers idempotent:** такрори `progress.approved` roll-up-ро дубора намекунад.
- **Reconciliation (D-8):** drift-и `Building.construction_stage` сунъӣ → job ислоҳ + audit.
- **Media authz:** акси tenant-и дигар → `404`; signed URL танҳо баъди authz.

Ниг. [`../11-quality/`](../11-quality/).

---

## 21. Risks & Decisions summary

| ID | Қарор / Хатар | Rationale | Trade-off | Risk (mitigation) | Alternative (рад) |
|---|---|---|---|---|---|
| **D-1** | Construction = Operations phase (модел ҳозир, сохт баъд) | устувории луғат/схема | value дертар | rework агар модел нодуруст → review бо экспертони майдон | сабт накардан (истилоҳ ноустувор) |
| **D-2** | WBS сеқабатаи қатъӣ (Stage→WP→Task) | сода, roll-up пешбинишаванда | камтар фасеҳ аз n-level | графики мураккаб → WorkPackage-ҳои иловагӣ | activity tree (MS-Project) — мураккаб |
| **D-3** | Progress derived + manual танҳо барг | як сарчашмаи ҳақиқат | интихоби weight_basis | weight нодуруст → basis намоён + audit | дастӣ дар ҳар сатҳ (ноҳамоҳанг) |
| **D-4** | ProgressUpdate append-only ledger | аудит/ихтилоф | ҳаҷм | query гарон → snapshot дар Task | таҳрири мустақим (бе аудит) |
| **D-5** | Baseline versioned immutable | план-факт фикс | нигоҳдорӣ | re-baseline зиёд → approval-gated | бе baseline (муқоиса ноаён) |
| **D-6** | MVP-lite: dependency validation, CPM = future | мураккабии CPM ҳозир не | бе critical path/auto-reschedule | графики дастӣ хато → validation+delay sweep | CPM engine ҳозир (гарон) |
| **D-8** | Construction↔Sales decoupled; Building stage тавассути event | давраҳои мустақил | denormalized stage | event гум → reconciliation | тағйири мустақими Unit/Building (coupling) |
| **R-1** | Cross-tenant leak | — | — | **CRITICAL** → isolation CI gate | — |
| **R-2** | Progress inflation (fraud) | — | — | SoD + evidence + audit | — |

Қарорҳои платформа → [`../DECISIONS.md`](../DECISIONS.md), ADR → [`../14-decisions/`](../14-decisions/).

---

## 22. Assumptions (Фарзияҳо)

> Сарчашмаи ягона: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md). Ин ҷо ба construction хос.

- **A-CONS-1:** Baseline = snapshot(JSONB) + денормализатсияи `baseline_*` дар ҳар элемент.
- **A-CONS-2:** Delay threshold default `SV% < −10` (Company-configurable).
- **A-CONS-3:** EXIF/GPS санҷиши далел тавсиявӣ, на маҷбурӣ дар MVP-lite.
- **A-CONS-4:** Масштаб ~10²–10⁴ task/project.
- **A-CONS-5:** Weight_basis default = `duration`; Company метавонад ба `cost`/`quantity` иваз кунад.
- **A-CONS-6:** Календари корӣ/иду истироҳат барои давомнокӣ — Company-configurable
  (timezone default `Asia/Dushanbe`, паралели CRM A-CRM-5).

---

## 23. Open questions

> Сарчашмаи ягона: [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

- **OQ-1:** `ProgressUpdate/Inspection/Media/Dependency/ScheduleBaseline`-ро ба GLOSSARY §6
  ва [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) илова кардан.
- **OQ-2:** Baseline snapshot (JSONB) кофист ё сатрҳои baseline per-element per-version лозим?
- **OQ-3:** EXIF/GPS anti-fraud санҷиш маҷбурӣ шавад (ва радиуси иҷозат)?
- **OQ-4:** Ҳадди масштаб (10⁵+ task) → schedule virtualization/partition?
- **OQ-5:** CPM (critical path/auto-reschedule) кай ба roadmap ворид мешавад?
- **OQ-6:** Handover (сдача→Customer) — домени construction ё properties ё workflow алоҳида?
- **OQ-7:** Integration бо `inventory` (MaterialIssue → WorkPackage/Task) — кай ва чӣ гуна?
- **OQ-8:** Contractor portal (дастрасии беруна) — scope ва амният.
- **OQ-9:** Cost/EVM (CPI/SPI бо пул) — ба `finance` ё ин ҷо?

---

## 24. Acceptance criteria (Меъёрҳои қабул)

- [ ] WBS сеқабата (Stage→WP→Task) CRUD; иерархияи n-level рад (D-2).
- [ ] `WorkStatus` transition matrix (§7.1) татбиқ; манъшуда `422`.
- [ ] Progress: barg manual/quantity/binary + derived roll-up (weighted, §9); parent дастӣ set намешавад.
- [ ] `ProgressUpdate` append-only + approval (SoD); reversal = сторно; approved-only ба roll-up.
- [ ] Baseline versioned immutable; план-факт нисбат ба baseline-и фаъол (§10).
- [ ] Delay detection (SV%/days_delay/overdue) + sweep + notif (як-маротибагӣ per level).
- [ ] Dependency (FS/SS/FF/SF+lag) бо cycle-detection (INV-C4) ва FS-guard (BR-CONS-07).
- [ ] DailyReport unique per project×building×date; submit→approve immutable.
- [ ] Issue lifecycle + Inspection (fail → auto Issue); Task `done` бо inspection guard (INV-C6).
- [ ] Media evidence gate (BR-CONS-13); authz пеш аз signed URL; private bucket.
- [ ] `Building.construction_stage` тавассути event (D-8) + reconciliation; сохтмон↔фурӯш decoupled.
- [ ] **Cross-tenant дастрасӣ имконнопазир** (CI gate тест сабз).
- [ ] Ҳамаи амалҳои муҳим дар `audit_log` бо `reason` (§15).

---

### Ҳуҷҷатҳои алоқаманд

- Истилоҳот: [`../GLOSSARY.md`](../GLOSSARY.md) (§6 сохтмон)
- Амвол (Project/Building/Unit, construction_stage): [`./properties.md`](./properties.md)
- CRM: [`./crm.md`](./crm.md) · Clients: [`./clients.md`](./clients.md) · Companies/Branch: [`./companies.md`](./companies.md)
- Модулҳо (construction=future): [`../02-product/modules.md`](../02-product/modules.md)
- Roles/Permissions: [`../02-product/user-roles.md`](../02-product/user-roles.md) · [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md)
- Business rules: [`../02-product/business-rules.md`](../02-product/business-rules.md) · Notifications: [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md) · Reports: [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md)
- Entities: [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) · Transitions: [`../05-data/status-transitions.md`](../05-data/status-transitions.md) · Invariants: [`../05-data/invariants.md`](../05-data/invariants.md)
- API: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) · Errors: [`../06-api/errors.md`](../06-api/errors.md) · WS events: [`../06-api/websocket-events.md`](../06-api/websocket-events.md)
- Events arch: [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) · Files/storage: [`../04-architecture/files.md`](../04-architecture/file-storage.md)
- Security: [`../08-security/threat-model.md`](../08-security/threat-model.md) · Quality: [`../11-quality/`](../11-quality/)
- Decisions: [`../DECISIONS.md`](../DECISIONS.md) · ADRs: [`../14-decisions/`](../14-decisions/) · Assumptions: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md) · Open questions: [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
- Future (CPM/BIM/Handover): [`../13-future/`](../13-future/)
