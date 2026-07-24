# Domain: Employees (Workforce) — Employee, Department, Position, Assignment, Attendance

> Domain package: `workforce` (Django app). Phase: **Future — Operations phase** (пас аз BuildHub Core / Phase 1). Layer: домени операционӣ, ки **танҳо ба `companies` вобаста аст** (dependency rule: `workforce → companies`); ба `accounts`/`rbac` тавассути пайванди ихтиёрӣ ва ба `properties` тавассути assignment (service/event) марбут мешавад, вале **direct ORM reach-in манъ**.
>
> Ин домен **сабти кадрӣ (HR/personnel record)** -и кормандони ширкатро идора мекунад — **НЕ full HRM**. Payroll engine, андоз, leave-management-и пурра, recruitment/ATS, performance-review-и расмӣ **берун аз доира** (§2).
>
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md) · Decisions → [../DECISIONS.md](../DECISIONS.md) · Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · ADR → [../14-decisions/](../14-decisions/)
> Домени ҳамҷавор: [./companies.md](./companies.md) · [./accounts-memberships.md](./accounts-memberships.md) · [./properties.md](./properties.md) · [./crm.md](./crm.md) · [./clients.md](./clients.md)

---

## 1. Purpose (Мақсад)

Ин домен **кормандони ширкат (Employee, сотрудник/работник)** ва **оргструктура (org structure)** -ро моделсозӣ мекунад:

1. **Employee** — сабти кадрӣ дар доираи як `Company` (tenant): профил, шӯъба (department), вазифа (position), филиал, employment type, status, ҳуҷҷатҳо, маош-**маълумотнома** (salary reference, perm-gated).
2. **Department (шӯъба/отдел)** ва **Position (вазифа/должность)** — entity-и маълумотии tenant-scoped, ки org chart ва ҳисоботро имконпазир месозанд.
3. **Assignment** — таъиноти корманд ба **branch** ва ба **project(ҳо)** (масалан прораб дар якчанд лоиҳа), бо allocation ва давра.
4. **Attendance (ҳузур/табел, посещаемость/табель)** — сабти ҳузур/ғоибии асосӣ (Future — модули «Attendance & Tasks»).
5. **Productivity (маҳсулнокӣ)** — маълумоти *проексионӣ* аз доменҳои дигар (CRM activity, sales, construction daily report), **на подсистемаи мустақил** дар MVP.

