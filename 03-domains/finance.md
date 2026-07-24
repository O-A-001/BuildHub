# Domain: Finance — Management finance (Budget · Expense · CostCenter · Cashflow)

> Домени **Finance** дар BuildHub масъули **молияи идоракунӣ (управленческий учёт /
> management finance)** аст: **Budget (бюджет)**, **Expense (харочот/расход) + approval**,
> **CostCenter (маркази харочот)**, муқоисаи **план/факт (budget vs actual)**,
> **қарзи таъминкунанда (supplier debt / кредиторская задолженность)** ва
> **намуди ҷараёни пул (Cashflow view / ДДС)**.
>
> Ин домен **бухгалтерияи пурра НЕСТ (НЕ full accounting)** — ниг. §2 (Scope) барои он ки чӣ
> **берун** аст. Истилоҳи ягона → [`../GLOSSARY.md`](../GLOSSARY.md); принсипи пул (money) →
> [`../DECISIONS.md`](../DECISIONS.md) + [`../14-decisions/ADR-010-money-ledger-audit.md`](../14-decisions/ADR-010-audit-log.md).
>
> **Финанси идоракунӣ ≠ Payments (пардохтҳои муштарӣ).** Пардохтҳои воридотии Client
> (PaymentPlan, PaymentScheduleItem, Payment, Receipt, Refund, Cashbox, Ledger) домени
> ҷудогонаи **Payments** аст: [`./payments.md`](./payments.md). Ин домен онҳоро **read-only**
> ҳамчун манбаи **inflow-и cashflow** истеъмол мекунад (ниг. §10, §12).

---

## 0. Phasing (Марҳилаи роҳнақша) — муҳим

BuildHub аз рӯи роҳнақша: **Core (Phase 1 / MVP) → Operations → Intelligence → Ecosystem**.

- **Payments (client inflow)** — қисми **MVP** аст (Payment schedules, Payments, Receipts дар
  рӯйхати MVP ҳастанд) → [`./payments.md`](./payments.md).
- **Management finance-и ин ҳуҷҷат (Budget/Expense/CostCenter/supplier debt/cashflow)** —
  ба фазаи **Operations (Phase 2)** тааллуқ дорад ва дар MVP амалӣ **намешавад**
  (**Assumption A-FIN-0**). Ин ҳуҷҷат архитектураро **пешакӣ** тарҳрезӣ мекунад, то интерфейси
  тоза бо Payments (MVP) аз ҳозир мушаххас бошад.

> **Чаро ҳозир менависем:** cashflow ва supplier debt ба маълумоти Payments/Procurement
> вобастаанд; интерфейсро дар вақти тарҳи MVP қуфл кардан drift-и баъдиро кам мекунад.

---

## 1. Purpose (Ҳадаф)

Домени Finance ба ҳар **Company (ширкат)** имкон медиҳад:

1. **Планкашӣ (Budget):** барои Project / CostCenter / Company бюджети даромад ва харочот
   дар давраи вақт таъин кунад.
2. **Харочот (Expense) + approval:** харочоти воқеиро бо **workflow-и тасдиқ** (threshold-based,
   бо separation-of-duties) сабт, тасдиқ ва ба факт (actual) гузаронад.
3. **CostCenter:** харочот/даромадро аз рӯи **ченак (dimension)** — project, бино, шӯъба,
   overhead — гурӯҳбандӣ кунад.
4. **Budget vs Actual (план/факт):** фарқи планшуда ва воқеиро (variance) нишон диҳад, огоҳии
   аз ҳад гузаштани бюджет диҳад.
5. **Supplier debt (кредиторская задолженность):** ӯҳдадории пардохтнашуда ба таъминкунанда/
   пудратчӣ (Supplier/Contractor)-ро пайгирӣ кунад (бо aging — синни қарз).
6. **Cashflow view (ДДС):** ҷамъи **inflow** (пардохти муштарӣ) ва **outflow** (харочот,
   пардохти таъминкунанда, refund)-ро дар вақт нишон диҳад — ҳам **actual** ҳам **projected**.

Домен **соҳиби** Budget, CostCenter, Expense, SupplierInvoice ва cashflow read-model аст.
Домен **соҳиби Payment/Receipt-и муштарӣ нест** — онҳо дар [`./payments.md`](./payments.md).

---

## 2. Scope (Доира)

### 2.1 Дар доира (In scope — Operations phase)

- Entity: `CostCenter`, `Budget`, `BudgetLine`, `BudgetRevision`, `Expense`,
  `ExpenseApproval`, `SupplierInvoice`, `SupplierPaymentAllocation`, `CashflowEntry`
  (read-model).
- Budget lifecycle (draft → active → closed) + versioned revisions (append-only).
- Expense approval workflow (threshold-based, multi-step, SoD).
- Budget vs Actual (variance) — план/факт бо committed/remaining.
- Supplier debt (AP) + aging (0–30 / 31–60 / 61–90 / 90+).
- Cashflow read-model: actual (аз events) + projected (аз schedule/бюджет).
- Multi-currency reporting (TJS default, USD) бо fx snapshot.

### 2.2 Берун аз доира — **НЕ full accounting** (ҷудо нигоҳ дор)

Ин домен **бухгалтерияи расмиро иваз намекунад.** Берун:

- **Double-entry general ledger / plan of accounts (план счетов, дебет/кредит)** — НЕ.
- **VAT/НДС, андоз, декларатсия, tax filing** — НЕ (future/интеграция).
- **P&L / Balance Sheet / Cash Flow Statement аз рӯи GAAP/IFRS** — НЕ (мо managerial
  view медиҳем, на отчётҳои расмии молиявӣ).
- **Fixed assets / амортизатсия (основные средства, депрециатсия)** — НЕ.
- **Payroll accounting (ҳисоби музди меҳнат)** — НЕ (танҳо ҳамчун expense category-и
  ҷамъӣ метавонад ворид шавад).
- **Bank reconciliation / bank feed** — НЕ (MVP-и operations).
- **Client Payment/Receipt/Refund-и худ** — домени [`./payments.md`](./payments.md), ин ҷо
  **фақат истеъмол (read)**.
- **Procurement-и пурра (Supplier master, PurchaseOrder, RFQ, GoodsReceipt)** — домени
  ҷудогона (асосан `[Later]` дар [`../GLOSSARY.md`](../GLOSSARY.md)); ин ҷо танҳо
  **SupplierInvoice (payable)** ва точки интеграция.
- **AI/predictive cashflow forecast** — future ([`../13-future/`](../13-future/)).

