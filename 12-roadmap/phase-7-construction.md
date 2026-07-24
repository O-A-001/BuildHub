# Phase 7 — Construction Operations (иҷрои сохтмон)

> Ҷузъи `12-roadmap`. Ин ҳуҷҷат **як марҳилаи роадмап**-ро (Phase 7) ба тафсил медиҳад: objective, scope, вобастагиҳо, deliverable-ҳо ва **релизҳои хурд (increments)**.
>
> Тартиби умумӣ → [master-roadmap.md](./master-roadmap.md) · Сарҳади MVP → [../00-vision/scope.md](../00-vision/scope.md) · Тасмимҳо → [../DECISIONS.md](../DECISIONS.md)
>
> **Домейн-манбаъ (source of truth, link — не такрор):** [../03-domains/construction.md](../03-domains/construction.md) · [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md). Ин файли роадмап **тартиб ва таҳвил**-ро идора мекунад; тафсилоти домейн (data model-и пурра, ҳама edge case) дар ҳуҷҷатҳои домейн зиндагӣ мекунад.

> **Ҳушдори scope.** BuildHub Phase 1 (маҳсулот) = **Core / MVP**. Ҳамаи мазмуни ин файл **берун аз MVP** аст ва танҳо **баъд аз GA (Phase 6)** сохта мешавад (→ [master-roadmap.md §4](./master-roadmap.md), [../00-vision/scope.md Anti-scope](../00-vision/scope.md)). Терминҳо аллакай дар GLOSSARY бо тамғаи `[Later]` сабтанд → [../GLOSSARY.md](../GLOSSARY.md).

