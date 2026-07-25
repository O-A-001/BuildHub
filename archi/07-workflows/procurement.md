# Workflow — Procurement / Procure-to-Pay (таъминот: аз дархост то пардохт)

> **Навъи ҳуҷҷат:** Workflow (сенарияи амалиётӣ, end-to-end). Ин ҳуҷҷат **чӣ гуна** занҷири харид кор мекунадро қадам-ба-қадам тасвир мекунад — аз trigger (эҳтиёҷи майдон) то terminal state (PO закрыта, пардохт анҷом) — бо таваҷҷӯҳи махсус ба **separation-of-duties (SoD)**, **partial/variance delivery**, **3-way match**, **idempotency ва concurrency**.
>
> Манбаи ҳақиқати домен (data model, enums, business rules, error codes) → [../03-domains/procurement.md](../03-domains/procurement.md). Ин ҷо такрор **намешавад** — линк мешавад. Ин ҷо фақат **раванд (flow)** ва қоидаҳои махсуси workflow.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок: (снабжение), (заявка), (приёмка), (сторно).

> ⚠️ **PHASE — Operations (Phase 2), НЕ MVP (Phase 1 Core).** Ниг. [../03-domains/procurement.md](../03-domains/procurement.md) §0 ва Open Question **O-PROC-1**. Занҷири минималии `PO → GRN` метавонад барвақттар омада бошад; **RFQ, quote comparison, supplier invoice, 3-way match** = Operations.

**Диаграммаи ҷараён (flow):** → [./diagrams/procurement-flow.mmd](../diagrams/procurement-flow.mmd) (mermaid `flowchart`; инъикоси §4 Steps ва §5 States). Single source-и transition = §5; диаграмма view аст.

Ҳуҷҷатҳои алоқаманд:
- Домени Procurement (source of truth — data model, BR, enums, API) → [../03-domains/procurement.md](../03-domains/procurement.md)
- Inventory (Materials, Warehouse balance, `StockMovement`) → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) · Suppliers → [../03-domains/suppliers.md](../03-domains/suppliers.md) · Approvals → [../03-domains/approvals.md](../03-domains/approvals.md) · Finance/AP → [../03-domains/finance.md](../03-domains/finance.md) · Properties (destination) → [../03-domains/properties.md](../03-domains/properties.md)
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) (бахши 7) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Rollҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · Idempotency → [../06-api/idempotency.md](../06-api/idempotency.md) · Concurrency → [../06-api/concurrency.md](../06-api/concurrency.md)
- Event architecture (outbox) → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Background jobs → [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)
- Workflow-и ҳамсоя: [./discount-approval.md](./discount-approval.md) (ҳамон threshold/approval pattern) · [./payment-processing.md](./payment-processing.md) (customer AR — муқоиса бо supplier AP)

---

## 1. Actors

Роль-код → [../02-product/user-roles.md](../02-product/user-roles.md); домен actors → [../03-domains/procurement.md](../03-domains/procurement.md) §3.

| Actor (роль код) | Дар ин workflow | Қадамҳо (§4) |
|---|---|---|
| `foreman` / `project_manager` | оғозгари эҳтиёҷ — PR месозад/ирсол мекунад | 4.A |
| Approver (`company_admin` / роҳбари молия) | PR/PO-ро тасдиқ/рад мекунад (**SoD: ≠ requester/creator**) | 4.B, 4.F |
| `procurement` (снабженец) | RFQ, quote entry, compare/award, PO, invoice match | 4.C–4.E, 4.F, 4.I |
| `warehouse` (кладовщик) | GRN — қабули воқеии мол, accepted/rejected | 4.G, 4.H |
| `accountant` (Finance) | invoice approve, supplier payment, reversal | 4.I, 4.J |
| `supplier` (external) | quote медиҳад, мол мерасонад, invoice мефиристад — **Ops-lite: сабти дохилӣ**, portal = Future | 4.C, 4.G, 4.I |
| System (Celery/Beat + event bus) | budget check, variance calc, RFQ due reminders, PO status rollup, performance rollup, outbox dispatch | 4.B, 4.H, §6, §11 |

**Принсипи асосӣ — separation-of-duties:** касе ки **дархост** мекунад ≠ касе ки **тасдиқ** мекунад ≠ касе ки **қабул** мекунад ≠ касе ки **пардохт** мекунад. Ин занҷир collusion/fraud-ро душвор мекунад (§10, §12).

---

## 2. Trigger

