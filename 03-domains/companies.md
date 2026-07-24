# Domain: Companies (Tenancy) — Company, Branch, Tenant Settings, Tenant Lifecycle

> Domain package: `companies` (Django app). Layer: **foundational domain** — ҳамаи domain-ҳои дигар (CRM, Sales, Property, Payments…) ба ин вобастаанд, вале ин домен танҳо ба `common` вобаста аст.
>
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md) · Decisions → [../DECISIONS.md](../DECISIONS.md) · Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Мақсад)

Ин домен **сарҳади tenant** (tenant boundary)-и тамоми платформаро муайян мекунад. Ҳар як воҳиди мустақили харидор — **Company (ширкати сохтмонӣ)** — як tenant аст. Домен масъул аст барои:

- моделсозии **Company** ҳамчун **aggregate root**-и ягонаи tenancy;
- моделсозии **Branch (филиал)** ҳамчун воҳиди дохилиташкилотии ширкат (барои RBAC scope ва ҷудокунии ҳисоботӣ);
- нигоҳдории **tenant settings** (танзимоти ба ширкат хос: валюта, забон, timezone, numbering, booking hold, discount thresholds);
- идоракунии **tenant lifecycle** (`trial → active → suspended → closed`);
- таъмини **isolation invariants** — ҳар сатри ба ширкат тааллуқдошта `company_id` дорад ва ҳеҷ гоҳ маълумоти як ширкат ба ширкати дигар дида намешавад.

Ин ҳуҷҷат манбаи ҳақиқат барои модели маълумот ва қоидаҳои tenancy аст. Isolation-и техникӣ (manager/middleware) дар [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md) муфассал шарҳ дода мешавад; ин ҷо invariants ва қоидаҳои доменӣ ҷамъбаст мешаванд.

---

## 2. Scope (Доира)

**Дар доира (MVP):**
- Company CRUD (аз тарафи platform operator сохта мешавад; аз тарафи company admin таҳрир мешавад).
- CompanySettings (1:1 бо Company).
- Branch CRUD дар доираи як Company.
- Tenant lifecycle state machine ва эффекти он ба дастрасӣ.
- Isolation invariants ва stamping-и `company_id` аз context.

**Берун аз доира (future/дигар домен):**
- Billing/subscription/invoicing-и худи платформа (пардохти ширкат ба BuildHub) — ниг. [../13-future/](../13-future/). MVP танҳо майдонҳои ҳадди ақали `plan`/`trial_ends_at`-ро нигоҳ медорад, вале pipeline-и пардохт нест.
- Users, Membership, Roles → [users.md](./accounts-memberships.md) ва [../02-product/user-roles.md](../02-product/user-roles.md). Ин ҷо танҳо ба онҳо истинод мешавад.
- Projects/Buildings/Units → [property.md](./properties.md).
- Schema-per-tenant / db-per-tenant — рад шудааст (ниг. §18 ва ADR).

---

## 3. Actors (Иштирокчиён)

| Actor | Кӣ | Муносибат бо домен |
|---|---|---|
| **Platform Operator (Super-Admin)** | Кормандони худи BuildHub | Company месозад, lifecycle-ро идора мекунад (activate/suspend/close). Кор мекунад **берун аз tenant scope** тавассути super-admin app + platform API. |
| **Company Owner** | Соҳиби ширкати сохтмонӣ | Дараҷаи баландтарини корбар дар дохили tenant. Settings, branches, billing profile-ро мебинад/таҳрир мекунад. |
| **Company Admin** | Маъмури ширкат | Company profile, settings, branches, users-ро идора мекунад (permission-ҳо → §8). |
| **Branch Manager** | Роҳбари филиал | Scope = branch. Company profile-ро танҳо мебинад, branch-и худро идора мекунад. |
| **Staff (regular)** | Корманди оддӣ | Company profile-ро танҳо read (барои branding/context). |
| **Customer** | Харидор бо portal access | Company-ро мустақим намебинад; танҳо branding/номи ширкатро дар portal мебинад. |
| **System (Celery Beat)** | Scheduled jobs | Trial expiry-ро месанҷад, event-ҳо мебарорад (§10). |

Тафсилоти нақшҳо → [../02-product/user-roles.md](../02-product/user-roles.md).

---

## 4. Definitions (Таърифҳо)

