# Realtime Architecture (Django Channels)

> Меъмории real-time (реальное время) барои BuildHub — WebSocket transport, consumers, groups, WS
> authentication, tenant scoping, backpressure, presence, live chessboard, notifications ва
> task/progress streaming.

Файли ҳамбаста: [WebSocket event catalog](../06-api/websocket-events.md) — рӯйхати ҳамаи `type`-ҳо,
payload schema ва versioning. **Ин файл = transport & infrastructure**, он файл = **wire contract**.
Такрор намекунем; ин ҷо танҳо линк мекунем.

Марбут:
- [Event architecture (domain events, Celery, outbox)](./event-architecture.md)
- [System overview](./system-context.md)
- [API errors & envelope](../06-api/errors.md)
- [Auth & JWT](../06-api/authentication.md) · [Threat model](../08-security/threat-model.md)
- [Notification matrix](../02-product/notification-matrix.md)
- [Permissions matrix](../02-product/permissions-matrix.md) · [User roles](../02-product/user-roles.md)
- [Entity catalog](../05-data/entity-catalog.md) · [Status transitions](../05-data/status-transitions.md)
- [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Мақсад)

BuildHub як қатор ҷараёнҳо дорад, ки push (сервер→client) талаб мекунанд, на polling:

- **Chessboard live** — «шахматка» (chessboard) статуси Unit дар вақти воқеӣ тағйир меёбад
  (`available → booked → sold`); чанд менеҷер якҷоя кор мекунанд ва бояд collision-ро зуд бинанд.
- **Notifications** — ба корбар/нақш push кардани хабарҳо (discount approval талаб, booking expiring,
  payment overdue).
- **Task/progress** — прогресси корҳои дурударозро (Excel import, отчёт/report generation, bulk
  operation) стрим кардан.
- **Presence** — кӣ ҳозир online аст, кӣ ҳамин Unit/сабтро мебинад/edit мекунад (soft-lock UI hint).

Realtime дар BuildHub **best-effort UI accelerator** аст, на канали ягонаи ҳақиқат. Source of truth
ҳамеша PostgreSQL + REST API-и [/api/v1/](../06-api/endpoint-catalog.md) мемонад (rationale дар §18).

## 2. Scope (Доира)

**Дар доира:** Django Channels (ASGI), WebSocket consumers, channel layer (Redis), group naming ва
tenant scoping, WS handshake authentication бо JWT, backpressure/flow-control, presence tracking,
чор канали корӣ (chessboard / notifications / tasks / presence), integration бо domain events ва
Celery.

**Берун аз доира (линк, такрор не):**
- Wire payload/`type`/schema → [websocket-events.md](../06-api/websocket-events.md).
- Domain event bus, outbox, Celery topology → [event-architecture.md](./event-architecture.md).
- REST endpoints → [endpoint-catalog.md](../06-api/endpoint-catalog.md).
- Push мобилӣ (FCM/APNs), email, SMS — ин **дигар** transport-ҳо; матрица дар
  [notification-matrix.md](../02-product/notification-matrix.md). WebSocket = танҳо in-app realtime.

## 3. Actors (Иштирокчиён)

| Actor | Transport | Auth | Каналҳо |
|---|---|---|---|
| Staff (web-dashboard) | WS | JWT access | chessboard, notifications, tasks, presence |
| Customer (customer-portal) | WS | JWT access (customer) | notifications (танҳо худаш), payment status |
| Super-admin (super-admin app) | WS | JWT (platform scope) | ops/health каналҳо (алоҳида, cross-tenant — §5) |
| Backend services (Celery, signals) | channel layer `group_send` | internal | producer, не WS client |
| Redis channel layer | — | internal network | fan-out backend |

## 4. Definitions (Таърифҳо)

- **Channel layer** — Redis-backed pub/sub, ки Django процессҳоро мепайвандад
  (`channels_redis.core.RedisChannelLayer`). Ба [Redis cache/broker](../DECISIONS.md) илова, вале
  **инстанси логикии алоҳида/prefix** (Assumption A-RT-1).
