# API Principles (Принсипҳои асосии API-и BuildHub)

> Ин ҳуҷҷат **қоидаҳои умумии REST API**-и BuildHub-ро муайян мекунад: versioning,
> resource naming, HTTP methods/status, error envelope, pagination, filtering/sorting,
> схемаи OpenAPI (drf-spectacular) ва deprecation policy.
>
> Ин файл **манбаи қоидаҳо** аст. Рӯйхати мушаххаси endpoint-ҳо → [endpoint-catalog](./endpoint-catalog.md).
> Формати хатоҳо ва рамзҳо → [errors](./errors.md). WebSocket → [websocket-events](./websocket-events.md).
> Истилоҳ → [GLOSSARY](../GLOSSARY.md). Қарорҳо → [DECISIONS](../DECISIONS.md).

Ҳама қоидаҳои ин ҷо дар **DECISIONS** тасдиқ шудаанд (REST /api/v1, drf-spectacular,
unified error envelope, pagination, Idempotency-Key, optimistic locking).

---

## 1. Purpose (Ҳадаф)

Мақсад — ки **ҳамаи domain (Django apps)** API-ро якхела пешниҳод кунанд, то:

1. Frontend (`api-client` package дар monorepo) як contract-и пешбинишаванда дошта бошад.
2. Ҳар endpoint predictable бошад: якхела envelope, error, pagination, auth.
3. OpenAPI schema (drf-spectacular) худкор тавлид ва барои code-gen истифода шавад.
4. Multi-tenancy, authZ ва audit дар **сатҳи contract** кафолат дода шавад.

Ин ҳуҷҷат барои **backend dev** (роҳнамои сохтани view/serializer) ва **frontend dev**
(интизориҳо аз API) навишта шудааст.

---

## 2. Scope (Доира)

**Дар доира:** REST HTTP API таҳти `/api/v1/`, envelope, error, pagination, filter/sort,
versioning, idempotency, concurrency (row_version), OpenAPI, deprecation.

**Берун аз доира:**
- WebSocket / realtime protocol → [websocket-events](./websocket-events.md), [realtime-architecture](../04-architecture/realtime-architecture.md).
- Матни аниқи ҳар endpoint → [endpoint-catalog](./endpoint-catalog.md).
- Рамзҳои хато (error codes) → [errors](./errors.md).
- Authentication flow (JWT, OTP) → [08-security](../08-security/) ва domain [accounts-memberships](../03-domains/accounts-memberships.md).
- GraphQL, gRPC, public partner API, webhooks (outbound) — **future** ([13-future](../13-future/)).

---

## 3. Actors (Истеъмолкунандагони API)

| Actor | Client | Auth | Scope |
|---|---|---|---|
| **web-dashboard** (staff) | Next.js app | JWT (email/username + password, +TOTP) | company/branch/project/own |
| **customer-portal** | Next.js app | JWT (phone + OTP) | own (customer resources) |
| **public-website** | Next.js app | anonymous / public token | published read-only |
| **super-admin** | Next.js app | JWT (platform staff) | cross-tenant (platform ops) |
| **Mobile (Flutter)** | future | JWT | ҳамон contract |

> Ҳар request (ба ғайр аз public) дар доираи як **Company (tenant)** иҷро мешавад; tenant
> аз JWT/`membership` муайян мешавад, на аз body. Cross-tenant query = CRITICAL, манъ
> (ниг. §14 Security ва [threat-model](../08-security/threat-model.md)).

---

## 4. Versioning (Версиябандӣ)

**Қоида:** URL-based versioning — `/api/v1/...`. Версия дар **path**, на дар header.

- Ҳозир танҳо **v1**. `v2` танҳо вақте ки breaking change ногузир аст.
- Дохили `v1` танҳо **backward-compatible** тағйирот раво: илова кардани field-и optional,
  илова кардани endpoint нав, илова кардани enum value (клиент бояд unknown-ро таҳаммул кунад).
- **Breaking** (ҳазфи field, тағйири type, тағйири семантика, ҳазфи endpoint) → версияи нав.

