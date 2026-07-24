# Payments — домени молия ва пардохт (Payment ledger, cashbox, receipts)

> Домени BuildHub Core — **дафтари молиявии тағйирнопазир (immutable ledger)** барои пардохти
> харидорон: нақшаи пардохт (PaymentPlan), график (ScheduleItem), пардохти воқеӣ (Payment),
> тақсим (Allocation), квитансия (Receipt), баргардонидан/сторно (Refund), касса ва ҳисоби бонкӣ
> (Cashbox / BankAccount), пеня (penalty) ва баланси харидор (CustomerBalance).
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English (ҳамон тавре дар код). Русӣ дар қавс
> ҷое ки фоиданок аст: (пеня), (сторно), (аванс), (приходный ордер).

**Django app:** `payments` · **Layer:** finance (болотар аз `sales`/`property`; ниг.
[../ARCHITECTURE_INDEX.md](../ARCHITECTURE_INDEX.md) §Domain Dependency). Дар индекс ин домен
таърихан `finance.md` номида шудааст — файли расмӣ **`payments.md`** аст (ниг. §19 O-PAY-6).

Ҳуҷҷатҳои алоқаманд:
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) §5 (Молия)
- Домейнҳои ҳамсоя → Contracts → [./contracts.md](./contracts.md) · Bookings → [./bookings.md](./bookings.md) · Clients → [./clients.md](./clients.md) · Customer Portal → [./customer-portal.md](./clients.md) · CRM → [./crm.md](./crm.md) · Properties → [./properties.md](./properties.md) · Companies/Settings → [./companies.md](./companies.md)
- Rollҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Concurrency → [../04-architecture/concurrency-and-locking.md](../06-api/concurrency.md)
- Threats → [../08-security/threat-model.md](../08-security/threat-model.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md) · Reports → [../02-product/reports-catalog.md](../02-product/reports-catalog.md)
- Workflow → [../07-workflows/payment-workflow.md](../07-workflows/payment-processing.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md), ADR-0005 → [../14-decisions/ADR-0005-money-decimal-ledger.md](../14-decisions/ADR-010-audit-log.md)

---

## 1. Purpose (Мақсад)

Домени **Payments** ҷавобгӯ аст барои **ҳисоби пул** дар доираи як ширкат (Company/Tenant): чӣ қадар
харидор бояд пардозад (график/plan), чӣ қадар воқеан пардохт (Payment), ин пул ба кадом қисти
график тааллуқ дорад (Allocation), кадом ҳуҷҷат ба ӯ дода шуд (Receipt) ва баланси ҷории ӯ чист
(CustomerBalance). Ин домен **дафтари ҳақиқати молиявӣ (financial system of record)** аст.

Масъулиятҳо:
1. **PaymentPlan / ScheduleItem** — сохтани нақша ва графики пардохт барои як Contract (яквақта /
   бо қисмҳо / рассрочка).
2. **Payment** — сабти воридшавии воқеии пул ҳамчун сатри **immutable, ledger-like**.
3. **Allocation** — тақсими ҳар Payment ба як ё якчанд ScheduleItem (разнесение платежа).
4. **Receipt** — тавлиди квитансия бо **рақами пайдарпай ва беназир** (per-company numbering).
5. **Refund / Reversal (сторно)** — ислоҳ/баргардонидани пул **на** тавассути таҳрир, балки бо
   сатри баръакс (contra-entry).
6. **Cashbox / BankAccount** — контейнери пул (касса/ҳисоб) бо **баланси ҳисобшаванда** (derived).
7. **Penalty (пеня)** — ҳисоби ҷаримаи таъхир барои қистҳои гузашта.
8. **CustomerBalance** — read-model: қарз, пардохтшуда, аванс (credit), маблағи гузашта (overdue).

**Ин домен ҷавобгар нест барои:**
- Нарх/тахфифи Unit ва матни ҳуқуқии Contract → [./contracts.md](./contracts.md), [./properties.md](./properties.md).
- Booking hold ва expiry → [./bookings.md](./bookings.md) (вале Booking prepayment/задаток дар ин ҷо ҳамчун Payment сабт мешавад — §5.9).
- Пардохти **худи ширкат ба BuildHub** (subscription/тариф) → [./subscriptions.md](./subscriptions.md). Ин **cross-tenant** ва ҷудост.
- Муҳосибаи пурраи дукарата (double-entry accounting), андоз, музди меҳнат → **NOT IN MVP** (ниг. §2, §19).
- Payment gateway/эквайринги худӣ, интегратсияи банк/ипотека → **future** ([../13-future/](../13-future/)).

---

## 2. Scope (Доира)

**In scope (MVP, Phase 1):**
- CRUD-и **PaymentPlan** (1:1 бо Contract) ва генератсияи **ScheduleItem**-ҳо аз параметрҳо
  (down payment, шумораи қистҳо, давра).
- Сабти **Payment** (`CASH` / `BANK_TRANSFER` / `CARD`) бо Idempotency-Key ва optimistic/pessimistic lock.
- **Allocation** — авто (waterfall) ва дастӣ (manual).
- Пардохти **қисман (partial) / зиёд (over) / кам (under)** ва баланси credit (аванс).
- **Receipt** бо numbering аз `CompanySettings.receipt_number_format` (BR-CO-9).
- **Refund / Reversal (сторно)** ҳамчун contra-entry; ду навъ: `CORRECTION` ва `REFUND`.
- **Cashbox** (`CASH`/`BANK`) ва **BankAccount**; баланси касса = ҳосили ledger.
- **Penalty (пеня)** — ҳисоби соддаи таъхир (Celery Beat) бо waive.
- **CustomerBalance** read-model + relation-view дар Customer Portal (read-only).
- Гузоришҳои базавӣ: дебитор (задолженность), дафтари касса, receipt journal → [../02-product/reports-catalog.md](../02-product/reports-catalog.md).

**Out of scope (ин домен / MVP):**
- **Double-entry / полная бухгалтерия, оборотно-сальдовая ведомость** — Ledger дар MVP содда (single-entry cash ledger); ниг. Glossary «Ledger `[MVP базавӣ / Later пурра]`».
- **Multi-currency як Contract** ва **FX conversion** — як Contract → як currency (ниг. BR-PAY-02).
- **Онлайн-эквайринг, банк-интеграция, ипотека, автосписание** — future.
- **Тақсими даромад/эскроу байни тарафҳо (escrow, ДДУ 214-ФЗ-монанд)** — future.
- **Раванди тасдиқи бисёрзинагии refund** (approval chain) — дар MVP як зина (ниг. §8, A-PAY-4).

---

## 3. Actors (Иштирокчиён)

Роллҳои дақиқ ва scope → [../02-product/user-roles.md](../02-product/user-roles.md).

| Actor | Тавсиф | Муносибат бо домен |
|---|---|---|
| **FINANCE / Accountant** (бухгалтер/кассир) | масъули пул | `record` payment, `allocate`, `refund`, `receipt.issue/void`, `cashbox.manage`, `penalty.waive` |
| **SALES_AGENT** (агенти фурӯш) | соҳиби deal | `view` (own deal), баъзан `record` пардохти deal-и худ (Assumption A-PAY-3) |
| **SALES_MANAGER / SALES_HEAD** | роҳбари фурӯш | `view` дар доираи branch; ҳисоботи дебитор |
| **OWNER / Company Admin** | админи ширкат | ҳама амал дар company; танзими Cashbox/numbering/penalty policy |
| **CUSTOMER** (харидор) | Client-и дорои portal | **read-only**: график, пардохтҳо, receipt (PDF), баланси худ (scope=`own-record`) |
| **System / Celery Beat** | job-ҳои давравӣ | overdue detection, penalty accrual, `due_soon` reminder, balance recompute |
| **Super-admin** (платформа) | оператори платформа | **бе** дастрасии контенти молиявии tenant бидуни сабаб (ниг. [../08-security/threat-model.md](../08-security/threat-model.md)) |

