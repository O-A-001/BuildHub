# Procurement — домени таъминот/харид (снабжение)

> Домени BuildHub Operations — раванди пурраи **Procure-to-Pay**: аз дархости дохилии харид то пардохт ба таъминкунанда.
> Занҷир: **PurchaseRequest → Approval → RFQ → SupplierQuote → Comparison → PurchaseOrder → Delivery → GoodsReceipt → SupplierInvoice → Payment.**
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст.

> ⚠️ **PHASE — Operations (Phase 2), НЕ MVP (Phase 1 Core).**
> Ин домен ба бахши **E. Warehouse / Procurement** тааллуқ дорад ва дар [../02-product/product-map.md](../02-product/product-map.md) ва [../02-product/modules.md](../02-product/modules.md) ҳамчун **Future / Operations** нишонгузорӣ шудааст. Он бо `inventory` (Materials Catalog + Warehouse/Stock) зич алоқаманд аст ва **бе онҳо кор намекунад**. Ин ҳуҷҷат тарҳи домен аст, на ваъдаи MVP. Занҷири минималии `PurchaseOrder → GoodsReceipt` метавонад барвақттар омада бошад (ниг. [../02-product/user-roles.md](../02-product/user-roles.md) — "Procurement/PO дар MVP ба таври асосӣ"), вале **RFQ, quote comparison, supplier invoice, 3-way match ва supplier performance** = Operations. Ихтилоф → Open Question **O-PROC-1**.

