# Workflow — Unit Booking (бронь бо locking, deposit, expiry)

> **Навъи ҳуҷҷат:** Workflow (сенарияи амалиётӣ, end-to-end). Ин ҳуҷҷат **чӣ гуна** раванди бронь (бронь) кор мекунадро қадам-ба-қадам тасвир мекунад — аз trigger то terminal state — бо таваҷҷӯҳи махсус ба **locking / idempotency / concurrency**, **deposit (пешпардохт)** ва **expiry-и худкор**.
>
> Манбаи ҳақиқати домен (data model, business rules, enums, error codes) → [../03-domains/bookings.md](../03-domains/bookings.md). Ин ҷо **такрор намешавад** — линк карда мешавад.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок: (бронь), (сторно), (подъезд).

**Диаграммаи ҳолат (state machine):** → [./diagrams/booking-state.mmd](../diagrams/booking-state.mmd) (mermaid `stateDiagram-v2`; инъикоси §5 State table). Нусхаи inline дар §5.1.

Ҳуҷҷатҳои алоқаманд:
- Домени Booking (source of truth) → [../03-domains/bookings.md](../03-domains/bookings.md)
- Properties/Unit (Unit status sync) → [../03-domains/properties.md](../03-domains/properties.md) · Clients → [../03-domains/clients.md](../03-domains/clients.md) · Contracts → [../03-domains/contracts.md](../03-domains/contracts.md) · Payments → [../03-domains/payments.md](../03-domains/payments.md) · Discounts → [../03-domains/discounts.md](./discount-approval.md) · Customer Portal → [../03-domains/customer-portal.md](../03-domains/clients.md)
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Rollҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Event architecture (outbox) → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Threats → [../08-security/threat-model.md](../08-security/threat-model.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Actors

| Actor | Роль дар workflow | Амалҳои асосӣ |
|---|---|---|
| **Sales manager** (менеҷери фурӯш) | ташаббускори бронь барои Client-и худ | create, extend, cancel, convert (scope: own/assigned) |
| **Sales head / Branch manager** | назорати филиал | view (branch), cancel, `override_expiry`, дидани ҳама бронҳо |
| **Discount approver** (тасдиқкунандаи тахфиф) | тасдиқ/рад тахфиф → бронро `ACTIVE`/`REJECTED` | `discount.approve` / reject (approver ≠ requester) |
| **Finance** | назорати deposit ва сторно | `view_deposit`, тасдиқи пардохти deposit (→ [../03-domains/payments.md](../03-domains/payments.md)) |
| **Company admin** (админи Tenant) | танзими hold policy, override | ҳама амалҳо дар доираи Company |
| **System — Celery Beat** | автоматизатсия | expiry (`ACTIVE→EXPIRED`), reminder, DRAFT auto-expiry, reconcile |
| **Customer** (харидор, portal) | тарафи харидор | дидани бронҳои Client-и худ; **cancel** (A-BOOK-3); create — НЕ (MVP) |

Rollҳо ва scope → [../02-product/user-roles.md](../02-product/user-roles.md). Актёрҳо/масъулиятҳои муфассал → [../03-domains/bookings.md](../03-domains/bookings.md#3-actors).

---

## 2. Trigger

Workflow бо яке аз ин рӯйдодҳо оғоз мешавад:

| # | Trigger | Оғозгар | Нуқтаи вуруд |
|---|---|---|---|
| T-1 | Менеҷер аз chessboard/каталог рӯи Unit-и `available` «Бронь»-ро пахш мекунад | Sales manager | `POST /api/v1/bookings` |
| T-2 | Import-и Excel бо бронҳои мавҷуда (migration) | System / admin | Import pipeline → `source=IMPORT` (→ [../03-domains/imports-exports.md](../03-domains/imports-exports.md)) |
| T-3 | Celery Beat: интервали scan-и expiry (ҳар 1–5 дақиқа) | System | Beat task `bookings.scan_expiry` |
| T-4 | Celery Beat: scan-и «наздики баромад» (reminder) | System | Beat task `bookings.scan_expiring_soon` |
| T-5 | Approver тахфифро тасдиқ/рад мекунад | Discount approver | `discount.approve` → event → бронь |
| T-6 | Менеҷер «табдил ба Contract» мекунад | Sales manager | `POST /api/v1/bookings/{id}/convert` |
| T-7 | Customer аз portal бронро бекор мекунад | Customer | `POST /api/v1/bookings/{id}/cancel` (portal) |

Асосии workflow = **T-1** (сохтани бронь). Дигар triggerҳо шохаҳои lifecycle-ро оғоз мекунанд (§4 Steps).

---

## 3. Preconditions

Пеш аз оғози бронь (T-1) ин шартҳо бояд иҷро шаванд — вагарна workflow дар қадами validation (§8) бо error қатъ мешавад:

- **Auth & tenant:** корбар authenticated; `company_id`-и context мавҷуд; tenant middleware фаъол (→ [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)).
- **Permission:** корбар `bookings.create` бо scope-и мувофиқ дорад (branch/project) — → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).
- **Unit:** `unit_id` ба ҳамон `company_id` тааллуқ дорад ва `status='available'` (BR-BOOK-03). `sold`/`contracted`/`blocked`/`reserved` → рад.
- **Single-active-booking:** ба Unit ягон бронь дар holding status (`PENDING_APPROVAL`/`ACTIVE`) вуҷуд надорад (INV-BOOK-1 → [../05-data/invariants.md](../05-data/invariants.md)).
- **Client:** `client_id` ба ҳамон `company_id`, `status='ACTIVE'` (BR-BOOK-04 → [../03-domains/clients.md](../03-domains/clients.md)).
- **Config:** `hold_duration_days` дар ҳудуди config-и project/company (A-BOOK-1); `max_extensions`/`max_total_hold_days` муайян (A-BOOK-5); `deposit_required` ва refund policy аз config.
- **Convert (T-6) preconditions:** бронь `ACTIVE`, `expires_at > now`, ҳамон Client, `client.kyc_status='VERIFIED'` (BR-BOOK-07); агар `deposit_required` → `deposit_status='PAID'`.

---

## 4. Steps (numbered)

### 4.A — Сохтани бронь (T-1, happy path)

1. **Клиент → API.** Менеҷер `POST /api/v1/bookings`-ро бо header `Idempotency-Key: <uuid>` ва body (`unit_id`, `client_id`, `hold_duration_days`, ихтиёрӣ `discount`, `deposit`) мефиристад. Намунаи body → [../03-domains/bookings.md](../03-domains/bookings.md#91-namunaи-post-short).
2. **Idempotency guard.** Сервис key-ро дар idempotency store месанҷад. Агар ҳамон key + ҳамон payload аллакай коркард шуда бошад → ҳамон response-и қаблӣ бармегардад (бронь дубора сохта НАМЕшавад). Ниг. §11.
3. **AuthZ + tenant scope.** `bookings.create` + scope (branch/project) санҷида мешавад; ҳама query бо `company_id`-и context (tenant-scoped manager).
4. **Transaction + pessimistic lock.** Дар `transaction.atomic()`: `Unit`-ро бо `SELECT FOR UPDATE` мегирад (сериализатсияи талошҳои ҳамзамон).
5. **Guard-ҳои ҳолат.** Санҷиш: `unit.status='available'` (вагарна `unit_not_available`); ягон holding booking нест (вагарна `unit_already_booked` — INV-BOOK-1 double-guard); Client `ACTIVE` (вагарна `client_not_active`).
6. **Price snapshot.** Сервис `price_snapshot`-и immutable месозад (currency, base, discount, final) — акси нархи лаҳза (→ [../03-domains/bookings.md](../03-domains/bookings.md#52-price_snapshot-embedded-jsonb--immutable)).
7. **Муайян кардани target state:**
   - тахфиф ≤ ваколати менеҷер ва (`deposit_required=false` ё deposit аллакай PAID) → `ACTIVE` (B2).
   - тахфиф > ваколат → `PENDING_APPROVAL` + `discount.approval_requested` (B3).
   - `deposit_required=true` ва deposit ҳанӯз пардохт нашуд → бронь дар `PENDING`/`DRAFT` мемонад то пардохт (BR-BOOK-08).
8. **INSERT + expiry.** `Booking` сабт мешавад: `hold_started_at=now`, `expires_at = now + hold_duration_days`, `row_version=1`, `booking_number` (per-company).
9. **Outbox emit.** Event `booking.created` дар **ҳамон transaction** ба outbox навишта мешавад (atomicity). Unit дар ин ҷо **бевосита тағйир НАМЕёбад** (dependency rule: cross-domain танҳо тавассути event).
10. **Commit.** Транзаксия commit; idempotency store бо натиҷа пур мешавад.
11. **Relay (пас аз commit).** Outbox relay event-ро ба bus мебарорад → **Properties** consumer `unit.status='available'→'reserved'` (properties T2) → **Chessboard** projection нав → **Notifications** (`booking.expiring_soon` scheduler set) → **Audit**.
12. **Response `201`** бо `{id, booking_number, status, expires_at, unit_status:"reserved", row_version:1}`.

### 4.B — Deposit flow (агар `deposit_required=true`)

1. Бронь дар `PENDING`/`DRAFT` (deposit_status `PENDING`).
2. Deposit ҳамчун **Payment-и алоҳида** (type `BOOKING_DEPOSIT`, ledger-like immutable) сабт мешавад → [../03-domains/payments.md](../03-domains/payments.md); `deposit_payment_id` линк.
3. Пас аз тасдиқи пардохт → `deposit_status='PAID'` → бронь ба `ACTIVE` мегузарад (event `booking.activated` ё `booking.created` вобаста ба масир).
4. Ҳангоми **convert** → `deposit_status='APPLIED'` (ба first installment). Ҳангоми **cancel/expire** → `REFUNDED` (сторно) ё `FORFEITED` мутобиқи policy (O-BOOK-2).

### 4.C — Approval flow (тахфиф > ваколат) — T-5

1. Бронь `PENDING_APPROVAL`, Unit аллакай `reserved` (hold фаъол — то approval Unit гум намешавад).
2. Approver `discount.approve`/reject (approver ≠ requester — segregation of duties, §12).
3. **Approve** → `booking.activated` → `ACTIVE` (B4). **Reject** → `booking.rejected` → `REJECTED` (B5) + Unit `reserved→available`; `cancel_reason` ҳатмӣ.

### 4.D — Extend (тамдиди мӯҳлат) — B6

1. `POST /api/v1/bookings/{id}/extend` бо `If-Match: <row_version>` + Idempotency-Key.
2. `SELECT FOR UPDATE` бронь; санҷиш `status='ACTIVE'`; `extension_count < max_extensions` **ва** `(expires_at_нав - hold_started_at) ≤ max_total_hold_days` (BR-BOOK-06) — вагарна `booking_extension_limit`.
3. `expires_at` нав, `extension_count++`, `row_version++`; event `booking.extended`. Expiry-и қаблӣ бо Beat-scan худкор бекор мешавад (scan ҳолати ҳозираро мебинад).

### 4.E — Expiry (Celery Beat) — T-3, B7

1. Beat task `bookings.scan_expiry` сатрҳои `status='ACTIVE' AND expires_at <= now()`-ро (index `(company_id,status,expires_at)`) мегирад.
2. **Ҳар бронь дар transaction-и алоҳида:** `SELECT FOR UPDATE`, санҷиши дубораи `status='ACTIVE'` ва `now >= expires_at` (double-guard бар зидди race бо extend/convert), сипас `EXPIRED`.
3. Outbox event `booking.expired` → Unit `reserved→available` (properties T3), Chessboard, Notifications, Audit (`source=system`, `actor=null`).

### 4.F — Reminder (наздики баромад) — T-4

1. Beat task `bookings.scan_expiring_soon`: `expires_at - now ≤ 24h` (config).
2. Event `booking.expiring_soon` → Notification ба менеҷер (+ Customer) → [../02-product/notification-matrix.md](../02-product/notification-matrix.md). Идемпотент: як reminder ба як бронь (флаг/дедуп).

### 4.G — Convert → Contract (T-6, B9)

1. `POST /api/v1/bookings/{id}/convert` бо Idempotency-Key.
2. Дар transaction: `SELECT FOR UPDATE` бронь; guard: `status='ACTIVE'`, `expires_at > now`, ҳамон `client_id`, `kyc_status='VERIFIED'` (BR-BOOK-07).
3. Домени **Contract** Contract-и нав аз `price_snapshot` месозад (cross-domain: service + event, direct ORM reach-in манъ) → [../03-domains/contracts.md](../03-domains/contracts.md).
4. Бронь → `CONVERTED`, `contract_id` пур, `deposit_status='APPLIED'`.
5. Event `booking.converted` → Unit `reserved→contracted` (properties T4), Payments (deposit applied), Audit (линки `contract_id`).

### 4.H — Cancel / release (B8) — T-7

1. `POST /api/v1/bookings/{id}/cancel` бо `{cancel_reason}` (ҳатмӣ). Actor: manager/head ё Customer (portal, A-BOOK-3, танҳо бронҳои Client-и худ).
2. Гузариш ба `CANCELLED`; Unit (агар hold буд) `→available`; deposit → `REFUNDED`/`FORFEITED` (policy).
3. Event `booking.cancelled` → Properties, Payments (сторно), Notifications, Audit.

---

## 5. States

Enums ва transition table-и қатъӣ (source of truth) → [../03-domains/bookings.md](../03-domains/bookings.md#72-transition-table-қатъӣ) ва [../05-data/status-transitions.md](../05-data/status-transitions.md).

```
BookingStatus = DRAFT | PENDING_APPROVAL | ACTIVE | EXPIRED | CANCELLED | REJECTED | CONVERTED
Holding statuses  = { PENDING_APPROVAL, ACTIVE }   # Unit-ро hold мекунанд (INV-BOOK-1)
Terminal statuses = { EXPIRED, CANCELLED, REJECTED, CONVERTED }   # гузариши баромад нест
```

| # | Аз | Ба | Trigger | Guard (кӯтоҳ) | Unit-status | Event |
|---|---|---|---|---|---|---|
| B1 | (нав) | `DRAFT` | create (черновик) | Unit available; scope | — (hold нест) | `booking.draft_created` |
| B2 | (нав)/`DRAFT` | `ACTIVE` | create/submit (disc ≤ ваколат, deposit OK) | INV-BOOK-1; `SELECT FOR UPDATE`; BR-03/04/08 | `available→reserved` | `booking.created` |
| B3 | (нав)/`DRAFT` | `PENDING_APPROVAL` | submit (disc > ваколат) | INV-BOOK-1; lock | `available→reserved` | `booking.created` + `discount.approval_requested` |
| B4 | `PENDING_APPROVAL` | `ACTIVE` | `discount.approved` | approver ≠ requester | `reserved` (мемонад) | `booking.activated` |
| B5 | `PENDING_APPROVAL` | `REJECTED` | `discount.rejected` | `cancel_reason` ҳатмӣ | `reserved→available` | `booking.rejected` |
| B6 | `ACTIVE` | `ACTIVE` | extend | BR-BOOK-06; `row_version` | `reserved` (мемонад) | `booking.extended` |
| B7 | `ACTIVE` | `EXPIRED` | expiry (Beat) | `now ≥ expires_at`; ҳоло `ACTIVE` | `reserved→available` | `booking.expired` |
| B8 | `DRAFT`/`PENDING_APPROVAL`/`ACTIVE` | `CANCELLED` | cancel/release | `cancel_reason`; permission | hold буд → `available` | `booking.cancelled` |
| B9 | `ACTIVE` | `CONVERTED` | convert | ҳамон Client; KYC; Contract сохта | `reserved→contracted` | `booking.converted` |

**Гузаришҳои МАНЪ:** ҳама terminal → ҳеҷ; `EXPIRED→ACTIVE` манъ (бояд бронь-и **нав**); `ACTIVE→PENDING_APPROVAL` манъ; `DRAFT→CONVERTED` манъ.

### 5.1 State diagram (inline; source → [./diagrams/booking-state.mmd](../diagrams/booking-state.mmd))

```mermaid
stateDiagram-v2
    [*] --> DRAFT: create (черновик)
    [*] --> ACTIVE: create (disc ≤ ваколат, deposit OK)
    [*] --> PENDING_APPROVAL: create (disc > ваколат)
    DRAFT --> ACTIVE: submit (disc ≤ ваколат)
    DRAFT --> PENDING_APPROVAL: submit (disc > ваколат)
    DRAFT --> CANCELLED: cancel
    DRAFT --> EXPIRED: draft auto-expiry (24h)
    PENDING_APPROVAL --> ACTIVE: discount.approved
    PENDING_APPROVAL --> REJECTED: discount.rejected
    PENDING_APPROVAL --> CANCELLED: cancel
    ACTIVE --> ACTIVE: extend (≤ лимит)
    ACTIVE --> EXPIRED: expires_at гузашт (Celery)
    ACTIVE --> CANCELLED: cancel / release
    ACTIVE --> CONVERTED: convert → Contract
    EXPIRED --> [*]
    CANCELLED --> [*]
    REJECTED --> [*]
    CONVERTED --> [*]
```

---

## 6. Events

Publish тавассути **outbox pattern** (atomicity бо DB commit) → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md); WS payload → [../06-api/websocket-events.md](../06-api/websocket-events.md). Каталоги пурраи event → [../03-domains/bookings.md](../03-domains/bookings.md#10-events-domain-events).

| Event | Вақт | Consumer-и калидӣ | Таъсир ба Unit |
|---|---|---|---|
| `booking.created` | B2/B3 (holding) | Properties, Notifications, Chessboard, Audit | `available→reserved` |
| `booking.activated` | B4 (approval) | Notifications, Audit | — |
| `booking.extended` | B6 | Notifications, Audit | — (expires_at нав) |
| `booking.expiring_soon` | reminder | Notifications (manager + Customer) | — |
| `booking.expired` | B7 | Properties, Chessboard, Notifications, Audit | `reserved→available` |
| `booking.cancelled` | B8 | Properties, Payments (refund/forfeit), Notifications, Audit | `reserved→available` |
| `booking.rejected` | B5 | Properties, Notifications, Audit | `reserved→available` |
| `booking.converted` | B9 | Contracts (сохт), Properties, Payments, Audit | `reserved→contracted` |

Payload (минималӣ, бе PII): `{event, company_id, booking_id, unit_id, client_id, actor_id, request_id, occurred_at, data:{…}}`.

---

## 7. Permissions

Permission = `"domain.action"`, RBAC + scope. Матрисаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

| Permission | Қадами workflow | Scope-и маъмул |
|---|---|---|
| `bookings.view` | list/card, §4 ҳама | own / branch / project / company |
| `bookings.create` | 4.A | branch / project |
| `bookings.extend` | 4.D | own / branch |
| `bookings.cancel` | 4.H | own / branch (head: company) |
| `bookings.convert` | 4.G | own / branch |
| `bookings.override_expiry` | extend берун аз лимити оддӣ | branch / company |
| `bookings.view_deposit` | 4.B | branch (Finance) |
| `discount.approve` | 4.C | branch / company (→ [../03-domains/discounts.md](./discount-approval.md)) |

**Қоидаҳои калидӣ:** `discount.approve` **ҳатман** аз `bookings.create` ҷудо (approver ≠ requester). Менеҷер танҳо бронҳои own/assigned/branch-и худро. Customer тавассути portal танҳо бронҳои Client-и худ (view + cancel).

---

## 8. Validation

Санҷишҳои ҳатмӣ (пеш ва дар transaction); error codes → [../06-api/errors.md](../06-api/errors.md):

- `unit_id` → ҳамон `company_id` + `status='available'`; вагарна `unit_not_available` (BR-BOOK-03).
- INV-BOOK-1: ягон holding booking ба Unit; вагарна `unit_already_booked` (**409**).
- `client_id` → ҳамон `company_id` + `status='ACTIVE'`; вагарна `client_not_active` (BR-BOOK-04).
- `hold_duration_days` дар config range (масалан 1..30).
- **Extend:** `extension_count < max_extensions` **ва** total hold ≤ `max_total_hold_days`; вагарна `booking_extension_limit`.
- **Convert:** `status='ACTIVE'` + `expires_at > now` + ҳамон Client + `kyc_status='VERIFIED'`; вагарна `booking_not_active` / `booking_expired` / `kyc_not_verified`.
- **Deposit:** агар `deposit_required=true` → ба `ACTIVE` танҳо баъди `deposit_status='PAID'` (BR-BOOK-08); маблағ Decimal > 0, currency ∈ {TJS, USD}.
- `cancel_reason` ҳатмӣ барои `CANCELLED`/`REJECTED`.
- `If-Match`/`row_version` mismatch дар extend/cancel → **409** `optimistic_lock_conflict`.
- `price_snapshot` дар PATCH read-only (immutable).

---

## 9. Edge cases

| # | Ҳолат | Рафтори интизорӣ |
|---|---|---|
| E-1 | **Double booking** — ду менеҷер як Unit-ро ҳамзамон бронь | `SELECT FOR UPDATE` unit + partial unique index → яке `201`, дигаре `409 unit_already_booked`. Ниг. §10.1 |
| E-2 | **Retry-и шабака** ҳангоми create | ҳамон Idempotency-Key → ҳамон Booking, дубора сохта НАМЕшавад |
| E-3 | **Expiry ҳангоми convert** (race) | ҳар ду `SELECT FOR UPDATE` бронь; кӣ аввал commit — ғолиб; дигаре status-и навро дида abort (`booking_expired` ё бе таъсир) |
| E-4 | **Extend баъди expiry** | агар бронь аллакай `EXPIRED` → `booking_not_active`; менеҷер бояд бронь-и **нав** созад |
| E-5 | **Client дар байни hold `BLOCKED`/`ARCHIVED`** | бронь-и мавҷуд бекор намешавад, вале convert манъ (BR-CLI-03/09); тавсия cancel |
| E-6 | **Unit дар байни hold `blocked` (админ)** | бронь-и фаъол то expiry/cancel мемонад; блок танҳо бронҳои нав-ро манъ (properties T8) |
| E-7 | **Deposit пардохт, баъд expired** | deposit → `REFUNDED`/`FORFEITED` (policy O-BOOK-2); сторно дар Payments, НЕ ҳазф |
| E-8 | **Convert-и такрорӣ** | Idempotency-Key + `status='CONVERTED'` guard → ҳамон `contract_id`, Contract-и дуюм НЕ |
| E-9 | **Draft фаромӯшшуда** | auto-expiry (~24h) → `booking.draft_expired`; Unit ҳеҷ гоҳ hold нашуда буд |
| E-10 | **PENDING_APPROVAL-и дерафтода** | approval SLA-и алоҳида пешниҳод (O-BOOK-3); Unit дар байн hold мемонад |

---

## 10. Failure scenarios & rollback

| Ҳолати ноком | Рафтор / rollback | Коҳиш |
|---|---|---|
| Ду create-и ҳамзамон ба як Unit | transaction-и дуюм рад — `409 unit_already_booked`; ҳеҷ бронь-и нохост | `SELECT FOR UPDATE` + partial unique + INV-BOOK-1 |
| Хатои DB дар байни transaction | ҳама transaction rollback (атомик); бронь сохта намешавад; Unit бетағйир | `transaction.atomic()` |
| Event `booking.created` нафиристод | DB commit шуд, Unit ҳанӯз `available` (номувофиқӣ муваққатӣ) | **outbox** + relay retry (eventual `reserved`); reconcile job (A-BOOK-4) |
| Celery worker хобид | expiry таъхир, вале гум намешавад | Beat scan idempotent (double-guard status), НЕ ETA-и ягона |
| Deposit Payment ноком | бронь дар `PENDING`/`DRAFT` мемонад, ба `ACTIVE` намегузарад | санҷиши `deposit_status='PAID'` пеш аз ACTIVE |
| Convert: Contract сохта шуд, вале бронь update ноком | transaction rollback — Contract низ бекор (як tx ё saga бо compensation) | atomic boundary / compensating action |
| PATCH/extend-и параллел | яке `409 optimistic_lock_conflict`; клиент retry | `row_version` (INV-BOOK-3) |
| Cross-tenant query | **CRITICAL** — блок дар manager/middleware | tenant-scoped manager + тест |

### 10.1 Алгоритми create (single-active-booking + race) — pseudocode

```python
with transaction.atomic():
    unit = Unit.objects.select_for_update().get(id=unit_id, company_id=cid)  # pessimistic lock
    if unit.status != 'available':
        raise Conflict('unit_not_available')
    if Booking.objects.filter(company_id=cid, unit_id=unit_id,
                              status__in=HOLDING).exists():   # INV-BOOK-1 double-guard
        raise Conflict('unit_already_booked')
    booking = Booking.objects.create(company_id=cid, unit_id=unit_id, client_id=client_id,
                                     status=('PENDING_APPROVAL' if over_limit else 'ACTIVE'),
                                     price_snapshot=snapshot, hold_started_at=now,
                                     expires_at=now + timedelta(days=hold_days), row_version=1)
    outbox.emit('booking.created', {...})     # ҳамон tx (atomicity)
# relay пас аз commit → Properties → unit.status='reserved'
```

Ду сатҳи ҳимоя: (1) **partial unique index** `(company_id, unit_id) WHERE status IN ('pending_approval','active')` — кафолати DB; (2) **`SELECT FOR UPDATE`** — сериализатсия то commit. Тафсил → [../03-domains/bookings.md](../03-domains/bookings.md#131-алгоритми-create-single-active-booking--race).

---

## 11. Idempotency & concurrency

- **Idempotency-Key** (header, ҳатмӣ барои `create`/`convert`/`extend` — unsafe repeatable). Store: `(company_id, key)` → response snapshot. Retry бо ҳамон key + payload → ҳамон натиҷа; key бо payload-и дигар → `idempotency_key_conflict` (**409**). Ниг. GLOSSARY «Idempotency».
- **Pessimistic lock (`SELECT FOR UPDATE`):** дар create → рӯи **Unit**; дар extend/convert/expiry → рӯи **Booking**. Lock-и танг (як сатр), transaction кӯтоҳ.
- **Optimistic lock (`row_version` / `If-Match`):** барои extend/cancel/PATCH; mismatch → `409 optimistic_lock_conflict`, клиент refetch + retry.
- **Partial unique index** — кафолати ниҳоии single-active-booking дар сатҳи DB (ҳатто агар код хато кунад).
- **Expiry double-guard:** Beat-scan идемпотент — санҷиши дубораи `status='ACTIVE'` дар transaction пеш аз `EXPIRED` (пешгирии race бо extend/convert).
- **Outbox** — event ва DB commit атомик; relay бо retry (at-least-once); consumer-ҳо идемпотент (дедуп бо `event_id`).

> **Decision — expiry бо Beat-scan, НЕ per-booking ETA task.** Rationale: idempotent ва барқароршаванда (агар worker хобид ё `expires_at` бо extend тағйир ёфт, scan ҳолати ҳозираро мебинад). Trade-off: то 1 интервали scan таъхир. Risk: scan-и калон → index `(company_id,status,expires_at)` + batch/`LIMIT`. Alternative (рад/иловагӣ): `apply_async(eta=expires_at)` ҳамчун optimization, вале scan манбаи ҳақиқат мемонад. Тафсил → [../03-domains/bookings.md](../03-domains/bookings.md#74-expiry-celery--ду-сатҳ).

---

## 12. Audit

Append-only `audit_log` (immutable) → context DECISIONS. Ҳар қадами workflow сабт мешавад:

- **Амалҳо:** create (draft/active/pending), activate, extend, expire, cancel, reject, convert, deposit set/refund/forfeit.
- **Fields:** `actor` (ё `system` барои Celery expiry), `company`, `branch`, `role`, `action`, `entity_type=Booking`, `entity_id`, `old`, `new`, `reason` (`cancel_reason`/reject reason), `request_id`, `ip`, `user_agent`, `ts`, `source`.
- **Expiry** → `source=system`, `actor=null`.
- **Cancel/Reject** → `reason` ҳатмӣ.
- **Convert** → линки `contract_id` (booking→contract traceability).
- **Segregation of duties:** approval сабти approver-и алоҳида (≠ requester) — барои тафтиши тақаллуб дар нарх (§ Security → [../08-security/threat-model.md](../08-security/threat-model.md)).

---

## 13. Acceptance criteria

- [ ] Бронь бо Unit + Client + `price_snapshot` сохта мешавад; Unit event-driven `→reserved`.
- [ ] **Single-active-booking:** ду create-и concurrent ба як Unit → яке `201`, дигаре `409` (тест-и concurrent сабз; partial unique + `SELECT FOR UPDATE`).
- [ ] State machine (§5) риоя; гузаришҳои манъ (`EXPIRED→ACTIVE`, `DRAFT→CONVERTED` ...) блок.
- [ ] **Expiry (Celery Beat):** баъди `expires_at` → `EXPIRED`, Unit `→available`, event; double-guard бар зидди race.
- [ ] Reminder `booking.expiring_soon` пеш аз баромад (идемпотент, як бор).
- [ ] Extend то лимит (BR-BOOK-06); берун аз он `booking_extension_limit`; expiry-и қаблӣ бекор.
- [ ] Convert фақат аз `ACTIVE` + ҳамон Client + KYC=VERIFIED → Contract, Unit `→contracted`, deposit `APPLIED`.
- [ ] Cancel/release → Unit `→available`, deposit refund/forfeit (сторно дар Payments), `cancel_reason` ҳатмӣ.
- [ ] Deposit ҳамчун Payment-и immutable; агар `deposit_required` → бе PAID ба `ACTIVE` намегузарад.
- [ ] **Idempotency:** create/convert/extend такрор бо ҳамон key → як натиҷа, як Booking/Contract.
- [ ] **Optimistic lock:** extend/cancel-и параллел → `409 optimistic_lock_conflict`.
- [ ] **Race expiry vs convert:** натиҷаи детерминистӣ (яке ғолиб, дигаре abort).
- [ ] `discount.approve` аз `bookings.create` ҷудо (approver ≠ requester).
- [ ] Ҳар амал (аз ҷумла expiry-и system) дар `audit_log` бо actor/old/new/reason/request_id.
- [ ] Ягон query cross-tenant Booking бармегардонад НЕ (тест-и isolation сабз).

---

## 14. Open questions & Assumptions (workflow-specific)

Манбаи пурра → [../03-domains/bookings.md](../03-domains/bookings.md#19-open-questions--assumptions), [../ASSUMPTIONS.md](../ASSUMPTIONS.md), [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

- **A-BOOK-1** — `hold_duration_days` пешфарз 3–7 рӯз (config); **A-BOOK-2** — deposit пеш аз `ACTIVE`; **A-BOOK-3** — Customer cancel аммо create НЕ; **A-BOOK-4** — reconcile job Unit↔Booking; **A-BOOK-5** — `max_extensions=1`.
- **O-BOOK-1** — реконсили INV-U1 (`status='active'`) бо INV-BOOK-1 (`IN ('pending_approval','active')`) — predicate-и ниҳоии partial unique index.
- **O-BOOK-2** — policy-и deposit ҳангоми expiry/cancel (refund/forfeit/қисман).
- **O-BOOK-3** — оё `PENDING_APPROVAL` `expires_at` дошта бошад (approval SLA)?
- **Open (workflow)** — файли [./diagrams/booking-state.mmd](../diagrams/booking-state.mmd) бояд ҳамчун артефакти алоҳида нигоҳ дошта шавад ва бо §5.1 синхрон бошад (single source: transition table §5).
