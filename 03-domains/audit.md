# Audit — домени сабти амалиёт (Append-only Audit Log, tamper-evidence)

> Домени BuildHub Core — **дафтари append-only-и рӯйдодҳо (audit trail)**: кӣ, кай, аз куҷо, чӣ
> амалро иҷро кард, объекти чӣ тағйир ёфт ва арзиши кӯҳна/нав чӣ буд. Ин домен **манбаи ягонаи
> ҳақиқат (single source of truth) барои audit semantics** дар тамоми BuildHub аст — ҳамаи
> домейнҳои дигар ба ин ҳуҷҷат истинод мекунанд, на ба нусхаи худ.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English (ҳамон тавре дар код). Русӣ дар қавс
> ҷое ки фоиданок аст: (аудит), (журнал событий), (несомненность/целостность).

**Django app:** `audit` · **Layer:** cross-cutting / platform (болотар аз ҳама домейнҳо ба маънои
истеъмол, вале **вобаста танҳо ба `common`** — ниг. [../ARCHITECTURE_INDEX.md](../ARCHITECTURE_INDEX.md)
§Domain Dependency). Домейнҳои дигар ба `audit` **тавассути event/service layer** менависанд, на бо
`import` мустақими модел.

Ҳуҷҷатҳои алоқаманд:
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) §Audit
- Домейнҳои ҳамсоя (истеҳсолкунандагони рӯйдод) → Accounts → [./accounts-memberships.md](./accounts-memberships.md) · Companies → [./companies.md](./companies.md) · Payments → [./payments.md](./payments.md) · Contracts → [./contracts.md](./contracts.md) · Bookings → [./bookings.md](./bookings.md) · Approvals → [./approvals.md](./approvals.md) · Properties → [./properties.md](./properties.md) · Procurement → [./procurement.md](./procurement.md) · Warehouses/Inventory → [./warehouses-inventory.md](./warehouses-inventory.md) · Documents → [./documents.md](./documents.md) · Imports/Exports → [./imports-exports.md](./imports-exports.md)
- Rollҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Concurrency → [../04-architecture/concurrency-and-locking.md](../06-api/concurrency.md)
- Threats → [../08-security/threat-model.md](../08-security/threat-model.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md) · Reports → [../02-product/reports-catalog.md](../02-product/reports-catalog.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md), ADR-0009 (Audit) → [../14-decisions/ADR-0009-append-only-audit.md](../14-decisions/ADR-010-audit-log.md)

---

## 1. Purpose (Мақсад)

Домени **Audit** як **дафтари ягонаи append-only** нигоҳ медорад, ки барои ҳар амали
муҳими бизнесӣ ва амниятӣ як сатри **тағйирнопазир (immutable)** сабт мекунад: **actor**
(кӣ), **action** (чӣ кор), **entity** (болои чӣ), **old/new** (арзиши пеш/баъд), **context**
(company, branch, role, request_id, IP, user-agent, ts).

Ин домен ҷавобгӯ аст барои:
1. **Accountability (масъулиятшиносӣ)** — ба ҳар тағйир актор ва вақт баста мешавад.
2. **Forensics / investigation** — барқарорсозии тартиби воқеаҳо ҳангоми низоъ, тақаллуб ё хатои
   маълумот.
3. **Tamper-evidence (несомненность)** — ошкор кардани дасткорӣ бо занҷири hash (hash-chain).
4. **Compliance & дифоъ** — ҳуҷҷати ҳуқуқӣ ҳангоми баҳс дар бораи нарх, тахфиф, пардохт ё шартнома.
5. **Read/query API** — дастрасии танҳо-хондан бо permission `audit.view` барои админ/аудитор.

**Фарқияти муҳим — Audit Log ≠ Domain Event ≠ Application Log:**
- **Audit Log** — далели **бизнесӣ/ҳуқуқӣ**, append-only, дарозмуддат нигоҳ дошташуда, аз рӯи
  entity ва actor query-шаванда. Манбаи ҳақиқат: **ин файл**.
- **Domain Event** — паёми асинхронӣ барои ҳамоҳангсозии домейнҳо (ниг.
  [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)); гузаранда,
  метавонад дубора коркард шавад.
- **Application/System Log** (stdout, Sentry, request log) — техникӣ, debug, retention кӯтоҳ, дар
  audit_log нест.

---

## 2. Scope (Доира)

**In scope (MVP, Phase 1):**
- Модели `audit_log` (append-only) ва навиштани сатр аз ҳамаи домейнҳо тавассути service helper.
- Рӯйхати **амалҳои ҳатмии audit (mandatory audit actions)** — §5.2.
- **Immutability** дар сатҳи app + DB (trigger, revoked UPDATE/DELETE grant).
- **Tamper-evidence** тавассути per-company hash-chain (§14).
- **Query API** `GET /api/v1/audit/entries` бо filter ва permission `audit.view` (§9).
- **Retention policy** ва partitioning barnomarezi (§16, §5.6).
- Диффи `old/new` ҳамчун JSON бо **redaction** барои майдонҳои ҳассос (§5.4, §14).

