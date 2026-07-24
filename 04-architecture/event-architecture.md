# Event Architecture — домен events, integration events, OUTBOX ва dispatch

> **Status:** Draft v1 · **Layer:** Architecture (cross-cutting) · **MVP:** Phase 1 (Core)
> **Ин ҳуҷҷат = SOURCE OF TRUTH барои event contract-ҳо**: номгузорӣ, envelope/schema, versioning, transaction boundary, dispatch (Celery), retry, dedup/idempotency ва OUTBOX pattern.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок: (событие), (очередь), (сторно).

**Тақсими масъулият (муҳим — пеш аз хондан):**
- Ин ҷо = **event contract + механизми расонидан** (envelope, catalog, OUTBOX, Celery dispatch, retry, dedup, versioning).
- **WebSocket / realtime payload** ба клиент → [`../06-api/websocket-events.md`](../06-api/websocket-events.md) (source of truth барои channel/room ва payload-и frontend).
- **Кадом event → кадом recipient/channel** (notification routing) → [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md).
- **Rules-и бизнесӣ** ки event-ро ба вуҷуд меоранд → [`../02-product/business-rules.md`](../02-product/business-rules.md) ва domain-ҳо дар [`../03-domains/`](../03-domains/).
- Дар ин ҷо routing-и notification-ро **такрор намекунем** — фақат event-ро эмит мекунем; consumer-ҳо худашон роутинг мекунанд.