- **Company** = **Tenant** = ширкати сохтмонӣ/девелопер. Aggregate root-и tenancy. Дар код `Company`, дар матн «ширкат».
- **Branch (филиал)** = воҳиди дохилии як Company (масалан, офиси шаҳри дигар). **Branch tenant НЕСТ** — он зерсохтори Company аст. Scope-и RBAC.
- **Tenant settings** = маҷмӯи танзимоти ба як Company хос (валюта, забон, timezone, numbering scheme, booking hold, discount threshold). Модели `CompanySettings` (1:1).
- **Tenant context** = Company-и ҷорӣ, ки middleware аз membership/JWT ҳал мекунад ва дар request-lifecycle нигоҳ медорад (ниг. §14, [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)).
- **Tenant-scoped model** = ҳар модели доменӣ, ки `company_id` дорад ва бояд аз context филтр шавад.
- **Platform scope** = амалҳои super-admin, ки берун аз як tenant кор мекунанд (cross-tenant, бо auth-и алоҳидаи баландихтиёр).

Пурра → [../GLOSSARY.md](../GLOSSARY.md).

---

## 5. Business rules (Қоидаҳои корӣ)

> Формат: `BR-CO-n`. Қоидаҳои умумидоменӣ → [../02-product/business-rules.md](../02-product/business-rules.md).

- **BR-CO-1** — Company ягона **aggregate root**-и tenancy аст. Ҳеҷ tenant-scoped entity бидуни тааллуқ ба як Company вуҷуд дошта наметавонад.
- **BR-CO-2** — Ҳар tenant-scoped сатр **дақиқ як** `company_id` дорад (NOT NULL, FK→Company, `ON DELETE RESTRICT`). Тааллуқ **ивазнашаванда** аст — сатр аз як ширкат ба ширкати дигар кӯчонида намешавад.
- **BR-CO-3** — `company_id` ҳангоми навиштан **аз tenant context** мӯҳр зада мешавад, **на аз input-и client**. Агар client `company_id`-и дигар фиристад, он рад ё нодида гирифта мешавад (ниг. INV-CO-4).
- **BR-CO-4** — Company бо **status** идора мешавад; сатри Company hard-delete намешавад дар MVP (soft lifecycle: `closed`). Ин таърих ва referential integrity-ро нигоҳ медорад.
- **BR-CO-5** — Ҳар Company ҳадди ақал **як Branch** дорад: ҳангоми сохтани Company як branch-и **primary (головной офис)** худкор сохта мешавад.
- **BR-CO-6** — Branch **primary**-ро deactivate ё delete кардан мумкин нест то он ки branch-и дигар primary таъин нашавад. Ширкат ҳамеша дақиқ як primary branch дорад.
- **BR-CO-7** — `default_currency`-и ширкат баъд аз пайдо шудани **ягон транзаксияи молиявӣ** (payment/contract) **тағйир дода намешавад** тавассути UI-и оддӣ (ниг. Edge case E-6). Пул дар ҳар record currency-tagged аст (default **TJS сомонӣ**, **USD** дастгирӣ); тағйири default валютаи record-ҳои таърихиро ретроактивӣ намекунад.
- **BR-CO-8** — Ширкат дар ҳолати `suspended` дастрасии staff-ро манъ мекунад ва public catalog-и онро пинҳон мекунад (§7 state table). Маълумот нест намешавад — танҳо блок мешавад.
- **BR-CO-9** — Numbering schemes (contract/receipt/booking) **per-company** аст ва аз settings хонда мешавад; рақамҳо дар доираи як Company (ё branch, ниг. Open Q) беист ва беназиранд.
- **BR-CO-10** — Корбар метавонад узви **якчанд** ширкат бошад, вале ҳар request дар context-и **дақиқ як** Company иҷро мешавад (ниг. Edge case E-1).

---

## 6. Data model (Модели маълумот)

> Каталоги пурраи entity → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md).

### 6.1 `Company` (aggregate root)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | UUIDv7 (Assumption A-1) — ordered, идор-friendly, tenant id-ро дар URL/log leak-и sequential намекунад. |
| `name` | varchar(255) | Номи расмии ҳуқуқӣ (юридический). Required. |
| `display_name` | varchar(255) | Номи намоишӣ дар UI/portal. Default = `name`. |
| `slug` | varchar(63) unique **global** | Идентификатори subdomain-safe (`[a-z0-9-]`). Global unique (на per-company). |
| `tax_id` | varchar(32) null | ИНН/tax ID. Формат → Open Q OQ-CO-2. Unique per country (Assumption). |
| `status` | enum | `trial \| active \| suspended \| closed` (§7). |
| `country` | char(2) | ISO-3166. Default `TJ`. |
| `default_currency` | char(3) | `TJS \| USD`. Default `TJS`. Дублшуда дар settings — ниг. §6.2 (source-of-truth = settings). |
| `default_language` | varchar(5) | `tg \| ru`. Default `tg`. |
| `timezone` | varchar(64) | IANA TZ. Default `Asia/Dushanbe`. |
| `plan` | varchar(32) null | Subscription tier (MVP: танҳо label, billing нест). |
| `trial_ends_at` | timestamptz null | Танҳо агар `status=trial`. |
| `activated_at` | timestamptz null | Вақти гузариш ба `active`. |
| `suspended_at` | timestamptz null | Вақти охирин suspend. |
| `suspended_reason` | text null | Сабаб (non_payment/tos_violation/manual/trial_expired). |
| `closed_at` | timestamptz null | Вақти close. |
| `created_by` | UUID null | Platform operator, ки сохт (не FK ба tenant user). |
| `row_version` | int | Optimistic locking (§9). |
| `created_at` / `updated_at` | timestamptz | Audit timestamps. |