Ҳуҷҷатҳои алоқаманд:
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) (бахши 7 — Анбор ва таъминот)
- Materials Catalog + Warehouse/Stock (StockMovement, MaterialIssue) → [./inventory.md](./warehouses-inventory.md)
- Property (destination-и таҳвил: Project/Building) → [./properties.md](./properties.md)
- Company/Branch (tenant) → [./companies.md](./companies.md) · Users/Roles → [./accounts-memberships.md](./accounts-memberships.md)
- Пул/ledger (муқоиса бо customer payment) → [./payments.md](./payments.md) · Contracts → [./contracts.md](./contracts.md)
- Rollҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Architecture → [../04-architecture/architecture-overview.md](../04-architecture/system-context.md)
- Threats → [../08-security/threat-model.md](../08-security/threat-model.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Journey J-05 (Procurement) → [../02-product/user-journeys.md](../02-product/user-journeys.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md) · ADR → [../14-decisions/](../14-decisions/)

---

## 1. Purpose

Домени **Procurement** тамоми чархаи харидро (procure-to-pay) идора мекунад: аз лаҳзае, ки майдони сохтмон (foreman/PM) ба масолеҳ эҳтиёҷ дорад, то лаҳзае, ки таъминкунанда (Supplier) пардохт мегирад. Ҳадафи асосӣ — **назорати харҷ, шаффофият ва separation-of-duties (SoD)**: касе ки дархост мекунад ≠ касе ки тасдиқ мекунад ≠ касе ки молро қабул мекунад ≠ касе ки пардохт мекунад.

Ин домен ҷавобгар аст барои:
- **PurchaseRequest (PR)** — дархости дохилии харид бо approval аз рӯи threshold/budget.
- **RFQ + SupplierQuote + Comparison** — гирифтани нарх аз якчанд Supplier ва интихоби беҳтарин (competitive sourcing).
- **PurchaseOrder (PO)** — фармоиши расмии ҳуқуқӣ ба Supplier бо нарх ва миқдори қатъӣ.
- **GoodsReceipt (GRN)** — қабули воқеии мол, коркарди партиал/оверу/андер delivery ва rejected goods.
- **SupplierInvoice** + **3-way match** (PO ↔ GRN ↔ Invoice) ва price variance.
- **Supplier payment** — сабти пардохт ба таъминкунанда ҳамчун ledger-и **immutable** (ҷудо аз customer payment).
- **Supplier master data + performance** — реестри таъминкунандагон ва баҳодиҳии кор (on-time, quality, price).

Ин домен **ҷавобгар нест** барои:
- Тавозуни анбор ва номенклатура (Materials Catalog, `StockMovement` ledger) → [./inventory.md](./warehouses-inventory.md). Procurement фақат `StockMovement(type=receipt)`-ро **тавлид** мекунад, тавозунро худ нигоҳ намедорад.
- Смета/estimate ва Budget-и лоиҳа (construction) — Procurement танҳо **budget check** мекунад, budget-ро намесозад.
- Пудратчиён/акты корӣ (Contractor ≠ Supplier — ниг. §4) → construction.
- Customer payment/ledger (фурӯши Unit) → [./payments.md](./payments.md).

---

## 2. Scope

**In scope (тарҳи домен, Operations phase):**
- Supplier master (CRUD, статус, категория, шартҳои пардохт) + supplier performance (derived).
- PurchaseRequest (header+lines) бо approval flow аз рӯи amount threshold ва budget check.
- RFQ ба ≥1 Supplier, SupplierQuote (воридкунии дастӣ ё portal-и оянда), Comparison (side-by-side), award.
- PurchaseOrder (header+lines) бо approval, currency (TJS/USD), optimistic locking, revision.
- GoodsReceipt: partial/over/under delivery, tolerance, accepted/rejected qty, return-to-supplier.
- SupplierInvoice + 3-way match + price variance detection.
- Supplier payment ledger (immutable, reversal, currency-aware).
- Events, audit, permissions, tenant isolation.

**Out of scope (ин домен):**
- Materials Catalog, UoM, Warehouse balance, `StockMovement` engine → [./inventory.md](./warehouses-inventory.md).
- Supplier self-service portal (Supplier login/quote submission) — **Future (basic)**, ниг. [../02-product/user-roles.md](../02-product/user-roles.md).
- Kreditur/дебитор ledger-и пурраи муҳосибӣ (AP aging пешрафта), reconciliation бо банк — **NOT IN MVP/Ops-lite**, future accounting.
- Own payment gateway / бонк-интеграция — future (ниг. [../13-future/](../13-future/)).
- Тендер-и мураккаб (multi-round, e-auction), auto-scoring-и AI supplier — Intelligence phase.

---

## 3. Actors

| Actor (роль код) | Тавсиф | Муносибат бо Procurement |
|---|---|---|
| `foreman` / `project_manager` | майдон/лоиҳа — оғозгари эҳтиёҷ | `request.create`, `request.submit` (scope: project) |
| `procurement` (Procurement Manager, снабженец) | масъули харид | `rfq.*`, `quote.*`, `po.create/send`, `supplier.*`, `invoice.match` |
| Approver — `company_admin` / роҳбари молия | тасдиқи PR/PO аз рӯи threshold | `request.approve`, `po.approve` (SoD: ≠ creator) |
| `warehouse` (Warehouse Keeper, кладовщик) | қабули воқеии мол | `grn.create/post` (тавлиди StockMovement receipt) |
| `accountant` (Finance) | пардохти таъминкунанда | `invoice.approve`, `payment.create/reverse` |
| `company_admin` | админи ширкат (Tenant) | ҳама амалҳо + config-и threshold/tolerance |
| `supplier` (External) | таъминкунанда бо portal | **Future** — фақат дидани PO/quote-и худ; дар Ops-lite portal нест, сабти дохилӣ (§14) |
| Super-admin (platform) | оператори платформа | **фақат** metadata/support, бе дастрасии контенти tenant (ниг. [../08-security/threat-model.md](../08-security/threat-model.md)) |
| System (Celery/event) | budget check, variance calc, performance rollup | тавассути service layer |

Rollҳои дақиқ ва scope → [../02-product/user-roles.md](../02-product/user-roles.md). Тақсими нақшҳо (requester → approver → receiver → payer) принсипи **separation-of-duties** аст (§8, §14).

---

## 4. Definitions

Манбаи ягона → [../GLOSSARY.md](../GLOSSARY.md) (бахши 7).

| Термин | Русӣ | Маъно (қатъӣ) |
|---|---|---|
| **Supplier** | поставщик | Ташкилот/шахсе, ки **мол/масолеҳ** медиҳад. Тарафи RFQ/PO. |
| **Contractor** | подрядчик | Ташкилот/шахсе, ки **кор** иҷро мекунад (сохтмон). **≠ Supplier** — construction домен. |
| **PurchaseRequest (PR)** | заявка на закупку | Дархости дохилии харид — оғози раванд. Метавонад Approval талаб кунад. |
| **RFQ** | запрос цен (ЗКП) | Request for Quotation — дархости нарх аз якчанд Supplier пеш аз PO. |
| **SupplierQuote** | коммерческое предложение | Ҷавоби нархи як Supplier ба RFQ. |
| **Comparison** | сравнение предложений | Муқоисаи side-by-side-и quote-ҳо ва интихоб (award). Асосан view + award record. |
| **PurchaseOrder (PO)** | заказ поставщику | Фармоиши расмии ҳуқуқии харид ба **як** Supplier бо номгӯй/миқдор/нарх. |
| **Delivery** | поставка / накладная | Расонидани воқеии мол аз ҷониби Supplier; сабт ҳамчун GoodsReceipt (delivery note рӯйхат мешавад). |
| **GoodsReceipt (GRN)** | приход / приёмка | Ҳуҷҷати қабули мол ба Warehouse; `StockMovement(type=receipt)` месозад. |
| **SupplierInvoice** | счёт поставщика | Ҳисобномаи Supplier барои мол/хизмат; асоси пардохт. |
| **3-way match** | трёхстороннее сопоставление | Мутобиқати PO ↔ GRN ↔ Invoice (миқдор + нарх) пеш аз тасдиқи пардохт. |
| **Price variance** | отклонение цены | Фарқи нарх (PO vs Invoice ё estimate vs PO) берун аз tolerance. |
| **Threshold** | порог согласования | Ҳадди маблағ, ки аз он approval/RFQ ҳатмӣ мешавад. |
| **Budget check** | контроль бюджета | Санҷиши маблағи committed нисбат ба budget/смета-и лоиҳа. |
| **Supplier performance** | оценка поставщика | Метрикаи derived: on-time, quality, price, lead-time. |

**Фарқҳои калидӣ:**
- **PR ≠ PO:** PR = ниёзи дохилӣ (ҳанӯз ҳеҷ уҳдадории ҳуқуқӣ). PO = уҳдадории ҳуқуқӣ ба Supplier. Як PR метавонад ба якчанд PO табдил ёбад (тақсим байни Supplier-ҳо).
- **RFQ ≠ PO:** RFQ = дархости нарх (уҳдадорӣ надорад). PO = award-и ниҳоӣ.
- **GoodsReceipt ≠ Invoice:** GRN = факти физикии қабул (миқдор). Invoice = талаби пул. Онҳо мустақил меоянд ва бо 3-way match мутобиқ мешаванд.
- **Supplier payment ≠ Customer payment:** ду ledger-и **ҷудогона**. Ин ҷо — пул **берун** меравад (AP). [./payments.md](./payments.md) — пул **дарун** меояд (AR). Ҳарду immutable/ledger-like, вале объектҳои ҷудо.

---

## 5. Data model

> Store: PostgreSQL, shared DB + shared schema. Ҳар сатр `company_id` дорад (tenant scope). ID = UUID. **Money = Decimal, currency-aware** (default `TJS` сомонӣ, `USD` supported; НЕ float). Optimistic locking = `row_version`. Каталоги пурра → [../05-data/entity-catalog.md](../05-data/entity-catalog.md).
>
> Backend Django app = **`inventory`** (procurement subdomain дар ҳамин app; ниг. [../02-product/product-map.md](../02-product/product-map.md) §7). Ҷудо кардани `procurement` ба app-и алоҳида → Open Question **O-PROC-2**. Permission namespace = `procurement.*`.

### 5.1 `Supplier` (jadval: `procurement_supplier`)

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope; index; **ҳамеша** дар filter |
| `code` | varchar(32) | ҳа | коди дохилӣ; unique per `company_id` агар пур |
| `name` | varchar(255) | не | номи кории намоиш |
| `legal_name` | varchar(255) | ҳа | номи расмӣ (барои PO/contract) |
| `tax_id` (ИНН) | varchar | ҳа | unique per `company_id` агар пур (§11) |
| `category` | enum `SupplierCategory` | ҳа | `MATERIALS`\|`EQUIPMENT`\|`SERVICES`\|`MIXED` |
| `status` | enum `SupplierStatus` | не | ниг. §7; default `PENDING` |
| `default_currency` | enum `Currency` | не | `TJS`\|`USD`; default аз ширкат |
| `payment_terms_days` | int | ҳа | муҳлати пардохт (net days), масалан 14/30 |
| `rating` | decimal(3,2) | ҳа | derived аз performance (§7.5), read-only |
| `contacts` | JSONB / 1..N | ҳа | phone/email/шахси тамос (E.164 барои phone) |
| `notes` | text | ҳа | |
| `row_version` | int | не | optimistic locking |
| `created_at` / `updated_at` | timestamptz | не | |
| `created_by` / `updated_by` | FK→User | ҳа | |

### 5.2 `PurchaseRequest` (jadval: `procurement_purchase_request`) — header

| Field | Type | Null | Қоида |
|---|---|---|---|
| `id` | UUID | не | |
| `company_id` | FK→Company | не | tenant scope |
| `branch_id` | FK→Branch | ҳа | scope |
| `pr_number` | varchar(32) | не | human, unique per `company_id` (sequence) |
| `project_id` | FK→Project | ҳа | destination-и эҳтиёҷ (→ [./properties.md](./properties.md)) |
| `warehouse_id` | FK→Warehouse | ҳа | анбори ҳадаф (→ inventory) |
| `requested_by` | FK→User | не | оғозгар (foreman/PM) |
| `status` | enum `PRStatus` | не | §7.1; default `DRAFT` |
| `priority` | enum | ҳа | `LOW`\|`NORMAL`\|`HIGH`\|`URGENT` |
| `needed_by_date` | date | ҳа | санаи эҳтиёҷ |
| `estimated_total` | decimal(18,2) | ҳа | Σ line estimates (derived) |
| `currency` | enum `Currency` | не | арзиши баҳодиҳӣ |
| `budget_line_ref` | varchar/FK | ҳа | пайванд ба смета/budget (§6, Assumption) |
| `reason` | text | ҳа | асос |
| `approved_by` | FK→User | ҳа | тасдиқкунанда (SoD ≠ requested_by) |
| `approved_at` | timestamptz | ҳа | |
| `reject_reason` | text | ҳа | агар REJECTED |
| `row_version` | int | не | |
| `created_at`/`updated_at` | timestamptz | не | |

### 5.3 `PurchaseRequestLine` (jadval: `procurement_pr_line`)

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `pr_id` | FK→PurchaseRequest | index |
| `company_id` | FK | tenant scope (denormalized) |
| `material_id` | FK→Material | nullable — агар аз каталог (→ inventory) |
| `description` | varchar | required агар `material_id` null (мавод/хизмати off-catalog) |
| `uom` (воҳиди ченак) | varchar/FK | воҳид (шт/м²/т/…) — аз material ё дастӣ |
| `qty` | decimal(18,3) | > 0 |
| `estimated_unit_price` | decimal(18,4) | ҳа; барои budget/threshold |
| `line_total` | decimal(18,2) | derived = qty × estimated_unit_price |
| `notes` | varchar | |

### 5.4 `RFQ` (jadval: `procurement_rfq`) + `RFQInvite` + `RFQLine`

`RFQ` (header):

| Field | Type | Қоида |
|---|---|---|
| `id` / `company_id` | UUID / FK | tenant scope |
| `rfq_number` | varchar(32) | unique per company |
| `pr_id` | FK→PurchaseRequest | манбаъ (nullable агар ad-hoc) |
| `status` | enum `RFQStatus` | §7.2 |
| `issued_at` | timestamptz | вақти ирсол ба Supplier-ҳо |
| `quote_due_date` | date | муҳлати қабули quote |
| `currency` | enum `Currency` | асосии муқоиса (нархи дигар currency → convert барои муқоиса, §6) |
| `notes` | text | шартҳо (delivery, terms) |

`RFQInvite` (RFQ 1—N Supplier): `{id, rfq_id, supplier_id, status: INVITED|RESPONDED|DECLINED, sent_at}`.

`RFQLine` (аз PR lines): `{id, rfq_id, material_id/description, uom, qty}`.

### 5.5 `SupplierQuote` (jadval: `procurement_supplier_quote`) + `SupplierQuoteLine`

`SupplierQuote` (header — ҷавоби **як** Supplier):

| Field | Type | Қоида |
|---|---|---|
| `id` / `company_id` | UUID / FK | tenant scope |
| `rfq_id` | FK→RFQ | |
| `supplier_id` | FK→Supplier | unique per `(rfq_id, supplier_id)` — як quote per supplier per RFQ (revision → нав) |
| `status` | enum `QuoteStatus` | §7.3 |
| `currency` | enum `Currency` | арзиши quote |
| `valid_until` | date | муҳлати эътибори нарх |
| `delivery_lead_time_days` | int | муҳлати таҳвил |
| `payment_terms_days` | int | шартҳои пардохт |
| `total` | decimal(18,2) | derived Σ line |
| `file_id` | FK→FileObject | скан/PDF-и таклиф (private bucket, §14) |
| `submitted_at` | timestamptz | |

`SupplierQuoteLine`: `{id, quote_id, rfq_line_id, unit_price(18,4), qty_available, uom, line_total, note}`.

### 5.6 `QuoteAward` (jadval: `procurement_quote_award`) — натиҷаи Comparison

Comparison асосан **view** аст (side-by-side-и quote-ҳо), вале **қарори award** сабт мешавад барои audit ва traceability:

| Field | Type | Қоида |
|---|---|---|
| `id` / `company_id` | UUID / FK | |
| `rfq_id` | FK→RFQ | |
| `selected_quote_id` | FK→SupplierQuote | ғолиб |
| `awarded_by` | FK→User | |
| `reason` | text | **ҳатмӣ** агар ғолиб ≠ арзонтарин (justification, §6) |
| `criteria_snapshot` | JSONB | вазни price/lead-time/rating дар лаҳзаи қарор |
| `awarded_at` | timestamptz | |

> Award метавонад RFQ-ро байни якчанд Supplier тақсим кунад (line-level award) — ниг. §12.

### 5.7 `PurchaseOrder` (jadval: `procurement_purchase_order`) + `PurchaseOrderLine`

`PurchaseOrder` (header — уҳдадории ҳуқуқӣ ба **як** Supplier):

| Field | Type | Null | Қоида |
|---|---|---|---|
| `id` / `company_id` | UUID / FK | не | tenant scope |
| `po_number` | varchar(32) | не | human, unique per company |
| `supplier_id` | FK→Supplier | не | статус бояд `ACTIVE` (BR-PROC-04) |
| `branch_id` | FK→Branch | ҳа | scope |
| `rfq_id` / `pr_id` | FK | ҳа | пайванд ба манбаъ (traceability) |
| `status` | enum `POStatus` | не | §7.4; default `DRAFT` |
| `currency` | enum `Currency` | не | арзиши PO (як currency барои як PO) |
| `order_date` | date | ҳа | |
| `expected_delivery_date` | date | ҳа | |
| `ship_to_warehouse_id` | FK→Warehouse | ҳа | ҷои таҳвил (→ inventory) |
| `ship_to_project_id` | FK→Project | ҳа | destination |
| `payment_terms_days` | int | ҳа | |
| `subtotal` | decimal(18,2) | не | Σ line |
| `tax_amount` | decimal(18,2) | не | андоз (агар татбиқшаванда) |
| `total` | decimal(18,2) | не | subtotal + tax |
| `approved_by` | FK→User | ҳа | SoD ≠ creator (BR-PROC-05) |
| `approved_at` | timestamptz | ҳа | |
| `revision` | int | не | версияи PO (амандмент, §12) |
| `row_version` | int | не | optimistic locking |
| `created_by`/`created_at`/`updated_at` | | | |

`PurchaseOrderLine`:

| Field | Type | Қоида |
|---|---|---|
| `id` / `company_id` | UUID / FK | |
| `po_id` | FK→PurchaseOrder | index |
| `material_id` / `description` | FK / varchar | ҳадди ақал яке |
| `uom` | varchar/FK | воҳиди ченак |
| `ordered_qty` | decimal(18,3) | > 0 |
| `unit_price` | decimal(18,4) | > 0 (нархи қатъии PO) |
| `line_total` | decimal(18,2) | derived |
| `received_qty` | decimal(18,3) | derived Σ GRN accepted (cache) |
| `invoiced_qty` | decimal(18,3) | derived Σ Invoice (cache) |
| `budget_line_ref` | varchar/FK | budget commit (§6) |

### 5.8 `GoodsReceipt` (jadval: `procurement_goods_receipt`) + `GoodsReceiptLine`

`GoodsReceipt` (header — факти қабул):

| Field | Type | Қоида |
|---|---|---|
| `id` / `company_id` | UUID / FK | tenant scope |
| `grn_number` | varchar(32) | unique per company |
| `po_id` | FK→PurchaseOrder | (nullable барои receipt-и бе PO — Assumption) |
| `warehouse_id` | FK→Warehouse | ҷои қабул (→ inventory) |
| `supplier_delivery_note_no` | varchar | рақами накладнаи Supplier (delivery) |
| `received_by` | FK→User | `warehouse` роль |
| `received_at` | timestamptz | |
| `status` | enum `GRNStatus` | §7.6; `DRAFT`→`POSTED`→(`REVERSED`) |
| `notes` | text | |

`GoodsReceiptLine` (муҳимтарин — партиал/овер/rejected):

| Field | Type | Қоида |
|---|---|---|
| `id` / `company_id` | UUID / FK | |
| `grn_id` | FK→GoodsReceipt | |
| `po_line_id` | FK→PurchaseOrderLine | |
| `received_qty` | decimal(18,3) | миқдори воқеан омада |
| `accepted_qty` | decimal(18,3) | ба анбор дохилшаванда (`≤ received_qty`) |
| `rejected_qty` | decimal(18,3) | = received_qty − accepted_qty |
| `reject_reason` | enum `RejectReason` | `DAMAGED`\|`WRONG_ITEM`\|`QUALITY`\|`EXPIRED`\|`OVER_DELIVERY`\|`OTHER` |
| `uom` | varchar/FK | |
| `unit_price_snapshot` | decimal(18,4) | аз PO line (барои arзиши stock) |
| `stock_movement_id` | FK→StockMovement | пайванд (тавлидшуда барои `accepted_qty`), → inventory |

> **Инвариант:** GRN дар `POSTED` барои **ҳар line-и `accepted_qty > 0`** дақиқан **як** `StockMovement(type=receipt, +accepted_qty)` месозад (→ [./inventory.md](./warehouses-inventory.md)). `rejected_qty` **ба анбор дохил намешавад**.

### 5.9 `SupplierInvoice` (jadval: `procurement_supplier_invoice`) + `SupplierInvoiceLine`

| Field | Type | Қоида |
|---|---|---|
| `id` / `company_id` | UUID / FK | tenant scope |
| `supplier_id` | FK→Supplier | |
| `po_id` | FK→PurchaseOrder | (nullable барои invoice-и бе PO) |
| `supplier_invoice_number` | varchar | рақами ҳисобномаи Supplier; unique per `(company_id, supplier_id)` (§11) |
| `invoice_date` / `due_date` | date | |
| `currency` | enum `Currency` | |
| `subtotal` / `tax_amount` / `total` | decimal(18,2) | |
| `status` | enum `InvoiceStatus` | §7.7 |
| `match_status` | enum `MatchStatus` | `NOT_MATCHED`\|`MATCHED`\|`VARIANCE` (§6.3) |
| `file_id` | FK→FileObject | скани ҳисобнома (private bucket) |
| `row_version` | int | optimistic locking |

`SupplierInvoiceLine`: `{id, invoice_id, po_line_id, grn_line_id(nullable), qty, unit_price(18,4), line_total}`.

### 5.10 `SupplierPayment` (jadval: `procurement_supplier_payment`) — **immutable ledger**

| Field | Type | Қоида |
|---|---|---|
| `id` / `company_id` | UUID / FK | tenant scope |
| `supplier_id` | FK→Supplier | |
| `invoice_id` | FK→SupplierInvoice | (nullable барои advance/prepayment) |
| `amount` | decimal(18,2) | > 0; НЕ float |
| `currency` | enum `Currency` | |
| `paid_at` | timestamptz | |
| `method` | enum | `BANK_TRANSFER`\|`CASH`\|`OTHER` |
| `reference` | varchar | рақами платёж/выписка |
| `reversal_of` | FK→SupplierPayment | !=null агар сторно (§6.4) |
| `created_by` | FK→User | `accountant` |
| `created_at` | timestamptz | **immutable** — таҳрир/ҳазф намешавад |

> **Инвариант (BR-PROC-14):** `SupplierPayment` immutable/ledger-like. Ислоҳ = **reversal** (сторно) — сабти нав бо `amount` баробар вале манфӣ-семантикӣ (`reversal_of`), НЕ edit/delete. Мувофиқи BR-090 ва конвенсияи умумии Money.

### 5.11 `SupplierPerformance` — derived (snapshot ё on-the-fly)

Метрикаи баҳодиҳӣ per Supplier (period rollup, Celery Beat — §7.5, §16):

| Метрика | Формула |
|---|---|
| `on_time_delivery_rate` | GRN бо `received_at ≤ expected_delivery_date` ÷ ҳама GRN |
| `quality_acceptance_rate` | Σ `accepted_qty` ÷ Σ `received_qty` |
| `price_variance_avg` | миёнаи |invoice_unit_price − po_unit_price| ÷ po_unit_price |
| `quote_win_rate` | award-ҳо ÷ RFQInvite-ҳо |
| `avg_lead_time_days` | миёнаи (received_at − order_date) |
| `rating` | вазни муштарак → `Supplier.rating` (weight config, Assumption A-PROC-4) |

### 5.12 Enums (ҷамъбаст)

```
Currency         = TJS | USD
SupplierCategory = MATERIALS | EQUIPMENT | SERVICES | MIXED
SupplierStatus   = PENDING | ACTIVE | BLOCKED | ARCHIVED
PRStatus         = DRAFT | SUBMITTED | APPROVED | REJECTED | SOURCING | ORDERED | CLOSED | CANCELLED
RFQStatus        = DRAFT | ISSUED | QUOTING | AWARDED | CLOSED | CANCELLED
QuoteStatus      = DRAFT | SUBMITTED | SELECTED | REJECTED | EXPIRED
POStatus         = DRAFT | PENDING_APPROVAL | APPROVED | SENT | PARTIALLY_RECEIVED | RECEIVED | CLOSED | CANCELLED | ON_HOLD
GRNStatus        = DRAFT | POSTED | REVERSED
InvoiceStatus    = RECEIVED | MATCHED | APPROVED | PARTIALLY_PAID | PAID | DISPUTED | CANCELLED
MatchStatus      = NOT_MATCHED | MATCHED | VARIANCE
RejectReason     = DAMAGED | WRONG_ITEM | QUALITY | EXPIRED | OVER_DELIVERY | OTHER
```

Каталоги ягонаи status → [../05-data/status-transitions.md](../05-data/status-transitions.md).

### 5.13 Relations (ER, соддашуда)

```
Supplier (1) ──────< PurchaseOrder ──< PurchaseOrderLine
   │  (1)                 │  (1)              │ (1)
   ├──< SupplierQuote     ├──< GoodsReceipt   └──< GoodsReceiptLine ──> StockMovement (→ inventory)
   │        (1)           │        (1)                                   (type=receipt, +accepted_qty)
   │         └──< QuoteLine  └──< (delivery note)
   │  (1)                 │  (1)
   ├──< SupplierInvoice ──< InvoiceLine        (3-way match: PO ↔ GRN ↔ Invoice)
   │        (1)
   │         └──< SupplierPayment (immutable ledger, reversal)
   └──  SupplierPerformance (derived)

PurchaseRequest (1) ──< PRLine        RFQ (1) ──< RFQInvite (→ Supplier)
        │ (source)                     │ (1)
        └──> RFQ ──> QuoteAward         └──< RFQLine
```

---

## 6. Business rules

BR-идентификаторҳо ба [../02-product/business-rules.md](../02-product/business-rules.md) синхрон мешаванд (ин ҷо контексти домен). BR-и умумӣ, ки аллакай мавҷуданд: **BR-001** (tenant isolation), **BR-012** (no negative stock), **BR-013** (StockMovement immutable ledger), **BR-022** (Money Decimal/currency), **BR-040** (threshold approval), **BR-060/061** (payment), **BR-080** (large-amount approval), **BR-090** (reversal, not delete).

### 6.1 Threshold ва approval

- **BR-PROC-01** — Ҳар PR/PO бо `estimated_total`/`total` **> threshold-и config-и ширкат** approval-и мақоми болотар талаб мекунад (шабеҳи discount approval BR-040/BR-080). Threshold дар config-и company, на hard-code. Метавонад чандзинагӣ бошад (масалан >10 000 TJS → head; >50 000 → admin).
- **BR-PROC-02** — Аз threshold-и муайян боло, харид **бе RFQ ба ≥N Supplier** (пешфарз N=3) манъ аст (competitive sourcing). Зери threshold — PO мустақим иҷозат (single-source).
- **BR-PROC-03** — Approver **бояд ≠ requester/creator** бошад (separation-of-duties). Худ-approval манъ (BR-PROC-05 барои PO).

### 6.2 Budget check

- **BR-PROC-06** — Ҳангоми **approve-и PR** ва **сохтани PO**, система маблағи **committed** (Σ PO-и кушода + PR-и тасдиқшуда) нисбат ба **budget line/смета-и лоиҳа** санҷида мешавад.
  - Агар committed + нав > budget → **block** (default) ё **warn + override бо reason** (config).
  - Budget манбаъ = construction/finance домен; дар Ops-lite метавонад набошад → check **skip бо warning** (Assumption **A-PROC-2**).

### 6.3 Delivery, variance ва match

- **BR-PROC-07 (partial delivery)** — `Σ received_qty` метавонад аз `ordered_qty` **камтар** бошад дар якчанд GRN; PO дар `PARTIALLY_RECEIVED` мемонад то пур ё то short-close.
- **BR-PROC-08 (over-delivery)** — `Σ accepted_qty > ordered_qty` **фақат** дар доираи **over-tolerance** (config, масалан +5%) иҷозат; берун аз он → line-и GRN ба `reject_reason=OVER_DELIVERY` ё approval-и махсус талаб мекунад.
- **BR-PROC-09 (under/short-close)** — PO line-ро метавон **short-close** кард (масалан Supplier бештар надорад) бо `reason`; боқимонда бекор, PO → `CLOSED`.
- **BR-PROC-10 (rejected goods)** — `rejected_qty` **ба анбор дохил намешавад** (StockMovement фақат барои `accepted_qty`). Мол бармегардад ба Supplier (return-to-supplier) ва аз invoice-и қобили пардохт хориҷ мешавад.
- **BR-PROC-11 (price variance)** — Агар `invoice.unit_price` аз `po.unit_price` берун аз **price-tolerance** (config, масалан ±2%) фарқ кунад → `match_status=VARIANCE`, invoice **hold** ва approval-и Finance талаб мекунад. Ҳамчунин `estimated_unit_price` (PR) vs `unit_price` (PO) ба procurement ҳушдор медиҳад.
- **BR-PROC-12 (3-way match)** — Пеш аз тасдиқи пардохт (`InvoiceStatus=APPROVED`), invoice бояд бо **PO** (нарх) ва **GRN** (миқдори `accepted_qty`) дар доираи tolerance мутобиқ бошад. `invoiced_qty ≤ accepted_qty` (пардохт танҳо барои моли қабулшуда).

### 6.4 Money ва immutability

- **BR-PROC-13** — Ҳама маблағ **Decimal**, currency-aware (default TJS). Як PO/Invoice/Payment = **як currency**. Муқоисаи multi-currency-и quote → convert ба currency-и RFQ бо rate-и сабтшуда (snapshot; rate source → Open Question **O-PROC-4**).
- **BR-PROC-14** — `SupplierPayment` immutable/ledger-like; ислоҳ = **reversal (сторно)**, НЕ edit/delete (BR-090). `GoodsReceipt`-и хато низ = **reversal** (StockMovement-и adjustment/reverse, БР-013), НЕ delete.

### 6.5 Master data ва tenant

- **BR-PROC-04** — PO/RFQ/Quote/Invoice танҳо ба Supplier-и **ҳамон `company_id`** ва `status=ACTIVE` пайваст мешавад. Cross-tenant supplier/stock = **CRITICAL**, манъ (BR-001, §14).
- **BR-PROC-05** — PO-и `total > threshold` бе `approved_by` (≠ creator) ба `SENT` намегузарад.
- **BR-PROC-15** — Supplier бо PO/Invoice-и кушода **hard-delete** намешавад; фақат `BLOCKED`/`ARCHIVED`. `BLOCKED` PO-и нав манъ мекунад, вале уҳдадории мавҷударо бекор намекунад.

---

## 7. Workflow & state

### 7.1 `PurchaseRequest.status`

```
DRAFT ──submit──> SUBMITTED ──approve──> APPROVED ──issue RFQ / create PO──> SOURCING ──> ORDERED ──> CLOSED
   │                  │                                                                        
   │                  └──reject(reason)──> REJECTED ──(edit → resubmit)──> SUBMITTED           
   └──cancel──────────┴───────────────────────────> CANCELLED (terminal)                       
```
- `APPROVED` танҳо бо approver ≠ requester (BR-PROC-03) + budget check (BR-PROC-06).
- Зери threshold: `SUBMITTED → APPROVED` метавонад автоматӣ (config) ё скип.

### 7.2 `RFQ.status`

```
DRAFT ──issue──> ISSUED ──(quote аввал омад)──> QUOTING ──award──> AWARDED ──> CLOSED
  └──cancel───────┴──────────────────────────────┴──────────> CANCELLED (terminal)
```

### 7.3 `SupplierQuote.status`

```
DRAFT ──submit──> SUBMITTED ──(award)──> SELECTED
                      │  └──(quote-и дигар ғолиб)──> REJECTED
                      └──(valid_until гузашт)──> EXPIRED
```

### 7.4 `PurchaseOrder.status` — state table

| Аз \ Ба | DRAFT | PENDING_APPROVAL | APPROVED | SENT | PARTIALLY_RECEIVED | RECEIVED | CLOSED | CANCELLED | ON_HOLD |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| **DRAFT** | — | ✅ (>threshold) | ✅ (≤threshold) | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ⛔ |
| **PENDING_APPROVAL** | ✅ (edit) | — | ✅ approve | ⛔ | ⛔ | ⛔ | ⛔ | ✅ | ✅ |
| **APPROVED** | ⛔ | ⛔ | — | ✅ send | ⛔ | ⛔ | ⛔ | ✅ | ✅ |
| **SENT** | ⛔ | ⛔ | ⛔ | — | ✅ GRN | ✅ GRN(full) | ⛔ | ✅ (агар 0 receipt) | ✅ |
| **PARTIALLY_RECEIVED** | ⛔ | ⛔ | ⛔ | ⛔ | — | ✅ (пур шуд) | ✅ short-close | ⛔ | ✅ |
| **RECEIVED** | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | — | ✅ (invoice+pay пур) | ⛔ | ⛔ |
| **CLOSED** | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | — | ⛔ | ⛔ (terminal) |
| **CANCELLED** | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | — | ⛔ (terminal) |

- `RECEIVED → CLOSED` вақте ҳама invoice matched ва пардохт пурра (ё short-closed).
- `CANCELLED` фақат агар **ягон** GoodsReceipt-и POSTED нест (баъди receipt → reversal лозим, на cancel).

### 7.5 Supplier performance rollup

- Celery Beat-и даврӣ (масалан ҳаррӯза) метрикаро аз GRN/Invoice/Award ҳисоб мекунад ва `Supplier.rating`-ро нав мекунад. On-the-fly барои detail view низ мумкин (§16).

### 7.6 `GoodsReceipt.status`

```
DRAFT ──post──> POSTED ──(хатои қабул)──> REVERSED
```
`POSTED` = атомӣ: барои ҳар line `accepted_qty>0` → `StockMovement(receipt)` + навкунии `PO.received_qty` + арзёбии `PO.status`. `REVERSED` = StockMovement-и reverse (БР-013), НЕ delete.

### 7.7 `SupplierInvoice.status`

```
RECEIVED ──match(3-way)──> MATCHED ──approve──> APPROVED ──pay──> PARTIALLY_PAID ──> PAID
   │            │                                                                      
   │            └──(variance)──> [hold] ──> DISPUTED ──(ҳал)──> MATCHED               
   └──cancel────┴──────────────────────────────────────────> CANCELLED               
```

---

## 8. Permissions

Permission = string `"domain.action"`. RBAC + scope (company/branch/project/own). Матрисаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md). Роль-код → [../02-product/user-roles.md](../02-product/user-roles.md).

