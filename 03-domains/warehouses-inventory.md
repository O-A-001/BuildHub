# Domain: Warehouses & Inventory (Анбор ва инвентаризатсия — масолеҳ, тавозун, ҳаракати захира)

> Домени **Operations** (Phase 2). Ин ҷо анборҳо (склады), номенклатураи масолеҳ (материалы),
> тавозуни захира (остатки) ва **StockMovement ledger** -и immutable тавсиф мешаванд.
> Истилоҳи ягона → [GLOSSARY](../GLOSSARY.md) §7. Қарорҳои платформа → [DECISIONS](../DECISIONS.md).
>
> **Статуси scope:** тамоми ин домен `[Later]` аст — **дар MVP (Phase 1) НЕ**. Ҳуҷҷат
> forward-design аст: интерфейсҳо ба домени MVP (`Project`, `Branch`, `Company`, `File`,
> `audit_log`) ҳозир муайян мешаванд, вале татбиқ баъд аз Phase 1 (Operations) меояд.
> Ниг. [product-map](../02-product/product-map.md), [scope](../00-vision/scope.md).

Домени `inventory` (номи app-и пешниҳодшуда: `inventory`) як Django app дар доираи
**modular monolith** аст. Ӯ ба `common`, `company` (tenant) ва `properties` (барои `Project`
ҳамчун cost-center) вобаста аст; аз домени ояндаи `procurement` (Supplier/PurchaseOrder/RFQ)
**фақат тавассути domain events + service layer** ҳамкорӣ мекунад — direct ORM reach-in манъ
(ниг. [Dependency rule](../04-architecture/event-architecture.md), [ADR-001](../DECISIONS.md)).

---

## 1. Purpose (Ҳадаф)

Домени Warehouses & Inventory ҷавобгӯ аст барои:

1. Нигоҳдории **сохтори анбор** (Warehouse → StorageLocation) ва **номенклатураи масолеҳ**
   (MaterialCategory → Material) бо **UoM (воҳиди ченак / единица измерения)** ва табдили воҳид.
2. Сабти **ҳамаи ҳаракатҳои захира** ҳамчун **StockMovement** — дафтари **immutable, ledger-like**
   (ба монанди Payment): воридот, хориҷкунӣ, интиқол, баргардонӣ, корректировка, инвентаризатсия.
3. Ҳисоби **тавозуни захира (StockBalance / остаток)** ҳамчун projection-и ҷамъи движение-ҳо —
   на майдони дастӣ. Дастгирии **no-negative-stock**.
4. Дастгирии **ҳуҷҷатҳои амалиётӣ**: GoodsReceipt (приход), MaterialIssue (отпуск/списание),
   Transfer (перемещение), Return (возврат), Adjustment (корректировка), InventoryCount
   (инвентаризация), MaterialRequest (заявка на материалы).
5. **Тахсиси хароҷот (cost allocation)**: ҳар issue/движение ба `project_id` ва/ё cost-center
   баста мешавад, то арзиши масолеҳ ба лоиҳа/объекти сохтмонӣ ҳисоб шавад.
6. **Min-stock / reorder**: сигнали захираи кам ва (future) пешниҳоди харид.

Домен **соҳиби ҳаракати захира ва тавозун** аст. Харид (PurchaseOrder/Supplier) домени ҷудои
`procurement` аст; ин ҷо танҳо **қабули мол (GoodsReceipt)** ва **референс** ба фармоиши харид.

---

## 2. Scope (Доира)

**Дар доира (домени inventory, Operations / Phase 2):**

- Warehouse, StorageLocation, MaterialCategory, Material, UoM ва табдили воҳид (unit conversion).
- StockMovement ledger (immutable) ва StockBalance projection.
- GoodsReceipt, MaterialIssue, Transfer, Return, Adjustment, InventoryCount, MaterialRequest.
- Batch/lot tracking **ихтиёрӣ** (per material), min-stock/reorder, valuation (WAC).
- Excel import-и номенклатура ва тавозуни ибтидоӣ (opening balance) —
  ниг. [excel-import](./imports-exports.md).

**Берун аз доира (ҷудо нигоҳ дор):**

- **Procurement** — Supplier, RFQ, PurchaseRequest (харид), PurchaseOrder → домени `procurement`
  ([GLOSSARY §7](../GLOSSARY.md)). GoodsReceipt ин ҷо танҳо **референс** ба `purchase_order_id` дорад.
  ⚠️ **MaterialRequest ≠ PurchaseRequest** (ниг. §4, Decision D-10).
- **Финанс/муҳосибот** — проведение в бухучёт, оприходование на счета → домени `finance`.
  Ин ҷо танҳо **valuation** (арзиши анборӣ) сабт мешавад, на дафтари муҳосибӣ (Ledger).
- **HR / Equipment** — таҷҳизот, амволи асосӣ (основные средства), ProjectStage/WorkPackage
  ҳамчун объекти дақиқи хароҷот → **future** (§19, OQ-5).
- **Аслии Phase 1 (MVP):** properties, CRM, sales, finance — ин ҷо **нест**; танҳо истинод.

---

## 3. Actors (Акторҳо)

| Actor | Нақш дар домен | Scope |
|---|---|---|
| **Company Admin** | танзими анбор, категория, UoM, тасдиқи adjustment/count | company |
| **Warehouse Manager** (мудири анбор) | идораи анбор(ҳо), тасдиқи transfer/count, min-stock | branch / warehouse |
| **Storekeeper** (кладовщик/анбордор) | receipt, issue, transfer, count — амалиёти ҳаррӯза | warehouse |
| **Foreman / Site engineer** (прораб) | MaterialRequest, қабули issue дар майдон | project |
| **Procurement officer** | GoodsReceipt аз рӯи PurchaseOrder, return to supplier | company / branch |
| **Project Manager** | дидани хароҷоти масолеҳ ба project, тасдиқи request | project |
| **Accountant** (viewer) | дидани valuation/арзиши анбор | company |
| **Import operator** | Excel import-и номенклатура/opening balance | company |
| **System / Procurement service** | event `purchase_order.received` → пешниҳоди GoodsReceipt | — |

Нақшҳои пурра → [user-roles](../02-product/user-roles.md).
Матритсаи иҷозат → [permissions-matrix](../02-product/permissions-matrix.md).

---

## 4. Definitions (Таърифҳо)

Истилоҳи каноникӣ → [GLOSSARY §7](../GLOSSARY.md); ин ҷо контексти домен:

- **Warehouse (анбор / склад)** — ҷои нигоҳдории масолеҳ. Навъҳо: `central` (марказӣ),
  `site` (объектӣ — ба як Project баста), `virtual` (виртуалӣ — барои write-off/scrap),
  `transit` (транзитӣ — барои интиқоли дуқадама).
