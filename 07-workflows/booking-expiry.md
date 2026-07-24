# Workflow — Booking Expiry (баромади худкори бронь / автоматическое истечение брони)

> **Workflow-и амалиётӣ**, НЕ такрори домен. Ин ҳуҷҷат ҷараёни **баромади худкори (auto-expiry)** Booking-ро тавассути **Celery Beat** тасвир мекунад: аз pre-expiry reminder то `ACTIVE → EXPIRED`, озод кардани Unit (`reserved → available`), ва рафтори он ҳангоми **race бо convert/extend**, бо кафолати **idempotency**.
>
> Манбаи ҳақиқат оид ба **домен** (state machine, invariants, business rules) → [../03-domains/bookings.md](../03-domains/bookings.md). Ин ҷо танҳо **workflow-и як гузариш** (B7 + reminder) бо тафсили амалиётӣ.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок: (бронь), (сторно), (метка времени).

**Ҳуҷҷатҳои алоқаманд:**
- Домени Booking (state machine, INV-BOOK-1, deposit) → [../03-domains/bookings.md](../03-domains/bookings.md)
- Домени Properties (Unit status, INV-U1) → [../03-domains/properties.md](../03-domains/properties.md) · Payments (deposit refund/forfeit) → [../03-domains/payments.md](../03-domains/payments.md) · Contracts (convert target) → [../03-domains/contracts.md](../03-domains/contracts.md)
- Background jobs (Celery/Beat, idempotency, fan-out) → [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md) · Event architecture (outbox) → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)
- Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Notification matrix → [../02-product/notification-matrix.md](../02-product/notification-matrix.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Roles → [../02-product/user-roles.md](../02-product/user-roles.md)
- Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · Threat model → [../08-security/threat-model.md](../08-security/threat-model.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md) · Glossary → [../GLOSSARY.md](../GLOSSARY.md)

---

## 1. Purpose (ҳадаф)

Booking Unit-ро **муваққатан** (бронь) hold мекунад то `expires_at`. Агар тарафҳо то он вақт ба Contract (convert) нарасанд ва мӯҳлатро тамдид (extend) накунанд, Unit бояд **худкор** озод шавад, вагарна Unit-ҳо беохир дар ҳолати `reserved` мемонанд ва фурӯш банд мешавад (**phantom hold**).

Ин workflow се вазифаро таъмин мекунад:
1. **Pre-expiry reminder** — огоҳии «мӯҳлат наздик» ба менеҷер (ва Customer) пеш аз баромад.
2. **Expire** — гузариши `ACTIVE → EXPIRED` вақте ки `now ≥ expires_at`.
3. **Release** — озод кардани Unit (`reserved → available`) тавассути event, то Unit боз фурӯшшаванда шавад.

Ва инро **бехатар** нисбат ба **race бо convert/extend** ва **дубора-иҷрои (double-execution)** Celery мекунад.

**Дар доира НЕСТ:** мантиқи domain-и extend/convert (→ [../03-domains/bookings.md](../03-domains/bookings.md) §7.5–7.6), refund-и воқеии deposit (→ [../03-domains/payments.md](../03-domains/payments.md)), `DRAFT` auto-expiry (гузариши ҷудо, ниг. §7.5 domain — ин ҷо танҳо `ACTIVE` expiry).

---

## 2. Actors (иштирокчиён)

| Actor | Нақш дар ин workflow |
|---|---|
| **Celery Beat** (scheduler) | Дар interval-и муайян coordinator task-ро enqueue мекунад (reminder + expiry sweep). Actor-и «система». |
| **Celery worker** (queue `scheduled`) | Coordinator + per-tenant sub-task-ро иҷро мекунад; гузариши `EXPIRED`-ро дар transaction менависад. `source=system`, `actor=null`. |
| **Booking service** (домени bookings) | Метод `booking.expire()` — гузариши atomic + emit `booking.expired` (outbox). Ягона ҷои дурусти мантиқи expiry. |
| **Properties consumer** | Event `booking.expired`-ро мегирад → Unit `reserved → available` (T3). |
| **Notifications consumer** | Event `booking.expiring_soon` / `booking.expired` → SMS/email/in-app/WS push. |
| **Sales manager** (менеҷери фурӯш) | **Гиранда**-и reminder; метавонад пеш аз баромад extend/convert кунад. Дар workflow-и худкор actor нест. |
| **Sales head / Branch manager** | Гиранда-и хулосаи баромадҳо (ихтиёрӣ); метавонад `override_expiry` кунад. |
| **Customer** (харидори portal) | Гиранда-и reminder оид ба бронь-и Client-и худ (Assumption A-BOOK-3 роҷеъ ба намоиш). |
| **Super-admin (platform)** | **Бе** дастрасии контенти tenant; танҳо Flower/ops-monitoring-и task (→ [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md) §14). |

---

## 3. Trigger (оғозгар)

| Task | Оғозгар | Interval-и пешниҳодӣ | Queue |
|---|---|---|---|
| `bookings.expire_bookings_coordinator` | **Celery Beat** (schedule) | ҳар **5 дақиқа** (ниг. [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md) §13.1) | `scheduled` |
| `bookings.remind_expiring_coordinator` | **Celery Beat** (schedule) | ҳар **15 дақиқа** (reminder time-агностик нест) | `scheduled` |

- Ҳеҷ trigger-и **user-facing** нест — ин workflow пурра **система**-driven аст. (Истисно: `bookings.override_expiry` — амали дастии manager, ниг. §7 permissions, вале он ин sweep-ро fire намекунад.)
- Оғозгари ҳақиқӣ = **гузаштани вақт** (`expires_at <= now()`), НЕ event. Beat танҳо scan-ро ба ҳаракат меорад.

> **Decision — expiry бо Beat-scan (guard-and-check), НЕ per-booking ETA task.** (Такрор аз [../03-domains/bookings.md](../03-domains/bookings.md) §7.4 — сабаб дар контексти workflow.)
> - **Rationale:** Scan ҳамеша ҳолати ҳозираро мебинад; агар worker хобид, Beat restart шуд, ё `expires_at` бо extend тағйир ёфт — scan-и навбатӣ худкор дуруст рафтор мекунад. Guard `status='ACTIVE' AND expires_at<=now` худ idempotent аст.
> - **Trade-off:** То **1 interval** таъхир (Unit метавонад то 5 дақ зиёдтар `reserved` монад). Барои фурӯш қобили қабул.
> - **Risk:** Scan дар ширкати калон гарон — коҳиш бо index `(company_id, status, expires_at)` + `LIMIT`/chunk (§10 performance).
> - **Alternative (рад ё иловагӣ):** `apply_async(eta=expires_at)` per-booking — метавон ҳамчун optimization илова кард, вале ба он **такя** намекунем; scan манбаи ҳақиқат мемонад, ETA танҳо «зудтар кардани» reaction (double-guard бо status check). Хатари ETA-и ягона: stale eta пас аз extend, ё гумшавӣ ҳангоми restart.

---

## 4. Preconditions (шартҳои пешакӣ)

Барои ин ки як Booking **номзади expiry** бошад:
- `status = 'ACTIVE'` (танҳо `ACTIVE` мебарояд; `PENDING_APPROVAL` дар MVP `expires_at` дорад ё не — **Open Q O-BOOK-3**).
- `expires_at IS NOT NULL AND expires_at <= now()`.
- `company_id` фаъол (tenant `is_active`); tenant-и suspended sweep намешавад (Assumption A-EXP-1).

Барои ин ки як Booking **номзади reminder** бошад:
- `status = 'ACTIVE'`.
- `expires_at - now() <= REMINDER_WINDOW` (пешфарз **24 соат**, config; Assumption A-EXP-2) **ва** `expires_at > now()`.
- Reminder барои ин {booking, window} қаблан фиристода нашуда (dedup, §9).

**Шартҳои муҳити система:**
- Redis (broker) дастрас; queue `scheduled` кор мекунад.
- **Танҳо як** Beat instance фаъол (ду Beat = task-и дукарата → [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md) §13.3).
- Event bus / outbox relay кор мекунад (вагарна Unit release таъхир мешавад — §8 failure).

---

## 5. Steps (қадамҳо — рақамгузошташуда)

### 5.1 Reminder flow (pre-expiry) — `remind_expiring`

1. **Beat** `bookings.remind_expiring_coordinator`-ро (`tenant_scope="platform"`) enqueue мекунад.
2. Coordinator аз рӯи **tenant-ҳои фаъол** loop мезанад ва барои ҳар кадом `remind_expiring_for_company`-ро бо header `company_id` enqueue мекунад (fan-out, isolation-ро нигоҳ медорад — [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md) §13.2).
3. Sub-task (tenant-scoped) query мезанад:
   `Booking WHERE company_id=cid AND status='ACTIVE' AND expires_at BETWEEN now() AND now()+REMINDER_WINDOW`.
4. Барои ҳар Booking: **dedup guard** — оё reminder барои ҳамин window аллакай фиристода шуд? (`reminder_sent_at` ё `task_execution`/Redis key `remind:booking:{id}:{window}`). Агар ҳа → skip.
5. Emit event **`booking.expiring_soon`** (outbox) → Notifications consumer SMS/email/in-app/WS-ро мефиристад (канал аз [../02-product/notification-matrix.md](../02-product/notification-matrix.md)).
6. Sabt `reminder_sent_at = now()` (ё Redis dedup key бо TTL).

> Reminder **side-effect-и беруна** дорад (SMS). Бинобар ин dedup ҳатмист — вагарна ҳар 15 дақ то баромад корбар SMS мегирад. Ниг. §9.

### 5.2 Expiry flow — `expire_bookings`

1. **Beat** `bookings.expire_bookings_coordinator`-ро enqueue мекунад.
2. Coordinator аз рӯи tenant-ҳои фаъол fan-out → `expire_bookings_for_company(company_id)`.
3. Sub-task (tenant-scoped) номзадҳоро мегирад — бо **batch/chunk** барои lock-и кӯтоҳ:
   ```sql
   SELECT id FROM sales_booking
   WHERE company_id = :cid AND status = 'active' AND expires_at <= now()
   ORDER BY expires_at
   LIMIT :batch_size;          -- масалан 200
   ```
4. Барои **ҳар** booking-id, дар **transaction-и алоҳида** (НЕ як tx барои ҳама — lock-и танг):
   1. `SELECT ... FOR UPDATE` Booking-ро бо ҳамон `id` (row lock).
   2. **Re-check (guard-and-check):** `status == 'ACTIVE' AND expires_at <= now()`? Агар НЕ (масалан дар байн convert/extend шуд) → **skip бе хато** (race, §11).
   3. Гузариш: `status = 'EXPIRED'`, `row_version += 1`, `updated_by = null`, `updated_at = now()`.
   4. Deposit (агар `deposit_status='PAID'`): гузориш ба `REFUNDED` ё `FORFEITED` **тавассути event ба Payments** (сиёсат O-BOOK-2) — НЕ таҳрири мустақими Payment (cross-domain фақат event).
   5. **Emit `booking.expired`** ба **outbox** (дар ҳамон transaction — atomicity).
   6. Commit.
5. Пас аз commit: **outbox relay** event-ро publish мекунад → **Properties consumer** Unit-ро `reserved → available` мегузаронад (T3); **Notifications** огоҳӣ мефиристад; **Chessboard** projection нав мешавад (WS push → [../06-api/websocket-events.md](../06-api/websocket-events.md)).
6. Агар `LIMIT` пур шуд (боз номзад ҳаст) → sub-task худро дубора enqueue мекунад (continuation) ё интервали навбатӣ мегирад.

> **Муҳим — Unit release тавассути event, НЕ дар ҳамон tx-и Booking.** Booking domain **бевосита** ба Unit ORM reach-in намекунад (dependency rule қатъӣ). Гузариши Unit кори **Properties consumer** аст. Ин eventual consistency медиҳад (Unit чанд сония пас аз `EXPIRED` `available` мешавад). Ниг. §8 (агар relay ноком).

### 5.3 Псевдокод (кӯтоҳ — барои фаҳмонидан, НЕ production)

```python
@shared_task(bind=True, acks_late=True)          # at-least-once → idempotency ҳатмӣ
def expire_bookings_for_company(self):
    cid = get_current_company()                  # аз header (tenant context)
    ids = list(Booking.objects
               .filter(company_id=cid, status="active", expires_at__lte=now())
               .order_by("expires_at")
               .values_list("id", flat=True)[:BATCH])
    for bid in ids:
        with transaction.atomic():
            b = (Booking.objects
                 .select_for_update()
                 .get(id=bid, company_id=cid))
            if b.status != "active" or b.expires_at > now():
                continue                          # race: convert/extend бурд — skip
            b.status = "expired"
            b.row_version += 1
            b.save(update_fields=["status", "row_version", "updated_at"])
            outbox.emit("booking.expired", {      # ҳамон tx (atomic)
                "company_id": cid, "booking_id": b.id, "unit_id": b.unit_id,
                "reason": "auto_expiry", "occurred_at": now().isoformat(),
            })
        # commit → outbox relay → Properties: unit.status='available'
```

---

## 6. States (ҳолатҳо)

Ин workflow танҳо **як гузариши domain** (B7)-ро амалӣ мекунад; state machine-и пурра → [../03-domains/bookings.md](../03-domains/bookings.md) §7.2 ва [../05-data/status-transitions.md](../05-data/status-transitions.md).

| Аз | Ба | Trigger | Guard | Actor | Таъсир ба Unit |
|---|---|---|---|---|---|
| `ACTIVE` | `EXPIRED` | expiry sweep | `now ≥ expires_at` **ва** ҳанӯз `ACTIVE` | System (Celery) | `reserved → available` (event T3) |
| `ACTIVE` | `ACTIVE` | (reminder) | `expires_at - now ≤ window` | System | — (ҳолат тағйир намеёбад) |

**Гузаришҳое ки ин workflow фире НАМЕКУНАД (вале бо он race доранд):**
- `ACTIVE → ACTIVE` (extend, `expires_at` нав — B6) — оғозгари **manager**.
- `ACTIVE → CONVERTED` (convert — B9) — оғозгари **manager**.
- `ACTIVE → CANCELLED` (cancel/release — B8) — оғозгари manager/head/customer.

**Terminal:** `EXPIRED` terminal аст — `EXPIRED → ACTIVE` (реактиватсия) **манъ**; барои боз hold, бронь-и **нав** сохта мешавад (Unit бояд `available` бошад). Ниг. §7.2 domain.

**Timeline (визуалӣ):**
```
hold_started_at                      expires_at - 24h        expires_at
      │                                    │                      │
      ▼                                    ▼                      ▼
   [ACTIVE] ─────────────────────── booking.expiring_soon ── [EXPIRED]
   Unit=reserved                     (reminder → manager)     Unit→available
                                                              (booking.expired)
```

---

## 7. Events (ҳодисаҳо)

Publish тавассути **outbox pattern** (atomicity бо DB commit → poller relay publish; → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)). WS payload → [../06-api/websocket-events.md](../06-api/websocket-events.md).

