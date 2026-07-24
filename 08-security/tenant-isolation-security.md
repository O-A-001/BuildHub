# BuildHub — Tenant Isolation Security (Амнияти ҷудокунии tenant) — **CRITICAL**

> **Security-документ, дараҷаи CRITICAL.** Забон: тоҷикӣ (кириллӣ); истилоҳи техникӣ — англисӣ; русӣ дар қавс.
> Ин ҳуҷҷат **амнияти tenant isolation**-ро муайян мекунад: enforcement layers, тестҳои ҳатмӣ, RLS-и оянда, scoping-и cache/Celery/WebSocket/file/export, leakage detection ва incident. Механизми техникии isolation (contextvar, `TenantScopedManager`, middleware wiring) → [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md) ва [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md).
>
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md) · Қарорҳо → [../DECISIONS.md](../DECISIONS.md) (ADR-002) · Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open Questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Таҳдидҳо → [./threat-model.md](./threat-model.md) *(планшуда)* · AuthZ → [./authorization-security.md](./authorization-security.md) · Incident → [./incident-response.md](./incident-response.md) · Audit → [./audit-policy.md](./audit-policy.md).

---

## 1. Purpose (Мақсад)

BuildHub аз **SHARED DB + SHARED SCHEMA** истифода мебарад (як database, як schema, ҳама tenant дар як ҷадвал бо ситуни `company_id`; Company = Tenant). Дар ин модел **ягона хатои query** метавонад ба **cross-tenant leakage** оварад — маълумоти ширкати A ба ширкати B. Ин **CRITICAL**-и мутлақи BuildHub аст.

Ин ҳуҷҷат source-of-truth барои:

- **enforcement layers** (defense-in-depth) — то ки хатои як қабат ба leakage наанҷомад;
- **mandatory tests** — тестҳое, ки набудани leakage-ро мунтазам исбот мекунанд (blocking дар CI);
- **scoping-и ҳама канал** — на танҳо DB, балки cache, Celery, WebSocket, file/S3, export, search, logs;
- **leakage detection** — signal ва monitoring;
- **incident response** барои leakage-и эҳтимолӣ.

> **Дар як ҷумла:** ҳар byte-и хондашуда/навишташуда/фиристодашуда бояд ба **як** `company_id`-и request-context тааллуқ дошта бошад; cross-tenant query = **CRITICAL security incident**.

---

## 2. Scope (Ҳудуд)

**Дар доира:**
- Enforcement layers (context → manager → constraint → RLS → test).
- Mandatory leakage test suite.
- PostgreSQL Row-Level Security (RLS) ҳамчун қадами оянда (defense-in-depth).
- Scoping-и non-DB каналҳо: **cache (Redis)**, **Celery tasks**, **WebSocket/Channels**, **file/S3 keys + signed URL**, **export/report**, **search index**, **logs/audit**.
- Leakage detection ва monitoring.
- Incident response барои cross-tenant leakage.

**Берун аз доира (link):**
- Механизми contextvar/middleware/`TenantScopedManager` муфассал → [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md).
- Модели tenancy ва wiring → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md).
- AuthZ/scope/IDOR → [./authorization-security.md](./authorization-security.md).
- File signed-URL security → [./file-security.md](./file-security.md).
- Caching design → [../04-architecture/caching.md](../04-architecture/caching.md); background jobs → [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md); realtime → [../04-architecture/realtime-architecture.md](../04-architecture/realtime-architecture.md).

---

## 3. Actors (Актёрон)

| Actor | Tenant-context | Хатари асосӣ |
| --- | --- | --- |
| Staff (Company) | як `company_id` (аз JWT) | query бе filter → дидани tenant-и дигар |
| Customer (portal) | як `company_id` + own | ҳамон |
| super_admin / support | **cross-company** (иҷозатдодашуда) | абузи дастрасӣ; фаромӯшии re-scope |
| Celery worker | context аз task-payload | fail: context set нашуда → global query |
| WebSocket consumer | context аз token/group | broadcast ба group-и tenant-и дигар |
| Developer | — | query-и нав бе scope; migration bug |
| Attacker | — | IDOR/tenant-probing (ниг. [./authorization-security.md](./authorization-security.md)) |

---

## 4. Definitions (Таърифҳо)