> **Диққат:** `Company` худаш `company_id` **надорад** — он *худи* tenant аст. Ин ягона модели «tenant-aware» аст, ки берун аз tenant-scoped manager дастрас мешавад (ниг. INV-CO-5).

### 6.2 `CompanySettings` (1:1 бо Company)

Ҷадвали алоҳида, **не** JSONB-и калон дар `Company` (Decision D-3).

| Field | Type | Notes |
|---|---|---|
| `company_id` | UUID PK/FK → Company | 1:1. |
| `supported_currencies` | text[] | Зермаҷмӯи `{TJS, USD}`. Дорои `default_currency`. |
| `supported_languages` | text[] | Зермаҷмӯи `{tg, ru}`. |
| `booking_hold_hours` | int | Муддати нигоҳдории booking. Default → Assumption A-2 (72h). |
| `discount_approval_threshold_pct` | numeric(5,2) | Аз ин фоиз болотар → approval лозим. Ниг. [sales.md](./crm.md). |
| `contract_number_format` | varchar(64) | Масалан `C-{YYYY}-{SEQ:00000}`. |
| `receipt_number_format` | varchar(64) | Масалан `R-{YYYY}-{SEQ:00000}`. |
| `booking_number_format` | varchar(64) | Масалан `B-{YYYY}-{SEQ:00000}`. |
| `fiscal_year_start_month` | int (1–12) | Default 1. |
| `logo_file_id` | UUID null | FK → File (metadata). Binary дар object storage. |
| `primary_color` | varchar(9) null | Branding hex. |
| `notification_settings` | jsonb | Per-channel toggles → [../02-product/notification-matrix.md](../02-product/notification-matrix.md). |
| `feature_flags` | jsonb | Per-tenant toggles (MVP-и хурд). |
| `row_version` | int | Optimistic locking. |
| `updated_at` | timestamptz | |

### 6.3 `Branch` (филиал)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | UUIDv7. |
| `company_id` | UUID FK → Company | **NOT NULL**. Tenant-scoped. |
| `name` | varchar(255) | Required. |
| `code` | varchar(32) | Unique **per company** (`UNIQUE(company_id, code)`). |
| `status` | enum | `active \| inactive`. |
| `is_primary` | boolean | Дақиқ як `true` per company (partial unique index). |
| `address` | text null | |
| `phone` | varchar(32) null | |
| `timezone` | varchar(64) null | Override-и timezone-и company (optional). |
| `row_version` | int | Optimistic locking. |
| `created_at` / `updated_at` | timestamptz | |

**Constraints (DB-level):**
- `Branch`: `UNIQUE(company_id, code)`.
- `Branch`: partial unique — `UNIQUE(company_id) WHERE is_primary = true` (ягона primary).
- Ҳар tenant-scoped ҷадвал: `company_id NOT NULL`, index-и пешбар бо `company_id` (§16).
- FK-и cross-entity бояд ҳамширкат бошанд (INV-CO-3).

### 6.4 Муносибатҳо (ER, кӯтоҳ)

```
Company (1) ──< Branch (N)
Company (1) ──1 CompanySettings
Company (1) ──< Membership (N)   → users.md
Company (1) ──< Project (N)      → property.md
Company (1) ──< everything tenant-scoped (company_id FK)
Branch  (1) ──< Project/Lead/... (branch_id, nullable scope)
```

---

## 7. Tenant lifecycle (Workflow / State machine)

> Status transitions-и глобалӣ → [../05-data/status-transitions.md](../05-data/status-transitions.md).

### 7.1 States

| State | Маъно | Staff login | Writes | Public catalog | Customer portal |
|---|---|---|---|---|---|
| `trial` | Давраи санҷишӣ, `trial_ends_at` фаъол | ✅ | ✅ (лимитҳо → OQ-CO-3) | ✅ | ✅ |
| `active` | Ширкати фаъол/тасдиқшуда | ✅ | ✅ | ✅ | ✅ |
| `suspended` | Блокшуда (пардохт/ToS/manual/trial expired) | ❌ `403 tenant_suspended` | ❌ | ❌ (`404`) | ниг. OQ-CO-4 |
| `closed` | Хотимаёфта, маълумот барои export/purge | ❌ | ❌ | ❌ | ❌ |