| Event | Вақти тавлид | Producer | Consumer | Таъсир |
|---|---|---|---|---|
| `booking.expiring_soon` | reminder sweep (§5.1) | bookings | Notifications (manager + Customer) | SMS/email/in-app/WS |
| `booking.expired` | expiry gузариш (§5.2) | bookings | **Properties** (Unit→`available`, T3), Notifications, Chessboard, Audit | Unit озод |
| `booking.deposit_settled` *(агар deposit)* | ҳамроҳи expiry | bookings | **Payments** (refund/forfeit reversal), Audit | Deposit сторно (O-BOOK-2) |

Payload-и минималӣ (бе PII/нархи барзиёд):
```json
{
  "event": "booking.expired",
  "company_id": "…uuid…",
  "booking_id": "…uuid…",
  "unit_id": "…uuid…",
  "actor_id": null,
  "reason": "auto_expiry",
  "request_id": "task_…",
  "occurred_at": "2026-07-25T09:05:00Z"
}
```

> **Ҳамоҳангсозии Unit.** `booking.expired → reserved→available` маҳз T3-и [../03-domains/properties.md](../03-domains/properties.md) аст. Properties = consumer, bookings = producer → dependency rule риоя (bookings ба Properties reach-in намекунад).

---

## 8. Failure scenarios & rollback (сенарияҳои ноком ва бозгашт)