- **Consumer** — ASGI handler барои як WS connection (аналоги view барои WS).
- **Group** — номи мантиқӣ, ки якчанд channel-ро муттаҳид мекунад; `group_send` ба ҳама broadcast.
- **Envelope** — қолаби ягонаи паём (зерин §9), мувозӣ бо REST error envelope
  ([errors.md](../06-api/errors.md)).
- Терминологияи домен (Company/Tenant, Unit, Booking...) → [GLOSSARY.md](../GLOSSARY.md). Ин ҷо
  такрор намешавад.

## 5. Groups & tenant scoping (Гурӯҳҳо ва изоляцияи tenant)

Multi-tenancy: SHARED DB + SHARED SCHEMA, `company_id` дар ҳар сатр. Дар realtime **изоляция дар сатҳи
group naming + membership authorization** таъмин мешавад. Cross-tenant WS message = **CRITICAL**,
монанди cross-tenant query.

### 5.1 Group naming convention

Ҳамаи group-ҳо бо `company_id` prefix мешаванд — ин invariant аст:

```
co.<company_id>.chessboard.project.<project_id>     # live chessboard per project
co.<company_id>.notify.user.<user_id>               # personal notifications
co.<company_id>.notify.role.<role_code>             # role-fanout (мас. discount approvers)
co.<company_id>.task.user.<user_id>                 # прогресси корҳои худи корбар
co.<company_id>.presence.project.<project_id>       # presence per project
co.<company_id>.presence.entity.<type>.<id>         # кӣ ин Unit/Client-ро мебинад
```

Платформавӣ (super-admin, cross-tenant, §3): namespace-и ҷудогона `platform.ops.*` — **ҳеҷ гоҳ**
`co.*` group-ро subscribe намекунад. Дастрасӣ танҳо бо platform scope.

### 5.2 Invariant ва enforcement

- **INV-RT-1:** Consumer ба ягон `co.<X>.*` group ҳамроҳ мешавад **танҳо агар** `X == user.company_id`
  (аз JWT claim + аз DB тасдиқшуда). Ҳатто агар client дархости group-и дигарро фиристад — рад.
- **INV-RT-2:** Ҳангоми `group_send`, producer (signal/Celery) group-ро аз `company_id`-и худи объект
  месозад, на аз input-и корбар.
- **INV-RT-3:** `project_id`/`entity_id` дар group аввал бо tenant-scoped query тасдиқ мешавад
  (ин project воқеан ба ҳамин company тааллуқ дорад), баъд subscribe.

Rationale: prefix танҳо obscurity нест; enforcement дар `connect()`/subscribe эътимоднок аст.
Trade-off: ҳар subscribe як DB-check (project→company) мехоҳад — cache мекунем (§16). Risk: агар
producer group-ро нодуруст созад → leak; барои ин producer-ҳо helper-и ягона истифода мебаранд
(`rt_group_for(obj)`), на string дастӣ. Alternative рад: **channel-per-tenant Redis instance** —
изоляцияи қавитар, вале operational cost ва dynamic provisioning барои har tenant дар MVP зиёд
(Open Question [OQ-RT-3](../OPEN_QUESTIONS.md)).

## 6. Consumers (Data-plane components)

Ҳама аз `AsyncJsonWebsocketConsumer` мерос мегиранд ва як base `TenantJsonConsumer` доранд, ки auth +
scoping-ро дар `connect()` мекунад.

| Consumer | URL (ASGI route) | Groups joined | Client→server actions |
|---|---|---|---|
| `ChessboardConsumer` | `/ws/v1/chessboard/<project_id>/` | `co.*.chessboard.project.<pid>`, `co.*.presence.entity.unit.*` (on view) | `subscribe`, `unsubscribe`, `view_unit`, `ping` |
| `NotificationConsumer` | `/ws/v1/notifications/` | `co.*.notify.user.<uid>`, `co.*.notify.role.<r>` (per role) | `ack`, `mark_read`, `ping` |
| `TaskConsumer` | `/ws/v1/tasks/` | `co.*.task.user.<uid>` | `subscribe_task`, `cancel_task`(agar ruxsat), `ping` |
| `PresenceConsumer` | `/ws/v1/presence/<project_id>/` | `co.*.presence.project.<pid>` | `heartbeat`, `focus`, `blur` |

