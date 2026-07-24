# Data Relationships — Муносибатҳои байни entity (1:N, N:M, ON DELETE, tenant-integrity)

> Ин ҳуҷҷат муносибатҳои референсиалии (foreign-key) байни entity-ҳои BuildHub Core-ро
> тавсиф мекунад: **cardinality** (1:1, 1:N, N:M), сиёсати **ON DELETE**, ва қоидаи
> **tenant-integrity** (ҳар FK дар доираи ҳамон `company_id`). Enum ва майдонҳои пурраи
> ҳар entity → [entity-catalog](./entity-catalog.md); state → [status-transitions](./status-transitions.md);
> invariant → [invariants](./invariants.md).
>
> Истилоҳ → [../GLOSSARY.md](../GLOSSARY.md) · Multi-tenancy → [multi-tenancy](../04-architecture/multi-tenancy.md) ·
> Domain apps ва dependency rule → [container-architecture](../04-architecture/container-architecture.md) ·
> ER-и per-домен → [./domain-diagrams/](./domain-diagrams/).

---

## 1. Purpose (Ҳадаф)

1. Дар як ҷо нишон додани **шакли графи маълумот** (data graph) — кадом entity ба
   кадом мепайвандад ва бо кадом cardinality.
2. Муайян кардани **сиёсати ON DELETE** барои ҳар навъи муносибат (RESTRICT/PROTECT,
   CASCADE, SET NULL) — то маълумоти молиявӣ/ҳуқуқӣ тасодуфан нест нашавад.
3. Таъкид ба **tenant-integrity**: ҳар FK бояд ба сатре ишора кунад, ки **ҳамон
   `company_id`** дорад — cross-tenant reference манъи қатъӣ (CRITICAL).
4. Додани **мисолҳои мушаххас** барои разработчик (Django `on_delete=`, join, guard).

## 2. Scope (Доира)

**Дар доира:** муносибатҳои core-и MVP — Company/Branch, Accounts/Membership, Properties
(иерархияи Project→…→Unit), Pricing, CRM (Lead/Client/Customer), Bookings, Contracts,
Payments, Tasks/DailyReports, Construction (WBS), Approvals, Imports, Files, Audit.

**Берун аз доира:** микросервисҳо ва cross-service references (микросервис ҳоло НЕ);
cross-tenant муносибати ягона = `Company ↔ Subscription` (billing, ҷудо → [subscriptions](../03-domains/subscriptions.md));
ecosystem/marketplace (future).

## 3. Модели муносибат ва конвенсияҳо (умумӣ)

BuildHub = **modular monolith**, **PostgreSQL**, **shared DB + shared schema**. Аз ин
се қоидаи асосии муносибат бармеояд:

- **C-1 (tenant column).** Ҳар entity-и tenant-scoped **дақиқ як** сутуни
  `company_id UUID NOT NULL FK→Company` дорад (BR-CO-2). Истисно: `User`, `Session`
  (глобалӣ — [accounts-memberships](../03-domains/accounts-memberships.md) BR-ACC-01).
- **C-2 (dependency rule).** FK танҳо ба `common` ва домени **поёнтар** иҷозат аст;
  cross-domain reach-in тавассути direct FK/ORM **манъ** барои write — cross-domain
  танҳо service layer + domain events. Баъзе FK-ҳои **read/denormalized** байни доменҳо
  иҷозатанд (масалан `Payment.contract_id`), вале мутатсия тавассути event
  (ниг. [container-architecture](../04-architecture/container-architecture.md)).
- **C-3 (polymorphic бе DB-FK).** Муносибати polymorphic (масалан `ApprovalRequest.subject`,
  `File.owner`, `AuditLog.entity`) DB-level FK **надорад** — `(subject_type, subject_id)`;
  yaxлигӣ бо app + event тасдиқ мешавад (trade-off дар §9).

### 3.1 Сиёсати `on_delete` — матритсаи қарор

