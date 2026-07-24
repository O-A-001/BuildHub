# BuildHub — Scalability (Миқёспазирӣ)

> **Мавқеъ дар меъморӣ.** Ин ҳуҷҷат стратегияи миқёспазирии (масштабирование) BuildHub-ро дар марҳилаи **Core (MVP)** ва роҳи афзоиш баъд аз онро муайян мекунад. Ҳамаи рақамҳои сарборӣ (load) **тахминӣ** ҳастанд ва аз [ASSUMPTIONS.md](../ASSUMPTIONS.md) гирифта шудаанд — онҳоро ҳамчун факт нагиред.
>
> **Принсипи асосӣ.** BuildHub = **modular monolith** + **shared-DB / shared-schema** multi-tenancy. Аз ин рӯ стратегияи миқёс бояд ба **як инстанси PostgreSQL** ва **stateless application tier** асос ёбад — микросервис ва sharding-и tenant ҳоло **НЕ** (→ [DECISIONS.md](../DECISIONS.md)).
>
> Истилоҳот → [GLOSSARY.md](../GLOSSARY.md) · Фарзияҳо → [ASSUMPTIONS.md](../ASSUMPTIONS.md) · Саволҳои кушода → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · ADR → [../14-decisions/](../14-decisions/)

---

## 1. Purpose (Мақсад)

Муайян кардани он, ки BuildHub чӣ гуна ба **афзоиши сарборӣ** (tenant, корбар, Unit, request, event, файл) ҷавоб медиҳад — **бе қурбон кардани tenant isolation ва correctness-и пул/склад**. Ҳадаф: як стратегияи амалӣ, ки аз рӯзи 1 бо як сервер кор мекунад ва то садҳо tenant миқёс мешавад, бидуни бознависии меъморӣ.

Се савол, ки ин ҳуҷҷат ҷавоб медиҳад:
1. Кай чиро миқёс кунем (vertical → replica → shard)?
2. Кадом ҷузъ гулӯгоҳ (bottleneck) мешавад ва аломати он чист?
3. Кадом қарорро **ҳозир** қабул мекунем ва кадомро **баъдтар** (то ба ниёз нарасем, накунем)?

## 2. Scope (Доира)

**Дар доира:** application tier (Django/DRF/Channels), Celery workers, PostgreSQL (vertical, read replica, pgbouncer, partitioning), Redis, кэш, N+1, сенарияи tenant/Project-и калон (chessboard).

**Берун аз доира (link, такрор не):**
- Deployment/CI/CD/autoscaling конкретӣ → [../10-infrastructure/](../10-infrastructure/)
- Модели маълумот ва index-ҳо → [../05-data/](../05-data/)
- Event/queue семантика → [event-architecture.md](event-architecture.md)
- Performance NFR ва тестҳои бор → [../11-quality/](../11-quality/)
- Multi-tenancy isolation қоидаҳо → [multi-tenancy.md](multi-tenancy.md) *(Assumption: ин файл ҷудо мавҷуд/ба нақша аст)*

## 3. Actors / Load sources (Манбаъҳои сарборӣ)

| Актор / манбаъ | Хусусияти сарборӣ | Роҳи миқёс |
|---|---|---|
| Staff (web-dashboard) | Read-heavy; chessboard, рӯйхатҳо, dashboard | Кэш + read replica + pagination |
| Customer (portal) | Read-mostly, камшиддат, spiky (кампания) | Public cache + CDN + rate-limit |
| Public website / catalog | Read-only, эҳтимол пик баланд (реклама) | Aggressive cache / ISR / CDN |
| Celery (import, notif, receipts) | Batch, CPU/IO burst | Queue routing + worker autoscale |
| Channels (realtime chessboard) | Persistent WS, fan-out | Redis pub/sub + group throttle |
| Event bus (domain events) | Async, ledger/audit пас аз commit | Idempotent consumers + partition-ready |

Рақамҳо → [ASSUMPTIONS.md](../ASSUMPTIONS.md): A-001 (5–50 tenant), A-002 (≤300 staff/≤100 concurrent), A-003 (≤200k Unit), A-015 (≤50 RPS пик).