- **StorageLocation (ҷойгоҳ / ячейка, место хранения)** — воҳиди дохилии анбор (zone/rack/bin/yard).
  **Ихтиёрӣ** — анбори хурд метавонад бе location кор кунад (як location-и default).
- **MaterialCategory (категория)** — таснифоти дарахтӣ (иерархӣ) -и масолеҳ (масалан
  Цемент → М400/М500; Арматура → Ø12/Ø14).
- **Material (масолеҳ / номенклатура)** — item master, воҳиди номгӯй (цемент, арматура, кабел).
- **UoM — Unit of Measure (воҳиди ченак / единица измерения)** — шт(pcs)/кг/т/м/м²/м³/литр/
  мешок(bag)/рулон(roll)/паллет. Дорои **dimension** (count/weight/length/area/volume) ва factor.
- **StockBalance (тавозун / остаток)** — миқдори ҷории дар даст (on-hand) барои
  калиди (warehouse, location?, material, batch?). **Projection**, на манбаи ҳақиқат.
- **StockMovement (ҳаракати захира / движение, складская проводка)** — сатри **immutable** -и
  дафтар: ҳар воридот/хориҷшавӣ/интиқол. **Манбаи ҳақиқат**; тавозун = ҷамъи он.
- **GoodsReceipt (қабули мол / приход, приёмка)** — ҳуҷҷати воридшавӣ (аксар аз PurchaseOrder).
- **MaterialIssue (хориҷкунӣ / отпуск, списание)** — додани масолеҳ ба майдон/лоиҳа.
- **Transfer (интиқол / перемещение)** — ҳаракат байни ду анбор ё location.
- **Return (баргардонӣ / возврат)** — `from_project` (аз майдон ба анбор) ё `to_supplier`.
- **Adjustment (корректировка / корректировка остатков)** — ислоҳи дастӣ бо сабаб (излишек/
  недостача/порча/списание/revaluation).
- **InventoryCount (инвентаризатсия / пересчёт, инвентаризация)** — ҳисоби воқеӣ ва мутобиқсозӣ.
- **MaterialRequest (дархости масолеҳ / заявка на материалы)** — дархости **дохилӣ** аз майдон
  барои гирифтани масолеҳ аз анбор (pull). **≠ PurchaseRequest** (харид аз берун).
- **Batch / Lot (партия)** — гурӯҳи масолеҳ бо як номер/мӯҳлат — **ихтиёрӣ per material**.
- **Cost-center (маркази хароҷот)** — ченаки тахсиси хароҷот; дар MVP-и ин домен = **Project**
  (+ ихтиёран сатри озоди `cost_center`); ProjectStage/WorkPackage = future (OQ-5).
- **WAC — Weighted Average Cost (нархи миёнаи вазншуда / средневзвешенная стоимость)** — усули
  пешфарзи баҳодиҳии захира (Decision D-5).

---

## 5. Business rules (Қоидаҳои бизнес)

> Қоидаҳои инвариантӣ ба [invariants](../05-data/invariants.md) низ ворид мешаванд (INV-W*).

- **BR-1.** Ҳар сатр `company_id` дорад; `company_id`-и ҳама узвҳои занҷир (Warehouse → Location →
  Movement → Material) якхела. Cross-tenant = **CRITICAL** (§14, INV-W5).
- **BR-2.** **StockMovement immutable** — UPDATE/DELETE манъ. Ислоҳ = **reversal (сторно)** —
  движение-и нав бо `qty_base` муқобил ва `reverses_movement_id` (BR-11, D-1).
- **BR-3.** **Тавозун = ҷамъи движение** (`StockBalance.qty_on_hand = Σ StockMovement.qty_base`).
  Майдони дастӣ нест; StockBalance projection-и reconcilable аст (INV-W3).
- **BR-4.** **No-negative-stock:** ҳеҷ движение-и хориҷ (`issue/transfer_out/return_to_supplier/
  adjustment_out`) наметавонад `qty_available` -ро ба зери 0 барад, **ба ҷуз** агар
  `warehouse.allow_negative = true` (пешфарз `false`). Вайронкунӣ → `409 insufficient_stock`
  (INV-W1, D-3).
- **BR-5.** Движение дар **base UoM** сабт мешавад (`qty_base`); миқдори воридшуда (`qty_entered`,
  `uom_entered`) бо factor ба base табдил меёбад (D-7).
- **BR-6.** **Unit conversion** танҳо дар доираи як **dimension** (count↔count, weight↔weight …).
  Табдили байни dimension (масалан мешок→кг, м³→т) танҳо агар барои он Material
  `MaterialUomConversion` муайян бошад (INV-W7, D-6).
- **BR-7.** Агар `material.tracking = batch`, ҳама движение/тавозуни он **ҳатман `batch_id`** дорад;
  агар `none` — `batch_id` бояд `null` бошад (INV-W6, D-4).
- **BR-8.** **Posted document immutable:** GoodsReceipt/Issue/Transfer/Adjustment/Count баъд аз
  `posted` таҳрир намешавад; бекоркунӣ = **reversal set** -и движение (BR-2) + `status=cancelled`
  (INV-W8).
- **BR-9.** **Transfer:** `from_warehouse ≠ to_warehouse`, ҳар ду ҳамон `company`. Ду движение
  месозад: `transfer_out` (манбаъ) + `transfer_in` (мақсад); агар дуқадама — тавассути анбори
  `transit` (INV-W10, D-8).
- **BR-10.** **Adjustment/Count** ҳамеша `reason` талаб мекунад ва барои миқдори калон (> threshold)
  **approval** мехоҳад; ислоҳи тавозун **ҳеҷ гоҳ** бе движение (silent edit) нест.
- **BR-11.** Ҳама пул/арзиш = **Decimal, currency-aware** (default `TJS`, `USD` supported),
  **НЕ float** (INV-W9, ниг. [ADR-010](../DECISIONS.md)). Valuation бо WAC (D-5).
- **BR-12.** Ҳар update-и header/master optimistic lock (`row_version`) талаб мекунад (INV-W12);
  амалиёти posting дар транзаксия бо `SELECT FOR UPDATE` рӯи StockBalance (pessimistic lock).
- **BR-13.** **Reservation:** MaterialRequest-и `approved` ё Issue-и `draft` метавонад
  `qty_reserved` -ро зиёд кунад; `qty_available = qty_on_hand − qty_reserved`; `qty_reserved ≤
  qty_on_hand` (INV-W11).