### 7.2 Transitions

| From → To | Trigger | Actor | Side-effects |
|---|---|---|---|
| — → `trial` | `company.create` | Platform Operator | Primary branch + default settings сохта мешавад; `trial_ends_at` таъин; event `company.created`. |
| `trial` → `active` | `activate` | Platform Operator / billing | `activated_at` set; `trial_ends_at=null`; event `company.activated`. |
| `trial` → `suspended` | trial expiry (Celery Beat) ё manual | System / Operator | `suspended_reason=trial_expired`; event `company.suspended`. |
| `active` → `suspended` | `suspend` | Platform Operator | `suspended_at`, `suspended_reason`; Celery tasks-и ширкат pause (OQ-CO-5); event `company.suspended`. |
| `suspended` → `active` | `reactivate` | Platform Operator | `suspended_at=null`; event `company.reactivated`. |
| `active`/`suspended` → `closed` | `close` | Platform Operator | export window сар мешавад; event `company.closed`. (Purge → future/legal, OQ-CO-6.) |

```mermaid
stateDiagram-v2
    [*] --> trial: company.create
    trial --> active: activate
    trial --> suspended: trial_expired / suspend
    active --> suspended: suspend
    suspended --> active: reactivate
    active --> closed: close
    suspended --> closed: close
    closed --> [*]
```

**Decision D-1 — Lifecycle бо status (не hard delete/flag-и алоҳида).**
- *Rationale:* як state machine-и возеҳ; audit ва referential integrity нигоҳ дошта мешавад; suspend/reactivate бе аз даст додани маълумот.
- *Trade-off:* ҳар query бояд status-и tenant-ро ба назар гирад (middleware), на танҳо мавҷудияти сатр.
- *Risk:* фаромӯш кардани санҷиши status → tenant-и suspended кор мекунад. Mitigation: санҷиш дар middleware-и ягона + тест (§17).
- *Alternative (рад):* boolean `is_active` — барои 4 ҳолат нокифоя, сабаб ва вақтро намегирад.

---

## 8. Permissions (Дастрасӣ)

> Permission = string `"domain.action"`. Матритсаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

### 8.1 Tenant-scoped (дар дохили ширкат)

| Permission | Маъно | Scope-и пешфарз |
|---|---|---|
| `company.view` | Дидани profile-и ширкат | company |
| `company.update` | Таҳрири profile | company |
| `company.settings.view` | Дидани settings | company |
| `company.settings.update` | Таҳрири settings | company |
| `branch.view` | Дидани branch-ҳо | company/branch |
| `branch.create` | Сохтани branch | company |
| `branch.update` | Таҳрири branch | company/branch |
| `branch.deactivate` | Deactivate/reactivate branch | company |

### 8.2 Platform-scoped (super-admin, берун аз tenant)

| Permission | Маъно |
|---|---|
| `platform.company.create` | Сохтани tenant |
| `platform.company.activate` | Activate/reactivate |
| `platform.company.suspend` | Suspend |
| `platform.company.close` | Close |
| `platform.company.view_all` | Cross-tenant дидан |

> Platform permission-ҳо **ба нақшҳои tenant дода намешаванд**. Онҳо танҳо ба super-admin operators тааллуқ доранд ва аз entrypoint/auth-и алоҳида мегузаранд (§14, §15).

---

## 9. API considerations

> Каталоги endpoint → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Error envelope → [../06-api/errors.md](../06-api/errors.md). Ҳама зери `/api/v1/`.

### 9.1 Tenant API (context = company-и ҷорӣ)

| Method | Path | Perm | Эзоҳ |
|---|---|---|---|
| `GET` | `/api/v1/company` | `company.view` | Profile-и tenant-и ҷорӣ (ID аз context, на аз path). |
| `PATCH` | `/api/v1/company` | `company.update` | Optimistic lock: `If-Match: <row_version>`. |
| `GET` | `/api/v1/company/settings` | `company.settings.view` | |
| `PATCH` | `/api/v1/company/settings` | `company.settings.update` | |
| `GET` | `/api/v1/branches` | `branch.view` | Page/cursor pagination. |
| `POST` | `/api/v1/branches` | `branch.create` | `Idempotency-Key` дастгирӣ. |
| `GET` | `/api/v1/branches/{id}` | `branch.view` | Lookup ҳамеша tenant-scoped. |
| `PATCH` | `/api/v1/branches/{id}` | `branch.update` | `If-Match`. |
| `POST` | `/api/v1/branches/{id}/deactivate` | `branch.deactivate` | Guard: на primary (BR-CO-6). |

**Диққат:** дар tenant API `company_id` **ҳеҷ гоҳ дар URL/body қабул намешавад** — аз context. GET/PATCH `/company` ба tenant-и context-и ҷорӣ мувофиқ аст.

