# Error Handling — унифицированный error envelope, кодҳо ва HTTP mapping

> **Status:** Draft v1 · **Layer:** API (cross-cutting) · **MVP:** Phase 1 (Core)
> **Ин ҳуҷҷат = SOURCE OF TRUTH барои error format-и API.** Ҳар response-и хатоӣ дар тамоми `/api/v1/` бояд ба envelope-и ин ҷо мувофиқ бошад. Кодҳои нав танҳо тавассути илова ба § 6 (Error code registry).
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок: (ошибка), (проверка), (сторно).

**Марбут:** [pagination-filtering](pagination-filtering.md) · [endpoint-catalog](endpoint-catalog.md) · [websocket-events](websocket-events.md) · [event-architecture](../04-architecture/event-architecture.md) · [invariants](../05-data/invariants.md) · [status-transitions](../05-data/status-transitions.md) · [permissions-matrix](../02-product/permissions-matrix.md) · [business-rules](../02-product/business-rules.md) · [localization](../02-product/localization.md) · [threat-model](../08-security/threat-model.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Ҳар клиент (web-dashboard, customer-portal, super-admin, public-website, ояндаи mobile) бояд хатогиро **бо як формати пешбинишаванда** қабул ва коркард кунад. Ин ҳуҷҷат муайян мекунад:

1. **Envelope-и ягона** — сохтори `{ "error": { code, message, details, request_id } }`.
2. **Registry-и кодҳо** — рӯйхати machine-readable `code`-ҳо ва маънои онҳо.
3. **HTTP status mapping** — кадом код бо кадом status.
4. **Field-level validation** — формати `details` барои хатогиҳои форма.
5. **Localization** — забони `message` ва масъулияти клиент vs сервер.
6. **DRF exception handler** — механизми techникии эҷоди envelope.

**Мақсади асосӣ:** клиент ба `code` (не ба матни `message`) шарт мебандад; матн танҳо барои log/fallback аст, тарҷума аз рӯи `code` дар frontend.

---

## 2. Scope (Доира)

**In scope (MVP):**
- REST API `/api/v1/` — ҳамаи response-ҳои `4xx` ва `5xx`.
- Error envelope, code registry, HTTP mapping, validation `details`, localization contract.
- Idempotency, optimistic-locking (row_version), authorization ва tenant-isolation хатогиҳо.
- Custom DRF `exception_handler` + мисолҳои JSON.

**Out of scope (ин ҳуҷҷат):**
- WebSocket error frame → [websocket-events](websocket-events.md) (ҳамин envelope-ро истифода мебарад, вале transport дигар).
- Матни аслии тарҷумаҳо (каталоги i18n) → [localization](../02-product/localization.md) + `packages/i18n`.
- Rules-и бизнесӣ ки хаторо ба вуҷуд меоранд → [business-rules](../02-product/business-rules.md), [invariants](../05-data/invariants.md).
- Pagination/filter validation-и мушаххас → [pagination-filtering](pagination-filtering.md) (ин ҷо танҳо код `validation_error`).

---

## 3. Actors (Иштирокчиён)

| Actor | Нақш дар error flow |
|---|---|
| **API client** (web/portal/super-admin) | `code`-ро мехонад, тавассути `packages/i18n` тарҷума мекунад, `details`-ро ба форма map мекунад |
| **DRF view / serializer** | `raise`-и exception (`ValidationError`, `PermissionDenied`, custom `AppError`) |
| **Custom `exception_handler`** | exception → envelope-и ягона, `request_id`, logging |
| **Middleware (tenant/auth)** | пеш аз view хато мепартояд (`401`, `403`, `tenant_mismatch`) |
| **Log/observability** | `request_id`-ро бо log-и сервер пайваст мекунад (correlation) |

---

## 4. Definitions (Таърифҳо)

- **`code`** — machine-readable slug, `snake_case`, устувор (stable); клиент ба ин шарт мебандад. Ҳеҷ гоҳ тарҷума/тағйир намешавад.
- **`message`** — human-readable, барои developer/log ва fallback; забонаш → § 8.
- **`details`** — контексти иловагӣ (масалан рӯйхати хатогиҳои field); сохтораш аз рӯи навъи хато.
- **`request_id`** — UUID-и ҳар request (аз `X-Request-ID` header ё сервер меэҷод); барои correlation бо [audit_log](../05-data/invariants.md) ва log.
- **Envelope** — сохтори берунии response ки *ҳамеша* танҳо як калиди сатҳи боло `error` дорад (дар response-и хато).

> **Assumption A-ERR-01:** `request_id` = `X-Request-ID`-и вуруд агар мавҷуд ва валид (UUIDv4) бошад, вагарна сервер UUID нав меэҷод. Ин ID дар response-и header (`X-Request-ID`) низ баргардонида мешавад. → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)

