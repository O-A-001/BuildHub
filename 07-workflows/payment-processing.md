# Payment processing — раванди коркарди пардохт (Schedule → Payment → Allocation → Receipt)

> **Workflow-ҳуҷҷат** (не domain-spec). Ин ҷо **ҷараёни амалиётӣ** (end-to-end) аз графики пардохт
> то квитансия тасвир мешавад: пайдарпайии қадамҳо, ҳолатҳо, event-ҳо, роллбэк ва reconciliation.
> Модели пурраи маълумот, enum-ҳо ва қоидаҳои домен → [../03-domains/payments.md](../03-domains/payments.md)
> (такрор намекунем — link мекунем).
>
> Матни асосӣ — тоҷикӣ (кириллӣ); истилоҳ — English (ҳамон тавре дар код); русӣ дар қавс ҷои фоиданок:
> (разнесение), (сторно), (пеня), (сверка), (переплата).

**Domain:** `payments` · **Layer:** finance · **Store:** PostgreSQL (shared DB + shared schema, ҳар сатр `company_id`).
**Money = `Decimal`, currency-aware (default `TJS`, `USD`), ҳеҷ гоҳ `float`** (ADR-0005).

Ҳуҷҷатҳои алоқаманд:
- Domain spec → [../03-domains/payments.md](../03-domains/payments.md) · Contracts → [../03-domains/contracts.md](../03-domains/contracts.md) · Bookings → [../03-domains/bookings.md](../03-domains/bookings.md)
- Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) (BR-060/061/062/065/090) · Roles → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md) (INV-PAY-1..5)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events/outbox → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Concurrency → [../04-architecture/concurrency-and-locking.md](../06-api/concurrency.md)
- Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md) · Reports → [../02-product/reports-catalog.md](../02-product/reports-catalog.md) · Threats → [../08-security/threat-model.md](../08-security/threat-model.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md), ADR-0005 → [../14-decisions/ADR-0005-money-decimal-ledger.md](../14-decisions/ADR-010-audit-log.md)

---

## 1. Purpose (Мақсади workflow)

Тавсифи **як гардиши пурраи пул** дар доираи як ширкат (Company/Tenant): аз пайдо шудани уҳдадории
пардохт дар графики Contract (**ScheduleItem**), тавассути қабули пули воқеӣ (**Payment**), тақсими он
ба банди(ҳо)-и график (**Allocation**, разнесение), то тавлиди ҳуҷҷати расмӣ (**Receipt**) ва навсозии
баланси харидор ва касса.

Ин workflow ҷавоб медиҳад:
1. **Кай** ва **чӣ тавр** пардохт қабул мешавад ва ба чӣ тартиб ба график баста мешавад.
2. Чӣ мешавад ҳангоми пардохти **қисман / зиёд / кам** (partial/over/under).
3. Чӣ тавр **пеня (penalty)** ба гардиш ворид мешавад ва пардохт мешавад.
4. Чӣ тавр хато **бекор** мешавад — **reversal/сторно**, на таҳрир (BR-060, BR-090).
5. Чӣ тавр **idempotency** дубора-пардохтро пешгирӣ мекунад ва **reconciliation (сверка)** ledger-ро месанҷад.

**Хориҷ аз workflow:** матни ҳуқуқии Contract, нарх/тахфифи Unit, subscription-и худи ширкат ба BuildHub,
double-entry accounting, эквайринг/интегратсияи банк (→ [../03-domains/payments.md](../03-domains/payments.md) §1–2, future).

---

## 2. Actors (Иштирокчиён)

Роллҳои дақиқ → [../02-product/user-roles.md](../02-product/user-roles.md); permission mapping → §7.