### 9.2 Platform API (cross-tenant, super-admin)

Namespace-и алоҳида, auth-и алоҳида:

| Method | Path | Perm |
|---|---|---|
| `POST` | `/api/v1/platform/companies` | `platform.company.create` (+ `Idempotency-Key`) |
| `GET` | `/api/v1/platform/companies` | `platform.company.view_all` |
| `POST` | `/api/v1/platform/companies/{id}:suspend` | `platform.company.suspend` |
| `POST` | `/api/v1/platform/companies/{id}:activate` | `platform.company.activate` |
| `POST` | `/api/v1/platform/companies/{id}:close` | `platform.company.close` |

**Decision D-2 — Platform API namespace-и ҷудо.**
- *Rationale:* амалҳои cross-tenant бояд аз tenant-scoped manager/middleware **берун** бошанд; омехтани онҳо хатари нашти isolation-ро зиёд мекунад.
- *Trade-off:* ду роҳи code барои company-management.
- *Risk:* агар platform endpoint дар tenant middleware афтад, ё баръакс — bug. Mitigation: routing + auth guard-и алоҳида, тест.
- *Alternative (рад):* ҳамон endpoint бо permission-и калон — cross-tenant leak-ро осон мекунад.

### 9.3 Response shape (кӯтоҳ)

```json
{
  "id": "018f...-7c",
  "name": "ТМ Сохтмон-Сервис",
  "display_name": "Sohtmon Servis",
  "slug": "sohtmon-servis",
  "status": "active",
  "default_currency": "TJS",
  "default_language": "tg",
  "timezone": "Asia/Dushanbe",
  "row_version": 7
}
```

Error (suspended) — unified envelope, ниг. [../06-api/errors.md](../06-api/errors.md):

```json
{ "error": { "code": "tenant_suspended", "message": "Ширкат муваққатан манъ шудааст.", "request_id": "..." } }
```

---

## 10. Events (Domain events)

> Event architecture → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · WebSocket → [../06-api/websocket-events.md](../06-api/websocket-events.md).

| Event | Вақт | Payload (кӯтоҳ) | Consumers |
|---|---|---|---|
| `company.created` | Баъди сохтани tenant + primary branch | `company_id, slug, status, trial_ends_at` | provisioning, notification, analytics |
| `company.activated` | trial→active | `company_id, activated_at` | billing, notification |
| `company.suspended` | →suspended | `company_id, reason, at` | access-gate cache invalidation, notification |
| `company.reactivated` | suspended→active | `company_id, at` | access-gate, notification |
| `company.closed` | →closed | `company_id, at` | export job, notification |
| `company.settings.updated` | Settings PATCH | `company_id, changed_keys[]` | settings-cache invalidation |
| `branch.created` | Branch POST | `company_id, branch_id, is_primary` | analytics |
| `branch.updated` | Branch PATCH | `company_id, branch_id, changed_keys[]` | — |
| `branch.deactivated` | Deactivate | `company_id, branch_id` | reassignment checks |

Ҳама event `company_id` дар envelope доранд — cross-domain reaction тавассути **domain event**, на direct ORM reach-in (dependency rule).

---

## 11. Validation (Тасдиқ)

- `name`: required, `1..255`, trim.
- `slug`: `^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$`, global unique, immutable баъди сохт (Assumption A-3 — subdomain/URL стабилӣ).
- `default_currency` ∈ `supported_currencies` ⊆ `{TJS, USD}`.
- `default_language` ∈ `supported_languages` ⊆ `{tg, ru}`.
- `timezone`: IANA-и эътиборнок.
- `tax_id`: формат → OQ-CO-2 (то он вақт танҳо length/charset).
- `Branch.code`: `^[A-Z0-9-]{1,32}$`, unique per company.
- `discount_approval_threshold_pct`: `0 ≤ x ≤ 100`.
- `booking_hold_hours`: `1 ≤ x ≤ 720`.
- Numbering format: бояд placeholder `{SEQ...}` дошта бошад.
- State transition: танҳо гузаришҳои иҷозатдодашуда (§7.2); дигар — `409 invalid_state_transition`.

---

## 12. Edge cases (Ҳолатҳои канорӣ)