**Марбут:** [modules](../02-product/modules.md) · [notification-matrix](../02-product/notification-matrix.md) · [websocket-events](../06-api/websocket-events.md) · [errors](../06-api/errors.md) · [endpoint-catalog](../06-api/endpoint-catalog.md) · [entity-catalog](../05-data/entity-catalog.md) · [status-transitions](../05-data/status-transitions.md) · [invariants](../05-data/invariants.md) · [threat-model](../08-security/threat-model.md) · [notifications domain](../03-domains/notifications.md) · [bookings](../03-domains/bookings.md) · [payments](../03-domains/payments.md) · [properties](../03-domains/properties.md) · [procurement](../03-domains/procurement.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

BuildHub як **modular monolith** аст (домен = Django app, dependency rule қатъӣ). Cross-domain communication **танҳо** тавассути service layer + **domain events** иҷозат дода мешавад — direct ORM reach-in ба app-и дигар манъ аст (ниг. [DECISIONS](../DECISIONS.md)). Ин ҳуҷҷат муайян мекунад:

1. **Event contract** — envelope-и ягона, номгузорӣ, schema ва versioning-и ҳар event.
2. **Transaction boundary** — event **кай** нисбат ба DB commit эмит мешавад, то дугонагӣ (dual-write) ва event-и «phantom» (ки транзаксия rollback шуд) пешгирӣ шавад.
3. **OUTBOX pattern** — тавсия, roadmap-и «ҳоло vs баъд».
4. **Dispatch** — тавассути Celery (in-process signal → async task).
5. **Retry, dedup, idempotency** — at-least-once delivery бо consumer-и idempotent.

Мақсади асосӣ: **decoupling** (domain-и эмиткунанда аз consumer намедонад) + **reliability** (event гум нашавад ва танҳо ҳангоми commit-и воқеӣ эмит шавад).

---

## 2. Scope (Доира)

**In scope (MVP):**
- Синфбандии event: **domain event** (дохилӣ, in-process) vs **integration event** (берун аз process boundary — Celery, WS, webhook-и оянда).
- Event **envelope** (метадата: `event_id`, `event_type`, `version`, `company_id`, `occurred_at`, ...).
- **Event catalog** — рӯйхати event-ҳои MVP бо payload-и намунавӣ (§ 6).
- Transaction boundary + `transaction.on_commit` (ҳозира) → OUTBOX (тавсия барои critical events).
- Celery dispatch topology, retry/backoff, dead-letter, dedup.
- Schema versioning ва evolution rules.

**Out of scope (ин ҳуҷҷат):**
- WS payload-и мушаххас барои frontend → [websocket-events](../06-api/websocket-events.md).
- Notification routing/template → [notifications domain](../03-domains/notifications.md) + [notification-matrix](../02-product/notification-matrix.md).
- External message broker (Kafka/RabbitMQ-и ҷудогона), Debezium CDC, event sourcing-и пурра — **NOT MVP** (ниг. § 18, Open Q).
- Микросервис ва cross-service event bus — **NOT MVP** (микросервис ҳоло НЕ, ниг. DECISIONS).

---

## 3. Actors / Participants

| Participant | Нақш дар event flow |
|---|---|
| **Producer domain** (масалан `bookings`) | дар service layer, дар дохили транзаксия, event-ро дар **outbox / on_commit** сабт мекунад |
| **Event bus / dispatcher** (`common.events`) | ресиверҳоро реҷистр мекунад, envelope месозад, ба Celery месупорад |
| **Celery worker** | integration handler-ро async иҷро мекунад (notification, WS push, projection, side-effect) |
| **Consumer / handler** | subscriber-и як `event_type` (масалан `notifications`, `analytics`, `properties`) |
| **Celery Beat** | tick/timer event-ҳо (`booking.expiry_due`, `payment.overdue_detected`) |
| **Outbox relay** (тавсия, оянда) | table-и `event_outbox`-ро poll карда, ба Celery push ва `dispatched` мекунад |
| **Audit consumer** | ҳар event-и муҳимро ба `audit_log` менависад (append-only) |

---

## 4. Definitions — Domain event vs Integration event

| Хусусият | **Domain event** (внутреннее событие) | **Integration event** (интеграционное событие) |
|---|---|---|
| Ҳудуд | дохили як process / транзаксия | берун аз transaction/process boundary |
| Транспорт | Django signal / in-memory dispatch | Celery task (Redis broker), WS, webhook (оянда) |
| Delivery | synchronous, дар ҳамон транзаксия | async, at-least-once |
| Мисол | `BookingActivated` (service → same-domain projection) | `booking.activated` (→ notification, WS, analytics) |
| Payload | метавонад rich (object) бошад | **фақат primitive + ID + snapshot-и ҳадди ақал** (versioned contract) |
| Coupling | tight-tar, ичозат дар дохили як домен | loose — contract-и устувор, versioned |
| Failure | rollback-и транзаксия | retry + DLQ, метавонад producer-ро блок накунад |

**Қоидаи амалӣ (MVP):**
- Дохили **як домен** side-effect-и синхронӣ → метавон бевосита дар service (ё domain event-и in-process).
- **Cross-domain** ҳама вақт → **integration event** (async, versioned envelope). Consumer ORM-и producer-ро ламс намекунад.
- Integration event = **notification-и факт-и рухдода** (past tense: `booking.activated`), НЕ фармон (command). Consumer қарор мегирад чӣ кор кунад.

> **Naming decision:** `domain.action` дар past tense, snake/dot: `lead.created`, `booking.activated`, `unit.status_changed`, `payment.received`. Ин ба permission-и `domain.action` (ниг. [permissions-matrix](../02-product/permissions-matrix.md)) монанд аст, вале **ҷудо** — permission = ваколат, event = факт.
> - **Rationale:** якхелагии ментал-модел, grep-осон, prefix-и домен барои routing.
> - **Trade-off:** collision-и эҳтимолӣ бо permission-номҳо ҳангоми хондан — бо контекст ҳал мешавад.
> - **Risk:** past-tense-ро ба command омехта кардан → consumer-и «фармонбар». Mitigation: code review + ин қоида.
> - **Alternative:** CloudEvents `type` reverse-DNS (`hub.build.booking.activated.v1`) — рад шуд барои MVP: verbose, вале envelope-и мо ба CloudEvents map-шаванда аст (§ 10).

---

## 5. Business rules (event-specific)

- **EV-R1 — Commit-first:** integration event **фақат баъд аз commit-и DB** эмит мешавад. Агар транзаксия rollback шавад → event эмит НАМЕШАВАД. (ҳозира `transaction.on_commit`, тавсия OUTBOX).
- **EV-R2 — At-least-once:** consumer бояд **idempotent** бошад; дубора расидани як event набояд side-effect-и дукарата диҳад.
- **EV-R3 — Tenant-stamped:** ҳар event `company_id` дорад; consumer бе `company_id` набояд коркард кунад (cross-tenant = CRITICAL, ниг. [threat-model](../08-security/threat-model.md)).
- **EV-R4 — Immutable payload:** payload snapshot-и лаҳзаи рухдод аст; consumer набояд «арзиши ҳозираро» аз producer бипурсад (агар лозим шавад — тавассути API-и версияшуда).
- **EV-R5 — Ordering ба зимма гирифта намешавад:** глобал ordering кафолат нест. Consumer ба `occurred_at` + `version`-и entity такя мекунад, НЕ ба тартиби расидан. Барои per-entity ordering ниг. § 12.
- **EV-R6 — No PII leakage:** payload маълумоти ҳассосро (пароль, OTP, тамоми телефон дар лог) дарбар намегирад; фақат ID + минимум snapshot (ниг. § 14).
- **EV-R7 — Versioned contract:** тағйири breaking → `version` нав (§ 10).

---

## 6. Event catalog (MVP)

Ном = `domain.action` (past tense). Ҳамаи payload-ҳо дар envelope-и § 10 печонида мешаванд; дар ин ҷо танҳо `data`-и мушаххас нишон дода шудааст. Ин ҷадвал **source of truth барои мавҷудияти event**; notification routing → [notification-matrix](../02-product/notification-matrix.md).

| Event | Producer domain | Триггер | Consumer-ҳои асосӣ (MVP) | Critical? |
|---|---|---|---|---|
| `lead.created` | crm | Lead-и нав | notifications, analytics, audit | не |
| `lead.qualified` | crm | Lead → Qualified | notifications, analytics | не |
| `lead.converted` | crm | Lead → Client | crm, analytics, audit | не |
| `client.created` | clients | Client-и сабтшуда | analytics, audit | не |
| `activity.logged` | crm | занг/вохӯрӣ/task сабт шуд | notifications, analytics | не |
| `booking.created` | bookings | Booking-и `DRAFT/PENDING` | notifications, properties, audit | **ҳа** |
| `booking.activated` | bookings | → `ACTIVE` | notifications, properties (`unit.status`), analytics, audit | **ҳа** |
| `booking.extended` | bookings | тамдиди мӯҳлат | notifications, audit | не |
| `booking.expiry_due` | bookings (Beat) | `expires_at` наздик/гузашт | bookings (self-transition), notifications | **ҳа** |
| `booking.expired` | bookings | → `EXPIRED` | notifications, properties, audit | **ҳа** |
| `booking.cancelled` | bookings | → `CANCELLED/REJECTED` | notifications, properties, payments (deposit), audit | **ҳа** |
| `booking.converted` | bookings | → `CONVERTED` (Contract сохта шуд) | contracts, properties, audit | **ҳа** |
| `unit.status_changed` | properties | тағйири `unit_status` | chessboard/WS, public-catalog cache, analytics, audit | **ҳа** |
| `unit.price_changed` | properties | тағйири нарх | public-catalog cache, audit | не |
| `discount.approval_requested` | approvals | discount аз ҳадди ваколат берун | notifications (approver), audit | **ҳа** |
| `discount.approved` / `discount.rejected` | approvals | қарори approver | bookings/contracts, notifications, audit | **ҳа** |
| `contract.created` | contracts | Contract-и `DRAFT` | notifications, audit | **ҳа** |
| `contract.signed` | contracts | имзо/фаъол | payments (schedule), properties (`unit.status=SOLD`), notifications, audit | **ҳа** |
| `contract.terminated` | contracts | бекоршавӣ | payments, properties, audit | **ҳа** |
| `payment.schedule_created` | payments | графики пардохт сохта шуд | notifications, audit | **ҳа** |
| `payment.received` | payments | пардохти воридотӣ (ledger entry) | contracts, analytics, notifications (receipt), audit | **ҳа** |
| `payment.reversed` | payments | сторно (reversal) | analytics, notifications, audit | **ҳа** |
| `payment.overdue_detected` | payments (Beat) | installment гузашт | notifications, analytics, audit | **ҳа** |
| `receipt.issued` | payments | receipt/квитанция | notifications, documents | не |
| `task.assigned` | tasks | task ба корбар вогузор шуд | notifications | не |
| `task.completed` | tasks | task иҷро шуд | notifications, analytics, audit | не |
| `daily_report.submitted` | tasks-daily-reports | ҳисоботи рӯзона | notifications, analytics | не |
| `stock.received` | warehouses-inventory | воридоти анбор (ledger) | analytics, audit | не |
| `stock.low` | warehouses-inventory (Beat/threshold) | зери reorder point | notifications, procurement | не |
| `purchase.approval_requested` | procurement | PO/PR тасдиқ талаб | notifications (approver), audit | **ҳа** |
| `purchase.approved` / `purchase.rejected` | procurement | қарори approver | procurement, notifications, audit | **ҳа** |
| `import.completed` / `import.failed` | imports-exports | Excel import анҷом | notifications, audit | не |
| `user.invited` / `user.role_changed` | accounts-memberships | identity/RBAC | notifications, audit | **ҳа** |

> **Note:** «Critical» = гум шуданаш ба integrity/пул/ҳуқуқ зарар мезанад → **номзад барои OUTBOX** (§ 8). Non-critical метавонад бо `on_commit` + retry-и оддӣ бошад.

### Payload-и намунавӣ (data)

```jsonc
// booking.activated  (v1)
{
  "booking_id": "bkg_01H...",
  "unit_id": "unt_01H...",
  "client_id": "cli_01H...",
  "assigned_to": "usr_01H...",
  "price_snapshot": { "amount": "450000.00", "currency": "TJS" },
  "expires_at": "2026-08-01T10:00:00Z",
  "previous_status": "PENDING_APPROVAL",
  "new_status": "ACTIVE"
}
```

```jsonc
// unit.status_changed  (v1)  — driver барои chessboard/public-catalog
{
  "unit_id": "unt_01H...",
  "project_id": "prj_01H...",
  "previous_status": "AVAILABLE",
  "new_status": "BOOKED",
  "reason": "booking.activated",   // sourcing event
  "source_event_id": "evt_01H..." // correlation
}
```

```jsonc
// payment.received  (v1)  — money = Decimal string, currency-aware
{
  "payment_id": "pay_01H...",
  "contract_id": "ctr_01H...",
  "ledger_entry_id": "led_01H...",
  "amount": "15000.00",
  "currency": "TJS",
  "method": "bank_transfer",
  "installment_no": 3,
  "received_at": "2026-07-24T12:00:00Z"
}
```

> Money ҳамеша **Decimal ҳамчун string** (НЕ float, ниг. DECISIONS) + `currency`. Timestamp = UTC ISO-8601.

---

## 7. Workflow — event lifecycle (ҳозира: on_commit)

```
Service method (дар транзаксия)
  ├─ 1. business rule validate + SELECT FOR UPDATE (booking/stock)
  ├─ 2. ORM write (Booking → ACTIVE, row_version++)
  ├─ 3. audit_log write (ҳамон транзаксия — append-only)
  ├─ 4. events.emit("booking.activated", data)   ← дар outbox ё on_commit сабт
  └─ COMMIT
        └─ transaction.on_commit:
             └─ dispatch → Celery task `dispatch_event(envelope)`
                   ├─ fan-out ба handler-ҳо (notifications, properties, analytics)
                   ├─ ҳар handler = Celery task-и ҷудогона (isolation)
                   └─ handler idempotent (dedup бо event_id)
```

**Диаграмма (текстӣ):**

```mermaid
sequenceDiagram
  participant SVC as Service (bookings)
  participant DB as PostgreSQL
  participant BUS as events.emit
  participant CEL as Celery
  participant H as Handlers
  SVC->>DB: BEGIN; UPDATE booking; INSERT audit
  SVC->>BUS: emit(booking.activated)
  BUS->>DB: INSERT event_outbox (PENDING)   %% тавсия
  SVC->>DB: COMMIT
  DB-->>CEL: on_commit / outbox relay -> dispatch
  CEL->>H: fan-out (notifications, properties, analytics)
  H->>H: dedup(event_id); side-effect; ack
```

---

## 8. OUTBOX pattern — ҳоло vs баъд (ТАВСИЯ)

### Мушкил (dual-write problem)
Агар мо ба DB бинависем **ва** алоҳида ба Celery/Redis push кунем, ду сенарияи хатарнок:
1. DB commit шуд, вале push ба Redis ноком → **event гум шуд** (missed).
2. Push шуд, вале транзаксия rollback шуд → **phantom event** (event барои коре ки нашуд).

### Ду вариант

**Вариант A — `transaction.on_commit` (MVP-и ибтидоӣ, ҳозира):**
```python
transaction.on_commit(lambda: dispatch_event.delay(envelope))
```
- **+** содда, бе migration/relay, ба Django native.
- **−** агар байни commit ва enqueue **process crash** шавад (worker restart, OOM) → event гум мешавад. Барои critical events (пул, booking, contract) ин **хатар** аст.
- **−** agar Redis дар он лаҳза down бошад → `.delay()` exception → event гум (agar catch нашавад).

**Вариант B — Transactional OUTBOX (ТАВСИЯ барои critical):**
- Дар **ҳамон транзаксия** сатр ба `event_outbox` INSERT мешавад (atomic бо business write).
- **Relay** (Celery Beat poller ё `LISTEN/NOTIFY`) сатрҳои `PENDING`-ро мехонад, ба Celery push ва `DISPATCHED` мекунад.
- **+** гум намешавад: event ва business change atomic; relay at-least-once.
- **+** replay/audit-и табиӣ (table таърих дорад).
- **−** мураккабии иловагӣ: table, relay worker, cleanup, index; latency-и хурд (poll interval).

### Тавсияи амалӣ (roadmap)

| Марҳила | Механизм | Барои кадом event |
|---|---|---|
| **MVP v1 (ҳоло)** | `on_commit` + Celery retry | non-critical + аксари critical (қобили қабул бо monitoring) |
| **MVP v1.1 (тавсияи қавӣ)** | **OUTBOX** барои **critical** event-ҳо (booking.*, payment.*, contract.signed, unit.status_changed, *.approval_requested) | ҳама «Critical=ҳа» дар § 6 |
| Оянда | outbox барои ҳама + `LISTEN/NOTIFY` relay (бе Beat poll) | универсалӣ |

> **DECISION (event-local):** OUTBOX-ро **аз рӯзи аввал барои схема тарҳрезӣ мекунем** (table-и `event_outbox` дар migration), вале relay-ро метавон марҳила ба марҳила фаъол кард. `events.emit()` API аз consumer пинҳон мекунад, ки on_commit ё outbox истифода мешавад — тағйир бе тағйири domain code.
> - **Rationale:** critical events (пул/бронь) набояд гум шаванд; abstraction имкони migration-и оромро медиҳад.
> - **Trade-off:** ҳозир каме overhead-и схема бе фоидаи фаврӣ.
> - **Risk:** тим on_commit-ро «кофӣ» ҳисоб карда, outbox-ро ба таъхир андозад → монито­рингро зарур мекунад (§ 16).
> - **Alternative:** фавран Kafka/Debezium CDC — рад: барои modular monolith-и як-DB overkill (микросервис ҳоло НЕ).

### Schema-и `event_outbox` (кӯтоҳ)
```sql
event_outbox(
  event_id      uuid PRIMARY KEY,   -- = envelope.event_id
  company_id    bigint NOT NULL,
  event_type    text   NOT NULL,
  version       int    NOT NULL,
  payload       jsonb  NOT NULL,    -- envelope пурра
  status        text   NOT NULL,    -- PENDING | DISPATCHED | FAILED
  attempts      int    DEFAULT 0,
  available_at  timestamptz,        -- барои backoff
  created_at    timestamptz DEFAULT now(),
  dispatched_at timestamptz
);
-- index: (status, available_at) partial WHERE status='PENDING'
```

---

## 9. Celery dispatch topology

- **Broker:** Redis (ниг. DECISIONS). **Result backend:** Redis (танҳо барои task-ҳое ки натиҷа лозим).
- **Yagona entrypoint:** `dispatch_event(envelope)` — fan-out ба handler task-ҳо; **ҳар handler task-и ҷудогона** (агар notification ноком шавад, projection-и properties зарар набинад).
- **Queues (тавсия):**

| Queue | Мазмун | Priority | Concurrency |
|---|---|---|---|
| `events.critical` | booking.*, payment.*, contract.signed, unit.status_changed, *.approval_requested | баланд | ҷудо, prefetch=1 |
| `events.default` | lead.*, activity.*, task.*, import.* | миёна | стандарт |
| `events.notify` | fan-out ба notification engine | миёна | ҷудо (I/O-bound) |
| `events.projection` | analytics/chessboard/public-catalog cache | паст | batch-friendly |
| `beat.timers` | booking.expiry_due, payment.overdue_detected, stock.low scan | — | Beat schedule |

- **Celery Beat** барои **timer/tick event**-ҳо: `booking.expiry_due` (scan-и `expires_at`), `payment.overdue_detected` (scan-и installment), `stock.low` (threshold scan). Beat scan → эмит event → ҳамон pipeline.
- **Serialization:** JSON (не pickle — security). Envelope = plain dict.
- **Task routing:** аз рӯи `event_type` prefix ё `critical` flag → queue.

---

## 10. Event envelope, schema & versioning

### Envelope (метадата-и ягона барои ҳама event)

```jsonc
{
  "event_id":      "evt_01H...",          // ULID/UUIDv7 — globally unique, dedup key
  "event_type":    "booking.activated",   // domain.action, past tense
  "version":       1,                       // schema version-и ин event_type
  "company_id":    1042,                    // tenant — ҲАТМӢ (EV-R3)
  "branch_id":     55,                       // nullable, scope
  "occurred_at":   "2026-07-24T12:00:00Z",  // UTC, лаҳзаи рухдод (НЕ dispatch)
  "actor": {                                 // ки кор кард (nullable барои system/Beat)
    "user_id": "usr_01H...", "role": "sales_manager", "source": "api"
  },
  "request_id":    "req_01H...",            // correlation бо API request + audit_log
  "trace_id":      "trc_01H...",            // distributed trace (оянда)
  "source_event_id": null,                   // causation — event-и волидайн (масалан unit.status_changed аз booking.activated)
  "data":          { /* payload-и мушаххаси event_type */ }
}
```

- `event_id` = **dedup key** (§ 11). `request_id` = correlation бо [audit_log](../08-security/threat-model.md) ва [errors envelope](../06-api/errors.md).
- `source_event_id` = **causation chain** (кадом event ин-ро ба вуҷуд овард) — барои debugging fan-out.
- Envelope ба **CloudEvents** map-шаванда: `event_id→id`, `event_type→type`, `occurred_at→time`, `data→data` — агар оянда ба broker-и берунӣ гузарем.

### Versioning rules

| Тағйир | Breaking? | Амал |
|---|---|---|
| Илова кардани field-и optional | не | ҳамон `version`, consumer tolerant-reader |
| Илова кардани enum value | шояд | документ кун; consumer default-и «unknown» дошта бошад |
| Ҳазф/renamе-и field | **ҳа** | `version+1`; producer муддате **ҳар ду**-ро эмит (`v1`+`v2`) |
| Тағйири маънои/типи field | **ҳа** | `version+1` |

- **Consumer = tolerant reader** (field-и ношиносро нодида гирад).
- **Registry:** ҳар `event_type` + `version` дар код (Pydantic/dataclass schema дар `common.events.contracts`) сабт мешавад; тест схема-ро против намунаҳо санҷад.
- **Deprecation:** version-и кӯҳна ҳадди аққал 1 minor release зинда мемонад; ҳазф → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

---

## 11. Idempotency & Deduplication

- **Dedup key = `event_id`** (envelope). Consumer пеш аз коркард `event_id`-ро дар `processed_events(consumer, event_id)` санҷад; агар буд → **skip** (at-least-once → effectively-once).

```python
def handle(envelope):
    key = (CONSUMER_NAME, envelope["event_id"])
    if ProcessedEvent.objects.filter(consumer=key[0], event_id=key[1]).exists():
        return  # already handled — idempotent skip
    with transaction.atomic():
        do_side_effect(envelope)                       # business
        ProcessedEvent.objects.create(consumer=key[0], event_id=key[1])  # mark, same txn
```

- `processed_events` unique(`consumer`,`event_id`); TTL cleanup (масалан 90 рӯз) тавассути Beat.
- **Producer idempotency:** эмити такрории ҳамон факт (масалан retry-и API бо [Idempotency-Key](../06-api/errors.md)) набояд ду event-и гуногун созад — event дар service баъд аз мувафақияти business, як бор эмит мешавад. Outbox `event_id` unique → дубора INSERT рад мешавад.
- **WS/notification dedup:** notification engine `dedup_key`-и худ дорад (ниг. [notifications domain](../03-domains/notifications.md)); event_id-ро ҳамчун база истифода мебарад.

---

## 12. Ordering & consistency

- **Глобал ordering НЕСТ** (EV-R5). Consumer набояд ба тартиби расидан такя кунад.
- **Per-entity ordering:** consumer `entity.row_version` (optimistic lock, ниг. [invariants](../05-data/invariants.md)) ё `previous_status→new_status`-и envelope-ро санҷад; агар event-и «кӯҳна» (row_version-и хурд) расад → нодида гирад (stale).
- **Causation:** `source_event_id` занҷираро нишон медиҳад (booking.activated → unit.status_changed).
- **Eventual consistency:** projection-ҳо (chessboard, public-catalog cache, analytics) eventual-and — латентии хурд (сонияҳо). Booking single-active invariant бо **DB lock**, НЕ бо event, кафолат мешавад (event пас аз факт).

---

## 13. Edge cases

| Ҳолат | Рафтор |
|---|---|
| Транзаксия rollback баъд аз emit | Outbox row дар ҳамон rollback нест мешавад → event эмит намешавад (EV-R1). on_commit hook иҷро намешавад. |
| Redis down ҳангоми dispatch | Outbox: row `PENDING` мемонад, relay баъдтар push. on_commit-only: **event гум** → сабаби тавсияи outbox. |
| Handler crash баъди side-effect, пеш аз ack | Celery retry → dedup (`event_id`) такрорро блок мекунад. |
| Duplicate event (relay дубора push) | Consumer dedup skip. |
| Stale/out-of-order event | row_version guard → skip. |
| Beat дукарата иҷро (overlap) | Beat task бо `select_for_update(skip_locked)` ё lock; эмит як бор. |
| Poison event (schema invalid) | validate дар dispatch; invalid → DLQ + alert, producer bug. |
| Consumer нав баъдан илова шуд | replay аз `event_outbox` (агар нигоҳ дошта шавад) ё backfill task. |
| Cross-tenant event (company_id иштибоҳ) | consumer reject + CRITICAL alert (EV-R3). |

---

## 14. Security

- **Tenant isolation:** ҳар event `company_id` (EV-R3); consumer query-ро бо `company_id` scope мекунад (TenantScopedManager). Cross-tenant fan-out = **CRITICAL** (ниг. [threat-model](../08-security/threat-model.md)).
- **No sensitive payload (EV-R6):** пароль, refresh token, OTP, PAN, тамоми телефон дар лог/payload НЕ. Телефон → masked ё танҳо `client_id`. Money OK (Decimal), вале лог набояд payload-и пурраро dump кунад.
- **Serialization = JSON** (пикл манъ — RCE-и broker).
- **Broker (Redis) auth + TLS** дар prod; queue-и critical дар network-и хусусӣ.
- **Actor provenance:** `actor` + `request_id` барои forensics; ба [audit_log](../08-security/threat-model.md) пайваст.
- **Webhook-и берунӣ (оянда):** HMAC signature + `event_id` replay-guard — **NOT MVP**.

---

## 15. Audit

- Ҳар event-и **critical** (§ 6) ба **append-only `audit_log`** навишта мешавад: `actor, company, branch, role, action, entity_type, entity_id, old, new, reason, request_id, ip, user_agent, ts, source` (ниг. DECISIONS).
- Audit **дар ҳамон транзаксия**-и business write навишта мешавад (НЕ ҳамчун event-и async) — то rollback audit-ро ҳам бекор кунад ва gap набошад.
- Event-и худ ба audit баробар нест: audit = сабти дохилии қатъӣ; event = notification-и async. Иккияш бо `request_id`/`event_id` бо ҳам пайванданд.
- Outbox table = таърихи табиии event (replay/forensics).

---

## 16. Performance & monitoring

- **on_commit hook** камхарҷ; latency-и асосӣ дар handler-ҳо (I/O). Ҳамин сабаб fan-out = task-и ҷудогона.
- **Outbox relay:** poll interval (масалан 1-2s Beat) ё `LISTEN/NOTIFY` барои near-real-time; batch dispatch (N сатр/tick).
- **Метрикаҳо (тавсия):** `outbox_pending_gauge`, `event_dispatch_latency`, `handler_retry_count`, `dlq_size`, `dedup_skip_count`. Alert: `outbox_pending > threshold` ё `dlq_size > 0`.
- **Backpressure:** queue-и `critical` prefetch=1; projection queue batch. WS push (chessboard) throttle/coalesce барои `unit.status_changed`-и зуд-зуд.
- **Index:** `event_outbox(status, available_at)` partial; `processed_events(consumer, event_id)` unique.

---

## 17. Retry, backoff & dead-letter

- **Celery autoretry:** transient (network, Redis, timeout) → exponential backoff + jitter.
  - Тавсия: `max_retries=6`, `retry_backoff=True`, `retry_backoff_max=600`, `retry_jitter=True`.
- **Non-retryable** (schema invalid, business precondition abadан вайрон) → фавран **DLQ**, retry не.
- **Dead-letter queue:** task-и ноком баъд аз max_retries → `events.dead` (table ё queue) + alert; дастӣ/скрипт replay.
- **Outbox attempts:** `attempts++`, `available_at = now + backoff`; баъд аз лимит → `FAILED` + alert.
- **Idempotency (§ 11)** retry-ро бехатар мекунад (дубора side-effect нест).
- **Poison-pill guard:** `attempts`-и хеле баланд → изолятсия ба DLQ, producer-ро блок накун.

```python
@shared_task(bind=True, autoretry_for=(RedisError, OperationalError),
             retry_backoff=True, retry_backoff_max=600,
             retry_jitter=True, max_retries=6, acks_late=True)
def dispatch_event(self, envelope): ...
```
> `acks_late=True` → task фақат баъд аз мувафақият ack мешавад (worker crash → redeliver).

---

## 18. Risks

| Risk | Эҳтимол | Таъсир | Mitigation |
|---|---|---|---|
| `on_commit`-only барои critical → event гум ҳангоми crash | миёна | баланд (пул/бронь desync) | OUTBOX барои critical (§ 8) |
| Consumer non-idempotent → side-effect дукарата | миёна | баланд | `processed_events` dedup (§ 11), review-gate |
| Payload-и rich → coupling пинҳон | миёна | миёна | contract minimal + versioned (§ 10) |
| Out-of-order → projection нодуруст | миёна | миёна | row_version guard (§ 12) |
| Redis SPOF (broker) | паст-миёна | баланд | Redis HA/persistence; outbox replay |
| DLQ бе monitoring → event хомӯшона мемирад | миёна | баланд | metric + alert (§ 16) |
| Cross-tenant fan-out | паст | критикӣ | company_id scope + alert (§ 14) |
| Schema drift producer/consumer | миёна | миёна | registry + contract test (§ 20) |

---

## 19. Open questions

- **OQ-EV-1:** OUTBOX relay — Celery Beat poll **ё** Postgres `LISTEN/NOTIFY`? (latency vs соддагӣ). → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).
- **OQ-EV-2:** `event_outbox` retention — то кай нигоҳ дорем (replay vs ҳаҷм)? 90 рӯз пешниҳод (Assumption).
- **OQ-EV-3:** Оё `processed_events`-ро **умумӣ** нигоҳ дорем ё ба notification `dedup_key` такя мекунем? (дубораи storage).
- **OQ-EV-4:** Кай ба broker-и берунӣ (Kafka/Rabbit) гузарем — ҳадди volume/scale чист? (микросервис ҳоло НЕ).
- **OQ-EV-5:** `stock.low` triggering — event-driven (ҳар stock write threshold санҷад) ё Beat scan? trade-off latency vs load.
- **OQ-EV-6:** Standard CloudEvents-ро аз рӯзи аввал қабул кунем ё envelope-и худ (§ 10)?
- **Assumption:** Redis persistence (AOF) фаъол → broker restart event-и in-flight-ро (то дараҷае) нигоҳ медорад; вале **манбаи ҳақиқат = outbox**, НЕ Redis.

