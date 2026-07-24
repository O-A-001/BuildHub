# Phase 5 — Contracts & Payments (шартнома ва пардохт)

> **Roadmap phase** аз BuildHub Core (Phase 1 / MVP). Ин фаза амали марказии тиҷоратро
> мебандад: аз **Booking** (муваққатӣ) → **Contract** (ҳуҷҷати ҳуқуқӣ бо PDF) → **PaymentPlan**
> (график) → **Payment** (пули воқеӣ) → **Receipt** (квитансия). Ин ҷо **даромади асосӣ**
> ва **дафтари молиявии тағйирнопазир (immutable financial ledger)** ба вуҷуд меояд.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English (ҳамон тавре дар код). Русӣ дар
> қавс ҷое ки фоиданок аст: (договор), (график), (сторно), (приходный ордер).
>
> **Booking ≠ Contract ≠ Sale** — се объекти ҷудогона (муваққатӣ / ҳуқуқӣ / амалишуда), ниг.
> [`../GLOSSARY.md`](../GLOSSARY.md). Пул **НЕ float** — `Decimal`, currency-aware (TJS default, USD).

Ҳуҷҷатҳои алоқаманд (link кун, такрор накун):

- Домейнҳо → Contracts [`../03-domains/contracts.md`](../03-domains/contracts.md) · Payments [`../03-domains/payments.md`](../03-domains/payments.md) · Bookings [`../03-domains/bookings.md`](../03-domains/bookings.md) · Approvals [`../03-domains/approvals.md`](../03-domains/approvals.md) · Documents [`../03-domains/documents.md`](../03-domains/documents.md) · Properties [`../03-domains/properties.md`](../03-domains/properties.md) · Clients [`../03-domains/clients.md`](../03-domains/clients.md)
- Roles → [`../02-product/user-roles.md`](../02-product/user-roles.md) · Permissions → [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md) · Business rules → [`../02-product/business-rules.md`](../02-product/business-rules.md) · Notifications → [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md) · Reports → [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md)
- Entities → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) · Status transitions → [`../05-data/status-transitions.md`](../05-data/status-transitions.md) · Invariants → [`../05-data/invariants.md`](../05-data/invariants.md) · Migration strategy → [`../05-data/migration-strategy.md`](../05-data/migration-strategy.md)
- Endpoints → [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) · Errors → [`../06-api/errors.md`](../06-api/errors.md) · Idempotency → [`../06-api/idempotency.md`](../06-api/idempotency.md) · Concurrency → [`../06-api/concurrency.md`](../06-api/concurrency.md) · WS events → [`../06-api/websocket-events.md`](../06-api/websocket-events.md)
- Events → [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) · File storage → [`../04-architecture/file-storage.md`](../04-architecture/file-storage.md) · Background jobs → [`../04-architecture/background-jobs.md`](../04-architecture/background-jobs.md)
- Threats → [`../08-security/threat-model.md`](../08-security/threat-model.md) · Audit → [`../08-security/audit-policy.md`](../08-security/audit-policy.md) · File security → [`../08-security/file-security.md`](../08-security/file-security.md)
- Decisions → [`../DECISIONS.md`](../DECISIONS.md) · ADRs → [`../14-decisions/`](../14-decisions/) · Assumptions → [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md) · Open questions → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)

---

## 1. Objective (Ҳадаф)

Расонидани як **capability-и end-to-end** ки як **Booking**-и тасдиқшударо ба **Contract**-и
ҳуқуқии PDF-дор табдил медиҳад, барои он **PaymentPlan (график)** месозад, **Payment**-ҳои воқеиро
ҳамчун сатри immutable сабт мекунад, онҳоро ба қистҳо (ScheduleItem) тақсим мекунад ва **Receipt
(квитансия)** мебарорад — ҳамааш tenant-scoped, аудитшаванда ва бо санҷиши оммавии QR.

**Натиҷаи қобили ченкунӣ (measurable outcome):** оператор метавонад дар web-dashboard дар зери
1 дақиқа аз Booking → Contract (draft → signed PDF) → PaymentPlan → аввалин Payment + Receipt-и
PDF гузарад; харидор дар Customer Portal графики худ, қарз ва квитансияҳояшро мебинад.

