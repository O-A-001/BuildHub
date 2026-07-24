# Bookings — домени Booking (бронь / нигоҳдории муваққатии Unit)

> Домени BuildHub Core — **Booking** ҳамчун нигоҳдории муваққатии (бронь) як Unit барои як Client: lifecycle аз `DRAFT` то `REJECTED`, қоидаи **як booking-и фаъол ба як Unit**, expiry-и худкор (Celery), extend / convert / release, deposit (пешпардохт), locking, idempotency, ҳимоя аз race ва audit.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст: (бронь), (сторно), (подъезд).

Ҳуҷҷатҳои алоқаманд:
- Терминология → [../GLOSSARY.md](../GLOSSARY.md)
- Домени Client → [./clients.md](./clients.md) · Lead → [./leads.md](./crm.md) · Properties/Unit → [./properties.md](./properties.md) · Contracts → [./contracts.md](./contracts.md) · Payments → [./payments.md](./payments.md) · Discounts/Approval → [./discounts.md](../07-workflows/discount-approval.md) · Customer Portal → [./customer-portal.md](./clients.md)
- Rollҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)
- Threats → [../08-security/threat-model.md](../08-security/threat-model.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose

Домени **Booking** имконияти **нигоҳдории муваққатии (бронь)** як Unit-ро барои як Client то муддати муайян таъмин мекунад — то он даме ки тарафҳо ба Contract расанд ё бронь бекор/бархамхӯрад. Booking Unit-ро аз фурӯш ба каси дигар **боздошта** (hold), вале **ӯҳдадории ҳуқуқӣ нест** — ин фарқи қатъии он аз Contract ва Sale аст (ниг. §4).

Ин домен ҷавобгар аст барои:
- Сохтани Booking (Unit + Client + price snapshot + мӯҳлат).
- Кафолати **як booking-и фаъол ба як Unit** (single-active-booking) бо lock + invariant + idempotency.
- **Expiry-и худкор** тавассути Celery/Celery Beat вақте ки `expires_at` гузашт.
- **Extend** (тамдиди мӯҳлат), **convert** (табдил ба Contract), **release/cancel** (бекоркунӣ).
- Идораи **deposit (пешпардохт)** ҳамчун Payment-и алоқаманд (ledger-и immutable, ниг. [./payments.md](./payments.md)).
- Ҳимоя аз **race condition** ҳангоми фишори якхелаи ду фурӯшанда ба як Unit.
- Тавлиди domain event барои синхрони `unit_status` (→ [./properties.md](./properties.md)) ва notifications/audit.

Ин домен **ҷавобгар нест** барои: мантиқи ҳуқуқии созишнома (→ [./contracts.md](./contracts.md)), ledger-и пул ва refund-и воқеӣ (→ [./payments.md](./payments.md)), тасдиқи discount-и берун аз ваколат (→ [./discounts.md](../07-workflows/discount-approval.md)), нархгузории каталог ва chessboard (→ [./properties.md](./properties.md)), qualification-и Lead (→ [./leads.md](./crm.md)).

---

## 2. Scope

**In scope (MVP):**
- CRUD-и Booking бо tenant isolation (`company_id`) ва scope (branch/project/own).
- State machine `DRAFT → PENDING_APPROVAL → ACTIVE → {EXPIRED | CANCELLED | REJECTED | CONVERTED}`.
- Single-active-booking (INV-BOOK-1) бо partial unique index + `SELECT FOR UPDATE`.
- Expiry-и худкор (Celery Beat scan) + reminder-и «мӯҳлат наздик».
- Extend бо ҳадди тамдид; convert ба Contract; cancel/release.
- Deposit ихтиёрӣ (пешпардохт) — линк ба Payment; сиёсати refund/forfeit ҳангоми бекоршавӣ.
- Idempotency-Key барои create/convert/extend; optimistic (`row_version`) + pessimistic (`SELECT FOR UPDATE`) locking.
- Domain events + audit-и пурра.

**Out of scope (ин домен):**
- Умумии workflow-и бисёрзинагии approval — дар MVP танҳо **discount approval** (ниг. [./discounts.md](../07-workflows/discount-approval.md), Open Q Q-014 дар GLOSSARY).
- Refund-и воқеии банкӣ/касса — [./payments.md](./payments.md).
- Contract-и ҳуқуқӣ, имзо, payment schedule — [./contracts.md](./contracts.md).
- Waitlist/навбат ба Unit-и бронь-шуда — **NOT IN MVP** (ниг. §19, O-BOOK-5).

---

## 3. Actors

| Actor | Тавсиф | Муносибат бо Booking |
|---|---|---|
| Sales manager (менеҷери фурӯш) | сохтани бронь барои client-и худ | `create`, `extend`, `cancel`, `convert` (scope: own/assigned) |
| Sales head / Branch manager | роҳбари филиал | `view` дар branch, `cancel`, `override` мӯҳлат, дидани ҳамаи бронь |
| Discount approver | тасдиқкунандаи тахфиф | `discount.approve`/`reject` → booking-ро `ACTIVE`/`REJECTED` мекунад |
| Company admin | админи ширкат (Tenant) | ҳама амалҳо, танзими hold policy |
| System (Celery Beat) | expiry, reminder | гузариш `ACTIVE→EXPIRED`, ирсоли reminder |
| Customer (харидор) | харидори дорои portal | **фақат** дидани бронь-и худ; дар MVP **бекор кардани** бронь-и худ (Assumption A-BOOK-3); сохтан НЕ |
| Super-admin (platform) | оператори платформа | **бе** дастрасии контенти tenant (ниг. [../08-security/threat-model.md](../08-security/threat-model.md)) |

Rollҳо ва scope → [../02-product/user-roles.md](../02-product/user-roles.md).

---

## 4. Definitions — Booking ≠ Contract ≠ Sale (қатъӣ)

Манбаи ягона → [../GLOSSARY.md](../GLOSSARY.md#4-фурӯш).

| | **Booking** | **Contract** | **Sale** |
|---|---|---|---|
| Моҳият | нигоҳдории муваққатӣ (бронь) | созишномаи ҳуқуқӣ | ҳолати амалишуда (unit фурӯхта) |
| Домен/файл | **ин ҳуҷҷат** | [./contracts.md](./contracts.md) | [./contracts.md](./contracts.md) (Sale state) |
| Ӯҳдадории ҳуқуқӣ | НЕ (ё deposit-и хурд) | ҲА | ҲА, иҷрошуда |
| `unit_status`-и мувофиқ | `reserved` | `contracted` | `sold` |
| Мӯҳлат дорад? | ҲА (`expires_at`, худкор мебарояд) | НЕ | НЕ |

**Истилоҳҳо:**
- **hold / нигоҳдорӣ** — боздоштани Unit аз фурӯш ба каси дигар то мӯҳлат.
- **holding status** — маҷмӯи ҳолатҳое ки Unit-ро hold мекунанд: `{PENDING_APPROVAL, ACTIVE}`. INV-BOOK-1 маҳз ба ҳамин маҷмӯъ дахл дорад.
- **price snapshot** — акси нархи Unit дар лаҳзаи бронь (base + discount + final), **immutable**; тағйири баъдии каталог ба бронь таъсир намекунад.
- **deposit (пешпардохт)** — маблағи хурди ихтиёрӣ, ки ҳангоми бронь пардохта мешавад; Payment-и алоҳида (ledger-like).
- **convert** — табдили Booking-и `ACTIVE` ба Contract.
- **release** — бекоркунии дастии бронь (озод кардани Unit).

> **Изоҳи истилоҳ (Unit status).** GLOSSARY дар ҷадвали кӯтоҳ калимаи «бронь / `booked`»-ро истифода мебарад, вале манбаи данавии `unit_status` (→ [./properties.md](./properties.md) §6.6.2) арзиши enum-ро **`reserved`** муайян мекунад = «Unit booking-и фаъол дорад». Дар ин ҳуҷҷат ҳамеша `reserved` истифода мешавад.

---

## 5. Data model

> Store: PostgreSQL, shared DB + shared schema. Ҳар сатр `company_id` дорад (tenant scope). ID = UUID. **Money = Decimal, currency-aware (default `TJS` сомонӣ, `USD` supported), НЕ float.** Optimistic locking = `row_version`. Каталоги пурра → [../05-data/entity-catalog.md](../05-data/entity-catalog.md).

### 5.1 `Booking` (jadval: `sales_booking`)

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope; **ҳамеша** дар filter; index |
| `branch_id` | FK→Branch | ҳа | филиали масъул (scope) |
| `project_id` | FK→Project | не | denormalized аз Unit — барои scope/filter/chessboard |
| `unit_id` | FK→Unit | не | объекти бронь; index; ниг. INV-BOOK-1 |
| `client_id` | FK→Client | не | тарафи харидор (buyer party); фақат Client-и `ACTIVE` (BR-CLI-03) |
| `status` | enum `BookingStatus` | не | ниг. §5.4 ва §7; default `DRAFT` ё `ACTIVE` (ниг. §7.3) |
| `booking_number` | varchar | не | рақами хондашаванда per company (масалан `BRN-2026-000123`); unique per `company_id` |
| `assigned_manager_id` | FK→User | ҳа | менеҷери масъул |
| `hold_started_at` | timestamptz | ҳа | лаҳзаи оғози hold (гузариш ба holding status) |
| `expires_at` | timestamptz | ҳа | вақти худкор баромадан; null агар `DRAFT` бе submit |
| `hold_duration_days` | int | не | аз project/company config (масалан 3–7); барои ҳисоби `expires_at` |
| `extension_count` | int | не | default 0; ниг. `max_extensions` (BR-BOOK-06) |
| `source` | enum `BookingSource` | ҳа | `MANAGER` \| `PORTAL` \| `IMPORT` |
| `price_snapshot` | jsonb | не | ниг. §5.2 — immutable |
| `deposit_required` | bool | не | аз project config; агар true — deposit пеш аз `ACTIVE` (BR-BOOK-08, Assumption A-BOOK-2) |
| `deposit_status` | enum `DepositStatus` | не | default `NONE`; ниг. §5.3 |
| `deposit_payment_id` | FK→Payment | ҳа | линк ба Payment-и deposit (→ [./payments.md](./payments.md)) |
| `discount_id` | FK→Discount | ҳа | агар discount татбиқ шуд (→ [./discounts.md](../07-workflows/discount-approval.md)) |
| `approval_id` | FK→Approval | ҳа | агар discount аз ҳадди ваколат гузашт |
| `contract_id` | FK→Contract | ҳа | пур мешавад ҳангоми `CONVERTED` |
| `cancel_reason` | varchar | ҳа | ҳатмӣ ҳангоми `CANCELLED`/`REJECTED` |
| `cancelled_by` | FK→User | ҳа | (null агар System/expiry) |
| `note` | text | ҳа | эзоҳи озод |
| `row_version` | int | не | optimistic locking (INV-BOOK-3) |
| `created_at` / `updated_at` | timestamptz | не | |
| `created_by` / `updated_by` | FK→User | ҳа | (null барои import/system) |

### 5.2 `price_snapshot` (embedded jsonb) — immutable

Акси нарх дар лаҳзаи бронь. **Тағйирнопазир**; манбаи ҳисоби Contract.

```json
{
  "currency": "TJS",
  "base_price": "450000.00",
  "price_per_sqm": "9000.00",
  "area_total": "50.00",
  "discount": { "type": "percent", "value": "5", "amount": "22500.00", "approved": true },
  "final_price": "427500.00",
  "unit_row_version": 12,
  "captured_at": "2026-07-24T10:15:00Z"
}
```

> **Decision — price snapshot ҳамчун jsonb-и immutable дар лаҳзаи бронь.**
> - Rationale: нархи каталог метавонад баъдтар тағйир ёбад; бронь ва Contract бояд нархи «тасдиқшуда»-ро нигоҳ доранд (ledger-like, ҳамоҳанг бо принсипи money → §14).
> - Trade-off: такрори маълумот (denormalization) — нарх дар Unit ва дар snapshot.
> - Risk: snapshot-и кӯҳна метавонад нархи хатои discount дошта бошад → бо санҷиши approval пеш аз `ACTIVE` коҳиш.
> - Alternative (рад): ҳисоби нарх дар лаҳзаи Contract аз Unit — вале нарх метавонад дар байн иваз шавад, low-и бронь беэътимод.

### 5.3 Deposit (пешпардохт)

Deposit **сатри Booking-ро** пур намекунад — балки **Payment-и алоҳида** (type `BOOKING_DEPOSIT`) дар домени [./payments.md](./payments.md) месозад ва ба он `deposit_payment_id` линк мешавад. Payment immutable/ledger-like аст; refund = reversal (сторно), НЕ ҳазфи сатр.

**Enum `DepositStatus`:**
```
NONE        # deposit талаб/пардохт нашуд
PENDING     # талаб шуд, ҳанӯз пардохт нашуд
PAID        # пардохт шуд (Payment мавҷуд)
APPLIED     # ба Contract/first installment гузаронида шуд (ҳангоми CONVERTED)
REFUNDED    # баргардонида шуд (сторно) — ҳангоми cancel/expire бо сиёсати refund
FORFEITED   # аз даст рафт (не баргардонида) — ҳангоми cancel/expire бо сиёсати forfeit
```

Сиёсати refund vs forfeit ҳангоми бекор/баромад — конфигуратсияи company/project; қоидаи пешфарз ниг. §6 ва Open Q O-BOOK-2.

### 5.4 Enums (ҷамъбаст)

```
BookingStatus  = DRAFT | PENDING_APPROVAL | ACTIVE | EXPIRED | CANCELLED | REJECTED | CONVERTED
DepositStatus  = NONE | PENDING | PAID | APPLIED | REFUNDED | FORFEITED
BookingSource  = MANAGER | PORTAL | IMPORT
Currency       = TJS | USD          # default TJS (сомонӣ)
```

**Holding statuses** = `{PENDING_APPROVAL, ACTIVE}` — ин ду Unit-ро hold мекунанд (INV-BOOK-1).
**Terminal statuses** = `{EXPIRED, CANCELLED, REJECTED, CONVERTED}` — гузариши баромад нест.

Каталоги ягонаи status → [../05-data/status-transitions.md](../05-data/status-transitions.md).

### 5.5 Relations (диаграмма)

```
Company (1) ──< Booking
Unit (1) ──< Booking            # ≤1 holding booking per Unit (INV-BOOK-1)  → ./properties.md
Client (1) ──< Booking          # buyer party (ACTIVE client only)          → ./clients.md
Booking (0..1) ── Discount      # агар тахфиф                               → ./discounts.md
Booking (0..1) ── Approval      # агар discount > ваколат                   → ./discounts.md
Booking (0..1) ── Payment       # deposit (BOOKING_DEPOSIT)                 → ./payments.md
Booking (0..1) ── Contract      # ҳангоми CONVERTED                         → ./contracts.md
```

---

## 6. Business rules

BR-идентификаторҳо ба [../02-product/business-rules.md](../02-product/business-rules.md) синхрон мешаванд (ин ҷо контексти домен).

- **BR-BOOK-01** — Booking ҳамеша ба **як** Company тааллуқ дорад; `company_id` immutable. Cross-tenant reference манъи қатъӣ (CRITICAL, §14).
- **BR-BOOK-02 (single-active-booking)** — ба як Unit дар як лаҳза **ҳадди аксар як** booking дар holding status (`PENDING_APPROVAL`/`ACTIVE`) буда метавонад (INV-BOOK-1; ҳамоҳанг бо INV-U1 дар [./properties.md](./properties.md)).
- **BR-BOOK-03** — Booking фақат ба Unit-и `status='available'` сохта мешавад. `sold`/`contracted`/`blocked`/`reserved` booking-и нав қабул намекунад (BR-5 дар properties).
- **BR-BOOK-04** — Booking фақат ба Client-и `status='ACTIVE'` пайваст мешавад (BR-CLI-03 дар [./clients.md](./clients.md)).
- **BR-BOOK-05** — Booking → `ACTIVE` шудани Unit-ро ба `reserved` мегузаронад (event-driven, §10); expiry/cancel/reject → `available`; convert → `contracted`.
- **BR-BOOK-06** — Тамдид (extend) то `max_extensions` (пешфарз 1, config) ва то `max_total_hold_days` (config) иҷозат аст; берун аз он → рад бо `booking_extension_limit`.
- **BR-BOOK-07** — Convert фақат аз `ACTIVE`, **ҳамон Client**-и бронь, ва пеш аз он Client бояд `kyc_status='VERIFIED'` дошта бошад (BR-CLI-04).
- **BR-BOOK-08** — Агар `deposit_required=true`, гузариш ба `ACTIVE` то `deposit_status='PAID'` иҷозат надорад (Assumption A-BOOK-2).
- **BR-BOOK-09** — Booking бо discount-и **берун аз ҳадди ваколати** менеҷер → `PENDING_APPROVAL` (Unit ҳоло hold мешавад), баъди тасдиқ → `ACTIVE`, баъди рад → `REJECTED` (Unit озод).
- **BR-BOOK-10** — Booking **hard-delete** намешавад; бекор → status-и terminal (`CANCELLED`/`REJECTED`) бо `cancel_reason`. Ledger/audit нигоҳ дошта мешавад.
- **BR-BOOK-11** — `price_snapshot` баъди сохт immutable; тағйири нархи Unit ба бронь-и мавҷуда таъсир намекунад.
- **BR-BOOK-12** — Ҳадди booking-и фаъол ба як Client — config (пешфарз бемаҳдуд дар MVP; ниг. O-BOOK-4). Як Client метавонад чанд Unit-и гуногунро бронь кунад.

---

## 7. Workflow & state

### 7.1 State machine — диаграмма

```
                 (submit, discount > ваколат)
        ┌──────────────────────────────────────────┐
        │                                           ▼
   [DRAFT] ──(submit, discount ≤ ваколат)──> [ACTIVE] ...............
        │            │                          │  ▲                 :
        │            │                    extend │  │ discount.approved
        │            │                          │  │                 :
   cancel│      cancel│                          ▼  │           [PENDING_APPROVAL]
        │            │                     (self-loop)               │
        ▼            ▼                                          reject│
   [CANCELLED]  [CANCELLED]                                          ▼
                                                              [REJECTED]

   [ACTIVE] ──(expires_at гузашт, Celery)──> [EXPIRED]
   [ACTIVE] ──(cancel/release)────────────> [CANCELLED]
   [ACTIVE] ──(convert → Contract)─────────> [CONVERTED]
```

### 7.2 Transition table (қатъӣ)

| # | Аз | Ба | Trigger / action | Guard | Actor | Таъсир ба Unit | Event |
|---|---|---|---|---|---|---|---|
| B1 | (нав) | `DRAFT` | `booking.create` (черновик) | Unit available; scope | Sales Mgr | — (hold нест) | `booking.draft_created` |
| B2 | (нав)/`DRAFT` | `ACTIVE` | create/submit (discount ≤ ваколат, deposit OK) | INV-BOOK-1; `SELECT FOR UPDATE` unit; BR-BOOK-03/04/08 | Sales Mgr | `available→reserved` | `booking.created` |
| B3 | (нав)/`DRAFT` | `PENDING_APPROVAL` | submit бо discount > ваколат | INV-BOOK-1; `SELECT FOR UPDATE` unit | Sales Mgr | `available→reserved` | `booking.created` + `discount.approval_requested` |
| B4 | `PENDING_APPROVAL` | `ACTIVE` | `discount.approved` | approver ≠ requester; ҳудуди тахфиф | Approver/Admin | `reserved` (мемонад) | `booking.activated` |
| B5 | `PENDING_APPROVAL` | `REJECTED` | `discount.rejected` | `cancel_reason` ҳатмӣ | Approver/Admin | `reserved→available` | `booking.rejected` |
| B6 | `ACTIVE` | `ACTIVE` | `booking.extend` | BR-BOOK-06 (лимит); `row_version` | Sales Mgr/Head | `reserved` (мемонад) | `booking.extended` |
| B7 | `ACTIVE` | `EXPIRED` | expiry (Celery Beat) | `now ≥ expires_at`; ҳоло `ACTIVE` | System | `reserved→available` | `booking.expired` |
| B8 | `DRAFT`/`PENDING_APPROVAL`/`ACTIVE` | `CANCELLED` | `booking.cancel`/release | `cancel_reason`; permission | Sales Mgr/Head/Client | hold буд → `available` | `booking.cancelled` |
| B9 | `ACTIVE` | `CONVERTED` | `booking.convert` | ҳамон Client; KYC=VERIFIED (BR-BOOK-07); Contract сохта шуд | Sales Mgr | `reserved→contracted` | `booking.converted` |

**Гузаришҳои МАНЪ (намуна):**
- Аз ҳама terminal (`EXPIRED`/`CANCELLED`/`REJECTED`/`CONVERTED`) → ҳеҷ гузариш (terminal).
- `EXPIRED → ACTIVE` (реактиватсия) — **манъ**; бояд бронь-и **нав** сохта шавад (Unit бояд боз `available` бошад).
- `ACTIVE → PENDING_APPROVAL` — манъ (approval танҳо пеш аз фаъолшавӣ).
- `DRAFT → CONVERTED` — манъ (аввал бояд `ACTIVE` шавад).

### 7.3 DRAFT — ихтиёрӣ, hold намекунад

> **Decision — `DRAFT` як holding status НЕСТ.**
> - Rationale: агар черновик Unit-ро hold кунад, менеҷер метавонад Unit-ро беохир бидуни ӯҳдадорӣ банд кунад ("phantom hold"). Hold фақат баъди submit (holding status) оғоз мешавад.
> - Trade-off: байни сохтани DRAFT ва submit, Unit-ро каси дигар метавонад бронь кунад → менеҷер submit-и худро бо `409 unit_already_booked` мебинад.
> - Risk: тачрибаи корбар (гум кардани Unit) — коҳиш бо тавсияи «фавран submit» ва auto-expiry-и DRAFT (масалан 24 соат, event `booking.draft_expired`).
> - Alternative (рад): soft-hold барои DRAFT — мураккабии зиёд ва имкони сӯистифода; дар MVP на.

Дар аксари ҳолат UI бевосита `ACTIVE`/`PENDING_APPROVAL` месозад (B2/B3); `DRAFT` танҳо барои «нигоҳ доштани нохунак» ё import-и нопурра.

### 7.4 Expiry (Celery) — ду сатҳ

- **Celery Beat scan (асосӣ):** вазифаи давравӣ (масалан ҳар 1–5 дақиқа) сатрҳои `status='ACTIVE' AND expires_at <= now()`-ро мегирад, ҳар кадомро дар transaction-и алоҳида бо `SELECT FOR UPDATE` `EXPIRED` мекунад ва event `booking.expired` мебарорад (outbox).
- **Reminder (пеш аз баромад):** вазифаи алоҳида бронҳои «наздики баромад» (масалан `expires_at - now ≤ 24h`)-ро ёфта, notification `booking.expiring_soon` мефиристад (→ [../02-product/notification-matrix.md](../02-product/notification-matrix.md)).

> **Decision — expiry бо Beat-scan, НЕ фақат per-booking ETA task.**
> - Rationale: idempotent ва барқароршаванда; агар worker хобид ё `expires_at` бо extend тағйир ёфт, scan ҳамеша ҳолати ҳозираро мебинад. ETA task-и ягона метавонад stale/дубора-иҷро шавад.
> - Trade-off: то 1 интервали scan таъхир (Unit чанд дақиқа зиёдтар `reserved` мемонад).
> - Risk: scan-и калон дар ширкати калон → бо index `(company_id, status, expires_at)` ва batch/`LIMIT` коҳиш.
> - Alternative (рад/иловагӣ): per-booking `apply_async(eta=expires_at)` — метавон ҳамчун optimization илова кард, вале scan манбаи ҳақиқат мемонад (double-guard бо status check).

### 7.5 Convert → Contract

1. `booking.convert` (Idempotency-Key). Service дар transaction: `SELECT FOR UPDATE` Booking; санҷиш `status='ACTIVE'`, `expires_at > now`, ҳамон Client, `kyc_status='VERIFIED'` (BR-BOOK-07).
2. Домени Contract Contract-и нав месозад аз `price_snapshot` (cross-domain фақат тавассути service + event, direct ORM reach-in манъ).
3. Booking → `CONVERTED`, `contract_id` пур; deposit → `APPLIED` (ба first installment).
4. Event `booking.converted` → Unit `reserved→contracted` (properties T4).

### 7.6 Release / cancel

- `booking.cancel` (manager/head) ё бекоркунии Customer (портал, A-BOOK-3): `cancel_reason` ҳатмӣ.
- Гузариш ба `CANCELLED`, Unit → `available`, deposit → `REFUNDED` ё `FORFEITED` (сиёсат, §6/O-BOOK-2).
- Event `booking.cancelled` → chessboard/notifications.

---

## 8. Permissions

Permission = string `"domain.action"`. RBAC + scope (company/branch/project/own-record). Матрисаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

| Permission code | Амал | Scope-и маъмул |
|---|---|---|
| `bookings.view` | дидани рӯйхат/карточка | own / branch / project / company |
| `bookings.create` | сохтани бронь | branch / project |
| `bookings.extend` | тамдиди мӯҳлат | own / branch |
| `bookings.cancel` | бекор/release | own / branch (head: company) |
| `bookings.convert` | табдил ба Contract | own / branch |
| `bookings.override_expiry` | тамдид берун аз лимити оддӣ / expiry override | branch / company |
| `bookings.view_deposit` | дидани deposit/Payment-и марбут | branch (Finance) |
| `discount.approve` | тасдиқи тахфиф (booking-ро `ACTIVE` мекунад) | branch / company (→ [./discounts.md](../07-workflows/discount-approval.md)) |

**Scope-и муҳим:** менеҷер танҳо бронҳои **own/assigned** ё branch-и худро мебинад/идора мекунад. `discount.approve` **ҳатман** аз `bookings.create` ҷудо (approver ≠ requester — segregation of duties, §14). Customer тавассути портал танҳо бронҳои **Client-и худ**.

---

## 9. API considerations

REST, versioned `/api/v1/`. Unified error envelope, cursor/page pagination, **Idempotency-Key** барои unsafe repeatable (create/convert/extend), **optimistic lock** бо `If-Match: <row_version>`. Каталоги пурра → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md); хатогиҳо → [../06-api/errors.md](../06-api/errors.md).

| Method + Path | Амал | Эзоҳ |
|---|---|---|
| `GET /api/v1/bookings` | рӯйхат | filter: `status`, `unit`, `client`, `project`, `manager`, `expiring_before`, `q`; pagination |
| `POST /api/v1/bookings` | сохтани бронь | **Idempotency-Key**; body §9.1; `SELECT FOR UPDATE` unit |
| `GET /api/v1/bookings/{id}` | карточка | includes price_snapshot, deposit, client/unit summary |
| `POST /api/v1/bookings/{id}/extend` | тамдид | `If-Match`; Idempotency-Key; BR-BOOK-06 |
| `POST /api/v1/bookings/{id}/cancel` | бекор/release | body `{cancel_reason}` |
| `POST /api/v1/bookings/{id}/convert` | табдил ба Contract | Idempotency-Key; BR-BOOK-07; бармегардонад `contract_id` |
| `POST /api/v1/bookings/{id}/deposit` | сабти/талаби deposit | линк ба Payment (→ payments) |
| `GET /api/v1/units/{unit_id}/bookings` | таърихи бронҳои Unit | scope check; барои chessboard drill-down |

### 9.1 Namunaи POST (short)

```json
{
  "unit_id": "…uuid…",
  "client_id": "…uuid…",
  "hold_duration_days": 5,
  "discount": { "type": "percent", "value": "5", "reason": "аксияи фасл" },
  "deposit": { "required": true, "amount": "5000.00", "currency": "TJS" },
  "note": "Client дар рӯзи ҷумъа қарордодро имзо мекунад"
}
```

Response (201): `{ "id", "booking_number", "status": "ACTIVE"|"PENDING_APPROVAL", "expires_at", "unit_status": "reserved", "row_version": 1 }`.

### 9.2 Namunaи error envelope (short)

```json
{
  "error": {
    "code": "unit_already_booked",
    "message": "Ин Unit аллакай бронҳои фаъол дорад.",
    "details": [{ "field": "unit_id", "code": "conflict", "booking_id": "…" }],
    "request_id": "req_01H…"
  }
}
```

**Кодҳои хоси домен** (→ [../06-api/errors.md](../06-api/errors.md)): `unit_not_available`, `unit_already_booked` (409), `booking_not_active`, `booking_expired`, `booking_extension_limit`, `deposit_required`, `client_not_active`, `kyc_not_verified`, `optimistic_lock_conflict` (409), `idempotency_key_conflict` (409).

---

## 10. Events (domain events)

Publish тавассути event bus (cross-domain фақат бо service + events; **outbox pattern** барои atomicity; ниг. [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)). WS payload → [../06-api/websocket-events.md](../06-api/websocket-events.md).

| Event | Вақти тавлид | Consumer-и намуна | Таъсир |
|---|---|---|---|
| `booking.draft_created` | сохти DRAFT | Audit | — |
| `booking.created` | гузариш ба holding (B2/B3) | **Properties** (Unit→`reserved`), Notifications, Chessboard, Audit | Unit hold |
| `booking.activated` | approval → ACTIVE (B4) | Notifications (manager), Audit | — |
| `booking.extended` | extend (B6) | Notifications, Audit | `expires_at` нав |
| `booking.expiring_soon` | reminder (Celery) | Notifications (manager + Customer) | — |
| `booking.expired` | expiry (B7) | **Properties** (Unit→`available`), Chessboard, Notifications, Audit | Unit озод |
| `booking.cancelled` | cancel/release (B8) | **Properties** (Unit→`available`), Payments (deposit refund/forfeit), Notifications, Audit | Unit озод |
| `booking.rejected` | discount rejected (B5) | **Properties** (Unit→`available`), Notifications, Audit | Unit озод |
| `booking.converted` | convert (B9) | **Contracts** (Contract сохт), **Properties** (Unit→`contracted`), Payments (deposit→applied), Audit | Unit contracted |

Event payload: `{event, company_id, booking_id, unit_id, client_id, actor_id, request_id, occurred_at, data:{…}}` — минималӣ, бе PII/нархи барзиёд.

> **Изоҳи ҳамоҳангсозӣ (Unit).** `booking.created → reserved`, `booking.expired|cancelled|rejected → available`, `booking.converted → contracted` — маҳз ҳамон гузаришҳои T2/T3/T4-и [./properties.md](./properties.md) status-transitions. Properties consumer аст, бронь producer — dependency rule риоя мешавад.

---

## 11. Validation

- `unit_id` бояд ба ҳамон `company_id` тааллуқ дошта бошад ва `status='available'` — вагарна `unit_not_available` (BR-BOOK-03).
- `client_id` бояд ба ҳамон `company_id`, `status='ACTIVE'` — вагарна `client_not_active` (BR-BOOK-04).
- INV-BOOK-1: пеш аз сохт, ҳеҷ booking-и holding ба ин Unit — вагарна `unit_already_booked` (409).
- `hold_duration_days` дар ҳудуди config (масалан 1..30); `expires_at = hold_started_at + hold_duration_days`.
- Extend: `extension_count < max_extensions` **ва** `(expires_at_нав - hold_started_at) ≤ max_total_hold_days` — вагарна `booking_extension_limit`.
- Convert: `status='ACTIVE'`, `expires_at > now`, ҳамон `client_id`, `client.kyc_status='VERIFIED'` — вагарна `booking_not_active`/`booking_expired`/`kyc_not_verified`.
- Deposit: агар `deposit_required=true`, гузариш ба `ACTIVE` танҳо баъди `deposit_status='PAID'` (BR-BOOK-08); маблағ = Decimal > 0, currency ∈ {TJS, USD}.
- `cancel_reason` ҳатмӣ барои `CANCELLED`/`REJECTED`.
- `row_version` mismatch дар extend/cancel → `409 optimistic_lock_conflict`.
- `price_snapshot` дар PATCH тағйирнопазир (read-only; ҳама тағйир танҳо тавассути amal-и махсус).

---

## 12. Edge cases

- **Ду менеҷер як Unit-ро ҳамзамон бронь** — `SELECT FOR UPDATE` unit + partial unique index → яке `201`, дигаре `409 unit_already_booked`. Ниг. §13 (алгоритм).
- **Retry-и шабака ҳангоми create** — ҳамон Idempotency-Key → ҳамон Booking бармегардад, бронь дубора сохта намешавад (ниг. GLOSSARY Idempotency).
- **Expiry ва convert ҳамзамон** — ҳар ду `SELECT FOR UPDATE` Booking-ро мегиранд; кӣ аввал commit кард ғолиб; дигаре status-и навро дида abort мекунад (`booking_expired` ё бидуни таъсир).
- **Extend баъди expiry** — агар дар лаҳзаи extend бронь аллакай `EXPIRED` шуд → `booking_not_active`; менеҷер бояд бронь-и нав созад (Unit бояд `available` бошад).
- **Client дар байни hold `BLOCKED`/`ARCHIVED` шуд** — бронь-и мавҷуд бекор намешавад (immutable-и лаҳза), вале convert манъ (BR-CLI-03/09); тавсия ба cancel.
- **Unit дар байни hold `blocked` шуд (админ)** — бронь-и фаъол мемонад то expiry/cancel; блоки нав танҳо бронҳои **нав**-ро манъ мекунад (ниг. properties T8 — `available→blocked`, на `reserved`).
- **Discount тасдиқ шуд, вале Unit дар байн `blocked`** — approval бронро `ACTIVE` мекунад, вале Unit аллакай hold буд (`reserved`), пас низоъ нест.
- **Deposit пардохт, баъд бронь expired** — deposit → `REFUNDED` ё `FORFEITED` мутобиқи сиёсат (O-BOOK-2); reversal (сторно) дар Payments, НЕ ҳазф.
- **Convert-и такрорӣ** — Idempotency-Key + `status='CONVERTED'` guard → ҳамон `contract_id`, Contract-и дуюм НЕ.
- **Draft фаромӯшшуда** — auto-expiry (масалан 24h) → `booking.draft_expired`, Unit ҳеҷ гоҳ hold нашуда буд.

---

## 13. Failure scenarios & race protection

### 13.1 Алгоритми create (single-active-booking + race)

```python
# service layer (модул-и монолит; direct ORM reach-in ба Properties манъ — тавассути event)
with transaction.atomic():
    unit = (Unit.objects
                .select_for_update()                    # pessimistic lock (SELECT FOR UPDATE)
                .get(id=unit_id, company_id=cid))
    if unit.status != 'available':
        raise Conflict('unit_not_available')
    if Booking.objects.filter(company_id=cid, unit_id=unit_id,
                              status__in=HOLDING).exists():   # INV-BOOK-1 double-guard
        raise Conflict('unit_already_booked')
    booking = Booking.objects.create(
        company_id=cid, unit_id=unit_id, client_id=client_id,
        status=('PENDING_APPROVAL' if discount_over_limit else 'ACTIVE'),
        price_snapshot=snapshot, hold_started_at=now,
        expires_at=now + timedelta(days=hold_days), row_version=1)
    # Unit-ро бевосита дар ин ҷо тағйир НАДЕҲ — тавассути event 'booking.created'
    outbox.emit('booking.created', {...})                # outbox дар ҳамон tx
# берун аз tx: relay outbox → Properties consumer → unit.status='reserved'
```

Ду сатҳи ҳимоя: (1) **partial unique index** `(company_id, unit_id) WHERE status IN ('pending_approval','active')` — кафолати сатҳи DB ҳатто агар код хато кунад; (2) **`SELECT FOR UPDATE`** — сериализатсияи талошҳои ҳамзамон то commit.

> **Изоҳ INV-U1.** [./properties.md](./properties.md) INV-U1-ро бо predicate `WHERE booking.status='active'` тавсиф мекунад. Азбаски `PENDING_APPROVAL` низ hold мекунад, ин ҳуҷҷат predicate-ро ба `status IN ('pending_approval','active')` васеъ мекунад. Ин фарқро бояд дар invariants реконсил кард → **Open Q O-BOOK-1**.

### 13.2 Ҷадвали ноком

| Ҳолат | Рафтор | Коҳиш |
|---|---|---|
| Ду create-и ҳамзамон ба як Unit | яке 201, дигаре `409 unit_already_booked` | `SELECT FOR UPDATE` + partial unique + INV-BOOK-1 |
| Retry-и create (шабака) | ҳамон Booking (idempotent) | Idempotency-Key store |
| Event `booking.created` нафиристод | DB commit шуд, Unit ҳанӯз `available` | **outbox pattern** + relay retry (eventual `reserved`) |
| Expiry ва convert race | яке ғолиб, дигаре abort | `SELECT FOR UPDATE` Booking + status guard |
| Celery worker хобид | expiry таъхир, вале гум намешавад | Beat scan (idempotent), нест ETA-и ягона |
| Deposit Payment ноком | бронь дар `PENDING`/`DRAFT` мемонад, ба `ACTIVE` намегузарад | санҷиши `deposit_status='PAID'` пеш аз ACTIVE |
| PATCH/extend-и параллел | яке `409 optimistic_lock_conflict` | `row_version` (INV-BOOK-3), retry-и клиент |
| Cross-tenant query | **CRITICAL** — блок дар manager/middleware | tenant-scoped base manager + тест §17 |

---

## 14. Security

Модели таҳдид → [../08-security/threat-model.md](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL)** — ҳар query бо `company_id` filter аз tenant-scoped base manager; Booking-и Company A ҳатто бо ID-и мустақим аз context-и Company B дастрас нест. Тест-и махсус (§17).
- **Segregation of duties** — `discount.approve` аз `bookings.create` ҷудо; approver ≠ requester (пешгирии тахфиби худсарона ва тақаллуб дар нарх).
- **Scope enforcement** — менеҷер танҳо бронҳои own/branch; convert/cancel-и бронҳои дигар манъ.
- **Money integrity** — `price_snapshot` ва deposit Decimal, immutable; тағйир танҳо тавассути amal-и махсус + audit; ledger-like (сторно, НЕ silent edit).
- **PII дар event/log** — payload-и event бе маълумоти шахсии Client (фақат ID); log-и бронь бе нархи ҳассос дар сатҳи умумӣ.
- **Customer boundary** — Customer тавассути портал танҳо бронҳои Client-и худро мебинад; бронҳои дигар/Unit-и дохилӣ намебинад; convert карда наметавонад (танҳо manager).
- **Idempotency-Key ҳамчун сатҳи ҳимоя** — пешгирии дубора-бронь ҳангоми retry-и ғаразнок/тасодуфӣ.
- **Rate-limit** — create/extend-и бронь rate-limited (пешгирии hold-и оммавии Unit-ҳо = DoS-и фурӯш).

---

## 15. Audit

Append-only `audit_log` (ниг. context/business rules). Ҳар амали Booking сабт мешавад:

- **Амалҳо:** create (draft/active/pending), status change (activate/extend/expire/cancel/reject/convert), deposit set/refund/forfeit, expiry-и худкор (source=`system`).
- **Fields:** `actor` (ё `system` барои Celery), `company`, `branch`, `role`, `action`, `entity_type=Booking`, `entity_id`, `old`, `new`, `reason` (`cancel_reason`/reject reason), `request_id`, `ip`, `user_agent`, `ts`, `source`.
- **Cancel/Reject** ҳатман `reason`-ро талаб мекунанд.
- **Expiry** сабти `source=system` бо `actor=null` (Celery).
- **Convert** сабти линки `contract_id` барои traceability (booking→contract zanjir).
- Audit **immutable**; таҳрир/ҳазф намешавад.

---

## 16. Performance

- Index-ҳо: `(company_id, status)`, `(company_id, unit_id) WHERE status IN ('pending_approval','active')` (partial unique — INV-BOOK-1), `(company_id, status, expires_at)` (барои expiry scan + reminder), `(company_id, client_id)`, `(company_id, assigned_manager_id)`, unique `(company_id, booking_number)`.
- **Expiry scan** — query бо index `(status, expires_at)`, `LIMIT`/batch, transaction per booking; барои ширкати калон — chunking то lock-и дароз надиҳад.
- **Chessboard** — бронь бевосита chessboard-ро query намекунад; тавассути event `unit_status` навсозӣ мешавад (denormalized projection, ниг. properties D-5).
- List-view бе N+1: prefetch unit/client summary; deposit/Payment lazy.
- `SELECT FOR UPDATE` танҳо ба **як сатри Unit** (ё Booking) — lock-и танг, на ҷадвал; дарозии transaction кӯтоҳ.

---

## 17. Testing

- **Tenant isolation (муҳимтарин):** Booking-и Company A аз context-и Company B ҳатто бо ID дастрас НЕ (API, service, relation-view).
- **Single-active-booking:** ду create-и ҳамзамон (concurrent) ба як Unit → яке 201, дигаре 409; partial unique index low-level тест.
- **Race expiry vs convert:** ҳар ду дар transaction; натиҷаи детерминистӣ (яке ғолиб).
- **Idempotency:** такрори create/convert/extend бо ҳамон key → як натиҷа, як Booking/Contract.
- **State machine:** ҳамаи гузаришҳои иҷозатӣ/манъи §7.2, аз ҷумла terminal ва `EXPIRED→ACTIVE` манъ.
- **Expiry (Celery):** бронь баъди `expires_at` → `EXPIRED`, Unit → `available`, event; extend `expires_at`-ро мегузаронад ва expiry-и қаблиро бекор мекунад.
- **Extend limit:** BR-BOOK-06 — берун аз `max_extensions`/`max_total_hold_days` → `booking_extension_limit`.
- **Convert guard:** бе KYC=VERIFIED → block; ҳамон Client; Unit → `contracted`; Contract сохта мешавад.
- **Deposit:** `deposit_required` → бе PAID ба ACTIVE намегузарад; cancel → refund/forfeit сторно дар Payments.
- **Optimistic lock:** extend/cancel-и параллел → 409.
- **Unit sync:** ҳар event Unit-ро дуруст мегузаронад (reserved/available/contracted) — ҳамоҳанг бо properties status-transitions.

---

## 18. Risks

| Risk | Severity | Коҳиш |
|---|---|---|
| Double-booking (ду бронь ба як Unit) | **CRITICAL** | `SELECT FOR UPDATE` + partial unique index + INV-BOOK-1 + тест-и concurrent |
| Cross-tenant data leak | **CRITICAL** | tenant-scoped manager + middleware + тест |
| Unit гум/hold-и дарозмуддат (phantom hold) | High | expiry-и худкор (Celery), DRAFT hold намекунад, reminder |
| Event нафиристод → Unit ва Booking номувофиқ | High | outbox pattern + relay retry + reconcile job (Assumption A-BOOK-4) |
| Тахфиби худсарона (fraud дар нарх) | High | segregation of duties (`discount.approve` ҷудо), audit, price_snapshot |
| Race expiry/convert → ҳолати номуайян | Medium | row lock + status guard дар transaction |
| Deposit refund/forfeit нофаҳмо | Medium | сиёсати возеҳ дар config; сторно дар ledger; O-BOOK-2 |
| INV-U1 vs INV-BOOK-1 predicate номувофиқ | Medium | реконсил дар invariants (O-BOOK-1) |

---

## 19. Open questions & Assumptions

**Assumptions** (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md)):
- **A-BOOK-1** — `hold_duration_days`-и пешфарз 3–7 рӯз, config per project/company. (Тасдиқи бизнес лозим.)
- **A-BOOK-2** — Агар `deposit_required=true`, бронь то пардохти deposit `ACTIVE` намешавад (ё `PENDING`/`DRAFT` мемонад).
- **A-BOOK-3** — Customer тавассути портал метавонад бронь-и худро **бекор** кунад, вале **сохта наметавонад** (сохтан танҳо manager дар MVP).
- **A-BOOK-4** — Reconcile job (davravӣ) номувофиқии Unit↔Booking-ро (агар event гум шуд) ислоҳ мекунад.
- **A-BOOK-5** — `max_extensions` пешфарз = 1, `max_total_hold_days` config.