---

## 20. Acceptance criteria

- [ ] Ҳар integration event envelope-и § 10-ро дорад (`event_id`, `event_type`, `version`, `company_id`, `occurred_at`).
- [ ] Ҳамаи event-ҳои § 6 дар `common.events.contracts` бо schema + version реҷистр шудаанд.
- [ ] Integration event **фақат** дар `transaction.on_commit`/OUTBOX (НЕ дар мобайни транзаксия) эмит мешавад (EV-R1) — тест бо rollback.
- [ ] `event_outbox` table + migration аз v1 мавҷуд (schema-ready), ҳатто агар relay баъдан фаъол шавад.
- [ ] Ҳамаи critical event-ҳо (§ 6) роҳи OUTBOX ё эквиваленти без-loss доранд.
- [ ] Ҳар consumer idempotent (`processed_events` dedup) — тест бо double-delivery.
- [ ] Ҳеҷ event бе `company_id`; consumer cross-tenant-ро reject мекунад (тест).
- [ ] Retry + backoff + DLQ конфигуратсияшуда; DLQ metric + alert фаъол.
- [ ] Payload sensitive PII/secret надорад (§ 14) — lint/review-gate.
- [ ] Versioning: breaking change → `version+1`, tolerant-reader тест.
- [ ] Contract test: producer payload ↔ registered schema мувофиқат мекунад.
- [ ] Correlation: `request_id`/`source_event_id` дар лог ва audit пайгирӣ мешавад.

---

*Ин ҳуҷҷат source-of-truth барои event contract ва dispatch аст. WS payload → [websocket-events](../06-api/websocket-events.md); notification routing → [notification-matrix](../02-product/notification-matrix.md). Decision-ҳо: OUTBOX schema-ready аз v1, relay марҳилавӣ.*