| # | Ноком | Таъсир | Detection | Mitigation / rollback |
|---|---|---|---|---|
| F-1 | **Worker crash** пас аз commit (`EXPIRED`), пеш аз ack | Task дубора run мешавад | `acks_late` requeue | Guard-and-check §5.2.4.2: дуюм бор `status='EXPIRED'`-ро дида **skip** (idempotent). Zarar нест. |
| F-2 | **Worker crash** пеш аз commit | Booking ҳанӯз `ACTIVE`, Unit ҳанӯз `reserved` | Task requeue / scan-и навбатӣ | Гузариш аз аввал; hech commit-и қисман нест (atomic tx). |
| F-3 | **Outbox relay ноком** (event publish нашуд) | Booking=`EXPIRED`, вале Unit ҳанӯз `reserved` (номувофиқ) | Relay lag metric; reconcile job | Relay retry (at-least-once); **reconcile job** (Assumption A-BOOK-4) Unit↔Booking-ро ислоҳ мекунад: `EXPIRED` booking + `reserved` unit → unit `available`. |
| F-4 | **Redis down** | Sweep enqueue намешавад; Booking-ҳо дертар мебароянд | Health check, Beat error | Scan idempotent — вақте Redis барқарор шуд, sweep-и навбатӣ ҳама overdue-ро мегирад (гумшавӣ нест, танҳо таъхир). |
| F-5 | **Ду Beat instance** | Sweep дукарата enqueue | Ops alert | Танҳо як Beat (leader lock / deployment constraint); ҳатто дукарата — guard-and-check зарарро сифр мекунад. |
| F-6 | **Notification ноком** (SMS gateway) | Reminder/expiry огоҳӣ нарасид | Notification retry queue | Notifications домен retry/backoff дорад; expiry-и **худи** Booking новобаста ба огоҳӣ иҷро мешавад (огоҳӣ best-effort, транзаксия НЕ). |
| F-7 | **Deposit refund event ноком** | Booking `EXPIRED`, вале deposit ҳанӯз `PAID` | Payments outbox lag | Retry; deposit settlement idempotent (reversal бо `booking_id` key); reconcile. |
| F-8 | **Tenant-и калон, sweep timeout** | Баъзе booking дар ин run намебароянд | Task duration metric | Batch/`LIMIT` + continuation enqueue (§5.2.6); interval-и навбатӣ бақияро мегирад. |