| Навъи муносибат | `on_delete` | Rationale |
|---|---|---|
| Ба **`Company`** (tenant root) | `RESTRICT`/`PROTECT` | Company ҳеҷ гоҳ hard-delete намешавад дар ҳузури data; фақат lifecycle (suspend/close) → [companies](../03-domains/companies.md) |
| Ба entity-и **референсиалӣ/ledger** (Contract, Payment, Booking, Unit, Client, Plan-и тариф) | `PROTECT` | ҳазфи падар ятимии молиявӣ/ҳуқуқӣ меорад; аввал archive/сторно |
| **Фарзанди иерархияи owned** (Building→Block→Entrance→Floor→Unit; Task→Checklist/Comment) | `CASCADE` (бо guard) | фарзанд бе падар маъно надорад; вале guard: Unit-и `sold`/booking-и фаъол ҳазфро блок мекунад |
| **Nullable/денормализатсия/lookup** (`cover_image_id`, `assignee_id`, `lost_reason_id`) | `SET NULL` | пайванди ихтиёрӣ; аз даст рафтани он объектро вайрон намекунад |
| Ба **`audit_log`** ё append-only ledger | ҳеҷ cascade **намерасад** | INV-AUD-3 — сатри аудит ҳатто баъди ҳазфи entity боқӣ мемонад |

> **Decision D-REL-1 — пешфарз `PROTECT`/`RESTRICT`, на `CASCADE`.**
> **Rationale:** дар ERP-и молиявӣ ҳазфи cascade хатари гумшавии сабтҳои ledger/ҳуқуқиро
> дорад; хатои як DELETE метавонад занҷири Contract/Payment-ро нест кунад.
> **Trade-off:** ҳазф душвортар — аввал archive/reassign лозим; UX-и «delete» камтар.
> **Risk:** сатрҳои orphan-и «archived» ҷамъ мешаванд → mitigation: soft-archive +
> retention policy (Open Question O-REL-2).
> **Alternative (рад):** cascade-и васеъ — сода, вале барои ledger/аудит **хатарнок**
> ва зидди immutable-ledger (ADR-0005).

> **Decision D-REL-2 — soft-delete ба ҷои hard-delete барои aggregate root.**
> **Rationale:** Unit/Client/Contract/Booking append-only/ledger-like; деактиватсия =
> `is_active=false`/status-и terminal, на DELETE (BR-ACC-09). **Trade-off:** query бояд
> `WHERE is_active` филтр кунад (base manager). **Risk:** фаромӯшии филтр → data leak →
> mitigation: `TenantScopedManager` + default filter. **Alternative (рад):** hard-delete —
> integrity ва аудитро вайрон мекунад.

### 3.2 Tenant-integrity (муҳимтарин қоида)

- **C-4 (same-company FK).** Ҳар FK-и байни ду entity-и tenant-scoped бояд ба сатре
  ишора кунад, ки **`company_id`-и якхела** дорад. Масалан `Booking.unit_id → Unit` —
  ҳарду ҳамон `company_id`. DB-level `RESTRICT` инро таъмин намекунад → бо
  **serializer/service validation + `TenantScopedManager`** тасдиқ мешавад (query
  ҳамеша ба `company_id`-и context маҳдуд).
- **C-5 (composite guard).** Барои invariant-ҳои муҳим composite unique бо `company_id`
  истифода мешавад, масалан `(company_id, number) UNIQUE` (Contract number per company),
  на глобалӣ.
- **Cross-tenant reference = CRITICAL** — ҳеҷ FK набояд ду `company_id`-и гуногунро
  пайванд кунад (ба ғайр аз `User↔Membership↔Company` ки бо design many-company аст).
  Ниг. [threat-model](../08-security/threat-model.md).

---

## 4. Граф-и сатҳи баланд (домен-ба-домен)

```
                         ┌──────────────┐
                         │   Company    │  (tenant root; RESTRICT/PROTECT ба ҳама)
                         └──────┬───────┘
        ┌───────────────┬───────┼────────────┬──────────────┬─────────────┐
        ▼               ▼       ▼            ▼              ▼             ▼
     Branch        Membership  Project     Lead          ImportJob     AuditLog
        │           (User×Co)    │           │              │          (polymorphic,
        │                        ▼           ▼              ▼           no-cascade)
        │                    Building     Client ──────► Customer(Membership)
        │                        ▼           │
        │                     Block(opt)     │
        │                        ▼           ▼
        │                    Entrance     Booking ──► Contract ──► Sale
        │                        ▼           │           │          │
        │                     Floor          │           ▼          ▼
        │                        ▼           │      PaymentPlan   Unit(sold)
        └──► (scope)          Unit ◄─────────┘           │
                                ▲                        ▼
                             UnitPrice              ScheduleItem ◄─ Allocation ─ Payment ─ Receipt
```