- **BR-14.** **Min-stock:** агар баъд аз движение `qty_available < reorder_point`, event
  `inventory.stock.low` бароварда мешавад (§10) → notification/пешниҳоди харид.

---

## 6. Data model (Модели маълумот)

> Каталоги пурраи entity → [entity-catalog](../05-data/entity-catalog.md).
> Диаграммаи ER → [domain-diagrams/warehouses-inventory.md](./warehouses-inventory.md).
> Танҳо майдонҳои калидӣ ин ҷо (не DDL-и пурраи production).

### 6.1 Warehouse (анбор)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID (pk) | |
| `company_id` | FK → Company | tenant, indexed |
| `branch_id` | FK → Branch nullable | ниг. [companies](./companies.md) |
| `project_id` | FK → Project nullable | барои `type=site` (анбори объектӣ) |
| `code` | varchar(40) | **unique per company** |
| `name` | varchar(200) | |
| `type` | enum `warehouse_type` | `central / site / virtual / transit` |
| `allow_negative` | bool | default `false` (BR-4, D-3) |
| `valuation_currency` | char(3) | default `TJS` |
| `responsible_user_id` | FK → User nullable | мудир/анбордор |
| `is_active` | bool | |
| `row_version` | int | optimistic lock |
| `created_at/updated_at/created_by` | | audit |

### 6.2 StorageLocation (ҷойгоҳ, ихтиёрӣ)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `warehouse_id` | FK | |
| `parent_id` | FK → StorageLocation nullable | иерархия (zone→rack→bin) |
| `code` | varchar(40) | **unique per warehouse** |
| `name` | varchar | |
| `type` | enum | `zone / rack / shelf / bin / yard` |
| `is_active` | bool | |

> Анбори бе location як `default` location-и ботинӣ дорад, то движение ҳамеша location-и муайян дошта бошад.

### 6.3 MaterialCategory (категория)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id` | | |
| `parent_id` | FK self nullable | дарахт |
| `code`, `name` | varchar | `code` unique per company |
| `path` | varchar | denormalized (масалан `cement/m400`) барои филтр |
| `is_active` | bool | |

### 6.4 UoM (воҳиди ченак)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id` | | (метавонад global seed + company override) |
| `code` | varchar(16) | `pcs, kg, t, m, m2, m3, l, bag, roll, pallet` |
| `name` | varchar | `дона / кг / тонна / метр …` |
| `dimension` | enum | `count / weight / length / area / volume` |
| `is_base` | bool | воҳиди базавии dimension (масалан kg барои weight) |
| `factor_to_base` | Decimal(18,6) | `1 unit = factor × base` (масалан t→kg = 1000) |
| `precision` | int | адади рақами баъди вергул |

> **Табдил дар дохили dimension:** `qty_base = qty × factor_to_base`. **Байни dimension** (bag→kg)
> танҳо тавассути `MaterialUomConversion(material_id, from_uom, to_uom, factor)` (BR-6, D-6).

### 6.5 Material (номенклатура) — entity-и марказӣ

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id` | | tenant |
| `category_id` | FK → MaterialCategory | |
| `sku` | varchar(60) | **unique per company** (артикул) |
| `name` | varchar(200) | |
| `barcode` | varchar nullable | |
| `base_uom_id` | FK → UoM | воҳиди нигоҳдорӣ (тавозун бо ин) |
| `purchase_uom_id` | FK → UoM nullable | воҳиди харид (агар фарқ кунад) |
| `tracking` | enum | `none / batch / serial` — batch **ихтиёрӣ** (D-4); serial=future |
| `is_active` | bool | |
| `hazard_class` | varchar nullable | (future — масолеҳи хатарнок) |
| `row_version`, timestamps | | |

### 6.6 MaterialStockSetting (танзими min-stock per material×warehouse)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `material_id`, `warehouse_id` | FK | unique `(material, warehouse)` |
| `min_qty` | Decimal(18,4) | ҳадди ниҳоӣ (base UoM) |
| `reorder_point` | Decimal(18,4) | сигнали захираи кам (BR-14) |
| `reorder_qty` | Decimal(18,4) | миқдори тавсияшуда барои харид |
| `max_qty` | Decimal(18,4) nullable | |

### 6.7 Batch (партия — ихтиёрӣ)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `material_id` | | танҳо агар `tracking=batch` |
| `batch_no` | varchar(60) | unique `(material, batch_no)` |
| `mfg_date`, `expiry_date` | date nullable | мӯҳлат (масалан цемент, ГСМ) |
| `supplier_id` | FK nullable | референс ба procurement |

### 6.8 StockBalance (тавозун — projection)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id` | | |
| `warehouse_id`, `location_id`, `material_id`, `batch_id` | FK | калид; `location/batch` nullable |
| `qty_on_hand` | Decimal(18,4) | base UoM; ≥ 0 (агар allow_negative=false) |
| `qty_reserved` | Decimal(18,4) | резерв (BR-13); `≤ qty_on_hand` |
| `qty_available` | Decimal(18,4) | derived = `on_hand − reserved` |
| `avg_cost` | Decimal(18,4) | WAC барои воҳид (D-5) |
| `valuation` | Decimal(18,2) | `qty_on_hand × avg_cost` |
| `currency` | char(3) | |
| `last_movement_id` | FK → StockMovement | |
| `row_version` | int | pessimistic lock ҳангоми posting |
| `updated_at` | | |

> Unique constraint: `(company_id, warehouse_id, location_id, material_id, batch_id)`.
> **BR-3:** StockBalance аз StockMovement барқароршаванда (reconcilable) аст.

### 6.9 StockMovement (движение — immutable ledger) — entity-и асосӣ

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK | tenant, indexed |
| `warehouse_id`, `location_id` | FK | `location` nullable |
| `material_id`, `batch_id` | FK | `batch` nullable (BR-7) |
| `movement_type` | enum `movement_type` | ниг. §6.9.1 |
| `direction` | enum `in / out` | **derived** аз type (нигоҳдорӣ барои филтр/индекс) |
| `qty_base` | Decimal(18,4) | **signed**: `+` барои in, `−` барои out |
| `qty_entered`, `uom_entered_id` | Decimal / FK | миқдори воридшуда + воҳиди он (BR-5) |
| `unit_cost` | Decimal(18,4) nullable | арзиши воҳид (барои receipt/valuation) |
| `total_cost` | Decimal(18,2) nullable | `|qty_base| × unit_cost` |
| `currency` | char(3) | |
| `document_type` | enum | `goods_receipt / material_issue / transfer / return / adjustment / inventory_count / opening_balance` |
| `document_id` | UUID | header-и ҳуҷҷат |
| `document_line_id` | UUID nullable | сатри ҳуҷҷат |
| `project_id` | FK → Project nullable | **cost-center** (BR issue, D-9) |
| `cost_center` | varchar nullable | сатри озод (агар project нест) |
| `counterparty_type/counterparty_id` | enum/UUID nullable | Supplier/Contractor (референс) |
| `reverses_movement_id` | FK → StockMovement nullable | сторно (BR-2) |
| `is_reversal` | bool | |
| `reason` | text nullable | ҳатмӣ барои adjustment/reversal |
| `occurred_at` | timestamptz | санаи амалиёт |
| `created_by`, `created_at` | | **immutable** — UPDATE/DELETE манъ (BR-2) |

