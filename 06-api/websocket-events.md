# WebSocket Events — wire contract (SOURCE OF TRUTH)

> **Status:** Draft v1 · **Layer:** API (06) · **MVP:** Phase 1 (Core)
> **Ин ҳуҷҷат = SOURCE OF TRUTH барои WebSocket wire contract:** `type` list, message envelope,
> payload schema, versioning, client→server actions ва tenant scoping-и payload.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок:
> (сообщение), (подписка), (последовательность).

**Тақсими масъулият (муҳим — пеш аз хондан):**
- Ин ҷо = **wire contract** (envelope, `type` catalog, payload, versioning, WS error codes).
- **Transport & infrastructure** (Channels, consumers, groups, backpressure, presence internals) →
  [`../04-architecture/realtime-architecture.md`](../04-architecture/realtime-architecture.md).
- **Domain event bus, envelope-и дохилӣ, OUTBOX, Celery dispatch** →
  [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) (ин ҷо =
  producer-и WS push; domain event → WS `type`-и client).
- **Кадом event → кӣ recipient** (notification routing) →
  [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md).

**Марбут:** [realtime-architecture](../04-architecture/realtime-architecture.md) ·
[event-architecture](../04-architecture/event-architecture.md) · [errors](./errors.md) ·
[endpoint-catalog](./endpoint-catalog.md) · [api-examples](./api-examples.md) ·
[authentication](./authentication.md) · [threat-model](../08-security/threat-model.md) ·
[permissions-matrix](../02-product/permissions-matrix.md) · [user-roles](../02-product/user-roles.md) ·
[notification-matrix](../02-product/notification-matrix.md) ·
[invariants](../05-data/invariants.md) · [status-transitions](../05-data/status-transitions.md) ·
[GLOSSARY](../GLOSSARY.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) ·
[OPEN_QUESTIONS](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Мақсад)

Ин файл шартномаи (contract) байни backend (Django Channels) ва frontend
(web-dashboard, customer-portal, super-admin)-ро барои **ҳамаи WebSocket message**-ҳо муайян мекунад:
номи `type`, сохти envelope, payload-и ҳар як event, версия ва рафтори client→server action-ҳо.

WebSocket дар BuildHub **best-effort UI accelerator** аст, на канали ягонаи ҳақиқат (single source
of truth). Source of truth ҳамеша PostgreSQL + REST [`/api/v1/`](./endpoint-catalog.md) мемонад.
Аз ин рӯ ҳар WS payload бояд **худкифоя** набошад — client ҳамеша метавонад тавассути REST refetch/resync
кунад. Rationale: агар socket қатъ шавад ё паём гум шавад, UI аз REST барқарор мешавад (§14).

## 2. Scope (Доира)

**Дар доира (MVP):**
- Envelope-и ягона (server→client ва client→server).
- `type` catalog: `unit.status_changed`/`chessboard.*`, `booking.*`, `lead.*`, `notification.*`,
  `task.*`, `progress.*`, `presence.*` ва control (`connection.*`, `error`, `resync`).
- Payload schema-и ҳар `type`, versioning (`v`), tenant scoping-и payload.
- Client→server action-ҳо (`subscribe`, `ack`, `heartbeat`, ...).
- WS close code-ҳо ва in-band error.

**Берун аз доира (линк, такрор не):**
- Channels ASGI, consumer class, group naming, Redis channel layer, backpressure →
  [realtime-architecture](../04-architecture/realtime-architecture.md).
- Domain event → WS mapping-и дохилии сервер (кадом Celery handler `group_send` мекунад) →
  [event-architecture](../04-architecture/event-architecture.md).
- Mobile push (FCM/APNs), email, SMS → дигар transport, [notification-matrix](../02-product/notification-matrix.md).

## 3. Actors (Иштирокчиён)

| Actor | App | Auth | Каналҳое ки мегирад |
|---|---|---|---|
| Staff | web-dashboard | JWT access (staff) | chessboard, notification, task, progress, presence |
| Customer | customer-portal | JWT access (customer) | notification (танҳо худаш), booking/payment status-и худаш |
| Super-admin | super-admin | JWT (platform scope) | `platform.ops.*` танҳо — ҳеҷ гоҳ `co.*` (ниг. realtime §5) |
| Backend (Celery/signal) | — | internal | **producer** (`group_send`), не client |