Ҳар «падар → фарзанд» дар поён бо cardinality ва `on_delete` муфассал мешавад.

---

## 5. Company / Branch / Membership (tenancy & identity)

Домен: [companies](../03-domains/companies.md), [accounts-memberships](../03-domains/accounts-memberships.md).

| Аз (child) | Ба (parent) | Card. | `on_delete` | Эзоҳ |
|---|---|---|---|---|
| `CompanySettings` | `Company` | **1:1** | `CASCADE` | settings бе company маъно надорад |
| `Branch` | `Company` | 1:N | `RESTRICT` | branch tenant НЕСТ, зерсохтор; guard-и assignment-и фаъол |
| `Membership` | `Company` | 1:N | `RESTRICT` | доступ ба tenant |
| `Membership` | `User` | 1:N | `RESTRICT` | `User` глобалӣ (бе `company_id`) |
| `Membership(customer)` | `Client` | 1:1 (nullable) | `RESTRICT` | portal access; ҳамон company (BR-ACC-06) |
| `MembershipRole` | `Membership` | 1:N | `CASCADE` | таъиноти нақш; membership нест → нақш нест |
| `MembershipRole` | `Role` | N:1 | `RESTRICT` | Role lookup |
| `Session` | `User` | 1:N | `CASCADE` | device/session mgmt |
| `Invitation` | `Company` | 1:N | `CASCADE` | invite pending |

**N:M-и муҳим:** `User ⇄ Company` **N:M тавассути `Membership`** (як user метавонад дар
чанд company бошад; як company чанд user дорад). `Membership ⇄ Role` инчунин N:M тавассути
`MembershipRole`.

**Мисол (Django):**

```python
class Membership(models.Model):
    user = models.ForeignKey("accounts.User", on_delete=models.RESTRICT)      # global
    company = models.ForeignKey("companies.Company", on_delete=models.RESTRICT)
    client = models.ForeignKey("crm.Client", null=True, on_delete=models.RESTRICT)  # customer only
    class Meta:
        constraints = [UniqueConstraint(fields=["user", "company"], name="uniq_user_company")]
```

> `User↔Company` **ягона** муносибати many-company аст (design). Ҳар entity-и дигар
> дақиқ як `company_id` дорад (C-1).

---

## 6. Properties — иерархияи амвол ва нарх

Домен: [properties](../03-domains/properties.md) · ER → [domain-diagrams/properties](../03-domains/properties.md).

Иерархияи қатъӣ (GLOSSARY): **Project → Building → Block → Entrance (подъезд) → Floor → Unit**.
`Block` ва баъзе сатҳҳо **ихтиёрӣ** (optional layer) — на ҳама бино блок дорад.

| Аз (child) | Ба (parent) | Card. | `on_delete` | Эзоҳ |
|---|---|---|---|---|
| `Building` | `Project` | 1:N | `CASCADE`† | †guard: Unit-и `sold`/booking-и фаъол → ҳазф блок |
| `Block` | `Building` | 1:N (opt) | `CASCADE`† | ихтиёрӣ; агар набошад Entrance рост ба Building |
| `Entrance` | `Block`\|`Building` | 1:N | `CASCADE`† | подъезд |
| `Floor` | `Entrance` | 1:N | `CASCADE`† | этаж |
| `Unit` | `Floor` | 1:N | `CASCADE`† | Unit = объекти фурӯшшаванда (барги иерархия) |
| `Unit` | `Company` | N:1 | `RESTRICT` | денормализатсия барои query (C-1) |
| `UnitPrice` (history) | `Unit` | 1:N | `CASCADE` | таърихи нарх; аммо ledger-ро тағйир намедиҳад |
| `Unit.cover_image_id` | `File` | N:1 (opt) | `SET NULL` | расм ихтиёрӣ |
| `Unit.current_booking_id` | `Booking` | 0..1 | `SET NULL` | **денормализатсия** (single active, INV-U1) |
| `Unit.current_contract_id` | `Contract` | 0..1 | `SET NULL` | денормализатсия |
| `Unit.sale_id` | `Sale` | 0..1 | `SET NULL` | денормализатсия |