| Permission code | Амал | Scope / роль (маъмул) |
|---|---|---|
| `procurement.request.view` | дидани PR | project / branch |
| `procurement.request.create` | сабти PR | project — `foreman`/`project_manager` |
| `procurement.request.submit` | ирсол ба approval | own PR |
| `procurement.request.approve` | тасдиқ/рад-и PR | company/branch — Approver (≠ requester) |
| `procurement.rfq.manage` | RFQ create/issue/close | company — `procurement` |
| `procurement.quote.enter` | воридкунии quote | company — `procurement` |
| `procurement.quote.compare_award` | муқоиса + award | company — `procurement` |
| `procurement.po.view` | дидани PO | branch |
| `procurement.po.create` | сохтани PO | company — `procurement` |
| `procurement.po.approve` | тасдиқи PO (>threshold) | company — Approver (≠ creator) |
| `procurement.po.send` | ирсол ба Supplier | company — `procurement` |
| `procurement.po.cancel` | бекор | company |
| `procurement.grn.create` | қабули мол (GRN) | warehouse/project — `warehouse` |
| `procurement.grn.post` | POSTED (тавлиди StockMovement) | warehouse — `warehouse` |
| `procurement.invoice.view` | дидани invoice | company |
| `procurement.invoice.match` | 3-way match | company — `procurement` |
| `procurement.invoice.approve` | тасдиқи invoice (variance override) | Finance — `accountant` |
| `procurement.payment.create` | сабти пардохт | Finance — `accountant` |
| `procurement.payment.reverse` | сторно | Finance — бо reason + audit |
| `procurement.supplier.view` | реестри Supplier | company |
| `procurement.supplier.manage` | CRUD/block Supplier | company — `procurement`/admin |
| `procurement.performance.view` | метрикаи Supplier | company |
| `procurement.config` | threshold/tolerance/budget-mode | company — `company_admin` |