**Out of scope (NOT MVP — ҷудо нигоҳ дошта мешавад):**
- **SIEM/ички интегратсия** (Splunk, ELK, Datadog) — export API мемонад ба future
  ([../13-future/](../13-future/)).
- **Real-time anomaly detection / UEBA** (AI) — фаза Intelligence.
- **Legal hold / WORM storage** (S3 Object Lock, immutable backup) — Assumption A-AUD-3 (§19).
- **Cross-tenant audit** (амали super-admin болои платформа) — сабт мешавад, вале дар **дафтари
  ҷудогонаи `platform_audit_log`** (super-admin), на дар table-и tenant. Ниг. §4, O-AUD-5.
- **Тағйири схемаи DB (DDL) audit** — тавассути migration history/infra, на ин домен.

---

## 3. Actors (Актёрҳо)

| Actor | Нақш дар audit | Дастрасӣ |
|-------|----------------|----------|
| **Any authenticated staff** | Producer — амалҳои ӯ сабт мешавад | навиштан — ғайримустақим (система менависад) |
| **Customer (portal)** | Producer — login/OTP, файлкушоӣ, амали portal | навиштан — ғайримустақим |
| **System / Celery task** | Producer — амали автоматӣ (expiry, penalty, scheduled export) | `actor=system`, `source=system` |
| **Company Admin / Owner** | Consumer — хондани audit-и ширкати худ | `audit.view` (scope=company) |
| **Auditor role** (Assumption A-AUD-1) | Consumer — танҳо хондани audit + export | `audit.view`, `audit.export` |
| **Super-admin (platform)** | Consumer — `platform_audit_log`, cross-tenant | ҷудо аз tenant, ниг. [./companies.md](./companies.md) |
| **Anonymous / failed login** | Producer — failed-login бе actor_user, вале бо IP/username кӯшишшуда | навиштан — ғайримустақим |

> **Қоида:** ягон actor (ҳатто Owner ё super-admin) наметавонад сатри audit-ро **таҳрир ё нест
> кунад** аз UI/API. Immutability истисно надорад (§5.5, §14).

---

## 4. Definitions (Таърифҳо)

Пурра дар [../GLOSSARY.md](../GLOSSARY.md); дар инҷо контекстӣ:

- **Audit entry (сатри аудит)** — як record дар `audit_log`, як амали ягона.
- **Actor (актор)** — субъекти иҷрокунанда: `user` (staff/customer) ё `system`.
- **Action** — рамзи амал бо формати `domain.action` (мисли permission), масалан
  `payments.payment_recorded`, `properties.unit_status_changed`.
- **Entity ref** — `(entity_type, entity_id)` — объекти зери таъсир, масалан `("Payment", 4821)`.
- **old / new** — snapshot-и JSON-и майдонҳои тағйирёфта **пеш** ва **баъд** (delta, на тамоми
  record ҳатман).
- **request_id** — UUID-и як HTTP request/WS message (correlation ID), барои пайваст кардани якчанд
  audit entry ба як амали корбар.
- **source** — канали пайдоиш: `web`, `mobile`, `api`, `system`, `import`, `admin`.
- **hash-chain** — занҷири `entry_hash = H(prev_hash || canonical(entry))` барои tamper-evidence
  (§14).
- **Tenant audit vs Platform audit** — `audit_log` дар доираи як Company (`company_id` ҳатмӣ);
  амали super-admin болои худи платформа → `platform_audit_log` (бе `company_id` ё `company_id`
  ҳамчун target). Ин ҳуҷҷат асосан `audit_log`-ро тавсиф мекунад.

---

## 5. Business rules & Data model (Қоидаҳо ва модели маълумот)

### 5.1. Модели `audit_log` — майдонҳо

`audit_log` — table-и марказӣ, append-only, per-tenant scoped бо `company_id`.