> **Ҷудосозии ваколат (SoD):** тавсия дода мешавад, ки `record` (сабти пардохт) ва `refund`/`void`
> ба нақшҳои гуногун ё бо approval ҷудо шаванд, то як нафар худаш пул сабт накунад ва худаш
> сторно накунад (mitigation-и қаллобӣ, §14).

---

## 4. Definitions (Таърифҳо)

Манбаи ягона → [../GLOSSARY.md](../GLOSSARY.md) §5. Ин ҷо контексти домен ва фарқҳои қатъӣ.

- **PaymentPlan (нақшаи пардохт)** — «сарлавҳа»-и графики як Contract: маблағи умумӣ, currency, навъи
  нақша, down payment. **Ният** (plan), на факт.
- **ScheduleItem (= PaymentScheduleItem, банди график)** — як сатри график: маблағи мушаххас бо
  `due_date` (масалан «15-уми ҳар моҳ — 5 000 TJS»).
- **Payment (пардохт)** — **воридшавии воқеии пул**. Сатри **immutable**; баъди confirm тағйир
  намеёбад.
- **Allocation (тақсим / разнесение)** — «ин Payment ба кадом ScheduleItem ва чӣ қадар». Як Payment
  метавонад чанд item-ро пӯшонад ва як item метавонад аз чанд Payment пур шавад (M:N бо amount).
- **Receipt (квитансия / приходный ордер)** — ҳуҷҷати тасдиқи қабули пул бо рақами пайдарпай.
- **Refund / Reversal (сторно / возврат)** — сатри баръакс. **`CORRECTION`** = ислоҳи хатои сабт
  (пул воқеан ҳаракат накард); **`REFUND`** = баргардонидани воқеии пул ба харидор (хуруҷи касса).
- **Cashbox (касса)** — контейнери пул: `CASH` (нақд) ё `BANK`. Баланс = **ҳосили ledger**, на майдони дастӣ.
- **BankAccount (ҳисоби бонкӣ / расчётный счёт)** — реквизити ҳисоби бонкии ширкат; ба як Cashbox-и `BANK` баста мешавад.
- **PaymentMethod (усули пардохт)** — `CASH | BANK_TRANSFER | CARD` (`ONLINE` = future). Дар MVP **enum**, на entity (ниг. D-PAY-6).
- **Penalty (пеня)** — ҷаримаи таъхир, ки барои қисти гузашта ҳисоб мешавад.
- **CustomerBalance (баланси харидор)** — read-model: `due`, `paid`, `credit` (аванс/переплата), `overdue`.
- **Ledger entry (сабти дафтар)** — ҳаракати пулии тағйирнопазир (Payment-in ё Refund-out), ки баланси Cashbox-ро ташкил медиҳад.

> **Фарқи КАЛИДӢ (ҳатмӣ):** PaymentPlan/ScheduleItem = **бояд** (ният); Payment/Allocation = **шуд**
> (факт). `paid`-и як ScheduleItem **ҳеҷ гоҳ дастӣ гузошта намешавад** — фақат аз Allocation-ҳо
> ҳисоб мешавад (INV-PAY-4).

---

## 5. Data model (Модели маълумот)

> Store: PostgreSQL, shared DB + shared schema. Ҳар сатр `company_id` (tenant scope). ID = UUID.
> **Money = `Decimal`, currency-aware (default `TJS` сомонӣ, `USD` дастгирӣ), ҳеҷ гоҳ `float`**
> (ADR-0005). Optimistic lock = `row_version`. Каталоги пурра → [../05-data/entity-catalog.md](../05-data/entity-catalog.md).

### 5.0 Хулосаи алоқаҳо (ER — қисқа)

```
Contract (sales) ──1:1── PaymentPlan ──1:N── ScheduleItem
                                              │  (N:M бо amount)
                                              └──< Allocation >──┐
                                                                 │
Client (buyer) ──< Payment ─── (Receipt 1:1) ──────────────────┘
      │              │  (in)
      │              └──< Refund (contra: CORRECTION | REFUND, out)
      │
      └── CustomerBalance (derived read-model per Contract / per Client)

Cashbox ──1:0..1── BankAccount        Cashbox ──1:N── LedgerEntry (Payment-in / Refund-out)
PaymentPlan ──1:N── PenaltyAccrual ──(materialize)──> ScheduleItem(kind=PENALTY)
```

### 5.1 `PaymentPlan` (jadval: `pay_payment_plan`)

Сарлавҳаи график. **1:1 бо Contract**; аз ҷониби домени `sales` ҳангоми фаъолшавии Contract
тавассути service layer сохта мешавад (§7.3), на direct ORM reach-in.

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope; index; **ҳамеша** дар filter |
| `branch_id` | FK→Branch | ҳа | scope (аз Contract) |
| `contract_id` | FK→Contract | не | **unique** (1:1); ниг. [./contracts.md](./contracts.md) |
| `client_id` | FK→Client | не | buyer party (denormalized барои query/баланс) |
| `plan_type` | enum `PlanType` | не | `FULL` \| `INSTALLMENT` \| `CUSTOM` |
| `total_amount` | Decimal(18,2) | не | = `Contract.total_amount` (snapshot); `> 0` |
| `currency` | char(3) | не | = `Contract.currency`; `TJS`\|`USD`; immutable (BR-PAY-02) |
| `down_payment_amount` | Decimal(18,2) | ҳа | пешпардохт (первоначальный взнос); `≥ 0`, `≤ total` |
| `installments_count` | int | ҳа | шумораи қистҳо (агар `INSTALLMENT`) |
| `period` | enum `SchedulePeriod` | ҳа | `MONTHLY` \| `QUARTERLY` \| `CUSTOM` |
| `start_date` | date | ҳа | санаи қисти аввал |
| `penalty_policy_id` | FK→PenaltyPolicy | ҳа | сиёсати пеня (агар null → бе пеня) |
| `status` | enum `PlanStatus` | не | ниг. §6.1; default `DRAFT` |
| `scheduled_total` | Decimal(18,2) | не | Σ`ScheduleItem.amount` (kind≠PENALTY) — **бояд === `total_amount`** (INV-PAY-1) |
| `row_version` | int | не | optimistic lock |
| `created_at` / `updated_at` | timestamptz | не | |
| `created_by` / `updated_by` | FK→User | ҳа | null барои system/import |

> **D-PAY-1 — PaymentPlan ба payments тааллуқ дорад, вале Contract онро триггер мекунад.**
> Rationale: график ҳисоби пул аст (домени payments), вале мавҷудияти он ба ҳаёти Contract вобаста.
> Trade-off: dependency `payments → sales` (иҷозат — қабати болотар ба поёнтар). Risk: desync агар
> Contract тағйир ёбад → mitigation: `total_amount` snapshot + event `contract.updated` re-validate.
> Alternative (рад): PaymentPlan дар домени contracts — ledger-ро парешон мекунад.

### 5.2 `ScheduleItem` (PaymentScheduleItem) (jadval: `pay_schedule_item`)

Як сатри график.

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID | не | |
| `company_id` | FK | не | tenant scope |
| `plan_id` | FK→PaymentPlan | не | index |
| `seq` | int | не | тартиб дар график (1..N); unique per plan |
| `kind` | enum `ItemKind` | не | `DOWN_PAYMENT` \| `INSTALLMENT` \| `FINAL` \| `PENALTY` |
| `due_date` | date | не | мӯҳлат |
| `amount` | Decimal(18,2) | не | маблағи ният; `> 0` |
| `allocated_amount` | Decimal(18,2) | не | **derived** аз Allocation (net, §5.4); default `0` |
| `status` | enum `ItemStatus` | не | ниг. §6.2; **ҳисобшаванда** аз `allocated_amount`/`due_date` |
| `paid_at` | timestamptz | ҳа | вақти ба `PAID` расидан (охирин allocation) |
| `waived_reason` | varchar | ҳа | агар `WAIVED` (масалан пеняро бахшиданд) |
| `source_penalty_id` | FK→PenaltyAccrual | ҳа | агар `kind=PENALTY` |
| `row_version` | int | не | |
| `created_at` / `updated_at` | timestamptz | не | |

