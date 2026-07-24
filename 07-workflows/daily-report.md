# Workflow — Daily Site Report (ҳисоботи рӯзонаи объект: submit → review → approve)

> **Навъи ҳуҷҷат:** Workflow (сенарияи амалиётӣ, end-to-end). Ин ҳуҷҷат **чӣ гуна** раванди **ҳисоботи рӯзонаи объект (DailyReport / ежедневный отчёт по объекту)** кор мекунадро қадам-ба-қадам тасвир мекунад — аз **прораб (foreman)** пур карда submit → **review/approve** аз ҷониби роҳбар → immutable, бо таваҷҷӯҳи махсус ба **media/attachments**, **offline future sync** ва **missing-report alert (огоҳии ҳисоботи нафиристодашуда)**.
>
> Манбаи ҳақиқати домен (data model, business rules, enums, error codes, event catalog) → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md). Ин ҷо **такрор намешавад** — линк карда мешавад.
>
> **Марҳила:** DailyReport ба **Phase 2 — Operations** тааллуқ дорад, на ба MVP (Phase 1 = BuildHub Core). Вале **API-first** тарҳрезӣ мешавад, то **Flutter mobile (future)** ҳамон API-ро бо **offline sync** истифода барад (§10, ниг. [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md#16-offline-friendly-mobile-sync-future-синхронизатсияи-офлайн)). Assumption A-OPS-0 (санҷиши roadmap: [../12-roadmap/roadmap.md](../12-roadmap/master-roadmap.md)).
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок: (прораб), (сторно), (смена), (подъезд).

**Диаграммаи ҳолат (state machine):** нусхаи inline дар §5.1 (mermaid `stateDiagram-v2`; инъикоси transition table-и §5). Манбаи ягона = §8.1-и домен → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md#81-reportstatus-ва-гузаришҳо).

Ҳуҷҷатҳои алоқаманд:
- Домени Tasks & Daily Reports (source of truth) → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md)
- Properties/Project (объект) → [../03-domains/properties.md](../03-domains/properties.md) · Employees/масъулони объект → [../03-domains/employees.md](../03-domains/employees.md) · Documents/Files → [../03-domains/documents.md](../03-domains/documents.md)
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Rollҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md) · Reports → [../02-product/reports-catalog.md](../02-product/reports-catalog.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · Idempotency → [../06-api/idempotency.md](../06-api/idempotency.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Event architecture (outbox) → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Background jobs (Celery Beat) → [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md) · File storage → [../04-architecture/file-storage.md](../04-architecture/file-storage.md) · Multi-tenancy → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)
- File security (signed URL) → [../08-security/file-security.md](../08-security/file-security.md) · Threats → [../08-security/threat-model.md](../08-security/threat-model.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Actors

Нақшҳо ва scope → [../02-product/user-roles.md](../02-product/user-roles.md). Актёрҳои муфассал → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md#3-actors).

| Actor | Роль дар workflow | Амалҳои асосӣ | Scope |
|---|---|---|---|
| **Foreman / Site manager (прораб)** | муаллифи ҳисобот | `create` draft, пур кардан (work_summary, workforce, items, **суратҳо**), `submit`, баъди reject `edit`+`resubmit` | project (own author scope) |
| **Construction / Project manager** | approver (тасдиқкунанда) | `approve` / `reject` / `request_changes` (reason ҳатмӣ); дидани ҳисоботи объектҳои худ | project / branch (**≠ author**) |
| **Company admin** | танзим | template-и ҳисобот, SLA-и submit/approve, missing-report policy, `void` | company |
| **Finance / PMO / Analyst** | истеъмолкунанда | **read** ҳисоботи approved (прогресс, workforce, materials) → [../02-product/reports-catalog.md](../02-product/reports-catalog.md) | branch / company |
| **System — Celery Beat** | автоматизатсия | **missing-report alert** (§4.F), approval-SLA escalation, orphan-file cleanup, offline reconcile | company (`actor=system`) |
| **Customer (харидор, portal)** | берун | одатан **дастрасӣ надорад** ба DailyReport (Open Question OQ-OPS-5) | — |
| **Super Admin (platform)** | берун | ҳеҷ гоҳ мазмуни tenant-ро намебинад ба ғайр аз support-и explicit → [../08-security/threat-model.md](../08-security/threat-model.md) | cross-tenant (операционӣ) |

> **Separation of duties (BR-OPS-11):** approver **≠** author (default). Прораб ҳисоботи худро тасдиқ карда наметавонад → `403 ops.daily_report.self_approval_forbidden`. Assumption A-OPS-3: Company метавонад «self-approve иҷозат»-ро танзим кунад (масалан объекти хурд бе менеҷери алоҳида).

> **Multi-tenancy:** ҳар сатр `company_id` дорад; cross-tenant query = **CRITICAL**, манъи қатъӣ; ҳама query аз tenant-scoped manager → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md).

---

## 2. Trigger

| # | Trigger | Оғозгар | Нуқтаи вуруд |
|---|---|---|---|
| T-1 | Прораб дар охири рӯзи корӣ (mobile, эҳтимол offline) ҳисоботро оғоз/пур мекунад | Foreman | `POST /api/v1/ops/reports` (draft) |
| T-2 | Прораб ҳисоботро submit мекунад | Foreman | `POST /api/v1/ops/reports/{id}:submit` |
| T-3 | Approver ҳисоботро approve/reject мекунад | Manager | `:approve` / `:reject` |
| T-4 | Celery Beat: сканкунии **ҳисоботи нафиристодашуда** (missing-report) баъди cutoff-и рӯз | System | Beat task `ops.reports.scan_missing` |
| T-5 | Celery Beat: сканкунии **submitted-и дерафтода** (approval SLA) | System | Beat task `ops.reports.scan_approval_sla` |
| T-6 | Offline device батчи mutation-ро push мекунад (**future**) | Foreman (mobile) | `POST /api/v1/ops/sync` |
| T-7 | Approved-ро ислоҳ кардан лозим → revision | Foreman / manager | `POST /api/v1/ops/reports/{id}:revise` |

Асосии workflow = **T-1 → T-2 → T-3** (submit → review → approve). Дигар triggerҳо шохаҳои lifecycle-ро оғоз мекунанд.

---

## 3. Preconditions

Пеш аз оғоз (T-1) ин шартҳо бояд иҷро шаванд — вагарна дар қадами validation (§8) бо error қатъ мешавад:

- **Auth & tenant:** корбар authenticated; `company_id`-и context мавҷуд; tenant middleware фаъол.
- **Permission:** `ops.report.create` бо scope-и project (author бояд ба ин `project_id` тааллуқ дошта бошад — masъули объект) → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).
- **Project:** `project_id` ба ҳамон `company_id`, фаъол (на архившуда/пӯшида). `building_id` (агар дода шавад) зери ҳамон project.
- **Ягонагӣ (BR-OPS-08):** барои `(company_id, project_id, report_date, shift)` ҳисоботи `status <> void` вуҷуд надорад; вагарна draft-и мавҷуда кушода мешавад (на дуюмаш сохта).
- **Submit (T-2) preconditions:** ҳисобот дар `draft`; `work_summary` non-empty (BR-OPS-09/validation); агар `safety_incident_count > 0` → `safety_note` пур; media-и `pending` → сиёсати OQ-OPS-4 (§4.B).
- **Approve (T-3) preconditions:** ҳисобот дар `submitted`; актор `ops.report.approve` дар scope-и ҳамон project; актор **≠** author (A-OPS-3).
- **Revise (T-7):** ҳисоботи манбаъ `approved`; актор `ops.report.create` (нусхаи нав аз draft мегузарад).

