# Idempotency — `Idempotency-Key` (идемпотентӣ)

> Қисми API contract-и BuildHub. Ин ҳуҷҷат қоидаи умумии **safe retry** (такрори бехатар)-и амалиётҳои `POST`-и хавфнокро муайян мекунад.
> Терминология → [../GLOSSARY.md](../GLOSSARY.md) · Error envelope → [./errors.md](./errors.md) · Endpoint-ҳо → [./endpoint-catalog.md](./endpoint-catalog.md) · Concurrency (row_version/lock) → [./concurrency.md](./concurrency.md)

Идемпотентӣ ва concurrency ду масъалаи **ҷудогона** вале мукаммал ҳастанд:
- **Idempotency (ин ҳуҷҷат)** — як request-и якхела ду бор рафт → **фақат як бор** иҷро шавад (дубликати сабт нашавад).
- **Concurrency ([./concurrency.md](./concurrency.md))** — ду request-и **фарқкунанда** ба як resource дар як вақт → race, double-booking, lost update.

---

## 1. Purpose (Мақсад)

Дар шабакаи воқеӣ client метавонад ҷавобро гум кунад (timeout, network drop, retry-и худкори mobile/SDK), дар ҳоле ки server request-ро аллакай иҷро кардааст. Бе идемпотентӣ ин ба **дубликат** оварда мерасонад:
- ду **Booking** дар як **Unit**,
- ду **Payment** барои як пул (пули дукарата дар ledger),
- Excel import-и дукарата → ҳазорон сатри такрорӣ.

`Idempotency-Key` кафолат медиҳад: **at-most-once effect** (таъсир ҳадди аксар як бор), новобаста аз он ки request чанд бор фиристода шудааст.

## 2. Scope (Доира)

**Дар доира:**
- Ҳамаи `POST`-ҳое ки resource нав месозанд ё эффекти ғайри-idempotent-и табиӣ доранд (money, stock, booking, import).
- Server-side storage-и калид + fingerprint + snapshot-и ҷавоб.

**Берун аз доира:**
- `GET`/`HEAD`/`OPTIONS` — табиатан idempotent, калид **лозим нест**.
- `PUT`/`DELETE` рӯи resource-и мушаххас (`/units/{id}`) — табиатан idempotent; ба ҷои калид **`If-Match`/ETag** истифода мешавад → [./concurrency.md](./concurrency.md).
- Lost-update байни ду редактор — он масъалаи concurrency аст, на идемпотентӣ.

## 3. Actors (Иштирокчиён)

| Actor | Нақш дар jarayon |
|---|---|
| Client (web-dashboard, customer-portal, mobile SDK) | Калидро месозад ва дар retry **айнан ҳамонро** такрор мефиристад |
| API Gateway / DRF middleware | Калидро мегирад, storage-ро месанҷад, replay ё pass-through мекунад |
| `IdempotencyStore` (Redis + Postgres) | Ҳолати калид, fingerprint, snapshot-и ҷавобро нигоҳ медорад |
| Domain service (booking/payment/import) | Иҷрои воқеӣ; дар доираи ҳамон транзаксия натиҷаро commit мекунад |

## 4. Definitions (Таъриф)

- **Idempotency-Key** — сатри client-generated, тавсия: **UUIDv4** ё ULID. Дарозӣ ≤ 255 char. Header: `Idempotency-Key: <key>`.
- **Scope-и калид** — калид дар доираи `(company_id, user_id, endpoint, method)` ягона мешавад, на глобалӣ. Ду tenant метавонанд калиди якхела дошта бошанд бе бархӯрд (**Assumption A-IDEMP-1**, ниг. §19).
- **Request fingerprint** — `SHA-256` аз `(method, path, canonical_body)`. Барои муайян кардани "ҳамон request" ё "калиди дуздидашуда".
- **Replay** — баргардонидани ҷавоби захирашуда бе иҷрои дубора.
- **In-flight** — request-и аввал ҳанӯз иҷро шуда истодааст; retry дар ин ҳолат `409` мегирад.

