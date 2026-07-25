# Stock movement — раванди ҳаракати захира (Receipt / Issue / Transfer / Adjustment)

> **Workflow-ҳуҷҷат** (не domain-spec). Ин ҷо **ҷараёни амалиётии end-to-end** -и як ҳаракати
> захира (движение) тасвир мешавад: аз оғозгар (trigger) то posting-и **StockMovement**-и immutable,
> навсозии **StockBalance**, event ва reconciliation. Диққати марказӣ: **приход/отпуск/перемещение/
> корректировка**, **no-negative-stock**, **immutable + reversal (сторно)**, **approval (SoD)** ва **audit**.
>
> Модели пурраи маълумот, enum-ҳо, entity ва қоидаҳои домен → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md)
> (**такрор намекунем — link мекунем**). Ин домен `[Later]` (Phase 2 — Operations) аст; ҳуҷҷат forward-design.
>
> Матни асосӣ — тоҷикӣ (кириллӣ); истилоҳ — English (ҳамон тавре дар код); русӣ дар қавс ҷои фоиданок:
> (приход), (отпуск/списание), (перемещение), (корректировка), (сторно), (остаток), (сверка).

**Domain:** `inventory` · **Layer:** Operations · **Store:** PostgreSQL (shared DB + shared schema, ҳар сатр `company_id`).
**Money/valuation = `Decimal`, currency-aware (default `TJS`, `USD`), ҳеҷ гоҳ `float`** ([ADR-010](../DECISIONS.md)).
**StockMovement = immutable append-only ledger** (мисли Payment) — ислоҳ фақат бо **reversal**, на UPDATE/DELETE.

Ҳуҷҷатҳои алоқаманд:
- Domain spec → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) · Procurement (харид) → [../03-domains/procurement.md](../03-domains/procurement.md) · Project (cost-center) → [../03-domains/properties.md](../03-domains/properties.md) · Finance → [../03-domains/finance.md](../03-domains/finance.md)
- Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Roles → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)
- Invariants → [../05-data/invariants.md](../05-data/invariants.md) (INV-W1..W12) · Indexing → [../05-data/indexing-strategy.md](../05-data/indexing-strategy.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · Idempotency → [../06-api/idempotency.md](../06-api/idempotency.md) · Concurrency → [../06-api/concurrency.md](../06-api/concurrency.md) · WS → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events/outbox → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Background jobs → [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md)
- Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md) · Reports → [../02-product/reports-catalog.md](../02-product/reports-catalog.md) · Threats → [../08-security/threat-model.md](../08-security/threat-model.md)
- Excel import (opening balance) → [../03-domains/imports-exports.md](../03-domains/imports-exports.md) · Approvals → [discount-approval.md](./discount-approval.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose (Мақсади workflow)

Тавсифи **як гардиши пурраи як ҳаракати захира** дар доираи як ширкат (Company/Tenant): аз лаҳзаи
оғоз (қабули мол, дархости майдон, инвентаризатсия, ислоҳи хато) тавассути санҷиши **no-negative**,
**posting-и атомӣ** -и StockMovement + StockBalance, то event ва аудит.

Ин workflow ҷавоб медиҳад:
1. **Кай** ва **чӣ тавр** движение-и `receipt / issue / transfer / adjustment` сохта ва post мешавад.
2. Чӣ тавр **StockBalance** (остаток) ба таври атомӣ бо движение навсозӣ мешавад ва **чаро тавозун ҳеҷ гоҳ дастӣ таҳрир намешавад**.
3. Чӣ тавр **no-negative-stock** (BR-4) тавассути `SELECT FOR UPDATE` ва санҷиши posting таъмин мешавад.
4. Чӣ тавр хато **бекор** мешавад — **reversal/сторно** (BR-2), на delete/edit.
5. Кай **approval (SoD)** лозим аст (adjustment/count/large delta) ва чӣ тавр **idempotency** дубора-приход/дубора-списаниеро пешгирӣ мекунад.

**Хориҷ аз workflow (link, не такрор):**
- Модели entity, enum-ҳои пурра, UoM/conversion, WAC valuation, batch → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) §4–6.
- Харид (Supplier/PurchaseOrder/RFQ/PurchaseRequest) → [../03-domains/procurement.md](../03-domains/procurement.md). Ин ҷо танҳо **GoodsReceipt** ва **референс** ба `purchase_order_id`.
- Проведение в бухучёт (double-entry) → [../03-domains/finance.md](../03-domains/finance.md). Ин ҷо танҳо **valuation** (арзиши анборӣ).
- Excel import-и opening balance → [../03-domains/imports-exports.md](../03-domains/imports-exports.md) (движение-и `opening_balance` танҳо аз import).

---

## 2. Actors (Иштирокчиён)

Роллҳои дақиқ → [../02-product/user-roles.md](../02-product/user-roles.md); permission mapping → §8.

