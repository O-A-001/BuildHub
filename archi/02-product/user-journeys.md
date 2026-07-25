# BuildHub — User Journeys (сафарҳои корбар)

> Ин ҳуҷҷат сафарҳои асосии корбарро **қадам ба қадам** (бо **рол**, **экран/app** ва **амали система**) тасвир мекунад.
> Он **қоидаҳои бизнесро таъриф намекунад** — қоидаҳо дар [business-rules.md](./business-rules.md) (BR-XXX) ҳастанд ва аз ин ҷо танҳо **link** мешаванд.
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md). Нақшҳо → [user-roles.md](./user-roles.md). Иҷозатҳо → [permissions-matrix.md](./permissions-matrix.md).

---

## 1. Purpose (мақсад)

Барои developer, QA, designer ва product як **манбаи ягона**-и он ки корбар воқеан чиро мекунад, дар кадом экран, бо кадом иҷозат ва система дар ҳар қадам чӣ рӯй медиҳад. Сафарҳо **end-to-end** ҳастанд ва домейнҳоро (CRM → Sales → Contracts → Payments → Portal → Operations) мепайванданд.

Ин ҳуҷҷат:
- сарҳадди экранҳо ва app-ҳоро (web-dashboard / customer-portal / public-website / super-admin) равшан мекунад;
- нуқтаҳои permission-check, event ва audit-ро дар ҷараён нишон медиҳад;
- alternate flow, edge case ва failure-и ҳар сафарро сабт мекунад;
- acceptance criteria-и ҷараёнро медиҳад, ки барои E2E-тест истифода шавад.

## 2. Scope (доира)

**Дар доира (Phase 1 / MVP):**
- J-01 Lead → Sale (воронкаи пурраи фурӯш)
- J-03 Accountant — қайди пардохт (payment) + receipt + reversal (сторно)
- J-04 Customer Portal (харидор)

**Дар доира, вале Phase 2 (Operations) — ин ҷо тавсиф шуда, дар MVP нест (Assumption, поён нигар):**
- J-02 Foreman — ҳисоботи ҳаррӯза (ежедневный отчёт прораба)
- J-05 Procurement — таъминот/харид (снабжение)

**Берун аз доира:** AI-иловаҳо, ecosystem/marketplace, mortgage, own payment gateway, BIM — нигар [../13-future/](../13-future/).

> **Assumption A-UJ-1:** J-02 (foreman) ва J-05 (procurement) ба домейнҳои Operations (Tasks, Materials, Warehouse/Stock, Suppliers) вобастаанд, ки **entity-ҳои пурраашон ҳанӯз дар [../05-data/entity-catalog.md](../05-data/entity-catalog.md) финалӣ нашудаанд**. Қадамҳо дар ин ҷо бо ҳамин фаҳмиш навишта шудаанд ва ҳангоми финалии Operations бознигарӣ мешаванд. → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)

## 3. Conventions (тарзи хондан)

Ҳар сафар як **jadval-и қадамҳо** дорад бо сутунҳо:

| Сутун | Маъно |
|---|---|
| **#** | рақами қадам |
| **Actor** | рол ([user-roles.md](./user-roles.md)) ё `System` (Celery/signal) |
| **App / Screen** | яке аз app-ҳои monorepo + номи экран |
| **Амал** | корбар чӣ мекунад |
| **Система** | backend чӣ мекунад (validation, DB, event, audit) |
| **Ref** | BR-XXX / permission / endpoint / event-и вобаста |

**App-ҳо (аз monorepo):**
- `web-dashboard` — панели дохилии кормандони ширкат.
- `customer-portal` — кабинети харидор (Customer).
- `public-website` — каталоги оммавӣ + гирифтани lead (бе логин).
- `super-admin` — идораи платформа (танҳо BuildHub staff, cross-tenant, нигар BR-001 истисно).

**Аломатҳо:** `[MVP]` = Phase 1, `[Ops]` = Phase 2 (Operations), `⚠` = failure/edge, `→ event` = domain event.