† **CASCADE бо guard:** ҳазфи иерархия танҳо агар ягон Unit-и зердаст `sold` набошад ва
booking/contract-и фаъол надошта бошад. Guard дар service (на танҳо DB) — вагарна ledger ятим мешавад.

**Tenant-integrity (C-4):** `Building.project_id → Project` бояд ҳамон `company_id`;
`Unit.floor_id → Floor → … → Project → Company` — тамоми занҷир як `company_id`. Ин бо
`TenantScopedManager` (query ба `company_id`-и context) + validation ҳангоми create тасдиқ.

**Мисол — cross-tenant guard:**

```python
# ҳангоми сохтани Booking: Unit бояд ҳамон company бошад
if unit.company_id != request.tenant.company_id:
    raise PermissionDenied("cross_tenant_reference")   # CRITICAL, log + alert
```

> **Эзоҳ (денормализатсия):** `Unit.current_booking_id`/`current_contract_id` FK-и
> баръакс ба доменҳои болотар (`sales`) доранд — ин иҷозат аст ҳамчун **read-optimization**
> (single-active), вале навишташон танҳо тавассути event/`UnitStatusService` (C-2).

---

## 7. CRM — Lead, Client, Customer, Activity

Домен: [crm](../03-domains/crm.md), [clients](../03-domains/clients.md).

**Терминология (қатъӣ):** `Lead` (контакти воронка) ≠ `Client` (субъекти сабтшуда) ≠
`Customer` (Client бо portal access = `Membership(customer)`).

| Аз (child) | Ба (parent) | Card. | `on_delete` | Эзоҳ |
|---|---|---|---|---|
| `Lead` | `LeadPipeline`/`LeadStage` | N:1 | `RESTRICT` | воронка config |
| `Lead.source_id` | `LeadSource` | N:1 | `SET NULL` | канал (lookup) |
| `Lead.assignee_id` | `User` (via Membership) | N:1 | `SET NULL` | менеҷери масъул |
| `Lead.lost_reason_id` | `LostReason` | N:1 (opt) | `SET NULL` | агар `Lost` |
| `Lead.converted_client_id` | `Client` | 0..1 | `SET NULL` | пайванд баъди convert |
| `Activity` | `Lead`\|`Client` | N:1 (poly) | `CASCADE`/poly | занг/вохӯрӣ/вазифа |
| `Client` | `Company` | N:1 | `RESTRICT` | субъекти CRM |
| `Client` ⇄ `Unit` (interest) | — | N:M | join `CASCADE` | шавқмандӣ (many-to-many) |
| `Customer` = `Membership(customer)` | `Client` | 1:1 | `RESTRICT` | §5 |

**Convert (Lead → Client):** `Lead` нест намешавад — status `Won` + `converted_client_id`
пур мешавад (append-only воронка). Client-и нав сохта мешавад; Activity-ҳо метавонанд ба
Client «муҳоҷират» кунанд (event, на DELETE).

**N:M мисол:** `Client ⇄ Unit` — як Client метавонад ба чанд Unit шавқманд бошад ва як Unit
ба чанд Client (`crm_client_unit_interest` join бо `company_id`, `created_at`, `interest_level`).

---

## 8. Sales & Finance — Booking, Contract, Sale, Payment

Домен: [bookings](../03-domains/bookings.md), [contracts](../03-domains/contracts.md),
[payments](../03-domains/payments.md).

**Терминология (қатъӣ):** `Booking` (муваққатӣ) ≠ `Contract` (ҳуқуқӣ) ≠ `Sale` (амалишуда).

### 8.1 Booking / Contract / Sale

| Аз (child) | Ба (parent) | Card. | `on_delete` | Эзоҳ |
|---|---|---|---|---|
| `Booking` | `Unit` | N:1 | `PROTECT` | ≤1 booking-и **holding** ба Unit (INV-BOOK-1, partial unique) |
| `Booking` | `Client` | N:1 | `PROTECT` | buyer party (танҳо `ACTIVE` client) |
| `Booking.contract_id` | `Contract` | 0..1 | `SET NULL` | пур ҳангоми `CONVERTED` |
| `Contract` | `Unit` | N:1 | `PROTECT` | 1 Contract-и фаъол ба Unit (BR-CTR-03) |
| `Contract` | `Client` | N:1 | `PROTECT` | buyer |
| `Contract.booking_id` | `Booking` | 0..1 | `SET NULL` | манбаъ (агар аз Booking) |
| `Contract.template_version_id` | `ContractTemplateVersion` | N:1 | `PROTECT` | версияи immutable-и истифодашуда |
| `ContractSnapshot` | `Contract` | 1:N | `PROTECT`/append-only | immutable «фото»-и шартҳо |
| `ContractDocument` | `Contract` | 1:N | `PROTECT` | PDF + hash; object storage |
| `ContractAmendment` | `Contract` | 1:N | `PROTECT` | доп.соглашение |
| `ContractParty` | `Contract` | 1:N | `CASCADE` | тарафҳо (co-buyer) |
| `Sale` | `Contract` | 1:1 | `PROTECT` | натиҷаи иқтисодӣ (Unit=sold) |

