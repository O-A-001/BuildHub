# Phase 9 — Workforce (Кормандон ва Пудратчиён / Employees & Contractors)

> **Roadmap phase.** Ин ҳуҷҷат нақшаи иҷроии (delivery plan) ду домени операционист:
> [`workforce`](../03-domains/employees.md) (Employee, Department, Position, Assignment,
> **Attendance/табел**) ва [`contractors`](../03-domains/contractors.md) (Contractor,
> Agreement, WorkPackage, Progress, Settlement). Ин ҷо **чӣ, бо кадом тартиб ва бо кадом
> критерияи қабул** сохта мешавад — на тавсифи домен (он дар файлҳои `03-domains`).
>
> Истилоҳ → [GLOSSARY](../GLOSSARY.md#8-hr) · Қарорҳо → [DECISIONS](../DECISIONS.md) ·
> Assumptions → [ASSUMPTIONS](../ASSUMPTIONS.md) · Open Q → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

| | |
|---|---|
| **Phase** | 9 — Workforce (Employees & Contractors) |
| **Status** | Draft · v0.1 |
| **Марҳилаи маҳсулот** | **Operations** (POST-MVP) — берун аз MVP (Phase 0–6). Ниг. [master-roadmap](./master-roadmap.md#3-харитаи-фазаҳои-маҳсулот--phase-ҳои-роадмап) |
| **Domain (app)** | [`workforce`](../03-domains/employees.md) · [`contractors`](../03-domains/contractors.md) |
| **Depends on** | Phase 1 (Company/Tenant, Users, RBAC, Audit), Phase 2 (Project/Building — assignment scope), Phase 4 (Finance — money ledger patterns), Phase 6 (GA gate) |
| **Blocks** | Construction/estimates (Phase 7), Daily reports (tasks), BI-и меҳнат (Phase 9 BI) — онҳо ба Employee/Contractor такя мекунанд |

> **Эзоҳ дар бораи слоти роадмап.** [master-roadmap.md](./master-roadmap.md) Operations-ро дар Phase 7–9
> гурӯҳбандӣ мекунад (Construction · Docs · BI/эквайринг/mobile). «Workforce» як модули операционист,
> ки [modules.md §4.6](../02-product/modules.md) онро **Future — Operations phase** таъриф кардааст.
> Ҷойгиршавии дақиқи он дар байни Phase 7–9 ва оё зермаҷмӯи read-only «staff directory» ба MVP
> кашида мешавад — **Open Question OQ-EMP-1 / OQ-RM9-1** (ниг. §12), **на факт**.

---

## 1. Objective (Ҳадаф)

Дар охири ин phase ширкат (Tenant) метавонад:

1. **Сабти кадрӣ (HR/personnel record)** нигоҳ дорад — Employee бо профил, шӯъба (department),
   вазифа (position), филиал, employment type, status ва ҳуҷҷатҳо; **бо ё бе логин** (Employee ≠ User).
2. **Оргструктура** созад — Department (иерархӣ) + Position, ва кормандро ба **branch/project**
   assign кунад (assignment ≠ RBAC scope).
3. **Ҳузур/табел (attendance)** сабт кунад — рӯз/соат, ғоибӣ, коррексия, ҷамъбасти моҳона (timesheet).
4. **Пудратчиён (contractors)** идора кунад — реестр, тахассус (specialization), созишномаи пудратӣ,
   пакетҳои кор (WorkPackage), прогресс + қабули сифат, ва ҳисоббаробаркунӣ (settlement, money **OUT**).

**Натиҷаи асосӣ (outcome):** ширкат ду тарафи иҷроро мебинад — **дохилӣ** (кормандон + меҳнат) ва
**берунӣ** (пудратчиён + кори қабулшуда) — ки заминаи Phase 7 (construction/смета), daily reports ва
BI-и меҳнат мешавад. **Money OUT** (пардохт ба пудратчӣ) ҳамон invariant-ҳои Decimal/immutable/сторно-и
Phase 4-ро истифода мебарад, вале ledger-и ҷудогона.

**Метрикаи муваффақият (Assumption A-RM9-1, тасдиқ дар product):**
- Табели моҳонаи 200 корманд < 2s (p95) генератсия ва export мешавад.
- Ҳисоби қарзи (debt/aging) ҳама пудратчиён < 800ms (p95) дар дашборд.

---

## 2. Scope (Доираи phase)

Ин phase ду домен (`workforce` + `contractors`) аст, ба chunk-ҳои хурд (mini-releases R1…R4)
ҷудо шуда — ҳар кадом мустақилона deploy ва тест мешавад:

| Release | Ном | Мазмуни асосӣ | Домен |
|---|---|---|---|
| **R1** | Employees & Org | Department, Position, Employee CRUD + status lifecycle + Assignment (branch/project) + documents | `workforce` |
| **R2** | Attendance (табел) | AttendanceRecord (рӯз/соат), ғоибӣ, коррексия, ҷамъбасти моҳона (timesheet), export | `workforce` |
| **R3** | Contractors & Agreements | Contractor реестр, Specialization, ContractorDocument (expiry), ContractorAgreement | `contractors` |
| **R4** | Work & Settlement | WorkPackage, ProgressEntry + QualityInspection (приёмка), SettlementLedger + ContractorPayment (money OUT) + debt/aging + Rating | `contractors` |

> **Тартиб (rationale):** R1 асос — бе Employee/оргструктура attendance маъно надорад. R2 ба R1 такя
> мекунад (табел барои корманди мавҷуд). R3 (contractors) мустақил аст, вале баъд аз R1–R2 гузошта
> мешавад, чунки бахши **дохилӣ (staff)** арзиши демо-и барвақттар медиҳад ва pattern-и document/status-ро
> такрор истифода мебарад. R4 охирин, чунки settlement (money OUT) ба схемаи мукаммали R3 (Agreement/WorkPackage)
> ва ба ledger-pattern-и Phase 4 такя мекунад.
> **Trade-off:** R3–R4 (contractors) метавонад пурра ба Phase 7 (Construction) кӯчонида шавад, агар
> даста хурд бошад — вале он гоҳ иҷро (execution side) бе settlement мемонад. **Alternative (рад шуд):**
> сохтани contractors аввал — вале бе оргструктура/document-pattern-и R1 re-work талаб мекард.

---

## 3. Out of scope (Берун аз доира — ҷудо нигоҳ дор)

- **Payroll engine** — ҳисоби музд, начисления/удержания, налог/социальные, payslip, ведомость.
  Salary дар ин ҷо танҳо **reference** (маълумотнома, perm-gated), на ledger. → future, ADR алоҳида
  ([employees §2](../03-domains/employees.md)).
- **Leave management-и пурра** — заявка/баланси рухсатӣ, approval workflow, календари праздник.
  R2 танҳо status `leave`-ро дар табел қайд мекунад, гардиши approval-ро не (Open Q OQ-EMP-5).
- **Recruitment / ATS**, **Performance review-и расмӣ (OKR/KPI/360°)**, **benefits/LMS**,
  **shift scheduling-и мураккаб**, **biometric/face-recognition** → [13-future](../13-future/).
- **Procurement / material / warehouse** → [procurement](../03-domains/procurement.md),
  [warehouses-inventory](../03-domains/warehouses-inventory.md). Ин ҷо `material` танҳо ҳамчун
  **payment basis**-и WorkPackage зикр мешавад, инвентаризатсия не.
- **Construction estimates / смета-и пурра, графики Гантт / CPM** → Phase 7
  ([construction](../03-domains/construction.md)). Ин ҷо танҳо санаҳои план/факт.
- **Tender / RFQ / bidding** → future.
- **User/Membership/Roles/Session** → [accounts-memberships](../03-domains/accounts-memberships.md).
  Ин ҷо танҳо **пайванди ихтиёрӣ** `Employee ↔ User` (`1:0..1`).
- **Интегратсияи бонк** барои пардохти автоматӣ — пардохт ба пудратчӣ **офлайн** сабт мешавад
  (Assumption [A-CT-1](../03-domains/contractors.md#3-assumptions--open-questions)).

---

## 4. Dependencies (Вобастагиҳо)

**Пеш аз оғоз (hard, аз Core):**

| Вобастагӣ | Манбаъ | Барои чӣ |
|---|---|---|
| Company / Tenant + `company_id` | [companies](../03-domains/companies.md), [INV-001](../05-data/invariants.md) | ҳар сатр company-scoped |
| Tenant middleware + `TenantScopedManager` | [data-isolation](../04-architecture/data-isolation.md), [authorization](../06-api/authorization.md) | isolation |
| Users / Membership / RBAC + scope | [accounts-memberships](../03-domains/accounts-memberships.md), [permissions-matrix](../02-product/permissions-matrix.md) | иҷозатҳо `employee.*`, `contractor.*`; пайванди `Employee↔User` |
| Branch + Project | [companies](../03-domains/companies.md), [properties](../03-domains/properties.md) | assignment scope (branch/project) |
| Files (S3/MinIO + signed URL, authz пеш аз signing) | [file-storage](../04-architecture/file-storage.md), [file-security](../08-security/file-security.md) | Employee/Contractor documents |
| Money (Decimal, currency-aware, immutable ledger, сторно) | [DECISIONS: Money](../DECISIONS.md), [payments](../03-domains/payments.md) | ContractorPayment + settlement (R4) |
| Audit log (append-only) | [audit](../03-domains/audit.md), [audit-policy](../08-security/audit-policy.md) | сабти CRUD/status/salary/payment |
| Error envelope + pagination + Idempotency + optimistic lock | [errors](../06-api/errors.md), [pagination-filtering](../06-api/pagination-filtering.md), [idempotency](../06-api/idempotency.md), [concurrency](../06-api/concurrency.md) | API-и ягона, settlement idempotent |

**Дохилӣ (байни release-ҳо):** R2→R1, R4→R3; R3 ба R1–R2 танҳо нарм (soft) вобаста.

**Инфрасохт:** PostgreSQL, Redis (cache + Channels), Celery + Beat (probation/contract expiry,
табели рӯзонаро мекушояд/мебандад, document-expiry alert, aging recompute), S3/MinIO (документ) —
ниг. [10-infrastructure](../10-infrastructure/), [background-jobs](../04-architecture/background-jobs.md).

---

## 5. Deliverables (Маҳсулоти таҳвилшаванда)

| # | Deliverable | Release | Тип |
|---|---|---|---|
| D1 | `workforce` Django app + models (Department, Position, Employee, EmployeeAssignment) | R1 | Backend |
| D2 | Employee CRUD API + tenant-scoped managers + field-level salary gate | R1 | Backend |
| D3 | Employee documents (owner=Employee) + signed-URL flow | R1 | Backend |
| D4 | `AttendanceRecord` model + `AttendanceService` (open/close, коррексия) | R2 | Backend |
| D5 | Monthly timesheet (табел) read-model + export (Excel/PDF) | R2 | Backend |
| D6 | `contractors` app + models (Contractor, Specialization, ContractorDocument, ContractorAgreement) | R3 | Backend |
| D7 | `WorkPackage` + `ProgressEntry` + `QualityInspection`/`Defect` + workflow (submit→verify→accept) | R4 | Backend |
| D8 | `SettlementLedger` (immutable) + `ContractorPayment` (money OUT + сторно) + debt/aging | R4 | Backend |
| D9 | Domain events (`employee.*`, `attendance.*`, `contractor.*`, `settlement.*`) | R1–R4 | Backend |
| D10 | web-dashboard: Employees list/detail, org tree, assignment | R1 | Frontend |
| D11 | web-dashboard: Attendance grid (табел) + коррексия + export | R2 | Frontend |
| D12 | web-dashboard: Contractors registry, agreement, work packages, progress/acceptance | R3–R4 | Frontend |
| D13 | web-dashboard: Contractor settlement/debt panel | R4 | Frontend |
| D14 | OpenAPI spec (drf-spectacular) барои ҳама endpoint | R1–R4 | Docs/API |
| D15 | Seed/fixtures (Specialization каталог, Position намунавӣ) + Excel template | R1–R3 | QA/Docs |

---

## 6. Database changes (Тағйироти пойгоҳи додаҳо)

> Схемаи каноникӣ → [employees §6](../03-domains/employees.md) ва [contractors §6](../03-domains/contractors.md),
> [entity-catalog](../05-data/entity-catalog.md). Ин ҷо **танҳо migration-ҳо аз рӯи release**. Ҳар jadval:
> `company_id NOT NULL FK→company`, `id`, timestamps, `row_version int`, `is_deleted bool` (soft-delete),
> composite `UNIQUE(company_id, id)` ва composite-FK same-tenant ([INV-001](../05-data/invariants.md)).

### R1 — Employees & Org

```
department(company_id, id, parent_id NULL, name, code, head_employee_id NULL, ...)  -- иерархӣ
position(company_id, id, title, code, grade NULL, ...)                              -- reference; ≠ RBAC Role
employee(company_id, id, user_id NULL,                 -- 1:0..1 пайванд ба User
         first_name, last_name, patronymic, phone, email,
         department_id NULL, position_id NULL, branch_id NULL,
         employment_type employment_type_enum, status employee_status DEFAULT 'active',
         hired_at date, terminated_at date NULL, probation_until date NULL,
         salary_amount numeric(18,2) NULL, salary_currency char(3) DEFAULT 'TJS',  -- SENSITIVE, perm-gated
         ...)
employee_assignment(company_id, id, employee_id, project_id NULL, branch_id NULL,
                    allocation_pct numeric(5,2), valid_from, valid_to NULL, is_primary bool)
```
- `employee.user_id` **NULLABLE + partial UNIQUE** `(company_id, user_id) WHERE user_id IS NOT NULL` —
  як User ↔ як Employee дар як tenant. **Rationale:** Employee метавонад логин надошта бошад
  (коргар/прораб). **Alternative (рад):** Employee-ро зерсинфи User кардан — logins-и беруна маҷбур мешуд.
- `salary_amount` **field-level authorization** (`employee.salary.read/update`) — дар serializer
  gate, на танҳо UI. **Trade-off:** мураккабии serializer; **Risk:** leak дар export/log — mitigation §9.
- Enum `employment_type`: `full_time | part_time | contract | temporary | intern | seasonal`.
- Enum `employee_status`: `active → on_leave → suspended → terminated` (+ `probation` дохили active,
  ниг. [status-transitions](../05-data/status-transitions.md)).
- Индексҳо: `employee(company_id, status)`, `employee(company_id, department_id)`,
  `employee_assignment(company_id, project_id)` — ниг. [indexing-strategy](../05-data/indexing-strategy.md).

### R2 — Attendance (табел)

```
attendance_record(company_id, id, employee_id, work_date date,
                  status attendance_status,        -- present|absent|leave|sick|holiday|remote
                  check_in timestamptz NULL, check_out timestamptz NULL,
                  hours numeric(5,2) NULL, source att_source,   -- manual|import|scheduled
                  note text NULL, corrected_from_id NULL, ...)   -- коррексия = сатри нав
```
- **Партиал UNIQUE** `(company_id, employee_id, work_date) WHERE corrected_from_id IS NULL` — як сатри
  «фаъол» ба як корманд/рӯз. **Коррексия = сатри нав** (`corrected_from_id`), на UPDATE — audit-trail.
- Enum `attendance_status`: `present | absent | leave | sick | holiday | remote | business_trip`.
- `hours` **Decimal** (numeric), ҳаргиз float. Timesheet моҳона = агрегатсия (read-model, ихтиёран Redis-cache).
- Индекс: `attendance_record(company_id, employee_id, work_date)`, `attendance_record(company_id, work_date)`.

### R3 — Contractors & Agreements

```
specialization(company_id, id, name, code, ...)             -- seed глобалӣ + company-scoped
contractor(company_id, id, kind contractor_kind,            -- company|individual
           name, inn NULL, phone, email, status contractor_status,
           bank_account NULL, rating_avg numeric(3,2) NULL, ...)   -- rating = derived (A-CT-4)
contractor_specialization(company_id, id, contractor_id, specialization_id)  -- M:N
contractor_document(company_id, id, contractor_id, doc_type, file_key,
                    valid_from NULL, valid_to NULL, ...)     -- license/insurance/cert; expiry alert
contractor_agreement(company_id, id, contractor_id, project_id NULL,
                     number, total_amount numeric(18,2), currency char(3),
                     advance_amount numeric(18,2) NULL, retention_pct numeric(5,2) NULL,
                     status agreement_status, signed_at NULL, valid_from, valid_to NULL, ...)
```
- Enum `contractor_kind`: `company | individual`; `contractor_status`: `active | blocked | archived`;
  `agreement_status`: `draft → active → suspended → closed → terminated`.
- `rating_avg` **derived** аз rating event-ҳо (R4), **на** майдони дастӣ (A-CT-4).

### R4 — Work & Settlement (money OUT)

```
work_package(company_id, id, agreement_id, name, unit_of_measure, qty numeric(14,3),
             unit_price numeric(18,2), payment_basis pay_basis, property_scope NULL,
             status wp_status, planned_start NULL, planned_end NULL, ...)
progress_entry(company_id, id, work_package_id, period, qty_done numeric(14,3),
               status progress_status, submitted_by, verified_by NULL, ...)  -- submit→verify
quality_inspection(company_id, id, progress_entry_id, result inspection_result,  -- accepted|rework|rejected
                   inspector_id, defects jsonb NULL, ...)
settlement_ledger(company_id, id, contractor_id, agreement_id, entry_type ledger_entry,  -- accrual|advance|payment|retention_hold|retention_release|penalty
                  amount numeric(18,2), currency char(3), ref_id NULL, reason,
                  reverses_id NULL, created_by, created_at)                      -- APPEND-ONLY
contractor_payment(company_id, id, contractor_id, agreement_id, amount numeric(18,2),
                   currency char(3), method, paid_at, reverses_id NULL, ...)     -- immutable + сторно
```
- **Начисление (accrual) танҳо аз кори қабулшуда** (A-CT-2): `progress_entry` бояд `quality_inspection.result='accepted'`
  гирад, вагарна ба ledger charge намезанад. **Пул кори қабулшударо пайравӣ мекунад.**
- `settlement_ledger` **append-only**, `contractor_payment` **immutable**; коррексия = сатри reversal
  (`reverses_id`), на UPDATE/DELETE ([invariants — ledger](../05-data/invariants.md)).
- `retention` (гарантийное удержание) = `retention_hold` ҳангоми accrual, `retention_release` баъди
  warranty period (Assumption A-CT-5). Debt/aging = агрегатсияи ledger (read-model + Celery recompute).
- Enum `payment_basis`: `unit_rate | lump_sum | material | time`; `wp_status`: `planned → in_progress → done → accepted`.

> Migration-ҳо additive/backward-compatible; тартиб → [migration-strategy](../05-data/migration-strategy.md).

---

## 7. APIs

> Манбаи ягона → [endpoint-catalog](../06-api/endpoint-catalog.md). Ин ҷо танҳо тақсимот аз рӯи release.
> Ҳама `/api/v1/`, RBAC `employee.*` / `contractor.*`, unsafe repeatable → `Idempotency-Key` (✅),
> mutate → `row_version`.

| Release | Endpoints (намунаҳои асосӣ) |
|---|---|
| **R1** | `GET/POST /employees`, `GET/PATCH/DELETE /employees/{id}`, `GET /employees/{id}/salary` (perm-gated), `PUT /employees/{id}/salary` ✅, `POST /employees/{id}/documents`, `GET/POST /departments`, `GET/POST /positions`, `POST /employees/{id}/assignments`, `POST /employees/{id}/link-user` |
| **R2** | `GET/POST /attendance`, `POST /attendance/{id}/correct`, `GET /attendance/timesheet?month=&departmentId=`, `POST /attendance/bulk` ✅, `GET /attendance/export?month=` |
| **R3** | `GET/POST /contractors`, `GET/PATCH /contractors/{id}`, `POST /contractors/{id}/documents`, `GET/POST /specializations`, `GET/POST /contractors/{id}/agreements`, `PATCH /agreements/{id}` |
| **R4** | `POST /agreements/{id}/work-packages`, `POST /work-packages/{id}/progress`, `POST /progress/{id}/verify` ✅, `POST /progress/{id}/inspect`, `GET /contractors/{id}/settlement`, `POST /contractors/{id}/payments` ✅, `POST /payments/{id}/reverse` ✅, `POST /rating` |

**Errors** → [errors.md](../06-api/errors.md): `VALIDATION_ERROR` (422), `ROW_VERSION_CONFLICT` (409),
`TENANT_ISOLATION_VIOLATION` (403/404), `FIELD_FORBIDDEN` (403, salary бе иҷозат),
`ATTENDANCE_DUPLICATE_DATE` (409), `PROGRESS_NOT_ACCEPTED` (422, accrual бе приёмка),
`LEDGER_IMMUTABLE` (409, кӯшиши UPDATE), `IDEMPOTENCY_KEY_REUSED` (409).

---

## 8. Screens (Экранҳо — web-dashboard)

> App: `web-dashboard` (Next.js). Компонентҳо аз `packages/ui`. Frontend arch →
> [09-frontend](../09-frontend/), [screens-catalog](../09-frontend/screens-catalog.md).
> RU/TJ localization ([localization](../02-product/localization.md)).

| Screen | Release | Тавсиф |
|---|---|---|
| **Employees list + create** | R1 | jadval (filter: department, status, branch), форми Employee; salary сутун танҳо агар иҷозат |
| **Employee detail** | R1 | профил, ҳуҷҷатҳо, assignment (project/branch), status panel; link/unlink User |
| **Org chart (дарахт)** | R1 | Department иерархӣ → employee; drag-free, read-first |
| **Attendance grid (табел)** | R2 | matrix: сатр=корманд, сутун=рӯзи моҳ; ранг=status; ячейка edit; коррексия (сатри нав); export |
| **Timesheet summary** | R2 | ҷамъбасти моҳона (present/leave/hours) per корманд/department |
| **Contractors registry** | R3 | jadval (specialization, status, rating, debt), форми Contractor + документ (expiry badge) |
| **Agreement + Work packages** | R3–R4 | созишнома, пакетҳои кор, санаҳои план/факт, payment basis |
| **Progress & Acceptance (приёмка)** | R4 | submit progress → verify → quality inspection (accept/rework/reject) + defects |
| **Settlement / Debt panel** | R4 | ledger (accrual/advance/payment/retention), qarz ҷорӣ + aging; пардохт + сторно (perm-gated) |

Realtime (табел/приёмка refresh) → [websocket-events](../06-api/websocket-events.md),
[realtime-architecture](../04-architecture/realtime-architecture.md) — event
`attendance.updated`, `progress.accepted`, `settlement.posted`.

---

## 9. Security

Такя ба [08-security](../08-security/threat-model.md), [authorization](../06-api/authorization.md),
[data-protection](../08-security/data-protection.md):

- **Tenant isolation (муҳимтарин):** ҳар query аз `TenantScopedManager`; cross-tenant read/write →
  `TENANT_ISOLATION_VIOLATION`, лог ба [threat-model](../08-security/threat-model.md). Composite-FK
  ([INV-001](../05-data/invariants.md)) кафолати DB-сатҳ. Reester-и Contractor ва Employee **tenant-scoped**
  ([A-CT-3](../03-domains/contractors.md#3-assumptions--open-questions)).
- **RBAC + scope:** `employee.read/create/update/delete`, `employee.salary.read/update`,
  `employee.assignment.*`, `attendance.read/write/correct/export`, `contractor.*`, `agreement.*`,
  `settlement.read`, `contractor.payment.create/reverse` — scope company/branch/project/own
  ([permissions-matrix](../02-product/permissions-matrix.md)). Мисол: Project Manager кормандони
  **ба лоиҳааш assign-шуда**-ро (scope=project) мебинад, salary НЕ; Employee профили **худ** (scope=own).
- **Field-level salary gate:** `salary_amount` танҳо бо `employee.salary.read`; дар serializer,
  export ва log **redact** — на танҳо махфӣ дар UI. **Risk:** leak дар CSV/PDF/audit `new` — тест махсус §10.
- **Documents:** файл ба **private bucket** (S3/MinIO); authorization **пеш аз** signed URL
  ([file-security](../08-security/file-security.md)); санҷиши андоза/навъ; сканкунӣ; expiry alert (Celery).
- **Money OUT (contractor payment):** immutable ledger + сторно; **accrual танҳо баъди приёмка**
  (A-CT-2) — санҷиши серверӣ, на UI; Idempotency-Key барои `payments`/`verify`; audit ҳар постинг.
- **Optimistic locking:** `row_version` дар `PATCH /employees`, `PUT /salary`, agreement/progress;
  settlement postings бо `SELECT FOR UPDATE` рӯи balance ([concurrency](../06-api/concurrency.md)).
- **PII:** Employee (паспорт, телефон, salary) — маълумоти шахсӣ; retention/минимизатсия →
  [retention-policy](../05-data/retention-policy.md), [data-protection](../08-security/data-protection.md).

---

## 10. Tests

| Сатҳ | Фокус | Release |
|---|---|---|
| **Unit** | Employee status guard (гузариши манъшуда рад), assignment allocation, salary Decimal/currency, attendance dup-date, ledger accrual танҳо баъди `accepted` | R1–R4 |
| **Integration (API)** | CRUD + RBAC matrix (иҷозат/рад), `row_version` conflict → 409, tenant isolation (корбари A → employee/contractor-и B = 404), salary gate (бе иҷозат → 403 + redact) | R1–R4 |
| **Attendance** | коррексия = сатри нав (қаблӣ дастнахӯрда), timesheet агрегатсия дуруст, bulk idempotent, export TJ+RU | R2 |
| **Contractor money** | accrual бе приёмка → `PROGRESS_NOT_ACCEPTED`, ledger immutable (UPDATE → 409), reversal balance-ро ислоҳ мекунад, retention hold/release, aging дуруст | R4 |
| **Concurrency** | 2 payment/verify ҳамзамон → Idempotency/lock; balance drift нест | R4 |
| **Events** | `employee.*`, `attendance.updated`, `progress.accepted`, `settlement.posted` эмит + WS delivery | R1–R4 |
| **E2E (web)** | Employee → assignment → табел → export; Contractor → agreement → work package → progress → приёмка → payment → debt | R1–R4 |
| **Security** | cross-tenant fuzzing, salary leak дар export/log/audit, signed-URL authz, PII redact | R1–R4 |

Стандартҳо → [11-quality](../11-quality/), [test-matrix](../11-quality/test-matrix.md).
Ҳадаф: coverage ≥ 80% domain service layer (Assumption A-RM9-2).

---

## 11. Acceptance criteria (Критерияи қабул)

**R1 — Employees & Org**
- [ ] Employee CRUD + status lifecycle; Employee **бе** User сохта мешавад (`user_id NULL`).
- [ ] Як User ↔ як Employee дар як tenant (partial unique); link/unlink кор мекунад.
- [ ] `salary_amount` танҳо бо `employee.salary.read` дида мешавад; бе иҷозат → 403 + redact дар response/export.
- [ ] Assignment (project/branch) сохта мешавад ва **≠** RBAC scope (тест ҷудо).
- [ ] Department иерархӣ; org chart намоиш; parent ва child як `company_id`.

**R2 — Attendance**
- [ ] Як сатри фаъол ба корманд/рӯз; **коррексия = сатри нав** (қаблӣ дастнахӯрда).
- [ ] `hours` Decimal; timesheet моҳона агрегатсия дуруст; export Excel/PDF TJ+RU.
- [ ] Bulk attendance бо Idempotency-Key; такрор → ҳамон натиҷа.

**R3 — Contractors & Agreements**
- [ ] Contractor реестр (company/individual) + specialization (M:N) + document бо expiry alert.
- [ ] ContractorAgreement status lifecycle; retention_pct/advance нигоҳ дошта мешавад.

**R4 — Work & Settlement**
- [ ] WorkPackage + ProgressEntry (submit→verify) + QualityInspection (accept/rework/reject).
- [ ] **Accrual танҳо баъди `accepted`** (A-CT-2); progress бе приёмка → `PROGRESS_NOT_ACCEPTED`.
- [ ] `settlement_ledger` append-only + `contractor_payment` immutable; коррексия = reversal.
- [ ] Debt/aging дуруст; retention hold/release кор мекунад; rating derived аз event.

**Умумӣ (ҳама release):** OpenAPI навшуда; audit ба ҳар mutate; RBAC тест сабз; TJ+RU labels.

---

## 12. Risks (Хатарҳо)

| # | Хатар | Эҳтимол/Таъсир | Mitigation |
|---|---|---|---|
| RM9-R1 | **Salary/PII leak** дар export/log/audit `new` | паст/критикӣ | field-level gate дар serializer, redact дар export/log, тести махсус, review |
| RM9-R2 | **Scope creep → payroll/HRM** ба ин phase кашида шавад | баланд/баланд | Out of scope §3 қатъӣ; salary = reference, на ledger; payroll = ADR future |
| RM9-R3 | **Employee vs User омехта** (assignment ≠ RBAC scope) | миёна/миёна | модели ҷудо, `user_id NULL`, тести E-4 ([employees §12](../03-domains/employees.md)) |
| RM9-R4 | **Money OUT ledger** — accrual бе приёмка ё balance drift | паст/критикӣ | A-CT-2 серверӣ, immutable ledger, SELECT FOR UPDATE, Idempotency, concurrency тест |
| RM9-R5 | **Contractors домени калон** ба roadmap fit намешавад | миёна/миёна | R3–R4 ҷудо; имкони кӯчонидан ба Phase 7; feature-flag |
| RM9-R6 | **Attendance коррексия** таърихро вайрон кунад | паст/миёна | коррексия = сатри нав (`corrected_from_id`), партиал unique, audit |
| RM9-R7 | **Cross-tenant leak** дар contractor/employee реестр | паст/критикӣ | composite-FK, TenantScopedManager, security tests |

Open Questions → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md): **OQ-RM9-1** слоти дақиқи Phase (7 ё 9) ва
staff-directory дар MVP; **OQ-EMP-2** оё Employee salary-и худро мебинад; **OQ-EMP-5** leave approval;
формати табел барои export/1С.

---

## 13. Definition of Done (Таърифи «Тайёр»)

Phase 9 (Workforce) **Done** аст, вақте:

1. **Ҳама R1–R4 acceptance criteria (§11)** сабз — тестҳо дар CI мегузаранд.
2. **Тест coverage** ≥ ҳадаф (§10); security + concurrency + money-ledger тестҳо мавҷуд ва сабз.
3. **OpenAPI (drf-spectacular)** барои ҳама endpoint нашршуда ва бо
   [endpoint-catalog](../06-api/endpoint-catalog.md) ҳамоҳанг.
4. **Audit** ба ҳар mutate (Employee/Attendance/Contractor CRUD, salary, agreement, settlement, payment)
   ([audit](../03-domains/audit.md), [audit-policy](../08-security/audit-policy.md)).
5. **RBAC + field-level salary gate** пурра: [permissions-matrix](../02-product/permissions-matrix.md)
   `employee.*` / `contractor.*` пур ва тестшуда; scope риоя; salary redact тест сабз.
6. **Events** (`employee.*`, `attendance.*`, `contractor.*`, `settlement.*`) эмит ва документиронидашуда
   ([event-architecture](../04-architecture/event-architecture.md), [websocket-events](../06-api/websocket-events.md)).
7. **web-dashboard** экранҳо (§8) кор мекунанд, responsive, TJ+RU.
8. **Celery Beat jobs** фаъол: probation/contract expiry, document-expiry alert, табели рӯзона,
   aging recompute ([background-jobs](../04-architecture/background-jobs.md)).
9. **Money invariants** (immutable ledger, сторно, Decimal, accrual баъди приёмка) тестшуда ва бо
   [invariants](../05-data/invariants.md) мувофиқ.
10. **Docs синхрон:** [employees.md](../03-domains/employees.md), [contractors.md](../03-domains/contractors.md),
    [status-transitions](../05-data/status-transitions.md) бо реализатсия мувофиқ; Assumptions/Open Q навкардашуда.
11. **Demo:** Employee → assignment → табел → export **ва** Contractor → agreement → work package →
    progress → приёмка → payment → debt — end-to-end дар stage.

---

## 14. Cross-links

- Домен: [employees (workforce)](../03-domains/employees.md) · [contractors](../03-domains/contractors.md) · [accounts-memberships](../03-domains/accounts-memberships.md) · [construction](../03-domains/construction.md) · [tasks-daily-reports](../03-domains/tasks-daily-reports.md)
- Data: [entity-catalog](../05-data/entity-catalog.md) · [invariants](../05-data/invariants.md) · [status-transitions](../05-data/status-transitions.md) · [indexing-strategy](../05-data/indexing-strategy.md) · [retention-policy](../05-data/retention-policy.md)
- API: [endpoint-catalog](../06-api/endpoint-catalog.md) · [errors](../06-api/errors.md) · [concurrency](../06-api/concurrency.md) · [idempotency](../06-api/idempotency.md) · [websocket-events](../06-api/websocket-events.md)
- Product: [permissions-matrix](../02-product/permissions-matrix.md) · [user-roles](../02-product/user-roles.md) · [business-rules](../02-product/business-rules.md) · [modules](../02-product/modules.md)
- Architecture: [data-isolation](../04-architecture/data-isolation.md) · [background-jobs](../04-architecture/background-jobs.md) · [event-architecture](../04-architecture/event-architecture.md) · [file-storage](../04-architecture/file-storage.md)
- Security: [threat-model](../08-security/threat-model.md) · [data-protection](../08-security/data-protection.md) · [file-security](../08-security/file-security.md) · [audit-policy](../08-security/audit-policy.md)
- Roadmap: [master-roadmap](./master-roadmap.md) · [12-roadmap](./) · Neighbours: Phase 7 (Construction) → Phase 8 (Docs) → Phase 9 (BI/Acquiring/Mobile)
