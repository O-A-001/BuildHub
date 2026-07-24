# Domain: Tasks & Daily Reports (Вазифаҳо ва ҳисоботҳои рӯзона)

> Домени `operations.tasks` — идоракунии **вазифаҳо (Task / задачи)** ва
> **ҳисоботҳои рӯзонаи объект (DailyReport / ежедневный отчёт по объекту)**.
>
> **Марҳила:** Ин домен ба **Phase 2 — Operations** тааллуқ дорад, на ба MVP
> (Phase 1 = BuildHub Core). Вале он **API-first** тарҳрезӣ мешавад, то ҳангоми
> омадани **Flutter mobile (future)** ҳамон API-ро истифода барад ва **offline sync**-и
> кории саҳроӣ имконпазир гардад (ниг. §16). Assumption A-OPS-0 (санҷиши roadmap лозим:
> [`../12-roadmap/roadmap.md`](../12-roadmap/master-roadmap.md)).
>
> Истилоҳот — сарчашмаи ягона: [`../GLOSSARY.md`](../GLOSSARY.md).
> Қарорҳо → [`../DECISIONS.md`](../DECISIONS.md). Дар доираи **modular monolith**
> ин домен ба `common`, `company`, `identity`, `property` вобаста аст ва бо
> дигар домен **фақат тавассути service layer + domain events** ҳамкорӣ мекунад —
> direct ORM reach-in **манъ** (ниг. [`../04-architecture/system-architecture.md`](../04-architecture/system-context.md)).

> **Ҳушдори терминологӣ (муҳим).** **Task**-и ин домен ≠ **Activity**-и CRM.
> - CRM **Activity** (навъи `task`) = ёддошти сабуки follow-up дар воронкаи фурӯш,
>   ба Lead/Client баста, дар домени [`./activities.md`](./crm.md).
> - **Task**-и ин домен = воҳиди кории **оперативӣ/саҳроӣ** (наряд/задание), ки
>   метавонад ба ҳар entity (Project, Unit, Client, Contract…) ё ба ҳеҷ чиз баста
>   бошад, дорои checklist, comment, attachment, тайинот ва мӯҳлат.
>
> Агар дар оянда ин ду ба ҳам оянд — ниг. **OQ-OPS-1**. Ҳозир **ҷудо** нигоҳ дошта мешаванд.

---

## 1. Purpose (Ҳадаф)

Домени Tasks & Daily Reports ду вазифаи оперативиро иҷро мекунад:

1. **Task management** — сохтан, тайин кардан (assignment), пайгирӣ ва пӯшидани
   вазифаҳои корӣ дар дохили як **Company (ширкат)**: аз "занг ба муштарӣ" то
   "санҷиши сифати кор дар объект" ё "punch-list пеш аз супоридани калид".
2. **Daily site reporting** — сабти **ҳисоботи рӯзона** аз ҷониби масъулони объект
   (прораб/foreman, site manager): чӣ кор шуд, чанд коргар буд, кадом масолеҳ,
   кадом монеаҳо/ҳодисаҳо, бо суратҳо — ва **тасдиқи (approval)** он аз ҷониби роҳбар.

Ҳадафи дуюмдараҷа, вале роҳнамо: ин домен **пойгоҳи маълумоти оперативӣ** барои
марҳилаи Operations месозад, ки баъдан ба:
- **Notifications** (мӯҳлат, overdue, approval) → [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md),
- **Reports/analytics** (bordҳо, workload, прогресси объект) → [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md),
- ва **Mobile offline** (§16) хидмат мерасонад.

Домен **соҳиби ҳолати** Task ва DailyReport аст. Ӯ ҳолати Unit/Project-ро **тағйир
намедиҳад** (масалан "unit sold") — ин домени [`./sales.md`](./crm.md)/`property` аст;
Task танҳо метавонад ба онҳо **ишора** кунад (§6 related link).

---

## 2. Scope (Доира)

### Дар доира (In scope — Phase 2 Operations)

- Entity: `Task`, `TaskChecklistItem`, `TaskComment`, `TaskAttachment`,
  `TaskWatcher`, `TaskStatusHistory`, `TaskLabel`, `DailyReport`,
  `DailyReportItem`, `DailyReportAttachment`, `DailyReportReview` (approval history).
- Task lifecycle (`new … done/cancelled`) + **overdue** ҳамчун ҳолати ҳосилшуда (derived).
- Checklist (зерқадамҳо), comments (бо @mention), attachments (файл дар object storage).
- Тайинот (assignment/reassignment), watchers, priority, due date, reminders.
- Task types (general / crm_followup / site_work / inspection / punch_list / document / handover).
- Полиморфӣ **related link** ба ҳар entity (Project/Unit/Client/Contract/Booking/Lead).
- DailyReport per (объект × сана × смена) + workflow-и **approval** (submit → approve/reject).
- **Offline-friendly sync contract** барои Flutter mobile (**future**, §16) — тарҳ ҳозир,
  татбиқ баъдтар.

### Берун аз доира (Out of scope)

- **Full project scheduling** (Gantt, dependency graph, critical path, resource
  leveling) — future ([`../13-future/`](../13-future/)). Ин ҷо танҳо `parent_task_id`-и оддӣ.
- **Timesheet/payroll** (ҳисоби музди меҳнат аз соатҳо) — future; `estimated_hours`/
  `actual_hours` танҳо ҳамчун майдони маълумотӣ, на ҳисоби пул.
- **Cost/бюджети объект** аз ҳисоботи рӯзона → домени [`./finance.md`](./finance.md) (future
  интеграция), ин ҷо танҳо миқдорҳои физикӣ (коргар, масолеҳ) сабт мешаванд.
- **BIM/Digital Twin/drone** прогресс — future.
- CRM follow-up-и сабук ҳамчун Activity — [`./activities.md`](./crm.md) (ҷудо, §Terminology).
- Native mobile app худ — [`../13-future/mobile-flutter.md`](../13-future/mobile-architecture.md);
  ин ҷо танҳо **API/sync contract**.

---

## 3. Actors (Акторҳо)

Нақшҳо ва салоҳиятҳо — сарчашмаи ягона: [`../02-product/user-roles.md`](../02-product/user-roles.md).

| Actor | Scope | Муносибат бо домен |
|---|---|---|
| **Task assignee (иҷрокунанда)** | own-record | Task-и ба худаш тайиншударо мебинад, статус мегузаронад, checklist/comment/attachment илова мекунад. |
| **Task creator / manager** | branch / project | Task месозад, тайин/reassign мекунад, watcher илова, мӯҳлат мегузорад. |
| **Site manager / Foreman (прораб)** | project | DailyReport-и объекти худро месозад ва submit мекунад; Task-и саҳроиро иҷро мекунад. |
| **Construction / Project manager** | project / branch | DailyReport-ро approve/reject мекунад; workload-и объектро мебинад. |
| **Company Admin** | company | Танзими Task types, labels, шаблони checklist, қоидаҳои approval. |
| **Customer** | own (portal) | **Танҳо read** дар мавридҳои маҳдуд (масалан punch-list-и ба Unit-и ӯ бастаро тавассути [`./portal.md`](./clients.md) — Open Question OQ-OPS-5). Одатан ба Task/Report дастрасӣ надорад. |
| **System / Celery** | company (`actor=system`) | overdue sweep, reminder, recurring task generation, sync reconciliation. |
| **Super Admin (platform)** | cross-tenant (операционӣ) | Ҳеҷ гоҳ мазмуни Task/Report-и tenant-ро намебинад ба ғайr аз support-и explicit (ниг. [`../08-security/threat-model.md`](../08-security/threat-model.md)). |