---

## 4. Steps (numbered)

### 4.A — Сохтан ва пур кардани draft (T-1, happy path)

1. **Клиент → API.** Прораб `POST /api/v1/ops/reports`-ро бо header `Idempotency-Key: <uuid>` (дар mobile = `client_uuid`) ва body (`project_id`, `report_date`, `shift`, ихтиёрӣ `weather`, `temperature_c`, `workforce_count`) мефиристад. PK = **UUIDv7** (client-generatable барои offline, §10).
2. **Idempotency + uniqueness guard.** Сервис `Idempotency-Key`-ро месанҷад (§9). Сипас unique `(company_id, project_id, report_date, shift) WHERE status<>void` (BR-OPS-08): агар draft/rejected мавҷуд бошад → ҳамонро бармегардонад (**на** дуюмаш); агар submitted/approved мавҷуд бошад → `409 ops.daily_report.duplicate_for_date`.
3. **AuthZ + tenant scope.** `ops.report.create` + project scope; ҳама query бо `company_id`-и context.
4. **INSERT draft.** `DailyReport` бо `status=draft`, `author_id=current`, `row_version=1`, `source=mobile|web` сабт мешавад. Дар ин марҳила **event бароварда намешавад** (draft = кори дохилии муаллиф).
5. **Пур кардани мазмун (PATCH такрорӣ).** Прораб `PATCH /api/v1/ops/reports/{id}` (бо `If-Match: row_version`) — `work_summary`, `issues`, `materials_note`, `equipment_note`, `safety_*`, ва `DailyReportItem`-ҳо (work_type, quantity, uom, unit_id). Танҳо дар `draft` таҳрирпазир (BR-OPS-09).
6. **Илова кардани media (§4.B).** Суратҳо/ҳуҷҷатҳо тавассути presigned upload (`:init` → `PUT` → `:commit`).
7. **Response `200`** бо ҳолати ҷории draft (`{id, status:"draft", row_version, items[], attachments[]}`).

### 4.B — Media / attachments (суратгирии объект)

> Тафсили модел ва upload flow → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md#11-attachments-замимаҳо--файлҳо), файл-амният → [../08-security/file-security.md](../08-security/file-security.md).

