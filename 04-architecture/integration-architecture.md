# Integration Architecture — Меъмории интегратсияҳо (External integrations)

> **SOURCE OF TRUTH** барои ҳамаи интегратсияҳои беруна (external integrations) дар BuildHub Core (Phase 1 / MVP) ва placeholder-ҳои марҳилаҳои оянда.
> Ин ҳуҷҷат муайян мекунад: **кадом провайдер (provider)**, аз **кадом канал**, бо **кадом adapter/anti-corruption layer**, бо **кадом retry/secret/webhook** алоқа мекунад.
> Агар код ва ин ҳуҷҷат мухолиф бошанд — **ин ҳуҷҷат ҳақ аст**; кодро ислоҳ кунед ё ин ҳуҷҷатро тавассути ADR/PR нав кунед.

**Статус:** Draft v1 · **Timezone:** `Asia/Dushanbe` (UTC+5) · **Валюта:** TJS (сомонӣ), USD
**Марбут:** [event-architecture](./event-architecture.md) · [system-architecture](./system-context.md) · [async-architecture](./background-jobs.md) · [threat-model](../08-security/threat-model.md) · [secrets-management](../10-infrastructure/secrets.md) · [notification-matrix](../02-product/notification-matrix.md) · [websocket-events](../06-api/websocket-events.md) · [errors](../06-api/errors.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

> **Эзоҳ оид ба линкҳо:** баъзе файлҳои марбут (масалан `system-architecture.md`, `secrets-management.md`) ҳанӯз сохта нашудаанд — линкҳо relative ва интизории (forward-reference) мебошанд. Агар ном фарқ кунад, ADR-и дахлдорро санҷед.

---

## 1. Purpose (Мақсад)

Ин ҳуҷҷат тарзи алоқаи BuildHub-ро бо **ҷаҳони беруна** (SMS gateway, email, Telegram, object storage, CDN, оянда — payment/bank) муайян мекунад ва як қоидаи асосиро иҷро мекунад:

> **Ҳеҷ domain-и BuildHub набояд бевосита (direct) ба SDK ё HTTP-и провайдери беруна даст расонад.** Ҳар интегратсия аз паси **Anti-Corruption Layer (ACL / adapter)** пинҳон мешавад.

Мақсадҳо:
- Як манбаи ягона барои developer — кадом провайдер, кадом interface (port), кадом adapter, кадом env-var/secret.
- Кафолати **иваз кардани провайдер** бе тағйири domain-код (масалан SMS gateway A → B).
- Стандартизатсияи **webhook (in/out)**, **retry**, **idempotency**, **secret rotation** ва **observability** барои ҳамаи интегратсияҳо.
- Ҷилавгирӣ аз **tenant leak**: интегратсия набояд иттилооти як `Company`-ро ба `Company`-и дигар ошкор кунад (ниг. [threat-model](../08-security/threat-model.md)).

---

## 2. Scope (Доира)

**Дар доира (Phase 1 / MVP):**
| Integration | Роль | Йӯналиш | Ҳолат |
|---|---|---|---|
| **SMS gateway (TJ)** | OTP барои Customer login, transactional SMS | outbound + delivery webhook (in) | MVP |
| **Email (SMTP/ESP)** | Staff notification, receipt PDF, invite | outbound + bounce/complaint webhook (in) | MVP |
| **Telegram bot** | Notification канал барои staff/Customer | outbound (Bot API) + webhook (in) | MVP |
| **S3 / MinIO** | Object storage барои файл (private bucket + signed URL) | outbound (SDK) | MVP |
| **Cloudflare** | DNS, CDN, TLS, WAF, rate-limit пеши edge | infra (network) | MVP |
| **Payment / Bank** | Онлайн-пардохт, эквайринг | outbound + payment webhook (in) | **FUTURE (placeholder)** |

**Берун аз доира (out of scope, FUTURE):**
- Payment gateway-и воқеӣ, эквайринг, mortgage, insurance, banking API — placeholder танҳо (ниг. §21).
- WhatsApp / Viber / voice-call, push (FCM/Flutter) — ниг. [notification-matrix](../02-product/notification-matrix.md).
- BIM, digital twin, blockchain, drone, face-recognition, own gateway, marketplace/ecosystem — ниг. [13-future](../13-future/).
- Advanced accounting / ERP-и берунӣ (1С, SAP) sync — FUTURE.

---

## 3. Actors (Иштирокчиён)

| Actor | Тавзеҳ | Нақш дар интегратсия |
|---|---|---|
| **BuildHub app** | Django + Celery worker | ташаббускори outbound call, қабулкунандаи webhook |
| **SMS provider** | Gateway-и маҳаллии TJ (ниг. Open Q) | мефиристад SMS, delivery report бармегардонад |
| **ESP / SMTP** | Email service provider | мефиристад email, bounce/complaint мефиристад |
| **Telegram** | Telegram Bot API | канали пиём, `chat_id`-ро бо webhook медиҳад |
| **S3 / MinIO** | Object storage | нигоҳ медорад blob, signed URL иҷозат медиҳад |
| **Cloudflare** | Edge network | proxy, WAF, cache, TLS termination |
| **Customer / Staff** | Истифодабаранда | гиранда (SMS OTP, email, Telegram) |
| **Super-admin** | BuildHub platform operator | secret rotation, provider config, health monitoring |

> Рол ва scope-и корбарон дар [user-roles.md](../02-product/user-roles.md) — source of truth.

---

## 4. Definitions (Таърифҳо)

| Истилоҳ | Тавзеҳ |
|---|---|
| **Integration / Connector** | Алоқа бо як системаи беруна (провайдер). |
| **Port** | Interface-и абстрактӣ дар domain (масалан `SmsSender`, `FileStorage`). Domain фақат ба port вобаста аст. |
| **Adapter** | Татбиқи (implementation) конкретии port барои провайдери мушаххас (масалан `OsonSmsAdapter`). |
| **Anti-Corruption Layer (ACL)** | Қабати тарҷума байни модели дохилии BuildHub ва модели/формати провайдер. Модели "ифлос"-и берунро ба дохил роҳ намедиҳад. |
| **Webhook (in)** | HTTP-и inbound, ки провайдер ба BuildHub мефиристад (масалан delivery report). |
| **Webhook (out)** | HTTP-и outbound, ки BuildHub ба системаи беруна/муштарӣ мефиристад (FUTURE — ниг. §11). |
| **Idempotency key** | Калиди беназир барои пешгирии дубора иҷро шудани як амал. Ниг. [errors](../06-api/errors.md). |
| **DLQ** | Dead-Letter Queue — навбати паёмҳои "мурда" баъд аз тамом шудани retry. |
| **Signed URL** | URL-и муваққатӣ ва имзошуда барои дастрасии файли private. |
| **Provider outage** | Дастнорас будани провайдер (5xx, timeout). |

---

## 5. Architecture principles / Ports & Adapters (Принсипҳои меъморӣ)

BuildHub интегратсияҳоро бо намунаи **Hexagonal / Ports & Adapters** месозад. Ин мустақиман аз қоидаи **modular monolith + dependency rule** пайравӣ мекунад (ниг. [system-architecture](./system-context.md)).

```
┌────────────────────────────────────────────────────────────┐
│  Domain apps (crm, sales, finance, catalog, ...)           │
│  фақат ба PORT вобаста: SmsSender, EmailSender,            │
│  TelegramSender, FileStorage, PaymentGateway(FUTURE)       │
└───────────────┬────────────────────────────────────────────┘
                │  (interface / abstract base)
┌───────────────▼────────────────────────────────────────────┐
│  integrations/  (танҳо ин app ба SDK/HTTP-и берунӣ даст     │
│  мерасонад — Anti-Corruption Layer)                        │
│                                                            │
│  ┌── sms/       OsonSmsAdapter, <Provider>Adapter          │
│  ┌── email/     SmtpAdapter, SesAdapter                    │
│  ┌── telegram/  TelegramBotAdapter                         │
│  ┌── storage/   S3Adapter (boto3 → MinIO/S3)               │
│  ┌── payment/   [FUTURE] StubPaymentGateway                │
│  └── common/    HttpClient, retry, circuit-breaker, secrets│
└───────────────┬────────────────────────────────────────────┘
                │
        ┌───────▼───────┐   ┌──────────┐   ┌──────────┐
        │ SMS gateway   │   │ Telegram │   │ S3/MinIO │  ...
        └───────────────┘   └──────────┘   └──────────┘
```

**Қоидаҳои қатъӣ:**
1. **Domain → Port**: domain фақат abstract port-ро import мекунад (`from common.ports import SmsSender`). Ҳеҷ гоҳ `boto3`, `requests`, `telegram` дар domain-и business.
2. **Adapter танҳо дар `integrations/`**: ҳамаи `import boto3 / requests / telegram` фақат дар ин app иҷозат дода мешавад (enforced бо import-linter — ниг. [system-architecture](./system-context.md)).
3. **Async by default**: ҳамаи outbound call (SMS/email/Telegram) тавассути **Celery task** иҷро мешавад, на дар request cycle (то latency ва outage-и провайдер request-ро наафтонад). Ниг. [async-architecture](./background-jobs.md).
4. **Provider интихоб** тавассути config/registry (ниг. §21), на hard-code.
5. **Секретҳо** фақат аз secret store/env, ҳеҷ гоҳ дар код ё DB-и plain (ниг. §14).

### 5.1 Port interfaces (намунаи кӯтоҳ)

```python
# common/ports.py  — фақат contract, БЕ implementation
class SmsSender(Protocol):
    def send(self, *, to: str, template: str, ctx: dict,
             company_id: int, idempotency_key: str) -> SmsResult: ...

class FileStorage(Protocol):
    def put(self, *, key: str, data, content_type: str) -> str: ...
    def signed_url(self, *, key: str, ttl_sec: int, disposition: str) -> str: ...

class PaymentGateway(Protocol):   # FUTURE
    def create_intent(self, *, amount: Decimal, currency: str,
                      order_ref: str, idempotency_key: str) -> PaymentIntent: ...
```

**Rationale:** тағйири провайдер = навиштани adapter-и нав + як сатр config, домейн тағйир намеёбад.
**Trade-off:** абстраксия каме boilerplate меорад; баъзе хусусиятҳои хоси провайдер (provider-specific) "гум" мешаванд.
**Risk:** abstraction leak — агар port аз ҳад "ғафс" (fat) бошад.
**Alternative:** direct SDK дар domain (рад шуд — vendor lock-in + вайрон кардани dependency rule).

---

## 6. Integration catalog / Data model (Феҳристи интегратсияҳо)

Ҳар интегратсия ва ҳолати он дар DB бо ин ҷадвалҳо пайгирӣ мешавад (ledger-like, append-only барои attempt).

### 6.1 `integration_provider` (реестри провайдерҳо)
| Field | Type | Тавзеҳ |
|---|---|---|
| `id` | PK | |
| `kind` | enum | `sms` \| `email` \| `telegram` \| `storage` \| `payment` |
| `code` | str | масалан `osonsms`, `smtp_primary` |
| `is_active` | bool | |
| `is_default` | bool | провайдери default барои ин `kind` |
| `config` | jsonb | non-secret config (endpoint, sender_id) |
| `secret_ref` | str | истинод ба secret store (НЕ худи secret) |
| `created_at/updated_at` | ts | |

> **Multi-tenancy:** дар MVP провайдерҳо **platform-level** (умумӣ барои ҳамаи tenant) мебошанд, `company_id` = NULL. Per-tenant provider override → **Open Question** (ниг. §20).

### 6.2 `outbound_message` (ledger-и паёмҳои берунрафта)
| Field | Type | Тавзеҳ |
|---|---|---|
| `id` | PK (UUID) | |
| `company_id` | FK→Company | tenant scope (nullable барои system) |
| `channel` | enum | `sms`\|`email`\|`telegram` |
| `provider_code` | str | кадом provider истифода шуд |
| `to_ref` | str (masked/hashed дар log) | рақам/email/chat_id |
| `template` | str | ниг. [notification-matrix](../02-product/notification-matrix.md) |
| `payload_hash` | str | барои dedup |
| `idempotency_key` | str (uniq) | пешгирии дубора |
| `status` | enum | ниг. §7 |
| `provider_message_id` | str | ID-и провайдер (барои delivery match) |
| `attempts` | int | шумораи кӯшиш |
| `last_error` | str | |
| `cost` | Decimal (nullable) | нархи SMS (агар provider диҳад) |
| `created_at / sent_at / delivered_at` | ts | |

### 6.3 `webhook_event` (inbound webhook log, append-only)
| Field | Type | Тавзеҳ |
|---|---|---|
| `id` | PK (UUID) | |
| `source` | enum | `sms`\|`email`\|`telegram`\|`payment` |
| `external_id` | str | ID аз провайдер (uniq → idempotency) |
| `signature_valid` | bool | натиҷаи текшир (verify) |
| `raw_body` | jsonb | пурраи payload (барои replay/audit) |
| `processed` | bool | оё коркард шуд |
| `received_at / processed_at` | ts | |

> **Audit:** ҳар тағйири муҳим (масалан status→delivered) ба [audit_log](../05-data/invariants.md) ё domain event меравад. Секрет ҳеҷ гоҳ log намешавад.

---

## 7. Outbound message lifecycle / State table (Ҳолати паёми берунрафта)

| Status | Маъно | Гузариши имконпазир |
|---|---|---|
| `queued` | ба Celery дода шуд | → `sending`, `cancelled` |
| `sending` | adapter provider-ро мезанад | → `sent`, `failed`, `retry` |
| `sent` | provider қабул кард (accepted) | → `delivered`, `failed` (via webhook) |
| `retry` | хатои муваққатӣ, retry ба нақша | → `sending`, `dead` |
| `delivered` | delivery report тасдиқ кард | (terminal) |
| `failed` | хатои доимӣ (invalid number) | (terminal) |
| `dead` | retry-ҳо тамом, DLQ | (terminal, alert) |
| `cancelled` | пеш аз фиристодан бекор шуд | (terminal) |

```
queued → sending → sent ──(webhook)──▶ delivered
             │  └──────────────────────▶ failed
             └─(temp error)→ retry → sending ... → dead
```

**State transitions** асосан дар Celery task тағйир меёбанд; `delivered/failed` метавонад аз **inbound webhook** ояд.

---

## 8. Integration details (Тафсилоти ҳар интегратсия)

### 8.1 SMS gateway (TJ) — OTP + transactional
- **Мақсад:** Customer login (phone + OTP — ниг. [auth](../06-api/authentication.md)), booking/payment SMS.
- **Provider:** маҳаллии TJ — номзадҳо (`OsonSMS` ва ғ.) → **Open Question OQ-INT-1** (ниг. §20). Adapter `OsonSmsAdapter` implements `SmsSender`.
- **Outbound:** Celery task → HTTP POST ба gateway. `to` дар формати E.164 (`+992XXXXXXXXX`).
- **OTP махсус:** ниг. §9 (rate-limit, TTL, hashing). OTP-ро дар DB **фақат hashed** нигоҳ медорем, plain ҳеҷ гоҳ log намешавад.
- **Delivery webhook (in):** provider `provider_message_id` + status мефиристад → `outbound_message.status` нав мешавад.
- **Failure:** timeout/5xx → retry (§10); "invalid number" → `failed` бе retry.
- **Cost/quota:** `outbound_message.cost` пур мешавад (агар provider диҳад); OTP spend monitoring (anti-abuse).

**Rationale:** OTP канали ягонаи Customer auth дар TJ (email кам паҳн). **Trade-off:** вобастагӣ ба provider-и маҳаллӣ (SLA номаълум). **Risk:** SMS pumping/toll fraud → rate-limit + budget alert. **Alternative:** email OTP (рад — паҳннашавии email дар аудитория).

### 8.2 Email (SMTP / ESP)
- **Мақсад:** staff notification, receipt/contract PDF, invite/reset link.
- **Provider:** `smtp_primary` (SMTP) ё ESP (SES/SendGrid) — adapter-и ягона `EmailSender`. Attachment (PDF receipt) аз S3 signed URL ё inline.
- **Deliverability:** SPF/DKIM/DMARC дар DNS (Cloudflare — §8.5). Bounce/complaint **webhook (in)** → suppression list, `to` "bad" аломат мезанем.
- **Failure:** soft-bounce → retry; hard-bounce → `failed` + suppress.

**Rationale:** email арзон барои staff/hujjat. **Trade-off:** deliverability мураккаб. **Risk:** spam-folder → domain reputation. **Alternative:** фақат in-app (рад — receipt/PDF email лозим).

### 8.3 Telegram bot
- **Мақсад:** канали notification (staff ва Customer) — ниг. [notification-matrix](../02-product/notification-matrix.md).
- **Model:** як bot барои платформа; корбар бо `/start <link_token>` account-ро мепайвандад → `chat_id` захира мешавад (`per user × company`).
- **Outbound:** Bot API `sendMessage` (Celery task). Rate-limit-и Telegram (~30 msg/sec) риоя мешавад (throttle).
- **Webhook (in):** `setWebhook` → BuildHub endpoint; `secret_token` header верификатсия. Коркарди `/start`, `/stop`, deep-link.
- **Privacy:** `chat_id` PII → tenant-scoped, ҳеҷ cross-tenant.
- **Failure:** `403 bot blocked` → канали Telegram-и корбар ғайрифаъол; fallback ба email/SMS тибқи matrix.

**Rationale:** Telegram дар TJ хеле паҳн, ройгон, push-и воқеӣ. **Trade-off:** вобастагӣ ба сиёсати Telegram; блок шудани bot имконпазир. **Risk:** rate-limit/ban → circuit-breaker. **Alternative:** WhatsApp (FUTURE, гаронтар).

### 8.4 S3 / MinIO (object storage)
- **Мақсад:** ҳамаи файл (receipt PDF, unit photo, import xlsx, document) — metadata дар PG, blob дар storage. Ниг. [DECISIONS](../DECISIONS.md) (Files).
- **Provider:** MinIO (self-host/dev) ё S3-compatible (prod) — adapter `S3Adapter` (boto3).
- **Bucket:** **private** ; дастрасӣ фақат бо **signed URL** (presigned GET/PUT).
- **Authorization ПЕШ аз signing:** BuildHub аввал permission-и корбарро текшир мекунад (RBAC + scope + `company_id` match), баъд signed URL медиҳад — ниг. [threat-model](../08-security/threat-model.md).
- **Key convention:** `company_<id>/<domain>/<entity>/<uuid>_<filename>` — tenant дар prefix (барои audit/lifecycle, НЕ ҳамчун ягона isolation).
- **Upload:** presigned PUT (direct browser→S3) ё server-side; virus/type validation → Open Question.
- **Failure:** storage outage → upload/download 5xx; retry барои transient.

**Rationale:** blob аз DB берун → арзон, scalable, CDN-friendly. **Trade-off:** consistency байни PG metadata ва blob (orphan имконпазир → cleanup job). **Risk:** signed URL leak → TTL кӯтоҳ + authorization пеш аз signing. **Alternative:** blob дар PG (рад — гарон, DB-ро вазнин мекунад).

### 8.5 Cloudflare (DNS / CDN / TLS / WAF)
- **Мақсад:** DNS, TLS termination, CDN cache (public catalog, static asset), WAF, edge rate-limit, DDoS protection.
- **Model:** infra-level, **на** application adapter — BuildHub ба Cloudflare API дар runtime вобаста нест (ба ҷуз cache purge — optional).
- **Cache:** public catalog/website (`public-website`, `customer-portal` static) cache мешавад; API (`/api/v1/`) **bypass** (no-cache).
- **Security:** WAF rule, bot-fight, rate-limit пеши edge (пеш аз Django) — ниг. [threat-model](../08-security/threat-model.md).
- **Signed URL + CDN:** signed URL-ҳои S3 набояд аз CDN cache шаванд (private).

**Rationale:** edge protection + performance арзон. **Trade-off:** provider дигар дар критикал path (DNS/TLS). **Risk:** misconfig cache → leak-и private ё stale price. **Alternative:** бе CDN (рад — latency + бе DDoS protection). **Assumption:** origin фақат ба Cloudflare IP-ҳо ҷавоб медиҳад (origin lock).

### 8.6 Payment / Bank — **FUTURE placeholder**
- Тафсилот дар §21. Дар MVP пардохт **дастӣ** (offline) сабт мешавад (cash/bank transfer → `Payment` ledger). Ниг. [business-rules](../02-product/business-rules.md).
- Placeholder: `PaymentGateway` port + `StubPaymentGateway` adapter (no-op), то domain оянда тағйир накунад.

---

## 9. OTP flow (SMS OTP — махсус)

Азбаски OTP қалби Customer auth аст, алоҳида муайян мешавад.

```
Customer → POST /api/v1/auth/otp/request { phone }
  → rate-limit check (per phone + per IP + per company)
  → generate 6-digit code, TTL=5 min
  → store hash(code) + expires_at (НЕ plain)
  → Celery: SmsSender.send(template="otp", ctx={code})
  → return { challenge_id, retry_after }

Customer → POST /api/v1/auth/otp/verify { challenge_id, code }
  → compare hash, check expiry, check attempts (<5)
  → success → JWT access+refresh (ниг. auth)
  → fail → increment attempts; lock баъд аз 5
```

**Қоидаҳо:**
- TTL 5 дақиқа (Assumption), max 5 verify attempt, resend cooldown 60s.
- Rate-limit: per phone (масалан 5/соат), per IP, per company — anti-abuse/toll-fraud.
- OTP hash (масалан HMAC-SHA256 + secret), plain ҳеҷ гоҳ дар DB/log.
- **Open Question:** нархи SMS + budget cap per company.

---

## 10. Retry, timeout, circuit-breaker (Такрор ва устуворӣ)

Ҳамаи outbound integration аз як policy-и умумӣ дар `integrations/common/` истифода мебарад.

| Параметр | Қиммати default | Эзоҳ |
|---|---|---|
| **Connect timeout** | 3s | |
| **Read timeout** | 10s (SMS/Telegram), 30s (email w/ attach) | |
| **Retry count** | 3–5 (channel-specific) | |
| **Backoff** | exponential + jitter: `2^n × base(2s)` cap 5 min | |
| **Retryable** | timeout, 429, 5xx, connection reset | |
| **Non-retryable** | 4xx (invalid number, 403 blocked, malformed) | → `failed` фавран |
| **DLQ** | баъд аз тамоми retry → `dead` + alert | ниг. [async-architecture](./background-jobs.md) |
| **Circuit-breaker** | 50% error дар 1 min window → open 30s | пешгирии thundering herd ба provider-и афтода |
| **Idempotency** | `idempotency_key` per message → provider дубора нафиристад | |

**Rationale:** provider outage набояд навбат ё request-ро афтонад. **Trade-off:** retry метавонад дубора-паём диҳад агар provider "accepted вале ба мо timeout" → бинобар ин **idempotency_key** ҳатмист. **Risk:** retry storm → circuit-breaker + jitter. **Alternative:** бе retry (рад — SMS/email transient outage маъмул).

---

## 11. Webhook (inbound + outbound)

### 11.1 Inbound webhook (провайдер → BuildHub)
Endpoint-ҳо (ниг. [endpoint-catalog](../06-api/endpoint-catalog.md)):
| Source | Endpoint (мисол) | Verify |
|---|---|---|
| SMS delivery | `POST /api/v1/webhooks/sms/{provider}` | HMAC signature ё IP allowlist |
| Email bounce | `POST /api/v1/webhooks/email/{provider}` | provider signature |
| Telegram | `POST /api/v1/webhooks/telegram` | `X-Telegram-Bot-Api-Secret-Token` header |
| Payment (FUTURE) | `POST /api/v1/webhooks/payment/{provider}` | HMAC + shared secret |

**Коркарди inbound webhook (ҳатмӣ):**
1. **Signature/IP verify** — агар нашуд → `401` + log, коркард НЕ.
2. **Idempotency** — `external_id` дар `webhook_event` uniq; такрор → `200 OK` (no-op).
3. **Persist raw** — `webhook_event.raw_body` (append-only) пеш аз коркард.
4. **Fast ACK** — фавран `2xx` бармегардонем; коркарди вазнин ба **Celery** меравад (то provider retry надиҳад).
5. **Process** — status update / suppression / payment reconcile.
6. **Audit** — ниг. [invariants](../05-data/invariants.md).

**Security:** webhook endpoint-ҳо **unauthenticated** (провайдер JWT надорад) → бинобар ин signature verify **ягона** ҳимоя аст; ҳатман ҳатмӣ. Ниг. [threat-model](../08-security/threat-model.md).

### 11.2 Outbound webhook (BuildHub → системаи беруна) — **FUTURE**
- Барои Ecosystem/integration-и муштарӣ (масалан ба 1С/CRM-и берунии tenant push кардани event).
- Placeholder: `WebhookSubscription` (per company: url, secret, event types), delivery бо HMAC signature + retry + DLQ, бо истифодаи [domain events](./event-architecture.md).
- Дар MVP **фаъол нест** — фақат сохтори интизорӣ.

---

## 12. Permissions (Иҷозатҳо)

| Амал | Permission (`domain.action`) | Роль |
|---|---|---|
| Provider config (CRUD) | `integration.manage` | `SUPER_ADMIN` (platform) |
| Secret rotate | `integration.secret.rotate` | `SUPER_ADMIN` |
| View outbound log | `integration.log.view` | `ADMIN` (tenant-scoped), `SUPER_ADMIN` |
| Retry/resend message | `integration.message.retry` | `ADMIN`, `SUPER_ADMIN` |
| Webhook endpoint (inbound) | — (no auth, signature-only) | provider |
| Telegram link/unlink | `notification.channel.manage` | худи корбар (own scope) |

> Роль/permission source of truth: [permissions-matrix](../02-product/permissions-matrix.md), [user-roles](../02-product/user-roles.md). Ин ҷадвал танҳо истинод аст.

---

## 13. Events (Ҳодисаҳо)

Интегратсияҳо domain event истеҳсол/истеъмол мекунанд (ниг. [event-architecture](./event-architecture.md)):

| Event | Ташаббускор | Истеъмолкунанда |
|---|---|---|
| `NotificationRequested` | domain (booking/payment) | integrations (SMS/email/Telegram sender) |
| `MessageSent` / `MessageDelivered` / `MessageFailed` | integrations | notification tracking, dashboard |
| `OtpRequested` / `OtpVerified` / `OtpFailed` | auth | security/audit, anti-abuse |
| `WebhookReceived` | integrations | domain (payment reconcile FUTURE) |
| `PaymentConfirmed` (FUTURE) | integrations (payment webhook) | finance domain |
| `FileUploaded` | integrations/storage | domain (attach to entity) |

**Принсип:** domain фақат `NotificationRequested` мебарорад ва канал/provider-ро **намедонад**; integrations routing-ро тибқи [notification-matrix](../02-product/notification-matrix.md) иҷро мекунад.

---

## 14. Secrets management (Идораи секретҳо)

| Секрет | Ҷои нигоҳдорӣ | Rotation |
|---|---|---|
| SMS API key/secret | env / secret store (Vault/SOPS/K8s secret) — ниг. Open Q | manual + on-leak |
| SMTP/ESP credential | secret store | manual |
| Telegram bot token | secret store | on-leak (revoke via BotFather) |
| S3 access key/secret | secret store / IAM role | rotate + IAM preferred |
| Webhook signing secret | secret store, **per provider** | rotate бо dual-key window |
| Payment key (FUTURE) | secret store, tenant-scoped эҳтимол | PCI scope — Open Q |

**Қоидаҳо (ҳатмӣ):**
- Секрет **ҳеҷ гоҳ** дар код, git, DB-и plain, ё log. `integration_provider.secret_ref` танҳо истинод.
- **Rotation бе downtime:** dual-secret window (кӯҳна + нав ҳам қабул) барои webhook verify ҳангоми rotate.
- `.env.example` фақат номи калид, БЕ қиммат.
- Дастрасӣ ба secret фақат `SUPER_ADMIN` + audit.
- Ниг. [secrets-management](../10-infrastructure/secrets.md) (source of truth, forward-ref), [threat-model](../08-security/threat-model.md).

---

## 15. Security (Амният)

- **Signature verify** барои ҳамаи inbound webhook — ягона ҳимоя (endpoint unauthenticated).
- **TLS** ба ҳамаи provider (verify cert; no plain HTTP).
- **PII masking** дар log: рақами телефон/email/`chat_id` → masked (`+992***4521`), OTP/token → ҳеҷ гоҳ.
- **SSRF guard:** outbound webhook (FUTURE) URL-ҳо → allowlist/deny-private-IP.
- **Tenant isolation:** ҳар outbound message `company_id` дорад; provider-ро зада, ба `to` танҳо аз ҳамон tenant. Cross-tenant `to` = **CRITICAL bug**.
- **Rate-limit / anti-abuse:** OTP + SMS budget cap (toll-fraud); Telegram throttle.
- **Least privilege:** S3 IAM танҳо ба bucket-и худ; SMS key фақат send.
- **Idempotency:** ҳам outbound (дубора-паём) ҳам inbound (дубора-webhook).
- Ниг. [threat-model](../08-security/threat-model.md) барои феҳристи пурраи таҳдид.

---

## 16. Audit (Аудит)

- Ҳар provider config change, secret rotate, manual resend/retry → [audit_log](../05-data/invariants.md) (`actor, company, action, entity, old, new, reason, request_id, ip, ts`).
- `outbound_message` + `webhook_event` append-only ledger (ниг. §6) — таърихи пурра барои dispute (масалан "SMS нарасид").
- Секрет ва OTP plain **ҳеҷ гоҳ** дар audit.

---

## 17. Performance & scalability (Иҷроиш)

- Outbound ҳама **async (Celery)** → request latency аз provider ҷудо.
- Навбати алоҳида (queue) барои `sms`/`email`/`telegram` (priority + isolation; SMS OTP навбати баландтар).
- **Batch** барои email/Telegram bulk (notification-и оммавӣ) — chunk + throttle.
- Connection pooling дар `HttpClient`; keep-alive.
- **Idempotency cache** (Redis) барои webhook dedup — сабук.
- Target: OTP SMS enqueue < 100ms; delivery вобаста ба provider (SLA номаълум — Open Q).
- S3: presigned direct upload (browser→S3) → app-server load кам.

---

## 18. Testing (Санҷиш)

| Сатҳ | Чӣ санҷида мешавад |
|---|---|
| **Unit** | adapter mapping (BuildHub model ↔ provider format), ACL тарҷума |
| **Contract** | provider response schema (recorded/VCR cassette) — тағйири API-и provider-ро мегирад |
| **Fake adapters** | `FakeSmsSender`, `FakeEmailSender`, `FakeStorage` барои domain test (бе шабака) |
| **Webhook** | signature verify (valid/invalid), idempotency (дубора), malformed body |
| **Retry** | timeout/5xx → retry; 4xx → no-retry; circuit-breaker open |
| **Integration (staging)** | provider sandbox (агар бошад); email → MailHog; S3 → MinIO local |
| **Security** | cross-tenant `to`, PII masking дар log, SSRF (FUTURE) |
| **OTP** | rate-limit, TTL expiry, max attempts, resend cooldown |

**Принсип:** domain test ҳеҷ гоҳ шабакаи воқеӣ намезанад (fake port); фақат `integrations/` contract test дорад.

---

## 19. Risks (Хатарҳо)

| Risk | Эҳтимол | Таъсир | Mitigation |
|---|---|---|---|
| SMS provider outage/ноустувор SLA | миёна | Customer login банд | multi-provider fallback (FUTURE), circuit-breaker, alert |
| Toll-fraud / SMS pumping | миёна | харҷи зиёд | rate-limit + budget cap + anomaly alert |
| Telegram bot ban/rate-limit | паст | канали notification гум | throttle, fallback канал (matrix) |
| Signed URL leak | паст | file leak | TTL кӯтоҳ, authz пеш аз sign, no CDN cache |
| Webhook spoofing | миёна | fake delivery/payment | signature verify ҳатмӣ, IP allowlist |
| Cross-tenant leak дар outbound | паст | CRITICAL | `company_id` дар message + test |
| Provider API breaking change | миёна | integration вайрон | contract test + adapter-и версияшуда |
| Secret leak (git/log) | паст | takeover | secret store, pre-commit scan, rotation |
| PG-blob orphan (S3 desync) | миёна | файли бесоҳиб | reconcile/cleanup job |

---

## 20. Open questions (Саволҳои кушода)

Ниг. [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) — ин ҷо танҳо интегратсия-махсус:

- **OQ-INT-1:** Кадом SMS gateway-и TJ (OsonSMS / дигар)? Нарх, SLA, delivery webhook format, sender-ID registration?
- **OQ-INT-2:** ESP интихоб (SMTP-и худӣ vs SES/SendGrid)? Deliverability барои TJ?
- **OQ-INT-3:** Secret store-и воқеӣ (Vault / SOPS / K8s secret / cloud KMS)?
- **OQ-INT-4:** Per-tenant provider override лозим аст (tenant SMS/email-и худ)? MVP = platform-level.
- **OQ-INT-5:** OTP TTL/attempt/budget cap-и дақиқ ва SMS cost tracking.
- **OQ-INT-6:** File upload virus-scan / type validation (ClamAV?) — MVP scope?
- **OQ-INT-7:** Payment gateway-и оянда (эквайринг маҳаллӣ, Alif/DC/бонк?) + PCI scope.
- **OQ-INT-8:** Cloudflare plan (WAF/rate-limit) ва cache purge API дар runtime лозим?

**Assumptions** (ниг. [ASSUMPTIONS](../ASSUMPTIONS.md)):
- A-INT-1: Провайдерҳо дар MVP platform-level (умумӣ), `company_id=NULL`.
- A-INT-2: OTP TTL=5min, max 5 attempt, resend 60s (то тасдиқ).
- A-INT-3: Telegram — як bot-и платформа, на per-tenant bot.
- A-INT-4: Origin lock — истеҳсол фақат аз паси Cloudflare дастрас.

---

## 21. Integrations placeholder (Ҷои холии интегратсияҳои оянда)

Барои он ки илова кардани интегратсияи нав domain-ро **тағйир надиҳад**, як **registry + config-driven** механизм пешбинӣ шудааст:

```yaml
# config/integrations.yaml (мисоли схематикӣ)
sms:
  default: osonsms
  providers:
    osonsms: { adapter: OsonSmsAdapter, secret_ref: sms/osonsms }
email:
  default: smtp_primary
  providers:
    smtp_primary: { adapter: SmtpAdapter, secret_ref: email/smtp }
telegram:
  default: main_bot
  providers:
    main_bot: { adapter: TelegramBotAdapter, secret_ref: tg/bot }
storage:
  default: s3_main
  providers:
    s3_main: { adapter: S3Adapter, secret_ref: storage/s3 }
payment:              # FUTURE — placeholder
  default: stub
  providers:
    stub: { adapter: StubPaymentGateway }
```

**Илова кардани провайдери нав (қадамҳо):**
1. Adapter-и нав дар `integrations/<kind>/` навис (implements port).
2. `integration.yaml` + `integration_provider` сатр илова кун.
3. Secret-ро ба secret store гузор, `secret_ref` ишора кун.
4. Contract test навис.
5. Domain **тағйир намеёбад**.

**Placeholder-ҳои оянда (танҳо port + stub, БЕ implementation):**
| Kind | Port | Ҳолат |
|---|---|---|
| `payment` | `PaymentGateway` (`create_intent`, `capture`, `refund`) + payment webhook | FUTURE — эквайринг маҳаллӣ |
| `bank` | `BankStatement` (reconcile) | FUTURE |
| `push` | `PushSender` (FCM/Flutter) | FUTURE — ниг. [notification-matrix](../02-product/notification-matrix.md) |
| `outbound_webhook` | `WebhookSubscription` (Ecosystem) | FUTURE — §11.2 |
| `accounting` | `AccountingSync` (1С/ERP) | FUTURE |

**Rationale:** open/closed — васеъшавӣ бе тағйири мавҷуда. **Trade-off:** config layer каме мураккабӣ. **Risk:** over-engineering барои MVP → бинобар ин placeholder-ҳо фақат port/stub, БЕ код. **Alternative:** hard-code provider (рад — миграцияи оянда гарон).

---

## 22. Acceptance criteria (Меъёрҳои қабул)

- [ ] Ҳеҷ domain app SDK/HTTP-и провайдери беруна import намекунад (import-linter санҷиш сабз).
- [ ] Ҳар канал (SMS/email/Telegram/storage) як port + ҳадди ақал як adapter + fake adapter дорад.
- [ ] Ҳамаи outbound async (Celery), бо retry + backoff + DLQ + idempotency_key.
- [ ] Ҳар inbound webhook: signature verify + idempotency (`external_id`) + fast-ACK + raw persist.
- [ ] OTP: rate-limit, TTL, max attempts, hashed storage, resend cooldown — татбиқ ва тестшуда.
- [ ] S3: private bucket, signed URL, **authorization пеш аз signing**, tenant-prefixed key.
- [ ] Секрет ҳеҷ ҷо дар код/git/log; `secret_ref` танҳо; rotation dual-window барои webhook.
- [ ] PII masking дар ҳамаи integration log; OTP/token ҳеҷ гоҳ log.
- [ ] `company_id` дар ҳар outbound message; cross-tenant `to` тавассути тест манъ.
- [ ] Payment/bank/push placeholder: port + stub мавҷуд, domain оянда тағйир намеёбад.
- [ ] Provider config + secret rotate + resend танҳо `SUPER_ADMIN` + audit_log.

---

> **Навбати оянда:** тасдиқи SMS/ESP provider (OQ-INT-1/2), сохтани [secrets-management](../10-infrastructure/secrets.md) ва [endpoint-catalog](../06-api/endpoint-catalog.md) webhook-section, ADR барои payment gateway (Phase 2).