> **Assumption A-RT-2:** MVP-и содда — метавон 4-ро ба **як** `/ws/v1/` multiplexed consumer муттаҳид
> кард (як connection, subscribe бо message). Trade-off: як connection = камтар handshake/JWT parse,
> вале consumer калонтар ва routing дохилӣ. Қарори ниҳоӣ → [OQ-RT-1](../OPEN_QUESTIONS.md). Ин ҳуҷҷат
> ҳарду route ва multiplex actions-ро тавре тавсиф мекунад, ки ба ҳарду мувофиқ ояд.

`connect()` lifecycle (pseudocode, кӯтоҳ — фаҳмонидан, не production):

```python
async def connect(self):
    token = extract_token(self.scope)          # §7
    claims = await verify_jwt(token)            # signature+exp+type=access
    if not claims: return await self.close(code=4401)     # unauthenticated
    self.company_id = claims["company_id"]
    self.user_id    = claims["sub"]
    self.roles      = claims["roles"]
    if not await tenant_ok(self.company_id, self.user_id):
        return await self.close(code=4403)      # forbidden / tenant mismatch
    await self.accept()
    await self.join_default_groups()            # INV-RT-1..3 enforced here
```

## 7. WS authentication (JWT дар handshake)

Reference: [authentication.md](../06-api/authentication.md). Ин ҷо танҳо WS-specific.

- **Транспорт токен:** WebSocket handshake-и браузер header-и custom (`Authorization`) намедиҳад.
  Тартиби афзалият:
  1. **Subprotocol** — `Sec-WebSocket-Protocol: bearer, <access_token>` (тавсияшуда; header-и
     стандартӣ, дар браузер дастрас).
  2. **Query param** — `?token=<access>` — **fallback**; risk: дар лог/Referer намоён мешавад
     (§14). Барои production танҳо subprotocol.
  3. Cookie (`HttpOnly`) — танҳо агар same-site portal-ро истифода барем (Open Question
     [OQ-RT-2](../OPEN_QUESTIONS.md), CSRF-и WS-ро санҷед — `Origin` check ҳатмӣ).
- **Санҷиш дар `connect()`:** signature, `exp`, `token_type == "access"`, `company_id`/`roles`
  claims. Нодуруст → `close(4401)`. Мо handshake-ро **қабул намекунем** пеш аз auth (accept-баъд-рад
  не).
- **Origin check:** `scope["headers"]` → `Origin` бояд дар allowlist бошад (anti-CSWSH,
  Cross-Site WebSocket Hijacking). Нодуруст → `close(4403)`.
- **Токен expiry дар давоми connection:** access кӯтоҳумр аст (мас. 15 дақ). WS дарозмуддат аст.
  Тактика: server timer `exp`-ро месанҷад; наздики expiry `type:"auth.reauth_required"` мефиристад;
  client бо `{"action":"reauth","token":"<new access>"}` токени навро медиҳад (баъди refresh rotation).
  Агар дар grace window (мас. 60s) reauth наояд → `close(4401)`. Rationale: long-lived socket-ро бо
  stale authorization кор кардан хатар аст; trade-off: каме мураккабии client; alternative
  (socket-ро дар ҳар expiry маҷбуран қатъ кардан) UX-ро вайрон мекунад.
- **Revocation:** logout/ban → refresh token blacklist; илова, event `auth.session_revoked` ба
  `co.*.notify.user.<uid>` → consumer худро `close(4401)` мекунад (Open Question: soft real-time kill
  switch — [OQ-RT-4](../OPEN_QUESTIONS.md)).

WS close codes (application range 4xxx):

| Code | Маъно |
|---|---|
| 4401 | Unauthenticated / token invalid / expired & no reauth |
| 4403 | Forbidden — tenant mismatch, bad Origin, no permission |
| 4408 | Idle timeout (no heartbeat) |
| 4429 | Rate limit / backpressure — client too fast (§8) |
| 4400 | Malformed frame / bad action |
| 1011 | Internal server error |
| 1012 | Service restart — client бояд backoff бо reconnect кунад |

