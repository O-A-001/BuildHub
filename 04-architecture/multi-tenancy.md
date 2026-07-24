# BuildHub — Multi-Tenancy (бисёриҷорагӣ / мультитенантность)

> **Модели интихобшуда:** `Shared DB + Shared Schema + company_id` (як database, як schema, ҳар сатр `company_id`).
> Ин ҳуҷҷат **меъмории иҷрокунандаи** (implementation) қарорро шарҳ медиҳад. Матни расмии қарор → [../14-decisions/ADR-002-multi-tenancy-shared-schema.md](../14-decisions/ADR-002-multi-tenancy.md).
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md). Assumption-ҳо → [../ASSUMPTIONS.md](../ASSUMPTIONS.md). Open Questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
> Қоидаҳои бизнеси марбут: **BR-001, BR-002, BR-003** → [../02-product/business-rules.md](../02-product/business-rules.md). Таҳдидҳо → [../08-security/threat-model.md](../08-security/threat-model.md).

---

## 1. Purpose (мақсад)

BuildHub як **multi-tenant SaaS** барои ширкатҳои сохтмонӣ ва девелоперон аст. Як instance-и система ба **бисёр ширкат** (tenant) хизмат мерасонад, вале **ҳеҷ ширкат набояд** додаҳои ширкати дигарро бинад, тағйир диҳад ё дар бораи мавҷудияташ хабар ёбад.

Ин ҳуҷҷат:
- се модели маъмули multi-tenancy-ро **муқоиса** мекунад (isolation / cost / ops / scale / blast-radius);
- **чаро** BuildHub `Shared DB + Shared Schema`-ро интихоб кард — бо rationale, risk ва mitigation;
- **чӣ тавр** tenant-isolation дар ҳама қабатҳо татбиқ мешавад: query, cache, Celery, WebSocket, storage, audit, report, import.

Мақсади амалӣ: developer пас аз хондани ин ҳуҷҷат донад, ки дар **кадом қабат** ва **бо кадом механизм** isolation-ро таъмин ва санҷад, то cross-tenant leak рӯй надиҳад.

## 2. Scope (доира)

**Дар доира:** application-level tenant isolation барои ҳама домейнҳои MVP (Company, Projects→Units, Pricing, CRM, Bookings, Contracts, Payments, Files, Audit, Notifications, Reports, Import), инчунин infrastructure-и муштарак (Postgres, Redis, Celery, Channels, object storage).

**Берун аз доира (ин ҷо не):**
- Матни расмии қарор ва alternative-и пурра → [ADR-002](../14-decisions/ADR-002-multi-tenancy.md).
- RBAC/scope ва permission — tenancy `company_id`-ро таъмин мекунад, вале **ки чӣ карда метавонад** дар доираи як tenant → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md), [../14-decisions/ADR-007-authorization-rbac.md](../06-api/authorization.md).
- Deployment/HA-и Postgres, Redis → [../10-infrastructure/](../10-infrastructure/).
- Sharding/db-per-tenant барои enterprise (Phase 3+) → Open Question поён.

## 3. Actors (иштироккунандагон)

| Actor | Робита бо tenancy |
|---|---|
| **Company (Tenant / ширкат)** | Воҳиди isolation. Ҳар данные ба **як** company тааллуқ дорад. |
| **Staff user** | Корманди як company; метавонад узви (membership) якчанд company бошад, вале дар як лаҳза дар **як** company фаъол аст (active tenant). |
| **Customer** | Харидор бо portal; ба company-и муайян баста. Танҳо додаҳои худ + каталоги оммавӣ. |
| **Super-admin (platform)** | Кормандони BuildHub; **берун аз tenant-scope**; идораи platform. Дастрасии cross-tenant танҳо тавассути super-admin app бо audit ва reason. |
| **Tenant middleware** | Ҷузъи техникӣ, ки company-и ҷориро аз JWT/membership муайян ва ба request/context мегузорад. |
| **TenantScopedManager** | Django manager, ки query-ро бо `company_id` пешфарз filter мекунад. |

## 4. Definitions (истилоҳҳои калидӣ)