- `remaining = amount − allocated_amount` (≥ 0). `allocated_amount` ва `status` **ҳеҷ гоҳ дастӣ**
  навишта намешаванд — фақат аз Allocation-recompute (INV-PAY-4).
- Index: `(company_id, plan_id, seq)`, `(company_id, status, due_date)` барои overdue-scan.

### 5.3 `Payment` (jadval: `pay_payment`)

Воридшавии воқеии пул. **Immutable** — баъди `CONFIRMED` field-ҳои молиявӣ тағйир намеёбанд;
ягона мутатсия = `status → REVERSED` ҳамроҳи Refund-и муқобил.

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID | не | |
| `company_id` | FK | не | tenant scope; index |
| `branch_id` | FK→Branch | ҳа | scope |
| `client_id` | FK→Client | не | пардохткунанда (buyer) |
| `contract_id` | FK→Contract | ҳа | одатан пур; null агар пардохти пеш-аз-contract |
| `booking_id` | FK→Booking | ҳа | агар задаток/prepayment барои Booking (§5.9) |
| `plan_id` | FK→PaymentPlan | ҳа | denormalized барои allocation |
| `direction` | enum | не | `IN` (ҳамеша барои Payment; хуруҷ = Refund) |
| `amount` | Decimal(18,2) | не | `> 0`; quantize ба minor unit (§5.10) |
| `currency` | char(3) | не | **бояд === `plan.currency`** (BR-PAY-02) |
| `method` | enum `PaymentMethod` | не | `CASH`\|`BANK_TRANSFER`\|`CARD` |
| `cashbox_id` | FK→Cashbox | не | касса/ҳисоби воридот; currency === `payment.currency` |
| `bank_account_id` | FK→BankAccount | ҳа | агар `method=BANK_TRANSFER` |
| `external_ref` | varchar | ҳа | № фиш/ордер/транзаксияи бонк (реквизити берунӣ) |
| `paid_at` | timestamptz | не | санаи воқеии воридот (метавонад ≠ `created_at`) |
| `status` | enum `PaymentStatus` | не | ниг. §6.3; default `DRAFT`/`CONFIRMED` |
| `receipt_id` | FK→Receipt | ҳа | 1:1 (баъди confirm) |
| `reversed_by_refund_id` | FK→Refund | ҳа | агар сторно/refund шуд |
| `idempotency_key` | varchar(80) | ҳа | unique per `(company_id, key)` (§9) |
| `note` | text | ҳа | эзоҳ |
| `row_version` | int | не | |
| `created_at` | timestamptz | не | **immutable** — UPDATE/DELETE-и field-и молиявӣ манъ (INV-PAY-3) |
| `created_by` | FK→User | ҳа | кӣ сабт кард (кассир) |

### 5.4 `Allocation` (jadval: `pay_allocation`)

Пайванди Payment → ScheduleItem бо маблағ. Манбаи ягонаи ҳисоби `paid`/`status`-и item.
**Immutable** — ислоҳ = contra-allocation (сатри `amount < 0` бо `reversal_of`), на UPDATE.

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID | не | |
| `company_id` | FK | не | tenant scope |
| `payment_id` | FK→Payment | не | манбаи пул |
| `schedule_item_id` | FK→ScheduleItem | не | ҳадаф |
| `amount` | Decimal(18,2) | не | `> 0` барои allocation, `< 0` барои contra (reversal) |
| `is_reversal` | bool | не | default `false` |
| `reversal_of_id` | FK→Allocation | ҳа | агар contra — кадом allocation-ро бекор мекунад |
| `created_at` | timestamptz | не | immutable |
| `created_by` | FK→User | ҳа | (null агар авто-waterfall) |

- Invariant: `Σ Allocation.amount` барои як Payment (аз ҷумла contra) **≤ `Payment.amount`** (INV-PAY-2).
- `ScheduleItem.allocated_amount = Σ Allocation.amount` (net; contra манфӣ) барои он item (INV-PAY-4).

### 5.5 `Receipt` (квитансия) (jadval: `pay_receipt`)

Ҳуҷҷати расмии қабули пул. Рақами пайдарпай, беназир, **gapless** дар доираи company (BR-CO-9).

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID | не | |
| `company_id` | FK | не | tenant scope |
| `payment_id` | FK→Payment | не | 1:1 |
| `number` | varchar(40) | не | аз `CompanySettings.receipt_number_format` (§5.6); **unique per company** |
| `seq` | bigint | не | ададии пайдарпай (барои gapless); unique per company (per year, ниг. O-PAY-2) |
| `issued_at` | timestamptz | не | вақти тавлид |
| `amount` | Decimal(18,2) | не | snapshot аз Payment |
| `currency` | char(3) | не | snapshot |
| `payer_name` | varchar | не | snapshot-и номи Client (то тағйири баъдӣ receipt-ро нашиканад) |
| `method` | enum | не | snapshot |
| `status` | enum `ReceiptStatus` | не | `ISSUED` \| `VOID` |
| `void_reason` | varchar | ҳа | агар `VOID` |
| `voided_at` | timestamptz | ҳа | |
| `pdf_file_id` | FK→FileObject | ҳа | PDF дар private bucket (Open Q O-PAY-1) |
| `created_at` | timestamptz | не | immutable |

> **Receipt VOID ≠ delete.** Барои нигоҳ доштани gapless numbering, receipt-и хато **VOID**
> мешавад (рақам мемонад), receipt-и нав рақами навбатӣ мегирад (§12).

### 5.6 Receipt numbering (рақамгузорӣ)

Формат аз `CompanySettings.receipt_number_format`, масалан `R-{YYYY}-{SEQ:00000}` → `R-2026-00042`.
Плейсхолдерҳо: `{YYYY}`/`{YY}`, `{MM}`, `{SEQ:0N}` (padding), ихтиёран `{BRANCH}`.

- **Атомият:** `seq` аз як counter-и per-company (ё per-company-per-year) бо `SELECT … FOR UPDATE`
  (ё Postgres advisory lock / dedicated sequence) **дар дохили ҳамон транзаксияи confirm** гирифта
  мешавад. Ду confirm-и ҳамзамон рақами такрорӣ намегиранд.
- **Gapless:** рақам фақат ҳангоми `payment CONFIRMED` дода мешавад; агар транзаксия rollback шавад,
  рақам сарф намешавад. Барои receipt-и хато — VOID, на delete (то холигӣ/gap набошад).

> **D-PAY-2 — numbering дар confirm, gapless бо VOID.** Rationale: талаботи ҳисоботӣ/ҳуқуқӣ ба
> пайдарпайии бе холигӣ (BR-CO-9). Trade-off: counter = нуқтаи serialization → каме contention.
> Risk: ду ноҳияи вақт (year rollover) → mitigation: counter per `(company, year)` (O-PAY-2).
> Alternative (рад): UUID/timestamp ҳамчун рақам — барои ҳуҷҷати расмӣ қобили қабул нест.

### 5.7 `Refund` / Reversal (jadval: `pay_refund`)