> **Эзоҳ дар бораи ҳамоҳангсозӣ бо master-roadmap.** Дар [master-roadmap.md §4](./master-roadmap.md) Phase 7 ба таври хулоса «Estimates · Progress · Supplier/tender» номида шудааст. Ин файл **қисми Construction Operations tracking**-ро (Stages, tasks, daily reports, progress, issues) тафсил медиҳад. **Estimates (смета)**, **Supplier/tender** ва **анбор/таъминот** домейнҳои алоҳидаанд ва дар ин файл **берун аз scope**-анд (→ [Out of scope](#3-out-of-scope-берун-аз-scope)). Ҳамоҳангсозии рақамгузории increment-ҳо → [OQ-C1](#16-open-questions).

---

## 1. Objective (мақсад)

Ба ширкати сохтмонӣ (Company=Tenant) додани **системаи пайгирии иҷрои сохтмон дар майдон**: ба нақша гирифтани корҳо (ProjectStage → WorkPackage → Task), сабти **пешрафти воқеӣ** аз майдон (progress %), **ҳисоботи ҳаррӯзаи прораб** (DailyReport) ва бақайдгирии **масъалаҳо/нуқсонҳо** (Issue) — то роҳбарият **вазъи воқеии сохтмонро** дар муқоиса бо нақша бубинад.

Натиҷаи арзишӣ:
- як **ягона манбаи ҳақиқат** оид ба «дар кадом объект чӣ иҷро шудааст ва чанд фоиз»;
- пайванди **plan vs actual** (нақша ба муқобили воқеият) — асос барои огоҳии таъхир;
- **аудити** пурра: кӣ, кай, чиро сабт кард (append-only → [../08-security/audit-policy.md](../08-security/audit-policy.md));
- дата барои Phase 10 (AI: forecast/таъхир-пешбинӣ) — бидуни ин дата AI маъно надорад.

**Ин объекти иҷро (сохтмон) ба объекти фурӯш пайваст, вале ҷудост.** Иерархияи фурӯш `Project→Building→Block→Entrance→Floor→Unit` (→ [../03-domains/properties.md](../03-domains/properties.md)) объекти **каталог/фурӯш** аст; иерархияи иҷро `ProjectStage→WorkPackage→Task` объекти **корҳо** аст. Онҳо тавассути `Project` (ва ихтиёран `Building`) ба ҳам мепайванданд, на якдигарро иваз мекунанд (→ [../GLOSSARY.md](../GLOSSARY.md) `Project ≠ ProjectStage`).

---

## 2. Scope (дар дохили ин марҳила)

| # | Блок | Мазмуни асосӣ |
|---|---|---|
| **S1** | **Stages (ProjectStage)** | Марҳилаҳои калони график (WBS сатҳи 1): пойдевор, қуттисозӣ, оростан. Санаи нақшавӣ (plan start/end), тартиб, ҳолат. |
| **S2** | **Work packages (WorkPackage)** | Гурӯҳи Task дар дохили Stage (WBS сатҳи 2), масалан «деворчинии ошёнаи 3». Ихтиёрӣ — Task метавонад бевосита дар Stage бошад. |
| **S3** | **Tasks (Task)** | Воҳиди хурдтарини иҷро: масъул (Employee/Contractor), мӯҳлат, ҳолат, вобастагӣ (dependency) содда. |
| **S4** | **Progress** | Фоизи иҷро (0–100) дар сатҳи Task; **rollup** (ҷамъбандии) худкор ба WorkPackage → Stage → Project. Plan vs actual. |
| **S5** | **Daily reports (DailyReport)** | Ҳисоботи ҳаррӯзаи прораб: корҳои иҷрошуда, шумораи коргарон, обу ҳаво, масолеҳ (matn/reference), Issue-ҳо, аксҳо (attachment). |
| **S6** | **Issues (Issue)** | Нуқсон/масъалаи майдон: сифат, таъхир, таъминот; масъул, приоритет, ҳолат (open→resolved→closed), пайваст ба Task/DailyReport/Unit. |
| **S7** | **Milestones (сабук)** | Нуқтаҳои назоратии як-лаҳзаӣ дар график (супоридани калид, санади қабул). Танҳо read/plan дар ин марҳила. |
| **S8** | **Realtime + notification** | Push-и вазъ (Channels) ва огоҳӣ дар бораи Issue-и critical / таъхир (→ [../02-product/notification-matrix.md](../02-product/notification-matrix.md), [../06-api/websocket-events.md](../06-api/websocket-events.md)). |

Ҳамаи ин зери **dependency rule**-и modular monolith: `construction` домейни нав, ки танҳо ба `common`, `accounts`, `properties`, `employees` такя мекунад ва cross-domain фақат тавассути service layer + domain events (→ [../04-architecture/modular-monolith.md](../04-architecture/modular-monolith.md)).

---

## 3. Out of scope (берун аз scope)

Ин чизҳо ба Phase 7 **дохил намешаванд** (ё ба increment-и дигар/фазаи дигар мераванд) — то scope creep нашавад:

- **Estimates / смета (BOQ, ҳисоби ҳаҷм ва арзиш)** — домейни алоҳида; дар ин файл танҳо **reference** аз Task ба estimate-line имконпазир (агар мавҷуд бошад), на худи смета.
- **Procurement / tender / RFQ / PurchaseOrder** → [../03-domains/procurement.md](../03-domains/procurement.md), [../03-domains/suppliers.md](../03-domains/suppliers.md).
- **Warehouse / stock / MaterialIssue** (тавозуни анбор, ledger-и масолеҳ) → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md). Дар DailyReport масолеҳ танҳо ҳамчун **матн/миқдори иттилоотӣ** сабт мешавад, на ҳаракати stock.
- **Gantt-и пурраи интерактивӣ бо critical path (CPM), resource leveling** — dependency танҳо содда (finish-to-start); CPM = Later (→ [OQ-C3](#16-open-questions)).
- **Муҳосибот/арзиши воқеӣ (actual cost), EVM (earned value)** — Phase 8/9.
- **Mobile-и офлайн барои прораб** — API mobile-ready аст, вале худи Flutter-app = Phase 9 (→ [master-roadmap.md](./master-roadmap.md) 9.3).
- **BIM / 3D / drone / IoT-датчик** — [../13-future/](../13-future/), ҳеҷ гоҳ дар ин марҳила.
- **Табдили худкори Task→Unit-status** (масалан «Unit тайёр» аз рӯи progress) — dashboard read имконпазир, вале **автоматонии statusи фурӯш дар ин марҳила НЕ** (→ [OQ-C4](#16-open-questions)).

---

## 4. Dependencies (вобастагиҳо)

Phase 7 танҳо **баъд аз GA (Phase 6)** оғоз мешавад. Вобастагиҳои техникӣ:

| Аз | Чаро лозим аст |
|---|---|
| **Phase 1** (Tenancy/RBAC/Audit) | Ҳар сатр `company_id`; permission `construction.*`; audit ҳар mutation → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md), [../08-security/audit-policy.md](../08-security/audit-policy.md) |
| **Phase 2** (Property) | `ProjectStage`/`Task` ба `Project` (ва ихтиёран `Building`/`Unit`) пайваст → [../03-domains/properties.md](../03-domains/properties.md) |
| **`employees`** домейн | Масъули Task/DailyReport = `Employee`; бригада → [../03-domains/employees.md](../03-domains/employees.md) |
| **`contractors`** домейн | Масъул метавонад `Contractor` (субподрядчик) бошад → [../03-domains/contractors.md](../03-domains/contractors.md) |
| **`documents`/File storage** | Аксҳои DailyReport/Issue = attachment (S3/MinIO, signed URL, authz пеш аз signing) → [../04-architecture/file-storage.md](../04-architecture/file-storage.md), [../08-security/file-security.md](../08-security/file-security.md) |
| **`notifications`** | Огоҳии Issue critical/таъхир → [../02-product/notification-matrix.md](../02-product/notification-matrix.md) |
| **Realtime (Channels+Redis)** | Live progress/issue push → [../04-architecture/realtime-architecture.md](../04-architecture/realtime-architecture.md) |
| **Event architecture (outbox)** | `construction.*` event-ҳо → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) |

**Gate-и вуруд (G6→7):** MVP дар GA, security-review баста, tenancy-isolation тестшуда. Пеш аз ин Phase 7 оғоз намешавад.

---

## 5. Deliverables (таҳвилшавандаҳо)

1. Django-app-и нав **`construction`** (модели ProjectStage, WorkPackage, Task, DailyReport, Issue, Milestone; service layer; TenantScopedManager).
2. Migration-ҳо + seed/demo-дата (1 Project бо Stage/Task намунавӣ).
3. REST API `/api/v1/construction/*` (drf-spectacular schema → [../06-api/api-principles.md](../06-api/api-principles.md)).
4. WebSocket-канал(ҳо)-и `construction` (progress/issue) → [../06-api/websocket-events.md](../06-api/websocket-events.md).
5. Domain event-ҳо (outbox) — рӯйхат дар [§10 Events](#10-events).
6. Frontend: экранҳои `web-dashboard` (→ [§9 Screens](#9-screens-экранҳо)).
7. Permission-ҳои нав дар [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) + нақшҳо дар [../02-product/user-roles.md](../02-product/user-roles.md) (Прораб/Foreman, ПТО/Engineer).
8. Сабти entity-ҳо дар [../05-data/entity-catalog.md](../05-data/entity-catalog.md), transition-ҳо дар [../05-data/status-transitions.md](../05-data/status-transitions.md), invariant-ҳо дар [../05-data/invariants.md](../05-data/invariants.md).
9. Тестҳо (unit/integration/E2E) + мустанади QA → [../11-quality/](../11-quality/).
10. ADR-и марҳила (модели progress rollup, dependency-модел) → [../14-decisions/](../14-decisions/).

---

## 6. Database changes (тағйироти базаи додаҳо)

> Схема **тахминӣ** ва барои фаҳмонидан аст (не production DDL). Манбаи ниҳоӣ → [../05-data/entity-catalog.md](../05-data/entity-catalog.md). Ҳар модел `company_id FK→Company` дорад (SHARED DB + SHARED SCHEMA → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)) ва тавассути `TenantScopedManager` филтр мешавад. Money (агар бошад) = `Decimal`, currency-aware → [../03-domains/finance.md](../03-domains/finance.md).

### 6.1 `ProjectStage`
```
project_stage
  id (uuid, pk)
  company_id      fk -> company        (NOT NULL, index)
  project_id      fk -> project        (NOT NULL, index)
  building_id     fk -> building        (NULL — ихтиёрӣ)
  code            varchar               (пайдарпайи ба ширкат хос, unique(company_id, code))
  name            varchar
  sort_order      int                   (тартиби намоиш дар WBS)
  status          enum stage_status
  plan_start      date (NULL)
  plan_end        date (NULL)
  actual_start    date (NULL)
  actual_end      date (NULL)
  progress_pct    numeric(5,2)          (0..100, rollup — computed/cached)
  created_at, updated_at, created_by, updated_by
  UNIQUE(company_id, project_id, code)
  CHECK(plan_end >= plan_start)
```

### 6.2 `WorkPackage`
```
work_package
  id, company_id, project_stage_id fk (NOT NULL, index)
  code, name, sort_order
  status enum stage_status
  plan_start, plan_end, actual_start, actual_end
  progress_pct numeric(5,2)  (rollup аз Task)
  UNIQUE(company_id, project_stage_id, code)
```

### 6.3 `Task`
```
task
  id, company_id
  project_stage_id  fk (NOT NULL, index)
  work_package_id   fk (NULL — агар бевосита дар Stage)
  unit_id           fk -> unit (NULL — агар ба Unit-и мушаххас пайваст)
  code, name, description
  status            enum task_status
  priority          enum priority (low|normal|high|urgent)
  assignee_type     enum (employee|contractor)   -- polymorphic масъул
  assignee_id       uuid (index)
  plan_start, plan_end, actual_start, actual_end
  progress_pct      numeric(5,2)  (0..100, дастӣ ё аз DailyReport)
  estimate_qty      numeric(14,3) (NULL — ҳаҷми нақшавӣ, воҳид дар unit_of_measure)
  done_qty          numeric(14,3) (NULL — ҳаҷми иҷрошуда)
  unit_of_measure   varchar (NULL — м2, м3, дона)
  row_version       int  (optimistic locking → ../06-api/concurrency.md)
  created_at, updated_at, created_by, updated_by
  UNIQUE(company_id, project_stage_id, code)
```

### 6.4 `TaskDependency` (содда, finish-to-start)
```
task_dependency
  id, company_id
  task_id        fk (NOT NULL)  -- вобастаи
  depends_on_id  fk (NOT NULL)  -- пеш аз он бояд тамом шавад
  type           enum (finish_to_start)  -- ҳозир танҳо як навъ
  UNIQUE(company_id, task_id, depends_on_id)
  CHECK(task_id <> depends_on_id)          -- худ-вобастагӣ манъ
  -- цикл (cycle) дар service layer санҷида мешавад (DB кофӣ нест)
```

### 6.5 `DailyReport`
```
daily_report
  id, company_id
  project_stage_id fk (NOT NULL, index)
  report_date      date (NOT NULL)
  author_id        fk -> employee (NOT NULL)   -- прораб
  weather          enum (clear|cloudy|rain|snow|frost|wind) (NULL)
  temperature_c    int (NULL)
  workers_count    int (NULL, >=0)
  work_summary     text
  materials_note   text (NULL)                 -- матн, НЕ ҳаракати stock
  status           enum report_status (draft|submitted|approved)
  submitted_at, approved_at, approved_by (NULL)
  created_at, updated_at, created_by
  UNIQUE(company_id, project_stage_id, report_date, author_id)  -- 1 прораб = 1 ҳисобот/рӯз/stage
```
Task-progress дар DailyReport → ҷадвали пайванд `daily_report_task_progress(daily_report_id, task_id, progress_delta_pct | done_qty_delta, note)`.
Аксҳо → `daily_report` M2M бо `document` (attachment).

### 6.6 `Issue`
```
issue
  id, company_id
  project_id       fk (NOT NULL, index)
  project_stage_id fk (NULL)
  task_id          fk (NULL)
  daily_report_id  fk (NULL)          -- агар аз ҳисобот кушода шуд
  unit_id          fk (NULL)
  code             varchar (unique(company_id, code))
  title, description
  category         enum (quality|safety|delay|supply|design|other)
  priority         enum (low|normal|high|critical)
  status           enum issue_status
  assignee_type    enum (employee|contractor) (NULL)
  assignee_id      uuid (NULL)
  due_date         date (NULL)
  resolved_at, resolved_by (NULL)
  closed_at, closed_by (NULL)
  created_at, updated_at, created_by
```
Аксҳо/файл → `issue` M2M бо `document`. Таърихи ислоҳ → `issue_comment(issue_id, author_id, body, created_at)`.

### 6.7 `Milestone` (сабук — plan/read)
```
milestone
  id, company_id, project_id fk (NOT NULL)
  project_stage_id fk (NULL)
  name, plan_date (date), actual_date (date, NULL)
  status enum (planned|reached|missed)
```

### 6.8 Enum-ҳо (state)
| Enum | Қиматҳо |
|---|---|
| `stage_status` | `planned` → `in_progress` → `done` (+ `on_hold`, `cancelled`) |
| `task_status` | `todo` → `in_progress` → `blocked` → `done` (+ `cancelled`) |
| `report_status` | `draft` → `submitted` → `approved` |
| `issue_status` | `open` → `in_progress` → `resolved` → `closed` (+ `wont_fix`) |
| `priority` | `low` \| `normal` \| `high` \| `urgent`/`critical` |

Transition-ҳои пурра (кӣ иҷозат дорад, кадом гузариш иҷозат аст) → [../05-data/status-transitions.md](../05-data/status-transitions.md).

### 6.9 Index & invariant
- Index: `(company_id, project_id)`, `(company_id, project_stage_id)`, `(company_id, status)`, `(company_id, assignee_id)`, `daily_report(company_id, report_date)` → [../05-data/indexing-strategy.md](../05-data/indexing-strategy.md).
- Invariant (→ [../05-data/invariants.md](../05-data/invariants.md)):
  - **INV-CN1:** `0 ≤ progress_pct ≤ 100` дар ҳар сатҳ.
  - **INV-CN2:** `progress_pct`-и Stage/WorkPackage = rollup аз фарзандон (муҳосибашуда, на дастӣ таҳриршаванда).
  - **INV-CN3:** `daily_report_task_progress` наметавонад `progress_pct`-и Task-ро аз 100 боло барад.
  - **INV-CN4:** Task-и `done` → ҳамаи `depends_on` бояд `done` бошанд (finish-to-start).
  - **INV-CN5:** DailyReport-и `approved` = **immutable** (танҳо тавассути reversal/correction иваз мешавад, ба монанди ledger → [../03-domains/payments.md](../03-domains/payments.md)).
  - **INV-CN6:** Ҳар FK (project/stage/unit/assignee) бояд ба **ҳамон `company_id`** тааллуқ дошта бошад (cross-tenant манъ).

---

## 7. APIs

> Принсипҳо: REST `/api/v1/`, envelope-и ягонаи хато, pagination, RBAC deny-by-default → [../06-api/api-principles.md](../06-api/api-principles.md), [../06-api/errors.md](../06-api/errors.md), [../06-api/pagination-filtering.md](../06-api/pagination-filtering.md). Каталоги пурраи endpoint → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md).

### 7.1 Endpoint-ҳои асосӣ (тахминӣ)
```
# Stages
GET    /api/v1/construction/stages?project_id=&status=
POST   /api/v1/construction/stages
GET    /api/v1/construction/stages/{id}
PATCH  /api/v1/construction/stages/{id}
POST   /api/v1/construction/stages/{id}/transition   {to: in_progress|done|on_hold}

# Work packages
GET/POST/PATCH  /api/v1/construction/work-packages ...

# Tasks
GET    /api/v1/construction/tasks?stage_id=&assignee_id=&status=
POST   /api/v1/construction/tasks
PATCH  /api/v1/construction/tasks/{id}            # optimistic lock: If-Match / row_version
POST   /api/v1/construction/tasks/{id}/transition
POST   /api/v1/construction/tasks/{id}/dependencies   {depends_on_id}
DELETE /api/v1/construction/tasks/{id}/dependencies/{dep_id}

# Progress (plan vs actual, rollup)
GET    /api/v1/construction/projects/{id}/progress    # rollup дарахт
GET    /api/v1/construction/stages/{id}/progress

# Daily reports
GET    /api/v1/construction/daily-reports?stage_id=&date_from=&date_to=
POST   /api/v1/construction/daily-reports            # Idempotency-Key (submit такрорнашаванда)
POST   /api/v1/construction/daily-reports/{id}/submit
POST   /api/v1/construction/daily-reports/{id}/approve
POST   /api/v1/construction/daily-reports/{id}/attachments   # signed-URL flow

# Issues
GET    /api/v1/construction/issues?project_id=&status=&priority=&assignee_id=
POST   /api/v1/construction/issues
PATCH  /api/v1/construction/issues/{id}
POST   /api/v1/construction/issues/{id}/transition   {to: in_progress|resolved|closed|wont_fix}
POST   /api/v1/construction/issues/{id}/comments
```

### 7.2 Қоидаҳои муҳими API
- **Optimistic locking** дар Task/Issue mutation-и рақобатӣ (`row_version`/`If-Match`) → [../06-api/concurrency.md](../06-api/concurrency.md).
- **Idempotency-Key** барои DailyReport `POST`/`submit` (такрори шабака ду ҳисобот насозад) → [../06-api/idempotency.md](../06-api/idempotency.md).
- **Attachment** = signed-URL flow: authz **пеш аз** signing → [../08-security/file-security.md](../08-security/file-security.md).
- `transition` endpoint танҳо гузаришҳои иҷозатшударо мепазирад (server-side state machine); гузариши нодуруст → `409/422` бо envelope-и хато.

---

## 8. Screens (экранҳо)

> Танҳо `web-dashboard` (internal). Customer Portal ин домейнро **намебинад** (сохтмон дохилист). Дизайн-принсип → [../09-frontend/](../09-frontend/). Responsive лозим (прораб аз планшет/телефон).

| Экран | Мазмун |
|---|---|
| **Construction plan (WBS дарахт)** | Дарахти Project → Stage → WorkPackage → Task бо `progress_pct` ва рангбандии ҳолат; CRUD-и inline. |
| **Task board / list** | Рӯйхат + филтр (stage, assignee, status, priority); board-и kanban аз рӯи `task_status`. |
| **Task detail** | Майдонҳо, вобастагӣ, progress-таърих, attachment, Issue-ҳои пайваст. |
| **Progress dashboard** | Plan vs actual (график/бар), % кулли Project, огоҳии таъхир (stage/task-и plan_end гузашта ва `progress < 100`). |
| **Daily report — form** | Санҷа, обу ҳаво, коргарон, work summary, интихоби Task + progress-delta, аксҳо; `draft → submit`. |
| **Daily report — feed/review** | Лентаи ҳисоботҳо; ПТО/менеҷер `approve` мекунад. |
| **Issue list + detail** | Филтр аз рӯи priority/status; detail бо comment-ҳо, attachment, transition. |
| **Milestone / timeline (read)** | Хатти вақт бо milestone-ҳо (planned/reached/missed). |

Экранҳо wireframe → [../09-frontend/](../09-frontend/) (Assumption: мушаххасоти пиксел-дизайн дар Phase 7 kickoff муайян мешавад → [OQ-C5](#16-open-questions)).

---

## 9. Security

Ба принсипҳои умумии амният такя мекунад — link, не такрор → [../08-security/security-overview.md](../08-security/security-overview.md).

- **Tenant isolation (муҳимтарин):** ҳар query тавассути `TenantScopedManager`; cross-tenant reach = **CRITICAL** → [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md), [../08-security/threat-model.md](../08-security/threat-model.md). Ҳар FK бояд ҳамон `company_id` бошад (INV-CN6).
- **RBAC + scope:** permission `construction.<action>`; scope `project`/`branch`/`own` — прораб танҳо Project/Stage-и ба ӯ додашударо мебинад (`own`/`project` scope) → [../06-api/authorization.md](../06-api/authorization.md), [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).
- **Attachment:** private bucket, signed URL, authz пеш аз signing; санҷиши content-type/андоза → [../08-security/file-security.md](../08-security/file-security.md).
- **Immutability:** DailyReport-и `approved` таҳриршаванда НЕ (INV-CN5) — тағйир танҳо correction/reversal.
- **Audit:** ҳар mutation (create/transition/approve/delete) → `audit_log` (actor, company, action, entity, old/new, reason, request_id, ip) → [../08-security/audit-policy.md](../08-security/audit-policy.md).

### Нақшҳои нав (пешниҳод → [../02-product/user-roles.md](../02-product/user-roles.md))
| Нақш | Permission (намуна) |
|---|---|
| **Foreman / Прораб** | `construction.task.read/update` (scope own/project), `construction.dailyreport.create/submit`, `construction.issue.create` |
| **Site engineer / ПТО** | + `construction.stage.*`, `construction.task.*`, `construction.dailyreport.approve`, `construction.issue.*` |
| **Project manager** | + progress dashboard, milestone, ҳама Project-ҳои филиал (scope branch) |

---

## 10. Events

Domain event-ҳо тавассути **outbox** нашр мешаванд → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md); realtime push → [../06-api/websocket-events.md](../06-api/websocket-events.md).

| Event | Кай | Истеъмолкунанда |
|---|---|---|
| `construction.stage.created` / `.status_changed` | сохт/гузариш | dashboard, notification |
| `construction.task.progress_updated` | progress тағйир | rollup service, realtime, dashboard |
| `construction.task.blocked` | Task → blocked | notification (масъул/PM) |
| `construction.dailyreport.submitted` | прораб submit кард | ПТО барои approve |
| `construction.dailyreport.approved` | тасдиқ | rollup (progress locked), audit |
| `construction.issue.created` (priority=critical) | нуқсони критикӣ | notification (PM/муҳандис) фаврӣ |
| `construction.issue.resolved` / `.closed` | ислоҳ/пӯшидан | dashboard, notification |
| `construction.milestone.missed` | plan_date гузашт, reached нест | notification, forecast (Phase 10) |

Notification-мэппинг (канал: email/SMS/in-app) → [../02-product/notification-matrix.md](../02-product/notification-matrix.md).

---

## 11. Tests

Стратегия → [../11-quality/](../11-quality/). Ҳадафҳои калидӣ:

- **Tenant isolation:** тести автоматӣ — user-и Company A ба Task/Report/Issue-и Company B **0** дастрасӣ (cross-tenant = fail пеш аз merge).
- **State machine:** ҳар transition-и иҷозатшуда/манъшуда (stage/task/report/issue) — positive + negative.
- **Progress rollup (INV-CN2):** Task % тағйир → WorkPackage → Stage → Project дуруст ҷамъ; edge: 0 фарзанд, ҳама done, вазн (weighting).
- **Dependency (INV-CN4):** Task-и `done` бо `depends_on` нотамом → рад; **cycle detection** дар service.
- **Optimistic locking:** ду PATCH-и рақобатӣ ба ҳамон Task → яке `409`.
- **Idempotency:** такрори `POST daily-report` бо ҳамон key → як сабт.
- **Immutability:** таҳрири DailyReport-и `approved` → рад (INV-CN5).
- **Permission/scope:** прораб scope `own` — Task-и Project-и дигар намебинад.
- **Attachment authz:** signed URL бе authz → рад.
- **E2E:** `Stage → Task → DailyReport(submit→approve) → progress rollup → Issue(open→resolve)`.

---

## 12. Acceptance criteria (меъёри қабул)

- [ ] ПТО метавонад Project-ро ба **Stage → WorkPackage → Task** тақсим кунад бо plan-санаҳо.
- [ ] Task масъул (Employee/Contractor), мӯҳлат, priority, ҳолат ва **progress %** дорад.
- [ ] `progress_pct`-и Stage/Project **худкор** аз Task-ҳо ҳисоб мешавад (rollup, INV-CN2) — на дастӣ.
- [ ] Прораб **DailyReport** месозад (обу ҳаво, коргарон, work summary, progress-delta, аксҳо), `submit` мекунад; ПТО `approve` мекунад; approved = immutable.
- [ ] **Issue** сохта, таъин, priority дода, тавассути `open→in_progress→resolved→closed` бурда мешавад; critical → notification.
- [ ] **Plan vs actual** дар progress dashboard дида мешавад; таъхир (plan_end гузашта + progress<100) ҳайлайт.
- [ ] Dependency finish-to-start эҳтиром мешавад (INV-CN4); cycle манъ.
- [ ] Ҳар mutation дар **audit_log**; cross-tenant query = **0** (тест).
- [ ] API дар drf-spectacular schema; permission `construction.*` дар матритса.
- [ ] Тестҳои §11 сабз; coverage-и ҳадафии домейн риоя (→ [../11-quality/](../11-quality/)).

---

## 13. Risks (хатарҳо)

| Хатар | Таъсир | Коҳиш (mitigation) |
|---|---|---|
| **Data entry-и майдон заиф** (прораб ҳисобот пур намекунад) | Дата нодуруст → dashboard бемаъно | UX-и содда/мобилӣ, ҳисоботи ҳатмӣ бо reminder, offline-friendly (Phase 9 mobile) |
| **Rollup-и progress ғалат** (вазн/weighting номуайян) | % бардурӯғ | ADR оид ба модели вазн (баробар vs аз рӯи estimate_qty); INV + тест |
| **Cross-tenant leak** дар FK-и полиморфӣ (assignee) | CRITICAL | INV-CN6, TenantScopedManager, тести isolation ҳатмӣ |
| **Scope creep** ба смета/анбор/Gantt-CPM | Таъхири марҳила | [Out of scope](#3-out-of-scope-берун-аз-scope) қатъӣ; increment хурд |
| **Immutability-и DailyReport** нофаҳмиши корбар | Дархости таҳрир | correction/reversal-flow равшан; тренинг |
| **Пайванди сохтмон↔фурӯш** (Task→Unit-status автоматӣ) хатари ғалат | Statusи фурӯш вайрон | автоматизатсия НЕ дар Phase 7 (OQ-C4); танҳо read |

---

## 14. Релизҳои хурд (increments)

Ҳар increment мустақил қобили таҳвил (shippable) аст ва ба тартиб такя мекунад.

| Increment | Мазмун | Такя ба | «Done» вақте |
|---|---|---|---|
| **7.1 Stages & WBS** | ProjectStage + WorkPackage CRUD, пайванд ба Project, plan-санаҳо, status | GA (P6), P2 | WBS-дарахт сохта/дида мешавад; transition кор мекунад |
| **7.2 Tasks** | Task CRUD, assignee (Employee/Contractor), priority, status, optimistic lock, dependency содда | 7.1 | Task board кор; dependency+lock тест сабз |
| **7.3 Progress & rollup** | Task % → rollup ба WP/Stage/Project; progress dashboard, plan vs actual | 7.2 | INV-CN2 тест сабз; dashboard таъхирро нишон медиҳад |
| **7.4 Daily reports** | DailyReport draft→submit→approve, attachment (signed URL), progress-delta аз ҳисобот | 7.2, file storage | Прораб submit → ПТО approve → progress навшавӣ |
| **7.5 Issues** | Issue CRUD, category/priority, transition, comment, attachment, notification critical | 7.1 (7.2 барои пайванд) | Issue lifecycle + огоҳии critical кор |
| **7.6 Realtime & polish** | Channels push (progress/issue), milestone read/timeline, i18n TJ+RU, responsive, audit-полиш | 7.3–7.5 | Live update; экранҳо TJ+RU; DoD баста |

> Тартиб: **7.1 → 7.2 → 7.3 → 7.4 → 7.5 → 7.6**. 7.4 ва 7.5 метавонанд қисман параллел (ҳарду ба 7.2 такя доранд), вале 7.6 охирин.

---

## 15. Definition of Done (Phase 7 done)

Phase 7 танҳо вақте «done» аст, ки **ҳамаи** зерин иҷро шаванд:

1. Increment-ҳои 7.1–7.6 таҳвилшуда, gate-и ҳар яке баста.
2. Ҳамаи [Acceptance criteria (§12)](#12-acceptance-criteria-меъёри-қабул) сабз.
3. Domain-app `construction` ба **dependency rule** риоя мекунад (танҳо `common`+поёнтар; cross-domain фақат service+event) — санҷиши meta-тест/lint → [../04-architecture/modular-monolith.md](../04-architecture/modular-monolith.md).
4. **Cross-tenant query = 0** (тести автоматӣ) — бидуни ин merge манъ.
5. API дар drf-spectacular; envelope/pagination/idempotency/optimistic-lock риоя.
6. Тестҳои §11 сабз; coverage-и ҳадафӣ риоя → [../11-quality/](../11-quality/).
7. Мустанадот навшуда: [entity-catalog](../05-data/entity-catalog.md), [status-transitions](../05-data/status-transitions.md), [invariants](../05-data/invariants.md), [permissions-matrix](../02-product/permissions-matrix.md), [user-roles](../02-product/user-roles.md), [endpoint-catalog](../06-api/endpoint-catalog.md), [notification-matrix](../02-product/notification-matrix.md).
8. ADR-и марҳила навишта (модели progress-rollup, dependency-модел) → [../14-decisions/](../14-decisions/).
9. Security-review-и домейн гузашта (isolation, RBAC, file, audit) → [../08-security/security-checklist.md](../08-security/security-checklist.md).
10. i18n TJ+RU ва responsive барои экранҳои §8.

---

## 16. Open Questions

> Манбаи ягона → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). Ин ҷо танҳо OQ-ҳои хоси Phase 7 (нусхабардорӣ ба OPEN_QUESTIONS.md ҳангоми kickoff).

- **OQ-C1 (roadmap alignment):** Рақамгузории increment-и Phase 7 дар [master-roadmap.md](./master-roadmap.md) (Estimates/Progress/Supplier) бо ин файл (Stages/Tasks/Reports/Progress/Issues) фарқ мекунад. Кадомаш ниҳоӣ? **Assumption:** ин файл (Construction Operations tracking) дуруст; estimate/supplier/tender домейнҳои алоҳида (procurement/suppliers) — master-roadmap бояд ислоҳ шавад.
- **OQ-C2 (rollup weighting):** `progress_pct`-и Stage чӣ гуна ҳисоб шавад — миёнаи баробар (equal) ё вазндор аз рӯи `estimate_qty`/давомнокӣ? **Assumption:** MVP-и Phase 7 = equal average; вазндор = increment-и баъдӣ.
- **OQ-C3 (Gantt/CPM):** Оё critical path (CPM) ва dependency-и full (SS/FF/SF) лозим аст, ё finish-to-start кофист? **Assumption:** finish-to-start кофист; CPM = Later.
- **OQ-C4 (construction↔sales link):** Оё progress-и Task бояд status-и фурӯши Unit-ро тағйир диҳад (масалан «тайёр барои супоридан»)? **Assumption:** НЕ дар Phase 7 — танҳо read/dashboard; автоматизатсия = тасмими ҷудогона.
- **OQ-C5 (screens):** Пиксел-дизайни экранҳо ва board vs Gantt-и аввалия. **Assumption:** дар Phase 7 kickoff бо design.
- **OQ-C6 (materials in DailyReport):** Оё `materials_note`-и матнӣ кофист, ё аллакай пайванд ба StockMovement лозим? **Assumption:** матн кофист; пайванди stock = баъд аз warehouse-домейн (Later).

---

## 17. Пайвандҳо (навигатсия)

- Роадмапи умумӣ → [master-roadmap.md](./master-roadmap.md)
- Домейн — construction → [../03-domains/construction.md](../03-domains/construction.md)
- Домейн — tasks & daily reports → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md)
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) · Тасмимҳо → [../DECISIONS.md](../DECISIONS.md)
- Data: [entity-catalog](../05-data/entity-catalog.md) · [status-transitions](../05-data/status-transitions.md) · [invariants](../05-data/invariants.md)
- API: [principles](../06-api/api-principles.md) · [endpoint-catalog](../06-api/endpoint-catalog.md) · [concurrency](../06-api/concurrency.md) · [idempotency](../06-api/idempotency.md)
- Product: [permissions-matrix](../02-product/permissions-matrix.md) · [user-roles](../02-product/user-roles.md) · [notification-matrix](../02-product/notification-matrix.md)
- Security: [overview](../08-security/security-overview.md) · [threat-model](../08-security/threat-model.md) · [file-security](../08-security/file-security.md) · [audit-policy](../08-security/audit-policy.md)
- Architecture: [modular-monolith](../04-architecture/modular-monolith.md) · [multi-tenancy](../04-architecture/multi-tenancy.md) · [event-architecture](../04-architecture/event-architecture.md)