| Actor | Нақш дар workflow |
|---|---|
| **FINANCE / Accountant** (кассир/бухгалтер) | сабти Payment (`payments.record`), allocation-и дастӣ, refund/сторно, void receipt, идораи касса |
| **SALES_AGENT** (агенти фурӯш) | метавонад пардохти deal-и худро сабт кунад (Assumption A-PAY-3); `view` дар доираи own deal |
| **SALES_MANAGER / HEAD** | `view` дар доираи branch; ҳисоботи дебитор ва overdue |
| **OWNER / Company Admin** | танзими Cashbox, receipt numbering, PenaltyPolicy; ҳама амал дар company |
| **CUSTOMER** (харидор) | **read-only** дар portal: график, пардохтҳо, receipt (PDF), баланси худ (scope=`own-record`) |
| **System / Celery Beat** | overdue detection, penalty accrual, `due_soon` reminder, balance recompute, reconciliation job |
| **Outbox dispatcher** | фиристодани domain event баъди COMMIT (§6, §10) |

> **SoD (ҷудосозии ваколат):** `payments.record` ва `payments.refund`/`receipt.void` **бояд** ба
> роллҳои гуногун (ё бо approval) ҷудо шаванд — то як нафар худаш пул сабт ва худаш сторно накунад
> (mitigation-и қаллобии кассир, §12, [../08-security/threat-model.md](../08-security/threat-model.md)).

---

## 3. Trigger (Оғозгар)

Workflow метавонад аз якчанд нуқта оғоз шавад:

| # | Trigger | Оғози ҷараён |
|---|---|---|
| T1 | Харидор пул меорад (нақд/бонк/корт) ва кассир онро сабт мекунад | `POST /api/v1/payments` (§5, happy path) |
| T2 | Bank transfer расид ва аз выписка тасдиқ шуд | `POST /payments` (`DRAFT`) → `POST /payments/{id}/confirm` |
| T3 | Задаток/prepayment барои Booking пеш аз Contract | `POST /payments` бо `booking_id`, `contract_id=null` (§9, [../03-domains/bookings.md](../03-domains/bookings.md)) |
| T4 | Celery Beat: қист гузашт → пеня ҳисоб мешавад | `penalty.accrued` → `ScheduleItem(kind=PENALTY)` (§8) |
| T5 | Хатои сабт ошкор шуд / харидор пул талаб мекунад | `POST /payments/{id}/refund` (reversal, §11) |
| T6 | Reconciliation job (сверкаи давравӣ) номутобиқат ёфт | alert → тафтиши дастӣ (§13) |

**Пешзамина:** графики пардохт (**PaymentPlan** + **ScheduleItem**-ҳо) аллакай вуҷуд дорад — он ҳангоми
`contract.signed` тавассути service сохта мешавад ([../03-domains/payments.md](../03-domains/payments.md) §7.3).

---

## 4. Preconditions (Пешшартҳо)

Пеш аз қабули пардохти нав (T1/T2), система **бояд** санҷад:

- [ ] `PaymentPlan.status = ACTIVE` (истиснои задаток-и Booking, T3) → вагарна `plan_not_active`.
- [ ] `payment.currency === plan.currency === cashbox.currency` (BR-PAY-02) → `currency_mismatch` / `cashbox_currency_mismatch`.
- [ ] `amount > 0` ва quantized ба minor unit (2 рақами даҳӣ; TJS→дирам, USD→cent) → `amount_not_positive`.
- [ ] `cashbox.is_active = true`; агар `method = BANK_TRANSFER` → `bank_account_id` талаб.
- [ ] Actor дорои `payments.record` дар scope-и дурусти (branch/company) — вагарна `403 forbidden`.
- [ ] Ҳама сатрҳо ба **ҳамон `company_id`** тааллуқ доранд (tenant scope; cross-tenant = CRITICAL, манъ — BR-001).
- [ ] `Idempotency-Key` дар header мавҷуд (unsafe repeatable, §12).

Барои reversal (T5): Payment дар `CONFIRMED`, `amount_to_refund ≤ paid − already_refunded`, `reason` пур.

---

## 5. Steps — happy path (қадамҳои рақамгузорӣ)

**Сенария:** кассир пули нақдро мегирад ва сабт мекунад; авто-allocation (waterfall); receipt тавлид мешавад.

```
POST /api/v1/payments        Idempotency-Key: <uuid>
Body: { contract_id, amount:"5000.00", currency:"TJS", method:"CASH",
        cashbox_id, paid_at, external_ref:"PKO-000123", allocation:"auto" }
```