| Actor | Нақш дар workflow |
|---|---|
| **Storekeeper** (кладовщик/анбордор) | сабт ва posting-и receipt/issue/transfer; count-и воқеӣ — амалиёти ҳаррӯза (scope: warehouse) |
| **Warehouse Manager** (мудири анбор) | approve-и adjustment/count/transfer, тасдиқи cancel (reversal), танзими `allow_negative`/min-stock (scope: branch/warehouse) |
| **Procurement officer** | GoodsReceipt аз рӯи PurchaseOrder, `return_to_supplier` (scope: company/branch) |
| **Foreman / Site engineer** (прораб) | MaterialRequest, қабули issue дар майдон (scope: project) |
| **Project Manager** | тасдиқи MaterialRequest, дидани хароҷоти масолеҳ ба project (scope: project) |
| **Company Admin / OWNER** | approve-и adjustment/count-и калон, танзими анбор/UoM, override policy (scope: company) |
| **Accountant** (viewer) | дидани valuation/арзиши анбор — **бе** ҳуқуқи мутатсия (scope: company) |
| **Import operator** | opening_balance тавассути Excel import (scope: company) |
| **System / Celery Beat** | reconciliation (сверка), min-stock detection, transit-SLA alert, outbox dispatch |
| **Procurement service** (system) | event `purchase_order.received` → пешниҳоди GoodsReceipt (draft pre-fill) |

> **SoD (ҷудосозии ваколат):** созандаи **Adjustment/Count** (`create`) **наметавонад** худаш `approve` кунад —
> зидди тавозунсозӣ/фирори мол (fraud). `create ≠ approve`, ба роллҳои гуногун баста (§8, §12,
> [../08-security/threat-model.md](../08-security/threat-model.md)).

---

## 3. Trigger (Оғозгар)

| # | Trigger | Навъи движение | Оғози ҷараён |
|---|---|---|---|
| T1 | Мол ба анбор расид (аз таъминкунанда/PO) | `receipt` (+) | `POST /goods-receipts` → `.../post` |
| T2 | Майдон/лоиҳа масолеҳ талаб/қабул мекунад | `issue` (−) | `POST /material-issues` → `.../post` |
| T3 | Ниёз ба ҳаракат байни ду анбор | `transfer_out`/`transfer_in` | `POST /transfers` → `.../dispatch` → `.../receive` |
| T4 | Ислоҳи фарқи тавозун (излишек/недостача/порча/списание) | `adjustment_in`/`adjustment_out` | `POST /adjustments` → `.../submit`/`.../approve` |
| T5 | Инвентаризатсия — фарқи ҳисоби воқеӣ | `count_in`/`count_out` | `POST /inventory-counts` → `.../post` |
| T6 | Баргардонӣ (аз майдон ба анбор ё ба таъминкунанда) | `return_to_stock`/`return_to_supplier` | `POST /returns` → `.../post` |
| T7 | Ворид кардани тавозуни ибтидоӣ (миграция/setup) | `opening_balance` (+) | Excel import (танҳо `inventory.import`) |
| T8 | Хатои сабт ошкор шуд — ислоҳ лозим | `reversal` | `POST /goods-receipts|material-issues|.../{id}/cancel` |
| T9 | Celery Beat: reconciliation drift ёфт | — | alert → тафтиш → Adjustment (§14) |
| T10 | Event `purchase_order.received` (procurement) | `receipt` (draft) | pre-fill GoodsReceipt (draft) |

**Пешзамина умумӣ:** Warehouse, Material, UoM аллакай мавҷуд ва фаъол; корбар дорои permission-и мувофиқ дар scope-и warehouse/branch.

---

## 4. Preconditions (Пешшартҳо)

Пеш аз **posting**-и ҳама навъи движение, система бояд санҷад (хато → ягон сатр навишта намешавад):

- [ ] Ҳама узвҳои занҷир (Warehouse → Location → Material → Batch → Movement) ба **ҳамон `company_id`** тааллуқ доранд (tenant scope; cross-tenant = **CRITICAL**, манъ — INV-W5, BR-1).
- [ ] `warehouse.is_active = true` ва `material.is_active = true` → вагарна `inactive_entity` (422).
- [ ] `qty > 0` дар ҳар сатр; `qty_base ≠ 0` пас аз conversion (INV-W4) → `invalid_quantity` (422).
- [ ] **UoM conversion** дар доираи як `dimension` ё `MaterialUomConversion` муайян (BR-6) → `uom_conversion_error` (422).
- [ ] `batch_id` пур **⇔** `material.tracking = batch` (BR-7, INV-W6) → `batch_required` / `batch_not_allowed` (422).
- [ ] **No-negative** (барои движение-и `out`): `qty_base ≤ qty_available` дар StockBalance-и мувофиқ, **ба ҷуз** `warehouse.allow_negative = true` (BR-4, INV-W1) → `insufficient_stock` (409).
- [ ] `currency === warehouse.valuation_currency` (барои receipt бо `unit_cost`) → `currency_mismatch` (422).
- [ ] Ҳуҷҷат дар ҳолати иҷозатдодаи гузариш (масалан `draft`/`pending_approval`) — вагарна `document_immutable` (409, BR-8).
- [ ] Actor дорои permission-и мувофиқ дар scope-и дуруст (§8) — вагарна `403 forbidden` (IDOR → `404`, §12).
- [ ] `Idempotency-Key` дар header барои ҳама `post/dispatch/receive/approve` (unsafe repeatable, §13).
- [ ] Барои **adjustment/count/return/reversal**: `reason` пур (BR-10) → `reason_required` (422).
- [ ] Барои **adjustment/count**-и калон (`|delta| > threshold`): ҳолат `pending_approval` ва approver ≠ creator (SoD).