1. **Init.** `POST /api/v1/ops/reports/{id}/attachments:init` → сервер (баъд аз authz) `file_id` + **presigned PUT URL** медиҳад. `upload_status=pending`.
2. **Upload.** Client бевосита ба object storage (S3/MinIO) `PUT` мекунад — backend **proxy намекунад** (Decision D-OPS-4: direct-to-storage, барои сурати калон scalability).
3. **Commit.** `POST …/attachments:commit` → `upload_status=uploaded`. `kind=photo` (default), метавонад `geo_point`/`taken_at` дошта бошад (site photo, A-OPS-4 — geotag ихтиёрӣ, privacy-ро ба назар гир).
4. **Дастрасӣ баъдтар** танҳо тавассути **signed URL** бо мӯҳлати кӯтоҳ; **authorization ПЕШ аз signing** (BR-OPS-12). Bucket private.
5. **Submit бо upload-и нотамом (OQ-OPS-4):** агар media дар `pending` монад → ду интихоб (Company policy): (а) **блок** submit то ҳамаи upload `uploaded`; (б) **иҷозат** бо background upload (metadata submit, файл дертар). Assumption A-OPS-4a: default = блок (то ҳисоботи «бе сурат» тасдиқ нашавад).
6. **Orphan cleanup:** `pending`-и кӯҳна (init шуд, commit нашуд) → Celery cleanup.

### 4.C — Submit (draft → submitted) — T-2

1. `POST /api/v1/ops/reports/{id}:submit` бо `If-Match: row_version` + `Idempotency-Key`.
2. Дар transaction: санҷиши `status='draft'`, `work_summary` non-empty, safety-rule (§8), media policy (§4.B.5).
3. `status=submitted`, `submitted_at=now`, `row_version++`. **Locked:** муаллиф дигар таҳрир карда наметавонад (BR-OPS-09).
4. **Outbox emit** `ops.daily_report.submitted` дар ҳамон transaction → пас аз commit relay ба bus.
5. **Consumers:** Notifications → approver (in-app/push, → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)); approval-SLA timer set (§4.E); Audit; **missing-report** трекер ин `(project, date, shift)`-ро «пур» қайд мекунад (§4.F).
6. **Response `200`** бо `{status:"submitted", submitted_at, row_version}`.

### 4.D — Review / Approve (submitted → approved) — T-3

1. Approver `POST …:approve` (ё `:reject`) бо `If-Match: row_version` + `Idempotency-Key`.
2. Guard: `status='submitted'`; актор `ops.report.approve` дар project scope; **актор ≠ author** (BR-OPS-11) → вагарна `403 self_approval_forbidden`.
3. **Approve** → `status=approved`, `approved_by_id`, `approved_at`, `row_version++`. Сатр **IMMUTABLE** (record of fact, D-OPS-3). Append `DailyReportReview(action=approve)`.
4. **Outbox emit** `ops.daily_report.approved` → **Analytics/Reports** (прогресси объект, workforce trend), project timeline, Audit.
5. **Response `200`** бо `{status:"approved", approved_by, approved_at}`.

### 4.E — Reject / request_changes (submitted → rejected → draft)

1. Approver `POST …:reject` бо `{rejection_reason}` (**ҳатмӣ** → вагарна `422 reason_required`).
2. `status=rejected`, `rejection_reason` сабт, append `DailyReportReview(action=reject|request_changes)`.
3. **Outbox emit** `ops.daily_report.rejected` → Notification ба author.
4. Author `edit` (rejected → draft, таҳрир) → `resubmit` (`:submit` дубора). Цикл то approve.

### 4.F — Missing-report alert (ҳисоботи нафиристодашуда) — T-4

> Асоси «operational discipline»: ҳар объекти фаъол бояд барои ҳар рӯзи корӣ ҳисобот дошта бошад. Набудани он = сигнал (прораб фаромӯш кард / масъала дар объект).

1. **Схедула (schedule).** Ба ҳар `Project` (объекти фаъол) `daily_report_expected` config баста мешавад: `expected` (bool), `cutoff_local_time` (масалан `20:00`), `working_days` (масалан Ду–Шб), `shift` интизорӣ. Assumption A-DR-1: default `expected=true`, cutoff `20:00`, timezone-и Company (`Asia/Dushanbe`, A-OPS-8).
2. **Beat scan.** `ops.reports.scan_missing` ҳар ~30 дақ (ё соате як бор баъди cutoff) барои ҳар Company медавад: барои ҳар `(project, report_date=today, shift)`-и `expected` ва рӯзи корӣ, агар `now_local ≥ cutoff` **ва** ягон DailyReport бо `status IN (submitted, approved)` вуҷуд надошта бошад → **missing**.
   - Draft-и танҳо (submit нашуда) = **ҳанӯз missing** (Assumption A-DR-2: draft submit-нашуда ҳисоб намешавад; вале reminder-и «draft-и нотамом дорӣ» алоҳида — OQ-DR-3).