**Rationale:** path versioning барои дидан ва debug осонтарин аст (дар лог, browser, curl намоён).
**Trade-off:** дублшавии route ҳангоми v2. **Risk:** vN зиёд шуда, нигоҳдорӣ гарон. **Alternative:**
header versioning (`Accept: application/vnd.buildhub.v2+json`) — рад шуд, зеро debug ва
кэш душвортар, барои даста хатои зиёдтар меорад.

> **Assumption:** дар як вақт ҳадди аксар **ду** версия (`vN`, `vN-1`) фаъол нигоҳ дошта мешавад.
> Ниг. §9 Deprecation.

---

## 5. Resource naming (Номгузории ресурсҳо)

Қоидаҳои қатъӣ:

| Қоида | Дуруст | Нодуруст |
|---|---|---|
| Ҷамъ (plural), kebab-case | `/api/v1/units` | `/api/v1/Unit`, `/api/v1/unit_list` |
| Иерархия бо nested path (то 2 сатҳ) | `/api/v1/projects/{id}/buildings` | `/api/v1/getBuildingsOfProject` |
| Амали ғайри-CRUD = sub-resource verb | `POST /api/v1/bookings/{id}/cancel` | `POST /api/v1/cancelBooking` |
| ID = ресурси канонӣ (UUID) | `/api/v1/units/{unitId}` | — |
| Query = filter, на ресурси нав | `/api/v1/units?status=free` | `/api/v1/free-units` |

**Қоидаҳо:**
- Номи ресурс = **исм ба ҷамъ**, kebab-case: `units`, `payment-schedules`, `daily-reports`.
- Nested path танҳо барои **containment** ва то **2 сатҳ** чуқур; агар чуқуртар лозим шавад —
  flat + filter (мисол: `GET /api/v1/units?buildingId=...` ба ҷои `/projects/x/buildings/y/units`).
- Амалиёте ки CRUD нест (state transition, тасдиқ, бекоркунӣ) = **verb sub-resource**:
  `POST /{resource}/{id}/{action}` (мисол: `/approvals/{id}/approve`, `/bookings/{id}/convert`).
- Терминология ҳатман аз [GLOSSARY](../GLOSSARY.md): `leads` ≠ `clients` ≠ `customers`;
  `bookings` ≠ `contracts` ≠ `sales`. Ин ҷудоӣ дар path ҳам нигоҳ дошта мешавад.

**Rationale:** ресурс-ориентация contract-ро пешбинишаванда мекунад ва бо OpenAPI/code-gen
мувофиқ аст. **Trade-off:** барои амали мураккаб verb sub-resource каме "RPC-монанд" ба назар
мерасад. **Alternative:** пурра RPC-style (`/rpc/...`) — рад шуд, зеро caching, permission ва
дискавери душвор мешавад.

---

## 6. HTTP methods ва status codes

### 6.1 Methods

| Method | Истифода | Safe | Idempotent |
|---|---|---|---|
| `GET` | хондани ресурс/рӯйхат | ✅ | ✅ |
| `POST` | сохтани ресурс ё амали (action) | ❌ | ❌ (агар `Idempotency-Key` набошад) |
| `PUT` | ивази пурраи ресурс | ❌ | ✅ |
| `PATCH` | тағйири қисман (partial update) | ❌ | ⚠️ (бо `row_version`) |
| `DELETE` | ҳазф (аксаран soft-delete) | ❌ | ✅ |

- **PATCH** барои update-и партиалӣ бартарӣ дорад; `PUT` танҳо барои replace-и пурра.
- **DELETE** одатан **soft-delete** аст (`deleted_at`, `is_active=false`); hard-delete танҳо
  дар super-admin/data-retention. Ledger-like entity (payment, stock, audit) **ҳеҷ гоҳ** ҳазф
  намешавад — сторно/reversal (ниг. [finance](../03-domains/finance.md), [DECISIONS](../DECISIONS.md)).

### 6.2 Status codes (қатъӣ)