1. **Idempotency check.** Сервер `(company_id, idempotency_key)`-ро меҷӯяд. Агар ёфт шуд ва status
   `COMPLETED` → **натиҷаи кэшшударо** бармегардонад (`200`, ҳамон Payment) — қадамҳои поён иҷро **намешаванд** (§12).
2. **Validate (пеш аз TX).** Ҳама пешшартҳои §4. Хато → `422`/`409`, ягон сатр навишта намешавад.
3. **BEGIN TRANSACTION.**
4. **Lock.** `SELECT … FROM pay_payment_plan WHERE id = :plan_id … FOR UPDATE` — allocation-и як
   Contract-ро serialize мекунад (ду кассири ҳамзамон over-allocate намекунанд, §12).
5. **Insert Payment** (`status = CONFIRMED`, `direction = IN`, `amount`, `method`, `cashbox_id`,
   `paid_at`, `created_by`). Payment аз ин лаҳза **immutable** (INV-PAY-3).
6. **Allocate** (разнесение) — `allocate(payment, plan)`:
   - `auto` → waterfall: аввал **PENALTY**-item-ҳо, сипас аз рӯи `due_date`/`seq` кӯҳнатарин
     principal (§6.2 domain, D-PAY-4).
   - `manual` → рӯйхати `{schedule_item_id, amount}` (§8); `Σ ≤ payment.amount`.
   - Ҳар банд: `Allocation(amount = min(remaining_payment, item.remaining))`. Боқимонда → `credit` (аванс).
7. **Insert LedgerEntry** (`PAYMENT_IN`, `signed_amount = +amount`, `cashbox_id`) — баланси касса баланд.
8. **Issue Receipt** — `seq = next_seq(company[, year])` бо counter/`FOR UPDATE`/advisory-lock **дар ҳамон TX**;
   `number` аз `CompanySettings.receipt_number_format` (§5.6 domain, BR-CO-9, gapless).
9. **Recompute** `ScheduleItem.status` (SCHEDULED/PARTIALLY_PAID/PAID — ҳисобшаванда, §6.2 domain) ва санҷиш:
   агар ҳама item (non-WAIVED) `PAID` → `PaymentPlan.status → COMPLETED`.
10. **Enqueue outbox** сатрҳои event (ҳанӯз фиристода намешавад — баъди COMMIT).
11. **COMMIT.** Агар ягон қадам fail кунад → **ROLLBACK-и пурра** (§11); receipt seq сарф намешавад.
12. **Outbox dispatcher** баъди COMMIT event-ҳоро мефиристад: `payment.received`,
    `payment.receipt_issued`, `[schedule.item_paid]`, `[plan.completed]`, `customer_balance.changed` (§10).
13. **Response** `201 Created` бо Payment + allocations + receipt (метаданаҳо). PDF-и receipt ба таври
    lazy (signed URL, authorization ПЕШ аз signing — §12, [../08-security/threat-model.md](../08-security/threat-model.md)).

**Bank-transfer вариант (T2):** қадами 5 → `status = DRAFT` (бе ledger/receipt/allocation). Баъди
тасдиқи выписка → `POST /payments/{id}/confirm` қадамҳои 3–12-ро иҷро мекунад.

---

## 6. States (Ҳолатҳо дар давоми workflow)

Матритсаи пурраи гузариш → [../05-data/status-transitions.md](../05-data/status-transitions.md). Ин ҷо ҳолатҳои марбут ба workflow:

### 6.1 `Payment.status`
```
DRAFT ──confirm──> CONFIRMED ──refund/reverse──> REVERSED (terminal)
  └──discard (танҳо дар DRAFT; ledger/receipt ҳанӯз нест)
```
- `DRAFT`: сабти нопурра (интизори выписка). **Бе** ledger, **бе** receipt, **бе** allocation. Бе сторно ҳазфшаванда.
- `CONFIRMED`: пул расмӣ қабул — LedgerEntry(IN) + Receipt + Allocation дар як TX.
- `REVERSED`: сторно/refund (пурра). **Ягона мутатсия баъди CONFIRMED** (BR-060).