3. **Escalation (ду сатҳ):**

   | Сатҳ | Шарт | Амал |
   |---|---|---|
   | Reminder | `cutoff − now ≤ remind_window` (масалан 1 соат пеш) | notif ба прораб «ҳисоботи имрӯзро фиристед» |
   | Missing L1 | `now ≥ cutoff` ва ҳисобот нест | notif ба прораб + флаг «missing» дар dashboard |
   | Missing L2 | `now ≥ cutoff + escalate_after` (масалан +2 соат) | notif ба Construction/Project manager |

4. **Идемпотентӣ (муҳим):** барои ҳар `(project, report_date, shift, level)` **як маротиба** огоҳ (табл `DailyReportMissingAlert(company_id, project_id, report_date, shift, level, notified_at)` бо unique index). Beat retry / worker restart → дубора нафиристад.
5. **Пӯшидани сигнал:** ҳамин ки ҳисобот submit шуд (§4.C, consumer) → missing флаг тоза; агар L2 фиристода шуда буд, «resolved» ҳамчун event/лог сабт.
6. **Рӯзҳои ғайрикорӣ / объекти таваққуф:** `working_days`/`expected=false` (масалан таътил, объекти mothballed) → scan skip; вагарна alert-и бардурӯғ (false positive).

> **Decision D-DR-1 — Missing-report = Beat scan + idempotent alert ledger, НЕ per-report ETA task.**
> **Интихоб:** сканкунии давравии Beat, ки ҳолати ҷориро (submitted?/approved?) мебинад ва ба `DailyReportMissingAlert` бо unique key менависад.
> **Rationale:** идемпотент ва барқароршаванда (агар worker хобид ё submit баъди cutoff омад, scan ҳолати ҳозираро мебинад ва аз нав дуруст ҳисоб мекунад). Config (cutoff/working_days) метавонад тағйир ёбад — scan ҳамеша ҳолати ҷориро мехонад.
> **Trade-off:** то 1 интервали scan таъхир дар огоҳӣ; scan бар ҳама project × active company.
> **Risk:** timezone/DST хато → alert дар вақти нодуруст (mitigation: ҳисоб дар timezone-и Company, тести boundary); scan-и калон (mitigation: index `(company_id, project_id, status, report_date)` + танҳо project-ҳои `expected`).
> **Alternative (рад):** барои ҳар project `apply_async(eta=cutoff)` — per-project timer; вале config тағйир/expiry ва worker restart онро нозук мекунад; scan манбаи ҳақиқат мемонад (ETA метавонад optimization бошад).

### 4.G — Approval SLA escalation (submitted-и дерафтода) — T-5

1. Beat `ops.reports.scan_approval_sla`: ҳисоботи `status='submitted' AND now − submitted_at > approval_sla` (Assumption A-OPS-5, масалан 24 соат).
2. Event/notif → роҳбари болотар (escalation) → [../02-product/notification-matrix.md](../02-product/notification-matrix.md). Идемпотент (як escalation ба як ҳисобот, флаг).

### 4.H — Revise approved (T-7)

1. `POST /api/v1/ops/reports/{id}:revise` (манбаъ `approved`).
2. Сервис **DailyReport-и нав** месозад: `revises_report_id=<manba>`, `revision_no = manba.revision_no + 1`, `status=draft`, мазмуни манбаъ copy. Нусхаи қаблӣ **нест намешавад** (silent edit манъ, D-OPS-3).
3. Revision аз draft → submit → approve мегузарад (ҳамон флоу). Approve-и revision → нусхаи қаблӣ `superseded` (флаг), «current» дар query нишон дода мешавад.
4. `void` (approved → void) танҳо бо `ops.report.void` + reason + audit (масалан ҳисоботи ба объекти нодуруст) — Open Question OQ-OPS-3.

---

## 5. States

Enums ва transition table-и қатъӣ (source of truth) → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md#81-reportstatus-ва-гузаришҳо) ва [../05-data/status-transitions.md](../05-data/status-transitions.md).

```
ReportStatus     = draft | submitted | approved | rejected | void
Editable         = { draft }                          # танҳо муаллиф (BR-OPS-09)
Terminal         = { approved, void }                 # approved = immutable (D-OPS-3)
```

| # | Аз | Ба | Trigger | Guard (кӯтоҳ) | Event |
|---|---|---|---|---|---|
| R1 | (нав) | `draft` | create | project active; scope; unique(comp,proj,date,shift) | — (event нест) |
| R2 | `draft` | `submitted` | submit | `work_summary` non-empty; media policy; safety-rule | `ops.daily_report.submitted` |
| R3 | `submitted` | `approved` | approve | actor ≠ author; `ops.report.approve` | `ops.daily_report.approved` |
| R4 | `submitted` | `rejected` | reject / request_changes | `rejection_reason` ҳатмӣ | `ops.daily_report.rejected` |
| R5 | `rejected` | `draft` | edit | муаллиф; таҳрирпазир | — |
| R6 | `rejected` | `submitted` | resubmit | ҳамон гардҳои R2 | `ops.daily_report.submitted` |
| R7 | `draft` / `submitted` / `rejected` | `void` | void | `ops.report.void` + reason (Admin) | `ops.daily_report.voided` |
| R8 | `approved` | (revision-и нав `draft`) | revise | нусхаи нав, `revises_report_id` | `ops.daily_report.revised` (баъди approve) |