**SoD-и муҳим:** `request.create` (foreman) ≠ `request.approve`; `po.create` (procurement) ≠ `po.approve` (approver); `grn.post` (warehouse) ≠ `po.create`; `invoice.approve` ≠ `payment.create` ё ҳадди ақал 3-way match. Ин занҷир collusion/fraud-ро душвор мекунад (§14).

---

## 9. API considerations

REST, versioned `/api/v1/`. Unified error envelope, cursor/page pagination, **Idempotency-Key** барои unsafe repeatable (PO create, GRN post, payment), optimistic lock (`If-Match: row_version`). Каталог → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md); хатогиҳо → [../06-api/errors.md](../06-api/errors.md).

| Method + Path | Амал | Эзоҳ |
|---|---|---|
| `GET/POST /api/v1/procurement/suppliers` | реестр/сабт | filter: `status`, `category`, `q` |
| `POST /api/v1/procurement/suppliers/{id}/block` | block/unblock | BR-PROC-15 |
| `GET /api/v1/procurement/suppliers/{id}/performance` | метрика | §5.11 |
| `GET/POST /api/v1/procurement/purchase-requests` | PR list/create | header+lines |
| `POST /api/v1/procurement/purchase-requests/{id}/submit` | ирсол | budget precheck |
| `POST /api/v1/procurement/purchase-requests/{id}/approve` \| `/reject` | тасдиқ/рад | `{reason}`; SoD |
| `POST /api/v1/procurement/rfqs` | RFQ аз PR | `{pr_id, supplier_ids[], quote_due_date}` |
| `POST /api/v1/procurement/rfqs/{id}/issue` | ирсол | status→ISSUED |
| `POST /api/v1/procurement/rfqs/{id}/quotes` | воридкунии quote | per supplier |
| `GET /api/v1/procurement/rfqs/{id}/comparison` | side-by-side | derived view |
| `POST /api/v1/procurement/rfqs/{id}/award` | award | `{selected_quote_id, reason?}` |
| `GET/POST /api/v1/procurement/purchase-orders` | PO list/create | Idempotency-Key |
| `POST /api/v1/procurement/purchase-orders/{id}/approve` \| `/send` \| `/cancel` | status | SoD, `If-Match` |
| `GET .../purchase-orders/{id}/receipts` | GRN-ҳои PO | |
| `POST /api/v1/procurement/goods-receipts` | GRN сабт | lines: received/accepted/rejected |
| `POST /api/v1/procurement/goods-receipts/{id}/post` | POSTED | Idempotency-Key → StockMovement |
| `POST /api/v1/procurement/goods-receipts/{id}/reverse` | сторно | `{reason}` |
| `GET/POST /api/v1/procurement/supplier-invoices` | invoice | |
| `POST .../supplier-invoices/{id}/match` \| `/approve` \| `/dispute` | 3-way / status | variance handling |
| `POST /api/v1/procurement/supplier-payments` | пардохт | Idempotency-Key, immutable |
| `POST /api/v1/procurement/supplier-payments/{id}/reverse` | сторно | `{reason}` |