| Code | Ҳолат |
|---|---|
| `200 OK` | GET/PATCH/PUT/DELETE-и муваффақ бо body |
| `201 Created` | POST ресурси нав сохт (+ `Location` header) |
| `202 Accepted` | амали async қабул шуд (Celery task; ниг. import) |
| `204 No Content` | муваффақ, бе body (мисол: DELETE) |
| `400 Bad Request` | валидатсияи синтаксисӣ/семантикӣ шикаст |
| `401 Unauthorized` | токен нест/нодуруст/мӯҳлаташ гузашт |
| `403 Forbidden` | authenticated, вале permission/scope намерасад |
| `404 Not Found` | ресурс нест **ё** дар tenant-и дигар (аз рӯи бехатарӣ 404, на 403) |
| `409 Conflict` | optimistic-lock конфликт (`row_version`), ё ҳолати номувофиқ (мисол: booking аллакай сард) |
| `410 Gone` | endpoint-и deprecated ҳазф шуд (ниг. §9) |
| `422 Unprocessable Entity` | body дуруст, вале business rule вайрон (ниг. [errors](./errors.md)) |
| `423 Locked` | ресурс бо `SELECT FOR UPDATE` банд (booking/stock) |
| `429 Too Many Requests` | rate limit (+ `Retry-After`) |
| `500 / 503` | хатои сервер / хизматрасонӣ дастнорас |

> **Қоидаи 404 vs 403 барои tenant:** агар ресурс ба tenant-и дигар тааллуқ дошта бошад,
> **404** бармегардонем (на 403), то мавҷудияти ресурси tenant-и бегона ошкор нашавад.
> Ин қоидаи бехатарӣ аст (ниг. §14 ва [threat-model](../08-security/threat-model.md)).

**Assumption:** `400` барои валидатсияи сохтори/типӣ, `422` барои вайронии business rule.
Тафсилот ва тартиб дар [errors](./errors.md).

---

## 7. Response envelope (Пӯшиши посух)

Ҳамаи посухҳо (муваффақ ва хато) як **envelope**-и ягона доранд.

### 7.1 Success (single)

```json
{
  "data": {
    "id": "9f1c...uuid",
    "type": "unit",
    "status": "free",
    "rowVersion": 7
  },
  "meta": { "requestId": "req_01H..." }
}
```

### 7.2 Success (collection + pagination)

```json
{
  "data": [ { "id": "..." }, { "id": "..." } ],
  "meta": {
    "requestId": "req_01H...",
    "pagination": {
      "page": 1,
      "pageSize": 25,
      "totalItems": 137,
      "totalPages": 6,
      "hasNext": true
    }
  }
}
```

### 7.3 Error (ягона барои ҳама)

```json
{
  "error": {
    "code": "validation_error",
    "message": "Майдонҳо нодурустанд.",
    "details": [
      { "field": "area", "code": "min_value", "message": "area бояд > 0 бошад." }
    ],
    "requestId": "req_01H..."
  }
}
```

**Қоидаҳо:**
- Success → калиди `data` (object ё array); хато → калиди `error`. Ҳеҷ гоҳ ҳарду.
- `meta.requestId` дар **ҳама** посух ҳаст (барои correlation бо [audit](../08-security/) ва лог).
- Field naming дар JSON = **camelCase** (frontend-friendly); дар DB/Python = snake_case
  (drf-spectacular map мекунад).
- Формати пурраи `error` ва рӯйхати `code` → [errors](./errors.md). Ин ҷо танҳо сохтор.

**Rationale:** envelope-и ягона client-и монолитӣ (`api-client`) ва error-handling-и мутамарказ
медиҳад. **Trade-off:** ҳар response як сатҳи `data` иловагӣ дорад (каме verbose). **Alternative:**
JSON:API spec — рад шуд, зеро аз ҳад расмӣ ва барои дастаи хурд гарон; ё "raw object" бе envelope —
рад шуд, зеро pagination/meta/error-ро ҷой намемонад.

---

## 8. Pagination, filtering, sorting

### 8.1 Pagination (default)

