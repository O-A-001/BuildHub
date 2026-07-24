# Workflow — Lead → Sale (Воронка: аз Lead то фурӯши амалишуда)

> **Навъ:** End-to-end cross-domain workflow (домениҳо: CRM → Clients → Bookings →
> Approvals → Contracts → Payments).
> **Марҳила:** BuildHub **Core / Phase 1 (MVP)**.
> **Диаграмма (sequence + state):** [`./diagrams/lead-to-sale.mmd`](../diagrams/lead-to-sale.mmd).
> **Истилоҳот — сарчашмаи ягона:** [`../GLOSSARY.md`](../GLOSSARY.md).
>
> Ин ҳуҷҷат **раванди байнидоменӣ (orchestration)**-ро тасвир мекунад — чӣ гуна як
> **контакти потенсиалӣ (Lead)** аз лаҳзаи пайдоиш то **фурӯши ҳуқуқан баста (Contract
> + фаъол шудани payment schedule)** ҳаракат мекунад. Қоидаҳои дохилии ҳар домен дар
> ҳуҷҷати домен зиндагӣ мекунанд; ин ҷо **пайвасткунӣ, тартиб, event-ҳо ва масъулият**.

> **Терминологияи қатъӣ (ниг. [`../GLOSSARY.md`](../GLOSSARY.md)):**
> **Lead ≠ Client ≠ Customer** ва **Booking ≠ Contract ≠ Sale**.
> - **Lead** — контакти воронка (ҳанӯз сабт нашуда).
> - **Client** — субъекти расман сабтшуда (шахс/ташкилот).
> - **Customer** — Client-е ки **portal access** дорад.
> - **Booking** — банди **муваққатии** Unit (soft-hold, expires).
> - **Contract** — санади **ҳуқуқӣ** (шартнома).
> - **Sale** — фурӯши **амалишуда** (Contract фаъол + jadwali пардохт фаъол).

---

## 1. Purpose (Ҳадаф)

Тавсифи ягонаи **сар то сар (lead-to-cash-ро оғоз мекунад)** барои даста ва
developer-он: кадом қадам, кадом домен, кадом event, кадом иҷозат, кадом SLA, ва
кадом нуқтаҳои шикастан/бозгашт. Ҳадаф — ки ҳар домен мустақил бошад, вале **гузариши
байни онҳо атомӣ, audit-шаванда ва idempotent** бошад.

Ин workflow **марзи домениҳоро** нишон медиҳад:

```
[CRM]            [Clients]        [Properties]      [Bookings]      [Approvals]    [Contracts]     [Payments]
 Lead ──convert──▶ Client ──interest──▶ Unit ──hold──▶ Booking ──discount?──▶ (Approval) ──▶ Contract ──activate──▶ Schedule+Payment
   │                                                      │                                        │
   └──────────────────────── Lead.status = won (terminal, атомӣ бо convert) ──────────────────────┘
```

> **Диққат:** `Lead.status = won` **дар лаҳзаи convert→Client** сет мешавад
> (BR-CRM-04), **на** дар лаҳзаи Contract. Яъне "Won" дар CRM = "мо ин контактро
> ба Client табдил додем ва воронка бо муваффақият пӯшида шуд", на ҳатман пул гирифта
> шуд. Марҳилаҳои баъдӣ (Booking/Contract/Payment) аллакай дар домени фурӯш идора
> мешаванд ва ба lifecycle-и Client тааллуқ доранд.

---

## 2. Scope (Доира)

### Дар доира
- Пайвасти **CRM → Clients → Bookings → Approvals → Contracts → Payments**.
- Тартиби қадамҳо, event contract-ҳо, gate-ҳои иҷозат, SLA-и байнимарҳилавӣ.
- Concurrency дар нуқтаҳои "рақобатнок" (booking-и як Unit, discount approval).
- Failure/rollback ва idempotency барои ҳар гузариш.

### Берун аз доира (ба ҳуҷҷати домен ирҷоъ)
- Қоидаҳои дохилии scoring/assignment/dedupe-и Lead → [`../03-domains/crm.md`](../03-domains/crm.md).
- Модели пурраи Booking (expiry, overlap) → [`../03-domains/bookings.md`](../03-domains/bookings.md).
- Discount approval matrix → [`../03-domains/approvals.md`](../03-domains/approvals.md).
- Контент/бандҳои Contract, амзои электронӣ → [`../03-domains/contracts.md`](../03-domains/contracts.md).
- Payment schedule/receipt/ledger → [`../03-domains/payments.md`](../03-domains/payments.md) ва
  [`../03-domains/finance.md`](../03-domains/finance.md).