## 8. Backpressure & flow control (Фишори баръакс)

Ду самт, ду масъала.

**A. Server→Client slow consumer.** Агар client паёмҳоро суст мехонад, channel layer/socket buffer
пур мешавад. Тактика:
- Ҳар WS send `asyncio.wait_for(self.send_json(...), timeout=SEND_TIMEOUT)`; timeout →
  `close(4429)` — client reconnect+resync мекунад (chessboard full snapshot дубора).
- **Coalescing:** барои chessboard, агар як Unit дар 200ms чанд бор тағйир ёбад, танҳо **охирин**
  state фиристода мешавад (per-unit debounce дар producer/consumer буфер). Rationale: UI танҳо
  ҳолати ниҳоиро мехоҳад; trade-off: intermediate transition-ҳо гум мешаванд (барои audit не —
  audit аз DB меояд, §15).
- **Bounded queue:** ҳар connection queue-и маҳдуд (мас. 1000 паём); overflow → drop-oldest +
  `type:"resync_required"` (client full refresh кунад). Rationale: memory-ро аз slow client муҳофизат.

**B. Client→Server flood.** Client "actions"-ро аз ҳад зиёд мефиристад (мас. `view_unit` дар ҳар
mouse-move). Тактика:
- Token-bucket per connection (мас. 20 msg/s burst 40). Аз ҳад → warn `type:"rate_limited"`, баъд
  такрор → `close(4429)`.
- `focus`/`view` "actions" дар client бояд debounce шаванд (contract дар
  [websocket-events.md](../06-api/websocket-events.md)).

**C. Fan-out amplification.** Як тағйири Unit → group-и калон (100 менеҷер). Redis `group_send`
O(members). Барои project-ҳои калон → risk. Mitigation: group per project (на per company); presence
TTL cleanup (§10). Open Question барои scale >10k concurrent → [OQ-RT-5](../OPEN_QUESTIONS.md)
(sharded channel layer / dedicated WS gateway).

## 9. Message envelope (Қолаби паём)

Ягона, мувозӣ бо REST. Пурраи schema/`type` list → [websocket-events.md](../06-api/websocket-events.md).
Ин ҷо танҳо шакли umumӣ:

**Server → Client:**
```json
{
  "type": "chessboard.unit.updated",
  "v": 1,
  "ts": "2026-07-25T08:12:44Z",
  "company_id": "co_123",
  "request_id": "req_abc",
  "seq": 84213,
  "data": { "unit_id": "u_991", "status": "booked", "row_version": 7 }
}
```
- `seq` — per-group monotonic sequence; client gap ошкор кунад → `resync`.
- `row_version` — optimistic-lock version (аз [invariants.md](../05-data/invariants.md)); client
  stale render-ро пешгирӣ мекунад.

**Client → Server:**
```json
{ "action": "subscribe", "params": { "project_id": "p_5" }, "cid": "c_17" }
```
`cid` — client correlation id; server `ack` бо ҳамон `cid` бармегардонад.

## 10. Presence (Ҳузур)

- **Модел:** presence дар **Redis** (не PostgreSQL) — ephemeral, TTL. Калид:
  `presence:co.<cid>.project.<pid>` → set аз `user_id` бо score = last-heartbeat epoch.
- **Heartbeat:** client ҳар 20–30s `{"action":"heartbeat"}`; server TTL-ро нав мекунад. Нарасид
  (мас. 60s) → user offline; server `presence.left` broadcast.
- **Entity focus (soft-lock):** ҳангоми кушодани Unit/Client editor client `{"action":"focus",
  "entity":"unit","id":"u_1"}` мефиристад → group `presence.entity.unit.u_1` → дигарон
  `presence.entity.viewing` мегиранд ("Азиз ин Unit-ро мебинад"). **Ин lock-и ҳақиқӣ НЕСТ** —
  concurrency-ро optimistic lock (`row_version`) + `SELECT FOR UPDATE` дар booking/stock ҳал мекунад
  (DECISIONS). Presence танҳо UI hint аст. Rationale: distributed hard-lock мураккаб ва deadlock-prone;
  trade-off: ду корбар метавонанд якҷоя edit кунанд, вале commit-и дуюм `409 Conflict` мегирад
  ([errors.md](../06-api/errors.md)).