### 6.2 `ScheduleItem.status` (ҳисобшаванда — на дастӣ)

| Status | Шарт |
|---|---|
| `SCHEDULED` | `allocated_amount = 0` ва `due_date ≥ today` |
| `PARTIALLY_PAID` | `0 < allocated_amount < amount` (under-payment) |
| `PAID` | `allocated_amount ≥ amount` |
| `OVERDUE` | `allocated_amount < amount` ва `due_date < today` (Beat мегузаронад) |
| `WAIVED` | дастӣ бахшида (масалан пеня) — аз due/overdue хориҷ |
| `CANCELLED` | plan cancel ё reschedule item-ро хориҷ кард |

> `PAID → PARTIALLY_PAID/OVERDUE` **танҳо** тавассути reversal (contra-allocation) — на таҳрири дастӣ (BR-090).

### 6.3 `PaymentPlan.status`
`DRAFT → ACTIVE` (`contract.signed`) → `COMPLETED` (ҳама item `PAID`) · `→ CANCELLED` (Contract terminated).
Reversal баъди `COMPLETED` → `COMPLETED → ACTIVE` дубора (§11).

### 6.4 `Receipt.status`
`ISSUED → VOID` (VOID ≠ delete; рақам мемонад — gapless, §5.6 domain).

---

## 7. Permissions (Иҷозатҳо дар workflow)

Формат `domain.action`, RBAC + scope. Матрисаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

| Қадам | Permission | Scope |
|---|---|---|
| Сабти Payment (§5) | `payments.record` | branch (кассир/агент) |
| Confirm DRAFT (T2) | `payments.record` | branch |
| Allocation-и дастӣ (§8) | `payments.allocate` | branch |
| Refund/Reversal (§11) | `payments.refund` | company (**SoD** — ≠ record) |
| Issue receipt (§5 q.8) | `payments.receipt.issue` | branch |
| VOID receipt (§11) | `payments.receipt.void` | company |
| WAIVE пеня (§8) | `payments.penalty.waive` | company |
| Идораи касса | `payments.cashbox.manage` | company (OWNER/Admin) |
| Export/reconcile report (§13) | `payments.export` | company (бо audit) |
| Дидан (portal/dashboard) | `payments.view` | own / branch / company |

- **CUSTOMER** дар portal: танҳо `payments.view` дар scope `own-record`.
- **PDF-и receipt:** authorization (эгар actor ба ин Payment/Client дастрас дорад) **ПЕШ аз** сохтани signed URL.

---

## 8. Allocation & penalty — коркарди тафсилӣ

### 8.1 Auto waterfall (default)
```
remaining = payment.amount
items = open_items(plan, order=(kind==PENALTY desc, due_date asc, seq asc))
for item in items:
    if remaining <= 0: break
    take = min(remaining, item.amount - item.allocated_amount)
    if take > 0:
        Allocation(payment, item, amount=quantize(take)); remaining -= take
if remaining > 0:
    credit += remaining     # OVERPAYMENT → аванс
```

| Ҳолат | Рафтор дар workflow |
|---|---|
| **Under-payment** (кам) | банд `PARTIALLY_PAID`; `remaining` мемонад; overdue агар due гузарад |
| **Exact** (дақиқ) | банд `PAID` → event `schedule.item_paid` |
| **Over-payment** (зиёд) | банд(ҳо) пур; фазл → `credit` (аванс); авто-allocate ба банди навбатӣ/пеня мумкин (A-PAY-5) |
| **Advance** (бе ҳадаф) | ҳама → `credit`; баъдан manual allocate |

### 8.2 Manual allocation
`POST /payments/{id}/allocations` бо `[{schedule_item_id, amount}]`; ҳар item ба ҳамон plan;
`amount ≤ item.remaining`; `Σ ≤ payment.amount` (боқӣ → credit). Барои ислоҳ = **contra-allocation**
(`amount < 0`, `reversal_of_id`), на UPDATE.