- **Tenant** — ширкат (Company). Дар GLOSSARY: Company = Tenant = ширкат.
- **Tenant isolation** — кафолати он ки як tenant ба додаҳои tenant-и дигар дастрасӣ надорад.
- **Cross-tenant leak** — вайронии isolation (додаҳои ширкати A ба ширкати B расид). `CRITICAL`.
- **Active tenant / current company** — company-и ҷорӣ дар context-и request/task/connection.
- **Blast radius (радиуси зарар)** — миқдори tenant-ҳое, ки як incident/bug/downtime таъсир мерасонад.
- **Noisy neighbor (ҳамсояи бесарусадо)** — як tenant, ки бо бори зиёд ба performance-и дигарон таъсир мерасонад.
- **Tenant-scoped** — сатр/query/cache-key/task, ки бо `company_id` маҳдуд шудааст.

## 5. Business rules (қоидаҳои марбут — link, накн такрор)

Матни пурра → [../02-product/business-rules.md](../02-product/business-rules.md). Хулоса:

| BR | Қоида | Severity |
|---|---|---|
| **BR-001** | Cross-tenant дастрасӣ **манъ** аст | `CRITICAL` |
| **BR-002** | Ҳар сатри tenant `company_id` (FK→Company) дорад | `CRITICAL` |
| **BR-003** | Query бо tenant-scope **пешфарз** filter мешавад | `CRITICAL` |

Ин се қоида **асоси** ин ҳуҷҷатанд; ҳама механизми поён татбиқи амалии онҳо мебошад.

---

## 6. Модели multi-tenancy — муқоиса (қалби қарор)

Се модели маъмул:

1. **Shared DB + Shared Schema** — як database, як schema, ҳама tenant дар ҳамон jadval-ҳо; фарқкунӣ бо сутуни `company_id`. **← интихоби BuildHub.**
2. **Shared DB + Schema-per-tenant** — як database, вале ҳар tenant schema-и алоҳида (`tenant_123.units`).
3. **Database-per-tenant** — ҳар tenant database-и ҷудогона (ё instance).

### 6.1. Ҷадвали муқоиса

| Меъёр | Shared schema (`company_id`) | Schema-per-tenant | DB-per-tenant |
|---|---|---|---|
| **Isolation (изолятсия)** | Мантиқӣ (logical) — вобаста ба код; заифтарин физикӣ | Миёна — ҷудоии schema, як connection | Қавитарин — ҷудоии физикӣ |
| **Blast radius (bug)** | **Баланд** — як query нодуруст → leak байни ҳама | Миёна — маъмулан дар як schema | Паст — маҳдуд ба як DB |
| **Blast radius (downtime)** | Баланд — як DB меафтад → ҳама | Баланд — як DB | Паст — танҳо як tenant |
| **Cost (арзиш)** | **Пасттарин** — як пул connection/resource | Миёна | **Баландтарин** — N DB, N backup, N connection pool |
| **Ops/migration (миграция)** | **Осон** — як `migrate`, як версия schema | Мушкил — миграция ба N schema (loop, партиалӣ мешикананд) | Мушкил — миграция ба N DB, orchestration |
| **Onboarding tenant-и нав** | Фаврӣ — як `INSERT INTO company` | Сохтани schema + migrate | Provision-и DB (сонияҳо/дақиқаҳо) |
| **Scale (миқёс)** | Хуб то ~1000-ҳо tenant дар як DB; баъд sharding | Маҳдуд бо шумораи schema (Postgres catalog bloat) | Беохир уфуқӣ, вале гарон |
| **Cross-tenant reporting** | **Осон** — як query бо `GROUP BY company_id` (танҳо super-admin) | Мушкил — UNION байни schema | Хеле мушкил — federated query |
| **Per-tenant backup/restore** | Мушкил — filter бо `company_id`, logical export | Осон — `pg_dump --schema` | **Осонтарин** — `pg_dump` DB |
| **Per-tenant customization (index/tuning)** | Не | Маҳдуд | Ҳа |
| **Noisy neighbor** | Баланд — resource муштарак | Миёна | Паст |
| **Connection pooling** | Оптималӣ — як pool | Хуб — як pool, `search_path` иваз | Заиф — N pool ё pool калон |
| **Мутобиқат ба Modular Monolith** | **Аъло** — як ORM, як transaction | Хуб | Заиф — cross-DB transaction нест |

### 6.2. Чаро BuildHub Shared Schema-ро интихоб кард

