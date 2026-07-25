# Critical Scenarios — Сценарияҳои критикӣ ва тести онҳо

> Статус: Draft v1 · Модул: `11-quality/` · Ниг. [testing-strategy.md](./testing-strategy.md), [test-matrix.md](./test-matrix.md)

---

## 1. Purpose (Мақсад)

Ин ҳуҷҷат **сценарияҳои критикие**-ро ҷамъ мекунад, ки агар нодуруст кор кунанд, ба маълумот, пул ё эътимоди tenant зарари бебозгашт мерасонанд. Ҳар сценария: **контекст → қадамҳо → натиҷаи интизорӣ (Expected) → тест → invariant/rationale**. Инҳо suite-и `critical/`-и P0 мебошанд (ниг. [test-matrix.md §5](./test-matrix.md#5-p0-hotspots-диққати-аввалиндараҷа)) — ҳар кадом тести автоматӣ дошта бошад, gate-и release.

## 2. Формати сценария

Ҳар сценария сохтори ягона дорад:
- **ID / Priority / Domain**
- **Given (шароит) → When (амал) → Then (Expected result)**
- **Тест (намуд + абзор)** аз [testing-strategy.md §7](./testing-strategy.md)
- **Invariant** — қоидае, ки вайрон нашавад
- **rationale / trade-off / alternative** дар ҷои қарори техникӣ

---

## 3. Сценарияҳо

### CS-01 · Two users, one unit (double-sell) — P0 · bookings
**Given:** Unit `U-101` дар ҳолати `available`. Ду Sales manager (ҳамон Company) онро ҳамзамон book мекунанд.
**When:** Ду `POST /api/v1/bookings` тақрибан дар як лаҳза.
**Then (Expected):**
- Танҳо **як** booking `201 Created`; Unit → `booked`.
- Дуюмӣ `409 Conflict` (envelope: `unit_not_available`), ҳеҷ booking сохта намешавад.
- Audit ду сатр: як `booking.created`, як рад (reason).

**Тест:** Concurrency (§7.7) — `TransactionTestCase` + ду thread/connection; `SELECT FOR UPDATE` рӯи Unit ё optimistic `row_version`.
**Invariant:** як Unit → максимум як booking фаъол. **rationale:** DB-level lock ягона роҳи боэътимод дар shared-DB; **trade-off:** каме контенция/латентӣ; **alternative:** app-level mutex (Redis) — рад шуд (ягона source of truth = DB). Ниг. [concurrency.md](../06-api/concurrency.md), [unit-booking.md](../07-workflows/unit-booking.md).

---

### CS-02 · Cross-tenant access (утечка байни ширкатҳо) — P0 · companies/all
**Given:** Company A ва Company B; Unit `U-B1` ба B тааллуқ дорад.
**When:** Корбари A бо token-и худ:
1. `GET /api/v1/units/U-B1`
2. `PATCH /api/v1/units/U-B1`
3. `GET /api/v1/units?project=<project_of_B>`
4. `POST /api/v1/bookings {unit: U-B1}`

**Then (Expected):**
- (1),(2) → **`404 Not Found`** (на `403` — то мавҷудияти resource ошкор нашавад).
- (3) → `200` вале рӯйхат холӣ/танҳо A.
- (4) → validation error `404`/`422`, booking сохта намешавад.
- Ҳеҷ маълумоти B (ҳатто ID) дар ҷавоб намеояд.

**Тест:** Tenant-isolation (§7.4) — APIClient бо ду tenant, parametrize рӯи endpoint catalog.
**Invariant:** `TenantScopedManager` default; ҳеҷ query бе `company_id` filter. **rationale:** `404` беҳтар аз `403` барои пинҳон кардани мавҷудият. Ниг. [data-isolation.md](../04-architecture/data-isolation.md), [errors.md](../06-api/errors.md).

---

### CS-03 · Unauthorized price / discount change — P0 · approvals
**Given:** Unit price список fixed; Sales manager `discount.approve` надорад (танҳо `discount.request`). Max auto-discount = X%.
**When:**
1. Sales manager discount > X% дар booking/contract мегузорад.
2. Ё мустақим `PATCH` рӯи price/discount-и тасдиқшуда.

**Then (Expected):**
- (1) → booking дар ҳолати `pending_approval`; нарх то approval **қатъ** намешавад; `403` агар мустақим approve кӯшиш кунад.
- (2) → `403 Forbidden` (`permission_denied`).
- Ҳар кӯшиш → audit бо `actor, old, new, reason`.

**Тест:** Permission (§7.3) + State-transition (§7.6) + Security (§7.14).
**Invariant:** discount > threshold → ҳатман approval-и роль-и болотар; price change фақат бо `pricing.update`. Ниг. [discount-approval.md](../07-workflows/discount-approval.md), [permissions-matrix.md](../02-product/permissions-matrix.md), [approvals.md](../03-domains/approvals.md).

---

### CS-04 · Duplicate payment (дубора-қабули пул) — P0 · payments
**Given:** Contract `C-1`, payment schedule installment `I-1` = 10 000 TJS. Клиент/оператор `POST /api/v1/payments` бо `Idempotency-Key: k1`.
**When:** Ҳамон дархост бо ҳамон `k1` ду (ё зиёд) маротиба (retry шабака, double-click).
**Then (Expected):**
- Танҳо **як** Payment сабт (10 000), installment як маротиба паст.
- Дархости дуюм → ҳамон resource/ҷавоб (`200`), НЕ Payment-и нав.
- Ledger як entry; баланс дуруст.

**Тест:** Idempotency (§7.8) — ду POST бо ҳамон key; + money-integrity.
**Invariant:** unsafe repeatable op бо `Idempotency-Key` → exactly-once effect. **rationale:** ledger immutable; сторно = reversal, на delete. Ниг. [idempotency.md](../06-api/idempotency.md), [payment-processing.md](../07-workflows/payment-processing.md), [payments.md](../03-domains/payments.md).

---

### CS-05 · Partial payment (пардохти қисман) — P1 · payments/finance
**Given:** Installment `I-1` = 10 000 TJS.
**When:** Клиент 6 000 TJS мепардозад, баъд 4 000 TJS.
**Then (Expected):**
- Баъди 6 000 → installment `partially_paid`, боқимонда 4 000.
- Баъди 4 000 → `paid`, боқимонда 0.
- Overpayment (мас. 5 000 дуюм) → рад ё credit/overpay handling (Open Question); ҳеҷ баланси манфӣ бе қоида.
- Ду Receipt/ledger entry, ҷамъ = 10 000 дақиқ (`Decimal`).

**Тест:** State-transition (§7.6) + Unit money math (§7.1) + Integration.
**Invariant:** `sum(payments) == installment.amount` ҳангоми `paid`; ҳеҷ round drift. Ниг. [payment-processing.md](../07-workflows/payment-processing.md), [invariants.md](../05-data/invariants.md).

---

### CS-06 · Booking expiry during convert (expiry дар лаҳзаи табдил) — P0 · bookings/contracts
**Given:** Booking `B-1` муваққатӣ, `expires_at` наздик. Sales manager онро ба Contract табдил мекунад.
**When:** Race — booking маҳз ҳангоми `POST convert` expire мешавад (Celery Beat/lazy check).
**Then (Expected):**
- Ё convert атомӣ пеш аз expiry → Contract сохта, Unit → `sold`, booking → `converted`.
- Ё expiry аввал → convert `409 Conflict` (`booking_expired`), Unit → `available`, ҳеҷ Contract.
- **Ҳеҷ гоҳ:** Contract рӯи booking-и expired; **ҳеҷ гоҳ** Unit ҳам `available` ҳам дорои Contract.

**Тест:** Concurrency (§7.7) + State-transition — barrier байни expiry task ва convert транзаксия; `SELECT FOR UPDATE` рӯи booking+unit.
**Invariant:** convert ва expiry mutually exclusive рӯи ҳамон booking. **rationale:** lock рӯи Unit ҳал мекунад; **alternative:** статуси booking-ро дар транзаксия дубора-хонед (double-check). Ниг. [unit-booking.md](../07-workflows/unit-booking.md), [bookings.md](../03-domains/bookings.md).

---

### CS-07 · Failed Celery task (task шикастхӯрда) — P1 · notifications/celery
**Given:** Payment сабт шуд → event `payment.recorded` → Celery task (receipt PDF + notification).
**When:** Task exception медиҳад (S3 down / PDF engine крах).
**Then (Expected):**
- Payment транзаксия аллакай commit — **rollback намешавад** (decoupled).
- Task retry бо backoff (мас. 3 маротиба); баъди max → dead-letter + alert.
- Task idempotent: retry → як Receipt, як notification (не дубликат).
- Ҳолати "receipt pending" намоён; корбар metadata бе файл намебинад.

**Тест:** Celery (§7.11) — real worker, force fail + retry assert; idempotent handler.
**Invariant:** business транзаксия аз side-effect task ҷудо; at-least-once + idempotent = effectively-once. Ниг. [background-jobs.md](../04-architecture/background-jobs.md), [event-architecture.md](../04-architecture/event-architecture.md).

---

### CS-08 · Failed notification delivery (расонидани notification нашуд) — P1 · notifications/WS
**Given:** Booking сохта шуд → notification (in-app WS + push/SMS assumption).
**When:** WS client offline / SMS gateway хато медиҳад.
**Then (Expected):**
- Notification дар DB `pending`/`failed` сабт; retry policy.
- Failure **booking-ро вайрон намекунад** (booking аллакай commit).
- Корбар ҳангоми reconnect notification-и захирашударо мегирад (WS replay/inbox).
- Cross-tenant: notification фақат ба room-и Company-и дуруст.

**Тест:** WS (§7.10) + Celery (§7.11) — reconnect + delivery-failure assert.
**Invariant:** notification best-effort, вале persistent inbox; ҳеҷ notification ба tenant-и бегона. Ниг. [notification-matrix.md](../02-product/notification-matrix.md), [realtime-architecture.md](../04-architecture/realtime-architecture.md), [notifications.md](../03-domains/notifications.md).

---

### CS-09 · Import duplicate (дубликат ҳангоми Excel import) — P0 · imports-exports
**Given:** Excel бо Units; яке аз row-ҳо `unit_code`-и аллакай мавҷуд (ё дубликат дар дохили худи файл).
**When:** `POST /api/v1/imports/units` бо файл.
**Then (Expected):**
- Дубликатҳо **рад** мешаванд + row-level report (кадом сатр, чаро).
- Атомият: ё ҳама валид сабт + report-и рад, ё full-rollback (assumption: partial-with-report — Open Question).
- **Ҳеҷ** partial corruption; ҳеҷ Unit бе `company_id`; ҳама сатрҳо → Company-и token.
- Дубора-import ҳамон файл → ҳеҷ дубликат (idempotent рӯи `unit_code`+company).

**Тест:** Import (§7.12) + Tenant (§7.4) + Idempotency.
**Invariant:** `unique(company_id, unit_code)`; import cross-tenant-safe. Ниг. [imports-exports.md](../03-domains/imports-exports.md).

---

### CS-10 · Stock correction (сторнои захира) — P1 · warehouses-inventory
**Given:** Stock item қаблан `+100` дохил шуда буд; сабт нодуруст.
**When:** Оператор коррексия мекунад.
**Then (Expected):**
- Коррексия = **reversal entry (сторно)**, на edit/delete-и entry-и қаблӣ (ledger-like immutable).
- Баланс дуруст ҳисоб; ҳарду entry (asl + сторно) дар таърих.
- `reason` ҳатмӣ; audit сабт.
- Concurrency: коррексия ҳамзамон бо movement → lock, ҳеҷ баланси нодуруст/манфӣ бе қоида.

**Тест:** State-transition + Concurrency (§7.7) + Audit (§7.15).
**Invariant:** stock ledger append-only; correction = compensating entry. **rationale:** мувофиқи money principle (сторно), таърих санҷидашаванда; **alternative:** mutable edit — рад (аудит вайрон). Ниг. [stock-movement.md](../07-workflows/stock-movement.md), [warehouses-inventory.md](../03-domains/warehouses-inventory.md).

---

### CS-11 · Contract version mismatch (номувофиқати версияи contract) — P0 · contracts
**Given:** Contract `C-1` `row_version = 5`. Ду корбар онро мекушоянд; яке amount/шартро тағйир медиҳад (version → 6).
**When:** Корбари дуюм бо версияи кӯҳна (`row_version = 5`) `PATCH` мефиристад.
**Then (Expected):**
- Дуюм → **`409 Conflict`** (`stale_object` / version mismatch); тағйираш рад.
- Корбар маҷбур reload → версияи нав → аз нав.
- Ҳеҷ lost-update; ledger/schedule бо версияи амалӣ мувофиқ.
- Тағйири мазмун (amount) → сторно/reversal-и қатор, на бознависии хомӯш.

**Тест:** Concurrency/optimistic-lock (§7.7) — ду PATCH бо ҳамон base version.
**Invariant:** optimistic locking (`row_version`) рӯи Contract; write бо версияи кӯҳна манъ. Ниг. [concurrency.md](../06-api/concurrency.md), [contracts.md](../03-domains/contracts.md).

---

## 4. Ҷадвали ҷамъбаст (traceability)

| ID | Сценария | Priority | Domain | Тести асосӣ | Expected (кӯтоҳ) |
|---|---|---|---|---|---|
| CS-01 | Two users one unit | P0 | bookings | Concurrency | 1×201, 1×409, ҳеҷ oversell |
| CS-02 | Cross-tenant access | P0 | all | Tenant-isolation | 404, рӯйхати холӣ, ҳеҷ утечка |
| CS-03 | Unauthorized price change | P0 | approvals | Permission+ST | 403 / pending_approval + audit |
| CS-04 | Duplicate payment | P0 | payments | Idempotency | як Payment, як ledger entry |
| CS-05 | Partial payment | P1 | payments | ST+money | partially_paid→paid, ҷамъ дақиқ |
| CS-06 | Expiry during convert | P0 | bookings | Concurrency | convert ё expire, ҳеҷ гибрид |
| CS-07 | Failed Celery task | P1 | notifications | Celery | retry, idempotent, commit нигоҳ |
| CS-08 | Failed notification | P1 | notifications | WS+Celery | persistent inbox, booking солим |
| CS-09 | Import duplicate | P0 | imports | Import+Tenant | рад+report, ҳеҷ corruption |
| CS-10 | Stock correction | P1 | warehouses | ST+Audit | сторно entry, immutable ledger |
| CS-11 | Contract version mismatch | P0 | contracts | Optimistic-lock | 409 stale, ҳеҷ lost-update |

## 5. Open questions

- CS-05: overpayment → рад ё credit/wallet? → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- CS-09: import атомият — full-rollback ё partial-with-report? (assumption: partial-with-report).
- CS-06: expiry lazy (on-access) ё Beat-driven ё ҳарду? Ниг. [ASSUMPTIONS.md](../ASSUMPTIONS.md).
- CS-08: канали push/SMS дар MVP (assumption).

## 6. Acceptance

- [ ] Ҳар CS-01..11 тести автоматии сабз дорад (suite `critical/`).
- [ ] Ҳама P0 (CS-01,02,03,04,06,09,11) blocking gate дар CI.
- [ ] Traceability §4 бо [test-matrix.md](./test-matrix.md) мувофиқ.
- [ ] Ҳар invariant ба [invariants.md](../05-data/invariants.md) пайваст.

---
_Ниг. низ:_ [testing-strategy.md](./testing-strategy.md) · [test-matrix.md](./test-matrix.md) · [concurrency.md](../06-api/concurrency.md) · [idempotency.md](../06-api/idempotency.md) · [invariants.md](../05-data/invariants.md)