## 5. Кадом endpoint калид **талаб** мекунад

| Endpoint (намуна) | Домен | Талаб | Сабаб |
|---|---|---|---|
| `POST /api/v1/bookings` | Booking | **ҳатмӣ** | Double-booking-и Unit; stock hold |
| `POST /api/v1/bookings/{id}/convert-to-contract` | Contract | **ҳатмӣ** | Ду contract аз як booking |
| `POST /api/v1/payments` | Payment | **ҳатмӣ** | Пули дукарата дар immutable ledger |
| `POST /api/v1/payments/{id}/reversal` | Payment | **ҳатмӣ** | Сторнои дукарата |
| `POST /api/v1/receipts` | Payment | **ҳатмӣ** | Квитансияи дукарата |
| `POST /api/v1/discount-approvals` | CRM/Sales | **ҳатмӣ** | Тасдиқи такрорӣ |
| `POST /api/v1/imports` (Excel) | Import | **ҳатмӣ** | Ҳазорон сатри такрорӣ |
| `POST /api/v1/clients`, `/leads` | CRM | тавсияшаванда | Дубликати контакт |
| `POST /api/v1/projects`, `/buildings`, `/units` | Structure | тавсияшаванда | Дубликати сохтор |
| `POST /api/v1/auth/login`, `/refresh` | Auth | **не** | Нархи паст, худ идемпотент нест бо design |
| `GET *` | ҳама | **не** | Табиатан safe |

**Қоида:** агар endpoint дар рӯйхати "ҳатмӣ" бошад ва header набошад → `400 IDEMPOTENCY_KEY_REQUIRED`. Барои "тавсияшаванда" набудани header → иҷрои оддӣ бе ҳифзи replay (client худаш масъул).

## 6. Storage (Захира) — Redis + Postgres

Ду қабат, ҳар як бо вазифаи мушаххас:

**Қабати 1 — Redis (lock + fast path):**
- Калид: `idemp:{company_id}:{endpoint}:{key}`.
- Атомӣ `SET NX PX` барои **гирифтани lock** дар оғоз (in-flight guard).
- TTL кӯтоҳтарин барои lock (ниг. §7). Redis-ро single source of truth **не** — фақат accelerator ва mutex.

**Қабати 2 — Postgres (durable record):**

```
idempotency_key
  id                UUID PK
  company_id        FK Company        -- tenant scope, ҳатмӣ
  user_id           FK User
  idem_key          varchar(255)      -- калиди client
  method            varchar(8)
  path              varchar(512)
  request_fingerprint  char(64)       -- SHA-256
  status            enum(in_progress, completed, failed)
  response_code     smallint  null    -- HTTP status захирашуда
  response_body     jsonb     null    -- snapshot-и ҷавоб
  response_headers  jsonb     null    -- масалан Location, ETag
  locked_at         timestamptz
  completed_at      timestamptz null
  expires_at        timestamptz       -- TTL, ниг. §7
  UNIQUE (company_id, endpoint_key, idem_key)   -- бархӯрдро дар DB-level банд мекунад
```

**Чаро ду қабат (rationale):** Redis атомӣ ва тез аст барои mutex, вале ephemeral (метавонад evict/restart шавад). Postgres durable ва дар **ҳамон транзаксия** бо side-effect (booking/payment) commit мешавад → кафолати "record ва effect якҷоя мемонанд".
**Trade-off:** ду write ба ҷои як → latency каме зиёд.
**Risk:** Redis ва Postgres аз ҳамдигар дур шаванд (Redis lock мурд, вале DB `in_progress`) → §12 stale-lock recovery.
**Alternative рад шуд:** танҳо Redis — durable нест, эффект аз ҷавоб ҷудо мешавад; танҳо Postgres бе Redis — mutex гарон (`SELECT FOR UPDATE` дар ҳар request).