**Rationale (сабаб):**
- **Тими хурд, оператсияи оддӣ.** Як database, як schema-version, як `python manage.py migrate` — бидуни orchestration-и N schema/DB. Ин бо қарори **Modular Monolith** ([ADR-001](../14-decisions/ADR-001-modular-monolith.md)) мувофиқ аст.
- **Транзаксияи ягона.** Booking/Contract/Payment якчанд домейнро дар **як** DB transaction (`SELECT FOR UPDATE`, ledger) ламс мекунанд; cross-DB transaction (db-per-tenant) инро вайрон мекард → [ADR-009](../06-api/api-principles.md), [ADR-010](../14-decisions/ADR-010-audit-log.md).
- **Onboarding-и фаврӣ.** SaaS self-serve: tenant-и нав = як сатр, бидуни provisioning-и infra.
- **Cross-tenant analytics барои platform.** Super-admin метрикаҳои платформаро бо як query мегирад.
- **Арзиш.** Даҳҳо/садҳо tenant дар як instance — арзиши маргиналии tenant тақрибан сифр.

**Trade-off (маҳдудият):** isolation **мантиқӣ** аст, на физикӣ — амнияти tenant ба **дурустии код** такя мекунад. Як `.objects.all()` бе tenant-scope = leak. Инро бо mitigation-и қабат-ба-қабат (поён) ҷуброн мекунем.

**Alternatives рад-шуда:**
- *Schema-per-tenant* — рад шуд: миграция ба садҳо schema шикананда, Postgres catalog bloat, мураккабии `search_path`, бидуни фоидаи ҷиддии isolation дар сатҳи app.
- *DB-per-tenant* — рад шуд барои Phase 1: арзиши operational (N backup/monitor/pool), нест шудани транзаксияи cross-domain-и ягона, onboarding-и суст. **Метавонад** барои tenant-и enterprise/premium дар оянда ҳамчун **hybrid** баргардад — ниг. Open Question OQ-MT-1.

**Risk + mitigation (ҷадвали асосии амният):**

| Risk | Severity | Mitigation |
|---|---|---|
| Query бе tenant-scope → cross-tenant leak | `CRITICAL` | `TenantScopedManager` пешфарз; lint/CI rule зидди `.objects` хом; code review; тестҳои isolation |
| Fake/spoofed `company_id` дар input | `CRITICAL` | `company_id` **ҳеҷ гоҳ** аз client қабул намешавад — фақат аз context (JWT/membership) |
| Missing `company_id` дар сатри нав | `CRITICAL` | DB `NOT NULL` + сатҳи Manager-и `create()` худкор мегузорад; DB constraint охирин дифоъ |
| Cache key бе tenant → leak байни tenant | `HIGH` | Ҳама cache key бо prefix-и `company_id` (поён §11) |
| Celery task бе tenant context | `HIGH` | `company_id` ҳатман дар task args + tenant context дар task |
| Blast radius баланд (як DB) | `HIGH` | HA/replica-и Postgres, backup, canary migration → [../10-infrastructure/](../10-infrastructure/) |
| Noisy neighbor | `MEDIUM` | Per-tenant rate limit, quota, monitoring; hard case → миграция ба dedicated |
| Super-admin cross-tenant misuse | `HIGH` | Ҳар дастрасии cross-tenant audit + reason + алоҳида app → §15 |

---

## 7. Data model (модели додаҳо — татбиқи `company_id`)

**Қоида:** ҳар jadval-и tenant-owned сутуни зерин дорад:

```
company_id  BIGINT  NOT NULL  REFERENCES company(id)
```

**Base model (pseudocode — фақат барои фаҳмонидан, НЕ production):**

```python
class TenantOwnedModel(models.Model):
    company = models.ForeignKey(
        "company.Company", on_delete=models.PROTECT,
        db_index=True, editable=False,   # company_id ҳеҷ гоҳ аз API форм тағйир намешавад
    )
    objects = TenantScopedManager()      # пешфарз tenant-filtered
    all_tenants = models.Manager()       # ФАҚАТ барои super-admin/system — explicit

    class Meta:
        abstract = True
```

**Категорияи jadval-ҳо:**