#### 6.9.1 `movement_type` enum ва самт (direction)

| `movement_type` | Direction | Ҳуҷҷат / манбаъ | Тавзеҳ (RU) |
|---|---|---|---|
| `receipt` | `in` (+) | GoodsReceipt | приход/приёмка |
| `issue` | `out` (−) | MaterialIssue | отпуск/списание в производство |
| `transfer_out` | `out` (−) | Transfer | перемещение (со склада-источника) |
| `transfer_in` | `in` (+) | Transfer | перемещение (на склад-получатель) |
| `return_to_stock` | `in` (+) | Return (from_project) | возврат на склад с объекта |
| `return_to_supplier` | `out` (−) | Return (to_supplier) | возврат поставщику |
| `adjustment_in` | `in` (+) | Adjustment (surplus) | оприходование излишка |
| `adjustment_out` | `out` (−) | Adjustment (shortage/write-off) | списание недостачи/порчи |
| `count_in` | `in` (+) | InventoryCount | излишек по инвентаризации |
| `count_out` | `out` (−) | InventoryCount | недостача по инвентаризации |
| `opening_balance` | `in` (+) | opening_balance (import) | ввод начальных остатков |
| `reversal` | opposite | ҳар кадоме (сторно) | сторно движения (BR-2) |

> `reversal` худ движение-и нав аст: `qty_base` = муқобили движение-и аслӣ, `reverses_movement_id`
> пур, `is_reversal=true`. Движение-и аслӣ бетағйир мемонад.

### 6.10 Ҳуҷҷатҳо (Document headers)

Ҳама ҳуҷҷат намунаи муштарак доранд: `id, company_id, warehouse_id, number (unique per company/year),
status, notes, created_by, posted_by, posted_at, row_version, timestamps` ва **сатрҳо (lines)**.
Movement-ҳо танҳо ҳангоми **posting** сохта мешаванд (draft → posted).

**GoodsReceipt** — `receipt_date, source_type (purchase_order|transfer|return|initial|other),
purchase_order_id?, supplier_id?, total_cost, currency`. Line: `material_id, batch_id?, qty,
uom_id, unit_cost, location_id?, expiry?`.

**MaterialIssue** — `issue_date, issued_to_type (project|contractor|employee|cost_center),
issued_to_id, project_id, purpose, material_request_id?`. Line: `material_id, batch_id?, qty,
uom_id, location_id?`. **No-negative** санҷида мешавад ҳангоми posting.

**Transfer** — `from_warehouse_id, to_warehouse_id, transfer_date, status (draft|in_transit|
received|cancelled), via_transit? bool`. Line: `material_id, batch_id?, qty, uom_id,
from_location_id?, to_location_id?`.

**Return** — `return_type (from_project|to_supplier), source_ref (issue_id|goods_receipt_id|
purchase_order_id), return_date`. Line: `material_id, batch_id?, qty, uom_id, reason`.

**Adjustment** — `adjustment_type (surplus|shortage|write_off|revaluation), reason (ҳатмӣ),
approved_by?`. Line: `material_id, batch_id?, delta_qty, uom_id, location_id?, unit_cost?`.

**InventoryCount** — `count_date, scope (full|by_category|by_location), freeze bool, status
(draft|counting|review|posted|cancelled), approved_by?`. Line: `material_id, batch_id?,
system_qty (snapshot), counted_qty, variance (derived)`.

**MaterialRequest** — `project_id, requested_by, preferred_warehouse_id?, needed_date, status
(draft|submitted|approved|partially_fulfilled|fulfilled|rejected|cancelled), approved_by?`.
Line: `material_id, qty_requested, uom_id, qty_fulfilled (derived), purpose`.

### 6.11 Invariants (муҳим)

| ID | Invariant | Enforcement |
|---|---|---|
| **INV-W1** | `qty_available ≥ 0` (агар `allow_negative=false`) | `SELECT FOR UPDATE` рӯи StockBalance + check ҳангоми posting → `409` |
| **INV-W2** | StockMovement immutable | БД: revoke UPDATE/DELETE; service танҳо INSERT (BR-2) |
| **INV-W3** | `StockBalance = Σ StockMovement.qty_base` | reconciliation job (Celery Beat) муқоиса + alert |
| **INV-W4** | `qty_base ≠ 0`, sign мувофиқи `direction` | serializer + DB CHECK |
| **INV-W5** | `company_id` дар тамоми занҷир якхела | tenant-scoped manager + validation |
| **INV-W6** | `batch_id` пур ⇔ `material.tracking=batch` | serializer + DB constraint |
| **INV-W7** | UoM conversion танҳо дар як dimension (ё MaterialUomConversion) | service guard |
| **INV-W8** | Posted document immutable (тағйир = reversal) | status guard + БД |
| **INV-W9** | Money = Decimal, currency-aware, НЕ float | тип-и майдон + serializer |
| **INV-W10** | Transfer: `from ≠ to`, ҳамон company | validation |
| **INV-W11** | `qty_reserved ≤ qty_on_hand` | check ҳангоми reserve |
| **INV-W12** | Update танҳо бо `row_version`-и мувофиқ | optimistic lock → `409` |

Пурра → [invariants](../05-data/invariants.md).

---

## 7. Workflow (Ҷараёнҳо)

### 7.1 GoodsReceipt (приход) — state table

| # | From | To | Trigger | Guard | Actor |
|---|---|---|---|---|---|
| GR1 | — | `draft` | `create_receipt` | warehouse фаъол | Storekeeper |
| GR2 | `draft` | `draft` | `add/edit_line` | material фаъол, qty>0 | Storekeeper |
| GR3 | `draft` | `posted` | `post` | ҳама сатр валид; batch агар лозим | Storekeeper |
| GR4 | `posted` | `cancelled` | `cancel` (reversal set) | approval; движение сторно | Wh Manager |

Posting → барои ҳар сатр `receipt` movement (in), навсозии StockBalance ва `avg_cost` (WAC).

### 7.2 MaterialIssue (отпуск) — state table