## 4. Definitions (Таърифҳо)

- **`type`** — идентификатори мантиқии паём, шакли `domain.action` (мас. `booking.activated`).
  Барои канали chessboard префикси `chessboard.*` истифода мешавад (client-facing), ки аз domain event
  `unit.status_changed` ба вуҷуд меояд (§6.1).
- **Envelope** — қолаби берунии ҳар паём (§5). Payload дар `data`.
- **`v`** — версияи schema-и `data` барои ҳамон `type` (integer, аз 1).
- **`seq`** — per-group monotonic sequence; барои gap detection ва `resync`.
- **`cid`** — client correlation id; server дар `ack` ҳамонро бармегардонад.
- Терминологияи домен (Company/Tenant, Unit, Booking, Lead, ...) → [GLOSSARY](../GLOSSARY.md).

## 5. Message envelope (Қолаби паём)

### 5.1 Server → Client

```jsonc
{
  "type": "booking.activated",       // domain.action, §6
  "v": 1,                            // schema version of `data`
  "ts": "2026-07-25T08:12:44Z",      // server emit time (UTC, ISO-8601)
  "company_id": "co_123",            // tenant scope — ҳамеша ҳозир
  "seq": 84213,                      // per-group monotonic (gap → resync)
  "request_id": "req_abc",           // correlation бо REST request/audit (агар бошад)
  "source_event_id": "evt_01H...",   // correlation бо domain event (event-architecture)
  "data": { /* payload — §6 */ }
}
```

**Инвариантҳои envelope:**
- `company_id` **ҳамеша** ҳозир аст ва бояд `== client.company_id` бошад. Агар не → client бояд паёмро
  партояд ва як `security` warning log кунад (набояд рух диҳад; enforcement дар server, realtime §5.2).
- `seq` дар доираи як (`company_id`, group) монотонӣ меафзояд. Gap (пастшавии `seq` ё ҷаҳиш) → client
  `resync` мефиристад (§8.4).
- `v` номувофиқ (client version-и навтарро намедонад) → client `data`-ро нодида мегирад, вале envelope-ро
  партояд намекунад; REST refetch (forward-compat, §9).

### 5.2 Client → Server

```jsonc
{
  "action": "subscribe",             // §8
  "params": { "project_id": "prj_5" },
  "cid": "c_17"                      // client correlation id
}
```

Server ба ҳар action бо `connection.ack` (§6.6) ё `error` (§10) бо ҳамон `cid` ҷавоб медиҳад.

## 6. Event `type` catalog

> **SOURCE OF TRUTH:** мавҷудияти domain event → [event-architecture §6](../04-architecture/event-architecture.md).
> Ин ҷадвал муайян мекунад **кадом** domain event ба WS client push мешавад ва бо кадом `type`/канал.
> Ҳар канал ба group наверо мувофиқ аст (realtime §5.1). `M` = MVP.

