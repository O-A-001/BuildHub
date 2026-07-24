# Background Jobs — Celery + Beat (коркарди фонӣ)

> Домен: `04-architecture` · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс)
> Пайвандҳо: [event-architecture](./event-architecture.md) · [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Ҳадаф)

Ин ҳуҷҷат меъмории **background job processing** (коркарди вазифаҳои фонӣ / фоновые задачи)-и BuildHub-ро муайян мекунад: чӣ тавр Celery + Celery Beat дар доираи **modular monolith** ва **multi-tenant (SHARED DB + SHARED SCHEMA)** кор мекунад.

Ҳадафҳои асосӣ:

- Ҳама коркарди вазнин, суст ё вақтбандишуда (scheduled)-ро аз request/response cycle ҷудо кардан (масалан notification, PDF, Excel import, report).
- Кафолати **tenant isolation** дар ҳар task — ҳеҷ task бидуни `company_id` context иҷро намешавад.
- Кафолати **idempotency** ва **at-least-once delivery** бидуни таъсири дукарата (double-effect) ба money/stock/booking.
- Ҳалли **scheduled business jobs**: booking expiry, overdue lead follow-up, payment due reminder, daily-report missing.
- Мушоҳида (monitoring), retry policy ва бартараф кардани **poison task** (задача-отравитель).

## 2. Scope (Доира)

**Дар доира (In scope):**

- Celery worker topology, queue design, routing.
- Tenant context propagation дар task header.
- Retry/backoff, idempotency, deduplication.
- Celery Beat scheduled tasks (MVP).
- Monitoring, alerting, dead-letter/poison handling.

**Берун аз доира (Out of scope):**

- Domain event dispatch mechanics ва event schema → ниг. [event-architecture](./event-architecture.md).
- WebSocket/realtime push → ниг. [06-api/websocket-events](../06-api/websocket-events.md).
- Notification channel logic (SMS/email/push template) → ниг. [02-product/notification-matrix](../02-product/notification-matrix.md) ва домени [notifications](../03-domains/notifications.md).
- Excel import parsing rules → домени [imports-exports](../03-domains/imports-exports.md).
- Deployment/scaling infra (Kubernetes, autoscaling) → `10-infrastructure` (Open Question дар поён).

## 3. Actors (Иштирокчиён)

| Actor | Навъ | Нақш дар система |
|---|---|---|
| **API request handler** | Django/DRF | Task-ро enqueue мекунад (producer), ҳеҷ гоҳ synchronously интизор намешавад. |
| **Domain event dispatcher** | Internal | Пас аз commit, event-ро ба handler task табдил медиҳад. Ниг. [event-architecture](./event-architecture.md). |
| **Celery worker** | Process | Task-ро аз queue мегирад ва иҷро мекунад (consumer). |
| **Celery Beat** | Scheduler | Task-ҳои вақтбандишударо тибқи schedule ба queue мефиристад. |
| **Redis** | Broker + result | Message broker ва (танҳо барои баъзе task) result backend. |
| **Flower / monitoring** | Ops tool | Worker/queue-ро мушоҳида мекунад. |
| **On-call engineer** | Human | Ба poison task ва alert ҷавоб медиҳад. |

> `Company`/`Tenant` худаш actor нест, вале **ҳар task ба як `company_id` тааллуқ дорад** (ба истиснои чанд platform-level maintenance task, ки махсус қайд мешаванд).

## 4. Definitions (Таърифҳо)

Танҳо истилоҳҳои хоси ин ҳуҷҷат; истилоҳи умумӣ → [GLOSSARY](../GLOSSARY.md).

- **Task** — воҳиди кори фонӣ (единица фоновой работы), функсияи Python бо декоратори `@shared_task`.
- **Queue** — навбати номдор дар Redis, ки task-ҳо интизор мешаванд.
- **Producer** — коде, ки task-ро enqueue мекунад (`.delay()` / `.apply_async()`).
- **Consumer / Worker** — процесси иҷрокунандаи task.
- **Beat** — scheduler-и Celery, ки periodic task-ро мефиристад.
- **Idempotency key** — калиди беназир, ки такрори иҷрои ҳамон task-ро безарар мекунад.
- **Dedup (deduplication)** — пешгирии enqueue шудани як task ду бор дар вақти наздик.
- **Poison task** — task-е, ки такрор ба такрор fail мешавад ва queue-ро банд/заҳролуд мекунад (задача-отравитель).
- **DLQ (dead-letter queue)** — навбати task-ҳои шикастхӯрдаи ниҳоӣ барои таҳлил.
- **Visibility timeout** — муддате, ки Redis task-и гирифташударо аз worker-и дигар пинҳон медорад; агар ack нашавад, дубора намоён мешавад.

## 5. Business rules (Қоидаҳои асосӣ)