**Принсипи марказӣ:** `Employee ≠ User/Membership`. **Employee** = сабти кадрӣ (метавонад логин надошта бошад — масалан коргар, прораб). **User/Membership** = идентитети дастрасӣ ба система. Пайванд **ихтиёрӣ** ва `1:0..1` аст (ниг. §5 BR-EMP-01, [./accounts-memberships.md](./accounts-memberships.md)). Сарчашмаи истилоҳ: [../GLOSSARY.md](../GLOSSARY.md#8-hr).

Ин домен **AuthZ-ро таъриф намекунад** — нақш/permission дар [./accounts-memberships.md](./accounts-memberships.md) ва [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) зиндагӣ мекунанд. Assignment-и корманд ба project **≠** RBAC scope (§8, §12 E-4).

## 2. Scope (Доира)

> **Диққат — фазабандӣ:** тибқи [../02-product/modules.md](../02-product/modules.md#46-workforce-future--operations-phase) модули «Employees / HR» ва «Attendance & Tasks» **Future (Operations phase)** мебошанд, на MVP. Ин ҳуҷҷат **дизайни пешакӣ** аст; тартиби воқеии иҷро → roadmap. Оё зермаҷмӯи read-only «staff directory» ба MVP кашида мешавад — Open Question OQ-EMP-1 (**на факт**).

**Дар доира (ин домен, вақте иҷро шавад):**

- `Employee` CRUD, профил, `status` lifecycle, employment type.
- `Department` (иерархӣ, барои org chart) ва `Position` — reference entity-и tenant-scoped.
- Пайванди ихтиёрии `Employee ↔ User` (self-service профил вақте пайваст).
- `EmployeeAssignment` — таъинот ба branch (primary) + project(ҳо) бо allocation/давра.
- Salary **reference** — як майдони ҳассос (Decimal, currency-aware), **perm-gated** (field-level authorization). **НЕ payroll**.
- Employee documents — тавассути домени cross-cutting **Files** ([../GLOSSARY.md](../GLOSSARY.md), owner=Employee): паспорт, шартномаи меҳнатӣ (трудовой договор), сертификат, справкаи тиббӣ.
- `AttendanceRecord` — табели асосӣ (Future submodule).
- Productivity — **read-projection** аз домены дигар (Future/derived).

**Берун аз доира (НЕ full HRM — ҷудо нигоҳ дошта мешавад):**

- **Payroll engine** — ҳисоби музд, начисления/удержания, налог/социальные, payslip, ведомость. Salary дар ин ҷо танҳо **маълумотнома** аст, на ledger. → future/`finance`+`workforce`, ADR алоҳида.
- **Leave management-и пурра** — заявка на отпуск, баланси рухсатӣ, approval workflow, календари праздник. MVP-и attendance танҳо status `leave`-ро қайд мекунад, гардиши approval-ро не (Open Question OQ-EMP-5).
- **Recruitment / ATS** — вакансия, номзад, интервью.
- **Performance review-и расмӣ** — сикли baholash, OKR/KPI-и формалӣ, 360°. «Productivity» ин ҷо танҳо метрикаи проексионӣ.
- **Benefits / compensation planning**, **learning/LMS**, **shift scheduling-и мураккаб**, **biometric/face-recognition** (→ [../13-future/](../13-future/)).
- **User/Membership/Roles/Session** → [./accounts-memberships.md](./accounts-memberships.md). Ин ҷо танҳо *пайванд* ба User.

## 3. Actors (Иштирокчиён)

| Actor | Кӣ | Муносибат бо домен |
|---|---|---|
| **HR Manager / Кадровик** | Корманди масъули кадрҳо | Employee CRUD, assignment, ҳуҷҷат, status. Salary — танҳо агар `employee.salary.*` дошта бошад. |
| **Company Owner / Admin** | Роҳбарияти ширкат | Дастрасии пурра, аз ҷумла salary (одатан). Department/Position идора мекунад. |
| **Branch Manager (филиал)** | Роҳбари филиал | Scope = **branch**: кормандони филиали худро мебинад/идора мекунад. Salary — танҳо агар gate дода шуда бошад. |
| **Department Head (роҳбари шӯъба)** | Роҳбари шӯъба | Кормандони шӯъбаи худро мебинад; attendance/assignment (Open Q OQ-EMP-3 — оё scope-и алоҳидаи department лозим). |
| **Project Manager** | Роҳбари лоиҳа | Кормандони **ба лоиҳааш assign-шуда**-ро мебинад (scope=project). Salary одатан НЕ. |
| **Finance** | Молиячӣ | Метавонад salary reference-ро барои план бинад (perm-gated); payroll-и воқеӣ берун аз доира. |
| **Employee (худи корманд)** | Корманди пайвастшуда ба User | Self-service: профили **худро** мебинад (scope=own). Salary-и худ — Open Question OQ-EMP-2. |
| **System (Celery Beat)** | Scheduled jobs | Probation/contract expiry-ро месанҷад, attendance-и рӯзро мекушояд/мебандад, event мебарорад. |

Тафсилоти нақшҳо → [../02-product/user-roles.md](../02-product/user-roles.md).

## 4. Definitions (Таърифҳо)

Сарчашмаи ягона: [../GLOSSARY.md](../GLOSSARY.md#8-hr).

- **Employee (корманд, сотрудник/работник)** — сатри tenant-scoped (`company_id` дорад), сабти кадрии як шахс дар як ширкат. **Метавонад логин надошта бошад.**
- **Employee ≠ User/Membership** — `User` идентитети глобалии дастрасӣ; `Employee` сабти кадрии tenant-scoped. Пайванд ихтиёрӣ (`user_id NULL`).
- **Department (шӯъба, отдел)** — воҳиди ташкилӣ дар дохили ширкат, иерархӣ (`parent_id`) барои org chart. Tenant-scoped.
- **Position (вазифа, должность)** — унвони кор (масалан «прораб», «менеджери фурӯш»). Tenant-scoped reference; **≠** RBAC Role.
- **Position ≠ Role** — `Position` унвони кадрӣ/HR аст; `Role` (RBAC) маҷмӯи permission аст. Як корманд `Position="Sales Agent"` дошта метавонад, вале дастрасии ӯ аз `Role` меояд ([./accounts-memberships.md](./accounts-memberships.md)).
- **Employment type (навъи шуғл)** — `full_time | part_time | contract | temporary | intern | seasonal`.
- **Assignment (таъинот)** — пайванди `Employee × Project` (ва/ё branch) бо allocation. **≠** permission scope.
- **Salary reference** — рақами маошномавӣ (Decimal, currency-aware, default **TJS сомонӣ**), майдони ҳассос, perm-gated. **НЕ payroll record.**
- **Attendance (ҳузур/табел, посещаемость/табель)** — сабти ҳузур/ғоибии корманд (соат/рӯз) — асоси гузоришҳои меҳнат. → [../GLOSSARY.md](../GLOSSARY.md#8-hr).
- **Productivity (маҳсулнокӣ)** — метрикаи проексионӣ аз доменҳои дигар (activity, sale, daily report), на маълумоти мустақил.

## 5. Business rules (Қоидаҳои корӣ)

> Формат: `BR-EMP-n`. Сарчашмаи умумӣ: [../02-product/business-rules.md](../02-product/business-rules.md). `Enforced at`: DB / Manager / Service / Serializer / Permission / Event.

- **BR-EMP-01 — Employee ≠ User.** Employee сабти кадрии мустақил аст; пайванд ба `User` ихтиёрӣ (`user_id NULL`). Як `User` дар як ширкат ба **ҳадди аксар як** `Employee` пайваст мешавад (`UNIQUE(company_id, user_id) WHERE user_id IS NOT NULL`). *Enforced at:* DB + Service.
- **BR-EMP-02 — Tenant-scoped.** Ҳар `Employee/Department/Position/Assignment/Attendance` дақиқ як `company_id` дорад (NOT NULL, FK→Company, `ON DELETE RESTRICT`), аз tenant context мӯҳр зада мешавад (ниг. [./companies.md](./companies.md) INV-CO-3/4). *Enforced at:* DB + Manager.
- **BR-EMP-03 — Same-tenant references.** `Employee.department_id`, `position_id`, `branch_id`, `manager_id`, `Assignment.project_id`, ва `user_id`-и пайвастшуда бояд ба сатри **ҳамон** `company_id` ишора кунанд. *Enforced at:* Service (+ composite FK ҷое ки мумкин).
- **BR-EMP-04 — Terminate ≠ delete.** Корманд hard-delete намешавад дар MVP; `status=terminated` (архив) — таърихи кадрӣ/audit нигоҳ дошта мешавад. Assignment/attendance-и таърихӣ боқӣ мемонанд. *Enforced at:* Service. (Erasure/GDPR → OQ-EMP-8.)
- **BR-EMP-05 — Salary perm-gated (field-level).** Майдонҳои salary танҳо бо permission `employee.salary.view` хонда ва бо `employee.salary.update` навишта мешаванд. Бе ин permission майдон дар response **умуман нест** (на `null`, на masked-key — serializer майдонро хориҷ мекунад). *Enforced at:* Permission + Serializer + Service.
- **BR-EMP-06 — Salary = reference, на payroll.** Salary танҳо маълумотномаи ҷорӣ аст; тағйир = сабти нав дар `SalaryHistory` (append-only), на edit-и хомӯш. Ин ledger-и пардохт нест. *Enforced at:* Service + Audit.
- **BR-EMP-07 — Money rules.** Salary Decimal, currency-aware (`TJS` default, `USD` дастгирӣ), **НЕ float**. Ниг. shared money decision. *Enforced at:* DB (`numeric`) + Serializer.
- **BR-EMP-08 — Ягона primary branch.** Ҳар Employee дақиқ як `branch_id` (primary) дорад; assignment-и project метавонад branch-и дигарро дар бар гирад, вале primary branch scope-и филиалро муайян мекунад. *Enforced at:* DB (NOT NULL) + Service.
- **BR-EMP-09 — Department иерархӣ бе давра (acyclic).** `Department.parent_id` набояд давра (cycle) созад; ҳадди чуқурӣ маҳдуд (Assumption A-EMP-3). *Enforced at:* Service.
- **BR-EMP-10 — Manager acyclic.** `Employee.manager_id` (роҳбари бевосита) набояд занҷири даврӣ созад (A нмезораҳбари B, B роҳбари A). *Enforced at:* Service.
- **BR-EMP-11 — Assignment ва status.** Танҳо `Employee.status ∈ {active, on_leave}` метавонад assignment-и **нав** гирад; `terminated`/`suspended` не. Assignment-ҳои мавҷуда ҳангоми terminate баста (`unassigned`/`ended_at`) мешаванд. *Enforced at:* Service.
- **BR-EMP-12 — Attendance пас аз hire.** `AttendanceRecord.date` набояд пеш аз `hire_date` ё пас аз `termination_date` бошад. *Enforced at:* Serializer + Service.
- **BR-EMP-13 — Attendance correction = adjustment.** Табели пешин silent-edit намешавад — ислоҳ тавассути `AttendanceAdjustment` (сабти нав бо `reason`, actor), сабти асл боқӣ мемонад. *Enforced at:* Service + Audit.
- **BR-EMP-14 — Уникалии кадрӣ.** `employee_no` (табельный номер) unique per company (`UNIQUE(company_id, employee_no)`); numbering аз `CompanySettings`-и per-company (ниг. [./companies.md](./companies.md) BR-CO-9). *Enforced at:* DB + Service.

## 6. Data model (Модели маълумот)

> Каталоги пурраи entity → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md). Ин ҷо шакли кӯтоҳ барои фаҳмонидани архитектура.

### 6.1 `Department` (шӯъба — tenant-scoped, иерархӣ)

```
Department
  id           uuid PK
  company_id   uuid FK->Company   NOT NULL      # tenant scope (BR-EMP-02)
  name         varchar(255)       NOT NULL
  code         varchar(32)                       # UNIQUE(company_id, code)
  parent_id    uuid FK->Department NULL           # org chart; acyclic (BR-EMP-09)
  head_employee_id uuid FK->Employee NULL          # роҳбари шӯъба
  branch_id    uuid FK->Branch    NULL             # ихтиёрӣ: шӯъба ба филиал баста
  is_active    boolean DEFAULT true
  row_version  int DEFAULT 1
  created_at, updated_at
  UNIQUE (company_id, code)
```

### 6.2 `Position` (вазифа/должность — tenant-scoped reference)

```
Position
  id           uuid PK
  company_id   uuid FK->Company NOT NULL
  title        varchar(255) NOT NULL              # "Прораб", "Менеджери фурӯш"
  code         varchar(32)                        # UNIQUE(company_id, code)
  category     enum(management, sales, engineering, construction,
                    finance, admin, other) NULL   # барои ҳисобот
  is_active    boolean DEFAULT true
  row_version  int
  created_at, updated_at
  UNIQUE (company_id, code)
```

> `Position` **≠** RBAC `Role`. Position унвони HR; Role permission медиҳад ([./accounts-memberships.md](./accounts-memberships.md)).

### 6.3 `Employee` (сабти кадрӣ — tenant-scoped)

```
Employee
  id            uuid PK
  company_id    uuid FK->Company NOT NULL          # tenant scope
  user_id       uuid FK->User    NULL              # ИХТИЁРӢ (BR-EMP-01); Employee≠User
  employee_no   varchar(32)                        # табельный №; UNIQUE(company_id, employee_no)
  # --- профил ---
  first_name    varchar(120) NOT NULL
  last_name     varchar(120) NOT NULL
  middle_name   varchar(120) NULL                  # отчество
  full_name     varchar(255)                       # denormalized барои ҷустуҷӯ
  photo_file_id uuid FK->File NULL                 # binary дар object storage
  phone         varchar(20)  NULL                  # E.164
  email         citext       NULL                  # кадрӣ (шояд аз User фарқ кунад)
  birth_date    date NULL
  gender        enum(male, female, unspecified) NULL
  national_id   varchar(64)  NULL                  # паспорт/ИНН — PII, mask дар log
  # --- ташкилӣ ---
  department_id uuid FK->Department NULL
  position_id   uuid FK->Position   NULL
  branch_id     uuid FK->Branch     NOT NULL       # primary branch (BR-EMP-08)
  manager_id    uuid FK->Employee   NULL           # роҳбари бевосита (BR-EMP-10)
  employment_type enum(full_time, part_time, contract,
                       temporary, intern, seasonal) NOT NULL
  status        enum(draft, active, on_leave,
                     suspended, terminated) NOT NULL DEFAULT 'draft'
  hire_date     date NULL
  probation_end_date date NULL
  contract_end_date  date NULL                     # барои contract/temporary
  termination_date   date NULL
  termination_reason varchar(255) NULL
  # --- salary reference (perm-gated, BR-EMP-05/06/07) ---
  salary_amount   numeric(14,2) NULL               # Decimal, НЕ float
  salary_currency char(3) DEFAULT 'TJS'            # TJS|USD
  salary_period   enum(monthly, daily, hourly, per_project) NULL
  # --- meta ---
  row_version   int DEFAULT 1                       # optimistic locking
  created_by    uuid FK->User NULL
  created_at, updated_at
  UNIQUE (company_id, employee_no)
  UNIQUE (company_id, user_id) WHERE user_id IS NOT NULL   # BR-EMP-01
```

> **Диққат (амният):** `salary_*` майдонҳои ҳамон ҷадвал ҳастанд, вале дар API **field-level gate** мешаванд (§14). Serializer-и пешфарз онҳоро **хориҷ** мекунад агар `employee.salary.view` набошад. Алтернатива (SalaryRecord-и алоҳида) — §18 Decision D-EMP-3.

### 6.4 `SalaryHistory` (append-only — тағйири маош)

```
SalaryHistory
  id            uuid PK
  company_id    uuid FK->Company NOT NULL
  employee_id   uuid FK->Employee NOT NULL
  amount        numeric(14,2) NOT NULL
  currency      char(3) NOT NULL
  period        enum(monthly, daily, hourly, per_project)
  effective_from date NOT NULL
  reason        varchar(255) NULL                  # повышение/индексация/пересмотр
  changed_by    uuid FK->User NOT NULL
  created_at    timestamptz                        # append-only; НЕ update/delete
```

### 6.5 `EmployeeAssignment` (таъинот ба project/branch)

```
EmployeeAssignment
  id            uuid PK
  company_id    uuid FK->Company NOT NULL
  employee_id   uuid FK->Employee NOT NULL
  project_id    uuid FK->Project  NULL             # → properties.md; NULL=танҳо branch
  branch_id     uuid FK->Branch   NULL
  role_on_project varchar(120) NULL                # "прораб", "мастер" — текстӣ/HR, НЕ RBAC
  allocation_pct numeric(5,2) NULL                 # 0..100 (қисман)
  started_at    date NOT NULL
  ended_at      date NULL                          # NULL=фаъол
  status        enum(active, ended) DEFAULT 'active'
  created_by    uuid FK->User NULL
  created_at, updated_at
  # партиалӣ: як assignment-и фаъол барои (employee, project)
  UNIQUE (company_id, employee_id, project_id) WHERE status='active'
```

> **Assignment ≠ RBAC scope.** Ин таъиноти *ташкилӣ/ҳисоботӣ* аст. Барои он ки корманд дар лоиҳа *амал* кунад, ба ӯ `MembershipRole` бо scope=project лозим аст ([./accounts-memberships.md](./accounts-memberships.md), §12 E-4). Оё assignment худкор scope пешниҳод кунад — OQ-EMP-4.

### 6.6 `AttendanceRecord` (табел — Future submodule)

```
AttendanceRecord
  id            uuid PK
  company_id    uuid FK->Company NOT NULL
  employee_id   uuid FK->Employee NOT NULL
  date          date NOT NULL
  status        enum(present, absent, leave, sick,
                     holiday, remote, business_trip) NOT NULL
  check_in      time NULL
  check_out     time NULL
  hours_worked  numeric(5,2) NULL                  # ҳисоб ё дастӣ
  project_id    uuid FK->Project NULL              # меҳнат ба лоиҳа (labor reporting)
  note          varchar(255) NULL
  source        enum(manual, import, device) DEFAULT 'manual'
  created_by    uuid FK->User NULL
  created_at, updated_at
  UNIQUE (company_id, employee_id, date)           # як сабт дар рӯз (adjustment=6.7)
```

### 6.7 `AttendanceAdjustment` (ислоҳи табел — append-only, BR-EMP-13)

```
AttendanceAdjustment
  id            uuid PK
  company_id    uuid FK->Company NOT NULL
  attendance_id uuid FK->AttendanceRecord NOT NULL
  old_status    varchar(32)
  new_status    varchar(32)
  old_hours     numeric(5,2) NULL
  new_hours     numeric(5,2) NULL
  reason        varchar(255) NOT NULL
  adjusted_by   uuid FK->User NOT NULL
  created_at    timestamptz                        # append-only
```

### 6.8 Employee documents

Ҳуҷҷатҳо тавассути домени cross-cutting **Files** нигоҳ дошта мешаванд (metadata дар Postgres, binary дар object storage; private bucket + signed URL; authorization **пеш аз** signing):

```
Document (реюз аз домени Files; owner_type='employee', owner_id=Employee.id)
  ...file_key, mime, size, uploaded_by...
  doc_type enum(passport, labor_contract, diploma, certificate,
                medical, order, other)             # шартномаи меҳнатӣ, диплом...
  is_sensitive boolean                             # e.g. паспорт/шартнома → perm-gate
```

> Ҳуҷҷатҳои ҳассос (паспорт, шартномаи меҳнатӣ) метавонанд perm-gate-и алоҳида дошта бошанд (`employee.document.view_sensitive` — OQ-EMP-6). Метамодели файл → [../GLOSSARY.md](../GLOSSARY.md).

### 6.9 Муносибатҳо (ER, кӯтоҳ)

```
Company (1) ──< Employee (N)            # tenant-scoped
Company (1) ──< Department (N) ──< Department (self, parent_id)   # org chart
Company (1) ──< Position (N)
Employee (N) >── Department (1, optional)
Employee (N) >── Position (1, optional)
Employee (N) >── Branch (1, primary)    → companies.md
Employee (0..1) ──1 User (optional)     → accounts-memberships.md
Employee (1) ──< EmployeeAssignment (N) >── Project (1)   → properties.md
Employee (1) ──< SalaryHistory (N)      # append-only
Employee (1) ──< AttendanceRecord (N) ──< AttendanceAdjustment (N)
Employee (0..1) ──1 Employee (manager_id, self)
```

## 7. Workflows & lifecycle (Ҷараёнҳо)

### 7.1 Onboarding (қабули корманд)

1. HR бо `employee.create` `Employee(status=draft)` месозад: профил, department, position, branch, employment_type, hire_date.
2. Ихтиёрӣ: пайванд ба `User` (агар корманд логин лозим бошад) — ё дар оянда тавассути staff invite ([./accounts-memberships.md](./accounts-memberships.md) §7.1). Пайванд `user_id`-ро мегузорад (BR-EMP-01 unique).
3. Ҳуҷҷатҳо upload (Files): паспорт, шартномаи меҳнатӣ.
4. Salary reference — танҳо агар actor `employee.salary.update` дошта бошад → сабти `SalaryHistory`-и аввал.
5. `activate` → `status=active`; event `employee.created` + (агар пайваст) `employee.linked_to_user`.

### 7.2 Employee status (state machine)

| State | Маъно | Assignment нав | Attendance | Namoyish дар directory |
|---|---|---|---|---|
| `draft` | Сохта, ҳанӯз фаъол не | ❌ | ❌ | танҳо HR |
| `active` | Кор мекунад | ✅ | ✅ | ✅ |
| `on_leave` | Дар рухсатӣ (отпуск/декрет) | ✅ (маҳдуд) | `leave` | ✅ (нишонӣ) |
| `suspended` | Муваққатан боздошта | ❌ | ❌ | ✅ (нишонӣ) |
| `terminated` | Хориҷшуда (архив) | ❌ | ❌ (танҳо таърих) | архив |

**Transitions:**

| From → To | Trigger | Actor | Side-effects |
|---|---|---|---|
| — → `draft` | `employee.create` | HR | event `employee.created` |
| `draft` → `active` | `activate` | HR | `hire_date` тасдиқ; event `employee.status_changed` |
| `active` → `on_leave` | `set_leave` | HR/Manager | (Future: пайванд ба leave; MVP танҳо status) |
| `on_leave` → `active` | `return` | HR/Manager | — |
| `active`/`on_leave` → `suspended` | `suspend` | HR/Admin | assignment-и нав манъ; event |
| `suspended` → `active` | `reinstate` | HR/Admin | — |
| `active`/`on_leave`/`suspended` → `terminated` | `terminate` | HR/Admin | assignment-ҳо баста; `termination_date/reason`; агар пайваст — пешниҳоди revoke-и Membership (§10, **на худкор** — OQ-EMP-7); event `employee.terminated` |

```mermaid
stateDiagram-v2
    [*] --> draft: create
    draft --> active: activate
    active --> on_leave: set_leave
    on_leave --> active: return
    active --> suspended: suspend
    on_leave --> suspended: suspend
    suspended --> active: reinstate
    active --> terminated: terminate
    on_leave --> terminated: terminate
    suspended --> terminated: terminate
    terminated --> [*]
```

> Сарчашмаи ягонаи гузаришҳо: [../05-data/status-transitions.md](../05-data/status-transitions.md).

### 7.3 Assign to project (таъинот)

1. Manager бо `assignment.manage` `EmployeeAssignment(project_id, allocation_pct, started_at)` месозад.
2. Guard: `Employee.status ∈ {active, on_leave}` (BR-EMP-11); project ҳамон tenant (BR-EMP-03); партиалӣ unique (як assignment-и фаъол барои employee×project).
3. Event `employee.assigned_to_project`. **RBAC scope худкор дода намешавад** (E-4, OQ-EMP-4).

### 7.4 Salary change (тағйири маош)

1. Actor бо `employee.salary.update` `amount/currency/period` + `effective_from` + `reason` медиҳад.
2. Service `SalaryHistory`-и нав месозад (append-only) ва `Employee.salary_*`-ро нав мекунад (снапшоти ҷорӣ).
3. Audit-и вазнин; event `employee.salary_changed` — **payload арзиши маошро дар бар намегирад** (танҳо `employee_id`, `changed_by`, `effective_from`), то salary аз event-bus/log нашавад.

### 7.5 Attendance (табел — Future)

1. Рӯзона `AttendanceRecord` кушода/пур мешавад (manual/import/device). Партиалӣ unique per (employee, date).
2. Ислоҳ = `AttendanceAdjustment` (BR-EMP-13), на edit-и сабти асл.
3. Гузоришҳои меҳнат (labor report) аз attendance + assignment ҷамъ мешаванд (→ [../02-product/reports-catalog.md](../02-product/reports-catalog.md)).

## 8. Permissions (Дастрасӣ)

> Формат `domain.action` (snake_case). Сарчашма/сеид: [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md). Scope: **C**=company · **B**=branch · **P**=project · **O**=own. Ин permission-ҳо **иловаҳо** ба матритса ҳастанд (домени нав `employee`/`department`/`position`/`attendance`).

| Permission | Маъно | Scope-и маъмул |
|---|---|---|
| `employee.view` | Дидани directory/профил (**бе salary**) | C / B / P / O |
| `employee.create` | Сохтани Employee | C / B |
| `employee.update` | Таҳрири профил/ташкилӣ | C / B |
| `employee.terminate` | Status change (suspend/terminate/leave) | C / B |
| `employee.salary.view` | **Дидани майдони salary** (field-level) | C (маҳдуд) |
| `employee.salary.update` | Тағйири salary (+SalaryHistory) | C (маҳдуд) |
| `employee.document.view` | Дидани ҳуҷҷатҳои корманд | C / B |
| `employee.document.manage` | Upload/delete-и ҳуҷҷат | C / B |
| `department.view` / `department.manage` | Org structure | C |
| `position.view` / `position.manage` | Каталоги вазифаҳо | C |
| `assignment.manage` | Assign/unassign ба project/branch | C / B / P |
| `attendance.view` | Дидани табел | C / B / P |
| `attendance.record` | Ворид кардани табел | C / B / P |
| `attendance.adjust` | Ислоҳи табел (adjustment) | C / B |
| `productivity.view` | Дидани метрикаи маҳсулнокӣ | C / B / P |

- **`employee.salary.view` аз `employee.view` ҷудо** (BR-EMP-05): аксарияти корбароне ки directory-ро мебинанд, salary-ро **намебинанд**.
- Корбари пайваст метавонад профили **худро** бинад (scope=own) бе `employee.view`-и умумӣ; salary-и худ → OQ-EMP-2.
- `assignment.manage` **нақш намедиҳад** — таъиноти ташкилӣ ≠ RBAC (E-4).

## 9. API considerations (Мулоҳизаҳои API)

> Каталоги endpoint → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Error envelope → [../06-api/errors.md](../06-api/errors.md). Ҳама зери `/api/v1/`. `company_id` **ҳеҷ гоҳ дар URL/body** — аз tenant context.

Гурӯҳҳои асосӣ:

- `GET/POST /employees`, `GET/PATCH /employees/{id}` — CRUD; PATCH бо `If-Match: <row_version>` (optimistic lock).
- `POST /employees/{id}:activate|suspend|reinstate|terminate|set-leave` — transitions (`terminate` талаби `reason`).
- `GET /employees/{id}/salary`, `PATCH /employees/{id}/salary` — **sub-resource ҷудо**, гейти `employee.salary.*`. Ҷудокунӣ то salary тасодуфан дар response-и умумӣ наравад.
- `GET /employees/{id}/salary-history`.
- `GET/POST /employees/{id}/assignments`, `POST …/assignments/{aid}:end`.
- `GET/POST/PATCH /departments`, `/positions`.
- `GET/POST /employees/{id}/attendance`, `POST …/attendance/{aid}:adjust`.
- `GET /employees/{id}/documents`, `POST …/documents` (тавассути Files upload flow).
- `GET /org-chart` — иерархияи Department + head (проексия барои экрани Org chart).

Стандартҳо (аз shared context):
- **Field-level salary:** serializer-и пешфарз `salary_*`-ро танҳо агар `employee.salary.view` дошта бошад дохил мекунад; вагарна **майдон умуман нест** (BR-EMP-05).
- **Unified error envelope** ([../06-api/errors.md](../06-api/errors.md)): масалан `employee_no_taken`, `salary_forbidden`, `invalid_state_transition`, `assignment_conflict`, `attendance_locked`.
- **Idempotency-Key** барои `POST /employees`, `/assignments`, `/attendance` (repeatable).
- **Optimistic locking** (`If-Match`/`row_version`) дар ҳама PATCH.
- **Cursor/page pagination** барои directory (метавонад калон бошад).
- **drf-spectacular** OpenAPI; salary-fields дар schema **conditional** ё дар sub-resource.

## 10. Events (Domain events)

> Тавассути service layer нашр мешаванд (cross-domain фақат ҳамин тавр — direct ORM reach-in манъ). Сарчашма: [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · realtime: [../06-api/websocket-events.md](../06-api/websocket-events.md).

| Event | Вақт | Payload (кӯтоҳ) | Consumer-и намунавӣ |
|---|---|---|---|
| `employee.created` | Employee сохта шуд | `employee_id, department_id, branch_id` | directory index, analytics |
| `employee.updated` | профил тағйир | `employee_id, changed_keys[]` | search reindex |
| `employee.status_changed` | status тағйир | `employee_id, old, new` | dashboard, notification |
| `employee.terminated` | terminate | `employee_id, termination_date, reason` | **пешниҳоди** membership revoke (§ handler), assignment close |
| `employee.linked_to_user` / `unlinked` | пайванд ба User | `employee_id, user_id` | self-service enable/disable |
| `employee.assigned_to_project` / `unassigned` | assignment | `employee_id, project_id` | labor reporting, project team view |
| `employee.salary_changed` | salary тағйир | `employee_id, changed_by, effective_from` **(бе amount!)** | audit-heavy, notification (HR) |
| `department.created/updated` · `position.created/updated` | reference тағйир | `id, changed_keys[]` | org-chart cache invalidation |
| `attendance.recorded` / `attendance.adjusted` | табел | `employee_id, date` | labor report aggregation |

> **Диққат:** event `employee.salary_changed` **арзиши salary-ро дар payload намебарорад** (амният — salary набояд аз event-bus/лог нашт кунад). Notification-ҳо → [../02-product/notification-matrix.md](../02-product/notification-matrix.md).

## 11. Validation (Тасдиқ)

- `employee_no`: `^[A-Za-z0-9-]{1,32}$`, unique per company; агар холӣ — auto аз numbering-и settings.
- `first_name`/`last_name`: required, `1..120`, trim.
- `phone`: E.164 (`+992…`) агар дода шавад.
- `email`: RFC, lowercase — метавонад аз `User.email` фарқ кунад (кадрӣ vs логин).
- `national_id`: length/charset; **PII** — дар log mask (§14).
- `department_id`/`position_id`/`branch_id`/`manager_id`/`project_id`: ҳамон `company_id` (BR-EMP-03); `manager_id ≠ self` ва бе давра (BR-EMP-10); `Department.parent_id` acyclic (BR-EMP-09).
- `employment_type`, `status` ∈ enum; transition танҳо аз §7.2 (вагарна `409 invalid_state_transition`).
- `hire_date ≤ termination_date`; `probation_end_date`/`contract_end_date` пас аз `hire_date`.
- `salary_amount`: `> 0`, `numeric(14,2)` (Decimal, **НЕ float**); `salary_currency ∈ {TJS, USD}` ва ⊆ `CompanySettings.supported_currencies`.
- `allocation_pct`: `0 < x ≤ 100`; ҷамъи allocation-и фаъоли як корманд метавонад аз 100 гузарад — Warning, на error (OQ-EMP-9).
- `AttendanceRecord.date`: дар байни `hire_date..termination_date` (BR-EMP-12); партиалӣ unique per (employee, date).

## 12. Edge cases (Ҳолатҳои канорӣ)

- **E-1 — Корманд бе логин (коргар/прораб).** `user_id NULL` — комилан эътибор. Self-service нест; профил танҳо тавассути HR.
- **E-2 — User бе Employee (масалан Owner).** Owner метавонад Membership дошта бошад, вале сабти кадрӣ (Employee) не. Directory ӯро намебинад — норм.
- **E-3 — Як шахс ду ширкат.** `User` глобалӣ, вале ҳар ширкат `Employee`-и алоҳидаи худро дорад (tenant-scoped). Salary/department-и ҳар ширкат ҷудо.
- **E-4 — Assignment ≠ доступ.** Корманд ба project assign шуд, вале дар система (агар пайваст) онро намебинад, зеро `MembershipRole` scope=project надорад. Assignment ташкилӣ; доступ RBAC. Оё assign худкор scope диҳад — **OQ-EMP-4**.
- **E-5 — Terminate-и корманди пайваст.** `status=terminated` **≠** revoke-и худкори Membership. Пешниҳод ба HR/admin (event/notification), вале revoke қарори алоҳида (OQ-EMP-7) — то дастрасии система тасодуфан бо кадр напайвандад.
- **E-6 — Salary бе permission.** Корбар `employee.view` дорад, salary не → response майдонро **умуман надорад**; `PATCH /salary` → `403 salary_forbidden`.
- **E-7 — Тағйири currency-и salary баъди SalaryHistory.** Иҷозат (маош reference аст, на ledger); таърих currency-tagged боқӣ мемонад. Тафовут аз `default_currency`-и ширкат мумкин.
- **E-8 — Department бо кормандони фаъол deactivate/delete.** Блок ё огоҳӣ; кормандон бояд аввал ба department-и дигар кӯчонда шаванд (OQ-EMP-10). MVP: `is_active=false` иҷозат, employee.department_id боқӣ.
- **E-9 — Manager terminate шуд.** Кормандони таҳти он `manager_id`-и «холӣ» доранд → reassign (огоҳӣ), org chart шикаста намешавад.
- **E-10 — Double attendance (device + manual).** Партиалӣ unique per (employee, date) → дуюмаш `409 attendance_conflict`; ислоҳ = adjustment.
- **E-11 — Assign ба корманди terminated.** Рад (BR-EMP-11) → `409 employee_not_assignable`.

## 13. Failure scenarios (Сенарияҳои нокомӣ)

| Сенария | Рафтор / Митигатсия | Код |
|---|---|---|
| Cross-tenant reach (Employee-и ширкати дигар) | Ҳамчун «нест» (scoped manager) | `404 not_found` |
| Salary leak (майдон бе gate) | Serializer field-strip + тест регрессионӣ; sub-resource ҷудо | `403 salary_forbidden` |
| Race дар status transition (ду HR) | `SELECT FOR UPDATE` + guard-и state; дуюмаш | `409 invalid_state_transition` |
| Race дар assignment (партиалӣ unique) | DB partial unique index; дуюмаш | `409 assignment_conflict` |
| Optimistic lock mismatch | `If-Match`/`row_version` | `409 version_conflict` |
| Attendance дубора барои як рӯз | Partial unique | `409 attendance_conflict` |
| Salary дар event/log нашт | Payload бе amount (§10); log-mask (§14) | — |
| Department cycle (parent худ) | Service acyclic check | `409 department_cycle` |
| Файли ҳассос бе gate | Authorization пеш аз signing (Files) | `403 forbidden` |

## 14. Security (Амният)

Сарчашмаи таҳдидҳо: [../08-security/threat-model.md](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL).** Ҳама entity tenant-scoped (BR-EMP-02); scoped base manager + fail-closed context ([./companies.md](./companies.md) §14/§15). Cross-tenant reach = CRITICAL bug → `404`, на `403`.
- **Salary confidentiality (HIGH).** Field-level authorization (BR-EMP-05): `employee.salary.*` аз `employee.view` ҷудо; майдон дар response нест агар gate набошад. Salary дар **event payload нест** ва дар **log mask** мешавад. Sub-resource `/salary` барои роҳи возеҳи гейт.
- **PII protection.** `national_id`, `birth_date`, `phone`, `photo`, ҳуҷҷатҳо — PII; log mask; ҳуҷҷатҳои ҳассос (паспорт/шартнома) метавонанд perm-gate-и алоҳида дошта бошанд (OQ-EMP-6).
- **Employee↔User pitfall.** Пайванд ихтиёрӣ; terminate-и Employee **≠** revoke-и Membership (E-5). Ва баръакс: сохтани Employee ба User доступ намедиҳад. Ин ду lifecycle бояд ҷудо тафтиш шаванд, то «кадр» ва «доступ» омехта нашаванд.
- **No privilege via assignment.** Assignment RBAC scope намедиҳад (E-4); в противном случае assign = escalation.
- **Files.** Private bucket + signed URL; authorization **пеш аз** signing; `file.company_id == current_company` (INV-CO-6 → [./companies.md](./companies.md)).
- **Immutability.** `SalaryHistory`/`AttendanceAdjustment` append-only; ислоҳ = сабти нав, на edit.

## 15. Audit (Аудит)

Ҳама амали ҳассос ба **append-only `audit_log`** сабт мешавад (`actor, company, branch, role, action, entity_type, entity_id, old, new, reason, request_id, ip, user_agent, ts, source`). Модел → [../05-data/entity-catalog.md](../05-data/entity-catalog.md).

Амалҳои ҳатман сабтшаванда:
- `employee.created/updated/status_changed/terminated` (бо `old/new`, `reason` барои terminate/suspend).
- `employee.salary_viewed` — **дидани salary низ сабт мешавад** (access audit), зеро ҳассос (Assumption A-EMP-5; агар performance иҷозат надиҳад — OQ-EMP-11).
- `employee.salary_changed` (бо `old/new` дар audit, вале **на дар event**).
- `assignment.created/ended`.
- `attendance.recorded/adjusted` (adjustment бо `reason`).
- `employee.linked_to_user/unlinked`.
- `department.*`, `position.*` mutations.

Audit append-only; ислоҳ = reversal, на edit-и хомӯш.

## 16. Performance (Кор­оии система)

- **Indexing:** ҳар ҷадвал index-и composite бо `company_id` **пешбар**: `(company_id, status)`, `(company_id, department_id)`, `(company_id, branch_id)`, `(company_id, employee_no)` unique, `(company_id, user_id)` partial unique.
- **Directory search:** `full_name` denormalized + trigram/GIN index барои ҷустуҷӯ (Assumption A-EMP-4). Pagination cursor.
- **Org chart:** иерархияи Department метавонад бо recursive CTE ё materialized path хонда шавад; кэш дар Redis, invalidation аз `department.*` event.
- **Attendance:** метавонад калон шавад (employee × рӯз); партиция бо `date`/`company_id` — **future** (OQ-EMP-12), ҳозир index кофист.
- **Salary gate:** field-strip дар serializer level — бе query-и иловагӣ; permission аз RBAC cache ([./accounts-memberships.md](./accounts-memberships.md) `permission_version`).
- **N+1:** directory бо `select_related(department, position, branch)`; assignment/attendance `prefetch_related`.

## 17. Testing (Тестгузаронӣ)

Стратегияи умумӣ → [../11-quality/](../11-quality/). Ҳолатҳои калидӣ:

- **Isolation:** корбари ширкати A ба Employee/salary/attendance-и B дастрасӣ надорад (`404`).
- **Salary gate (регрессия):** `employee.view` бе `employee.salary.view` → майдон дар response **нест**; `PATCH /salary` → `403`; event `salary_changed` бе `amount`; audit сабт мекунад.
- **Employee ≠ User:** Employee бе `user_id` эътибор; `UNIQUE(company, user_id)` партиалӣ; terminate ≠ auto-revoke Membership.
- **State machine:** ҳар transition-и иҷозат/радшуда (§7.2); assign ба terminated → `409`.
- **Same-tenant refs:** department/position/branch/manager/project аз ширкати дигар → рад (BR-EMP-03).
- **Acyclic:** department parent cycle, manager cycle → рад.
- **Attendance:** double per day → `409`; adjustment append-only; date дар байни hire/termination.
- **Money:** salary Decimal, currency валид; тағйир → `SalaryHistory` append.
- **Optimistic lock:** PATCH бе `If-Match`-и дуруст → `409`.

## 18. Risks & Decisions (Хатарҳо ва қарорҳо)

Ҳар қарор бо rationale/trade-off/risk/alternative:

- **D-EMP-1 — Employee entity-и ҷудо аз User (пайванд ихтиёрӣ).**
  - *Rationale:* коргар/прораб метавонад логин надошта бошад; Owner метавонад Employee набошад; `User` глобалӣ vs `Employee` tenant-scoped — lifecycle-ҳои гуногун. Мувофиқи [../GLOSSARY.md](../GLOSSARY.md#8-hr).
  - *Trade-off:* ду entity; барои шахсе ки ҳам корманд ҳам корбар аст, консистентӣ бояд нигоҳ дошта шавад.
  - *Risk:* омехтани «кадр» ва «доступ» → terminate тасодуфан доступро наканад/канад. **Митигатсия:** пайванд ихтиёрӣ, terminate ≠ auto-revoke (E-5, OQ-EMP-7), тест.
  - *Alternative (рад):* васеъ кардани `Membership` бо майдонҳои HR — коргари бе логин намегунҷад; `User` глобалист, HR tenant-scoped.

- **D-EMP-2 — Position/Department ҳамчун entity, на текст.**
  - *Rationale:* org chart, ҳисоботи мунтазам, филтр.
  - *Trade-off:* CRUD-и иловагии reference.
  - *Risk:* каталоги нопурра → корбар «other» интихоб мекунад. **Митигатсия:** seed-и оддӣ + иҷозати илова.
  - *Alternative (рад):* string озод — org chart ва ҳисобот ғайримумкин.

- **D-EMP-3 — Salary ҳамчун майдони perm-gated дар `Employee` (+`SalaryHistory`), на подсистемаи payroll.**
  - *Rationale:* ниёзи MVP-и Operations = «маош чанд аст» барои план/ҳисобот, **НЕ** ҳисоби payroll. Соддагӣ.
  - *Trade-off:* field-level gate дар serializer/permission — эҳтиёт лозим то leak нашавад.
  - *Risk:* salary тасодуфан дар response/event/log. **Митигатсия:** sub-resource, field-strip, event бе amount, log-mask, тести регрессионӣ (§13/§17).
  - *Alternative (рад ҳоло):* `CompensationRecord`-и алоҳида бо payroll — ин ба full-HRM меравад (берун аз доира §2); метавонад дар future ҷудо шавад.

- **D-EMP-4 — Assignment (ташкилӣ) ҷудо аз RBAC scope.**
  - *Rationale:* прораб дар лоиҳа кор мекунад ≠ ба он дар система доступ дорад; ҳисоботи меҳнат ба assignment такя мекунад.
  - *Trade-off:* ду механизм (assignment + MembershipRole) барои «дар лоиҳа будан».
  - *Risk:* корбар интизори доступ пас аз assign. **Митигатсия:** ҳуҷҷат/UX возеҳ; OQ-EMP-4 (оё пешниҳоди худкори scope).
  - *Alternative (рад):* assign = scope худкор — privilege escalation-и ноаён.

- **D-EMP-5 — Attendance basic (табел), на payroll/leave-management.**
  - *Rationale:* асоси гузориши меҳнат бе мураккабии HRM.
  - *Trade-off:* leave-approval, баланс — нест.
  - *Risk:* талаби интизори функсияи пурраи HR. **Митигатсия:** возеҳ ҳамчун Operations-phase basic; leave-full = OQ-EMP-5.
  - *Alternative (рад ҳоло):* модули пурраи time&attendance — фаза/маҳсулоти алоҳида.

**Ҷадвали хатар:**

| Risk | Severity | Mitigation |
|---|---|---|
| Salary/PII leak (field, event, log) | **HIGH** | Field-level gate, sub-resource, event бе amount, log-mask, тест |
| Cross-tenant data leak | **CRITICAL** | Scoped manager, fail-closed, 404, isolation test ([./companies.md](./companies.md)) |
| Омехтани Employee↔User (terminate/доступ) | High | Пайванд ихтиёрӣ, terminate≠revoke, тест |
| Assignment→escalation | High | Assignment ≠ RBAC scope, тест |
| Scope-creep ба full HRM | Med | §2 boundary возеҳ, payroll/leave/ATS берун |

## 19. Open questions (Саволҳои кушода)

Сарчашма: [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

- **OQ-EMP-1:** Оё зермаҷмӯи read-only «staff directory» ба MVP кашида мешавад (ё тамоман Operations phase)?
- **OQ-EMP-2:** Оё корманди пайваст salary-и **худро** мебинад (self-service), ё танҳо HR/роҳбар?
- **OQ-EMP-3:** Оё scope-и алоҳидаи `department` ба RBAC илова шавад (роҳбари шӯъба)?
- **OQ-EMP-4:** Оё `EmployeeAssignment` ба project бояд `MembershipRole` scope=project-ро **пешниҳод** кунад (semi-auto)?
- **OQ-EMP-5:** Leave management-и пурра (заявка/баланс/approval) — кай ва ҳамчун ин домен ё модули алоҳида?
- **OQ-EMP-6:** Perm-gate-и алоҳида барои ҳуҷҷатҳои ҳассос (`employee.document.view_sensitive`)?
- **OQ-EMP-7:** Terminate-и Employee-и пайваст — оё Membership-ро худкор `suspend`/`revoke` кунад, ё танҳо пешниҳод?
- **OQ-EMP-8:** Erasure/GDPR-style барои маълумоти кадрӣ бо append-only audit чӣ гуна?
- **OQ-EMP-9:** Ҷамъи allocation-и як корманд > 100% — warning ё hard block?
- **OQ-EMP-10:** Department deactivate/delete бо кормандони фаъол — block, reassign, ё огоҳӣ?
- **OQ-EMP-11:** Оё **дидани** salary audit шавад (access-audit) — performance vs security?
- **OQ-EMP-12:** Partitioning-и `AttendanceRecord` (сатҳи tenant/дата) — кай?

## 20. Assumptions (Фарзияҳо)

Сарчашма: [../ASSUMPTIONS.md](../ASSUMPTIONS.md). (Ин факт нестанд — тасдиқ талаб.)

- **A-EMP-1:** Домени `workforce` = Operations phase (Future), на MVP — тибқи [../02-product/modules.md](../02-product/modules.md#46-workforce-future--operations-phase).
- **A-EMP-2:** `id` = UUIDv7 (ordered, мувофиқи [./companies.md](./companies.md) A-1).
- **A-EMP-3:** Ҳадди чуқурии Department ~6 сатҳ (org chart-и оқилона).
- **A-EMP-4:** Directory search бо trigram/GIN дар `full_name`.
- **A-EMP-5:** Дидани salary access-audit мешавад (то OQ-EMP-11 ҳал шавад).
- **A-EMP-6:** `employee_no` numbering аз `CompanySettings` (per-company), мисли contract/receipt ([./companies.md](./companies.md) BR-CO-9).
- **A-EMP-7:** Salary default currency = `TJS` (сомонӣ), `USD` дастгирӣ; Decimal, НЕ float.

## 21. Acceptance criteria (Меъёрҳои қабул)

- [ ] `Employee`, `Department`, `Position`, `EmployeeAssignment`, `SalaryHistory`, `AttendanceRecord`, `AttendanceAdjustment` бо майдонҳои §6 ва constraint-ҳо (company_id NOT NULL, unique-ҳо, partial unique-ҳо) migration доранд.
- [ ] `Employee.user_id` ихтиёрӣ; `UNIQUE(company_id, user_id) WHERE NOT NULL`; Employee бе логин эътибор.
- [ ] Salary field-level gate: `employee.view` бе `employee.salary.view` → майдон дар response нест; `PATCH /salary` → `403`; event `salary_changed` бе `amount`; salary дар log mask.
- [ ] Тағйири salary → сабти `SalaryHistory` append-only + audit бо `old/new`.
- [ ] State machine (§7.2) татбиқ ва тест; assign ба terminated → `409`; terminate талаби `reason`.
- [ ] Same-tenant references (BR-EMP-03) ва acyclic (department/manager) татбиқ шуда.
- [ ] Assignment ба project **RBAC scope намедиҳад** (тести E-4).
- [ ] Attendance партиалӣ unique per (employee, date); ислоҳ = adjustment append-only; date дар байни hire/termination.
- [ ] Salary Decimal, currency ⊆ supported_currencies; НЕ float.
- [ ] Optimistic locking (`If-Match`/`row_version`) дар PATCH-ҳо.
- [ ] Ҳар амали ҳассос дар `audit_log` бо actor/company/reason/request_id; дидани salary access-audit (A-EMP-5).
- [ ] Isolation test: корбари A ба Employee/salary/attendance-и B → `404`.

---

### Related docs
[GLOSSARY](../GLOSSARY.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [Companies domain](./companies.md) · [Accounts & Memberships](./accounts-memberships.md) · [Properties domain](./properties.md) · [CRM domain](./crm.md) · [Clients domain](./clients.md) · [Modules](../02-product/modules.md) · [User roles](../02-product/user-roles.md) · [Permissions matrix](../02-product/permissions-matrix.md) · [Business rules](../02-product/business-rules.md) · [Notification matrix](../02-product/notification-matrix.md) · [Reports catalog](../02-product/reports-catalog.md) · [Entity catalog](../05-data/entity-catalog.md) · [Invariants](../05-data/invariants.md) · [Status transitions](../05-data/status-transitions.md) · [Endpoint catalog](../06-api/endpoint-catalog.md) · [API errors](../06-api/errors.md) · [Event architecture](../04-architecture/event-architecture.md) · [WebSocket events](../06-api/websocket-events.md) · [Threat model](../08-security/threat-model.md)