- Customer Portal onboarding → [`../03-domains/clients.md`](../03-domains/clients.md).

---

## 3. Actors (Иштироккунандагон)

Нақшҳо ва салоҳиятҳо — сарчашмаи ягона: [`../02-product/user-roles.md`](../02-product/user-roles.md),
матритсаи иҷозат: [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).

| Actor | Scope | Нақш дар workflow |
|---|---|---|
| **Public visitor** | — | Форма мефиристад → Lead-и `new` месозад (unauthenticated, rate-limited). |
| **Sales Manager (менеҷери фурӯш)** | own-record / project | Соҳиби воронка: Lead-ро мебарад, activity сабт мекунад, convert мекунад, Booking месозад, Contract-ро таҳия мекунад. |
| **Sales Head / Team Lead** | branch / project | Reassignment, назорати SLA, тасдиқи discount дар доираи худ. |
| **Discount Approver (Head/Director)** | branch / company | Дархости тахфифро тасдиқ/рад мекунад (ниг. §Gate DA). |
| **Finance / Cashier (муҳосиб/хазинадор)** | company / branch | Payment schedule-ро тасдиқ, аввалин пардохт (first installment)-ро сабт мекунад. |
| **Company Admin** | company | Танзими pipeline, approval matrix, шаблони Contract, catalog. |
| **Customer** | own (portal) | Пас аз convert: portal-ро мебинад, Booking/Contract/пардохти худро назора мекунад. |
| **System / Celery** | company (`actor=system`) | Auto-assignment, SLA sweep, booking expiry, schedule generation, notification. |

> **Multi-tenancy:** ҳар як entity `company_id` дорад; cross-tenant reach = **CRITICAL**,
> манъи қатъӣ (ниг. [`../DECISIONS.md`](../DECISIONS.md), [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md)).
> Ҳамаи қадамҳои зер дар доираи **як** `company_id` рух медиҳанд.

---

## 4. Trigger (Оғозгар)

Workflow метавонад аз якчанд нуқта оғоз шавад (ҳама ба ҳолати `Lead.new` меоранд):

| # | Trigger | Manba (source) | Actor | Натиҷа |
|---|---|---|---|---|
| T1 | Форма аз public catalog/website | `website` | Public visitor | `Lead(new, assigned_to=NULL)` + event `lead.created` |
| T2 | Занги воридотӣ / walk-in дастӣ ворид | `call` / `walk_in` | Sales Manager | `Lead(new)` |
| T3 | Excel/CSV import | `import` | Company Admin | Batch `Lead(new)` (ниг. [`../03-domains/imports-exports.md`](../03-domains/imports-exports.md)) |
| T4 | Referral / partner | `referral` / `partner` | Sales Manager | `Lead(new)` |

> **Idempotency дар intake:** T1 бо `Idempotency-Key` (form submit) ва dedupe (BR-CRM-08)
> ҳимоя мешавад, то refresh/double-submit Lead-и такрорӣ насозад. T3 бо
> `import_row_hash` deдуп мекунад.

---

## 5. Preconditions (Пешшартҳо)

Барои ба охир расидани тамоми воронка (то Contract), инҳо бояд мавҷуд бошанд:

- **Company** фаъол, subscription фаъол (ниг. [`../03-domains/subscriptions.md`](../03-domains/subscriptions.md)); дар ҳолати `past_due` — read-only gate метавонад фурӯшро манъ кунад (Open Question OQ-SUB-2).
- Ҳадди аққал як **Pipeline** бо `is_default_entry` stage (BR-CRM-02).
- Барои convert: субъект **PII-и минималӣ** дорад (ном + ҳадди аққал як контакт: phone **ё** email).
- Барои Booking: **Unit** мавҷуд, дар ҳолати `available` (ниг. [`../03-domains/properties.md`](../03-domains/properties.md), [`../05-data/status-transitions.md`](../05-data/status-transitions.md)); Unit ба **Price list**-и фаъол вобаста.
- Барои Contract: **шаблони Contract**-и фаъол, Client бо реквизитҳои ҳатмӣ, Booking-и валид (non-expired) ё Unit-и `available`.
- Иҷозатҳо (§9) барои ҳар қадам мавҷуд.

---

## 6. States (Ҳолатҳо — намуди умумии cross-domain)

Ҳар домен state-и худро дорад; ин ҷадвал онҳоро **ҳамоҳанг** нишон медиҳад. Манбаи
расмии transition: [`../05-data/status-transitions.md`](../05-data/status-transitions.md).

