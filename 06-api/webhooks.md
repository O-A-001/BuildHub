# Webhooks — outbound & inbound (FUTURE)

> **Status:** Draft v1 · **Layer:** API (06) · **MVP:** ❌ **NOT MVP** — Phase 4 (Ecosystem).
> Ин ҳуҷҷат тарҳи оянда (forward design)-ро сабт мекунад, то ҳозир **contract** ва **security guard**-ҳо
> pre-committed бошанд ва MVP-и API онҳоро набандад. Дар Phase 1 (Core) webhook **фаъол намешавад**.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс: (вебхук, подпись,
> повтор, дедупликация).

**Марбут:** [event-architecture](../04-architecture/event-architecture.md) (source of truth барои
event-ҳо ки webhook эмит мекунад) · [websocket-events](./websocket-events.md) ·
[endpoint-catalog](./endpoint-catalog.md) · [errors](./errors.md) ·
[threat-model](../08-security/threat-model.md) · [authentication](./authentication.md) ·
[audit-policy](../08-security/audit-policy.md) · [file-security](../08-security/file-security.md) ·
[permissions-matrix](../02-product/permissions-matrix.md) ·
[notification-matrix](../02-product/notification-matrix.md) · [GLOSSARY](../GLOSSARY.md) ·
[DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Мақсад)

Webhook имкон медиҳад системаҳои беруна (external systems)-и tenant (мас. 1C, Bitrix, банк-и худ,
BI, Telegram bot) ба **факт-ҳои рухдода** дар BuildHub бе polling reaction нишон диҳанд:

- **Outbound (исходящий):** BuildHub → URL-и tenant. Тавре ки domain event рух медиҳад
  (`payment.received`, `booking.activated`, ...), BuildHub POST мефиристад.
- **Inbound (входящий):** система-и беруна → BuildHub. Callback-ҳо (мас. status-и пардохт аз gateway,
  document sign аз beруна) — фақат агар BuildHub ба он система sign-up карда бошад.

**Rationale барои ҳозир навиштан:** event contract ва envelope ҳозир қабул мешаванд (event-architecture);
webhook танҳо як **transport-и дигар** барои ҳамон event аст. Тарҳи pre-committed → баъдтар integration
event breaking намешавад. **Trade-off:** ҳуҷҷат бе код; хатари drift → бо event-architecture як source.
**Risk:** беэътиноӣ ба SSRF/HMAC дар оянда → хатарии амниятӣ; аз ин рӯ guard-ҳо ҳозир муайян мешаванд.
**Alternative рад:** «баъд фикр мекунем» — хатари бастани API design-и MVP.

## 2. Scope (Доира)

**Дар доира (тарҳи оянда):**
- Outbound webhook: subscription config, event types, HMAC signing, retry/backoff, dedup/replay guard,
  delivery log, SSRF guard.
- Inbound webhook: signature verify, idempotency, allow-list, mapping ба internal command.
- Multi-tenant isolation (webhook = per company).

**Берун аз доира:**
- Кадом event вуҷуд дорад → [event-architecture §6](../04-architecture/event-architecture.md) (такрор не).
- In-app realtime → [websocket-events](./websocket-events.md).
- Marketplace/OAuth apps, third-party app store → Phase 4 (Ecosystem), OQ.
- Банк/эквайринг-и мушаххас, mortgage, insurance callback — **NOT MVP** (DECISIONS).

## 3. Actors (Иштирокчиён)

| Actor | Нақш |
|---|---|
| Company admin (tenant) | webhook endpoint-ро config мекунад (URL, event, secret) |
| BuildHub dispatcher (Celery) | outbound POST + retry + sign |
| External receiver (tenant system) | outbound-ро мегирад, `2xx` бармегардонад |
| External sender (gateway/partner) | inbound POST ба BuildHub мефиристад |
| Platform (super-admin) | global allow/deny, rate policy, kill-switch |

## 4. Definitions (Таърифҳо)

- **Webhook endpoint (subscription)** — сабти config: `url`, `events[]`, `secret`, `status`.
- **Delivery** — як кӯшиши POST барои як (event × endpoint). Delivery-ҳо log мешаванд.
- **Signature (HMAC)** — `HMAC-SHA256(secret, timestamp + "." + raw_body)` дар header.
- **Idempotency key** — `event_id` (аз event envelope); receiver бо он dedup мекунад.
- **SSRF** — Server-Side Request Forgery; хатари он ки URL-и tenant ба manbaъҳои дохилӣ ишора кунад.
- Терминологияи домен → [GLOSSARY](../GLOSSARY.md).