### 8.3 Penalty (пеня) — Celery Beat, рӯзона
```
daily:
  mark items OVERDUE where due_date < today and remaining > 0   → event payment.overdue
  for plan with penalty_policy and overdue principal:
     accrue = compute_penalty(overdue_principal, policy, days)   # DAILY_PERCENT | FIXED_PER_DAY
     PenaltyAccrual(+accrue) → materialize ScheduleItem(kind=PENALTY, due_date=today)  → event penalty.accrued
  emit payment.due_soon (D-3 то due_date)
  recompute CustomerBalance cache
```
Пеня ҳамчун **ScheduleItem(kind=PENALTY)** materialize мешавад, то дар ҳамон механизми allocation
(waterfall аввал пеня) пардохт шавад. WAIVE = `ScheduleItem.status → WAIVED` бо `waived_reason` (`payments.penalty.waive`).

---

## 9. Events (workflow → шина)

Publish тавассути **outbox** (танҳо баъди COMMIT — то «пул сабт шуд, event гум шуд» рух надиҳад).
Каталог → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md); WS payload → [../06-api/websocket-events.md](../06-api/websocket-events.md); notif mapping → [../02-product/notification-matrix.md](../02-product/notification-matrix.md).

| Event | Вақти тавлид | Асосии consumer / notif |
|---|---|---|
| `payment.received` | Payment `CONFIRMED` | CUSTOMER/FINANCE/agent; Reports; Audit |
| `payment.receipt_issued` | Receipt сохта шуд | CUSTOMER (E,T) |
| `schedule.item_paid` | банд → `PAID` | Chessboard/deal card; Analytics |
| `plan.completed` | ҳама банд `PAID` | sales (`sale.completed`?); Notif; Audit |
| `payment.reversed` | Refund/Reversal | **critical**; CUSTOMER/FINANCE; Audit |
| `payment.due_soon` | қист то D-3 (Beat) | CUSTOMER (S,T,E) — high |
| `payment.overdue` | қист гузашт (Beat) | CUSTOMER/FINANCE/SALES_MANAGER — high |
| `penalty.accrued` | пеня ҳисоб шуд | Notif (ихтиёрӣ); Audit |
| `customer_balance.changed` | баланс тағйир | WS ба dashboard/portal; cache invalidation |

Payload: `{event, company_id, contract_id?, payment_id?, actor_id, request_id, occurred_at, data:{amount, currency,…}}` — бе PII барзиёд.

---

## 10. Validation (санҷишҳо)

Кодҳои хато → [../06-api/errors.md](../06-api/errors.md). Асосиҳо (аз [../03-domains/payments.md](../03-domains/payments.md) §11):

| Санҷиш | Хато | HTTP |
|---|---|---|
| `amount > 0`, quantized | `amount_not_positive` | 422 |
| `payment.currency === plan.currency` | `currency_mismatch` | 422 |
| `cashbox.currency === payment.currency` | `cashbox_currency_mismatch` | 422 |
| `plan.status = ACTIVE` (ғайри задаток) | `plan_not_active` | 409 |
| `Σ Allocation(net) ≤ Payment.amount` (INV-PAY-2) | `overallocated` | 422 |
| Manual: `amount ≤ item.remaining`, ҳамон plan | `overallocated` | 422 |
| `Σ ScheduleItem.amount(kind≠PENALTY) === total` (INV-PAY-1) | `plan_total_mismatch` | 409 |
| Refund: `Σ ≤ paid − already_refunded` | `refund_exceeds_paid` | 422 |
| Reverse-и Payment-и `REVERSED` | `payment_already_reversed` | 409 |
| VOID-и receipt-и `VOID` | `receipt_already_void` | 409 |
| `row_version` номутобиқ (PATCH) | `version_conflict` | 409 |
| Такрори Idempotency-Key | `duplicate_idempotency` (натиҷаи кэшшуда) | 200/409 |
| `method=BANK_TRANSFER` бе `bank_account_id` | `bank_account_required` | 422 |
| cross-tenant reach | (манъ; лог) | 403/404 |

---

## 11. Edge cases