- **Tenant = Company = ширкат.** Ягона воҳиди isolation.
- **`company_id`** — FK → Company дар **ҳар** ҷадвали tenant-scoped; ситуни ҳатмӣ.
- **Tenant context** — request-scoped `current_company` (contextvar), манбаи ягонаи tenant барои query. Механизм → [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md).
- **`TenantScopedManager`** — ORM manager, ки ба ҳар read `company_id`-filter илова ва ба ҳар write `company_id`-ро stamp мекунад.
- **Cross-tenant leakage (утечка между тенантами)** — дидан/тағйири маълумоти tenant-и дигар. **CRITICAL.**
- **RLS (Row-Level Security)** — механизми PostgreSQL, ки дар сатҳи DB policy-и `company_id`-ро татбиқ мекунад (қабати оянда).
- **Scoping** — маҳдуд кардани ҳар канал (cache-key, task, channel-group, s3-prefix) ба як `company_id`.

---

## 5. Business rules (Қоидаҳои амниятӣ — ҳатмӣ, CRITICAL)

> Ҳама **MUST**. Ҳар вайроншавӣ = **CRITICAL** security finding ва incident.

1. **BR-TEN-1 (column mandatory).** Ҳар ҷадвали tenant-scoped ситуни `company_id NOT NULL` дорад (истиснои ҷадвалҳои global: `Company`, platform-config; рӯйхат дар [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md)).
2. **BR-TEN-2 (auto-filter).** Ҳар read тавассути `TenantScopedManager` `company_id`-filter мегирад; direct `objects.all()` бе scope дар код-и tenant **манъ**.
3. **BR-TEN-3 (auto-stamp).** Ҳар write `company_id`-ро аз context мегирад — **ҳеҷ гоҳ** аз request-body (ниг. BR-AUTHZ-5 дар [./authorization-security.md](./authorization-security.md)).
4. **BR-TEN-4 (same-tenant FK).** Ҳар FK бояд ба сатре ишора кунад, ки ҳамон `company_id`-ро дорад; cross-tenant FK манъ (constraint/тест).
5. **BR-TEN-5 (context required off-request).** Celery/Channels/management — пеш аз ҳар query context set мешавад; набудани context → **fail-closed** (deny/error), на global query.
6. **BR-TEN-6 (all channels scoped).** Cache-key, task-routing, WS-group, S3-prefix, export-file, search-doc — ҳама `company_id`-ро дар бар мегиранд.
7. **BR-TEN-7 (super-admin explicit).** Cross-company танҳо тавассути роҳи алоҳидаи platform, **explicit** re-scope, + ҳатман audit + огоҳӣ.
8. **BR-TEN-8 (test blocking).** Leakage test suite дар CI **blocking** аст; агар сабз набошад → deploy манъ.
9. **BR-TEN-9 (leak = incident).** Ҳар cross-tenant-blocked/detected → security event + incident triage (ниг. [./incident-response.md](./incident-response.md)).

---

## 6. Enforcement layers (defense-in-depth — панҷ қабат)

Ягон қабат ба танҳоӣ кофӣ нест. Хатои яке бо қабати дигар пӯшонида мешавад.

```text
[L1] Tenant context (contextvar + middleware)
       → current_company аз JWT company_id; request-scoped; тоза баъди request
       │
[L2] TenantScopedManager (ORM)
       → READ: auto WHERE company_id = ctx
       → WRITE: auto SET company_id = ctx (body нодида)
       → default manager барои tenant-model; unscoped .objects танҳо explicit/audited
       │
[L3] DB constraints
       → company_id NOT NULL; same-tenant FK (composite FK/trigger); CHECK
       │
[L4] PostgreSQL RLS (FUTURE — қабати оянда)
       → policy USING (company_id = current_setting('app.company_id'))
       → ҳатто raw SQL/ORM-bypass-ро дар сатҳи DB мебандад
       │
[L5] Test suite (CI, blocking)
       → per-model leakage test; cross-tenant probe; migration guard
```

### 6.1 L1 — Tenant context

- Middleware `company_id`-ро аз JWT (ниг. [./authentication-security.md](./authentication-security.md) §9.1 claims) мегирад ва ба contextvar мегузорад; баъди request **тоза** мекунад (async-safe).
- Набудани context дар код-и tenant → error (fail-closed), на "ҳама tenant".
- Механизми пурра → [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md).

### 6.2 L2 — `TenantScopedManager`