> **Decision D-FIN-1 — Managerial (controlling) finance, НЕ full accounting.**
> **Rationale:** ширкати сохтмонӣ бухгалтерияи расмиро одатан дар 1С/дигар система нигоҳ
> медорад; BuildHub бояд **қарор қабул кардан** (план/факт, cashflow, қарз)-ро сабук кунад,
> на дубликати бухгалтерӣ шавад.
> **Trade-off:** мо ба «сарчашмаи ягонаи ҳақиқати бухгалтерӣ» табдил намеёбем; export/
> reconciliation ба системаи берунӣ лозим мешавад.
> **Risk:** корбар интизори P&L/андоз дошта бошад → номутобиқатии интизорот. Mitigation:
> дар UI ва ҳуҷҷат сарҳадро равшан гузоштан; export барои бухгалтерия (Open Question OQ-FIN-1).
> **Alternative (рад шуд):** double-entry ledger-и пурра — арзиши баланд, tax/локализатсия,
> берун аз ваъдаи Phase 1–2.

---

## 3. Actors (Акторҳо)

Нақшҳои пурра → [`../02-product/user-roles.md`](../02-product/user-roles.md).
Матритсаи иҷозат → [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).

| Actor | Scope | Кор бо Finance |
|---|---|---|
| **Finance Manager** (`finance`) | company | Budget, Expense post/pay, supplier invoice, cashflow, тасдиқ дар ҳудуди threshold. |
| **Company Owner / Admin** | company | Тасдиқи бюджет, approval-и харочоти калон (болои threshold), танзими CostCenter/route. |
| **Project Manager** | project | Бюджети project-и худ, expense-и project (submit/тасдиқи сатҳи миёна). |
| **Procurement Officer** | company/branch | SupplierInvoice (payable) месозад; expense-и харид submit мекунад. (Procurement-и пурра — `[Later]`.) |
| **Contractor** (external) | own/project | `expense.create` бо тасдиқ (масалан акти иҷрошуда) — маҳдуд, future-lite. |
| **Requester (ҳар корманд)** | own | Expense submit мекунад (petty cash / reimbursement) → ба route меравад. |
| **System / Celery** | company | Cashflow rollup, budget-threshold sweep, invoice-overdue sweep, reconciliation. `actor=system`. |
| **Super Admin (platform)** | cross-tenant (оператсионӣ) | Ба маълумоти молиявии tenant дастрасӣ **надорад** (танҳо support-и explicit) — ниг. [`../08-security/threat-model.md`](../08-security/threat-model.md). |

> **Separation of duties (SoD):** касе ки харочотро **submit** мекунад, онро **худаш тасдиқ
> намекунад** (`requested_by ≠ approved_by`). Ин мутобиқи принсипи SoD-и умумӣ
> ([`../02-product/user-roles.md`](../02-product/user-roles.md)) ва монанди discount-approval.

> **Multi-tenancy:** ҳар сатр `company_id` дорад; cross-tenant query = **CRITICAL** манъи қатъӣ
> ([`../DECISIONS.md`](../DECISIONS.md) — tenant isolation). Ҳама query аз tenant-scoped manager.

---

## 4. Definitions (Таърифҳо)

Танҳо контексти домен; таърифи каноникӣ → [`../GLOSSARY.md`](../GLOSSARY.md).

- **CostCenter (маркази харочот)** — ченаки гурӯҳбандии харочот/даромад: project, бино,
  шӯъба (department), overhead. Иерархӣ (parent → child).
- **Budget (бюджет)** — нақшаи маблағгузории даромад/харочот барои як scope (Company/Project/
  CostCenter) дар як давра. **Versioned** (revision дорад).
- **BudgetLine (сатри бюджет)** — як хонаи планшуда: CostCenter × category × давра →
  `planned_amount`.
- **Expense (харочот / расход)** — сабти харочоти воқеӣ бо workflow-и approval. Пас аз
  **post** ба «actual» ҳисоб мешавад.
- **Actual (факт)** — маблағи воқеан харҷшуда/ӯҳдадоршуда (posted expense + supplier
  invoice), баръакси planned.
- **Committed (ӯҳдадоршуда)** — approved вале ҳанӯз post-нашуда (резерв дар бюджет).
- **Variance (фарқ, отклонение)** — `actual − planned` (ё `%`). Манфӣ = сарфа, мусбат = аз
  ҳад.
- **SupplierInvoice (счёт от поставщика)** — ӯҳдадории пардохт ба Supplier/Contractor;
  асоси **supplier debt**.
- **Supplier debt (кредиторская задолженность / accounts payable, AP)** — ҷамъи invoice-ҳои
  пардохтнашуда (outstanding).
- **Cashflow (ДДС, движение денежных средств)** — ҳаракати пул: **inflow** (пардохти муштарӣ)
  − **outflow** (харочот/пардохти таъминкунанда/refund).
- **Actual vs Projected cashflow** — actual = event-ҳои воқеӣ; projected = аз
  PaymentScheduleItem (inflow) ва Budget/SupplierInvoice due (outflow).
- **Reporting currency (валюти ҳисобот)** — валюти ягона (default TJS) барои ҷамъбасти
  cashflow/бюджети multi-currency; конверсия бо `fx_rate`-и snapshot.

---

## 5. Business rules (Қоидаҳои корӣ)

> Reference: [`../02-product/business-rules.md`](../02-product/business-rules.md);
> инвариантҳо → [`../05-data/invariants.md`](../05-data/invariants.md);
> money → [`../DECISIONS.md`](../DECISIONS.md).

**BR-FIN-01.** Ҳар сатр `company_id NOT NULL`. `company_id`-и фарзанд === падар (Budget →
BudgetLine → Expense…). Cross-tenant = **CRITICAL** манъ.

**BR-FIN-02.** Пул **ҳамеша `Decimal`, currency-aware, НЕ float** (default `TJS`, `USD`
supported). Ҳисоб/ҷамъ дар ҳамон currency; конверсия танҳо дар reporting layer бо `fx_rate`.

**BR-FIN-03.** **Posted Expense ва SupplierInvoice immutable-анд (ledger-like).** Ислоҳ =
**reversal (сторно)** — сатри баръакс, НЕ таҳрири хомӯш (мутобиқи
[ADR-010](../14-decisions/ADR-010-audit-log.md)).

**BR-FIN-04.** **Approval SoD:** `expense.requested_by ≠ expense.approved_by`. Худтасдиқкунӣ
манъ (`finance.expense.self_approve_forbidden`).

**BR-FIN-05.** Expense танҳо агар **approved** шуда бошад, **post** мешавад; танҳо агар
**posted** бошад, **pay** мешавад. Гузариши берун аз тартиб → `422`.

**BR-FIN-06.** **Threshold-based approval:** маблағ ≤ `T1` → як approver; `T1<amount≤T2` →
+сатҳи болотар; `>T2` → +Owner/Admin. Ҳадҳо (`T1/T2`) ва route **Company-configurable**
(**Assumption A-FIN-1**: default `T1=5 000 TJS`, `T2=50 000 TJS`).