> **Multi-tenancy:** ҳар сатр `company_id` дорад; cross-tenant query = **CRITICAL**,
> манъи қатъӣ. Ҳамаи query аз tenant-scoped manager мегузаранд (ниг.
> [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md)).

---

## 4. Definitions (Таърифҳо)

Танҳо ба ин домен хос; таърифи умумӣ дар [`../GLOSSARY.md`](../GLOSSARY.md).

- **Task (вазифа/наряд)** — воҳиди кории алоҳида бо иҷрокунанда, мӯҳлат ва ҳолат.
  Метавонад ба entity баста ё мустақил бошад.
- **Checklist item (зерқадам)** — қадами хурди дохили Task; барои прогресс ва
  талаботи ҳатмӣ (масалан "сурат гир", "имзо гир").
- **Watcher (нозир)** — корбаре, ки бе иҷрокунанда будан аз тағйироти Task огоҳ мешавад.
- **DailyReport (ҳисоботи рӯзона)** — як сабти расмии кор дар **як объект (project)**,
  барои **як сана** (ва ихтиёран **смена/shift**), ки прораб submit ва роҳбар approve мекунад.
- **DailyReport item (сатри ҳисобот)** — сатри сохтории кори иҷрошуда (навъи кор,
  миқдор, воҳид) дар дохили ҳисобот.
- **Approval (тасдиқ)** — амали расмии қабули DailyReport аз ҷониби approver; баъд аз он
  ҳисобот **immutable** мешавад (§8, §Decision).
- **Overdue (мӯҳлатгузашта)** — ҳолати **ҳосилшуда** (derived), на статуси захирашуда:
  Task-и фаъол бо `due_at < now` (§7.3, §Decision).
- **Offline mutation** — тағйироте, ки дар mobile бидуни шабака сохта шудааст ва баъдтар
  sync мешавад; дорои `client_uuid` барои idempotency (§16).

---

## 5. Business rules (Қоидаҳои корӣ)

> Reference-и умумӣ: [`../02-product/business-rules.md`](../02-product/business-rules.md).
> Инвариантҳо: [`../05-data/invariants.md`](../05-data/invariants.md).

**BR-OPS-01.** Ҳар Task ва DailyReport ҳатман ба як **Company** тааллуқ дорад
(`company_id NOT NULL`). Cross-tenant дидан/тағйир манъ.

**BR-OPS-02.** Ҳар Task ҳатман як **status**-и ҷорӣ дорад (§7.1). Ҳангоми сохтан
= `new` (ё `assigned`, агар дарҳол assignee дошта бошад).

**BR-OPS-03.** Гузариши status танҳо тибқи state table (§7.2). Гузариши манъшуда →
`422 ops.task.transition_forbidden`.

**BR-OPS-04.** **Overdue** захира намешавад ҳамчун status; он аз `due_at`+`status`
ҳосил мешавад (§7.3). Task-и терминалӣ (`done`/`cancelled`) ҳеҷ гоҳ overdue нест.

**BR-OPS-05.** `done` танҳо вақте иҷозат аст, ки **ҳамаи checklist item-ҳои
`is_required=true`** иҷро шуда бошанд (`is_done=true`) — вагарна
`422 ops.task.required_checklist_incomplete` (Assumption A-OPS-2: ин қоида
Company-configurable per Task type).

**BR-OPS-06.** `cancelled` ҳатман `cancel_reason` талаб мекунад. `done`/`cancelled`
= терминалӣ; барои дубора кор → **reopen** (транзисияи алоҳида, permission + reason, audit).

**BR-OPS-07.** Ҳар Task ҳадди ниҳоят **як assignee** дорад. `assignee=NULL` = "unassigned".
Reassignment таърих сабт мекунад (`TaskStatusHistory`/audit) ва reminder-ро reset мекунад.

**BR-OPS-08.** DailyReport **ягона** аст барои `(company_id, project_id, report_date,
shift)` (unique constraint). Кӯшиши дуюм → `409 ops.daily_report.duplicate_for_date`
(ба ҷои он: draft-и мавҷударо кушо/таҳрир кун).

**BR-OPS-09.** DailyReport танҳо дар ҳолати `draft` таҳрирпазир аст. Пас аз `submitted`
муаллиф **таҳрир карда наметавонад** (танҳо approver `reject`/`request_changes` карда
метавонад, то дубора ба draft барояд).

**BR-OPS-10.** DailyReport-и `approved` = **immutable** (record of fact). Ислоҳ танҳо
тавассути **revision (версияи нав)** ё **addendum (замима)** — silent edit **манъ**
(ҳамоҳанг бо принсипи reversal-и [`../DECISIONS.md`](../DECISIONS.md), §Decision D-OPS-3).

**BR-OPS-11.** Approve/reject-и DailyReport-ро **танҳо** корбари дорои `ops.report.approve`
дар scope-и ҳамон project иҷро карда метавонад ва **на муаллифи ҳамон ҳисобот**
(separation of duties) — `403 ops.daily_report.self_approval_forbidden` (Assumption
A-OPS-3: ба Company танзими "self-approve иҷозат" вуҷуд дошта метавонад).

**BR-OPS-12.** Attachment binary дар **object storage** (S3/MinIO), metadata дар Postgres;
дастрасӣ танҳо тавассути **signed URL** ва **authorization пеш аз signing**
(ниг. [`../08-security/file-security.md`](../08-security/file-security.md)).

**BR-OPS-13.** Comment append-only-и мантиқӣ: edit/delete = soft (флаг + таърих),
на нест кардани физикӣ (audit trail).

**BR-OPS-14.** **Offline (future):** ҳар mutation-и mobile `client_uuid` дорад; такрори
ҳамон `client_uuid` → як натиҷа (idempotent). Server timestamp authoritative (§16).

---

## 6. Data model (Модели маълумот)

> Каталоги пурраи entity → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md).
> Ин ҷо танҳо field-ҳои асосӣ + enum. Ҳамаи PK — `UUID` (барои offline — **UUIDv7**,
> client-generatable, ниг. §16). Ҳамаи ҷадвалҳо `company_id UUID FK→Company NOT NULL`
> + `created_at/updated_at` доранд (дар зер такрор намешавад).

### 6.1 `Task`

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK (v7) | client-generatable барои offline |
| `company_id` | FK Company | tenant scope |
| `branch_id` | FK Branch null | ихтиёрӣ (scope) |
| `title` | varchar(200) | ҳатмӣ |
| `description` | text null | markdown-lite |
| `type` | enum `TaskType` | §6.9 |
| `priority` | enum `TaskPriority` | low/normal/high/urgent |
| `status` | enum `TaskStatus` | §7.1 (захирашуда) |
| `is_overdue` | bool (derived) | ҳосилшуда, index-friendly (§7.3) |
| `assignee_id` | FK User null | иҷрокунанда (BR-OPS-07) |
| `assigned_by_id` | FK User null | кӣ тайин кард |
| `assigned_at` | timestamptz null | |
| `created_by_id` | FK User null | null = system/import |
| `due_at` | timestamptz null | мӯҳлат (SLA anchor) |
| `start_at` | timestamptz null | оғози ба нақшагирифта |
| `remind_at` | timestamptz null | reminder (Celery) |
| `related_type` | enum `RelatedEntity` null | polymorphic (§6.2) |
| `related_id` | UUID null | ба ҳамон Company |
| `project_id` | FK Project null | denormalized барои filter/scope |
| `unit_id` | FK Unit null | denormalized барои site tasks |
| `parent_task_id` | FK Task null | subtask (як сатҳ, MVP) |
| `progress_percent` | smallint 0–100 | derived аз checklist ё manual |
| `estimated_hours` | numeric(6,2) null | маълумотӣ (no payroll) |
| `actual_hours` | numeric(6,2) null | маълумотӣ |
| `completed_at` | timestamptz null | ҳангоми done |
| `completed_by_id` | FK User null | |
| `cancel_reason` | text null | ҳатмӣ дар cancelled (BR-OPS-06) |
| `labels` | M2M `TaskLabel` | §6.8 |
| `row_version` | int | optimistic locking |
| `client_uuid` | UUID null | offline dedupe key (§16) |
| `source` | enum `RecordSource` | web / mobile / import / system |