**Транзаксия (муҳим):** record-и `idempotency_key` бояд дар **ҳамон DB transaction** бо side-effect commit шавад. Агар side-effect rollback шавад, record ҳам rollback → калиди "нимкора" намемонад.

## 7. TTL (муҳлат)

| Категория | TTL пешниҳод | Сабаб |
|---|---|---|
| Redis in-flight lock | 30–60 сония | Танҳо давомнокии як request-и фаъол |
| Booking / Payment / Contract record | **24 соат** | Retry-и клиент дар як шабонарӯз кофӣ; ledger муҳим |
| Import record | **72 соат** | Import метавонад дароз кашад, retry дертар |
| CRM/Structure record | **6 соат** | Хавфи паст |

Пас аз `expires_at` record тоза мешавад (Celery Beat cleanup job, ҳаррӯза). Баъди expiry ҳамон калид → request-и **нав** ҳисоб мешавад.
**Trade-off:** TTL дароз = хотираи бештар + пешгирии дурударози дубликат; TTL кӯтоҳ = хатари дубликат агар клиент дер retry кунад. 24с барои money тавозуни хуб.
**Open Question OQ-IDEMP-1:** оё TTL бояд per-tenant тунзим шавад? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 8. Workflow (Ҷараён)

```
1. Request бо Idempotency-Key меояд.
2. fingerprint = SHA256(method, path, canonical_body).
3. Redis SET NX idemp:{...}=in_flight PX 60s
   ├─ муваффақ (lock гирифта шуд):
   │   4a. INSERT idempotency_key(status=in_progress) [бо UNIQUE constraint]
   │       ├─ IntegrityError (калид аллакай ҳаст) → ба қадами 5 гузар
   │       └─ OK → domain service-ро иҷро кун
   │   4b. Дар ҳамон транзаксия: side-effect + UPDATE status=completed,
   │       response_code/body/headers-ро захира кун → COMMIT
   │   4c. Redis lock-ро озод кун (DEL). Ҷавоби воқеиро баргардон (2xx).
   │
   └─ NX ноком (калид аллакай ҳаст) → қадами 5.

5. Record-ро аз DB хон:
   ├─ status=completed:
   │   ├─ fingerprint мувофиқ → REPLAY: ҳамон response_code/body баргардон
   │   │   + header `Idempotent-Replayed: true`
   │   └─ fingerprint фарқ → 422 IDEMPOTENCY_KEY_REUSE (§10)
   ├─ status=in_progress (in-flight) → 409 IDEMPOTENCY_IN_PROGRESS + Retry-After
   └─ status=failed → иҷозати retry-и нав (record-ро аз нав ишғол кун)
```

## 9. Replay response (баргардонидани ҷавоби захирашуда)

Ҳангоми replay server:
- **ҳамон** `response_code`-ро бармегардонад (масалан `201 Created`),
- **ҳамон** `response_body` (snapshot),
- header-ҳои муҳим (`Location`, `ETag`),
- + `Idempotent-Replayed: true` (то client бифаҳмад ин replay аст).

Replay **ҳеҷ гоҳ** side-effect-и навро ба вуҷуд намеорад: ledger, stock, booking даст нахӯрдаанд.

## 10. Conflict (Бархӯрд) ва кодҳои хато

Ҳама тибқи error envelope → [./errors.md](./errors.md).

| Ҳолат | HTTP | `error.code` | Тавзеҳ |
|---|---|---|---|
| Header лозим, вале нест | 400 | `IDEMPOTENCY_KEY_REQUIRED` | Endpoint-и ҳатмӣ |
| Калиди хеле дароз/нодуруст формат | 400 | `IDEMPOTENCY_KEY_INVALID` | > 255 char ё char-и мамнуъ |
| Ҳамон калид, вале body фарқ | 422 | `IDEMPOTENCY_KEY_REUSE` | fingerprint mismatch — истифодаи дубораи хатарнок |
| Request-и аввал ҳанӯз in-flight | 409 | `IDEMPOTENCY_IN_PROGRESS` | + `Retry-After: 2` |
| Калиди дурусти completed | 200/201 (replay) | — | + `Idempotent-Replayed: true` |