Сатри баръакс (contra). **Payment-ро нест намекунад** — сатри нав месозад ва `Payment.status→REVERSED`.

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID | не | |
| `company_id` | FK | не | tenant scope |
| `original_payment_id` | FK→Payment | не | пардохти асл |
| `kind` | enum `RefundKind` | не | `CORRECTION` (сторнои хатои сабт) \| `REFUND` (баргардонидани воқеӣ) |
| `amount` | Decimal(18,2) | не | `> 0`, `≤` қисми ҳанӯз-баргарданашуда (partial refund иҷозат) |
| `currency` | char(3) | не | === original |
| `reason` | text | не | **ҳатмӣ** (audit) |
| `cashbox_id` | FK→Cashbox | ҳа | **required** агар `REFUND` (хуруҷи касса); барои `CORRECTION` = ҳамон касса |
| `method` | enum `PaymentMethod` | ҳа | усули баргардонидан (агар `REFUND`) |
| `refunded_at` | timestamptz | не | |
| `approved_by` | FK→User | ҳа | тасдиқкунанда (SoD, §8) |
| `document_number` | varchar | ҳа | № расходного ордера (Open Q O-PAY-3) |
| `created_at` | timestamptz | не | immutable |
| `created_by` | FK→User | ҳа | |

- Ҳангоми Refund: (1) contra-Allocation-ҳо барои қисми баргарданда сохта мешавад (item-ҳо
  `remaining`-ро баланд мекунанд); (2) `LedgerEntry(OUT)` барои `REFUND` (баланси касса кам мешавад)
  — барои `CORRECTION` **ledger OUT ба маблағи баробар net-и касса набояд тағйир диҳад** (ниг. §5.8).

### 5.8 `Cashbox` (касса) ва `LedgerEntry`

**`Cashbox`** (jadval: `pay_cashbox`):

| Field | Type | Тавсиф |
|---|---|---|
| `id` / `company_id` | UUID / FK | tenant scope |
| `branch_id` | FK→Branch, null | касса метавонад ба branch баста бошад |
| `name` | varchar | «Касса-1», «Расчётный счёт TJS» |
| `type` | enum `CashboxType` | `CASH` \| `BANK` |
| `currency` | char(3) | `TJS`\|`USD`; **як касса = як currency** |
| `bank_account_id` | FK→BankAccount, null | required агар `type=BANK` |
| `is_active` | bool | архившуда → false (нав POST қабул намекунад) |
| `opening_balance` | Decimal(18,2) | тавозуни ибтидоӣ (ҳангоми сохтан) |
| `row_version` | int | |

- **Balance = `opening_balance` + Σ`LedgerEntry.signed_amount`** — **ҳисобшаванда, на майдони дастӣ**
  (INV-PAY-5). Barои performance snapshot/cache нигоҳ дошта мешавад (§16), вале ҳақиқат = ledger.

**`LedgerEntry`** (jadval: `pay_ledger_entry`, append-only):

| Field | Type | Тавсиф |
|---|---|---|
| `id` / `company_id` | UUID / FK | |
| `cashbox_id` | FK→Cashbox | |
| `entry_type` | enum | `PAYMENT_IN` \| `REFUND_OUT` \| `ADJUSTMENT` \| `OPENING` |
| `signed_amount` | Decimal(18,2) | `+` барои IN, `−` барои OUT |
| `currency` | char(3) | === cashbox.currency |
| `payment_id` / `refund_id` | FK, null | манбаи ҳаракат |
| `occurred_at` | timestamptz | |
| `created_at` | timestamptz | **immutable** — UPDATE/DELETE манъ (INV-PAY-3) |

> **D-PAY-3 — Ledger содда (single-entry cash ledger), на double-entry.** Rationale: MVP танҳо
> «пул ба кадом касса даромад/баромад» + баланси касса + дебитори харидорро талаб мекунад; дафтари
> дукарата барзиёд аст. Trade-off: гузориши муҳосибии пурра (баланс/П&У) нест. Risk: интизории
> «бухгалтерияи пурра» → mitigation: ҳуҷҷат равшан «MVP базавӣ», double-entry = future (O-PAY-4,
> Glossary Ledger). Alternative (рад): double-entry аз аввал — вазн ва мураккабии зиёд барои Core.

### 5.9 Booking prepayment (задаток) — пайванд

Booking метавонад пеш аз Contract пешпардохти хурд (задаток) дошта бошад. Он ҳамчун **Payment**-и
`booking_id`-дор ва `contract_id=null` сабт мешавад. Ҳангоми табдили Booking→Contract:
- Payment-и мавҷуда ба Plan-и нав **re-point/allocate** мешавад (`plan_id` гузошта, allocation ба
  down payment item) — тавассути service, бе тағйири маблағ (immutable).
- Агар Booking бекор шавад ва задаток **баргарданда** бошад → `Refund(kind=REFUND)`; агар
  **несӯзон/невозвратный** бошад → задаток ба даромад мемонад (қоида дар [./bookings.md](./bookings.md)).

### 5.10 `CustomerBalance` (read-model) ва `PenaltyPolicy`/`PenaltyAccrual`

**`CustomerBalance`** — **ҳисобшаванда** (derived), одатан ба сатҳи Contract, ҷамъбаст ба Client.
Дар MVP на ҷадвали master, балки view/aggregation + cache (§16):

```
due       = Σ ScheduleItem.amount        (status ∈ active, аз ҷумла PENALTY)
paid      = Σ ScheduleItem.allocated_amount
overdue   = Σ (amount − allocated_amount) WHERE due_date < today AND status=OVERDUE
credit    = Σ Payment.amount(CONFIRMED) − Σ Refund.amount − Σ Allocation.amount(net)   # аванс/переплата
outstanding = due − paid                  # қарзи боқимонда
next_due  = min(due_date) WHERE remaining > 0
```

- `credit` (аванс) = пуле, ки гирифта шуд, вале ба ягон item тақсим нашуд (overpayment ё пешпардохт).

**`PenaltyPolicy`** (jadval: `pay_penalty_policy`, per-company; ихтиёран per-plan override):

| Field | Type | Тавсиф |
|---|---|---|
| `id`/`company_id` | | |
| `mode` | enum | `DAILY_PERCENT` \| `FIXED_PER_DAY` \| `NONE` |
| `rate` | Decimal(9,4) | масалан `0.1` = 0.1%/рӯз аз қисми гузашта |
| `grace_days` | int | рӯзҳои имтиёзӣ пеш аз пеня |
| `cap_percent` | Decimal(6,2), null | ҳадди максималии пеня (% аз principal-и гузашта) |
| `base` | enum | `OVERDUE_PRINCIPAL` (пеша аз қисми гузашта) |

**`PenaltyAccrual`** (append-only) — ҳар ҳисоби рӯзонаи пеня; баъд **materialize** ба
`ScheduleItem(kind=PENALTY)` барои то ки дар ҳамон механизми allocation пардохт шавад.

### 5.11 Enums (ҷамъбаст)

```
PlanType        = FULL | INSTALLMENT | CUSTOM
SchedulePeriod  = MONTHLY | QUARTERLY | CUSTOM
PlanStatus      = DRAFT | ACTIVE | COMPLETED | CANCELLED
ItemKind        = DOWN_PAYMENT | INSTALLMENT | FINAL | PENALTY
ItemStatus      = SCHEDULED | PARTIALLY_PAID | PAID | OVERDUE | WAIVED | CANCELLED
PaymentMethod   = CASH | BANK_TRANSFER | CARD          # ONLINE = future
PaymentStatus   = DRAFT | CONFIRMED | REVERSED         # (FAILED = future/online)
RefundKind      = CORRECTION | REFUND
ReceiptStatus   = ISSUED | VOID
CashboxType     = CASH | BANK
LedgerEntryType = PAYMENT_IN | REFUND_OUT | ADJUSTMENT | OPENING
```

Каталоги ягонаи status → [../05-data/status-transitions.md](../05-data/status-transitions.md).

---

## 6. Workflow & state machines (Ҳолатҳо)

### 6.1 `PaymentPlan.status`