| WS `type` | Manba domain event | Канал / group | Recipient scope | v | M |
|---|---|---|---|---|---|
| `chessboard.unit.updated` | `unit.status_changed` | `chessboard.project.<pid>` | staff-и project | 1 | ✅ |
| `chessboard.unit.price_changed` | `unit.price_changed` | `chessboard.project.<pid>` | staff-и project | 1 | ✅ |
| `booking.created` | `booking.created` | `notify.user.<uid>`, `notify.role.<r>` | assigned + role | 1 | ✅ |
| `booking.activated` | `booking.activated` | `notify.user.<uid>` | assigned | 1 | ✅ |
| `booking.extended` | `booking.extended` | `notify.user.<uid>` | assigned | 1 | ✅ |
| `booking.expiring` | `booking.expiry_due` | `notify.user.<uid>` | assigned | 1 | ✅ |
| `booking.expired` | `booking.expired` | `notify.user.<uid>` | assigned | 1 | ✅ |
| `booking.cancelled` | `booking.cancelled` | `notify.user.<uid>` | assigned | 1 | ✅ |
| `booking.converted` | `booking.converted` | `notify.user.<uid>` | assigned | 1 | ✅ |
| `lead.created` | `lead.created` | `notify.role.<r>`, `notify.user.<uid>` | owner/role | 1 | ✅ |
| `lead.assigned` | `activity.logged`/reassign | `notify.user.<uid>` | new owner | 1 | ✅ |
| `lead.qualified` | `lead.qualified` | `notify.user.<uid>` | owner | 1 | ✅ |
| `lead.converted` | `lead.converted` | `notify.user.<uid>` | owner | 1 | ✅ |
| `notification.new` | (notif engine) | `notify.user.<uid>` | corbar | 1 | ✅ |
| `notification.read` | (multi-device sync) | `notify.user.<uid>` | corbar (ҳама device) | 1 | ✅ |
| `notification.count` | (badge sync) | `notify.user.<uid>` | corbar | 1 | ✅ |
| `task.assigned` | `task.assigned` | `notify.user.<uid>` | assignee | 1 | ✅ |
| `task.updated` | `task.*` | `notify.user.<uid>` | assignee/creator | 1 | ✅ |
| `task.completed` | `task.completed` | `notify.user.<uid>` | creator | 1 | ✅ |
| `progress.update` | (job runner) | `task.user.<uid>` | job owner | 1 | ✅ |
| `progress.completed` | `import.completed` ва ғ. | `task.user.<uid>` | job owner | 1 | ✅ |
| `progress.failed` | `import.failed` ва ғ. | `task.user.<uid>` | job owner | 1 | ✅ |
| `presence.viewing` | (WS focus) | `presence.entity.<t>.<id>` | ҳамкорон | 1 | ✅ |
| `presence.left` | (WS disconnect) | `presence.*` | ҳамкорон | 1 | ✅ |
| `discount.approval_requested` | `discount.approval_requested` | `notify.role.approver` | approver | 1 | ✅ |
| `discount.decided` | `discount.approved`/`rejected` | `notify.user.<uid>` | requester | 1 | ✅ |

> **Assumption A-WS-1:** `booking.created` фақат ба менеҷери масъул (`assigned_to`) ва нақшҳои
> approver push мешавад, на ба ҳамаи staff-и company — то noise кам шавад. Routing-и ниҳоӣ →
> [notification-matrix](../02-product/notification-matrix.md). Trade-off: назорати сатҳи баланд (head
> of sales) шояд ҳамаро хоҳад → танзими per-role subscription (Open Q OQ-WS-2).

### 6.1 `chessboard.unit.updated` (v1) — driver-и «шахматка» (шахматка/chessboard)

```jsonc
{
  "type": "chessboard.unit.updated",
  "v": 1,
  "ts": "2026-07-25T08:12:44Z",
  "company_id": "co_123",
  "seq": 84213,
  "source_event_id": "evt_01HZ...",
  "data": {
    "unit_id": "unt_01H...",
    "project_id": "prj_01H...",
    "building_id": "bld_01H...",
    "previous_status": "AVAILABLE",     // enum → status-transitions.md
    "status": "BOOKED",                 // нави unit_status
    "reason": "booking.activated",      // sourcing event (audit)
    "row_version": 7,                   // optimistic-lock (invariants.md) — stale guard
    "booking_id": "bkg_01H...",         // агар status аз booking омад (nullable)
    "updated_at": "2026-07-25T08:12:44Z"
  }
}
```

- **`row_version`** ҳатмист: client агар версияи баробар/навтарро аллакай дорад → нодида мегирад
  (out-of-order guard, realtime §9). `status` enum пурра дар [status-transitions](../05-data/status-transitions.md).

### 6.2 `booking.activated` (v1)

```jsonc
{
  "type": "booking.activated", "v": 1,
  "ts": "2026-07-25T08:12:44Z", "company_id": "co_123", "seq": 512,
  "data": {
    "booking_id": "bkg_01H...",
    "unit_id": "unt_01H...",
    "unit_label": "A-12-45",              // Building-Floor-Unit human label (для UI toast)
    "client_id": "cli_01H...",
    "assigned_to": "usr_01H...",
    "price_snapshot": { "amount": "450000.00", "currency": "TJS" },  // Decimal string
    "expires_at": "2026-08-01T10:00:00Z",
    "previous_status": "PENDING_APPROVAL",
    "status": "ACTIVE"
  }
}
```