**Rollback принсип:** ҳар transaction **atomic** аст — ё `EXPIRED`+outbox ҳарду commit мешаванд, ё ҳеҷ кадом. Rollback-и дастӣ лозим нест; номувофиқии cross-domain (F-3/F-7) бо **reconcile job** ислоҳ мешавад, НЕ бо rollback-и Booking (`EXPIRED` дуруст боқӣ мемонад).

---

## 9. Idempotency & concurrency (такрорнопазирӣ ва ҳамзамонӣ)

### 9.1 Idempotency

- **Expiry idempotent аз рӯи табиат:** guard `status='ACTIVE'`. Дубора-run → Booking аллакай `EXPIRED` → skip. **Idempotency key лозим нест** барои худи гузариш (natural idempotency беҳтар аст — [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md) §11).
- **Reminder НЕ idempotent аз рӯи табиат** (side-effect-и SMS). Бинобар ин **dedup key** `remind:booking:{id}:{window_bucket}` (Redis TTL ё `reminder_sent_at` дар DB). Дубора-run → key мавҷуд → skip. Вагарна корбар ҳар interval SMS мегирад.
- **Deposit settlement:** idempotency key `deposit_settle:booking:{id}` дар Payments — reversal фақат як бор (immutable ledger, сторно).

### 9.2 Concurrency — race бо convert/extend/cancel