## 4. Definitions (Таърифҳо)

- **Vertical scaling (масштабирование вверх)** — зиёд кардани CPU/RAM/IO-и як мошин.
- **Horizontal scaling (горизонтальное)** — зиёд кардани шумораи инстансҳо.
- **Read replica** — нусхаи танҳохондании (read-only) PostgreSQL, ки тавассути streaming replication синхрон мешавад.
- **Connection pooler (pgbouncer)** — миёнарав, ки садҳо client connection-ро ба чанд серверии Postgres мултиплекс мекунад.
- **N+1 query** — 1 запрос барои рӯйхат + N запрос барои ҳар сатр (антипаттерн).
- **Partitioning (секционирование)** — тақсими як ҷадвали калон ба зерҷадвалҳо (range/list) барои нигоҳдорӣ ва performance.
- **Hot tenant / hot Project** — як tenant ё Project бо ҳаҷми номутаносиби калон (масалан chessboard-и 5000 Unit).

## 5. Business rules — Scaling strategy (Қоидаҳои стратегия)

**SR-1 — Vertical first (аввал амудӣ).** То расидан ба ҳадди воқеии як мошин, **амудӣ** миқёс мекунем, на horizontal. Асос: як инстанси Postgres-и хуб танзимшуда садҳо RPS ва даҳҳо GB-ро идора мекунад; horizontal DB (sharding) мураккабии азимро меорад, ки бо A-001/A-015 асоснок нест.
- *Rationale:* соддагӣ; monolith stateless аст, DB ягона манбаи ҳақиқат.
- *Trade-off:* сақфи амудӣ (як мошин) вуҷуд дорад; single point.
- *Risk:* ногаҳон hot tenant IO-ро мехӯрад.
- *Alternative:* фавран Citus/шардинг — рад шуд (over-engineering барои MVP → [DECISIONS.md](../DECISIONS.md)).

**SR-2 — App tier stateless, horizontal-ready.** Ягон ҳолати сессия дар хотираи процесс нест (JWT + Redis). Аз ин рӯ app/Celery/Channels-ро **horizontal** миқёс кардан осон аст, вале DB **не**.

**SR-3 — Read/write split баъд аз replica.** Read replica танҳо баъд аз он ки read-и DB гулӯгоҳ шуд ҷорӣ мешавад; write ҳамеша ба primary.

**SR-4 — Correctness > scale.** Ягон оптимизатсияи миқёс набояд invariant-и пул/склад/booking-ро вайрон кунад (optimistic lock + `SELECT FOR UPDATE` → [../05-data/invariants.md](../05-data/invariants.md)). Replica-ро **ҳеҷ гоҳ** барои хондани пеш аз write-и муомилавӣ истифода намекунем (replication lag).

**SR-5 — Tenant isolation дар ҳама сатҳ.** Кэш, queue, WS group — ҳама бо `company_id` scope; cross-tenant омехтани кэш = CRITICAL bug (→ [../08-security/threat-model.md](../08-security/threat-model.md)).

## 6. Scaling ladder — амудӣ → repli­ca → shard (Data model of scaling)

Тартиби қатъии қадамҳо; ба қадами навбатӣ **танҳо ҳангоми расидан ба триггер** мегузарем:

| Қадам | Амал | Триггер (аломат) | Ҳолат MVP |
|---|---|---|---|
| 0 | Як мошин: app+worker+PG+Redis | старт | ✅ default |
| 1 | Ҷудо кардани PG ва Redis ба мошини алоҳида | CPU contention | план |
| 2 | **Vertical up** PG (CPU/RAM/NVMe) | CPU>70% устувор ё IO wait | план |
| 3 | Горизонтал app + pgbouncer | app CPU / conn count | план |
| 4 | **Read replica** + read routing | read query замони p95 | шарти сарборӣ |
| 5 | Партиционировании audit/movements | ҷадвал > ~50M сатр | шарти ҳаҷм |
| 6 | Queue split + worker pool-ҳо | queue depth / lag | шарти сарборӣ |
| 7 | Shard/Citus ё tenant-ро ба кластери ҷудо | садҳо tenant, hot tenant | → Open Question |