> **Money = Decimal string + currency** (ҳеҷ гоҳ float; DECISIONS). Client бо `Intl`/decimal lib
> формат мекунад, на `Number()`.

### 6.3 `notification.new` / `notification.count` (v1)

```jsonc
{
  "type": "notification.new", "v": 1,
  "ts": "2026-07-25T08:12:44Z", "company_id": "co_123", "seq": 91,
  "data": {
    "notification_id": "ntf_01H...",
    "category": "discount_approval",     // enum → notification-matrix.md
    "priority": "high",                  // low|normal|high|urgent
    "title_key": "notif.discount.requested.title",   // i18n key, не матни омода
    "body_key": "notif.discount.requested.body",
    "params": { "unit_label": "A-12-45", "discount_pct": "12.0" },
    "entity": { "type": "booking", "id": "bkg_01H..." },
    "deep_link": "/bookings/bkg_01H...",
    "created_at": "2026-07-25T08:12:44Z",
    "unread_count": 5                    // denormalized badge (sync бо notification.count)
  }
}
```

> **Assumption A-WS-2:** payload матни тайёр надорад — фақат i18n `*_key` + `params`. Client бо
> [i18n package](../02-product/localization.md) render мекунад (TJ/RU). Rationale: локализатсия дар
> client, забони корбар аз preference. Trade-off: mobile push (FCM) матни омода мехоҳад → он ҷо server
> render мекунад (алоҳида, notification-matrix).

```jsonc
// notification.count (badge only, сабуктар)
{ "type": "notification.count", "v": 1, "company_id": "co_123", "seq": 92,
  "ts": "2026-07-25T08:13:00Z", "data": { "unread_count": 4 } }
```

### 6.4 `progress.*` (v1) — long-running job (Excel import, report)

```jsonc
{
  "type": "progress.update", "v": 1,
  "ts": "2026-07-25T08:20:10Z", "company_id": "co_123", "seq": 3,
  "data": {
    "job_id": "job_01H...",
    "kind": "excel_import",              // excel_import|report_export|bulk_price_update
    "phase": "validating",               // queued|validating|processing|finalizing
    "processed": 320, "total": 1000,     // total null агар номаълум
    "percent": 32,                       // 0..100 (null агар indeterminate)
    "message_key": "job.import.validating",
    "errors_count": 2
  }
}
```

```jsonc
// progress.completed — натиҷаи ниҳоӣ + линк ба result/report
{ "type": "progress.completed", "v": 1, "company_id": "co_123", "seq": 9,
  "ts": "2026-07-25T08:21:00Z",
  "data": { "job_id": "job_01H...", "kind": "excel_import",
            "summary": { "created": 940, "updated": 40, "skipped": 18, "failed": 2 },
            "result_url": "/api/v1/imports/job_01H.../report", "expires_at": "2026-07-25T09:21:00Z" } }
```

```jsonc
// progress.failed
{ "type": "progress.failed", "v": 1, "company_id": "co_123", "seq": 9,
  "ts": "2026-07-25T08:21:00Z",
  "data": { "job_id": "job_01H...", "kind": "excel_import",
            "error_code": "IMPORT_ABORTED", "message_key": "job.import.aborted",
            "report_url": "/api/v1/imports/job_01H.../report" } }
```

### 6.5 `presence.*` (v1) — UI hint, НЕ lock

```jsonc
{ "type": "presence.viewing", "v": 1, "company_id": "co_123", "seq": 4,
  "ts": "2026-07-25T08:14:00Z",
  "data": { "entity": { "type": "unit", "id": "unt_01H..." },
            "user": { "id": "usr_01H...", "display_name": "Азиз К." },
            "action": "focus" } }              // focus|blur
```

> Presence = танҳо UI hint («Азиз ин Unit-ро мебинад»). Concurrency-и ҳақиқӣ бо optimistic lock
> (`row_version`) + `SELECT FOR UPDATE` дар booking/stock ҳал мешавад (DECISIONS, realtime §10). Ду
> корбар метавонанд edit кунанд; commit-и дуюм `409 Conflict` мегирад ([errors.md](./errors.md)).