| # | Trigger | Оғозгар | Нуқтаи вуруд |
|---|---|---|---|
| T-1 | Эҳтиёҷи масолеҳ дар майдон (stock reorder-point ё дархости дастӣ) | `foreman`/`PM` | `POST …/purchase-requests` → PR `DRAFT` (4.A) |
| T-2 | PR ирсол шуд ба тасдиқ | requester | event `procurement.request.submitted` → Approver inbox (4.B) |
| T-3 | PR тасдиқ шуд, харид > threshold-и competitive | `procurement` | RFQ (4.C) |
| T-4 | PR тасдиқ шуд, харид ≤ threshold (single-source) | `procurement` | PO мустақим (4.F), RFQ скип |
| T-5 | `quote_due_date` наздик/гузашт | Celery Beat | reminder ба Supplier-и javob надода / auto-close RFQ |
| T-6 | Мол расид ба анбор (delivery note) | `warehouse` | GRN (4.G) |
| T-7 | Invoice-и Supplier расид | `procurement`/`accountant` | 3-way match (4.I) |
| T-8 | Invoice APPROVED, муҳлати пардохт | `accountant` | payment (4.J) |

**Reorder-point (Assumption A-PROC-5):** Inventory метавонад автоматӣ PR-и draft тавлид кунад вақте `stock ≤ min_level`. Ин интегратсия future аст; дар Ops-lite PR дастӣ. → Open Question **O-PROC-5**.

---

## 3. Preconditions

Пеш аз оғоз бояд қаноатманд бошанд:

- **Tenant + auth:** Actor узви ҳамон `company_id` (Company=Tenant), JWT валид, permission-и мувофиқ (§7). Cross-tenant дархост = **CRITICAL**, манъ (BR-001).
- **Supplier master:** барои RFQ/PO Supplier-и `status=ACTIVE` дар ҳамон tenant мавҷуд (BR-PROC-04). `PENDING`/`BLOCKED`/`ARCHIVED` → PO манъ.
- **Config-и ширкат:** `approval_threshold` (чандзинагӣ), `competitive_threshold` + `min_quotes N` (пешфарз 3), `over_tolerance` (масалан +5%), `price_tolerance` (масалан ±2%), `budget_mode` (`block`|`warn`) — [../03-domains/procurement.md](../03-domains/procurement.md) §6. Агар нест → default-и система.
- **Warehouse + destination:** барои GRN `warehouse_id` фаъол; барои PR/PO `project_id`/`ship_to` муайян (→ [../03-domains/properties.md](../03-domains/properties.md)).
- **Budget line (ихтиёрӣ):** агар `budget_mode=block`, смета/budget-и лоиҳа мавҷуд бошад; вагарна check skip бо warning (Assumption **A-PROC-2**).
- **Materials Catalog:** барои line-и каталогӣ `material_id` + `uom` мавҷуд; off-catalog → `description` + `uom`-и дастӣ.

---

## 4. Steps (numbered)

> Ҳар unsafe repeatable амал (PR submit/approve, RFQ issue, PO create/approve/send, GRN post, invoice approve, payment) бо **`Idempotency-Key`** ва mutation-и optimistic бо **`If-Match: <row_version>`** (§11). Body namunаҳо → [../03-domains/procurement.md](../03-domains/procurement.md) §9.

### 4.A — PurchaseRequest (заявка) — T-1

1. `foreman`/`PM` **`POST …/purchase-requests`** бо header (`project_id`, `warehouse_id`, `needed_by_date`, `priority`) + lines (`material_id`/`description`, `uom`, `qty`, `estimated_unit_price`). PR → **`DRAFT`**.
2. Валидатсия: `qty>0`, ҳар line material ё description дорад (§8). `estimated_total = Σ line_total` (derived, Decimal).
3. **`POST …/purchase-requests/{id}/submit`** → **`SUBMITTED`**. Система **budget precheck** мекунад (warn-only дар submit) ва event `procurement.request.submitted` мебарорад → Approver inbox + notification.

### 4.B — Approval (SoD + budget) — T-2

4. Approver PR-ро мебинад. **`POST …/purchase-requests/{id}/approve`** ё **`/reject`** (`{reason}` ҳатмӣ барои reject).
5. Guard-ҳо (атомӣ, дар service layer):
   - **SoD:** `approver_id ≠ requested_by` (BR-PROC-03). Худ-approval → `403 self_approval_forbidden`.
   - **Threshold routing:** агар `estimated_total > approval_threshold[level]` → approver-и мувофиқ (масалан >10 000 TJS head; >50 000 admin). Level-и нокифоя → `403 insufficient_approval_level`.
   - **Budget check** (BR-PROC-06): `committed (Σ open PO + approved PR) + estimated_total ≤ budget_line`. Агар зиёд:
     - `budget_mode=block` → `409 budget_exceeded` (блок).
     - `budget_mode=warn` → иҷозат бо `override_reason` (сабт дар audit) + event `procurement.budget_exceeded`.