---

## 5. Error envelope (Сохтори ягона)

Ҳар response-и хатоӣ **дақиқан** ин сохторро дорад — ҳеҷ калиди дигари сатҳи боло нест:

```jsonc
{
  "error": {
    "code": "validation_error",        // string, snake_case, аз registry (§6)
    "message": "Маълумоти воридшуда нодуруст аст.", // human-readable, fallback
    "details": { /* ... */ },           // object|array|null — контекст (§7)
    "request_id": "b3f1c2a4-...-9d0e"   // UUID, correlation
  }
}
```

**Қоидаҳои қатъӣ (invariants):**
1. `error.code` ва `error.request_id` **ҳамеша** мавҷуданд (non-null).
2. `error.message` string, ҳеҷ гоҳ null; агар тарҷума набошад — матни English fallback.
3. `error.details` метавонад `null` бошад (агар контексти иловагӣ нест).
4. Response-и муваффақ (`2xx`) калиди `error` **надорад** — data мустақим ё дар envelope-и pagination (ниг. [pagination-filtering](pagination-filtering.md)).
5. Ҳатто `500` ҳам ҳамин envelope-ро дорад (бо `code: "internal_error"`, `details: null`).

### 5.1 Content-Type ва headers
- `Content-Type: application/json; charset=utf-8`.
- `X-Request-ID: <request_id>` — дар ҳар response (муваффақ ё хато).
- `429` → `Retry-After` (сония). `409 conflict` (optimistic lock) → `details.current_row_version`.

---

## 6. Error code registry (Феҳристи кодҳо)

> Ин ҷадвал = source of truth. Клиент танҳо ба `code` шарт мебандад. Илова кардани код нав = PR + навсозии frontend i18n keys.

### 6.1 Generic / transport
| `code` | HTTP | Маъно | `details` |
|---|---|---|---|
| `validation_error` | 400 | Input нодуруст (field-level) | array of field errors (§7.1) |
| `parse_error` | 400 | JSON/multipart вайрон | `null` |
| `authentication_required` | 401 | Токен нест/нодуруст/муддаташ гузашт | `{ "reason": "token_expired" \| "token_invalid" \| "missing" }` |
| `permission_denied` | 403 | RBAC/scope иҷозат намедиҳад | `{ "required_permission": "units.update", "scope": "project" }` |
| `not_found` | 404 | Ресурс нест ё берун аз tenant/scope | `null` (муҳим: § 14) |
| `method_not_allowed` | 405 | HTTP method нодуруст | `{ "allowed": ["GET","POST"] }` |
| `not_acceptable` | 406 | `Accept` header дастнорас | `null` |
| `conflict` | 409 | Optimistic lock / дубликат/ҳолати номувофиқ | § 7.2 |
| `unsupported_media_type` | 415 | `Content-Type` нодуруст | `{ "supported": ["application/json"] }` |
| `rate_limited` | 429 | Throttle | `{ "retry_after": 30 }` |
| `internal_error` | 500 | Хатои ногаҳонии сервер | `null` |
| `service_unavailable` | 503 | Maintenance/DB down/degraded | `{ "retry_after": 60 }` |

### 6.2 Auth / tenant / idempotency
| `code` | HTTP | Маъно |
|---|---|---|
| `invalid_credentials` | 401 | email/username+password нодуруст (staff) |
| `otp_invalid` | 401 | OTP-и customer нодуруст |
| `otp_expired` | 401 | OTP муддаташ гузашт |
| `otp_rate_limited` | 429 | Аз ҳад зиёд дархости OTP |
| `token_refresh_reuse` | 401 | Refresh-token-и такроран истифодашуда (rotation guard) → сесияро мекушад |
| `mfa_required` | 401 | TOTP лозим, вале дода нашуд → `details.mfa: "totp"` |
| `tenant_mismatch` | 403 | Ресурс ба tenant-и дигар тааллуқ дорад (ниг. § 14) |
| `idempotency_key_missing` | 400 | Unsafe op-и repeatable бе `Idempotency-Key` |
| `idempotency_key_conflict` | 409 | Ҳамон key бо payload-и фарқкунанда |
| `idempotency_in_progress` | 409 | Ҳамон key ҳоло дар коркард (concurrent) |