- Manager-и **default** барои ҳар tenant-model; developer автоматӣ scoped query мегирад.
- Unscoped access (`Model.all_objects`) танҳо барои роҳҳои махсус (super-admin, migration) — **explicit ном + audit** (grep-able, review-able).
- Write: `company_id` аз context stamp; агар body `company_id`-и дигар дошта бошад → рад + security event (кӯшиши tampering).

### 6.3 L3 — DB constraints

- `company_id NOT NULL` дар ҳама tenant-table.
- **Same-tenant FK:** composite key `(id, company_id)` + FK ба `(parent_id, company_id)` — то FK-и cross-tenant аз ҷиҳати сохторӣ имконнопазир бошад. (Assumption оид ба татбиқи композитӣ дар ҳама FK → ниг. [../05-data/invariants.md](../05-data/invariants.md).)
- CHECK/trigger барои invariant-и иловагӣ.

### 6.4 L4 — PostgreSQL RLS (FUTURE — defense-in-depth)

> **Қарор:** RLS дар **Phase 1 ҳатмӣ нест** (L1–L3+L5 кофӣ ҳисоб шуд), вале ҳамчун **қабати оянда**-и муҳим ба нақша гирифта шудааст.

- Ҳар connection `SET app.company_id = <ctx>` мегузорад; policy: `USING (company_id = current_setting('app.company_id')::bigint)`.
- Афзалият: ҳатто raw SQL, ORM-bug, ё analyst-query-и фаромӯшкардаи scope дар сатҳи **DB** баста мешавад — қабати ниҳоии backstop.
- **Rationale:** application-layer manager метавонад bypass шавад (raw SQL, `.extra()`, third-party); RLS дар DB-engine хатогии инсониро мебандад. **Trade-off:** мураккабии connection-management (session var дар pool бояд дуруст reset шавад — вагарна leakage-и баръакс!), баъзе overhead, migration-и мураккабтар. **Risk:** session-var-и нодуруст reset дар pgbouncer/pool → leakage; **mitigation:** `SET LOCAL` дар transaction, тести pool-reset. **Alternative:** танҳо application-layer — қабулшуда барои Phase 1 вале заифтар. → **Open Question:** графики фаъолсозии RLS ва pgbouncer-compat дар [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

### 6.5 L5 — Tests (§8)

Blocking CI suite — исботи мунтазами набудани leakage.

---

## 7. Scoping-и ҳама каналҳо (на танҳо DB)

Leakage танҳо аз DB нест. **Ҳар** канал бояд `company_id`-ро дар бар гирад (BR-TEN-6).

### 7.1 Cache (Redis)

- **Ҳар cache-key префикси `company_id` дорад:** `t:{company_id}:{domain}:{key}`. Rationale: вагарна корбари tenant B натиҷаи cache-и tenant A-ро мегирад.
- Pattern-invalidation ҳам tenant-scoped (`t:{company_id}:*`).
- Global cache (масалан platform-config) дар namespace-и ҷудо, бешубҳа non-tenant.
- Хатар: **cache-key collision** байни tenant → mitigation: prefix ҳатмӣ + тест. Дизайн → [../04-architecture/caching.md](../04-architecture/caching.md).

### 7.2 Celery tasks (background)

- Task-payload **ҳатман** `company_id`-ро дар бар мегирад; worker пеш аз ҳар query context set мекунад (BR-TEN-5).
- Набудани `company_id` дар payload → task **fail** (fail-closed), на global-run.
- **Периодик/beat tasks** (cross-tenant аз рӯи табиат, масалан "ҳисоботи ҳама tenant") → **per-tenant loop**: барои ҳар company context-ро алоҳида set/reset. Ҳеҷ гоҳ як query бе scope болои ҳама tenant (ба ҷуз platform-aggregate-и махсуси audited).
- Retry/serialization: context дар payload, на дар thread-local (worker метавонад task-и tenant-и дигарро баъдтар иҷро кунад). Дизайн → [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md).

### 7.3 WebSocket / Channels (realtime)

- Consumer ҳангоми connect `company_id`-ро аз token тасдиқ ва **танҳо** ба group-и tenant-и худ subscribe мешавад: `company.{company_id}.{topic}`.
- Broadcast/`group_send` ҳамеша ба group-и `company_id`-и муайян; **ҳеҷ гоҳ** global-broadcast болои ҳама.
- Ҳангоми authorize-и subscription → ҳамон object-level scope (ниг. [./authorization-security.md](./authorization-security.md)).
- Хатар: **wrong-group broadcast** → tenant B event-и tenant A-ро мегирад; mitigation: group-name аз context, тест. Дизайн → [../04-architecture/realtime-architecture.md](../04-architecture/realtime-architecture.md), events → [../06-api/websocket-events.md](../06-api/websocket-events.md) *(агар мавҷуд)*.

### 7.4 File / S3-MinIO

- **S3-key префикси tenant:** `company/{company_id}/{domain}/{uuid}`. Rationale: bucket-listing/misconfig-и IAM камтар хатарнок; key худаш tenant-ро нишон медиҳад.
- **Authorization ПЕШ аз signing:** пеш аз сохтани signed URL, санҷиши `file.company_id == ctx.company_id` + object-level scope. Signed URL кӯтоҳ-TTL.
- **Ҳеҷ гоҳ** signed URL барои key-и tenant-и дигар набояд сохта шавад — check пеш аз sign. Пурра → [./file-security.md](./file-security.md) ва [../04-architecture/file-storage.md](../04-architecture/file-storage.md).

### 7.5 Export / Report

- Query-и export **ҳатман** tenant+scope-filter пеш аз генератсия (Excel/PDF/CSV).
- Export-файл дар S3 бо tenant-prefix (§7.4); download танҳо барои ҳамон tenant + authorized user.
- Async export (Celery) → §7.2 (payload `company_id`, fail-closed).
- Хатар: report-и "ҳама maʼлумот" бе scope → mass-leakage; mitigation: repository-и export ҳамеша scoped manager истифода мебарад; тест. Каталог → [../02-product/reports-catalog.md](../02-product/reports-catalog.md).

### 7.6 Search index

- Ҳар document дар index `company_id` field дорад; ҳар query **ҳатман** `filter company_id=ctx` (як мисли DB).
- Re-index/bulk job → per-tenant scope. Дизайн → [../04-architecture/search.md](../04-architecture/search.md).

### 7.7 Logs / Audit / Metrics

- Log/audit сатрҳо `company_id` доранд (барои filter/incident), вале **як** сатр набояд маълумоти чанд tenant-ро омехта кунад.
- Метрика per-tenant label (эҳтиёт аз high-cardinality) ё aggregate-и бехавф.
- Audit модел → [./audit-policy.md](./audit-policy.md).

---

## 8. Mandatory tests (тестҳои ҳатмӣ — CI blocking)

> BR-TEN-8: агар ин suite сабз набошад → **deploy манъ**. Ин ягона роҳи мунтазами исботи набудани leakage дар shared-schema аст.

### 8.1 Стандартҳои тест

| Тест | Мазмун |
| --- | --- |
| **Per-model leakage** | барои ҳар tenant-model: seed tenant A + B; ҳамчун A → query → **ҳеҷ гоҳ** сатри B; count/ids танҳо A |
| **Cross-tenant read probe** | A кӯшиши `GET /resource/{B_id}` → **404** (ниг. [./authorization-security.md](./authorization-security.md) §9) |
| **Cross-tenant write probe** | A кӯшиши PATCH/DELETE-и объекти B → 404; DB бетағйир |
| **body company_id tampering** | A create бо `company_id=B` дар body → stamp аз context (A), body нодида; ё рад |
| **FK cross-tenant** | кӯшиши сохтани booking бо `unit_id`-и tenant-и B → рад (BR-TEN-4) |
| **Celery scope** | task бе `company_id` → fail; task-и A query танҳо A |
| **WS group** | consumer-и A event-и group-и B-ро **намегирад** |
| **Cache isolation** | cache-и A ба key-и B наомехта; invalidation-и A ба B таъсир намекунад |
| **Export scope** | export-и A танҳо сатрҳои A |
| **Unscoped-manager lint** | grep/AST: истифодаи `all_objects`/raw-SQL берун аз allow-list → CI fail |
| **Migration guard** | ҳар tenant-model-и нав бояд `company_id NOT NULL` дошта бошад — вагарна test/lint fail |
| **RLS test (вақте фаъол)** | raw SQL бе `SET app.company_id` → 0 сатр / error |

### 8.2 Автоматикунонӣ

- **Model-registry-driven:** тест per-model худкор аз registry-и tenant-model генератсия мешавад — то ки model-и нав фаромӯш нашавад.
- Fuzz: тасодуфӣ `id`-и tenant-и дигар → ҳамеша 404.
- Гузоштани ин suite дар CI-gate (ниг. [../11-quality/](../11-quality/)).

---

## 9. Leakage detection ва monitoring

| Signal | Манбаъ | Response |
| --- | --- | --- |
| `company_id` mismatch дар authorize | AuthZ layer (BR-AUTHZ-4) | `cross_tenant_blocked` event → alert |
| Query бе context дар tenant-code | runtime guard (fail-closed) | error + log + alert |
| Unscoped-manager истифода дар prod | grep-lint / runtime flag | CI fail / alert |
| Body `company_id` tampering | write-stamp guard | `tenant_tamper_attempt` event |
| Anomaly: user як `company_id`, объект дигар | audit-analysis | incident triage |
| RLS deny (вақте фаъол) | PG log | monitor |

- Ҳама signal → security event bus ([../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)) + alert.
- **Dashboards:** counter-и `cross_tenant_blocked` бояд дар норма ≈0; ҳар spike → таҳқиқ.
- Периодик **audit-scan:** намунаи query-log/audit барои mismatch-и `actor.company_id` vs `entity.company_id`.

---

## 10. Incident response (cross-tenant leakage)

> Leakage = **CRITICAL**. Роҳнамои пурра → [./incident-response.md](./incident-response.md); ин ҷо қадамҳои хоси tenant.

1. **Detect ва тасдиқ.** Signal (§9) ё гузориш; тасдиқ, ки маълумоти воқеӣ фош шуд (на танҳо blocked-attempt).
2. **Contain.** Endpoint/feature-и осебдидаро маҳдуд/хомӯш (feature-flag); агар код-и bad-scope → rollback.
3. **Scope-assessment.** Кадом tenant-ҳо, кадом объектҳо, чанд record, read ё write? Аз audit_log (`entity.company_id` vs `actor.company_id`) ҳисоб.
4. **Eradicate.** Ислоҳи query/scope; илова кардани тест-и regression (§8) барои ҳамон намуна.
5. **Notify.** Tenant-ҳои осебдида + (агар қонун талаб) мақомот — тибқи [./data-protection.md](./data-protection.md) ва incident-policy. Огоҳии дохилӣ.
6. **Post-mortem.** Сабаби решагӣ (кадом қабат ноком шуд), чаро L2–L5 нагирифт, чӣ илова мешавад (масалан тезонидани RLS).

**Severity:** ҳама cross-tenant read/write-и тасдиқшуда → **SEV-1/CRITICAL**.

---

## 11. Events (Ҳодисаҳо)

| Event | Триггер | Severity |
| --- | --- | --- |
| `tenant.cross_tenant_blocked` | authorize company_id mismatch | HIGH (blocked) |
| `tenant.tamper_attempt` | body company_id ≠ context | HIGH |
| `tenant.context_missing` | tenant-query бе context | HIGH (bug) |
| `tenant.leakage_detected` | leakage-и воқеӣ тасдиқшуда | **CRITICAL** |
| `tenant.superadmin_cross_access` | platform cross-company | INFO+audit (интизорӣ) |

Bus → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md).