- **Over-payment (переплата)** — фазл → `credit` (аванс); авто-allocate ба банди навбатӣ/пеня (A-PAY-5) ё интизори manual. Пул ҳеҷ гоҳ «гум» намешавад.
- **Under-payment** — банд `PARTIALLY_PAID`; `remaining` боқӣ; `OVERDUE` агар due гузарад.
- **Partial refund** — `Refund.amount < paid`; contra-allocation-и мутаносиб; Payment `CONFIRMED` мемонад (не `REVERSED`) то ки пурра refund нашавад — *(Assumption A-PAY-6; Open Q: оё partial refund Payment-ро REVERSED кунад ё status-и нав `PARTIALLY_REVERSED` лозим аст — [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md))*.
- **Round-off drift** — Σ item бояд === total; рахи охирин remainder мегирад (`last = total − Σ(prev)`) → INV-PAY-1.
- **Reversal баъди `plan.completed`** — plan `COMPLETED → ACTIVE`; банд(ҳо) дубора `remaining`; event `payment.reversed` + recompute.
- **Contract termination** — plan `CANCELLED`; item-ҳои `!PAID` `CANCELLED`; пули пардохтшуда → `credit` ё `Refund(REFUND)` мутобиқи шартнома ([../03-domains/contracts.md](../03-domains/contracts.md)). Ledger дастнорас **намемонад**.
- **Задаток → Booking cancel** — агар возвратный → `Refund(REFUND)`; вагарна ба даромад (§9 domain, [../03-domains/bookings.md](../03-domains/bookings.md)).
- **Currency-и Contract locked** — тағйири currency баъди пардохти аввал манъ (BR-CO-7 → `currency_locked`).
- **Ду кассир ҳамзамон** — `SELECT plan FOR UPDATE` дуюмро интизор мекунад; over-allocate рух намедиҳад.
- **Idempotency retry** — ҳамон key → **як** Payment (§12).
- **Receipt PDF gen fail** — Payment/ledger аллакай COMMIT-шуда; PDF қобили retry (job); receipt метаданаҳо мавҷуд; наметавонад ledger-ро роллбэк кунад (§12 idempotent regen).

---

## 12. Failure / rollback (норасоӣ ва бозгашт)

**Принсипи асосӣ:** ҳама навиштҳои молиявии як пардохт дар **як транзаксия**-и атомӣ (қадамҳои 3–11, §5).
Ҳар норасоии дохилӣ = **ROLLBACK-и пурра**; ҳеҷ receipt seq, ledger ё allocation боқӣ намемонад.

| Норасоӣ | Рафтор / rollback |
|---|---|
| Validation fail (пеш аз TX) | ягон навишт нест; `422`/`409` |
| DB error дар мобайни TX | `ROLLBACK`; receipt `seq` сарф намешавад (gapless нигоҳ дошта мешавад) |
| Lock timeout (`FOR UPDATE`) | `ROLLBACK`; `409 lock_timeout` ё retry-и муштарӣ |
| Client retry баъди timeout-и шабака | ҳамон **Idempotency-Key** → як Payment (натиҷаи кэшшуда), на дубора |
| Outbox dispatch fail (баъди COMMIT) | пул сабт шудааст; event бо retry аз outbox дубора фиристода мешавад (at-least-once) |
| PDF/notif fail (баъди COMMIT) | ledger дастнорас; PDF/notif job retry-шаванда; **ledger роллбэк намешавад** |
| Хатои **бизнесӣ** (Payment ғалат сабт шуд) | **НЕ delete/UPDATE** — **reversal** (`POST /payments/{id}/refund`, kind=`CORRECTION`) BR-060/BR-090 |

**Reversal flow (сторно):**
1. `POST /payments/{id}/refund` бо `{kind, amount, reason(ҳатмӣ), cashbox_id}` + Idempotency-Key.
2. TX: `SELECT plan FOR UPDATE`; **contra-Allocation**-ҳо (`amount < 0`) → item-ҳо `remaining` баланд.
3. `Refund` insert; `Payment.status → REVERSED` (агар пурра).
4. `kind=REFUND` → `LedgerEntry(REFUND_OUT, −amount)` (касса кам); `kind=CORRECTION` → net-и касса тағйир **намеёбад** (ислоҳи хатои сабт, пул ҳаракат накард).
5. COMMIT → event `payment.reversed` (critical) + `customer_balance.changed`.
6. Агар receipt хато буд → `POST /receipts/{id}/void` (`reason`) — рақам мемонад, receipt нав рақами навбатӣ.