- **Disconnect cleanup:** `disconnect()` → аз ҳама presence set хориҷ + `presence.left`. + TTL
  fallback барои crash (socket бе disconnect мурд).

## 11. Chessboard live (Шахматкаи зинда)

Ҷараёни асосии realtime. Домен: [03-domains](../03-domains) (Sales/Inventory), transitions →
[status-transitions.md](../05-data/status-transitions.md).

**Ҷараён (booking намуна):**
1. Менеҷер REST `POST /api/v1/bookings` (Idempotency-Key, optimistic lock) — DB commit, Unit
   `available→booked`.
2. Дар ҳамон transaction — domain event `unit.status_changed` (via **transactional outbox**,
   [event-architecture.md](./event-architecture.md)) — на direct `group_send` дар signal, то rollback
   паёми дурӯғ нафиристад. Rationale: agar transaction rollback шавад, вале мо аллакай WS
   broadcast кардем → chessboard-и ҳама нодуруст. Outbox = commit-баъд-emit.
3. Outbox relay (Celery beat/worker) → `channel_layer.group_send("co.<cid>.chessboard.project.<pid>",
   {type:"chessboard.unit.updated", ...})`.
4. Ҳамаи connected менеҷерон patch мегиранд; UI Unit-и якро нав мекунад (full board refetch не).

**Snapshot + delta:** ҳангоми `subscribe`, consumer аввал **compact snapshot** (танҳо
`unit_id→{status,row_version}`, на ҳамаи майдонҳо) мефиристад, баъд delta. Барои project-и калон
(1000+ Unit) snapshot аз **read cache** (Redis) меояд, на full DB scan ҳар subscribe (§16).

**Consistency:** client `seq` gap ё `row_version` regression бинад → `resync`. Ҳамеша DB source of
truth; WS metadata push.

**Edge:** discount approval Unit-ро блок намекунад, вале `booked (pending discount)` sub-status
метавонад дар board бо badge намоён шавад — payload flag дар
[websocket-events.md](../06-api/websocket-events.md).

## 12. Notifications channel

- Producer: domain events + [notification-matrix.md](../02-product/notification-matrix.md) qoidaho
  тасмим мегиранд, ки кадом event → WS in-app notification.
- Routing: `notify.user.<uid>` (шахсӣ) ё `notify.role.<r>` (fanout, мас. discount approver-ҳо).
  Role fanout аз [permissions-matrix.md](../02-product/permissions-matrix.md) resolve мешавад
  (танҳо корбарони ҳамон company бо ҳамон нақш).
- **Durability:** WS best-effort. Ҳар notification аввал дар DB (`notification` entity,
  [entity-catalog.md](../05-data/entity-catalog.md)) навишта, баъд push. Client offline → connect
  ҳангоми REST `GET /notifications?unread` unread-ро мегирад. Rationale: гум нашавад; WS танҳо
  «зуд расонидан». `mark_read` action → DB + optional cross-device sync (`notification.read`).
- Customer: танҳо `notify.user.<own>`; ҳеҷ role/project fanout (portal маҳдуд).

## 13. Task / progress channel

Барои long-running Celery корҳо: Excel import, report generation, bulk update.

- REST `POST /api/v1/imports` → `202 Accepted` + `task_id` (Celery). Client
  `{"action":"subscribe_task","params":{"task_id":"..."}}`.
- Celery worker дар давоми кор `channel_layer.group_send("co.<cid>.task.user.<uid>",
  {type:"task.progress", data:{task_id, pct, phase, processed, total}})`. Terminal:
  `task.completed` (бо result ref / download signed URL) ё `task.failed` (бо error code аз
  [errors.md](../06-api/errors.md)).
- **Scoping:** `task_id` бояд ба ҳамон `user_id`/`company_id` тааллуқ дошта бошад — subscribe пеш аз
  join тасдиқ мешавад (INV-RT-1). Корбари A наметавонад task-и B-ро subscribe кунад.