Ин критикӣтарин қисми workflow. Ҳамаи амалҳо ба **як сатри Booking** даст мезананд ва `SELECT ... FOR UPDATE` мегиранд → сериализатсия.

| Race | Кӣ ғолиб | Натиҷа |
|---|---|---|
| **expire vs extend** | Кӣ аввал lock гирифт ва commit кард. | Агар **extend** аввал: `expires_at` нав > now → expiry guard-and-check `expires_at > now` → **skip**. Booking `ACTIVE` мемонад. Агар **expire** аввал: booking `EXPIRED` → extend re-lock карда `status != ACTIVE` мебинад → `booking_not_active` (409) ба manager. |
| **expire vs convert** | Кӣ аввал lock+commit. | Агар **convert** аввал: booking `CONVERTED` → expiry guard `status != 'ACTIVE'` → **skip**. Агар **expire** аввал: booking `EXPIRED` → convert guard `status='ACTIVE'` fail → `booking_expired` (409); manager бояд бронь-и нав созад. |
| **expire vs cancel** | Кӣ аввал. | Ҳарду ба terminal мебаранд ва Unit-ро озод мекунанд. Дуюм guard-и `status='ACTIVE'` fail → skip / no-op. Unit як бор озод (event idempotent аз рӯи Unit target status). |
| **expire vs expire** (дукарата) | Аввалин. | Дуюм `status='EXPIRED'` → skip (F-1). |