| Категория | Мисол | `company_id`? |
|---|---|---|
| **Tenant-owned** | Project, Building, Unit, Lead, Client, Booking, Contract, Payment, File-metadata, Audit-log, Notification | **Ҳа — NOT NULL** |
| **Platform-global** | Country, Currency, FeatureFlag, PlatformPlan, SystemConfig | Не (муштарак, read-mostly) |
| **Tenant-registry** | Company (худи tenant), CompanyMembership | `Company` = решаи tenant; membership `user_id + company_id` |
| **Cross-tenant (platform)** | Super-admin audit, billing/subscription | `company_id` nullable ё FK ба billing-аккаунт |

**Индекс ва constraint:**
- Ҳар index-и query-и зуд бояд **`company_id`-ро ҳамчун сутуни якум** дошта бошад (масалан `(company_id, status)`, `(company_id, created_at)`). Ин hot-path-ро зуд ва ба tenant баста нигоҳ медорад.
- Ҳар `UNIQUE` constraint-и бизнесӣ бояд **бо `company_id` composite** бошад. Мисол: рамзи Unit дар дохили як company беназир, вале не глобалӣ:
  ```sql
  UNIQUE (company_id, unit_code)
  ```
- FK-ҳои дохилидомейнӣ бояд ба сатре ишора кунанд, ки **ҳамон `company_id`** дорад (ниг. §12 validation).

Каталоги пурраи entity → [../05-data/entity-catalog.md](../05-data/entity-catalog.md). Invariant-ҳо → [../05-data/invariants.md](../05-data/invariants.md).

---

## 8. Workflow — гардиши tenant дар як request (жизненный цикл)

```
HTTP request
  │  Authorization: Bearer <JWT>  (claim: user_id, active_company_id)
  ▼
[1] AuthMiddleware        → user-ро аз JWT муайян мекунад
  ▼
[2] TenantMiddleware      → active_company_id-ро мегирад; membership-ро тасдиқ мекунад
  │                          (оё ин user узви ин company аст?)  → агар не: 403
  │                          company-ро дар request.tenant + threadlocal/contextvar мегузорад
  ▼
[3] Permission check      → RBAC domain.action + scope (дар доираи ҳамон company)
  ▼
[4] View / Service        → ORM query аз TenantScopedManager (company_id худкор)
  │                          company_id аз context, НЕ аз request body
  ▼
[5] Response              → фақат додаҳои ҳамон company
```

**Нуктаҳои калидӣ:**
- **`active_company_id` танҳо аз JWT/membership** меояд — **ҳеҷ гоҳ** аз body/query param-и client. Агар client `company_id` фиристад — сарфи назар/рад мешавад.
- Иваз кардани company (switch tenant) = гирифтани JWT-и нав бо `active_company_id`-и дигар (пас аз тафтиши membership). Ниг. [../14-decisions/ADR-006-authentication.md](../14-decisions/ADR-007-authentication.md).
- Context тавассути `contextvar` (async-safe барои Channels/ASGI) нигоҳ дошта мешавад, на танҳо threadlocal.

---

## 9. Permissions (робита бо tenancy)

Tenancy ва RBAC **ду қабати ҷудогона** мебошанд ва ҳар ду лозиманд:

1. **Tenancy (`company_id`)** — «**кадом** company-ро мебинӣ». Ҳамеша аввал татбиқ мешавад.
2. **RBAC + scope** — «дар дохили ин company **чӣ** карда метавонӣ» (branch/project/own).

> Танҳо RBAC бе tenancy кофӣ **нест**: manager-и company A набояд ҳатто бо permission-и дуруст додаҳои company B-ро бинад. Аввал tenant-filter, баъд permission.

Матритса → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md); нақшҳо → [../02-product/user-roles.md](../02-product/user-roles.md); қарор → [ADR-007](../06-api/authorization.md).

## 10. API (таъсир ба сатҳи API)

- **`company_id` дар request body/URL ҳеҷ гоҳ қабул намешавад** барои интихоби tenant. Он аз token-и authenticated меояд.
- Endpoint-ҳо зери `/api/v1/...` ба таври ноаён tenant-scoped мебошанд; namespace-и company дар URL нест (масалан `/api/v1/units/`, НЕ `/api/v1/companies/{id}/units/` барои корбари оддӣ).
- Хатоҳои марбут (envelope) → [../06-api/errors.md](../06-api/errors.md):
  - дархост ба resource-и tenant-и дигар → **`404 Not Found`** (НЕ `403`), то мавҷудияти resource ошкор нашавад (info-leak prevention).
  - user узви company нест → `403`.
