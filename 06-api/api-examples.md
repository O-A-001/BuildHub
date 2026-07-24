# API Examples — request/response cookbook

> **Status:** Draft v1 · **Layer:** API (06) · **MVP:** Phase 1 (Core)
> Мисолҳои амалии request/response барои jarayon-ҳои асосии MVP. **Ин файл illustrative аст** — source
> of truth барои endpoint/schema → [endpoint-catalog](./endpoint-catalog.md), барои error →
> [errors](./errors.md), барои event → [event-architecture](../04-architecture/event-architecture.md).
> Ин ҷо танҳо намуна; тафсили майдонҳо дар catalog.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс: (пример, идемпотентность,
> подпись).

**Марбут:** [endpoint-catalog](./endpoint-catalog.md) · [errors](./errors.md) ·
[websocket-events](./websocket-events.md) · [webhooks](./webhooks.md) ·
[authentication](./authentication.md) · [file-security](../08-security/file-security.md) ·
[permissions-matrix](../02-product/permissions-matrix.md) · [business-rules](../02-product/business-rules.md) ·
[invariants](../05-data/invariants.md) · [status-transitions](../05-data/status-transitions.md) ·
[GLOSSARY](../GLOSSARY.md) · [DECISIONS](../DECISIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Мақсад)

Ба developer (frontend/mobile/integration) намунаи мушаххаси конвенсияҳои API-ро нишон медиҳад:
base URL, auth header, error envelope, pagination, idempotency, optimistic locking, presigned upload.
Мисолҳо аз jarayon-и воқеии MVP: login/OTP → chessboard → booking → discount approval → payment → upload.

## 2. Conventions (Конвенсияҳои умумӣ)

- **Base URL:** `https://api.buildhub.tj/api/v1/` (versioned, DECISIONS).
- **Auth:** `Authorization: Bearer <access_jwt>` дар ҳама endpoint-и хусусӣ.
- **Content type:** `application/json; charset=utf-8` (ба ғайр аз file bytes-и presigned S3).
- **Tenant:** `company_id` аз JWT claim гирифта мешавад — client онро дар body **намефиристад**;
  server tenant scope-ро аз token татбиқ мекунад (TenantScopedManager). Cross-tenant = рад (`403`).
- **Timestamps:** UTC ISO-8601 (`2026-07-25T08:12:44Z`).
- **Money:** Decimal string + `currency` (`"amount": "450000.00", "currency": "TJS"`) — **ҳеҷ float**.
- **IDs:** prefixed opaque string (`unt_…`, `bkg_…`, `pay_…`).
- **Localization:** `Accept-Language: tg` / `ru` → error `message` ва i18n render.

### 2.1 Стандартҳои envelope

**Success (list) — pagination:**
```jsonc
{
  "data": [ /* items */ ],
  "pagination": { "page": 1, "page_size": 50, "total": 320, "total_pages": 7,
                  "next": "/api/v1/units?project_id=prj_1&page=2" }
}
```

**Error envelope (unified, source → [errors.md](./errors.md)):**
```jsonc
{
  "error": {
    "code": "VALIDATION_ERROR",           // machine-readable, stable
    "message": "Санаи вуруд нодуруст аст", // human, localized
    "request_id": "req_01H...",           // ба audit/log мувофиқ
    "details": [ { "field": "expires_at", "code": "invalid", "message": "..." } ]
  }
}
```

### 2.2 Status codes (умумӣ)

| Code | Маврид |
|---|---|
| `200 OK` | GET/муваффақи амал |
| `201 Created` | resource сохта шуд |
| `202 Accepted` | async job қабул шуд (import, report) |
| `204 No Content` | муваффақ, бе body (delete) |
| `400 Bad Request` | payload/validation нодуруст (`VALIDATION_ERROR`) |
| `401 Unauthorized` | token нест/нодуруст/exp |
| `403 Forbidden` | permission/scope/tenant рад |
| `404 Not Found` | нест ё tenant-и дигар (ба `404` niqob, не `403`, барои leak-guard) |
| `409 Conflict` | optimistic lock/state conflict (`CONFLICT`, `STALE_OBJECT`) |
| `410 Gone` | resource/присланная link expired |
| `422 Unprocessable` | domain rule вайрон (мас. discount аз ҳад) |
| `423 Locked` | ресурс дар booking lock (`SELECT FOR UPDATE`) |
| `429 Too Many Requests` | rate limit (OTP, login) |
| `500/503` | server/unavailable |