**Namunaи POST PurchaseOrder (short):**
```json
{
  "supplier_id": "…uuid…",
  "currency": "TJS",
  "expected_delivery_date": "2026-08-10",
  "ship_to_warehouse_id": "…uuid…",
  "ship_to_project_id": "…uuid…",
  "rfq_id": "…uuid…",
  "lines": [
    { "material_id": "…", "uom": "bag", "ordered_qty": "500.000", "unit_price": "42.5000" },
    { "description": "Арматура Ø12 (off-catalog)", "uom": "t", "ordered_qty": "12.000", "unit_price": "9800.0000" }
  ]
}
```

**Namunaи error (price variance hold, short):**
```json
{
  "error": {
    "code": "price_variance_exceeded",
    "message": "Нархи invoice аз PO берун аз tolerance (±2%) фарқ мекунад — тасдиқи Finance лозим.",
    "details": [{ "po_line_id": "…", "po_unit_price": "42.5000", "invoice_unit_price": "45.9000", "variance_pct": "8.0" }],
    "request_id": "req_01H…"
  }
}
```

---

## 10. Events (domain events)

Publish тавассути event bus (outbox pattern; cross-domain фақат бо service + events; ниг. [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)). WS payload → [../06-api/websocket-events.md](../06-api/websocket-events.md). Номҳо ба журнали J-05 мувофиқанд (`procurement.request.created`, `procurement.po.created`, `stock.received`).