**Single-active guards (composite + tenant):**
- Booking: `(company_id, unit_id) partial UNIQUE WHERE status IN ('PENDING_APPROVAL','ACTIVE')`.
- Contract: `(company_id, unit_id) partial UNIQUE WHERE status IN ('draft','active','signed')`.
- Contract number: `(company_id, number) UNIQUE WHERE number IS NOT NULL` (gapless per company).

### 8.2 Payment / PaymentPlan / ScheduleItem

Молия **ledger-like** (ADR-0005): immutable, reversal бо сторно, `Decimal`, currency-aware.

| Аз (child) | Ба (parent) | Card. | `on_delete` | Эзоҳ |
|---|---|---|---|---|
| `PaymentPlan` | `Contract` | **1:1** | `PROTECT` | график; unique `contract_id` |
| `ScheduleItem` | `PaymentPlan` | 1:N | `CASCADE`† | †танҳо агар plan `DRAFT`/`CANCELLED`; ACTIVE → PROTECT |
| `Payment` | `Contract` | N:1 (opt) | `PROTECT` | null агар пеш-аз-contract/booking prepayment |
| `Payment` | `Client` | N:1 | `PROTECT` | пардохткунанда |
| `Payment.booking_id` | `Booking` | 0..1 | `SET NULL` | задаток/prepayment |
| `Payment.cashbox_id` | `Cashbox` | N:1 | `PROTECT` | касса; currency=payment.currency |
| `Allocation` | `Payment` | 1:N | `PROTECT`/append-only | пайванди Payment→ScheduleItem бо маблағ |
| `Allocation` | `ScheduleItem` | N:1 | `PROTECT` | манбаи ягонаи `paid`/status-и item |
| `Allocation.reversal_of_id` | `Allocation` | 0..1 | `PROTECT` | contra (сторно) |
| `Receipt` | `Payment` | **1:1** | `PROTECT` | квитанция; gapless № |
| `Refund` | `Payment` | N:1 | `PROTECT` | reversal-и Payment |
| `LedgerEntry` | (poly: Payment/Refund) | 1:N | no-cascade | append-only ledger |

**Муҳим (INV-PAY-1):** `Σ ScheduleItem.amount (kind≠PENALTY) === Contract.total_amount`.
`ScheduleItem.status` **derived** аз `allocated_amount` (§8.2 status-transitions), на FK-и мустақил.

**Мисол — чаро `PROTECT` дар Payment:**

```python
class Payment(models.Model):
    contract = models.ForeignKey("contracts.Contract", null=True, on_delete=models.PROTECT)
    # ҳазфи Contract-и дорои Payment МАНЪ — аввал terminate + reversal (ledger боқӣ монад)
```

---

## 9. Approvals — polymorphic subject

Домен: [approvals](../03-domains/approvals.md).

`ApprovalRequest` ба **subject**-и polymorphic ишора мекунад (`subject_type + subject_id`)
барои DISCOUNT/PRICE_OVERRIDE/BOOKING_EXTENSION/EXPENSE/PO/REFUND/CONTRACT_CANCEL.

| Аз (child) | Ба (parent) | Card. | `on_delete` | Эзоҳ |
|---|---|---|---|---|
| `ApprovalRequest` | subject (poly) | N:1 | **no DB-FK** | `(subject_type, subject_id)` → sales/finance/properties |
| `ApprovalRequest.policy_id` | `ApprovalPolicy` | N:1 (opt) | `SET NULL` | snapshot ҳангоми submit (policy nullable-safe) |
| `ApprovalStep` | `ApprovalRequest` | 1:N | `CASCADE` | 1..N step (sequential) |
| `ApprovalDecision` | `ApprovalStep` | 1:N | `PROTECT`/append-only | immutable (INV-APR-6) |
| `ApprovalDelegation` | `User` (from/to) | N:1 | `RESTRICT` | ҳал дар step activation |