### 6.3 Domain / business rule
> Пурраи rule-ҳо → [business-rules](../02-product/business-rules.md); transitions → [status-transitions](../05-data/status-transitions.md).

| `code` | HTTP | Маъно | Домен |
|---|---|---|---|
| `business_rule_violation` | 422 | Rule-и умумӣ вайрон (generic, `details.rule`) | all |
| `invalid_state_transition` | 409 | Гузариши ҳолати манъшуда (масалан Booking `expired`→`confirmed`) | bookings/contracts |
| `unit_not_available` | 409 | Unit аллакай booked/sold (ниг. chessboard) | properties/bookings |
| `booking_expired` | 409 | Booking муддаташ гузашт | bookings |
| `discount_exceeds_limit` | 422 | Тахфиф аз ҳадди роль зиёд → approval лозим | pricing/bookings |
| `discount_approval_required` | 409 | Амал approval-и pending дорад | bookings |
| `payment_schedule_mismatch` | 422 | Ҷамъи график ≠ маблағи шартнома | payments |
| `payment_exceeds_balance` | 422 | Пардохт аз баланси боқимонда зиёд | payments |
| `currency_mismatch` | 422 | Валютаҳо мувофиқ нестанд (TJS/USD) | payments |
| `immutable_record` | 409 | Кӯшиши тағйири ledger/receipt-и immutable → сторно лозим | payments |
| `import_validation_failed` | 422 | Excel import: сатрҳо нодуруст | imports |
| `file_too_large` | 413 | Файл аз ҳад калон | files |
| `file_type_not_allowed` | 415 | MIME/extension манъ | files |

**Мисоли `business_rule_violation` бо `details.rule`:**
```json
{
  "error": {
    "code": "business_rule_violation",
    "message": "Тахфиф аз ҳадди иҷозатдодашуда зиёд аст.",
    "details": { "rule": "discount.max_without_approval", "limit": "5.00", "requested": "12.00", "unit": "percent" },
    "request_id": "b3f1c2a4-1e2d-4a5b-9c8d-7e6f5a4b3c2d"
  }
}
```

---

## 7. `details` structures (Сохтори контекст)