### 6.6 Control types (server-generated)

| `type` | Маврид | `data` |
|---|---|---|
| `connection.ack` | ҷавоб ба client action | `{ "cid": "c_17", "action": "subscribe", "ok": true, "group": "chessboard.project.prj_5" }` |
| `connection.ready` | пас аз `connect()` муваффақ | `{ "server_time": "...", "protocol_v": 1, "heartbeat_interval_s": 25 }` |
| `resync` | server gap/overflow эҳсос кард | `{ "reason": "buffer_overflow", "since_seq": 84000, "refetch": ["chessboard.project.prj_5"] }` |
| `error` | action нодуруст/рад | ниг. §10 |
| `pong` | ҷавоб ба `ping` | `{ "cid": "c_17" }` |

## 7. Versioning (Версиякунӣ)

- `v` дар envelope = версияи schema-и **`data`** барои ҳамон `type`.
- **Additive change** (майдони нав, optional) → `v` тағйир **намеёбад**; client бояд unknown field-ро
  таҳаммул кунад (forward-compatible parsing).
- **Breaking change** (тағйири маънои майдон, ҳазф, rename) → `v` афзоиш меёбад; server метавонад дар
  давраи гузариш **ҳарду** `v`-ро паралел эмит кунад (`v:1` ва `v:2`), client version-и баландтаринро
  ки мефаҳмад қабул мекунад.
- **Rationale:** WebSocket connection дарозмуддат аст ва client шояд кӯҳна бошад; dual-emit безарар аст.
  Trade-off: муддате трафики дукарата. Alternative рад: forced disconnect ба update — бад барои UX.
- Мувозӣ бо domain event versioning дар [event-architecture §9](../04-architecture/event-architecture.md).

## 8. Client → Server actions

| `action` | `params` | Ҷавоб | Изоҳ |
|---|---|---|---|
| `subscribe` | `{ project_id }` / `{ entity, id }` | `connection.ack` ё `error` | server tenant+ownership тасдиқ (realtime §5.2), баъд join |
| `unsubscribe` | `{ project_id }` / group | `connection.ack` | |
| `ack` | `{ notification_id }` | — | delivery ack (at-least-once, §12) |
| `mark_read` | `{ notification_id }` \| `{ all: true }` | `notification.count` broadcast | multi-device sync |
| `view_unit`/`focus` | `{ entity, id }` | presence broadcast | soft-lock hint (§6.5) |
| `blur` | `{ entity, id }` | presence broadcast | |
| `heartbeat` | — | (TTL refresh) | ҳар 20–30s (realtime §10) |
| `subscribe_task` | `{ job_id }` | `connection.ack` | танҳо агар job owner |
| `cancel_task` | `{ job_id }` | `connection.ack`/`error` | агар permission ва job cancelable |
| `resync` | `{ since_seq, group }` | server snapshot ё `refetch` hint | client gap detection (§8.4) |
| `ping` | `{ cid }` | `pong` | keepalive-и client-driven |

### 8.4 Gap detection & resync

Client per-group `seq`-ро пайгирӣ мекунад. Агар паёми нав `seq`-и на`last+1` дошта бошад (gap ё
кам шудан) → client `{ "action": "resync", "params": { "group": "...", "since_seq": <last> } }`
мефиристад. Server ё паёмҳои гумшударо аз buffer мефиристад (агар ҳанӯз бошанд) ё `resync`
(§6.6) бо `refetch` hint бармегардонад — client REST-ро refetch мекунад. Rationale: WS = best-effort;
REST = ҳақиқат. Buffer маҳдуд (realtime §-backpressure), аз ин рӯ `refetch` fallback ҳатмист.

## 9. Validation (Валидатсия)

- **Server → client:** ҳар payload аз serializer-и версиядор мегузарад; майдонҳои nullable дар schema
  қайд. Enum-ҳо (`status`, `category`, `priority`, `phase`, `kind`) бо
  [status-transitions](../05-data/status-transitions.md) ва [glossary](../GLOSSARY.md) мувофиқ.