> **Decision D-REL-3 — subject polymorphic бе DB-FK.**
> **Rationale:** approval як domain-и **generic**-и болост, ки ба чанд домен (sales/finance/
> properties) хизмат мекунад; DB-FK ба ҳар кадом = coupling ва вобастагии даврӣ (dependency
> rule вайрон). **Trade-off:** referential integrity DB-level нест → orphan-и subject имконпазир.
> **Risk:** subject ҳазф/тағйир, request монад → **mitigation:** (a) домени пайдоиш
> ҳангоми ҳазф event мебарорад ва request-ро cancel мекунад; (b) `subject_type` доменро дақиқ
> муайян мекунад; (c) INV-APR-3 — `company_id` дар request ва subject якхела.
> **Alternative (рад):** FK-и алоҳида ба ҳар навъ subject — coupling ва зидди modular monolith.

**Single-active (INV-APR-1):** `(subject_type, subject_id, request_type) partial UNIQUE
WHERE status='PENDING'` — як subject ↔ як request-и фаъол барои ҳамон навъ.

---

## 10. Tasks & Construction (WBS)

Домен: [tasks-daily-reports](../03-domains/tasks-daily-reports.md), [construction](../03-domains/construction.md).

### 10.1 Tasks (умумӣ + сохтмонӣ)

| Аз (child) | Ба (parent) | Card. | `on_delete` | Эзоҳ |
|---|---|---|---|---|
| `Task` | `Project`/`Building`/`Unit` | N:1 (opt) | `SET NULL` | пайванд ба объект (ихтиёрӣ) |
| `Task.assignee_id` | `User` | N:1 (opt) | `SET NULL` | иҷрокунанда |
| `TaskChecklistItem` | `Task` | 1:N | `CASCADE` | барои guard-и `done` (BR-OPS-05) |
| `TaskComment` | `Task` | 1:N | `CASCADE` (soft) | markdown-lite; soft-delete |
| `TaskAttachment` | `Task`\|`TaskComment` | N:1 | `CASCADE` | FK→File (metadata) |
| `TaskWatcher` | `Task`+`User` | N:M | `CASCADE` | unique `(task_id, user_id)` |
| `TaskLabel` ⇄ `Task` | — | N:M | join `CASCADE` | company-configurable label |
| `TaskStatusHistory` | `Task` | 1:N | no-cascade/append | паралели audit |

### 10.2 Construction WBS (сеқабатаи қатъӣ, D-2)

**ProjectStage → WorkPackage → Task** (n-level худдорпайванди **манъ**, BR-CONS-02).

| Аз (child) | Ба (parent) | Card. | `on_delete` | Эзоҳ |
|---|---|---|---|---|
| `ProjectStage` | `Project` | N:1 | `PROTECT` | этап/стадия (Project амволӣ ≠ ProjectStage сохтмонӣ) |
| `WorkPackage` | `ProjectStage` | N:1 | `CASCADE`† | †танҳо агар actual/фарзанди фаъол нест |
| `Task`(constr.) | `WorkPackage` | N:1 | `CASCADE`† | барги WBS |
| `TaskDependency` | `Task`↔`Task` | N:M | `CASCADE` | FS/SS dependency (BR-CONS-07) |
| `ScheduleBaseline` | `Project`/`ProjectStage` | 1:N | `PROTECT` | versioned baseline (immutable snapshot) |
| `Milestone` | `ProjectStage`/`Project` | N:1 | `SET NULL` | нуқтаи як лаҳза |
| `Issue` | `Task`/`WorkPackage` | N:1 | `SET NULL` | дефект; `blocks_work`→ status blocked |
| `Inspection` | `Task`/`WorkPackage` | N:1 | `PROTECT` | приёмка (guard-и `done`) |
| `DailyReport` | `Project` | N:1 | `PROTECT` | 1 report/`(company,project,date,shift)` (BR-OPS-08) |
| `DailyReportItem` | `DailyReport` | 1:N | `CASCADE` | сатри кор |
| `DailyReport.revises_report_id` | `DailyReport` | 0..1 | `SET NULL` | revision (D-OPS-3) |