- **Стратегия:** page-number pagination барои UI-и оддӣ; **cursor** барои feed-и калон/realtime.
- **Query:** `?page=1&pageSize=25`.
- **Default `pageSize` = 25**, **max = 100**. Агар `pageSize > 100` → clamp то 100 (на хато).
- Метадатаи pagination дар `meta.pagination` (ниг. §7.2).

> **Cursor pagination** (`?cursor=...&pageSize=...`) барои list-ҳои калон ва ба тартиби вақт
> (audit log, notifications, activities) истифода мешавад — то дубл/skip ҳангоми insert набошад.
> Кадом endpoint page ва кадом cursor аст → сутуни "pagination" дар [endpoint-catalog](./endpoint-catalog.md).

**Rationale:** page-based барои jump-to-page ва total count (UI-и chessboard/reports) лозим;
cursor барои performance ва тартиби устувор. **Trade-off:** page-based `COUNT(*)` дар jadval-и
калон гарон. **Risk:** deep pagination (page=5000) сусткор. **Alternative:** танҳо cursor — рад
шуд, зеро UI "саҳифаи N" ва "жами N" мехоҳад.

### 8.2 Filtering

- Filter = query param аз рӯи номи field: `?status=free&buildingId=...&priceMin=1000`.
- Range: суффикс `Min`/`Max` (мисол `priceMin`, `priceMax`, `createdAtMin`).
- Multi-value: такрор ё вергул — `?status=free&status=booked` ё `?status=free,booked`.
- Full-text search: `?q=...` (ниг. [search](../04-architecture/search.md)).
- **Ҳамаи filter** аз рӯи `django-filter` FilterSet — ба таври хом ба ORM намераванд
  (injection/leak-ро пешгирӣ мекунад).

### 8.3 Sorting

- `?sort=field` (asc), `?sort=-field` (desc), бисёр field: `?sort=-createdAt,area`.
- Танҳо field-ҳои **allow-list** сортшаванда (на ҳама сутун), барои performance ва бехатарӣ.
- Default sort барои ҳар ресурс дар catalog навишта мешавад (одатан `-createdAt`).

> **Multi-tenancy кафолат:** ҳама list-ҳо аллакай бо `TenantScopedManager` бо `company_id`
> филтр мешаванд — client `companyId`-ро дар query дода наметавонад (ниг. §14).

---

## 9. Idempotency ва concurrency

### 9.1 Idempotency-Key

- Барои **unsafe repeatable** POST (мисол: сохтани payment, booking, конвертатсия) client
  header `Idempotency-Key: <uuid>` мефиристад.
- Сервер натиҷаро бо key дар Redis (TTL ~24h) нигоҳ медорад; такрори ҳамон key → **ҳамон**
  посух (бе иҷрои дубора).
- Кадом endpoint idempotency-ро дастгирӣ мекунад → сутуни "idempotent?" дар [endpoint-catalog](./endpoint-catalog.md).

**Rationale:** retry-и шабака набояд ду booking/payment созад (money-critical). **Trade-off:**
нигоҳдории key + муқоиса. **Risk:** collision-и key байни tenant → key бо `company_id` scope
мешавад. **Alternative:** бе idempotency, такя ба unique constraint — нокифоя, зеро UX-и retry бад.

### 9.2 Optimistic locking (row_version)

- Ресурсҳои mutable `rowVersion` (integer) доранд. `PATCH/PUT` бояд `rowVersion`-и охиринро
  бифиристад (body ё `If-Match`).
- Агар мувофиқ набошад → **409 Conflict** (`code: version_conflict`).
- Барои амали money/stock-и ҷиддӣ (booking, stock decrement) илова бар ин **`SELECT FOR UPDATE`**
  дар транзаксия истифода мешавад (ниг. [DECISIONS](../DECISIONS.md), [invariants](../05-data/invariants.md)).

---

## 10. OpenAPI schema — drf-spectacular

- Schema худкор бо **drf-spectacular** тавлид: `GET /api/v1/schema/` (OpenAPI 3),
  Swagger UI дар `/api/v1/schema/swagger-ui/`, Redoc дар `/api/v1/schema/redoc/`.