---

## 4. Актёрон (актёрони асосии сафарҳо)

| Рол (код) | Тоҷикӣ / RU | Дар кадом сафар |
|---|---|---|
| `sales_manager` | менеҷери фурӯш (менеджер по продажам) | J-01 |
| `sales_head` | сардори шӯъбаи фурӯш (РОП) | J-01 (discount approval) |
| `accountant` | муҳосиб (бухгалтер) | J-01, J-03 |
| `cashier` | хазинадор (кассир) | J-03 (Assumption: метавонад ба accountant ҳамроҳ шавад) |
| `foreman` | прораб | J-02 |
| `procurement` | таъминотчӣ (снабженец) | J-05 |
| `company_admin` | админи ширкат | ҳама (setup, approval fallback) |
| `Customer` | харидор (клиент бо portal access) | J-04 |
| `Lead` (аноним) | боздидкунандаи потенсиалӣ | J-01 (қадами 1) |

> Нақшҳои дақиқ ва иҷозатҳо → [user-roles.md](./user-roles.md) + [permissions-matrix.md](./permissions-matrix.md). Агар дар ин ҷо ва он ҷо номувофиқат бошад — **permissions-matrix.md манбаи ҳақиқат аст**.

---

## 5. J-01 — Lead → Sale [MVP] (аз контакт то фурӯш)

**Ҳадаф:** боздидкунандаи каталоги оммавӣ → Lead → Client → Booking → Contract → Payments → **Unit sold** → Customer.

**Домейнҳо:** Public catalog → CRM → Sales/Booking → Contracts → Payments → Portal.
**Preconditions:** ширкат (Company) фаъол; Project → Building → Block → Entrance → Floor → Unit сохта ва нархгузорӣ шуда ([../05-data/entity-catalog.md](../05-data/entity-catalog.md)); ҳадди камаш як `unit.status = available`.

### 5.1 Диаграммаи ҳолати Unit дар ин сафар

```
available ──book──▶ booked ──contract signed──▶ contracted ──payments+deed──▶ sold
   ▲                  │                              │
   └──expiry/cancel───┘                              └──contract cancelled──▶ available
```
> Enum ва гузаришҳои расмӣ → [../05-data/status-transitions.md](../05-data/status-transitions.md). Ин ҷо танҳо намуди сафар.

### 5.2 Қадамҳо

