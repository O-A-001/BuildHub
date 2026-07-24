# Phase 8 — Warehouse & Procurement (Анбор ва таъминот/харид)

> **Roadmap phase (Operations).** Ин ҳуҷҷат нақшаи иҷроии (delivery plan) ду домени
> ба ҳам зич алоқаманд аст:
> [`warehouses-inventory`](../03-domains/warehouses-inventory.md) (анбор, номенклатура,
> **StockMovement ledger**, тавозун) ва [`procurement`](../03-domains/procurement.md)
> (Procure-to-Pay: PurchaseRequest → PO → GoodsReceipt → SupplierInvoice → payment).
> Ин ҷо **чӣ, бо кадом тартиб ва бо кадом критерияи қабул** сохта мешавад — на тавсифи домен.
>
> Истилоҳ → [GLOSSARY §7](../GLOSSARY.md) · Қарорҳо → [DECISIONS](../DECISIONS.md) ·
> Assumptions → [ASSUMPTIONS](../ASSUMPTIONS.md) · Open Q → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) ·
> Roadmap → [master-roadmap](./master-roadmap.md).

| | |
|---|---|
| **Phase** | 8 — Warehouse & Procurement |
| **Status** | Draft · v0.1 |
| **Марҳилаи маҳсулот** | **Operations (Later)** — **берун аз MVP** (MVP = Phase 0…6). Ниг. [scope §7 Anti-scope](../00-vision/scope.md) |
| **Domains (apps)** | [`inventory`](../03-domains/warehouses-inventory.md) · [`procurement`](../03-domains/procurement.md) (ду Django app-и ҷудогона) |
| **Depends on** | Phase 1 (Tenancy/RBAC/Audit), Phase 2 (Properties — `Project` ҳамчун cost-center), Phase 4 (Finance/payment ledger pattern) |
| **Blocks** | Phase 9 (BI/reports — inventory valuation, procurement spend), Phase 10 (AI — reorder/price recommendation) |

> **Эзоҳи рақамгузорӣ (Assumption A-RM8-0).** Дар [master-roadmap §4](./master-roadmap.md)
> слоти «Phase 8» пештар «Docs & Contracts+» ном дошт; ин ҳуҷҷат **марҳилаи Warehouse &
> Procurement**-ро тавсиф мекунад (бахши Operations, домени `E. Warehouse/Procurement` дар
> [product-map](../02-product/product-map.md)). Ихтилофи тартиб/ном → **Open Question O-RM8-1**
> (тартиби дақиқи Phase 7–9-и Operations ҳанӯз тасдиқ нашудааст). Тартиби мантиқӣ ин ҷо
> нигоҳ дошта мешавад: **inventory аввал, procurement баъд** (procurement бе тавозуни анбор
> кор намекунад).

---

## 1. Objective (Ҳадаф)

Дар охири ин phase ширкат (Tenant) метавонад:

1. **Идора кардани анбор ва номенклатура** — Warehouse → StorageLocation, MaterialCategory →
   Material бо **UoM (единица измерения)** ва табдили воҳид (unit conversion).
2. **Ҳисоб кардани тавозуни захира (остаток)** аз **StockMovement ledger**-и immutable —
   на майдони дастӣ, балки projection-и ҷамъи ҳаракатҳо; бо кафолати **no-negative-stock**.
3. **Иҷро кардани ҳуҷҷатҳои амалиётии анбор** — GoodsReceipt (приход), MaterialIssue
   (списание/отпуск), Transfer (перемещение), Return, Adjustment, InventoryCount (инвентаризация).
4. **Иҷро кардани раванди пурраи харид (Procure-to-Pay)** — PurchaseRequest → Approval →
   (RFQ → Quote → Comparison) → PurchaseOrder → GoodsReceipt → SupplierInvoice (3-way match) →
   Supplier payment.
5. **Тахсиси хароҷоти масолеҳ ба лоиҳа** (cost allocation) — ҳар issue/receipt ба `project_id`
   баста мешавад, то арзиши масолеҳ ба объекти сохтмонӣ ҳисоб шавад.
6. **Сигнали захираи кам** (min-stock / reorder point) ва (basic) пешниҳоди харид.

**Натиҷаи асосӣ (outcome):** ширкат назорати **харҷи масолеҳ, тавозуни анбор ва separation-of-duties
(SoD)** дар харид пайдо мекунад; Phase 9 (BI) манбаи додаҳо барои **inventory valuation** ва
**procurement spend** мегирад.