### 7.1 Field-level validation (`validation_error`)
`details` = **массив** (не object) — тартиб нигоҳ дошта, nested field дастгирӣ:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Маълумоти воридшуда нодуруст аст.",
    "details": [
      { "field": "email", "code": "invalid", "message": "Формати email нодуруст." },
      { "field": "price", "code": "min_value", "message": "Нарх бояд аз 0 калон бошад.", "params": { "min": "0" } },
      { "field": "payment_schedule[2].amount", "code": "required", "message": "Ин майдон ҳатмист." },
      { "field": "non_field_errors", "code": "invalid", "message": "Санаи анҷом бояд аз санаи оғоз дертар бошад." }
    ],
    "request_id": "b3f1c2a4-1e2d-4a5b-9c8d-7e6f5a4b3c2d"
  }
}
```

**Қоидаҳо:**
- `field` — роҳи field: `dotted` барои nested object, `name[index].sub` барои массив.
- `field: "non_field_errors"` — хатои сатҳи объект (form-wide), на ба як field.
- `code` дар дохили field — machine-readable per-field (`required`, `invalid`, `min_value`, `max_length`, `unique`, `blank`, `null`) — клиент метавонад мушаххас тарҷума кунад.
- `params` — ихтиёрӣ, барои message-и параметрдор дар frontend (масалан `{min}`, `{max_length}`).

> **Тарҳ (Decision):** `details` = массив, на map `{field: [msgs]}`. **Rationale:** тартиб ва nested/array field-ро якхела ифода мекунад, дубликати field иҷозат. **Trade-off:** клиент бояд аз рӯи `field` group кунад (сода). **Risk:** сохтори DRF-и default `{field: [..]}` аст → handler бояд ҳатман transform кунад (§9). **Alternative:** map (сода барои клиент, вале array field-ро бад ифода мекунад) — рад шуд.

### 7.2 Conflict / optimistic lock (`conflict`)
```json
{
  "error": {
    "code": "conflict",
    "message": "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "details": {
      "reason": "row_version_mismatch",
      "expected_row_version": 7,
      "current_row_version": 9,
      "entity_type": "unit",
      "entity_id": "a1b2c3d4-..."
    },
    "request_id": "..."
  }
}
```
`reason` ∈ `row_version_mismatch` | `duplicate` | `state_conflict`. Барои optimistic locking ниг. [DECISIONS](../DECISIONS.md) (row_version) ва [invariants](../05-data/invariants.md).

---

## 8. Localization (Локализатсия)

**Принсипи асосӣ:** клиент ба `code` тарҷумаро худаш мезанад; сервер `message`-ро танҳо ҳамчун fallback медиҳад.

| Ҷанба | Тарҳ |
|---|---|
| Забони `message` | Аз `Accept-Language` (`tg`, `ru`; default `tg`). Агар тарҷума набошад → English fallback. |
| Манбаи тарҷумаи UI | `packages/i18n` — key = `error.<code>` ва `error.field.<code>`. Матни ниҳоӣ дар frontend. |
| `params` | Барои interpolation дар frontend (масалан `error.field.min_value` = "Бояд ≥ {min}"). |
| Server-side i18n | Django `gettext` барои `message`-и fallback; на манбаи ниҳоӣ. |

> **Rationale:** `code`-based i18n клиентро аз матни сервер ҷудо мекунад — тағйири матн frontend-ро вайрон намекунад, забони нав бе deploy-и backend илова мешавад. **Trade-off:** ду ҷои матн (сервер fallback + клиент). **Risk:** `code`-и нав бе i18n key → клиент матни хом нишон медиҳад → CI бояд key-и нокифоя-ро тафтиш кунад. **Alternative:** танҳо server-rendered message (сода, вале клиент ба забони сервер вобаста) — рад шуд. Ниг. [localization](../02-product/localization.md).

---

## 9. DRF implementation (Механизм — pseudocode)

Custom `EXCEPTION_HANDLER` тамоми exception-ро ба envelope табдил медиҳад:

```python
# common/api/exceptions.py  (иллюстративӣ, на production-и пурра)
def buildhub_exception_handler(exc, context):
    request_id = get_request_id(context["request"])       # X-Request-ID ё нав
    resp = drf_exception_handler(exc, context)            # DRF-и стандартӣ

    if resp is None:                                       # exception-и коркарднашуда
        log.exception("unhandled", request_id=request_id)
        return json_error("internal_error", _("Хатои дохилӣ."), None, request_id, 500)

    code, details = map_exception(exc, resp.data)         # → §6/§7 (transform)
    return json_error(code, message_for(code, exc), details, request_id, resp.status_code)