| # | From | To | Trigger | Guard | Actor |
|---|---|---|---|---|---|
| MI1 | — | `draft` | `create_issue` | — | Storekeeper |
| MI2 | `draft` | `draft` | `add/edit_line` | material мавҷуд | Storekeeper |
| MI3 | `draft` | `posted` | `post` | **no-negative** (BR-4) per сатр; `SELECT FOR UPDATE` | Storekeeper |
| MI4 | `posted` | `cancelled` | `cancel` (reversal) | approval | Wh Manager |

Posting → `issue` movement (out) бо `project_id`/`cost_center` (тахсиси хароҷот).

### 7.3 Transfer (перемещение) — state table (дуқадама ихтиёрӣ)

| # | From | To | Trigger | Guard | Actor |
|---|---|---|---|---|---|
| TR1 | — | `draft` | `create_transfer` | `from≠to`, ҳамон company | Storekeeper |
| TR2 | `draft` | `in_transit` | `dispatch` | no-negative дар манбаъ; `transfer_out` (+ transit агар via_transit) | Storekeeper (source) |
| TR3 | `in_transit` | `received` | `receive` | `transfer_in` дар мақсад | Storekeeper (dest) |
| TR4 | `draft`/`in_transit` | `cancelled` | `cancel` | reversal-и движение(ҳо) | Wh Manager |

> Агар `via_transit=false` — TR2 фавран ҳам out ҳам in месозад (як-қадама). Дуқадама
> (`transit` warehouse) барои назорати мол дар роҳ (D-8).

### 7.4 Adjustment (корректировка) — state table

| # | From | To | Trigger | Guard | Actor |
|---|---|---|---|---|---|
| AD1 | — | `draft` | `create_adjustment` | `reason` пур | Storekeeper |
| AD2 | `draft` | `pending_approval` | `submit` | delta > threshold → approval лозим | Storekeeper |
| AD3 | `pending_approval` | `posted` | `approve` (SoD ≠ созанда) | no-negative барои shortage | Wh Manager / Admin |
| AD4 | `draft` | `posted` | `post` (delta ≤ threshold) | — | Storekeeper |
| AD5 | `pending_approval` | `rejected` | `reject` | — | Wh Manager |

Posting → `adjustment_in`/`adjustment_out` бо `reason` (ҳеҷ silent edit — BR-10).

### 7.5 InventoryCount (инвентаризация) — state table

| # | From | To | Trigger | Guard | Actor |
|---|---|---|---|---|---|
| IC1 | — | `draft` | `create_count` | scope муайян | Wh Manager |
| IC2 | `draft` | `counting` | `start` (freeze ихтиёрӣ) | snapshot `system_qty` | Wh Manager |
| IC3 | `counting` | `review` | `submit_counts` | ҳама сатр counted | Storekeeper |
| IC4 | `review` | `posted` | `approve` (SoD) | variance → `count_in/out` | Wh Manager / Admin |
| IC5 | any (не posted) | `cancelled` | `cancel` | — | Wh Manager |

Posting → барои ҳар variance движение `count_in`/`count_out`; тавозун ба counted_qty баробар мешавад.

### 7.6 MaterialRequest (заявка) — state table

| # | From | To | Trigger | Guard | Actor |
|---|---|---|---|---|---|
| MR1 | — | `draft` | `create_request` | project муайян | Foreman |
| MR2 | `draft` | `submitted` | `submit` | ≥1 сатр | Foreman |
| MR3 | `submitted` | `approved` | `approve` (SoD) | ихтиёрӣ reserve stock (BR-13) | PM / Wh Manager |
| MR4 | `submitted` | `rejected` | `reject` | reason | PM |
| MR5 | `approved` | `partially_fulfilled` | `issue` (қисман) | MaterialIssue месозад | Storekeeper |
| MR6 | `approved`/`partially_fulfilled` | `fulfilled` | `issue` (пурра) | `qty_fulfilled = qty_requested` | Storekeeper |
| MR7 | `submitted`/`approved` | `cancelled` | `cancel` | резерв озод мешавад | Foreman / PM |

> Агар масолеҳ дар анбор нест → MaterialRequest метавонад **event** барорад, ки домени
> `procurement` PurchaseRequest созад (D-10). Ин ҷо харид **сохта намешавад**.

**Диаграмма ва матритсаи пурраи гузариш** → [status-transitions](../05-data/status-transitions.md).

---

## 8. Permissions (Иҷозатҳо)

Формат: `domain.action` (RBAC + scope: company / branch / project / warehouse). Пурра →
[permissions-matrix](../02-product/permissions-matrix.md).

| Permission code | Тавзеҳ |
|---|---|
| `inventory.warehouse.view` / `.manage` | дидан / CRUD-и Warehouse, StorageLocation |
| `inventory.material.view` / `.manage` | номенклатура, category, UoM, min-stock |
| `inventory.stock.view` | дидани тавозун (StockBalance) |
| `inventory.cost.view` | дидани valuation/avg_cost (маълумоти ҳассос) |
| `inventory.receipt.create` / `.post` | GoodsReceipt |
| `inventory.issue.create` / `.post` | MaterialIssue |
| `inventory.transfer.create` / `.dispatch` / `.receive` | Transfer |
| `inventory.return.create` / `.post` | Return |
| `inventory.adjustment.create` / `.approve` | Adjustment (SoD) |
| `inventory.count.create` / `.post` / `.approve` | InventoryCount (SoD) |
| `inventory.request.create` / `.approve` / `.fulfill` | MaterialRequest (SoD) |
| `inventory.import` | Excel import (номенклатура, opening balance) |

**Ҷудосозии ваколат (SoD):** созандаи Adjustment/Count/Request наметавонад худаш тасдиқ кунад
(`create` ≠ `approve`) — зидди фирори мол/сохтакории тавозун (§14).

---

## 9. API considerations

> Каталоги пурраи endpoint → [endpoint-catalog](../06-api/endpoint-catalog.md).
> Формати хатогӣ (unified envelope) → [errors](../06-api/errors.md). Version: `/api/v1/`.

Намунаҳои асосӣ (не спецификатсияи пурра):