**Метрикаи муваффақият (Assumption A-RM8-1, тасдиқ дар product):**
- Ҳисоби `StockBalance` барои material дар як warehouse **всегда = Σ movements** (0 drift;
  тест-и invariant).
- 3-way match (PO↔GRN↔Invoice) mismatch-ро (нарх/миқдор аз tolerance берун) **пеш аз** approval
  ошкор мекунад.
- StockMovement post дар < 300ms (p95) дар анбори то 5000 номенклатура.

---

## 2. Scope (Доираи phase)

Ба **мини-релизҳои мустақил (R1…R7)** ҷудо шудааст — ҳар кадом алоҳида deploy ва тест мешавад.
Гурӯҳи A (R1–R4) = **inventory**; гурӯҳи B (R5–R7) = **procurement**.

| Release | Ном | Домен | Мазмуни асосӣ |
|---|---|---|---|
| **R1** | Warehouse & Catalog | inventory | Warehouse, StorageLocation, MaterialCategory, Material, UoM + conversion — CRUD, tenant scope |
| **R2** | Stock Movement ledger | inventory | `StockMovement` (immutable) + `StockBalance` projection, no-negative-stock, opening balance |
| **R3** | Warehouse documents | inventory | GoodsReceipt (standalone), MaterialIssue, Transfer, Return, Adjustment |
| **R4** | Count, min-stock & valuation | inventory | InventoryCount (инвентаризация), min-stock/reorder alert, WAC valuation, Excel import |
| **R5** | Supplier & PurchaseRequest | procurement | Supplier master, PurchaseRequest (header+lines) + approval flow (threshold/budget) |
| **R6** | RFQ → PO → GRN | procurement | RFQ, SupplierQuote, Comparison/award, PurchaseOrder (revision, locking), GoodsReceipt→StockMovement |
| **R7** | Invoice, 3-way match, payment | procurement | SupplierInvoice, 3-way match + price variance, Supplier payment ledger (immutable, reversal) |

> **Тартиб (rationale):** inventory **асос** аст — `StockMovement` ledger ва `StockBalance`-и он
> нуқтаи ягонаи ҳақиқати захира мебошанд, ва procurement (GoodsReceipt) маҳз `StockMovement(type=receipt)`
> тавлид мекунад. Бе R2 (ledger) receipt куҷо навишта мешавад? **Trade-off:** demo-и procurement
> то R6 дер меояд — вале сохтани PO/receipt пеш аз ledger re-work талаб мекард. **Alternative (рад
> шуд):** procurement-first — вале GoodsReceipt бе StockBalance маънӣ надорад.

**Минимал-занҷири барвақтӣ (Assumption A-RM8-2):** агар product барвақт занҷири `PurchaseOrder →
GoodsReceipt`-и содда талаб кунад (бе RFQ/invoice), он аз R2+R6-core гирифта мешавад; RFQ, invoice,
3-way match, supplier performance = баъдтар. Ниг. **Open Question O-PROC-1**.

---

## 3. Out of scope (Берун аз доира — ҷудо нигоҳ дор)

- **Финанс/муҳосибот пурра** — проведение в бухучёт, AP-ledger-и пурра (kreditor aging пешрафта),
  reconciliation бо банк → домени [finance](../03-domains/finance.md) / future accounting.
  Ин ҷо танҳо **inventory valuation** ва **supplier payment ledger**-и оддӣ.
- **Смета/estimate ва Budget-и лоиҳа** → домени [construction](../03-domains/construction.md) (Phase 7).
  Procurement танҳо **budget check** мекунад, budget-ро намесозад.
- **Contractor (пудратчӣ) ва акти корӣ** — Contractor ≠ Supplier ([GLOSSARY §7](../GLOSSARY.md)) →
  [contractors](../03-domains/contractors.md) / construction.
- **Supplier self-service portal** (Supplier login, quote submission онлайн) — **Future (basic)**;
  R6 фақат воридкунии дастии quote.
- **Own payment gateway / бонк-интеграция** барои supplier payment → [13-future](../13-future/).
- **Тендери мураккаб** (multi-round, e-auction), AI supplier auto-scoring, reorder-и AI →
  Intelligence phase (Phase 10).
- **HR / Equipment / основные средства** ҳамчун объекти хароҷот → future (OQ-5 дар домен).
- **Customer payment/ledger** (фурӯши Unit) → [payments](../03-domains/payments.md) — ledger-и
  ҷудогона, бо supplier payment якҷоя намешавад.

---

## 4. Dependencies (Вобастагиҳо)