| Домен | Entity | Ҳолатҳои марбут ба workflow |
|---|---|---|
| CRM | `Lead.status` | `new → working → (nurturing) → won \| lost` |
| Clients | `Client.status` | `active` (пас аз convert), `archived` |
| Properties | `Unit.status` | `available → held(booked) → reserved(contracted) → sold` |
| Bookings | `Booking.status` | `pending → active → (expired \| cancelled \| converted)` |
| Approvals | `DiscountRequest.status` | `pending → approved \| rejected \| cancelled` |
| Contracts | `Contract.status` | `draft → pending_approval? → active → (completed \| terminated)` |
| Payments | `PaymentSchedule.status` | `draft → active → (completed \| defaulted)` |

**Ҳолати "Won" дар воронка** = `Lead.status=won` + `Lead.client_id` сет шуда (атомӣ).
**Ҳолати "Sale"** (фурӯши амалишуда) = `Contract.status=active` + `PaymentSchedule.status=active`.

> **Диаграммаи sequence + state**: [`./diagrams/lead-to-sale.mmd`](../diagrams/lead-to-sale.mmd)
> (аз intake то activation-и Contract, бо swimlane барои ҳар домен ва gate-ҳо).

---

## 7. Steps (Қадамҳо — рақамгузошташуда)

Ҳар қадам: **domain**, **амал**, **event(-ҳо)**, **иҷозат** (номи пурра §9).

### Марҳилаи A — Воронкаи CRM (Lead lifecycle)

1. **Intake — сохтани Lead.** `[CRM]` Lead бо `status=new`, `stage=default_entry`,
   `assigned_to=NULL` сохта мешавад. Dedupe (BR-CRM-08) ва consent capture (BR-CRM-11).
   → event **`lead.created`**. *Perm:* `crm.lead.create` (ё public intake).

2. **Auto-assignment.** `[CRM/System]` `LeadAssignmentRule` → owner таъин мешавад
   (round-robin/load-balanced). → **`lead.assigned`**. SLA-и аввалин тамос оғоз
   (`next_action_at = created_at + stage.sla_hours`). *Perm:* system ё `crm.lead.assign`.

3. **Qualification & activities.** `[CRM]` Sales Manager занг/вохӯрӣ сабт мекунад
   (ниг. [`../03-domains/crm.md`](../03-domains/crm.md) §activities); `stage` пеш меравад
   `contacted → qualified → meeting → proposal → negotiation`. Ҳар гузариш →
   **`lead.stage_changed`** + `LeadStatusHistory`. `first_contacted_at` дар аввалин
   тамос сет мешавад (first-response SLA). *Perm:* `crm.lead.update`, `crm.lead.transition`.

4. **Interest capture.** `[CRM]` менеҷер `interest` (project/unit_type/budget) сабт
   мекунад; метавонад Unit-и мушаххасро аз [`../03-domains/properties.md`](../03-domains/properties.md)
   (chessboard) ҳамчун "interested unit" пайваст кунад (ҳанӯз hold нест). *Perm:* `crm.lead.update`.

### Марҳилаи B — Convert (марзи CRM → Clients)

5. **Convert Lead → Client (атомӣ).** `[CRM → Clients]` вақте qualification тамом:
   - Client сохта/муттаҳид мешавад (агар аллакай Client бо ҳамон phone/email → link, на такрор).
   - `Lead.client_id`, `Lead.converted_at` сет; `Lead.status = won` (**terminal**, BR-CRM-04, BR-CRM-06).
   - Ҳамаи фаъолият/консент ба Client интиқол/пайваст мешавад.
   - → event-ҳо **`lead.converted`** ва **`client.created`** (дар **як** транзаксия/outbox).
   *Perm:* `crm.lead.convert` (+ implicit `clients.client.create`).
   > **Атомӣ:** convert ва `won` дар як DB transaction; агар Client fail кунад,
   > Lead **won намешавад** (rollback). Ниг. §11.

### Марҳилаи C — Booking (soft-hold-и Unit)

6. **Сохтани Booking (hold).** `[Bookings → Properties]` барои Client роҳи Unit:
   - `SELECT ... FOR UPDATE` рӯи Unit + optimistic `row_version` (ниг. [`../DECISIONS.md`](../DECISIONS.md) — booking/stock locking).
   - Санҷиши `Unit.status = available` ва набудани booking-и фаъоли overlap.
   - `Booking(pending→active)`, `Unit.status = held`, `expires_at = now + hold_ttl`.
   - → event **`booking.created`** (+ `unit.status_changed`). *Perm:* `bookings.booking.create`.
   > Тафсилот (TTL, overlap, expiry sweep) → [`../03-domains/bookings.md`](../03-domains/bookings.md).