---

## 5. Steps — happy path (қадамҳои рақамгузорӣ)

Ҳама навъҳо як **posting-и атомӣ**-и муштарак доранд: движение + StockBalance дар **як транзаксия**.
Фарқ танҳо дар `movement_type`, самт (`in/out`), санҷиши no-negative ва (transfer) дуқадама будан.

### 5.1 GoodsReceipt (приход) — T1

```
POST /api/v1/goods-receipts/{id}/post     Idempotency-Key: <uuid>
# header: warehouse_id, source_type, purchase_order_id?, supplier_id?, currency
# lines[]: { material_id, batch_id?, qty, uom_id, unit_cost, location_id?, expiry? }
```

1. **Idempotency check.** Сервер `(company_id, idempotency_key)`-ро меҷӯяд. Агар ёфт шуд ва status
   `COMPLETED` → **натиҷаи кэшшударо** бармегардонад (`200`) — қадамҳои поён иҷро **намешаванд** (§13).
2. **Validate (пеш аз TX).** Ҳама пешшартҳои §4. Хато → `422`/`409`; ягон сатр навишта намешавад.
3. **BEGIN TRANSACTION.**
4. **Lock balance rows.** `SELECT … FROM inv_stock_balance WHERE (warehouse, location, material, batch) IN (…) FOR UPDATE`
   (сатрҳои мувофиқ; агар нест — insert-и lazy бо lock). Serialize-и posting → зидди race (§13).
5. **Insert StockMovement (per line).** `movement_type=receipt`, `direction=in`, `qty_base = +convert(qty, uom)`,
   `qty_entered/uom_entered`, `unit_cost`, `total_cost = |qty_base|×unit_cost`, `document_type=goods_receipt`,
   `document_id/document_line_id`, `occurred_at`, `created_by`. Движение аз ин лаҳза **immutable** (BR-2, INV-W2).
6. **Update StockBalance.** `qty_on_hand += qty_base`; аз нав ҳисоб `avg_cost` (WAC): `avg_cost = (old_qty×old_cost + qty_base×unit_cost) / new_qty`;
   `valuation = qty_on_hand × avg_cost`; `last_movement_id = movement.id`; `row_version += 1`.
7. **Header → `posted`.** `posted_by`, `posted_at`. Агар аз PO — навсозии `qty_received` дар procurement тавассути **event** (не reach-in).
8. **Enqueue outbox** сатрҳои event (ҳанӯз фиристода намешавад — баъди COMMIT): §7.
9. **COMMIT.** Ҳар норасоӣ → **ROLLBACK-и пурра** (§12); ягон движение/balance боқӣ намемонад.
10. **Outbox dispatcher** баъди COMMIT: `inventory.receipt.posted`, `inventory.movement.posted`, `inventory.stock.balance_changed`, (агар PO) → procurement.
11. **Response** `200/201` бо receipt + movements + balance snapshot.

### 5.2 MaterialIssue (отпуск/списание) — T2

Ҳамон скелет; фарқҳо:
- Қадами 5: `movement_type=issue`, `direction=out`, `qty_base = −convert(...)`.
- Қадами 4→5 **No-negative guard (BR-4):** пас аз `FOR UPDATE`, барои ҳар сатр санҷ `|qty_base| ≤ qty_available`;
  агар вайрон ва `allow_negative=false` → **ROLLBACK** + `409 insufficient_stock`.
- Движение `project_id`/`cost_center` мебарад → **тахсиси хароҷот** (cost allocation, D-9).
- Агар аз `MaterialRequest` — `material_request_id`, навсозии `qty_fulfilled` ва status-и request (§6.5).
- Event: `inventory.issue.posted` (бо `project_id, total_cost`) → project cost-reporting.

### 5.3 Transfer (перемещение) — T3 (дуқадама ихтиёрӣ)

Ду движение (як пара): `transfer_out` (манбаъ) + `transfer_in` (мақсад). Гардиши ду-қадама (in-transit):

1. **`POST /transfers`** → header `draft` (`from_warehouse_id ≠ to_warehouse_id`, ҳамон company — INV-W10).
2. **`POST /transfers/{id}/dispatch`** (Storekeeper-и манбаъ):
   - `SELECT FOR UPDATE` рӯи balance-и манбаъ; **no-negative** санҷ (BR-4).
   - Insert `transfer_out` (−) аз манбаъ; агар `via_transit=true` → `transfer_in` (+) ба анбори `transit`.
   - Header → `in_transit`. Event `inventory.transfer.dispatched`.