- **E-1 — Multi-company user.** Корбар узви якчанд ширкат. Request бояд tenant-и фаъолро норавшан накунад: context аз JWT `company_id` claim (интихобшуда ҳангоми login/switch). Агар membership набошад → `403`. Ниг. [users.md](./accounts-memberships.md).
- **E-2 — Slug collision.** Global unique; ҳангоми POST duplicate → `409 slug_taken`.
- **E-3 — Deactivate primary branch.** Манъ (BR-CO-6) → `409 primary_branch_required`. Аввал primary-и дигар таъин кунед.
- **E-4 — Branch бо moҷудияти фаъол (projects/leads assigned).** Deactivate reassignment-ро cascade намекунад; guard/огоҳӣ (OQ-CO-1). MVP: deactivate иҷозат, вале assignment-ҳо бетағйир мемонанд.
- **E-5 — Suspend ҳангоми request-и фаъоли корбар.** In-flight request тамом мешавад; request-и нав `403 tenant_suspended` (access-gate дар middleware, cache invalidation аз event).
- **E-6 — Тағйири `default_currency` баъди транзаксия.** Блок (BR-CO-7) → `409 currency_locked`. Танҳо supported_currencies-ро васеъ кардан мумкин, default-ро не.
- **E-7 — Тағйири timezone.** Ба scheduled/Celery Beat jobs таъсир мерасонад; record-ҳои таърихӣ дар UTC нигоҳ дошта, намоиш аз tz-и нав. Огоҳии оператор.
- **E-8 — Trial expiry ҳангоми active session.** Access-gate дар request-и навбатӣ suspended-ро татбиқ мекунад; token invalidation фаврӣ нест (JWT). Mitigation → OQ-CO-4/short access TTL.

---

## 13. Failure scenarios (Сенарияҳои нокомӣ)

| Сенария | Рафтор | Код |
|---|---|---|
| Tenant context дар request нест (JWT бе `company_id`) | Рад | `403 tenant_context_missing` |
| Дархости cross-tenant (ID-и ширкати дигар) | Ҳамчун «мавҷуд нест» | `404 not_found` (INV-CO-2, D-4) |
| Ширкати suspended/closed | Рад | `403 tenant_suspended` / `410 tenant_closed` |
| Optimistic lock mismatch | Рад | `409 version_conflict` |
| Гузариши state-и ғайримумкин | Рад | `409 invalid_state_transition` |
| Race дар stamping-и `company_id` (concurrent write) | context per-request изолятсия; stamp атомӣ | — |
| DB constraint (company_id NULL) | Ҳеҷ гоҳ ба app намерасад | `500` + alert (bug) |

---

## 14. Tenant context & isolation mechanism (кӯтоҳ)

> Пурра → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md). Ин ҷо танҳо шакли меъморӣ.

```
Request → AuthMiddleware (JWT) → TenantMiddleware
         → company_id аз membership/JWT claim ҳал мешавад
         → set_current_company(company_id)  # contextvar (async-safe)
         → AccessGate: status ∈ {trial, active}? вагарна 403/410
View/ORM → TenantManager.get_queryset() бо company_id худкор филтр
Save     → company_id аз context мӯҳр зада мешавад (не аз input)
Response → clear_current_company()
```

```python
# Схематикӣ — на коди production.
class TenantManager(models.Manager):
    def get_queryset(self):
        cid = get_current_company()          # contextvar
        if cid is None:
            raise TenantContextMissing()      # fail-closed
        return super().get_queryset().filter(company_id=cid)

class TenantScopedModel(models.Model):
    company = models.ForeignKey("companies.Company", on_delete=models.RESTRICT)
    objects = TenantManager()                 # default = scoped
    all_tenants = models.Manager()            # unscoped, танҳо platform/migrations
    class Meta: abstract = True
```

**Decision D-5 — `objects` = scoped, unscoped manager номи возеҳ (`all_tenants`).**
- *Rationale:* default роҳи бехатар аст; developer барои cross-tenant бояд **қасдан** manager-и хос нависад — grep-friendly барои review/security.
- *Trade-off:* platform code бояд manager-и алоҳида истифода барад.
- *Risk:* истифодаи тасодуфии `all_tenants` → leak. Mitigation: lint/CI grep + code review (§17), permission gate.
- *Alternative (рад):* филтр дар ҳар view — такрор ва хатонок.

---

## 15. Security & Isolation invariants (Марказӣ)

> Threat model → [../08-security/threat-model.md](../08-security/threat-model.md). Cross-tenant access = **CRITICAL**.

**Isolation invariants (ивазнашаванда):**

- **INV-CO-1** — Ҳар tenant-scoped сатр `company_id NOT NULL` дорад. DB constraint, на танҳо app.
- **INV-CO-2** — Ягон query набояд сатри `company_id ≠ current_company`-ро баргардонад. Cross-tenant → натиҷа **холӣ/404**, на `403` (D-4: existence-и tenant дигарро leak накун).
- **INV-CO-3** — **Referential same-tenant:** ҳар FK-и cross-entity (мас. `Unit.project_id`) бояд ба сатри **ҳамон** `company_id` ишора кунад. App-level validation + (ҷое ки мумкин) composite FK `(company_id, id)`.
- **INV-CO-4** — Дар навиштан `company_id` аз **context** мӯҳр зада мешавад; input-и client барои `company_id` рад/нодида (BR-CO-3). Tenant spoofing манъ.
- **INV-CO-5** — Танҳо `Company` худаш ва platform code ба unscoped manager дастрасӣ доранд. Tenant код ҳамеша scoped.
- **INV-CO-6** — File access: authorization **пеш аз** signing-и URL; ва санҷиши `file.company_id == current_company` (private bucket + signed URL).
- **INV-CO-7** — Fail-closed: набудани tenant context → рад (`403`), на query-и бе филтр.
- **INV-CO-8** — Celery task-ҳо `company_id`-ро дар payload/header мебаранд ва context-ро дар worker барқарор мекунанд; task-и бе tenant context барои tenant-scoped кор рад мешавад.