7. **Нархгузорӣ (pricing snapshot).** `[Bookings/Pricing]` нархи ҷорӣ аз price list
   **snapshot** мешавад ба Booking (`base_price`, `currency` — TJS default/USD, **Decimal**,
   ниг. [`../DECISIONS.md`](../DECISIONS.md) — money). Тахфифи дархостшуда ҳисоб мешавад. *Perm:* `bookings.booking.update`.

### Марҳилаи D — Discount approval (gate, шартӣ)

8. **Gate DA — тасдиқи тахфиф.** `[Approvals]` **агар** `discount_pct > threshold`-и нақш:
   - `DiscountRequest(pending)` сохта → event **`discount.requested`** + notification ба Approver.
   - Approver `approved`/`rejected` → **`discount.approved`** / **`discount.rejected`**.
   - Матритса ва threshold → [`../03-domains/approvals.md`](../03-domains/approvals.md).
   *Perm:* дархост `bookings.discount.request`; тасдиқ `approvals.discount.approve`.
   > Агар `discount_pct ≤ threshold` → **auto-approved** (gate гузаранда, бе қадами дастӣ).
   > **Contract фаъол намешавад** то тахфиф тасдиқ (§Gate дар қадами 10).

### Марҳилаи E — Contract (санади ҳуқуқӣ)

9. **Таҳияи Contract (draft).** `[Contracts]` аз Booking + Client + Unit + нарх/тахфиф
   `Contract(draft)` сохта мешавад (шаблони фаъол, бандҳо, jadwali пешниҳодии пардохт).
   → event **`contract.drafted`**. *Perm:* `contracts.contract.create`.

10. **Тасдиқ/имзо ва фаъолсозӣ.** `[Contracts → Bookings → Properties]`:
    - Санҷиши gate: тахфиф тасдиқ (агар лозим), Client реквизитҳо пур, Booking non-expired.
    - `Contract.status = active`; `Booking.status = converted`; `Unit.status = reserved`.
    - → event **`contract.activated`** (+ `booking.converted`, `unit.status_changed`).
    *Perm:* `contracts.contract.activate` (метавонад gate-и худ дошта бошад — Head/Director).

### Марҳилаи F — Payments & Sale (амалишавӣ)

11. **Тавлиди payment schedule.** `[Payments]` аз бандҳои Contract `PaymentSchedule`
    + `Installment[]` (Decimal, currency-aware) сохта, `status=active`. →
    **`payment_schedule.created`**. *Perm:* system/`payments.schedule.generate`.

12. **Аввалин пардохт (first installment / prepayment).** `[Payments]` Cashier пардохтро
    сабт мекунад → **immutable payment ledger** (ниг. [`../DECISIONS.md`](../DECISIONS.md) — ledger)
    + Receipt. → **`payment.recorded`**, **`receipt.issued`**. *Perm:* `payments.payment.record`.
    > **Ин лаҳза = "Sale" (фурӯши амалишуда)** аз нигоҳи ҳисобот: Contract фаъол + schedule
    > фаъол + аввалин cash-in. Unit метавонад ба `sold` гузарад мувофиқи қоидаи Company
    > (дарҳол ё пас аз пардохти пурра — Open Question OQ-PAY-1).

13. **Portal onboarding (ихтиёрӣ, паралел).** `[Clients]` Client → **Customer** (phone+OTP
    access) → portal-и худро (Contract, jadwali пардохт, receipt) мебинад.
    → **`customer.invited`**. *Perm:* `clients.customer.invite`.

> **Роҳи Lost (дар ҳама қадамҳои A–D):** Sales Manager метавонад Lead-ро `lost` кунад
> (BR-CRM-05, `lost_reason_id` ҳатмӣ) → **`lead.lost`**. Агар Booking-и фаъол мавҷуд →
> он бояд аввал `cancelled` шавад (Unit → `available`). Ниг. §10, §11.

---

## 8. Events (Event contract-ҳо)

Модели умумии event (outbox/domain events, at-least-once) → [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md);
realtime push → [`../06-api/websocket-events.md`](../06-api/websocket-events.md).