**Гузаришҳои МАНЪ:** `approved → draft/submitted/rejected` (ислоҳ танҳо ба revision, R8); `submitted → draft` мустақим (танҳо тавассути reject → R5); `void → *` (terminal); `approved → void` танҳо бо permission-и махсус (R7, OQ-OPS-3).

### 5.1 State diagram (inline; манбаъ = §8.1-и домен)

```mermaid
stateDiagram-v2
    [*] --> draft: create
    draft --> submitted: submit (work_summary, media OK, safety OK)
    draft --> void: void (Admin + reason)
    submitted --> approved: approve (actor ≠ author)
    submitted --> rejected: reject / request_changes (reason)
    submitted --> void: void
    rejected --> draft: edit
    rejected --> submitted: resubmit
    rejected --> void: void
    approved --> [*]: immutable (record of fact)
    approved --> draft: revise → NEW report (revises_report_id)
    void --> [*]
    note right of approved
      ислоҳ = revision-и нав (D-OPS-3),
      silent edit манъ
    end note
```

---

## 6. Events

Publish тавассути **outbox pattern** (atomicity бо DB commit, «approved event бе approved row» рух надиҳад) → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md); WS payload → [../06-api/websocket-events.md](../06-api/websocket-events.md). Каталоги пурраи event → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md#13-events-ҳодисаҳо).

| Event | Вақт | Consumer-и калидӣ |
|---|---|---|
| `ops.daily_report.submitted` | R2/R6 (submit) | Notifications (approver), approval-SLA timer, missing-report resolver, Audit |
| `ops.daily_report.approved` | R3 (approve) | Analytics/Reports (прогресс, workforce), project timeline, Audit |
| `ops.daily_report.rejected` | R4 (reject/request_changes) | Notifications (author), Audit |
| `ops.daily_report.revised` | R8 (revision approve) | Analytics (supersede қаблӣ), Audit |
| `ops.daily_report.voided` | R7 (void) | Notifications, Audit |
| `ops.daily_report.missing` | Beat (§4.F, L1/L2) | Notifications (прораб / manager), dashboard flag |

Envelope (намуна, бе PII-и зиёдатӣ):

```json
{
  "event": "ops.daily_report.approved",
  "version": 1,
  "company_id": "…",
  "occurred_at": "2026-07-25T15:04:00Z",
  "request_id": "…",
  "actor": {"type": "user", "id": "…"},
  "data": {"report_id": "…", "project_id": "…", "report_date": "2026-07-25",
           "shift": "full", "approved_by": "…", "revision_no": 1}
}
```

> Event баъд аз DB commit (transactional outbox); consumer-ҳо **idempotent** бо `event_id` (delivery at-least-once). `missing` event `actor=system`.

---

## 7. Permissions

Permission = `"domain.action"`, RBAC + scope. Матрисаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md); табл-и домен → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md#12-permissions-салоҳиятҳо).

| Permission | Қадами workflow | Scope-и маъмул |
|---|---|---|
| `ops.report.view` | list/card, §4 ҳама | own / project / branch / company |
| `ops.report.create` | 4.A, 4.C submit, 4.E resubmit, 4.H revise | project (author scope) |
| `ops.report.approve` | 4.D approve, 4.E reject | project / branch (**≠ author**) |
| `ops.report.void` | 4.H void | branch / company (Admin) |
| `ops.config.manage` | template, cutoff/missing policy, SLA | company (Admin) |

**Қоидаҳои калидӣ:** `ops.report.approve` **ҳатман** аз author ҷудо (self-approval манъ, BR-OPS-11). Прораб танҳо ҳисоботи объектҳои худ (project scope). Analyst/Finance = read-only ба approved.

---

## 8. Validation

Санҷишҳои ҳатмӣ (пеш ва дар transaction); error codes (unified envelope) → [../06-api/errors.md](../06-api/errors.md); табл-и домен → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md#14-validation-санҷиш).

| Field / қоида | Rule | Error code |
|---|---|---|
| `project_id` | ҳамон `company_id`, фаъол | `ops.daily_report.project_invalid` |
| Uniqueness | `(company,project,date,shift)` ягона (status≠void) | `ops.daily_report.duplicate_for_date` (**409**) |
| `report_date` | не дар оянда (`≤ today` дар TZ-и Company); on-time window (A-DR-3: backdate ≤ N рӯз) | `ops.daily_report.date_invalid` |
| `shift` | ∈ {day, night, full} | `ops.daily_report.shift_invalid` |
| Submit → `work_summary` | non-empty | `ops.daily_report.summary_required` |
| Safety | агар `safety_incident_count > 0` → `safety_note` пур | `ops.daily_report.safety_note_required` |
| Media (policy blocking) | ягон attachment `pending` (агар policy=block) | `ops.daily_report.attachment_incomplete` |
| Edit | танҳо дар `draft` | `ops.daily_report.not_editable` |
| Approve | actor ≠ author (default) | `ops.daily_report.self_approval_forbidden` (**403**) |
| Reject | `rejection_reason` мавҷуд | `ops.daily_report.reason_required` |
| `DailyReportItem.quantity` | Decimal ≥ 0 (физикӣ, на пул) | `ops.daily_report.item_quantity_invalid` |
| Optimistic lock | `If-Match`/`row_version` мувофиқ | `ops.daily_report.version_conflict` (**409**) |