**Механизмҳо (қабат-ба-қабат):**
1. **`SELECT FOR UPDATE`** дар Booking-и мушаххас — талошҳои ҳамзамонро сериал мекунад то commit.
2. **Guard-and-check** пас аз lock (`status`, `expires_at` дубора хонда мешавад) — вазъ метавонад аз scan то lock тағйир ёбад.
3. **`row_version`** (optimistic) — барои амалҳои API (extend/cancel); expiry `row_version`-ро зиёд мекунад, пас extend-и параллел бо version-и кӯҳна → `409 optimistic_lock_conflict`.
4. **`transaction per booking`** — хатои як booking дигаронро rollback намекунад; lock кӯтоҳ.

> **Race hech гоҳ double-effect намедиҳад:** Unit ду бор озод намешавад, Contract ду бор сохта намешавад, deposit ду бор reversal намешавад — ҳама тавассути status guard + event target-state (idempotent projection). Ниг. тестҳо §12.

---

## 10. Performance (иҷроиш)

- **Index-и калидӣ:** `(company_id, status, expires_at)` — ҳам барои expiry scan, ҳам reminder window. Be ин index scan = seq-scan-и гарон.
- **Batch/chunk:** `LIMIT :batch_size` (масалан 200) + continuation — то transaction/lock кӯтоҳ ва memory паст.
- **Transaction per booking**, НЕ як tx барои ҳама — lock-и танг, дигар амалҳо (convert/extend) блок намешаванд.
- **Fan-out per tenant** — query-и cross-tenant глобалӣ манъ (isolation + хатои як tenant дигаронро fail намекунад). Trade-off: бо ҳазорон tenant coordinator task-и зиёд → chunk кардани tenant-ҳо.
- **Interval tuning:** 5 дақ expiry vs latency-и «Unit озод» — тезтар interval = latency камтар, вале load бештар. Config per environment.
- Reminder query танҳо `ACTIVE`-и наздик — index range scan, сабук.

---

## 11. Validation (тафтиш)