**`IDEMPOTENCY_KEY_REUSE` (422)** — муҳимтарин муҳофизат: агар client калиди кӯҳнаро барои body-и **дигар** истифода барад (bug ё key collision), server иҷро **намекунад** ва хато медиҳад, то effect-и нодуруст рӯй надиҳад.

## 11. Мисоли комил

**Request-и аввал:**
```http
POST /api/v1/payments HTTP/1.1
Host: api.buildhub.tj
Authorization: Bearer <jwt>
Idempotency-Key: 9f1c2b7e-2a54-4a0e-8f3d-1c6b0a9d4e21
Content-Type: application/json

{
  "contract_id": "c-1024",
  "amount": "15000.00",
  "currency": "TJS",
  "method": "cash",
  "paid_at": "2026-07-24T10:15:00+05:00"
}
```

**Ҷавоби аввал:**
```http
HTTP/1.1 201 Created
Location: /api/v1/payments/pay-88213
ETag: "1"

{
  "id": "pay-88213",
  "contract_id": "c-1024",
  "amount": "15000.00",
  "currency": "TJS",
  "status": "recorded",
  "created_at": "2026-07-24T10:15:01+05:00"
}
```

**Retry (ҳамон калид, ҳамон body) — network timeout-и client:**
```http
HTTP/1.1 201 Created
Idempotent-Replayed: true
Location: /api/v1/payments/pay-88213

{ "id": "pay-88213", ... }   # айни ҳамон ҷавоб, payment-и нав НЕ сохта шуд
```

**Истифодаи дубора бо body-и фарқ (хато):**
```http
Idempotency-Key: 9f1c2b7e-...   # ҳамон калид
{ "amount": "20000.00", ... }   # вале body дигар

HTTP/1.1 422 Unprocessable Entity
{
  "error": {
    "code": "IDEMPOTENCY_KEY_REUSE",
    "message": "Idempotency-Key бо body-и дигар истифода шудааст.",
    "request_id": "req_01J..."
  }
}
```

## 12. Edge cases ва Failure scenarios

| Ҳолат | Рафтор |
|---|---|
| Redis lock ҳаст, вале DB record нест (Redis restart ба нимаи роҳ) | Пас аз lock TTL озод; клиент retry → DB тоза, иҷрои нав. Effect ду бор намешавад чун UNIQUE дар DB ва транзаксия. |
| Process крош дар байни side-effect commit ва Redis DEL | Record `completed` дар DB монд; retry → replay. Redis lock худ TTL-и худро мунтазир. |
| Process крош **пеш аз** commit | Транзаксия rollback → record нест → retry иҷрои нав (дуруст). |
| `in_progress` record дар DB монд (process мурд) | `locked_at + stale_threshold (2 дақ)` гузашт → recovery: record-ро reclaim кунад, status=failed гузорад, retry иҷозат. |
| Ду retry ҳамзамон (concurrent) | Redis `SET NX` танҳо якеро мегузорад; дигаре `409 IN_PROGRESS`. |
| Калид бе `Content-Type`/body | fingerprint аз body-и холӣ; ба ҳар ҳол кор мекунад. |
| Cross-tenant: ҳамон калид дар ду company | Ҷудо, чун scope `company_id`-ро дар бар мегирад. |

## 13. Security (Амният)

- **Tenant isolation:** ҳар query бо `company_id` scope; калиди tenant-и A ба tenant-и B дастрас нест → [../08-security/threat-model.md](../08-security/threat-model.md).
- **Fingerprint муҳофизат:** калиди дуздидашуда бо body-и дигар → `422`, effect иҷро намешавад.
- **Response snapshot:** `response_body` метавонад маълумоти ҳассос дошта бошад → дар DB бо ҳамон tenant scope, replay танҳо ба ҳамон `user_id`/`company_id` (**Assumption A-IDEMP-2**).
- Калид дар audit log-и side-effect ҳамчун `request_id`-и алоқаманд сабт мешавад → [../GLOSSARY.md](../GLOSSARY.md).
- Хотима: калид **secret нест**, вале fingerprint-ро guessable гузоштан мумкин нест.