- **Reconnect:** прогресс дар Redis (`task:<id>:progress`, TTL) нигоҳ дошта мешавад; reconnect →
  охирин ҳолат фавран, баъд delta. Rationale: refresh-и саҳифа прогрессро гум накунад.
- `cancel_task` action танҳо агар `own` scope + task cancelable — Celery `revoke`. Idempotent.

## 14. Data model (realtime-specific)

Realtime схемаи доменӣ намеофарад; аз DB мехонад. Realtime-only state:

| Store | Калид | TTL | Мазмун |
|---|---|---|---|
| Redis channel layer | `asgi:group:<name>` | channels-managed | membership/fan-out |
| Redis presence | `presence:co.<cid>.project.<pid>` (ZSET) | 60s refresh | online users |
| Redis presence entity | `presence:...entity.<t>.<id>` | 60s | who-viewing |
| Redis task progress | `task:<id>:progress` | 1h | last pct/phase |
| Redis seq | `rtseq:<group>` (INCR) | — | per-group sequence |

Persistent объектҳо (`notification`, `audit_log`, `import_job`) → доменӣ, дар
[entity-catalog.md](../05-data/entity-catalog.md). Ҳамаашон `company_id` доранд.

## 15. Audit (§ append-only)

- WS **read/subscribe** одатан audit намешавад (шумораи зиёд, кам-арзиш) — Assumption A-RT-3.
- WS-triggered **state change НЕСТ**: ҳамаи mutation аз REST меояд, ки аллакай
  `audit_log`-ро менависад ([DECISIONS](../DECISIONS.md)). WS танҳо интиқол.
- **Ба audit меафтад:** WS-actions, ки метавонанд side-effect дошта бошанд — `cancel_task`,
  `mark_read` (агар муҳим), `reauth` failure, tenant-mismatch close (4403) → security event ба
  [threat-model.md](../08-security/threat-model.md) SIEM/log (не audit_log-и доменӣ, балки security
  log). `request_id` дар ҳар envelope trace-ро бо REST мепайвандад.

## 16. Performance (Иҷроиш)

- **Snapshot cache:** chessboard project snapshot дар Redis (`cb:snap:co.<cid>.p.<pid>`), invalidate
  ба event; subscribe = cache read, на DB scan. Target: subscribe < 100ms P95.
- **Tenant/project ownership cache:** `project→company` map кэш (кӯтоҳмуддат) барои INV-RT-3 бе DB hit
  дар ҳар subscribe.
- **Connection budget:** як ASGI worker (uvicorn/daphne) ~ ҳазорҳо idle WS. Horizontal scale бо якчанд
  worker + Redis channel layer (fan-out байни процессҳо). Target MVP: <2k concurrent (Assumption
  A-RT-4). Fan-out latency (event→client) target < 500ms P95.
- **Heartbeat/idle:** idle timeout (no heartbeat 60s) → `close(4408)` — zombie connection-ро тоза
  мекунад.
- **Serialization:** JSON (MVP). Alternative MessagePack — камтар byte, вале debug сахттар; рад дар
  MVP.
- **N+1 дар fan-out:** producer payload-ро **як бор** месозад ва `group_send` мекунад; per-recipient
  render НЕ (recipient-specific филтр дар client ё group choice, на loop).

## 17. Testing (Санҷиш)

- `ChannelsLiveServerTestCase` / `WebsocketCommunicator` — connect/auth/close codes.
- **Tenant isolation тест (қатъӣ):** корбари co_A ба `co.co_B.*` subscribe карда наметавонад →
  4403. Cross-tenant `group_send` ҳеҷ гоҳ ба client-и нодуруст нарасад.
- Auth: expired token → 4401; bad Origin → 4403; reauth flow; mid-session expiry.
- Backpressure: slow consumer → coalesce/close 4429; flood client → rate_limit → 4429.
- Chessboard: booking event → танҳо ҳамон project group паём мегирад; `seq` gap → resync;
  outbox rollback → **ҳеҷ** WS паём (муҳимтарин тест).
- Presence: heartbeat TTL expiry → `presence.left`; disconnect cleanup.
- Task: progress ordered; reconnect → last state; A наметавонад task-и B subscribe кунад.
- Contract test бо [websocket-events.md](../06-api/websocket-events.md) (envelope/`type`/`v`).