- **Header:** `company_id` дар sub-task мавҷуд ва валид (UUID); tenant `is_active`. Нодуруст → `Reject(requeue=False)` + alert (§17 background-jobs).
- **Guard-and-check (ҳатмӣ):** пеш аз ҳар side-effect дубора: `status='ACTIVE'`, `expires_at<=now()`. Вазъ метавонад аз enqueue то execute тағйир ёбад.
- **Reminder dedup:** пеш аз emit — `reminder_sent_at`/Redis key санҷида мешавад.
- **`expires_at` санҷиш:** танҳо `NOT NULL` бронҳо; `DRAFT` (бе `expires_at`) ин sweep-ро намегирад.
- **Deposit:** агар `deposit_status='PAID'`, сиёсати refund/forfeit (O-BOOK-2) татбиқ; вагарна танҳо гузариш.
- **Tenant scope:** query ҳамеша `company_id`-filtered (tenant-scoped manager) — cross-tenant scan **CRITICAL** манъ (§14 domain, тест §12).

---

## 12. Edge cases (ҳолатҳои канорӣ)

- **Extend дар лаҳзаи expiry** — extend аввал lock гирифт: `expires_at` нав → expiry skip (guard). Booking `ACTIVE`. (§9.2)
- **Convert дар лаҳзаи expiry** — convert аввал: booking `CONVERTED`, expiry skip. Expire аввал: convert → `booking_expired` 409.
- **Clock skew** — worker/DB соат фарқ дорад → `now()`-и **DB** истифода мешавад (`expires_at <= now()` дар SQL, НЕ Python time), то skew таъсир накунад.
- **`expires_at` дар оянда пас аз extend, вале scan-и кӯҳна id-ро гирифт** — guard `expires_at > now` → skip. Хато нест.
- **Booking `PENDING_APPROVAL` бо `expires_at` гузашта** — оё мебарояд? **Open Q O-BOOK-3** — approval-и дерафтода Unit-ро дароз hold мекунад. Пешниҳод: approval SLA-и алоҳида, НЕ ҳамин expiry sweep. Дар MVP ин sweep танҳо `ACTIVE`-ро мегирад (Assumption A-EXP-3).
- **Reminder фиристода шуд, баъд manager extend кард** — `expires_at` нав; reminder-и қаблӣ дигар боэътибор нест; window-и нав → reminder-и нав ҳангоми наздикшавӣ (dedup key аз `window_bucket` вобаста).
- **Deposit пардохта, expiry** — event `booking.deposit_settled` → Payments reversal (refund/forfeit, O-BOOK-2); НЕ ҳазфи Payment.
- **Tenant suspended** — sweep company-и ғайрифаъолро намегирад (A-EXP-1); бронҳо дар `reserved` мемонанд то реактиватсия ё дастӣ.
- **Expiry дар лаҳзаи cancel-и Customer** — ҳарду терминал + Unit озод; guard якеро skip мекунад; натиҷа идемпотент.
- **Beat missed (хомӯш буд 1 соат)** — restart → scan-и навбатӣ **ҳама** overdue-ро якбора мебарорад (гумшавӣ нест, batch/continuation).

---

## 13. Audit (аудит)

Append-only `audit_log` (→ [../03-domains/audit.md](../03-domains/audit.md), context). Ҳар гузариши expiry сабт мешавад:

- **Action:** `booking.expired` (auto).
- **`source = 'system'`**, **`actor = null`** (Celery — корбар нест).
- **Fields:** `company`, `branch` (аз Booking), `entity_type='Booking'`, `entity_id`, `old={status:'ACTIVE', expires_at}`, `new={status:'EXPIRED'}`, `reason='auto_expiry'`, `request_id=task_id`, `ip=null`, `user_agent='celery'`, `ts`.
- **Reminder** одатан дар `audit_log` **сабт намешавад** (кам-арзиш, noise); ба ҷои он дар `notification_log` (→ [../02-product/notification-matrix.md](../02-product/notification-matrix.md)) — Assumption A-EXP-4.
- **Deposit settlement** алоҳида дар Payments ledger + audit (сторно траса).
- Audit **immutable** — таҳрир/ҳазф намешавад.

---

## 14. Acceptance criteria (меъёрҳои қабул)