**BR-FIN-07.** **Budget versioned:** тағйири BudgetLine-и бюджети `active` танҳо тавассути
**revision** (нусхаи нав + `BudgetRevision` append-only бо `reason`). Silent edit манъ.

**BR-FIN-08.** Expense/SupplierInvoice-и ба CostCenter-и `is_active=false` вобаста — манъ
(`finance.cost_center_inactive`).

**BR-FIN-09.** Actual барои budget-vs-actual = ҷамъи **posted** expense + **open/paid**
supplier invoice-и ба ҳамон `cost_center × category × period` мувофиқ. `draft/submitted`-и
approval-нашуда ба actual **дохил намешавад** (метавонад committed нишон дода шавад).

**BR-FIN-10.** **Supplier debt = Σ SupplierInvoice(status ∈ open, partially_paid).outstanding.**
`outstanding = amount − paid_amount ≥ 0`. `paid_amount` танҳо аз allocation-и пардохти
таъминкунанда меафзояд.

**BR-FIN-11.** Cashflow **inflow** аз домени Payments (event `payment.received`) меояд;
Finance онро **насозад ва тағйир надиҳад** — танҳо read-model менависад (idempotent бо
`payment_id`).

**BR-FIN-12.** Reversal (сторно)-и expense/invoice ҳатман `reason` ва (агар пардохт шуда
буд) сатри баръакси cashflow месозад; asl нест намешавад (audit trail).

**BR-FIN-13.** Ҳар mutation optimistic lock (`row_version`) талаб мекунад; номувофиқ →
`409 finance.version_conflict`.

---

## 6. Data model (Модели маълумот)

> Каталоги пурра → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md). Ин ҷо
> танҳо майдонҳои калидӣ + enum (developer-usable). Ҳама PK = `UUID`. Ҳама ҷадвал
> `company_id UUID FK→Company NOT NULL` + `created_at/updated_at/created_by` доранд
> (дар зер такрор намешавад). Money = `Decimal`, currency = `char(3)`.

### 6.1 `CostCenter` (маркази харочот)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `code` | varchar(50) | **unique per company** |
| `name` | varchar(150) | localized (TJ/RU) |
| `type` | enum `CostCenterType` | ниг. §6.9 |
| `parent_id` | FK CostCenter null | иерархия (rollup) |
| `project_id` | FK Project null | агар type=project (link ба [`./properties.md`](./properties.md)) |
| `is_active` | bool | soft-disable (BR-FIN-08) |

**Индекс:** `(company_id, code) UNIQUE`, `(company_id, project_id)`, `(company_id, parent_id)`.

### 6.2 `Budget`

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `name` | varchar(200) | |
| `scope_type` | enum `BudgetScope` | company / project / cost_center |
| `scope_ref_id` | UUID null | project_id ё cost_center_id вобаста ба scope |
| `period_type` | enum `PeriodType` | monthly / quarterly / annual / project_lifetime |
| `period_start` | date | |
| `period_end` | date | `> period_start` |
| `currency` | char(3) | валюти бюджет |
| `status` | enum `BudgetStatus` | draft / active / closed / archived (§7.2) |
| `version` | int | версияи ҷорӣ (revision) |
| `total_planned` | Decimal(18,2) | derived = Σ BudgetLine |
| `approved_by` | FK User null | кӣ active кард |
| `approved_at` | timestamptz null | |
| `row_version` | int | optimistic lock |

**Индекс:** `(company_id, scope_type, scope_ref_id, status)`,
`(company_id, period_start, period_end)`.

### 6.3 `BudgetLine`

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | |
| `budget_id` | FK Budget | |
| `cost_center_id` | FK CostCenter | |
| `category` | enum `ExpenseCategory` | §6.9 |
| `period_bucket` | date | оғози bucket (масалан 1-уми моҳ) — барои план бо тақсими вақт |
| `planned_amount` | Decimal(18,2) | ≥ 0 |
| `note` | varchar(300) null | |
| `row_version` | int | |

**Уникалӣ:** `(budget_id, cost_center_id, category, period_bucket)` — як хона як бор.

### 6.4 `BudgetRevision` (append-only)

`budget_id, from_version, to_version, changed_lines (jsonb: [{line_id, old, new}]),
reason (NOT NULL), actor, created_at`. **UPDATE/DELETE манъ** (BR-FIN-07).

### 6.5 `Expense` (харочот)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `number` | varchar(40) | пайдарпайи ба Company хос (per-company sequence) |
| `project_id` | FK Project null | link ба [`./properties.md`](./properties.md) |
| `cost_center_id` | FK CostCenter | ҳатмӣ (BR-FIN-08) |
| `budget_line_id` | FK BudgetLine null | барои план/факт mapping (ихтиёрӣ) |
| `category` | enum `ExpenseCategory` | §6.9 |
| `counterparty_type` | enum `Counterparty` | supplier / contractor / employee / other |
| `supplier_id` | FK Supplier null | procurement (`[Later]`); ё counterparty free-text |
| `counterparty_name` | varchar(200) null | агар supplier_id набошад |
| `description` | varchar(500) | |
| `amount` | Decimal(16,2) | > 0 (reversal-ро бо `is_reversal` фарқ кун) |
| `currency` | char(3) | |
| `expense_date` | date | санаи харочот (на санаи сабт) |
| `status` | enum `ExpenseStatus` | §7.1 |
| `supplier_invoice_id` | FK SupplierInvoice null | агар аз invoice сарчашма гирад |
| `document_id` | FK File null | чек/акт/счёт (private bucket, signed URL) |
| `payment_id` | FK Payment null | вақти pay — ба outflow дар [`./payments.md`](./payments.md) |
| `rejected_reason` | varchar(300) null | |
| `is_reversal` | bool | true = сатри сторно |
| `reverses_expense_id` | FK Expense null | asl-и сторношуда |
| `reversed_by_expense_id` | FK Expense null | сторнои ин сатр |
| `requested_by` | FK User | (BR-FIN-04) |
| `approved_by` | FK User null | ≠ requested_by |
| `posted_at` | timestamptz null | вақти ба actual гузаштан |
| `row_version` | int | |

**Индекс:** `(company_id, cost_center_id, status)`,
`(company_id, budget_line_id) WHERE status IN ('posted','paid')`,
`(company_id, expense_date)`, `(company_id, status)`.

### 6.6 `ExpenseApproval` (қадами тасдиқ, append-only барои қарор)

| Field | Type | Notes |
|---|---|---|
| `expense_id` | FK Expense | |
| `step_order` | smallint | тартиби қадам (1,2,3…) |
| `required_role` | varchar(50) | масалан `finance`, `project_manager`, `owner` |
| `threshold_min` | Decimal null | ҳудуди фаъолшавии қадам |
| `decision` | enum `ApprovalDecision` | pending / approved / rejected |
| `decided_by` | FK User null | |
| `decided_at` | timestamptz null | |
| `comment` | varchar(300) null | |