Пас аз ин фаза ширкат метавонад **фурӯши воқеиро ба таври ҳуҷҷатии ҳуқуқӣ ва молиявӣ** гузаронад
— ин пеш­шарти асосии ба фурӯш баровардани MVP аст.

---

## 2. Scope (Доира — дар ин фаза ҳаст)

### 2.1 Contract + PDF
- Entity: `ContractTemplate`, `ContractTemplateVersion`, `Contract`, `ContractSnapshot`
  (immutable terms), `ContractDocument` (rendered PDF + SHA-256 hash), `ContractParty`
  (buyer/seller mapping), `ContractNumberSequence`, `ContractVerifyToken`, `ContractAmendment`.
- Template бо **placeholders** ва **versioning** (`draft → published → deprecated`).
- Генератсияи **Contract** аз Booking (snapshot-и нарх/тахфиф/тарафҳо/Unit дар лаҳзаи имзо).
- **PDF render** аз snapshot; draft = watermark; signed = immutable + hash.
- **Contract number** — пайдарпайи ба ширкат хос, формати танзимшаванда (мас. `TJ-2026-000123`).
- **QR verify** оммавӣ (public) бо signed token → саҳифаи «шартнома аслӣ аст».
- Ҳолати ҳаётӣ: `draft → pending_signature → signed → active → completed/terminated`.
- **Amendment (доп. соглашение)** — ислоҳ бо версияи нав, на таҳрири хомӯш.

### 2.2 Payment plan / schedule / payments / receipts
- Entity: `PaymentPlan` (1:1 бо Contract), `ScheduleItem` (қистҳои график), `Payment`
  (immutable ledger row), `PaymentAllocation` (тақсим ба ScheduleItem), `Receipt`
  (квитансия + номера), `ReceiptSequence`, `Refund`/reversal (сторно), `CustomerBalance`
  (read-model), `Cashbox`/`BankAccount` (контейнери пул).
- Генератсияи график аз параметрҳо: down payment, шумораи қистҳо, давра (monthly/quarterly),
  сана ва маблағҳо; round-off ба қисти охирин.
- Сабти **Payment** дастӣ (нақд/касса/интиқоли бонкӣ) бо **Idempotency-Key**.
- **Allocation** — тақсими Payment ба як ё якчанд ScheduleItem (разнесение).
- **Receipt PDF** бо рақами пайдарпайи ба ширкат хос.
- **Refund / reversal** ҳамчун contra-entry (ledger-like), на delete.
- **CustomerBalance** read-model: қарз (due), пардохтшуда (paid), аванс (credit), overdue.
- Realtime + notification events барои Contract signed, Payment received, Receipt issued.

---

## 3. Out of scope (Дар ин фаза НЕ)

- **Payment gateway / эквайринги худӣ**, интегратсияи банк/ипотека/суғурта → future
  ([`../13-future/`](../13-future/)). Ин фаза танҳо **manual/offline payment recording**.
- **Double-entry accounting**-и пурра, андоз (НДС/tax), музди меҳнат, ledger-и муҳосибавӣ.
- **Penalty (пеня)**-и худкор — тарҳ дар domain ҳаст, вале дар ин фаза **feature-flag OFF**
  (ниг. §12 Risks, Open Question). Танҳо ҳисоби намоишӣ, автоматизатсия баъд.
- **E-signature** (имзои рақамии ҳуқуқӣ / КЭП) — ҳоло имзои офлайн + upload скан.
- **Handover (супоридани калид)** ва **Sale** ҳамчун объекти алоҳида — фазаи баъдӣ.
- **Multi-currency conversion** дар вақти пардохт (FX). Contract дар як currency қулф мешавад;
  пардохт бо ҳамон currency. Cross-currency → Open Question.
- **Refund ба корти бонкӣ** (танҳо сабти сторнои дастӣ).
- Батчи Contract/Payment ё import-и оммавии пардохтҳо аз Excel → domain
  [`../03-domains/imports-exports.md`](../03-domains/imports-exports.md), фазаи алоҳида.