- **Client → server:** server `action`-ро whitelist мекунад; `params`-и номаълум/иловагӣ рад
  (`WS_BAD_ACTION`). ID-ҳо аз ҷиҳати формат (prefix) ва tenant ownership тасдиқ мешаванд.
- **Client-side forward-compat:** unknown `type` → client log + ignore (не crash); unknown field дар
  `data` → ignore; калонтар `v` → ignore payload, REST refetch.

## 10. Errors & close codes

### 10.1 In-band `error` (socket кушода мемонад)

```jsonc
{ "type": "error", "v": 1, "ts": "...", "company_id": "co_123",
  "data": { "code": "WS_FORBIDDEN_GROUP", "cid": "c_17",
            "message_key": "ws.error.forbidden_group",
            "detail": "project not in your company" } }
```

| `data.code` | Маврид |
|---|---|
| `WS_BAD_ACTION` | action/params нодуруст ё номаълум |
| `WS_FORBIDDEN_GROUP` | subscribe ба group-и tenant/project-и бегона |
| `WS_NOT_FOUND` | entity/job мавҷуд нест |
| `WS_RATE_LIMITED` | аз ҳад зиёд action/subscribe |
| `WS_PAYLOAD_TOO_LARGE` | client message аз ҳадди frame калон |

> Error envelope-и in-band **мувозӣ** бо REST error envelope ([errors.md](./errors.md)) — ҳамон
> `code` namespace, вале бо `WS_` prefix барои transport-specific.

### 10.2 WebSocket close codes (socket баста мешавад)

| Code | Маъно | Client амал |
|---|---|---|
| `4401` | Unauthenticated (token нест/нодуруст/exp) | refresh JWT → reconnect |
| `4403` | Forbidden (tenant mismatch, deactivated) | logout/route ба login |
| `4408` | Auth timeout (handshake token нафиристод) | reconnect бо token |
| `4409` | Superseded (нав connection ҳамон device) | passive close, не reconnect |
| `4429` | Rate limited (аз ҳад зиёд connect) | backoff reconnect |
| `1011` | Server error | backoff reconnect |
| `1012` | Service restart (deploy) | backoff reconnect |

> Диапазони `4000–4999` = application close codes (WebSocket standard).

## 11. Security (Амният)

- **Auth дар handshake:** JWT access token тавассути `Sec-WebSocket-Protocol` subprotocol ё query-и
  кӯтоҳмуддат (realtime §7). Cookie-based origin check + JWT ҳарду. Refresh дар WS **набояд** бошад —
  refresh танҳо REST; token-и WS истимроршуда → server `4401` баста, client refresh+reconnect.
- **Tenant scoping:** `company_id` дар ҳар envelope; group naming бо `co.<company_id>.*` prefix; join
  танҳо агар `== user.company_id` (realtime §5.2, INV-RT-1..3). **Cross-tenant WS message = CRITICAL**,
  монанди cross-tenant query (DECISIONS).
- **Authorization per subscribe:** `subscribe` ба project → server tenant-scoped query мекунад (ин
  project воқеан ба ин company?) баъд join. Permission scope (`company/branch/project/own`) аз
  [permissions-matrix](../02-product/permissions-matrix.md).
- **Payload minimization:** WS payload танҳо майдонҳои UI-ро дорад — PII/money-и ҳассос камтарин; тафсил
  аз REST бо authorization. Rationale: WS fan-out васеътар, ҳамла-сатҳи (attack surface) калонтар.
- **Threats:** ниг. [threat-model](../08-security/threat-model.md) (WS hijack, group enumeration,
  cross-tenant leak, message flooding).

## 12. Delivery semantics (Семантикаи расонидан)

- **At-least-once + idempotent client.** Ҳар server→client паём метавонад такрор шавад (reconnect,
  redelivery). Client бо `type + entity_id + row_version`/`notification_id` dedup мекунад.
- `notification.new` `ack` мехоҳад; agar `ack` нарасид, server дафъаи оянда (reconnect) метавонад
  дубора фиристад — аз ин рӯ `notification_id` dedup ҳатмист.
- `chessboard.*` idempotent аз рӯи `row_version`: паёми кӯҳна (row_version ≤ ҷорӣ) нодида.
- **Ordering:** танҳо per-group (`seq`); байни group-ҳо ordering кафолат надорад.
- Мувозӣ бо event-architecture delivery (at-least-once, idempotent consumer).