**Пеш аз оғоз (hard, аз phase-ҳои қаблӣ):**

| Вобастагӣ | Манбаъ | Барои чӣ |
|---|---|---|
| Company / Tenant + `company_id` | [companies](../03-domains/companies.md), [INV-001](../05-data/invariants.md) | ҳар сатр company-scoped |
| Tenant middleware + `TenantScopedManager` | [authorization](../06-api/authorization.md) | isolation |
| Users / Membership / RBAC + scope | [accounts-memberships](../03-domains/accounts-memberships.md), [permissions-matrix](../02-product/permissions-matrix.md) | иҷозатҳо `inventory.*`, `procurement.*`; **SoD** |
| Audit log (append-only) | [audit](../03-domains/audit.md) | сабти ҳар movement/PO/receipt/payment |
| Project (cost-center) | [properties](../03-domains/properties.md) (Phase 2) | cost allocation `project_id` |
| Payment ledger pattern (immutable + reversal) | [payments](../03-domains/payments.md) (Phase 4) | StockMovement ва supplier payment ledger-like |
| Money (Decimal, TJS/USD, currency-aware) | [DECISIONS: Money](../DECISIONS.md) | нарх/valuation/payment — ҳаргиз float |
| Error envelope, pagination, concurrency, idempotency | [errors](../06-api/errors.md), [concurrency](../06-api/concurrency.md), [idempotency](../06-api/idempotency.md) | API-и ягона, ledger post |
| S3/MinIO (private + signed URL) | [file-security](../08-security/file-security.md) | invoice scan, count sheet, Excel |

**Дохилӣ (байни release-ҳо):**
R2→R1 · R3→R2 · R4→R2+R3 · R5→R1 (Material) · R6→R5+R2 (PO→GoodsReceipt→StockMovement) · R7→R6.

**Инфрасохт:** PostgreSQL, Redis (cache + Channels), Celery + Beat (reorder scan, valuation recompute,
import), S3/MinIO — ниг. [10-infrastructure](../10-infrastructure/).

**Cross-domain rule:** `procurement` ба `inventory` **фақат тавассути service layer + domain events**
дастрасӣ дорад (GoodsReceipt.commit → `StockMovementService.receive(...)`); direct ORM reach-in
**манъ** ([ADR-001](../DECISIONS.md), [event-architecture](../04-architecture/event-architecture.md)).

---

## 5. Deliverables (Маҳсулоти таҳвилшаванда)

| # | Deliverable | Release | Тип |
|---|---|---|---|
| D1 | `inventory` Django app + models (Warehouse, Location, Category, Material, UoM) | R1 | Backend |
| D2 | `StockMovementService` (ягона нуқтаи post) + `StockBalance` projection | R2 | Backend |
| D3 | Warehouse doc services (Receipt/Issue/Transfer/Return/Adjustment) + APIs | R3 | Backend |
| D4 | InventoryCount workflow + min-stock scan (Celery Beat) + WAC valuation | R4 | Backend |
| D5 | Excel import: material catalog + opening balance (dry-run → commit) | R4 | Backend |
| D6 | `procurement` Django app + Supplier master + PurchaseRequest + approval | R5 | Backend |
| D7 | RFQ/Quote/Comparison + PurchaseOrder (revision, locking) + GoodsReceipt→movement bridge | R6 | Backend |
| D8 | SupplierInvoice + 3-way match engine + Supplier payment ledger (reversal) | R7 | Backend |
| D9 | Domain events (`stock.*`, `po.*`, `grn.*`, `invoice.*`) + WebSocket push | R2–R7 | Backend |
| D10 | web-dashboard: Warehouse/Catalog/Balance screens | R1–R2 | Frontend |
| D11 | web-dashboard: Doc screens (receipt/issue/transfer/count) + reorder dashboard | R3–R4 | Frontend |
| D12 | web-dashboard: Procurement screens (PR/RFQ/comparison/PO/GRN/invoice/match) | R5–R7 | Frontend |
| D13 | OpenAPI spec (drf-spectacular) барои ҳама endpoint | R1–R7 | Docs/API |
| D14 | Seed/fixtures + Excel templates (material, opening balance) | R4 | QA/Docs |

---

## 6. Database changes (Тағйироти пойгоҳи додаҳо)