## 5. Business rules (Қоидаҳои бизнесӣ)

- **WB-R1:** Webhook = **per company (tenant)**. Endpoint-и company A ҳеҷ гоҳ event-и company B нмегирад.
  `company_id` дар payload ва фақат event-ҳои ҳамон tenant.
- **WB-R2:** Outbound фақат баъд аз DB commit эмит мешавад (мувозӣ бо event-architecture EV-R1,
  `on_commit`/OUTBOX) — event-и «phantom» (rollback-шуда) фиристода намешавад.
- **WB-R3:** At-least-once delivery; receiver бояд **idempotent** бошад (dedup бо `event_id`).
- **WB-R4:** Secret ҳангоми сохт як бор нишон дода мешавад, баъд hashed нигоҳ дошта; rotation дастрас.
- **WB-R5:** Endpoint-и HTTPS-и public-и ҳақиқӣ; `http://`, IP-и хусусӣ, loopback — рад (SSRF, §11).
- **WB-R6:** Payload махфияти ҳадди ақал — money=Decimal string; PII-и ҳассос камтарин (мисли WS §11).

## 6. Outbound event types

Webhook event = ҳамон **integration event**-и [event-architecture §6](../04-architecture/event-architecture.md)
(source of truth). Дар MVP webhook хомӯш; вақти фаъол шудан ин зергурӯҳ default пешниҳод мешавад:

| Категория | Event-ҳо (аз event-architecture) |
|---|---|
| CRM | `lead.created`, `lead.qualified`, `lead.converted`, `client.created` |
| Sales | `booking.created`, `booking.activated`, `booking.cancelled`, `booking.converted` |
| Contracts | `contract.created`, `contract.signed`, `contract.terminated` |
| Payments | `payment.received`, `payment.reversed`, `payment.overdue_detected`, `receipt.issued` |
| Properties | `unit.status_changed`, `unit.price_changed` |
| Approvals | `discount.approved`, `discount.rejected`, `purchase.approved` |

> Endpoint `events[]` = subset; `["*"]` = ҳама (эҳтиёткорона). Versioning-и payload = ҳамон
> event `version` (event-architecture §9).

## 7. Outbound envelope & signing

### 7.1 HTTP request

```http
POST https://tenant.example.com/hooks/buildhub HTTP/1.1
Content-Type: application/json
User-Agent: BuildHub-Webhook/1
X-BuildHub-Event: payment.received
X-BuildHub-Event-Id: evt_01HZ8...
X-BuildHub-Delivery-Id: dlv_01HZ9...
X-BuildHub-Company: co_123
X-BuildHub-Timestamp: 1753430000
X-BuildHub-Signature: v1=3ab19f...c7          # HMAC-SHA256 hex
X-BuildHub-Signature-Version: v1
Idempotency-Key: evt_01HZ8...
```

```jsonc
// body — ҳамон envelope-и event (event-architecture §10)
{
  "event_id": "evt_01HZ8...",
  "event_type": "payment.received",
  "version": 1,
  "company_id": "co_123",
  "occurred_at": "2026-07-25T08:12:44Z",
  "data": {
    "payment_id": "pay_01H...",
    "contract_id": "ctr_01H...",
    "amount": "15000.00", "currency": "TJS",   // Decimal string
    "method": "bank_transfer",
    "received_at": "2026-07-25T08:12:40Z"
  }
}
```

### 7.2 Signature (HMAC-SHA256)

```
signed_payload = X-BuildHub-Timestamp + "." + raw_request_body   // raw bytes, пеш аз parse
signature      = hex( HMAC_SHA256(endpoint.secret, signed_payload) )
header         = "v1=" + signature
```

- **Receiver тасдиқ мекунад:** (1) `abs(now - timestamp) ≤ 300s` (replay window); (2) `HMAC` бо
  constant-time compare; (3) `event_id` dedup.
- **Rationale:** timestamp дар signed payload → replay attack пешгирӣ. Constant-time → timing attack.
  Raw body → тағйири 1 bit ҳам signature-ро вайрон мекунад.
- **Trade-off:** receiver бояд raw body-ро пеш аз JSON parse нигоҳ дорад. **Alternative рад:** mTLS —
  қавитар, вале барои tenant-и хурд operational cost зиёд (OQ).

## 8. Retry & backoff

- **Success = HTTP `2xx`** дар давоми timeout (default 10s connect+read).
- **Retry шарти:** `5xx`, `429`, timeout, connection error. `4xx` (ба ғайр аз `429`) = **permanent
  failure**, retry не (receiver-и bad request).