```
GET   /api/v1/warehouses?type=&branch=&cursor=
POST  /api/v1/warehouses
GET   /api/v1/materials?category=&q=&cursor=
POST  /api/v1/materials
GET   /api/v1/stock/balances?warehouse=&material=&batch=&low_stock=true&cursor=
GET   /api/v1/stock/movements?warehouse=&material=&type=&from=&to=&project=&cursor=   # ledger read

POST  /api/v1/goods-receipts                      # draft
POST  /api/v1/goods-receipts/{id}/post            # Idempotency-Key ҳатмӣ
POST  /api/v1/material-issues                      # body: warehouse, project_id, lines[]
POST  /api/v1/material-issues/{id}/post            # Idempotency-Key; no-negative → 409
POST  /api/v1/transfers/{id}/dispatch
POST  /api/v1/transfers/{id}/receive
POST  /api/v1/returns/{id}/post
POST  /api/v1/adjustments/{id}/approve
POST  /api/v1/inventory-counts/{id}/post
POST  /api/v1/material-requests/{id}/approve
POST  /api/v1/stock/opening-balance               # import; Idempotency-Key
```

- **Ledger read-only:** `/stock/movements` танҳо `GET` — движение аз API таҳрир/нест намешавад
  (BR-2). Ислоҳ = ҳуҷҷати cancel/adjustment.
- **Idempotency:** ҳама `post/dispatch/receive/approve` (движение месозанд) `Idempotency-Key`
  талаб мекунанд — пешгирии дубора-приход/дубора-списание ҳангоми retry
  ([ADR-009](../DECISIONS.md), [errors](../06-api/errors.md)).
- **Optimistic locking:** header edit-и `draft` бо `If-Match: <row_version>` → `409` агар номувофиқ.
- **Pessimistic lock:** posting дар транзаксия `SELECT FOR UPDATE` рӯи StockBalance-и мувофиқ
  (no-negative бехато, зидди race).
- **Pagination:** cursor-based барои `movements`/`balances` (миллионҳо сатр).
- **UoM дар response:** тавозун дар base UoM, вале response метавонад namoиши воҳиди дилхоҳ диҳад
  (conversion дар serializer).

---

## 10. Events (Domain events)

Домен event **мебарорад** ва аз `procurement` event **мегирад**.
Шина/қарордод → [event-architecture](../04-architecture/event-architecture.md);
WS-нома → [websocket-events](../06-api/websocket-events.md).

**Produced:**

| Event | Payload (қисқа) | Истеъмолкунандагон |
|---|---|---|
| `inventory.movement.posted` | `{movement_id, warehouse_id, material_id, type, qty_base}` | valuation, cost-reporting, audit |
| `inventory.stock.balance_changed` | `{warehouse_id, material_id, qty_available}` | WS `stock:{warehouse_id}`, dashboard |
| `inventory.stock.low` | `{warehouse_id, material_id, qty_available, reorder_point}` | notification, procurement (BR-14) |
| `inventory.receipt.posted` | `{receipt_id, warehouse_id, po_id?}` | procurement (PO fulfilment), finance |
| `inventory.issue.posted` | `{issue_id, project_id, total_cost}` | project cost-reporting |
| `inventory.transfer.dispatched` / `.received` | `{transfer_id, from, to}` | dashboard |
| `inventory.adjustment.posted` | `{adjustment_id, type, reason}` | audit, finance (write-off) |
| `inventory.count.posted` | `{count_id, warehouse_id, variance_count}` | audit |
| `inventory.request.submitted` / `.approved` / `.fulfilled` | `{request_id, project_id}` | procurement, notification |

**Consumed (аз procurement):**

`purchase_order.received` → пешниҳоди GoodsReceipt (draft pre-fill).
`purchase_order.cancelled` → бекор кардани GoodsReceipt-и интизорӣ.

Огоҳиномаҳо (захираи кам, request тасдиқ шуд, count-и variance) →
[notification-matrix](../02-product/notification-matrix.md).

---

## 11. Validation

| Майдон / қоида | Санҷиш | Хато (envelope code) |
|---|---|---|
| `code`/`sku` | беназир per company/warehouse | `duplicate_code` (409) |
| `qty` | > 0 (line), `qty_base ≠ 0` | `invalid_quantity` (422) |
| no-negative | issue/out ≤ available (BR-4) | `insufficient_stock` (409) |
| `uom` conversion | ҳамон dimension ё conversion муайян (BR-6) | `uom_conversion_error` (422) |
| `batch_id` | пур ⇔ tracking=batch (BR-7) | `batch_required` / `batch_not_allowed` (422) |
| transfer | `from ≠ to`, ҳамон company (BR-9) | `invalid_transfer` (422) |
| adjustment/count | `reason` пур (BR-10) | `reason_required` (422) |
| currency | === warehouse valuation_currency | `currency_mismatch` (422) |
| post двойной | `Idempotency-Key` такрор | (аз idempotency store — натиҷаи аввал) |
| edit posted | ҳуҷҷат `posted` (BR-8) | `document_immutable` (409) |
| `PATCH` header | `row_version` мувофиқ | `version_conflict` (409) |
| tenant | `company_id` занҷир мувофиқ (INV-W5) | `tenant_mismatch` (403/422) |

Формати ягонаи хато → [errors](../06-api/errors.md).

---

## 12. Edge cases

1. **Race дар issue:** ду storekeeper ҳамзамон аз як тавозун списание мекунанд → `SELECT FOR
   UPDATE` рӯи StockBalance; дуюм no-negative → `409 insufficient_stock`.
2. **Табдили воҳид дар receipt:** харид дар мешок (bag), нигоҳдорӣ дар кг → `MaterialUomConversion`
   (BR-6); агар conversion набошад → `422 uom_conversion_error`.
3. **Batch-и мӯҳлаташ гузашта:** issue аз batch-и `expiry_date < today` → огоҳӣ/манъ (танзими
   company; пешфарз огоҳӣ, ниг. OQ-3).
4. **Negative дар warehouse-и `allow_negative=true`:** иҷозат (масалан анбори транзитӣ/backflush),
   вале event `inventory.stock.low`/alert ва reconciliation зери назорат.
5. **Reversal-и receipt-е, ки қисман списание шудааст:** сторнои receipt метавонад тавозунро манфӣ
   кунад → манъ то return/issue-и вобаста ислоҳ нашавад (Failure §13).
6. **Транзит гумшуда:** transfer дар `in_transit` мемонад (мол нарасид) → InventoryCount дар transit
   warehouse + Adjustment (недостача в пути).
7. **Opening balance-и такрорӣ (import):** `Idempotency-Key`/dry-run; движение-и `opening_balance`
   танҳо як бор ба ҳар (warehouse, material, batch).
8. **Тағйири `base_uom` баъд аз движение:** **манъ** агар material движение/тавозун дорад
   (миграцияи ченак — OQ-2).
9. **Cost-center бе project:** issue ба хароҷоти умумӣ (overhead) → `cost_center` сатри озод,
   `project_id=null` (D-9).
10. **Count дар зери amaliyot:** агар `freeze=false` ва движение ҳангоми count → `system_qty`
    snapshot дар лаҳзаи `start`; движение-и байн ба variance ҳисоб мешавад (OQ-4).

