# Future Service Extraction (Ҷудокунии ояндаи хизматҳо аз Modular Monolith)

> **Status:** Draft v1 · **Layer:** Architecture / evolution strategy · **MVP:** ❌ **НЕ дар MVP** — ин ҳуҷҷат **омодагӣ (readiness)** аст, на кор.
> **Nature:** Design-for-extraction. Максад — тавре Modular Monolith сохта шавад, ки баъдтар `notifications`, `files`, `analytics`, `search`, `ai` бе **rewrite** ба service ҷудо шаванд.
> **Область:** архитектура; коди амалӣ дар MVP тағйир намеёбад ба ҷуз аз риояи қоидаҳои boundary-и аллакай қабулшуда.

**Марбут:** [architecture-overview](./system-context.md) · [system-architecture](./system-context.md) · [event-architecture](./event-architecture.md) · [async-and-realtime](./realtime-architecture.md) · [multi-tenancy](./multi-tenancy.md) · [concurrency-and-locking](../06-api/concurrency.md) · [files](./file-storage.md) · [tech-stack](../DECISIONS.md) · [notifications domain](../03-domains/notifications.md) · [documents domain](../03-domains/documents.md) · [analytics domain](../03-domains/analytics.md) · [event-architecture](./event-architecture.md) · [websocket-events](../06-api/websocket-events.md) · [errors](../06-api/errors.md) · [threat-model](../08-security/threat-model.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

BuildHub Core бо қарори қатъӣ **Modular Monolith** аст (ниг. [DECISIONS](../DECISIONS.md) — микросервис ҳоло **НЕ**). Аммо чор-панҷ домен табиатан «candidate for extraction» мебошанд: онҳо workload-и худ, scaling profile-и худ ва вобастагии сусти транзаксионӣ доранд. Ин ҳуҷҷат мегӯяд:

1. **Кадом** домейнҳо номзади ҷудошавӣ ба service мебошанд ва **чаро** (`notifications`, `files`, `analytics`, `search`, `ai`).
2. **Чӣ гуна** ҳоло дар монолит бисозем, то фардо ҷудокунӣ **evolution** бошад, на **rewrite** — тавассути чор рукн: **boundary contracts**, **event-driven decoupling**, **DB decoupling**, **strangler**.
3. **Кай** (trigger) ҷудокунӣ асоснок мешавад ва **кай не** (то он вақт монолит беҳтар аст).
4. Кадом **anti-pattern**-ҳо ҳозир coupling эҷод мекунанд, ки фардо rewrite-ро маҷбур мекунанд — ва барои ҳамин **ҳозир** манъ мешаванд.

> **Принсипи асосӣ:** «*extract-ready монолит*» ≠ «микросервис». Мо микросервис намесозем; мо танҳо **сарҳадҳоеро** нигоҳ медорем, ки ҷудошавӣ дар оянда operation-и mechanical (кӯчонидан) бошад, на бознависии логика.

**Rationale:** ислоҳи coupling дар монолит арзон аст (як codebase, refactor осон); ислоҳи coupling пас аз тақсими нодурусти service гарон аст (distributed rewrite, migration-и дода).
**Trade-off:** мо ҳоло каме «disiplin-и изофӣ» (module facade, event bus, outbox) мепардозем, ки барои монолити холис ҳатмӣ нест.
**Risk:** over-engineering — сохтани abstraction барои service-е, ки ҳеҷ гоҳ ҷудо намешавад (YAGNI).
**Mitigation:** ҳама рукнҳои ин ҷо (event bus, module boundary, tenant scoping) **новобаста аз ҷудошавӣ** ҳам барои монолит фоида доранд (testability, тартиб). Мо танҳо чизеро талаб мекунем, ки дар ҳар ду ҳолат арзиш дорад.
**Alternative (рад шуд):** «аввал монолит-и spaghetti, баъд ҳангоми ниёз refactor» — рад шуд, зеро реактивӣ ислоҳи сарҳад пас аз паҳншавии reach-in қариб ба rewrite баробар аст.

---

## 2. Scope (Доира)

### In scope (ин ҳуҷҷат)
- Меъёрҳои интихоби номзади service (extraction candidate scoring).
- Чор рукни омодагӣ: boundary contract, event-driven, DB decoupling, strangler migration.
- Профили ҳар як номзад: `notifications`, `files`, `analytics`, `search`, `ai` — сарҳад, данные ки соҳиб мешавад, event-ҳо, sync vs async, тартиби ҷудошавӣ.
- Trigger criteria (метрикаҳое, ки қарори ҷудошавиро асоснок мекунанд).
- Anti-pattern-ҳое, ки ҳозир манъ мешаванд.

### Out of scope
- **Ҷудокунии амалӣ дар MVP** — ҳеҷ service дар Phase 1 ҷудо намешавад.
- Kubernetes / service mesh / distributed tracing setup — infra-и оянда ([10-infrastructure](../10-infrastructure/)), FUTURE.
- Тақсими домейнҳои core транзаксионӣ (`crm`, `bookings`, `finance`, `properties`) — инҳо **ҳеҷ гоҳ** номзад нестанд (ниг. §5.6).
- Saga / distributed transaction orchestration — танҳо вақте лозим мешавад, ки service воқеан ҷудо шуд; ин ҷо танҳо event choreography.

> **Ин ҳуҷҷат ягон қарори «ҳозир service месозем»-ро қабул намекунад.** Ҳар ҷудошавии воқеӣ ба ADR-и алоҳида ниёз дорад (ниг. [14-decisions](../14-decisions/)).

---

## 3. Actors (Иштироккунандагон)

| Actor | Нақш дар ин контекст |
|---|---|
| **Platform / Backend team** | Риояи boundary rule ҳангоми навиштани домен; нигоҳдории event contract. |
| **Architecture reviewer** | Дар PR review reach-in cross-domain-ро рад мекунад; ADR-и ҷудошавиро тасдиқ мекунад. |
| **SRE / Infra (future)** | Ҳангоми ҷудошавии воқеӣ deploy, scaling, network-ро идора мекунад. |
| **Domain module (caller)** | Домейни транзаксионӣ (мас. `bookings`) ки event нашр мекунад ё аз facade-и `files`/`notifications` истифода мебарад. |
| **Candidate module** | `notifications`, `files`, `analytics`, `search`, `ai` — коде, ки фардо метавонад берун равад. |

Ин ҳуҷҷат **runtime actor** (корбар) надорад — он барои тим ва меъмор аст.

---

## 4. Definitions (Истилоҳот)

Манбаи расмӣ — [GLOSSARY](../GLOSSARY.md). Истилоҳоти калидии ин ҳуҷҷат:

- **Extraction candidate** — домейн-и Django app, ки метавонад бе rewrite ба service ҷудо шавад.
- **Module facade (public API)** — ягона нуқтаи даромади домейн барои домейнҳои дигар: functions/interface дар `<app>/api.py` (ё `services/`). Дигарон **танҳо** инро мехонанд, на модел/ORM-и дохилиро.
- **Reach-in** — дастрасии мустақим ба ORM/table/internal-и домейни дигар (мас. `Notification.objects.filter(...)` аз дохили `bookings`). **Манъи қатъӣ.**
- **Domain event** — факти рухдодаи ниёзи бизнес (past tense): `BookingConfirmed`, `PaymentRegistered`. Ниг. [event-architecture](./event-architecture.md).
- **Transactional Outbox** — ҷадвале дар ҳамон DB, ки event-ҳо дар **як транзаксия** бо тағйири данные навишта мешаванд; publisher онҳоро асинхронӣ ба bus/broker мефиристад. At-least-once кафолат.
- **Anti-corruption layer (ACL)** — қабати тарҷумаи contract-и берунӣ ба модели дохилӣ, то тағйири service-и берунӣ ба core таъсир нарасонад.
- **Strangler Fig** — намунаи migration: service нав тадриҷан вазифаҳоро аз монолит мегирад, дар ҳоле ки монолит кор мекунад; facade/router трафикро тадриҷан равона мекунад.
- **Bounded context** — сарҳади семантикӣ; ин ҷо ≈ як Django app.

---

## 5. Business rules — стратегияи ҷудошавӣ (қоидаҳо)

### 5.1 Чор рукни омодагӣ (обзор)

| Рукн | Дар монолит ЧӢ мекунем ИМРӮЗ | Чиро осон мекунад ФАРДО |
|---|---|---|
| **R1. Boundary contract** | Ҳар домейн `api.py` facade дорад; cross-domain reach-in манъ (import-linter/CI). | Facade → network client (RPC/HTTP) иваз мешавад, callers бетағйир. |
| **R2. Event-driven decoupling** | In-process event bus + **Outbox** барои side-effect-ҳо (notification, projection, index). | Bus → broker (Redis Stream/Kafka) иваз мешавад; consumer коди ҳамон. |
| **R3. DB decoupling** | Candidate ҷадвалҳои худро дорад; **cross-schema FK ба candidate-и берун манъ**; reference бо `company_id`+`entity_id`, на FK. | Ҷадвалҳо ба DB-и алоҳида кӯчонида мешаванд бе шикастани FK constraint. |
| **R4. Strangler migration** | Facade нуқтаи ягона; feature flag/config барои routing. | Router трафикро тадриҷан ба service нав равона мекунад, rollback осон. |

### 5.2 R1 — Boundary contract (сарҳади қатъӣ)

Аллакай қарори қабулшуда ([DECISIONS](../DECISIONS.md)): **cross-domain танҳо service layer + domain events; direct ORM reach-in манъ.** Ин ҳуҷҷат онро ба забони ҷудошавӣ мустаҳкам мекунад.

Ҳар домейн **як** нуқтаи даромади оммавӣ дорад:

```
notifications/
  api.py            # PUBLIC facade — танҳо ин import мешавад аз берун
  events.py         # PUBLIC event contract (нашршуда)
  models.py         # PRIVATE — берун ҳаргиз import намешавад
  services/         # PRIVATE — логикаи дохилӣ
  tasks.py          # PRIVATE — Celery
```

Facade — Data Transfer Object (DTO) бармегардонад, **на** ORM instance (то берун ба lazy-load/relation-и дохилӣ вобаста нашавад):

```python
# notifications/api.py  — public contract
def enqueue_notification(*, company_id: UUID, template_key: str,
                         recipient: RecipientRef, context: dict,
                         dedup_key: str | None = None) -> NotificationId:
    """Sync API: паёмро ба queue мемонад. Идемпотент бо dedup_key."""

def get_delivery_status(*, company_id: UUID, notification_id: UUID) -> DeliveryStatusDTO:
    ...
```

**Қоида:** ягон домейни дигар `from notifications.models import Notification` намекунад. Танҳо `from notifications.api import enqueue_notification`. Ин бо **import-linter** (contract: `notifications.models` танҳо аз дохили `notifications`) дар CI маҷбур карда мешавад.

**Rationale:** facade ягона аст, пас фардо як implementation-и network (HTTP/gRPC client) ба ҷои in-process функсия гузошта мешавад — signature ҳамон, callers бетағйир.
**Trade-off:** DTO mapping код-и изофӣ (boilerplate).
**Risk:** developer барои «зудӣ» reach-in мекунад.
**Mitigation:** CI gate (import-linter) — reach-in build-ро мешиканад, на review-и инсонӣ.
**Alternative (рад шуд):** истифодаи ORM-и муштарак ҳамчун contract — рад шуд, зеро ORM schema-ро fossilize мекунад ва ҷудошавии DB-ро ғайриимкон.

### 5.3 R2 — Event-driven decoupling + Outbox

Side-effect-ҳое, ки candidate-ҳо иҷро мекунанд (notify, index, project ба analytics) бояд **асинхронӣ ва тавассути event** бошанд, на sync call аз дохили транзаксияи бизнес.

**Transactional Outbox** — калиди at-least-once бе distributed transaction:

```python
# дар транзаксияи бизнес (мас. bookings.confirm)
with transaction.atomic():
    booking.status = "confirmed"
    booking.save()
    Outbox.objects.create(               # ҳамон DB, ҳамон commit
        company_id=booking.company_id,
        topic="booking.confirmed",
        payload=BookingConfirmed(...).asdict(),
        dedup_key=f"booking:{booking.id}:confirmed",
    )
# publisher (Celery Beat sweep ё LISTEN/NOTIFY) → bus/broker
```

Consumer-ҳо (notification, analytics projection, search index) event-ро мехонанд ва **idempotent** коркард мекунанд (бо `event_id`/`dedup_key`).

**Имрӯз:** publisher event-ро ба **in-process bus** медиҳад (синхронӣ ба Celery task). **Фардо:** ҳамон Outbox row ба **Redis Stream / Kafka** нашр мешавад — consumer-и ҳамон код дар service-и алоҳида.

**Rationale:** Outbox дар як DB commit факт ва ният-и нашрро atomic мекунад — гум намешавад ҳатто агар broker дастнорас бошад.
**Trade-off:** latency-и хурд (poll interval) ва ҷадвали изофӣ.
**Risk:** at-least-once → duplicate. **Mitigation:** consumer идемпотент (dedup_key, ниг. [notifications domain](../03-domains/notifications.md)).
**Alternative (рад шуд):** dual-write (save + broker.publish алоҳида) — рад шуд, зеро агар broker.publish пас аз commit ноком шавад, event абадан гум мешавад.

> Contract-и пурраи event → [event-architecture](./event-architecture.md). WS realtime → [websocket-events](../06-api/websocket-events.md). Async pipeline → [async-and-realtime](./realtime-architecture.md).

### 5.4 R3 — DB decoupling (ҷудокунии дода)

Гарчанде ки MVP **shared DB + shared schema** аст ([multi-tenancy](./multi-tenancy.md)), мо **логикӣ** данные-ро тайёр мекунем:

1. **Candidate ҷадвалҳои худро дорад** ва берун ба онҳо ҳеҷ гоҳ навишта намешавад. Мас. `notification`, `notification_delivery` танҳо аз `notifications` навишта мешаванд.
2. **Cross-domain FK ба ҷадвали candidate манъ.** `booking` ба `notification.id` FK надорад. Reference-ҳо бо **soft reference**: `(company_id, entity_type, entity_id)` — на database FK constraint.
3. **Candidate ба ядрои транзаксионӣ FK намезанад.** `search_index_entry` ба `unit.id` **FK constraint** надорад — танҳо `unit_id UUID` (denormalized). Ин имкон медиҳад, ки ҷадвал ба DB-и дигар кӯчад бе шикастани constraint.
4. **Ҳамаи ҷадвалҳо `company_id` доранд** (аллакай қоидаи tenant) — пас data partitioning барои service-и алоҳида табиист.

```
Аллакай (soft reference, extract-ready):
  documents.file_object(company_id, owner_entity_type, owner_entity_id, ...)   # НЕ FK ба contract.id

Манъ (hard cross-candidate FK, rewrite-ро маҷбур мекунад):
  contract.receipt_file_id  FK → documents.file_object.id   ❌
```

**Rationale:** FK constraint танҳо дар як DB кор мекунад; барои ҷудошавии DB ҳамаи cross-service FK бояд бартараф шаванд — беҳтар аст аз аввал онҳоро нагузорем.
**Trade-off:** гум кардани referential integrity-и сатҳи DB → бояд бо application-level validation ва reconciliation ҷуброн шавад.
**Risk:** orphan/dangling reference (файле, ки entity-и он ҳазф шуд).
**Mitigation:** event `EntityDeleted` → candidate cleanup; давравӣ reconciliation job.
**Alternative (рад шуд):** cross-candidate FK ҳозир, ҳазфи он ҳангоми ҷудошавӣ — рад шуд, зеро ҳазфи FK дар DB-и калон бо data migration-и хатарнок ҳамроҳ аст.

> ⚠️ **FK дар дохили як домейн иҷозат ва тавсия дода мешавад.** Манъ танҳо ба **cross-domain FK ба/аз candidate** дахл дорад.

### 5.5 R4 — Strangler migration (тартиби ҷудошавии воқеӣ, ФАРДО)

Вақте ки trigger (§8) фаъол шуд, ҷудошавӣ бо **Strangler Fig** иҷро мешавад — бе big-bang:

```
Марҳила 0: Facade + Outbox + logical DB separation тайёр (имрӯз).
Марҳила 1: Service-и нав deploy мешавад; facade-и монолит бо feature flag
           метавонад read/write-ро ба service (HTTP client) равона кунад — shadow mode.
Марҳила 2: Dual-run — service жабадан event-ҳоро мехонад; муқоисаи натиҷа (parity check).
Марҳила 3: Cutover per-tenant (company_id) — тадриҷан, canary. Rollback = flag off.
Марҳила 4: Data migration — ҷадвалҳои candidate ба DB-и худ; монолит дигар онҳоро намехонад.
Марҳила 5: Ҳазфи коди кӯҳна аз монолит.
```

**Rationale:** per-tenant cutover risk-ро маҳдуд мекунад — як company тест, баъд ҳама.
**Trade-off:** давраи dual-run мураккабӣ ва хароҷоти муваққатӣ дорад.
**Risk:** parity mismatch (service рафтори дигар).
**Mitigation:** shadow/dual-run бо муқоисаи худкор пеш аз cutover.
**Alternative (рад шуд):** big-bang cutover — рад шуд, rollback қариб ғайриимкон.

### 5.6 Кадом домейнҳо номзад НЕ мешаванд (қоидаи муҳим)

Домейнҳои **core transactional** бо invariant-и қавӣ ва booking/stock lock — **ҳеҷ гоҳ** номзади ҷудошавӣ дар уфуқи наздик нестанд:

| Домейн | Чаро НЕ | Механизм |
|---|---|---|
| `bookings`, `finance`, `payments` | Ба `optimistic locking (row_version)` + `SELECT FOR UPDATE` дар **як** DB эҳтиёҷ доранд ([concurrency-and-locking](../06-api/concurrency.md)). Money invariant. | Танҳо дар як DB ACID. Ҷудошавӣ = saga = мураккабии калон бе фоида. |
| `properties`, `crm`, `contracts`, `approvals` | Rich invariant, cross-entity transaction (Booking→Contract→Unit status). | Ҳамон DB, ҳамон транзаксия. |

**Rationale:** ҷудокунии домейне, ки ба strong consistency ниёз дорад, distributed transaction-ро маҷбур мекунад — ин зидди тамоми қарори money/booking-и мо. Мо танҳо домейнҳои **eventually-consistent, side-effect-heavy**-ро ҷудо мекунем.

---

## 6. Data model — сохтори омодагӣ (не бизнес)

Ҷадвалҳои инфрасохтории ин стратегия (аллакай ё тайёршаванда):

### 6.1 Outbox (transactional outbox)

| Field | Type | Эзоҳ |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | UUID | tenant scope (ниг. [multi-tenancy](./multi-tenancy.md)) |
| `topic` | text | мас. `booking.confirmed` |
| `payload` | jsonb | event-и serialize-шуда (versioned) |
| `dedup_key` | text | идемпотентӣ барои consumer |
| `status` | enum | `pending` → `published` → `failed` |
| `attempts` | int | retry counter |
| `available_at` | timestamptz | backoff scheduling |
| `created_at` | timestamptz | |
| `published_at` | timestamptz null | |

Index: `(status, available_at)` барои poll; `(company_id, created_at)`.

### 6.2 Inbox / processed-event (consumer-side idempotency)

| Field | Type | Эзоҳ |
|---|---|---|
| `consumer` | text | номи consumer (мас. `analytics.projector`) |
| `event_id` | UUID | PK-и композитӣ бо `consumer` |
| `processed_at` | timestamptz | |

Consumer пеш аз коркард `event_id`-ро месанҷад → duplicate-ро суппресс мекунад (at-least-once → effectively-once).

### 6.3 Soft reference (ба ҷои cross-domain FK)

```jsonc
// намунаи reference дар candidate-и файл
{
  "company_id": "…",
  "owner_entity_type": "contract",   // string, НЕ FK
  "owner_entity_id": "…",            // UUID, НЕ FK constraint
}
```

> Entity catalog-и пурра → [entity-catalog](../05-data/entity-catalog.md). Invariant-ҳо → [invariants](../05-data/invariants.md). Ин ҷадвалҳо инфрасохторианд, на бизнес-entity.

---

## 7. Workflow — extraction candidate scoring

Пеш аз ҷудокунии ҳар service, скоринг (ҳозир танҳо арзёбӣ, амал не):

| Меъёр | notifications | files | analytics | search | ai |
|---|---|---|---|---|---|
| Coupling транзаксионӣ ба core (кам = хуб) | Паст ✅ | Паст ✅ | Паст (read-only) ✅ | Паст ✅ | Паст ✅ |
| Scaling profile фарқ дорад | Ҳа (burst SMS/email) | Ҳа (I/O, bandwidth) | Ҳа (query CPU) | Ҳа (index CPU/RAM) | Ҳа (GPU/vendor) |
| Data ownership тоза | Ҳа | Ҳа | Read-model | Index-и худ | Артефактҳои худ |
| Vendor/tech фарқ (алоҳида stack) | SMTP/SMS gateway | S3/MinIO | OLAP/warehouse | OpenSearch/pgvector | LLM/ML runtime |
| Sync ниёзи core (past-online?) | Асосан async ✅ | Sync (signed URL) ⚠️ | Async ✅ | Sync query ⚠️ | Async ✅ |
| **Хулосаи омодагӣ** | **High** | **Medium-High** | **High** | **Medium** | **High** |

Ҷараёни қарор:

```
Trigger метрика убор мекунад? ── не ──► дар монолит мемонад (default)
        │ ҳа
        ▼
Boundary/Outbox/DB decoupling тайёр? ── не ──► аввал омодагиро анҷом деҳ
        │ ҳа
        ▼
ADR навис (rationale/trade-off/risk/alt) ──► Strangler §5.5 ──► cutover per-tenant
```

---

## 8. Trigger criteria — КАЙ ҷудо мекунем (ва кай не)

Ҷудошавӣ **қарори ба маълумот асосёфта** аст, на завқ. Trigger-ҳои пешниҳодӣ (Assumption — дар [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) тасдиқ шавад):

| Service | Ҷудо кун вақте ки… | То он вақт дар монолит зеро… |
|---|---|---|
| `notifications` | SMS/email volume Celery worker-и умумиро сер мекунад; ниёзи rate-limit/isolation-и алоҳида; provider webhook-и мустақил. | Celery queue-и алоҳида (`notifications`) дар ҳамон монолит кофист. |
| `files` | Bandwidth/CPU-и upload/processing (thumbnail, virus scan) latency-и API-ро мебарад; ниёзи scaling мустақил. | S3/MinIO аллакай storage-и берунист; app танҳо signed URL медиҳад — сабук. |
| `analytics` | Query-и вазнин read-replica-ро ҳам сер мекунад; ниёзи OLAP/warehouse; refresh-и калон. | Read model + materialized view дар ҳамон PG кофист барои basic dashboard. |
| `search` | Full-text/relevance-и PG (`tsvector`) нокифоя; ниёзи fuzzy/rank/vector; index-и калон. | Postgres FTS барои каталог/CRM-и MVP кофист. |
| `ai` | Phase 3 (Intelligence) оғоз мешавад; ниёзи GPU/vendor SDK/heavy inference. | **AI дар MVP умуман нест** — ниг. [ASSUMPTIONS](../ASSUMPTIONS.md). |

**Default bias:** «дар монолит бимон». Ҷудошавӣ хароҷоти доимии operational (deploy, monitoring, network, distributed debugging) дорад. Онро танҳо вақте бипардоз, ки монолит воқеан маҳдудият эҷод мекунад.

**Anti-trigger (сигнали НЕ-ҷудошавӣ):** «resume-driven / microservices trendy», «як тим мехоҳад codebase-и худро дошта бошад» бе метрика — инҳо асос нестанд.

---

## 9. Permissions (Иҷозатҳо)

Ин ҳуҷҷат runtime permission надорад. Аммо ҳангоми ҷудошавӣ:

- **AuthZ пеш аз ҳама** боқӣ мемонад дар core. Service-и candidate (мас. `files`) **ба худӣ** authorization қарор намекунад барои business-permission — балки core пеш аз signing/serving authorize мекунад ва **signed capability** (signed URL, scoped token) медиҳад (ниг. [files](./file-storage.md)).
- Service-ҳо бо **service-to-service auth** (mTLS ё signed JWT бо `company_id` claim) муошират мекунанд; tenant isolation дар ҳар hop ҳифз мешавад.
- RBAC/scope-и корбар → [permissions-matrix](../02-product/permissions-matrix.md), [user-roles](../02-product/user-roles.md) — **такрор намешавад**.

> **Инвариант:** ҷудошавӣ набояд tenant isolation-ро суст кунад. Cross-tenant query = CRITICAL дар ҳар ду ҳолат (монолит ё service).

---

## 10. API — эволютсияи contract

Facade-и in-process → network API бе тағйири caller:

```python
# ИМРӮЗ (in-process)
from notifications.api import enqueue_notification
enqueue_notification(company_id=cid, template_key="booking.confirmed", ...)

# ФАРДО (service) — ҲАМОН signature, implementation-и дигар
# notifications/api.py акнун HTTP/gRPC client-ро wrap мекунад:
def enqueue_notification(**kw) -> NotificationId:
    return _client.post("/v1/notifications", json=_to_dto(kw))
```

- **REST берунӣ** (`/api/v1/`, drf-spectacular) ба мизоҷ **бетағйир** мемонад — ҷудошавӣ дохилист. Ниг. [api-conventions](../06-api/api-principles.md), [endpoint-catalog](../06-api/endpoint-catalog.md).
- Error envelope-и ягона ([errors](../06-api/errors.md)) дар service-и нав ҳам ҳамон формат.
- **Idempotency-Key** барои unsafe repeatable ops дар network hop муҳимтар мешавад (retry-и HTTP) — аллакай қарори қабулшуда.
- Contract versioning: event/DTO-ро **versioned** нигоҳ дор (`v1`), то service ва монолит дар давраи dual-run ҳамзамон кор кунанд.

---

## 11. Events (Ҳодисаҳо)

Event bus **асли** decoupling аст. Ҳар candidate ба event-ҳои core **subscribe** мешавад ва event-ҳои худро нашр мекунад.

| Candidate | Subscribe (истеъмол) | Publish (нашр) |
|---|---|---|
| `notifications` | `booking.confirmed`, `payment.registered`, `discount.approved`, `contract.signed`, … | `notification.delivered`, `notification.failed` |
| `files` | `entity.deleted` (cleanup), `contract.generated` | `file.uploaded`, `file.scanned`, `file.ready` |
| `analytics` | қариб ҳама domain event (projection) | `report.generated` |
| `search` | `unit.updated`, `client.updated`, `project.updated`, `entity.deleted` | `index.updated` |
| `ai` (future) | domain event-и марбут (feature-specific) | `ai.suggestion.ready` |

- Contract-и муфассал ва схемаи payload → [event-architecture](./event-architecture.md).
- Realtime (WS) push ба dashboard → [websocket-events](../06-api/websocket-events.md).
- **Idempotent consumer** (Inbox §6.2) ҳатмӣ — at-least-once.

**Rationale:** агар ҳама ҳамкорӣ тавассути event-и versioned бошад, ҷобаҷокунии consumer ба процесс/service-и дигар танҳо тағйири transport аст.
**Risk:** event schema drift байни publisher ва consumer.
**Mitigation:** schema registry сабук (versioned DTO дар `packages/types` frontend ва Python contract), тест-и contract (§17).

---

## 12. Validation (Тасдиқ)

- **CI import-linter:** cross-domain import-и `models`/internal → build fail. Ин боварибахштарин gate аст.
- **CI check:** ягон cross-candidate FK дар migration (grep/AST) → warning/fail.
- **Outbox invariant:** ҳар side-effect-и муҳим бояд аз Outbox гузарад, на dual-write — тест месанҷад, ки notification/index танҳо аз consumer сохта мешавад.
- **DTO boundary:** facade ORM instance бармегардонад? → lint fail (танҳо dataclass/DTO).

---

## 13. Edge cases (Ҳолатҳои канорӣ)

- **Event гум/дукарата:** at-least-once → consumer идемпотент (Inbox). Гум = Outbox retry.
- **Reference-и yatim (orphan):** файл мондааст, entity ҳазф шуд → `entity.deleted` consumer + reconciliation job.
- **Dual-run divergence:** монолит ва service натиҷаи фарқ медиҳанд → parity check пеш аз cutover, rollback flag.
- **Partial extraction:** баъзе company migrate шуд, баъзе не → routing per-`company_id`, ду манбаъ ҳамзамон (davraи муваққатӣ, интизоршуда).
- **Ordering:** event-и берун аз тартиб (out-of-order) → consumer бо version/timestamp guard; projection idempotent + monotonic.
- **Backpressure:** broker қафо монд → Outbox pending меафзояд, alert; core транзаксия ба ин вобаста нест (async), пас бизнес идома меёбад.

---

## 14. Failure scenarios (Сенарияҳои нокомӣ)

| Сенария | Таъсир | Муҳофизат |
|---|---|---|
| Broker/service дастнорас ҳангоми ҷудошавӣ | Event публиш намешавад | Outbox онҳоро pending нигоҳ медорад → publish пас аз барқароршавӣ (at-least-once) |
| Service-и `files` афтод | Upload/preview кор намекунад | Core signed URL-и мустақим ба S3/MinIO медиҳад — файл storage-и берунист, на дар service; degrade graceful |
| Service-и `notifications` афтод | Паём таъхир | Outbox pending → баъд retry; OTP-и критикӣ → fallback channel (ниг. [notifications domain](../03-domains/notifications.md)) |
| Service-и `analytics` афтод | Dashboard stale | Read-side — core transaction бетаъсир; UI `as_of` stale нишон медиҳад |
| Service-и `search` афтод | Ҷустуҷӯ degrade | Fallback ба Postgres FTS-и монолит (ду-қабата) то барқароршавӣ |
| Cutover parity mismatch | Данные нодуруст | Rollback = feature flag off; dual-run то ислоҳ |

**Принсип:** ҳеҷ ҷудошавӣ набояд **core transaction path** (booking/payment)-ро ба service-и берунӣ вобаста кунад. Side-effect-ҳо degrade мешаванд, транзаксия не.

---

## 15. Security (Амният)

- **Tenant isolation дар ҳар hop:** `company_id` дар ҳар event, DTO, service call ҳатмӣ. Cross-tenant = CRITICAL (ниг. [threat-model](../08-security/threat-model.md)).
- **Service-to-service auth:** mTLS ё short-lived signed JWT бо `company_id`/scope claim. Ягон service «trusted network»-ро танҳо асос намегирад (zero-trust).
- **AuthZ дар core мемонад:** candidate business-authz намекунад; core scoped capability медиҳад (signed URL барои files).
- **Payload-и event:** PII-и ҳадди ақал; token/secret дар payload не. Файл танҳо reference (`file_id`), на content.
- **Audit дар марз:** ҳар service call-и марзӣ бо `request_id` пайваст мешавад (ниг. §16).
- **Blast radius:** ҷудошавӣ метавонад сатҳи ҳамла-ро васеъ кунад (network бештар) → mTLS + network policy ҳатмӣ ҳангоми амалӣ.

> Threat model-и пурра → [threat-model](../08-security/threat-model.md). Ин ҷо танҳо таъсири ҷудошавӣ.

---

## 16. Audit (Аудит)

- **Append-only `audit_log`** (қарори қабулшуда) бо `request_id` — ин ID дар event payload ва service call header **propagate** мешавад, то занҷири cross-service қобили пайгирӣ бошад.
- Ҳангоми ҷудошавӣ, service-и candidate audit-и **operational** (delivery attempt, index refresh) дорад; audit-и **business** (кӣ чиро тағйир дод) дар core мемонад.
- Outbox худ як navи audit аст: ҳар event сабтшуда бо timestamp.

> Формати `audit_log` → [DECISIONS](../DECISIONS.md). Такрор намешавад.

---

## 17. Testing (Санҷиш)

- **Contract test:** publisher event-и schema-и мувофиқ месозад; consumer онро мехонад (consumer-driven contract, мас. Pact-намуна). Ин пеш аз ҷудошавӣ drift-ро мегирад.
- **Boundary test:** import-linter дар CI (reach-in fail).
- **Idempotency test:** event-и дукарата → як натиҷа (Inbox кор мекунад).
- **Outbox test:** rollback-и транзаксия → Outbox row ҳам rollback (atomicity).
- **Strangler parity test (future):** ҳамон input ба монолит ва service → натиҷаи баробар.
- **Fault injection (future):** service дастнорас → core transaction идома, side-effect queue.

> Стратегияи умумии тест → [11-quality](../11-quality/).

---

## 18. Risks (Хатарҳо)

| Хатар | Эҳтимол | Таъсир | Mitigation |
|---|---|---|---|
| **Over-engineering** (abstraction барои service-и ҳеҷ гоҳ ҷудонашаванда) | Миёна | Суст шудани суръати MVP | Танҳо рукнҳое, ки барои монолит ҳам фоиданок (event, boundary); ADR пеш аз ҷудошавии воқеӣ |
| **Boundary erosion** (reach-in тадриҷан ворид) | Баланд | Rewrite ҳатмӣ мешавад | CI gate (import-linter), на review-и инсонӣ |
| **Distributed complexity зудтар аз ниёз** | Миёна | Operational cost | Default «дар монолит бимон»; trigger метрика-асос |
| **Event schema drift** | Миёна | Consumer breakage | Versioned DTO + contract test |
| **Dual-write leak** (developer Outbox-ро гузашт) | Миёна | Event гум/duplicate | Тест + code review pattern |
| **False sense of readiness** (мо фикр мекунем extract-ready, вале FK монд) | Миёна | Migration гарон | CI check-и cross-candidate FK |

---

## 19. Open questions (Саволҳои кушода)

Манбаи расмӣ → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md). Домен-хос:

- **OQ-FSE-1:** Trigger метрикаҳои дақиқ (§8) — thresholds? (мас. чанд SMS/дақиқа `notifications`-ро ҷудо мекунад). — *Assumption ҳозир, тасдиқ баъд аз production telemetry.*
- **OQ-FSE-2:** Broker-и ниҳоӣ барои event bus ҳангоми ҷудошавӣ — Redis Streams (арзон, аллакай ҳаст) ё Kafka (durable, scale)? — қарор ҳангоми ниёз, ADR.
- **OQ-FSE-3:** `search` — Postgres FTS то кадом volume кофист пеш аз OpenSearch/pgvector? — telemetry-асос.
- **OQ-FSE-4:** `analytics` — кай ба warehouse-и алоҳида (ClickHouse/DuckDB/BigQuery-намуна) мегузарем? — Intelligence phase.
- **OQ-FSE-5:** Оё Outbox бо Celery Beat sweep кофист, ё ба `LISTEN/NOTIFY`/CDC (Debezium-намуна) ниёз мешавад барои latency? — telemetry-асос.

---

## 20. Acceptance (Меъёрҳои қабул)

Ин ҳуҷҷат **омодагиро** тавсиф мекунад; «acceptance» = кодбазаи монолит ин инвариантҳоро риоя мекунад:

- [ ] Ҳар домейн (candidate ва core) `api.py`/service-layer facade дорад; ягон cross-domain reach-in дар CI (import-linter сабз).
- [ ] Side-effect-ҳои муҳим (notify, index, project) аз **Outbox + event**, на sync/dual-write.
- [ ] Ягон **cross-candidate FK** дар schema (soft reference `entity_type+entity_id` истифода мешавад).
- [ ] Ҳар ҷадвал `company_id` дорад (tenant scope) — аллакай инвариант.
- [ ] Event/DTO **versioned** ва contract test дорад.
- [ ] Ягон candidate business-authz намекунад; AuthZ дар core, capability signed (файл).
- [ ] Ҳеҷ core transaction path (booking/payment) ба candidate синхронӣ вобаста нест.
- [ ] Ҳар ҷудошавии воқеӣ (ФАРДО) ADR-и алоҳида бо rationale/trade-off/risk/alternative дорад ([14-decisions](../14-decisions/)).

> **Хулоса:** BuildHub Core як **монолити ягона** мемонад. Ин ҳуҷҷат кафолат медиҳад, ки агар рӯзе `notifications`, `files`, `analytics`, `search` ё `ai` ба service ниёз шаванд, ин **кӯчонидан (evolution)** бошад, на **бознависӣ (rewrite)** — тавассути boundary contract, event-driven Outbox, DB decoupling ва strangler migration.
