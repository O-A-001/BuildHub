# Phase 2 — Property Inventory (Инвентаризатсияи амволи ғайриманқул)

> **Roadmap phase.** Ин ҳуҷҷат нақшаи иҷроии (delivery plan) домени
> [`properties`](../03-domains/properties.md) аст: иерархияи
> **Project → Building → Block → Entrance (подъезд) → Floor → Unit**, нархгузорӣ
> (pricing), **Chessboard (шахматка)** ва **Excel import**.
> Ин ҷо **чӣ, бо кадом тартиб ва бо кадом критерияи қабул** сохта мешавад — на
> тавсифи домен (он дар [properties.md](../03-domains/properties.md)).
>
> Истилоҳ → [GLOSSARY](../GLOSSARY.md) · Қарорҳо → [DECISIONS](../DECISIONS.md) ·
> Assumptions → [ASSUMPTIONS](../ASSUMPTIONS.md) · Open Q → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

| | |
|---|---|
| **Phase** | 2 — Property Inventory |
| **Status** | Draft · v0.1 |
| **Марҳилаи маҳсулот** | Phase 1 (Core) — ин домен яке аз блокҳои асосии MVP аст |
| **Domain (app)** | [`properties`](../03-domains/properties.md) |
| **Depends on** | Phase 1 (Foundation): Company/Tenant, Users, RBAC, Audit |
| **Blocks** | Phase 3 (CRM/Leads), Phase 4 (Bookings/Sales) — онҳо ба Unit ниёз доранд |

---

## 1. Objective (Ҳадаф)

Дар охири ин phase ширкат (Tenant) метавонад:

1. **Сохтани сохтори физикии амвол** — Project → Building → Block → Entrance →
   Floor → Unit, бо валидацияи тартиб ва tenant isolation.
2. **Нархгузорӣ кардани воҳидҳо** — base price per m² (нархи базавии м²), approved
   price (нархи тасдиқшуда), price history, currency-aware (TJS default, USD).
3. **Кор бо Chessboard (шахматка)** — намоиши matrix-и воҳидҳо аз рӯи
   этаж/подъезд бо ранги ҳолат, филтр ва bulk-амалиёт.
4. **Ворид кардани воҳидҳо аз Excel** — оммавӣ (bulk), бо dry-run validation.
5. **Нашр ба Public catalog** (read-model) — фақат воҳидҳои `is_published`.

**Натиҷаи асосӣ (outcome):** Sales-команда асбоби кории асосии худ — Chessboard бо
воҳидҳои нархгузоришуда — дорад, ва домени Sales (Phase 4) объекти воқеӣ барои
booking/contract пайдо мекунад.

**Метрикаи муваффақият (Assumption A-RM2-1, тасдиқ дар product):**
- Import-и 1000 воҳид дар < 60 сония (p95), бо гузориши хатоҳо.
- Chessboard-и building-и 300 воҳида < 500ms (p95) бор мешавад
  (ниг. [indexing-strategy](../05-data/indexing-strategy.md)).

---

## 2. Scope (Доираи phase)

Ин phase **фақат домени `properties`** аст. Ба chunk-ҳои хурд (mini-releases R1…R5)
ҷудо шудааст — ҳар кадом мустақилона deploy ва тест мешавад:

| Release | Ном | Мазмуни асосӣ |
|---|---|---|
| **R1** | Hierarchy CRUD | Project, Building, Block, Entrance, Floor, Unit — CRUD + tenant scope |
| **R2** | Pricing | base/approved price, price history, currency, bulk-price |
| **R3** | Status & Publish | `unit_status` lifecycle (staff-part), hold/release, publish/unpublish |
| **R4** | Chessboard | matrix read API + summary + филтрҳо + bulk-status + realtime refresh |
| **R5** | Excel import | template, upload → dry-run → commit, error report |