> Route (пайдарпаии қадамҳо) аз `ApprovalRoute`-и Company-configurable сохта мешавад
> (мушобеҳи discount-approval; ниг. [`./properties.md`](./properties.md) SoD ва
> [`../02-product/business-rules.md`](../02-product/business-rules.md)).

### 6.7 `SupplierInvoice` (payable — асоси supplier debt)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `supplier_id` | FK Supplier null | procurement (`[Later]`) ё counterparty |
| `counterparty_name` | varchar(200) null | агар supplier_id набошад |
| `project_id` | FK Project null | |
| `cost_center_id` | FK CostCenter | |
| `invoice_number` | varchar(80) | рақами счёт-и таъминкунанда |
| `po_id` | FK PurchaseOrder null | future (procurement) |
| `goods_receipt_id` | FK GoodsReceipt null | future (auto-accrual) |
| `amount` | Decimal(16,2) | > 0 |
| `currency` | char(3) | |
| `paid_amount` | Decimal(16,2) | ≥ 0, ≤ amount (BR-FIN-10) |
| `issue_date` | date | |
| `due_date` | date | барои aging/overdue |
| `status` | enum `InvoiceStatus` | open / partially_paid / paid / disputed / void (§7.3) |
| `document_id` | FK File null | скани счёт |
| `row_version` | int | |

**Derived:** `outstanding = amount − paid_amount`.
**Индекс:** `(company_id, status)`,
`(company_id, due_date) WHERE status IN ('open','partially_paid')` (aging/overdue sweep),
`(company_id, supplier_id)`.

### 6.8 `SupplierPaymentAllocation` (append-only)

Робита «пардохти таъминкунанда → як/якчанд SupplierInvoice» (мушобеҳи client Allocation дар
[`./payments.md`](./payments.md)).

`supplier_invoice_id, payment_id (outflow, аз Payments/Cashbox), amount, allocated_by,
created_at`. Append-only; ислоҳ = reversal.

### 6.9 Enum-ҳо

```
CostCenterType:   project | building | department | overhead | marketing | other
BudgetScope:      company | project | cost_center
PeriodType:       monthly | quarterly | annual | project_lifetime
BudgetStatus:     draft | active | closed | archived
ExpenseStatus:    draft | submitted | approved | rejected | posted | paid | reversed | void
ExpenseCategory:  materials | subcontract | labor | equipment_rental | permits_fees
                  | design | marketing | admin_overhead | financing | transport | other
Counterparty:     supplier | contractor | employee | other
ApprovalDecision: pending | approved | rejected
InvoiceStatus:    open | partially_paid | paid | disputed | void
CashflowKind:     client_payment | client_refund | supplier_payment | direct_expense | adjustment
CashflowDirection: in | out
```

> Enum расман дар [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) нигоҳ дошта
> мешавад; ин ҷо намуна.

### 6.10 `CashflowEntry` (read-model / projection)

> **Denormalized projection** (ниг. Decision D-FIN-4). Finance онро аз event-ҳо месозад; ин
> манбаи query-и cashflow ва графики ДДС аст.

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `entry_date` | date | санаи ҳаракат (actual) ё due (projected) |
| `direction` | enum `CashflowDirection` | in / out |
| `kind` | enum `CashflowKind` | client_payment / supplier_payment / direct_expense / … |
| `amount` | Decimal(16,2) | дар валюти асл |
| `currency` | char(3) | |
| `amount_reporting` | Decimal(18,2) | конвертшуда ба reporting currency |
| `fx_rate` | Decimal(18,8) | snapshot (BR-FIN-02; OQ-FIN-2) |
| `is_actual` | bool | true=actual, false=projected/planned |
| `cost_center_id` | FK CostCenter null | |
| `project_id` | FK Project null | |
| `category` | enum `ExpenseCategory` null | барои outflow |
| `source_type` | varchar(40) | `payment` / `expense` / `supplier_payment` / `refund` |
| `source_id` | UUID | ID-и asl (idempotency key барои projection) |

**Индекс:** `(company_id, entry_date, direction)`,
`(company_id, project_id, entry_date)`,
`(company_id, source_type, source_id) UNIQUE` (idempotent upsert — BR-FIN-11).

---

## 7. Workflow (Ҷараёнҳо ва state tables)

### 7.1 `Expense` state machine

| # | From | To | Trigger | Guard | Actor |
|---|---|---|---|---|---|
| X1 | `draft` | `submitted` | `:submit` | amount>0, cost_center фаъол | Requester |
| X2 | `draft` | `void` | `:discard` | — | Requester/Admin |
| X3 | `submitted` | `approved` | `:approve` | route step тамом; `approver≠requester` (BR-FIN-04) | Approver |
| X4 | `submitted` | `rejected` | `:reject` | `reason` ҳатмӣ | Approver |
| X5 | `submitted` | `draft` | `:recall` | танҳо requester, пеш аз approve | Requester |
| X6 | `approved` | `posted` | `:post` | ба actual/бюджет ҳисоб (BR-FIN-05, BR-FIN-09) | Finance |
| X7 | `rejected` | `draft` | `:reopen` | бо permission | Requester |
| X8 | `posted` | `paid` | `:pay` | outflow Payment (Cashbox) сохта шуд | Finance |
| X9 | `posted` | `reversed` | `:reverse` | `reason`; сатри сторно месозад (BR-FIN-12) | Finance |
| X10 | `paid` | `reversed` | `:reverse` | `reason` + refund/contra outflow | Finance |

**Terminal:** `void`, `reversed`. **Манъшуда (намуна):** `draft→posted` (бе approve),
`approved→paid` (бе post), `paid→approved`. Ҳама transition-и номавҷуд → `422
finance.expense.transition_forbidden`.

```
draft ──submit──► submitted ──approve──► approved ──post──► posted ──pay──► paid
  │                   │  ▲                                     │             │
  │                 reject recall                          reverse        reverse
  ▼                   ▼  │                                     ▼             ▼
 void              rejected ──reopen──► draft              reversed ◄────────┘
```

### 7.2 `Budget` lifecycle

| From | To | Trigger | Guard |
|---|---|---|---|
| `draft` | `active` | `:activate` | ≥1 BudgetLine; `approved_by` set | 
| `active` | `active` | `:revise` | нусхаи нав + `BudgetRevision(reason)` (BR-FIN-07) |
| `active` | `closed` | `:close` | давра тамом ё дастӣ |
| `closed` | `archived` | `:archive` | — |

> `draft` таҳриршаванда; `active` танҳо тавассути revision; `closed/archived` read-only.

### 7.3 `SupplierInvoice` lifecycle