| Event | Вақти тавлид | Consumer-и намуна |
|---|---|---|
| `procurement.request.created` | сабти PR | Procurement inbox, Audit |
| `procurement.request.submitted` | ирсол | Approver notification, budget check |
| `procurement.request.approved` / `.rejected` | қарори approver | Requester notification, Sourcing |
| `procurement.rfq.issued` | RFQ→ISSUED | Notifications (Supplier — future portal) |
| `procurement.quote.submitted` | quote ворид | Comparison view refresh |
| `procurement.quote.selected` | award | PO draft prep, дигар quote→REJECTED |
| `procurement.po.created` | PO сохта шуд | Audit, budget commit |
| `procurement.po.approved` / `.sent` | status | Supplier notification, Warehouse (expected) |
| `procurement.po.received` | GRN POSTED (partial/full) | Inventory, PO status, Analytics |
| `stock.received` | StockMovement(receipt) сохта шуд | **Inventory** (тавозун) → [./inventory.md](./warehouses-inventory.md) |
| `procurement.goods_rejected` | rejected_qty > 0 | Return-to-supplier, Supplier performance |
| `procurement.invoice.received` | invoice ворид | 3-way match task |
| `procurement.invoice.variance_flagged` | price/qty variance | Finance notification, hold |
| `procurement.invoice.approved` | matched+approved | Payment eligibility |
| `procurement.payment.recorded` / `.reversed` | пардохт/сторно | Supplier ledger, Audit |
| `procurement.budget_exceeded` | budget check fail | Approver/PM warning |
| `procurement.supplier.blocked` | Supplier BLOCKED | PO guard (BR-PROC-15) |

Event payload: `{event, company_id, actor_id, entity_type, entity_id, request_id, occurred_at, data:{…}}` — минималӣ, бе PII/арзиши ҳассос.

---

## 11. Validation