**Индексҳои муҳим:**
`(company_id, assignee_id, status)`,
`(company_id, status, due_at)`,
`(company_id, is_overdue) WHERE is_overdue`,
`(company_id, project_id, status)`,
`(company_id, related_type, related_id)`,
`(company_id, due_at) WHERE status NOT IN ('done','cancelled')` (overdue sweep — partial, арзон),
`(company_id, client_uuid) UNIQUE WHERE client_uuid IS NOT NULL` (offline idempotency).

### 6.2 Polymorphic `related` (муносибат бо дигар entity)

Ба ҷои FK-и алоҳида барои ҳар навъ, як ҷуфт `(related_type, related_id)` истифода мешавад.

`RelatedEntity` enum: `lead | client | project | building | unit | booking | contract |
daily_report | none`.

> **Decision D-OPS-1 — Generic relation vs explicit FKs.**
> **Интихоб:** `(related_type, related_id)` + denormalized `project_id`/`unit_id` барои
> query-ҳои сермаъмул.
> **Rationale:** Task ба ҳар domain баста мешавад; explicit FK барои ҳар навъ = 8+ ستун
> nullable + вобастагии сахти cross-domain (dependency rule-ро вайрон мекунад).
> **Trade-off:** DB-level FK integrity нест (referential integrity дар код/service бояд
> санҷида шавад); JOIN-и мустақим мушкил.
> **Risk:** "dangling" reference агар entity нест шавад → resolver бояд "not found"-ро
> нарм ҳал кунад; orphan cleanup (Celery).
> **Alternative (рад):** (а) Django `GenericForeignKey` — ҳамин идея, вале contenttype-и
> Django cross-app coupling меорад; (б) join table барои ҳар навъ — аз ҳад verbose.
> Барои query-ҳои гарм denormalized `project_id/unit_id` нигоҳ дошта мешавад.

### 6.3 `TaskChecklistItem`

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | |
| `task_id` | FK Task | |
| `text` | varchar(300) | |
| `order` | smallint | тартиб |
| `is_required` | bool | барои BR-OPS-05 |
| `is_done` | bool | |
| `done_by_id` | FK User null | |
| `done_at` | timestamptz null | |
| `client_uuid` | UUID null | offline (§16) |

`progress_percent`-и Task = `round(done_items / total_items × 100)` агар checklist бошад;
вагарна manual. **Commutative:** toggle-и checklist offline-safe (§16).

### 6.4 `TaskComment`

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | |
| `task_id` | FK Task | |
| `author_id` | FK User | |
| `body` | text | markdown-lite |
| `mentions` | UUID[] | user id-ҳо (@mention → notif) |
| `is_edited` | bool | (BR-OPS-13) |
| `edited_at` | timestamptz null | |
| `is_deleted` | bool | soft-delete |
| `deleted_at` | timestamptz null | |
| `client_uuid` | UUID null | offline |

### 6.5 `TaskAttachment`

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | |
| `task_id` | FK Task null | яке аз (task/comment) |
| `comment_id` | FK TaskComment null | |
| `file_id` | FK File | metadata дар домени files/common |
| `kind` | enum | photo / document / audio / other |
| `caption` | varchar(300) null | |
| `uploaded_by_id` | FK User null | |
| `upload_status` | enum `UploadStatus` | pending / uploaded / failed (offline §16) |
| `client_uuid` | UUID null | offline |

> `File` (binary дар object storage, metadata дар Postgres, signed URL) — домени
> файлҳо; ин ҷо танҳо FK. Authorization **пеш аз** signing (BR-OPS-12,
> [`../08-security/file-security.md`](../08-security/file-security.md)).

### 6.6 `TaskWatcher`

`(task_id, user_id, added_by_id, created_at)` — unique `(task_id, user_id)`.
Watcher notif мегирад, вале assignee нест.

### 6.7 `TaskStatusHistory` (append-only)

Ҳар транзисия: `task_id, from_status, to_status, changed_by (or system), reason,
request_id, created_at`. Append-only, edit/delete манъ. Паралели `audit_log` (§19) ва
мувофиқи [`../05-data/status-transitions.md`](../05-data/status-transitions.md).

### 6.8 `TaskLabel`

`(id, company_id, code, name (localized), color)`. M2M бо Task. Company-configurable.

### 6.9 Enums (Task)

```text
TaskType     = general | crm_followup | site_work | inspection |
               punch_list | document | handover | other
TaskPriority = low | normal | high | urgent
TaskStatus   = new | assigned | in_progress | blocked | in_review |
               done | cancelled           # overdue = derived, ниг. §7.3
RecordSource = web | mobile | import | system
UploadStatus = pending | uploaded | failed
```

> Enum-ҳо расман дар [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md);
> ин ҷо намуна.

### 6.10 `DailyReport`

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK (v7) | client-generatable (offline) |
| `company_id` | FK Company | tenant scope |
| `project_id` | FK Project | объекти сохтмонӣ (ҳатмӣ) |
| `building_id` | FK Building null | ихтиёрӣ (объекти калон) |
| `report_date` | date | ҳатмӣ (BR-OPS-08) |
| `shift` | enum `Shift` | day / night / full (default full) |
| `status` | enum `ReportStatus` | §8.1 |
| `author_id` | FK User | прораб/foreman (submit-кунанда) |
| `weather` | enum `Weather` null | clear/cloudy/rain/snow/wind/heat/frost |
| `temperature_c` | smallint null | °C (шароити сохтмон) |
| `workforce_count` | smallint null | шумораи коргарон дар объект |
| `equipment_note` | text null | техника/механизмҳо |
| `materials_note` | text null | масолеҳи қабул/истифодашуда (миқдор, на пул) |
| `work_summary` | text | хулосаи кор (ҳатмӣ ҳангоми submit) |
| `issues` | text null | монеаҳо/blockers |
| `safety_incident_count` | smallint | default 0 |
| `safety_note` | text null | тафсили ҳодиса (агар >0) |
| `submitted_at` | timestamptz null | |
| `approved_at` | timestamptz null | |
| `approved_by_id` | FK User null | (BR-OPS-11) |
| `rejection_reason` | text null | ҳангоми reject/request_changes |
| `revises_report_id` | FK DailyReport null | версияи қаблӣ (revision, D-OPS-3) |
| `revision_no` | smallint | 1, 2, … |
| `row_version` | int | optimistic locking |
| `client_uuid` | UUID null | offline idempotency |
| `source` | enum `RecordSource` | одатан `mobile` |

**Unique:** `(company_id, project_id, report_date, shift) WHERE status <> 'void'`
(BR-OPS-08). **Индексҳо:** `(company_id, project_id, report_date)`,
`(company_id, status, submitted_at)`, `(company_id, author_id, report_date)`.

### 6.11 `DailyReportItem` (сатрҳои сохтории кор)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | |
| `report_id` | FK DailyReport | |
| `work_type` | varchar(200) | навъи кор (масалан "бетонрезии эт. 5") |
| `unit_id` | FK Unit null | агар ба воҳиди мушаххас баста |
| `quantity` | numeric(12,3) null | миқдори физикӣ |
| `uom` | varchar(20) null | воҳиди ченак (m², m³, шт/dona…) |
| `note` | text null | |
| `order` | smallint | |