| # | Actor | App / Screen | Амал | Система | Ref |
|---|---|---|---|---|---|
| 1 | Lead (аноним) | `public-website` / Каталог + Chessboard-и оммавӣ | Проектро мебинад, unit-ро интихоб мекунад, форми «Даромади зада» (заявка) пур мекунад: ном, телефон, unit_id | Rate-limit + captcha; сатри `Lead` бо `company_id`-и проект сохта мешавад; статус `new` | `crm.lead.create` (public) · BR-070 · → `lead.created` |
| 2 | System | — | — | Notification ба `sales_manager` (навбати lead); SLA-таймер оғоз | [notification-matrix.md](./notification-matrix.md) |
| 3 | `sales_manager` | `web-dashboard` / Leads inbox | Lead-и навро мекушояд, занг мезанад | — (танҳо хониш) | perm `crm.lead.view` |
| 4 | `sales_manager` | `web-dashboard` / Lead → Activities | **Activity** сабт мекунад (занг/вохӯрӣ/қайд); статуси lead-ро `contacted`→`qualified` мекунад | `Activity` сохта; статус нав дар audit | `crm.activity.create` · → `activity.logged` |
| 5 | `sales_manager` | `web-dashboard` / Lead → «Табдил ба Client» | Lead-ро **qualify** ва ба **Client** табдил медиҳад (шахс/ташкилот, ҳуҷҷатҳо) | `Client` сохта, ба Lead пайваст; дубликат аз рӯи телефон санҷида мешавад | BR-070, BR-072 · → `client.created` |
| 6 | `sales_manager` | `web-dashboard` / Chessboard (шахматка) | Unit-и `available`-ро интихоб → **«Брон кардан»** | Санҷиш: unit озод? дигар active booking нест? (`SELECT FOR UPDATE` + `row_version`); `Booking(status=active, expires_at)` сохта; `unit.status=available→booked` | BR-030, BR-031, BR-034 · `sales.booking.create` · → `booking.created`, `unit.status_changed` |
| 7 | System | — | — | Таймери expiry (Celery Beat); notification ба Client (agar тел. тасдиқ) ва manager | BR-032 · [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) |
| 8 | `sales_manager` | `web-dashboard` / Booking → Discount | Нархро бо **discount** пешниҳод мекунад | Агар `discount ≤ threshold` → худкор қабул. Агар `>` → `DiscountApproval(status=pending)`, booking қулф барои contract | BR-040, BR-042 · `sales.discount.request` · → `discount.requested` |
| 9 | `sales_head` | `web-dashboard` / Approvals | Дархости discount-ро **тасдиқ/рад** мекунад | Approve/reject бо `reason`; audit-и ҳатмӣ; notification ба manager | BR-041 · `sales.discount.approve` · → `discount.approved`/`rejected` |
| 10 | `sales_manager` | `web-dashboard` / Booking → «Сохтани Contract» | Contract месозад (нарх, шартҳо, харидор=Client) | `Contract(status=draft)`; нарх аз booking/discount-и тасдиқшуда қулф; booking→contract пайванд | BR-050 · `contracts.contract.create` · → `contract.created` |
| 11 | `sales_manager` / `company_admin` | `web-dashboard` / Contract → Payment schedule | **Ҷадвали пардохт** (график платежей) месозад: пешпардохт + қисматҳо | Санҷиш: **Σ installments = contract.total** (BR-063); валюта/Decimal | BR-022, BR-063 · `contracts.schedule.create` |
| 12 | `sales_manager` | `web-dashboard` / Contract → «Ба имзо» | Ҳолати `draft→pending_signature`; чоп/PDF | Snapshot-и шартҳо; ҳуҷҷат ба object storage (signed URL, авторизатсия пеш аз signing) | BR-081 · `contracts.contract.submit` |
| 13 | `Customer`/`Client` + `sales_manager` | офлайн + `web-dashboard` | Имзо; manager «Signed» мезанад (+ scan) | `pending_signature→signed`; аз ин лаҳза **contract immutable** (танҳо amendment/cancel) | **BR-051** · → `contract.signed` |
| 14 | System | — | — | Ба Client дастрасии **Customer Portal** дода мешавад → ӯ акнун **Customer** аст | BR-071 · → `customer.access_granted` |
| 15 | `accountant`/`cashier` | `web-dashboard` / Payments (нигар **J-03**) | Пешпардохт ва пардохтҳоро қайд мекунад | нигар J-03 | BR-060..065 |
| 16 | System | — | — | Вақте ки шартҳои «фурӯхта» иҷро шуд (пурра пардохт ± акт/шаҳодатнома) — `unit.status=contracted→sold`; `Sale` сабт | **BR-033**, BR-052 · → `unit.sold`, `sale.completed` |

### 5.3 Alternate / edge flows

- **AF-1 (booking expiry):** дар қадами 6–13 агар `expires_at` гузарад ва contract имзо нашуда бошад → `booking.status=active→expired`, `unit.status=booked→available`, notification. Manager метавонад аз нав брон кунад. → BR-032.
- **AF-2 (rebooking race):** ду manager ҳамзамон як unit-ро брон мекунанд → танҳо якум муваффақ; дуюм `409 unit_not_available`. → BR-030, BR-034.
- **AF-3 (discount rejected):** қадами 9 рад шуд → manager нархро бознигарӣ ё дархости нав. Contract бе тасдиқ **сохта намешавад**.
- **AF-4 (lead lost):** ҳар лаҳза то Booking — статус `lost` бо сабаб; unit озод мемонад.
- **AF-5 (contract cancelled пеш аз sold):** `signed→cancelled/terminated` бо сабаб ва approval → `unit.status→available`; пардохтҳо тавассути **reversal** баргардонида мешаванд (BR-060), сабтҳо пок карда **намешаванд**.