| Event | Publisher | Payload (муҳим) | Consumer-ҳои асосӣ |
|---|---|---|---|
| `lead.created` | CRM | `lead_id, company_id, source, utm` | Assignment, Scoring, Analytics |
| `lead.assigned` | CRM | `lead_id, assigned_to, rule_code` | Notifications, SLA |
| `lead.stage_changed` | CRM | `lead_id, from_stage, to_stage, actor` | Analytics, SLA, Audit |
| `lead.converted` | CRM | `lead_id, client_id, actor` | Clients, Analytics, Notifications |
| `lead.lost` | CRM | `lead_id, lost_reason, actor` | Analytics, Booking-cancel (агар лозим) |
| `client.created` | Clients | `client_id, from_lead_id?` | Portal, Analytics |
| `booking.created` | Bookings | `booking_id, unit_id, client_id, expires_at` | Properties, Notifications, SLA |
| `unit.status_changed` | Properties | `unit_id, from, to, cause_ref` | Chessboard(realtime), Catalog, Analytics |
| `discount.requested` | Approvals | `request_id, booking_id, pct, requested_by` | Notifications(Approver) |
| `discount.approved` / `discount.rejected` | Approvals | `request_id, decided_by, reason` | Bookings/Contracts, Notifications |
| `contract.drafted` | Contracts | `contract_id, booking_id, client_id` | Documents, Notifications |
| `contract.activated` | Contracts | `contract_id, unit_id, client_id` | Payments(schedule gen), Properties, Analytics |
| `payment_schedule.created` | Payments | `schedule_id, contract_id, installments_count` | Notifications, Analytics |
| `payment.recorded` | Payments | `payment_id, schedule_id, amount, currency` | Finance ledger, Receipts, Analytics |
| `receipt.issued` | Payments | `receipt_id, payment_id` | Documents, Portal |
| `customer.invited` | Clients | `customer_id, channel` | Notifications(SMS OTP) |

> **Idempotency-и consumer:** ҳар event `event_id` (UUID) дорад; consumer бо
> `processed_events(event_id)` дубораро рад мекунад (at-least-once → effectively-once).
> Хабарномаҳо → матритса: [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md).

---

## 9. Permissions (Иҷозатҳо)