| Майдон | Type | Null | Тавзеҳ |
|--------|------|------|--------|
| `id` | BigInt / BigSerial PK | ✗ | ID-и пайдарпай (monotonic дар доираи partition) |
| `event_uuid` | UUID | ✗ | ID-и глобалӣ беназир (idempotency, deduplication) |
| `company_id` | FK→Company | ✗* | Tenant scope. `*` танҳо барои системии пеш аз tenant-resolve (масалан failed-login бе company) метавонад NULL — ниг. §12 |
| `branch_id` | FK→Branch | ✓ | Филиал агар амал branch-scoped бошад |
| `actor_type` | enum(`user`,`system`,`anonymous`) | ✗ | Навъи актор |
| `actor_user_id` | FK→User | ✓ | NULL агар `system`/`anonymous` |
| `actor_label` | varchar(255) | ✗ | Snapshot: "Ном Насаб (email/phone)" дар вақти амал (denormalized — корбар баъдтар нест/тағйир шавад ҳам мемонад) |
| `role_at_time` | varchar(64) | ✓ | Роли фаъоли актор ҳангоми амал (snapshot) |
| `action` | varchar(100) | ✗ | `domain.action`, ниг. §5.2 |
| `entity_type` | varchar(80) | ✓ | Мисол `Payment`, `Unit`, `Contract` |
| `entity_id` | varchar(64) | ✓ | ID (string барои дастгирии UUID/BigInt) |
| `entity_label` | varchar(255) | ✓ | Snapshot хондани одам: "Unit A-14, Bldg 3" |
| `old_values` | JSONB | ✓ | Delta пеш аз тағйир (redacted) |
| `new_values` | JSONB | ✓ | Delta баъд аз тағйир (redacted) |
| `reason` | text | ✓ | Сабаб/comment (ҳатмӣ барои баъзе амалҳо — §5.3) |
| `request_id` | UUID | ✓ | Correlation ID-и request |
| `ip_address` | inet | ✓ | IP-и клиент (X-Forwarded-For, trusted proxy) |
| `user_agent` | varchar(512) | ✓ | User-Agent |
| `source` | enum | ✗ | `web`/`mobile`/`api`/`system`/`import`/`admin` |
| `severity` | enum(`info`,`notice`,`warning`,`critical`) | ✗ | Default `info`; login/security → баландтар |
| `status` | enum(`success`,`failure`) | ✗ | Муваффақ/ноком (масалан failed-login=`failure`) |
| `prev_hash` | char(64) | ✓ | Hash-и сатри пешин дар занҷир (per-company) — §14 |
| `entry_hash` | char(64) | ✓ | Hash-и ин сатр — §14 |
| `created_at` | timestamptz | ✗ | Вақти сабт (server clock, UTC) — **partition key** |

**Индексҳо (пешниҳод):**
- `(company_id, entity_type, entity_id, created_at DESC)` — timeline-и як объект.
- `(company_id, actor_user_id, created_at DESC)` — фаъолияти як корбар.
- `(company_id, action, created_at DESC)` — филтр аз рӯи навъи амал.
- `GIN(new_values)` / `GIN(old_values)` — ҷустуҷӯи дохили JSON (интихобан, гарон).
- `(company_id, created_at)` — партишн + range scan.

**Мисоли JSON-и як entry:**
```json
{
  "event_uuid": "b2f0…",
  "company_id": 12,
  "actor_type": "user",
  "actor_user_id": 340,
  "actor_label": "Аҳмад Ҷӯраев (a.juraev@…)",
  "role_at_time": "sales_manager",
  "action": "properties.unit_status_changed",
  "entity_type": "Unit",
  "entity_id": "4821",
  "entity_label": "Unit A-14, Bldg 3, Sunrise",
  "old_values": {"status": "available"},
  "new_values": {"status": "booked", "booking_id": 771},
  "reason": null,
  "request_id": "9c1e…",
  "ip_address": "10.2.0.14",
  "source": "web",
  "severity": "notice",
  "status": "success",
  "prev_hash": "7ab…",
  "entry_hash": "c19…",
  "created_at": "2026-07-24T09:41:12Z"
}
```

### 5.2. Амалҳои ҲАТМИИ audit (mandatory audit actions)

Ҳар яке аз инҳо **бояд** як сатри `audit_log` тавлид кунад. Набудани сатр = нуқси critical.

| # | Action (`domain.action`) | Domain | old/new | Severity |
|---|--------------------------|--------|---------|----------|
| 1 | `accounts.login` | accounts | — | info |
| 2 | `accounts.login_failed` (failed-login) | accounts | кӯшиши username/phone, сабаб | warning |
| 3 | `accounts.logout` | accounts | — | info |
| 4 | `accounts.password_changed` / `password_reset` | accounts | — (арзиш ҳеҷ гоҳ навишта намешавад) | warning |
| 5 | `accounts.mfa_enabled` / `mfa_disabled` | accounts | — | warning |
| 6 | `accounts.permission_changed` (permission/role change) | accounts | old role/perms → new | critical |
| 7 | `accounts.membership_created` / `deactivated` | accounts | old→new | notice |
| 8 | `properties.price_changed` (price change) | properties | old price → new | critical |
| 9 | `properties.unit_status_changed` (unit status) | properties | old status → new | notice |
| 10 | `bookings.booking_created` / `expired` / `cancelled` | bookings | old→new | notice |
| 11 | `approvals.discount_requested` / `approved` / `rejected` (discount) | approvals | %/маблағ, reason | critical |
| 12 | `contracts.contract_signed` / `amended` / `terminated` | contracts | old→new | critical |
| 13 | `payments.payment_recorded` | payments | маблағ, plan/schedule | critical |
| 14 | `payments.refund_issued` (refund/reversal) | payments | сумма, сабаб (reason ҳатмӣ) | critical |
| 15 | `finance.expense_recorded` / `approved` (expense) | finance | сумма, категория | notice |
| 16 | `procurement.po_approved` (procurement approval) | procurement | PO, сумма | critical |
| 17 | `inventory.stock_adjusted` (stock adjustment) | warehouses-inventory | old qty → new qty, reason | critical |
| 18 | `*.deleted` / soft-delete (delete) — ҳар entity | ҳама | snapshot-и объект | warning |
| 19 | `imports.export_generated` (export) | imports-exports | filter, шумораи сатр, файл | notice |
| 20 | `documents.sensitive_file_accessed` (sensitive file access / signed-URL issued) | documents | file_id, тавассути кӣ | warning |
| 21 | `companies.settings_changed` (numbering, currency, tax) | companies | old→new | warning |