- **Header/line currency:** ҳама line-и PO/Invoice/Quote бо currency-и header; **як currency per PO** (BR-PROC-13).
- `qty > 0`, `unit_price > 0`, `line_total = qty × unit_price` (Decimal, round-half-up дар сатҳи currency).
- **PR→PO:** `po.supplier.status = ACTIVE` ва `company_id` мувофиқ (BR-PROC-04).
- **RFQ:** ҳадди ақал **1** RFQInvite; агар харид > threshold-и competitive → ≥N invite (BR-PROC-02).
- **SupplierQuote:** unique per `(rfq_id, supplier_id)`; `valid_until ≥ today`.
- **Award reason:** ҳатмӣ агар `selected_quote.total` ≠ min(quotes) (justification, §6.1).
- **GRN line:** `accepted_qty ≤ received_qty`; `rejected_qty = received_qty − accepted_qty`; агар `rejected_qty>0` → `reject_reason` ҳатмӣ.
- **Over-delivery:** `Σ accepted_qty` > `ordered_qty × (1+over_tolerance)` → reject/approval (BR-PROC-08).
- **Invoice:** `supplier_invoice_number` unique per `(company_id, supplier_id)`; `invoiced_qty ≤ accepted_qty` (3-way, BR-PROC-12).
- **Price variance:** |invoice_unit_price − po_unit_price| ÷ po_unit_price > price_tolerance → `match_status=VARIANCE` (BR-PROC-11).
- **Payment:** `amount > 0`; Σ payment (net reversal) ≤ invoice.total (агар invoice-based); currency = invoice.currency.
- `row_version` mismatch дар PATCH/approve → `409 precondition_failed` (optimistic lock).
- **Idempotency-Key** барои PO create, GRN post, payment create — такрор → як натиҷа.

---

## 12. Edge cases

- **Як PR → якчанд PO** — line-ҳои PR байни Supplier-ҳои гуногун тақсим (best price per line). PR → `ORDERED` вақте ҳама line PO гирифт.
- **Line-level award** — RFQ метавонад як line-ро ба Supplier A, дигарро ба B диҳад (split award); ҳар кадом PO-и алоҳида.
- **Partial delivery дар якчанд GRN** — ҷамъи `accepted_qty` дар GRN-ҳои сершумор; PO дар `PARTIALLY_RECEIVED` то пур; ҳар GRN StockMovement-и худ.
- **Over-delivery** — берун аз tolerance: warehouse метавонад қабул кунад (accept) бо approval, ё ба `reject_reason=OVER_DELIVERY` рад кунад; over-accepted ба invoice таъсир мерасонад (3-way).
- **Under-delivery / short-close** — Supplier камтар дод ва бештар нахоҳад дод → `po.short_close` бо reason; боқимонда бекор, PO → `CLOSED`.
- **Rejected goods (брак)** — `rejected_qty` ба анбор **не**; сабти return-to-supplier; агар Supplier аллакай invoice дод → credit note/dispute (BR-PROC-10, §7.7 DISPUTED).
- **Price variance дар invoice** — invoice `VARIANCE` → hold; Finance ё нархи PO-ро (амандмент, revision++) қабул мекунад ё invoice-ро dispute мекунад.
- **PO amendment** — баъди `SENT` тағйири нарх/миқдор → `revision++` + re-approval агар аз threshold боло; snapshot-и кӯҳна дар audit.
- **GRN хато (нодуруст POSTED)** — `reverse` (StockMovement-и reverse), НЕ delete (BR-013); баъд GRN-и дуруст.
- **Duplicate supplier invoice** — ҳамон `supplier_invoice_number` → `409 conflict` (пешгирии дупликат/fraud).
- **Advance payment (пешпардохт)** — `SupplierPayment` бе `invoice_id` иҷозат; баъдтар бо invoice reconcile (Open Question **O-PROC-5**).
- **Multi-currency quote comparison** — quote-и USD ва TJS → convert ба currency-и RFQ бо rate-и snapshot барои муқоисаи одилона.
- **Supplier blocked дар мобайн** — PO-и кушода идома, вале PO/RFQ-и **нав** манъ (BR-PROC-15).
- **Budget нест (Ops-lite)** — budget check skip + warning event (`procurement.budget_exceeded` намеояд, вале log), Assumption A-PROC-2.

---

## 13. Failure scenarios

| Ҳолат | Рафтор | Коҳиш |
|---|---|---|
| GRN post: StockMovement нашуд (inventory нест) | tx rollback, GRN дар `DRAFT` мемонад | атомӣ tx; inventory dependency ҳатмӣ; retry |
| Event bus нафиристод (`stock.received`) | DB tx иҷро, event dead-letter | **outbox pattern** + retry (event-architecture) |
| Race: ду GRN ҳамзамон барои ҳамон PO | `received_qty` бо row lock (`SELECT FOR UPDATE`) навсозӣ | DB row lock + optimistic `row_version` |
| Idempotency: PO create такрор (network retry) | ҳамон PO бармегардад, дубликат нест | Idempotency-Key store |
| Payment: сторно баъди аллакай reversed | `409` — reversal-и такрорӣ манъ | invariant: як reversal per payment |
| Budget source (construction) дастнорас | check skip + warning (config) ё block | graceful degrade, Assumption A-PROC-2 |
| File (quote/invoice скан) storage down | сабт идома, `file_id` null | retry (Celery), «баъдтар бор кунед» |
| Cross-tenant supplier дар query | **CRITICAL** блок дар manager/middleware | tenant-scoped base manager, тест §17 |
| Currency mismatch (line ≠ header) | `422 validation_error` | serializer + DB CHECK |

---

## 14. Security

Procurement дорои **fraud-surface-и баланд** (пул берун меравад, collusion бо Supplier мумкин). Модели таҳдид → [../08-security/threat-model.md](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL)** — ҳар query бо `company_id` аз tenant-scoped base manager. Cross-tenant Supplier/PO/Stock reach = манъи қатъӣ + тест-и махсус (§17). BR-001.
- **Separation-of-duties (SoD)** — requester ≠ approver (BR-PROC-03), PO creator ≠ approver (BR-PROC-05), warehouse receiver ≠ PO creator, invoice approver ≠ payment creator. Ин занҷир анти-fraud асосӣ аст.
- **3-way match ҳамчун назорат** — пардохт танҳо барои моли воқеан қабулшуда бо нархи мувофиқашуда (BR-PROC-12) — пешгирии пардохти шарбеҳ/фиктивӣ.
- **Threshold & audit** — ҳар approval/override (budget, variance, over-delivery) бо `reason` + audit (§15). Override-и variance = event `invoice.variance_flagged` + сабти approver.
- **Immutable ledger** — `SupplierPayment` ва `StockMovement` immutable; ислоҳ = reversal бо reason (BR-PROC-14) — traceability-и пурраи пул.
- **File security** — quote/invoice/delivery-note скан дар **private bucket** (MinIO/S3) + signed URL; **authorization ПЕШ аз signing**; TTL-и кӯтоҳ. PII/нархи ҳассос дар log/event набошад.
- **Supplier bank details** — реквизити пардохти Supplier ҳассос; тағйири он audit + огоҳии Finance (пешгирии BEC/invoice fraud — тағйири счёт). Open Question **O-PROC-6**.
- **Supplier portal (future)** — Supplier фақат PO/quote-и **худ**-ро мебинад (row-level, `supplier_id` = own); ҳеҷ дастрасӣ ба Supplier-и дигар ё контенти дохилӣ.
- **Rate-limit/export** — export-и реестри Supplier/нарх → audit + rate-limit (exfiltration).

---

## 15. Audit

Append-only `audit_log` (ниг. context). Ҳар амали Procurement сабт мешавад:

- **Амалҳо:** PR create/submit/approve/reject; RFQ issue; quote enter/award (+reason); PO create/approve/send/cancel/amend (revision); GRN create/post/reverse; invoice match/approve/dispute; payment create/reverse; supplier create/update/block; config change (threshold/tolerance).
- **Fields:** `actor`, `company`, `branch`, `role`, `action`, `entity_type` (PurchaseOrder/GoodsReceipt/…), `entity_id`, `old`, `new`, `reason`, `request_id`, `ip`, `user_agent`, `ts`, `source`.
- **`reason` ҳатмӣ** барои: reject, award-и ≠ arzonтарин, over-delivery accept, variance override, budget override, GRN reverse, payment reverse, supplier block, PO amendment.
- Audit **immutable** (ledger-like); таҳрир/ҳазф намешавад.