- **BR-BJ-01 — Ҳеҷ task бидуни tenant context.** Ҳар task бояд `company_id` дар header дошта бошад. Task бидуни он → фавран `reject` + alert. Истисно: platform maintenance task бо `tenant_scope="platform"` махсус.
- **BR-BJ-02 — Task зуд бармегардад (producer).** Enqueue дар дохили request ≤ 5ms; ҳеҷ синхронӣ интизор нашав.
- **BR-BJ-03 — Enqueue пас аз commit.** Task-ро **пас аз** `transaction.on_commit()` мефиристем, то ба маълумоти ҳанӯз commit-нашуда реҷа накунад. (Race: worker метавонад пеш аз commit шурӯъ кунад.)
- **BR-BJ-04 — Money/stock/booking task бояд idempotent бошад.** At-least-once delivery маънои такрор дорад; таъсир бояд танҳо як бор шавад (ниг. §11).
- **BR-BJ-05 — Retry маҳдуд.** Ҳар task `max_retries` дорад; пас аз он → DLQ + alert, НЕ retry беохир.
- **BR-BJ-06 — Idempotent scheduled job.** Beat метавонад як task-ро ду бор фиристад (missed-beat/restart); scheduled job бояд аз `run_date`/business-state guard истифода барад.
- **BR-BJ-07 — Priority ba real-time.** Notification (user-facing) аз report/import муҳимтар; queue-ҳои алоҳида (§7).
- **BR-BJ-08 — Task-и дароз (long) queue-и намуна (default)-ро банд намекунад.** Import/report → queue-и ҷудогона + worker-и ҷудогона.

## 6. Data model (Модели маълумот)

Celery худ state-и худро дар Redis нигоҳ медорад, вале BuildHub якчанд jadval-и ёрирасон дорад. (Entity canonical → [05-data/entity-catalog](../05-data/entity-catalog.md).)

### 6.1 `task_execution` (audit/observability, append-mostly)

```text
task_execution
  id                 UUID PK
  company_id         FK Company  NULL  (NULL = platform task)
  task_name          text        # "notifications.send_sms"
  task_id            text UNIQUE  # Celery task id
  idempotency_key    text NULL   # unique per (company_id, logical op)
  queue              text
  status             enum(queued, started, success, retry, failed, dead)
  attempts           int default 0
  args_digest        text        # sha256 аз args (PII нест)
  scheduled_for      timestamptz NULL  # барои countdown/eta
  started_at         timestamptz NULL
  finished_at        timestamptz NULL
  error_class        text NULL
  error_message      text NULL   # truncated, sanitized
  request_id         text NULL   # trace ба API request
  created_at         timestamptz
  UNIQUE (company_id, idempotency_key)   # partial: WHERE idempotency_key IS NOT NULL
```

### 6.2 `task_dedup_lock` (short-lived, барои enqueue dedup)

Дар амал ин **Redis key** аст (НЕ table), бо TTL:

```text
key:  dedup:{company_id}:{task_name}:{scope_hash}
val:  task_id
ttl:  dedup_window (масалан 60s)
```