6. Натиҷа: **`APPROVED`** (event `procurement.request.approved`) ё **`REJECTED`** (event `.rejected`, requester notification; requester метавонад edit + resubmit → бозгашт ба §4.A#3).

### 4.C — RFQ (запрос цен) — T-3 (агар харид > competitive_threshold)

7. `procurement` **`POST …/rfqs`** бо `{pr_id, supplier_ids[], quote_due_date, currency}`. RFQ → **`DRAFT`**, `RFQInvite` барои ҳар Supplier. Валидатсия: ≥ `min_quotes N` invite агар competitive (BR-PROC-02); ҳама Supplier `ACTIVE`.
8. **`POST …/rfqs/{id}/issue`** → **`ISSUED`**, event `procurement.rfq.issued`. Ops-lite: RFQ дастӣ (email/телефон берун аз система) фиристода мешавад; portal-и Supplier = Future.

### 4.D — SupplierQuote (коммерческое предложение)

9. Барои ҳар javob: `procurement` **`POST …/rfqs/{id}/quotes`** (per supplier) — `{supplier_id, currency, valid_until, delivery_lead_time_days, payment_terms_days, lines[], file_id?}`. Аввалин quote → RFQ **`QUOTING`**. Unique per `(rfq_id, supplier_id)` — revision = quote-и нав, кӯҳна `EXPIRED`/replaced.
10. Supplier-и javob надода → `RFQInvite.status` `INVITED` мемонад; Beat reminder мефиристад (T-5).

### 4.E — Comparison + Award (сравнение → выбор)

11. **`GET …/rfqs/{id}/comparison`** → view-и side-by-side (нарх, lead-time, terms, rating; multi-currency → convert ба RFQ currency бо rate-и snapshot, BR-PROC-13). Derived, read-only.
12. **`POST …/rfqs/{id}/award`** `{selected_quote_id, reason?, line_awards?}`:
    - `reason` **ҳатмӣ** агар `selected_quote.total ≠ min(quotes)` (justification, BR-PROC-01).
    - `QuoteAward` сабт мешавад (`criteria_snapshot`), RFQ → **`AWARDED`**, quote-и ғолиб → `SELECTED`, дигарон → `REJECTED`. Event `procurement.quote.selected`.
    - Award метавонад **line-level** бошад (тақсим байни якчанд Supplier → якчанд PO, §9 E-9).

### 4.F — PurchaseOrder (заказ) + approval + send

13. `procurement` **`POST …/purchase-orders`** (Idempotency-Key) — аз award ё мустақим (single-source ≤ threshold). Header (`supplier_id`, `currency`, `expected_delivery_date`, `ship_to_warehouse_id`, `ship_to_project_id`, `rfq_id?`, `pr_id?`) + lines (`ordered_qty`, `unit_price`). PO → **`DRAFT`**. Валидатсия: Supplier `ACTIVE`, як currency per PO (BR-PROC-13), `budget commit`.
14. Роутинги статус аз рӯи `total`:
    - `total > approval_threshold` → **`PENDING_APPROVAL`**; Approver **`/approve`** (SoD: ≠ creator, BR-PROC-05) → **`APPROVED`**.
    - `total ≤ threshold` → мустақим **`APPROVED`** (config: auto).
15. **`POST …/purchase-orders/{id}/send`** (`If-Match`) → **`SENT`**, event `procurement.po.sent`. Ин уҳдадории ҳуқуқӣ мешавад; Warehouse expected-delivery мегирад. PR-и марбут → `ORDERED`.

### 4.G — Delivery → GoodsReceipt (приёмка) — T-6

16. Мол мерасад; `warehouse` **`POST …/goods-receipts`** — `{po_id, warehouse_id, supplier_delivery_note_no, lines[]}`. Ҳар line: `{po_line_id, received_qty, accepted_qty, rejected_qty, reject_reason?}`. GRN → **`DRAFT`**. Валидатсия: `accepted_qty ≤ received_qty`; `rejected_qty = received_qty − accepted_qty`; агар `rejected_qty>0` → `reject_reason` ҳатмӣ (§8).
17. **Over-delivery guard** (BR-PROC-08): агар `Σ accepted_qty > ordered_qty × (1+over_tolerance)` → line reject (`OVER_DELIVERY`) ё approval-и махсус.

### 4.H — GRN Post (атомӣ → StockMovement)

18. **`POST …/goods-receipts/{id}/post`** (Idempotency-Key). **Транзаксияи атомӣ** (§10.1):
    - барои ҳар line `accepted_qty>0` → дақиқан **як** `StockMovement(type=receipt, +accepted_qty, unit_price_snapshot)` (→ [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md)); event `stock.received`;
    - навкунии `PO.received_qty` (cache) ва арзёбии `PO.status`:
      - `Σ accepted < ordered` → **`PARTIALLY_RECEIVED`** (BR-PROC-07); GRN-и минбаъда мумкин;
      - `Σ accepted ≥ ordered` (доираи tolerance) → **`RECEIVED`**;
    - агар `rejected_qty>0` → event `procurement.goods_rejected` → return-to-supplier + supplier performance.
    - GRN → **`POSTED`**, event `procurement.po.received`.
19. **Short-close** (BR-PROC-09): агар Supplier бештар надиҳад, `procurement` PO line-ро `POST …/purchase-orders/{id}/short-close` `{reason}` мекунад → боқимонда бекор, PO → `CLOSED` (агар invoice/pay пур).

### 4.I — SupplierInvoice + 3-way match — T-7

20. Invoice-и Supplier сабт: **`POST …/supplier-invoices`** — `{supplier_id, po_id, supplier_invoice_number, invoice_date, due_date, currency, lines[]}`. Invoice → **`RECEIVED`**. Unique `supplier_invoice_number` per `(company_id, supplier_id)` (§8).
21. **`POST …/supplier-invoices/{id}/match`** — 3-way match (BR-PROC-12): PO (нарх) ↔ GRN (`accepted_qty`) ↔ Invoice (`invoiced_qty`, `unit_price`):
    - `invoiced_qty ≤ accepted_qty` (пардохт танҳо барои моли қабулшуда);
    - price variance: агар `|inv_price − po_price| ÷ po_price > price_tolerance` → **`match_status=VARIANCE`**, invoice **hold** → `DISPUTED`, event `procurement.invoice.variance_flagged`, Finance notification;
    - вагарна `MATCHED`.
22. **`POST …/supplier-invoices/{id}/approve`** (`accountant`/Finance, variance override бо reason) → **`APPROVED`** (event `procurement.invoice.approved`). Disputed → `/dispute` … `/match` дубора баъди ҳал.

### 4.J — SupplierPayment (immutable ledger) — T-8

23. **`POST …/supplier-payments`** (Idempotency-Key) — `{supplier_id, invoice_id?, amount, currency, paid_at, method, reference}`. Immutable-ledger insert (§10, BR-PROC-14). Валидатсия: `amount>0`, currency = invoice.currency, `Σ payment (net reversal) ≤ invoice.total`.
    - `Σ < total` → Invoice **`PARTIALLY_PAID`**; `Σ = total` → **`PAID`**. Event `procurement.payment.recorded`.
24. Хатои пардохт → **`POST …/supplier-payments/{id}/reverse`** `{reason}` → сабти нав `reversal_of` (сторно), **НЕ** edit/delete. Event `procurement.payment.reversed`.
25. Вақте PO ҳама line-и `RECEIVED`/short-closed + ҳама invoice `PAID` → PO **`CLOSED`** (terminal).

---

## 5. States

Каталоги ягона → [../05-data/status-transitions.md](../05-data/status-transitions.md); enum-ҳо + PO state table → [../03-domains/procurement.md](../03-domains/procurement.md) §5.12, §7. Ин ҷо **транзитсияҳои асосии workflow** (transition = single source):

| # | Entity | Аз → Ба | Trigger (§4) | Guard (кӯтоҳ) | Event |
|---|---|---|---|---|---|
| S-1 | PR | DRAFT → SUBMITTED | 4.A#3 | line ≥1, qty>0 | `request.submitted` |
| S-2 | PR | SUBMITTED → APPROVED | 4.B | SoD + threshold + budget | `request.approved` |
| S-3 | PR | SUBMITTED → REJECTED | 4.B | reason ҳатмӣ | `request.rejected` |
| S-4 | PR | APPROVED → SOURCING/ORDERED | 4.C/4.F | — | — |
| S-5 | RFQ | DRAFT → ISSUED | 4.C#8 | ≥N invite агар competitive | `rfq.issued` |
| S-6 | RFQ | ISSUED → QUOTING → AWARDED | 4.D/4.E | award + reason агар ≠min | `quote.selected` |
| S-7 | Quote | SUBMITTED → SELECTED/REJECTED/EXPIRED | 4.E / Beat | award / valid_until | `quote.submitted` |
| S-8 | PO | DRAFT → PENDING_APPROVAL/APPROVED | 4.F#14 | threshold | — |
| S-9 | PO | (PENDING_APPROVAL) → APPROVED | 4.F#14 | SoD ≠ creator | `po.approved` |
| S-10 | PO | APPROVED → SENT | 4.F#15 | If-Match | `po.sent` |
| S-11 | PO | SENT → PARTIALLY_RECEIVED | 4.H#18 | Σ accepted < ordered | `po.received` |
| S-12 | PO | SENT/PARTIALLY_RECEIVED → RECEIVED | 4.H#18 | Σ accepted ≥ ordered | `po.received` |
| S-13 | PO | RECEIVED → CLOSED | 4.J#25 | ҳама invoice PAID | — |
| S-14 | PO | PARTIALLY_RECEIVED → CLOSED | 4.H#19 | short-close reason | — |
| S-15 | PO | * → CANCELLED | 4.F | **ягон GRN POSTED нест** | — |
| S-16 | GRN | DRAFT → POSTED | 4.H#18 | атомӣ + StockMovement | `stock.received` |
| S-17 | GRN | POSTED → REVERSED | §10 | reversal (БР-013), НЕ delete | — |
| S-18 | Invoice | RECEIVED → MATCHED/VARIANCE | 4.I#21 | 3-way tolerance | `invoice.variance_flagged` |
| S-19 | Invoice | MATCHED → APPROVED | 4.I#22 | Finance | `invoice.approved` |
| S-20 | Invoice | APPROVED → PARTIALLY_PAID → PAID | 4.J | Σ payment | `payment.recorded` |

> **Инвариант-и калидӣ:** баъди ягон `GoodsReceipt=POSTED`, PO **cancel** намешавад (S-15) — ислоҳ фақат тавассути GRN **reversal** (S-17). StockMovement immutable (БР-013).

---

## 6. Events

Publish тавассути **outbox pattern** (cross-domain фақат бо service + events; direct ORM reach-in манъ) → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md). Рӯйхати пурраи домен → [../03-domains/procurement.md](../03-domains/procurement.md) §10. Дар ин workflow муҳимтарин:

| Event | Дар қадам | Consumer |
|---|---|---|
| `procurement.request.submitted` | 4.A#3 | Approver inbox, budget check, Notifications |
| `procurement.request.approved` / `.rejected` | 4.B | Requester notify, Sourcing/Analytics |
| `procurement.budget_exceeded` | 4.B#5 | Approver/PM warning |
| `procurement.rfq.issued` | 4.C#8 | Supplier (future portal), Beat due-reminder |
| `procurement.quote.selected` | 4.E#12 | PO draft prep, quote-ҳои дигар → REJECTED |
| `procurement.po.sent` | 4.F#15 | Supplier notify, Warehouse expected-delivery |
| `procurement.po.received` | 4.H#18 | PO status, Analytics, Notifications |
| **`stock.received`** | 4.H#18 | **Inventory** (тавозун) → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) |
| `procurement.goods_rejected` | 4.H#18 | Return-to-supplier, Supplier performance |
| `procurement.invoice.variance_flagged` | 4.I#21 | Finance hold + notify |
| `procurement.invoice.approved` | 4.I#22 | Payment eligibility |
| `procurement.payment.recorded` / `.reversed` | 4.J | Supplier ledger, Audit |

Payload минималӣ: `{event, company_id, actor_id, entity_type, entity_id, request_id, occurred_at, data:{…}}` — бе PII/арзиши ҳассос. **At-least-once delivery** → consumer бояд idempotent бошад (event_id dedup).