- Каталоги endpoint → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md). Қарори API → [ADR-009](../06-api/api-principles.md).

---

## 11. Tenant-awareness дар ҳар қабат (қисми амалии асосӣ)

### 11.1. Query (ORM)

- **Пешфарз tenant-scoped.** `Model.objects` = `TenantScopedManager`, ки `filter(company_id=current_company())`-ро худкор илова мекунад.
- `current_company()` аз `contextvar`-и middleware гирифта мешавад. Агар context холӣ бошад (масалан скрипти система бе tenant) — Manager **хато мепартояд**, на ки ҳама сатрҳоро бармегардонад (fail-closed).
- Барои super-admin/system — **explicit** `Model.all_tenants.filter(...)`; ин ном қасдан «зишт» аст, то дар review дида шавад.
- **Манъ:** `.objects.all()`-и хом дар домейн бе tenant-scope. CI/lint rule ин patternро меғундорад.
- **Cross-tenant JOIN** манъ — ORM query набояд аз як company ба сатри company-и дигар reach кунад.

```python
# ✅ дуруст — tenant-scoped худкор
Unit.objects.filter(status="available")

# ⚠️ фақат super-admin, explicit ва audit
Unit.all_tenants.filter(company_id=target).aggregate(...)
```

**Defense-in-depth (ихтиёрӣ, Open Question OQ-MT-2):** Postgres **Row-Level Security (RLS)** ҳамчун хатти дуюми дифоъ дар сатҳи DB — `SET app.current_company = ...` дар як session/transaction. Дар Phase 1 асос app-level Manager аст; RLS баррасӣ мешавад.

### 11.2. Cache (Redis)

- **Ҳар cache key бо prefix-и `company_id`.** Формати ягона:
  ```
  co:{company_id}:{domain}:{entity}:{id_or_hash}
  # мисол: co:42:pricing:unit:1001
  ```
- Invalidation ҳам per-tenant: тоза кардани `co:{company_id}:pricing:*` ба tenant-и дигар даст намерасонад.
- Каталоги оммавӣ (public catalog) — cache-и per-company-и алоҳида (данные-и як девелопер).
- Global/platform reference (Currency, Country) — key бе company (муштарак, read-only).
- **Хатои маъмул:** кэши натиҷаи query бе company дар key → cross-tenant leak. `HIGH`.

### 11.3. Celery (async tasks + Beat)

- **`company_id` ҳатман дар task signature**-и explicit (позиционӣ ё kwarg), НЕ такя ба request context (task берун аз request иҷро мешавад).
  ```python
  send_booking_notification.delay(company_id=42, booking_id=1001)
  ```
- Дар оғози task — tenant context барқарор мешавад (`set_current_company(company_id)`), то ORM-и дохили task tenant-scoped кор кунад.
- **Beat / periodic tasks** (масалан «муддати booking гузашт»): task-и «диспетчер» бе tenant, ки **loop** мезанад ва барои ҳар company task-и фарзандии tenant-scoped мегузорад — на як query-и глобалии омехта.
- **Queue routing (ихтиёрӣ):** барои tenant-и калон queue-и алоҳида, то noisy-neighbor-ро дар async кам кунад — Open Question OQ-MT-3.
- Idempotency-key-и task ҳам бо company prefix. Қарори Celery → [ADR-004](../14-decisions/ADR-003-postgresql.md).

### 11.4. WebSocket / Realtime (Django Channels)

- Ҳангоми `connect`: authenticate → муайян кардани `active_company_id` аз JWT → **тасдиқи membership**. Агар нашавад: `close()`.
- **Channel group-ҳо бо company namespace:**
  ```
  co.{company_id}.notifications
  co.{company_id}.project.{project_id}.chessboard
  ```
- Broadcast **ҳеҷ гоҳ** ба group-и бе company namespace. Санҷиши subscribe: user наметавонад ба group-и company-и дигар join кунад (тафтиши сервер, НЕ такя ба client).
- Context дар consumer тавассути `contextvar` (ASGI async-safe). Event schema → [../06-api/websocket-events.md](../06-api/websocket-events.md).

### 11.5. Storage / Files (S3/MinIO)