> Схемаи каноникӣ → [entity-catalog](../05-data/entity-catalog.md),
> [warehouses-inventory §6](../03-domains/warehouses-inventory.md),
> [procurement §Data model](../03-domains/procurement.md). Ин ҷо **танҳо migration-ҳо аз рӯи
> release**. Ҳар jadval: `company_id NOT NULL FK→company`, `id`, timestamps, `row_version int`,
> `is_deleted bool` (ба ҷуз ledger-ҳо — онҳо append-only, бе soft-delete), composite
> `UNIQUE(company_id, id)` ва composite-FK same-tenant ([INV-001](../05-data/invariants.md)).

### R1 — Warehouse & Catalog
```
warehouse(company_id, id, code, name, project_id NULL, branch_id NULL, is_active, ...)
storage_location(company_id, id, warehouse_id, code, name, ...)
material_category(company_id, id, parent_id NULL, code, name, ...)
uom(company_id, id, code, name, base_uom_id NULL, factor numeric(18,6))   -- unit conversion
material(company_id, id, category_id, code, name, uom_id, is_batch_tracked bool DEFAULT false,
         min_stock numeric(18,3) NULL, reorder_point numeric(18,3) NULL, ...)
```
- **UoM conversion** — `factor` нисбат ба `base_uom`; conversion дар service, `numeric(18,6)`
  барои дақиқӣ. **Trade-off:** мураккабии conversion vs ченакҳои воқеӣ (мешок/т/м³). **Alternative
  (рад):** як UoM собит — воқеияти сохтмонро намепӯшонад.
- `UNIQUE(company_id, material.code)`; index `material(company_id, category_id)`.

### R2 — StockMovement ledger + balance (муҳимтарин)
```
stock_movement(company_id, id, warehouse_id, location_id NULL, material_id, batch_id NULL,
               type stock_movement_type, qty numeric(18,3),   -- +receive / -issue (signed)
               uom_id, unit_cost numeric(18,2) NULL, currency char(3),
               project_id NULL, ref_doc_type, ref_doc_id,     -- polymorphic reference
               reason, request_id, actor_id, posted_at)        -- APPEND-ONLY, no UPDATE/DELETE
stock_balance(company_id, id, warehouse_id, material_id, batch_id NULL,
              qty_on_hand numeric(18,3), avg_cost numeric(18,2), updated_at)  -- projection
```
- `stock_balance` = **projection** аз ҷамъи `stock_movement`; recompute-и checkpoint. **Rationale:**
  read-и тез бе `SUM()` дар ҳар query. **Trade-off:** бояд ҳамоҳанг монад → тест-и invariant
  «balance = Σ movements» + reconciliation job. **Alternative (рад):** ҳисоби on-the-fly — гарон.
- Enum `stock_movement_type`: `receipt, issue, transfer_out, transfer_in, return_in, return_out,
  adjustment_pos, adjustment_neg, count_correction, opening_balance`.
- **No-negative-stock:** `SELECT ... FOR UPDATE` дар balance + check пеш аз post
  ([INV-002](../05-data/invariants.md), [concurrency](../06-api/concurrency.md)).
- **Immutable:** коррексия = movement-и муқобил (сторно), на UPDATE — монанди
  [payments](../03-domains/payments.md).

### R3 — Warehouse documents (header/lines)
```
goods_receipt(company_id, id, warehouse_id, supplier_id NULL, purchase_order_id NULL,
              status grn_status, received_by, received_at, ...)
material_issue(company_id, id, warehouse_id, project_id, status, issued_by, ...)
stock_transfer(company_id, id, from_warehouse_id, to_warehouse_id, status, ...)
*_line(company_id, id, <doc>_id, material_id, qty, uom_id, unit_cost NULL, ...)
```
- Ҳуҷҷат **commit** → StockMovement-ҳо эмит мешавад (draft то commit движение намедиҳад).
- Transfer = ду movement (`transfer_out` + `transfer_in`) дар як транзаксия.

### R4 — Count, min-stock, valuation
```
inventory_count(company_id, id, warehouse_id, status count_status, counted_at, approved_by NULL)
inventory_count_line(company_id, id, count_id, material_id, system_qty, counted_qty, variance)
```
- Count approve → `adjustment_pos/neg` movement барои variance.
- Valuation **WAC (weighted average cost)** дар `stock_balance.avg_cost`; recompute дар receipt.
- Excel import → `import_job` (муштарак бо [imports-exports](../03-domains/imports-exports.md)).

### R5 — Supplier & PurchaseRequest
```
supplier(company_id, id, code, name, tax_id, category, payment_terms, status, ...)
purchase_request(company_id, id, project_id NULL, status pr_status, requested_by,
                 approval_state, total numeric(18,2), currency, ...)
purchase_request_line(company_id, id, pr_id, material_id, qty, uom_id, est_price NULL, ...)
```
- `pr_status`: `draft → submitted → approved → rejected → converted(to RFQ/PO)`.
- Approval аз рӯи **amount threshold + budget check** (config per company).