---

## 13. Failure scenarios

| Сенария | Натиҷа | Коркард |
|---|---|---|
| Posting нимкора канда шуд (движение сохта, balance нашуд) | drift-и тавозун | ҳама дар **як транзаксия** (движение + balance atomic); ROLLBACK-и пурра |
| Дукарата post (retry) | дубора-приход/списание | `Idempotency-Key` → натиҷаи аввал; движение такрор нест |
| Event `movement.posted` гум шуд (broker down) | valuation/report кӯҳна | consumer reconcile аз ledger; движение манбаи ҳақиқат аст (на event) |
| Reconciliation drift (`balance ≠ Σ movement`) | тавозуни нодуруст | Celery Beat job муқоиса, `audit_log(source=reconciliation)`, alert; ислоҳ бо Adjustment |
| Reversal баъд аз списание | тавозуни манфӣ | манъ то return/issue ислоҳ (Edge §12.5); reversal guarded |
| Transfer `in_transit` дер мемонад | мол дар роҳ гум | alert-и SLA + InventoryCount/Adjustment дар transit |
| Import-и opening balance хато | тавозуни бардурӯғ | dry-run + validation; движение-и `opening_balance` танҳо аз `inventory.import` |

---

## 14. Security

- **Tenant isolation (CRITICAL):** ҳар query аз tenant-scoped base manager; cross-tenant reach-in
  ба анбор/движение = хатари №1 (§18 R-1). Тестҳои isolation ҳатмӣ (§17). Ниг.
  [threat-model](../08-security/threat-model.md).
- **Inventory fraud (тавозунсозӣ):** движение immutable + SoD (`create` ≠ `approve` барои
  adjustment/count) + `reason` ҳатмӣ + `audit_log` бо actor. Ҳеҷ silent edit-и тавозун (BR-2/BR-10).
- **Cost data exposure:** `avg_cost`, `unit_cost`, `valuation` танҳо бо `inventory.cost.view`;
  storekeeper метавонад қатъан бе нарх кор кунад (нарх маълумоти тиҷоратии ҳассос).
- **IDOR:** дастрасӣ ба `warehouse/{id}` ё `movement/{id}`-и tenant-и дигар → `404` (не `403`).
- **No-negative bypass:** `allow_negative` танҳо аз `inventory.warehouse.manage` (Admin/Wh Manager);
  тағйири он audit мешавад.
- **Idempotency:** ҳама posting endpoint `Idempotency-Key` — зидди double-submit-и молиявӣ.
- **Import:** rate-limit + permission-и алоҳида (`inventory.import`); opening_balance движение танҳо
  аз import.

---

## 15. Audit

Ҳар амали мутатсионӣ ба append-only [audit_log](../05-data/entity-catalog.md) менависад:
`actor, company, branch, role, action, entity_type, entity_id, old, new, reason, request_id,
ip, user_agent, ts, source`.

Амалҳои ҳатман audit-шаванда:

- `movement.posted` (ledger append — низ дар худ immutable).
- `receipt/issue/transfer/return.posted`, `.cancelled` (reversal).
- `adjustment.posted` / `.approved` (бо `reason`), `count.posted` (variance).
- `request.approved` / `.rejected`.
- `warehouse.allow_negative` тағйир, `material.base_uom` тағйир, min-stock тағйир.
- `opening_balance` import (бо шумораи сатр ва Idempotency-Key).

`reason` барои adjustment/count/reversal/return **ҳатмист** (BR-10, §11).

---

## 16. Performance

- **Индексҳо:** StockBalance unique `(company_id, warehouse_id, location_id, material_id,
  batch_id)`; движение `(company_id, warehouse_id, material_id, occurred_at)` ва
  `(company_id, document_type, document_id)`; партиал барои `low_stock`
  (`qty_available < reorder_point`).
- **Ledger масштаб:** StockMovement метавонад миллионҳо сатр шавад → cursor pagination,
  **партитсия аз рӯи `company_id`/сол** (Assumption A-W2, OQ-1).
- **StockBalance projection** (D-2): read-и тавозун бе агрегати ledger; навсозии atomic ҳангоми posting.
- **No-negative lock:** `SELECT FOR UPDATE` танҳо рӯи сатри мувофиқи StockBalance (не ҷадвали пурра)
  → contention паст.
- **WS delta:** `stock:{warehouse_id}` танҳо тағйироти тавозун, на re-fetch.
- **Reconciliation job** (Celery Beat) даврӣ (масалан шабона) `Σ movement` vs balance-ро месанҷад —
  барои анбори калон батчӣ.
- **Assumption A-W1:** масштаби воқеӣ ~10³–10⁴ material ва 10⁴–10⁶ движение/сол; агар зиёдтар →
  партитсия/архив (OQ-1).

---

## 17. Testing

- **Tenant isolation:** анбор/движение-и tenant A аз JWT-и B → `404`; base manager ҳамеша
  `company_id` мебандад.
- **No-negative (INV-W1):** issue > available → `409`; тести конкурентӣ (ду issue параллел) →
  танҳо яке то ҳадди тавозун муваффақ.
- **Ledger immutability (INV-W2):** UPDATE/DELETE-и движение рад; ислоҳ танҳо тавассути reversal.
- **Reconciliation (INV-W3):** drift-и сунъӣ сохта, job ислоҳ ва `audit(source=reconciliation)` менависад.
- **Unit conversion (INV-W7):** t→kg (×1000), м²↔м² ok; count→weight бе conversion → `422`.
- **Batch (INV-W6):** tracking=batch бе batch_id → `422`; tracking=none бо batch_id → `422`.
- **Transfer:** dispatch no-negative дар манбаъ; receive движение-и in; `from=to` → `422`.
- **Adjustment/Count SoD:** созанда наметавонад approve кунад; posting движение бо reason.
- **WAC:** ду receipt бо нархи гуногун → `avg_cost` дуруст миёна; issue arzishро аз avg_cost мегирад.
- **Idempotency:** дукарата `post` бо як key → як движение.
- **Cost exposure:** бе `inventory.cost.view` майдонҳои нарх дар response нестанд.

Ниг. [11-quality](../11-quality/).

---

## 18. Risks & Decisions summary