- **Backoff:** exponential + jitter. Пешниҳод: `~1m, 5m, 30m, 2h, 6h, 12h` — то **~24h / 8 кӯшиш**.

| Кӯшиш | Таъхир (тахминӣ) |
|---|---|
| 1 | фавран (on_commit) |
| 2 | +1 min |
| 3 | +5 min |
| 4 | +30 min |
| 5 | +2 h |
| 6 | +6 h |
| 7 | +12 h |
| 8 | +24 h → баъд DLQ + endpoint auto-pause |

- **Auto-disable:** пас аз N consecutive failure (мас. 20) endpoint → `paused`, admin notify. Rationale:
  endpoint-и мурда захира-и Celery-ро намесӯзонад.
- **Manual replay:** admin аз delivery log delivery-ро дубора мефиристад (ҳамон `event_id`, dedup дар
  receiver).
- Мувозӣ бо Celery retry/DLQ дар [event-architecture](../04-architecture/event-architecture.md).

## 9. Deduplication & ordering

- **Dedup:** `event_id` унику; receiver бо он такрорро партояд (at-least-once → idempotent receiver,
  WB-R3). BuildHub `Idempotency-Key = event_id` мефиристад.
- **Delivery id** ба ҳар кӯшиш ҷудо (`X-BuildHub-Delivery-Id`) — барои log/debug, вале `event_id`
  барои dedup.
- **Ordering кафолат надорад** (retry/backoff → out-of-order). Receiver бояд аз `occurred_at` +
  `row_version` (дар `data`) вазъи ниҳоиро муайян кунад, на аз тартиби расидан. Rationale: distributed
  retry ordering-ро кафолат дода наметавонад; state-based reconcile эътимоднок.

## 10. Inbound webhooks

Барои callback-и системаи беруна (мас. gateway-и оянда, e-sign). Дар MVP **нест**.

- **URL:** `POST /api/v1/webhooks/inbound/<provider>/<endpoint_token>` — `endpoint_token` per-tenant,
  unguessable.
- **Verify:** signature-и provider (HMAC/mTLS вобаста ба provider) + timestamp window + allow-list-и IP.
- **Idempotency:** provider `event_id`/`Idempotency-Key` → dedup дар BuildHub; такрор → ҳамон натиҷа.
- **Mapping:** inbound → **internal command** тавассути service layer (не direct ORM write); валидатсия +
  authorization + audit ҳамон REST-и оддӣ.
- **No trust:** payload-и inbound = untrusted input; ҳамаи validation/authz ба он татбиқ (мисли API).

## 11. Security — SSRF guard (муҳимтарин)

Outbound URL-ро **tenant** дохил мекунад → хатари SSRF (сервер ба манбаъҳои дохилӣ POST кунад). Guard-ҳо:

1. **Scheme:** танҳо `https://`. `http`, `file`, `gopher`, `ftp` — рад.
2. **DNS resolve + IP check дар вақти delivery** (не танҳо config): resolved IP набояд дар
   private/reserved range бошад — рад:
   - `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `127.0.0.0/8` (loopback),
   - `169.254.0.0/16` (link-local, **cloud metadata** `169.254.169.254` — критикӣ),
   - `::1`, `fc00::/7`, `fe80::/10`, `0.0.0.0/8`.
3. **DNS-rebinding guard:** IP-ро дар вақти connect (пас аз resolve) дубора тасдиқ ё pinned-IP connect;
   redirect (`3xx`) — **пайравӣ накун** (redirect ба internal хатари SSRF).
4. **Port allow-list:** танҳо `443` (ё explicit https port); порти дилхоҳ рад.
5. **Egress:** webhook worker дар network segment-и egress-only, бе дастрасӣ ба VPC-и дохилӣ/DB/metadata.
6. **Timeout + max body:** response body-и receiver маҳдуд (мас. 64 KB) хонда мешавад — DoS guard.
7. **No secret echo:** signature secret ҳеҷ гоҳ дар payload/URL нест.

- **Rationale:** SSRF = яке аз хатарноктарин барои feature-и «URL аз корбар». Layered (scheme+IP+redirect+
  egress) — defense in depth. **Trade-off:** DNS-и ҳар delivery latency илова; cache-и кӯтоҳ бо
  re-validate. **Alternative рад:** proxy allow-list-и static domain — сахтгир, барои SaaS-и бисёр-tenant
  амалӣ нест.
- Тафсили умумӣ → [threat-model](../08-security/threat-model.md).

## 12. Config & lifecycle

```jsonc
// Webhook endpoint (per company) — оянда, ~model
{
  "id": "whk_01H...",
  "company_id": "co_123",
  "url": "https://tenant.example.com/hooks/buildhub",
  "events": ["payment.received", "booking.activated"],   // ё ["*"]
  "secret_hash": "…",              // secret plaintext танҳо як бор нишон
  "status": "active",              // active|paused|disabled
  "description": "1C sync",
  "created_by": "usr_01H...",
  "created_at": "2026-07-25T08:00:00Z",
  "last_success_at": null,
  "consecutive_failures": 0
}
```

- **CRUD:** `POST/GET/PATCH/DELETE /api/v1/webhooks/endpoints` (permission `webhooks.manage`,
  scope=company; [permissions-matrix](../02-product/permissions-matrix.md)).
- **Test delivery:** `POST /api/v1/webhooks/endpoints/{id}/test` — payload-и намунавӣ + signature.
- **Delivery log:** `GET /api/v1/webhooks/deliveries?endpoint_id=` — status, attempt, response code, replay.
- **Secret rotation:** `POST .../rotate-secret` — дучанд secret (кӯҳна+нав) дар давраи гузариш.
- **Limits:** max endpoint/company, max event/endpoint, rate/min — платформа муайян (OQ).

## 13. Audit

Ҳар config change (create/update/rotate/disable) → append-only [audit_log](../08-security/audit-policy.md)
(`actor, company, action=webhook.*, entity=endpoint, old, new, request_id, ip`). Delivery log ҷудо
(operational), вале disable/rotate audit шаванд. Secret plaintext **ҳеҷ гоҳ** дар audit/log.

## 14. Failure scenarios

| Сенария | Рафтор |
|---|---|
| Receiver `500` муваққатӣ | retry бо backoff (§8) |
| Receiver `400` доимӣ | permanent fail, retry не, log |
| Receiver сует (timeout) | timeout → retry; auto-pause агар давомнок |
| Tenant URL → internal IP | SSRF guard рад (§11), delivery fail + admin alert |
| DNS rebinding | connect-time re-check + no-redirect → рад |
| Secret leak | rotate; давраи dual-secret |
| Duplicate delivery | receiver dedup бо `event_id` |

## 15. Testing

- Signature test: valid/invalid HMAC, timestamp berun az window → рад.
- SSRF test: URL-и `169.254.169.254`, `127.0.0.1`, private range, redirect-to-internal → ҳама рад.
- Retry test: `5xx` → backoff schedule; `4xx` → no retry.
- Idempotency test: дубл `event_id` → як натиҷа.
- Isolation test: endpoint-и company A event-и B нмегирад.

## 16. Risks

| Risk | Таъсир | Кам кардан |
|---|---|---|
| SSRF ба metadata/internal | CRITICAL | §11 layered guard, egress-only worker |
| Secret leak | forge webhook | hash storage, rotation, no log echo |
| Retry storm (endpoint мурда) | Celery захира | auto-pause, DLQ, rate limit |
| Cross-tenant payload | data leak | WB-R1, `company_id` filter, isolation test |
| Payload PII зиёд | privacy | minimization (WB-R6), lean payload |

## 17. Open Questions

- **OQ-WB-1:** mTLS барои enterprise tenant (иловатан ба HMAC)?
- **OQ-WB-2:** Ecosystem app store / OAuth app model — webhook аз app? (Phase 4).
- **OQ-WB-3:** Payload full vs thin (танҳо `event_id`+`type`, receiver REST fetch)? trade-off amniyat/latency.
- **OQ-WB-4:** Delivery log retention (муддат) + storage.
- Ниг. [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

## 18. Acceptance criteria (вақти фаъол шудан — Phase 4)

- [ ] Outbound фақат баъд аз commit (`on_commit`/OUTBOX), event-и rollback фиристода намешавад.
- [ ] Ҳар delivery HMAC-SHA256 бо `timestamp + "." + body` имзо мешавад; replay window ≤ 300s.
- [ ] SSRF guard: private/loopback/link-local/metadata IP + redirect + non-https рад (test сабз).
- [ ] Retry/backoff бо auto-pause + DLQ + manual replay.
- [ ] `event_id` idempotency; receiver dedup документатсияшуда.
- [ ] Webhook per-tenant; isolation test company A≠B сабз.
- [ ] Secret hashed, rotation, ҳеҷ log echo; config change audit.
- [ ] Money = Decimal string + currency дар payload.