Қадами 7 = **берун аз MVP** → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 7. PostgreSQL scaling

### 7.1 Vertical first
Аввалин ва арзонтарин восита: RAM (барои `shared_buffers` ва OS cache), NVMe (IO), CPU core. Параметрҳои калидӣ (нишондиҳанда, дақиқ дар [../10-infrastructure/](../10-infrastructure/)):
- `shared_buffers` ≈ 25% RAM, `effective_cache_size` ≈ 60–70% RAM.
- `work_mem` эҳтиёткорона (chessboard sort/aggregate), `maintenance_work_mem` барои index/VACUUM.
- `max_connections` **паст** нигоҳ дошта мешавад (масалан 100–200), зеро connection-ро **pgbouncer** идора мекунад.

### 7.2 pgbouncer (connection pooler)
Django (+ Celery + Channels) метавонад садҳо connection кушояд; ҳар connection дар Postgres = ~10 MB + процесс. Барои A-002 бо якчанд app-инстанс connection storm воқеӣ аст.

- **Реҷа:** `transaction` pooling (як connection дар давоми як транзаксия) — бехтарин барои DRF request-response.
- **Огоҳӣ (bugtrap):** дар `transaction` mode session-level фичаҳо (`SET`, advisory lock берун аз tx, prepared statements) метавонанд шикананд → Django-ро бо `DISABLE_SERVER_SIDE_CURSORS=True` ва бе session state танзим мекунем.
- *Rationale:* мултиплексинги садҳо client → чанд серверии PG; истифодаи хотира кам.
- *Trade-off:* мураккабии диагностика; feature-ҳои session-level маҳдуд.
- *Risk:* mode нодуруст → баста шудани транзаксия / lock leak.
- *Alternative:* Django `CONN_MAX_AGE` persistent connections бе pooler — кофӣ нест дар масштаб; pgbouncer бартарӣ дорад.

**Celery-ро огоҳона pool кунед:** worker-ҳо connection-и дарозмуддат мегиранд; онҳоро ба **pool-и алоҳидаи pgbouncer** равона кардан лозим, то web request-ҳоро гурусна нагузоранд.

### 7.3 Read replica
Вақте ки read-и heavy (chessboard, dashboard, catalog, экспорт-ҳо, ҳисоботҳо) primary-ро бор мекунад:

- **Streaming replication** → 1+ replica танҳо-read.
- **Routing дар Django:** `DATABASE_ROUTERS` — read-и муайян ба `replica`, ҳама write ба `default(primary)`.
- **Қоидаи қатъӣ (SR-4):** транзаксияи муомилавӣ (booking, payment, discount approval) ва ҳар read-и **пеш аз write** → **primary**, зеро **replication lag** метавонад маълумоти кӯҳна диҳад ва optimistic lock-ро вайрон кунад.
- Номзадҳои хуб барои replica: `public catalog`, `reports`, `dashboard aggregates`, `Excel export`, кориҳои танҳохондани Celery.

```python
# нишондиҳанда, на код-и production
class ReplicaRouter:
    def db_for_read(self, model, **hints):
        # танҳо агар hint 'use_replica' дошта бошад — на автоматӣ ба ҳама
        return "replica" if hints.get("use_replica") else "default"
    def db_for_write(self, model, **hints):
        return "default"
```

- *Rationale:* read-ро аз write ҷудо → primary барои write озод.
- *Trade-off:* replication lag → eventual consistency барои хониш.
- *Risk:* хондани stale дар ҷои муомилавӣ = баги пул/склад.
- *Alternative:* танҳо кэш бе replica — барои aggregate-и вазнин кофӣ нест.