---

## 7. Permissions

Permission = `"procurement.action"`. RBAC + scope. Матрисаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md); домен permission list → [../03-domains/procurement.md](../03-domains/procurement.md) §8. Занҷири SoD дар ин workflow:

| Қадам | Permission | Роль | SoD guard |
|---|---|---|---|
| 4.A | `procurement.request.create` / `.submit` | `foreman`/`PM` (scope: project) | — |
| 4.B | `procurement.request.approve` | Approver | **≠ requester** |
| 4.C–E | `procurement.rfq.manage`, `.quote.enter`, `.quote.compare_award` | `procurement` | — |
| 4.F create/send | `procurement.po.create` / `.send` | `procurement` | — |
| 4.F approve | `procurement.po.approve` | Approver | **≠ creator** |
| 4.G–H | `procurement.grn.create` / `.post` | `warehouse` | **≠ po.create** |
| 4.I match | `procurement.invoice.match` | `procurement` | — |
| 4.I approve | `procurement.invoice.approve` | `accountant`/Finance | — |
| 4.J | `procurement.payment.create` / `.reverse` | `accountant` | **≠ invoice.match**; reverse бо reason |
| config | `procurement.config` | `company_admin` | threshold/tolerance/budget-mode |

**SoD-и ҳатмӣ (дар service layer, на танҳо UI):** requester ≠ approver; po.creator ≠ po.approver; grn.poster ≠ po.creator; payment.creator ≠ (invoice.match ё ҳадди ақал 3-way match гузашта). Вайроншавӣ → `403`.

---

## 8. Validation

Домен validation → [../03-domains/procurement.md](../03-domains/procurement.md) §11. Дар нуқтаҳои workflow:

- **PR:** ≥1 line; ҳар line `material_id` ё `description`; `qty>0`; `estimated_unit_price ≥ 0`; `needed_by_date ≥ today` (warn агар не).
- **Approval:** `approver ≠ requester`; approval level ≥ threshold level; reject → `reason` ҳатмӣ.
- **RFQ:** ≥1 invite; агар харид > `competitive_threshold` → ≥ `min_quotes N`; ҳама Supplier `ACTIVE`; `quote_due_date ≥ today`.
- **Quote:** unique `(rfq_id, supplier_id)`; `valid_until ≥ today`; lines ба RFQ line мувофиқ.
- **Award:** `reason` ҳатмӣ агар `selected.total ≠ min(quotes)`; selected quote бояд ба ҳамон RFQ тааллуқ дошта бошад.
- **PO:** Supplier `ACTIVE` + ҳамон tenant (BR-PROC-04); **як currency per PO**; `ordered_qty>0`, `unit_price>0`; `line_total = qty×unit_price` (Decimal, round-half-up).
- **GRN:** `accepted_qty ≤ received_qty`; `rejected_qty = received_qty − accepted_qty`; `rejected_qty>0 ⇒ reject_reason`; over-delivery > `(1+over_tolerance)` → reject/approval.
- **Invoice:** `supplier_invoice_number` unique per `(company_id, supplier_id)`; `invoiced_qty ≤ accepted_qty` (3-way); currency = PO currency.
- **Payment:** `amount>0`; currency = invoice.currency; `Σ payment (net reversal) ≤ invoice.total`.
- **Concurrency:** `If-Match: row_version` дар PATCH/approve/send/short-close; mismatch → `409 precondition_failed`.
- **Idempotency-Key:** PO create, GRN post, payment create — ҳатмӣ (§11).

---

## 9. Edge cases

| # | Ҳолат | Рафтори интизорӣ |
|---|---|---|
| E-1 | **Retry-и шабака** дар PO create/GRN post/payment | ҳамон Idempotency-Key + payload → ҳамон натиҷа, дубора сохта НАМЕшавад (§11) |
| E-2 | **Double GRN post** | key + `status=POSTED` guard → ҳамон StockMovement, ду receipt НЕ |
| E-3 | **Partial delivery** (қисман) | GRN бо `Σ accepted < ordered` → PO `PARTIALLY_RECEIVED`; GRN-ҳои иловагӣ то пур ё short-close |
| E-4 | **Over-delivery** (бештар омад) | доираи `over_tolerance` → accept; берун → line `OVER_DELIVERY` reject ё approval-и махсус (BR-PROC-08) |
| E-5 | **Rejected goods** (брак) | `rejected_qty` ба анбор дохил НАМЕшавад; StockMovement фақат `accepted_qty`; return-to-supplier + аз invoice хориҷ |
| E-6 | **Price variance** (invoice ≠ PO) | > `price_tolerance` → invoice `VARIANCE`/`DISPUTED` hold, Finance approval бо reason (BR-PROC-11) |
| E-7 | **Qty variance** (invoice > accepted) | `invoiced_qty > accepted_qty` → match fail, `409`; пардохт танҳо барои моли қабулшуда |
| E-8 | **Short-close** (Supplier бештар надорад) | PO line short-close бо reason → боқимонда бекор, PO `CLOSED` (BR-PROC-09) |
| E-9 | **Split award** (line-level) | як RFQ → якчанд Supplier → якчанд PO; ҳар PO мустақил receive/invoice мешавад |
| E-10 | **Supplier blocked** миёни раванд | PO-и **нав** манъ (BR-PROC-15); PO-и кушода идома меёбад; receive/pay иҷозат |
| E-11 | **Multi-currency quote** | муқоиса дар RFQ currency бо rate snapshot; PO худ як currency (BR-PROC-13) |
| E-12 | **GRN бе PO** (мол бе фармоиш) | Assumption A-PROC-3: `po_id=null` GRN, баъдтар ба PO/invoice матч; ё reject дар вуруд |
| E-13 | **Invoice бе GRN** (пеш аз таҳвил) | invoice `RECEIVED` мемонад, match то GRN интизор; пардохт баста то 3-way |
| E-14 | **Reorder-point auto-PR** | Inventory event → PR draft (future); дубораи дубл → dedup бо `source_ref` |
| E-15 | **Budget нест** (Ops-lite) | `budget_mode=warn` → check skip бо warning event (A-PROC-2) |
| E-16 | **PO cancel баъди receipt** | манъ (S-15); ислоҳ = GRN reversal, на cancel |

---

## 10. Failure scenarios & rollback