### 6.12 `DailyReportAttachment`

Мисли `TaskAttachment`: `(id, report_id, file_id, kind (photo default), caption,
uploaded_by_id, upload_status, geo_point null, taken_at null, client_uuid)`.
`geo_point`/`taken_at` барои суратҳои объект (site photo) фоиданок (Assumption A-OPS-4:
geotag ихтиёрӣ, privacy-ро ба назар гир).

### 6.13 `DailyReportReview` (append-only — таърихи approval)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | |
| `report_id` | FK DailyReport | |
| `action` | enum | submit / approve / reject / request_changes / reopen / void |
| `actor_id` | FK User (or system) | |
| `comment` | text null | ҳатмӣ дар reject/request_changes |
| `from_status` | enum | |
| `to_status` | enum | |
| `request_id` | varchar | |
| `created_at` | timestamptz | append-only |

### 6.14 Enums (DailyReport)

```text
Shift        = day | night | full
Weather      = clear | cloudy | rain | snow | wind | heat | frost
ReportStatus = draft | submitted | approved | rejected | void
```

---

## 7. Task workflow & status (Воронкаи вазифа)

### 7.1 `TaskStatus` (захирашуда)

| status | Маъно | Терминалӣ? |
|---|---|---|
| `new` | сохта шуд, ҳанӯз assignee нест ё кор нашуд | не |
| `assigned` | ба иҷрокунанда тайин шуд | не |
| `in_progress` | кор оғоз шуд | не |
| `blocked` | интизори чизе (масолеҳ, тасдиқ, вобастагӣ) | не |
| `in_review` | иҷро шуд, интизори санҷиши creator/manager | не |
| `done` | пӯшида (қабулшуда) | **ҳа** |
| `cancelled` | бекор (бо reason) | **ҳа** |

### 7.2 State transition table

Легенда: ✅ иҷозат, — манъ.

| From \ To | assigned | in_progress | blocked | in_review | done | cancelled |
|---|---|---|---|---|---|---|
| **new** | ✅ | ✅ | ✅ | — | —¹ | ✅ |
| **assigned** | ✅(reassign) | ✅ | ✅ | — | —¹ | ✅ |
| **in_progress** | ✅(reassign) | — | ✅ | ✅ | ✅² | ✅ |
| **blocked** | ✅(reassign) | ✅ | — | ✅ | —¹ | ✅ |
| **in_review** | — | ✅(бозгашт) | ✅ | — | ✅ | ✅ |
| **done** (terminal) | — | ✅³ reopen | — | — | — | — |
| **cancelled** (terminal) | ✅³ reopen | ✅³ | — | — | — | — |

- ¹ ба `done` танҳо аз `in_progress`/`in_review` (кор бояд оғоз шуда бошад). Барои
  Task-и бе checklist иҷозат аст, ки `in_progress → done`.
- ² `done` талаб мекунад ҳамаи `is_required` checklist иҷро (BR-OPS-05); вагарна reject.
- ³ **reopen** = транзисияи алоҳида (`ops.task.reopen`), ҳатман `reason`, audit;
  `completed_at/completed_by` тоза мешавад.

> Диаграммаи ҳолат → [`../05-data/status-transitions.md`](../05-data/status-transitions.md).

### 7.3 Overdue — ҳолати ҳосилшуда (derived)

> **Decision D-OPS-2 — Overdue = derived, на status захирашуда.**
> **Интихоб:** `is_overdue` = `status NOT IN ('done','cancelled') AND due_at IS NOT NULL
> AND due_at < now()`. Дар DB `is_overdue` ҳамчун ستуни материализатсияшуда (Celery
> sweep + on-write) барои index/filter нигоҳ дошта мешавад, вале **манбаи ҳақиқат =
> формула**, на статуси мустақил.
> **Rationale:** "overdue" ба ҳар status-и фаъол мувозӣ аст (assigned overdue,
> blocked overdue…). Агар `overdue` як status мебуд, мо information гум мекардем
> (assigned будани онро) ва state machine-и combinatorial мешуд.
> **Trade-off:** формула вобаста ба `now()` аст → барои index-и арзон бояд периодӣ
> material карда шавад (Celery Beat sweep ҳар 15 дақиқа: `WHERE due_at < now AND
> status NOT IN (done,cancelled) AND NOT is_overdue` → set true + event).
> **Risk:** байни sweep-ҳо `is_overdue` каме кӯҳна; барои филтри дақиқ query аз формула
> истифода мешавад, ستун танҳо барои badge/counter.
> **Alternative (рад):** `overdue` ҳамчун status алоҳида — ҳолати аслиро пинҳон мекунад
> ва transition-ро мураккаб мекунад. Ин ҳамон намуна аст, ки CRM барои SLA истифода
> мебарад ([`./crm.md`](./crm.md) §11).

**Overdue escalation:**

| Ҳолат | Шарт | Амал |
|---|---|---|
| Due soon | `due_at − now ≤ remind window` | reminder ба assignee (in-app/push) |
| Overdue L1 | `now > due_at` | badge "overdue", notif ба assignee |
| Overdue L2 | `now > due_at + escalate_after` | notif ба creator/manager |

Idempotency: ҳар Task барои ҳар threshold **як маротиба** огоҳ (`notified_level` дар cache/сатр).

### 7.4 Recurring tasks (такроршаванда)

MVP-и ин домен: `recurrence` (RRULE-lite) ихтиёрӣ; Celery Beat генератори намуна нав
месозад дар due bound. Барои соддагӣ — **Open Question OQ-OPS-2** (RRULE-и пурра лозим?).

---

## 8. DailyReport workflow & approval (Ҳисоботи рӯзона ва тасдиқ)

### 8.1 `ReportStatus` ва гузаришҳо

| status | Маъно | Таҳрирпазир? |
|---|---|---|
| `draft` | дар ҳоли пуркунӣ (муаллиф) | **ҳа** (муаллиф) |
| `submitted` | фиристода, интизори тасдиқ | не (locked) |
| `approved` | тасдиқшуда — **immutable** (record of fact) | **не** |
| `rejected` | рад/бозгашт барои ислоҳ | → draft (муаллиф) |
| `void` | бекоршуда (хато/такрор) | не |

**State transition table:**

| From \ To | submitted | approved | rejected | draft | void |
|---|---|---|---|---|---|
| **draft** | ✅ (submit) | — | — | — | ✅ |
| **submitted** | — | ✅ (approve) | ✅ (reject/request_changes) | — | ✅ |
| **rejected** | ✅ (resubmit) | — | — | ✅ (edit) | ✅ |
| **approved** (terminal) | — | — | — | —¹ | —² |
| **void** (terminal) | — | — | — | — | — |

- ¹ approved таҳрир **намешавад**; ислоҳ = **revision** (D-OPS-3): ҳисоботи нав бо
  `revises_report_id`+`revision_no+1`, ки худ аз draft мегузарад ва дубора approve мешавад.
  Approve-и revision → нусхаи қаблӣ `superseded` (флаг) мешавад, вале нест намешавад.
- ² approved-ро `void` кардан танҳо бо permission-и махсус (`ops.report.void`) + reason +
  audit (масалан ҳисоботи ба объекти нодуруст) — **Open Question OQ-OPS-3** (иҷозат?).

### 8.2 Approval flow (happy path)