### 7.4 Индексатсия ва план (пешниёз барои ҳама болоӣ)
Ҳеҷ replica index-и бад ё N+1-ро наҷот намедиҳад. Ҳар query-и tenant бояд бо **`company_id` пешсаф дар composite index** бошад (масалан `(company_id, status)`, `(company_id, project_id, block_id)` барои chessboard). Тафсилот → [../05-data/](../05-data/) (index catalog).

## 8. Application & Celery scaling

### 8.1 App tier (Django/DRF)
- **Stateless** → horizontal бо чанд инстанс паси load balancer; sticky session **лозим нест** (JWT + Redis).
- WSGI/ASGI worker-ҳо: DRF sync зери gunicorn/uvicorn workers; Channels ASGI ҷудо.
- **Rate limiting** дар edge/DRF throttle бо `company_id` + IP scope (муҳофизат аз hot tenant/abuse).

### 8.2 Celery scaling
Queue-ро аз рӯи хусусияти кор ҷудо мекунем (queue routing), то як кори вазнин дигаронро банд накунад:

| Queue | Мисоли task | Хусусият | Стратегия |
|---|---|---|---|
| `default` | notif, webhook | сабук, зуд | pool-и калон, ACK зуд |
| `heavy` | Excel import/export, receipt PDF, отчёт | CPU/IO, дароз | worker-и алоҳида, concurrency паст |
| `realtime` | fan-out ба Channels | latency-sensitive | приоритет баланд |
| `beat` | scheduled (payment overdue scan) | давравӣ | Celery Beat, як source |