---

## 12. Edge cases ва Failure scenarios

| Сенария | Рафтор |
| --- | --- |
| Context set нашуд (Celery/mgmt) | fail-closed → error, на global query |
| pgbouncer session-var carry-over (RLS) | `SET LOCAL` дар transaction; тести pool-reset; вагарна leakage-и баръакс |
| super_admin re-scope фаромӯш | explicit context-switch API; audit; UI огоҳӣ |
| Migration model-и нав бе `company_id` | migration-guard test fail (§8) |
| Raw SQL/`.extra()` бе filter | RLS (L4) мебандад; то он вақт — lint + review |
| Cache-key бе prefix | тест-и cache-isolation fail |
| WS wrong-group | тест-и WS fail |
| Bulk/import Excel | ҳар сатр `company_id` аз context stamp; import-и cross-tenant манъ (ниг. import-flow) |
| Analytics/BI read-replica | ҳамон scoping ё RLS дар replica; Assumption — берун аз MVP |

---

## 13. Security (Ҷамъбасти defense-in-depth)

1. **Context** (L1) — ягона манбаи tenant, request-scoped, fail-closed off-request.
2. **Manager** (L2) — auto-filter/stamp; unscoped танҳо audited.
3. **DB constraints** (L3) — NOT NULL + same-tenant FK.
4. **RLS** (L4, future) — backstop дар DB-engine.
5. **Tests** (L5) — blocking CI, model-registry-driven.
6. **All channels scoped** — cache/Celery/WS/S3/export/search/logs.
7. **Detection + incident** — signal, alert, SEV-1 response.
8. **Body `company_id` ҳеҷ гоҳ** trusted — ҳамеша аз context.