### R6 — RFQ → PO → GRN
```
rfq(company_id, id, pr_id NULL, status, due_at, ...)
supplier_quote(company_id, id, rfq_id, supplier_id, total, currency, valid_until, ...)
purchase_order(company_id, id, supplier_id, status po_status, revision int,
               total numeric(18,2), currency, row_version, ...)
purchase_order_line(company_id, id, po_id, material_id, qty, unit_price, uom_id, ...)
```
- `po_status`: `draft → approved → sent → partially_received → received → closed → cancelled`.
- GoodsReceipt (R3) + `purchase_order_id` → GRN commit `StockMovement(type=receipt, unit_cost=PO price)`.

### R7 — Invoice, 3-way match, payment
```
supplier_invoice(company_id, id, supplier_id, po_id NULL, grn_id NULL, status,
                 amount numeric(18,2), currency, match_state, ...)
supplier_payment(company_id, id, supplier_id, invoice_id, amount numeric(18,2), currency,
                 type payment_type, reversal_of NULL, request_id, posted_at)  -- APPEND-ONLY
```
- **3-way match:** PO ↔ GRN ↔ Invoice (нарх+миқдор дар tolerance) → `match_state ∈
  {matched, price_variance, qty_variance, unmatched}`; блоки approval агар вариант берун аз tolerance.
- Supplier payment **ledger-like immutable**; коррексия = reversal (`reversal_of`), **ҷудо аз**
  customer payment ledger.

> Migration-ҳо additive; тартиб → [migration-strategy](../05-data/migration-strategy.md).
> Индексҳо → [indexing-strategy](../05-data/indexing-strategy.md) (мас. `stock_movement(company_id,
> warehouse_id, material_id, posted_at)`, `stock_balance(company_id, warehouse_id, material_id)` UNIQUE).

---

## 7. APIs

> Манбаи ягона → [endpoint-catalog](../06-api/endpoint-catalog.md). Ҳама `/api/v1/`, RBAC
> `inventory.*` / `procurement.*`, ledger-post ва unsafe repeatable → **`Idempotency-Key`** (✅),
> mutate header/PO → `row_version`.

| Release | Endpoints (намунаҳои асосӣ) |
|---|---|
| **R1** | `GET/POST /warehouses`, `.../locations`, `GET/POST /materials`, `/material-categories`, `/uoms` |
| **R2** | `GET /stock/balance` (filter warehouse/material), `POST /stock/opening-balance` ✅, `GET /materials/{id}/movements` |
| **R3** | `POST /goods-receipts` ✅, `POST /material-issues` ✅, `POST /transfers` ✅, `POST /returns` ✅, `POST /adjustments` ✅ (ҳама commit → movement) |
| **R4** | `POST /inventory-counts`, `POST /inventory-counts/{id}/approve` ✅, `GET /stock/reorder` (min-stock list), `POST /imports?type=materials` → `202` |
| **R5** | `GET/POST /suppliers`, `GET/PATCH /suppliers/{id}`, `POST /purchase-requests`, `POST /purchase-requests/{id}/submit` ✅, `/approve` ✅, `/reject` ✅ |
| **R6** | `POST /rfqs`, `POST /rfqs/{id}/quotes`, `GET /rfqs/{id}/comparison`, `POST /purchase-orders` ✅, `POST /purchase-orders/{id}/approve` ✅, `POST /goods-receipts` (з `purchase_order_id`) |
| **R7** | `POST /supplier-invoices`, `GET /supplier-invoices/{id}/match`, `POST /supplier-payments` ✅, `POST /supplier-payments/{id}/reverse` ✅ |

**Errors** → [errors.md](../06-api/errors.md): `STOCK_INSUFFICIENT` (409, no-negative-stock),
`STOCK_BALANCE_CONFLICT`/`ROW_VERSION_CONFLICT` (409), `PO_ALREADY_RECEIVED` (409),
`MATCH_VARIANCE_EXCEEDED` (422, 3-way match), `APPROVAL_REQUIRED` (403), `SOD_VIOLATION` (403,
requester=approver), `TENANT_ISOLATION_VIOLATION` (403/404), `IMPORT_VALIDATION_FAILED` (422).

---

## 8. Screens (Экранҳо — web-dashboard)