**Composite unique (tenant):** `DailyReport` — `(company_id, project_id, report_date, shift) UNIQUE`.

> **Изоҳ (D-8):** сохтмон **худкор ба Unit.status ё фурӯш таъсир намекунад** — байни
> `construction` ва `sales`/`properties` FK-и мустақими write нест; интеграция танҳо
> тавассути event/read.

---

## 11. Imports — provenance links

Домен: [imports-exports](../03-domains/imports-exports.md).

| Аз (child) | Ба (parent) | Card. | `on_delete` | Эзоҳ |
|---|---|---|---|---|
| `ImportJob` | `Company` | N:1 | `RESTRICT` | tenant scope |
| `ImportJob.profile_id` | `ImportProfile` | N:1 (opt) | `SET NULL` | шаблони mapping |
| `ImportRow` | `ImportJob` | 1:N | `CASCADE` | сатр ба сатр |
| `ImportRow → target` (Unit/Lead/Client) | poly | 0..1 | **no DB-FK** | provenance: кадом entity сохта шуд → rollback дақиқ |
| `ImportError` | `ImportRow` | 1:N | `CASCADE` | хатоҳои per-row |

**Idempotency:** `ImportJob.file_sha256` — re-upload detection; ҳамон файл → ҳамон натиҷа.
**Rollback (I11):** аз рӯи provenance-link сатрҳои сохташуда бехатар ҳазф/deactivate мешаванд
(танҳо агар онҳо баъдан тағйир наёфта бошанд — window guard).

---

## 12. Files & Audit — polymorphic ownership

Домен: [documents](../03-domains/documents.md), [audit](../03-domains/audit.md).

| Аз (child) | Ба (parent) | Card. | `on_delete` | Эзоҳ |
|---|---|---|---|---|
| `FileObject` | `Company` | N:1 | `RESTRICT` | metadata дар PG, binary дар S3/MinIO |
| `FileObject → owner` (poly) | Unit/Task/Contract/… | N:1 | no DB-FK | `(owner_type, owner_id)`; authz ПЕШ аз signing |
| `DocumentAccessRule` | `Document`+principal | N:M | `CASCADE` | ACL (`RESTRICTED`) |
| `AuditLog → entity` (poly) | ҳама entity | N:1 | **no-cascade** | INV-AUD-3: ҳеҷ cascade ба audit намерасад |

> **INV-AUD-3:** `audit_log` append-only ва аз ҳама cascade **ҷудо** — сатри аудит ҳатто
> баъди ҳазф/soft-delete-и entity боқӣ мемонад (integrity + forensics).

---

## 13. Ҷамъбасти N:M-ҳо (join tables)

| N:M | Join table | Калиди композитӣ | `on_delete` |
|---|---|---|---|
| `User ⇄ Company` | `Membership` | `(user_id, company_id)` | `RESTRICT` |
| `Membership ⇄ Role` | `MembershipRole` | `(membership_id, role_id)` | `CASCADE`/`RESTRICT` |
| `Client ⇄ Unit` (interest) | `client_unit_interest` | `(company_id, client_id, unit_id)` | `CASCADE` |
| `Task ⇄ Label` | `task_label_link` | `(task_id, label_id)` | `CASCADE` |
| `Task ⇄ User` (watcher) | `TaskWatcher` | `(task_id, user_id)` | `CASCADE` |
| `Task ⇄ Task` (dependency) | `TaskDependency` | `(predecessor_id, successor_id, type)` | `CASCADE` |
| `Role ⇄ Permission` | `RolePermission` | `(role_id, permission_id)` | `CASCADE` |
| `Document ⇄ Principal` (ACL) | `DocumentAccessRule` | `(document_id, principal_type, principal_id)` | `CASCADE` |

Ҳар join table-и tenant-scoped `company_id`-ро дорад (ба ғайр аз `Role⇄Permission`-и
platform-level ва `User⇄Company`-и many-company).

---

## 14. Validation & enforcement (чӣ гуна tenant-integrity таъмин мешавад)

- **DB-level:** `NOT NULL` + `FK` ба падар; composite `UNIQUE` бо `company_id` (C-5);
  `CHECK` барои invariant-и содда. DB **cross-tenant-ро худ намефаҳмад** (FK танҳо мавҷудияти
  сатрро месанҷад, на company-и онро).