---

## 3. Auth — Staff login (email/username + password)

### 3.1 Request

```http
POST /api/v1/auth/login HTTP/1.1
Content-Type: application/json

{ "identifier": "aziz@stroyinvest.tj", "password": "••••••••", "device_name": "Chrome-Win" }
```

### 3.2 Response — `200 OK` (бе TOTP)

```jsonc
{
  "data": {
    "access": "eyJhbGciOi...",            // JWT access (кӯтоҳмуддат, ~15m)
    "refresh": "eyJhbGciOi...",           // JWT refresh (rotation, ~30d)
    "token_type": "Bearer",
    "expires_in": 900,
    "user": {
      "id": "usr_01H...", "display_name": "Азиз Каримов",
      "company_id": "co_123", "roles": ["sales_manager"],
      "totp_enabled": false, "language": "tg"
    }
  }
}
```

### 3.3 Response — `200 OK` (TOTP лозим, step-up)

```jsonc
{ "data": { "mfa_required": true, "mfa_token": "mfa_01H...", "methods": ["totp"] } }
```
Баъд client `POST /api/v1/auth/mfa/verify` бо `{ "mfa_token": "...", "code": "123456" }` → ҳамон
token pair (§3.2).

### 3.4 Errors

| Ҳолат | Code | `error.code` |
|---|---|---|
| Пароли нодуруст | `401` | `INVALID_CREDENTIALS` (generic, не «email нест» — enum-guard) |
| Аз ҳад login | `429` | `RATE_LIMITED` (+ `Retry-After`) |
| Корбар deactivated | `403` | `ACCOUNT_DISABLED` |

> **Rationale (security):** `INVALID_CREDENTIALS` барои ҳам email-и нодуруст ва ҳам пароли нодуруст як
> хел — user enumeration guard. Тафсил → [authentication](./authentication.md).

### 3.5 Refresh (rotation)

```http
POST /api/v1/auth/refresh
{ "refresh": "eyJ..." }
```
```jsonc
// 200 — refresh кӯҳна invalidate, нав дода мешавад (rotation)
{ "data": { "access": "eyJ...", "refresh": "eyJ...(new)", "expires_in": 900 } }
```
Refresh-и такроран истифодашуда (reuse) → `401 TOKEN_REUSE_DETECTED` + ҳамаи session-и он оила бекор
(theft detection).

---

## 4. Auth — Customer OTP (phone + OTP)

### 4.1 Дархости OTP

```http
POST /api/v1/auth/otp/request
{ "phone": "+992900112233" }
```
```jsonc
// 202 — OTP фиристода шуд (SMS). Response маълумоти корбарро ошкор намекунад (enum-guard).
{ "data": { "otp_token": "otp_01H...", "expires_in": 120, "resend_after": 60, "channel": "sms" } }
```

### 4.2 Тасдиқи OTP

```http
POST /api/v1/auth/otp/verify
{ "otp_token": "otp_01H...", "code": "482913" }
```
```jsonc
// 200
{ "data": {
    "access": "eyJ...", "refresh": "eyJ...", "token_type": "Bearer", "expires_in": 900,
    "customer": { "id": "cus_01H...", "phone": "+992900112233",
                  "company_id": "co_123", "portal_role": "customer", "language": "tg" } } }
```

### 4.3 Errors

| Ҳолат | Code | `error.code` |
|---|---|---|
| Коди нодуруст | `400` | `OTP_INVALID` |
| Код expired | `410` | `OTP_EXPIRED` |
| Аз ҳад кӯшиш | `429` | `OTP_TOO_MANY_ATTEMPTS` (+ lock) |
| Аз ҳад resend | `429` | `OTP_RESEND_THROTTLED` |

> **Rationale:** OTP 6-рақама, TTL кӯтоҳ (~120s), max 5 кӯшиш, resend throttle — brute-force guard.
> Customer = харидор бо portal ([GLOSSARY](../GLOSSARY.md): Customer ≠ Client ≠ Lead).

---

## 5. List chessboard (шахматка / chessboard)