Инвариантҳои ҳама-доменӣ → [../05-data/invariants.md](../05-data/invariants.md).

**Дигар тадбирҳо:**
- Platform action-ҳо (suspend/create) auth-и баландихтиёр + audit-и вазнин.
- IDOR prevention: object lookup ҳамеша аз scoped manager (`get_object_or_404(Model.objects, …)`), на аз `all_tenants`.
- Rate-limit ва tenant-aware quota (future).

---

## 16. Performance

- **Indexing:** ҳар tenant-scoped ҷадвал index-и composite бо `company_id` **пешбар** (`(company_id, <col>)`) дорад; query-ҳои бе `company_id` prefix бояд набошанд.
- **Settings cache:** `CompanySettings` дар Redis cache мешавад (key `settings:{company_id}`), invalidation аз event `company.settings.updated`. Сабаб: дар ҳар request хонда мешавад (currency/numbering/hold).
- **Access-gate cache:** status-и tenant кэш (кӯтоҳмуддат), invalidation аз suspend/activate event.
- **Partition (future, не MVP):** агар як tenant хеле калон шавад — table partitioning бо `company_id` баррасӣ мешавад (OQ-CO-7). Ҳозир rad — мураккабии барвақт.
- **N+1:** company/branch хурд; `select_related("company")` дар ҷойҳои гарм.

**Trade-off (shared schema):** «noisy neighbor» — як tenant-и калон метавонад ба дигарон таъсир расонад. *Mitigation:* index-и дуруст, statement timeout, monitoring per-company. *Alternative (рад):* db-per-tenant — операционан гарон барои даҳҳо-садҳо tenant.

---

## 17. Testing

- **Isolation test (ҳатмӣ):** tenant A наметавонад сатри tenant B-ро GET/PATCH/DELETE кунад (404). Барои ҳар endpoint-и tenant-scoped.
- **Missing-context test:** query бе tenant context → `TenantContextMissing`/`403`, на натиҷаи бе филтр.
- **Stamp test:** POST бо `company_id`-и client-и бегона → сатр бо `company_id`-и context сабт мешавад (INV-CO-4).
- **Referential same-tenant:** сохтани entity бо FK ба ширкати дигар → рад (INV-CO-3).
- **State machine:** ҳар transition-и иҷозатдодашуда/радшуда (§7.2), суспенд→дастрасӣ 403.
- **Primary branch invariant:** deactivate-и primary рад; ҳамеша дақиқ як primary.
- **Currency lock:** тағйири `default_currency` баъди payment → 409.
- **CI guard:** grep барои `all_tenants`/unscoped manager дар tenant код (security lint).
- Стратегияи умумӣ → [../11-quality/](../11-quality/).

---

## 18. Risks (Хатарҳо)

| Risk | Severity | Mitigation |
|---|---|---|
| Cross-tenant data leak (isolation bug) | **CRITICAL** | Scoped-by-default manager, fail-closed context, isolation tests, CI grep, code review, 404-not-403. |
| Noisy neighbor (shared schema) | High | Indexing, statement timeout, per-tenant monitoring; partition — future. |
| Фаромӯшии санҷиши tenant status | High | AccessGate дар middleware-и ягона + тест. |
| Client-supplied `company_id` spoofing | High | Stamp аз context (INV-CO-4), input `company_id` рад. |
| Blast radius: migration хато ба ҳама tenant | High | Shared schema — як migration ба ҳама; staged rollout, backup, review. |
| Referential cross-tenant FK | Med | Composite FK/validation (INV-CO-3). |
| JWT-и tenant-и suspended то expiry эътибор дорад | Med | Access-gate дар server-side (не танҳо token) + short access TTL. |