> App: `web-dashboard` (Next.js). Компонентҳо аз `packages/ui`. Frontend arch →
> [09-frontend](../09-frontend/). TJ/RU localization ([localization](../02-product/localization.md)).

| Screen | Release | Тавсиф |
|---|---|---|
| **Warehouse & Location list** | R1 | CRUD warehouse/location; material catalog + UoM manager |
| **Stock balance / остатки** | R2 | jadval material × warehouse; qty_on_hand, avg_cost, filter; movement history drilldown |
| **Goods receipt / Issue / Transfer** | R3 | форми header+lines, select material, qty/UoM, project (cost-center); commit → movement |
| **Adjustment / Return** | R3 | коррексия бо reason (audit) |
| **Inventory count (инвентаризация)** | R4 | count sheet (system vs counted), variance highlight, approve → adjustment |
| **Reorder dashboard** | R4 | материалҳои зери min-stock; «create PR» shortcut |
| **Supplier list + detail** | R5 | реестр, payment terms, performance (derived) |
| **Purchase request** | R5 | header+lines, submit → approval; approval state badge |
| **RFQ & quote comparison** | R6 | RFQ ба ≥1 supplier; side-by-side quote comparison → award |
| **Purchase order** | R6 | PO header+lines, revision, approve/send; receipt progress |
| **Supplier invoice & 3-way match** | R7 | invoice entry; match panel (PO↔GRN↔Invoice), variance flag; supplier payment + reversal |

Realtime → [websocket-events](../06-api/websocket-events.md): `stock.balance_changed`,
`po.status_changed`, `grn.received`, `invoice.match_state_changed`.

---

## 9. Security

Такя ба [08-security](../08-security/threat-model.md), [authorization](../06-api/authorization.md),
[audit-policy](../08-security/audit-policy.md):

- **Tenant isolation:** ҳар query аз `TenantScopedManager`; cross-tenant → `TENANT_ISOLATION_VIOLATION`,
  лог ба [threat-model](../08-security/threat-model.md). Composite-FK ([INV-001](../05-data/invariants.md))
  кафолати DB-сатҳ — махсусан `stock_movement`, `supplier_payment` (пул).
- **Separation of Duties (SoD) — критикӣ дар procurement:** касе ки PR месозад ≠ approve мекунад ≠
  мол қабул мекунад (GRN) ≠ пардохт мекунад. Enforcement дар service layer + permission scope;
  вайронӣ → `SOD_VIOLATION`. Ниг. [procurement §1](../03-domains/procurement.md).
- **RBAC + scope:** `inventory.warehouse.*`, `inventory.material.*`, `inventory.movement.post`,
  `inventory.count.approve`, `procurement.supplier.*`, `procurement.pr.create/approve`,
  `procurement.po.create/approve`, `procurement.grn.receive`, `procurement.invoice.match`,
  `procurement.payment.post/reverse` — scope company/branch/project
  ([permissions-matrix](../02-product/permissions-matrix.md)).
- **Immutable ledgers:** `stock_movement` ва `supplier_payment` — **бе UPDATE/DELETE** дар код;
  коррексия = movement/reversal-и муқобил. DB-role бе UPDATE grant (defense-in-depth).
- **Money:** Decimal, currency-aware (TJS/USD), ҳаргиз float ([DECISIONS](../DECISIONS.md)).
- **Файлҳо** (invoice scan, count sheet, Excel): **private bucket** (S3/MinIO), authorization
  **пеш аз** signed URL ([file-security](../08-security/file-security.md)); parsing дар Celery worker.
- **Optimistic locking + FOR UPDATE:** PO/GRN header `row_version`; stock post → `SELECT FOR UPDATE`
  дар balance ([concurrency](../06-api/concurrency.md), [INV-002](../05-data/invariants.md)).
- **Idempotency-Key** барои ҳар ledger post (movement, receipt, payment) — такрор → ҳамон натиҷа.

---

## 10. Tests