> **Тартиб (rationale):** R1 асос аст (бе иерархия чизе нест). R2 ба R1 такя мекунад.
> R3 status-ро ҷорӣ мекунад, ки R4 (Chessboard ранги ҳолат) ва Phase 4 (Sales) ба он
> ниёз доранд. R5 охирин, чунки import ба схемаи мукаммали R1–R3 такя мекунад.
> **Trade-off:** R4-ро пеш аз R5 — Chessboard арзиши демо-и барвақт медиҳад, ҳарчанд
> воридкунии оммавӣ то R5 дастӣ аст. **Alternative (рад шуд):** import аввал — вале
> бе schema-и мукаммал import re-work талаб мекард.

---

## 3. Out of scope (Берун аз доира — ҷудо нигоҳ дор)

- **Booking / Contract / Sale** худашон → домени [sales](../03-domains/bookings.md),
  [contracts](../03-domains/contracts.md); Phase 4. Ин ҷо танҳо **точки интеграции**:
  Unit event-ҳо (`unit.published`, `unit.price_changed`) ва status transitions, ки
  Sales trigger мекунад (T2–T7 дар [status-transitions](../05-data/status-transitions.md#unit)).
- **Discount approval** → [approvals](../03-domains/approvals.md) +
  [discount-approval workflow](../07-workflows/discount-approval.md). Ин ҷо танҳо
  `approved_price` майдон.
- **CRM (Lead/Client/Customer)** → [crm](../03-domains/crm.md), Phase 3.
- **Payment schedule / Payment / Receipt** → [finance](../03-domains/finance.md),
  [payments](../03-domains/payments.md).
- **Public catalog UI** (public-website) — ин ҷо танҳо **read-API/projection**;
  худи сайт → Phase 6 (Portal/Public). Endpoint `GET /public/{companySlug}/units`
  сохта мешавад, вале UI не.
- **BIM, Digital Twin, interactive 3D-plan, cadastral integration** → [13-future](../13-future/).
  Ин ҷо танҳо placeholder-майдонҳо (`plan_polygon jsonb`, `cadastral_number`) — бе логика.
- **Мортгейҷ, банк, суғурта** — NOT MVP.

---

## 4. Dependencies (Вобастагиҳо)

**Пеш аз оғоз (hard, аз Phase 1):**

| Вобастагӣ | Манбаъ | Барои чӣ |
|---|---|---|
| Company / Tenant + `company_id` | [companies](../03-domains/companies.md), [INV-001](../05-data/invariants.md) | ҳар сатр company-scoped |
| Tenant middleware + `TenantScopedManager` | [authorization](../06-api/authorization.md) | isolation |
| Users / Membership / RBAC | [accounts-memberships](../03-domains/accounts-memberships.md), [permissions-matrix](../02-product/permissions-matrix.md) | иҷозатҳо `properties.*` |
| Audit log (append-only) | [audit](../03-domains/audit.md) | сабти CRUD/price/publish |
| Error envelope + pagination | [errors](../06-api/errors.md), [pagination-filtering](../06-api/pagination-filtering.md) | API-и ягона |
| Optimistic locking (`row_version`) + Idempotency-Key | [concurrency](../06-api/concurrency.md), [idempotency](../06-api/idempotency.md) | bulk/hold/publish |

**Дохилӣ (байни release-ҳо):** R2→R1, R3→R1, R4→R2+R3, R5→R1+R2+R3.

**Инфрасохт:** PostgreSQL, Redis (cache + Channels), Celery + Beat (import, reconciliation),
S3/MinIO (файли Excel + план) — ниг. [10-infrastructure](../10-infrastructure/).

---

## 5. Deliverables (Маҳсулоти таҳвилшаванда)

| # | Deliverable | Release | Тип |
|---|---|---|---|
| D1 | `properties` Django app + models (6 сатҳ иерархия + Unit) | R1 | Backend |
| D2 | CRUD API + serializers + tenant-scoped managers | R1 | Backend |
| D3 | Pricing model (`unit_price`, `price_history`) + service | R2 | Backend |
| D4 | `UnitStatusService` (ягона нуқтаи навиштани `status`) | R3 | Backend |
| D5 | Chessboard read-model + cache + `/chessboard` API | R4 | Backend |
| D6 | Domain events (`unit.*`) + WebSocket push | R4 | Backend |
| D7 | Excel import pipeline (Celery task, template, error report) | R5 | Backend |
| D8 | Web-dashboard: Project/Building tree + Unit CRUD forms | R1–R3 | Frontend |
| D9 | Web-dashboard: Chessboard component (grid, ранг, bulk toolbar) | R4 | Frontend |
| D10 | Web-dashboard: Import wizard (upload → preview → commit) | R5 | Frontend |
| D11 | OpenAPI spec (drf-spectacular) барои ҳама endpoint | R1–R5 | Docs/API |
| D12 | Seed/fixtures + Excel template намунавӣ | R5 | QA/Docs |

---

## 6. Database changes (Тағйироти пойгоҳи додаҳо)

> Схемаи каноникӣ → [entity-catalog / data-model-overview](../05-data/data-model-overview.md)
> ва [properties domain §6](../03-domains/properties.md). Ин ҷо **танҳо migration-ҳо аз
> рӯи release**. Ҳар jadval: `company_id NOT NULL FK→company`, `id`, timestamps,
> `row_version int`, `is_deleted bool` (soft-delete), composite `UNIQUE(company_id, id)`
> (ниг. [INV-001](../05-data/invariants.md)).

### R1 — Иерархия

```
project(company_id, id, name, code, status, address, currency_default, is_published, ...)
building(company_id, id, project_id, name, code, floors_count, ...)
block(company_id, id, building_id, name, code, ...)            -- optional layer (D-2)
entrance(company_id, id, block_id NULLABLE, building_id, number, ...)
floor(company_id, id, entrance_id, number int, name, ...)
unit(company_id, id, floor_id, entrance_id, building_id, project_id,   -- denormalized parents
     code, unit_type, area_total numeric(10,2), rooms int,
     status unit_status DEFAULT 'draft', is_published bool DEFAULT false,
     plan_polygon jsonb NULL, cadastral_number varchar NULL, ...)
```

- **Denormalized parent FKs дар `unit`** (`building_id`, `project_id`) — барои филтр/Chessboard
  бе join-и чуқур. **Rationale:** performance; **Trade-off:** бояд ҳамоҳанг нигоҳ дошта шаванд
  (service guard + DB check). **Alternative (рад):** фақат `floor_id` — join-ҳои гарон.
- **Composite FK** `(company_id, floor_id)→floor(company_id,id)` ва ғ. — кафолати same-tenant
  ([INV-001 L1/L2](../05-data/invariants.md)).
- Индексҳо: `unit(company_id, building_id, status)`, `unit(company_id, floor_id)`,
  partial `unit(company_id) WHERE is_published` — ниг. [indexing-strategy](../05-data/indexing-strategy.md).

### R2 — Нарх

```
unit_price(company_id, id, unit_id, base_price_per_m2 numeric(18,2), currency char(3),
           approved_price numeric(18,2) NULL, is_current bool, valid_from, ...)
price_history(company_id, id, unit_id, old_base, new_base, old_approved, new_approved,
              currency, changed_by, reason, request_id, changed_at)  -- append-only
```
- Пул **Decimal**, ҳаргиз float ([DECISIONS: Money](../DECISIONS.md)). `numeric(18,2)`.
- `price_history` append-only (ledger-like); коррексия = сатри нав, на UPDATE.

### R3 — Status
- Enum `unit_status`: `draft → available → reserved → contracted → sold`, плюс `blocked`,
  `cancelled` (ниг. [status-transitions §Unit](../05-data/status-transitions.md)).
- `unit.status` denormalized (Decision D-1) + reconciliation job.
- Partial unique барои hold: як hold-и фаъол → `unit_hold(company_id, unit_id, ...) WHERE released_at IS NULL`.

### R4 — Chessboard
- Схемаи нав нест — read-model аз `unit` + `floor` + `entrance`. Материализатсия ихтиёрӣ
  (Redis cache key `chessboard:{company}:{building}`), invalidation дар event.

### R5 — Import
- `import_job(company_id, id, type, status, file_key, total, ok, failed, error_report_key, ...)`
  (муштарак бо [imports-exports](../03-domains/imports-exports.md)). Idempotency-Key барои re-upload.

> Migration-ҳо additive/backward-compatible; тартиб → [migration-strategy](../05-data/migration-strategy.md).

---

## 7. APIs

> Манбаи ягона → [endpoint-catalog §5 Properties](../06-api/endpoint-catalog.md#5-properties).
> Ин ҷо танҳо тақсимот аз рӯи release. Ҳама `/api/v1/`, RBAC `properties.*`,
> unsafe repeatable → `Idempotency-Key` (✅), mutate → `row_version`.

| Release | Endpoints (намунаҳои асосӣ) |
|---|---|
| **R1** | `GET/POST /projects`, `GET/PATCH/DELETE /projects/{id}`, `.../buildings`, `POST /buildings`, `POST /blocks`, `POST /entrances`, `POST /floors`, `GET/POST /units`, `GET/PATCH/DELETE /units/{id}` |
| **R2** | `GET /units/{id}/price-history`, `PUT /units/{id}/price`, `POST /units/bulk-price` ✅ |
| **R3** | `POST /units/{id}/hold` ✅, `/release` ✅, `/publish` ✅, `/unpublish` ✅, `POST /units/bulk-status` ✅ |
| **R4** | `GET /chessboard` (filter: buildingId, blockId, status), `GET /chessboard/summary` |
| **R5** | `POST /imports` (type=units) → `202`, `GET /imports/{id}` (progress/error report), `GET /imports/template?type=units` |
| Public | `GET /public/{companySlug}/units`, `GET /public/{companySlug}/units/{id}` (read-only projection) |

**Errors** → [errors.md](../06-api/errors.md): `BOOKING_UNIT_ALREADY_HELD` (409),
`VALIDATION_ERROR` (422), `ROW_VERSION_CONFLICT` (409), `TENANT_ISOLATION_VIOLATION` (403/404),
`IMPORT_VALIDATION_FAILED` (422 бо per-row report).

---

## 8. Screens (Экранҳо — web-dashboard)

> App: `web-dashboard` (Next.js). Компонентҳо аз `packages/ui`. Frontend arch →
> [09-frontend](../09-frontend/). RU/TJ localization ([localization](../02-product/localization.md)).

| Screen | Release | Тавсиф |
|---|---|---|
| **Projects list + create** | R1 | jadval, filter, форми Project |
| **Project detail (tree)** | R1 | дарахти Building→Block→Entrance→Floor→Unit (lazy load) |
| **Unit form** | R1–R2 | атрибут (type, area, rooms), нарх (base/approved), currency |
| **Unit status panel** | R3 | ҳолати ҷорӣ, hold/release, publish/unpublish (танҳо иҷозатдор) |
| **Chessboard (шахматка)** | R4 | grid: сатр=этаж, сутун=подъезд/воҳид; ранг=status; hover=нарх/майдон; bulk-toolbar (price, publish, status); realtime refresh (WS) |
| **Bulk price/publish modal** | R2/R4 | интихоби гурӯҳӣ → тағйир бо preview + Idempotency-Key |
| **Import wizard** | R5 | 3 қадам: upload Excel → **dry-run preview** (сатрҳои ok/error) → commit; download error report |

Realtime (Chessboard refresh) → [websocket-events](../06-api/websocket-events.md) —
event `unit.status_changed`, `unit.price_changed`, `unit.published`.

---

## 9. Security

Такя ба [08-security](../08-security/threat-model.md) ва [authorization](../06-api/authorization.md):

- **Tenant isolation (муҳимтарин):** ҳар query аз `TenantScopedManager`; cross-tenant read/write →
  `TENANT_ISOLATION_VIOLATION`, лог ба [threat-model](../08-security/threat-model.md).
  Composite-FK ([INV-001](../05-data/invariants.md)) кафолати DB-сатҳ.
- **RBAC + scope:** `properties.project.read/create/update/delete`, `properties.unit.*`,
  `properties.price.set/bulk`, `properties.unit.publish/hold`, `properties.chessboard.read`,
  `properties.unit.bulk` — scope company/branch/project/own ([permissions-matrix](../02-product/permissions-matrix.md)).
  Мисол: Sales Agent — read+booking, вале **не** publish/price.
- **Public endpoints** (`/public/...`) — бе auth, вале **танҳо `is_published=true`** ва
  **танҳо read-model** (бе нархи дохилӣ/discount, бе PII). Rate-limit + `companySlug` scope.
- **Import:** файл ба **private bucket** (S3/MinIO); authorization **пеш аз** signed URL; сканкунии
  андозаи/навъи файл; parsing дар Celery worker (не web thread); формулаҳои Excel иҷро намешаванд.
- **Bulk-амалиёт:** Idempotency-Key + audit ҳар сатр; лимити ҳаҷм (Assumption A-RM2-2: ≤ 5000 unit/bulk).
- **Optimistic locking:** `row_version` дар `PATCH /units`, `PUT /price`; hold → `SELECT FOR UPDATE`
  ([concurrency](../06-api/concurrency.md), [INV-002](../05-data/invariants.md)).

---

## 10. Tests

| Сатҳ | Фокус | Release |
|---|---|---|
| **Unit** | валидацияи иерархия (тартиб, same-tenant parent), нарх Decimal (округление, currency), status guard (`UnitStatusService` — гузариши манъшуда рад) | R1–R3 |
| **Integration (API)** | CRUD + RBAC matrix (иҷозат/рад), `row_version` conflict → 409, tenant isolation (корбари A → unit-и B = 404) | R1–R4 |
| **Concurrency** | 2 hold ҳамзамон → фақат 1, дигаре `409 BOOKING_UNIT_ALREADY_HELD` | R3 |
| **Chessboard** | корректӣ (ранг = status), summary (count/м²/сумма), performance p95 < 500ms дар 300 unit | R4 |
| **Import** | dry-run (сатри хато → report, commit намешавад), commit idempotent, 1000 сатр < 60s, malformed file → 422 | R5 |
| **Events** | `unit.published/price_changed/status_changed` эмит + WS delivery | R4 |
| **E2E (web)** | Project → Building → Unit → price → publish → Chessboard дида мешавад; import wizard | R1–R5 |
| **Security** | cross-tenant fuzzing, public endpoint фақат published, signed-URL authz | R1–R5 |

Стандартҳо → [11-quality](../11-quality/). Ҳадаф: coverage ≥ 80% domain service layer (Assumption A-RM2-3).

---

## 11. Acceptance criteria (Критерияи қабул)

**R1 — Hierarchy**
- [ ] Ҳама 6 сатҳ CRUD дорад; тартиб маҷбурӣ (Floor бе Entrance сохта намешавад).
- [ ] Parent ва child ҳатман як `company_id`; cross-tenant → 404/403.
- [ ] `DELETE` = soft-delete; Unit фақат агар `status ∈ {draft}` (BR).

**R2 — Pricing**
- [ ] Нарх Decimal, currency TJS/USD; ҳар тағйир → сатр дар `price_history` (append-only).
- [ ] `bulk-price` бо Idempotency-Key; такрор → ҳамон натиҷа, бe дубора.

**R3 — Status & Publish**
- [ ] `status` танҳо аз `UnitStatusService`; гузариши нодуруст → рад.
- [ ] `publish` танҳо агар `approved_price` + `unit_type` + `area_total` + `status=available` (BR-8).
- [ ] Як hold-и фаъол ба як Unit (INV-U1).

**R4 — Chessboard**
- [ ] `GET /chessboard` matrix + ранги status бармегардонад; summary дуруст.
- [ ] Тағйири status/нарх → WS push → grid refresh бе reload.
- [ ] p95 < 500ms дар building-и 300 воҳида.

**R5 — Import**
- [ ] Template download; upload → **dry-run** ok/error per-row; commit фақат баъди тасдиқ.
- [ ] 1000 сатр < 60s p95; error report download мешавад; commit idempotent.

**Умумӣ (ҳама release):** OpenAPI навшуда; audit ба ҳар mutate; RBAC тест сабз;
TJ+RU labels.

---

## 12. Risks (Хатарҳо)

| # | Хатар | Эҳтимол/Таъсир | Mitigation |
|---|---|---|---|
| RM2-R1 | **Status drift** — `unit.status` ≠ ҳолати воқеии booking (denormalized D-1) | миёна/баланд | ягона `UnitStatusService` + reconciliation job (Celery Beat) + alert |
| RM2-R2 | **Cross-tenant leak** дар bulk/Chessboard query | паст/критикӣ | composite-FK, TenantScopedManager, security tests, лог |
| RM2-R3 | **Chessboard performance** дар building-и калон (>500 unit) | миёна/миёна | denormalized parent FK, index, Redis cache, pagination-и этаж |
| RM2-R4 | **Import — bad data** (нархи нодуруст, area манфӣ, unit дубл) | баланд/миёна | dry-run validation, per-row report, unique `(company,building,code)` |
| RM2-R5 | **Optional Block layer** (D-2) мураккабии entrance→block/building nullable | миёна/паст | тест ду ҳолат (бо/бе block); default building-level entrance |
| RM2-R6 | **Public leak** — нархи дохилӣ/PII дар public projection | паст/баланд | projection ҷудогона, фақат maydonҳои whitelisted, review |
| RM2-R7 | **Scope creep** — Booking/CRM ба ин phase кашида шавад | миёна/миёна | Out of scope §3 қатъӣ; танҳо точки интеграции |

Open Questions → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) (мас.: лимити bulk, materialized Chessboard,
формати template Excel).

---

## 13. Definition of Done (Таърифи «Тайёр»)

Phase 2 **Done** аст, вақте:

1. **Ҳама R1–R5 acceptance criteria (§11)** сабз — тест-ҳо дар CI мегузаранд.
2. **Тест coverage** ≥ ҳадаф (§10); security + concurrency + performance тестҳо мавҷуд ва сабз.
3. **OpenAPI (drf-spectacular)** барои ҳама endpoint нашршуда ва бо
   [endpoint-catalog](../06-api/endpoint-catalog.md) ҳамоҳанг.
4. **Audit** ба ҳар mutate (CRUD, price, publish, hold, bulk, import) навишта мешавад
   ([audit](../03-domains/audit.md)).
5. **RBAC** пурра: [permissions-matrix](../02-product/permissions-matrix.md) `properties.*`
   пур ва тестшуда; scope риоя мешавад.
6. **Events** (`unit.published/price_changed/status_changed`) эмит ва документиронидашуда
   ([event-architecture](../04-architecture/event-architecture.md), [websocket-events](../06-api/websocket-events.md)).
7. **web-dashboard** экранҳо (§8) кор мекунанд, responsive, TJ+RU.
8. **Reconciliation job** (status drift) фаъол дар Celery Beat.
9. **Docs синхрон:** [properties.md](../03-domains/properties.md),
   [invariants](../05-data/invariants.md), [status-transitions](../05-data/status-transitions.md)
   бо реализатсия мувофиқ; Assumptions/Open Q навкардашуда.
10. **Demo:** сохтани Project → Building → Unit → нарх → publish → Chessboard →
    Excel import-и 1000 unit — end-to-end дар stage.

---

## 14. Cross-links

- Домен: [properties](../03-domains/properties.md) · [imports-exports](../03-domains/imports-exports.md)
- Data: [data-model-overview](../05-data/data-model-overview.md) · [invariants](../05-data/invariants.md) · [status-transitions](../05-data/status-transitions.md) · [indexing-strategy](../05-data/indexing-strategy.md)
- API: [endpoint-catalog](../06-api/endpoint-catalog.md) · [errors](../06-api/errors.md) · [concurrency](../06-api/concurrency.md) · [idempotency](../06-api/idempotency.md) · [websocket-events](../06-api/websocket-events.md)
- Product: [permissions-matrix](../02-product/permissions-matrix.md) · [user-roles](../02-product/user-roles.md) · [business-rules](../02-product/business-rules.md)
- Workflow: [excel import](../07-workflows/) · [unit-booking](../07-workflows/unit-booking.md) (интеграция бо Phase 4)
- Security: [threat-model](../08-security/threat-model.md)
- Roadmap: [12-roadmap](./) · Next: Phase 3 (CRM) → Phase 4 (Sales/Bookings)