Chessboard = grid-и Unit бо status/нарх per Project→Building→Block→Entrance→Floor→Unit.

### 5.1 Request

```http
GET /api/v1/units?project_id=prj_01H&building_id=bld_01H&status=AVAILABLE,BOOKED&page=1&page_size=100
Authorization: Bearer <access>
```

Query params (аз [endpoint-catalog](./endpoint-catalog.md)): `project_id` (ҳатмӣ), `building_id`,
`block_id`, `entrance_id`, `floor`, `status` (CSV enum), `rooms`, `price_min/max`, `page`, `page_size`.

### 5.2 Response — `200 OK`

```jsonc
{
  "data": [
    {
      "id": "unt_01H...", "label": "A-3-45",
      "project_id": "prj_01H...", "building_id": "bld_01H...",
      "block_id": "blk_01H...", "entrance_id": "ent_01H...", "floor": 3,
      "rooms": 2, "area_m2": "64.50",
      "status": "AVAILABLE",                     // enum → status-transitions.md
      "price": { "amount": "450000.00", "currency": "TJS" },
      "price_per_m2": { "amount": "6976.74", "currency": "TJS" },
      "row_version": 7,                          // optimistic lock — booking-ро бо ин фиристед
      "updated_at": "2026-07-24T18:00:00Z"
    }
    /* … */
  ],
  "pagination": { "page": 1, "page_size": 100, "total": 240, "total_pages": 3,
                  "next": "/api/v1/units?project_id=prj_01H&page=2" }
}
```

> **Realtime:** тағйири status-и live тавассути WS `chessboard.unit.updated`
> ([websocket-events §6.1](./websocket-events.md)) — client grid-ро бо `row_version` навсозӣ мекунад,
> refetch намекунад.

---

## 6. Create booking (idempotent + optimistic lock)

Booking = банди муваққатии Unit ([GLOSSARY](../GLOSSARY.md): Booking ≠ Contract ≠ Sale). Ин **unsafe
repeatable op** аст → `Idempotency-Key` ҳатмӣ; конфликти concurrency бо `row_version` +
`SELECT FOR UPDATE` (DECISIONS, [invariants](../05-data/invariants.md)).

### 6.1 Request

```http
POST /api/v1/bookings HTTP/1.1
Authorization: Bearer <access>
Idempotency-Key: 8f2a1c9e-1b7d-4e6a-9c0b-2f5d7a0e1234        // client-generated UUID
Content-Type: application/json

{
  "unit_id": "unt_01H...",
  "client_id": "cli_01H...",
  "expected_row_version": 7,             // аз chessboard (§5.2) — optimistic lock
  "expires_in_hours": 48,
  "note": "Муштарӣ 2 рӯз фикр мекунад"
}
```

### 6.2 Response — `201 Created`

```jsonc
{
  "data": {
    "id": "bkg_01H...",
    "unit_id": "unt_01H...", "unit_label": "A-3-45",
    "client_id": "cli_01H...",
    "status": "ACTIVE",                    // ё PENDING_APPROVAL агар discount → §8
    "assigned_to": "usr_01H...",
    "price_snapshot": { "amount": "450000.00", "currency": "TJS" },
    "expires_at": "2026-07-26T08:15:00Z",
    "row_version": 1,
    "created_at": "2026-07-24T08:15:00Z"
  }
}
```

- Ин амал event `booking.activated` + `unit.status_changed` (`AVAILABLE→BOOKED`) эмит мекунад →
  WS push ([websocket-events](./websocket-events.md)), notification-matrix routing.

### 6.3 Idempotent replay

Ҳамон `Idempotency-Key` дубора → server **ҳамон** `201` бо ҳамон `booking_id` бармегардонад (амал
такрор намешавад). Ҳамон key бо **body-и фарқкунанда** → `409 IDEMPOTENCY_KEY_MISMATCH`.

### 6.4 Conflict scenarios

| Ҳолат | Code | `error.code` | Client амал |
|---|---|---|---|
| Unit дар ин фосила аллакай band шуд (race) | `409` | `UNIT_NOT_AVAILABLE` | chessboard refetch, status нав нишон |
| `expected_row_version` кӯҳна | `409` | `STALE_OBJECT` | refetch Unit, дубора кӯшиш |
| Unit дар мобайни booking-и дигар lock | `423` | `RESOURCE_LOCKED` | retry кӯтоҳ баъд |
| Discount аз ҳадди ваколат | `422`/`201` | (→ approval, §8) | ба approval mepайвандад |