---

## 13. Idempotency & concurrency (муфассал)

- **Idempotency-Key** (header) барои ҳар unsafe repeatable: `POST /payments`, `.../confirm`, `.../refund`,
  `.../allocations`, `.../void`. Сервер натиҷаро бо `(company_id, key)` кэш мекунад ва дар retry
  **ҳамон** ҷавобро бармегардонад — пешгирии дубора-пардохт ҳангоми timeout/retry. Ниг. Glossary
  «Idempotency», [../06-api/errors.md](../06-api/errors.md).
- **In-flight дубора-запрос** бо ҳамон key ҳангоми коркарди аввал → `409 idempotency_in_progress` (муштарӣ баъд retry).
- **Pessimistic lock:** `SELECT pay_payment_plan … FOR UPDATE` allocation-ро per-Contract serialize
  мекунад → over-allocation ва race байни ду кассир пешгирӣ мешавад ([../04-architecture/concurrency-and-locking.md](../06-api/concurrency.md)).
- **Receipt seq lock:** counter per `(company[, year])` бо `FOR UPDATE`/advisory-lock дар ҳамон TX →
  рақами такрорӣ ё холигӣ (gap) намешавад.
- **Optimistic lock:** `PATCH` (масалан reschedule) бо `If-Match: row_version` → номутобиқ `409 version_conflict`.
- **Outbox at-least-once:** consumer-ҳо бояд **idempotent** бошанд (event `payment_id` + dedup).

---

## 14. Reconciliation (сверка)

Мақсад: кафолати он ки **ledger = ҳақиқат** ва ҳеҷ навиштаи молиявӣ дараҳам нест. Job-и давравӣ
(Celery Beat, шабона) барои ҳар company:

| Санҷиш (invariant) | Формула | Амал ҳангоми номутобиқат |
|---|---|---|
| INV-PAY-5 (касса) | `Cashbox.balance_cache == opening + Σ LedgerEntry.signed_amount` | alert + recompute cache |
| INV-PAY-4 (item) | `ScheduleItem.allocated_amount == Σ Allocation(net) барои item` | alert + recompute |
| INV-PAY-2 (payment) | `Σ Allocation(net) ≤ Payment.amount` барои ҳар Payment | alert (CRITICAL) — over-allocation набояд бошад |
| INV-PAY-1 (plan) | `Σ ScheduleItem.amount(kind≠PENALTY) == PaymentPlan.total_amount` | alert |
| Ledger↔Payment | ҳар `CONFIRMED` Payment → 1 `PAYMENT_IN`; ҳар `REFUND` → 1 `REFUND_OUT` | alert (гумшуда/иловагӣ) |
| Receipt gapless | `seq` бе холигӣ per `(company[, year])`; ҳар non-VOID Payment receipt дорад | alert (gap/orphan) |

- Натиҷа → гузориши reconciliation ([../02-product/reports-catalog.md](../02-product/reports-catalog.md)); номутобиқати CRITICAL → alert ба OWNER/FINANCE + сабт дар audit.
- **Ислоҳ ҳамеша тавассути reversal/adjustment (append)**, на таҳрири сатрҳои мавҷуда (BR-090).
- **External сверка (bank):** мутобиқати `external_ref` бо выписка — дар MVP **дастӣ** (Assumption A-PAY-7); авто-reconciliation бо банк = future.

---

## 15. Audit (аудит)

Ҳар амали ин workflow → сатри **append-only** дар `audit_log`
(`actor, company, branch, role, action, entity_type, entity_id, old, new, reason, request_id, ip, user_agent, ts, source`) — BR-070, [../03-domains/payments.md](../03-domains/payments.md) §15.