---

## 4. Dependencies (Вобастагиҳо — пеш аз оғоз бояд тайёр бошанд)

| Вобастагӣ | Чаро лозим | Ҳолат / манбаъ |
|---|---|---|
| Properties + Unit + Pricing | Contract ба Unit ва нарх пайваст мешавад | [`../03-domains/properties.md`](../03-domains/properties.md) |
| Bookings + Discount approval | Manba-и Contract; snapshot-и нарх/тахфиф | [`../03-domains/bookings.md`](../03-domains/bookings.md), [`../03-domains/approvals.md`](../03-domains/approvals.md) |
| Clients | Buyer party (тарафи харидор) | [`../03-domains/clients.md`](../03-domains/clients.md) |
| Auth + RBAC + scope | Permission `contract.*`, `payment.*`; scope company/branch | [`../06-api/authorization.md`](../06-api/authorization.md) |
| File storage (S3/MinIO) | Private bucket + signed URL барои PDF | [`../04-architecture/file-storage.md`](../04-architecture/file-storage.md) |
| Celery + Beat | Async PDF render, hashing, overdue scan | [`../04-architecture/background-jobs.md`](../04-architecture/background-jobs.md) |
| Audit log | Append-only барои ҳар амали пул/шартнома | [`../08-security/audit-policy.md`](../08-security/audit-policy.md) |
| Notifications + Channels | Contract signed / Payment received events | [`../03-domains/notifications.md`](../03-domains/notifications.md) |
| Idempotency + optimistic locking | Payment/Booking-и такрорнашаванда | [`../06-api/idempotency.md`](../06-api/idempotency.md), [`../06-api/concurrency.md`](../06-api/concurrency.md) |

---

## 5. Deliverables (Натиҷаҳо — ба релизҳои хурд ҷудошуда)

Фаза ба **6 sub-release**-и мустақил ва пай­дарпай тақсим мешавад. Ҳар як deployable ва
демонстратсияшаванда аст (thin vertical slice).

### R5.1 — Contract templates & versioning
- Django models: `ContractTemplate`, `ContractTemplateVersion` (placeholders JSON schema).
- CRUD-и template + workflow-и версия (`draft → published → deprecated`).
- Placeholder registry (мас. `{{client.full_name}}`, `{{unit.code}}`, `{{price.total}}`).
- **Демо:** админ template месозад ва publish мекунад.

### R5.2 — Contract lifecycle (draft → signed) + PDF
- `Contract`, `ContractSnapshot`, `ContractDocument`, `ContractParty`, `ContractNumberSequence`.
- Create-from-Booking (snapshot-и immutable-и нарх/тарафҳо/Unit).
- PDF render (Celery task) + **SHA-256 hash** + draft watermark.
- Contract number generation (per-company sequence, gap-safe).
- Transition: `draft → pending_signature → signed → active`.
- **Демо:** аз Booking → Contract draft → PDF → sign → active.

### R5.3 — QR verify (public) + amendments
- `ContractVerifyToken` (signed, expiring), public read-only verify page/endpoint.
- QR дар PDF; санҷиши hash-и ҳуҷҷат.
- `ContractAmendment` (доп. соглашение) → версияи нав + PDF нав, snapshot нигоҳ дошта мешавад.
- **Демо:** скан-и QR → «шартнома аслӣ ва фаъол аст».

### R5.4 — Payment plan / schedule
- `PaymentPlan` (1:1 бо active Contract), `ScheduleItem`.
- Генератор: down payment + N қист + давра → ScheduleItem-ҳо; round-off ба қисти охир.
- Read-model `CustomerBalance` (due/paid/overdue/credit) — version аввал.
- **Демо:** барои Contract график сохта мешавад ва дар UI намоиш меёбад.

### R5.5 — Payments + allocation + receipts
- `Payment` (immutable), `PaymentAllocation`, `Cashbox`/`BankAccount`.
- Сабти Payment бо **Idempotency-Key** + optimistic lock (`row_version`) + `SELECT FOR UPDATE`.
- Allocation (auto oldest-first + manual override).
- `Receipt` + `ReceiptSequence` + Receipt PDF.
- Events: `payment.received`, `receipt.issued` (realtime + notification).
- **Демо:** пул сабт → тақсим → квитансияи PDF → баланс нав мешавад.

