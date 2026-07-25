# Phase 3 — CRM (Роҳнамои иҷро / delivery roadmap)

> Ин ҳуҷҷат **роҳнамои иҷро (roadmap)** барои фазаи **CRM** аст — на тавсифи домен.
> Тавсифи пурраи домен, business rules ва data model: [`../03-domains/crm.md`](../03-domains/crm.md),
> [`../03-domains/clients.md`](../03-domains/clients.md), [`../07-workflows/lead-to-sale.md`](../07-workflows/lead-to-sale.md).
> Истилоҳ — сарчашмаи ягона: [`../GLOSSARY.md`](../GLOSSARY.md).
> **Lead ≠ Client ≠ Customer** (фарқ ҳатмӣ).
>
> Ин фаза ба [`../DECISIONS.md`](../DECISIONS.md) (modular monolith, shared-DB
> multi-tenancy, RBAC+scope, event architecture) тобеъ аст ва ҳеҷ қарори нав
> қабул намекунад — танҳо иҷрои қарорҳои қаблиро ба **релизҳои хурд** тақсим мекунад.

**Домен-код:** `crm` (Django app).
**Ҷойгоҳ дар product map:** [`../02-product/product-map.md`](../02-product/product-map.md).
**MVP?** Ҳа — CRM/Leads/Clients/Activities дар доираи Core MVP.

---

## 1. Objective (Ҳадаф)

Ба даст овардани як **воронкаи фурӯш (sales pipeline)** пурракори чандиҷоракунандаи
(multi-tenant), ки имкон медиҳад ҳар як **Company (ширкат)**:

- Lead-ҳоро аз ҳама каналҳо сабт ва идора кунад (форма аз сайт, дастӣ, Excel import).
- Lead-ро аз **stage** ба **stage** гузаронад ва дар охир ба **Client** табдил диҳад (convert) ё **Lost** кунад.
- Lead-ро ба менеҷерон **тақсим (assign)** кунад — дастӣ ва авто (round-robin / load-based).
- **Activity** (занг, вохӯрӣ, вазифа, эзоҳ) сабт кунад ва **follow-up/SLA**-ро назорат кунад.
- **Analytics** гирад: воронка бо stage, source ROI, conversion rate, менеҷер performance.

**Ченакҳои муваффақият (success metrics — Assumption, тасдиқ дар [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)):**

| Метрика | Ҳадаф |
|---|---|
| Lead intake → аввалин тамос | median < SLA-и stage (default 24h) |
| Lost бе `lost_reason` | 0% (инвариант) |
| Cross-tenant leak дар CRM | 0 (CRITICAL) |
| p95 latency барои `GET /leads` (list) | < 300ms дар 50k lead/tenant |
| Duplicate rate пас аз dedupe | < 2% |

---

## 2. Scope (Доираи фаза)

Ин фаза ин имкониятҳоро **тамом (ship)** мекунад:

- **Leads** — CRUD, pipeline/stages, status categories (`new/working/nurturing/won/lost`), transitions, lost reasons, custom fields (basic), consent capture.
- **Clients** — Lead → Client convert (атомӣ бо `Won`), Client registry (шахс/ташкилот), робита бо Lead.
- **Pipeline** — LeadPipeline + LeadStage config аз ҷониби Company Admin; kanban board.
- **Activities** — занг/вохӯрӣ/вазифа/эзоҳ; `next_action_at`, overdue, `last_activity_at` rollup.
- **Assignment** — manual + auto (round-robin, load-based), reassignment, escalation.
- **Analytics** — funnel, source, conversion, SLA compliance, менеҷер leaderboard (basic, read-model).
- **Intake** — public web-form intake (unauthenticated, rate-limited), UTM capture.
- **Duplicate detection & merge** — phone/email normalization, merge flow.
- **i18n** — TJ + RU интерфейс ва enum labels.
- **API** — `/api/v1/crm/*` (REST) + WebSocket events барои board real-time.

Ҳамаи маълумот **tenant-scoped** (`company_id`), аз [`TenantScopedManager`](../04-architecture/multi-tenancy.md) мегузарад.

---

## 3. Out of scope (Берун аз доира)

Инҳо дар ин фаза **сохта намешаванд** (ба фазаҳои дигар ё future):