---

## 16. Performance

- **Index-ҳо:** `(company_id, status)` дар PR/PO/Invoice; `(company_id, supplier_id)`; `(po_id)` дар PO line/GRN; `(company_id, supplier_invoice_number, supplier_id)` unique; partial unique `(company_id, tax_id) WHERE tax_id IS NOT NULL`; GIN/trigram барои search `q`.
- **Derived cache:** `received_qty`/`invoiced_qty` дар PO line ҳамчун counter cache (event-driven), на per-request Σ — пешгирии N+1.
- **Comparison view:** side-by-side-и quote-ҳо бо prefetch quote+line; convert-и currency дар query, на per-row.
- **Supplier performance:** Celery Beat rollup (§7.5) ба ҷадвали snapshot; detail view метавонад on-the-fly, вале dashboard аз snapshot (гарон нест).
- **GRN post:** атомӣ бо `SELECT FOR UPDATE` дар PO line (race-и партиал); StockMovement batch агар чанд line.
- **Excel import** (supplier/material) — Celery, batch, transaction per chunk (шабеҳи Client import).

---

## 17. Testing

- **Tenant isolation (муҳимтарин):** Supplier/PO/GRN/Payment-и Company A аз context-и Company B ҳатто бо ID-и мустақим **дастрас нест**.
- **SoD:** requester наметавонад PR-и худро approve кунад; PO creator наметавонад approve кунад; тестҳои manzu.
- **Threshold:** > threshold → approval ҳатмӣ; > competitive threshold → RFQ бо ≥N supplier ҳатмӣ.
- **Budget check:** committed + нав > budget → block/warn (config); override бо reason сабт.
- **Delivery variants:** partial (чанд GRN), over (tolerance + reject), under (short-close), rejected goods (StockMovement фақат accepted).
- **3-way match:** invoice бе GRN мувофиқ → hold; `invoiced_qty > accepted_qty` → reject; price variance > tolerance → VARIANCE.
- **Immutability:** payment/GRN edit манъ; reversal сабти нав месозад; reversal-и такрорӣ → 409.
- **Idempotency:** PO create / GRN post / payment такрор → як натиҷа.
- **Optimistic lock:** PATCH/approve-и параллел → 409.
- **StockMovement integration:** GRN POSTED дақиқан `+accepted_qty` receipt месозад ва `stock.received` тавлид мекунад (→ inventory тавозун).
- **Money:** Decimal round, currency mismatch reject, multi-currency quote convert.

---

## 18. Risks

| Risk | Severity | Коҳиш |
|---|---|---|
| Cross-tenant supplier/PO/stock leak | **CRITICAL** | tenant-scoped manager + middleware + тест §17 (BR-001) |
| Procurement fraud (collusion, fiktivӣ invoice) | **High** | SoD-и қатъӣ, 3-way match, immutable ledger, audit + reason, bank-detail change alert |
| Пардохти дукарата / бе receipt | High | 3-way match (BR-PROC-12), Idempotency, `invoiced_qty ≤ accepted_qty` |
| Budget overrun бе назорат | High | budget check дар PR approve + PO create (BR-PROC-06) |
| Stock ↔ Procurement inconsistency | High | атомӣ GRN→StockMovement, outbox, reversal (не delete) |
| Domain dependency ба inventory (нест дар Ops-lite) | Medium | graceful degrade, dependency ошкор (§2), Phase gate |
| Multi-currency нархи нодуруст | Medium | як currency per PO, snapshot rate, convert танҳо барои муқоиса |
| Supplier performance-и ноодилона (data кам) | Low | min-sample threshold пеш аз rating, ҳамчун «indicative» |

---

## 19. Open questions & Assumptions

**Assumptions** (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md)):
- **A-PROC-1** — Procurement (RFQ/comparison/invoice/performance) = Operations phase; занҷири минималии PO→GRN метавонад барвақттар (Ops-lite).
- **A-PROC-2** — Budget check метавонад graceful degrade кунад агар construction/finance budget ҳанӯз набошад (skip + warning).
- **A-PROC-3** — Supplier payment ledger-и **ҷудо** аз customer payment ([./payments.md](./payments.md)); reconciliation-и муҳосибӣ = future.
- **A-PROC-4** — Вазни метрикаи `Supplier.rating` (price/quality/on-time) config-и ширкат; формула ҳанӯз финалӣ нест.
- **A-PROC-5** — GoodsReceipt/Invoice **бе PO** дар ҳолати истисноӣ иҷозат (маводи фаврӣ), вале тавсия нест.

**Open questions** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):
- **O-PROC-1** — Ихтилофи scope: user-roles «PO дар MVP ба таври асосӣ» vs product-map «Future». Кадом slice воқеан дар Phase 1? → тасдиқи product.
- **O-PROC-2** — `procurement` app-и алоҳида ё зерсистемаи `inventory`? (product-map ҳозир `inventory`).
- **O-PROC-3** — Supplier vs Contractor: як модели `Partner`/`Counterparty` бо навъ, ё ду ҷадвали ҷудо? (мувофиқ бо GLOSSARY Q-016).
- **O-PROC-4** — Манбаи exchange rate (TJS↔USD) барои муқоисаи multi-currency — дастӣ, config, ё feed?
- **O-PROC-5** — Advance/prepayment ба Supplier ва reconcile бо invoice-и баъдӣ — механизм?
- **O-PROC-6** — Тағйири реквизити бонкии Supplier: maker-checker (dual approval) лозим аст? (анти-BEC fraud).
- **O-PROC-7** — Threshold/tolerance дар config-и ширкат ё permission-matrix? (шабеҳи discount approval — ниг. J-05 §9.3).

---

## 20. Acceptance criteria

- [ ] Занҷири пурра кор мекунад: PR → approval → RFQ → quote → comparison/award → PO → GRN → invoice → 3-way match → payment.
- [ ] Ҳар сатр `company_id` дорад; ягон query cross-tenant Supplier/PO/GRN/Payment бармегардонад **НЕ** (тест сабз).
- [ ] **SoD:** requester ≠ PR approver; PO creator ≠ PO approver — татбиқ ва тестшуда.
- [ ] Threshold: > threshold → approval; > competitive threshold → RFQ ба ≥N Supplier ҳатмӣ.
- [ ] Budget check дар PR approve + PO create (block/warn + override бо reason).
- [ ] Partial/over/under delivery ва **rejected goods** дуруст: StockMovement фақат барои `accepted_qty` (BR-PROC-10), over берун аз tolerance → reject/approval.
- [ ] GRN POSTED дақиқан `StockMovement(receipt, +accepted_qty)` + `stock.received` тавлид мекунад (→ inventory).
- [ ] Price variance берун аз tolerance → invoice `VARIANCE`/hold + Finance approval; `invoiced_qty ≤ accepted_qty`.
- [ ] Money = Decimal, currency-aware (TJS default); як currency per PO; multi-currency quote convert барои муқоиса.
- [ ] `SupplierPayment` ва GRN immutable; ислоҳ = reversal (сторно), НЕ edit/delete.
- [ ] Idempotency-Key (PO/GRN/payment) ва optimistic lock (`row_version`) кор мекунанд.
- [ ] Supplier performance метрика (on-time, quality, price) ҳисоб ва namoyish мешавад.
- [ ] Ҳар амали муҳим дар `audit_log` бо actor/old/new/**reason**/request_id.
- [ ] Permission-ҳои `procurement.*` (бо SoD-и ҷудо) татбиқ ва тестшуда.