### R5.6 — Refund/reversal + Customer Portal read views
- `Refund`/reversal ҳамчун contra-entry (ledger-like, immutable).
- Customer Portal (basic): график, қарз, квитансияҳо (read + signed-URL download).
- Reconciliation ҳисобот: очаканд бояд vs воқеан пардохт (reports-catalog).
- **Демо:** сторнои пардохт + харидор дар portal баланси навро мебинад.

---

## 6. Database changes (Тағйироти базаи маълумот)

Ҳар ҷадвал **`company_id` (FK→Company)** дорад (SHARED DB + SHARED SCHEMA, TenantScopedManager).
Пул: `NUMERIC(18,2)` + `currency` (ISO-4217). Immutable ledger rows → **append-only** (delete манъ).
Entity-и расмӣ → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md); invariants →
[`../05-data/invariants.md`](../05-data/invariants.md).

### 6.1 Contract side

```
contract_template(id, company_id, name, is_active, created_by, ts…)
contract_template_version(id, company_id, template_id→contract_template,
    version_no, body(html/markdown), placeholders(jsonb),
    status: draft|published|deprecated, published_at, ts…)
contract(id, company_id, branch_id, contract_number(unique per company),
    template_version_id, booking_id→booking, client_id→client, unit_id→unit,
    currency, total_amount(numeric18,2), discount_amount, row_version(int),
    status: draft|pending_signature|signed|active|completed|terminated,
    signed_at, ts…)
contract_snapshot(id, company_id, contract_id (1:1), terms(jsonb, immutable),
    parties(jsonb), price(jsonb), created_at)         -- НЕВОЗМОЖНО update
contract_document(id, company_id, contract_id, kind: draft|signed|amendment,
    file_key(s3), sha256_hash(char64), size, rendered_at)
contract_party(id, company_id, contract_id, role: buyer|seller,
    party_ref(jsonb snapshot), signed_offline_at nullable)
contract_number_sequence(company_id, year, prefix, last_no)   -- per-company, gap-safe
contract_verify_token(id, company_id, contract_id, token(unique), expires_at, revoked)
contract_amendment(id, company_id, contract_id, amendment_no,
    new_template_version_id, new_snapshot_id, reason, ts…)
```

### 6.2 Payment side

```
payment_plan(id, company_id, contract_id (1:1), currency,
    total_amount, down_payment, installments_count, period: monthly|quarterly,
    status: active|closed, row_version, ts…)
schedule_item(id, company_id, plan_id→payment_plan, seq_no, due_date,
    amount(numeric18,2), paid_amount(derived), status: pending|partial|paid|overdue)
payment(id, company_id, branch_id, contract_id, client_id,
    amount(numeric18,2), currency, method: cash|bank_transfer|card_offline,
    cashbox_id nullable, bank_account_id nullable, idempotency_key(unique per company),
    is_reversal(bool), reverses_payment_id nullable, note, created_by, ts…)  -- IMMUTABLE
payment_allocation(id, company_id, payment_id→payment, schedule_item_id→schedule_item,
    amount(numeric18,2))                                                     -- IMMUTABLE
receipt(id, company_id, receipt_number(unique per company), payment_id,
    file_key(s3), sha256_hash, issued_at)                                    -- IMMUTABLE
receipt_sequence(company_id, year, prefix, last_no)
cashbox(id, company_id, branch_id, name, currency, is_active)
bank_account(id, company_id, name, currency, account_no, is_active)
customer_balance(company_id, contract_id (1:1), due, paid, credit, overdue,
    updated_at)                                                              -- read-model
```

**Индексҳо (ниг. [`../05-data/indexing-strategy.md`](../05-data/indexing-strategy.md)):**
- `UNIQUE(company_id, contract_number)`, `UNIQUE(company_id, receipt_number)`.
- `UNIQUE(company_id, idempotency_key)` дар `payment`.
- `INDEX(company_id, contract_id)` дар schedule_item/payment/payment_allocation.
- `INDEX(company_id, due_date, status)` дар schedule_item (overdue scan).