```jsonc
// 409 CONFLICT намуна
{ "error": { "code": "UNIT_NOT_AVAILABLE", "message": "Ин объект аллакай банд шудааст",
             "request_id": "req_01H...",
             "details": [ { "field": "unit_id", "code": "not_available",
                            "current_status": "BOOKED" } ] } }
```

> **Rationale:** `SELECT FOR UPDATE` рӯи Unit ду booking-и ҳамзамонро serialize мекунад; фақат яке
> `ACTIVE`, дигаре `409`. `Idempotency-Key` retry-и шабакавиро аз double-booking ҷудо мекунад.
> Тафсил → [invariants](../05-data/invariants.md), [business-rules](../02-product/business-rules.md).

---

## 7. Record payment (Decimal, immutable ledger)

Пардохт = ledger-like immutable entry; тасҳеҳ = reversal (сторно), не edit/delete (DECISIONS, Money).

### 7.1 Request

```http
POST /api/v1/payments HTTP/1.1
Authorization: Bearer <access>
Idempotency-Key: c1d2e3f4-...             // такрор аз double-post муҳофизат

{
  "contract_id": "ctr_01H...",
  "schedule_item_id": "sch_01H...",       // installment-и графики пардохт (nullable = pre-pay)
  "amount": "15000.00",
  "currency": "TJS",
  "method": "bank_transfer",              // cash|bank_transfer|card
  "paid_at": "2026-07-24T09:00:00Z",
  "reference": "MDO-99182",               // рақами квитанция/банк
  "note": "Қисми аввали пешпардохт"
}
```

### 7.2 Response — `201 Created`

```jsonc
{
  "data": {
    "id": "pay_01H...",
    "contract_id": "ctr_01H...", "schedule_item_id": "sch_01H...",
    "amount": "15000.00", "currency": "TJS",
    "method": "bank_transfer",
    "direction": "in",                    // ledger direction (in|reversal)
    "status": "posted",                   // posted|reversed
    "receipt_id": "rcp_01H...",           // квитанция авто (receipt.issued event)
    "posted_by": "usr_01H...",
    "paid_at": "2026-07-24T09:00:00Z",
    "created_at": "2026-07-24T09:01:00Z",
    "contract_balance_after": { "amount": "435000.00", "currency": "TJS" }
  }
}
```

- Event `payment.received` + `receipt.issued` → WS `notification.new`, webhook (оянда).

### 7.3 Correction = reversal (сторно), НЕ edit

```http
POST /api/v1/payments/pay_01H.../reverse
{ "reason": "Хатои маблағ — такрори двойной", "reversal_reference": "COR-1201" }
```
```jsonc
// 201 — сатри нави reversal сохта мешавад; аслӣ status=reversed мешавад, вале сатрҳо immutable
{ "data": { "id": "pay_02H...", "reverses_payment_id": "pay_01H...",
            "amount": "-15000.00", "currency": "TJS", "direction": "reversal",
            "status": "posted" } }
```

### 7.4 Errors

| Ҳолат | Code | `error.code` |
|---|---|---|
| Валюта ба contract мувофиқ нест | `422` | `CURRENCY_MISMATCH` |
| Маблағ аз бақияи installment зиёд | `422` | `AMOUNT_EXCEEDS_DUE` |
| Пардохт аллакай reversed | `409` | `ALREADY_REVERSED` |
| Contract фаъол нест | `422` | `CONTRACT_NOT_ACTIVE` |

> **Rationale:** immutable ledger + reversal → audit trail-и молиявии дуруст, ҳеҷ гоҳ overwrite. Float
> манъ (rounding error). `Idempotency-Key` double-post-и пардохтро (хатари молиявӣ) пешгирӣ мекунад.

---

## 8. Approve discount (approval workflow)

Discount аз ҳадди ваколати менеҷер берун → `discount.approval_requested` → approver қарор медиҳад.

### 8.1 Дархости booking бо discount (аз ҳад)