> **Assumption [A-BJ-01]:** `task_execution` ба PostgreSQL навишта мешавад (НЕ Redis-only), то audit ва post-mortem боқӣ монад. Redis result backend танҳо барои task-ҳое, ки натиҷаро sync мехонанд (кам). Ниг. [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

## 7. Queue design (Тарҳи навбатҳо)

### 7.1 Queue-ҳо (MVP)

| Queue | Мақсад | Priority | Concurrency (Assumption) | Мисол |
|---|---|---|---|---|
| `realtime` | User-facing, ҳассос ба таъхир | Баланд | якчанд worker | in-app notification, WebSocket fan-out trigger |
| `notifications` | SMS/email/push (берунӣ, retry-prone) | Миёна-баланд | pool алоҳида | OTP SMS, booking confirm SMS |
| `default` | Domain event handler, кори кӯтоҳ | Миёна | асосӣ | recalc chessboard cache, audit projection |
| `heavy` | Кори дароз ва CPU/IO-вазнин | Паст | worker ҷудо, prefetch=1 | Excel import, PDF contract, report generation |
| `scheduled` | Танҳо аз Beat меояд | Миёна | алоҳида | booking expiry sweep, payment-due sweep |
| `dlq` | Dead-letter (poison) | — | consumer нест (manual) | task-и ниҳоӣ шикастхӯрда |

**Rationale:** Ҷудокунии queue аз **head-of-line blocking** ҳимоя мекунад — import-и 200,000-сатрӣ набояд OTP SMS-ро таъхир диҳад.
**Trade-off:** Зиёд queue = мураккабии ops ва worker sizing.
**Risk:** Нодуруст routing → task дар queue-и хато меафтад ва SLA вайрон мешавад. Mitigation: routing дар як ҷои марказӣ (`CELERY_TASK_ROUTES`), тест.
**Alternative:** Як queue + priority танҳо — рад шуд, чун Redis priority weak аст ва heavy task ҳанӯз блок мекунад.

### 7.2 Routing (мисоли конфиг)

```python
CELERY_TASK_ROUTES = {
    "notifications.send_sms":        {"queue": "notifications"},
    "notifications.send_email":      {"queue": "notifications"},
    "realtime.push_event":           {"queue": "realtime"},
    "imports.run_excel_import":      {"queue": "heavy"},
    "documents.render_contract_pdf": {"queue": "heavy"},
    "reports.generate":              {"queue": "heavy"},
    "scheduled.*":                   {"queue": "scheduled"},
}
CELERY_TASK_DEFAULT_QUEUE = "default"
CELERY_WORKER_PREFETCH_MULTIPLIER = 1   # барои heavy; realtime метавонад бештар бошад
CELERY_TASK_ACKS_LATE = True            # ack пас аз иҷро → at-least-once
CELERY_TASK_REJECT_ON_WORKER_LOST = True
```

> **`acks_late=True`** маънои at-least-once дорад → **idempotency ҳатмист** (BR-BJ-04). Ин қарори бунёдист: мо data loss-ро (task гум шавад) нисбат ба double-execution хатарноктар меҳисобем, бинобар ин at-least-once + idempotency-ро интихоб кардем на at-most-once.

## 8. Tenant context дар task (Multi-tenancy)

Ин муҳимтарин қисм барои BuildHub аст. `TenantScopedManager` ба `company_id`-и context такя мекунад; дар worker request/middleware нест — бинобар ин context-ро **дастӣ propagate мекунем**.

### 8.1 Механизм

1. **Producer** `company_id` ва `request_id`-ро аз context мегирад ва ба task header мегузорад:

```python
send_sms.apply_async(
    args=[booking_id],
    queue="notifications",
    headers={
        "company_id": str(current_company_id),
        "request_id": current_request_id,
        "actor_id": str(current_user_id),   # барои audit
    },
    idempotency_key=f"sms:booking_confirm:{booking_id}",
)
```

2. **Worker signal** (`task_prerun`) header-ро мехонад ва tenant context-ро set мекунад (contextvar / thread-local), сипас `task_postrun` онро тоза мекунад:

```python
@task_prerun.connect
def bind_tenant(sender, task_id, task, args, kwargs, **extra):
    company_id = task.request.get("company_id")
    if not company_id and getattr(task, "tenant_scope", "tenant") != "platform":
        raise Reject("missing company_id", requeue=False)   # → BR-BJ-01
    set_current_company(company_id)     # TenantScopedManager инро мехонад
    set_request_id(task.request.get("request_id"))

@task_postrun.connect
def unbind_tenant(**extra):
    clear_current_company()
    clear_request_id()
```

3. **Base task class** барои эҳтиёт (defense-in-depth): query-и cross-tenant → exception.

### 8.2 Қоидаҳо

- **Ҳеҷ гоҳ ORM object-и пурраро ба task нафирист** — танҳо `id` + `company_id`. Object stale мешавад ва serialization PII f-ро ба Redis мебарорад.
- Worker дохили task бо `company_id` object-ро дубора load мекунад → tenant scope худкор татбиқ мешавад.
- **Cross-tenant query дар task = CRITICAL incident** (ҳамон қоидаи умумии BuildHub). Base task тавассути `TenantScopedManager` guard мекунад; ҳар reach-in бе scope → block + alert.
- Platform task (масалан subscription billing sweep берун аз як tenant) бояд `tenant_scope="platform"` бо loop-и возеҳ аз рӯи company-ҳо кор кунад, НЕ query-и глобалӣ бе scope.

**Risk:** Агар `task_prerun` context-ро set накунад (bug/exception пеш аз bind), task метавонад бо context-и task-и қаблӣ (worker reuse) иҷро шавад → **tenant leak**. Mitigation: context-ро дар `task_prurun` ҳатман аввал `clear` кун, баъд `set`; `task_postrun` дар `finally` тоза кунад; тести concurrency.

## 9. Workflow (Ҷараёни асосӣ)

### 9.1 Enqueue → execute (умумӣ)

```
API/handler
  └─ business logic (DB write)
      └─ transaction.on_commit(lambda: task.apply_async(..., headers, idempotency_key))
                                            │
                                    Redis broker (queue)
                                            │
                            Celery worker (task_prerun → bind tenant)
                                            │
                            idempotency check (task_execution / Redis)
                              ├─ already done → return (no-op)
                              └─ new → execute → write result → mark success
                                            │
                                    task_postrun → clear context
```

### 9.2 Ҳолати retry

```
execute → transient error (SMS gateway 503)
   └─ self.retry(countdown=backoff(attempt), max_retries=N)
        └─ status=retry, attempts++
   ... агар attempts > max_retries → status=dead → route ба dlq + alert
```

## 10. Retry / Backoff (Такрор ва таъхир)

### 10.1 Категорияҳо

| Error навъ | Мисол | Сиёсат |
|---|---|---|
| **Transient** (гузаранда) | Gateway 5xx, network timeout, DB deadlock, `OperationalError` | Retry бо exponential backoff + jitter |
| **Rate-limited** | SMS provider 429 | Retry бо `Retry-After` (агар ҳаст) ё backoff дарозтар |
| **Permanent** (доимӣ) | Invalid phone, validation fail, 4xx (ба ҷуз 429) | **НЕ retry** → fail фавран, log, DLQ агар лозим |
| **Programming bug** | `KeyError`, `TypeError` | НЕ retry (такрор ҳам fail) → DLQ + alert |

### 10.2 Backoff formula

```python
@shared_task(
    bind=True,
    autoretry_for=(RequestException, OperationalError),
    retry_backoff=True,        # exponential: 2,4,8,16...
    retry_backoff_max=600,     # sqf 10 min
    retry_jitter=True,         # тасодуф → thundering-herd-ро пешгирӣ
    max_retries=6,
    acks_late=True,
)
def send_sms(self, booking_id): ...
```

- **Exponential backoff:** `min(base * 2**attempt, cap)` ± jitter.
- **`retry_jitter=True`** барои пешгирии **thundering herd** (ҳама retry-ҳо якбора).
- **`max_retries` мувофиқи навъ:** notification=6 (~10-15 дақ), report=3, webhook=8.
- **Permanent error → `raise Ignore()`/`Reject(requeue=False)`**, НЕ `self.retry`.

**Trade-off:** Backoff дароз = таҷрибаи корбар суст (SMS дер мерасад); кӯтоҳ = фишор ба provider. Барои OTP SMS backoff cap-и хурдтар (масалан 60s), чун арзиши вақт баланд.
**Risk:** Retry-и беохир дар error-и permanent → queue пур мешавад (poison). Mitigation: категоризатсияи error + `max_retries` + DLQ.
**Alternative:** Constant delay — рад шуд (spike-ҳоро суст мекунад).

## 11. Idempotency (Такрорнопазирии таъсир)

`acks_late=True` + at-least-once → як task метавонад ду бор иҷро шавад (worker crash пас аз side-effect, пеш аз ack). Барои money/stock/booking ин хатарнок аст.

### 11.1 Механизм — idempotency key + guard

```python
@shared_task(bind=True, acks_late=True)
def apply_payment(self, payment_id):
    key = f"apply_payment:{payment_id}"
    # атомӣ: try to claim
    created = TaskExecution.objects.get_or_create(
        company_id=get_current_company(), idempotency_key=key,
        defaults={"status": "started", "task_id": self.request.id},
    )
    if not created and existing.status == "success":
        return   # аллакай иҷрошуда → no-op (safe replay)
    ...
    # side-effect дар як transaction бо status=success
```

### 11.2 Қоидаҳо (мувофиқ ба BuildHub money/stock rules)

- **Ledger-like immutability:** Payment/stock task ҳеҷ гоҳ update-и destructive намекунад; танҳо **append** (нав сатр). Такрор → унику constraint онро блок мекунад. Ниг. домени [payments](../03-domains/payments.md), [finance](../03-domains/finance.md), [warehouses-inventory](../03-domains/warehouses-inventory.md).
- **Optimistic locking (`row_version`):** task-е, ки booking/stock-ро тағйир медиҳад, `SELECT ... FOR UPDATE` + `row_version` мегирад (ҳамон қоидаи API). Такрор бо `row_version`-и кӯҳна → рад. Ниг. [05-data/invariants](../05-data/invariants.md).
- **Idempotency-Key аз API** метавонад ба task header гузарад, то end-to-end як логикаи такрорнопазир бошад. Ниг. [06-api/endpoint-catalog](../06-api/endpoint-catalog.md).
- **Natural idempotency беҳтар аст:** ба ҷои "ирсоли SMS" (side-effect беруна) → "ensure SMS record exists then send if pending", то replay SMS-и дукарата нафиристад.

**Edge:** SMS gateway-и берунӣ **худ** idempotent нест — агар мо send кунем, баъд crash, дубора send → корбар 2 SMS мегирад. Mitigation: пеш аз send `provider_message_id`-ро дар DB бо `status=sending` сабт кун; агар аллакай `sent` → skip. 100% кафолат нест (gateway-side), вале эҳтимолро кам мекунад.

## 12. Deduplication (Даҳлатгирии enqueue)

Idempotency таъсирро як бор мекунад; **dedup** enqueue-и такрориро пешгирӣ мекунад (fan-out, double click, event storm).

### 12.1 Механизм — Redis dedup lock

```python
def enqueue_dedup(task, scope_key, window=60, **opts):
    lock = f"dedup:{get_current_company()}:{task.name}:{scope_key}"
    # SET NX EX — атомӣ
    if redis.set(lock, "1", nx=True, ex=window):
        task.apply_async(**opts)
    # вагарна: аллакай дар window enqueue шудааст → skip
```

### 12.2 Ҷойҳои истифода

- **Cache recalc:** 50 event дар як сония барои як project → як recalc task (`scope=project_id`, window=10s).
- **Daily report reminder:** як корбар дар як рӯз як reminder (`scope=user_id:date`).
- **WebSocket fan-out:** debounce-и update-и chessboard.

**Trade-off:** Dedup window кӯтоҳ = dedup кам; дароз = update дер мешавад (stale). Барои ҳар task алоҳида танзим.
**Risk:** Race — ду producer ҳамзамон `SET NX`; танҳо якто мебарад (drukoy skip). Ин дуруст аст, вале агар task-и барандаро crash кунад, дигараш аллакай skip шуда → кор гум мешавад. Mitigation: dedup танҳо барои task-ҳои **idempotent + retriable** (не барои "one-shot critical"); барои critical → idempotency (§11) не dedup.
**Alternative:** Celery `task_id` deterministic (ҳамон id → broker rejects duplicate) — Redis broker инро кафолат намедиҳад, бинобар ин Redis lock-и возеҳ.

## 13. Scheduled jobs — Celery Beat (Вазифаҳои вақтбандишуда)

Beat periodic task-ро мефиристад. Ҳама sweep-ҳо **multi-tenant-aware** ва **idempotent** мебошанд.

### 13.1 Schedule (MVP)

| Task | Schedule | Queue | Мақсад | Idempotency guard |
|---|---|---|---|---|
| `scheduled.expire_bookings` | ҳар 5 дақ | scheduled | Booking-и муддаташ гузашта → `expired`, Unit озод | `status=active AND expires_at<=now`; transition atomic |
| `scheduled.lead_followup_overdue` | соатӣ (кориварӣ) | scheduled | Lead бе activity > SLA → task/notification ба owner | `last_activity_at < now-SLA AND not notified_today` |
| `scheduled.payment_due_reminder` | рӯзе 1 бор (09:00 tenant TZ) | scheduled | Payment schedule due/наздик → reminder ба customer | `due_date IN window AND reminder_sent=false` |
| `scheduled.daily_report_missing` | рӯзе 1 бор (масалан 20:00) | scheduled | Employee/foreman daily-report нанавишта → alert ба manager | `report_date=today AND no report AND is_workday` |
| `scheduled.refresh_dashboard_cache` | ҳар 15 дақ | scheduled | Aggregate cache-и dashboard-ро нав кун | dedup window; recompute idempotent |
| `scheduled.cleanup_expired_signed_urls` | соатӣ | scheduled | Metadata-и signed URL-и кӯҳна тоза | idempotent delete |

> Business rule-ҳои канон (SLA, expiry duration) → [02-product/business-rules](../02-product/business-rules.md). Status transition-ҳо → [05-data/status-transitions](../05-data/status-transitions.md). Notification matrix → [02-product/notification-matrix](../02-product/notification-matrix.md).

### 13.2 Fan-out pattern (per-tenant)

Beat як **coordinator task** мефиристад; он аз рӯи tenant-ҳои фаъол loop мезанад ва барои ҳар кадом sub-task бо `company_id` header enqueue мекунад:

```python
@shared_task(tenant_scope="platform")
def expire_bookings_coordinator():
    for cid in Company.objects.active().values_list("id", flat=True):
        expire_bookings_for_company.apply_async(
            headers={"company_id": str(cid)}, queue="scheduled",
        )

@shared_task(bind=True)
def expire_bookings_for_company(self):
    now = timezone.now()
    qs = Booking.objects.filter(status="active", expires_at__lte=now)  # tenant-scoped
    for b in qs.select_for_update():   # optimistic/row lock
        b.expire(reason="auto_expiry")   # atomic transition + release Unit
        emit_event("booking.expired", b)   # → event-architecture
```

**Rationale (coordinator + per-tenant):** Як query-и глобалӣ cross-tenant хатар дорад ва tenant-scope-ро вайрон мекунад; loop-и возеҳ isolation-ро нигоҳ медорад ва хатои як tenant дигаронро fail намекунад.
**Trade-off:** Бо ҳазорон tenant coordinator loop зиёд task тавлид мекунад. Mitigation: batch/chunk кардани tenant-ҳо; агар лозим шуд queue-и алоҳида.
**Risk:** Timezone — payment reminder/daily-report "рӯзи корӣ" ба TZ-и tenant вобаста. Mitigation: `company.timezone` дар guard; sweep-и зуд-зуд (5 дақ барои expiry) TZ-агностик.

### 13.3 Beat reliability

- **Missed beat / restart:** Агар Beat хомӯш буд ва баъд боло омад, метавонад beat-и гузаштаро аз даст диҳад ё дукарата фиристад. Ҳамаи sweep **idempotent** тарҳ шудаанд (guard аз рӯи business-state, НЕ "фақат вақт").
- **Single Beat instance:** Танҳо **як** Beat process иҷозат дорад (ду Beat = task-и дукарата). Ниг. Failure §16.
- **Persistent schedule store:** Beat schedule дар DB (`django-celery-beat`) → runtime тағйир бе deploy, ва survive restart.

> **Assumption [A-BJ-02]:** `django-celery-beat` (DatabaseScheduler) истифода мешавад, то schedule-ҳо dynamic ва per-environment бошанд. Тасдиқ → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

## 14. Permissions (Иҷозатҳо)

Task-ҳо худ ба худ user-facing permission надоранд, вале:

- **Trigger permission:** Агар корбар report/import-ро manual enqueue кунад, permission (`reports.generate`, `imports.run`) дар **API layer ПЕШ аз enqueue** тафтиш мешавад. Task худ дубора тафтиш намекунад (context-и корбар ба худ дорад). Ниг. [02-product/permissions-matrix](../02-product/permissions-matrix.md).
- **Actor propagation:** `actor_id` дар header барои audit; task action-ро аз номи actor сабт мекунад.
- **Beat/platform task** actor надоранд → audit `source="system"`, `actor=null`.
- **Ops access:** Monitoring UI (Flower) бо auth алоҳида; enqueue/revoke дастӣ танҳо барои админҳои платформа.

## 15. API (Интерфейс)

Producer-ҳо (домени дигар) ин интерфейси дохилиро истифода мебаранд:

```python
# Namespaced task registry (per domain app)
notifications.tasks.send_sms.delay_tenant(booking_id, idempotency_key=...)
reports.tasks.generate.delay_tenant(report_spec_id)

# Helper "delay_tenant" худкор company_id/request_id/actor_id-ро аз context мегирад
```

- **Task naming:** `"{domain}.{action}"` (мисли permission), масалан `notifications.send_sms`, `bookings.expire`, `imports.run_excel_import`.
- **Public task-status API (Assumption):** Барои import/report-и дароз, корбар статусро мехонад: `GET /api/v1/jobs/{task_id}` → `{status, progress, result_url}`. Endpoint canonical → [06-api/endpoint-catalog](../06-api/endpoint-catalog.md); error envelope → [06-api/errors](../06-api/errors.md).
- **Cross-domain rule:** Домен танҳо task-и **худ**-ро ё task-и `common`-ро fire мекунад; ба task-и домени дигар мустақим reach-in манъ — ба ҷои он **domain event** мефиристад. Ниг. [event-architecture](./event-architecture.md).

## 16. Events (Ҳодисаҳо)

Ҳамкории task ва event ду тарафа:

- **Event → task:** Пас аз commit, event dispatcher handler-и мувофиқро enqueue мекунад (async handler). Ниг. [event-architecture](./event-architecture.md).
- **Task → event:** Task пас аз кор event мебарорад (масалан `booking.expired`, `payment.applied`), ки дигар handler-ҳо ва WebSocket push-ро ба ҳаракат меорад. Ниг. [06-api/websocket-events](../06-api/websocket-events.md).
- **Ordering:** Celery ordering кафолат намедиҳад. Handler-ҳо бояд ба тартиб такя накунанд; агар лозим → `chain`/`chord` ё guard аз рӯи state/version.
- **Outbox (Assumption [A-BJ-03]):** Барои кафолати "event-и муҳим гум нашавад" transactional outbox pattern (event → jadval дар ҳамон transaction → poller task publish) баррасӣ мешавад. Тасдиқ дар [event-architecture](./event-architecture.md) / [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

## 17. Validation (Тафтиш)

- **Header validation:** `company_id` (ба ҷуз platform), `request_id` мавҷуд ва валид (UUID). Нодуруст → `Reject(requeue=False)` + alert.
- **Argument validation:** Танҳо scalar/id (НЕ ORM object). Serializer barои args-и мураккаб; `args_digest` барои audit.
- **Idempotency key format:** `"{op}:{scope}"`, ≤ 255 char, deterministic.
- **Schedule validation:** Cron/interval валид; `django-celery-beat` DB constraint.
- **Guard-and-check:** Ҳар scheduled sweep пеш аз side-effect business-state-ро дубора мехонад (масалан booking ҳанӯз `active` аст?), чун вазъ метавонад аз enqueue то execute тағйир ёбад.

## 18. Failure scenarios (Сенарияҳои шикаст)

| # | Шикаст | Таъсир | Detection | Mitigation |
|---|---|---|---|---|
| F-01 | **Redis down** | Enqueue fail, worker idle | Health check, connection error | Producer graceful degrade (масалан fallback ба sync барои critical OTP? — Open Q); alert; Redis HA/persistence |
| F-02 | **Poison task** (доим fail) | Retry loop, queue пур, worker банд | `attempts>=max`, DLQ growth | `max_retries` → DLQ; error categorization; alert; manual replay пас аз fix |
| F-03 | **Worker crash пас аз side-effect, пеш аз ack** | Task дубора иҷро | — | `acks_late` + idempotency (§11) side-effect-ро як бор мекунад |
| F-04 | **Ду Beat instance** | Scheduled task дукарата | Дубора task_execution бо ҳамон scope | Single-Beat (leader lock / deploy constraint); sweep idempotent |
| F-05 | **Tenant context leak** (bind fail) | Cross-tenant data — CRITICAL | Base task guard raises; audit anomaly | `clear` пеш аз `set`; `postrun finally clear`; тест |
| F-06 | **Enqueue пеш аз commit** | Task ба маълумоти нонавишта реҷа | `DoesNotExist` дар worker | `transaction.on_commit`; retry (кӯтоҳ) барои race-и боқимонда |
| F-07 | **Queue backlog / spike** | Таъхири SLA | Queue depth metric | Autoscale worker (Open Q); dedup; priority queue |
| F-08 | **Long task worker restart (deploy)** | Import нимкора | Task interrupted | `acks_late` + resumable/chunked import; checkpoint дар DB |
| F-09 | **Result backend пур (Redis memory)** | Redis eviction, task гум | Memory metric | `result_expires` кӯтоҳ; ignore_result барои task-и бе натиҷа |
| F-10 | **Clock skew / DST** дар scheduled | Reminder дар вақти нодуруст | Log anomaly | UTC дохилӣ + tenant TZ дар guard; тести DST |

## 19. Security (Амният)

- **Tenant isolation (муҳимтарин):** §8. Cross-tenant дар task = CRITICAL. Base task guard + тест. Ниг. [08-security/threat-model](../08-security/threat-model.md).
- **Sensitive data дар broker:** Redis message args-ро plaintext дорад. **PII/secret-ро ба args нагузор** — танҳо id. Password/OTP/token ҳеҷ гоҳ дар task payload.
- **Redis security:** AUTH + TLS + network isolation; Redis дар public нест.
- **Signed URL:** Task-е, ки signed URL месозад, **authorization-ро ПЕШ аз signing** тафтиш мекунад (ҳамон қоидаи файл). Ниг. домени [documents](../03-domains/documents.md).
- **Log sanitization:** `error_message`/`args_digest` PII надоранд (digest, НЕ raw); log-и task бе secret.
- **Idempotency-Key spoofing:** Key ба `company_id` scope шудааст (`UNIQUE(company_id, key)`) — tenant-и дигар key-ро override карда наметавонад.
- **DoS/abuse:** Корбар наметавонад беохир heavy task enqueue кунад — rate limit дар API + queue quota per tenant (Assumption).

## 20. Audit (Аудит)

- Ҳар task side-effect-дор ба **append-only `audit_log`** менависад бо: `actor` (аз `actor_id` header ё `system`), `company`, `action` (`domain.action`), `entity_type/id`, `old/new`, `reason`, `request_id`, `source="celery"`, `ts`. Schema канон → [event-architecture](./event-architecture.md) / DECISIONS audit rule.
- **`task_execution`** (§6) observability-ро таъмин мекунад: attempts, status, timing, error — барои post-mortem ва poison analysis.
- **Traceability:** `request_id` аз API → task → event → audit; як trace ба охир.
- **Retention (Assumption):** `task_execution` ~90 рӯз, audit_log доимӣ. Тасдиқ → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

## 21. Performance (Иҷроиш)

- **Prefetch:** `heavy` queue → `prefetch_multiplier=1` (task-и дароз worker-ро дер банд накунад); `realtime`/`default` → prefetch бештар.
- **Concurrency model:** I/O-bound (SMS, HTTP) → `gevent`/`eventlet` pool; CPU-bound (PDF, Excel) → `prefork`. Ду навъи worker.
- **Batching/chunking:** Excel import ба chunk (масалан 1000 сатр/task) + `chord` барои finalize; report-и калон ба сегмент.
- **Result backend камтар:** `ignore_result=True` барои fire-and-forget (аксарият) — Redis memory сарфа.
- **Beat sweep cost:** Fan-out coordinator query-ро index-шуда нигоҳ дор (`expires_at`, `due_date`, `last_activity_at` index). Sweep аз рӯи index range, НЕ full scan.
- **SLA (Assumption):** OTP SMS enqueue→send p95 < 10s; notification < 30s; report async (корбар status мехонад). Тасдиқ дар `11-quality`.

## 22. Monitoring (Мушоҳида)

| Metric | Манбаъ | Alert threshold (Assumption) |
|---|---|---|
| Queue depth (per queue) | Redis / exporter | `realtime>100` ё `notifications>500` барои >2 дақ |
| Task failure rate | task_execution / Flower | > 5% дар 5 дақ |
| DLQ size | dlq queue | > 0 (ҳар poison → alert) |
| Retry rate | signals | spike нисбат ба baseline |
| Task latency (enqueue→start, exec time) | prerun/postrun timestamp | p95 аз SLA боло |
| Worker heartbeat / count | Celery inspect | worker кам аз min |
| Beat liveness | last-beat timestamp | beat > interval + grace нафиристод |
| Scheduled sweep completion | task_execution | sweep дар window иҷро нашуд |

- **ابзорҳо:** Flower (real-time), Prometheus exporter + Grafana (metric/alert), Sentry (exception).
- **Structured logging:** Ҳар лог `task_name`, `task_id`, `company_id`, `request_id`, `attempt` дорад → фильтр аз рӯи tenant/trace.
- **Health endpoint:** `/internal/health/celery` — broker reachable, worker active, beat alive.

## 23. Poison task handling (Идораи задача-отравитель)

Poison task = task-е, ки такрор fail мешавад ва queue-ро заҳролуд/банд мекунад.

**Стратегия:**

1. **Категоризатсия (§10):** Permanent/bug error → **фавран** ба DLQ, НЕ retry (retry бефоида, танҳо resource месӯзонад).
2. **`max_retries` cap:** Transient error ҳам пас аз N retry → DLQ (`status=dead`).
3. **DLQ (dead-letter):** Task-и ниҳоӣ ба `dlq` queue меравад; **consumer нест** — дастӣ таҳлил. `on_failure` handler `task_execution.status=dead` + payload-и sanitized нигоҳ медорад.
4. **Alert:** Ҳар вуруд ба DLQ → alert (Sentry/Slack) бо `task_name`, `company_id`, `error_class`.
5. **Circuit breaker (Assumption [A-BJ-04]):** Агар provider (масалан SMS gateway) fail rate баланд → circuit open, task-ҳо кӯтоҳ pause/backoff-и глобалӣ, то gateway барқарор шавад — thundering retry-ро пешгирӣ мекунад.
6. **Manual replay:** Пас аз fix (deploy/data), ops task-ро аз DLQ replay мекунад; idempotency (§11) такрори безарарро кафолат медиҳад.
7. **Isolation:** Poison дар як queue дигар queue-ҳоро fail накунад (queue separation §7) — OTP SMS аз poison report task осеб намебинад.

**Risk:** Poison бо side-effect-и қисман (нисфаш иҷро, баъд fail) → replay double-effect. Mitigation: side-effect-ро atomic/idempotent нигоҳ дор; checkpoint барои task-и бисёрзинагӣ.

## 24. Testing (Санҷиш)

- **Unit:** Task logic бо `CELERY_TASK_ALWAYS_EAGER=True` (sync) + mock provider.
- **Tenant context:** Тести махсус — task бе `company_id` → reject; task бо `company_id`-и A object-и B-ро дида наметавонад (leak тест).
- **Idempotency:** Ҳамон task-ро ду бор иҷро кун → як side-effect (payment/stock/booking).
- **Dedup:** Ду enqueue дар window → як task.
- **Retry:** Transient error → retry шумор; permanent → бе retry → DLQ.
- **Scheduled/idempotent sweep:** Ду бор коркард → як таъсир; тести timezone/DST.
- **Race:** `on_commit` — worker пеш аз commit шурӯъ накунад.
- **Poison:** `max_retries` → DLQ + alert fire.
- **Integration:** Redis реалӣ (не eager) барои broker behavior; концуррентӣ бо якчанд worker.

## 25. Risks (Хатарҳо — ҷамъбаст)

| Risk | Эҳтимол | Таъсир | Mitigation |
|---|---|---|---|
| Tenant context leak дар worker | Паст | CRITICAL | §8 guard + clear-before-set + тест |
| Double side-effect (money/stock) | Миёна | Баланд | Idempotency §11, ledger-append, row_version |
| Poison task queue-ро банд | Миёна | Миёна | Категоризатсия, DLQ, queue separation §23 |
| Ду Beat → dup schedule | Паст | Миёна | Single-Beat + idempotent sweep |
| Redis SPOF | Паст | Баланд | Redis HA/persistence; graceful degrade |
| SMS gateway дукарата (non-idempotent) | Миёна | Паст-Миёна | provider_message_id guard §11 |
| Backlog SLA breach дар spike | Миёна | Миёна | Priority queue, dedup, autoscale (Open Q) |

## 26. Open questions (Саволҳои кушода)

Ҳамаро ба [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) илова кунед:

- **OQ-BJ-01:** Worker autoscaling чӣ тавр? (Kubernetes HPA аз рӯи queue depth?) → `10-infrastructure`.
- **OQ-BJ-02:** Барои OTP SMS-и critical, ҳангоми Redis down оё sync fallback лозим аст ё танҳо fail?
- **OQ-BJ-03:** Per-tenant queue quota / rate limit (fairness) лозим аст? Дар кадом ҳадди tenant?
- **OQ-BJ-04:** Transactional outbox барои event delivery — ҳатмӣ ё Celery-and-commit кофист? (§16, event-architecture).
- **OQ-BJ-05:** `task_execution` retention ва storage (PG vs. Redis-only) — тасдиқ [A-BJ-01].
- **OQ-BJ-06:** Daily-report "рӯзи корӣ" ва payment reminder вақт — аз tenant setting? Календари идона?
- **OQ-BJ-07:** Circuit breaker барои provider-ҳои беруна — MVP ё баъдтар? [A-BJ-04].

## 27. Assumptions (Фарзияҳо)

Ба [ASSUMPTIONS](../ASSUMPTIONS.md) илова кунед:

- **A-BJ-01:** `task_execution` дар PostgreSQL (audit боқӣ монад); Redis result танҳо барои sync-read task.
- **A-BJ-02:** `django-celery-beat` DatabaseScheduler (schedule-и dynamic).
- **A-BJ-03:** Transactional outbox барои event-и муҳим баррасӣ мешавад.
- **A-BJ-04:** Circuit breaker барои provider-и беруна дар roadmap.
- **A-BJ-05:** Concurrency numbers (worker count, prefetch) placeholder — дар load test танзим.
- **A-BJ-06:** SLA-ҳо (OTP<10s ва ғ.) ибтидоӣ, дар `11-quality` тасдиқ.

## 28. Acceptance criteria (Меъёрҳои қабул)

- [ ] Ҳеҷ task бидуни `company_id` (ба ҷуз platform) иҷро намешавад; тест исбот мекунад.
- [ ] Queue-ҳо (`realtime, notifications, default, heavy, scheduled, dlq`) конфигурат ва routing тестшуда.
- [ ] Money/stock/booking task idempotent — тести double-run як side-effect медиҳад.
- [ ] Retry/backoff бо категоризатсияи error; permanent error retry намешавад.
- [ ] Ҳар 4 scheduled job (booking expiry, overdue follow-up, payment due, daily-report missing) кор мекунанд, idempotent ва tenant-scoped.
- [ ] Poison task пас аз `max_retries` → DLQ + alert; manual replay мавҷуд.
- [ ] Monitoring: queue depth, failure rate, DLQ, beat liveness metric + alert.
- [ ] Tenant leak тест (task-и A ба B дастрасӣ надорад) сабз.
- [ ] `request_id` trace аз API то task то audit_log пайваст.
- [ ] Enqueue пас аз `transaction.on_commit`; тести race сабз.

---

### Пайвандҳои алоқаманд (See also)

- [event-architecture](./event-architecture.md) — event → task, task → event, outbox.
- [06-api/websocket-events](../06-api/websocket-events.md) — realtime push пас аз task.
- [06-api/endpoint-catalog](../06-api/endpoint-catalog.md) · [06-api/errors](../06-api/errors.md) — job-status API.
- [02-product/notification-matrix](../02-product/notification-matrix.md) · [02-product/business-rules](../02-product/business-rules.md) · [02-product/reports-catalog](../02-product/reports-catalog.md).
- [05-data/status-transitions](../05-data/status-transitions.md) · [05-data/invariants](../05-data/invariants.md) · [05-data/entity-catalog](../05-data/entity-catalog.md).
- [08-security/threat-model](../08-security/threat-model.md).
- Домейнҳо: [notifications](../03-domains/notifications.md) · [payments](../03-domains/payments.md) · [bookings](../03-domains/bookings.md) · [crm](../03-domains/crm.md) · [imports-exports](../03-domains/imports-exports.md) · [documents](../03-domains/documents.md) · [tasks-daily-reports](../03-domains/tasks-daily-reports.md).