```
Прораб (mobile, эҳтимол offline)
   │  draft (пур мекунад: work_summary, workforce, photos, items…)
   ▼
 submit ──► status=submitted, submitted_at set, locked
   │        emit ops.daily_report.submitted → notif ба approver
   ▼
 Approver (project/construction manager)
   ├─► approve ──► status=approved, approved_by/at set, IMMUTABLE
   │              emit ops.daily_report.approved → analytics/reports
   └─► reject/request_changes (reason ҳатмӣ)
           ──► status=rejected → муаллиф edit → resubmit
```

- **Separation of duties (BR-OPS-11):** approver ≠ author (default).
- **SLA-и approval (Assumption A-OPS-5):** агар submitted > N соат бе қарор → notif ба
  роҳбари болотар (escalation), ниг. [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md).

> **Decision D-OPS-3 — Approved report immutable; correction via revision/addendum.**
> **Интихоб:** approved DailyReport ислоҳ намешавад; хато → revision-и нав (нусхаи пурра
> бо истинод ба қаблӣ) ё addendum (attachment-и иловагӣ бо тавзеҳ).
> **Rationale:** ҳисоботи рӯзона **факти таърихӣ** (record of fact) аст, ки метавонад
> асоси act/КС-2, ҳисоббаробаркунӣ ё баҳс шавад; silent edit пас аз тасдиқ = хатари
> бутунии маълумот ва аудит. Ҳамоҳанг бо принсипи **reversal/сторно**-и ledger
> ([`../DECISIONS.md`](../DECISIONS.md), [`../05-data/invariants.md`](../05-data/invariants.md)).
> **Trade-off:** ислоҳи хатои хурд гаронтар (версияи нав); UI бояд "history"-ро равшан диҳад.
> **Risk:** афзоиши сатрҳо (versioning) — mitigation: `superseded` флаг + нишондоди
> "current" дар query.
> **Alternative (рад):** edit бо audit-diff — соддатар, вале бутунии "тасдиқшуда" вайрон
> ва барои ҳуҷҷати расмӣ хатарнок.

---

## 9. Checklist (Зерқадамҳо)

- Ҳар Task метавонад 0..N checklist item дошта бошад; тартиб бо `order`.
- `is_required=true` → шарти пӯшидан (BR-OPS-05).
- **Шаблон (template):** Task type метавонад checklist template дошта бошад (масалан
  `inspection` → "сурат гир", "андоза санҷ", "имзои муштарӣ") — ҳангоми сохтани Task
  copy мешавад (Assumption A-OPS-6: template Company-configurable).
- **Прогресс:** `progress_percent` аз checklist ҳосил; UI progress bar.
- **Offline (§16):** toggle-и item **commutative/idempotent** — ду устройство ҳамон item-ро
  `done` кунанд → натиҷа якхела (last-writer барои `done_by/done_at`, вале `is_done=true`
  устувор).

---

## 10. Comments & mentions (Шарҳҳо ва ишораҳо)

- `TaskComment` ба Task часпида; `@mention` → `mentions[]` → notif ба корбари зикршуда
  (агар дастрасӣ дошта бошад — permission-check пеш аз notif).
- Edit/delete = **soft** (BR-OPS-13): `is_edited/is_deleted`; матни аслӣ дар audit/таърих.
- Attachment метавонад ба comment баста шавад (`comment_id`).
- **Offline:** comment `client_uuid` дорад; append-only → конфликти кам (§16).
- **Security:** mention-и корбари беdastрасӣ ба Task → notif **фиристода намешавад**
  (leak-и мазмун манъ), вале comment сабт мешавад.

---

## 11. Attachments (Замимаҳо / файлҳо)

- Binary → **object storage (S3/MinIO)**, metadata → Postgres (`File` + `*Attachment`).
- Дастрасӣ танҳо тавассути **signed URL** бо мӯҳлати кӯтоҳ; **authorization пеш аз
  signing** (BR-OPS-12; [`../08-security/file-security.md`](../08-security/file-security.md)).
- `kind`: photo/document/audio/other. Барои site photo — `geo_point`, `taken_at`
  (A-OPS-4).
- **Upload flow (web ва mobile):**
  1. Client `POST …/attachments:init` → сервер `file_id` + **presigned PUT URL** медиҳад
     (баъд аз authz).
  2. Client бевосита ба object storage `PUT` мекунад (сервер proxy намекунад).
  3. Client `POST …/attachments:commit` → `upload_status=uploaded`.
- **Offline (§16):** сурат дар device сабт → навбат (queue) → `PUT` ҳангоми шабака →
  `commit`. То commit `upload_status=pending`; DailyReport-ро submit кардан бо upload-и
  нотамом → **Open Question OQ-OPS-4** (иҷозат бо background upload ё блок?).

> **Decision D-OPS-4 — Direct-to-storage (presigned) upload, на proxy.**
> **Rationale:** сурати объект метавонад калон бошад; proxy аз backend = бор ба web
> node + memory. Presigned PUT → бевосита ба storage.
> **Trade-off:** authz дар лаҳзаи `init` тафтиш мешавад, на дар лаҳзаи PUT; presign
> мӯҳлати кӯтоҳ + bucket private.
> **Risk:** "orphan" file (init шуд, commit нашуд) → Celery cleanup-и file-ҳои
> `pending`-и кӯҳна.
> **Alternative (рад):** proxied upload — соддатар барои virus-scan inline, вале
> scalability паст; virus scan = future recommended ([`../08-security/file-security.md`](../08-security/file-security.md)).

---

## 12. Permissions (Салоҳиятҳо)

> Матритсаи пурра: [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).
> Формат = `"domain.action"` (RBAC + scope, [`../DECISIONS.md`](../DECISIONS.md)).

| Permission code | Тавсиф | Scope |
|---|---|---|
| `ops.task.view` | дидан | own / project / branch / company |
| `ops.task.create` | сохтан | branch / project |
| `ops.task.edit` | таҳрир (title/desc/due…) | own(creator) / branch |
| `ops.task.assign` | тайин/ба худ гирифтан | branch / project |
| `ops.task.reassign` | ба дигарон додан | branch |
| `ops.task.transition` | гузариши status | own(assignee) / branch |
| `ops.task.reopen` | terminal → фаъол | branch |
| `ops.task.comment` | шарҳ илова | own / project |
| `ops.task.attach` | замима илова | own / project |
| `ops.task.delete` | soft-delete (хато/spam) | branch (manager) |
| `ops.report.view` | дидани DailyReport | own / project / branch / company |
| `ops.report.create` | сохтан/submit | project (author scope) |
| `ops.report.approve` | approve/reject | project / branch (≠ author) |
| `ops.report.void` | approved/any → void | branch (Admin) |
| `ops.config.manage` | task types, labels, checklist templates | company (Admin) |

**Scope enforcement:** assignee танҳо Task-и `assignee=self` (own) ё дар project/branch-и
худ; manager — branch; Admin — company. Ҳамеша `company_id`-filter (tenant) якум.

---

## 13. Events (Ҳодисаҳо)

> Event bus + шакли умумӣ: [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md).
> WS payload барои frontend: [`../06-api/websocket-events.md`](../06-api/websocket-events.md).
> Cross-domain фақат тавассути event/service (direct ORM reach-in манъ).

| Event | Вақте | Consumers (намуна) |
|---|---|---|
| `ops.task.created` | Task нав | notif (assignee/watcher), analytics |
| `ops.task.assigned` | assignee set/change | notif ба assignee, reminder reset |
| `ops.task.status_changed` | transition | timeline, WS board, analytics |
| `ops.task.overdue` | is_overdue → true (sweep) | escalation, notif |
| `ops.task.commented` | comment нав | notif (mention/watcher/assignee) |
| `ops.task.completed` | done | analytics, related-entity timeline |
| `ops.daily_report.submitted` | submit | notif ба approver, approval SLA |
| `ops.daily_report.approved` | approve | analytics/reports, project progress |
| `ops.daily_report.rejected` | reject/request_changes | notif ба author |
| `ops.daily_report.revised` | revision-и нав approve | analytics (supersede қаблӣ) |