---

## 9. Idempotency & concurrency

> Умумӣ → [../06-api/idempotency.md](../06-api/idempotency.md). Offline-specific → §10.

- **Idempotency-Key** (header, ҳатмӣ барои unsafe repeatable: `create`, `:submit`, `:approve`, `:reject`, `:revise`, `attachments:commit`). Дар mobile калид = `client_uuid`. Retry бо ҳамон key + payload → ҳамон response; key бо payload-и дигар → `409 idempotency_key_conflict`.
- **Uniqueness guard (DB-level):** partial unique index `(company_id, project_id, report_date, shift) WHERE status <> 'void'` — кафолати ниҳоӣ бар зидди ду draft-и ҳамзамон (E-1).
- **Optimistic locking (`row_version` / `If-Match`):** барои `PATCH`/`:submit`/`:approve`/`:reject`. Ду approver ҳамзамон → яке `200`, дигаре `409 version_conflict`, refetch + retry (дар ин лаҳза status аллакай `approved`, пас transition manъ).
- **State-guard дар transaction:** ҳар transition дубора `status`-ро дар `transaction.atomic()` месанҷад (double-guard) пеш аз навиштан — пешгирии race «submit ва reject ҳамзамон».
- **Missing-alert idempotency:** unique `(company_id, project_id, report_date, shift, level)` дар `DailyReportMissingAlert` — Beat retry дубора нафиристад (§4.F).
- **Outbox:** event ва DB commit атомик; relay retry (at-least-once); consumer дедуп бо `event_id`.

### 9.1 Approve — pseudocode (state + version double-guard)

```python
with transaction.atomic():
    rpt = DailyReport.objects.select_for_update().get(id=rid, company_id=cid)
    if rpt.row_version != if_match:            # optimistic lock
        raise Conflict('ops.daily_report.version_conflict')
    if rpt.status != 'submitted':              # state double-guard
        raise Unprocessable('ops.daily_report.not_submitted')
    if rpt.author_id == actor.id and not company.allow_self_approve:  # BR-OPS-11
        raise Forbidden('ops.daily_report.self_approval_forbidden')
    rpt.status = 'approved'; rpt.approved_by_id = actor.id
    rpt.approved_at = now(); rpt.row_version += 1
    rpt.save()
    DailyReportReview.objects.create(report=rpt, action='approve',
        actor_id=actor.id, from_status='submitted', to_status='approved',
        request_id=req_id)
    outbox.emit('ops.daily_report.approved', {...})   # ҳамон tx
# approved = immutable; ислоҳ танҳо тавассути :revise (R8)
```

---

## 10. Offline future sync (синхронизатсияи офлайн — future)

> **Статус: FUTURE.** Flutter mobile ва sync engine → [../13-future/mobile-flutter.md](../13-future/mobile-architecture.md). Тарҳи sync + таъсир ба схема → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md#16-offline-friendly-mobile-sync-future-синхронизатсияи-офлайн). Web/API-и ҷорӣ online-only; ин ҷо контракте, ки **ҳозир** ба схема таъсир мерасонад (то migration-и вазнин лозим нашавад).

**Чаро муҳим:** прораб дар объект аксаран шабакаи заиф/нест дорад. DailyReport бояд **офлайн** сохта/пур/суратгирӣ шавад ва баъдтар sync шавад, бидуни гум ё дубораи маълумот.