- **AI / predictive lead scoring** — future, ниг. [`../13-future/`](../13-future/). Дар ин фаза танҳо **rule-based** scoring.
- **Booking / Discount approval / Contract / Payment** — фазаҳои алоҳида (домени фурӯш/молия): [`../03-domains/bookings.md`](../03-domains/bookings.md), [`../03-domains/contracts.md`](../03-domains/contracts.md), [`../03-domains/payments.md`](../03-domains/payments.md). CRM танҳо то `convert to Client` мерасад.
- **Bulk outbound campaign engine** (email/SMS marketing blast) — future.
- **Meta/Google Ads API интеграцияи мустақим** — future; MVP танҳо UTM/manual source.
- **Customer Portal** барои Lead — Lead portal надорад; Portal танҳо барои Customer (пас аз booking/contract).
- **Telephony / call-center integration (CTI)** — future; MVP танҳо manual call log.
- **Advanced custom-field builder (no-code)** — MVP танҳо basic typed custom fields.

---

## 4. Dependencies (Вобастагиҳо)

CRM домени **болоӣ** аст — танҳо ба `common` ва домени поёнтар вобаста мешавад
(dependency rule: [`../04-architecture/modular-monolith.md`](../04-architecture/modular-monolith.md)).

**Ҳатмӣ ПЕШ аз шурӯъ (blocking):**

| Вобастагӣ | Чаро | Ҳуҷҷат |
|---|---|---|
| `accounts` / Company / Tenant middleware | ҳар сатр `company_id`; isolation | [`../03-domains/companies.md`](../03-domains/companies.md), [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md) |
| Auth (JWT staff) | actor, scope | [`../06-api/authentication.md`](../06-api/authentication.md) |
| RBAC + scope | `crm.*` permissions | [`../06-api/authorization.md`](../06-api/authorization.md), [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md) |
| Users/Roles | assignment target, Sales Manager/Head | [`../02-product/user-roles.md`](../02-product/user-roles.md) |
| Audit log | append-only audit барои stage/convert/merge | [`../08-security/audit-policy.md`](../08-security/audit-policy.md) |
| API envelope + errors + pagination | REST contract | [`../06-api/api-principles.md`](../06-api/api-principles.md), [`../06-api/errors.md`](../06-api/errors.md), [`../06-api/pagination-filtering.md`](../06-api/pagination-filtering.md) |
| Event bus (domain events) | `crm.lead.*` events | [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) |
| Frontend shell + packages (`ui`, `api-client`, `auth`, `permissions`, `i18n`, `forms`, `validation`) | screens | [`../09-frontend/frontend-architecture.md`](../09-frontend/frontend-architecture.md) |

**Ҳатмӣ ПЕШ аз release хос:**

- **R5 (Intake public form):** rate-limiting + captcha infra, public-website app.
- **R6 (Analytics):** Celery+Beat (read-model aggregation), Redis cache.
- **R3 (Board real-time):** Django Channels + Redis ([`../04-architecture/realtime-architecture.md`](../04-architecture/realtime-architecture.md)).
- **R2 (Convert):** `clients` домен schema тайёр; **Won/Client атомият** ([`../03-domains/clients.md`](../03-domains/clients.md)).
- **Excel import:** [`../03-domains/imports-exports.md`](../03-domains/imports-exports.md).

**Downstream (баъд аз CRM интизор):** Bookings/Contracts домени `client_id`-и CRM-ро истифода мебаранд.

---

## 5. Releases breakdown (Тақсим ба релизҳои хурд)

Фаза ба **7 релизи хурд** тақсим мешавад. Ҳар релиз **shippable** ва пас аз он система
ҳам кор мекунад. Тартиб = вобастагӣ. R0 → R6.

| Rel | Ном | Ҳадафи асосӣ | Вобаста ба |
|---|---|---|---|
| **R0** | Foundation & schema | app skeleton, models, tenant scoping, permissions seed, migrations | Deps §4 blocking |
| **R1** | Leads CRUD & pipeline | Lead CRUD, LeadPipeline/Stage config, stage transitions, list/filter | R0 |
| **R2** | Convert & Clients | Lead → Client (атомӣ Won), Client registry, lost flow | R1, `clients` |
| **R3** | Activities & board | Activity log, next_action/SLA, kanban board + real-time | R1 |
| **R4** | Assignment & SLA sweep | manual/auto assign, reassignment, overdue escalation (Celery) | R1, R3 |
| **R5** | Intake & dedupe | public form intake, UTM, duplicate detection & merge, Excel import | R1 |
| **R6** | Analytics | funnel/source/conversion/SLA read-model + dashboards | R2, R3, R4 |

Ҳар релиз дар зер: **Deliverables → DB changes → APIs → Screens → Security → Tests → Acceptance**.

---

### R0 — Foundation & schema