3. **`POST /transfers/{id}/receive`** (Storekeeper-и мақсад):
   - `SELECT FOR UPDATE` рӯи balance-и мақсад (ё transit → мақсад).
   - Insert `transfer_in` (+) ба мақсад (агар via_transit → `transfer_out` (−) аз transit).
   - Header → `received`. Event `inventory.transfer.received`.
4. Агар `via_transit=false` → як-қадама: `dispatch` фавран ҳам out ҳам in месозад (мол дар роҳ гум намешавад назорат).

### 5.4 Adjustment (корректировка) — T4 (бо approval)

```
POST /api/v1/adjustments               # header: adjustment_type, reason (ҲАТМӢ)
# lines[]: { material_id, batch_id?, delta_qty, uom_id, location_id?, unit_cost? }
```

1. **Create → `draft`** (`reason` ҳатмӣ, BR-10). Storekeeper.
2. **Submit.** Агар `|delta| > threshold` → `pending_approval`; вагарна → рост ба `post` (қадами 4).
3. **Approve (SoD).** Warehouse Manager / Admin — **бояд ≠ creator** (§8). Хатои SoD → `403 sod_violation`.
4. **Post (атомӣ).** `SELECT FOR UPDATE`; барои `shortage/write_off` → **no-negative** санҷ; insert
   `adjustment_in`/`adjustment_out` бо `reason`; навсозии StockBalance; Header → `posted`.
5. Event `inventory.adjustment.posted` (`type, reason`) → audit, finance (write-off).

> **Ҳеҷ silent edit-и тавозун:** ислоҳи остаток **ҳамеша** тавассути движение (BR-10). Дастӣ навиштани `qty_on_hand` манъ.

### 5.5 InventoryCount (инвентаризатсия) — T5

`draft → counting` (snapshot `system_qty`) `→ review` (ворид `counted_qty`) `→ posted` (approve, SoD):
барои ҳар `variance = counted − system ≠ 0` движение `count_in`/`count_out`; тавозун ба `counted_qty` баробар.

### 5.6 MaterialRequest (заявка) — pull аз майдон (T2-precursor)

`draft → submitted → approved (SoD, ихтиёрӣ reserve) → partially_fulfilled → fulfilled`.
`approved` метавонад `qty_reserved`-ро зиёд кунад (BR-13); fulfilment = **MaterialIssue** (§5.2).
Агар масолеҳ дар анбор нест → event → procurement метавонад **PurchaseRequest** созад (D-10) — ин ҷо харид **сохта намешавад**. ⚠️ MaterialRequest **≠** PurchaseRequest.

---

## 6. States (Ҳолатҳо дар давоми workflow)

Матритсаи пурраи гузариш → [../05-data/status-transitions.md](../05-data/status-transitions.md); state table-ҳои домен → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) §7.

### 6.1 StockMovement (движение) — ledger, ду ҳолати мантиқӣ

```
(insert) ── POSTED (immutable, terminal) ◄── reversal месозад движение-и НАВ (opposite)
```
Движение **UPDATE/DELETE надорад** (INV-W2). «Бекоркунӣ» = движение-и нави `reversal` бо `reverses_movement_id`, `is_reversal=true`, `qty_base` муқобил. Движение-и аслӣ бетағйир мемонад.

### 6.2 Document header (GoodsReceipt / MaterialIssue / Return)

| Status | Маъно | Мутатсия |
|---|---|---|
| `draft` | сабти нопурра — **бе** движение, **бе** balance-change | таҳрир/ҳазфшаванда |
| `posted` | движение сохта, balance навсозӣ (атомӣ) — **immutable** (BR-8) | танҳо `cancel` (reversal) |
| `cancelled` | reversal set-и движение + header баста | terminal |

### 6.3 Transfer

```
draft ──dispatch──► in_transit ──receive──► received (terminal)
  └─────────────── cancel ───────────────► cancelled (reversal-и движение(ҳо))
```
`via_transit=false` → `dispatch` фавран `in_transit` -ро мегузаронад ва движение-и in-ро низ месозад.

### 6.4 Adjustment

```
draft ──submit(|Δ|>thr)──► pending_approval ──approve(SoD)──► posted
  │                                     └──reject──► rejected
  └──post(|Δ|≤thr)───────────────────────────────► posted (immutable)
```

### 6.5 InventoryCount / MaterialRequest

- Count: `draft → counting → review → posted` (approve, SoD) · `→ cancelled` (пеш аз posted).
- Request: `draft → submitted → approved → partially_fulfilled → fulfilled` · `→ rejected` · `→ cancelled` (резерв озод).

---

## 7. Events (workflow → шина)

Publish тавассути **outbox** (танҳо баъди COMMIT — то «движение сабт шуд, event гум шуд» рух надиҳад).
Каталог/қарордод → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md); WS payload → [../06-api/websocket-events.md](../06-api/websocket-events.md); notif mapping → [../02-product/notification-matrix.md](../02-product/notification-matrix.md).