| Сенария | Оқибат | Rollback / ислоҳ |
|---|---|---|
| **GRN post нимкора** (StockMovement сохта, PO status нав нашуд) | номутобиқатии тавозун | **Транзаксияи атомӣ** — ё ҳама (StockMovement + PO.received_qty + status + event outbox) ё ҳеҷ (§10.1); crash пеш аз commit → rollback пурра |
| **Event нашр нашуд** (outbox pending) | Inventory тавозунро нагирифт | outbox dispatcher retry (at-least-once); consumer idempotent (event_id dedup) |
| **GRN-и хато POSTED** (қабули нодуруст) | тавозуни зиёдатӣ | **`/reverse`** → `StockMovement` adjustment (reverse, БР-013), GRN `REVERSED`; **НЕ** delete |
| **Payment-и хато** | пули берунравии нодуруст | **`/reverse`** сторно (`reversal_of`, BR-PROC-14); **НЕ** edit/delete |
| **Double-pay race** (ду accountant) | пардохти зиёд | Idempotency-Key + `SELECT FOR UPDATE` рӯи invoice + check `Σ ≤ total` → дуюмӣ `409 overpayment`/idempotent replay |
| **PO approve race** (optimistic) | тасдиқи такрорӣ/stale | `If-Match: row_version` → stale `409 precondition_failed`, refetch |
| **Budget check race** (ду PO ҳамзамон) | committed аз budget гузашт | budget commit дар ҳамон транзаксия бо `SELECT FOR UPDATE` рӯи budget line; дуюмӣ `409 budget_exceeded` |
| **Cross-tenant leak** (supplier/PO аз tenant-и дигар) | **CRITICAL** | TenantScopedManager + guard дар service; вайрон → `404`/`403` + security audit alert |

### 10.1 GRN post — pseudocode (атомӣ, single-active)

```python
# POST /goods-receipts/{id}/post  (Idempotency-Key)
with idempotency(company_id, key) as slot:      # replay → response-и қаблӣ
    with transaction.atomic():
        grn = GoodsReceipt.objects.select_for_update().get(id=id, company_id=cid)
        if grn.status == "POSTED":               # E-2 guard
            return slot.replay()
        po = PurchaseOrder.objects.select_for_update().get(id=grn.po_id)
        for line in grn.lines:
            assert line.accepted_qty <= line.received_qty          # §8
            check_over_tolerance(po_line=line.po_line, grn=grn)    # BR-PROC-08
            if line.accepted_qty > 0:
                sm = StockMovement.create(type="receipt",          # → inventory
                     qty=line.accepted_qty, unit_price=line.po_line.unit_price,
                     warehouse=grn.warehouse, company_id=cid, source=grn.id)
                line.stock_movement_id = sm.id
                emit_outbox("stock.received", sm)                  # outbox, атомӣ
            if line.rejected_qty > 0:
                emit_outbox("procurement.goods_rejected", line)
            po_line.received_qty += line.accepted_qty
        po.status = "RECEIVED" if all_received(po) else "PARTIALLY_RECEIVED"
        grn.status = "POSTED"
        emit_outbox("procurement.po.received", po)
    return slot.commit(response)
```

---

## 11. Idempotency & concurrency

- **Idempotency-Key** (header, ҳатмӣ барои `po.create`, `grn.post`, `payment.create`, `rfq.issue` — unsafe repeatable). Store `(company_id, key) → response snapshot`. Retry ҳамон key + payload → ҳамон натиҷа; ҳамон key + payload-и дигар → `409 idempotency_key_conflict`. → [../06-api/idempotency.md](../06-api/idempotency.md), GLOSSARY «Idempotency».
- **Optimistic locking** (`row_version` + `If-Match`) барои PR/PO/Invoice mutation (approve, send, short-close, match). Stale → `409 precondition_failed`, клиент refetch. → [../06-api/concurrency.md](../06-api/concurrency.md).
- **Pessimistic lock** (`SELECT FOR UPDATE`) дар нуқтаҳои critical: GRN post (PO + PO lines), payment create (invoice), budget commit (budget line) — барои race-и Σ (overpayment, over-receipt, budget overrun).
- **Атомият:** GRN post ва payment ledger insert транзаксионӣ бо outbox event (як commit). Event dispatch баъд аз commit; consumer idempotent.
- **State-guard:** ҳар transition guard-и статус дорад (§5) — double-submit/approve/post аз рӯи статус guard мешавад, на танҳо lock.

---

## 12. Audit

Append-only `audit_log` (→ [../03-domains/audit.md](../03-domains/audit.md), схема дар CONTEXT). Дар ин workflow **ҳатман** сабт мешавад:

- **Ҳар transition-и статус** (S-1…S-20): actor, company, branch, role, action, entity_type/id, old→new, reason (агар reject/override/short-close/reverse), request_id, ip, user_agent, ts, source.
- **Approval-ҳо:** PR/PO/Invoice approve/reject — **бо `reason`** ва threshold level; SoD guard-и рад (self-approval) низ сабт (security-relevant).
- **Budget override:** `budget_mode=warn` override → `override_reason` + old committed/budget.
- **Money-mutating:** GRN post (StockMovement id), payment record/reverse (`reversal_of`, amount, currency) — immutable ledger, ҳеҷ edit/delete.
- **Award:** `selected_quote_id` + `reason` + `criteria_snapshot` (traceability: чаро ин Supplier).
- **Security-critical:** cross-tenant дархости рад, price/qty variance flagged, blocked-supplier PO attempt.

Audit = манбаи 3-way traceability (PR → RFQ → Award → PO → GRN → Invoice → Payment) барои аудити молиявӣ ва fraud detection.

---

## 13. Acceptance criteria

- [ ] **Happy path:** PR create→submit→approve → RFQ issue → 3 quote → compare → award → PO create→approve→send → GRN post → invoice match → approve → payment → PO CLOSED, ҳама event ва audit сабт.
- [ ] **SoD:** requester наметавонад PR-и худро approve кунад (`403`); po.creator наметавонад po-и худро approve кунад; payment.creator ≠ invoice.match (guard дар service, на танҳо UI).
- [ ] **Threshold routing:** `> approval_threshold` → PENDING_APPROVAL + approver-и дуруст; `≤` → auto-approve (config).
- [ ] **Competitive:** харид `> competitive_threshold` бе ≥N quote → PO манъ ё warning мувофиқи config.
- [ ] **Budget:** `budget_mode=block` → PO аз budget боло `409 budget_exceeded`; `warn` → override бо reason + event.
- [ ] **Partial:** `Σ accepted < ordered` → PO PARTIALLY_RECEIVED; GRN-и дуюм пур мекунад → RECEIVED.
- [ ] **Over-delivery:** берун аз `over_tolerance` → reject/approval; StockMovement фақат accepted_qty.
- [ ] **Rejected:** `rejected_qty` ба анбор дохил НАМЕшавад; event `goods_rejected` + аз invoice хориҷ.
- [ ] **3-way + variance:** invoice бо price berun аз `price_tolerance` → VARIANCE/DISPUTED hold; approve танҳо бо Finance override + reason.
- [ ] **Qty match:** `invoiced_qty > accepted_qty` → match fail.
- [ ] **Idempotency:** PO create/GRN post/payment такрор бо ҳамон key → як натиҷа, як StockMovement/Payment.
- [ ] **Concurrency:** stale `If-Match` → `409`; double-pay race → як пардохт, `Σ ≤ total`.
- [ ] **Reversal:** GRN/payment-и хато фақат reversal (сторно), delete/edit манъ; ledger immutable.
- [ ] **PO cancel guard:** баъди ягон GRN POSTED, cancel манъ (S-15).
- [ ] **Tenant isolation:** supplier/PO/stock-и tenant-и дигар дастнорас (`404`/`403`), cross-tenant → security audit.
- [ ] **Traceability:** аз audit метавон занҷири пурра PR→…→Payment-ро барқарор кард.

---

## 14. Open questions & Assumptions (workflow-specific)

Манбаъ → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) ва [../ASSUMPTIONS.md](../ASSUMPTIONS.md); домен → [../03-domains/procurement.md](../03-domains/procurement.md).

- **O-PROC-1** — Кадом қисми занҷир дар MVP аст (PO→GRN) ва кадом Operations (RFQ/compare/invoice/3-way)? Ин workflow ҳама Operations-ро дар бар мегирад.
- **O-PROC-4** — Манбаъ ва snapshot-и exchange rate (TJS↔USD) барои муқоисаи multi-currency quote (E-11).
- **O-PROC-5** — Reorder-point auto-PR аз Inventory (T-1, E-14) — интегратсия ва dedup.
- **Assumption A-PROC-2** — Дар Ops-lite budget check метавонад набошад → `budget_mode=warn` skip (E-15).
- **Assumption A-PROC-3** — GRN бе PO (мол бе фармоиш) иҷозат бо `po_id=null` ва match-и баъдӣ (E-12).
- **Assumption A-PROC-4** — Вазни метрикаи Supplier performance (rating) config-и ширкат.
- **Assumption A-PROC-5** — Reorder-point PR дар Ops-lite дастӣ, автоматӣ future.
- **Open (workflow)** — Файли [./diagrams/procurement-flow.mmd](../diagrams/procurement-flow.mmd) артефакти алоҳида; бояд бо §4/§5 синхрон бошад (single source: §5 transition table).
