# Container Architecture — BuildHub

> Сатҳи **C4 Level 2 (Container)** барои BuildHub. Ин ҳуҷҷат container-ҳои
> runtime (процессҳо/сервисҳои алоҳидаи deploy-шаванда), масъулият ва
> протоколҳои байни онҳоро муайян мекунад. Ин **на** физикӣ-серверӣ (deployment)
> аст — deployment/scaling дар [../10-infrastructure/](../10-infrastructure/).
>
> Диаграмма (source): [../diagrams/containers.mmd](../diagrams/containers.mmd)

Алоқаманд:
- Style/қоидаи модулӣ: [modular-monolith.md](./modular-monolith.md)
- Event-ҳо: [event-architecture.md](./event-architecture.md)
- WebSocket events: [../06-api/websocket-events.md](../06-api/websocket-events.md)
- API конвенсияҳо: [../06-api/api-conventions.md](../06-api/api-principles.md)
- Deployment/infra: [../10-infrastructure/deployment.md](../10-infrastructure/deployment.md)
- Threat model: [../08-security/threat-model.md](../08-security/threat-model.md)
- Қарорҳо: [../DECISIONS.md](../DECISIONS.md) · ADR: [../14-decisions/](../14-decisions/)
- Истилоҳот: [../GLOSSARY.md](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Муайян кардани **container-ҳои runtime** BuildHub — ҳар як процесс/сервиси
мустақил, масъулияти он, протоколи алоқа, ва порт/интерфейс. Мақсад: то ки як
developer ё DevOps фаҳмад, кадом код дар кадом процесс кор мекунад, чӣ хел
запросҳо ҳаракат мекунанд, ва кадом сервис ба кадоме вобаста аст.

## 2. Scope (Доира)

**Дар доира:** container-ҳои Phase 1 (Core) — Next.js apps, Nginx, Django API
(WSGI), Channels (ASGI), Celery worker, Celery beat, PostgreSQL, Redis, MinIO.

**Берун аз доира:** физикӣ node/pod placement, replica count, autoscaling,
CI/CD, DR/backup topology (→ [../10-infrastructure/](../10-infrastructure/));
дохилии код-и домейнҳо (→ [component-architecture.md](./component-architecture.md)).

## 3. Actors (Актёрон)

| Актёр | Тавсиф | Нуқтаи вуруд |
|---|---|---|
| Staff (корманд) | ҳайати ширкат — web-dashboard | Browser → Nginx |
| Customer (харидор) | харидори дорои portal | Browser → Nginx (customer-portal) |
| Visitor (меҳмон) | тамошобини public-website | Browser → Nginx (public-website) |
| Super-admin | оператори платформа | Browser → Nginx (super-admin) |
| External (webhook/import) | манбаи файл/интеграция | HTTPS → Nginx → API |

Роль/скоп: [../02-product/user-roles.md](../02-product/user-roles.md) ·
[../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

## 4. Container overview (Рӯйхати container)

| # | Container | Технология | Тип | Протокол(и вуруд) | Ҳолат (state) |
|---|---|---|---|---|---|
| 1 | **web-dashboard** | Next.js/React/TS | SSR/SPA | HTTPS ← браузер | stateless |
| 2 | **customer-portal** | Next.js/React/TS | SSR/SPA | HTTPS ← браузер | stateless |
| 3 | **public-website** | Next.js/React/TS | SSR/ISR | HTTPS ← браузер | stateless |
| 4 | **super-admin** | Next.js/React/TS | SSR/SPA | HTTPS ← браузер | stateless |
| 5 | **Nginx** | Nginx | reverse proxy / edge | HTTPS 443 | stateless |
| 6 | **Django API** | Django+DRF (WSGI, gunicorn) | HTTP API | HTTP ← Nginx | stateless* |
| 7 | **Channels (ASGI)** | Django Channels (uvicorn/daphne) | WebSocket | WS ← Nginx | stateless* |
| 8 | **Celery worker** | Celery | background jobs | AMQP/Redis (pull) | stateless |
| 9 | **Celery beat** | Celery Beat | scheduler | — (push ба broker) | schedule-state |
| 10 | **PostgreSQL** | PostgreSQL | RDBMS | TCP 5432 | **stateful** |
| 11 | **Redis** | Redis | cache/broker/channel-layer | TCP 6379 | (semi) stateful |
| 12 | **MinIO** | MinIO (S3 API) | object storage | HTTP(S) S3 | **stateful** |

`*stateless` = session дар DB/Redis нигоҳ дошта мешавад; худи процесс худи ҳолат
(sticky) талаб намекунад, аз ин рӯ horizontally scalable.

---

## 5. Container responsibilities (Масъулият ва протокол)

### 5.1 Frontend apps (Next.js × 4)

Монорепо: [../09-frontend/monorepo-structure.md](../09-frontend/app-structure.md).
Ҳар апп процесси `node`-и алоҳида (SSR/ISR/edge rendering).

| Апп | Аудитория | Auth | Вижагӣ |
|---|---|---|---|
| **web-dashboard** | Staff | JWT (email/username+password, TOTP optional) | амалиёти ботинӣ, CRM, chessboard |
| **customer-portal** | Customer | JWT (phone+OTP) | шартнома/пардохт/ҳуҷҷат аз назари харидор |
| **public-website** | Visitor | нест (public) | каталоги оммавӣ, ISR/cache-friendly |
| **super-admin** | Super-admin | JWT + мустаҳкам | идораи tenant/plan/feature-flag |

- **Масъулият:** rendering (SSR/ISR/CSR), form/validation UX, JWT-ро дар
  запросҳо ҳамроҳ мекунад, refresh-rotation-ро идора мекунад.
- **Протокол:** браузер → **HTTPS** → Nginx. Байни SSR-и Next ва API ҳам
  **HTTP(S)** (server-side fetch). WebSocket → браузер → **WSS** → Nginx.
- **Ҳолат:** stateless. Token дар браузер (refresh cookie httpOnly —
  Assumption, → [../08-security/authentication.md](../06-api/authentication.md)).
- **Namuna:** frontend бевосита ба PostgreSQL/Redis/MinIO **дастрасӣ надорад** —
  танҳо тавассути Django API.

### 5.2 Nginx (edge / reverse proxy)

- **Масъулият:**
  - TLS termination (HTTPS/WSS 443).
  - Routing бо host/path: `app.*` → web-dashboard, `portal.*` → customer-portal,
    `www.*`/apex → public-website, `admin.*` → super-admin, `/api/v1/*` →
    Django API, `/ws/*` → Channels.
  - Static/media passthrough; signed-URL-ро MinIO медиҳад (Nginx онро proxy
    намекунад бе зарурат).
  - Rate limiting (edge), security headers, gzip/brotli, upstream health.
- **Протокол:** вуруд **HTTPS/WSS**; upstream ба Next apps **HTTP**, ба API
  **HTTP** (WSGI), ба Channels **HTTP→WS upgrade** (ASGI).
- **Ҳолат:** stateless.
- **Қоида:** WebSocket-ро Nginx бояд ба **Channels (ASGI)** равон кунад, на ба
  WSGI API — WSGI long-lived connection-ро дастгирӣ намекунад.

```
                            ┌──────────── Nginx (443, TLS) ────────────┐
браузер ──HTTPS──▶ /            ──▶ Next apps (HTTP, SSR)
браузер ──HTTPS──▶ /api/v1/*    ──▶ Django API  (WSGI/gunicorn)
браузер ──WSS────▶ /ws/*        ──▶ Channels    (ASGI/uvicorn)
```

### 5.3 Django API (WSGI, gunicorn)

Core-и синхронии BuildHub. Modular monolith — домейнҳо=Django apps
([modular-monolith.md](./modular-monolith.md)).

- **Масъулият:**
  - REST `/api/v1/*` (DRF) — [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md).
  - **Tenant isolation:** tenant middleware + `TenantScopedManager`
    (Company=Tenant, ҳар сатр `company_id`) — cross-tenant query манъи қатъӣ.
  - AuthN (JWT verify/rotation) + AuthZ (RBAC + scope
    `company/branch/project/own`, permission=`domain.action`).
  - Business rules, validation, optimistic locking (`row_version`) +
    `SELECT FOR UPDATE` барои booking/stock; Idempotency-Key барои unsafe
    repeatable ops.
  - Emit domain events (→ [event-architecture.md](./event-architecture.md)),
    enqueue Celery tasks, append audit_log.
  - Authorization **пеш аз** signing-и MinIO URL.
- **Протокол:** вуруд **HTTP** (аз Nginx); ба PostgreSQL **TCP 5432**; ба Redis
  **TCP 6379** (cache/session/lock); ба MinIO **S3 HTTP(S)** (presign/put/head);
  ба Celery — enqueue тавассути **Redis broker**.
- **Ҳолат:** stateless (session/cache дар Redis, data дар PG). Horizontally
  scalable (гунҷоиши гунунҳо).
- **Trade-off (WSGI):** синхронӣ, per-request thread/worker — сода ва мутобиқ
  ба DRF, вале барои long-lived connection номувофиқ → бинобар ин WebSocket ба
  Channels ҷудо шудааст.

### 5.4 Channels (ASGI, uvicorn/daphne)

Процесси алоҳидаи realtime.

- **Масъулият:**
  - WebSocket `/ws/*` — realtime notification, chessboard live-update,
    booking-lock signal ([../06-api/websocket-events.md](../06-api/websocket-events.md)).
  - Auth-и WS handshake (JWT дар query/subprotocol → verify → group join бо
    scope-и tenant/branch/project).
  - Consume-и pub/sub аз **Redis channel layer** ва fan-out ба клиентҳо.
- **Протокол:** вуруд **WS/WSS** (аз Nginx); ба Redis **channel layer** (pub/sub,
  TCP 6379); ба PostgreSQL **TCP 5432** (танҳо барои auth/lookup-и зарурӣ).
- **Ҳолат:** stateless аз рӯи процесс (connection-registry дар Redis channel
  layer), вале connection-ҳо long-lived — scaling алоҳида аз API.
- **Design note:** Django API event-ро ба Redis channel layer **push** мекунад;
  Channels онро гирифта broadcast мекунад — ду процесс мустақиман сӯҳбат
  намекунанд (loose coupling тавассути Redis).

### 5.5 Celery worker

- **Масъулият:** корҳои async/вазнин берун аз request cycle:
  - Excel import (parse/validate/bulk-insert), receipt/PDF generation,
    notification dispatch (SMS/email/push), signed-report export, webhook
    delivery, projection/aggregation барои dashboard.
  - Emit-и event-и натиҷа ва навиштани audit.
- **Протокол:** task-ро аз **Redis broker** мекашад (pull); result/PG ба
  **TCP 5432**; файлҳо ба **MinIO S3**; realtime-натиҷа → **Redis channel layer**
  (то Channels онро broadcast кунад).
- **Ҳолат:** stateless; idempotent tasks (retry-safe) — тавсия: task
  idempotency-key/lock дар Redis.
- **Risk:** дарозмуддат/failed task → бояд retry policy + dead-letter (Open
  Question поён).

### 5.6 Celery beat (scheduler)

- **Масъулият:** периодӣ task-ҳоро plan мекунад — payment-schedule reminder,
  booking auto-expire (муддати booking гузашт → озод кардани Unit), кэш-refresh,
  дифоъи ночорӣ (housekeeping), report-и даврӣ.
- **Протокол:** schedule-ро ба **Redis broker** push мекунад (worker иҷро
  мекунад); schedule-source дар DB (`django-celery-beat`) — **TCP 5432**.
- **Ҳолат:** **singleton** — фақат **як** instance beat кор кунад, вагарна task
  такрор enqueue мешавад (муҳим барои scaling).

### 5.7 PostgreSQL

- **Масъулият:** манбаи асосии ҳақиқат (system of record). Shared DB + shared
  schema; multi-tenancy бо `company_id` дар ҳар сатр
  ([multi-tenancy.md](./multi-tenancy.md)). Money=Decimal, ledger-like/immutable
  барои payment/stock. Row-level локҳо (`SELECT FOR UPDATE`) барои booking/stock.
- **Протокол:** **TCP 5432** аз API, Channels, Celery worker/beat.
- **Ҳолат:** **stateful** — persistent volume, backup/PITR (→ infra).
- **Isolation:** дастрасӣ фақат аз backend container-ҳо; frontend/браузер
  ҳаргиз рост дастрасӣ надорад.

### 5.8 Redis

Як кластер, вале **чанд нақш** (логикӣ ҷудо, тавсия: db-index/namespace ё
instance-и алоҳида барои broker ва cache):

| Нақш | Истифодабаранда | Мақсад |
|---|---|---|
| Cache | Django API | query/response cache, feature-flag |
| Session/rate-limit | Django API | session store, throttle counter |
| Lock | Django API/Celery | short lock/idempotency-key |
| Broker | API↔Celery | task queue (enqueue/pull) |
| Result backend | Celery | натиҷаи task (optional) |
| Channel layer | API↔Channels | realtime pub/sub |

- **Протокол:** **TCP 6379**.
- **Ҳолат:** semi-stateful — cache гумшуданӣ, вале broker/channel-layer барои
  дурустӣ муҳим (durability → infra).
- **Risk/Trade-off:** якхела Redis барои broker ва cache = single point;
  ниг. Open Question поён (ҷудо кардани instance).

### 5.9 MinIO (object storage, S3 API)

- **Масъулият:** нигоҳдории файл (ҳуҷҷат, receipt PDF, image, Excel). Private
  bucket; **metadata дар PostgreSQL**, на дар MinIO. Дастрасӣ фақат бо **signed
  URL**, ва **authorization пеш аз signing** (API тасмим мегирад).
- **Протокол:** **S3 HTTP(S)** аз API/Celery (put/get/head/presign). Браузер бо
  **signed URL** мустақиман upload/download мекунад (API ба сифати proxy-и байт
  амал намекунад).
- **Ҳолат:** **stateful** — persistent volume, versioning/lifecycle (→ infra).
- Ниг. [../08-security/file-security.md](../08-security/file-security.md).

---

## 6. Data model (Контейнер ↔ store)

Ин ҳуҷҷат entity-model надорад (→ [../05-data/entity-catalog.md](../05-data/entity-catalog.md)).
Хиритаи «кадом container ба кадом store менависад»:

| Store | Read | Write | Owner-и қоида |
|---|---|---|---|
| PostgreSQL | API, Channels, Celery | API, Celery | Django API (business rules) |
| Redis (cache) | API | API | API |
| Redis (broker) | Celery worker | API, beat | Celery |
| Redis (channel) | Channels | API, Celery | Channels/API |
| MinIO | браузер (signed), API, Celery | API, Celery, браузер (signed) | API (authz) |

## 7. Workflow — намунаи request flow

**A. REST (масалан, тасдиқи booking):**
```
браузер → HTTPS → Nginx → HTTP → Django API(WSGI)
  API: tenant middleware → authz → SELECT FOR UPDATE(Unit)
     → validate/optimistic lock → write PG → append audit_log
     → emit event → Redis(channel) ва Redis(broker: notify task)
  ← 200/envelope
Channels: Redis(channel) → WSS → браузер (chessboard live update)
Celery: Redis(broker) → notify dispatch → SMS/email
```

**B. Файл (upload):**
```
браузер → API: "мехоҳам upload" → API authz → presign(MinIO) → URL
браузер → S3 PUT → MinIO (мустақим)
браузер → API: "тайёр" → API metadata-ро дар PG сабт мекунад
```

**C. Excel import:**
```
браузер → upload (тавассути presign) → API enqueue Celery task
Celery: файл аз MinIO → parse/validate → bulk write PG (company_id)
      → emit progress → Redis(channel) → Channels → браузер (progress)
```

## 8. Permissions (Дастрасии сатҳи container)

- Frontend → фақат **Django API/Channels** (тавассути Nginx). Ба store-ҳо не.
- Store-ҳо (PG/Redis/MinIO) → фақат аз шабакаи ботинӣ, дастрас барои API,
  Channels, Celery. Network policy → [../10-infrastructure/](../10-infrastructure/).
- AuthN/AuthZ-и корбар дар API/Channels татбиқ мешавад (RBAC+scope) —
  [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

## 9. API (Интерфейсҳои байни-container)

| Аз → Ба | Интерфейс | Протокол |
|---|---|---|
| браузер → Nginx | HTTPS/WSS | TLS 443 |
| Nginx → Next | reverse proxy | HTTP |
| Nginx → API | reverse proxy | HTTP (WSGI) |
| Nginx → Channels | upgrade | HTTP→WS (ASGI) |
| API → PG | SQL | TCP 5432 |
| API → Redis | cache/lock/broker/channel | TCP 6379 |
| API → MinIO | S3 | HTTP(S) |
| Channels → Redis | channel layer | TCP 6379 |
| Celery → Redis | broker/result | TCP 6379 |
| Celery/beat → PG | SQL | TCP 5432 |

REST шакл/error/pagination → [../06-api/api-conventions.md](../06-api/api-principles.md),
[../06-api/errors.md](../06-api/errors.md).

## 10. Events (Байни-container)

Event flow: API/Celery → **Redis channel layer** → Channels → браузер (WSS);
async job → **Redis broker** → Celery. Мустақиман API↔Channels ё API↔Celery
socket нест — ҳама loose coupling тавассути Redis.
Тафсил: [event-architecture.md](./event-architecture.md) ·
[../06-api/websocket-events.md](../06-api/websocket-events.md).

## 11. Validation & health

- Ҳар container **healthcheck** дорад: Next `/healthz`, API `/api/v1/health`,
  Channels WS-ping, PG `pg_isready`, Redis `PING`, MinIO `/minio/health/live`.
- Nginx upstream health → 502-и graceful.
- Celery worker `celery inspect ping`; beat liveness (охирин tick).

## 12. Edge cases

- **WS ба WSGI хато равона шуд** → connection fail; Nginx бояд `/ws/*`-ро ба
  Channels фиристад (қоидаи 5.2).
- **Redis broker down** → API enqueue карда наметавонад; бояд degrade (масалан,
  notification-ро defer/queue-in-DB — Open Question).
- **≥2 beat instance** → task такрор; беат бояд singleton.
- **MinIO down** → upload/download кор намекунад, вале REST-и оддӣ кор мекунад
  (decoupled).

## 13. Failure scenarios

| Container | Ҳангоми қатъ | Таъсир | Мулоҳиза |
|---|---|---|---|
| PostgreSQL | тамоми навиштан/хондан меафтад | **CRITICAL** | HA/failover → infra |
| Redis (broker/channel) | async+realtime меафтад | HIGH | REST-и core давом мекунад |
| Redis (cache) | performance паст | LOW | fallback ба PG |
| MinIO | файл кор намекунад | MEDIUM | core давом мекунад |
| Django API | тамоми REST | **CRITICAL** | multi-instance |
| Channels | realtime нест | MEDIUM | UI polling fallback (Assumption) |
| Celery worker | async кор ба навбат мемонад | MEDIUM | queue нигоҳ медорад |
| Celery beat | schedule намешавад | MEDIUM | restart singleton |
| Nginx | тамоми edge | **CRITICAL** | ≥2 instance + LB → infra |

## 14. Security

- TLS дар edge (Nginx); байни container шабакаи ботинӣ (mTLS → Open Question).
- Store-ҳо аз интернет ҷудо (private network).
- JWT verify дар API **ва** Channels handshake.
- Signed URL + authz-пеш-аз-signing барои MinIO.
- Tenant isolation дар API/Channels — cross-tenant = CRITICAL.
- Секрет (DB/Redis/MinIO creds) тавассути secret manager → infra.
- Ниг. [../08-security/threat-model.md](../08-security/threat-model.md).

## 15. Audit

Append-only `audit_log` дар PostgreSQL — фақат Django API/Celery менависад
(actor, company, action, entity, old/new, request_id, ip, ua, ts, source).
Container-ҳои дигар audit-ро рост намезананд.

## 16. Performance

- API/Channels/Celery **horizontally scalable** (stateless).
- Beat **singleton** (namescale-накаш).
- PG асосан **vertically** + read-replica (Open Question) → infra.
- Cache дар Redis барои query вазнин; ISR дар public-website.
- Long/вазнин кор ба Celery — то request cycle кӯтоҳ монад.

## 17. Testing

- Contract test барои Nginx routing (host/path → upstream дуруст).
- WS handshake auth test дар Channels.
- Celery task idempotency/retry test.
- Tenant-isolation test дар API (cross-company query fail шавад).
- Health-endpoint smoke дар ҳар container.
Стратегия: [../11-quality/](../11-quality/).

## 18. Risks (rationale/trade-off/risk/alternative)

**R1 — WSGI+ASGI ду процесси алоҳида (на як ASGI).**
- *Rationale:* DRF синхронӣ balog аст; long-lived WS дар ASGI беҳтар кор мекунад.
- *Trade-off:* ду runtime = мураккабии deploy бештар.
- *Risk:* дубора-конфиг (routing, auth) дар ду ҷо.
- *Alternative:* тамоми ASGI (uvicorn) — вале DRF sync дар ASGI аксаран thread-pool,
  фоидаи кам; ҳоло рад.

**R2 — Як Redis барои cache+broker+channel.**
- *Rationale:* содда, камхарҷ дар Phase 1.
- *Trade-off:* single point; cache eviction метавонад broker-ро таъсир расонад.
- *Risk:* дар бор, cache-flush → task гумшавӣ.
- *Alternative:* Redis-и алоҳида барои broker/channel (Open Question, тавсия
  барои production).

**R3 — MinIO як instance.**
- *Rationale:* S3-мутобиқ, self-host сода барои Phase 1.
- *Trade-off:* durability аз setup вобаста.
- *Risk:* маълумоти файл гум шавад бе replication.
- *Alternative:* MinIO distributed ё managed S3 → infra.

**R4 — Modular monolith (як API процесс).**
- *Rationale:* deploy сода, transaction як DB, cross-domain фақат service+events.
- *Trade-off:* тамоми домейн якҷо scale мешавад.
- *Risk:* «distributed monolith» агар қоидаи dependency вайрон шавад.
- *Alternative:* микросервис — ҳоло рад ([../DECISIONS.md](../DECISIONS.md)).

## 19. Open questions

- Redis: як instance ё ҷудо (broker/channel vs cache)? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- mTLS байни container-ҳои ботинӣ лозим аст?
- Celery result backend лозим аст ё фақат broker?
- Channels down → UI polling fallback расмӣ мешавад ё не?
- PG read-replica дар Phase 1 ё баъд?
- ASGI-ро оянда ба API ҳам паҳн кунем (async views)?

## 20. Acceptance criteria

- [ ] Ҳамаи 12 container бо масъулият ва протокол ҳуҷҷатнок.
- [ ] Nginx routing (host/path→upstream, WS→Channels) равшан.
- [ ] Ҳар байни-container интерфейс протокол+порт дорад (боби 9).
- [ ] Store access-map (боби 6) frontend-ро аз store ҷудо мекунад.
- [ ] Failure/perf/scaling ҳар container қайд шуда.
- [ ] Ба [../diagrams/containers.mmd](../diagrams/containers.mmd) линк дорад ва
      мувофиқ аст.
- [ ] Ҳама қарор rationale/trade-off/risk/alternative дорад.

---

### Appendix — containers.mmd (skeleton)

Файли source: [../diagrams/containers.mmd](../diagrams/containers.mmd). Намунаи
кӯтоҳ (танҳо барои фаҳмиш):

```mermaid
flowchart TB
  subgraph Client
    B[Browser / Staff·Customer·Visitor]
  end
  B -- HTTPS/WSS --> NGX[Nginx · TLS · reverse proxy]

  subgraph Frontend
    WD[web-dashboard]; CP[customer-portal]
    PW[public-website]; SA[super-admin]
  end
  NGX -- HTTP --> WD & CP & PW & SA

  NGX -- HTTP /api/v1 --> API[Django API · WSGI]
  NGX -- WS /ws --> CH[Channels · ASGI]

  API -- TCP5432 --> PG[(PostgreSQL)]
  API -- TCP6379 --> RD[(Redis)]
  API -- S3 --> MO[(MinIO)]
  CH  -- channel layer --> RD
  CH  -- TCP5432 --> PG

  API -- enqueue --> RD
  RD  -- pull --> CW[Celery worker]
  BEAT[Celery beat] -- schedule --> RD
  CW -- TCP5432 --> PG
  CW -- S3 --> MO
  CW -- channel --> RD

  B -. signed URL S3 .-> MO
```