### 5.4 Failure scenarios (⚠)

| # | Ҳолат | Рафтори система |
|---|---|---|
| F-1 | Дубликати lead (як телефон) | Пешниҳоди merge; сохтани lead-и такрорӣ манъ нест, вале дубликат аломатгузорӣ мешавад |
| F-2 | Cross-tenant: manager unit-и ширкати дигарро дидан хост | `404`/`403`; tenant scope; **CRITICAL** — BR-001 |
| F-3 | Optimistic lock: `row_version` номувофиқ ҳангоми booking/discount | `409 stale_object`, refresh лозим — BR-034 |
| F-4 | Payment schedule Σ ≠ total | `422 schedule_sum_mismatch` — BR-063 |
| F-5 | Дастрасии portal пеш аз signed contract | манъ; portal-access танҳо баъди BR-071 |

### 5.5 Permissions ламсшуда
`crm.lead.view/create`, `crm.activity.create`, `crm.client.create`, `sales.booking.create`, `sales.discount.request/approve`, `contracts.contract.create/submit/sign`, `contracts.schedule.create`, `payments.payment.create`. → [permissions-matrix.md](./permissions-matrix.md).

### 5.6 Acceptance criteria (J-01)
- [ ] Lead аз public-website сохта мешавад бе логин ва ба `company_id`-и дуруст мечаспад.
- [ ] Unit-ро **фақат як** active booking дошта метавонад (BR-030) — санҷиши race бо тест.
- [ ] Discount аз threshold боло **бе approval** ба contract нарасидан кафолат дода мешавад.
- [ ] Баъди `signed` ҳама майдонҳои шартӣ read-only (BR-051).
- [ ] Пас аз шартҳои фурӯш `unit.status=sold` ва booking нав ғайриимкон (BR-033).
- [ ] Ҳар гузариши ҳолат дар [audit_log](../08-security/threat-model.md) сабт.

---

## 6. J-03 — Accountant: қайди пардохт [MVP] (регистрация оплаты)

**Ҳадаф:** муҳосиб пардохти воридшударо аз рӯи ҷадвали пардохти contract қайд мекунад, receipt (квитанция) месозад ва ҳангоми хато онро тавассути **reversal (сторно)** ислоҳ мекунад — **на edit/delete**.

**Preconditions:** Contract `signed` + Payment schedule мавҷуд; харидор пул дод (нақд/бонк/интиқол).

### 6.1 Қадамҳо

| # | Actor | App / Screen | Амал | Система | Ref |
|---|---|---|---|---|---|
| 1 | `accountant` | `web-dashboard` / Contract → Payments | Contract-ро мекушояд, installment-и пардохтшавандаро мебинад | Хониш; tenant scope | perm `payments.payment.view` |
| 2 | `accountant` | Payments → «Пардохти нав» | Маблағ, валюта (TJS default/USD), сана, тарзи пардохт (нақд/бонкӣ/карт), installment_id | Форм; маблағ **Decimal**; **Idempotency-Key** аз client | BR-022, BR-062 |
| 3 | `accountant` | Payment form → «Сабт» | Тасдиқ мекунад | Санҷиш: contract `signed`/`active` (на cancelled) — BR-064; маблағ > 0; installment ба ҳамин contract; `Payment(status=confirmed)` **immutable** сабт; ledger-entry | **BR-060, BR-061, BR-064** · `payments.payment.create` · → `payment.recorded` |
| 4 | System | — | — | Тавозуни ҷадвал нав; агар пурра пардохт → сигнали ба Sales (шарти `sold`); notification ба Customer | → `payment.recorded`, `schedule.updated` · [notification-matrix.md](./notification-matrix.md) |
| 5 | `accountant` | Payment → «Receipt» | Receipt (квитанция) чоп/PDF | Рақами receipt аз sequence-и ширкат (ягона, gap-checked); PDF ба object storage | BR-065 · → `receipt.issued` |
| 6 | System | — | — | Receipt ба Customer Portal намоён (J-04) | BR-071 |