## 14. Audit

Ҳар replay бояд дар `audit_log` бо `source=idempotent_replay` қайд шавад (actor, company, request_id, калид, entity) — то фарқияти "иҷрои воқеӣ" ва "replay" дида шавад. Audit schema → [../GLOSSARY.md](../GLOSSARY.md) ва DECISION-и audit → [../DECISIONS.md](../DECISIONS.md).

## 15. Performance

- Fast path: Redis `GET` (< 1ms) пеш аз DB. Танҳо miss → DB.
- Cleanup: Celery Beat job барои `DELETE WHERE expires_at < now()` (batched).
- Index: `UNIQUE (company_id, endpoint_key, idem_key)` ва `(expires_at)` барои cleanup.
- Snapshot-и калон (import summary) → фақат summary захира, на тамоми payload.

## 16. Testing (санҷиш)

- Double-submit-и ҳамон request → як payment, дуюм replay.
- Concurrent retry (2 thread) → яке 201, дигаре 409.
- Same key + different body → 422.
- Crash пеш аз commit → retry иҷрои тоза.
- TTL expiry → калиди ҳамон баъди 24с request-и нав.
- Cross-tenant collision → ҷудо.

## 17. Risks (rationale/trade-off/risk/alternative)

**Қарор: `Idempotency-Key` client-generated + server storage.**
- **Rationale:** саноатии стандартӣ (Stripe-style); safe retry-и mobile/SDK бе дубликати money/booking.
- **Trade-off:** ҳар unsafe POST +1 write ба DB, client бояд калидро дуруст такрор кунад.
- **Risk:** client калидро дар retry иваз кунад → ҳифз кор намекунад (дубликат). Кам кардан: SDK калидро дар оғози операция месозад, на дар ҳар фиристодан.
- **Alternative рад шуд:** server-generated dedup аз body-hash танҳо — false-positive барои request-ҳои воқеан якхела (масалан ду payment-и айнан як маблағ); калиди explicit беҳтар.

## 18. Open questions

- OQ-IDEMP-1: TTL per-tenant тунзимшаванда? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- OQ-IDEMP-2: калидро барои GET-и гарон (report generation) низ қабул кунем?
- OQ-IDEMP-3: max response snapshot size?

## 19. Assumptions

- **A-IDEMP-1:** калид дар доираи `(company_id, endpoint)` ягона, на глобалӣ. → [../ASSUMPTIONS.md](../ASSUMPTIONS.md)
- **A-IDEMP-2:** replay танҳо ба ҳамон `user_id` иҷозат (на танҳо company).
- **A-IDEMP-3:** UUIDv4/ULID ҳамчун формати тавсияшаванда; server формати қатъӣ маҷбур намекунад ба ҷуз дарозӣ ≤ 255.

## 20. Acceptance criteria

- [ ] Ҳамаи POST-ҳои "ҳатмӣ" бе header → `400 IDEMPOTENCY_KEY_REQUIRED`.
- [ ] Retry-и ҳамон request → **як** side-effect, ҷавоби replay бо `Idempotent-Replayed: true`.
- [ ] Ҳамон калид + body-и дигар → `422 IDEMPOTENCY_KEY_REUSE`.
- [ ] Concurrent retry → яке иҷро, дигаре `409 IDEMPOTENCY_IN_PROGRESS`.
- [ ] Record ва side-effect дар ҳамон транзаксия commit/rollback.
- [ ] Cross-tenant калидҳо ҷудо.
- [ ] TTL expiry дуруст кор мекунад, cleanup job фаъол.

---
Марбут: [./concurrency.md](./concurrency.md) · [./errors.md](./errors.md) · [./endpoint-catalog.md](./endpoint-catalog.md) · [../DECISIONS.md](../DECISIONS.md)