- **Object key бо company prefix** — сегрегатсияи мантиқӣ ва ops-и осон:
  ```
  {company_id}/{domain}/{entity}/{uuid}.{ext}
  # мисол: 42/contracts/contract/9f3a...pdf
  ```
- Private bucket + **signed URL**; **authorization ПЕШ аз signing** — сервер санҷад, ки file-metadata `company_id` = company-и корбар, баъд URL имзо мекунад. Ниг. [ADR-008](../14-decisions/ADR-006-object-storage.md).
- File-metadata дар Postgres tenant-owned (`company_id`); дастрасӣ ба binary аз метадода-и tenant-scoped мегузарад — key-и S3-ро client ҳеҷ гоҳ мустақим намесозад.
- **Хатои маъмул:** signed URL-и file-и company-и дигар. Mitigation: authz пеш аз имзо + TTL кӯтоҳ.

### 11.6. Audit

- `audit_log` худаш tenant-owned: ҳар сабт `company` дорад (плюс `actor, branch, role, action, entity_type, entity_id, old, new, reason, request_id, ip, user_agent, ts, source`).
- Хондани audit tenant-scoped: company танҳо audit-и худро мебинад.
- **Дастрасии super-admin cross-tenant** ба audit — худаш ҳамчун event-и audit сабт мешавад (who read what, reason). Схема → [ADR-010](../14-decisions/ADR-010-audit-log.md), invariant → [../05-data/invariants.md](../05-data/invariants.md).

### 11.7. Reports & Analytics

- **Per-tenant report** (пешфарз): ҳама aggregation бо `WHERE company_id = :current` — TenantScopedManager татбиқ мекунад. Report наметавонад сатри company-и дигарро дар ҷамъбаст дохил кунад.
- **Cross-tenant / platform report** (super-admin only): explicit `all_tenants`, бо `GROUP BY company_id`, audit ва бе PII-и tenant дар ҷои номатлуб.
- Барои гузориши вазнин — эҳтимол read-replica ё materialized view **бо company_id ҳамчун сутуни аввали filter/index**. Каталоги гузоришҳо → [../02-product/reports-catalog.md](../02-product/reports-catalog.md).

### 11.8. Import (Excel / bulk)

- Ҳар сатри import-и tenant-owned **`company_id`-и корбари воридкунандаро** мегирад — аз context, **НЕ** аз сутуни файл (агар файл `company_id` дошта бошад — сарфи назар мешавад).
- Валидатсия: FK-ҳои дар файл ишорашуда (масалан project-и Unit) бояд ба **ҳамон company** тааллуқ дошта бошанд; вагарна сатр рад мешавад (BR-002, §12).
- Import-и калон тавассути Celery task бо `company_id` дар signature (§11.3); прогресс/натиҷа per-tenant.
- Batch дар транзаксия; хатои як сатр → сатҳи partial/rollback тибқи қоидаи import (ниг. business-rules).

---

## 12. Validation (санҷишҳо)

| # | Санҷиш | Қабат | Рафтор ҳангоми вайронӣ |
|---|---|---|---|
| V1 | `company_id` дар сатри нав холӣ нест | DB `NOT NULL` + Manager `create()` | `IntegrityError` / хатои сервер |
| V2 | `company_id` аз context, НЕ аз input | Serializer/Service | майдони input сарфи назар/`400` |
| V3 | FK-и марбут ҳамон `company_id` дорад (Unit→Project) | Service validation | `422` бо код (envelope) |
| V4 | User узви `active_company_id` аст | TenantMiddleware | `403` |
| V5 | Resource-и company-и дигар | Manager (404 табиӣ) | `404 Not Found` |
| V6 | UNIQUE composite бо `company_id` | DB constraint | `409 Conflict` |
| V7 | Import: сатр FK-и cross-tenant дорад | Import validator | сатр рад + гузориши хато |

Хатоҳо ва код → [../06-api/errors.md](../06-api/errors.md).

## 13. Edge cases (ҳолатҳои канорӣ)

