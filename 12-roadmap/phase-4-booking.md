# Phase 4 — Booking & Approvals (Roadmap)

> Марҳилаи роҳнақшаи BuildHub Core: **Booking lifecycle + Locking + Approval engine + Discount approval**.
> Ин ҳуҷҷат *план-и иҷро* (delivery plan) аст — на спетсификатсияи домен. Спетсификатсияи меъморӣ аллакай мавҷуд:
> Booking → [../03-domains/bookings.md](../03-domains/bookings.md), Approvals → [../03-domains/approvals.md](../03-domains/approvals.md).
> Ин ҷо мо *чиро, бо кадом тартиб ва то кадом Definition of Done* месозем — ба **релизҳои хурд (increment)** ҷудошуда.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок: (бронь), (сторно), (подъезд).

**Мавқеъ дар роҳнақша:** Phase 4 баъди Phase 1–3 (Company/Users/RBAC → Properties/Chessboard → CRM/Leads/Clients) меояд ва пеш аз Phase 5 (Contracts & Payments). Booking «пул»-ро мебандад ба воронка, пас dependency-ҳои болоӣ бояд тайёр бошанд (§4).

Ҳуҷҷатҳои алоқаманд:
- Домен: Booking → [../03-domains/bookings.md](../03-domains/bookings.md) · Approvals → [../03-domains/approvals.md](../03-domains/approvals.md) · Properties/Unit → [../03-domains/properties.md](../03-domains/properties.md) · Clients → [../03-domains/clients.md](../03-domains/clients.md) · CRM → [../03-domains/crm.md](../03-domains/crm.md) · Contracts → [../03-domains/contracts.md](../03-domains/contracts.md) · Payments → [../03-domains/payments.md](../03-domains/payments.md)
- Workflow: Unit booking → [../07-workflows/unit-booking.md](../07-workflows/unit-booking.md) · Discount approval → [../07-workflows/discount-approval.md](../07-workflows/discount-approval.md) · Lead→Sale → [../07-workflows/lead-to-sale.md](../07-workflows/lead-to-sale.md)
- Product: Roles → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Data: Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md) · Indexing → [../05-data/indexing-strategy.md](../05-data/indexing-strategy.md)
- API/Arch: Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · Idempotency → [../06-api/idempotency.md](../06-api/idempotency.md) · Concurrency → [../06-api/concurrency.md](../06-api/concurrency.md) · Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Jobs → [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md)
- Frontend: Screens → [../09-frontend/screens-catalog.md](../09-frontend/screens-catalog.md) · Permissions-UI → [../09-frontend/permissions-ui.md](../09-frontend/permissions-ui.md)
- Security/QA: Threats → [../08-security/threat-model.md](../08-security/threat-model.md) · Testing → [../11-quality/testing-strategy.md](../11-quality/testing-strategy.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Objective (Ҳадаф)

Дар охири Phase 4, менеҷери фурӯш бояд тавонад **Unit-и `available`-ро бо кафолати сатҳи DB бидуни double-booking бронь кунад**, discount-и берун аз ваколатро ба **engine-и тасдиқ (approval)** барорад, ва бронь бояд **худкор мӯҳлаташ барояд (auto-expiry)** — ҳамаи ин бо tenant isolation, audit-и пурра ва chessboard-и live-и синхрон.

Натиҷаи ченшавандаи Phase (measurable outcome):
- **Zero double-booking** дар тест-и concurrent (100 талоши ҳамзамон ба як Unit → 1 муваффақ, 99 × `409 unit_already_booked`).
- Booking → Unit `reserved` дар chessboard дар **< 2s** (event-driven, realtime).
- Expiry-и худкор дар **≤ 5 дақиқа** баъди `expires_at` (Celery Beat scan).
- Discount > ваколат → занҷири approval; approver ≠ requester **қатъӣ** (SoD).
- Ҳама амал дар `audit_log` (аз ҷумла expiry-и system).

> Ин Phase **фундаменти пул** аст: Contract/Payment (Phase 5) аз Booking convert мешавад. Пас locking ва correctness ин ҷо приоритети №1 — на feature breadth.

---

## 2. Scope (Доира)

Phase 4 = чор блоки функсионалӣ, ба чор релизи хурд (§далел R1–R4) ҷудошуда:

1. **Booking lifecycle** — CRUD-и Booking, state machine `DRAFT → PENDING_APPROVAL → ACTIVE → {EXPIRED|CANCELLED|REJECTED|CONVERTED}`, price snapshot (immutable), extend/cancel/release. Спетс → [../03-domains/bookings.md](../03-domains/bookings.md) §5–§7.
2. **Locking & race protection** — `SELECT FOR UPDATE` unit + **partial unique index** (single-active-booking, INV-BOOK-1), optimistic `row_version`, Idempotency-Key барои create/extend/convert. Спетс → [../06-api/concurrency.md](../06-api/concurrency.md), [../06-api/idempotency.md](../06-api/idempotency.md).
3. **Approval engine** — generic `ApprovalRequest`/`ApprovalPolicy`/`ApprovalStep`/`ApprovalDecision`, sequential chain, threshold, SoD (манъи self-approval), timeout/escalation (Celery Beat). Спетс → [../03-domains/approvals.md](../03-domains/approvals.md).
4. **Discount approval** — татбиқи engine ба ҳолати аввалини воқеӣ: discount дар Booking > ваколати менеҷер → `PENDING_APPROVAL`, тасдиқ → `ACTIVE`, рад → `REJECTED`. Workflow → [../07-workflows/discount-approval.md](../07-workflows/discount-approval.md).

**Auto-expiry (Celery Beat)** ва **realtime chessboard sync (event → WS)** дар доираи Phase, чунки Booking бе онҳо нопурра аст.

---

## 3. Out of scope (Берун аз доира)

Инҳо дар Phase 4 **сохта намешаванд** (ба Phase-и дигар ё future):

- **Contract-и ҳуқуқӣ, имзо, payment schedule, receipts** — Phase 5 → [../03-domains/contracts.md](../03-domains/contracts.md), [../03-domains/payments.md](../03-domains/payments.md). Дар Phase 4 `convert` танҳо *placeholder Contract* месозад (stub) то занҷир пурра шавад; мантиқи пурраи Contract Phase 5.
- **Refund-и воқеии банкӣ/касса** — Payments (Phase 5). Дар Phase 4 deposit танҳо ҳамчун Payment-и `BOOKING_DEPOSIT` сабт мешавад; refund/forfeit сиёсаташ config, вале иҷрои пул Phase 5.
- **Approval-и типҳои дигар** (expense, PO, refund, contract-cancel, price override) — engine generic сохта мешавад, вале дар Phase 4 танҳо **discount** `request_type` фаъол; боқӣ Phase 6+ (Operations).
- **Multi-approver-per-step (quorum / N-of-M), parallel chain** — Phase 4 фақат sequential + ANY-of-eligible single approver (ниг. approvals §2). Quorum → future.
- **Delegation (vacation), advanced escalation matrix** — engine field-ҳо дорад, вале UI/иҷро дар Phase 4 minimal (Open Q O-APR-*); пурра future.
- **Waitlist/навбат ба Unit-и бронь-шуда** — NOT IN MVP (bookings O-BOOK-5).
- **Customer сохтани бронь аз портал** — дар Phase 4 сохтан танҳо manager; Customer танҳо *дидан* + *бекор кардан* (A-BOOK-3).
- **Mobile (Flutter)** — future; Phase 4 танҳо responsive web.

---

## 4. Dependencies (Вобастагиҳо)

Пеш аз оғози Phase 4 бояд тайёр бошанд (blocking):

| # | Вобастагӣ | Аз куҷо | Ҳолати лозим | Агар тайёр набошад |
|---|---|---|---|---|
| D1 | Company/Tenant + tenant middleware + `TenantScopedManager` | Phase 1 | **DONE** | Booking cross-tenant → CRITICAL leak; блокер |
| D2 | Users, Roles, RBAC + scope (company/branch/project/own) | Phase 1 | **DONE** | `bookings.*` / `discount.approve` permission кор намекунад |
| D3 | Unit + `unit_status` enum + status-transitions | Phase 2 (Properties) | **DONE** | Booking ба чӣ пайваст мешавад? блокер |
| D4 | Chessboard projection (denormalized) | Phase 2 | **DONE** | realtime sync ҷои намоиш надорад |
| D5 | Client (`ACTIVE`/`kyc_status`) | Phase 3 (CRM) | **DONE** | Booking buyer party надорад; convert guard KYC кор намекунад |
| D6 | Event bus + **outbox pattern** + relay | Phase 1/Arch | **DONE** | Unit↔Booking sync атомӣ намешавад |
| D7 | Celery + Celery Beat + Redis broker | Phase 1/Infra | **DONE** | auto-expiry ва timeout/escalation имконнопазир |
| D8 | Django Channels + Redis (WS) | Phase 1/Infra | **DONE** | realtime chessboard sync нест (fallback: poll) |
| D9 | Idempotency store + optimistic-lock infra (`row_version`, `If-Match`) | Phase 1/API | **DONE** | race protection нопурра |
| D10 | Audit log (append-only) | Phase 1 | **DONE** | compliance/traceability нест |

> **Ассумпсия A-PH4-1** — D1–D10 ҳама то оғози Phase 4 «DONE» ҳисоб мешаванд (Core-и Phase 1–3 анҷомёфта). Агар ягонтоаш нопурра бошад → Open Q ва блокери Phase (ниг. [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).

**Downstream (ба Phase 4 вобаста):** Phase 5 (Contracts/Payments) `booking.converted`-ро consume мекунад; Dashboard/Reports бронҳоро ҳамчун метрика истифода мебаранд.

---

## 5. Deliverables (Маҳсулоти таҳвил) — ба релизҳои хурд ҷудо

Phase 4 ба **4 релизи хурд (increment)** тақсим мешавад. Ҳар релиз мустақилона demo-шаванда ва тестшаванда; тартиб қатъӣ (ҳар яке ба қаблӣ такя мекунад).

### R1 — Booking core (happy path, бе race, бе expiry)
**Ҳадаф:** сохтани Booking-и `ACTIVE`, дидан, cancel; Unit → `reserved`/`available` тавассути event.
- Модели `Booking` + миграция (jadval `sales_booking`), enum-ҳо, `price_snapshot` jsonb.
- Service: `create` (танҳо `ACTIVE`, бе discount-approval), `cancel`, `get`, `list` (scope-filtered).
- Event `booking.created`/`booking.cancelled` → Properties consumer (Unit sync) → chessboard.
- Permissions: `bookings.view/create/cancel`.
- **Demo:** менеҷер Unit-ро бронь мекунад, chessboard live `reserved` мешавад; cancel → `available`.

### R2 — Locking, expiry, extend, deposit-stub (робуст)
**Ҳадаф:** correctness — zero double-booking, auto-expiry, extend бо лимит.
- **Partial unique index** `(company_id, unit_id) WHERE status IN ('pending_approval','active')`.
- `SELECT FOR UPDATE` unit дар create; INV-BOOK-1 double-guard; Idempotency-Key (create/extend).
- Optimistic lock `row_version` + `If-Match` дар extend/cancel.
- Celery Beat: expiry scan (`ACTIVE & expires_at ≤ now → EXPIRED`), reminder `expiring_soon`.
- `extend` (BR-BOOK-06: `max_extensions`, `max_total_hold_days`).
- Deposit ҳамчун Payment-stub (`BOOKING_DEPOSIT`, `deposit_status`), gate барои `ACTIVE` агар `deposit_required`.
- **Demo:** 2 менеҷери ҳамзамон → яке 409; бронь баъди TTL худкор `EXPIRED`; extend лимитро санҷад.

### R3 — Approval engine (generic, без UI-и мураккаб)
**Ҳадаф:** engine-и тасдиқи қобили конфигуратсия, вале ҳанӯз бе истеъмолкунандаи воқеӣ.
- Моделҳо: `ApprovalPolicy`, `ApprovalRequest`, `ApprovalStep`, `ApprovalDecision` + миграция.
- Sequential chain, threshold-based routing, ANY-of-eligible single approver per step.
- **SoD:** манъи self-approval (approver ≠ requester) дар сатҳи service **ва** DB-guard.
- Idempotency (submit/decide), optimistic lock, event `approval.requested`/`approval.decided`.
- Celery Beat: step timeout → escalation → auto-expire.
- Permissions: `approvals.view`, `<domain>.approve` pattern.
- **Demo:** дархости generic-ро сохтан, approver тасдиқ/рад мекунад; self-approval блок мешавад.

### R4 — Discount approval (engine × booking, end-to-end)
**Ҳадаф:** пайвасти R2+R3 — ҳолати воқеии аввал.
- Booking бо discount > ваколат → `PENDING_APPROVAL` + `approval.requested` (request_type=`DISCOUNT`).
- `approval.decided(approved)` → Booking `ACTIVE` (`booking.activated`); `rejected` → `REJECTED` (Unit озод).
- Ваколати менеҷер (discount limit) config per role/branch; routing аз policy.
- Notification-ҳо: approver «дархости нав», requester «тасдиқ/рад» → [../02-product/notification-matrix.md](../02-product/notification-matrix.md).
- Screens: Booking form бо discount, Approval inbox, Booking detail бо approval status.
- **Demo:** менеҷер бо 15% discount (ваколат 10%) → бронь `PENDING_APPROVAL`, Unit ҳоло hold; head тасдиқ → `ACTIVE`.

> **Decision — чаро 4 релиз, на 1 монолит.**
> - Rationale: locking (R2) ва engine (R3) ду соҳаи мураккаби мустақил; ҷудо кардан risk-и integration-ро кам мекунад ва demo-и барвақтро медиҳад (R1 ҳафтаи 2).
> - Trade-off: R4 то анҷоми R2+R3 интизор мешавад (integration дер).
> - Risk: R3 engine бе истеъмолкунанда метавонад over-engineer шавад → маҳдудияти қатъӣ: R3 танҳо чизеро месозад, ки R4 discount истифода мебарад (YAGNI, ниг. approvals D-APR-1).
> - Alternative (рад): яку якбора ҳама → integration-и калон дар охир, feedback-и дер, риски double-booking дер ошкор.

---

## 6. Database changes (Тағйироти пойгоҳи додаҳо)

Ҳама jadval `company_id` (FK→Company) доранд, ID = UUID, Money = Decimal. Каталоги пурра → [../05-data/entity-catalog.md](../05-data/entity-catalog.md); индексҳо → [../05-data/indexing-strategy.md](../05-data/indexing-strategy.md).

### 6.1 Jadval-и нав

| Jadval | Релиз | Мақсад | Калидҳо/индекс-и муҳим |
|---|---|---|---|
| `sales_booking` | R1 | Booking (бронь) | PK uuid; FK unit/client/branch/project; unique `(company_id, booking_number)` |
| `approval_policy` | R3 | конфигуратсия per company/`request_type` | unique `(company_id, request_type, version)` |
| `approval_request` | R3 | як дархости тасдиқ | index `(company_id, status)`, `(company_id, subject_type, subject_id)` |
| `approval_step` | R3 | марҳилаи занҷир | index `(request_id, seq)` |
| `approval_decision` | R3 | қарори approver | index `(step_id)`, unique guard SoD |
| `payment` (`BOOKING_DEPOSIT` type) | R2 | deposit-stub | линк `booking.deposit_payment_id`; пурра Phase 5 |

### 6.2 Индексҳои критикӣ (correctness)

```sql
-- INV-BOOK-1: single-active-booking (kафолати сатҳи DB, R2)
CREATE UNIQUE INDEX uq_booking_active_unit
  ON sales_booking (company_id, unit_id)
  WHERE status IN ('pending_approval','active');

-- expiry scan + reminder (R2)
CREATE INDEX ix_booking_expiry
  ON sales_booking (company_id, status, expires_at);

-- scope/list (R1)
CREATE INDEX ix_booking_company_status ON sales_booking (company_id, status);
CREATE INDEX ix_booking_manager ON sales_booking (company_id, assigned_manager_id);

-- approval routing/inbox (R3)
CREATE INDEX ix_approval_pending ON approval_request (company_id, status, current_step_seq);
```

> **Decision — partial unique index ҳамчун кафолати ниҳоӣ (source of truth).**
> - Rationale: ҳатто агар код (service guard) хато кунад ё race аз `SELECT FOR UPDATE` бигзарад, DB double-booking-ро рад мекунад. Ин invariant-и муҳимтарини Phase.
> - Trade-off: predicate-и index бояд дақиқ бо holding statuses мувофиқ бошад (`pending_approval`,`active`).
> - Risk: номувофиқии INV-U1 (properties: `status='active'`) бо INV-BOOK-1 → **Open Q O-BOOK-1**, бояд пеш аз R2 реконсил шавад.
> - Alternative (рад): танҳо application-level check → race осебпазир; unique constraint кафолати воқеӣ медиҳад.

### 6.3 Миграцияҳо (тартиб, бехавф)
- Ҳама миграция **additive** (jadвал/сутуни нав); ҳеҷ drop-и деструктивӣ дар Phase 4.
- Index-и `uq_booking_active_unit` дар муҳити холӣ сохта мешавад (Phase 4 нав аст → бе backfill); агар маълумоти мавҷуд бошад — `CREATE INDEX CONCURRENTLY` + санҷиши дубликат пеш аз unique.
- Rollback: миграцияи баръакс танҳо index/jadвали нав-ро мебарорад (ҳеҷ маълумоти истеҳсолӣ гум намешавад дар Phase 4).

---

## 7. APIs

REST `/api/v1/`, unified error envelope, pagination, **Idempotency-Key** барои unsafe repeatable, **optimistic lock** бо `If-Match`. Каталоги ягона → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md); хатоҳо → [../06-api/errors.md](../06-api/errors.md).

### 7.1 Booking endpoints

| Method + Path | Релиз | Амал | Эзоҳ |
|---|---|---|---|
| `GET /api/v1/bookings` | R1 | рӯйхат | filter: `status,unit,client,project,manager,expiring_before,q`; scope-filtered |
| `POST /api/v1/bookings` | R1 (active) / R4 (approval) | сохтан | **Idempotency-Key**; `SELECT FOR UPDATE` unit (R2) |
| `GET /api/v1/bookings/{id}` | R1 | карточка | price_snapshot, deposit, approval status |
| `POST /api/v1/bookings/{id}/extend` | R2 | тамдид | `If-Match` + Idempotency-Key; BR-BOOK-06 |
| `POST /api/v1/bookings/{id}/cancel` | R1 | бекор/release | body `{cancel_reason}` |
| `POST /api/v1/bookings/{id}/convert` | R4 (stub) | ба Contract | Idempotency-Key; Contract-stub то Phase 5 |
| `POST /api/v1/bookings/{id}/deposit` | R2 | deposit | линк ба Payment-stub |
| `GET /api/v1/units/{unit_id}/bookings` | R1 | таърихи Unit | chessboard drill-down |

### 7.2 Approval endpoints

| Method + Path | Релиз | Амал | Эзоҳ |
|---|---|---|---|
| `GET /api/v1/approvals` | R3 | inbox/рӯйхат | filter: `status,request_type,assignee=me` |
| `GET /api/v1/approvals/{id}` | R3 | карточка | subject summary + step chain + decisions |
| `POST /api/v1/approvals/{id}/decide` | R3 | approve/reject/request_changes | Idempotency-Key; `If-Match`; **SoD guard** |
| `GET /api/v1/approval-policies` | R3 | конфиг | admin scope |
| `PUT /api/v1/approval-policies/{id}` | R3 | таҳрири policy | admin; threshold/step-ҳо |

`POST /bookings` дар R4 discount-ро мегирад ва (агар > ваколат) `ApprovalRequest`-и `DISCOUNT`-ро зимнан месозад — клиент алоҳида approval-ро submit намекунад.

### 7.3 Кодҳои хатои хоси Phase (→ [../06-api/errors.md](../06-api/errors.md))
`unit_not_available`, `unit_already_booked` (409), `booking_not_active`, `booking_expired`, `booking_extension_limit`, `deposit_required`, `client_not_active`, `kyc_not_verified`, `optimistic_lock_conflict` (409), `idempotency_key_conflict` (409), `self_approval_forbidden` (403), `approval_step_not_current` (409), `approval_not_pending`.

---

## 8. Screens (Экранҳо)

Каталоги пурра → [../09-frontend/screens-catalog.md](../09-frontend/screens-catalog.md); намоиши шартӣ ба permission → [../09-frontend/permissions-ui.md](../09-frontend/permissions-ui.md). App = `web-dashboard` (staff) + `customer-portal` (харидор).

| Экран | App | Релиз | Тавсиф |
|---|---|---|---|
| Booking create/edit form | web-dashboard | R1/R4 | Unit + Client picker, `hold_duration_days`, discount input (R4), deposit toggle |
| Booking detail | web-dashboard | R1 | price_snapshot, timeline (state), deposit, approval status |
| Booking list / filter | web-dashboard | R1 | scope-filtered; статус badge; `expiring_soon` highlight |
| Chessboard live sync | web-dashboard | R1 | Unit → `reserved`/`available`/`contracted` realtime (WS) |
| Expiry/reminder banner | web-dashboard | R2 | «бронҳои наздики баромад» dashboard widget |
| Approval inbox | web-dashboard | R3/R4 | «дархостҳои интизори ман»; approve/reject бо reason |
| Approval detail | web-dashboard | R3 | subject (booking) summary, step chain, decision history |
| Approval policy config | super-admin/admin | R3 | threshold, step, approver role/scope |
| My bookings (Customer) | customer-portal | R4 | дидани бронҳои Client-и худ + cancel (A-BOOK-3) |

> **Assumption A-PH4-2** — approval policy config UI дар Phase 4 minimal (admin-only форма); UI-и мукаммал (visual chain builder) future. Дар MVP policy метавонад тавассути seed/fixture низ танзим шавад.

---

## 9. Security

Модели таҳдид → [../08-security/threat-model.md](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL)** — ҳар query бо `company_id` аз `TenantScopedManager`; Booking/Approval-и Company A аз context-и B ҳатто бо ID дастрас нест. Тест-и махсус (R1 gate).
- **Segregation of duties (SoD)** — `discount.approve` / `<domain>.approve` аз `bookings.create` **қатъӣ** ҷудо; approver ≠ requester ҳам дар service ҳам DB-guard (R3). Пешгирии тахфиби худсарона / тақаллуб дар нарх.
- **Scope enforcement** — менеҷер танҳо бронҳои own/branch; approver танҳо дархостҳои дар scope-и худ; convert/cancel-и бегона манъ.
- **Money integrity** — `price_snapshot` ва deposit Decimal, immutable; тағйир танҳо тавассути amal-и махсус + audit; ledger-like (сторно, НЕ silent edit).
- **Idempotency & rate-limit** — create/extend/decide rate-limited (пешгирии mass-hold = DoS-и фурӯш) ва Idempotency-Key (пешгирии дубора-бронь/дубора-тасдиқ).
- **PII дар event/log** — payload-и event бе PII-и Client (танҳо ID); log-и бронь бе нархи ҳассос дар сатҳи умумӣ.
- **Customer boundary** — портал танҳо бронҳои Client-и худ; convert/дидани Unit-и дохилӣ манъ.
- **Security review gate:** пеш аз анҷоми Phase — security-review-и SoD ва tenant isolation (→ [../08-security/security-checklist.md](../08-security/security-checklist.md)).

---

## 10. Tests

Стратегия → [../11-quality/testing-strategy.md](../11-quality/testing-strategy.md). Тестҳои **must-pass** per релиз (gate):

**R1**
- Tenant isolation: Booking-и Company A аз context-и B → 404/403 (API + service + relation-view).
- State happy path: create→`ACTIVE`→cancel; Unit sync `available→reserved→available` (event).
- Scope: менеҷер танҳо бронҳои own/branch мебинад.

**R2 (критикӣ)**
- **Concurrent create:** N талоши ҳамзамон ба як Unit → 1 × 201, боқӣ `409 unit_already_booked` (`SELECT FOR UPDATE` + partial unique).
- Partial unique index low-level (insert-и дубликат → IntegrityError).
- Idempotency: такрори create/extend бо ҳамон key → як натиҷа, як сатр.
- Expiry (Celery): баъди `expires_at` → `EXPIRED`, Unit `available`, event; extend `expires_at`-ро дароз мекунад ва expiry-и қаблиро бекор.
- Extend limit: BR-BOOK-06 → `booking_extension_limit`.
- Optimistic lock: extend/cancel-и параллел → `409`.
- Deposit gate: `deposit_required` бе PAID ба `ACTIVE` намегузарад.

**R3**
- **SoD:** requester худашро тасдиқ карда наметавонад → `403 self_approval_forbidden` (service + DB-guard).
- Threshold routing: зери threshold → auto-approve; болои он → chain.
- Idempotency (decide) + optimistic lock (`If-Match`) + timeout/escalation (Celery Beat).
- State: approve/reject/request_changes; `approval_step_not_current` дар қарори қадами нодуруст.

**R4 (end-to-end)**
- Discount > ваколат → `PENDING_APPROVAL` + Unit ҳоло `reserved` (hold); approve → `ACTIVE`; reject → `REJECTED` + Unit `available`.
- Notification-ҳо ба approver/requester.
- Race: expiry vs approval-decision — детерминистӣ (row lock + status guard).
- **Chessboard sync end-to-end:** ҳар гузариш дар chessboard дуруст (reserved/available).

**Кросс-релиз:** ҳар амал (аз ҷумла expiry-и system) дар `audit_log` бо actor/old/new/reason/request_id.

---

## 11. Acceptance criteria (Меъёрҳои қабул)

Phase 4 «accepted» вақте ки ҳама сабз:

- [ ] **Zero double-booking:** тест-и concurrent (≥50 талош) ба як Unit → маҳз 1 муваффақ (partial unique + `SELECT FOR UPDATE`).
- [ ] Booking → Unit `reserved` дар chessboard realtime (< 2s), event-driven (бе direct ORM reach-in).
- [ ] State machine аз [../03-domains/bookings.md](../03-domains/bookings.md) §7.2 пурра риоя; гузаришҳои манъ (`EXPIRED→ACTIVE` ва ғ.) блок.
- [ ] Auto-expiry (Celery Beat): бронь ≤ 5 дақиқа баъди `expires_at` → `EXPIRED`, Unit `available`.
- [ ] Reminder `booking.expiring_soon` пеш аз баромад.
- [ ] Extend то лимит (BR-BOOK-06); берун аз он `booking_extension_limit`.
- [ ] Deposit-stub: `deposit_required` → бе PAID ба `ACTIVE` намегузарад; сабт ҳамчун Payment-и immutable.
- [ ] **Approval engine:** discount > ваколат → `PENDING_APPROVAL`; approve → `ACTIVE`; reject → `REJECTED`.
- [ ] **SoD:** approver ≠ requester қатъӣ (service + DB); self-approval → `403`.
- [ ] Idempotency-Key: create/extend/convert/decide такрор → як натиҷа.
- [ ] Optimistic lock (`row_version`) дар extend/cancel/decide → `409` ҳангоми низоъ.
- [ ] Tenant isolation: ягон query cross-tenant Booking/Approval бармегардонад НЕ.
- [ ] Ҳар амал (аз ҷумла system expiry) дар `audit_log`.
- [ ] `convert` Contract-stub месозад ва занҷир (booking→contract) кор мекунад (пурра Phase 5).

---

## 12. Risks (Хатарҳо)

| Risk | Severity | Релиз | Коҳиш |
|---|---|---|---|
| Double-booking (ду бронь ба як Unit) | **CRITICAL** | R2 | `SELECT FOR UPDATE` + partial unique + INV-BOOK-1 + тест-и concurrent |
| Cross-tenant leak (Booking/Approval) | **CRITICAL** | R1/R3 | `TenantScopedManager` + middleware + тест gate |
| Тахфиби худсарона (fraud дар нарх) | High | R4 | SoD (approver≠requester) + DB-guard + audit + price_snapshot |
| Event нафиристод → Unit↔Booking номувофиқ | High | R1 | outbox pattern + relay retry + reconcile job (A-BOOK-4) |
| Approval engine over-engineered | High | R3 | маҳдудияти YAGNI: R3 танҳо барои discount-и R4 (D-APR-1) |
| INV-U1 vs INV-BOOK-1 predicate номувофиқ | Medium | R2 | реконсил пеш аз R2 (**O-BOOK-1**) |
| Race expiry ↔ convert/approval | Medium | R2/R4 | row lock + status guard дар transaction |
| Beat scan-и калон дар ширкати калон | Medium | R2 | index `(company_id,status,expires_at)` + batch/`LIMIT` |
| `PENDING_APPROVAL` Unit-ро беохир hold мекунад (approval-и дер) | Medium | R4 | approval SLA/timeout (Celery Beat) + **O-BOOK-3** |
| Deposit refund/forfeit нофаҳмо (Phase 5 dependency) | Low (Phase 4) | R2 | сиёсат config; иҷрои пул ба Phase 5; **O-BOOK-2** |

---

## 13. Definition of Done (DoD)

Phase 4 «Done» вақте ки **ҳама** банди зерин иҷро шуд:

**Функсионалӣ**
- [ ] R1–R4 ҳама deploy ва demo-шуда; §11 Acceptance criteria пурра сабз.
- [ ] State machine + locking + approval + discount end-to-end кор мекунад (Booking-и воқеӣ бо approval).

**Сифат/Тест**
- [ ] Тестҳои §10 сабз; coverage-и service/state ≥ ҳадафи [../11-quality/testing-strategy.md](../11-quality/testing-strategy.md).
- [ ] Тест-и concurrent double-booking ва SoD дар CI (regression guard, ҳамеша иҷро).
- [ ] Load/perf smoke: expiry scan + chessboard sync дар ҳаҷми ҳадафӣ (perf budget §1).

**Меъморӣ/Correctness**
- [ ] Dependency rule риоя: cross-domain фақат service + event; **direct ORM reach-in ба Properties/Contracts/Payments = 0** (санҷиш дар review).
- [ ] Outbox pattern барои ҳама event-и Booking/Approval; reconcile job фаъол.
- [ ] O-BOOK-1 (INV-U1 vs INV-BOOK-1 predicate) реконсил ва дар [../05-data/invariants.md](../05-data/invariants.md) сабт.

**Security/Compliance**
- [ ] Security-review-и tenant isolation + SoD гузашт (→ [../08-security/security-checklist.md](../08-security/security-checklist.md)).
- [ ] Audit-и пурра барои ҳама амал (аз ҷумла system expiry) тасдиқшуда.

**Ҳуҷҷат/Тайёрӣ**
- [ ] API дар drf-spectacular (OpenAPI) намоён; error-code-ҳо дар [../06-api/errors.md](../06-api/errors.md).
- [ ] Endpoint/Event-ҳои нав ба каталогҳо илова: [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md), [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md).
- [ ] Open Q-ҳои блокери Phase (O-BOOK-1) ҳал; боқимонда (O-BOOK-2/3, O-APR-*) ҳамчун future дар [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) сабт.
- [ ] Phase 5 (Contracts/Payments) метавонад `booking.converted`-ро consume кунад (contract interface тайёр).

---

## 14. Open questions & Assumptions (хоси Phase)

**Assumptions** (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md)):
- **A-PH4-1** — Dependency D1–D10 (Phase 1–3 Core) то оғози Phase 4 «DONE».
- **A-PH4-2** — Approval policy config UI дар Phase 4 minimal; visual builder future (seed/fixture кофӣ).
- **A-PH4-3** — `convert` дар Phase 4 Contract-**stub** месозад; мантиқи пурраи Contract Phase 5.

**Open questions** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md); аксар аз bookings/approvals меос):
- **O-BOOK-1** (блокери R2) — реконсили predicate-и partial unique index (INV-U1 `active` vs INV-BOOK-1 `pending_approval|active`).
- **O-BOOK-2** — сиёсати deposit ҳангоми expiry/cancel: refund пурра / forfeit / қисман?
- **O-BOOK-3** — оё `PENDING_APPROVAL` бояд `expires_at`/SLA-и алоҳида дошта бошад (то Unit-ро дер hold накунад)?
- **O-APR-1** — timeout/escalation-и пешфарзи step (SLA) — чанд соат/рӯз, config-и company?
- **O-APR-2** — оё Phase 4 delegation (vacation)-ро minimal фаъол кунад ё пурра future?