**Deliverables**
- Django app `crm` бо dependency-rule сохтор (service layer, events; direct cross-domain ORM манъ).
- Models (танҳо schema + migration; API ҳанӯз не): `Lead`, `LeadPipeline`, `LeadStage`, `LeadStatusHistory`, `LostReason`, `LeadSource`, `LeadScoreRule`, `LeadAssignmentRule`, `LeadDuplicateLink`, `LeadConsent`.
- `TenantScopedManager` дар ҳамаи модел; ҳамаи FK `company_id NOT NULL`.
- Permission seed: `crm.lead.view/create/update/delete/assign/convert/merge`, `crm.pipeline.manage`, `crm.analytics.view` ба [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).
- Default pipeline seeding барои company нав (signal/fixture): stages `new, contacted, qualified, meeting, proposal, negotiation, nurturing, won, lost`.
- Enum-ҳо: `LeadStatus`, `LostCategory`, `SourceCategory`, `ScoreBand` (i18n labels).

**Database changes**
- Ҷадвалҳои боло. Индексҳо (ниг. [`../05-data/indexing-strategy.md`](../05-data/indexing-strategy.md)):
  - `(company_id, stage_id)`, `(company_id, assigned_to, status)`, `(company_id, status, next_action_at)`.
  - Partial: `(company_id, next_action_at) WHERE status NOT IN ('won','lost')`.
  - Normalized dedupe keys: `(company_id, phone_normalized)`, `(company_id, email_lower)`.
- Инвариантҳо ба [`../05-data/invariants.md`](../05-data/invariants.md): `Won ⇒ client_id NOT NULL`; `Lost ⇒ lost_reason_id NOT NULL`; `stage_id NOT NULL`.

**APIs** — ҳанӯз надорад (танҳо `/health` internal check).

**Screens** — надорад (backend only).

**Security**
- Tenant scoping test дар CI (cross-tenant fetch → 404/empty, ҳеҷ гоҳ 403 бо мавҷудият fingerprint).
- Permission codenames registered, ҳанӯз ба role attach нашуда (default deny).

**Tests**
- Model constraint tests (invariants, NOT NULL).
- Migration up/down smoke.
- `TenantScopedManager` isolation unit test (2 company, cross-fetch → empty).

**Acceptance criteria**
- Migrations apply тоза дар нав DB; default pipeline барои company нав seed мешавад.
- Ҳамаи 3 инвариант дар DB-level (constraint/check) ё service-level мавҷуд.
- Cross-tenant isolation test сабз.

---

### R1 — Leads CRUD & pipeline

**Deliverables**
- Lead CRUD (create/read/update/soft-delete) бо scope enforcement (own/branch/project/company).
- Pipeline & Stage management API (Company Admin): илова/тартиб/архив stage, `sla_hours`, `is_default_entry`.
- Stage transition service (BR-CRM-03..06): валидатсияи transition table, `LeadStatusHistory` сабт.
- List бо filter/sort/pagination (cursor) ва saved-view (basic).

**Database changes**
- `Lead`-ро амалӣ (fields: `full_name, phone, phone_normalized, email, email_lower, source_id, stage_id, status, assigned_to, next_action_at, last_activity_at, score, score_band, lost_reason_id, custom_fields JSONB, consent, row_version, created_at/by, updated_at/by, deleted_at`).
- `row_version` барои optimistic locking (ниг. [`../06-api/concurrency.md`](../06-api/concurrency.md)).

**APIs** (пурра ба [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md))

| Method | Path | Perm |
|---|---|---|
| `GET` | `/api/v1/crm/leads` | `crm.lead.view` |
| `POST` | `/api/v1/crm/leads` | `crm.lead.create` |
| `GET` | `/api/v1/crm/leads/{id}` | `crm.lead.view` |
| `PATCH` | `/api/v1/crm/leads/{id}` | `crm.lead.update` |
| `DELETE` | `/api/v1/crm/leads/{id}` (soft) | `crm.lead.delete` |
| `POST` | `/api/v1/crm/leads/{id}/transition` | `crm.lead.update` |
| `GET/POST/PATCH` | `/api/v1/crm/pipelines`, `/stages` | `crm.pipeline.manage` |

- `PATCH` optimistic locking: `If-Match: <row_version>` → 409 `conflict` дар mismatch.
- `transition` body: `{to_stage_id, reason?}`; invalid transition → 422 `invalid_transition`.

**Screens** (ниг. [`../09-frontend/screens-catalog.md`](../09-frontend/screens-catalog.md))
- Lead list (table + filters: stage, status, assignee, source, next_action overdue).
- Lead detail (header, fields, stage stepper, tabs — activity placeholder).
- Lead create/edit form ([`../09-frontend/forms-validation.md`](../09-frontend/forms-validation.md)).
- Pipeline settings (admin) — stage editor.