### 6.2 Reversal (сторно) — ислоҳи хато

| # | Actor | App / Screen | Амал | Система | Ref |
|---|---|---|---|---|---|
| R-1 | `accountant` | Payment → «Сторно» | Payment-и хаторо интихоб, `reason`-и ҳатмӣ | Payment пок/таҳрир **намешавад**; сабти нави `Payment(type=reversal, amount=−X, reverses=<id>)` сохта | **BR-060** · `payments.payment.reverse` · → `payment.reversed` |
| R-2 | System | — | — | Тавозун барқарор; receipt-и аслӣ «reversed» аломат; audit бо actor+reason | BR-061, BR-080 |
| R-3 | `accountant` | Payments → «Пардохти нав» | Пардохти дурустро аз нав қайд | ҳамчун қадами 3 боло | BR-062 |

### 6.3 Failure / edge (⚠)
- **F-1 double-submit:** такрори «Сабт» бо ҳамон Idempotency-Key → ҳамон натиҷа, пардохти дубора **нест** (BR-062).
- **F-2 pardoxt bar contract-и cancelled:** `422 contract_not_payable` (BR-064).
- **F-3 overpayment:** маблағ > боқимонда → Assumption A-UJ-2: **иҷозат бо огоҳӣ** (overpayment ledger) — тасдиқ лозим → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **F-4 валютаи нодуруст:** пардохти USD ба contract-и TJS → танҳо бо курс/тасдиқ; default манъ, `422 currency_mismatch` (BR-022).
- **F-5 delete payment:** endpoint-и delete **вуҷуд надорад**; ягона роҳ reversal (BR-060, BR-061).

### 6.4 Permissions
`payments.payment.view/create/reverse`, `payments.receipt.issue`. Reversal метавонад иҷозати ҷудогона/сатҳи баландтар талаб кунад (Assumption) → [permissions-matrix.md](./permissions-matrix.md).

### 6.5 Acceptance criteria (J-03)
- [ ] Payment сохташуда read-only; UI тугмаи edit/delete надорад.
- [ ] Idempotency-Key такрори пардохтро пешгирӣ мекунад (тест).
- [ ] Reversal сабти нав месозад, аслро тағйир намедиҳад; тавозун дуруст.
- [ ] Receipt-рақамҳо ягона ва бе gap дар доираи ширкат.
- [ ] Ҳама амалҳо дар audit_log бо `reason` (барои reverse ҳатмӣ).

---

## 7. J-04 — Customer Portal [MVP] (кабинети харидор)

**Ҳадаф:** Customer contract, ҷадвали пардохт, тавозун ва ҳуҷҷатҳояшро мебинад, receipt-и пардохтро бор мекунад ё пардохтро эълон мекунад, notification мегирад.

**Preconditions:** Client **Customer** шуд (BR-071, баъди signed contract, J-01 қадами 14). Auth: **phone + OTP** (на password) → [../08-security/threat-model.md](../08-security/threat-model.md).

### 7.1 Қадамҳо