- **Manager-level:** `TenantScopedManager` ҳар query-ро ба `company_id`-и context маҳдуд
  мекунад → reach-и тасодуфӣ ба tenant-и дигар имконнопазир (ниг. [multi-tenancy](../04-architecture/multi-tenancy.md)).
- **Service/serializer-level:** ҳангоми create/update FK-и воридотиро месанҷад, ки
  `related.company_id === context.company_id` (C-4) — вагарна `cross_tenant_reference` (CRITICAL).
- **Event-level:** cross-domain мутатсия танҳо тавассути event/service (C-2), на direct FK write.

**Мисол — validation-и композитӣ:**

```python
def validate_same_tenant(*objs, company_id):
    for o in objs:
        if getattr(o, "company_id", None) != company_id:
            raise ValidationError({"detail": "cross_tenant_reference"})  # 403 + alert
```

## 15. Edge cases

- **Branch deactivate бо assignment-и фаъол** — reassignment cascade намешавад; MVP: огоҳӣ,
  assignment бетағйир (OQ-CO-1).
- **Ҳазфи Project бо Unit-и sold** — `PROTECT`/guard: манъ то Unit-ҳо archive/сторно нашаванд.
- **Lead convert → Client** — Lead нест намешавад (`Won` + link); Activity-ҳо муҳоҷират (event).
- **Contract terminate** — Unit озод (event), Payment reversal; ягон DELETE нест (ledger).
- **Import rollback баъди тағйири сатр** — агар entity-и импортшуда баъдан таҳрир шуда бошад,
  rollback онро эҳтиёткорона рад мекунад (window/guard, O-REL-3).
- **Orphan-и polymorphic** — subject/owner ҳазф, request/file монд → домени пайдоиш event
  мебарорад; cleanup job-и давравӣ (Assumption A-REL-1).

## 16. Risks

| Risk | Таъсир | Mitigation |
|---|---|---|
| Фаромӯшии филтри `company_id` дар query | data leak (cross-tenant) | `TenantScopedManager` default; тести автоматӣ INV-CO |
| Cascade-и нохоста ledger-ро нест мекунад | гумшавии сабти молиявӣ | пешфарз `PROTECT`/`RESTRICT` (D-REL-1); no-cascade ба audit |
| Polymorphic orphan | request/file бе subject | event-cancel + cleanup job (A-REL-1) |
| Денормализатсияи Unit drift | `current_booking_id` кӯҳна | ягона нуқтаи навишт (`UnitStatusService`) + event |
| Cross-tenant FK бо хатои код | CRITICAL leak | validation `validate_same_tenant` + alert + audit |

## 17. Open questions

Ба [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) синхрон:

- **O-REL-2** — retention/purge policy барои сатрҳои soft-archived (Unit/Client/Lead)?
- **O-REL-3** — тирезаи (window) rollback-и Import ва рафтор ҳангоми тағйири баъдӣ?
- **OQ-CO-1** — Branch deactivate бо assignment-и фаъол: block/cascade-reassign/огоҳӣ?
- **A-REL-1** (Assumption) — cleanup job-и давравӣ orphan-и polymorphic-ро идора мекунад
  (то тасдиқ, тахмин аст).
- **OQ-ACC-5** — GDPR-style hard-erasure-и `User` (ҳоло soft-delete).

## 18. Acceptance

- [ ] Ҳар муносибат cardinality (1:1/1:N/N:M) ва `on_delete`-и мушаххас дорад.
- [ ] Пешфарз `PROTECT`/`RESTRICT`; `CASCADE` танҳо барои иерархияи owned бо guard.
- [ ] Ledger/audit ҳеҷ cascade намегирад (INV-AUD-3, ADR-0005).
- [ ] Ҳар FK-и tenant-scoped қоидаи same-company (C-4) дорад ва бо service/manager тасдиқ мешавад.
- [ ] N:M-ҳо ҷадвали join бо калиди композитӣ (+`company_id`) доранд.
- [ ] Polymorphic (Approval subject, File owner, Audit entity) бе DB-FK, бо app-integrity + event.
- [ ] Мисолҳои Django `on_delete=` ва cross-tenant guard мавҷуданд.