## 13. Edge cases (Ҳолатҳои канорӣ)

| Ҳолат | Рафтор |
|---|---|
| Reconnect пас аз қатъ | client REST refetch + `resync since_seq`; server snapshot/refetch hint |
| Token дар мобайн exp шуд | server `4401` close; client refresh → reconnect |
| Роли корбар тағйир ёфт (`user.role_changed`) | server group membership-ро аз нав ҳисоб/reconnect талаб (`resync`) |
| Company deactivated (subscription lapsed) | server `4403` close ба ҳамаи socket-ҳои company |
| Ду tab як корбар | ду socket; `notification.read` дар ҳарду sync (multi-device) |
| Дубл device login | policy: ё co-exist ё `4409` superseded (OQ-RT дар realtime) |
| Group хеле калон (project-и 5000 unit) | server chessboard update-ро coalesce/throttle (realtime backpressure) |

## 14. Performance (Коршоямӣ)

- **Coalescing:** `chessboard.unit.updated`-и зуд-зуд (bulk price update) дар server батч/throttle
  мешавад (мас. ≤ 5/s per group) то client flood нашавад.
- **Payload lean:** i18n key + id, на объекти пурра; тафсил бо REST lazy.
- **Buffer bound:** per-connection outbound buffer маҳдуд; overflow → `resync` (не unbounded memory).
- Тафсили backpressure/scaling → [realtime-architecture](../04-architecture/realtime-architecture.md),
  [scalability](../04-architecture/scalability.md).

## 15. Testing (Санҷиш)

- Contract test: ҳар `type` × `v` бо JSON schema fixture (snapshot).
- Tenant isolation test: client-и company A **ҳеҷ гоҳ** паёми company B нагирад (fuzz group names).
- Ordering/dedup test: `row_version` stale → ignore; duplicate `notification_id` → як бор render.
- Reconnect/resync test: gap injection → client REST refetch.
- Close-code test: expired token → `4401`; foreign project subscribe → `WS_FORBIDDEN_GROUP`.

## 16. Risks (Хатарҳо)

| Risk | Таъсир | Кам кардан |
|---|---|---|
| Cross-tenant leak тавассути group misconfig | CRITICAL — маълумоти tenant-и бегона | `rt_group_for(obj)` helper, INV-RT-*, isolation test |
| Client float parse-и money | нодурустии молиявӣ дар UI | Decimal string + lint rule, ҳеҷ `Number()` рӯи `amount` |
| Stale UI (паём гум) | менеҷер unit-и «озод»-и фурӯхташуда мебинад | `row_version` guard + REST refetch, source of truth = PG |
| Notification noise | корбар WS-ро хомӯш мекунад | targeted routing (notification-matrix), per-role opt |

## 17. Open Questions

- **OQ-WS-1:** Як multiplexed `/ws/v1/` consumer ё чор route? (мувофиқ бо realtime OQ-RT-1). →
  [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).
- **OQ-WS-2:** Оё head-of-sales ба ҳамаи `booking.created`-и company subscribe карда метавонад
  (scope=company)? routing-и notification-matrix.
- **OQ-WS-3:** Customer-portal WS дар MVP фаъол ё танҳо polling? (booking/payment status push).
- **OQ-WS-4:** `seq` per-group аз куҷо (Redis counter vs event id)? ordering кафолат.

## 18. Acceptance criteria (Меъёри қабул)

- [ ] Ҳар `type` дар §6 як JSON schema fixture ва версия (`v`) дорад.
- [ ] Envelope ҳамеша `company_id`, `type`, `v`, `ts`, `seq` дорад; тест bounded.
- [ ] Client-и company A паёми company B нмегирад (isolation test сабз).
- [ ] Stale `row_version` ва duplicate `notification_id` idempotent коркард мешаванд.
- [ ] Reconnect → REST refetch + resync UI-ро дуруст барқарор мекунад.
- [ ] Money ҳамеша Decimal string + currency; ҳеҷ float дар WS payload.
- [ ] Close code-ҳо (§10.2) дар client handler-и reconnect дуруст map шудаанд.