| Event | Вақти тавлид | Асосии consumer / notif |
|---|---|---|
| `inventory.movement.posted` | ҳар движение post шуд | valuation, cost-reporting, Audit |
| `inventory.stock.balance_changed` | balance тағйир ёфт | WS `stock:{warehouse_id}`, dashboard (delta, на re-fetch) |
| `inventory.stock.low` | `qty_available < reorder_point` (BR-14) | notification + procurement (пешниҳоди харид) |
| `inventory.receipt.posted` | GoodsReceipt post | procurement (PO fulfilment), finance (оприходование) |
| `inventory.issue.posted` | MaterialIssue post | project cost-reporting (`project_id, total_cost`) |
| `inventory.transfer.dispatched` / `.received` | dispatch / receive | dashboard, transit-SLA monitor |
| `inventory.adjustment.posted` | Adjustment post | **Audit (critical)**, finance (write-off) |
| `inventory.count.posted` | Count post | Audit (`variance_count`) |
| `inventory.movement.reversed` | reversal (сторно) сохта шуд | **Audit (critical)**, valuation recompute |
| `inventory.request.submitted` / `.approved` / `.fulfilled` | MaterialRequest | procurement, notification, Foreman/PM |

**Consumed (аз procurement):** `purchase_order.received` → пешниҳоди GoodsReceipt (draft); `purchase_order.cancelled` → бекории GoodsReceipt-и интизорӣ.
Payload: `{event, company_id, warehouse_id, material_id?, movement_id?, actor_id, request_id, occurred_at, data:{qty_base, type,…}}`. **Consumer-ҳо idempotent** (event `movement_id` + dedup) — движение манбаи ҳақиқат аст, на event.

---

## 8. Permissions (Иҷозатҳо дар workflow)

Формат `domain.action`, RBAC + scope (company / branch / project / warehouse). Матрисаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