**Constraints/invariants:** `SUM(payment_allocation.amount) <= payment.amount`;
`schedule_item.paid_amount <= amount` (partial иҷозат); `contract.total_amount >= 0`;
reversal танҳо ба payment-и мавҷуд ва миқдори ≤ пардохти аслӣ.

---

## 7. APIs (нуқтаҳои интиҳоӣ)

REST `/api/v1/`, unified error envelope, pagination, drf-spectacular. Расмӣ →
[`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md); errors →
[`../06-api/errors.md`](../06-api/errors.md). Unsafe repeatable ops → **Idempotency-Key**.

| Метод | Endpoint | Тавсиф | Permission |
|---|---|---|---|
| GET/POST | `/contract-templates/` `/{id}/versions/` | template + версия | `contract.template.manage` |
| POST | `/contract-templates/{id}/versions/{v}/publish` | publish версия | `contract.template.manage` |
| POST | `/contracts/` (from booking) | сохтани Contract draft | `contract.create` |
| GET | `/contracts/`, `/contracts/{id}` | рӯйхат/тафсил | `contract.read` |
| POST | `/contracts/{id}/render` | (re)render PDF (async) | `contract.read` |
| POST | `/contracts/{id}/sign` | draft→signed (Idempotency-Key) | `contract.sign` |
| POST | `/contracts/{id}/activate` | signed→active | `contract.sign` |
| POST | `/contracts/{id}/terminate` | terminate + reason | `contract.terminate` |
| POST | `/contracts/{id}/amendments` | доп. соглашение | `contract.amend` |
| GET | `/verify/{token}` (public) | QR verify, read-only | — (public) |
| POST | `/contracts/{id}/payment-plan` | сохтани график | `payment.plan.manage` |
| GET | `/contracts/{id}/schedule` | ScheduleItem-ҳо | `payment.read` |
| POST | `/payments/` | сабти Payment (Idempotency-Key) | `payment.create` |
| POST | `/payments/{id}/allocate` | тақсим ба schedule items | `payment.allocate` |
| POST | `/payments/{id}/reverse` | сторно (contra-entry) | `payment.reverse` |
| GET | `/payments/`, `/receipts/{id}` | рӯйхат / receipt PDF signed-URL | `payment.read` |
| GET | `/contracts/{id}/balance` | CustomerBalance | `payment.read` |

**Намунаи request — POST /payments/ (Idempotency-Key дар header):**
```json
{ "contract_id": "…", "amount": "5000.00", "currency": "TJS",
  "method": "cash", "cashbox_id": "…", "note": "аввалин қист" }
```
Response `201`: `{ "id": "…", "receipt_id": null, "balance": { "due": "45000.00" } }`
Такрор бо ҳамон `Idempotency-Key` → ҳамон `201` (НЕ duplicate).

**Events (ниг. [`../06-api/websocket-events.md`](../06-api/websocket-events.md)):**
`contract.signed`, `contract.activated`, `payment.received`, `receipt.issued`,
`payment.reversed`, `schedule.overdue`.

---

## 8. Screens (Экранҳо — web-dashboard + customer-portal)

**web-dashboard (staff):**
- Contract template editor (placeholder picker, live preview, publish).
- Contract create wizard: интихоби Booking → снапшот → preview PDF → sign.
- Contract detail: статус, PDF viewer, parties, amendments, QR, timeline (audit).
- Payment plan builder: down payment, installments, давра → jadval-и preview.
- Payment entry modal: маблағ, метод, cashbox, allocation preview.
- Contract balance panel: due / paid / overdue / credit; рӯйхати ScheduleItem бо ранг.
- Receipts list + download (signed URL).

**customer-portal (харидор, R5.6):**
- «Шартномаи ман» — статус + download PDF.
- «График ва баланс» — қистҳо, санаҳо, overdue highlight.
- «Квитансияҳо» — рӯйхат + download.

**public:**
- QR verify page — read-only «Шартнома №… аслӣ / фаъол аст» (бе PII-и зиёдатӣ).

UI kit → [`../09-frontend/`](../09-frontend/); i18n TJ+RU → [`../02-product/localization.md`](../02-product/localization.md).

---

## 9. Security (Амният)

- **Tenant isolation:** ҳар query tenant-scoped; cross-tenant contract/payment = **CRITICAL**
  (ниг. [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md)).
- **AuthZ пеш аз signing URL:** authorization ПЕШ аз тавлиди signed URL барои PDF/receipt
  (private bucket) — ниг. [`../08-security/file-security.md`](../08-security/file-security.md).
- **QR verify token:** signed + expiring + revocable; verify page **PII-minimal** (танҳо номер,
  статус, санаи имзо — на маблағ/тарафҳо), то leak-и оммавӣ роҳ надиҳад.
- **Immutable ledger:** `payment`, `payment_allocation`, `receipt`, `contract_snapshot` — DB-level
  append-only; ислоҳ танҳо бо reversal/amendment. Update/delete дар код манъ (guard + review).
- **Money integrity:** `Decimal` currency-aware; сумма-и allocation ≤ payment; сервер ҳисоб мекунад,
  на клиент.
- **Idempotency:** Payment/Sign бо `Idempotency-Key` (double-submit/replay зидд).
- **Optimistic locking** (`row_version`) + `SELECT FOR UPDATE` дар allocation/plan.
- **Audit:** ҳар амали пул/шартнома → append-only audit_log (actor, old, new, reason, request_id,
  ip) — ниг. [`../08-security/audit-policy.md`](../08-security/audit-policy.md).
- Threats → [`../08-security/threat-model.md`](../08-security/threat-model.md) (tampering-и PDF hash,
  privilege escalation дар discount/sign, replay-и payment).

---

## 10. Tests (Санҷишҳо)

- **Unit:** schedule generator (round-off, давра, down payment); allocation oldest-first; balance
  ҳисоб (due/paid/overdue/credit); Decimal rounding; contract number/receipt number sequence.
- **Integration:** create-from-Booking snapshot immutability; PDF render + hash; sign transition
  guards; reversal → balance баргашт.
- **Concurrency:** ду Payment ҳамзамон бо ҳамон Idempotency-Key → як натиҷа; ду allocation ба ҳамон
  ScheduleItem → over-allocation манъ (`SELECT FOR UPDATE`).
- **Tenant isolation:** company A наметавонад contract/payment/receipt-и company B-ро хонад/сабт кунад.
- **AuthZ:** sign/reverse/terminate танҳо бо permission-и дуруст; signed URL бе auth рад мешавад.
- **Security:** immutable rows update/delete рад; QR token expired/revoked рад; PDF hash mismatch → invalid.
- **E2E (Playwright):** Booking → Contract → sign → PDF → plan → payment → receipt → portal view.
- Стандартҳо → [`../11-quality/`](../11-quality/).

---

## 11. Acceptance criteria (Меъёрҳои қабул)

1. Оператор аз Booking active Contract месозад; PDF (draft watermark) render мешавад ва
   `sha256_hash` дорад.
2. Contract number ба ширкат хос, беназир ва gap-safe таъин мешавад.
3. Sign → snapshot immutable; баъд аз sign нарх/тарафҳо тағйир намеёбанд (танҳо amendment).
4. QR verify (public) статуси дурустро бе PII-и зиёдатӣ нишон медиҳад; token expired → invalid.
5. PaymentPlan бо down payment + N қист график месозад; ҷамъи ScheduleItem = total_amount (±0.00
   бо round-off ба қисти охир).
6. Payment бо Idempotency-Key такрорнашаванда сабт мешавад; allocation ScheduleItem-ро paid/partial
   мекунад; Receipt PDF бо номер меброяд.
7. CustomerBalance дуруст due/paid/overdue/credit-ро нишон медиҳад ва пас аз reversal бармегардад.
8. Ҳар амали пул/шартнома дар audit_log сабт мешавад; cross-tenant дастрасӣ имконнопазир.
9. Харидор дар Customer Portal график, баланс ва квитансияҳояшро (signed URL) мебинад.
10. Events (`contract.signed`, `payment.received`, `receipt.issued`) realtime + notification мераванд.

---

## 12. Risks (Хатарҳо — ҳар як бо mitigation)

| Хатар | Таъсир | Mitigation | Alternative |
|---|---|---|---|
| PDF render (fonts кириллӣ/TJ) нодуруст | Ҳуҷҷати ҳуқуқии вайрон | Font-и Unicode embed; snapshot тест бо TJ/RU; render async + retry | HTML-to-PDF service алоҳида |
| Over-allocation дар пардохти ҳамзамон | Баланси нодуруст | `SELECT FOR UPDATE` + constraint `SUM(alloc) ≤ payment`; Idempotency-Key | Serializable txn (гаронтар) |
| Immutable ledger вайрон (dev delete) | Гумшавии ҳақиқати молиявӣ | DB-level guard + code review + audit; тести «no update/delete» | Event-sourcing (мураккабтар, баъд) |
| Penalty (пеня) логика номуайян | Балансҳои нодуруст | Feature-flag OFF; танҳо намоишӣ; Open Question | Manual penalty entry |
| Rounding/currency mismatch | Ихтилофи тин | `Decimal`, round ба қисти охир, currency қулф дар Contract | Banker's rounding policy |
| QR verify PII leak | Риски маълумоти шахсӣ | Verify page PII-minimal; token expiring/revocable | Верификатсия танҳо бо login |
| E-signature набудани ҳуқуқӣ | Эътибори ҳуқуқӣ | Имзои офлайн + upload скан + hash; ADR-и e-sign баъд | Интегратсияи КЭП (future) |

Тасмимҳо бо rationale/trade-off → [`../DECISIONS.md`](../DECISIONS.md); ADR-и пул/ledger →
[`../14-decisions/`](../14-decisions/).

---

## 13. Definition of Done (Тайёрии ниҳоӣ)

- [ ] Ҳар 6 sub-release (R5.1–R5.6) merge + migration бе хатогӣ дар staging.
- [ ] Ҳама Acceptance criteria (§11) сабзи (green) дар CI.
- [ ] Test coverage: unit/integration/concurrency/tenant-isolation/security/E2E гузашт; threshold
      мувофиқи [`../11-quality/`](../11-quality/).
- [ ] OpenAPI (drf-spectacular) навсозӣ; endpoint-catalog + errors + websocket-events синхрон.
- [ ] Immutable-ledger guard-ҳо ва DB constraint-ҳо тасдиқ; «no update/delete» тест сабз.
- [ ] Audit log ҳама амали пул/шартномаро мегирад; cross-tenant тест рад мекунад.
- [ ] i18n TJ+RU барои экранҳо ва PDF/Receipt template.
- [ ] Security review (threat-model items) + file-security (signed URL, authZ пеш аз signing) OK.
- [ ] Customer Portal read views deploy ва бо real data демо.
- [ ] Ҳуҷҷатҳо навсозӣ: entity-catalog, status-transitions, invariants, endpoint-catalog,
      notification-matrix, reports-catalog; Open Questions-и ҳалшуда баста, боқимонда сабт.

---

## 14. Open questions (Саволҳои кушода)

Расмӣ → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md). Дар ин фаза:

- **OQ-P5-1:** Penalty (пеня) — формула ва автоматизатсия (daily rate? grace period?) кай ва чӣ гуна?
  *(Assumption: дар ин фаза OFF, ҳисоби намоишӣ.)*
- **OQ-P5-2:** Cross-currency payment (Contract TJS, пардохти USD) — FX policy?
  *(Assumption: як currency қулф; cross-currency НЕ дар MVP.)*
- **OQ-P5-3:** E-signature ҳуқуқӣ (КЭП/digital) — стандарти маҳаллӣ (TJ) чист?
  *(Assumption: имзои офлайн + скан + hash кофист барои MVP.)*
- **OQ-P5-4:** Receipt/Contract numbering — формати расмии талаботи ҳуқуқӣ (year reset? branch prefix?).
- **OQ-P5-5:** Partial refund ба cashbox vs credit balance — кадомаш default?