> Пуррагӣ ва рамзи дақиқи амалҳо → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md)
> ва [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md). Ин рӯйхат
> **minimum bar** аст, на маҳдудият — домейнҳо метавонанд бештар сабт кунанд.

### 5.3. `reason` ҳатмӣ (mandatory reason)

Барои амалҳои зерин майдони `reason` **ҳатмӣ** аст (валидатсия дар service layer, рад бо
`E_AUDIT_REASON_REQUIRED`): refund/reversal (#14), stock adjustment (#17), price change берун аз
қоидаи стандартӣ (#8), discount override (#11), delete/soft-delete (#18), contract termination
(#12).

### 5.4. old/new — қоидаҳо

- Танҳо **delta** (майдонҳои тағйирёфта), на тамоми record — сарфаи ҷой ва равшанӣ.
- Барои `create` → `old_values=null`, `new_values`=snapshot.
- Барои `delete` → `old_values`=snapshot, `new_values=null`.
- Майдонҳои ҳассос (password, token, OTP, card, signed-URL secret) **ҳеҷ гоҳ** дар old/new
  наменависанд — ба ҷои арзиш `"[REDACTED]"` (§14).
- Money → ҳамчун string Decimal + currency (`"1500.00 TJS"`), НЕ float (мувофиқи қарори Money,
  ниг. [../DECISIONS.md](../DECISIONS.md)).

### 5.5. Immutability (тағйирнопазирӣ) — invariant

- **INV-AUD-1:** `audit_log` танҳо **INSERT** мепазирад. UPDATE ва DELETE **манъи қатъӣ**.
- **INV-AUD-2:** `created_at`, `entry_hash`, `prev_hash` баъд аз insert тағйир намешаванд.
- **INV-AUD-3:** ҳеҷ FK cascade delete набояд ба `audit_log` расад — сатрҳо ҳатто баъд аз нест
  шудани entity/user мемонанд (барои ҳамин `actor_label`/`entity_label` denormalized аст).
- Иҷро: DB-level trigger `BEFORE UPDATE OR DELETE → RAISE EXCEPTION`; role-и app **бе** UPDATE/DELETE
  grant болои `audit_log` (§14).

Invariant-ҳо ба таври марказӣ → [../05-data/invariants.md](../05-data/invariants.md).

### 5.6. Partitioning (§ниг. 16 Performance)

`audit_log` **PARTITION BY RANGE (created_at)** — партишни моҳона (monthly). Партишни навбатӣ
пешакӣ (Celery Beat, §10) сохта мешавад. Партишнҳои кӯҳна баъд аз retention (§16) detach ва ба
archive кӯчонида мешаванд.

### 5.7. Numbering / sequence

`id` BigSerial монотонӣ; барои hash-chain тартиб муҳим аст — дар доираи як `company_id` тартиби
занҷир аз рӯи `id` муайян мешавад (не `created_at`, ки метавонад дубора шавад).

---

## 6. Workflow (Ҷараён)

### 6.1. Навиштани як audit entry (write path)

```
Domain service иҷрои амал (дар як DB transaction)
        │  (booking, payment, status change …)
        ▼
audit.record(action, entity, old, new, reason, ctx)   ← service helper, НЕ import модел
        │
        ├─ ctx аз request middleware: company, branch, actor, role, request_id, ip, ua, source
        ├─ redaction-и майдонҳои ҳассос
        ├─ ҳисоби prev_hash (охирин entry-и ҳамин company) + entry_hash
        ▼
INSERT INTO audit_log (…)   ← ҲАМОН transaction-и амали бизнесӣ (atomic)
```

**Қоидаи муҳим (atomicity):** сабти audit дар **ҳамон транзаксия**-и амали бизнесӣ иҷро мешавад.
Агар амали бизнесӣ rollback шавад, audit ҳам rollback (ягон "phantom" entry намемонад). Ва
баръакс — агар audit insert ноком шавад, амал ҳам rad мешавад (fail-closed) барои амалҳои critical
(§13).

### 6.2. Failed-login (истисно)

Failed-login **берун** аз транзаксияи бизнесӣ (чун login ноком) сабт мешавад, бо `actor_type` =
`anonymous`/`user`, `status=failure`, кӯшиши username/phone, IP. Ин барои brute-force detection
(rate-limit) истифода мешавад — ниг. [./accounts-memberships.md](./accounts-memberships.md).

### 6.3. Хондан (read path) — §9.

---

## 7. Permissions (Дастрасӣ)

| Амал | Permission | Scope |
|------|-----------|-------|
| Хондани audit-и ширкат | `audit.view` | company |
| Филтр аз рӯи actor/entity | `audit.view` | company/branch |
| Export-и audit (CSV/JSON) | `audit.export` | company |
| Санҷиши tamper-evidence (verify chain) | `audit.verify` | company (admin/auditor) |
| Навиштани audit | — (система, ягон корбар мустақим наметавонад) | — |
| Тағйир/нест | **манъ барои ҳама** (INV-AUD-1) | — |

Матни расмии permission-ҳо → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).
Нақшҳо → [../02-product/user-roles.md](../02-product/user-roles.md). Пешфарз: `audit.view`
танҳо ба Owner/Company Admin ва Auditor (A-AUD-1); Sales/Finance ба **default НЕ** (audit
метавонад маълумоти ҳассоси кросс-департамент дошта бошад).

---

## 8. Events (Рӯйдодҳо)

`audit` домен **истеъмолкунандаи** рӯйдод аст, на истеҳсолкунандаи домейнӣ:

- Ду усули навиштан: (а) **inline** — service мустақим `audit.record(...)`-ро дар транзаксия ҷеғ
  мезанад (барои critical actions — atomic); (б) **event listener** — audit ба domain event-ҳо
  (масалан `PaymentRecorded`, `UnitStatusChanged`) обуна шуда, entry менависад (барои notice/info
  actions).
- **Assumption A-AUD-2:** барои амалҳои critical (payment/refund/discount/contract/permission) усули
  (а) inline истифода мешавад — то event drop/lag боиси набудани audit нашавад. Барои info-level —
  усули (б) қобили қабул.
- `audit` худаш ягон domain event нашр намекунад (то давр/loop наравад).

Меъмории event → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md);
WS (масалан stream-и real-time барои admin dashboard — future) →
[../06-api/websocket-events.md](../06-api/websocket-events.md).

---

## 9. API

Базавӣ: `/api/v1/` , unified error envelope, pagination — ниг.
[../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md),
[../06-api/errors.md](../06-api/errors.md).

| Method | Endpoint | Permission | Тавзеҳ |
|--------|----------|-----------|--------|
| `GET` | `/api/v1/audit/entries` | `audit.view` | Рӯйхат бо филтр + cursor pagination |
| `GET` | `/api/v1/audit/entries/{id}` | `audit.view` | Як entry (full old/new) |
| `GET` | `/api/v1/audit/entities/{type}/{id}/history` | `audit.view` | Timeline-и як объект |
| `POST` | `/api/v1/audit/export` | `audit.export` | Async export → Celery, натиҷа файли signed-URL |
| `POST` | `/api/v1/audit/verify` | `audit.verify` | Санҷиши hash-chain дар бозаи муайян |

**Query filters** (`GET /audit/entries`): `actor_user_id`, `action`, `entity_type`, `entity_id`,
`severity`, `status`, `source`, `date_from`, `date_to`, `q` (matn дар actor_label/entity_label).

**Қоидаҳо:**
- **Танҳо GET/POST(export/verify)** — ягон `PATCH`/`PUT`/`DELETE` вуҷуд надорад (immutability дар
  сатҳи API).
- Ҳамаи query ба таври **қатъӣ** бо `company_id`-и tenant scope мешаванд (TenantScopedManager) —
  cross-tenant read = CRITICAL, манъ.
- Pagination — **cursor-based** (на offset), чун table калон ва append-only; cursor аз рӯи
  `(created_at, id)`.
- `POST /export` **audit-и худро** тавлид мекунад (#19 export) — экспортгирандаи audit худ log
  мешавад (meta-audit).

**Namunаи ҷавоб (`GET /audit/entries`):**
```json
{
  "results": [ { "id": 90231, "action": "payments.refund_issued",
    "actor_label": "…", "entity_type": "Payment", "entity_id": "4821",
    "old_values": {"amount": "1500.00 TJS"}, "new_values": {"reversed": true},
    "reason": "хатои duplicate", "created_at": "2026-07-24T…", "severity": "critical" } ],
  "next_cursor": "eyJ…", "has_more": true
}
```

---

## 10. Scheduled tasks (Celery Beat)

- **`audit.create_next_partition`** — моҳона, партишни моҳи оянда пешакӣ месозад (§5.6).
- **`audit.archive_expired_partitions`** — детач ва кӯчонидани партишни аз retention гузашта ба
  cold storage (§16).
- **`audit.verify_chain_daily`** — санҷиши tamper-evidence барои ҳар company (§14), ҳангоми
  номувофиқат → alert critical + `severity=critical` entry дар `platform_audit_log`.
- **`audit.expire_export_files`** — нест кардани файли export-и муваққатӣ баъд аз TTL (signed-URL).

---

## 11. Validation (Валидатсия)

- `action` бояд ба формати `^[a-z_]+\.[a-z_]+$` мувофиқ бошад ва дар registry-и амалҳо ҷой дошта
  бошад (номаълум → рад, то typo silent нашавад).
- `company_id` ҳатмӣ ба ғайр аз системии пеш-аз-tenant (§5.1 note).
- `reason` ҳатмӣ барои амалҳои §5.3.
- `old_values`/`new_values` бояд JSON-и валид ва **redacted** бошанд (майдони ҳассос → `[REDACTED]`).
- Money дар old/new → string Decimal + currency, НЕ float (валидатор).
- Ҳаҷми `old/new` маҳдуд (масалан ≤ 32 KB ҳар кадом) — snapshot-и азим (blob/файл) сабт намешавад,
  танҳо reference.

---

## 12. Edge cases (Ҳолатҳои канорӣ)

- **Actor нест шуд** — корбар баъд аз амал deactivate/delete шуд: entry мемонад, `actor_label`
  snapshot медиҳад (INV-AUD-3).
- **Entity нест шуд** — soft-delete/hard-delete баъдӣ ба audit таъсир намекунад; `entity_label`
  snapshot.
- **Failed-login бе company** — `company_id` метавонад NULL бошад то tenant муайян нашавад; чунин
  сатрҳо дар партишни махсус/`company_id IS NULL` ва барои админи платформа дида мешаванд.
- **System action** — `actor_type=system`, `actor_user_id=null`, `source=system`.
- **Bulk operation** (Excel import 5000 сатр) — як audit entry-и summary (#19 import) + counter,
  на 5000 сатр; вале тағйири status/price-и ҳар unit ки муҳим аст → entry-и алоҳида (тавозун байни
  ҳаҷм ва пуррагӣ; ниг. §18 Risk).
- **Retry / idempotency** — `event_uuid` беназир; retry-и ҳамон амал entry-и дубора насозад
  (unique constraint).
- **Clock skew** — `created_at` аз server clock (UTC), на клиент — то тартиби занҷир вайрон нашавад.
- **Транзаксия rollback** — audit inline rollback мешавад (§6.1), phantom намемонад.

---

## 13. Failure scenarios (Сенарияҳои нокомӣ)

| Сенария | Рафтор |
|---------|--------|
| Audit insert ноком (DB error) ҳангоми амали **critical** | **Fail-closed** — тамоми транзаксия rad, амал иҷро намешавад (беҳтар аст амал нашавад, аз он ки бе далел шавад) |
| Audit insert ноком ҳангоми амали **info** (event listener) | Fail-open + alert — амал мемонад, ноком дар system log + retry; Open Q O-AUD-4 |
| Partition-и моҳи ҷорӣ нест | INSERT ноком → критикӣ; Beat бояд пешакӣ сохта бошад; fallback: default partition |
| Hash-chain занҷир кандашуда (verify ноком) | Alert critical, тафтишот; сатрҳо **нест намешаванд** — эҳтимоли дасткорӣ ё bug |
| Export-и азим (миллион сатр) | Async Celery, streaming, chunked; UI танҳо signed-URL мегирад |
| Redaction bug — маълумоти ҳассос дар old/new афтод | Incident; вале сатр immutable — наметавон таҳрир кард; ниг. §18 Risk R-AUD-2 ва O-AUD-3 |

---

## 14. Security (Амният)

- **Immutability дар ду сатҳ:**
  1. **App:** ягон code path UPDATE/DELETE-и `audit_log` надорад; ORM manager танҳо `create`.
  2. **DB:** role-и application бе `UPDATE`/`DELETE` grant болои `audit_log`; trigger
     `BEFORE UPDATE OR DELETE → RAISE EXCEPTION`. Migration/DDL аз рӯи role-и алоҳида.
- **Tamper-evidence (hash-chain):** `entry_hash = SHA-256( prev_hash || canonical_json(entry_core) )`
  дар доираи ҳар `company_id`. `entry_core` = майдонҳои муҳим (action, entity, old, new, actor,
  created_at). Ҳар кас сатрро тағйир диҳад — `entry_hash` вайрон, занҷири минбаъда номувофиқ.
  `audit.verify` (§9) ва task-и рӯзона (§10) занҷирро санҷанд.
  - *Trade-off:* hash-chain дасткориро **ошкор** мекунад, вале **пешгирӣ** намекунад ба таври мутлақ
    агар ҳамла ба DB-и асосӣ + backup дастрасии комил дошта бошад. Барои пешгирии қавитар → WORM/
    external anchoring (Assumption A-AUD-3, future).
- **Redaction:** password, OTP, token, refresh JWT, card, signed-URL secret **ҳеҷ гоҳ** дар audit;
  allow-list-и майдонҳо барои ҳар entity_type беҳтар аз deny-list.
- **PII:** IP, user_agent, phone/email PII-и харидор — дастрасӣ танҳо бо `audit.view`; export log
  мешавад (#19). Retention PII → §16 ва O-AUD-2.
- **Cross-tenant:** query қатъан scoped (§9). Super-admin амали худ дар `platform_audit_log`, на дар
  tenant.
- **Access to audit is itself audited:** export ва verify → entry-и худ (meta-audit) то "кӣ ба
  audit нигоҳ кард" маълум бошад.
- Threat model пурра → [../08-security/threat-model.md](../08-security/threat-model.md).

**Decision — Append-only + hash-chain (ADR-0009):**
- **Rationale:** audit-и ҳуқуқӣ бояд ба тағйир муқовимат кунад; hash-chain far ошкори арзон медиҳад.
- **Trade-off:** ҳисоби `prev_hash` навиштанро каме секвенсиалӣ мекунад (per-company lock/latest) —
  overhead-и хурд.
- **Risk:** contention-и hot company (навиштани зиёд ба як company) → §16 mitigation.
- **Alternative:** (1) UPDATE-и оддӣ бе immutability — рад (audit беарзиш); (2) фақат DB trigger бе
  hash — рад (дасткории DB-admin ошкор намешавад); (3) blockchain/external notarization — рад барои
  MVP (аз ҳад зиёд, future).

---

## 15. Audit (Худи audit-и ин домен)

Ин домен худаш манбаи audit аст, вале амалҳои болои худи система низ сабт мешаванд:
- `audit.export` → entry (#19).
- `audit.verify` → entry (кӣ верификатсия кард).
- Тағйири retention/settings-и audit (агар аз UI) → `companies.settings_changed`.
- Дастрасии super-admin ба audit-и tenant (support) → `platform_audit_log` + entry дар tenant
  (transparency). Ниг. [./support.md](./support.md).

---

## 16. Performance (Иҷроиш)

- **Partitioning** — `PARTITION BY RANGE(created_at)` моҳона (§5.6). Query бо `date_from/date_to`
  партишн-pruning мегирад; index-и `(company_id, entity_type, entity_id, created_at DESC)` барои
  timeline.
- **Write throughput** — навиштан append (INSERT) арзон; hash-chain per-company `latest` cache дар
  Redis барои коҳиши lookup; агар contention-и hot company → батчинг ё занҷири per-(company,day)
  (Open Q O-AUD-1).
- **Async барои non-critical** — event listener + Celery то write path-и бизнес суст нашавад
  (танҳо барои info-level; critical inline).
- **Read** — cursor pagination, ҳеҷ гоҳ `COUNT(*)`-и пурра болои table-и азим (тахминӣ ё
  партишн-охирин).
- **Archive** — партишни аз retention гузашта detach → cold storage (S3/Parquet) — table-и фаъол
  хурд мемонад.
- **Retention (нигоҳдорӣ):**
  - **Assumption A-AUD-4:** audit-и молиявӣ/ҳуқуқӣ (payment/contract/discount/refund) — **≥ 7 сол**
    (талаботи муҳосибавӣ/ҳуқуқии эҳтимолӣ, TJ — тасдиқ лозим, O-AUD-2).
  - Audit-и амниятӣ (login/permission) — **≥ 1 сол** hot, баъд archive.
  - Info-level (view/minor) — метавонад кӯтоҳтар.
  - Дар давраи retention сатр **нест намешавад**; баъд аз archive аз table-и фаъол мебарояд, вале
    дар cold storage мемонад (то ҳадди retention-и ҳуқуқӣ).

---

## 17. Testing (Санҷиш)

- **Immutability:** тест ки UPDATE/DELETE-и `audit_log` (аз ORM ва raw SQL бо role-и app) exception
  медиҳад.
- **Atomicity:** амали бизнесӣ rollback → ягон audit entry намемонад; audit insert ноком (critical)
  → амал rad (fail-closed).
- **Mandatory actions:** барои ҳар яке аз 21 амали §5.2 тест ки entry бо майдонҳои дуруст сохта
  мешавад (parametrized).
- **Redaction:** password/OTP/token ҳеҷ гоҳ дар old/new (тест бо fixture-и ҳассос).
- **Hash-chain:** тести verify — занҷири солим `ok`; сатри дастӣ иваз/ҳазфшуда → verify `fail` дар
  ҳамон нуқта.
- **Tenant isolation:** корбари company A натавонад audit-и company B-ро бинад (403/натиҷаи холӣ).
- **Reason required:** refund/adjustment/delete бе reason → `E_AUDIT_REASON_REQUIRED`.
- **Partition:** insert ба моҳи нав партишни дуруст меравад; Beat партишн месозад.

Стратегияи умумӣ → [../11-quality/](../11-quality/).

---

## 18. Risks (Хатарҳо)

| ID | Хатар | Таъсир | Mitigation |
|----|-------|--------|-----------|
| R-AUD-1 | Набудани audit барои амали critical (developer фаромӯш кард) | Холигии ҳуқуқӣ | Registry-и mandatory actions + тести parametrized + code review checklist; fail-closed |
| R-AUD-2 | Redaction bug — PII/secret ба audit-и immutable афтод, наметавон нест кард | F346 leak доимӣ | Allow-list redaction, security test, encryption-at-rest; incident: crypto-shred/архив; O-AUD-3 |
| R-AUD-3 | Ҳаҷми азим (bulk import) audit-ро варам мекунад | Хароҷот/суст | Summary entry барои bulk, партишн, archive |
| R-AUD-4 | Hash-chain contention дар hot company | Latency-и навиштан | Redis latest cache, батчинг, per-day chain (O-AUD-1) |
| R-AUD-5 | DB-admin бо дастрасии комил hash-ро дубора ҳисоб мекунад | Дасткории ошкорнашаванда | Separation of duties, external anchor (future A-AUD-3), backup immutable |
| R-AUD-6 | Retention нодуруст — маҳви пеш аз мӯҳлати ҳуқуқӣ | Хатари ҳуқуқӣ | Retention policy пеш аз ҳазф verify; archive пеш аз detach |

---

## 19. Open questions & Assumptions

**Assumptions (ниг. [../ASSUMPTIONS.md](../ASSUMPTIONS.md)):**
- **A-AUD-1:** Роли ҷудогонаи "Auditor" (танҳо-хондани audit) вуҷуд дорад — тасдиқ лозим.
- **A-AUD-2:** Critical actions inline (atomic) log мешаванд, info-level тавассути event listener.
- **A-AUD-3:** WORM/external anchoring дар MVP нест — hash-chain дохилӣ кофӣ.
- **A-AUD-4:** Retention-и молиявӣ ≥ 7 сол, амниятӣ ≥ 1 сол (пешфарзи корӣ).

**Open questions (ниг. [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):**
- **O-AUD-1:** Занҷири hash per-company ё per-(company,day)? (contention vs verify granularity).
- **O-AUD-2:** Мӯҳлати дақиқи retention аз рӯи қонуни TJ (муҳосиба/PII) — тасдиқи ҳуқуқӣ.
- **O-AUD-3:** Роҳи ислоҳи PII-и тасодуфан logshuda дар table-и immutable (crypto-shred vs redaction
  партишн)?
- **O-AUD-4:** Барои info-level audit fail-open қобили қабул аст ё бояд ба dead-letter равад?
- **O-AUD-5:** Super-admin cross-tenant audit — table-и алоҳида `platform_audit_log` тасдиқ шавад.
- **O-AUD-6:** Оё харидор (customer) дар portal ҳаққи дидани audit-и амали худ (пардохт/ҳуҷҷат)-ро
  дорад (transparency)?

---

## 20. Acceptance criteria (Меъёрҳои қабул)

- [ ] Модели `audit_log` бо ҳамаи майдонҳои §5.1 ва партишни моҳона (§5.6).
- [ ] UPDATE/DELETE-и `audit_log` дар сатҳи app **ва** DB (trigger + grant) манъ; тест сабз (§17).
- [ ] Ҳар яке аз 21 амали ҳатмии §5.2 entry-и дуруст тавлид мекунад (тести parametrized).
- [ ] Audit-и critical **atomic** бо транзаксияи бизнесӣ; rollback → ягон entry намемонад;
      insert-и ноком → амал rad (fail-closed).
- [ ] `reason` барои refund/adjustment/price-override/discount/delete/termination ҳатмӣ.
- [ ] Redaction — password/OTP/token/card ҳеҷ гоҳ дар old/new (security test).
- [ ] Hash-chain сохта мешавад; `audit.verify` занҷири вайроншударо ошкор мекунад; task-и рӯзона
      фаъол.
- [ ] `GET /api/v1/audit/*` бо `audit.view`, cursor pagination, tenant-scoped қатъӣ; ягон
      write endpoint нест.
- [ ] Export async (Celery) бо `audit.export`, худ log мешавад (#19); файл signed-URL + TTL.
- [ ] Retention policy ҳуҷҷатӣ ва пеш аз ҳазф verify; archive пеш аз detach.
- [ ] Cross-tenant read имконнопазир (тести isolation).

---

*Ин файл манбаи ягонаи ҳақиқат барои **audit semantics**-и BuildHub аст. Дигар домейнҳо
ба ин ҷо истинод мекунанд, на нусхаи худро тавсиф. Тағйирот → CHANGELOG + ADR-0009.*