**Decision D-6 — Shared DB + Shared Schema (аз ADR, такрори кӯтоҳ).**
- *Rationale:* садҳо tenant-и хурд-миёна; як schema — operations/migration/cost осон; onboarding фаврӣ.
- *Trade-off:* isolation масъулияти app (не DB), blast radius калонтар.
- *Risk:* leak = CRITICAL (боло).
- *Alternatives (рад):* **schema-per-tenant** (isolation беҳтар, вале migration ×N, connection/search_path мураккаб); **db-per-tenant** (изолятсияи қавӣ, вале операционан гарон дар миқёс). Пурра → [../14-decisions/ADR-0002-multitenancy-shared-schema.md](../14-decisions/ADR-002-multi-tenancy.md).

---

## 19. Audit

> Модели `audit_log` append-only, глобалӣ → [../08-security/](../08-security/) / [../DECISIONS.md](../DECISIONS.md).

Ҳамаи амалҳои зерин audit мешаванд бо: `actor, company, branch, role, action, entity_type, entity_id, old, new, reason, request_id, ip, user_agent, ts, source`:

- Company create/update, settings update (diff-и `changed_keys`).
- Ҳар lifecycle transition — бо `reason` ҳатмӣ барои `suspend`/`close`.
- Branch create/update/deactivate.
- Platform action-ҳо (super-admin) — `source=platform`, audit-и алоҳида/вазнин.

Audit append-only аст; ислоҳ = reversal, на edit-и хомӯш (мувофиқи қоидаи умумии платформа).

---

## 20. Open questions & Assumptions

### Assumptions (тахминҳо — ниг. [../ASSUMPTIONS.md](../ASSUMPTIONS.md))
- **A-1** — `id` = UUIDv7 (ordered, sequential-leak нест). Тасдиқ дар ADR-и ID strategy.
- **A-2** — `booking_hold_hours` default = 72h (то тасдиқи business).
- **A-3** — `slug` immutable баъди сохт (subdomain стабилӣ).
- **A-4** — `tax_id` unique per country.

### Open questions (ниг. [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md))
- **OQ-CO-1** — Deactivate-и branch бо assignment-ҳои фаъол: block, cascade-reassign, ё огоҳӣ?
- **OQ-CO-2** — Формати расмии `tax_id` (ИНН) барои TJ (дарозӣ/checksum)?
- **OQ-CO-3** — Trial лимитҳо (max units/users/projects)?
- **OQ-CO-4** — Customer portal ҳангоми `suspended`: блок ё read-only?
- **OQ-CO-5** — Celery task-ҳои tenant-и suspended: pause, drop, ё continue?
- **OQ-CO-6** — Data retention/purge баъди `closed` (муддат, export format, legal)?
- **OQ-CO-7** — Numbering scope: per-company ё per-branch? (BR-CO-9 ҳоло per-company).
- **OQ-CO-8** — Table partitioning бо `company_id` — сатҳи tenant-и калон кай?

---

## 21. Acceptance criteria (Меъёрҳои қабул)

- [ ] `Company`, `CompanySettings`, `Branch` бо майдонҳои §6 ва constraint-ҳо (company_id NOT NULL, unique-ҳо, primary-branch partial unique) migration доранд.
- [ ] Сохтани Company primary branch + default settings-ро атомӣ месозад ва event `company.created` мебарорад.
- [ ] Tenant middleware context-ро аз JWT/membership ҳал мекунад; набудани context → `403` (fail-closed).
- [ ] Ҳамаи tenant-scoped model-ҳо scoped manager-ро default истифода мебаранд; unscoped танҳо `all_tenants`.
- [ ] Isolation test-ҳо: cross-tenant read/write → `404`; stamp аз context; referential same-tenant.
- [ ] State machine (§7.2) татбиқ ва тест шуда; suspended → `403 tenant_suspended`.
- [ ] Primary-branch ва currency-lock invariant-ҳо татбиқ (409-ҳои дуруст).
- [ ] Ҳамаи амалҳо (§19) ба `audit_log` менависанд; suspend/close `reason` талаб мекунанд.
- [ ] Platform API дар namespace-и алоҳида бо permission-ҳои `platform.*`, берун аз tenant middleware.
- [ ] Optimistic locking (`If-Match`/`row_version`) дар PATCH-ҳо.

---

### Related docs
[GLOSSARY](../GLOSSARY.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [Multi-tenancy arch](../04-architecture/multi-tenancy.md) · [Event architecture](../04-architecture/event-architecture.md) · [Users domain](./accounts-memberships.md) · [Property domain](./properties.md) · [Sales domain](./crm.md) · [Entity catalog](../05-data/entity-catalog.md) · [Invariants](../05-data/invariants.md) · [Status transitions](../05-data/status-transitions.md) · [Permissions matrix](../02-product/permissions-matrix.md) · [User roles](../02-product/user-roles.md) · [Business rules](../02-product/business-rules.md) · [Endpoint catalog](../06-api/endpoint-catalog.md) · [API errors](../06-api/errors.md) · [Threat model](../08-security/threat-model.md) · [Notification matrix](../02-product/notification-matrix.md)