- Ҳар serializer/view бо `@extend_schema` annotate мешавад (tag = номи домен, operationId барои code-gen).
- Frontend `packages/api-client` аз ин schema **type ва client худкор** тавлид мекунад
  (ниг. [09-frontend](../09-frontend/)).
- **Envelope-и §7** дар schema бо wrapper serializer инъикос мешавад, то тип дуруст бошад.

**Rationale:** single source барои contract → камтар drift байни back/front. **Trade-off:**
annotate кардани ҳама view меҳнат мехоҳад. **Risk:** schema аз реалӣ ақиб монад → CI-check
(schema snapshot diff) илова мешавад. **Alternative:** дастӣ навиштани OpenAPI — рад шуд, дер
кӯҳна мешавад.

> **Open Question:** оё schema-ро ба ду профил ҷудо кунем — `staff` ва `customer-portal`
> (то portal endpoint-и дохилиро набинад)? → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

---

## 11. Deprecation policy

| Марҳила | Амал |
|---|---|
| **1. Announce** | Endpoint/field ҳамчун `deprecated: true` дар OpenAPI ишора; дар CHANGELOG сабт |
| **2. Warn** | Response header `Deprecation: true` + `Sunset: <RFC1123 date>` + `Link` ба ҳуҷҷат |
| **3. Grace** | ҳадди ақал **90 рӯз** (ё то релизи `vN-1` пӯшида шавад) кор мекунад |
| **4. Remove** | баъди sunset → `410 Gone` (ё дар версияи нав тамоман нест) |

- Ҳеҷ field/endpoint **бе announce** дар як версия ҳазф намешавад (backward-compat, §4).
- Версияи кӯҳна (`vN-1`) баъди баровардани `vN` ҳадди ақал як давраи grace фаъол мемонад.