**Security**
- Scope filter дар query (Sales Manager → танҳо `assigned_to = self` ё project scope).
- Transition permission = `update`; terminal reopen танҳо Sales Head+.
- Audit: create/update/transition → audit_log (`old/new`, `reason`).

**Tests**
- Transition table matrix test (ҳамаи ✅/— ҷуфтҳо).
- Optimistic-lock conflict test.
- Scope test: Sales Manager Lead-и каси дигарро намебинад (list & detail).
- Pagination/filter contract test.

**Acceptance criteria**
- Менеҷер Lead месозад, stage мегузаронад (иҷозатдодашуда), invalid transition рад мешавад бо 422.
- `Lost` бе reason рад (422); history сабт мешавад.
- Company Admin stage илова мекунад ва он дар board/list пайдо мешавад.

---

### R2 — Convert & Clients

**Deliverables**
- Lead → Client **convert** (атомӣ бо `Won`, BR-CRM-04): дар як транзаксия `status=won`, `client_id` сет, `LeadStatusHistory` сабт, event `crm.lead.converted`.
- Client registry: `Client` (шахс/ташкилот), робита `Client 1..N Lead`.
- Lost flow: `lost_reason_id` ҳатмӣ, `LostReason` каталог (admin).
- Reopen policy (Open Question OQ-4 — ниг. §12/[`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)): reopen Won → Client чӣ мешавад.

**Database changes**
- `Client` table (домени `clients`; CRM танҳо FK-ро истифода мебарад — direct reach-in манъ, аз service).
- `Lead.client_id FK → Client NULL`; check: `status='won' ⇒ client_id NOT NULL`.

**APIs**

| Method | Path | Perm |
|---|---|---|
| `POST` | `/api/v1/crm/leads/{id}/convert` | `crm.lead.convert` |
| `POST` | `/api/v1/crm/leads/{id}/lost` | `crm.lead.update` |
| `GET/POST` | `/api/v1/crm/clients` | `crm.client.view/create` |

- `convert` body: `{client: {type, name, phone|email, ...}}` ё `{existing_client_id}`; **Idempotency-Key** дастгирӣ (repeatable unsafe op, [`../06-api/idempotency.md`](../06-api/idempotency.md)).
- Пеш аз convert: `phone` ё `email` ҳатмӣ (BR-CRM). Дубора convert → 409 `already_converted`.

**Screens**
- Convert modal (Lead → Client): интихоби existing client ё нав, preview.
- Lost modal (reason picker + comment).
- Client detail (basic) + linked leads.

**Security**
- `convert` танҳо бо `crm.lead.convert`; cross-domain call ба `clients` аз service layer (event/interface), на ORM.
- Audit + event `crm.lead.converted`, `crm.lead.lost`.

**Tests**
- Атомият: агар Client insert fail → Lead `won` намешавад (rollback).
- Idempotency: ду convert бо ҳамон key → як Client.
- Invariant test: Won бе client_id имконнопазир.

**Acceptance criteria**
- Convert як Client месозад ва Lead-ро terminal Won мекунад дар як транзаксия.
- Такрори convert Client-и дубора намесозад.
- Lost ҳатман reason мегирад; ҳарду дар history & audit.

---

### R3 — Activities & board

**Deliverables**
- `Activity` (type: `call/meeting/task/note`), `due_at`/`done_at`, натиҷа (outcome).
- `Lead.next_action_at` (мин due-и task-и кушода) ва `last_activity_at` rollup (service/signal).
- Kanban board (по stage) бо drag → transition.
- Real-time board updates (WebSocket) — stage change/assign broadcast ба tenant channel.

**Database changes**
- `Activity` table (`company_id, lead_id, type, subject, body, due_at, done_at, outcome, assigned_to, created_by`).
- Индекс: `(company_id, assigned_to, due_at) WHERE done_at IS NULL`.

**APIs**

| Method | Path | Perm |
|---|---|---|
| `GET/POST` | `/api/v1/crm/leads/{id}/activities` | `crm.lead.view/update` |
| `PATCH` | `/api/v1/crm/activities/{id}` (complete) | `crm.lead.update` |
| `GET` | `/api/v1/crm/board?pipeline_id=` | `crm.lead.view` |
| `WS` | `crm.board` channel events | scope-filtered |

- WS events (ниг. [`../06-api/websocket-events.md`](../06-api/websocket-events.md)): `crm.lead.moved`, `crm.lead.assigned`, `crm.activity.created`.

**Screens**
- Kanban board (columns=stage, cards=lead, drag-drop, overdue badge).
- Activity timeline дар Lead detail; "log call/meeting/note" quick actions; task complete.
- Board real-time: карта дар move-и корбари дигар нав мешавад.

**Security**
- WS channel tenant + scope filtered (Sales Manager танҳо картаҳои худро мебинад — ё board scope=project).
- Drag transition = ҳамон permission/validation ки `POST /transition`.

**Tests**
- Rollup: task-и нав `next_action_at`-ро нав мекунад; complete → рекалк.
- WS: move дар client-A ба client-B (ҳамон tenant) мерасад; ба tenant дигар НЕ.
- Overdue флаг вақте `next_action_at < now`.

**Acceptance criteria**
- Card drag stage-ро мегузаронад ва дар audit/history сабт.
- Activity log `last_activity_at`/`next_action_at`-ро дуруст нав мекунад.
- Real-time update дар як tenant кор мекунад, cross-tenant leak нест.

---

### R4 — Assignment & SLA sweep

**Deliverables**
- Manual assign/reassign (Sales Head).
- Auto-assignment rules: `round-robin`, `load-based` (кам Lead-и кушода), бо filter (source/project).
- SLA/overdue sweep (Celery Beat): `next_action_at` гузашт → overdue флаг + escalation notification.
- Escalation: overdue > N → notify Sales Head ([`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)).