Envelope (намуна):

```json
{
  "event": "ops.daily_report.approved",
  "version": 1,
  "company_id": "…",
  "occurred_at": "2026-07-25T15:04:00Z",
  "request_id": "…",
  "actor": {"type": "user", "id": "…"},
  "data": {"report_id": "…", "project_id": "…", "report_date": "2026-07-25",
           "shift": "full", "approved_by": "…"}
}
```

> Event баъд аз DB commit бароварда мешавад (**transactional outbox**) — то "approved
> event бе approved row" рух надиҳад. Consumer-ҳо **idempotent** бо `event_id`
> (delivery at-least-once).

---

## 14. Validation (Санҷиш)

| Field / қоида | Rule | Error code (envelope) |
|---|---|---|
| Task.title | non-empty, ≤200 | `ops.task.title_required` |
| Task.status transition | тибқи §7.2 | `ops.task.transition_forbidden` |
| Task → done | ҳамаи `is_required` checklist done | `ops.task.required_checklist_incomplete` |
| Task → cancelled | `cancel_reason` мавҷуд | `ops.task.cancel_reason_required` |
| Task.due_at | (агар `start_at`) due ≥ start | `ops.task.due_before_start` |
| Task.assignee | active user, ҳамон company, scope-eligible | `ops.task.assignee_ineligible` |
| Task.related | `related_id` дар ҳамон company | `ops.task.related_cross_tenant` |
| Report submit | `work_summary` non-empty | `ops.daily_report.summary_required` |
| Report unique | (company,project,date,shift) ягона | `ops.daily_report.duplicate_for_date` |
| Report approve | actor ≠ author (default) | `ops.daily_report.self_approval_forbidden` |
| Report reject | `rejection_reason` мавҷуд | `ops.daily_report.reason_required` |
| Report edit | танҳо дар `draft` | `ops.daily_report.not_editable` |
| Optimistic lock | `row_version` мувофиқ | `ops.*.version_conflict` (409) |

Формати хатогӣ — unified error envelope: [`../06-api/errors.md`](../06-api/errors.md).

---

## 15. API considerations (Мулоҳизаҳои API)

> Endpoint-ҳои дақиқ: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md).
> REST, versioned `/api/v1/`, unified error envelope, drf-spectacular OpenAPI.

| Method | Path | Мақсад |
|---|---|---|
| `POST` | `/api/v1/ops/tasks` | сохтан (idempotent: `Idempotency-Key`/`client_uuid`) |
| `GET` | `/api/v1/ops/tasks?assignee=&status=&project=&overdue=&related_type=&related_id=` | рӯйхат (cursor pagination) |
| `GET` | `/api/v1/ops/tasks/{id}` | тафсилот |
| `PATCH` | `/api/v1/ops/tasks/{id}` | таҳрир (`If-Match: row_version`) |
| `POST` | `/api/v1/ops/tasks/{id}:transition` | status (body: `to_status`, `reason?`) |
| `POST` | `/api/v1/ops/tasks/{id}:assign` | assign/reassign |
| `POST` | `/api/v1/ops/tasks/{id}/checklist` / `PATCH .../checklist/{item}` | checklist |
| `POST` | `/api/v1/ops/tasks/{id}/comments` | comment (mention) |
| `POST` | `/api/v1/ops/tasks/{id}/attachments:init` / `:commit` | presigned upload (§11) |
| `POST` | `/api/v1/ops/reports` | draft (idempotent) |
| `PATCH` | `/api/v1/ops/reports/{id}` | таҳрир (танҳо draft, `If-Match`) |
| `POST` | `/api/v1/ops/reports/{id}:submit` | draft → submitted |
| `POST` | `/api/v1/ops/reports/{id}:approve` | submitted → approved |
| `POST` | `/api/v1/ops/reports/{id}:reject` | submitted → rejected (reason) |
| `POST` | `/api/v1/ops/reports/{id}:revise` | approved → revision-и нав (draft) |
| `POST` | `/api/v1/ops/sync` | batch offline sync (push+pull, §16) — **future** |

- **Idempotency-Key** барои ҳамаи POST-и unsafe repeatable (create/submit/approve/
  merge upload) — [`../DECISIONS.md`](../DECISIONS.md). Дар mobile калид = `client_uuid`.
- **Optimistic locking** (`row_version`, `If-Match`) барои PATCH/transition/approve →
  конфликт `409 …version_conflict`.
- **Pagination:** cursor. **Filtering:** `overdue=true`, `status=`, `project=`,
  `related_*` — index-дастгирӣ (§6.1).
- **Realtime:** тағйироти board/approval тавассути WS
  ([`../06-api/websocket-events.md`](../06-api/websocket-events.md)).

---

## 16. Offline-friendly mobile sync (Future — синхронизатсияи офлайн)

> **Статус: FUTURE.** Flutter mobile ва sync engine дар
> [`../13-future/mobile-flutter.md`](../13-future/mobile-architecture.md). Ин ҷо **contract**-и
> тарҳ, ки **ҳозир** ба модели маълумот таъсир мерасонад (то баъдтар migration-и вазнин
> лозим нашавад). Web/API-и ҷорӣ online-only аст.

**Чаро муҳим:** прораб дар объект аксар вақт шабакаи заиф/нест дорад. DailyReport ва
site Task бояд **офлайн сохта/пур** шаванд ва баъдтар sync шаванд, бидуни гум кардани
маълумот ё дубораи он.

### 16.1 Принсипҳои тарроҳӣ (ҳозир татбиқшаванда)

1. **Client-generated UUIDv7 PK.** ID дар device сохта мешавад (time-ordered), пас сатр
   офлайн стабильный identity дорад ва create **idempotent** аст.
2. **`client_uuid` + `Idempotency-Key`.** Ҳар mutation калиди беназир дорад; такрор
   (retry пас аз шабака) → як натиҷа (§6.1 unique index).
3. **Server timestamp authoritative.** `created_at/updated_at` аз сервер; device
   `client_created_at` + `device_id`-ро ҷудо нигоҳ медорад (clock skew-и телефон).
4. **Optimistic concurrency (`row_version`).** Server-authoritative; конфликт → `409` бо
   ҳолати сервер, mobile merge/resolve-ро ба корбар нишон медиҳад.
5. **Commutative children.** Checklist toggle, comment (append), attachment (append) —
   low-conflict; ба ҳам зид нестанд.
6. **Soft-delete tombstones.** Нест кардан = флаг + `deleted_at`, то delta pull онро паҳн кунад.

### 16.2 Sync protocol (эскиз — future)

```
PUSH  POST /api/v1/ops/sync
  body: { device_id, mutations: [
     {op:"create", entity:"task",  client_uuid, data:{…}},
     {op:"update", entity:"task",  id, row_version, patch:{…}},
     {op:"toggle", entity:"checklist_item", id, is_done:true},
     {op:"create", entity:"report", client_uuid, data:{…}},
     … ], last_pull_cursor }
  → per-mutation result: applied | conflict(server_state) | rejected(error)

PULL  (ҳамон ҷавоб ё GET /api/v1/ops/sync?updated_after=<cursor>)
  → changes since cursor (tenant-scoped): upserts + tombstones + new_cursor
```