| Аз \ Ба | ACTIVE | COMPLETED | CANCELLED |
|---|:---:|:---:|:---:|
| **DRAFT** | ✅ activate (Contract signed) | ⛔ | ✅ (Contract cancelled пеш аз фаъол) |
| **ACTIVE** | — | ✅ (ҳама item `PAID`) | ✅ (Contract terminated → §12) |
| **COMPLETED** | ⛔ | — (terminal, вале reversal метавонад бозгардонад — §12) | ⛔ |
| **CANCELLED** | ⛔ | ⛔ | — (terminal) |

- `DRAFT → ACTIVE`: ҳангоми `contract.signed` (event). Пеш аз ин пардохт қабул намешавад
  (ба ғайри booking prepayment).
- `ACTIVE → COMPLETED`: авто вақте ки ҳама `ScheduleItem` (non-WAIVED) `PAID` шаванд → event
  `plan.completed` → метавонад `sale.completed`-ро дар sales триггер кунад (§10).

### 6.2 `ScheduleItem.status` (ҳисобшаванда)

Ҳолат аз `allocated_amount`, `amount`, `due_date` **ҳисоб** мешавад (на дастӣ):

| Status | Шарт |
|---|---|
| `SCHEDULED` | `allocated_amount = 0` ва `due_date ≥ today` |
| `PARTIALLY_PAID` | `0 < allocated_amount < amount` |
| `PAID` | `allocated_amount ≥ amount` |
| `OVERDUE` | `allocated_amount < amount` ва `due_date < today` (Celery Beat мегузаронад) |
| `WAIVED` | дастӣ бахшида шуд (`penalty.waive`/`payments.plan.manage`) — аз `due`/`overdue` хориҷ |
| `CANCELLED` | plan cancel ё item дар аз-нав-ҷадвалбандӣ хориҷ шуд |

> Гузариши `PAID → PARTIALLY_PAID/OVERDUE` **фақат** тавассути reversal (contra-allocation) рух
> медиҳад — на таҳрири дастӣ.

### 6.3 `Payment.status`

```
DRAFT ──confirm──> CONFIRMED ──reverse (Refund)──> REVERSED (terminal)
  │                                                     ▲
  └──discard (агар DRAFT, ҳанӯз ledger нест)            │
                                                (contra ledger + status flip)
```

- `DRAFT` = сабти нопурра/интизори тасдиқ (масалан bank transfer, ки ҳанӯз тасдиқ нашуд). Дар `DRAFT`
  **ledger entry нест**, **receipt нест**, **allocation нест**. Метавонад бе сторно ҳазф/бекор шавад.
- `CONFIRMED` = пул расмӣ қабул шуд → LedgerEntry(IN) + Receipt + Allocation(-ҳо) дар як транзаксия.
- `REVERSED` = сторно/refund шуд (пурра). **Ягона мутатсияи баъд аз CONFIRMED.**

> Дар MVP пардохти дастӣ одатан рост ба `CONFIRMED` меравад (кассир пулро гирифт). `DRAFT` барои
> ҳолатҳои bank transfer-и интизори выписка (Assumption A-PAY-2).

Диаграмма ва матритсаи пурраи гузариш → [../05-data/status-transitions.md](../05-data/status-transitions.md).

---

## 7. Ҷараёнҳои асосӣ (Core flows)

### 7.1 Сабти пардохт (record payment) — happy path

```
POST /payments  (Idempotency-Key)
  ├─ validate: plan ACTIVE, currency===plan, cashbox.currency===currency, amount>0
  ├─ BEGIN TX
  │   ├─ SELECT plan ... FOR UPDATE            # serialize allocation барои ин contract
  │   ├─ Payment(status=CONFIRMED, amount, method, cashbox, paid_at)
  │   ├─ allocate(payment, plan)               # waterfall ё manual (§7.2)
  │   ├─ LedgerEntry(PAYMENT_IN, +amount, cashbox)
  │   ├─ Receipt(number=next_seq(company))     # gapless (§5.6)
  │   └─ recompute ScheduleItem.status, plan COMPLETED?
  ├─ COMMIT
  └─ emit events: payment.received, payment.receipt_issued, [schedule.item_paid], [plan.completed]
```

### 7.2 Allocation (тақсим) — авто waterfall ва partial/over/under

**Авто (default) — waterfall «кӯҳнатарин аввал»:**

```
def allocate(payment, plan):
    remaining = payment.amount
    # тартиб: пеня аввал (агар policy), сипас аз рӯи due_date/seq
    items = open_items(plan, order_by=(kind==PENALTY desc, due_date asc, seq asc))
    for item in items:
        if remaining <= 0: break
        take = min(remaining, item.amount - item.allocated_amount)
        if take > 0:
            Allocation(payment, item, amount=quantize(take))
            remaining -= take
    if remaining > 0:
        credit_balance += remaining     # OVERPAYMENT → аванс (§5.10)
```

| Ҳолат | Рафтор |
|---|---|
| **Under-payment (қисман)** | `amount < remaining`-и item → item `PARTIALLY_PAID`; боқӣ дар item мемонад. |
| **Exact** | item `PAID`. |
| **Over-payment (зиёд)** | item-ҳо пур мешаванд (waterfall); фазли ниҳоӣ → `credit` (аванс). Ҳангоми item-и нав/пеня авто аз аванс бастан мумкин (Assumption A-PAY-5). |
| **Payment бе ҳадаф (advance)** | ҳамаро ба `credit` мегузорад; баъдан манзил/allocate дастӣ. |

**Дастӣ (manual):** кассир метавонад тақсимро мушаххас кунад (масалан «ин пул ба қисти март»). API
`allocation` бо рӯйхати `{schedule_item_id, amount}`; Σ === payment.amount ё боқӣ → credit.

> **D-PAY-4 — waterfall «пеня → кӯҳнатарин principal» ҳамчун default, override дастӣ.** Rationale:
> одатан пул аввал қарзи гузашта ва пеняро мепӯшонад; шаффоф ва пешбинишаванда. Trade-off: баъзе
> ширкатҳо «principal аввал, пеня баъд»-ро мехоҳанд. Risk: ихтилофи интизорӣ → mitigation:
> тартиб дар PenaltyPolicy танзимшаванда (O-PAY-5); manual allocation ҳамеша дастрас. Alternative
> (рад): танҳо manual — барои корбар вазнин ва хатои инсонӣ зиёд.

### 7.3 Сохтани PaymentPlan аз Contract

1. Дар [./contracts.md](./contracts.md) Contract ба `SIGNED`/`ACTIVE` мерасад.
2. Event `contract.signed` → service `PaymentPlanService.create_from_contract(contract, params)`.
3. График генератсия: `DOWN_PAYMENT` (агар бошад) + `INSTALLMENT × N` + эҳтимол `FINAL`; Σ === `total_amount`
   (рахи ниҳоӣ remainder-ро мегирад — §5.10 rounding).
4. `plan.status = ACTIVE`; event `plan.created`.

### 7.4 Overdue ва penalty (Celery Beat, рӯзона)

```
daily job:
  ├─ mark items OVERDUE where due_date < today and remaining > 0
  ├─ for plan with penalty_policy and overdue principal:
  │     accrue = compute_penalty(overdue_principal, policy, days_overdue)   # §5.10
  │     PenaltyAccrual(+accrue) → materialize ScheduleItem(kind=PENALTY, due_date=today)
  ├─ emit payment.overdue (item гузашт), payment.due_soon (D-3 то due_date)
  └─ recompute CustomerBalance cache
```

---

## 8. Permissions (Иҷозатҳо)

Формат `domain.action`, RBAC + scope. Матрисаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