```http
POST /api/v1/bookings
Idempotency-Key: ...
{ "unit_id": "unt_01H...", "client_id": "cli_01H...", "expected_row_version": 7,
  "discount": { "type": "percent", "value": "12.0" } }     // > ҳадди ваколат (мас. 5%)
```
```jsonc
// 201 — booking сохта, вале боздошта (pending)
{ "data": { "id": "bkg_01H...", "status": "PENDING_APPROVAL",
            "approval_request_id": "apr_01H...",
            "discount": { "type": "percent", "value": "12.0",
                          "requires_approval": true, "limit": "5.0" } } }
```

### 8.2 Approver қарорро мебинад ва тасдиқ мекунад

```http
POST /api/v1/approvals/apr_01H.../decide
Authorization: Bearer <approver_access>
Idempotency-Key: ...
{ "decision": "approve", "reason": "Муштарии калон, стратегӣ", "expected_row_version": 1 }
```

```jsonc
// 200
{
  "data": {
    "id": "apr_01H...", "type": "discount",
    "status": "approved",                  // approved|rejected
    "decided_by": "usr_head_01H...",
    "decided_at": "2026-07-24T10:00:00Z",
    "target": { "type": "booking", "id": "bkg_01H..." },
    "result": { "booking_status": "ACTIVE" }   // approve → booking ACTIVE мешавад
  }
}
```

- Event `discount.approved` → `booking.activated` (агар approve) → WS `discount.decided` ба requester.
- Reject → `booking` рад/боздошта; requester notify (`discount.decided` бо `rejected`).

### 8.3 Errors

| Ҳолат | Code | `error.code` |
|---|---|---|
| Approver permission надорад/scope | `403` | `FORBIDDEN` |
| Аллакай decided (race) | `409` | `ALREADY_DECIDED` |
| `expected_row_version` кӯҳна | `409` | `STALE_OBJECT` |
| Discount аз ҳадди approver ҳам зиёд | `422` | `EXCEEDS_APPROVER_LIMIT` (escalate) |

> **Rationale:** approval = idempotent (double-approve guard бо `Idempotency-Key`+`ALREADY_DECIDED`),
> row_version-и approval барои concurrent double-decide. Ҳадди ваколат/escalation →
> [business-rules](../02-product/business-rules.md), [permissions-matrix](../02-product/permissions-matrix.md).

---

## 9. Upload document (presigned S3/MinIO)

Файл ба S3/MinIO мустақим (client → bucket) бо presigned URL; metadata дар PG; **authorization ПЕШ аз
signing** (DECISIONS, [file-security](../08-security/file-security.md)). Private bucket.

### 9.1 Қадами 1 — presign гирифтан (authz + intent)

```http
POST /api/v1/documents/presign
Authorization: Bearer <access>

{
  "entity": { "type": "contract", "id": "ctr_01H..." },   // authz ба ин entity санҷида мешавад
  "file_name": "shartnoma.pdf",
  "content_type": "application/pdf",
  "size_bytes": 824512,
  "kind": "contract_scan"
}
```

```jsonc
// 201 — presigned PUT (кӯтоҳмуддат). Server авал permission (documents.upload + scope) месанҷад.
{
  "data": {
    "document_id": "doc_01H...",           // pending — ҳанӯз тасдиқ нашуда
    "upload": {
      "method": "PUT",
      "url": "https://minio.buildhub.tj/private/co_123/doc_01H...?X-Amz-Signature=...",
      "headers": { "Content-Type": "application/pdf" },
      "expires_in": 300
    },
    "max_size_bytes": 26214400
  }
}
```

### 9.2 Қадами 2 — client файлро мустақим ба bucket PUT мекунад

```http
PUT https://minio.buildhub.tj/private/co_123/doc_01H...?X-Amz-Signature=...
Content-Type: application/pdf
<binary bytes>
```
```
200 OK   (аз S3/MinIO, не аз BuildHub API)
```

### 9.3 Қадами 3 — тасдиқи finalize (metadata commit)