| # | Actor | App / Screen | Амал | Система | Ref |
|---|---|---|---|---|---|
| 1 | `Customer` | `customer-portal` / Login | Телефонро дохил → OTP-ро мегирад ва ворид мекунад | OTP rate-limited; JWT access+refresh (rotation); device/session сабт | [../08-security/threat-model.md](../08-security/threat-model.md) |
| 2 | `Customer` | `customer-portal` / Dashboard | Unit(ҳо), contract, тавозуни умумӣ, пардохти навбатӣ | **Танҳо** маълумоти ҳамин Customer; tenant + own-record scope | BR-001, BR-071 · scope `own-record` |
| 3 | `Customer` | Portal / Contract | Шартҳо + PDF-и contract-ро мебинад/боргирӣ | Signed URL баъди авторизатсия; read-only | BR-081 |
| 4 | `Customer` | Portal / Payment schedule | Ҷадвал: пардохтшуда/боқимонда/мӯҳлат | Ҳисоб аз ledger; real-time тавассути Channels (Assumption) | [../06-api/websocket-events.md](../06-api/websocket-events.md) |
| 5 | `Customer` | Portal / «Эълони пардохт» | Маблағ + scan-и квитансияи бонк бор мекунад | `PaymentClaim(status=pending)`; файл ба private bucket; **пардохти расмӣ не** то тасдиқи accountant | BR-060 · → `payment.claim_submitted` |
| 6 | `accountant` | `web-dashboard` / Payment claims | Даъворо бо receipt тасдиқ → J-03 қадами 3 | Payment расмӣ сохта; claim баста | BR-061 |
| 7 | System | — | — | Notification ба Customer: «пардохт тасдиқ шуд» + receipt дар portal | [notification-matrix.md](./notification-matrix.md) |

### 7.2 Alternate / edge (⚠)
- **F-1 cross-customer:** кӯшиши дидани contract-и каси дигар (ID иваз) → `404`, own-record scope, **BR-001**.
- **F-2 portal пеш аз sold:** Customer метавонад дар марҳилаи `signed`/`contracted` низ portal дошта бошад (дастрасӣ баъди signed, на baъди sold) — BR-071; ин ҷо фарқ муҳим: **portal-access ≠ unit sold**.
- **F-3 OTP brute force:** rate-limit + lockout; audit-и login → [../08-security/threat-model.md](../08-security/threat-model.md).
- **F-4 файли калон/хатарнок:** маҳдудияти андоза/навъ; virus scan = future (recommended) → [../13-future/](../13-future/).

### 7.3 Acceptance criteria (J-04)
- [ ] Customer **танҳо** маълумоти худро мебинад (тести cross-tenant + own-record).
- [ ] Ҳуҷҷат танҳо тавассути signed URL пас аз авторизатсия (BR-081).
- [ ] «Эълони пардохт» пардохти расмӣ намесозад то тасдиқи accountant (BR-060).
- [ ] Login танҳо phone+OTP; session/device идорашаванда.

---

## 8. J-02 — Foreman: ҳисоботи ҳаррӯза [Ops / Phase 2] (ежедневный отчёт прораба)

> **Assumption A-UJ-3:** Ин сафар ба домейни **Operations** (Projects execution, Tasks, Labor, Materials consumption) вобаста аст, ки **берун аз MVP** аст. Тавсиф барои пайвастагии ояндаи API дода мешавад; entity-ҳо дар [../05-data/entity-catalog.md](../05-data/entity-catalog.md) ҳанӯз финалӣ нашудаанд. → [../12-roadmap/](../12-roadmap/)

**Ҳадаф:** прораб дар охири рӯз пешрафти корҳо, ҳузури коргарон ва масрафи маводро дар объекти сохтмонӣ (Project/Building) сабт мекунад.

### 8.1 Қадамҳо (пешниҳодӣ)