- **User дар якчанд company (multi-membership).** Танҳо як `active_company_id` дар як token; switch = token-и нав. Query-ҳо ҳеҷ гоҳ ду company-ро омехта намекунанд.
- **User аз company хориҷ шуд (membership бекор).** Token-и ҷорӣ то expiry эътибор дорад? — Mitigation: тафтиши membership дар TenantMiddleware **ҳар request** (не танҳо ҳангоми login), то бекоршавӣ фаврӣ таъсир кунад. Ниг. OQ-MT-4.
- **Company ғайрифаъол/муаллақ (suspended).** Миёнбур: TenantMiddleware status-и company-ро санҷад; suspended → `403`/read-only.
- **Ҳазфи company.** Soft-delete тавсия — hard-delete-и cascade хатарнок (audit/ledger). Retention policy → Open Question.
- **Platform-global data-и муштарак** (Currency) — тағйир танҳо super-admin; кэши он бе company.
- **Super-admin бе active tenant.** Query-и оддӣ бояд fail-closed кунад (context холӣ → хато), то super-admin бехато ба «ҳама tenant» дастрасӣ **нагирад**; фақат `all_tenants`-и explicit.
- **Background/system job бе request.** Ҳатман `company_id`-ро explicit мегузорад (§11.3); вагарна fail-closed.

## 14. Failure scenarios (сенарияҳои нокомӣ)

| Сенария | Оқибат | Дифоъ / барқарорсозӣ |
|---|---|---|
| Developer `.objects.all()`-и хом навишт | Cross-tenant leak (`CRITICAL`) | Manager-и пешфарз fail-closed, CI lint, review, isolation test |
| `contextvar` дар async ба request-и дигар лағжид | Leak байни request | contextvar-и async-safe (НЕ threadlocal-и хом дар ASGI); тест зери concurrency |
| Cache key бе company | Корбар данные-и tenant-и дигарро дид | Helper-и ягонаи key-generation бо company prefix; ban-и key-и дастӣ |
| Celery task бе `company_id` | Task дар tenant-и нодуруст/бе scope | Санҷиши signature; task бе company context → fail |
| Postgres афтод | **Ҳама tenant** downtime (blast radius баланд) | HA/replica, failover, backup → [../10-infrastructure/](../10-infrastructure/) |
| Migration нодуруст | Ба ҳама tenant дар як бор | Canary/staging, backward-compatible migration, rollback plan |
| Noisy neighbor (tenant-и калон) | Кундшавии дигарон | Rate-limit/quota per-tenant; hard case → dedicated (OQ-MT-1) |

## 15. Security (амният)

- **Cross-tenant isolation = таҳдиди №1.** Модел physical isolation надорад → амният ба код такя мекунад → **defense-in-depth**: (1) Manager пешфарз, (2) `company_id` фақат аз context, (3) 404 барои resource-и бегона, (4) CI lint, (5) isolation test дар ҳар домейн, (6) эҳтимолан RLS дар DB (OQ-MT-2).
- **`company_id` ҳеҷ гоҳ аз client trusted** — anti-IDOR: тағйири ID дар URL наметавонад ба tenant-и дигар расад (Manager filter + 404).
- **Super-admin cross-tenant** — қабати ҷудогонаи app, ҳар амал audit + reason (§11.6). Least-privilege барои platform staff.
- **Signed URL** — authz пеш аз signing, TTL кӯтоҳ (§11.5).
- Threat model-и пурра → [../08-security/threat-model.md](../08-security/threat-model.md). Auth → [ADR-006](../14-decisions/ADR-007-authentication.md).

## 16. Performance (иҷроиш)

- **Index бо `company_id`-и пешванд** дар ҳама hot-path (`(company_id, ...)`); tenant-и калон ба tenant-и хурд halaqit намерасонад дар planner.
- Connection pooling ягона (PgBouncer) — як pool барои ҳама tenant, самаранок.
- Data-и tenant-и калон метавонад index-ро вазнин кунад — мониторинг per-tenant; дар оянда table partitioning бо `company_id` (Open Question OQ-MT-5) ё migration ба dedicated.
- Кэши per-tenant (§11.2) hot-read-ро кам мекунад бе хатари leak.
- Гузориши вазнин ба read-replica/materialized view бо filter-и `company_id`.

## 17. Testing (санҷиш)