| Қадам | Permission | Scope |
|---|---|---|
| Сабт/post GoodsReceipt (§5.1) | `inventory.receipt.create` / `.post` | warehouse/branch |
| Сабт/post MaterialIssue (§5.2) | `inventory.issue.create` / `.post` | warehouse |
| Transfer dispatch/receive (§5.3) | `inventory.transfer.create` / `.dispatch` / `.receive` | warehouse (source/dest) |
| Adjustment create / **approve** (§5.4) | `inventory.adjustment.create` / `.approve` | branch / company (**SoD** — ≠ create) |
| Count create/post/**approve** (§5.5) | `inventory.count.create` / `.post` / `.approve` | warehouse / company (**SoD**) |
| Return create/post (T6) | `inventory.return.create` / `.post` | warehouse/branch |
| Request create/approve/fulfill (§5.6) | `inventory.request.create` / `.approve` / `.fulfill` | project / warehouse (**SoD**) |
| Cancel (reversal) posted doc (§12) | `inventory.*.cancel` (Wh Manager) | branch/company |
| Танзими `allow_negative`/min-stock | `inventory.warehouse.manage` | company (Admin/Wh Manager) |
| Дидани valuation/`avg_cost`/`unit_cost` | `inventory.cost.view` | company (маълумоти ҳассос) |
| Дидани тавозун (StockBalance) | `inventory.stock.view` | warehouse/branch/company |
| Opening balance import (T7) | `inventory.import` | company |

- **SoD (муҳим):** созандаи Adjustment/Count/Request **наметавонад** худаш approve кунад (`create ≠ approve`) — зидди тавозунсозӣ/фирори мол (§12).
- **Cost-hiding:** Storekeeper метавонад қатъан **бе нарх** кор кунад; `unit_cost/avg_cost/valuation` танҳо бо `inventory.cost.view` (маълумоти тиҷоратии ҳассос).
- `allow_negative` танҳо аз `inventory.warehouse.manage`; тағйири он audit мешавад.

---

## 9. Validation (санҷишҳо)

Кодҳои хато → [../06-api/errors.md](../06-api/errors.md). Асосиҳо (аз [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) §11):

| Санҷиш | Хато (envelope code) | HTTP |
|---|---|---|
| `qty > 0` (line), `qty_base ≠ 0` (INV-W4) | `invalid_quantity` | 422 |
| **no-negative** (out ≤ available, BR-4) | `insufficient_stock` | 409 |
| UoM conversion (як dimension ё MaterialUomConversion, BR-6) | `uom_conversion_error` | 422 |
| `batch_id` ⇔ `tracking=batch` (BR-7) | `batch_required` / `batch_not_allowed` | 422 |
| transfer `from ≠ to`, ҳамон company (BR-9) | `invalid_transfer` | 422 |
| adjustment/count/return `reason` пур (BR-10) | `reason_required` | 422 |
| `currency === warehouse.valuation_currency` | `currency_mismatch` | 422 |
| edit/post-и ҳуҷҷати `posted` (BR-8) | `document_immutable` | 409 |
| SoD: approver = creator | `sod_violation` | 403 |
| `code/sku` беназир per company/warehouse | `duplicate_code` | 409 |
| `PATCH` header бе `row_version`-и мувофиқ (INV-W12) | `version_conflict` | 409 |
| движение UPDATE/DELETE (BR-2) | (манъ; API `GET`-only) | 405 |
| дукарата `post` бо ҳамон Idempotency-Key | (натиҷаи кэшшуда) | 200 |
| cross-tenant reach (INV-W5) | (манъ; лог) | 403/404 |

Формати ягонаи хато (envelope) → [../06-api/errors.md](../06-api/errors.md).

---

## 10. Edge cases

1. **Race дар issue (ду storekeeper):** ҳарду ҳамзамон аз як balance списание → `SELECT FOR UPDATE` дуюмро интизор мекунад; агар боқимонда нокифоя → `409 insufficient_stock`. Over-issue рух намедиҳад (§13).
2. **Табдили воҳид дар receipt:** харид дар `bag`, нигоҳдорӣ дар `kg` → `MaterialUomConversion` (BR-6); агар conversion набошад → `422 uom_conversion_error`.
3. **Batch-и мӯҳлаташ гузашта:** issue аз batch-и `expiry_date < today` → огоҳӣ/манъ (танзими company; пешфарз огоҳӣ — OQ-3, FEFO future).
4. **`allow_negative=true` warehouse** (транзит/backflush): движение-и out бо тавозуни манфӣ иҷозат, вале `inventory.stock.low`/alert + reconciliation зери назорат.
5. **Reversal-и receipt-е, ки қисман списание шуд:** сторнои receipt метавонад тавозунро манфӣ кунад → **манъ** то return/issue-и вобаста ислоҳ нашавад (§12).
6. **Транзит гумшуда:** transfer дар `in_transit` мемонад (мол нарасид) → transit-SLA alert → InventoryCount дар transit + Adjustment (недостача в пути).
7. **Opening balance такрорӣ (import):** `Idempotency-Key`/dry-run; движение-и `opening_balance` танҳо як бор ба ҳар `(warehouse, material, batch)` (T7).
8. **Тағйири `base_uom` баъд аз движение:** **манъ** агар material движение/тавозун дорад (миграцияи ченак — OQ-2).
9. **Issue бе project (overhead):** `cost_center` сатри озод, `project_id=null` (D-9) — хароҷоти умумӣ.
10. **Count ҳангоми амалиёт:** агар `freeze=false`, `system_qty` snapshot дар лаҳзаи `start`; движение-и байн ба variance ҳисоб мешавад (OQ-4).
11. **Adjustment зери threshold:** рост ба `posted` бе approval (§5.4 q.2) — вале ҳамеша бо `reason` + audit (ҳеҷ silent edit).

---

## 11. Failure / rollback (норасоӣ ва бозгашт)

**Принсипи асосӣ:** движение + StockBalance-и як posting дар **як транзаксия**-и атомӣ (қадамҳои 3–9, §5).
Ҳар норасоии дохилӣ = **ROLLBACK-и пурра**; ҳеҷ движение, balance-change ё header-transition боқӣ намемонад.

| Норасоӣ | Рафтор / rollback |
|---|---|
| Validation fail (пеш аз TX) | ягон навишт нест; `422`/`409` |
| No-negative вайрон (пас аз `FOR UPDATE`) | **ROLLBACK**; `409 insufficient_stock` |
| DB error дар мобайни TX | `ROLLBACK`; движение ва balance ҳарду бекор (atomic) |
| Lock timeout (`FOR UPDATE`) | `ROLLBACK`; `409 lock_timeout` ё retry |
| Client retry баъди timeout-и шабака | ҳамон **Idempotency-Key** → як движение (натиҷаи кэшшуда), на дубора-приход/списание |
| Outbox dispatch fail (баъди COMMIT) | движение сабт; event аз outbox retry (at-least-once); consumer idempotent |
| WS/notif fail (баъди COMMIT) | движение/balance дастнорас; job retry; **ledger роллбэк намешавад** |
| Reconciliation drift (`balance ≠ Σ movement`) | Celery Beat alert + `audit(source=reconciliation)`; ислоҳ бо **Adjustment**, на дастӣ (§14) |
| Хатои **бизнесӣ** (движение ғалат сабт) | **НЕ delete/UPDATE** — **reversal (сторно)** (BR-2) |

**Reversal flow (сторно):**
1. `POST /goods-receipts|material-issues|transfers|adjustments/{id}/cancel` бо `{reason (ҲАТМӢ)}` + Idempotency-Key (`inventory.*.cancel`, аксар Wh Manager — approval).
2. TX: `SELECT FOR UPDATE` рӯи balance-и мувофиқ; барои ҳар движение-и аслӣ → движение-и нав `reversal` (`qty_base` муқобил, `reverses_movement_id`, `is_reversal=true`, `reason`).
3. StockBalance аз нав ба ҳолати пеш; `avg_cost` recompute (WAC).
4. Header → `cancelled`. COMMIT → event `inventory.movement.reversed` (critical) + `inventory.stock.balance_changed`.
5. **Guard:** агар reversal тавозунро манфӣ кунад (receipt қисман списание шуд) → **манъ** то return/issue ислоҳ (§10.5).

---

## 12. Idempotency & concurrency (муфассал)

- **Idempotency-Key** (header) барои ҳар unsafe repeatable: `.../post`, `.../dispatch`, `.../receive`, `.../approve`, `.../cancel`, opening-balance import. Сервер натиҷаро бо `(company_id, key)` кэш мекунад ва дар retry **ҳамон** ҷавобро бармегардонад — зидди дубора-приход/дубора-списание ҳангоми timeout/retry ([../06-api/idempotency.md](../06-api/idempotency.md), [ADR-009](../DECISIONS.md)).
- **In-flight дубора-запрос** бо ҳамон key ҳангоми коркарди аввал → `409 idempotency_in_progress` (муштарӣ баъд retry).
- **Pessimistic lock (no-negative бехато):** `SELECT … FROM inv_stock_balance … FOR UPDATE` танҳо рӯи **сатрҳои мувофиқ** (не ҷадвали пурра) → contention паст, race байни ду issue/transfer пешгирӣ ([../06-api/concurrency.md](../06-api/concurrency.md)).
- **Optimistic lock (header/master):** `PATCH` бо `If-Match: <row_version>` → номутобиқ `409 version_conflict` (INV-W12).
- **Ledger read-only:** `/stock/movements` танҳо `GET`; движение аз API таҳрир/нест намешавад (BR-2). Ислоҳ = cancel/adjustment.
- **Atomic posting:** движение + StockBalance-update дар як TX — ё ҳарду, ё ҳеҷ кадом (§11).
- **Outbox at-least-once:** consumer idempotent (dedup аз `movement_id`); движение манбаи ҳақиқат.

**Security (мухтасар, → [../08-security/threat-model.md](../08-security/threat-model.md)):** tenant isolation CRITICAL (cross-tenant движение = хатари №1, IDOR → `404`); inventory fraud → immutable + SoD + `reason` + audit; cost data танҳо бо `inventory.cost.view`; `allow_negative` танҳо Admin/Wh Manager + audit.

---

## 13. Audit (аудит)

Ҳар амали ин workflow → сатри **append-only** дар [`audit_log`](../05-data/entity-catalog.md)
(`actor, company, branch, role, action, entity_type, entity_id, old, new, reason, request_id, ip, user_agent, ts, source`) — BR-2/BR-10, [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) §15.

| Амал | `action` | Эзоҳ |
|---|---|---|
| Post движение (ledger append) | `inventory.movement.post` | движение худ immutable; `new` = snapshot; `request_id` |
| Post GoodsReceipt | `inventory.receipt.post` | `warehouse, po_id?, total_cost` |
| Post MaterialIssue | `inventory.issue.post` | `project_id/cost_center` (тахсиси хароҷот) |
| Transfer dispatch/receive | `inventory.transfer.dispatch` / `.receive` | `from, to, via_transit` |
| **Adjustment post/approve** | `inventory.adjustment.post` / `.approve` | **`reason` ҲАТМӢ**; approver ≠ creator (SoD) |
| **Count post/approve** | `inventory.count.post` / `.approve` | `variance_count`; SoD |
| Return post | `inventory.return.post` | `return_type, reason` |
| **Cancel (reversal/сторно)** | `inventory.movement.reverse` | **critical**; `reason` ҲАТМӢ; `reverses_movement_id` |
| `allow_negative` тағйир | `inventory.warehouse.update` | old/new (policy-sensitive) |
| `base_uom`/min-stock тағйир | `inventory.material.update` | old/new |
| Opening balance import | `inventory.import.opening_balance` | шумораи сатр + Idempotency-Key |

- **Cost/PDF access** (export-и valuation report) низ log мешавад (кӣ, кай) — [../08-security/threat-model.md](../08-security/threat-model.md).
- **Reversal, adjustment, count** = **critical** амалҳо; ҳатман `reason` + actor — барои SoD ва тафтиши fraud.

### Reconciliation (сверка) — вобаста ба audit
Job-и давравӣ (Celery Beat, шабона) барои ҳар company месанҷад `StockBalance.qty_on_hand == Σ StockMovement.qty_base` (INV-W3). Drift → `audit_log(source=reconciliation)` + alert ба Wh Manager/Admin; ислоҳ **ҳамеша тавассути Adjustment (append)**, на таҳрири дастӣ. → [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md).

---

## 14. Acceptance criteria (меъёрҳои қабул)

- [ ] Ҳар навъи движение (`receipt/issue/transfer/adjustment/return/count/opening_balance`) як **StockMovement**-и **immutable** (BR-2, INV-W2) + StockBalance-update дар **як TX** месозад; норасоӣ = ROLLBACK-и пурра.
- [ ] **No-negative-stock** (BR-4): движение-и out тавозунро зери 0 намебарад — исбот бо `SELECT FOR UPDATE` + тести конкурентӣ (ду issue параллел → танҳо яке то ҳадди тавозун); `allow_negative` override дорад.
- [ ] Тавозун (StockBalance) **ҳеҷ гоҳ дастӣ таҳрир намешавад** — фақат ҳамчун натиҷаи движение; INV-W3 (`balance = Σ movement`) бо reconciliation тасдиқ.
- [ ] Ислоҳ **фақат** тавассути **reversal (сторно)** (BR-2); движение UPDATE/DELETE рад (`405`); posted document immutable (BR-8).
- [ ] **Transfer** дуқадама (in-transit) `transfer_out` + `transfer_in` дуруст месозад; `from ≠ to`, ҳамон company (INV-W10); як-қадама агар `via_transit=false`.
- [ ] **Adjustment/Count**-и калон (`|delta| > threshold`) `approval` мехоҳад; **SoD** — approver ≠ creator (`sod_violation` агар вайрон); ҳамеша бо `reason` (ҳеҷ silent edit).
- [ ] **UoM conversion** дар як dimension ё MaterialUomConversion; движение дар base UoM (BR-5/6). **Batch** ⇔ `tracking=batch` (INV-W6).
- [ ] Issue/движение `project_id`/`cost_center` мебарад (тахсиси хароҷот, D-9).
- [ ] **Min-stock:** `qty_available < reorder_point` → event `inventory.stock.low` + notification.
- [ ] Ҳамон **Idempotency-Key** дар retry → **як** движение (натиҷаи кэшшуда), на дубора-приход/списание.
- [ ] **Tenant isolation:** движение/анбори tenant-и дигар → `404`; cross-tenant манъ (INV-W5).
- [ ] Ҳар мутатсия → **audit_log** append-only (бо `reason` барои adjustment/count/reversal/return) + event тавассути **outbox баъди COMMIT** (at-least-once, consumer idempotent).
- [ ] Валюта/valuation = **Decimal**, currency-aware (WAC); `unit_cost/avg_cost` танҳо бо `inventory.cost.view`.
- [ ] **Reconciliation** job (Celery Beat) `balance == Σ movement`-ро месанҷад; drift → alert + `audit(source=reconciliation)`; ислоҳ бо Adjustment.

---

## 15. Open questions & assumptions (workflow-specific)

- **A-SM-1** — `threshold`-и adjustment/count барои approval: миқдорӣ (qty) ё арзишӣ (valuation) ё ҳарду? Танзими per-company? → [../ASSUMPTIONS.md](../ASSUMPTIONS.md).
- **A-SM-2** — Transfer `via_transit` пешфарз `false` (як-қадама) аст; дуқадама танҳо барои анборҳои дурдаст/назорати роҳ.
- **OQ-3** — Масолеҳи мӯҳлатдор (expiry): issue аз batch-и гузашта манъ ё огоҳӣ? FEFO лозим? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **OQ-4** — InventoryCount: freeze-и ҳатмии анбор ҳангоми count ё амалиёти параллел бо snapshot?
- **OQ-1** — Партитсияи StockMovement (аз company/сол) — аз кадом ҳаҷм? Стратегияи архив?
- **OQ-8** — Интегратсия бо `finance` Ledger: оприходование/списание чӣ гуна ба ҳисобҳои муҳосибӣ мепайвандад? → [../03-domains/finance.md](../03-domains/finance.md).
- Ҳама assumption → [../ASSUMPTIONS.md](../ASSUMPTIONS.md); open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md); decision-ҳо → [../DECISIONS.md](../DECISIONS.md) (D-1..D-10 дар [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) §18).

---

### Ҳуҷҷатҳои алоқаманд

- Domain spec → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) · Procurement → [../03-domains/procurement.md](../03-domains/procurement.md) · Properties (Project) → [../03-domains/properties.md](../03-domains/properties.md) · Finance → [../03-domains/finance.md](../03-domains/finance.md)
- Invariants → [../05-data/invariants.md](../05-data/invariants.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Indexing → [../05-data/indexing-strategy.md](../05-data/indexing-strategy.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · Idempotency → [../06-api/idempotency.md](../06-api/idempotency.md) · Concurrency → [../06-api/concurrency.md](../06-api/concurrency.md) · WS → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Background jobs → [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md)
- Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Roles → [../02-product/user-roles.md](../02-product/user-roles.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md) · Reports → [../02-product/reports-catalog.md](../02-product/reports-catalog.md)
- Security → [../08-security/threat-model.md](../08-security/threat-model.md) · Glossary → [../GLOSSARY.md](../GLOSSARY.md) (§7) · Decisions → [../DECISIONS.md](../DECISIONS.md)
- Related workflows → [payment-processing.md](./payment-processing.md) · [discount-approval.md](./discount-approval.md) · [unit-booking.md](./unit-booking.md)