**Database changes**
- `LeadAssignmentRule` амалӣ (`strategy, filters JSONB, target_pool, is_active, priority`).
- (Ихтиёрӣ) `assignment_cursor` барои round-robin fairness (per rule).

**APIs**

| Method | Path | Perm |
|---|---|---|
| `POST` | `/api/v1/crm/leads/{id}/assign` | `crm.lead.assign` |
| `POST` | `/api/v1/crm/leads/bulk-assign` | `crm.lead.assign` |
| `GET/POST/PATCH` | `/api/v1/crm/assignment-rules` | `crm.pipeline.manage` |

- `bulk-assign` — **Idempotency-Key** + optimistic per-row; partial result envelope.

**Screens**
- Assignment rules admin (strategy, pool, filters, priority).
- Bulk-assign toolbar дар list (select → assign to).
- "My overdue" queue барои менеҷер; Head-и SLA dashboard (basic).

**Security**
- Auto-assign `actor=system` (impersonation-free), audit `source=system`.
- Reassignment audit (old assignee → new, reason).
- SLA notification танҳо ба tenant-и дуруст.

**Tests**
- Round-robin distribution fairness (N lead → баробар).
- Load-based интихоби менеҷери камбор.
- Beat sweep overdue-ро дуруст ёфта escalation мефиристад (як бор, на такрор — idempotent sweep).

**Acceptance criteria**
- Lead-и нав тибқи rule-и фаъол авто assign мешавад; агар rule нест → unassigned queue.
- Overdue Lead escalation мегирад ва такрор spam намекунад.
- Bulk-assign безарар (idempotent) ва scope-safe.

---

### R5 — Intake & dedupe

**Deliverables**
- Public web-form intake (unauthenticated) → Lead (`source=website`, `status=new`), UTM capture, consent.
- Rate-limiting + captcha/anti-spam дар intake endpoint.
- Duplicate detection: normalize phone/email; матч → `LeadDuplicateLink` (score, status).
- Merge flow (dedupe): интихоби master, кӯчонидани activity/history, terminal loser.
- Excel import (bulk lead) бо dedupe pre-check ([`../03-domains/imports-exports.md`](../03-domains/imports-exports.md)).

**Database changes**
- `LeadDuplicateLink` (`lead_a, lead_b, match_type, score, status pending/merged/dismissed, resolved_by/at`).
- `LeadConsent` (marketing/processing, source, timestamp) — ҳифзи маълумот.

**APIs**

| Method | Path | Perm |
|---|---|---|
| `POST` | `/api/v1/public/crm/intake` | public (rate-limited, captcha) |
| `GET` | `/api/v1/crm/duplicates` | `crm.lead.view` |
| `POST` | `/api/v1/crm/leads/{id}/merge` | `crm.lead.merge` |
| `POST` | `/api/v1/crm/leads/import` | `crm.lead.create` + import perm |

- `intake` — company-ро аз form token/subdomain муайян мекунад (**НЕ** аз client input озод); Idempotency бо form nonce.
- `merge` body `{loser_id}` + **Idempotency-Key**; атомӣ, audit `merge`.

**Screens**
- Public form (public-website app), TJ/RU, consent checkbox, success/error.
- Duplicates review queue (side-by-side compare, merge/dismiss).
- Excel import wizard (upload → map → preview dedupe → commit).