| From | To | Trigger | Guard |
|---|---|---|---|
| `open` | `partially_paid` | allocation (paid_amount < amount) | outflow payment allocated |
| `open`/`partially_paid` | `paid` | allocation (paid_amount == amount) | — |
| `open`/`partially_paid` | `disputed` | `:dispute` | `reason` |
| `disputed` | `open` | `:resolve` | — |
| `open`/`disputed` | `void` | `:void` | paid_amount==0; `reason` |

> Ҳангоми `paid`/`partially_paid` шудан → supplier debt мутаносибан кам мешавад (BR-FIN-10).

---

## 8. Budget vs Actual (план/факт — variance)

### 8.1 Ченакҳо (барои ҳар BudgetLine ё rollup аз рӯи CostCenter/category/period)

| Metric | Формула |
|---|---|
| Planned | `Σ BudgetLine.planned_amount` |
| Committed | `Σ Expense(status=approved).amount` (резерв, ҳанӯз post-нашуда) |
| Actual | `Σ Expense(status∈posted,paid).amount + Σ SupplierInvoice(status∈open,paid).amount`¹ |
| Remaining | `Planned − Committed − Actual` |
| Variance | `Actual − Planned` |
| Variance % | `(Actual − Planned) / NULLIF(Planned,0) × 100` |
| Utilization % | `(Committed + Actual) / NULLIF(Planned,0) × 100` |

¹ **Diqqat (double-count-ро пешгирӣ кун):** агар Expense аз SupplierInvoice сарчашма гирад
(`supplier_invoice_id` set), фақат **якеаш** ба actual ҳисоб мешавад — invoice сатҳи
ӯҳдадорӣ, expense сатҳи харочоти дохилӣ. **Assumption A-FIN-2:** actual = invoice-based агар
`supplier_invoice_id` мавҷуд, вагарна expense-based. (Open Question OQ-FIN-3 — модели дақиқ.)

### 8.2 Threshold alert