| Амал | `action` | Эзоҳ |
|---|---|---|
| Сабти Payment | `payments.payment.record` | `new` = snapshot; `request_id` |
| Confirm | `payments.payment.confirm` | DRAFT→CONFIRMED |
| Allocation (auto/manual) | `payments.allocation.create` | рӯйхати item/amount |
| Issue receipt | `payments.receipt.issue` | `number`, `seq` |
| Refund/Reversal | `payments.payment.refund` | **`reason` ҳатмӣ**; kind |
| VOID receipt | `payments.receipt.void` | `void_reason` |
| WAIVE пеня | `payments.item.waive` | `waived_reason` |
| Cashbox change | `payments.cashbox.update` | old/new |

- **PDF access:** дархости signed URL барои receipt PDF низ log мешавад (кӣ, кай) — [../08-security/threat-model.md](../08-security/threat-model.md).
- Reversal ва refund = **critical** амалҳо; ҳатман `reason` + actor — барои SoD ва тафтиши қаллобӣ.

---

## 16. Acceptance criteria (меъёрҳои қабул)

- [ ] Пардохти нақд (T1) як Payment(`CONFIRMED`) + LedgerEntry(IN) + Receipt(gapless) + Allocation дар **як TX** месозад; норасоӣ = ROLLBACK-и пурра.
- [ ] Bank transfer (T2) `DRAFT` → `confirm` дуруст ledger/receipt/allocation месозад; `DRAFT` бе онҳо ҳазфшаванда.
- [ ] Under-payment → банд `PARTIALLY_PAID`; exact → `PAID`; over-payment → фазл `credit` (аванс); ҳеҷ пул гум намешавад.
- [ ] Waterfall аввал PENALTY, сипас кӯҳнатарин principal; manual allocation `Σ ≤ payment.amount` ва `amount ≤ item.remaining`.
- [ ] `payment.currency ≠ plan/cashbox.currency` → `currency_mismatch`/`cashbox_currency_mismatch`, ягон навишт нест.
- [ ] Ду кассири ҳамзамон ба як Contract → `FOR UPDATE` serialize; **over-allocation рух намедиҳад**.
- [ ] Ҳамон Idempotency-Key дар retry → **як** Payment (натиҷаи кэшшуда), на дубора.
- [ ] Ислоҳ **фақат** тавассути reversal/сторно (BR-060/090); PUT/PATCH/DELETE рӯи Payment/Allocation/LedgerEntry манъ (`405`).
- [ ] `REFUND` касса кам мекунад (LedgerEntry OUT); `CORRECTION` net-и кассаро тағйир намедиҳад.
- [ ] Reversal баъди `plan.completed` → plan `ACTIVE` дубора, item `remaining` бармегардад.
- [ ] Receipt хато → **VOID** (рақам мемонад), receipt нав рақами навбатӣ; **gapless** нигоҳ дошта мешавад.
- [ ] Penalty (Beat) `ScheduleItem(kind=PENALTY)` materialize мекунад; WAIVE онро аз due/overdue хориҷ.
- [ ] Reconciliation job ҳар INV-PAY-1..5-ро месанҷад; номутобиқати CRITICAL → alert + audit.
- [ ] Ҳар амал audit_log-и append-only + event тавассути **outbox баъди COMMIT** (at-least-once, consumer idempotent).
- [ ] CUSTOMER дар portal танҳо `payments.view` (own-record); PDF signed URL танҳо баъди authorization.

---

## 17. Open questions & assumptions (workflow-specific)

- **A-PAY-5** — over-payment авто ба банди навбатӣ/пеня allocate шавад ё дар `credit` монад то manual? (default: авто ба навбатӣ).
- **A-PAY-6 / Open Q** — partial refund: Payment `CONFIRMED` мемонад ё status-и нав `PARTIALLY_REVERSED` лозим? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **A-PAY-7** — bank reconciliation (сверкаи выписка) дар MVP **дастӣ**; авто-matching = future.
- **O-PAY-5** — тартиби waterfall (пеня-аввал vs principal-аввал) дар PenaltyPolicy танзимшаванда? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **O-PAY-2** — receipt counter per-company ё per-company-per-year (year rollover)?
- Ҳама assumption → [../ASSUMPTIONS.md](../ASSUMPTIONS.md); decision-ҳо → [../DECISIONS.md](../DECISIONS.md).