- **Isolation test барои ҳар домейн (ҳатмӣ):** ду company-и тестӣ (A, B) сохта, тасдиқ кунед, ки корбари A **ҳеҷ гоҳ** сатр/файл/notification/cache/websocket-и B-ро намебинад — на дар list, на бо ID мустақим (404), на дар report/export.
- **CI static check:** ban-и `.objects.all()`-и хом дар домейн; ban-и `company_id` дар serializer input.
- **Concurrency test:** ду request-и ҳамзамони ду company дар ASGI — тасдиқи он ки `contextvar` намелағжад.
- **Celery test:** task бе `company_id` fail мешавад; task бо company танҳо scope-и худро мебинад.
- **Import test:** сатри cross-tenant FK рад мешавад (V7).
- Стратегияи умумӣ → [../11-quality/](../11-quality/).

## 18. Risks (хатарҳо — ҷамъбаст)

| Risk | Severity | Mitigation | Ҷой |
|---|---|---|---|
| Cross-tenant leak аз коди query | `CRITICAL` | Manager fail-closed + lint + test | §6.2, §11.1, §17 |
| `company_id` spoofing аз client | `CRITICAL` | Context-only, ban дар input | §8, §12 |
| Blast radius (як DB → ҳама) | `HIGH` | HA, backup, canary migration | §14, §16 |
| Cache/websocket/celery бе scope | `HIGH` | Prefix/ signature ҳатмӣ | §11.2–11.4 |
| Noisy neighbor | `MEDIUM` | Quota, rate-limit, dedicated | §14, §16 |
| Scale-и tenant-и enterprise | `MEDIUM` | Hybrid dedicated / sharding (оянда) | OQ-MT-1 |

## 19. Open questions (саволҳои кушода)

Феҳристи расмӣ → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). Марбут ба tenancy:

- **OQ-MT-1** — Hybrid: оё барои tenant-и enterprise/premium модели **dedicated DB/schema** пешниҳод шавад (opt-in), ва меъмории abstraction чӣ гуна бошад, то код надонад tenant дар куҷост?
- **OQ-MT-2** — Оё Postgres **RLS** ҳамчун хатти дуюми дифоъ дар Phase 1 ё баъд илова шавад (trade-off: complexity, `SET` per-session дар pooling)?
- **OQ-MT-3** — Celery: queue-и алоҳида барои tenant-и калон (noisy-neighbor дар async) — сиёсати routing?
- **OQ-MT-4** — Revocation-и membership: тафтиши ҳар-request (тоза, вале бори DB) ё кэши кӯтоҳ бо TTL?
- **OQ-MT-5** — Table partitioning бо `company_id` кай зарур мешавад (ҳадди ҳаҷм)?
- **OQ-MT-6** — Retention/ҳазфи company: soft-delete + anonymization vs hard purge (audit/ledger immutability-ро чӣ тавр нигоҳ дорем)?

## 20. Acceptance (меъёрҳои қабул)

Ин ҳуҷҷат/иҷро қабул мешавад агар:

- [ ] Ҳар jadval-и tenant-owned `company_id NOT NULL FK→Company` дорад; UNIQUE-ҳои бизнесӣ composite бо `company_id`.
- [ ] `TenantScopedManager` пешфарз аст ва **fail-closed** (context холӣ → хато, НЕ ҳама сатр).
- [ ] `company_id` **ҳеҷ гоҳ** аз client input қабул намешавад — фақат аз context (JWT/membership).
- [ ] Query, cache, Celery, WebSocket, storage, audit, report, import — ҳама tenant-scoped тибқи §11, бо намунаи мушаххаси key/signature.
- [ ] Resource-и tenant-и бегона `404` бармегардонад (НЕ `403`).
- [ ] Isolation test барои ҳар домейни MVP мавҷуд ва дар CI сабз.
- [ ] CI lint зидди `.objects.all()`-и хом ва `company_id`-и input фаъол.
- [ ] Дастрасии cross-tenant-и super-admin audit-шуда бо reason.
- [ ] Ҳар қарор дар ин ҳуҷҷат rationale/trade-off/risk/alternative дорад ва ба [ADR-002](../14-decisions/ADR-002-multi-tenancy.md) link мекунад.

---

> **Марбут:** [ADR-002](../14-decisions/ADR-002-multi-tenancy.md) · [ADR-001 Modular Monolith](../14-decisions/ADR-001-modular-monolith.md) · [Business Rules BR-001..003](../02-product/business-rules.md) · [Invariants](../05-data/invariants.md) · [Threat model](../08-security/threat-model.md) · [Errors](../06-api/errors.md) · [WebSocket events](../06-api/websocket-events.md) · [GLOSSARY](../GLOSSARY.md)