- **Conflict resolution (Decision D-OPS-5):** **server-authoritative + surface**. Барои
  скалярҳо (status, due, summary) `row_version` mismatch → `conflict` бо ҳолати сервер;
  mobile ба корбар "нусхаи сервер / нусхаи ту"-ро нишон медиҳад. Барои commutative
  children — auto-merge. **Rationale:** DailyReport факти расмист; auto last-write-wins
  метавонад маълумоти approver-ро аз байн барад. **Trade-off:** UX-и merge лозим.
  **Risk:** конфликти зиёд агар як объект аз ду device. **Alternative (рад):** CRDT/full
  offline-first merge — мураккаб, барои record-of-fact номувофиқ; LWW — маълумот гум мекунад.
- **Attachments офлайн:** сурат дар device queue → presigned `PUT` ҳангоми шабака →
  `commit`; то он `upload_status=pending` (§11). DailyReport metadata метавонад пеш аз
  тамом шудани upload sync шавад (OQ-OPS-4).
- **Draft офлайн:** DailyReport `draft` пеш аз submit комилан local буда метавонад;
  submit танҳо ҳангоми шабака (approval флоу online-ро талаб мекунад).

### 16.3 Амният дар офлайн

- **Token:** JWT access кӯтоҳмуддат; офлайн refresh имконнопазир → ҳангоми шабака refresh
  (rotation, [`../08-security/authentication.md`](../06-api/authentication.md)).
  Маълумоти офлайни кэшшуда бо мӯҳлат (TTL) ва ҳангоми logout/дур wipe.
- **Tenant scope:** sync ҳамеша аз tenant-scoped manager; device наметавонад `company_id`-и
  дигарро гирад (аз JWT/membership). Cross-tenant дар sync = **CRITICAL** (§18 тест).
- **Device binding:** `device_id` ба session/device management баста
  ([`../03-domains/accounts-memberships.md`](./accounts-memberships.md)); revoke → sync рад.

### 16.4 Таъсир ба ҳозир (то regret-и migration набошад)

- PK = UUIDv7 (на serial), `client_uuid` unique index, `row_version`, soft-delete +
  `updated_at`-и index-шуда, `source` enum — **ҳозир** ба схема дохил мешаванд.
- `updated_after` cursor endpoint контракт ҳозир ҳифз мешавад (ҳатто агар mobile дертар ояд).

> **Assumption A-OPS-7:** sync engine, conflict UX ва background upload дар Phase 2/3
> тафсил меёбанд; ин ҷо танҳо тарҳи стабилизаторкунандаи схема аст.

---

## 17. Localization & UI notes

- Матни `TaskLabel.name`, `TaskType`, `Weather`, checklist template — localized (TJ/RU);
  enum `code` машинӣ, `name` тарҷумашаванда (i18n package,
  [`../09-frontend/i18n.md`](../02-product/localization.md)).
- **Task board (Kanban аз рӯи status)** — drag-drop = API `:transition` + optimistic UI
  бо `row_version`.
- **My Day / My Tasks** — assignee-scope, overdue сурх, due-soon зард.
- **DailyReport form** — mobile-first (прораб дар объект), суратгирӣ асосӣ; responsive web
  барои approver.
- Санаҳо/вақт бо timezone-и Company (default `Asia/Dushanbe`, A-OPS-8).

---

## 18. Edge cases & Failure scenarios

### 18.1 Edge cases

| # | Ҳолат | Рафтори интизорӣ |
|---|---|---|
| E1 | Task → done бе иҷрои `is_required` checklist | Рад: `ops.task.required_checklist_incomplete` |
| E2 | Reassign ба корбари ғайрифаъол/дигар branch | Рад: `ops.task.assignee_ineligible` |
| E3 | Ду прораб як DailyReport (ҳамон project/date/shift) | Дуюм → `409 duplicate_for_date`, draft-и мавҷударо кушо |
| E4 | Approve аз ҷониби худи author | Рад: `self_approval_forbidden` (default) |
| E5 | Edit-и DailyReport-и approved | Рад: `not_editable`; пешниҳоди `:revise` |
| E6 | Related entity (Unit) нест шуд | resolver "not found"-и нарм; Task боқӣ, badge "link broken" |
| E7 | Mention-и корбари бе дастрасӣ ба Task | comment сабт, notif **не** (leak манъ) |
| E8 | Offline: ҳамон Task ду бор create (retry) | `client_uuid` → як сатр (idempotent) |
| E9 | Offline: ду device status-и ҳамон Task тағйир | `row_version` conflict → surface (D-OPS-5) |
| E10 | Attachment init шуд, commit нашуд | `pending`; Celery cleanup-и orphan |
| E11 | Reopen-и Task-и done | иҷозат бо `ops.task.reopen`+reason; `completed_*` тоза |
| E12 | DailyReport submit бо upload-и нотамом | OQ-OPS-4 (block ё background) |

### 18.2 Failure scenarios

| # | Нокомӣ | Таъсир | Mitigation |
|---|---|---|---|
| F1 | Celery down → overdue sweep не | badge overdue дер | sweep idempotent, catch-up дар restart; alert; filter аз формула то ҳол дуруст |
| F2 | Reminder дубл (at-least-once) | notif такрорӣ | `notified_level`/idempotent consumer бо `event_id` |
| F3 | Approve атомият вайрон (status approved, event не) | consumer намедонад | як DB транзаксия + outbox; тести invariant |
| F4 | Presigned upload orphan | file-и партов дар storage | cleanup-и `pending`-и кӯҳна (Celery) |
| F5 | Offline sync batch қисман кор | ҳолати номуайян | per-mutation result (applied/conflict/rejected); retry-и танҳо нокомҳо |
| F6 | Clock skew-и телефон | санаи хато | server timestamp authoritative; `client_created_at` ҷудо |
| F7 | Cross-tenant filter фаромӯш (аз ҷумла sync) | **CRITICAL leak** | base manager tenant-scoped; тести автоматии scope (§20) |

---

## 19. Security & Audit (Амният ва аудит)

> Threat model: [`../08-security/threat-model.md`](../08-security/threat-model.md).
> Audit format: [`../DECISIONS.md`](../DECISIONS.md), [`../08-security/audit-logging.md`](./audit.md).

**Security:**
- **Tenant isolation (CRITICAL):** ҳар query (аз ҷумла `/ops/sync`) аз tenant-scoped
  manager; ҳеҷ endpoint `company_id`-ро аз client қабул намекунад (аз JWT/membership).
- **Authorization пеш аз амал:** transition/assign/approve/attach — permission-check пеш
  аз side-effect; approve ≠ author (BR-OPS-11).
- **Файл:** private bucket + signed URL, authz пеш аз signing (§11); virus scan = future
  recommended.
- **PII/site photo:** сурати объект метавонад чеҳра/маълумоти шахсӣ дошта бошад → дастрасӣ
  scope-only, export бо permission + audit; geotag ихтиёрӣ (A-OPS-4).
- **Mention:** notif танҳо ба корбари дорои дастрасӣ (E7).

**Audit (append-only `audit_log`):** амалҳои audit-шаванда: task create/edit/transition/
assign/reopen/delete, checklist required-toggle, comment edit/delete, attachment add/delete,
report submit/approve/reject/revise/void, export. Ҳар сабт: `actor, company, branch, role,
action, entity_type ('task'|'daily_report'|…), entity_id, old, new, reason, request_id,
ip, user_agent, ts, source`. `TaskStatusHistory` ва `DailyReportReview` = view-и
dev-friendly-и transition-ҳо, паралели audit.

---

## 20. Testing (Санҷиш)

- **Unit:** transition matrix-и Task (§7.2 — ҳама from→to), ReportStatus (§8.1),
  required-checklist enforcement (BR-OPS-05), overdue formula (§7.3).