**Open questions** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):
- **O-BOOK-1** — Реконсили INV-U1 (properties: `status='active'`) бо INV-BOOK-1 (ин ҷо: `IN ('pending_approval','active')`) — predicate-и ниҳоии partial unique index кадом аст?
- **O-BOOK-2** — Сиёсати deposit ҳангоми expiry/cancel: refund пурра, forfeit, ё қисман? Config-и company?
- **O-BOOK-3** — Оё бронҳои `PENDING_APPROVAL` бояд `expires_at` дошта бошанд (approval-и дерафтода Unit-ро дароз hold мекунад)? Пешниҳод: approval SLA-и алоҳида.
- **O-BOOK-4** — Ҳадди booking-и фаъол ба як Client (BR-BOOK-12) — бемаҳдуд ё лимит?
- **O-BOOK-5** — Waitlist/навбат ба Unit-и бронь-шуда — future?
- **O-BOOK-6** — Оё extend-и худкор ҳангоми пардохти deposit/фаъолнокӣ иҷозат аст, ё танҳо дастӣ?

---

## 20. Acceptance criteria

- [ ] Booking-ро бо Unit + Client + price_snapshot сохтан мумкин; Unit ба `reserved` мегузарад (event-driven).
- [ ] **Single-active-booking**: ду бронь ба як Unit ҳамзамон номумкин — яке 409 (тест-и concurrent сабз, partial unique + `SELECT FOR UPDATE`).
- [ ] State machine аз `DRAFT`/`PENDING_APPROVAL`/`ACTIVE` то terminal (`EXPIRED`/`CANCELLED`/`REJECTED`/`CONVERTED`) риоя мешавад; гузаришҳои манъ блок.
- [ ] Expiry-и худкор (Celery Beat): баъди `expires_at` бронь `EXPIRED`, Unit `available`, event тавлид.
- [ ] Reminder `booking.expiring_soon` пеш аз баромад фиристода мешавад.
- [ ] Extend то лимит (BR-BOOK-06); берун аз он `booking_extension_limit`.
- [ ] Convert фақат аз `ACTIVE`, ҳамон Client, KYC=VERIFIED → Contract сохта, Unit `contracted`, deposit `APPLIED`.
- [ ] Cancel/release → Unit `available`, deposit refund/forfeit (сторно дар Payments), `cancel_reason` ҳатмӣ.
- [ ] Deposit ҳамчун Payment-и immutable; агар `deposit_required` — бе PAID ба ACTIVE намегузарад.
- [ ] Idempotency-Key: create/convert/extend такрор → як натиҷа.
- [ ] Optimistic lock (`row_version`) дар extend/cancel → 409 ҳангоми низоъ.
- [ ] `discount.approve` аз `bookings.create` ҷудо (approver ≠ requester).
- [ ] Ҳар амал (аз ҷумла expiry-и system) дар `audit_log` бо actor/old/new/reason/request_id.
- [ ] Ягон query cross-tenant Booking бармегардонад НЕ (тест сабз).