| ID | Қарор / Хатар | Rationale | Trade-off | Risk / Mitigation | Alternative (рад) |
|---|---|---|---|---|---|
| **D-1** | StockMovement = immutable append-only ledger; тавозун derived | audit/ихтилоф/дурустӣ (мисли Payment) | ҳаҷми ҷадвал | query гарон → StockBalance projection | таҳрири мустақими тавозун |
| **D-2** | StockBalance denormalized projection | read-и зуд + no-negative lock | drift эҳтимол | reconciliation job + atomic posting | ҳисоб аз ledger ҳар бор (суст) |
| **D-3** | No-negative default `true`, per-warehouse override | захираи физикӣ манфӣ намешавад | баъзе workflow (backflush) сахттар | `allow_negative` + audit + alert | ҳамеша иҷозати манфӣ (нодуруст) |
| **D-4** | Batch tracking **ихтиёрӣ** per material | на ҳама масолеҳ мӯҳлат/партия дорад | ду роҳи калид (бо/бе batch) | мураккабии query/index | ҳамеша batch (overhead) / ҳеҷ (бе traceability) |
| **D-5** | Valuation = WAC (средневзвешенная) | оддӣ, ба Point-of-issue вобаста нест | камтар дақиқ аз FIFO | (revaluation adjustment) | FIFO (мураккаб), standard cost |
| **D-6** | Conversion дар як dimension; cross бо MaterialUomConversion | пешгирии хатои ченак | танзими иловагӣ per material | ноустувории factor → validation | conversion озод (хатарнок) |
| **D-7** | Движение дар base UoM | агрегат/тавозун содда | миқдори воридро low store | `qty_entered/uom_entered` нигоҳ дошта мешавад | store дар воҳиди воридшуда |
| **D-8** | Transfer дуқадама (in-transit) ихтиёрӣ | назорати мол дар роҳ | сатри ҳолати иловагӣ | transit гумшуда → count/adjustment | ҳамеша як-қадама (бе назорати роҳ) |
| **D-9** | Cost-center = Project (+ сатри озод) | тахсиси хароҷот ба лоиҳа (MVP-и Operations) | ProjectStage/WorkPackage нест | дақиқии паст → future (OQ-5) | cost-center-и мустақил комил |
| **D-10** | MaterialRequest ≠ PurchaseRequest | pull аз анбор ≠ харид аз берун | ду entity/раванд | ошуфтагии корбар → UX аниқ | як entity (ошуфта) |
| **R-1** | Cross-tenant leak | — | — | **CRITICAL** → isolation tests | — |
| **R-2** | Inventory fraud (тавозунсозӣ) | — | — | immutable + SoD + audit + reason | — |

Қарорҳои сатҳи платформа → [DECISIONS](../DECISIONS.md) ва [14-decisions/](../14-decisions/).

---

## 19. Open questions

- **OQ-1.** Партитсияи StockMovement (аз рӯи company/сол) — аз кадом ҳаҷм фаъол шавад? Стратегияи архив?
- **OQ-2.** Тағйири `base_uom`-и Material баъд аз движение — манъ/migration/versioning?
- **OQ-3.** Масолеҳи мӯҳлатдор (expiry) — issue аз batch-и гузашта: манъ ё огоҳӣ? FEFO (first-expiry-
  first-out) лозим аст ё не?
- **OQ-4.** InventoryCount: freeze-и ҳатмии анбор ҳангоми count ё иҷозати амалиёти параллел бо snapshot?
- **OQ-5.** Cost-center: ProjectStage/WorkPackage/смета (estimate) ба ҷои Project-и умумӣ — кай ба модел ворид шавад?
- **OQ-6.** Valuation: оё FIFO ба ғайр аз WAC барои баъзе company лозим мешавад (танзими per-company)?
- **OQ-7.** Serial tracking (`tracking=serial`) — барои таҷҳизот лозим аст ё танҳо batch кофист?
- **OQ-8.** Интегратсия бо `finance` Ledger — оприходование/списание чӣ гуна ба ҳисобҳои муҳосибӣ мепайвандад?

Пурра → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md). Фарзияҳо → [ASSUMPTIONS](../ASSUMPTIONS.md).

---

## 20. Acceptance criteria

1. Warehouse (central/site/virtual/transit) + StorageLocation (ихтиёрӣ) + MaterialCategory/Material/
   UoM CRUD доранд; `code/sku` беназир.
2. StockMovement дафтари **immutable** аст (UPDATE/DELETE рад); тавозун = ҷамъи движение (INV-W3
   бо тест).
3. **No-negative-stock** (BR-4) бо `SELECT FOR UPDATE` + тести конкурентӣ исбот мешавад; `allow_negative`
   override дорад.
4. GoodsReceipt/MaterialIssue/Transfer/Return/Adjustment/InventoryCount/MaterialRequest state
   machine-и §7-ро доранд; posting движение-и дуруст (§6.9.1) месозад.
5. Ислоҳ = **reversal (сторно)** (BR-2), на таҳрир; posted document immutable (BR-8).
6. **Unit conversion** дар як dimension + MaterialUomConversion; движение дар base UoM (BR-5/6).
7. **Batch** ихтиёрӣ per material; batch_id ⇔ tracking=batch (INV-W6).
8. Issue/движение `project_id`/cost_center мебарад (тахсиси хароҷот, D-9).
9. **Min-stock:** `qty_available < reorder_point` → event `inventory.stock.low` + notification.
10. Tenant isolation: cross-tenant → `404`; SoD барои adjustment/count/request; ҳар мутатсия
    `audit_log` бо `reason`.
11. Валюта = Decimal, currency-aware; valuation бо WAC (BR-11, D-5).

---

### Ҳуҷҷатҳои алоқаманд

- Истилоҳот → [GLOSSARY](../GLOSSARY.md) (§7 Анбор ва таъминот)
- Company / Branch → [companies](./companies.md) · Project (cost-center) → [properties](./properties.md)
- Харид (Supplier/PurchaseOrder/RFQ/PurchaseRequest) → [procurement](./procurement.md) *(future domain)*
- Entity catalog → [entity-catalog](../05-data/entity-catalog.md) ·
  Status transitions → [status-transitions](../05-data/status-transitions.md) ·
  Invariants → [invariants](../05-data/invariants.md)
- Endpoints → [endpoint-catalog](../06-api/endpoint-catalog.md) · Errors → [errors](../06-api/errors.md)
- Events → [event-architecture](../04-architecture/event-architecture.md) ·
  WS → [websocket-events](../06-api/websocket-events.md)
- Permissions → [permissions-matrix](../02-product/permissions-matrix.md) ·
  Roles → [user-roles](../02-product/user-roles.md) ·
  Business rules → [business-rules](../02-product/business-rules.md) ·
  Notifications → [notification-matrix](../02-product/notification-matrix.md)
- Security → [threat-model](../08-security/threat-model.md)
- Excel import → [excel-import](./imports-exports.md)
- Decisions → [DECISIONS](../DECISIONS.md) · [14-decisions/](../14-decisions/)