---

## 14. Audit (Аудит)

Ҳама воқеаи §11 ба [audit_log](./audit-policy.md): `actor`, `company`(context), `action`, `entity_type`, `entity_id`, `entity_company_id`(агар mismatch), `reason`, `ip`, `request_id`, `ts`, `source`. Super-admin cross-access **ҳатман** full-audit + огоҳии tenant (BR-TEN-7).

---

## 15. Performance (Иҷроиш)

- `company_id`-filter дар ҳар query — бояд **index-и leading `company_id`** дошта бошад (composite `(company_id, ...)`); ниг. [../05-data/indexing-strategy.md](../05-data/indexing-strategy.md). Бе он — full-scan.
- RLS overhead ночиз агар policy index-covered бошад.
- Cache-prefix — таъсири ночиз, вале hit-rate per-tenant (эҳтиёт аз cache-fragmentation).
- Per-tenant beat-loop — барои tenant-и зиёд batching/pagination.

---

## 16. Testing → §8 (mandatory suite)

Ба §8 нигаред — ин ҷузъи муҳимтарини ҳуҷҷат аст ва CI-blocking. Ҳамчунин:
- Load-test бо чанд tenant ҳамзамон → санҷиши набудани context-bleed дар async/worker.
- Chaos: context-reset-и нодуруст → бояд fail-closed, на leak.