**Security**
- Intake: rate-limit per IP+form, captcha, input validation, ҳеҷ company_id аз client. Cross-tenant intake манъ (form → як company).
- PII/consent: `LeadConsent` сабт; ниг. [`../08-security/data-protection.md`](../08-security/data-protection.md).
- Merge audit-и пурра (кадом рекордҳо кӯчиданд).

**Tests**
- Intake rate-limit + captcha reject.
- Dedupe: ҳамон phone (форматҳои гуногун) → match.
- Merge атомӣ: activity/history master-ро мегиранд, loser terminal, ҳеҷ orphan.
- Import: 1000 сатр, dedupe pre-check, partial-error report.

**Acceptance criteria**
- Форма аз сайт Lead месозад дар company-и дуруст, spam баста.
- Duplicate ошкор ва merge бе гумшавии activity/history.
- Excel import бо гузориши хатогиҳо ва dedupe кор мекунад.

---

### R6 — Analytics

**Deliverables**
- Read-model aggregation (Celery Beat, materialized/summary table ё cached query):
  - Funnel по stage (count + conversion между stage).
  - Source analytics (lead→won по source, ROI input).
  - Conversion rate (period, менеҷер, project).
  - SLA compliance (% дар вақт).
  - Менеҷер leaderboard (won/period).
- Dashboard widgets (basic) ба [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md).

**Database changes**
- Summary/rollup table(s) (`crm_funnel_daily`, `crm_source_daily` — `company_id, date, dims, metrics`), TTL/refresh.
- Индекс по `(company_id, date, dims)`.

**APIs**

| Method | Path | Perm |
|---|---|---|
| `GET` | `/api/v1/crm/analytics/funnel` | `crm.analytics.view` |
| `GET` | `/api/v1/crm/analytics/sources` | `crm.analytics.view` |
| `GET` | `/api/v1/crm/analytics/conversion` | `crm.analytics.view` |
| `GET` | `/api/v1/crm/analytics/sla` | `crm.analytics.view` |

- Ҳама query filter: `period, project_id?, assignee?, source?`; аз read-model (на live heavy join).

**Screens**
- CRM dashboard: funnel chart, source table, conversion trend, SLA gauge, leaderboard ([`../09-frontend/screens-catalog.md`](../09-frontend/screens-catalog.md)).
- Filter bar (period/project/assignee).

**Security**
- Analytics scope: Sales Manager танҳо худ; Head branch; Admin company. Ҳамаи agg tenant-scoped.
- Ҳеҷ cross-tenant aggregation (agg query ҳатман `company_id` дорад).

**Tests**
- Aggregation дурустӣ (seed leads → funnel числа мутобиқ).
- Scope: менеҷер leaderboard-и full-company намебинад.
- Refresh idempotent, cache invalidation дар lead change.

**Acceptance criteria**
- Dashboard funnel/source/conversion/SLA-ро дуруст нишон медиҳад дар < p95 target.
- Рақамҳо бо raw lead data мувофиқанд.
- Scope-safe ва tenant-safe.

---

## 6. Database changes (Ҷамъбасти фаза)

Ҷадвалҳои асосӣ (тафсил ба [`../05-data/data-model-overview.md`](../05-data/data-model-overview.md), [`../05-data/invariants.md`](../05-data/invariants.md)):

`Lead, LeadPipeline, LeadStage, LeadStatusHistory, LostReason, LeadSource,
LeadScoreRule, LeadAssignmentRule, LeadDuplicateLink, LeadConsent, Activity,
Client (домени clients), crm_funnel_daily, crm_source_daily`.

**Инвариантҳои калидӣ:**
- `stage_id NOT NULL` (BR-CRM-02).
- `status='won' ⇒ client_id NOT NULL` (BR-CRM-04).
- `status='lost' ⇒ lost_reason_id NOT NULL` (BR-CRM-05).
- Terminal (won/lost) stage immutable ба ҷуз explicit reopen (BR-CRM-06).
- Ҳар сатр `company_id NOT NULL`, tenant-scoped (CRITICAL isolation).

**Concurrency:** `row_version` (optimistic) дар `Lead`; transition/convert/merge дар транзаксия ([`../06-api/concurrency.md`](../06-api/concurrency.md)).

---

## 7. APIs (Ҷамъбаст)

Ҳама зери `/api/v1/crm/*` (+ `/api/v1/public/crm/intake`), REST, unified envelope,
drf-spectacular OpenAPI, cursor pagination. Пурра: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md),
хатогиҳо: [`../06-api/errors.md`](../06-api/errors.md).