| Сатҳ | Фокус | Release |
|---|---|---|
| **Unit** | UoM conversion (round-trip, factor), no-negative-stock guard, WAC recompute, 3-way match tolerance, SoD guard (requester≠approver) | R1–R7 |
| **Invariant** | `stock_balance = Σ stock_movement` (0 drift) баъди ҳар сенария; ledger immutable (UPDATE рад) | R2–R7 |
| **Integration (API)** | CRUD + RBAC matrix (иҷозат/рад), `row_version` conflict → 409, tenant isolation (корбари A → warehouse-и B = 404) | R1–R7 |
| **Concurrency** | 2 issue ҳамзамон дар балансе, ки танҳо як кофӣ → якто post, дигаре `409 STOCK_INSUFFICIENT` | R3 |
| **Workflow** | PR → approve → PO → GRN(receipt movement) → invoice → match → payment; partial/over/under delivery | R5–R7 |
| **Money** | Decimal (round, currency mix рад), reversal = баланси сифр, valuation дуруст | R2, R7 |
| **Import** | dry-run (сатри хато → report), opening balance commit idempotent, malformed → 422 | R4 |
| **Events** | `stock.balance_changed`, `po.*`, `grn.received`, `invoice.match_state_changed` эмит + WS | R2–R7 |
| **Security** | cross-tenant fuzzing, SoD violation, signed-URL authz, ledger tamper | R1–R7 |
| **E2E (web)** | receipt → balance up → issue → balance down → count → PO → GRN → invoice → payment | R1–R7 |

Стандартҳо → [11-quality](../11-quality/). Ҳадаф: coverage ≥ 80% domain service layer (Assumption A-RM8-3);
ledger/match/SoD 100% branch coverage (Assumption A-RM8-4).

---

## 11. Acceptance criteria (Критерияи қабул)

**R1 — Warehouse & Catalog**
- [ ] Warehouse/Location/Category/Material/UoM CRUD, tenant-scoped; cross-tenant → 404/403.
- [ ] UoM conversion дуруст (round-trip бе талафот дар доираи дақиқӣ).

**R2 — Stock ledger**
- [ ] `StockMovement` append-only; UPDATE/DELETE дар код нест.
- [ ] `stock_balance = Σ movements` ҳамеша (тест-и invariant сабз).
- [ ] Issue-и зиёда аз баланс → `409 STOCK_INSUFFICIENT` (no-negative-stock).
- [ ] Opening balance import idempotent.

**R3 — Warehouse documents**
- [ ] Receipt/Issue/Transfer/Return/Adjustment commit → movement(ҳо)-и дуруст; draft движение намедиҳад.
- [ ] Transfer = ду movement атомӣ (out+in) дар як транзаксия.
- [ ] Ҳар issue `project_id` (cost allocation) талаб мекунад (BR).

**R4 — Count, min-stock, valuation**
- [ ] InventoryCount approve → adjustment movement барои variance.
- [ ] Материалҳои зери min-stock дар `GET /stock/reorder` пайдо; scan job (Beat) кор мекунад.
- [ ] WAC valuation баъди receipt дуруст recompute мешавад.

**R5 — Supplier & PR**
- [ ] Supplier CRUD; PR submit → approval аз рӯи threshold/budget.
- [ ] **SoD:** requester наметавонад PR-и худро approve кунад → `403 SOD_VIOLATION`.

**R6 — RFQ → PO → GRN**
- [ ] RFQ ба ≥1 supplier; quote comparison side-by-side; award → PO.
- [ ] PO revision + `row_version`; GRN бо `purchase_order_id` → `StockMovement(type=receipt)` бо PO price.
- [ ] Partial/over/under delivery дуруст (tolerance).

**R7 — Invoice, match, payment**
- [ ] 3-way match (PO↔GRN↔Invoice); variance берун аз tolerance → `422 MATCH_VARIANCE_EXCEEDED`, блоки approval.
- [ ] Supplier payment immutable; reversal → баланси сифр; ҷудо аз customer ledger.

**Умумӣ (ҳама release):** OpenAPI навшуда; audit ба ҳар mutate/ledger post; RBAC+SoD тест сабз; TJ+RU labels.

---

## 12. Risks (Хатарҳо)

| # | Хатар | Эҳтимол/Таъсир | Mitigation |
|---|---|---|---|
| RM8-R1 | **Balance drift** — `stock_balance` ≠ Σ movements (projection бехато нест) | миёна/баланд | ягона `StockMovementService`, invariant тест, reconciliation job (Beat), alert |
| RM8-R2 | **Negative stock** дар issue/transfer ҳамзамон | миёна/баланд | `SELECT FOR UPDATE` + check пеш аз post, Idempotency-Key, concurrency тест |
| RM8-R3 | **Cross-tenant leak** дар movement/payment (пул!) | паст/критикӣ | composite-FK, TenantScopedManager, security tests, лог |
| RM8-R4 | **SoD bypass** — requester=approver=receiver | паст/баланд | service-layer enforcement + permission scope + audit, тест |
| RM8-R5 | **3-way match носаҳеҳ** — invoice бе tolerance-и дуруст пардохт шавад | миёна/баланд | match engine тест 100% branch, block approval дар variance, audit reason |
| RM8-R6 | **UoM conversion хато** (мешок↔кг↔т) — миқдори нодуруст | миёна/миёна | conversion service ягона, round-trip тест, дақиқӣ `numeric(18,6)` |
| RM8-R7 | **Coupling inventory↔procurement** — direct ORM reach-in | миёна/миёна | фақат service+event bridge (GRN→StockMovementService), lint/arch тест |
| RM8-R8 | **Scope creep** — accounting/estimate/contractor ба ин phase кашида шавад | миёна/миёна | Out of scope §3 қатъӣ; танҳо точки интеграции |