- **Draft офлайн:** DailyReport `draft` комилан local буда метавонад (create + PATCH + суратҳо дар навбат). PK = **UUIDv7** (client-generated) → identity-и стабил.
- **Submit online:** гузариш ба `submitted` шабакаро талаб мекунад (approval флоу online аст); то он draft дар device мемонад.
- **Push/pull:** `POST /api/v1/ops/sync` (batch mutation бо `client_uuid` + `row_version`); pull бо `updated_after` cursor (upserts + tombstones). Server timestamp authoritative.
- **Conflict (Decision D-OPS-5): server-authoritative + surface.** Барои скалярҳо (`work_summary`, `workforce_count`) `row_version` mismatch → `conflict` бо ҳолати сервер; mobile «нусхаи сервер / нусхаи ту»-ро нишон медиҳад. Барои items/attachments (append-like) — auto-merge. **Rationale:** DailyReport факти расмист; auto last-write-wins метавонад маълумотро гум кунад. **Trade-off:** UX-и merge лозим. **Alternative (рад):** CRDT/full offline-merge — мураккаб, барои record-of-fact номувофиқ.
- **Media офлайн:** сурат дар device queue → presigned `PUT` ҳангоми шабака → `commit`; то он `upload_status=pending` (§4.B).
- **Missing-report ва офлайн (муҳим):** прораб метавонад ҳисоботро **офлайн вақти cutoff** пур карда бошад, вале submit баъди барқарор шудани шабака ояд. Пас **missing-alert набояд «дуруғ» бошад**. Mitigation: (а) L1 alert нарм (reminder, на ҷазо); (б) `DailyReportMissingAlert.resolved` вақте submit омад (ҳатто дер) — «resolved late» лог; (в) Assumption A-DR-4: window-и нарм (масалан +2–3 соат) пеш аз L2 то офлайн submit бирасад. Open Question OQ-DR-1: оё submit-и офлайн бо `client_created_at`-и пеш аз cutoff «on-time» ҳисоб шавад?
- **Security офлайн:** JWT кӯтоҳмуддат, офлайн refresh нест → ҳангоми шабака refresh (rotation, [../08-security/authentication.md](../06-api/authentication.md)); маълумоти кэш бо TTL, logout → wipe. Sync ҳамеша tenant-scoped; device наметавонад `company_id`-и дигарро гирад → cross-tenant дар sync = **CRITICAL** (§13 тест).

---

## 11. Edge cases

| # | Ҳолат | Рафтори интизорӣ |
|---|---|---|
| E-1 | **Ду draft ҳамзамон** ба ҳамон (project, date, shift) | partial unique index → яке сохта, дигаре ҳамон draft-и мавҷударо мегирад (не дуюм) |
| E-2 | **Retry-и шабака** ҳангоми create/submit | ҳамон `Idempotency-Key`/`client_uuid` → ҳамон натиҷа, дубора НЕ |
| E-3 | **Ду approver** ҳамзамон approve | `SELECT FOR UPDATE` + `row_version` → яке `200`, дигаре `409 version_conflict` (сипас `not_submitted`) |
| E-4 | **Approve ва reject ҳамзамон** | state double-guard дар tx → аввалин ғолиб, дуюм status-и навро дида рад |
| E-5 | **Submit баъди cutoff (офлайн)** | missing L1 эҳтимол фиристода шуд; submit → `resolved late`; L2 агар дар window нарасида буд, фиристода намешавад |
| E-6 | **Прораб рухсатӣ / объект таваққуф** | `working_days`/`expected=false` → scan skip; alert-и бардурӯғ нест (§4.F.6) |
| E-7 | **Ислоҳ баъди approve** | edit манъ; танҳо `:revise` → revision-и нав; қаблӣ `superseded`, нест НЕ (D-OPS-3) |
| E-8 | **Media pending дар submit** | policy=block → `422 attachment_incomplete`; policy=background → metadata submit, файл дертар (A-OPS-4a) |
| E-9 | **Project архившуда байни draft ва submit** | submit рад (`project_invalid`); draft мемонад (метавонад void шавад) |
| E-10 | **Safety incident бе note** | submit рад (`safety_note_required`) то тафсил илова нашавад |
| E-11 | **Backdate-и хеле кӯҳна** | `date_invalid` агар аз window (A-DR-3) берун; барои ислоҳи таърих → воситаи Admin (audit) |

---

## 12. Failure scenarios & rollback

| Ҳолати ноком | Рафтор / rollback | Коҳиш |
|---|---|---|
| Хатои DB дар байни submit/approve | ҳама transaction rollback (атомик); status бетағйир | `transaction.atomic()` + state double-guard |
| Event `…approved` нафиристод | DB commit шуд, event дертар relay (eventual) | **outbox** + relay retry (at-least-once) |
| Celery worker хобид (missing scan) | alert таъхир, вале гум намешавад; ҳангоми барқарор scan ҳолати ҷориро мебинад | Beat scan idempotent + alert ledger (§4.F) |
| Missing-alert дубора | unique `(project,date,shift,level)` → дуюм рад | alert ledger unique index |
| Presigned upload ноком | attachment `pending`; submit блок ё background (policy) | retry upload; orphan cleanup Celery |
| Approve вақте status аллакай тағйир | `409 version_conflict` → refetch; агар approved → transition manъ | optimistic lock + state guard |
| Offline conflict (ду device) | `conflict` бо ҳолати сервер, mobile surface | server-authoritative (D-OPS-5) |
| Cross-tenant query/sync | **CRITICAL** — блок дар manager/middleware | tenant-scoped manager + тест |

---

## 13. Audit

Append-only `audit_log` (immutable) + `DailyReportReview` (таърихи approval-и домен) → context DECISIONS; табл → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md#613-dailyreportreview-append-only--таърихи-approval).