| # | Actor | App / Screen | Амал | Система | Ref |
|---|---|---|---|---|---|
| 1 | `foreman` | `web-dashboard` (mobile-responsive; Flutter=future) / My Projects | Проекти таъиншударо интихоб мекунад | Scope: танҳо проектҳои **assigned** (branch/project scope) | perm `ops.report.create` (пешниҳодӣ) |
| 2 | `foreman` | Daily report / Progress | Фоизи иҷро/этапҳо, аксҳо бор мекунад | `DailyReport(date, project_id, company_id)`; аксҳо → object storage | → `ops.daily_report.created` |
| 3 | `foreman` | Daily report / Labor | Шумораи коргарон, соатҳо | сабт (Assumption: entity `LaborEntry`) | — |
| 4 | `foreman` | Daily report / Materials | Маводи истифодашуда (миқдор) | **Санҷиши stock:** камкунӣ набояд манфӣ шавад | **BR-012** · → `stock.consumed` |
| 5 | `foreman` | Daily report / Submit | Ҳисоботро месупорад | `status=submitted`; **як ҳисобот дар як рӯз/проект** (Assumption A-UJ-4, unique); notification ба менеҷер/PM | BR-080 (audit) |
| 6 | `company_admin`/PM | `web-dashboard` / Reports | Тасдиқ/бознигарӣ | `submitted→approved`; баъди approve read-only (Assumption) | — |

### 8.2 Edge / failure (⚠)
- Ҳисоботи дубора барои ҳамон рӯз/проект → эҷоди нав манъ, танҳо таҳрири то `submitted` (Assumption A-UJ-4).
- Масрафи мавод > мавҷудӣ дар анбор → `422 insufficient_stock` (**BR-012**).
- Cross-project: прораб проекти таъиннашударо → `403` (scope).

### 8.3 Open questions
- Оффлайн-ворид (сайти сохтмон бе интернет) чӣ гуна? → Flutter/offline-first, **future** → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- Ислоҳи ҳисоботи approved — reversal ё amendment? → бо принсипи BR-090 мувофиқ карда шавад.

---

## 9. J-05 — Procurement: таъминот/харид [Ops / Phase 2] (снабжение)

> **Assumption A-UJ-5:** Домейни **Procurement/Warehouse** берун аз MVP аст. Аммо қоидаи **no negative stock (BR-012)** ва immutability-и ledger-и анбор аллакай дар [business-rules.md](./business-rules.md) муайян шудаанд, зеро ба Money/Stock-и умумӣ дахл доранд.

**Ҳадаф:** таъминотчӣ дархости мавод (заявка)-ро мегирад, ба таъминкунанда (supplier) фармоиш (Purchase Order) медиҳад, воридоти анборро сабт мекунад, ки stock-ро зиёд мекунад.

### 9.1 Қадамҳо (пешниҳодӣ)

| # | Actor | App / Screen | Амал | Система | Ref |
|---|---|---|---|---|---|
| 1 | `foreman`/PM | `web-dashboard` / Material request | Дархости мавод (номгӯй, миқдор, project) | `MaterialRequest(status=pending, company_id)` | → `procurement.request.created` |
| 2 | `procurement` | `web-dashboard` / Requests inbox | Дархостҳоро мебинад, supplier интихоб | scope: ширкат | perm `procurement.po.create` (пешниҳодӣ) |
| 3 | `procurement` | Purchase Order | PO месозад: supplier, номгӯй, нарх (Decimal, валюта), миқдор | Σ = line items; **Money BR-022**; агар маблағ > threshold → approval (Assumption, шабеҳи BR-040) | → `procurement.po.created` |
| 4 | `company_admin` | Approvals | PO-и калонро тасдиқ | audit + reason | BR-080 |
| 5 | `procurement` | Goods receipt (приход) | Воридоти воқеиро сабт мекунад (миқдори қабулшуда) | `StockMovement(type=in, +qty)` **immutable**; stock зиёд | **BR-013** · → `stock.received` |
| 6 | `accountant` | Payments (supplier) | Пардохт ба supplier | пардохти берунӣ (Assumption; ledger-и алоҳида аз contract) | BR-060, BR-061 |

### 9.2 Edge / failure (⚠)
- Қабули миқдор > фармоиш → огоҳӣ/тасдиқ (Assumption).
- Ислоҳи voridot-и хато → **reversal** (StockMovement-и манфии пайваст), на delete → BR-013, BR-090.
- Stock ҳангоми масраф (J-02 қадами 4) манфӣ намешавад → BR-012.
- Cross-tenant supplier/stock → манъ, BR-001.

