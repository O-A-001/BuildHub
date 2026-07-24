# Domain: Properties (Амволи ғайриманқул — иерархия, нарх, шахматка)

> Домени асосии BuildHub Core. Ин ҷо сохтори физикии амволи ширкати сохтмонӣ,
> нархгузории воҳидҳо ва **Chessboard (шахматка)** тавсиф мешавад.
> Истилоҳи ягона → [GLOSSARY](../GLOSSARY.md). Қарорҳо → [DECISIONS](../DECISIONS.md).

Домени `properties` як Django app дар доираи **modular monolith** аст. Ӯ ба `common`
ва `company` (tenant) вобаста аст; аз домени `sales` (Booking/Contract/Sale) **фақат
тавассути domain events + service layer** ҳамкорӣ мекунад — direct ORM reach-in манъ
(ниг. [Dependency rule](../04-architecture/event-architecture.md)).

---

## 1. Purpose (Ҳадаф)

Домени Properties ҷавобгӯ аст барои:

1. Сохтани **иерархияи физикии амвол**: Project → Building → Block → Entrance (подъезд)
   → Floor → Unit — ҳамеша дар ҳамин тартиб.
2. Нигоҳдории **атрибутҳои воҳид** (майдон/area, тип, ҳолат/status, нарх).
3. **Нархгузорӣ**: базавӣ барои м² (base price per m²), нархи тасдиқшуда (approved price),
   таърихи нарх (price history) ва currency-awareness.
4. Пешниҳоди **Chessboard (шахматка)** — намоиши matrix-и воҳидҳо аз рӯи этаж/подъезд
   бо рангҳои ҳолат, ҳамчун асбоби асосии кории sales-manager.
5. Пешниҳоди read-model барои **Public catalog** (танҳо воҳидҳои published).

Домен **соҳиби ҳолати воҳид (Unit.status)** аст, аммо тағйироти ҳолатро асосан
домени `sales` тавассути event-ҳо ба вуҷуд меорад (ниг. §7 Workflow).

---

## 2. Scope (Доира)

**Дар доира (MVP, Phase 1):**

- CRUD-и Project, Building, Block, Entrance, Floor, Unit.
- Unit typing, area, status lifecycle (draft → … → sold/cancelled).
- Base price per m², approved price, price history, currency (TJS/USD).
- Chessboard read API + фильтрҳо + bulk-амалиёт (bulk price, bulk publish).
- Public catalog projection (read-only).
- Excel import-и воҳидҳо (ниг. §9, [import spec](./imports-exports.md)).

**Берун аз доира (ҷудо нигоҳ дор):**