- **Property/invariant:** "done ⇒ required checklist complete", "cancelled ⇒ reason",
  "approved ⇒ immutable (edit rejected)", "report unique per (project,date,shift)".
- **Separation of duties:** author approve → `403` (BR-OPS-11).
- **Concurrency:** two-writer `row_version` conflict (transition + PATCH), overdue sweep
  idempotency, presigned commit race.
- **Idempotency:** дубораи `POST tasks`/`reports`/`:submit`/`:approve` бо ҳамон key →
  як натиҷа; **offline** `client_uuid` дубл.
- **Tenant isolation (CRITICAL):** корбари Company A ба Task/Report/**sync**-и Company B →
  `404`. CI **gate**.
- **Offline sync (future):** batch push бо conflict/applied/rejected; tombstone pull;
  clock-skew; presigned upload offline queue.

---

## 21. Performance (Ҳосилнокӣ)

- Индексҳои §6.1/§6.10 барои board (status), overdue sweep (partial), project workload,
  related lookup, sync cursor.
- **Overdue sweep:** partial index → scan-и хурд; material `is_overdue` барои badge/counter.
- **Board query:** cursor + `status`/`project` filter; count-и сутун cached (Redis TTL кӯтоҳ).
- **Attachments:** presigned direct upload → backend proxy намекунад (D-OPS-4).
- **Sync delta:** `updated_after` cursor + index дар `(company_id, updated_at)`; батч-и маҳдуд.
- **Related resolver:** batch-fetch аз рӯи `related_type` (N+1-ро пешгирӣ).

---

## 22. Risks (Хатарҳо)

| Хатар | Эҳтимол/Таъсир | Mitigation |
|---|---|---|
| Cross-tenant leak (аз ҷумла sync) | паст/**CRITICAL** | base manager scope + CI gate тест (§20) |
| Overlap-и Task ва CRM Activity → нофаҳмӣ | миёна/миёна | таърифи қатъӣ (§Terminology), OQ-OPS-1 |
| Offline sync конфликт → маълумоти approval гум | паст/баланд | server-authoritative + surface (D-OPS-5), immutable approved (D-OPS-3) |
| Approved report silent edit | паст/баланд | immutability + revision (D-OPS-3), audit |
| Presigned upload orphan/abuse | миёна/паст | cleanup, short TTL, private bucket, size limit |
| Overdue sweep миссшавӣ (Celery) | миёна/миёна | catch-up idempotent + monitoring alert |
| Scope creep → full scheduling дар MVP | миёна/миёна | out-of-scope равшан (§2), future ([`../13-future/`](../13-future/)) |

---

## 23. Assumptions (Фарзияҳо)

> Сарчашмаи ягона: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md). Ин ҷо танҳо ба домен хос.

- **A-OPS-0:** Ин домен = Phase 2 (Operations), на MVP; санҷиши roadmap лозим.
- **A-OPS-2:** "Required checklist барои done" Company-configurable per Task type.
- **A-OPS-3:** Separation of duties (approver ≠ author) default; Company метавонад
  "self-approve"-ро фаъол кунад.
- **A-OPS-4:** Geotag/`taken_at` барои site photo ихтиёрӣ; privacy-ро ба назар гир.
- **A-OPS-5:** Approval SLA (submitted > N соат) → escalation; N Company-configurable.
- **A-OPS-6:** Checklist template per Task type Company-configurable.
- **A-OPS-7:** Sync engine/conflict UX/background upload дар Phase 2/3 тафсил меёбанд.
- **A-OPS-8:** Timezone-и default = `Asia/Dushanbe`; business hours Company-configurable.

---

## 24. Open questions

> Сарчашмаи ягона: [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

- **OQ-OPS-1:** Task (ин домен) ва CRM Activity-task оянда ба ҳам оянд ё ҷудо монанд?
- **OQ-OPS-2:** Recurring task — RRULE-и пурра лозим ё преset-ҳои содда?
- **OQ-OPS-3:** Approved DailyReport-ро `void` кардан кай/бо кӣ иҷозат?
- **OQ-OPS-4:** DailyReport submit бо upload-и нотамом — блок ё background upload?
- **OQ-OPS-5:** Customer (portal) punch-list-и Unit-и худро мебинад/тасдиқ мекунад?
- **OQ-OPS-6:** DailyReport ба act/КС-2/finance пайваст мешавад (Phase 2 интеграция)?
- **OQ-OPS-7:** Site photo retention/anonymization (муддат, чеҳра)?

---

## 25. Acceptance criteria (Меъёрҳои қабул)

- [ ] Task сохтан/тайин/transition (§7.2) кор мекунад; transition-и манъшуда `422`.
- [ ] `done` бе `is_required` checklist рад мешавад; `cancelled` бе reason рад.
- [ ] `overdue` дуруст ҳосил (derived) + sweep badge/notif, як-маротибагӣ per threshold.
- [ ] Checklist/comment(mention)/attachment (presigned) кор мекунанд; comment/mention
      leak-safe (E7).
- [ ] DailyReport ягона per (project,date,shift); draft edit; submit lock.
- [ ] Approval: submit → approve/reject; approver ≠ author (default); reject reason ҳатмӣ.
- [ ] Approved report **immutable**; ислоҳ танҳо тавассути `:revise` (revision).
- [ ] Optimistic lock (`row_version`) конфликтро `409` медиҳад.
- [ ] **Cross-tenant дастрасӣ имконнопазир** (аз ҷумла `/ops/sync`) — CI gate сабз.
- [ ] Схема offline-ready: UUIDv7 PK, `client_uuid` unique, `row_version`, soft-delete,
      `updated_after` cursor (§16.4) — ҳозир мавҷуд.
- [ ] Ҳамаи амалҳои муҳим дар `audit_log` + `TaskStatusHistory`/`DailyReportReview`.

---

### Ҳуҷҷатҳои алоқаманд
- Истилоҳот: [`../GLOSSARY.md`](../GLOSSARY.md) · CRM Activity (ҷудо): [`./activities.md`](./crm.md)
- Domain-ҳо: [`./crm.md`](./crm.md) · [`./clients.md`](./clients.md) · [`./properties.md`](./properties.md) · [`./sales.md`](./crm.md) · [`./finance.md`](./finance.md) · [`./portal.md`](./clients.md) · [`./accounts-memberships.md`](./accounts-memberships.md) · [`./companies.md`](./companies.md)
- Roles/Permissions: [`../02-product/user-roles.md`](../02-product/user-roles.md) · [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md)
- Business rules: [`../02-product/business-rules.md`](../02-product/business-rules.md) · Reports: [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md) · Notifications: [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)
- Entities: [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) · Transitions: [`../05-data/status-transitions.md`](../05-data/status-transitions.md) · Invariants: [`../05-data/invariants.md`](../05-data/invariants.md)
- API: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) · Errors: [`../06-api/errors.md`](../06-api/errors.md) · WS events: [`../06-api/websocket-events.md`](../06-api/websocket-events.md)
- Architecture: [`../04-architecture/system-architecture.md`](../04-architecture/system-context.md) · Multi-tenancy: [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md) · Events: [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md)
- Security: [`../08-security/threat-model.md`](../08-security/threat-model.md) · Files: [`../08-security/file-security.md`](../08-security/file-security.md) · Auth: [`../08-security/authentication.md`](../06-api/authentication.md) · Audit: [`../08-security/audit-logging.md`](./audit.md)
- Future mobile/offline: [`../13-future/mobile-flutter.md`](../13-future/mobile-architecture.md)
- Decisions: [`../DECISIONS.md`](../DECISIONS.md) · Assumptions: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md) · Open questions: [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