**Idempotency-Key** барои: `convert`, `merge`, `bulk-assign`, `import`, `intake`.
**Optimistic lock** (`If-Match`/row_version) барои: `PATCH lead`, `transition`, `assign`.
**WebSocket:** `crm.lead.moved/assigned`, `crm.activity.created` ([`../06-api/websocket-events.md`](../06-api/websocket-events.md)).
**Domain events:** `crm.lead.created/updated/transitioned/assigned/converted/lost/merged` ([`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md)).

---

## 8. Screens (Ҷамъбаст)

App: `web-dashboard` (staff), `public-website` (intake form). Каталог: [`../09-frontend/screens-catalog.md`](../09-frontend/screens-catalog.md).

- Lead list + filters/saved-views (R1)
- Lead detail + activity timeline (R1/R3)
- Lead create/edit form (R1)
- Pipeline & stage settings (admin) (R1)
- Convert / Lost modals (R2)
- Client detail (basic) (R2)
- Kanban board + real-time (R3)
- Assignment rules admin + bulk-assign + overdue queue (R4)
- Public intake form (R5)
- Duplicates review + Excel import wizard (R5)
- CRM analytics dashboard (R6)

Ҳама TJ/RU ([`../02-product/localization.md`](../02-product/localization.md)), responsive ([`../09-frontend/responsive-strategy.md`](../09-frontend/responsive-strategy.md)), permission-aware UI ([`../09-frontend/permissions-ui.md`](../09-frontend/permissions-ui.md)).

---

## 9. Security (Ҷамъбасти фаза)

Тафсил: [`../08-security/security-overview.md`](../08-security/security-overview.md), [`../08-security/data-protection.md`](../08-security/data-protection.md).

- **Tenant isolation (CRITICAL):** ҳар query аз `TenantScopedManager`; cross-tenant fetch → not-found (бе existence leak). Agg/analytics/WS/intake ҳама scoped.
- **RBAC + scope:** `crm.*` permission; row-scope own/branch/project/company аз [`../06-api/authorization.md`](../06-api/authorization.md).
- **Public intake:** company аз token/subdomain (НЕ client input), rate-limit + captcha, strict validation.
- **PII/consent:** `LeadConsent`; phone/email PII; export/merge audit; data-retention (Open Question).
- **Cross-domain:** convert ба `clients` аз service/interface, direct ORM reach-in манъ.
- **Audit:** create/update/transition/assign/convert/lost/merge/import → append-only audit_log (actor, old/new, reason, request_id, ip) ([`../08-security/audit-policy.md`](../08-security/audit-policy.md)).
- Threats: [`../08-security/threat-model.md`](../08-security/threat-model.md) (intake spam, IDOR ба lead-и tenant дигар, scope bypass).

---

## 10. Tests (Стратегияи санҷиш)

Ниг. [`../11-quality/`](../11-quality/).

- **Unit:** transition matrix, invariants, rollup, dedupe normalize, round-robin/load-based.
- **Integration/API:** CRUD contract, envelope/errors, pagination/filter, idempotency (convert/merge/import), optimistic-lock 409.
- **Isolation (ҳатмӣ дар CI):** cross-tenant fetch/list/agg/WS → 0 leak; intake → як company.
- **Scope:** Sales Manager vs Head vs Admin — visibility & action matrix.
- **Concurrency:** ҳамзамон transition/convert (як Won), merge race → як master.
- **E2E (муҳим):** intake → lead → assign → activity → transition → convert → analytics reflect.
- **Performance:** `GET /leads` p95 < 300ms @ 50k; board load; analytics @ read-model.
- **Real-time:** WS same-tenant deliver, cross-tenant no-deliver.

---

## 11. Acceptance criteria (Фазаи умумӣ / фаза Done)

- [ ] Ҳар 7 релиз (R0–R6) acceptance-и худро мегузаранд.
- [ ] Lead lifecycle пурра: intake/manual → assign → activity/SLA → transition → **convert to Client** ё **Lost** (бо reason).
- [ ] Pipeline/stages аз ҷониби Company Admin config мешаванд ва board/list-ро идора мекунанд.
- [ ] Auto-assignment (round-robin + load-based) ва SLA escalation кор мекунанд.
- [ ] Duplicate detection + merge бе гумшавии activity/history.
- [ ] Analytics (funnel/source/conversion/SLA) дуруст ва tenant/scope-safe.
- [ ] 0 cross-tenant leak (isolation suite сабз).
- [ ] Ҳама enum/UI TJ+RU; API OpenAPI-и пурра дорад.
- [ ] Ҳамаи mutation-ҳо audit-шаванда; invariants дар DB/service enforce.
- [ ] p95 latency target-ҳо расиданд.

---

## 12. Risks (Хатарҳо ва митигейшн)

Ҳар хатар: **сабаб → таъсир → mitigation → alternative**.

| # | Хатар | Таъсир | Mitigation | Alternative |
|---|---|---|---|---|
| R-1 | **Cross-tenant leak** дар agg/WS/intake | CRITICAL breach | scoped manager ҳатмӣ + isolation suite дар CI + intake company аз token | row-level security (RLS) дар PG ҳамчун лаяи дуюм (future) |
| R-2 | **Convert атомият** вайрон (Won бе Client) | data corruption, invariant | як транзаксия + DB check + idempotency | outbox/saga агар клиент домен ҷудо шавад |
| R-3 | **Intake spam / bot flood** | garbage leads, cost | rate-limit + captcha + validation + dedupe | approval queue барои intake (manual gate) |
| R-4 | **Round-robin unfairness / race** дар auto-assign | нобаробарӣ, gaming | per-rule cursor + `SELECT FOR UPDATE` | queue-based single-consumer assign |
| R-5 | **SLA sweep spam** (такрори escalation) | notification fatigue | idempotent sweep + escalation state flag | debounce/cooldown per lead |
| R-6 | **Merge data loss** (activity/history orphan) | ноумедии корбар | атомӣ merge + full audit + dry-run preview | soft-merge (link only, no move) |
| R-7 | **Custom fields JSONB** беназорат мешаванд | query/perf/inconsistency | typed schema per field + validation | EAV ё alohida table (future) |
| R-8 | **Analytics live-query heavy** | slow dashboards | read-model + cache + Beat refresh | on-demand materialized view |
| R-9 | **Scope misconfig** (менеҷер leadи бегона мебинад) | privacy/BR | scope matrix test + default deny | explicit share/grant model |
| R-10 | **PII/consent/retention** номуайян | ҳуқуқӣ | consent capture + audit; retention → Open Question | DPA-driven retention job (future) |

---

## 13. Open questions (Саволҳои кушода)

Пурра дар [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md) — ин ҷо танҳо ба CRM марбут:

- **OQ-CRM-1 (reopen пас аз Won):** агар Lead-и Won reopen шавад, ба Client-и сохташуда чӣ мешавад (нигоҳ дошта/бекор)? (BR-CRM ишора OQ-4).
- **OQ-CRM-2 (retention):** мӯҳлати нигоҳдории Lost lead & PII (data-protection)?
- **OQ-CRM-3 (success metrics):** ҳадафҳои §1 тасдиқ-нашуда (Assumption).
- **OQ-CRM-4 (lead scoring rules):** маҷмӯи rule-и default барои MVP?
- **OQ-CRM-5 (intake company routing):** subdomain vs form-token — кадомаш стандарт?
- **OQ-CRM-6 (board scope default):** Sales Manager board = own vs project?

**Assumptions** (ниг. [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md)): default SLA=24h; default pipeline 9 stage; round-robin+load-based басанда барои MVP; analytics read-model daily refresh кофист.

---

## 14. Definition of Done (DoD)

Релиз/фаза **Done** вақте:

- [ ] Код + migration merge; CI сабз (lint, type, unit, integration, **isolation suite**).
- [ ] Ҳамаи acceptance criteria-и релиз ✅.
- [ ] OpenAPI (drf-spectacular) нав ва `api-client` package таҷдид.
- [ ] Permissions ба [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md) ва role attach.
- [ ] Audit event-ҳо барои ҳама mutation мавҷуд ва тест.
- [ ] TJ+RU labels пурра; UI responsive + permission-aware.
- [ ] Docs нав: [`../03-domains/crm.md`](../03-domains/crm.md), [`../03-domains/clients.md`](../03-domains/clients.md), [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md), [`../05-data/invariants.md`](../05-data/invariants.md) ҳамоҳанг.
- [ ] Performance target-ҳо (p95) санҷида.
- [ ] Ҳеҷ regression дар isolation/security; threat-model нав ([`../08-security/threat-model.md`](../08-security/threat-model.md)).
- [ ] Open questions ё ҳал шуданд ё дар [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md) сабтанд (бе фарзияи пинҳонӣ).

---

**Марбут:** [`../03-domains/crm.md`](../03-domains/crm.md) ·
[`../03-domains/clients.md`](../03-domains/clients.md) ·
[`../07-workflows/lead-to-sale.md`](../07-workflows/lead-to-sale.md) ·
[`../02-product/product-map.md`](../02-product/product-map.md) ·
[`../DECISIONS.md`](../DECISIONS.md)
