# Status Transitions — Каталоги ягонаи state machine-ҳо (SOURCE OF TRUTH)

> Ин ҳуҷҷат **манбаи ягонаи ҳақиқат (single source of truth)** барои ҳамаи
> state machine-ҳои BuildHub Core аст. Ҳар домен (03-domains/*) ва ҳар API
> (06-api/*) бояд ба ҳамин ҷадвалҳо истинод кунад, на нусхаи худро таъриф кунад.
> Агар байни домен ва ин ҳуҷҷат ихтилоф бошад — **ин ҳуҷҷат бартарӣ дорад**;
> ихтилофро дар [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) сабт кунед.
>
> Истилоҳ → [../GLOSSARY.md](../GLOSSARY.md) · Entities → [./entity-catalog.md](./entity-catalog.md) ·
> Invariants → [./invariants.md](./invariants.md) · Relationships → [./relationships.md](./relationships.md) ·
> Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) ·
> Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) ·
> Errors → [../06-api/errors.md](../06-api/errors.md) · Audit → [../03-domains/audit.md](../03-domains/audit.md).

---

## 1. Purpose (Ҳадаф)

Ин файл дар як ҷо ҷамъ меорад:

1. **Ҳамаи ҳолатҳо (states/enum)** барои entity-ҳои дорои lifecycle.
2. **Гузаришҳои иҷозатдодашуда (allowed transitions)** — «аз → ба».
3. Барои ҳар гузариш: **trigger** (амал/event), **guard** (шарти иҷозат),
   **actor**, **event-и баровардашаванда** ва **сабти audit**.
4. **Гузаришҳои манъшуда** (нақшаи муҳофизат аз хатогии барномасоз).

Ҳадаф — developer ва tester битавонанд бе кушодани ҳар домен, як state machine-ро
пурра фаҳманд ва санҷанд.

## 2. Scope (Доира)

Дар доира — 8 state machine-и MVP:

| # | Entity | Enum | Домени соҳиб | §|
|---|---|---|---|---|
| 1 | **Unit** | `unit_status` | [properties](../03-domains/properties.md) | §5 |
| 2 | **Booking** | `BookingStatus` | [bookings](../03-domains/bookings.md) | §6 |
| 3 | **Contract** | `ContractStatus` | [contracts](../03-domains/contracts.md) | §7 |
| 4 | **Payment / PaymentPlan / ScheduleItem** | `PaymentStatus` / `PlanStatus` / `ItemStatus` | [payments](../03-domains/payments.md) | §8 |
| 5 | **Task** (+ DailyReport) | `TaskStatus` / `ReportStatus` | [tasks-daily-reports](../03-domains/tasks-daily-reports.md) | §9 |
| 6 | **ProjectStage / WorkPackage** | `WorkStatus` | [construction](../03-domains/construction.md) | §10 |
| 7 | **ApprovalRequest** (+ Step) | `ApprovalStatus` / `StepStatus` | [approvals](../03-domains/approvals.md) | §11 |
| 8 | **ImportJob** (+ Row) | `ImportStatus` / `RowStatus` | [imports-exports](../03-domains/imports-exports.md) | §12 |

**Берун аз доира:** Lead (воронка → [crm](../03-domains/crm.md) §11), Client/Customer
lifecycle → [clients](../03-domains/clients.md), Milestone/Issue/Inspection (construction
§7), Subscription (cross-tenant → [subscriptions](../03-domains/subscriptions.md)),
Support ticket. Онҳо state machine-и худро дар домени мувофиқ доранд; ин ҷо танҳо
объектҳои **core sales/finance/ops**-и MVP.

## 3. Умумӣ — қоидаҳои муштарак барои ҳама state machine

Ин қоидаҳо **ба ҳама** ҷадвалҳои поён дахл доранд, то дар ҳар §такрор нашаванд:

- **R-1 (transition-guard).** Ҳар гузариш танҳо тибқи ҷадвали мувофиқ. Гузариши
  берун аз ҷадвал → `422 <domain>.transition_forbidden` (ниг. [errors](../06-api/errors.md)).
- **R-2 (terminal).** Ҳолати **terminal** ҳеҷ гузариши баромад надорад (ба ғайр аз
  reversal/reopen-и махсуси нишондодашуда). Re-open = гузариши алоҳидаи permission-gated + `reason`.
- **R-3 (optimistic lock).** Ҳар мутатсия `row_version`-ро месанҷад; номувофиқ →
  `409 conflict` (ниг. [invariants](./invariants.md)). Гузаришҳои рақобатии молиявӣ/stock
  (Unit, Booking) ба `SELECT FOR UPDATE` ниёз доранд.
- **R-4 (tenant).** Гузариш танҳо дар доираи як `company_id`. Актор/subject/event —
  ҳама ҳамон tenant. Cross-tenant = **CRITICAL** (ниг. [threat-model](../08-security/threat-model.md)).
- **R-5 (audit).** Ҳар гузариш як сатри **append-only** дар `<Entity>StatusHistory`
  (`from_status, to_status, actor|system, reason, request_id, ts`) ва инчунин ба
  `audit_log` (ниг. [audit](../03-domains/audit.md)) менависад. `reason` дар ҳама
  гузаришҳои destructive (cancel/terminate/reject/block/void/reopen) **ҳатмист**.
- **R-6 (event после commit).** Event танҳо баъд аз commit-и муваффақ тавассути
  **transactional outbox** бароварда мешавад (ниг. [event-architecture](../04-architecture/event-architecture.md)),
  то ҳолат ва event ҳеҷ гоҳ divergence накунанд.
- **R-7 (idempotency).** Гузаришҳои unsafe-и такроршаванда (confirm, convert, import,
  approve) `Idempotency-Key` доранд; такрори ҳамон калид → ҳамон натиҷа, на гузариши дубора.
- **R-8 (derived ≠ stored).** Ҳолати ҳосилшуда (`overdue`, `ItemStatus`) аз формула
  ҳисоб мешавад, на ҳамчун status-и мустақил захира — ниг. §8.2, §9.3.

**Легендаи ҷадвалҳо:** ✅ иҷозат · — манъ · ⛔ terminal · `⟵ event` = гузариш бо
event аз домени дигар (event-driven, на амали мустақим).

---

## 4. State-и terminal (ҷамъбаст)

| Entity | Terminal states | Реактиватсия? |
|---|---|---|
| Unit | `sold`, `cancelled` | `sold`→`available` танҳо бо `sale.reversed` (сторнои ADR-сатҳ); `cancelled` ниҳоӣ |
| Booking | `EXPIRED`, `CANCELLED`, `REJECTED`, `CONVERTED` | не — бронь-и **нав** сохта мешавад |
| Contract | `completed`, `cancelled`, `terminated` | `completed→terminated` истиснопазир (O-CTR-5) |
| Payment | `REVERSED` | не — reversal ledger-like |
| PaymentPlan | `COMPLETED`, `CANCELLED` | `COMPLETED` метавонад бо reversal бозгардад |
| ScheduleItem | (derived) `PAID`/`WAIVED`/`CANCELLED` | `PAID→…` танҳо бо contra-allocation |
| Task | `done`, `cancelled` | reopen (permission + reason) |
| DailyReport | `approved`, `void` | approved → revision-и нав (immutable) |
| WorkStatus | `done`, `cancelled` | `done→in_progress` reopen (rework) |
| ApprovalRequest | `AUTO_APPROVED`, `APPROVED`, `REJECTED`, `CANCELLED`, `EXPIRED`, `RETURNED*` | не — дархости нав |
| ImportJob | `COMPLETED`, `COMPLETED_WITH_ERRORS`, `FAILED`, `ROLLED_BACK`, `CANCELLED`, `EXPIRED` | не — job-и нав |

---

## 5. Unit — `unit_status`

Диаграмма → [../diagrams/unit-state.mmd](../diagrams/unit-state.mmd) *(планшуда)* ·
Домен → [properties](../03-domains/properties.md) §7 · Enum → [properties](../03-domains/properties.md) §6.6.2.

**Ҳолатҳо:** `draft` · `available` · `reserved` · `contracted` · `sold` · `blocked` · `cancelled`.

> **Муҳим (source-of-truth):** GLOSSARY калимаи «бронь/`booked`»-ро истифода мебарад,
> вале арзиши каноникии enum = **`reserved`** («Unit booking-и фаъол дорад»). Дар ҳама
> ҷо `reserved` истифода мешавад.

Аксарияти гузаришҳо **event-driven** аз домени `sales`/`finance` меоянд — Properties
худ статусро тавассути `UnitStatusService` (ягона нуқтаи навишт) тағйир медиҳад.

| # | Аз | Ба | Trigger | Guard | Actor | Event |
|---|---|---|---|---|---|---|
| U1 | `draft` | `available` | `publish_unit` | нарх + `unit_type` + `area_total` мавҷуд (BR-8/INV-U7) | Sales Mgr / Admin | `unit.published` |
| U2 | `available` | `reserved` | `⟵ booking.created` | INV-U1 (single active); `SELECT FOR UPDATE` | System (sales) | `unit.reserved` |
| U3 | `reserved` | `available` | `⟵ booking.cancelled` / `booking.expired` | — | System | `unit.released` |
| U4 | `reserved` | `contracted` | `⟵ contract.signed` | booking-и фаъол ба ҳамон Client | System | `unit.contracted` |
| U5 | `contracted` | `sold` | `⟵ sale.completed` (contract `completed`) | пардохт+handover (BR-CTR-11) | System | `unit.sold` |
| U6 | `contracted` | `available` | `⟵ contract.terminated` (расторжение/сторно) | approval | System / Admin | `unit.released` |
| U7 | `sold` | `available` | `⟵ sale.reversed` (сторно) | approval сатҳи ADR | Admin | `unit.sale_reversed` |
| U8 | `available` / `draft` | `blocked` | `block_unit` | `reason` ҳатмӣ | Admin | `unit.blocked` |
| U9 | `blocked` | `available` | `unblock_unit` | booking-и фаъол НЕ | Admin | `unit.unblocked` |
| U10 | `available` / `draft` / `blocked` | `cancelled` | `cancel_unit` | booking/contract/sale-и фаъол НЕ | Admin | `unit.cancelled` |
| U11 | `available` | `draft` | `unpublish_unit` | booking-и фаъол НЕ | Sales Mgr / Admin | `unit.unpublished` |

**Гузаришҳои МАНЪ (намуна):** `sold → cancelled` (аввал сторнои sale лозим);
`reserved → sold` (бояд аз `contracted` гузарад); `contracted → draft`; ҳама гузариш
аз `cancelled` (terminal); `reserved → blocked` (аввал бронь озод шавад).

**Guard-и калидӣ (INV-U1):** ба як Unit дар як лаҳза ҳадди аксар **як** booking-и
holding — гузариши U2 танҳо зери `SELECT FOR UPDATE`-и сатри Unit + partial unique index.

---

## 6. Booking — `BookingStatus`

Диаграмма → [../diagrams/booking-state.mmd](../diagrams/booking-state.mmd) *(планшуда)* ·
Домен → [bookings](../03-domains/bookings.md) §7.

**Ҳолатҳо:** `DRAFT` · `PENDING_APPROVAL` · `ACTIVE` · `EXPIRED` · `CANCELLED` · `REJECTED` · `CONVERTED`.

- **Holding statuses** = `{PENDING_APPROVAL, ACTIVE}` — маҳз инҳо Unit-ро hold мекунанд (INV-BOOK-1).
- **`DRAFT` holding НЕСТ** (D-BOOK): черновик Unit-ро band намекунад (phantom-hold-ро пешгирӣ).
- **Terminal** = `{EXPIRED, CANCELLED, REJECTED, CONVERTED}`.

| # | Аз | Ба | Trigger / action | Guard | Actor | Таъсир ба Unit | Event |
|---|---|---|---|---|---|---|---|
| B1 | (нав) | `DRAFT` | `booking.create` (черновик) | Unit `available`; scope | Sales Mgr | — (hold нест) | `booking.draft_created` |
| B2 | (нав)/`DRAFT` | `ACTIVE` | create/submit (discount ≤ ваколат, deposit OK) | INV-BOOK-1; `SELECT FOR UPDATE`; BR-BOOK-03/04/08 | Sales Mgr | `available→reserved` | `booking.created` |
| B3 | (нав)/`DRAFT` | `PENDING_APPROVAL` | submit бо discount > ваколат | INV-BOOK-1; `SELECT FOR UPDATE` | Sales Mgr | `available→reserved` | `booking.created` + `discount.approval_requested` |
| B4 | `PENDING_APPROVAL` | `ACTIVE` | `⟵ discount.approved` | approver ≠ requester; ҳудуди тахфиф | Approver/Admin | `reserved` (мемонад) | `booking.activated` |
| B5 | `PENDING_APPROVAL` | `REJECTED` | `⟵ discount.rejected` | `cancel_reason` ҳатмӣ | Approver/Admin | `reserved→available` | `booking.rejected` |
| B6 | `ACTIVE` | `ACTIVE` | `booking.extend` (self-loop) | BR-BOOK-06 (лимит extend); `row_version` | Sales Mgr/Head | `reserved` (мемонад) | `booking.extended` |
| B7 | `ACTIVE` | `EXPIRED` | expiry (Celery Beat scan) | `now ≥ expires_at`; ҳоло `ACTIVE` | System | `reserved→available` | `booking.expired` |
| B8 | `DRAFT`/`PENDING_APPROVAL`/`ACTIVE` | `CANCELLED` | `booking.cancel` / release | `cancel_reason`; permission | Sales Mgr/Head/Client | hold буд → `available` | `booking.cancelled` |
| B9 | `ACTIVE` | `CONVERTED` | `booking.convert` (Idempotency-Key) | ҳамон Client; `kyc_status=VERIFIED` (BR-BOOK-07); Contract сохта шуд | Sales Mgr | `reserved→contracted` | `booking.converted` |

**Гузаришҳои МАНЪ:** аз ҳама terminal → ҳеҷ (R-2); `EXPIRED → ACTIVE` (реактиватсия
манъ — бронь-и нав созед); `ACTIVE → PENDING_APPROVAL` (approval танҳо пеш аз фаъол);
`DRAFT → CONVERTED` (аввал `ACTIVE`).

**Expiry (§7.4 bookings):** manba = **Beat scan** (idempotent, барқароршаванда), на
per-booking ETA. Double-guard: `status='ACTIVE' AND expires_at ≤ now()` зери `FOR UPDATE`.

---

## 7. Contract — `ContractStatus`

Диаграмма → [../diagrams/contract-state.mmd](../diagrams/contract-state.mmd) *(планшуда)* ·
Домен → [contracts](../03-domains/contracts.md) §11.

**Ҳолатҳо:** `draft` · `pending_signature` · `signed` · `active` · `completed` · `cancelled` · `terminated`.

| status | Маъно | Unit.status-и мувофиқ |
|---|---|---|
| `draft` | сохта шуд, таҳриршаванда; бе number, бе snapshot | `reserved`/`available` |
| `pending_signature` | finalize шуд: number + snapshot + PDF; интизори имзо | `reserved`/`contracted` |
| `signed` | тарафҳо имзо карданд; snapshot lock | `contracted` |
| `active` | эътибор дорад, дар иҷро | `contracted` |
| `completed` | иҷрои пурра (пардохт + handover) → Sale | `sold` |
| `cancelled` | пеш аз имзо бекор | `available` |
| `terminated` | баъд аз имзо қатъ (бо reason) | `available`/`blocked` |

| From \ To | draft | pending_signature | signed | active | completed | cancelled | terminated |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| **draft** | — | ✅ finalize | — | — | — | ✅ | — |
| **pending_signature** | ✅¹ back-to-draft | — | ✅ sign | — | — | ✅ | — |
| **signed** | — | — | — | ✅ activate | — | — | ✅² |
| **active** | — | — | — | — | ✅³ | — | ✅² |
| **completed** ⛔ | — | — | — | — | — | — | ✅⁴ |
| **cancelled** ⛔ | — | — | — | — | — | — | — |
| **terminated** ⛔ | — | — | — | — | — | — | — |

- ¹ **back-to-draft** аз `pending_signature`: танҳо агар **ҳанӯз имзо нашуда**; number/snapshot
  боқӣ (number «намесӯзад»), PDF re-generate ҳангоми finalize-и дубора. Permission `contract.edit` + reason.
- ² **terminate**: расмӣ, `termination_reason_id` + акти қатъ; Payment → **reversal** (сторно,
  [payments](../03-domains/payments.md)); Unit озод. Event `contract.terminated`.
- ³ **complete**: танҳо агар BR-CTR-11 (пардохти пурра ва/ё handover-и имзошуда). Event
  `contract.completed` → `sale.completed` → Unit `sold`.
- ⁴ `completed → terminated`: **истиснопазир** (бекоркунии судӣ пас аз супоридан); permission-и
  махсус + Legal + reversal-и мураккаб → **O-CTR-5**.

**Guard-и калидӣ:** `finalize`/`sign` талаб мекунад `client.kyc_status=VERIFIED`,
PaymentPlan-и attach, template published (BR-CTR-08). Гузариш ба `signed` → Booking `CONVERTED`.

**Events:** `contract.finalized` · `contract.signed` · `contract.activated` ·
`contract.completed` · `contract.cancelled` · `contract.terminated`. `signed`/`terminated`
инчунин verify-token-ро set/invalidate мекунанд (QR verify, §10 contracts).

---

## 8. Payments — Plan, ScheduleItem, Payment

Диаграмма → [../diagrams/payment-state.mmd](../diagrams/payment-flow.mmd) *(планшуда)* ·
Домен → [payments](../03-domains/payments.md) §6 · ADR → [ADR-0005](../14-decisions/ADR-010-audit-log.md).

Молия **ledger-like**: Payment баъди `CONFIRMED` immutable; ислоҳ = **reversal (сторно)**,
на UPDATE/DELETE. Пул бо `Decimal`, currency-aware (ADR-0005).

### 8.1 `PaymentPlan.status` = `DRAFT | ACTIVE | COMPLETED | CANCELLED`

| Аз \ Ба | ACTIVE | COMPLETED | CANCELLED |
|---|:--:|:--:|:--:|
| **DRAFT** | ✅ activate (⟵ `contract.signed`) | — | ✅ (⟵ `contract.cancelled` пеш аз фаъол) |
| **ACTIVE** | — | ✅ (ҳама item non-WAIVED `PAID`) | ✅ (⟵ `contract.terminated`) |
| **COMPLETED** ⛔ | — | — | — (reversal метавонад бозгардонад, §12 contracts) |
| **CANCELLED** ⛔ | — | — | — |

- `DRAFT → ACTIVE`: пеш аз ин пардохт қабул намешавад (ба ғайр аз booking prepayment).
- `ACTIVE → COMPLETED`: **авто** вақте ҳама `ScheduleItem`-и non-WAIVED `PAID` шаванд →
  event `plan.completed` → метавонад `sale.completed`-ро триггер кунад.

### 8.2 `ScheduleItem.status` — **derived (ҳисобшаванда)**

Статус аз `allocated_amount`, `amount`, `due_date` **ҳисоб** мешавад (на дастӣ set — R-8):

| Status | Шарт |
|---|---|
| `SCHEDULED` | `allocated_amount = 0` ва `due_date ≥ today` |
| `PARTIALLY_PAID` | `0 < allocated_amount < amount` |
| `PAID` | `allocated_amount ≥ amount` |
| `OVERDUE` | `allocated_amount < amount` ва `due_date < today` (Celery Beat material мекунад) |
| `WAIVED` | дастӣ бахшида (`penalty.waive`/`payments.plan.manage`) — аз `due`/`overdue` хориҷ |
| `CANCELLED` | plan cancel ё item дар аз-нав-ҷадвалбандӣ хориҷ |

> `PAID → PARTIALLY_PAID/OVERDUE` **фақат** тавассути reversal (contra-allocation) —
> на таҳрири дастӣ. `paid`-и item ҳеҷ гоҳ дастӣ гузошта намешавад — танҳо аз Allocation-ҳо.

### 8.3 `Payment.status` = `DRAFT | CONFIRMED | REVERSED`

```
DRAFT ──confirm──▶ CONFIRMED ──reverse (Refund)──▶ REVERSED (terminal)
```

| # | Аз | Ба | Trigger | Guard | Actor | Эффект (як транзаксия) |
|---|---|---|---|---|---|---|
| P1 | (нав) | `DRAFT` | `payment.create` (интизори выписка) | scope; currency=cashbox | Cashier | — |
| P2 | `DRAFT`/(нав) | `CONFIRMED` | `payment.confirm` (Idempotency-Key) | маблағ>0; cashbox currency мувофиқ | Cashier/Finance | LedgerEntry(IN) + Receipt (gapless №) + Allocation(-ҳо) |
| P3 | `CONFIRMED` | `REVERSED` | `payment.reverse` / `refund` | ҳоло `CONFIRMED`; permission; reason | Finance/Admin | Refund + contra-LedgerEntry + contra-Allocation; item статус аз нав ҳисоб |

**Guard-и калидӣ:** рақами Receipt (gapless) танҳо ҳангоми `CONFIRMED` дода мешавад;
rollback → рақам дода намешавад. Refund-и Payment-и аллакай `REVERSED` → `payment_already_reversed`.
Дар MVP пардохти дастӣ одатан рост ба `CONFIRMED` меравад.

---

## 9. Task ва DailyReport

Диаграмма → [../diagrams/task-state.mmd](./status-transitions.md) *(планшуда)* ·
Домен → [tasks-daily-reports](../03-domains/tasks-daily-reports.md) §7–8.

### 9.1 `TaskStatus` = `new | assigned | in_progress | blocked | in_review | done | cancelled`

`overdue` = **derived** (ниг. §9.3), на status. Terminal = `{done, cancelled}`.

| From \ To | assigned | in_progress | blocked | in_review | done | cancelled |
|---|:--:|:--:|:--:|:--:|:--:|:--:|
| **new** | ✅ | ✅ | ✅ | — | —¹ | ✅ |
| **assigned** | ✅ reassign | ✅ | ✅ | — | —¹ | ✅ |
| **in_progress** | ✅ reassign | — | ✅ | ✅ | ✅² | ✅ |
| **blocked** | ✅ reassign | ✅ | — | ✅ | —¹ | ✅ |
| **in_review** | — | ✅ бозгашт | ✅ | — | ✅ | ✅ |
| **done** ⛔ | — | ✅³ reopen | — | — | — | — |
| **cancelled** ⛔ | ✅³ reopen | ✅³ reopen | — | — | — | — |

- ¹ ба `done` танҳо аз `in_progress`/`in_review` (кор бояд оғоз шуда бошад).
- ² `done` талаб мекунад ҳама checklist-и `is_required=true` иҷро (BR-OPS-05); вагарна
  `422 ops.task.checklist_incomplete`.
- ³ **reopen** = транзисияи алоҳида (`ops.task.reopen`), `reason` ҳатмӣ; `completed_at/by` тоза.

**Events:** `task.assigned` · `task.status_changed` · `task.completed` · `task.reopened`
· `task.cancelled`. Actor: assignee/creator/manager тибқи scope (own/branch/project).

### 9.2 `ReportStatus` (DailyReport) = `draft | submitted | approved | rejected | void`

| From \ To | submitted | approved | rejected | draft | void |
|---|:--:|:--:|:--:|:--:|:--:|
| **draft** | ✅ submit | — | — | — | ✅ |
| **submitted** | — | ✅ approve | ✅ reject/request_changes | — | ✅ |
| **rejected** | ✅ resubmit | — | — | ✅ edit | ✅ |
| **approved** ⛔ | — | — | — | —¹ | —² |
| **void** ⛔ | — | — | — | — | — |

- ¹ `approved` = **immutable (record of fact)**; ислоҳ = **revision**-и нав
  (`revises_report_id` + `revision_no+1`, аз `draft` дубора approve — D-OPS-3).
- Guard: `approved`/`rejected`-ро танҳо корбари `ops.report.approve` (approver ≠ author, SoD).
- Events: `daily_report.submitted` · `daily_report.approved` · `daily_report.rejected`.

### 9.3 `overdue` — derived (D-OPS-2)

`is_overdue = status NOT IN ('done','cancelled') AND due_at IS NOT NULL AND due_at < now()`.
Дар DB ҳамчун ستуни материализатсияшуда (Celery Beat sweep ~15 дақиқа + on-write) барои
index/badge нигоҳ дошта мешавад, вале **манбаи ҳақиқат = формула**. Ин ба хотири он аст,
ки «overdue» ба ҳар status-и фаъол мувозӣ буда метавонад (assigned-overdue, blocked-overdue).

---

## 10. ProjectStage / WorkPackage / Task-и сохтмон — `WorkStatus`

Диаграмма → [../diagrams/workstatus-state.mmd](./status-transitions.md) *(планшуда)* ·
Домен → [construction](../03-domains/construction.md) §7.

**Ҳолатҳо (як enum барои ҳар се сатҳи WBS):** `not_started` · `in_progress` · `on_hold`
· `blocked` · `done` · `cancelled`. Terminal = `{done, cancelled}`.

> **Муҳим:** дар WorkPackage/ProjectStage `progress` ва санаҳо аксаран **derived roll-up**
> аз фарзандон; `status` метавонад дастӣ (start/hold) ё derived (`blocked` аз Issue) бошад.
> Сохтмон **худкор ба Unit.status/фурӯш таъсир намекунад** (D-8).

| # | Аз | Ба | Trigger | Guard | Actor | Event |
|---|---|---|---|---|---|---|
| W1 | `not_started` | `in_progress` | `start` | dependency FS анҷом (BR-CONS-07) ё override | Foreman/Engineer | `work.started` |
| W2 | `in_progress` | `on_hold` | `hold` | `reason` ҳатмӣ | PM | `work.held` |
| W3 | `on_hold` | `in_progress` | `resume` | — | PM | `work.resumed` |
| W4 | `in_progress` | `blocked` | `⟵ issue.critical` (`blocks_work`) | — | System | `work.blocked` |
| W5 | `blocked` | `in_progress` | `⟵ issue.resolved/verified` | ягон blocking issue нест | System | `work.unblocked` |
| W6 | `in_progress` | `done` | `complete` | progress=100 + inspection passed (BR-CONS-06) | Engineer/PM | `work.completed` |
| W7 | `not_started`/`in_progress`/`on_hold`/`blocked` | `cancelled` | `cancel` | ягон фарзанди фаъол/actual нест; `reason` | PM/Admin | `work.cancelled` |
| W8 | `done` | `in_progress` | `reopen` (rework) | permission + `reason` | PM/Admin | `work.reopened` |

**Гузаришҳои МАНЪ:** `not_started → done` (бе оғоз); `done → cancelled`; ба `done`
агар inspection-и лозимӣ passed нест (BR-CONS-06); `cancelled → *` (terminal ба ғайр аз reopen нест).

---

## 11. ApprovalRequest ва ApprovalStep

Диаграмма → [../diagrams/approval-state.mmd](./status-transitions.md) *(планшуда)* ·
Домен → [approvals](../03-domains/approvals.md) §7 · Permissions matrix → [permissions-matrix](../02-product/permissions-matrix.md).

### 11.1 `ApprovalRequest.status` = `PENDING | AUTO_APPROVED | APPROVED | REJECTED | RETURNED | CANCELLED | EXPIRED`

| Аз \ Ба | AUTO_APPROVED | APPROVED | REJECTED | RETURNED | CANCELLED | EXPIRED |
|---|:--:|:--:|:--:|:--:|:--:|:--:|
| **PENDING** | ✅ submit (зери floor) | ✅ ҳама step approve | ✅ як step reject | ✅ request_changes | ✅ requester cancel | ✅ timeout, escalate тамом |
| **RETURNED** | — | — | — | — | ✅ cancel | ✅ |
| **AUTO_APPROVED/APPROVED/REJECTED/CANCELLED/EXPIRED** ⛔ | — | — | — | — | — | — |

- `PENDING → AUTO_APPROVED`: `amount < threshold_floor`, step лозим не (BR-APR-04) — бе step, бо audit.
- `PENDING → REJECTED`: **як** step reject → fail-fast, тамоми request рад (BR-APR-05).
- `PENDING → RETURNED`: approver `REQUEST_CHANGES`; requester `resubmit` → **дархости нав**
  (кӯҳна `RETURNED` мемонад — immutable, BR-APR-11).
- **Guard SoD (INV-APR-5):** `requested_by` ∉ approver-и ягон step; approver ≠ requester.
- **Guard single-active (INV-APR-1):** subject ↔ ҳадди аксар як `PENDING` барои ҳамон `request_type`.

### 11.2 `ApprovalStep.status` = `PENDING | ACTIVE | APPROVED | REJECTED | SKIPPED | ESCALATED | EXPIRED`

```
PENDING ─(step-и қаблӣ approve / step-и аввал)─▶ ACTIVE
ACTIVE  ─(APPROVE)──▶ APPROVED  ─▶ step-и оянда ACTIVE ё request APPROVED
ACTIVE  ─(REJECT)───▶ REJECTED  ─▶ request REJECTED (fail-fast)
ACTIVE  ─(timeout, escalation ҳаст)─▶ ESCALATED ─▶ approver-и нав, ACTIVE монад
ACTIVE  ─(timeout, escalation нест)─▶ EXPIRED   ─▶ request EXPIRED
PENDING ─(band тағйир/skip — auto)─▶ SKIPPED
```

- **Sequential (INV-APR-4):** танҳо **як** step дар `ACTIVE` дар як вақт; step N+1 фақат
  баъди `APPROVED`-и step N.
- **Эффект (event-based):** `approval.approved`/`approval.rejected` → **домени пайдоиш**
  (sales/finance/properties) эффекти воқеиро иҷро мекунад (масалан booking `PENDING_APPROVAL→ACTIVE`).

---

## 12. ImportJob ва ImportRow

Диаграмма → [../diagrams/import-state.mmd](./status-transitions.md) *(планшуда)* ·
Домен → [imports-exports](../03-domains/imports-exports.md) §7 · Workflow → [excel-import](../03-domains/imports-exports.md).

### 12.1 `ImportStatus`

`UPLOADED | PARSING | PARSED | VALIDATING | VALIDATED | CONFIRMED | IMPORTING | COMPLETED |
COMPLETED_WITH_ERRORS | FAILED | ROLLED_BACK | CANCELLED | EXPIRED`.

Pipeline: `upload → parse → map → validate (dry-run) → preview → confirm → import → report → rollback`.

| # | Аз | Ба | Trigger | Guard | Actor |
|---|---|---|---|---|---|
| I1 | (нав) | `UPLOADED` | `imports.create` (upload) | type/size/format OK; permission composite (`imports.run` AND `<target>.import`) | Operator |
| I2 | `UPLOADED` | `PARSING`→`PARSED` | Celery parse | header ёфт шуд | System |
| I3 | `UPLOADED`/`PARSED` | `FAILED` | parse error | файли вайрон/формати нодуруст | System |
| I4 | `PARSED`/`VALIDATED` | (ҳамон) | `imports.map` set/update mapping | ҳама майдони required map шуд | Operator |
| I5 | `PARSED`/`VALIDATED` | `VALIDATING`→`VALIDATED` | Celery validate (dry-run) | mapping мавҷуд | System |
| I6 | `VALIDATED` | `CONFIRMED` | `imports.confirm` (Idempotency-Key) | ≥1 сатри `VALID`; dedup_policy set | Operator |
| I7 | `CONFIRMED` | `IMPORTING` | Celery import оғоз | — | System |
| I8 | `IMPORTING` | `COMPLETED` | ҳама `VALID` импорт, 0 failed | — | System |
| I9 | `IMPORTING` | `COMPLETED_WITH_ERRORS` | қисме импорт, баъзе `FAILED` | — | System |
| I10 | `IMPORTING` | `FAILED` | нокомии ҷиддӣ (target service down) | сатрҳои коркардшуда provenance доранд | System |
| I11 | `COMPLETED`/`COMPLETED_WITH_ERRORS` | `ROLLED_BACK` | `imports.rollback` | дар тирезаи rollback; сатрҳо бехатар | Admin |
| I12 | `UPLOADED`/`PARSED`/`VALIDATED` | `CANCELLED` | `imports.cancel` | ҳанӯз confirm нашуд | Operator |
| I13 | `UPLOADED`/`PARSED`/`VALIDATED` | `EXPIRED` | Celery Beat cleanup | `now ≥ expires_at`, confirm нашуд | System |

**Гузаришҳои МАНЪ:** аз terminal → validate/confirm; `CONFIRMED`/`IMPORTING → CANCELLED`
(навишт оғоз шуд — истифода бар `ROLLED_BACK`); `ROLLED_BACK → import` (job-и нав созед).

### 12.2 `RowStatus` = `PENDING | VALID | INVALID | DUPLICATE | SKIPPED | IMPORTED | UPDATED | FAILED`

Per-row (partial success): validate сатрро `VALID`/`INVALID`/`DUPLICATE` мекунад; confirm+import
онро `IMPORTED`/`UPDATED`/`SKIPPED`/`FAILED` мегардонад. Хатои як сатр тамоми job-ро рад
намекунад (партиал). Ҳар сатр `provenance` (кадом entity сохта шуд) нигоҳ медорад → rollback дақиқ.

---

## 13. Cross-machine эффектҳо (event choreography)

Гузаришҳо аксаран **занҷиравӣ**-анд — як гузариш дар домен, event мебарорад, ки дар домени
дигар гузариш меорад. Ҷадвали хулоса (манбаи пурра → [event-architecture](../04-architecture/event-architecture.md)):

| Event (манбаъ) | Гузариши натиҷа (ҳадаф) |
|---|---|
| `booking.created` (B2/B3) | Unit `available→reserved` (U2) |
| `booking.expired`/`booking.cancelled` (B7/B8) | Unit `reserved→available` (U3) |
| `discount.approved` (Approval §11) | Booking `PENDING_APPROVAL→ACTIVE` (B4) |
| `discount.rejected` | Booking `PENDING_APPROVAL→REJECTED` (B5) → Unit U3 |
| `booking.converted` (B9) | Contract created (`draft`); Unit `reserved→contracted` (U4) |
| `contract.signed` (§7) | Booking `→CONVERTED`; Unit `→contracted` (U4); PaymentPlan `DRAFT→ACTIVE` (8.1) |
| `contract.completed` | Sale created; Unit `contracted→sold` (U5); Plan `ACTIVE→COMPLETED` |
| `contract.terminated` | Unit `→available` (U6); Payment reversal (P3); Plan `→CANCELLED` |
| `plan.completed` (8.1) | триггери `sale.completed` (агар handover ҳам) |
| `issue.critical` (blocks_work) | WorkStatus `in_progress→blocked` (W4) |

> **Failure & saga:** гузаришҳои бисёрдоменӣ (convert, terminate) 2-фазагӣ бо
> **compensation** амалӣ мешаванд (масалан terminate: Contract→terminating, Payment reversal
> тасдиқ, баъд `terminated`). Ниг. [contracts](../03-domains/contracts.md) §Failure, R-6.

---

## 14. Testing (санҷиш)

Барои ҳар state machine test-ҳои зерин ҳатмист (ниг. [11-quality](../11-quality/)):

- **Transition matrix test** — ҳар катаки ✅ (иҷозат) ва як намуна аз ҳар — (манъ → `422`).
- **Guard test** — ҳар guard алоҳида: масалан B2 бе `SELECT FOR UPDATE` → race → INV-BOOK-1 вайрон нашавад.
- **Terminal test** — ягон гузариш аз terminal (ба ғайр аз reopen/reversal-и нишондодашуда) → рад.
- **Concurrency test** — ду request-и параллел ба ҳамон Unit/Booking → якум ✅, дуюм `409`/`unit_already_booked`.
- **Event test** — ҳар гузариш event-и дурустро **баъд аз commit** мебарорад (outbox), на пеш.
- **Audit test** — ҳар гузариш сатри `StatusHistory` + `audit_log` дорад; destructive → `reason` ҳатмӣ.
- **Idempotency test** — такрори `confirm`/`convert`/`import` бо ҳамон калид → ҳамон натиҷа, бе гузариши дубора.

## 15. Open questions

Ба [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) синхрон:

- **O-CTR-5** — `completed → terminated` (бекоркунии судӣ пас аз handover): permission,
  reversal ва эффекти Sale чӣ гуна?
- **O-BOOK-2** — deposit ҳангоми cancel: `REFUNDED` ё `FORFEITED` — сиёсати пешфарз?
- **OQ-OPS-2** — Task-и recurring: RRULE-и пурра лозим ё RRULE-lite кофист?
- **O-IE-2** — `CLIENT` import target дар MVP фаъол шавад?
- **Open (diagrams)** — файлҳои `../diagrams/*-state.mmd` ҳанӯз сохта нашудаанд
  (планшуда); ин ҷадвалҳо то он замон манбаи ҳақиқатанд.

## 16. Acceptance

- [ ] Ҳар 8 state machine enum, ҷадвали гузариш, guard, event ва terminal-ро дорад.
- [ ] Ҳар гузариш ба amali/event-и домени соҳиб мувофиқ аст (нусхаи ягона, бе divergence).
- [ ] Гузаришҳои cross-machine (§13) ба [event-architecture](../04-architecture/event-architecture.md) мувофиқ.
- [ ] Ҳама destructive transition `reason` + audit + `StatusHistory` талаб мекунад.
- [ ] Каждый домен (03-domains/*) ба ҳамин ҳуҷҷат истинод мекунад, на нусхаи худ.