- **Амалҳо:** create(draft), edit, submit, approve, reject/request_changes, resubmit, revise, void, missing-alert (L1/L2), attachment add/commit.
- **Fields:** `actor` (ё `system` барои Beat missing/SLA), `company`, `branch`, `role`, `action`, `entity_type=DailyReport`, `entity_id`, `old`, `new`, `reason` (`rejection_reason`/void reason), `request_id`, `ip`, `user_agent`, `ts`, `source` (web/mobile/system).
- **Approve** → `approved_by` сабт; **separation of duties** — approver ≠ author барои тафтиш.
- **Reject/void** → `reason` ҳатмӣ.
- **Missing-alert** → `source=system`, `actor=null`, линк ба `(project, report_date, shift, level)`.
- **Revision** → линки `revises_report_id` (traceability байни версияҳо).
- **Immutability:** approved-ро тағйир додани мустақим дар лог зоҳир намешавад, зеро transition манъ; ҳама ислоҳ = revision (D-OPS-3).

---

## 14. Acceptance criteria

- [ ] Прораб DailyReport-и `draft` барои `(project, date, shift)` месозад; такрор → ҳамон draft (не дуюм); submitted/approved-и такрорӣ → `409 duplicate_for_date`.
- [ ] Submit талаб мекунад `work_summary` non-empty ва safety-note (агар incident>0); вагарна `422`.
- [ ] Submit → `submitted`, locked; муаллиф дигар таҳрир карда наметавонад (BR-OPS-09).
- [ ] Approve танҳо аз `submitted`, актор `ops.report.approve` **ва ≠ author** → вагарна `403 self_approval_forbidden`.
- [ ] Reject/request_changes бо `rejection_reason` ҳатмӣ → `rejected` → author edit → resubmit (цикл кор мекунад).
- [ ] Approved = **immutable**; ислоҳ танҳо тавассути `:revise` (revision-и нав, `revises_report_id`, қаблӣ superseded, нест НЕ).
- [ ] **Media:** presigned `:init`→PUT→`:commit`, signed URL бо authz ПЕШ аз signing, bucket private; policy media-и pending дар submit (block/background) кор мекунад.
- [ ] **Missing-report alert:** объекти `expected` бе submit баъди cutoff → L1 (прораб), баъди escalate_after → L2 (manager); **идемпотент** (як бор ба level); submit → resolved; рӯзи ғайрикорӣ/expected=false → skip.
- [ ] **Approval SLA:** submitted-и дерафтода → escalation, идемпотент.
- [ ] **Idempotency:** create/submit/approve/revise такрор бо ҳамон key → як натиҷа.
- [ ] **Optimistic lock:** ду approver-и параллел → яке `200`, дигаре `409 version_conflict`.
- [ ] State machine (§5) риоя; гузаришҳои манъ (`approved→draft`, `void→*`) блок.
- [ ] Ҳар амал (аз ҷумла missing/SLA-и system) дар `audit_log` + `DailyReportReview` бо actor/old/new/reason/request_id.
- [ ] Ягон query/sync cross-tenant DailyReport бармегардонад НЕ (тести isolation сабз).
- [ ] **(Future)** Offline: draft local (UUIDv7), submit online, conflict server-authoritative + surface; missing-alert офлайн submit-ро false-positive намекунад (resolved late).

---

## 15. Open questions & Assumptions (workflow-specific)

Манбаи пурра → [../03-domains/tasks-daily-reports.md](../03-domains/tasks-daily-reports.md), [../ASSUMPTIONS.md](../ASSUMPTIONS.md), [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

**Assumptions:**
- **A-DR-1** — default `expected=true`, cutoff `20:00` (TZ-и Company, `Asia/Dushanbe`), working_days Ду–Шб (config per project).
- **A-DR-2** — draft submit-нашуда = ҳанӯз «missing» (танҳо submitted/approved сигналро мепӯшад).
- **A-DR-3** — backdate-и `report_date` то ≤ N рӯз иҷозат (масалан 3); аз он берун → Admin tool + audit.
- **A-DR-4** — window-и нарм (масалан +2–3 соат) байни cutoff ва L2 то офлайн submit бирасад.
- **A-OPS-3** — Company метавонад self-approve-ро иҷозат диҳад (объекти хурд).
- **A-OPS-4a** — default media policy = **block** submit то upload тамом (то ҳисоботи «бе сурат» approve нашавад).
- **A-OPS-5** — approval SLA (default 24 соат) → escalation. **A-OPS-8** — timezone-и Company (default `Asia/Dushanbe`).

**Open questions:**
- **OQ-DR-1** — submit-и офлайн бо `client_created_at`-и пеш аз cutoff «on-time» ҳисоб шавад ё не?
- **OQ-DR-2** — оё missing-report метавонад ба KPI/disциплинаи прораб баста шавад (reports-catalog)?
- **OQ-DR-3** — reminder-и «draft-и нотамом дорӣ» ҷудо аз missing-alert лозим аст?
- **OQ-OPS-3** — оё approved-ро `void` кардан иҷозат (permission-и махсус)?
- **OQ-OPS-4** — submit бо media-и нотамом: block ё background upload (per Company)?
- **OQ-OPS-5** — оё Customer-и portal punch-list/ҳисоботи ба Unit-и худро мебинад?