Celery Beat (рӯзона) budget-vs-actual-ро месанҷад; агар `Utilization% ≥ alert_threshold`
(default 90%, Company-configurable) → event `finance.budget.threshold_breached` +
notification ([`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)).
**Idempotent:** ҳар threshold-level як бор огоҳӣ (флаг дар budget-line ё cache).

---

## 9. Supplier debt (кредиторская задолженность / AP)

### 9.1 Ҳисоб

`supplier_debt(as_of) = Σ SupplierInvoice(status ∈ open, partially_paid).outstanding`
дар санаи `as_of`. Гурӯҳбандӣ аз рӯи `supplier_id`/`counterparty`, `project`, `cost_center`.

### 9.2 Aging (синни қарз)

| Bucket | Шарт (нисбат ба `due_date`) |
|---|---|
| Current | `due_date ≥ as_of` (ҳанӯз нарасида) |
| 1–30 | `1 ≤ as_of − due_date ≤ 30` |
| 31–60 | `31…60` |
| 61–90 | `61…90` |
| 90+ | `> 90` (муҳим — риски ҳуқуқӣ/нуфуз) |

- **Overdue sweep (Celery Beat):** invoice-ҳои `due_date < now` ва пардохтнашуда → event
  `finance.supplier_invoice.overdue` + notification (partial index §6.7 → арзон).
- **MVP-lite (бе procurement):** SupplierInvoice дастӣ ворид мешавад (payable manual).
  **Full path (future):** аз `procurement.goods_receipt.posted` авто-accrual (Open Question
  OQ-FIN-4; procurement асосан `[Later]` — [`../GLOSSARY.md`](../GLOSSARY.md)).

---

## 10. Cashflow view (ДДС)

### 10.1 Манбаъҳо (inflow / outflow)

| Direction | Kind | Манбаъ | Actual/Projected |
|---|---|---|---|
| in | `client_payment` | event `payment.received` ([`./payments.md`](./payments.md)) | actual |
| in | (projected) | `PaymentScheduleItem.due_date/amount` (pending) | projected |
| out | `supplier_payment` | outflow Payment allocated ба SupplierInvoice | actual |
| out | `direct_expense` | Expense `:pay` (status=paid) | actual |
| out | `client_refund` | event `payment.refunded` | actual |
| out | (projected) | SupplierInvoice due / BudgetLine plan | projected |

### 10.2 Read-model & сенарияҳо

- **Actual cashflow:** ҷамъи `CashflowEntry(is_actual=true)` дар давра, group by
  day/week/month, direction.
- **Projected cashflow:** planned inflow (schedule) + planned outflow (invoice due / budget)
  → «пешбинии ликвидӣ».
- **Combined (running balance):** `opening_balance + Σ in − Σ out` то ҳар нуқта — барои
  ошкор кардани **cash gap (камбуди пул)**.
- **Multi-currency:** ҳар entry `amount_reporting` бо `fx_rate`-и snapshot; ҷамъ дар reporting
  currency (TJS default).

> **Decision D-FIN-4 — Cashflow = denormalized read-model, Finance client Payment-ро НЕ соҳиб.**
> **Rationale:** inflow дар домени Payments (MVP) зиндагӣ мекунад; cashflow бояд якҷоя
> inflow+outflow-ро зуд нишон диҳад бе JOIN-и вазнин байни доменҳо.
> **Trade-off:** зарурати нигоҳдории projection ва sync тавассути event.
> **Risk:** projection stale/drift агар event гум шавад → mitigations: (a) idempotent upsert
> бо `(source_type, source_id)`, (b) reconciliation job (Celery Beat) ки projection-ро бо
> манбаъ муқоиса ва ислоҳ мекунад.
> **Alternative (рад шуд):** on-the-fly aggregate бо cross-domain JOIN — вайронкунандаи
> dependency rule (direct ORM reach-in манъ, [`../DECISIONS.md`](../DECISIONS.md)) ва суст.

---

## 11. Permissions (Салоҳиятҳо)

> Формат `domain.action` (RBAC + scope). Пурра →
> [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).

| Permission code | Тавсиф | Scope |
|---|---|---|
| `finance.budget.view` | дидани бюджет/план-факт | company / project |
| `finance.budget.manage` | сохтан/revise/close бюджет | company / project |
| `finance.budget.approve` | activate (тасдиқи бюджет) | company |
| `finance.costcenter.manage` | CostCenter CRUD | company |
| `finance.expense.view` | дидани харочот | company / project / own |
| `finance.expense.create` | submit харочот | own / project |
| `finance.expense.approve` | тасдиқи харочот (route) | branch / company (threshold) |
| `finance.expense.post` | ба actual гузарондан | company |
| `finance.expense.pay` | пардохт (outflow) | company |
| `finance.expense.reverse` | сторно | company |
| `finance.invoice.manage` | SupplierInvoice CRUD/dispute/void | company |
| `finance.invoice.pay` | пардохти таъминкунанда (allocation) | company |
| `finance.cashflow.view` | ДДС/cashflow | company / project |
| `finance.report.view` | ҳисоботҳои молиявӣ | company |

**SoD enforcement:** `finance.expense.create` ва `finance.expense.approve` метавонанд ба
нақшҳои гуногун таъин шаванд; ҳатто агар як корбар ҳарду дошта бошад, business-rule
`requested_by ≠ approved_by`-ро иҷро мекунад (BR-FIN-04). `set_base`-мисоли pricing —
ниг. [`./properties.md`](./properties.md) (SoD pattern).

---

## 12. Events (Ҳодисаҳо)

> Bus + envelope → [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md).
> WS payload → [`../06-api/websocket-events.md`](../06-api/websocket-events.md).
> Cross-domain **танҳо** тавассути event/service (direct ORM reach-in манъ).

**Produced:**

| Event | Ваќте | Consumers (намуна) |
|---|---|---|
| `finance.budget.activated` | бюджет active шуд | dashboard, план-факт |
| `finance.budget.revised` | revision | audit, notif |
| `finance.budget.threshold_breached` | utilization ≥ alert | notif, dashboard |
| `finance.expense.submitted` | ба approval рафт | notif ба approver |
| `finance.expense.approved` / `.rejected` | қарор | notif ба requester |
| `finance.expense.posted` | ба actual | budget-vs-actual, cashflow(projected→) |
| `finance.expense.paid` | outflow | cashflow(actual), supplier debt |
| `finance.expense.reversed` | сторно | budget-vs-actual, cashflow contra, audit |
| `finance.supplier_invoice.created` | payable нав | supplier debt, cashflow(projected out) |
| `finance.supplier_invoice.paid` | allocation пурра | supplier debt ↓, cashflow(actual out) |
| `finance.supplier_invoice.overdue` | due гузашт | notif, aging |

**Consumed:**

| Event | Аз домен | Амал |
|---|---|---|
| `payment.received` | [`./payments.md`](./payments.md) | CashflowEntry(in, client_payment) upsert |
| `payment.refunded` | payments | CashflowEntry(out, client_refund) |
| `contract.signed` | [`./sales.md`](./crm.md) | (ихтиёрӣ) planned inflow аз PaymentPlan |
| `procurement.goods_receipt.posted` | procurement (future) | auto SupplierInvoice/accrual (OQ-FIN-4) |

Envelope (намуна):

```json
{
  "event": "finance.expense.paid",
  "version": 1,
  "company_id": "…",
  "occurred_at": "2026-07-25T10:00:00Z",
  "request_id": "…",
  "actor": {"type": "user", "id": "…"},
  "data": {
    "expense_id": "…", "amount": "12500.00", "currency": "TJS",
    "cost_center_id": "…", "payment_id": "…", "project_id": "…"
  }
}
```

> **Атомият:** тағйири status + сохтани CashflowEntry/allocation дар **як DB транзаксия**;
> event баъд аз commit тавассути **transactional outbox** (то «paid бе cashflow entry» рух
> надиҳад). Consumer-ҳо **idempotent** бо `event_id`/`source_id`.

---

## 13. API considerations

> Endpoint-ҳои дақиқ → [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md).
> REST, `/api/v1/`, unified error envelope, drf-spectacular OpenAPI.

| Method | Path | Мақсад |
|---|---|---|
| `GET/POST` | `/api/v1/finance/cost-centers` | CostCenter |
| `GET/POST` | `/api/v1/finance/budgets` | Budget (list/create) |
| `GET` | `/api/v1/finance/budgets/{id}` | тафсилот + lines |
| `POST` | `/api/v1/finance/budgets/{id}:activate` | draft→active (idempotent) |
| `POST` | `/api/v1/finance/budgets/{id}:revise` | revision (body: changes, `reason`) |
| `GET` | `/api/v1/finance/budgets/{id}/vs-actual?group_by=cost_center,category&period=` | план/факт |
| `GET/POST` | `/api/v1/finance/expenses` | list/create (idempotent create) |
| `PATCH` | `/api/v1/finance/expenses/{id}` | таҳрир (`If-Match: row_version`) |
| `POST` | `/api/v1/finance/expenses/{id}:submit` `:approve` `:reject` `:post` `:pay` `:reverse` | transition |
| `GET/POST` | `/api/v1/finance/supplier-invoices` | payable |
| `POST` | `/api/v1/finance/supplier-invoices/{id}:pay` | allocation (idempotent) |
| `GET` | `/api/v1/finance/supplier-debt?as_of=&group_by=supplier,project&aging=true` | AP + aging |
| `GET` | `/api/v1/finance/cashflow?from=&to=&granularity=month&currency=TJS&scenario=actual|projected|combined` | ДДС |

- **Idempotency-Key** барои `:approve`, `:post`, `:pay`, `:reverse`, `budgets:activate`,
  `expenses POST`, `supplier-invoices:pay` (unsafe repeatable) — [`../DECISIONS.md`](../DECISIONS.md).
- **Optimistic locking** (`row_version` / `If-Match`) барои `PATCH` ва transition → конфликт
  `409 finance.version_conflict`.
- **Pagination:** cursor барои expenses/invoices/cashflow-и калон.
- **Filtering:** `cost_center`, `project`, `status`, `category`, `date range` — индекс-дастгирӣ.
- Хатогиҳо → [`../06-api/errors.md`](../06-api/errors.md).

---

## 14. Validation

| Майдон / қоида | Санҷиш | Хато (envelope) |
|---|---|---|
| `amount` | `> 0` (Decimal) | `finance.amount_invalid` (422) |
| `currency` | ∈ {TJS, USD} | `finance.currency_unsupported` (422) |
| Expense currency | === CostCenter/Budget currency ё конверсия explicit | `finance.currency_mismatch` (422) |
| `expense.approve` | `approver ≠ requester` (BR-FIN-04) | `finance.self_approve_forbidden` (403) |
| Expense transition | ∈ §7.1 | `finance.expense.transition_forbidden` (422) |
| `reject`/`reverse`/`revise` | `reason` мавҷуд | `finance.reason_required` (422) |
| CostCenter | `is_active=true` (BR-FIN-08) | `finance.cost_center_inactive` (422) |
| BudgetLine | `(budget,cc,category,bucket)` уникал | `finance.budget_line_duplicate` (409) |
| `period_end` | `> period_start` | `finance.period_invalid` (422) |
| SupplierInvoice `paid_amount` | `0 ≤ paid_amount ≤ amount` | `finance.overpay_forbidden` (422) |
| `PATCH`/transition | `row_version` мувофиқ | `finance.version_conflict` (409) |
| tenant | `company_id` падар===фарзанд | `finance.tenant_mismatch` (403) |

Формати ягона → [`../06-api/errors.md`](../06-api/errors.md).

---

## 15. Edge cases

| # | Ҳолат | Рафтори интизорӣ |
|---|---|---|
| E1 | Expense-и submit-шуда approver=requester | Рад: `finance.self_approve_forbidden` |
| E2 | Post expense-и approved бе budget line | Иҷозат — ба actual бе mapping (unbudgeted), дар vs-actual «out of budget» flag |
| E3 | Pay expense-и ҳанӯз post-нашуда | Рад: transition_forbidden (BR-FIN-05) |
| E4 | Reverse expense-и paid | Contra outflow + refund; asl боқӣ (immutable), audit |
| E5 | Overpay supplier invoice (`paid > amount`) | Рад: `finance.overpay_forbidden` |
| E6 | Revise budget-и `closed` | Рад — танҳо `active` revise мешавад |
| E7 | Currency mismatch (USD expense дар TJS budget) | Конверсия explicit бо fx, ё `currency_mismatch` (OQ-FIN-2) |
| E8 | Client payment event пеш аз сохтани cost center/budget | Cashflow entry сохта мешавад (cost_center=null-и inflow иҷозат) |
| E9 | Double `payment.received` (at-least-once) | Idempotent upsert бо `source_id` → як entry |
| E10 | SupplierInvoice due дар рӯзи истироҳат | overdue танҳо пас аз due; business-day танзими (Assumption A-FIN-3) |
| E11 | CostCenter-и дорои expense нест кардан | Манъ delete → танҳо `is_active=false` (soft) |
| E12 | Budget revision конкурентӣ (ду revise) | optimistic lock `row_version` → дуюм `409` |

---

## 16. Failure scenarios

| # | Нокомӣ | Таъсир | Mitigation |
|---|---|---|---|
| F1 | Event `payment.received` гум шуд (broker down) | inflow дар cashflow нест | reconciliation job projection-ро аз Payments месозад; alert |
| F2 | Event double-delivery | dupe cashflow entry / debt-и нодуруст | idempotent upsert `(source_type,source_id)` UNIQUE (§6.10) |
| F3 | Expense `:pay` нимкора (paid, вале outflow не) | ноҳамоҳангии cashflow | як DB транзаксия + outbox; тести invariant |
| F4 | fx_rate манбаъ дастнорас | конверсия нодуруст | snapshot-и охирин + flag «stale rate»; alert (OQ-FIN-2) |
| F5 | Budget-threshold sweep (Celery) афтод | огоҳии дер | idempotent catch-up дар restart; monitoring |
| F6 | Reversal бе atomicity (сторно нимкора) | actual/debt нодуруст | як транзаксия; тести «reverse ⇒ contra мавҷуд» |
| F7 | Cross-tenant filter фаромӯш шуд | **CRITICAL data leak** | tenant-scoped manager + CI gate тест (§20) |
| F8 | Procurement (future) event schema тағйир ёфт | accrual вайрон | versioned event + graceful skip; procurement `[Later]` |

---

## 17. Security

> Threat model → [`../08-security/threat-model.md`](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL):** ҳар query аз tenant-scoped manager; ҳеҷ endpoint
  `company_id`-ро аз client қабул намекунад (аз JWT/membership). CI gate тест cross-tenant →
  `404`.
- **Sensitivity:** маълумоти молиявӣ (бюджет, харочот, қарз, cashflow) = **highly sensitive**;
  дастрасӣ танҳо ба нақшҳои molиявӣ/раҳбарӣ (§11). Export → permission + rate-limit + audit
  (watermark — OQ-FIN-5).
- **SoD & approval:** `requested_by ≠ approved_by`; threshold routing (BR-FIN-06) то як нафар
  харочоти калонро танҳо тасдиқ накунад (fraud mitigation).
- **Authorization пеш аз амал:** `approve/post/pay/reverse` ҳама permission-check пеш аз
  side-effect ва пеш аз signing-и document URL.
- **Immutability:** posted expense/invoice immutable (BR-FIN-03); DB-level guard + service
  guard; ислоҳ танҳо reversal.
- **FX manipulation:** `fx_rate` аз манбаи назоратшаванда (на дастии озод); тағйир →
  audit + reason (OQ-FIN-2).
- **File (чек/акт/счёт):** private bucket, signed URL, authorization **пеш аз** signing —
  ниг. [`../04-architecture/files.md`](../04-architecture/file-storage.md).

---

## 18. Audit

> Формати `audit_log` → [`../DECISIONS.md`](../DECISIONS.md), [`../08-security/`](../08-security/).

Амалҳои ҳатман audit-шаванда (append-only): budget create/activate/revise/close, expense
create/submit/approve/reject/post/pay/reverse, supplier invoice create/pay/dispute/void,
cost center create/deactivate, cashflow reconciliation, export.

Ҳар сабт: `actor, company, branch, role, action, entity_type, entity_id, old, new, reason,
request_id, ip, user_agent, ts, source`. `reason` барои `reject/reverse/revise/dispute/void`
**ҳатмист**. `BudgetRevision` (§6.4) = view-и махсуси дев барои таҳаввули бюджет, паралели audit.

---

## 19. Performance

- **Индексҳо:** §6 (budget-vs-actual: `(cc, status)` partial `posted/paid`; aging:
  `(due_date) WHERE open/partially_paid`; cashflow: `(entry_date, direction)`).
- **Budget vs Actual:** aggregation вазнин барои датаи калон → **nightly rollup/materialized
  view** + incremental дар event, на on-the-fly ҳар кушодан.
- **Cashflow:** projection (CashflowEntry) — query арзон; графики ДДС аз rollup.
- **Aging:** partial index → scan-и хурд; snapshot рӯзона барои `as_of`-и таърихӣ.
- **Bulk expense import** (агар лозим) дар як транзаксия, батчӣ; `Idempotency-Key`.
- **Assumption A-FIN-4:** масштаб ~10³–10⁵ expense/invoice ба Company дар сол; агар зиёд шавад,
  партизиясозии cashflow бо давра (Open Question OQ-FIN-6).

---

## 20. Testing

- **Unit:** amount/currency validation, threshold routing (T1/T2), variance формула,
  aging bucketing, outstanding ≥ 0.
- **State machine:** ҳар transition-и §7.1/7.2/7.3 сабз; манъшуда → `422`.
- **Invariant/property:**
  - «posted/paid ⇒ immutable» (UPDATE рад),
  - «approver ≠ requester»,
  - «reverse ⇒ contra entry мавҷуд»,
  - «supplier debt = Σ outstanding», «paid_amount ≤ amount»,
  - «cashflow entry idempotent бо source_id».
- **Concurrency:** ду budget revise / ду expense approve → optimistic lock `409`.
- **Tenant isolation (CRITICAL):** корбари Company A ба Finance-и Company B → `404`. CI gate.
- **Idempotency:** дубораи `payment.received` / `:pay` / `:approve` → як натиҷа.
- **Reconciliation:** drift-и сунъӣ (event гумшуда) → job ислоҳ + audit(source=reconciliation).
- **Double-count guard:** expense аз supplier_invoice → actual як бор ҳисоб (A-FIN-2).

---

## 21. Risks & Decisions summary

| ID | Қарор / Хатар | Rationale | Trade-off | Risk / Mitigation | Alternative (рад) |
|---|---|---|---|---|---|
| **D-FIN-1** | Managerial finance, НЕ full accounting | қарордиҳӣ, на бухгалтерия | export/reconcile лозим | интизороти нодуруст → сарҳади равшан | double-entry ledger (гарон) |
| **D-FIN-2** | Posted expense/invoice immutable, reversal | audit/дурустӣ (ADR-010) | ҳаҷми бештар | mitigations: reversal + snapshot | таҳрири мустақим |
| **D-FIN-3** | Budget versioned + append-only revision | таҳаввули план шаффоф | мураккабии revise | mitigations: BudgetRevision + optimistic lock | silent edit |
| **D-FIN-4** | Cashflow = read-model, Payment-ро НЕ соҳиб | performance + dependency rule | нигоҳдории projection | drift → idempotent upsert + reconciliation | cross-domain JOIN (манъ/суст) |
| **D-FIN-5** | CostCenter = ченаки чандир (иерархӣ) | гурӯҳбандии озод | мураккабии rollup | mitigations: parent index | танҳо project-tag (сахт) |
| **D-FIN-6** | Threshold multi-step approval + SoD | fraud mitigation | сустии равон (қадамҳо) | mitigations: configurable route | як approver (заиф) |
| **R-FIN-1** | Cross-tenant leak | — | — | **CRITICAL** → CI gate тест | — |
| **R-FIN-2** | Double-count actual (invoice+expense) | — | — | A-FIN-2 rule + тест | — |
| **R-FIN-3** | fx конверсияи нодуруст | — | — | snapshot + stale-flag (OQ-FIN-2) | — |

Қарорҳои платформа → [`../DECISIONS.md`](../DECISIONS.md), ADR →
[`../14-decisions/`](../14-decisions/).

---

## 22. Assumptions (Фарзияҳо)

> Сарчашмаи ягона → [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md). Ин ҷо ба Finance хос.

- **A-FIN-0:** Management finance (ин домен) = фазаи **Operations (Phase 2)**, на MVP; интерфейс
  ба Payments (MVP) read-only.
- **A-FIN-1:** Approval threshold-и default `T1=5 000 TJS`, `T2=50 000 TJS`; Company-configurable.
- **A-FIN-2:** Double-count-ро пешгирӣ: actual = invoice-based агар `supplier_invoice_id`
  мавҷуд, вагарна expense-based.
- **A-FIN-3:** Overdue аз рӯи business-day; timezone/tақвим Company-configurable
  (default `Asia/Dushanbe`).
- **A-FIN-4:** Масштаби воқеӣ ~10³–10⁵ expense/invoice ба Company дар сол.

---

## 23. Open questions

> Сарчашмаи ягона → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

- **OQ-FIN-1:** Export барои бухгалтерияи берунӣ (1С ва ғ.) — формат/интеграция?
- **OQ-FIN-2:** Манбаи `fx_rate` (қурб) — дастӣ, NBT (Миллӣ), ё provider? snapshot vs live?
- **OQ-FIN-3:** Модели дақиқи actual — expense ва SupplierInvoice чӣ гуна ба «факт»-и ягона
  оварда шаванд (accrual vs cash basis)?
- **OQ-FIN-4:** Auto-accrual аз procurement (`goods_receipt.posted`) — кай (procurement
  `[Later]`)?
- **OQ-FIN-5:** Export/watermark/rate-limit сиёсати маълумоти молиявӣ.
- **OQ-FIN-6:** Партизиясозии cashflow/expense барои датаи хеле калон.
- **OQ-FIN-7:** Оё бюджети даромад (revenue plan) аз sales/PaymentPlan авто пур карда шавад?

---

## 24. Acceptance criteria (Меъёрҳои қабул)

- [ ] CostCenter (иерархӣ) CRUD + soft-disable; unique `code` per company.
- [ ] Budget draft→active→closed; revision append-only бо `reason` (BR-FIN-07).
- [ ] Expense workflow (§7.1) татбиқ; SoD `requester≠approver` (BR-FIN-04); threshold routing.
- [ ] Posted/paid expense **immutable**; ислоҳ танҳо reversal бо contra (BR-FIN-03, тест сабз).
- [ ] Budget vs Actual: planned/committed/actual/remaining/variance дуруст; double-count нест
      (A-FIN-2).
- [ ] Supplier debt = Σ outstanding + aging (0–30…90+); overdue sweep event.
- [ ] Cashflow read-model: actual (аз events) + projected; combined running balance;
      multi-currency бо fx snapshot.
- [ ] Cashflow inflow аз `payment.received` **idempotent** (дубора → як entry); Finance
      Payment-ро насозад.
- [ ] Ҳама mutation `audit_log` + `reason` дар reject/reverse/revise.
- [ ] **Cross-tenant дастрасӣ имконнопазир** (CI gate тест сабз).

---

### Ҳуҷҷатҳои алоқаманд

- Истилоҳот → [`../GLOSSARY.md`](../GLOSSARY.md)
- Payments (client inflow) → [`./payments.md`](./payments.md) · Sales/Contract → [`./sales.md`](./crm.md) ·
  Properties → [`./properties.md`](./properties.md) · Clients → [`./clients.md`](./clients.md) · CRM → [`./crm.md`](./crm.md)
- Roles → [`../02-product/user-roles.md`](../02-product/user-roles.md) ·
  Permissions → [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md) ·
  Business rules → [`../02-product/business-rules.md`](../02-product/business-rules.md) ·
  Notifications → [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md) ·
  Reports → [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md)
- Entities → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) ·
  Status transitions → [`../05-data/status-transitions.md`](../05-data/status-transitions.md) ·
  Invariants → [`../05-data/invariants.md`](../05-data/invariants.md)
- API → [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) ·
  Errors → [`../06-api/errors.md`](../06-api/errors.md) ·
  WS events → [`../06-api/websocket-events.md`](../06-api/websocket-events.md)
- Events arch → [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) ·
  Files → [`../04-architecture/files.md`](../04-architecture/file-storage.md) ·
  Security → [`../08-security/threat-model.md`](../08-security/threat-model.md)
- Decisions → [`../DECISIONS.md`](../DECISIONS.md) · ADR-010 (money/ledger) →
  [`../14-decisions/ADR-010-money-ledger-audit.md`](../14-decisions/ADR-010-audit-log.md) ·
  Assumptions → [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md) · Open questions → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
