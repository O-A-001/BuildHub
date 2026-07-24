# ADR-009 — Realtime: Django Channels (WebSocket) на SSE, на external service

> **ADR (Architecture Decision Record).** Забон: тоҷикӣ (кириллӣ); истилоҳи техникӣ — англисӣ; русӣ дар қавс.
> Ин ADR интихоби **realtime transport**-ро сабт мекунад. Меъмории амалӣ → [`../04-architecture/realtime-architecture.md`](../04-architecture/realtime-architecture.md); контракти event → [`../06-api/websocket-events.md`](../06-api/websocket-events.md).

| Майдон | Қиммат |
| --- | --- |
| **ID** | ADR-009 |
| **Мавзӯъ** | Realtime transport — Django Channels + Redis channel layer |
| **Статус** | **Accepted** |
| **Санаи баррасӣ** | 2026-07-25 |
| **Phase** | 1 (Core) |
| **Вобаста** | [ADR-007](./ADR-007-authentication.md) (WS auth via JWT), [ADR-008](./ADR-008-background-jobs.md) (Redis дубора), [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) |

---

## 1. Context (Контекст)

BuildHub чанд ҷои **realtime UX** дорад, ки push аз server ба client талаб мекунанд:

- **Chessboard (шахматка)** — вазъи Unit-ҳо (`available/booked/sold`) бояд live навсозӣ шавад вақте як агент booking мекунад, то ду агент як Unit-ро набуронанд (пайванд бо optimistic locking, ADR api).
- **Notification bell** — realtime notification ба staff/customer (ниг. [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)).
- **Discount-approval** — вақте manager тасдиқ/рад мекунад, агент фавран мебинад.
- **Dashboard live counters** (сабук).

Хусусиятҳо: асосан **server→client push** (яктарафа), баъзан **bidirectional** (presence/typing дар оянда). Backend = Django ASGI (ADR backend аллакай Channels-ро дар stack дорад). Инфрасохтор **Redis**-ро дорад (ADR-004/ADR-008).

Савол: транспорти realtime — **WebSocket (Channels)**, **SSE (Server-Sent Events)**, ё **external realtime service** (Pusher/Ably/Centrifugo)?

---

## 2. Decision drivers (Омилҳо)

| # | Омил | Аҳамият |
| --- | --- | --- |
| D1 | Multi-instance fan-out (як event → ҳама subscriber дар ҳама instance) | Баланд |
| D2 | Bidirectional имконпазир (presence/typing FUTURE) | Миёна |
| D3 | Интегратсия бо Django/ASGI ва auth (JWT, tenant, permission) | Баланд |
| D4 | Tenant/permission-aware channel (танҳо ба ҳуқуқдор push) | Баланд |
| D5 | Аз инфрасохтори мавҷуда (Redis) истифода, бе вобастагии беруна | Миёна |
| D6 | Соддагӣ ва нархи операционӣ | Миёна |

---

## 3. Considered options (Вариантҳо)

### Вариант A — Django Channels (WebSocket) + Redis channel layer **← интихобшуда**
- **+** Bidirectional (D2); дар stack-и мо аллакай ҳаст (D3); auth/tenant/permission-ро дар `Consumer` бо ҳамон Django code тафтиш карда мешавад (D3, D4); `channel_layer` (Redis) fan-out байни instance-ҳо (D1) аз инфрасохтори мавҷуда (D5); group-based (per-company / per-project) targeting.
- **−** WebSocket-и stateful → connection management, scaling ба ASGI worker; проксӣ/LB бояд WS-ро дастгирӣ кунад (sticky нест зарур, вале WS upgrade).

### Вариант B — SSE (Server-Sent Events)
- **+** Соддатар аз WS, HTTP-based, auto-reconnect built-in; барои server→client-only кофист.
- **−** **Яктарафа** — bidirectional (D2) нест (typing/presence мушкил); ҳар client як HTTP connection-и кушода нигоҳ медорад (limit-и браузер per domain 6 connection); fan-out байни instance ҳамоно Redis pub/sub талаб мекунад (кор кам намешавад — D1); интегратсияи Django ASGI камтар пухта аз Channels.

### Вариант C — External realtime service (Pusher / Ably / Centrifugo)
- **+** Scaling/ops-ро provider ҳал мекунад; SDK тайёр.
- **−** Вобастагии беруна + нарх/latency + data берун аз периметр (D5, D6); auth/tenant/permission-ро бояд ба webhook/JWT-и provider мутобиқ кунем (D4 мураккабтар); барои on-prem/MinIO-стиль deployment (ADR file-storage) номувофиқ; over-engineering барои Phase 1.

---

## 4. Decision outcome (Қарор ва асоснокӣ)

**Интихоб: Вариант A — Django Channels (WebSocket) + Redis channel layer.**