### 9.3 Open questions
- Supplier ledger, kreditur/дебитур — accounting-и пешрафта = **NOT IN MVP** (future) → [../13-future/](../13-future/).
- PO approval threshold ба permission-matrix ё config? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 10. Cross-journey Events (хулосаи event-ҳо)

Event-ҳои асосие, ки сафарҳо тавлид мекунанд (манбаи расмӣ → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) ва [../06-api/websocket-events.md](../06-api/websocket-events.md)):

| Event | Тавлидкунанда | Истеъмолкунандаи асосӣ |
|---|---|---|
| `lead.created` | J-01/1 | Notification, SLA-timer |
| `booking.created` / `booking.expired` | J-01/6, AF-1 | Chessboard realtime, Notification |
| `discount.requested/approved/rejected` | J-01/8–9 | Approvals, Audit |
| `contract.signed` | J-01/13 | Portal access grant, Notification |
| `payment.recorded` / `payment.reversed` | J-03 | Schedule update, Portal, Audit |
| `unit.status_changed` / `unit.sold` | J-01 | Chessboard, Reports |
| `stock.consumed` / `stock.received` | J-02, J-05 | Inventory (Ops) |

---

## 11. Risks (хатарҳои сатҳи сафар)

| Risk | Сафар | Таъсир | Коҳиш |
|---|---|---|---|
| Race дар booking (double-book) | J-01 | CRITICAL — ду харидор як unit | `SELECT FOR UPDATE` + `row_version` (BR-034) + тести concurrency |
| Cross-tenant leakage | ҳама | CRITICAL — вайроншавии isolation | tenant manager + own-record scope (BR-001) + тести амниятӣ |
| Пардохти дубора/гумшуда | J-03 | молиявӣ | Idempotency-Key (BR-062) + reversal-only (BR-060) |
| Portal-access барвақт | J-04 | иттилооти пеш аз signed | BR-071 gate |
| Ops-сафарҳо бе entity-и финалӣ | J-02, J-05 | тағйири дизайн | ҳамчун Assumption қайд; финалӣ дар Phase 2 |

---

## 12. Open questions (умумӣ)
1. Overpayment чӣ гуна идора шавад (рад/ledger-и изофа)? → J-03 F-3.
2. Оё cashier рол ҷудо аст ё зерсети accountant? → [user-roles.md](./user-roles.md).
3. Real-time-и schedule дар portal тавассути Channels ё polling? → [../06-api/websocket-events.md](../06-api/websocket-events.md).
4. Foreman offline-first (Flutter) кай? → [../12-roadmap/](../12-roadmap/).
5. Sold-и unit шарти дақиқ: пурра пардохт ё акти супоридан? → [business-rules.md](./business-rules.md) BR-052 / [../05-data/status-transitions.md](../05-data/status-transitions.md).

> Ҳама unknown-ҳо → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md), фарзияҳо → [../ASSUMPTIONS.md](../ASSUMPTIONS.md).

---

## 13. Ҳуҷҷатҳои алоқаманд
- [business-rules.md](./business-rules.md) — қоидаҳо (BR-XXX) — **манбаи ҳақиқат**
- [user-roles.md](./user-roles.md) · [permissions-matrix.md](./permissions-matrix.md) · [notification-matrix.md](./notification-matrix.md) · [reports-catalog.md](./reports-catalog.md)
- [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · [../05-data/status-transitions.md](../05-data/status-transitions.md) · [../05-data/invariants.md](../05-data/invariants.md)
- [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · [../06-api/errors.md](../06-api/errors.md) · [../06-api/websocket-events.md](../06-api/websocket-events.md)
- [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · [../08-security/threat-model.md](../08-security/threat-model.md)
- [../GLOSSARY.md](../GLOSSARY.md) · [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · [../DECISIONS.md](../DECISIONS.md)