| Permission code | Амал | Scope-и маъмул |
|---|---|---|
| `payments.view` | дидани график/пардохт/баланс | own / branch / company |
| `payments.plan.manage` | сохтан/таҳрири PaymentPlan, reschedule | branch / company |
| `payments.record` | сабти Payment (record inflow) | branch (кассир/агент) |
| `payments.allocate` | тақсими дастӣ (manual allocation) | branch |
| `payments.refund` | Refund/Reversal (сторно) | company (SoD) |
| `payments.receipt.issue` | тавлиди receipt | branch |
| `payments.receipt.void` | VOID-и receipt | company |
| `payments.penalty.waive` | бахшидани пеня (WAIVE item) | company |
| `payments.cashbox.manage` | сохтан/таҳрири Cashbox/BankAccount | company (OWNER/Admin) |
| `payments.export` | export-и гузориш/journal | company (бо audit) |

- **SoD (муҳим):** `payments.record` ≠ `payments.refund`/`receipt.void`. Тавсия: refund/void
  approval-и алоҳида (Assumption A-PAY-4). Ин қаллобии кассирро коҳиш медиҳад (§14, §18).
- **Customer** дар portal фақат `payments.view` дар scope `own-record` (график/receipt/баланси худ).

---

## 9. API considerations

REST, versioned `/api/v1/`. Unified error envelope, cursor/page pagination, **Idempotency-Key**
барои unsafe repeatable, **optimistic lock** (`If-Match: row_version`). Каталог → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md); хатогиҳо → [../06-api/errors.md](../06-api/errors.md).

| Method + Path | Амал | Эзоҳ |
|---|---|---|
| `GET /api/v1/contracts/{id}/payment-plan` | график + item-ҳо + баланс | includes CustomerBalance |
| `POST /api/v1/contracts/{id}/payment-plan` | сохтани plan | одатан аз event; API барои CUSTOM |
| `PATCH /api/v1/payment-plans/{id}` | reschedule/таҳрир | `If-Match`; фақат item-и `!PAID` |
| `GET /api/v1/payments` | рӯйхати пардохт | filter: `client`, `contract`, `method`, `status`, `cashbox`, `date_from/to` |
| `POST /api/v1/payments` | сабти пардохт | **Idempotency-Key ҳатмӣ**; body §9.1 |
| `GET /api/v1/payments/{id}` | карточка + allocations + receipt | |
| `POST /api/v1/payments/{id}/confirm` | DRAFT → CONFIRMED | ledger+receipt+allocate |
| `POST /api/v1/payments/{id}/refund` | Refund/Reversal | **Idempotency-Key**; body `{kind, amount, reason, cashbox_id}` |
| `POST /api/v1/payments/{id}/allocations` | allocation-и дастӣ | body: `[{schedule_item_id, amount}]` |
| `GET /api/v1/receipts/{id}` | receipt (метаданаҳо) | |
| `GET /api/v1/receipts/{id}/pdf` | signed URL ба PDF | authorization ПЕШ аз signing (§14) |
| `POST /api/v1/receipts/{id}/void` | VOID | `payments.receipt.void`, reason |
| `GET /api/v1/cashboxes` / `POST` / `PATCH` | идораи касса | `payments.cashbox.manage` |
| `GET /api/v1/cashboxes/{id}/ledger` | дафтари касса | pagination; баланси ҷорӣ |
| `POST /api/v1/schedule-items/{id}/waive` | WAIVE (масалан пеня) | reason ҳатмӣ |
| `GET /api/v1/clients/{id}/balance` | CustomerBalance | ҷамъбасти ҳама Contract |

### 9.1 Namunaи POST payment (short)

```json
{
  "contract_id": "…uuid…",
  "amount": "5000.00",
  "currency": "TJS",
  "method": "CASH",
  "cashbox_id": "…uuid…",
  "paid_at": "2026-07-24T10:15:00+05:00",
  "external_ref": "PKO-000123",
  "allocation": "auto"
}
```

### 9.2 Namunaи error envelope (short)

```json
{
  "error": {
    "code": "currency_mismatch",
    "message": "Валютаи пардохт бо валютаи Contract мувофиқат намекунад.",
    "details": { "payment_currency": "USD", "plan_currency": "TJS" },
    "request_id": "req_01H…"
  }
}
```

Кодҳои хоси домен: `currency_mismatch`, `cashbox_currency_mismatch`, `plan_not_active`,
`overallocated` (Σ allocation > payment), `amount_not_positive`, `refund_exceeds_paid`,
`payment_already_reversed`, `receipt_already_void`, `duplicate_idempotency` (натиҷаи кэшшуда),
`version_conflict` (row_version), `plan_total_mismatch` (Σ item ≠ total).

### 9.3 Idempotency & concurrency
- **Idempotency-Key** барои `POST /payments` ва `.../refund` — унсафе такроршаванда; сервер
  натиҷаи аввалро бо key бармегардонад (пешгирии дубора-пардохт ҳангоми retry). Ниг. Glossary
  Idempotency, [../06-api/errors.md](../06-api/errors.md).
- **Pessimistic lock:** `SELECT plan/contract … FOR UPDATE` ҳангоми allocation, то ду пардохти
  ҳамзамон ба як график race накунанд ва over-allocate нашаванд.
- **Optimistic lock:** `PATCH` бо `row_version` → номувофиқ `409 version_conflict`.

---

## 10. Events (domain events)

Publish тавассути event bus/outbox (cross-domain фақат бо service + events; direct ORM reach-in манъ)
→ [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md). WS payload →
[../06-api/websocket-events.md](../06-api/websocket-events.md). Notification mapping →
[../02-product/notification-matrix.md](../02-product/notification-matrix.md) §8.5.

**Produced:**

| Event | Вақти тавлид | Consumer / Notification |
|---|---|---|
| `plan.created` | PaymentPlan сохта шуд | Contract, Analytics, Audit |
| `plan.completed` | ҳама item `PAID` | **sales** (`sale.completed`?), Notifications, Audit |
| `payment.received` | Payment `CONFIRMED` | `notif.payment.received` (FINANCE, agent, CUSTOMER), Reports, Audit |
| `payment.receipt_issued` | Receipt сохта шуд | `notif.payment.receipt_issued` (CUSTOMER: E,T) |
| `payment.reversed` | Refund/Reversal | `notif.payment.reversed` — **critical** (пул), Audit |
| `payment.due_soon` | қист то D-3 (Beat) | `notif.payment.due_soon` (CUSTOMER: S,T,E) — high |
| `payment.overdue` | қист гузашт (Beat) | `notif.payment.overdue` (CUSTOMER, FINANCE, SALES_MANAGER) — high |
| `penalty.accrued` | пеня ҳисоб шуд | Notifications (ихтиёрӣ), Audit |
| `schedule.item_paid` | item → `PAID` | Chessboard/deal card, Analytics |
| `customer_balance.changed` | баланс тағйир | WS ба dashboard/portal, cache invalidation |

- Event payload: `{event, company_id, contract_id?, payment_id?, actor_id, request_id, occurred_at, data:{amount, currency, …}}` — бе PII/реквизити барзиёд.
- **Ledger consistency:** event танҳо баъди COMMIT-и транзаксия тавассути **outbox** фиристода мешавад
  (то «пул сабт шуд, вале event гум шуд» рух надиҳад).

---

## 11. Validation

- `amount > 0`; quantize ба minor unit (2 рақами даҳӣ; TJS→дирам, USD→cents) — §5.10.
- `payment.currency === plan.currency === cashbox.currency` (BR-PAY-02) → вагарна
  `currency_mismatch` / `cashbox_currency_mismatch` (`422`).
- `Σ ScheduleItem.amount (kind≠PENALTY) === PaymentPlan.total_amount` (INV-PAY-1) → `plan_total_mismatch`.
- `Σ Allocation.amount (net) ≤ Payment.amount` (INV-PAY-2) → `overallocated` (`422`).
- Manual allocation: ҳар `schedule_item_id` ба ҳамон plan; `amount ≤ item.remaining`.
- Refund: `Σ refund.amount ≤ Payment.amount − already_refunded`; вагарна `refund_exceeds_paid`.
- Refund/reverse-и Payment-и аллакай `REVERSED` → `payment_already_reversed`.
- `plan.status = ACTIVE` барои қабули пардохти нав (ба ғайри booking prepayment) → `plan_not_active`.
- `cashbox.is_active = true`; `method=BANK_TRANSFER` → `bank_account_id` талаб.
- `row_version` mismatch дар PATCH → `409 version_conflict`.
- Receipt VOID-и аллакай VOID → `receipt_already_void`.