**Assumption:** grace = 90 рӯз (то харидорони portal/mobile навсозӣ шаванд). Тасдиқ →
[OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

---

## 12. Security (қоидаҳои contract-сатҳӣ)

- **AuthN:** ҳар request (ба ғайр аз public) `Authorization: Bearer <JWT>`; access кӯтоҳ, refresh
  бо rotation (ниг. [DECISIONS](../DECISIONS.md), [08-security](../08-security/)).
- **AuthZ:** RBAC + scope. Permission = `"domain.action"` (мисол `units.update`, `bookings.approve`).
  Санҷиш дар view (permission class) ва дар service layer. Матрица → [permissions-matrix](../02-product/permissions-matrix.md).
- **Tenant isolation:** `company_id` **ҳеҷ гоҳ** аз body/query қабул намешавад — аз JWT/membership.
  Cross-tenant → 404. Ин invariant-и CRITICAL аст ([threat-model](../08-security/threat-model.md)).
- **Files:** authorization **пеш аз** signing; signed URL-и private bucket (ниг. [file-storage](../04-architecture/file-storage.md)).
- **Rate limiting:** per-user/per-IP; auth/OTP endpoint сахттар. `429 + Retry-After`.
- **Audit:** ҳар амали mutating дар `audit_log` бо `request_id` сабт (ниг. §7 `requestId` correlation).

---

## 13. Validation

- Валидатсия дар **serializer** (сохтор/тип/enum) + **service layer** (business rule/invariant).
- Хатоҳо дар `error.details[]` бо `field` + `code` (machine-readable) баргардонида мешаванд.
- Рамзҳои умумӣ (`required`, `min_value`, `invalid_choice`, `version_conflict`, ...) → [errors](./errors.md).
- Money = `Decimal`, currency-aware (TJS/USD), ҳеҷ гоҳ float дар JSON барои маблағ (string
  decimal, мисол `"1250.00"`) — ниг. [invariants](../05-data/invariants.md).

---

## 14. Edge cases ва failure scenarios

| Ҳолат | Рафтор |
|---|---|
| `pageSize` аз ҳад калон | clamp то 100, на хато |
| Filter-и номаълум дар query | эътибор нашуда рад (ignore) ё `400` барои strict endpoint — қоида дар catalog |
| `Idempotency-Key`-и такрорӣ бо body-и дигар | `409` (`idempotency_key_reuse`) |
| `rowVersion` кӯҳна | `409 version_conflict` |
| Токен мӯҳлаташ гузашт ҳангоми long op | `401`; client refresh мекунад ва retry (idempotent бошад) |
| Cross-tenant ID дар path | `404` (на 403) |
| Async import | `202` + `taskId`; ҳолат бо `GET /imports/{id}` (ниг. [imports-exports](../03-domains/imports-exports.md)) |
| Rate limit | `429 + Retry-After` |
| Server error | `500` бо `requestId`; ҳеҷ stack trace ба client |

---

## 15. Performance

- Default `pageSize=25`, max 100 — то query-и вазнин пешгирӣ шавад.
- `select_related`/`prefetch_related` ҳатмист барои list бо relation (пешгирии N+1).
- Sortable/filterable field = allow-list бо index дар DB.
- Cache-и read-model (public catalog, chessboard) дар Redis (ниг. [caching](../04-architecture/caching.md)).
- Deep pagination → cursor тавсия. Reports вазнин → async (`202` + Celery).

---

## 16. Testing (контракт)

- Ҳар endpoint: тести auth (401/403), tenant isolation (404 барои cross-tenant), envelope-и дуруст,
  pagination, validation (`400/422`).
- **Schema contract test:** `drf-spectacular` schema дар CI бо snapshot муқоиса мешавад (drift-ро
  дастгир мекунад).
- Idempotency: ду POST бо ҳамон key → як ресурс, ҳамон response.
- Concurrency: ду PATCH бо ҳамон `rowVersion` → яке `409`.

---

## 17. Risks

| Risk | Таъсир | Коҳиш |
|---|---|---|
| Schema drift (schema ≠ реалӣ) | code-gen нодуруст | CI schema snapshot check |
| Cross-tenant leak дар filter/sort | CRITICAL | FilterSet allow-list + tenant manager + тест |
| Deep pagination суст | latency | cursor + max pageSize |
| Envelope verbose | payload калон | gzip, field selection (future) |
| Version zoo (v1,v2,v3...) | нигоҳдорӣ гарон | ҳадди аксар 2 версия (§4, §9) |

---

## 18. Open questions

- Grace period-и дақиқи deprecation (90 рӯз пешниҳод) → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).
- Ду профили schema (staff vs customer-portal)? → §10.
- Field-selection / sparse fieldset (`?fields=...`) дар MVP лозим аст ё future?
- Standard-и cursor (opaque base64 vs signed)?

---

## 19. Acceptance criteria

- [ ] Ҳама endpoint таҳти `/api/v1/` ва бо envelope-и §7.
- [ ] Ҳама list default `pageSize=25`, max 100, `meta.pagination` дорад.
- [ ] Ҳама хато формати ягона ([errors](./errors.md)) + `requestId`.
- [ ] drf-spectacular schema дар `/api/v1/schema/`; CI snapshot check фаъол.
- [ ] Cross-tenant дархост → 404; тест дорад.
- [ ] Money-critical POST → `Idempotency-Key`; mutable → `rowVersion`.
- [ ] Deprecation header + Sunset дар endpoint-и deprecated.

---

## 20. Ҳамбастагӣ (Related)

- [endpoint-catalog](./endpoint-catalog.md) — рӯйхати ҳамаи endpoint.
- [errors](./errors.md) — envelope-и хато ва рамзҳо.
- [websocket-events](./websocket-events.md) · [realtime-architecture](../04-architecture/realtime-architecture.md).
- [permissions-matrix](../02-product/permissions-matrix.md) · [user-roles](../02-product/user-roles.md).
- [invariants](../05-data/invariants.md) · [status-transitions](../05-data/status-transitions.md) · [entity-catalog](../05-data/entity-catalog.md).
- [event-architecture](../04-architecture/event-architecture.md) · [file-storage](../04-architecture/file-storage.md) · [caching](../04-architecture/caching.md).
- [DECISIONS](../DECISIONS.md) · [GLOSSARY](../GLOSSARY.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).