- [ ] Booking-и `ACTIVE` бо `expires_at <= now()` тавассути Celery Beat sweep дар ≤ 1 interval ба `EXPIRED` мегузарад.
- [ ] Пас аз `EXPIRED`, Unit тавассути event `booking.expired` ба `available` мегузарад (T3, eventual — чанд сония).
- [ ] `booking.expiring_soon` reminder дар window-и пеш аз баромад (пешфарз 24h) **як бор** фиристода мешавад (dedup сабз — дубора-run SMS-и дукарата намедиҳад).
- [ ] **Race expire vs extend:** extend аввал → бронь `ACTIVE` мемонад, expiry skip; expire аввал → extend `booking_not_active`/409. Тести детерминистӣ сабз.
- [ ] **Race expire vs convert:** convert аввал → бронь `CONVERTED`, expiry skip; expire аввал → convert `booking_expired`/409. Contract ду бор сохта намешавад.
- [ ] **Idempotency:** дубора-иҷрои expiry task → бронь боз `EXPIRED` (як бор), Unit як бор озод, ягон double-effect.
- [ ] Гузариш **atomic**: `EXPIRED` + outbox event ё ҳарду commit ё ҳеҷ кадом (worker crash пеш аз commit → бронь `ACTIVE` мемонад).
- [ ] **Guard-and-check:** task пеш аз side-effect `status`/`expires_at`-ро дубора мехонад (тест: extend дар байни scan ва lock).
- [ ] **Tenant isolation:** sweep ҳеҷ гоҳ cross-tenant Booking-ро намебарорад/намегирад (fan-out per company; тест сабз).
- [ ] **Beat reliability:** пас аз restart/missed beat, overdue бронҳо дар sweep-и навбатӣ мебароянд (гумшавӣ нест).
- [ ] **Deposit:** ҳангоми expiry deposit тавассути event ба Payments refund/forfeit (сторно) мешавад, НЕ ҳазфи Payment (O-BOOK-2).
- [ ] **Reconcile:** агар event гум шуд (F-3), reconcile job Unit↔Booking-ро ислоҳ мекунад (`EXPIRED`+`reserved` → `available`).
- [ ] Ҳар expiry дар `audit_log` бо `source=system`, `actor=null`, `reason='auto_expiry'`, `old`/`new`.

---

## 15. Assumptions & Open questions (иловагӣ ба домен)

**Assumptions** (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md)):
- **A-EXP-1** — Tenant-и suspended/inactive sweep намешавад; бронҳояш дар `reserved` мемонанд то реактиватсия.
- **A-EXP-2** — Reminder window пешфарз **24 соат** пеш аз `expires_at`; config per company/project. (Оё чанд reminder — 48h + 24h + 2h? — Open Q O-EXP-1.)
- **A-EXP-3** — Ин sweep танҳо `status='ACTIVE'`-ро мебарорад; `PENDING_APPROVAL` бо мантиқи ҷудо (approval SLA) идора мешавад.
- **A-EXP-4** — Reminder дар `notification_log` сабт мешавад, НЕ `audit_log` (noise-ро кам мекунад).

**Open questions** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md), ҳамоҳанг бо O-BOOK-* дар [../03-domains/bookings.md](../03-domains/bookings.md) §19):
- **O-EXP-1** — Чанд сатҳи reminder (48h/24h/2h) ё танҳо як? Ба notification matrix вобаста.
- **O-EXP-2** — Interval-и expiry sweep — 5 дақ кофист, ё Unit-и «гарм» ETA task-и зудтар мехоҳад?
- **O-BOOK-3** (такрор) — Оё `PENDING_APPROVAL` `expires_at` дорад ва бо кадом механизм мебарояд?
- **O-BOOK-2** (такрор) — Сиёсати deposit ҳангоми expiry: refund пурра / forfeit / қисман?
- **O-EXP-3** — Оё «grace period»-и кӯтоҳ (масалан 30 дақ пас аз `expires_at`) пеш аз озод кардани Unit лозим аст, то manager-и «дар остона» convert-ро анҷом диҳад?