Тартиботи асосӣ:
- **Transport**: WebSocket `wss://…/ws/…`; агар браузер/шабака WS-ро надиҳад → frontend ба **polling fallback** мегузарад (graceful degradation).
- **Auth**: WS handshake JWT-ро (ADR-007) тавассути query-param/subprotocol/first-message тафтиш мекунад; `Consumer` `company_id` + permission-ро аз DB месанҷад **пеш** аз subscribe (D3, D4).
- **Groups (targeting)**: `company.<id>`, `project.<id>`, `user.<id>`, `unit.<id>` — push танҳо ба group-и ҳуқуқдор. **Cross-tenant push манъи қатъӣ** (ниг. [`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md)).
- **Fan-out**: domain event (ADR event-architecture) → publish ба `channel_layer` (Redis) → ҳама instance subscriber-ро push мекунад (D1). Event schema → [`../06-api/websocket-events.md`](../06-api/websocket-events.md).
- **Read-model, не source of truth**: WS push танҳо **notification/invalidation** аст; client-и муҳим (масалан booking) ҳамеша REST-ро барои тасдиқи ниҳоӣ (бо optimistic locking) мезанад. WS даст ба consistency намезанад.

### 4.1 Rationale
Channels ягона вариантест, ки **дар stack-и мавҷуда**, бо **ҳамон auth/tenant/permission code** (D3, D4), **bidirectional-ready** (D2) ва **Redis fan-out аз инфрасохтори мавҷуда** (D1, D5) кор мекунад — бе вобастагии беруна ва бе нархи иловагӣ.

### 4.2 Trade-off
Мураккабии WebSocket stateful ва зарурати ASGI worker + LB-и WS-aware-ро қабул кардем ба ивази bidirectional-readiness ва интегратсияи чуқур. SSE соддатар буд, вале яктарафа буданаш барои presence/typing-и оянда devor мешуд ва fan-out-ро осон намекард.

### 4.3 Risk ва камкунӣ
| Хатар | Камкунӣ |
| --- | --- |
| WS connection scaling / worker exhaustion | Group-based targeting (не broadcast), connection limit per user, ASGI autoscale; heavy compute → REST не WS. |
| Redis channel layer bottleneck | Redis-и dedicated/мониторинг; message хурд (id + type, не payload калон). |
| Missed message ҳангоми disconnect | WS = invalidation-only; client баъди reconnect state-ро аз REST refetch мекунад (нест «guaranteed delivery»). |
| Auth bypass дар handshake | JWT + permission check дар `Consumer` пеш аз accept; token expiry → reconnect. |
| Cross-tenant leak дар group | `company.<id>` namespacing ҳатмӣ; тест бар isolation. |

### 4.4 Alternative rejected
- **SSE** рад: яктарафа, presence/typing-и оянда-ро намебандад, fan-out-ро содда намекунад — бартарии соддагиаш кофӣ нест.
- **External service** рад: вобастагӣ/нарх/data-egress ва мушкилии auth/tenant барои Phase 1 асоснок нест; метавон дар Phase-и миқёси хеле калон дубора баррасӣ кард (Open Question).

---

## 5. Security
- WS зери `wss://` (TLS); JWT verify дар handshake; origin check.
- Permission-check пеш аз ҳар subscribe; rate-limit-и message.
- Ниг. [`../08-security/authentication-security.md`](../08-security/authentication-security.md), [`../08-security/threat-model.md`](../08-security/threat-model.md).

## 6. Audit
- Realtime танҳо transport аст; амали воқеӣ (booking, approval) тавассути REST/service сабт мешавад дар [`audit_log`](./ADR-010-audit-log.md). Subscribe-и муҳим (масалан ба project) метавонад log-и сабук гирад (Open Question).

## 7. Performance
- Message хурд ва часпак (id/type/version), не object калон; client refetch мекунад.
- Group targeting то broadcast-и беҳуда набошад.

## 8. Testing
- Unit: Consumer auth/permission accept/reject.
- Integration: multi-instance fan-out через Redis, group isolation (cross-tenant reject), reconnect + REST refetch.

## 9. Consequences
- **Мусбат**: bidirectional-ready, интегратсияи амиқ, бе вобастагии беруна, аз Redis истифода.
- **Манфӣ**: ASGI + WS ops мураккабтар; LB бояд WS upgrade диҳад; Redis-и муштарак (cache/broker/channels) resource-planning талаб мекунад (муштарак бо ADR-008 Open Question).

## 10. Open questions
- Redis-и channel layer бояд аз broker/cache **ҷудо** бошад ё муштарак? → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).
- Оё guaranteed-delivery/queue барои notification даркор аст, ё invalidation + REST refetch кофист?
- Presence/typing дар кадом Phase?

## 11. Acceptance
- [ ] Chessboard live навсозӣ мешавад ҳангоми booking аз агенти дигар.
- [ ] Notification realtime ба корбари ҳуқуқдор мерасад.
- [ ] Event аз як instance ба subscriber-и instance-и дигар тавассути Redis мерасад.
- [ ] Subscribe бе permission/company рад мешавад (isolation тест).
- [ ] Ҳангоми disconnect/reconnect client state-ро аз REST барқарор мекунад.

---
**Пайвандҳо:** [`../DECISIONS.md`](../DECISIONS.md) · [`../04-architecture/realtime-architecture.md`](../04-architecture/realtime-architecture.md) · [`../06-api/websocket-events.md`](../06-api/websocket-events.md) · [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) · [`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md)