---

## 17. Risks (Хавфҳо)

| Risk | Эҳтимол | Таъсир | Mitigation |
| --- | --- | --- | --- |
| Query-и нав бе scope (developer) | миёна | **критикӣ** | default-scoped manager, lint, model-driven test |
| Raw SQL bypass | паст | критикӣ | review, RLS (future) |
| pgbouncer session-var leak (RLS) | паст | критикӣ | SET LOCAL, pool-test |
| Non-DB канал leak (cache/WS/S3) | миёна | баланд | prefix/group scoping, тест |
| Celery context missing | миёна | баланд | fail-closed, payload company_id |
| super_admin abuse | паст | критикӣ | audit, огоҳии tenant, 2FA |
| Missing index → scan (DoS) | миёна | миёна | leading company_id index |

---

## 18. Open Questions

Марказ → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). Марбут:

- Графики фаъолсозии **RLS** ва pgbouncer/pool-compat (SET LOCAL)?
- Same-tenant FK: композитӣ дар ҳама FK ё танҳо critical-tables?
- super_admin cross-access: огоҳии tenant real-time ҳатмӣ?
- Read-replica/BI: RLS ё app-scope?
- Metrics per-tenant cardinality-и қобили қабул?

---

## 19. Acceptance (Меъёри қабул)

Ин ҳуҷҷат "иҷрошуда" агар:

1. Ҳама tenant-model `company_id NOT NULL` + default `TenantScopedManager`.
2. Auto-filter (read) ва auto-stamp (write, body нодида) татбиқ; unscoped танҳо audited.
3. Same-tenant FK constraint (ё тест) барои critical-tables.
4. Ҳама non-DB канал scoped: cache-prefix, Celery-payload+fail-closed, WS-group, S3-prefix, export, search.
5. Mandatory leakage suite (§8) сабз ва **CI-blocking**, model-registry-driven.
6. Detection signals + alert + SEV-1 incident-flow.
7. RLS ҳамчун future-layer ҳуҷҷатшуда бо plan (Open Question).
8. cross_tenant/tamper/context-missing → event + audit.
9. Leading `company_id` index дар query-path.

---

> **Навиштаҷот:** ин source-of-truth барои **амнияти tenant isolation (CRITICAL)**. Механизми техникӣ → [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md); tenancy-модел → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md); IDOR/AuthZ → [./authorization-security.md](./authorization-security.md); AuthN → [./authentication-security.md](./authentication-security.md); ADR-002 дар [../DECISIONS.md](../DECISIONS.md).