```

- `map_exception` DRF-и `{field: [msgs]}`-ро ба массиви § 7.1 табдил медиҳад ва `code`-и мувофиқ мегузорад.
- `AppError` (custom base) майдонҳои `code`, `http_status`, `details`-ро мустақим меоварад — барои business rule-ҳо (§6.3).
- `request_id` дар log-и ҳар хато сабт → correlation бо [audit_log](../05-data/invariants.md).

---

## 10. Validation ordering (Тартиби санҷиш)

Тартиби қатъӣ то натиҷаи пешбинишаванда (масалан то `not_found`-и tenant аз `permission_denied` фарқ кунад — § 14):

1. **Parse** (`parse_error` / `unsupported_media_type`)
2. **AuthN** (`authentication_required`)
3. **Idempotency** (агар unsafe repeatable — `idempotency_*`)
4. **Tenant scoping** (объект аз queryset-и tenant меомадааст → вагарна `not_found`)
5. **AuthZ** (`permission_denied` — RBAC + scope)
6. **Input validation** (`validation_error`)
7. **Business rules / state** (`business_rule_violation`, `invalid_state_transition`, `conflict`)

---

## 11. Edge cases (Ҳолатҳои канорӣ)

| Ҳолат | Рафтор |
|---|---|
| Objectи tenant-и дигар | `404 not_found` (на `403`) — маълумоти мавҷудияти ресурсро фош намекунад (§14) |
| Batch/bulk (Excel import) | `422 import_validation_failed`, `details.rows` = массиви `{ row, field, code, message }` |
| Хатои `500` | envelope бо `code:"internal_error"`, `details:null`; ҳеҷ stack trace ба клиент |
| `Accept-Language` номаълум | fallback ба `tg`, баъд English |
| Пеш аз auth middleware хато | ҳамин envelope (middleware handler-ро истифода мебарад) |
| Response-и муваффақ | калиди `error` нест — ниг. § 5 қоидаи 4 |

---

## 12. Security (Амният)

- **Ҳеҷ гоҳ** stack trace, SQL, роҳи файл, ё internal hostname дар `message`/`details` (info leak). `DEBUG=False`-и қатъӣ дар prod.
- `not_found` барои objectи tenant-и дигар → enumeration/existence leak-ро пешгирӣ мекунад (§14).
- `invalid_credentials`, `otp_invalid` — матни якхела, бе фарқияти "user нест" vs "парол нодуруст" (user enumeration).
- `request_id` ба клиент дода мешавад, вале **бе** маълумоти дохилӣ; correlation дар сервер.
- Rate-limit хатоҳо (`rate_limited`, `otp_rate_limited`) — қисми brute-force defense. Ниг. [threat-model](../08-security/threat-model.md).

---

## 13. Audit (Аудит)
- Хатогиҳои security-relevant (`permission_denied`, `tenant_mismatch`, `token_refresh_reuse`, `invalid_credentials` такрорӣ) → сабт дар [audit_log](../05-data/invariants.md) бо `request_id`, `ip`, `user_agent`.
- `5xx` → error-tracking (Sentry) бо `request_id`, вале **на** дар response.

---

## 14. Failure / isolation invariant (Cross-tenant)
Кӯшиши дастрасӣ ба ресурси tenant-и дигар:
- Дар queryset ба сабаби `TenantScopedManager` объект намеояд → `404 not_found` (на `403`).
- Агар ба ягон сабаб ба layer-и болотар расад → `403 tenant_mismatch` + audit + alert (ин ҳолати **CRITICAL** аст, ниг. [DECISIONS](../DECISIONS.md)).

---

## 15. Testing (Санҷиш)
- Contract test: ҳар endpoint-и хатоӣ envelope-и § 5-ро бармегардонад (schema assertion).
- Ҳар `code`-и § 6 ҳадди ақал як тест дорад.
- `validation_error` → массив, nested/array field-ро тест кун.
- Cross-tenant → `404` (на `403`) — тести регрессия.
- i18n: ҳар `code` дар `packages/i18n` key дорад (CI check).

---

## 16. Performance
- `exception_handler` сабук; `500` log async (queue), request-ро блок накунад.
- Ҳеҷ query-и иловагӣ барои сохтани envelope (details аз exception меояд).

---

## 17. Open questions
- `request_id` propagation ба Celery/WS (trace-и ягона)? → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
- `warnings` (non-blocking) дар response-и муваффақ лозим аст? (ҳоло не)
- `409 conflict` барои Idempotency vs optimistic-lock — як код бо `reason` кофист? (ҳозира ҳа)

---

## 18. Acceptance criteria
- [ ] Ҳар `4xx/5xx` дар `/api/v1/` бо envelope-и § 5 (4 калид, `error` танҳо калиди боло).
- [ ] `code` + `request_id` ҳамеша non-null; `500` низ envelope дорад.
- [ ] `validation_error.details` = массив бо `field/code/message`.
- [ ] Cross-tenant → `404 not_found`.
- [ ] Ҳар `code` дар registry (§6) ва дар `packages/i18n`.
- [ ] `X-Request-ID` дар response header.

---

## 19. Definition mapping (SOURCE-OF-TRUTH)
| Мавзӯъ | Ин ҷо ё дигар ҷо |
|---|---|
| Error format/envelope/codes | **ин файл (SOURCE)** |
| Pagination/filter param errors | код `validation_error` (ин ҷо) + [pagination-filtering](pagination-filtering.md) |
| Business rule matn | [business-rules](../02-product/business-rules.md) |
| State transition | [status-transitions](../05-data/status-transitions.md) |
| Permission slug | [permissions-matrix](../02-product/permissions-matrix.md) |
| i18n keys/матн | [localization](../02-product/localization.md) |