## 18. Risks & trade-offs (Хатарҳо)

| Қарор | Rationale | Trade-off | Risk | Alternative (рад) |
|---|---|---|---|---|
| Channels + Redis channel layer | Django-native, як stack, ASGI | Redis fan-out нуқтаи ягона | Redis down → realtime меафтад (REST кор мекунад) | Отдельный WS gateway (Node/Go/Centrifugo) — poly-stack, зиёд барои MVP |
| Realtime = best-effort, DB = truth | Простота, no dual-write consistency | Client бояд resync/refetch кунад | Stale UI дар gap | Event-sourced realtime store — мураккабии калон |
| Outbox → WS (не signal direct) | Rollback дурӯғ намефиристад | Latency каме зиёд (relay) | Outbox lag | `transaction.on_commit` + direct send — камтар durable дар crash |
| Presence = soft hint, no hard lock | Deadlock-free, simple | Ду корбар collide → 409 | Race дар high-contention Unit | Distributed lock (Redlock) — мураккабӣ, deadlock |
| JWT дар subprotocol | Header дар браузер дастрас, аз log дур | Client каме мураккаб | Token дар memory | Query param — дар log намоён (fallback танҳо) |
| Single Redis instance MVP | Оддӣ | SPOF | Scale limit | Sharded/cluster — Open Q [OQ-RT-5](../OPEN_QUESTIONS.md) |

## 19. Open questions

Пурра дар [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md):
- **OQ-RT-1** — 4 consumer ҷудо ё як multiplexed `/ws/v1/`?
- **OQ-RT-2** — Токен интиқол: subprotocol only, ё cookie барои same-site portal (WS-CSRF)?
- **OQ-RT-3** — Redis channel layer: shared instance бо prefix ё per-tenant isolation?
- **OQ-RT-4** — Realtime session kill switch (server-initiated revoke) дар MVP лозим?
- **OQ-RT-5** — Scale >10k concurrent: sharded channel layer ё dedicated WS gateway (Centrifugo)?
- **OQ-RT-6** — Customer portal realtime дар MVP фаъол ё faza 2?

## 20. Acceptance criteria (Меъёрҳои қабул)

- [ ] Ҳар WS connect бо JWT auth мешавад; ноком → `close(4401/4403)` **пеш** аз accept-баъд-work.
- [ ] Ҳеҷ client ба group-и company-и дигар join шуда наметавонад (tenant isolation тест сабз).
- [ ] Ҳамаи group name-ҳо `co.<company_id>.` prefix доранд; producer helper `rt_group_for(obj)`
      истифода мебарад, string дастӣ не.
- [ ] Chessboard: booking/sale/cancel event танҳо ба project group-и дуруст мерасад; rollback → ҳеҷ
      паём; `seq`/`row_version` дар envelope ҳаст.
- [ ] Notification WS best-effort, вале ҳамеша аввал дар DB; offline client баъди connect unread-ро
      мегирад.
- [ ] Task progress reconnect-safe; A task-и B-ро subscribe карда наметавонад.
- [ ] Presence TTL-based; disconnect/crash cleanup кор мекунад; soft-lock hint танҳо UI, concurrency
      бо optimistic lock ҳал мешавад.
- [ ] Backpressure: slow consumer close(4429)+resync; flood client rate-limit; chessboard coalescing.
- [ ] Envelope ба [websocket-events.md](../06-api/websocket-events.md) contract мувофиқ (`type`,`v`,
      `seq`,`request_id`).
- [ ] Origin check + idle timeout(4408) фаъол.

---

### Assumptions (ин ҳуҷҷат ҷорӣ кард → [ASSUMPTIONS.md](../ASSUMPTIONS.md))
- **A-RT-1** Redis channel layer = инстанс/prefix-и логикии алоҳида аз cache.
- **A-RT-2** Consumer-ҳо метавонанд multiplex шаванд (қарор OQ-RT-1).
- **A-RT-3** WS subscribe/read audit намешавад; танҳо security-relevant close.
- **A-RT-4** MVP concurrency budget < 2k WS.