---

## 12. Edge cases

- **Over-payment (переплата)** — фазл → `credit` (аванс); авто-allocate ба item-и навбатӣ/пеня
  (A-PAY-5) ё интизори allocation-и дастӣ. Ҳеҷ пул «гум» намешавад.
- **Under-payment** — item `PARTIALLY_PAID`; `remaining` боқӣ; overdue агар due гузарад.
- **Round-off drift** — Σ item бояд === total; рахи охирин remainder-ро мегирад
  (`last item = total − Σ(prev)`), то ҷамъ дақиқ бошад (INV-PAY-1, §5.10).
- **Currency-и Contract lock** — тағйири `default_currency` баъди пардохт манъ (BR-CO-7 →
  `409 currency_locked`, ниг. [./companies.md](./companies.md) E-6).
- **Contract termination / расторжение** — Plan `CANCELLED`; item-ҳои `!PAID` `CANCELLED`; пули
  аллакай пардохтшуда → тасмим: нигоҳ ҳамчун `credit` ё `Refund(REFUND)` мутобиқи шартнома (§7,
  [./contracts.md](./contracts.md)). Ledger дастнорас намемонад.
- **Reversal баъд аз `plan.completed`** — Refund plan-ро `COMPLETED → ACTIVE` бармегардонад, item(ҳо)
  дубора `remaining` мегиранд; event `payment.reversed` + recompute (§6.1).
- **Payment ба Booking, баъд Booking cancel** — задаток → Refund агар возвратный; вагарна ба даромад
  (§5.9).
- **Ду кассир ҳамзамон ба як Contract** — `SELECT plan FOR UPDATE` дуюмро интизор мекунад; over-allocate рух намедиҳад.
- **Idempotency retry** — ҳамон Idempotency-Key → **як** Payment, натиҷаи кэшшуда (§9.3).
- **Receipt хато (маблағ/номи ғалат)** — `VOID` + Payment reverse (агар лозим) + пардохт/receipt-и
  нав; рақами кӯҳна сарф мешавад (gapless нигоҳ дошта, §5.6).
- **Timezone барои due_date/paid_at** — `paid_at` = `timestamptz` (UTC); `due_date` = `date` дар TZ-и
  ширкат; overdue аз рӯи TZ-и ширкат ҳисоб (то «нимшаби UTC» пеш аз мӯҳлат overdue нашавад).
- **Пеня баъди пардохти пурраи principal** — accrual танҳо аз principal-и гузашта; баъди пардохт
  overdue нест → пеняи нав ҳисоб намешавад (пеняи қаблӣ ҳамчун item мемонад то пардохт/waive).

---

## 13. Failure scenarios

| Ҳолат | Рафтор | Коҳиш |
|---|---|---|
| Event bus нафиристод (`payment.received`) | DB TX commit шуд, event dead-letter | **outbox pattern** + retry (§10) |
| Receipt PDF генератсия ноком (storage/worker down) | Payment/Receipt метаданаҳо сабт, `pdf_file_id=null` | async retry (Celery); receipt метаданаҳо кофист, PDF баъдтар (O-PAY-1) |
| Celery Beat (overdue/penalty) наомад | item-ҳо `OVERDUE` нашуданд, пеня ҳисоб нашуд | job **idempotent + catch-up** (аз рӯи due_date ҳисоб, на «як бор дар рӯз»); monitoring/alert |
| Race: ду пардохти ҳамзамон | over-allocate хатар | `SELECT plan FOR UPDATE` + INV-PAY-2 |
| Дубора коркарди event (at-least-once) | allocation/notify такрорӣ | consumer idempotent (event_id dedup) |
| Numbering counter contention | receipt confirm суст | counter per (company,year); транзаксияи кӯтоҳ |
| Cashbox balance cache drift | баланси нодуруст нишон | ҳақиқат = ledger; recompute job (Beat) + invalidation дар ledger write |
| Refund нимкора (contra allocation OK, ledger OUT ноком) | номувозинат | ҳама дар **як транзаксия**; rollback пурра + Idempotency |

---

## 14. Security

Домен дорои маълумоти **молиявии ҳассос** (пул, реквизити банк). Модели таҳдид →
[../08-security/threat-model.md](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL)** — ҳар query бо `company_id` аз tenant-scoped base manager;
  cross-tenant reach манъи қатъӣ. Cashbox/Payment/Receipt-и ширкати дигар ҳатто бо ID → `404`
  (на `403`, то мавҷудият ошкор нашавад). Тести махсус (§17).
- **Immutable ledger = anti-tamper** — Payment/Allocation/LedgerEntry/Receipt **UPDATE/DELETE-и
  молиявӣ манъ** (DB-level: revoke UPDATE/DELETE ё trigger + app guard). Ислоҳ фақат contra-entry.
  Ин таҳрифи пинҳонии пулро (silent edit) пешгирӣ мекунад (INV-PAY-3, ADR-0005).
- **SoD / anti-fraud** — `record` ва `refund`/`void` ҷудо (§8); refund `reason` + `approved_by`
  ҳатмӣ; ҳама дар audit. Хатари асосӣ: кассир пулро мегирад, баъд сторно карда, барои худ мегирад
  → mitigation: SoD + audit + гузориши refund-и рӯзона.
- **Authorization ПЕШ аз signing** — receipt PDF дар **private bucket**; signed URL танҳо баъди
  санҷиши `payments.view` + scope (Customer фақат receipt-и худ), TTL кӯтоҳ (масалан 5 дақ).
- **Реквизити банк** — `BankAccount.account_number` дар list masked (`****4567`); пурра фақат бо
  `payments.cashbox.manage`. Log/event бе рақами пурра.
- **IDOR дар Customer Portal** — Customer танҳо Contract/Payment/Receipt-и Client-и худ (scope
  `own-record`); дигарро → `404`.
- **Idempotency-Key spoofing** — key ба `(company_id, endpoint)` баста; коллизияи cross-tenant манъ.
- **Export guard** — `payments.export` audit + rate-limit (exfiltration).

---

## 15. Audit

Append-only `audit_log` (ниг. [../GLOSSARY.md](../GLOSSARY.md) Audit log, [../08-security/audit-logging.md](./audit.md)).
Ҳар амали молиявӣ сабт мешавад:

- **Амалҳо:** plan create/reschedule, payment record/confirm, allocate (auto/manual), refund/reverse,
  receipt issue/void, penalty accrue/waive, cashbox create/update.
- **Fields:** `actor`, `company`, `branch`, `role`, `action`, `entity_type` (Payment/Receipt/…),
  `entity_id`, `old`, `new`, **`reason`** (ҳатмӣ барои refund/void/waive/reschedule), `request_id`,
  `ip`, `user_agent`, `ts`, `source` (`ui`/`import`/`system`).
- **Audit ≠ Ledger:** audit = «кӣ чӣ кард» (амали корбар); Ledger = «пул куҷо рафт» (ҳаракати молиявӣ).
  Ҳарду append-only ва immutable.
- Refund/void ҳатман `reason`; SoD-и `approved_by` дар audit намоён.

---

## 16. Performance

- **Index-ҳо:** `(company_id, contract_id)` дар Payment/Plan; `(company_id, status, due_date)` дар
  ScheduleItem (overdue-scan); `(company_id, cashbox_id, occurred_at)` дар LedgerEntry; `(company_id,
  number)` unique дар Receipt; partial `(company_id, plan_id) WHERE status != PAID` барои open items.
