# Mobile Architecture (Архитектураи мобилӣ — Flutter, FUTURE)

> **Марҳила:** Ин ҳуҷҷат ба **13-future** тааллуқ дорад — mobile **дар MVP нест**
> (ниг. [`../12-roadmap/mvp.md`](../12-roadmap/mvp.md) ва
> [`../12-roadmap/master-roadmap.md`](../12-roadmap/master-roadmap.md)). Он **API-first**
> тарҳрезӣ мешавад, то ҳангоми расидани фаза mobile ҳамон **REST /api/v1/** ва ҳамон
> **WebSocket events** истифода шаванд — бе backend-и алоҳида.
>
> **Стек:** Flutter + Dart (қарори қабулшуда: mobile = Flutter FUTURE, ниг.
> [`../DECISIONS.md`](../DECISIONS.md) ва [`../14-decisions/`](../14-decisions/)).
> Web = Next.js monorepo, mobile ҷудо — ин ҳуҷҷат **фақат** барои mobile аст.
>
> **Истилоҳот — сарчашмаи ягона:** [`../GLOSSARY.md`](../GLOSSARY.md).
> Assumptions → [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md);
> Open Questions → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

---

## 1. Purpose (Ҳадаф)

BuildHub Mobile ду барномаи (app) алоҳидаи Flutter пешниҳод мекунад, ки **ҳамон backend
ва ҳамон API-и** веб-платформаро истифода мебаранд:

1. **BuildHub Staff** — барои кормандони саҳроӣ/дафтарӣ: **foreman (прораб)**,
   **engineer (муҳандис)**, **warehouse (анборчӣ)**, **manager (менеҷер/роҳбар)**.
   Ҳадафи асосӣ: кор дар объект бо **пайвасти нобоварона (offline-first)** — сабти
   ҳисоботи рӯзона, вазифаҳо, ҳаракати анбор, тасдиқот, ва дидани дашбордҳо.
2. **BuildHub Client** — барои **Customer (харидор бо portal-доступ)**: дидани воҳиди
   харидашуда, ҷадвали пардохт, receipt-ҳо, ҳуҷҷатҳо, push-огоҳиномаҳо, ва дастгирӣ
   (support). Ин муодили mobile-и **Customer Portal**-и веб аст
   ([`../03-domains/support.md`](../03-domains/support.md),
   [`../02-product/user-journeys.md`](../02-product/user-journeys.md)).

Ҳадафи меъморӣ: mobile **клиенти лоғар (thin client)** боқӣ монад — тамоми қоидаҳои
бизнес, isolation ва authorization дар backend мемонанд (ниг.
[`../04-architecture/modular-monolith.md`](../04-architecture/modular-monolith.md)).
Mobile **ҳеҷ гоҳ** ба база бевосита дастрасӣ надорад ва multi-tenant isolation-ро
такрор намекунад — ӯ танҳо истеъмолкунандаи API аст.

---

## 2. Scope (Доира)

### Дар доира (In scope — FUTURE)
- Ду app-и Flutter: **Staff** ва **Client** (кодбазаи муштарак дар packages).
- **Offline-first** барои Staff (read cache + queued writes + sync).
- **Push notifications** (FCM + APNs) тавассути домени
  [`../03-domains/notifications.md`](../03-domains/notifications.md).
- **Queued uploads** барои суратҳо/файлҳо (S3/MinIO signed URL,
  [`../04-architecture/file-storage.md`](../04-architecture/file-storage.md)).
- **Conflict resolution** барои навиштаҳои offline (optimistic locking `row_version`).
- Auth mobile: Staff = email/username+password (+optional TOTP); Client = phone+OTP
  ([`../06-api/authentication.md`](../06-api/authentication.md)).
- Realtime updates тавассути WebSocket ҳангоми online
  ([`../06-api/websocket-events.md`](../06-api/websocket-events.md)).

### Берун аз доира (Out of scope)
- Backend нав ё endpoint-и махсуси mobile-only (mobile ҳамон `/api/v1/` мегирад; агар
  BFF лозим шавад → **OQ-MOB-1**).
- Тарҳи UI-и пурра (design system-и mobile → фазаи баъдтар,
  [`../09-frontend/design-system.md`](../09-frontend/design-system.md) ҳамчун манбаи tokens).
- Offline **барои Client app** (Client асосан online; фақат read-cache-и сабук).
- AI-фичерҳо дар mobile (ниг. [`./ai-architecture.md`](./ai-architecture.md), FUTURE-и ҷудо).

---

## 3. Actors (Актёрон)

| Actor | App | Auth | Истифодаи асосӣ | Offline? |
|---|---|---|---|---|
| Foreman (прораб) | Staff | password (+TOTP optional) | DailyReport, Task, суратҳо | Ҳа (муҳим) |
| Engineer (муҳандис) | Staff | password (+TOTP) | Task, ченкунӣ, ҳуҷҷатҳо | Ҳа |
| Warehouse (анборчӣ) | Staff | password (+TOTP) | StockMovement, material request | Ҳа (муҳим) |
| Manager (менеҷер) | Staff | password (+TOTP) | Approvals, dashboard, CRM read | Қисман (асосан online) |
| Customer (харидор) | Client | phone+OTP | Unit, payment schedule, receipt, support | Не (read-cache сабук) |

Нақшҳо ва дастрасӣ — сарчашмаи ягона:
[`../02-product/user-roles.md`](../02-product/user-roles.md) ва
[`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md). Mobile
**нақши нав намесозад** — ҳамон RBAC + scope (company/branch/project/own).

---

## 4. Definitions (Таърифҳо)

- **Offline-first** — app пеш аз ҳама аз кэши маҳаллӣ (local DB) мехонад ва менависад,
  сипас бо backend sync мекунад; набудани шабака кори асосиро **қатъ намекунад**.
- **Outbox** — навбати навиштаҳои offline (queued mutations), ки то sync боқӣ мемонанд.
- **Sync token / cursor** — нишонаи ҳолати охирини sync барои delta (танҳо тағйирот).
- **Queued upload** — файл/сурат, ки метаданааш дар outbox аст ва боркунии воқеӣ ба
  object storage баъдтар (background) иҷро мешавад.
- **Conflict** — ҳолате ки `row_version`-и клиент ба сервер номувофиқ аст (касе дигар
  тағйир додааст).

Истилоҳоти домен (Lead≠Client≠Customer, Booking≠Contract≠Sale, Project→…→Unit) —
[`../GLOSSARY.md`](../GLOSSARY.md).

---

## 5. Business rules (Қоидаҳои бизнес — mobile-specific)

1. **Backend = source of truth.** Кэши mobile ҳеҷ гоҳ манбаи ниҳоӣ нест. Ҳама validation
   ва invariant-ҳо дар сервер аз нав санҷида мешаванд
   ([`../05-data/invariants.md`](../05-data/invariants.md)).
2. **Tenant scope аз токен меояд.** App `company_id`-ро аз JSON-и профил мегирад ва онро
   дар ягон mutation-и offline **ҳамчун факт** нигоҳ намедорад барои эътимод — сервер аз
   рӯи токен tenant-ро муайян мекунад (ниг. [`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md)).
3. **Offline writes фақат барои амалҳои idempotent-safe.** Ҳар mutation-и outbox бояд
   `Idempotency-Key` дошта бошад ([`../06-api/idempotency.md`](../06-api/idempotency.md)).
4. **Money/stock/payment ledger-like immutable** — mobile метавонад **пешниҳод** кунад
   (масалан StockMovement нав), вале коррексия = reversal (сторно), на таҳрир
   ([`../03-domains/payments.md`](../03-domains/payments.md),
   [`../03-domains/warehouses-inventory.md`](../03-domains/warehouses-inventory.md)).
5. **Booking/discount approval** — mobile метавонад дархост фиристад, вале татбиқи ҳолат
   аз рӯи workflow-и сервер аст ([`../07-workflows/discount-approval.md`](../07-workflows/discount-approval.md)).
6. **File authorization пеш аз signing** — mobile ҳеҷ URL-и мустақими bucket намебинад;
   танҳо signed URL пас аз санҷиши дастрасӣ ([`../08-security/file-security.md`](../08-security/file-security.md)).

---

## 6. Data model (Модели маълумот — маҳаллӣ дар дастгоҳ)

Local store: **SQLite** (масалан `drift`/`sqflite`) + secure storage барои токенҳо
(Keychain iOS / Keystore Android). **Ҳеҷ маълумоти ҳассос дар plaintext preference нест.**

Ҷадвалҳои асосии маҳаллӣ (соддашуда):

```text
outbox(
  id TEXT PK,                 -- UUID маҳаллӣ
  entity_type TEXT,           -- "daily_report" | "task" | "stock_movement" | ...
  op TEXT,                    -- "create" | "update" | "transition"
  payload JSON,               -- бадани дархост
  idempotency_key TEXT,       -- UUID, ба сервер мефиристем
  base_row_version INT NULL,  -- барои optimistic lock (update/transition)
  attempt_count INT,
  status TEXT,                -- "pending" | "in_flight" | "conflict" | "failed" | "done"
  created_at, updated_at
)

upload_queue(
  id TEXT PK,
  outbox_id TEXT NULL,        -- пайванд ба mutation-и марбут (агар ҳаст)
  local_path TEXT,            -- файли маҳаллӣ (сурат)
  entity_type, entity_id NULL,
  checksum TEXT,              -- sha256, барои dedup/verify
  status TEXT,                -- "pending" | "uploading" | "uploaded" | "failed"
  signed_url TEXT NULL, url_expires_at NULL
)

cache_meta(
  resource TEXT PK,           -- "tasks" | "units" | ...
  sync_cursor TEXT,           -- cursor/updated_since барои delta
  synced_at
)

-- + ҷадвалҳои read-cache барои ҳар resource (tasks, units, payment_schedule, ...)
```

**Encryption at rest:** SQLCipher (Assumption A-MOB-1 — санҷиш лозим) ё ҳадди ақал токенҳо
дар secure storage. Барои Staff дар объект ин муҳим аст (гумшавии дастгоҳ → §14).

---

## 7. Workflow (Ҷараён — offline sync)

### 7.1 Read (pull / delta sync)

```text
online:  GET /api/v1/<resource>?updated_since=<cursor>&page=...
         → upsert ба read-cache → cache_meta.sync_cursor нав
offline: аз read-cache мехонем (UI ҳамеша аз cache render мекунад)
```

App **ҳамеша аз cache render мекунад** (single source of truth барои UI = local store),
ва sync дар background cache-ро нав мекунад — ин UI-и фаврӣ медиҳад ва jank-ро кам мекунад.

### 7.2 Write (outbox → flush)

```text
1. Корбар амал мекунад (масалан DailyReport месозад) офлайн.
2. App сатр ба outbox менависад (status=pending, idempotency_key=UUID нав)
   + сурат(ҳо) ба upload_queue.
3. UI фавран "pending" нишон медиҳад (optimistic).
4. Ҳангоми шабака: SyncEngine outbox-ро бо тартиб (FIFO по вобастагӣ) flush мекунад:
   - файлҳои марбут аввал upload (§9) → server file_id-ҳо мегирем
   - сипас mutation бо ҳамон Idempotency-Key POST/PATCH
5. Ҷавоб → outbox.status=done, cache бо ҳолати сервер нав мешавад.
```

### 7.3 Sync trigger
- Ҳангоми боз шудани app (foreground).
- Ҳангоми барқарор шудани connectivity (listener).
- Push-и "silent" (data message) → sync-и мушаххас.
- Даврӣ (background fetch, маҳдуди OS).

---

## 8. Permissions (Дастрасӣ)

Mobile **RBAC-и худро надорад** — танҳо UI-ро аз рӯи permission-ҳои профил
пинҳон/ғайрифаъол мекунад (UX), вале **тасмими воқеӣ дар сервер** аст. Ин муодили
[`../09-frontend/permissions-ui.md`](../09-frontend/permissions-ui.md) барои mobile.

- Permission format = `domain.action` (масалан `daily_report.create`,
  `stock.move`, `discount.approve`) — [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).
- Scope (company/branch/project/own) аз токен/профил.
- **Foot-gun:** UI набояд танҳо ба permission-и кэшшуда бовар кунад барои амалҳои муҳим —
  агар permission пас аз revoke тағйир ёбад, сервер 403 бармегардонад ва app бояд онро
  ботадбир идора кунад (пиёда кардани outbox → §12).

---

## 9. Queued uploads (Боркунии навбатбандшуда — суратҳо/файлҳо)

Ҷараёни се-қадама (ҳамон намунаи веб, [`../04-architecture/file-storage.md`](../04-architecture/file-storage.md)):

```text
1. authorize + presign:
   POST /api/v1/files/uploads  { entity_type, entity_id?, filename, mime, size, checksum }
   → 200 { upload_id, signed_put_url, expires_at }   (authorization ПЕШ аз signing)
2. PUT файл ба signed_put_url (бевосита ба S3/MinIO, background isolate)
3. commit:
   POST /api/v1/files/uploads/{upload_id}/complete  → { file_id }
   → file_id ба mutation-и марбут дар outbox дохил мешавад
```

Қоидаҳо:
- Upload дар **background isolate/worker** (масалан `workmanager` / `flutter_background`) —
  то бастани app онро қатъ накунад.
- **Resumable/retry:** агар `signed_put_url` мӯҳлаташ гузашт → аз нав presign.
- **Checksum (sha256)** барои dedup ва санҷиши бутунӣ; агар server ҳамон checksum-ро
  дошта бошад → dedup (аз нав upload нашавад).
- Суратҳо пеш аз queue **compress/resize** мешаванд (сарфаи трафик; муҳим дар объект бо
  интернети заиф).
- Тартиб: **файл аввал, mutation баъд** — то reference-и `file_id` ҳамеша дуруст бошад.

---

## 10. API & Events (API ва Ҳодисаҳо)

Mobile **ҳамон** сатҳро истифода мебарад:
- REST: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md),
  принсипҳо [`../06-api/api-principles.md`](../06-api/api-principles.md),
  pagination/filtering [`../06-api/pagination-filtering.md`](../06-api/pagination-filtering.md).
- Error envelope-и ягона [`../06-api/errors.md`](../06-api/errors.md) — mobile бояд `code`-ро
  парс кунад, на матни локализатсияшударо.
- Idempotency [`../06-api/idempotency.md`](../06-api/idempotency.md) — **ҳатмӣ** барои outbox.
- Optimistic locking/concurrency [`../06-api/concurrency.md`](../06-api/concurrency.md) —
  `row_version` барои conflict detection.
- Realtime: WebSocket [`../06-api/websocket-events.md`](../06-api/websocket-events.md) —
  ҳангоми online барои live updates (масалан approval-и нав, comment).

**Header-ҳои mobile-specific (пешниҳод):**
- `Idempotency-Key: <uuid>` — барои ҳар unsafe repeatable op.
- `X-Client: buildhub-mobile/<staff|client>` ва `X-App-Version` — барои debug/force-update.
- `If-Match: <row_version>` ё row_version дар body — барои update/transition.

**Delta sync:** `updated_since`/cursor дар endpoint-ҳои list (Assumption A-MOB-2 —
эндпоинтҳо бояд `updated_since` дастгирӣ кунанд; ниг. OQ-MOB-2).

---

## 11. Validation (Санҷиш)

- **Клиент** = валидатсияи сабук барои UX (майдонҳои ҳатмӣ, формат) — бо истифодаи ҳамон
  қоидаҳо аз [`../09-frontend/forms-validation.md`](../09-frontend/forms-validation.md)
  (ҳамфикр бо `packages/validation`-и веб, вале дар Dart такрор — OQ-MOB-3: shared schema?).
- **Сервер** = валидатсияи ниҳоӣ ва invariant. Клиент **ҳеҷ гоҳ** ба валидатсияи худ бовар
  накунад барои money/stock/booking.
- Outbox mutation, ки сервер бо `422`/`409` рад кард → status=conflict/failed → §12.

---

## 12. Conflict resolution (Ҳалли ихтилоф)

### 12.1 Detection
Ҳангоми flush-и update/transition mobile `base_row_version`-ро мефиристад. Агар сервер
`row_version`-и дигарро бинад → **409 Conflict** (ниг. [`../06-api/concurrency.md`](../06-api/concurrency.md)).

### 12.2 Стратегияҳо аз рӯи навъи маълумот

| Навъи маълумот | Стратегия | Асос |
|---|---|---|
| DailyReport, Task comment, суратҳо | **append-only / LWW-safe** — конфликт кам, серверро қабул мекунем | Ин "факт"-и объектӣ, additive аст |
| Task status transition | **server-wins + notify** — корбарро огоҳ мекунем, ҳолати нав нишон | Transition-ҳо аз рӯи state machine ([`../05-data/status-transitions.md`](../05-data/status-transitions.md)) |
| StockMovement | **reject → re-enter** — mutation-и immutable ledger, нав месозем | Immutable ledger, LWW хатарнок аст |
| Booking / discount approval | **server-authoritative** — mobile танҳо дархост; ҳолат аз workflow | Ҳуқуқӣ/пулӣ, ҳеҷ merge |
| Money/payment | **ҳеҷ гоҳ merge/overwrite** — коррексия = reversal | Ledger-like immutable |

### 12.3 UX ҳангоми conflict
- App mutation-и conflict-ро дар навбати "Attention" нигоҳ медорад (гум намешавад).
- Барои LWW-safe: худкор re-fetch + ҳалли ором.
- Барои муҳим (stock/booking): ба корбар ҳолати нави серверро нишон медиҳем ва
  **дубора ворид кардан**-ро пешниҳод мекунем — merge-и худкор нест.
- **Ҳеҷ гоҳ** маълумоти корбар хомӯшона гум нашавад — ё apply, ё "attention"-и намоён.

### 12.4 Rationale / trade-off / risk / alternative
- **Rationale:** стратегияи омехта (по navъи маълумот) сарбории offline-ро дастрас
  мекунад бе таҳдиди integrity-и пул/анбор.
- **Trade-off:** LWW барои reports ба содагӣ, вале хатари гум шудани таҳрири ҳамзамон —
  барои additive data қобили қабул.
- **Risk:** корбар дар объект дер sync мекунад → анбори conflict калон. Митигатсия:
  push-и silent + огоҳии "N pending".
- **Alternative:** CRDT/merge-и пурра — рад шуд (мураккабии зиёд барои МVP-и mobile;
  ledger-и immutable бо CRDT мувофиқ нест). OQ-MOB-4 агар талабот тағйир ёбад.

---

## 13. Push notifications (Огоҳиномаҳо)

- **FCM (Android) + APNs (iOS)** тавассути домени
  [`../03-domains/notifications.md`](../03-domains/notifications.md) ва матритса
  [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md).
- **Device token registration:** пас аз login app device token-ро сабт мекунад
  (`POST /api/v1/devices` — Assumption A-MOB-5), ба session/device management баста
  ([`../06-api/authentication.md`](../06-api/authentication.md) §device).
- **Ду навъи push:**
  - *Alert* (намоён): approval, пардохт, огоҳии support.
  - *Silent/data* (нонамоён): trigger барои sync-и мушаххас (масалан "task X нав шуд").
- **Tenant-safe:** payload-и push **ҳеҷ маълумоти ҳассоси cross-tenant** надорад — танҳо
  `entity_type`+`id`+`company_id` барои deep-link; муҳтаво аз API пас аз auth кашида
  мешавад. Ин аз leak дар notification center ҳимоя мекунад.
- **Logout/revoke:** device token unregister мешавад; push-ҳои минбаъда рад.

---

## 14. Security (Амният)

Асос: [`../08-security/security-overview.md`](../08-security/security-overview.md),
[`../08-security/authentication-security.md`](../08-security/authentication-security.md),
threat model [`../08-security/threat-model.md`](../08-security/threat-model.md).

- **Токенҳо:** JWT access+refresh бо rotation; refresh дар **secure storage**
  (Keychain/Keystore), на дар SQLite/preference.
- **Кэши ҳассос:** encryption at rest (SQLCipher, A-MOB-1); ҳадди ақал токенҳо ҳамеша.
- **Device loss / theft:** remote session revoke аз веб/сервер → app дар sync-и оянда
  401 мегирад ва local cache-ро пок мекунад (wipe-on-revoke, A-MOB-6).
- **Cross-tenant:** mobile **ҳеҷ гоҳ** `company_id`-ро аз input-и корбар намегирад барои
  scope — ҳамеша аз токен. Cross-tenant дар сервер = CRITICAL, манъи қатъӣ
  ([`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md)).
- **Certificate pinning** (пешниҳод, A-MOB-7) барои MITM дар шабакаҳои ҷамъиятии объект.
- **TOTP/biometric:** Staff optional TOTP; biometric unlock-и app (local) ҳамчун қабати
  UX, на ивази auth.
- **Signed URL:** ҳамеша кӯтоҳмӯҳлат; authorization ПЕШ аз signing
  ([`../08-security/file-security.md`](../08-security/file-security.md)).
- **Audit:** амалҳои муҳим аз mobile ҳамон audit_log-и серверро пур мекунанд бо
  `source=mobile`, `user_agent`, `ip` ([`../08-security/audit-policy.md`](../08-security/audit-policy.md)).

---

## 15. Audit (Аудит)

Ҳама mutation-и mobile ба **append-only audit_log**-и марказӣ меафтад (сервер онро
менависад, на mobile) — бо `source="mobile:staff"|"mobile:client"`, `request_id`
(муодили `Idempotency-Key`), `device`, `app_version`. Ниг.
[`../03-domains/audit.md`](../03-domains/audit.md). Mobile audit-и алоҳида **намесозад** —
он танҳо метаданаи контекстро мефиристад.

---

## 16. Performance (Иҷроиш)

- **Offline-first render** аз local DB → TTI-и фаврӣ, мустақил аз шабака.
- **Delta sync** (`updated_since`) → трафики кам; муҳим дар интернети заифи объект.
- **Сурат compress + background upload** → UI blocking нест.
- **Pagination + local index** дар read-cache (масалан index рӯи `project_id`, `status`).
- **WebSocket танҳо дар foreground/online** — battery-ро сарф намекунад ҳангоми offline.
- **Force-update gate:** агар `X-App-Version` кӯҳна бошад ва breaking API → app корбарро
  ба update равона мекунад (backend header/endpoint, A-MOB-8).

---

## 17. Testing (Санҷиш)

Ҳамоҳанг бо [`../11-quality/testing-strategy.md`](../11-quality/testing-strategy.md):
- **Unit (Dart):** SyncEngine, outbox ordering, conflict resolver, upload queue.
- **Integration:** offline→online transition, retry, idempotency (duplicate flush **набояд**
  дубора эҷод кунад).
- **Widget/golden:** экранҳои асосӣ (DailyReport, Task list, Unit detail).
- **E2E:** сенарияи "объект бе интернет → 5 амал → sync" (ниг.
  [`../11-quality/critical-scenarios.md`](../11-quality/critical-scenarios.md)).
- **Security tests:** wipe-on-revoke, secure storage, no plaintext token
  ([`../11-quality/security-testing.md`](../11-quality/security-testing.md)).
- **Contract tests:** ҳамон OpenAPI (drf-spectacular) → Dart client generated; мутобиқат
  бо веб-и `packages/api-client`.

---

## 18. Risks (Хавфҳо)

| Хавф | Таъсир | Митигатсия |
|---|---|---|
| Idempotency нодуруст → duplicate reports/stock | Integrity-и маълумот | `Idempotency-Key` ҳатмӣ + server dedup ([`../06-api/idempotency.md`](../06-api/idempotency.md)) |
| Endpoint-ҳо `updated_since` дастгирӣ намекунанд | Delta sync имконнопазир, full sync гарон | OQ-MOB-2 — талаб ба endpoint-catalog |
| Conflict-и зиёд ҳангоми sync-и дер | Кори такрорӣ, норозигии корбар | Silent push + огоҳии "N pending" + resolver-и per-type |
| Гумшавии дастгоҳ бо кэши ҳассос | Leak | SQLCipher + secure storage + wipe-on-revoke |
| Дучандшавии schema-и validation (Dart ↔ TS) | Divergence | OQ-MOB-3 — shared schema/codegen |
| Push payload leak дар notification center | Confidentiality | Thin payload (ID-ҳо), муҳтаво баъд аз auth |
| Battery/data дар объект | Adoption паст | Compress, delta, foreground-only WS |

---

## 19. Open questions (Саволҳои кушода)

Ба [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md) илова шаванд:
- **OQ-MOB-1:** Оё BFF/gateway-и mobile лозим аст, ё `/api/v1/` бевосита кофист?
- **OQ-MOB-2:** Кадом endpoint-ҳо `updated_since`/cursor-и delta дастгирӣ мекунанд?
- **OQ-MOB-3:** Shared validation schema байни Dart-и mobile ва TS-и веб (codegen?).
- **OQ-MOB-4:** Оё дар оянда CRDT/merge-и мураккабтар лозим мешавад?
- **OQ-MOB-5:** Стратегияи фаза — Staff аввал ё Client аввал? (roadmap).
- **OQ-MOB-6:** Дастгирии tablet/rugged device дар объект?

---

## 20. Acceptance (Меъёри қабул — вақти ба фаза расидан)

Mobile "тайёр" ҳисобида мешавад, вақте:
1. Ду app (Staff, Client) ҳамон `/api/v1/` ва WebSocket-ро истифода мебаранд — backend-и нав нест.
2. Staff метавонад бе интернет ≥5 амали асосӣ (DailyReport, Task, StockMovement, сурат) иҷро
   кунад ва пас аз барқароршавӣ **бе duplicate ва бе гумшавии маълумот** sync шавад.
3. Conflict-и per-type тибқи §12 идора мешавад; money/stock ҳеҷ гоҳ merge/overwrite нашавад.
4. Push (alert + silent) кор мекунад ва tenant-safe аст.
5. Токенҳо дар secure storage; wipe-on-revoke кор мекунад; cross-tenant дар сервер манъ.
6. Ҳама mutation ба audit_log бо `source=mobile:*` меафтад.
7. Тестҳои §17 сабз; contract test бо OpenAPI мувофиқ.

---

**Марбут:** [`./ai-architecture.md`](./ai-architecture.md) ·
[`../04-architecture/realtime-architecture.md`](../04-architecture/realtime-architecture.md) ·
[`../04-architecture/integration-architecture.md`](../04-architecture/integration-architecture.md) ·
[`../12-roadmap/master-roadmap.md`](../12-roadmap/master-roadmap.md)