Формат `domain.action`, RBAC + scope (company/branch/project/own) — сарчашма:
[`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).

| Қадам | Permission | Scope-и маъмулӣ |
|---|---|---|
| 1 Intake (дастӣ) | `crm.lead.create` | project/own |
| 1 Intake (public) | — (unauthenticated, rate-limited) | — |
| 2 Assign / reassign | `crm.lead.assign` | branch (self-serve: own) |
| 3 Stage transition | `crm.lead.transition`, `crm.lead.update` | own/project |
| 5 Convert | `crm.lead.convert` (+ `clients.client.create`) | own/project |
| 6 Booking (hold) | `bookings.booking.create` | project |
| 8 Discount request | `bookings.discount.request` | own |
| 8 Discount approve | `approvals.discount.approve` | branch/company |
| 9 Contract draft | `contracts.contract.create` | project |
| 10 Contract activate | `contracts.contract.activate` | branch/company (gate) |
| 11 Schedule generate | `payments.schedule.generate` | system/company |
| 12 Record payment | `payments.payment.record` | branch (Cashier) |
| 13 Customer invite | `clients.customer.invite` | project |

> **Segregation of duties (SoD):** касе ки тахфифро **дархост** мекунад набояд ҳамонро
> **тасдиқ** кунад (`requested_by ≠ approved_by`); касе ки Contract-ро таҳия мекунад
> метавонад аз касе ки activate мекунад фарқ кунад (танзими Company). Ниг.
> [`../08-security/threat-model.md`](../08-security/threat-model.md).

---

## 10. Validation (Санҷишҳо)

**Intake / Convert**
- Ном + ҳадди аққал як контакт (phone **ё** email) ҳатмӣ пеш аз convert.
- `phone_normalized` (E.164, +992…) ва `email_normalized` — dedupe key (BR-CRM-08).
- Consent-и `processing` барои нигоҳдорӣ; `marketing_*` алоҳида (BR-CRM-11).
- Convert → Client бояд **атомӣ** `Lead.status=won` кунад; `won` бе `client_id` = инвариант вайрон
  (ниг. [`../05-data/invariants.md`](../05-data/invariants.md)).

**Booking**
- `Unit.status = available` дар лаҳзаи hold; overlap-и booking-и фаъол манъ.
- `expires_at > now`; TTL аз танзими Company.
- Нарх **snapshot** (Decimal, currency ∈ {TJS, USD}); float манъ.

**Discount / Approval**
- `0 ≤ discount_pct ≤ max_pct`-и нақш; аз threshold боло → `DiscountRequest` ҳатмӣ.
- `requested_by ≠ approved_by` (SoD).

**Contract**
- Шаблони фаъол; ҳамаи merge field-ҳои ҳатмӣ пур.
- Activate танҳо агар: тахфиф тасдиқ (агар лозим) + Booking non-expired (ё Unit available) + Client реквизити ҳатмӣ.

**Payment**
- Сумма > 0, currency = currency-и Contract; тақсими installment = ҷамъи Contract (tolerance = 0, ниг. [`../05-data/invariants.md`](../05-data/invariants.md)).
- Correction = **reversal (сторно)**, edit/delete-и пардохт манъ (ledger immutable).

---

## 11. Edge cases (Ҳолатҳои канорӣ)

| # | Ҳолат | Рафтори интизорӣ |
|---|---|---|
| E1 | Ду менеҷер як Unit-ро ҳамзамон hold мекунанд | `SELECT FOR UPDATE`+`row_version`: аввалин ғолиб; дуюм `409 unit_unavailable` (§12). |
| E2 | Convert, вале Client бо ҳамон phone аллакай мавҷуд | Link ба Client-и мавҷуд (на такрор); `lead.converted` бо `client_id`-и мавҷуд. |
| E3 | Lead аллакай `won`, менеҷер боз convert мекунад | No-op idempotent (ҳамон `client_id` бармегардад); транзисияи нав нест. |
| E4 | Booking пеш аз Contract expire мешавад | Sweep → `Booking.expired`, `Unit.available`; Contract draft → `409 booking_expired`, менеҷер rebook мекунад. |
| E5 | Discount рад мешавад | Booking мемонад, вале Contract activate намешавад то нарх ислоҳ/дархости нав. |
| E6 | Lead `lost` вале Booking-и фаъол дорад | Аввал Booking `cancelled` (Unit→available), баъд `lead.lost`; вагарна манъ (§10). |
| E7 | Client convert шуд, вале ҳеҷ гоҳ харид накард | Client `active` мемонад; Lead `won` мемонад (won = converted, на sold). |
| E8 | Duplicate Lead баъд аз convert ошкор | Merge ба survivor; агар яке аллакай `client_id` дорад → он survivor (BR-CRM-08). |
| E9 | Public intake spam/bot | Rate-limit + captcha/honeypot; Lead-и шубҳанок `new` вале flag; assignment ба held-queue (Open Question OQ-CRM-4). |
| E10 | Subscription `past_due` ҳангоми Contract activate | Gate метавонад блок кунад (OQ-SUB-2); Booking/Lead таъсир намебинанд. |

---

## 12. Failure / rollback (Шикаст ва бозгашт)

**Принсипи умумӣ:** ҳар гузариши байнидоменӣ ё **атомӣ дар як DB transaction**
(вақте як домен), ё бо **outbox + compensating action** (вақте якчанд домен + event).

| Нуқта | Навъи шикаст | Стратегия |
|---|---|---|
| Convert (5) | Client insert fail | Транзаксия rollback; `Lead.status` **won намешавад**; ягон event publish намешавад (outbox дар ҳамон tx). |
| Booking hold (6) | Unit аллакай held (race) | Rollback; `409 unit_unavailable`; ягон event; UI rebook пешниҳод. |
| Discount (8) | Approver вақт надод (SLA) | Escalation → нақши болотар; Booking held мемонад то `expires_at`. |
| Contract activate (10) | Booking expired байни draft ва activate | Rollback activate; `409 booking_expired`; compensating: rebook ё нав. |
| Schedule gen (11) | Ноҷуркунии ҷамъ (installments ≠ total) | Rollback; `422 schedule_mismatch`; Contract фаъол мемонад, schedule сохта намешавад; alert. |
| Payment (12) | Дубораи пардохт (retry) | `Idempotency-Key`: ҳамон payment бармегардад, ledger дубора не. |

**Compensating actions (сага-монанд):**
- Бекор кардани Contract-и фаъоли хато → `contract.terminated` + `Booking`/`Unit` бозгашт ба ҳолати қаблӣ (танҳо бо иҷозат + reason, audit).
- Reversal-и пардохт → сторно entry дар ledger (immutable), на delete.

> BuildHub **микросервис нест** (modular monolith), бинобар ин аксари гузаришҳои
> ҳамдомен **як ACID transaction**-анд; сага танҳо вақте event боиси кор дар домени
> дигар мешавад. Ниг. [`../04-architecture/modular-monolith.md`](../04-architecture/modular-monolith.md).

---

## 13. Idempotency / concurrency (Идемпотентӣ ва рақобат)

- **Idempotency-Key** барои ҳамаи unsafe repeatable ops: Booking create, Discount
  request, Contract activate, Payment record (ниг. [`../DECISIONS.md`](../DECISIONS.md),
  [`../06-api/errors.md`](../06-api/errors.md)). Дубораи ҳамон key → ҳамон натиҷа, side-effect не.
- **Optimistic locking (`row_version`)** дар Lead, Booking, Unit, Contract: mismatch →
  `409 conflict` (ниг. [`../06-api/errors.md`](../06-api/errors.md)).
- **Pessimistic `SELECT FOR UPDATE`** дар Unit ҳангоми booking hold ва stock/price
  snapshot (рақобатноктарин нуқта).
- **Event consumer idempotency:** `event_id` + `processed_events` (at-least-once → effectively-once).
- **Public intake dedupe:** `Idempotency-Key` (form) + normalized phone/email dedupe (BR-CRM-08).

Кодҳои хатои марбут (сарчашма [`../06-api/errors.md`](../06-api/errors.md)):
`409 unit_unavailable`, `409 booking_expired`, `409 conflict` (row_version),
`422 schedule_mismatch`, `403 sod_violation`, `429 rate_limited`.

---

## 14. Audit (Аудит)

Ҳар гузариши муҳим → **append-only `audit_log`** (ниг. [`../DECISIONS.md`](../DECISIONS.md) — audit)
бо: `actor, company, branch, role, action, entity_type, entity_id, old, new, reason,
request_id, ip, user_agent, ts, source`.

| Амал | `action` | `entity_type` |
|---|---|---|
| Convert | `lead.convert` | `Lead`/`Client` |
| Lost | `lead.lost` (+`lost_reason`) | `Lead` |
| Booking hold/cancel | `booking.create` / `booking.cancel` | `Booking` |
| Discount decision | `discount.approve` / `discount.reject` | `DiscountRequest` |
| Contract activate/terminate | `contract.activate` / `contract.terminate` | `Contract` |
| Payment record/reversal | `payment.record` / `payment.reverse` | `Payment` |

- CRM транзисияҳо **инчунин** `LeadStatusHistory` доранд (домен-локал, паралели audit).
- `reason` **ҳатмӣ** барои: Lost, discount reject, contract terminate, payment reversal.
- `request_id` тамоми занҷирро (Lead→Payment) пайваст мекунад (correlation/trace).

---

## 15. SLA (Вақтҳои хидматрасонӣ — байнимарҳилавӣ)

Арзишҳо **пешфарзи танзимшаванда**-и Company; манбаи расмии ниҳоӣ → Company settings
(ин ҷадвал = Assumption/пешфарз, ниг. §Open questions).

| Марҳила | SLA-и пешфарз | Ченак | Escalation |
|---|---|---|---|
| Аввалин тамос (new→contacted) | 2 соати корӣ | `first_contacted_at − created_at` | → Team Lead |
| Follow-up-и навбатӣ (working) | `stage.sla_hours` (пешфарз 24-48с) | `next_action_at` overdue | → Team Lead |
| Discount approval | 4 соати корӣ | `decided_at − requested_at` | → нақши болотар |
| Booking hold TTL | 48-72 соат (Company) | `expires_at` | auto-expire (system) |
| Contract draft→activate | 7 рӯз | `activated_at − drafted_at` | → Sales Head |

> **Assumption A-WF-1:** арзишҳои SLA пешфарзанд ва бояд аз ҷониби ҳар Company танзим
> шаванд; "соати корӣ" тақвими корӣ/минтақаи вақт (Asia/Dushanbe) талаб мекунад — ниг.
> [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

---

## 16. Acceptance (Меъёрҳои қабул)

Workflow "тайёр" ҳисобида мешавад агар:

- [ ] **AC-1.** Public intake (T1) Lead-и `new, unassigned` месозад, `lead.created` publish, dedupe кор мекунад, rate-limit фаъол.
- [ ] **AC-2.** Auto-assignment owner таъин ва `next_action_at` (SLA) сет мекунад; overdue sweep escalation месозад.
- [ ] **AC-3.** Convert **атомӣ**: Client сохта + `Lead.status=won` + `client_id` дар як транзаксия; шикасти яке → rollback-и пурра (E-тест).
- [ ] **AC-4.** `won` бе `client_id` ҳеҷ гоҳ пойдор намешавад (инвариант, ниг. [`../05-data/invariants.md`](../05-data/invariants.md)).
- [ ] **AC-5.** Ду hold-и ҳамзамон рӯи як Unit → танҳо яке муваффақ; дигар `409 unit_unavailable` (concurrency-тест).
- [ ] **AC-6.** Тахфифи болои threshold бе `approvals.discount.approve` → Contract activate намешавад; SoD (`requested_by≠approved_by`) риоя мешавад.
- [ ] **AC-7.** Booking-и expired ҳангоми activate → `409 booking_expired`; Unit озод; менеҷер rebook карда метавонад.
- [ ] **AC-8.** `contract.activated` → `payment_schedule.created` (installments = total, tolerance 0); аввалин пардохт ledger-и immutable + receipt месозад.
- [ ] **AC-9.** Ҳар `Idempotency-Key`-и такрорӣ (booking/discount/contract/payment) side-effect-и дубора намесозад.
- [ ] **AC-10.** Ҳамаи гузаришҳо дар `audit_log` бо `request_id`-и ягона (correlation) пайдо мешаванд; `reason` дар Lost/reject/terminate/reverse ҳатмӣ.
- [ ] **AC-11.** Lost бо Booking-и фаъол то cancel манъ; пас аз cancel Unit→available.
- [ ] **AC-12.** Ҳамаи query-ҳо tenant-scoped; ягон cross-tenant reach (тест бо ду Company).

---

## 17. Open questions (Саволҳои кушода)

Сарчашмаи ягона: [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

- **OQ-WF-1.** "Sale" расман кай ба ҳисоб меравад — фаъолшавии Contract, аввалин пардохт,
  ё пардохти пурра? (ба ҳисобот/dashboard таъсир мекунад). → OQ-PAY-1.
- **OQ-WF-2.** `Unit.status` кай `held → sold` мешавад — дарҳол пас аз Contract activate ё
  пас аз пардохти пурра? (Company-specific?).
- **OQ-WF-3.** Оё Company-и `subscription=past_due` метавонад Contract activate кунад
  (hard-gate ё warn)? → OQ-SUB-2.
- **OQ-WF-4.** Тартиби "working" stage-ҳо оё бояд қатъӣ (forward-only) бошад ё skip иҷозат
  (ҳозир skip иҷозат, back иҷозат — BR-CRM-03)?
- **OQ-WF-5.** SLA "соати корӣ" — тақвим/таътил/минтақаи вақти ҳар Company чӣ гуна танзим мешавад?

## 18. Assumptions (Фарзияҳо)

Сарчашмаи ягона: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md).

- **A-WF-1.** Convert **ҳамеша** `Lead.status=won` месозад (won = converted-to-client, на sold).
- **A-WF-2.** Як Lead → як Client (агар мавҷуд бошад — link, на такрор); як Client метавонад якчанд Booking/Contract дошта бошад.
- **A-WF-3.** Booking пеш аз Contract ҳатмӣ нест дар модел, вале **тавсияшаванда**-и workflow; Contract метавонад аз Unit-и `available` мустақим (бе Booking) сохта шавад (Company setting).
- **A-WF-4.** Discount approval танҳо вақте тахфиф аз threshold боло; вагарна auto-approved.
- **A-WF-5.** Payment schedule аз бандҳои Contract ба таври детерминистӣ тавлид мешавад (recompute-and-diff, на дастӣ).

---

## Cross-links (Пайвандҳо)

- Домен CRM: [`../03-domains/crm.md`](../03-domains/crm.md) · Clients: [`../03-domains/clients.md`](../03-domains/clients.md) · Bookings: [`../03-domains/bookings.md`](../03-domains/bookings.md) · Approvals: [`../03-domains/approvals.md`](../03-domains/approvals.md) · Contracts: [`../03-domains/contracts.md`](../03-domains/contracts.md) · Payments: [`../03-domains/payments.md`](../03-domains/payments.md) · Properties: [`../03-domains/properties.md`](../03-domains/properties.md)
- Данные: [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) · [`../05-data/status-transitions.md`](../05-data/status-transitions.md) · [`../05-data/invariants.md`](../05-data/invariants.md)
- API/Events: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) · [`../06-api/errors.md`](../06-api/errors.md) · [`../06-api/websocket-events.md`](../06-api/websocket-events.md) · [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md)
- Product: [`../02-product/user-roles.md`](../02-product/user-roles.md) · [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md) · [`../02-product/business-rules.md`](../02-product/business-rules.md) · [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)
- Security/Decisions: [`../08-security/threat-model.md`](../08-security/threat-model.md) · [`../DECISIONS.md`](../DECISIONS.md) · [`../GLOSSARY.md`](../GLOSSARY.md)
- Диаграмма: [`./diagrams/lead-to-sale.mmd`](../diagrams/lead-to-sale.mmd)