- Booking / Contract / Sale худ — домени [sales](./crm.md).
- Discount approval workflow — [discount approval](./crm.md#discount-approval)
  ва [business-rules](../02-product/business-rules.md); ин ҷо танҳо **точки интеграции**.
- CRM (Lead/Client/Customer) — [crm](./crm.md).
- Payment schedule / Payment / Receipt — [finance](./finance.md).
- BIM, Digital Twin, interactive 3D-plan, cadastral integration — **future**
  ([13-future](../13-future/)). Ин ҷо танҳо placeholder-майдонҳо (`plan_polygon`, `cadastral_number`).

---

## 3. Actors (Акторҳо)

| Actor | Нақш дар домен | Scope |
|---|---|---|
| **Super Admin** (платформа) | не бо data-и tenant кор мекунад | — |
| **Company Admin** | сохтани project/building, тасдиқи нарх, block/unblock | company |
| **Project Manager** | идораи иерархия ва воҳидҳои як project | project |
| **Sales Manager** | публикатсия, дидани chessboard, тағйири нархи базавӣ (то тасдиқ) | project/branch |
| **Sales Agent** | танҳо дидани воҳид/нарх, эҷоди booking (аз домени sales) | own/project |
| **Import operator** | Excel import-и воҳидҳо | project |
| **System / Sales service** | тағйири Unit.status тавассути event | — |
| **Public / Customer** | танҳо воҳидҳои published (read) | — |

Нақшҳои пурра → [user-roles](../02-product/user-roles.md).
Матритсаи иҷозат → [permissions-matrix](../02-product/permissions-matrix.md).

---

## 4. Definitions (Таърифҳо)

Истилоҳи каноникӣ дар [GLOSSARY](../GLOSSARY.md); ин ҷо контексти домен:

- **Project (лоиҳа)** — комплекси сохтмонӣ/девелоперӣ (як ё якчанд бино).
- **Building (бино)** — иншооти алоҳида дар доираи project.
- **Block (блок/секция)** — қисми конструктивии бино. **Ихтиёрӣ (optional layer)** —
  на ҳама бино блок дорад (ниг. Decision D-2).
- **Entrance (подъезд)** — вуруд; одатан як стек этажҳо.
- **Floor (этаж, қабат)** — қабат; метавонад зеризаминӣ (underground, манфӣ) бошад.
- **Unit (воҳид)** — объекти фурӯшшаванда: квартира/офис/retail/warehouse/garage/parking/other.
- **Chessboard (шахматка)** — matrix-и воҳидҳо: сатр = этаж, сутун = воҳид дар подъезд,
  ранг = status. Асбоби асосии кории sales.
- **Base price per m² (нархи базавии як м²)** — нархи каталогӣ пеш аз discount.
- **Approved price (нархи тасдиқшуда)** — нархи ниҳоии воҳид (метавонад аз base фарқ кунад).
- **Sellable area (майдони фурӯшшаванда)** — майдоне, ки нарх аз рӯи он ҳисоб мешавад.

---

## 5. Business rules (Қоидаҳои бизнес)

> Қоидаҳои инвариантӣ ба [invariants](../05-data/invariants.md) низ ворид мешаванд.

- **BR-1.** Ҳар сатр `company_id` дорад ва `company_id`-и фарзанд === `company_id`-и падар
  (Project → … → Unit). Tenant-и омехта = **CRITICAL** (ниг. §14).
- **BR-2.** Иерархия қатъӣ: Unit ҳатман ба як Floor, Floor ба як Entrance, Entrance ба
  Block **ё** бевосита ба Building (агар блок набошад), Block ба Building, Building ба Project.
- **BR-3.** `Unit.code` дар доираи **як project** беназир (unique per project).
- **BR-4.** Воҳид дар як вақт **танҳо ЯК booking-и фаъол** дошта метавонад
  (single active booking — INV-U1, §6.7).
- **BR-5.** Воҳид дар ҳолати `sold` **booking қабул намекунад** ва нарх/атрибути асосиро
  бе сторно тағйир додан мумкин нест.
- **BR-6.** `approved_price > 0` ва `currency` === `project.currency`. Money = **Decimal**,
  currency-aware, **НЕ float** (ниг. [DECISIONS](../DECISIONS.md#money)).
- **BR-7.** Ҳар тағйири нарх сатри нав дар **UnitPriceHistory** (append-only, immutable)
  месозад; таърих таҳрир/нест намешавад — ислоҳ = сатри нав (reversal/сторно).
- **BR-8.** Публикатсия (`is_published = true`) танҳо агар воҳид `approved_price` ва
  `unit_type` ва `area_total` дошта бошад ва status ∈ {available}.
- **BR-9.** Тағйири `Unit.status` танҳо тавассути **service layer** (`UnitStatusService`);
  direct `unit.status = x; unit.save()` дар domain-ҳои дигар манъ.
- **BR-10.** Тағйири нархи базавӣ иҷозат аст, аммо `approved_price` тағйирёбанда танҳо
  бо иҷозати `properties.pricing.approve` ё тавассути discount-approval (ниг. sales).
- **BR-11.** Ҳар update-и Unit/Project optimistic lock (`row_version`) талаб мекунад (INV-U2).

---

## 6. Data model (Модели маълумот)

> Каталоги пурраи entity → [entity-catalog](../05-data/entity-catalog.md).
> Диаграммаи ER → [domain-diagrams/properties.md](./properties.md).
> Танҳо майдонҳои калидӣ ин ҷо (не DDL-и пурраи production).

### 6.1 Project

| Field | Type | Notes |
|---|---|---|
| `id` | UUID (pk) | |
| `company_id` | FK → Company | tenant, indexed |
| `name` | varchar(200) | |
| `slug` | varchar(120) | unique per company (public URL) |
| `status` | enum `project_status` | ниг. §6.6 |
| `currency` | char(3) | default `TJS`; `USD` supported (ADR: як currency ба project — D-3) |
| `city`, `district`, `address` | varchar | |
| `geo_lat`, `geo_lng` | Decimal(9,6) nullable | харитаи public |
| `start_date`, `planned_completion_date`, `actual_completion_date` | date nullable | |
| `cover_image_id` | FK → File nullable | object storage (ниг. [files](../04-architecture/file-storage.md)) |
| `is_published` | bool | намоиш дар public catalog |
| `row_version` | int | optimistic lock |
| `created_at/updated_at/created_by` | | audit |

### 6.2 Building

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | |
| `company_id`, `project_id` | FK | tenant + падар |
| `name` / `number` | varchar | |
| `floors_above` | int | этажҳои болозаминӣ |
| `floors_underground` | int | зеризаминӣ (парковка/техникӣ) |
| `construction_stage` | enum | `foundation / structure / finishing / commissioned` |
| `commissioning_date` | date nullable | сдача |
| `position` | int | тартиби намоиш |
| `row_version`, timestamps | | |

### 6.3 Block (optional)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `building_id` | | |
| `name` / `number` | varchar | |
| `position` | int | |

> Агар бино блок надошта бошад, як «default block» ботинӣ сохта мешавад **ё** Entrance
> бевосита ба Building мебандад. Ниг. Decision **D-2** (§18/Decisions).

### 6.4 Entrance (подъезд)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id` | | |
| `block_id` **ё** `building_id` | FK (яктоаш) | вобаста ба D-2 |
| `number` | varchar | |
| `floors_from`, `floors_to` | int | диапазони этаж |
| `position` | int | |

### 6.5 Floor (этаж)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `entrance_id` | | |
| `number` | int | метавонад манфӣ (underground) ё 0 (ground) |
| `floor_type` | enum | `residential / commercial / technical / parking / underground` |
| `plan_image_id` | FK → File nullable | нақшаи этаж |

### 6.6 Unit (воҳид) — entity-и марказӣ

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK → Company | tenant, indexed |
| `project_id` | FK (denormalized) | барои scoping/chessboard/фильтр |
| `building_id`, `block_id`, `entrance_id`, `floor_id` | FK | иерархия; `block_id` nullable |
| `code` | varchar(40) | рақами воҳид; **unique per project** (BR-3) |
| `cadastral_number` | varchar nullable | future |
| `unit_type` | enum `unit_type` | ниг. §6.6.1 |
| `rooms_count` | int nullable | барои apartment |
| `area_total` | Decimal(8,2) | умумӣ, > 0 |
| `area_living` | Decimal(8,2) nullable | зист |
| `area_kitchen` | Decimal(8,2) nullable | |
| `area_balcony` | Decimal(8,2) nullable | балкон/лоджия |
| `area_sellable` | Decimal(8,2) | асос барои нарх; default = `area_total` |
| `ceiling_height` | Decimal(3,2) nullable | м |
| `finishing_type` | enum | `none / rough(черновая) / pre_finish / turnkey(под ключ)` |
| `orientation` | varchar nullable | самт/манзара |
| `status` | enum `unit_status` | denormalized, ниг. §6.6.2 (D-1) |
| `base_price_per_m2` | Decimal(14,2) nullable | currency = project |
| `approved_price` | Decimal(16,2) nullable | нархи ниҳоӣ (BR-6) |
| `price_valid_from` | timestamptz nullable | |
| `current_booking_id` | FK → Booking nullable | denormalized (single active, INV-U1) |
| `current_contract_id` | FK → Contract nullable | denormalized |
| `sale_id` | FK → Sale nullable | denormalized |
| `plan_polygon` | jsonb nullable | future (interactive plan) |
| `is_published` | bool | public catalog (BR-8) |
| `row_version` | int | optimistic lock (INV-U2) |
| `created_at/updated_at/created_by` | | audit |

#### 6.6.1 `unit_type` enum

```
apartment   # квартира
office       # офис
retail       # тиҷоратӣ (магазин/помещение)
warehouse    # склад
garage       # гараж
parking      # ҷойи парковка (машиноместо)
other        # дигар
```

#### 6.6.2 `unit_status` enum (draft → cancelled)

```
draft       # сохта шуд, нашр нашуда; танҳо staff мебинад
available    # свободна — омода барои фурӯш/booking
reserved     # забронирована — booking-и фаъол дорад (BR-4)
contracted   # по договору — Contract баста шуд
sold         # продана — Sale амалӣ шуд
blocked      # заблокирована — муваққатан аз фурӯш берун (техникӣ/ҳуқуқӣ)
cancelled    # воҳид хориҷ/бекор шуд (иерархия тағйир ёфт)
```

> **Decision D-1 — Unit.status denormalized (сохта нигоҳ дошта, на танҳо ҳисобшаванда).**
> **Rationale:** Chessboard бояд ҳазорон воҳидро зуд ранг кунад; ҳисоби real-time аз
> Booking/Contract/Sale JOIN-и вазнин мешуд.
> **Trade-off:** хатари ноҳамоҳангӣ (status ≠ ҳолати воқеии booking).
> **Risk:** drift агар event гум шавад → mitigations: (a) ягона нуқтаи навиштан `UnitStatusService`,
> (b) reconciliation job (Celery Beat) ки status-ро бо booking/contract/sale муқоиса мекунад.
> **Alternative (рад шуд):** status computed view — оддӣ, вале барои chessboard-и калон суст.

### 6.7 UnitPriceHistory (append-only ledger)

| Field | Type | Notes |
|---|---|---|
| `id`, `company_id`, `unit_id` | | |
| `base_price_per_m2` | Decimal(14,2) | snapshot |
| `area_used` | Decimal(8,2) | area_sellable ҳангоми ҳисоб |
| `computed_base_total` | Decimal(16,2) | `area_used * base_price_per_m2` |
| `approved_price` | Decimal(16,2) | |
| `currency` | char(3) | |
| `reason` | text | сабаб (ҳатмӣ) |
| `source` | enum | `manual / import / bulk / revaluation / discount_approval` |
| `valid_from` | timestamptz | |
| `approved_by` | FK → User nullable | |
| `created_at` | | **immutable** — UPDATE/DELETE манъ (BR-7) |

> **Decision D-4 — нарх ledger-like (append-only), на майдони таҳриршаванда.**
> **Rationale:** нарх ба созишнома/пардохт таъсир мерасонад; таърих барои audit ва
> ихтилофи ҳуқуқӣ зарур. **Trade-off:** ҳаҷми бештари ҷадвал. **Risk:** query-и «нархи
> ҷорӣ» гаронтар → mitigations: denormalized `Unit.approved_price` ҳамчун snapshot-и охирин.
> **Alternative (рад шуд):** таҳрири мустақими нарх — сабук, вале audit-ро вайрон мекунад.

### 6.8 Invariants (муҳим)

| ID | Invariant | Enforcement |
|---|---|---|
| **INV-U1** | Як Unit ↔ ҳадди аксар як booking-и фаъол | partial unique index `(unit_id) WHERE booking.status='active'` дар домени sales + `SELECT FOR UPDATE` |
| **INV-U2** | Update танҳо бо `row_version`-и мувофиқ | optimistic lock; номувофиқ → `409 conflict` |
| **INV-U3** | `company_id` дар тамоми занҷир якхела | tenant-scoped base manager + validation ҳангоми create |
| **INV-U4** | `area_total > 0`, `0 < area_sellable ≤ area_total` | DB CHECK + serializer |
| **INV-U5** | `approved_price` currency === project currency | validation ҳангоми set/approve |
| **INV-U6** | `status='sold'` → атрибути асосӣ immutable (бе сторно) | service guard |
| **INV-U7** | `is_published=true` → status='available' ва нарх мавҷуд | serializer + DB trigger/constraint |

Пурра → [invariants](../05-data/invariants.md).

---

## 7. Workflow (Ҷараёни ҳолати воҳид)

Ҳолати воҳид асосан аз домени **sales** тавассути event идора мешавад. Тағйироти дастӣ:
`publish`, `block/unblock`, `cancel`. Ҳама аз `UnitStatusService` мегузаранд (BR-9).

### 7.1 State transition table

| # | From | To | Trigger / Event | Guard | Actor |
|---|---|---|---|---|---|
| T1 | `draft` | `available` | `publish_unit` | нарх + type + area мавҷуд (BR-8) | Sales Mgr / Admin |
| T2 | `available` | `reserved` | ⟵ `booking.created` | unit available; INV-U1; `SELECT FOR UPDATE` | System (sales) |
| T3 | `reserved` | `available` | ⟵ `booking.cancelled` / `booking.expired` | — | System |
| T4 | `reserved` | `contracted` | ⟵ `contract.signed` | booking-и фаъол ба ҳамон client | System |
| T5 | `contracted` | `sold` | ⟵ `sale.completed` | contract active | System |
| T6 | `contracted` | `available` | ⟵ `contract.terminated` (расторжение/сторно) | approval | System / Admin |
| T7 | `sold` | `available` | ⟵ `sale.reversed` (сторно) | approval сатҳи ADR | Admin |
| T8 | `available` / `draft` | `blocked` | `block_unit` | `reason` ҳатмӣ | Admin |
| T9 | `blocked` | `available` | `unblock_unit` | — | Admin |
| T10 | `available` / `draft` / `blocked` | `cancelled` | `cancel_unit` | booking/contract/sale-и фаъол НЕ | Admin |
| T11 | `available` | `draft` | `unpublish_unit` | booking-и фаъол НЕ | Sales Mgr / Admin |

**Гузаришҳои манъшуда (намуна):** `sold → cancelled` (аввал сторнои sale), `reserved → sold`
(бе марҳилаи contract), `cancelled → *` (ниҳоӣ). Ҳама transition-и номавҷуд → `422` (ниг. §11).

Диаграмма ва матритсаи пурраи гузариш → [status-transitions](../05-data/status-transitions.md).

### 7.2 Pricing workflow (қисқа)

```
set base price (Sales Mgr)         →  Unit.base_price_per_m2, UnitPriceHistory(source=manual)
propose approved price             →  агар = base → auto; агар discount → discount-approval (sales)
approve (properties.pricing.approve)→ Unit.approved_price + price_valid_from + history entry
publish                            →  is_published=true (BR-8)
```

Discount/скидка аз рӯи ҳадди ваколат → [business-rules](../02-product/business-rules.md)
ва [sales/discount-approval](./crm.md#discount-approval).

### 7.3 Chessboard (шахматка) — read model

- **Layout:** сатрҳо = этажҳо (аз боло ба поён), сутунҳо = воҳидҳо дар як подъезд/блок.
- **Cell:** `code`, `area_total`, `rooms_count`, `approved_price`, ранг аз `status`.
- **Grouping:** Building → (Block) → Entrance.
- **Фильтрҳо:** status, unit_type, rooms, area range, price range, floor range, published.
- **Bulk (аз chessboard):** `bulk_publish`, `bulk_set_base_price`, `bulk_block` — ҳар як
  `Idempotency-Key` талаб мекунад ва аз service layer мегузарад.
- **Realtime:** тағйири status → event `property.unit.status_changed` → WS channel
  `chessboard:{project_id}` (ниг. [websocket-events](../06-api/websocket-events.md)) → cell навшавӣ.

> **Decision D-5 — Chessboard = read-model алоҳида (denormalized projection).**
> **Rationale:** query-и як project метавонад ҳазорон воҳидро баргардонад; JOIN-и
> booking/contract/sale ба performance зарар мезанад. **Trade-off:** зарурати нигоҳдории
> projection. **Risk:** stale cell → mitigations: WS push + TTL cache invalidation дар
> event. **Alternative (рад шуд):** query-и мустақим бо JOIN дар ҳар кушодани шахматка.

---

## 8. Permissions (Иҷозатҳо)

Формат: `domain.action` (RBAC + scope: company / branch / project). Пурра →
[permissions-matrix](../02-product/permissions-matrix.md).

| Permission code | Тавзеҳ |
|---|---|
| `properties.project.view` | дидани project/building/tree |
| `properties.project.create` / `.update` / `.delete` | идораи project |
| `properties.project.publish` | нашр дар public catalog |
| `properties.building.manage` | building/block/entrance/floor CRUD |
| `properties.unit.view` | дидани воҳид |
| `properties.unit.create` / `.update` / `.delete` | CRUD-и воҳид |
| `properties.unit.publish` | publish/unpublish (T1/T11) |
| `properties.unit.change_status` | block/unblock/cancel (T8–T10) |
| `properties.pricing.view` | дидани нарх/таърих |
| `properties.pricing.set_base` | тағйири base price per m² |
| `properties.pricing.approve` | тасдиқи approved_price (BR-10) |
| `properties.chessboard.view` | дидани шахматка |
| `properties.import` | Excel import |

**Ҷудосозии ваколат (SoD):** `pricing.set_base` ва `pricing.approve` метавонанд ба
нақшҳои гуногун таъин шаванд, то як нафар нархро худаш нагузорад ва худаш тасдиқ накунад
(mitigates price-manipulation, §14).

---

## 9. API considerations

> Каталоги пурраи endpoint → [endpoint-catalog](../06-api/endpoint-catalog.md).
> Формати хатогӣ (unified envelope) → [errors](../06-api/errors.md). Version: `/api/v1/`.

Намунаҳои асосӣ (не спецификатсияи пурра):

```
GET   /api/v1/projects?status=&published=&cursor=
POST  /api/v1/projects
GET   /api/v1/projects/{id}/tree           # Building→Block→Entrance→Floor→Unit counts
GET   /api/v1/units?project=&building=&floor=&status=&type=&rooms=&price_min=&price_max=&cursor=
POST  /api/v1/units
PATCH /api/v1/units/{id}                    # If-Match: <row_version>  → 409 агар номувофиқ
POST  /api/v1/units/{id}/publish
POST  /api/v1/units/{id}/block              # body: {reason}
POST  /api/v1/units/{id}/cancel
POST  /api/v1/units/{id}/price              # set base / approved; body бо reason
POST  /api/v1/units/bulk-price              # Idempotency-Key ҳатмӣ
GET   /api/v1/projects/{id}/chessboard?building=&entrance=&status=
# Public (танҳо published):
GET   /api/v1/public/catalog/projects
GET   /api/v1/public/catalog/units?project=&type=&price_max=
```

- **Pagination:** cursor-based барои `units` (рӯйхати калон) — ниг. [DECISIONS](../DECISIONS.md#pagination).
- **Optimistic locking:** `PATCH` `row_version`-ро тавассути `If-Match` ё майдони body
  талаб мекунад; номувофиқ → `409 conflict` (INV-U2).
- **Idempotency:** bulk ва амалиёти нархи такроршаванда `Idempotency-Key` мегиранд.
- **Chessboard response** projection аст (cell-ҳои сабук), на entity-и пурраи Unit.
- **Public API** танҳо snapshot-и майдонҳои ҷамъиятӣ (code, area, rooms, approved_price,
  status ба «available/забронирована») — бидуни маълумоти дохилӣ (base price, booking_id).

---

## 10. Events (Domain events)

Домен event **мебарорад** (produce) ва аз sales event **мегирад** (consume).
Шина/қарордод → [event-architecture](../04-architecture/event-architecture.md);
WS-нома → [websocket-events](../06-api/websocket-events.md).

**Produced:**

| Event | Payload (қисқа) | Истеъмолкунандагон |
|---|---|---|
| `property.project.published` | `{project_id}` | public catalog |
| `property.unit.created` | `{unit_id, project_id}` | chessboard, search index |
| `property.unit.updated` | `{unit_id, changed_fields}` | chessboard, cache invalidation |
| `property.unit.status_changed` | `{unit_id, old, new, source}` | chessboard(WS), notifications, audit |
| `property.unit.price_changed` | `{unit_id, approved_price, currency}` | chessboard, public catalog, notifications |
| `property.unit.published` | `{unit_id}` | public catalog |

**Consumed (аз sales — асоси T2–T7):**

`booking.created`, `booking.cancelled`, `booking.expired`, `contract.signed`,
`contract.terminated`, `sale.completed`, `sale.reversed` → `UnitStatusService`.

Огоҳиномаҳо (нарх/статус ба менеҷер, «воҳид фурӯхта шуд» ва ғ.) →
[notification-matrix](../02-product/notification-matrix.md).

---

## 11. Validation

| Майдон / қоида | Санҷиш | Хато (envelope code) |
|---|---|---|
| `code` | беназир дар project (BR-3) | `unit_code_duplicate` (409) |
| `area_total` | > 0 | `invalid_area` (422) |
| `area_sellable` | `0 < ≤ area_total` (INV-U4) | `invalid_area` (422) |
| `unit_type` | ∈ enum | `invalid_enum` (422) |
| `approved_price` | > 0, currency === project (BR-6/INV-U5) | `invalid_price` / `currency_mismatch` (422) |
| status transition | ∈ table §7.1 | `invalid_status_transition` (422) |
| `publish` | нарх+type+area мавҷуд (BR-8) | `unit_not_publishable` (422) |
| `cancel` | booking/contract/sale-и фаъол нест (T10) | `unit_has_active_relations` (409) |
| `PATCH` | `row_version` мувофиқ (INV-U2) | `version_conflict` (409) |
| tenant | `company_id`-и падар===фарзанд (INV-U3) | `tenant_mismatch` (403/422) |

Формати ягонаи хато → [errors](../06-api/errors.md).

---

## 12. Edge cases

1. **Race дар booking:** ду агент ҳамзамон як воҳидро бронь мекунанд → `SELECT FOR UPDATE`
   + partial unique index; дуюм `409 unit_not_available` (INV-U1).
2. **Тағйири нарх ҳангоми booking-и фаъол:** booking нархро **snapshot** мегирад; тағйири
   base price ба booking-и мавҷуд таъсир намекунад (қоида дар домени sales).
3. **Import-и такрорӣ:** `code`-и такрорӣ дар як project → сатр rejected бо гузориши хато;
   re-import бо `Idempotency`/dry-run (ниг. [excel-import](./imports-exports.md)).
4. **Этажи манфӣ / ground = 0:** `floor.number` int; UI мутобиқ.
5. **Бино бе блок:** D-2 — Entrance бевосита ба Building; `block_id = null`.
6. **Reassign иерархия:** кӯчонидани воҳид ба floor/entrance-и дигар танҳо агар status ∈
   {draft, available} ва бе booking-и фаъол.
7. **Currency-и project баъд аз сохтан:** тағйир танҳо агар ягон воҳид нарх/booking надорад
   (Open Question OQ-3).
8. **Cancel-и Project бо воҳидҳои sold:** манъ — аввал бояд воҳидҳо ҳал шаванд.
9. **Reconciliation drift:** Unit.status ба booking мувофиқ нест → reconciliation job ислоҳ
   ва `audit_log(source=reconciliation)` менависад.

---

## 13. Failure scenarios

| Сенария | Натиҷа | Коркард |
|---|---|---|
| Event `booking.created` гум шуд (broker down) | Unit `available` мемонад, вале booking фаъол | reconciliation job (Celery Beat) status-ро ислоҳ мекунад; alert |
| Дукарата коркарди event (at-least-once) | эҳтимоли гузариши такрорӣ | consumer idempotent (event_id dedup); гузариш guarded бо ҳолати ҷорӣ |
| `PATCH` дар зери version conflict | тағйирот гум мешуд | `409` → клиент refetch + retry (INV-U2) |
| Bulk price нимкора канда шуд | нархҳои қисман | атомарӣ дар як транзаксия; `Idempotency-Key` барои retry бехавф |
| Public catalog cache stale | нархи кӯҳна дар сайт | invalidation дар `price_changed`/`status_changed` event + TTL |

---

## 14. Security

- **Tenant isolation (CRITICAL):** ҳар query аз tenant-scoped base manager мегузарад;
  cross-tenant reach-in = хатари №1. Тестҳои isolation ҳатмӣ (§17). Ниг.
  [threat-model](../08-security/threat-model.md).
- **Price manipulation:** `set_base` vs `approve` ҷудо (SoD, §8); ҳар тағйир дар
  `UnitPriceHistory` + `audit_log` бо actor/reason.
- **IDOR:** дастрасӣ ба `unit/{id}`-и tenant-и дигар → `404` (не `403`, то мавҷудият ошкор нашавад).
- **Public catalog exposure:** танҳо майдонҳои published/ҷамъиятӣ; `base_price_per_m2`,
  `current_booking_id`, `created_by` ҳеҷ гоҳ ба public serializer намераванд.
- **Authorization пеш аз signing** барои plan/cover image (signed URL, private bucket) —
  ниг. [files](../04-architecture/file-storage.md).
- **Bulk endpoints** rate-limit + permission-и алоҳида (`properties.import`, `pricing.set_base`).

---

## 15. Audit

Ҳар амали мутатсионӣ ба append-only [audit_log](../05-data/entity-catalog.md#audit-log)
менависад: `actor, company, branch, role, action, entity_type, entity_id, old, new, reason,
request_id, ip, user_agent, ts, source`.

Амалҳои ҳатман audit-шаванда:

- `unit.status_changed` (old→new, source: manual/event/reconciliation).
- `unit.price_changed` (base ва/ё approved, reason ҳатмӣ).
- `unit.published / unpublished`, `block / unblock / cancel`.
- `bulk_*` (бо шумораи воҳидҳои таъсирёфта ва Idempotency-Key).
- `project/building` create/update/delete.

`reason` барои block/cancel/price ҳатмист (BR-7, §11).

---

## 16. Performance

- **Индексҳо:** `(company_id, project_id, status)` барои chessboard/фильтр;
  `(project_id, code)` unique; `(company_id, is_published)` барои public;
  партиал `WHERE status='available'`.
- **Chessboard:** projection-и сабук + WS delta; кэши Redis бо key `chessboard:{project}:{building}`,
  invalidation дар `unit.status_changed/price_changed`.
- **Cursor pagination** барои `units` (ҳазорон сатр).
- **N+1:** `select_related`/`prefetch_related` барои tree; агрегатҳо (шумораи available/sold
  дар project) кэш ё materialized counter.
- **Bulk price** дар як транзаксия, батчӣ (масалан 500 воҳид/батч).
- **Assumption A-P1:** масштаби воқеӣ ~10³–10⁴ воҳид ба project; агар 10⁵+ шавад, chessboard
  бояд virtualized/partitioned шавад (Open Question OQ-4).

---

## 17. Testing

- **Tenant isolation:** воҳиди tenant A аз JWT-и tenant B → `404`; query-и base manager
  ҳамеша `company_id` мебандад.
- **INV-U1 (single active booking):** тести конкурентӣ (ду транзаксияи параллел) → танҳо
  яке муваффақ.
- **INV-U2 (optimistic lock):** ду `PATCH` бо як `row_version` → дуюм `409`.
- **State machine:** ҳар transition-и иҷозатдодашуда сабз, ҳар манъшуда `422`.
- **Pricing:** currency mismatch, approved ≤ 0, history append (immutability — UPDATE рад).
- **Publish guard (BR-8):** воҳиди бе нарх publish намешавад.
- **Event consumers idempotent:** такрори `booking.created` ду бор гузариши дубора намедиҳад.
- **Reconciliation:** drift-и сунъӣ сохта, job ислоҳ ва audit менависад.
- **Public serializer:** майдонҳои дохилӣ (base price, booking_id) дар public response нестанд.

Ниг. [11-quality](../11-quality/).

---

## 18. Risks & Decisions summary

| ID | Қарор / Хатар | Rationale | Trade-off | Risk | Alternative (рад) |
|---|---|---|---|---|---|
| **D-1** | Unit.status denormalized | chessboard-и зуд | drift | mitigations: single writer + reconciliation | computed view (суст) |
| **D-2** | Block = optional layer | на ҳама бино блок дорад | ду роҳи FK (block/building) | мураккабии query | Block ҳатмӣ (сунъӣ) |
| **D-3** | Як currency ба project | оддии ҳисоб/гузориш | multi-currency project нашуд | тағйир баъд аз воҳид сахт (OQ-3) | currency ба ҳар воҳид |
| **D-4** | Нарх = append-only ledger | audit/ҳуқуқ | ҳаҷм | query-и нархи ҷорӣ гарон → snapshot | таҳрири мустақим |
| **D-5** | Chessboard read-model | performance | нигоҳдории projection | stale cell → WS+TTL | JOIN real-time |
| **R-1** | Cross-tenant leak | — | — | **CRITICAL** → isolation tests | — |
| **R-2** | Price manipulation | — | — | SoD + audit | — |

Қарорҳои сатҳи платформа → [DECISIONS](../DECISIONS.md) ва
[14-decisions/ADR-*](../14-decisions/).

---

## 19. Open questions

- **OQ-1.** Оё Unit «combined» (муттаҳидшавии ду воҳид) ва «split» дастгирӣ мешавад?
  (модели иерархия ба ин таъсир мекунад — эҳтимол future.)
- **OQ-2.** Ченаки майдон: оё `area_total` ба соҳиб (BTI/кадастр) баста мешавад ё танҳо дохилӣ?
- **OQ-3.** Тағйири `project.currency` баъд аз сохтани воҳидҳо — иҷозат/манъ/migration?
- **OQ-4.** Ҳадди масштаб: агар project 100k+ воҳид дошта бошад — partition/virtualization?
- **OQ-5.** Оё «floor plan polygon» дар MVP лозим аст ё сирф placeholder-и future?
- **OQ-6.** Reserved statusи public — ба муштарӣ «забронирована» нишон дода шавад ё «нест»?

Пурра → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md). Фарзияҳо → [ASSUMPTIONS](../ASSUMPTIONS.md).

---

## 20. Acceptance criteria

1. Иерархияи Project→Building→Block→Entrance→Floor→Unit CRUD дорад; `block` optional (D-2).
2. Unit `unit_type` ва `unit_status` enum-ҳои §6.6.1/§6.6.2-ро дорад; ҳама transition-ҳо
   мувофиқи §7.1 (манъшуда → `422`).
3. INV-U1 (single active booking) ва INV-U2 (optimistic lock) бо тест исбот мешаванд.
4. Нарх: base per m² + approved + history append-only; currency = project (BR-6); ledger
   immutable (BR-7).
5. Chessboard API projection бармегардонад, фильтр ва bulk дорад, WS delta мефиристад.
6. Public catalog танҳо воҳидҳои published-ро бидуни майдонҳои дохилӣ нишон медиҳад.
7. Tenant isolation: дастрасии cross-tenant → `404`; тестҳо мавҷуд.
8. Ҳар мутатсия (status/price/publish/block/cancel/bulk) ба `audit_log` бо `reason` менависад.
9. Excel import воҳидҳоро месозад, `code`-и такрорро рад мекунад, dry-run дорад.

---

### Ҳуҷҷатҳои алоқаманд

- Истилоҳот → [GLOSSARY](../GLOSSARY.md)
- Домени фурӯш (Booking/Contract/Sale) → [sales](./crm.md)
- CRM (Lead/Client/Customer) → [crm](./crm.md)
- Entity catalog → [entity-catalog](../05-data/entity-catalog.md) ·
  Status transitions → [status-transitions](../05-data/status-transitions.md) ·
  Invariants → [invariants](../05-data/invariants.md)
- Endpoints → [endpoint-catalog](../06-api/endpoint-catalog.md) · Errors → [errors](../06-api/errors.md)
- Events → [event-architecture](../04-architecture/event-architecture.md) ·
  WS → [websocket-events](../06-api/websocket-events.md)
- Permissions → [permissions-matrix](../02-product/permissions-matrix.md) ·
  Roles → [user-roles](../02-product/user-roles.md) ·
  Business rules → [business-rules](../02-product/business-rules.md)
- Security → [threat-model](../08-security/threat-model.md)
- Excel import → [excel-import](./imports-exports.md)