```http
POST /api/v1/documents/doc_01H.../complete
Authorization: Bearer <access>
{ "checksum_sha256": "9f86d0818...", "size_bytes": 824512 }
```
```jsonc
// 200 — server object-ро дар bucket тасдиқ (HEAD), size/checksum санҷад, status=ready
{
  "data": {
    "id": "doc_01H...", "entity": { "type": "contract", "id": "ctr_01H..." },
    "file_name": "shartnoma.pdf", "content_type": "application/pdf",
    "size_bytes": 824512, "kind": "contract_scan",
    "status": "ready",
    "uploaded_by": "usr_01H...", "created_at": "2026-07-24T11:00:00Z"
  }
}
```

### 9.4 Download (signed GET, authz дубора)

```http
GET /api/v1/documents/doc_01H.../download-url
Authorization: Bearer <access>
```
```jsonc
// 200 — authorization ПЕШ аз signing; signed GET кӯтоҳмуддат
{ "data": { "url": "https://minio.buildhub.tj/private/...?X-Amz-Signature=...",
            "expires_in": 120, "content_disposition": "attachment; filename=\"shartnoma.pdf\"" } }
```

### 9.5 Errors

| Ҳолат | Code | `error.code` |
|---|---|---|
| Permission/scope ба entity нест | `403` | `FORBIDDEN` (presign рад) |
| Content-type манъ (мас. `.exe`) | `422` | `FILE_TYPE_NOT_ALLOWED` |
| Size аз ҳад | `422` | `FILE_TOO_LARGE` |
| Complete: object дар bucket нест | `409` | `UPLOAD_NOT_FOUND` |
| Checksum/size номувофиқ | `422` | `UPLOAD_INTEGRITY_MISMATCH` |
| Presign link expired | `410` | `URL_EXPIRED` |

> **Rationale:** presigned direct-to-bucket → сервери API bytes-и калонро проксӣ намекунад (scalability).
> Authz **пеш аз** signing → URL-и имзошуда танҳо ба корбари ваколатдор дода мешавад. Private bucket +
> кӯтоҳ TTL + checksum → integrity ва leak guard. Тафсил → [file-security](../08-security/file-security.md),
> [file-storage](../04-architecture/file-storage.md).

---

## 10. Validation & edge cases (умумӣ)

- **Missing `Idempotency-Key`** дар booking/payment/approval → `400 IDEMPOTENCY_KEY_REQUIRED`.
- **Cross-tenant id** (id-и company-и дигар дар body) → `404` (не `403`, барои existence-leak guard).
- **Expired access token** → `401 TOKEN_EXPIRED` → client refresh (§3.5) → retry.
- **Pagination out of range** (`page` аз `total_pages` зиёд) → `200` бо `data: []`.
- **`Accept-Language`** номаълум → default `tg` (TJ), баъд `ru` fallback ([localization](../02-product/localization.md)).

## 11. Testing (Санҷиш)

- Contract test: ҳар мисоли ин файл = fixture; response schema snapshot.
- Idempotency test: дубл key → як resource; key+body-и дигар → `409`.
- Concurrency test: ду booking-и ҳамзамон рӯи як Unit → яке `201`, дигаре `409`.
- Tenant isolation: id-и company B → `404`.
- Money test: float дар response нест; ҳама `amount` = string.

## 12. Open Questions

- **OQ-EX-1:** `Idempotency-Key` TTL/retention (муддати ёдоварии server)? → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).
- **OQ-EX-2:** Cursor-based pagination барои chessboard-и калон (vs page)? performance.
- **OQ-EX-3:** Presign single-step (авто-complete бо S3 event) ё 3-step (ҳозира)? trade-off.
- **OQ-EX-4:** Bulk booking/price endpoint envelope (batch idempotency)?

## 13. Acceptance criteria

- [ ] Ҳар jarayon (login/OTP, chessboard, booking, discount, payment, upload) намунаи request+response
      ва status code дорад.
- [ ] Booking/payment/approval `Idempotency-Key` + optimistic lock (`row_version`) нишон медиҳанд.
- [ ] Money = Decimal string + currency дар ҳама мисол; ҳеҷ float.
- [ ] Error envelope мувофиқ бо [errors.md](./errors.md); cross-tenant → `404`.
- [ ] Presigned upload = 3 қадам бо authz-пеш-аз-signing ва checksum.
- [ ] Ҳама endpoint ба [endpoint-catalog](./endpoint-catalog.md) линк, схема такрор намешавад.