- **Cashbox balance:** snapshot/cache (Redis `cashbox_balance:{id}`), ҳақиқат = Σ ledger; invalidation
  дар ҳар ledger write; recompute job (Beat) барои drift. Query-и «баланси ҳозира» набояд ҳар бор
  тамоми ledger-ро ҷамъ кунад.
- **CustomerBalance:** ҳисобшаванда; барои dashboard/portal cache (invalidation дар
  `customer_balance.changed`). List-view бе N+1 — аннотатсияи `outstanding`/`overdue` бо aggregate.
- **Beat scan:** танҳо item-ҳои номзад (index `(status, due_date)`), на full-table.
- **Numbering:** counter per (company, year) — serialization-и минималӣ; транзаксияи confirm кӯтоҳ.
- **Assumption A-PAY-6:** масштаби воқеӣ ~10³–10⁴ Payment/company/сол; агар зиёд шавад — partition-и
  ledger аз рӯи (company, year) (O-PAY-7).

---

## 17. Testing

- **Tenant isolation (муҳимтарин):** Payment/Cashbox/Receipt-и Company A аз context-и B ҳатто бо ID
  → `404`; base manager ҳамеша `company_id` мебандад.
- **Immutability:** UPDATE/DELETE-и Payment/Allocation/LedgerEntry/Receipt → рад (DB + app).
- **Money math:** partial/over/under; round-off (Σ item === total; remainder дар рахи охир); TJS/USD
  quantize; ҳеҷ float.
- **Allocation waterfall:** тартиб (пеня→кӯҳнатарин), overpayment→credit, manual override; Σ ≤ payment.
- **Reversal:** Refund CORRECTION vs REFUND; ledger OUT танҳо барои REFUND; plan `COMPLETED→ACTIVE`
  баъди reversal; partial refund.
- **Concurrency:** ду пардохти параллел ба як Contract → `SELECT FOR UPDATE`, over-allocate нест;
  optimistic lock (409).
- **Idempotency:** такрори `POST /payments` бо ҳамон key → як Payment.
- **Numbering:** gapless + unique per company; VOID рақамро сарф мекунад; ду confirm-и ҳамзамон
  рақами такрорӣ намегиранд.
- **State machine:** ҳама гузариши ScheduleItem/Payment/Plan-и иҷозатӣ/манъ; item `PAID→…` фақат бо
  contra-allocation.
- **Overdue/penalty:** Beat item-ро `OVERDUE` мекунад; пеня мутобиқи policy; catch-up баъди Beat down.
- **Security:** receipt PDF signed URL танҳо баъди authz; bank account masking; SoD refund.

Ниг. [../11-quality/testing-strategy.md](../11-quality/testing-strategy.md).

---

## 18. Risks

| Risk | Severity | Коҳиш |
|---|---|---|
| Cross-tenant financial leak | **CRITICAL** | tenant-scoped manager + middleware + тести §17 |
| Silent edit-и пул (таҳрифи ledger) | **CRITICAL** | immutable + contra-entry + DB-level guard (INV-PAY-3) |
| Кассир-фрод (record→refund→pocket) | High | SoD, refund approval, audit + refund report |
| Round-off drift (Σ ≠ total) | High | remainder-in-last-item, INV-PAY-1, тест |
| Over-allocation дар race | High | `SELECT FOR UPDATE` + INV-PAY-2 |
| Numbering gap/дубликат | Medium | counter+lock, VOID-not-delete, per-(company,year) |
| Cashbox balance drift (cache) | Medium | ledger = truth, recompute job |
| Beat down → overdue/пеня ҳисоб намешавад | Medium | idempotent catch-up + lazy check + monitoring |
| Event гум (пул сабт, notify/consumer не) | Medium | outbox + retry + dedup |
| Интизории «бухгалтерияи пурра» | Medium | ҳуҷҷат равшан MVP-single-entry; double-entry future |

---

## 19. Open questions & Assumptions

**Assumptions** (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md)):
- **A-PAY-1** — MVP офлайн/дастӣ: пул берун аз система (нақд/бонк) қабул, кассир дар BuildHub сабт
  мекунад. Онлайн-эквайринг нест.
- **A-PAY-2** — `Payment.DRAFT` барои bank transfer-и интизори выписка; аксар пардохт рост `CONFIRMED`.
- **A-PAY-3** — `SALES_AGENT` метавонад пардохти deal-и худро сабт кунад (per-company toggle); вагарна
  танҳо FINANCE.
- **A-PAY-4** — Refund/void дар MVP як-зина (approver алоҳида, бе chain-и бисёрзина).
- **A-PAY-5** — Overpayment/credit авто ба item-и навбатӣ/пеня баста мешавад (танзимшаванда); default = нигоҳ ҳамчун аванс то allocation.
- **A-PAY-6** — Масштаб ~10³–10⁴ Payment/company/сол (§16).
- **A-PAY-7** — Пеняи содда (`DAILY_PERCENT`/`grace_days`/`cap`); формула ва default-и бизнес тасдиқталаб.

**Open questions** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):
- **O-PAY-1** — Тавлиди PDF-и receipt: server-side render (template) ё танҳо метаданаҳо + чоп аз UI?
  (Glossary Q-007.)
- **O-PAY-2** — Numbering scope: per-company ё per-(company,year) ё per-branch? (мувофиқ бо BR-CO-9 / OQ-CO-7.)
- **O-PAY-3** — Refund/расходный ордер рақами алоҳида дорад ё ҳамон receipt journal?
- **O-PAY-4** — Кай ба double-entry ledger гузарем (Operations phase)? Migration-и single→double.
- **O-PAY-5** — Тартиби default-и allocation: пеня-аввал ё principal-аввал? (D-PAY-4 танзимшаванда.)
- **O-PAY-6** — Номи расмии домен/файл: `payments.md` (ин ҷо) vs `finance.md` (индекс) — reconcile.
- **O-PAY-7** — Partition-и ledger/payment ҳангоми ҳаҷми калон.
- **O-PAY-8** — Оё Customer метавонад аз portal «нияти пардохт» (intent) созад пеш аз онлайн (future)?

---

## 20. Acceptance criteria

- [ ] PaymentPlan 1:1 бо Contract; `Σ ScheduleItem.amount === total_amount` (INV-PAY-1, round-off-safe).
- [ ] Payment immutable: UPDATE/DELETE-и молиявӣ рад; ислоҳ фақат бо Refund/contra-entry (тест сабз).
- [ ] Currency: `payment === plan === cashbox`; cross-currency рад; ҳама пул `Decimal`, quantize.
- [ ] Allocation: waterfall авто + manual; partial/over/under дуруст; overpayment → `credit`.
- [ ] Receipt: numbering аз `CompanySettings.receipt_number_format`, gapless + unique; VOID (на delete).
- [ ] Refund: `CORRECTION` vs `REFUND`; ledger OUT танҳо барои REFUND; plan `COMPLETED→ACTIVE` баъди reversal; partial refund.
- [ ] Cashbox balance = ҳосили LedgerEntry (INV-PAY-5), на майдони дастӣ; drift-recompute кор мекунад.
- [ ] CustomerBalance: `due/paid/credit/overdue/outstanding` дуруст; portal read-only-и `own-record`.
- [ ] Idempotency-Key: такрори `POST /payments` як натиҷа; race-и ду пардохт `SELECT FOR UPDATE`-safe.
- [ ] Overdue/penalty: Beat item-ро `OVERDUE`, пеня мутобиқи policy; catch-up баъди down.
- [ ] Tenant isolation: молияи cross-tenant → `404`; тестҳо мавҷуд.
- [ ] Ҳар амали молиявӣ дар `audit_log` бо actor/old/new/`reason`/request_id; refund/void SoD.
- [ ] Event-ҳо (`payment.received`, `.receipt_issued`, `.reversed`, `.due_soon`, `.overdue`) тавассути outbox.