Open Questions → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md): **O-RM8-1** (тартиб/ном Phase 7–9),
**O-PROC-1** (минимал PO→GRN барвақт vs пурра), valuation-method (WAC vs FIFO), batch/lot по-умолчанию.

---

## 13. Definition of Done (Таърифи «Тайёр»)

Phase 8 **Done** аст, вақте:

1. **Ҳама R1–R7 acceptance criteria (§11)** сабз — тестҳо дар CI мегузаранд.
2. **Invariant** `stock_balance = Σ movements` кафолат ва тестшуда; ledger-ҳо (movement, payment)
   immutable — UPDATE/DELETE рад.
3. **Тест coverage** ≥ ҳадаф (§10); ledger/match/SoD/concurrency тестҳо мавҷуд ва сабз.
4. **OpenAPI (drf-spectacular)** барои ҳама endpoint нашр ва бо
   [endpoint-catalog](../06-api/endpoint-catalog.md) ҳамоҳанг.
5. **Audit** ба ҳар mutate/ledger post (movement, PR, PO, GRN, invoice, payment)
   ([audit](../03-domains/audit.md)).
6. **RBAC + SoD** пурра: [permissions-matrix](../02-product/permissions-matrix.md)
   `inventory.*`/`procurement.*` пур ва тестшуда; SoD enforced.
7. **Events** (`stock.*`, `po.*`, `grn.*`, `invoice.*`) эмит ва документиронидашуда
   ([event-architecture](../04-architecture/event-architecture.md),
   [websocket-events](../06-api/websocket-events.md)).
8. **Cross-domain rule** риоя: procurement→inventory танҳо service+event (arch-тест сабз).
9. **web-dashboard** экранҳо (§8) кор мекунанд, responsive, TJ+RU.
10. **Reconciliation + reorder jobs** (Celery Beat) фаъол.
11. **Docs синхрон:** [warehouses-inventory](../03-domains/warehouses-inventory.md),
    [procurement](../03-domains/procurement.md), [invariants](../05-data/invariants.md),
    [status-transitions](../05-data/status-transitions.md) бо реализатсия мувофиқ; Assumptions/Open Q навшуда.
12. **Demo (stage):** receipt → balance → issue(cost→project) → count → PR → approve → PO → GRN →
    invoice → 3-way match → supplier payment → reversal — end-to-end.

---

## 14. Cross-links

- Домен: [warehouses-inventory](../03-domains/warehouses-inventory.md) · [procurement](../03-domains/procurement.md) · [suppliers](../03-domains/suppliers.md) · [construction](../03-domains/construction.md) · [imports-exports](../03-domains/imports-exports.md)
- Data: [entity-catalog](../05-data/entity-catalog.md) · [invariants](../05-data/invariants.md) · [status-transitions](../05-data/status-transitions.md) · [indexing-strategy](../05-data/indexing-strategy.md) · [migration-strategy](../05-data/migration-strategy.md)
- API: [endpoint-catalog](../06-api/endpoint-catalog.md) · [errors](../06-api/errors.md) · [concurrency](../06-api/concurrency.md) · [idempotency](../06-api/idempotency.md) · [websocket-events](../06-api/websocket-events.md)
- Product: [permissions-matrix](../02-product/permissions-matrix.md) · [user-roles](../02-product/user-roles.md) · [business-rules](../02-product/business-rules.md) · [product-map](../02-product/product-map.md)
- Security: [threat-model](../08-security/threat-model.md) · [audit-policy](../08-security/audit-policy.md) · [file-security](../08-security/file-security.md)
- Reference (ledger pattern): [payments](../03-domains/payments.md)
- Roadmap: [master-roadmap](./master-roadmap.md) · [12-roadmap](./) · Related Operations: Phase 7 (Construction), Phase 9 (BI)