- **Autoscale** аз рӯи **queue depth** (масалан KEDA/скрипт → [../10-infrastructure/](../10-infrastructure/)), на аз рӯи CPU танҳо.
- **Idempotency:** ҳар task бояд safe-retry бошад (Idempotency-Key/дедупликатсия) — зеро broker at-least-once медиҳад (→ [event-architecture.md](event-architecture.md)).
- **DB connection:** worker concurrency × инстанс набояд аз pgbouncer pool зиёд шавад.
- **Broker:** Redis барои MVP кофӣ; агар durability/throughput масъала шавад → RabbitMQ (→ [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).
- *Rationale:* ҷудокунии queue = изоляцияи сарборӣ; heavy import dashboard-ро суст намекунад.
- *Trade-off:* мониторинги бештари queue; танзими routing.
- *Risk:* Redis ҳамчун broker таҳти OOM → гум шудани task (пас idempotency ҳатмӣ).
- *Alternative:* як queue барои ҳама — оддӣ вале heavy task-ҳо latency-ро мекушанд.

### 8.3 Channels (realtime chessboard)
- Redis channel layer барои fan-out; WS group = `company:{id}:project:{id}`.
- **Throттлинг:** тағйири chessboard = event, вале ба клиент **batched/debounced** фиристода мешавад (на ҳар сатр алоҳида), то дар Project-и калон fan-out storm нашавад.
- Presence/connection зиёд → инстанси ASGI-ро horizontal, Redis layer муштарак.

## 9. Caching (Кэширование)

Ярусҳои кэш (аз наздик ба дур):

| Ярус | Чӣ | TTL / invalidation | Эзоҳ |
|---|---|---|---|
| HTTP/CDN | public catalog, public website | кӯтоҳ + ISR/purge | tenant-neutral контент |
| Redis app cache | dashboard aggregate, permission set, pricing snapshot | TTL + event-based bust | **ҳатман `company_id` дар key** |
| Query/materialized | chessboard summary (шумориши статус) | refresh дар event | ниг. §10 |
| Per-request | prefetch/select_related, memoize | request scope | зидди N+1 |

**Қоидаҳо:**
- **Cache key ҳатман `company_id` дорад** — вагарна cross-tenant leak (CRITICAL → [../08-security/threat-model.md](../08-security/threat-model.md)).
- Invalidation event-based: ҳангоми Unit status change → bust кэши chessboard-и он Project (event → [event-architecture.md](event-architecture.md)).
- **Пулро кэш накунед** ба тарзе, ки ledger-ро иваз кунад; кэш = view, source of truth = DB (SR-4).
- *Rationale:* read-и такроршавандаро аз DB бармедорад — арзонтарин миқёс.
- *Trade-off:* хатари stale/leak; мураккабии invalidation.
- *Risk:* key бе `company_id` → нишони маълумоти tenant-и дигар.
- *Alternative:* replica ба ҷои кэш — гаронтар барои read-и доимӣ.

## 10. Large chessboard / large tenant (Сенарияи калон)

Chessboard = намоиши grid-и ҳамаи Unit-и як Project/Building бо статус (→ [GLOSSARY.md](../GLOSSARY.md): Chessboard). Барои Project-и калон (A-003: то 2000 Unit/Project, hot tenant то даҳҳо ҳазор) ин гулӯгоҳи №1-и read аст.

**Хатарҳо:** N+1 (ҳар Unit → query-и Pricing/Booking/Client), payload-и азим (ҳазорон объект дар як JSON), fan-out-и realtime.

**Стратегия:**
1. **Як query бо join/annotate**, на loop → §11.
2. **Проекцияи сабук:** chessboard танҳо майдонҳои зарурӣ бармегардонад (`unit_id, code, floor, status, price_display`), на объекти пурраи Unit.
3. **Server-side aggregate:** шумориши статусҳо (available/booked/sold) бо як `GROUP BY`, на дар клиент.
4. **Pagination/lazy аз рӯи Block/Entrance/Floor** — chessboard-ро аз рӯи иерархия (Project→Building→Block→Entrance→Floor) бор мекунем, на ҳама якбора.
5. **Кэши summary** (§9) бо event-based bust.
6. **Realtime debounce** (§8.3).
7. **Read replica** барои намоиши chessboard-и танҳохонӣ, вале **тағйир (booking)** → primary + `SELECT FOR UPDATE` (SR-4).

```jsonc
// намунаи проекцияи сабуки chessboard (на объекти пурра)
{ "unit_id": 812, "code": "B2-04-12", "floor": 4,
  "status": "booked", "price_display": "420 000 TJS", "row_version": 7 }
```

**Hot tenant:** агар як tenant номутаносиб калон шавад — аввал vertical + партиция + кэш; танҳо баъд tenant-ро ба кластери ҷудо (қадам 7, Open Question). `company_id`-index ҳама query-ро аллакай partition-friendly мекунад.

## 11. N+1 avoidance (Пешгирии N+1)

Гулӯгоҳи маъмултарини Django. Қоидаҳо:

- **`select_related`** (FK/OneToOne, JOIN) — масалан Unit→Project, Unit→Block.
- **`prefetch_related`** (M2M/reverse FK) — масалан Project→Units, Client→Activities.
- **`annotate` + `aggregate`** барои шумориш/сумма ба ҷои loop дар Python (chessboard status count).
- **`only()/defer()/values()`** барои проекцияи сабук (chessboard).
- **`Prefetch(..., queryset=...)`** барои филтр/scope дар prefetch (масалан танҳо booking-и фаъол).
- **Serializer:** `SerializerMethodField`-и query-зо манъ; маълумотро дар queryset омода кунед.
- **Bulk:** `bulk_create/bulk_update` барои Excel import (на save дар loop).

**Detection (ҳатмӣ):** `django-debug-toolbar` дар dev; `nplusone` ё assertion-и `assertNumQueries` дар тестҳо → [../11-quality/](../11-quality/). Ҳар endpoint-и рӯйхат бояд query-и **собит** (constant) дошта бошад, новобаста аз шумораи сатр.

- *Rationale:* N+1 = сабаби рақами 1-и суст шудани latency дар ORM.
- *Trade-off:* prefetch-и барзиёд → payload/RAM зиёд; тавозун лозим.
- *Risk:* serializer-и «беозор» дар production N query месозад.
- *Alternative:* raw SQL/`.raw()` барои query-и хеле мураккаб — истисно, на қоида.

## 12. Partitioning (Партиционировани: audit / movements)

Ду ҷадвал табиатан **append-only ва беохир афзоянда** ҳастанд ва номзади асосии партиция:

| Ҷадвал | Хусусият | Калиди партиция | Стратегия |
|---|---|---|---|
| `audit_log` | append-only, ≥3 сол retention (A-013) | `ts` (range) | RANGE ба моҳ/ҳафта |
| stock/payment **movements** (ledger) | immutable, ledger-like | `ts` ё `company_id` | RANGE(ts) [+ subpartition/index company_id] |

**Асос:** дар масштаб ин ҷадвалҳо даҳҳо миллион сатр мешаванд; query одатан **range-и вақт** аст (audit trail, ledger дар давра), пас RANGE(ts) партиция бо **partition pruning** query-ро зуд ва VACUUM/архивро осон мекунад.

**Роҳи амалӣ:**
- PostgreSQL **declarative partitioning** RANGE аз рӯи `ts`.
- Партицияи навро пешакӣ бо job (pg_partman ё Celery Beat) месозем.
- Партицияи кӯҳна (audit >3 сол) → `DETACH` + архив ба S3/сард (cold), на DELETE-и гарон.
- **Ledger immutable:** партиция correction-ро тағйир намедиҳад — сторно (reversal) сатри нав аст, на UPDATE (→ [DECISIONS.md](../DECISIONS.md): Money/ledger).
- Ҳар query-и tenant бар партиция ҳам бояд `company_id`-index дошта бошад (partition + index якҷоя).

- *Rationale:* нигоҳдорӣ (VACUUM/retention/архив) ва pruning дар ҷадвали азим.
- *Trade-off:* мураккабии DDL/миграция; хатои калиди партиция → query ба ҳама партиция мезанад.
- *Risk:* агар query аз рӯи `ts` набошад, pruning кор намекунад → скани пурра.
- *Alternative:* як ҷадвали калон + index танҳо — то ~50M сатр кофӣ; партицияро **танҳо дар триггери ҳаҷм** (қадам 5) ҷорӣ мекунем, барвақт не.

**Кай ҷорӣ кардан:** MVP бо ҷадвали оддӣ старт мекунад; партиция вақте ки `audit_log`/movements аз ~50M сатр гузашт ё VACUUM/query суст шуд. То он вақт — фақат index + retention policy (→ [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).

## 13. Failure scenarios (Сенарияи харобӣ)

| Сенария | Оқибат | Коҳиш |
|---|---|---|
| Replica lag баланд | read-и stale | муомила → primary (SR-4); мониторинги lag |
| pgbouncer mode нодуруст | lock leak / tx overlap | `transaction` mode + бе session state |
| Connection storm | PG `too many connections` | pgbouncer + `max_connections` паст |
| Hot tenant IO | ҳама tenant суст | vertical + кэш + rate-limit + (қадам 7) |
| Celery heavy queue band | notif дер | queue split + autoscale аз queue depth |
| Redis OOM (broker/cache) | task/кэш гум | idempotency + eviction policy + мониторинг |
| Chessboard N+1 | latency таркиш | `assertNumQueries` дар CI |
| Партиция бе `ts` filter | full scan | query design + огоҳии план |

## 14. Security (Амният дар масштаб)

- **Cache/queue/WS ҳама `company_id`-scoped** — cross-tenant омехтан = CRITICAL (→ [../08-security/threat-model.md](../08-security/threat-model.md)).
- Read replica **isolation-ро суст намекунад** — TenantScopedManager дар ҳар ду DB кор мекунад.
- Rate-limit аз рӯи tenant → муҳофизат аз DoS-и як tenant ба дигарон.
- Партицияи архившуда (S3 cold) ҳам encryption/authz дорад (→ [DECISIONS.md](../DECISIONS.md): Files).

## 15. Audit (Аудит)

Тағйири стратегияи масштаб (ворид кардани replica, партиция, shard) = қарори меъморӣ → **ADR** дар [../14-decisions/](../14-decisions/). `audit_log` худаш субъекти партиция аст (§12); тарҳи он → [../05-data/](../05-data/) ва [DECISIONS.md](../DECISIONS.md) (append-only).

## 16. Performance targets (Ҳадафҳо — тахминӣ)

Аз [ASSUMPTIONS.md](../ASSUMPTIONS.md) (open, бо тест тасдиқ мешавад → [../11-quality/](../11-quality/)):
- Пик ≤ **50 RPS** (A-015); p95 read < 300 ms, chessboard load < 800 ms *(Assumption, тасдиқнашуда)*.
- Ин сатҳ бо **як мошини хуб (vertical) + кэш** бидуни replica/shard иҷрошаванда аст.

## 17. Testing (Санҷиш)

- **`assertNumQueries`** дар ҳар endpoint-и рӯйхат/chessboard (зидди N+1) — CI-blocking.
- **Load test** (k6/Locust) бо профили tenant-и калон + chessboard-и 2000 Unit → [../11-quality/](../11-quality/).
- **Replica lag тест:** тасдиқ, ки муомила ҳеҷ гоҳ replica-ро намехонад.
- **Партиция тест:** query бо `ts` → танҳо партицияи дуруст скан (EXPLAIN pruning).
- **Soak test** Celery queue split зери burst-и Excel import.

## 18. Risks (Хатарҳо)

1. **Рақамҳои сарборӣ тахминӣ** (A-001/003/015 open) — агар воқеӣ хеле баланд бошад, ladder бармаҳал ба қадами 4–5 мегузарад. Тасдиқ → sales pipeline.
2. **Shared-DB сақф:** дар садҳо tenant hot tenant метавонад ҳамсоягонро осеб расонад (noisy neighbor) → қадам 7 Open Question.
3. **pgbouncer transaction mode** метавонад feature-и ORM-ро вайрон кунад — санҷиш дар staging ҳатмӣ.
4. **Партицияи барвақт** = мураккабии беҳуда; хатари over-engineering (SR-1).

## 19. Open questions (Саволҳои кушода)

Пурра дар [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). Марбут ба ин ҳуҷҷат:
- Ҳадди аниқи RPS/latency барои SLA (Assumption ҳозир).
- Кай ва чӣ гуна ба sharding/Citus (қадам 7)? Меъёри hot tenant?
- Broker: Redis то кай кофӣ, кай RabbitMQ?
- Ҳадди сатри аниқ барои партиция (~50M тахминӣ).
- Стратегияи архиви cold барои audit >3 сол (S3 tier).

## 20. Acceptance criteria (Меъёри қабул)

- [ ] Стратегия «vertical first → replica → shard» бо триггерҳои аниқ ҳуҷҷатнок (§6).
- [ ] pgbouncer (transaction mode) ва хатарҳои session-state зикр шуда.
- [ ] Read replica routing бо қоидаи «муомила → primary» (SR-4) муайян.
- [ ] Celery queue split + autoscale аз queue depth + idempotency.
- [ ] Caching бо `company_id`-scoped key ва event-based invalidation.
- [ ] N+1 avoidance бо `assertNumQueries` CI-gate.
- [ ] Chessboard/large tenant стратегия (проекцияи сабук, aggregate, lazy аз рӯи иерархия).
- [ ] Партицияи `audit_log` ва movements бо RANGE(ts) ва триггери ҳаҷм.
- [ ] Ҳар қарор дорои rationale/trade-off/risk/alternative.
- [ ] Ҳамаи рақамҳо ба [ASSUMPTIONS.md](../ASSUMPTIONS.md) пайванд, номаълумҳо ҳамчун Assumption/Open Question ишорашуда.

---

### Пайвандҳо (Related)
- [event-architecture.md](event-architecture.md) · [multi-tenancy.md](multi-tenancy.md) · [../05-data/invariants.md](../05-data/invariants.md) · [../10-infrastructure/](../10-infrastructure/) · [../11-quality/](../11-quality/) · [../08-security/threat-model.md](../08-security/threat-model.md) · [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../DECISIONS.md](../DECISIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · [../14-decisions/](../14-decisions/)
