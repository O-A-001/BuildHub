# Imports & Exports — домени Data Import/Export (импорт/экспорти маълумот)

> Домени **cross-cutting** (байнисоҳавӣ) BuildHub Core — механизми ягонаи **импорти** маълумот
> аз файл (Excel/CSV) ба домҳои дигар (Units, Unit pricing, Leads, Clients) ва **экспорти**
> маълумот ба файл (XLSX/CSV/PDF). Ин домен **engine**-и импорт/экспортро таъмин мекунад:
> upload → parse → map → validate → preview → dedup → confirm → import → report → rollback,
> ҳамааш **async (Celery)**, бо **row-level error**, **idempotency**, **tenant isolation**-и
> қатъӣ ва **export security**.
>
> Ин домен маълумотро **худаш** тағйир намедиҳад — балки тавассути **service layer**-и домени
> ҳадаф (Properties, CRM, Clients) сатрҳоро месозад/навсозӣ мекунад (dependency rule: direct
> ORM reach-in манъ). Ин ҷо: файл, job, mapping, validation, dedup, batch, provenance, rollback.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст:
> (импорт), (выгрузка), (сторно).

Ҳуҷҷатҳои алоқаманд:
- Терминология → [../GLOSSARY.md](../GLOSSARY.md)
- Workflow-и муфассали Excel → [../07-workflows/excel-import.md](./imports-exports.md)
- Домҳои ҳадаф: Properties/Unit → [./properties.md](./properties.md) · CRM/Lead → [./crm.md](./crm.md) · Client → [./clients.md](./clients.md) · Finance → [./finance.md](./finance.md) · Bookings → [./bookings.md](./bookings.md)
- Rollҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md) · Reports → [../02-product/reports-catalog.md](../02-product/reports-catalog.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)
- Threats → [../08-security/threat-model.md](../08-security/threat-model.md) · Files/object storage → [../10-infrastructure/](../10-infrastructure/)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose

Домени **Imports & Exports** ду қобилияти байнисоҳавиро таъмин мекунад:

1. **Import** — қабули маълумоти оммавӣ аз файли **Excel (XLSX)** ё **CSV**, тафтиши он
   сатр ба сатр, нишон додани **preview** ба корбар, ҳалли **такрор (duplicate)** ва баъд
   сохтани/навсозии сатрҳо дар домени ҳадаф (масалан **Unit**-ҳо дар [./properties.md](./properties.md),
   **Lead**-ҳо дар [./crm.md](./crm.md)) — **бе гум кардани яклухтии (integrity) маълумот**.
2. **Export** — тавлиди файли **XLSX/CSV** (ё **PDF** барои гузориш) аз маълумоти дохилии
   ширкат бо **authorization-и қатъӣ пеш аз тавлид**, tenant/scope filter, audit ва
   signed URL-и кӯтоҳмуддат.

Ин домен ҷавобгар аст барои:

- **Модели ягонаи `ImportJob`/`ExportJob`** — як lifecycle, як монитор, як set-и permission,
  сарфи назар аз он ки чӣ импорт/экспорт мешавад.
- **Pipeline-и муайян**: upload → parse → map → validate → preview → dedup → confirm →
  import → report → rollback (§7).
- **Row-level validation & error reporting** — ҳар сатр алоҳида; файли комил бо як сатри
  хато рад намешавад (partial success).
- **Idempotency** дар се сатҳ: job (Idempotency-Key + file hash), row (natural key /
  `source_row_key`), confirm (double-confirm бехатар) — §11.
- **Async background** тавассути Celery: parse/validate/import/export/rollback — вазифаҳои
  вазнин ҳеҷ гоҳ дар request-цикл иҷро намешаванд (§17).
- **Provenance & rollback** — ҳар сатри сохташуда бо `import_job_id` тамға мешавад; batch
  метавонад **баргардонида** шавад (бо маҳдудиятҳои қатъӣ, §12).
- **Export security** — signing танҳо баъди authorization, private bucket, TTL, audit,
  rate-limit, PII/финансӣ ҳимоя (§18.2).

Ин домен **ҷавобгар нест** барои: қоидаҳои бизнеси домени ҳадаф (онҳо аз service layer-и ҳамон
домен меоянд), ledger-и молиявӣ (→ [./finance.md](./finance.md)), тавлиди мазмуни гузориш
(reports-catalog танҳо таъриф медиҳад → [../02-product/reports-catalog.md](../02-product/reports-catalog.md)),
интеграцияи бонкӣ/statement import (**NOT IN MVP**, ниг. [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).

---

## 2. Scope

**In scope (MVP):**

- `ImportJob`, `ImportRow`, `ImportRowError`, `ImportProfile` (mapping template), `ExportJob`.
- Формати вуруд: **XLSX** (Excel) ва **CSV**; encoding UTF-8/UTF-8-BOM (+ fallback Windows-1251
  барои файлҳои мероси русӣ, Assumption A-IE-1).
- **Import targets (MVP):** `unit` (воҳидҳо), `unit_pricing` (нархнома), `lead` — ҳамоҳанг бо
  permission-ҳои мавҷуда (`unit.import`, `lead.import` дар
  [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)). `client` — пешниҳод,
  ниг. O-IE-2.
- Pipeline-и пурраи §7 бо interactive mapping ва preview.
- Per-row validation, dedup (skip/attach/create/update), partial success, error report (файли XLSX/CSV-и хатоҳо).
- **Export targets (MVP):** `client` list, `unit`/chessboard snapshot, `finance` data, `report`
  (Excel/PDF), `audit_log` — ҳамоҳанг бо `client.export`, `finance.export`, `report.export`,
  `audit.export`.
- Async (Celery) бо progress (WS), signed download URL, TTL/cleanup.
- Idempotency, tenant isolation, audit, rollback (маҳдуд).

**Out of scope (ин домен / MVP):**

- Bank statement import / эквайринг / интеграцияи бонкӣ — **NOT IN MVP** ([../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).
- Форматҳои дигар: **XLS** (binary кӯҳна), ODS, JSON/XML bulk — future (O-IE-6).
- Two-way sync/live connector (Google Sheets API, 1С API) — future.
- Scheduled/recurring export (cron) — future; MVP танҳо on-demand (O-IE-4).
- ETL-и таҳлилӣ ба data warehouse — future.
- Тавлиди мазмуни худи гузориш (formulas/layout) — [../02-product/reports-catalog.md](../02-product/reports-catalog.md).

---

## 3. Actors

| Actor | Тавсиф | Муносибат бо Imports/Exports |
|---|---|---|
| Import operator (оператори импорт) | корманде ки маълумоти оммавӣ бор мекунад | `imports.create`, mapping, `imports.confirm` (+ permission-и target, §14) |
| Sales manager | импорти Lead-и худ, экспорти рӯйхати худ | `lead.import` (scoped), `client.export` (own scope) |
| Company admin | админи ширкат (Tenant) | ҳамаи import/export, `imports.rollback`, танзими `ImportProfile` |
| Finance role | экспорти молиявӣ | `finance.export`, `report.export` (§18.2) |
| System (Celery worker) | parse/validate/import/export/rollback | иҷрокунандаи async; `actor=system` дар audit |
| Customer (харидор) | — | **дастрасӣ НЕСТ** ба import/export-и дохилӣ (танҳо portal-и худ) |
| Super-admin (platform) | оператори платформа | **бе** дастрасии контенти tenant; ниг. [../08-security/threat-model.md](../08-security/threat-model.md) |

> **Композитсияи ваколат (муҳим).** Оғози импорти target `T` ду permission-ро талаб мекунад:
> **(1)** `imports.create` (идораи job) **ва (2)** permission-и захираи домени ҳадаф —
> `unit.import` / `lead.import` / `client.import`. Ҳамин тавр export: `exports.create` **ва**
> `{target}.export`. Ин AND-и қатъист (§14). Rollҳо → [../02-product/user-roles.md](../02-product/user-roles.md).

---

## 4. Definitions

Танҳо ба ин домен хос; таърифи умумӣ → [../GLOSSARY.md](../GLOSSARY.md).

- **Import job (кори импорт)** — як воҳиди корӣ, ки як файли боршударо аз upload то
  import/rollback пеш мебарад. Дорои `target_type`, `mode`, `column_mapping`, ҳолат ва натиҷа.
- **Import row (сатри импорт)** — як сатри маълумоти файл, ки алоҳида validate/dedup/import
  мешавад ва ҳолати худро дорад (`VALID`/`INVALID`/`DUPLICATE`/`IMPORTED`/…).
- **Column mapping (харитаи сутунҳо)** — мутобиқати сутуни файл → майдони entity
  (масалан `"Рақами хона" → unit.code`). Метавонад дастӣ ё аз `ImportProfile` авто бошад.
- **Import profile (шаблони харита)** — mapping-и захирашуда барои такрори импорт бо ҳамон
  сохтори файл (per company + per target).
- **Dry-run / preview** — validate-и пурра бидуни навиштан; корбар натиҷаро (valid/invalid/
  duplicate) пеш аз confirm мебинад.
- **Dedup (антидубликат)** — ошкор ва ҳалли такрор бо **natural key** (масалан `unit.code`
  дар як project; `lead.phone_normalized`).
- **Import mode (режими навишт)** — `CREATE_ONLY` / `UPSERT` / `UPDATE_ONLY` (§10).
- **`source_row_key`** — калиди устувори сатр аз файл (аз натурал key ё сутуни `external_id`),
  барои idempotency ва re-import (§11).
- **Batch / provenance (пайдоиш)** — ҳар сатри сохта/навсозишуда `import_job_id` мегирад; ин
  асоси **rollback** аст (§12).
- **Export job (кори экспорт)** — тавлиди async-и файл аз query-и tenant-scoped бо authorization
  пеш аз тавлид ва signed URL баъд.
- **Signed URL** — URL-и муваққатии имзошуда ба object storage (private bucket); дастрасӣ **баъди**
  authorization, на бо худи URL (§18.2).

---

## 5. Data model

> Store: PostgreSQL, shared DB + shared schema. Ҳар сатр `company_id` дорад (tenant scope). ID = UUID.
> Файлҳои binary дар **S3-compatible / MinIO** (private bucket); дар Postgres танҳо metadata + key
> (→ [../10-infrastructure/](../10-infrastructure/)). Каталоги пурра → [../05-data/entity-catalog.md](../05-data/entity-catalog.md).

### 5.1 `ImportJob` (jadval: `io_import_job`)

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope; **ҳамеша** дар filter; index |
| `target_type` | enum `ImportTarget` | не | `UNIT` \| `UNIT_PRICING` \| `LEAD` \| `CLIENT` (§5.6) |
| `target_scope` | jsonb | ҳа | контексти ҳадаф, масалан `{project_id}` барои UNIT (scope + natural key) |
| `status` | enum `ImportStatus` | не | §5.6, §7; default `UPLOADED` |
| `mode` | enum `ImportMode` | не | `CREATE_ONLY` (default) \| `UPSERT` \| `UPDATE_ONLY` |
| `file_format` | enum `FileFormat` | не | `XLSX` \| `CSV` |
| `file_key` | varchar | не | object storage key (private bucket); binary дар S3/MinIO |
| `file_name` | varchar | не | номи аслии файл (нишон додан) |
| `file_size` | bigint | не | байт; ниг. лимит §9.1 |
| `file_sha256` | char(64) | не | hash-и мундариҷа → idempotency (§11), re-upload detection |
| `charset` | varchar | ҳа | UTF-8 / UTF-8-BOM / windows-1251 (detected; §9.1) |
| `sheet_name` | varchar | ҳа | барои XLSX (default: аввалин sheet) |
| `header_row` | int | не | рақами сатри сарлавҳа (default 1) |
| `column_mapping` | jsonb | ҳа | харитаи сутун→майдон (§8); null то map |
| `profile_id` | FK→ImportProfile | ҳа | агар аз шаблон |
| `total_rows` | int | ҳа | шумораи сатрҳои маълумот (баъди parse) |
| `processed_rows` | int | не | default 0; барои progress (§17) |
| `counts` | jsonb | не | ҷамъбаст: `{valid, invalid, duplicate, imported, updated, skipped, failed}` |
| `dedup_policy` | jsonb | ҳа | амали пешфарз барои duplicate: `skip`/`attach`/`update`/`error` (§10) |
| `error_file_key` | varchar | ҳа | object key-и файли хатоҳо (баъди validate/import) |
| `result_summary` | jsonb | ҳа | ҳисоботи ниҳоӣ (§7.4) |
| `idempotency_key` | varchar | ҳа | аз header `Idempotency-Key` (upload) |
| `is_rolled_back` | bool | не | default false |
| `rolled_back_at` | timestamptz | ҳа | |
| `expires_at` | timestamptz | ҳа | auto-cleanup-и job-и нотамом (draft, §7.5) |
| `row_version` | int | не | optimistic locking |
| `created_at` / `updated_at` | timestamptz | не | |
| `created_by` | FK→User | ҳа | (null барои system) |

### 5.2 `ImportRow` (jadval: `io_import_row`)

Як сатр барои ҳар сатри маълумоти файл. Барои файлҳои калон (то ~5 000 сатр, A-019) ин
метавонад пас аз `COMPLETED` archived/pruned шавад (ниг. §17, retention).

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope (denormalized) |
| `import_job_id` | FK→ImportJob | не | index |
| `row_number` | int | не | рақами сатр дар файл (1-based, аз header) |
| `status` | enum `RowStatus` | не | §5.6; default `PENDING` |
| `raw` | jsonb | не | арзишҳои хом (сутун→text), тавре хонда шуд |
| `mapped` | jsonb | ҳа | арзишҳои typed баъди mapping+parse |
| `source_row_key` | varchar | ҳа | natural key-и муайяншуда (§11) |
| `dedup_action` | enum `DedupAction` | ҳа | `SKIP`\|`ATTACH`\|`CREATE`\|`UPDATE` (баъди dedup) |
| `matched_entity_id` | UUID | ҳа | агар duplicate/upsert — ID-и entity-и мавҷуд |
| `created_entity_id` | UUID | ҳа | ID-и сатри сохта/навсозишуда (провенанс + rollback) |
| `error_count` | int | не | default 0 |
| `created_at` | timestamptz | не | |

### 5.3 `ImportRowError` (jadval: `io_import_row_error`)

Хатоҳои сатҳи майдон/сатр (row-level). Як сатр метавонад якчанд хато дошта бошад.

| Field | Type | Тавсиф |
|---|---|---|
| `id` | UUID (PK) | |
| `import_row_id` | FK→ImportRow | index |
| `field` | varchar null | майдони мушкил (null = хатои сатрӣ) |
| `code` | varchar | коди хато, масалан `required`, `invalid_number`, `unknown_project`, `duplicate_code` |
| `message` | text | паёми хондашаванда (localized TJ/RU) |
| `severity` | enum | `ERROR` (сатр рад) \| `WARNING` (иҷозат, вале эҳтиёт) |

### 5.4 `ImportProfile` (jadval: `io_import_profile`)

Шаблони mapping-и такроршаванда (per company + target).

| Field | Type | Тавсиф |
|---|---|---|
| `id` | UUID (PK) | |
| `company_id` | FK→Company | tenant scope |
| `target_type` | enum `ImportTarget` | |
| `name` | varchar | масалан «Импорт аз 1С», «Прайс-лист Excel» |
| `column_mapping` | jsonb | сутун(сарлавҳа/индекс)→майдон + transform (§8) |
| `defaults` | jsonb | арзишҳои пешфарз барои майдонҳои холӣ |
| `dedup_policy` | jsonb | амали пешфарзи duplicate |
| `is_active` | bool | soft-disable |

### 5.5 `ExportJob` (jadval: `io_export_job`)

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope |
| `target_type` | enum `ExportTarget` | не | `CLIENT`\|`UNIT`\|`FINANCE`\|`REPORT`\|`AUDIT` |
| `format` | enum `ExportFormat` | не | `XLSX`\|`CSV`\|`PDF` (PDF танҳо REPORT) |
| `status` | enum `ExportStatus` | не | `QUEUED`\|`RUNNING`\|`COMPLETED`\|`FAILED`\|`EXPIRED` |
| `filters` | jsonb | не | параметрҳои query (санҷида + scoped; §18.2) |
| `applied_scope` | jsonb | не | scope-и воқеӣ (company/branch/project/own) ки татбиқ шуд — барои audit |
| `row_count` | int | ҳа | шумораи сатрҳои содиршуда |
| `file_key` | varchar | ҳа | object key (private bucket) |
| `file_sha256` | char(64) | ҳа | integrity |
| `expires_at` | timestamptz | ҳа | TTL-и файл (auto-delete; §18.2) |
| `download_count` | int | не | default 0 (барои single/limited-use, audit) |
| `created_at` | timestamptz | не | |
| `created_by` | FK→User | не | |

### 5.6 Enums (ҷамъбаст)

```
ImportTarget  = UNIT | UNIT_PRICING | LEAD | CLIENT          # MVP; CLIENT → O-IE-2
ImportStatus  = UPLOADED | PARSING | PARSED | VALIDATING | VALIDATED
              | CONFIRMED | IMPORTING | COMPLETED | COMPLETED_WITH_ERRORS
              | FAILED | ROLLED_BACK | CANCELLED | EXPIRED
ImportMode    = CREATE_ONLY | UPSERT | UPDATE_ONLY
RowStatus     = PENDING | VALID | INVALID | DUPLICATE | SKIPPED
              | IMPORTED | UPDATED | FAILED
DedupAction   = SKIP | ATTACH | CREATE | UPDATE
FileFormat    = XLSX | CSV
ExportTarget  = CLIENT | UNIT | FINANCE | REPORT | AUDIT
ExportFormat  = XLSX | CSV | PDF
ExportStatus  = QUEUED | RUNNING | COMPLETED | FAILED | EXPIRED
```

**Terminal import statuses** = `{COMPLETED, COMPLETED_WITH_ERRORS, FAILED, ROLLED_BACK, CANCELLED, EXPIRED}`.
Каталоги ягонаи status → [../05-data/status-transitions.md](../05-data/status-transitions.md).

### 5.7 Relations (диаграмма)

```
Company (1) ──< ImportJob ──< ImportRow ──< ImportRowError
                   │
ImportProfile (0..1) ┘ (шаблони mapping)
Company (1) ──< ExportJob

ImportRow.created_entity_id  ──►  Unit / Lead / Client …   (provenance; → ./properties.md, ./crm.md, ./clients.md)
Файлҳо (upload + error report + export result)  ──►  S3/MinIO private bucket  (→ ../10-infrastructure/)
```

---

## 6. Business rules

BR-идентификаторҳо ба [../02-product/business-rules.md](../02-product/business-rules.md) синхрон мешаванд (ин ҷо контексти домен).

- **BR-IE-01** — Ҳар `ImportJob`/`ExportJob` ба **як** Company тааллуқ дорад; `company_id`
  immutable ва аз **context (JWT/membership)**, **ҳеҷ гоҳ аз файл ё body**. Сутуни `company_id`
  дар файл **нодида** гирифта мешавад (CRITICAL, §18.1).
- **BR-IE-02** — Импорт маълумотро **танҳо тавассути service layer**-и домени ҳадаф месозад/навсозӣ
  мекунад; direct ORM reach-in ба ҷадвали домени дигар манъ (dependency rule → [../DECISIONS.md](../DECISIONS.md)).
  Ҳамаи invariant/BR-и домени ҳадаф (масалан `unit.code` unique дар project) эҳтиром мешаванд.
- **BR-IE-03** — Validation **row-level**: файл бо як сатри хато **рад намешавад**; сатрҳои
  `VALID` метавонанд импорт шаванд, `INVALID` дар error report мемонанд (partial success).
- **BR-IE-04** — Ҳеҷ навишт то **confirm-и возеҳи корбар** рух намедиҳад. `parse`/`validate`/
  `preview` **read-only**-и домени ҳадафанд (dry-run).
- **BR-IE-05** — Dedup ҳатмист: пеш аз import, ҳар сатр бо natural key бо маълумоти мавҷуда
  санҷида мешавад; амал (`SKIP`/`ATTACH`/`CREATE`/`UPDATE`) аз `dedup_policy` ё интихоби корбар.
- **BR-IE-06** — Idempotency: (a) upload бо ҳамон `Idempotency-Key` ё ҳамон `file_sha256` дар
  ҳамон Company → job-и мавҷуд бармегардад, job-и нав насоз; (b) confirm-и такрорӣ → ҳамон
  натиҷа, сатр дубора насоз (§11).
- **BR-IE-07** — Импорт **атомии per-batch нест**, балки **per-row (ё per-chunk)** commit
  мешавад — то файли калон як транзаксияи азим насозад. Ҳар сатр дар транзаксияи хурди худ;
  rollback тавассути provenance (§12), НЕ DB-transaction rollback.
- **BR-IE-08** — Provenance: ҳар entity-и сохта/навсозишуда `import_job_id` (ё сабти
  provenance) мегирад — асоси rollback ва audit.
- **BR-IE-09** — Rollback фақат сатрҳои **ҳамин job**-ро бармегардонад ва танҳо агар онҳо
  **бехатар** бошанд (бе dependent-и муҳим); rollback-и immutable/ledger (Payment) манъ — ба
  ҷои он reversal/сторно (§12).
- **BR-IE-10** — Export танҳо баъди **authorization-и пурра** (permission + scope) файл тавлид
  мекунад; signing/URL **баъди** санҷиш (§18.2). Файли export TTL дорад ва auto-delete мешавад.
- **BR-IE-11** — Ҳама амалҳои import/export дар `audit_log` сабт мешаванд (кӣ, чӣ, кай, чанд
  сатр, кадом scope); export-и PII/финансӣ ҳатман (§20).
- **BR-IE-12** — Импорт/экспорти файлҳои вазнин **ҳамеша async (Celery)**; синхронӣ иҷро
  намешавад (A-017/A-019). Preview метавонад барои файли хеле хурд синхронӣ бошад (Assumption A-IE-3).
- **BR-IE-13** — Формати дастгиришаванда: **XLSX** ва **CSV** (UTF-8/BOM; windows-1251 fallback).
  Дигар форматҳо (XLS/ODS) рад бо `unsupported_format`.
- **BR-IE-14** — Файл virus-scan (recommended/future, ниг. [../DECISIONS.md](../DECISIONS.md)) —
  дар MVP quarantine + type/size check; сканкунӣ Open Question O-IE-5.

---

## 7. Workflow & state (import pipeline)

### 7.1 Pipeline-и мантиқӣ

Тартиби корбар: **upload → parse → map → validate → preview → dedup → confirm → import →
report → rollback**. `map` мантиқан пеш аз `validate` меояд (validation ба mapping вобаста аст);
корбар метавонад map-ро иваз кунад ва **дубора validate** кунад (halqa map⇄validate то confirm).

```
[upload]                         # файл → S3, ImportJob(status=UPLOADED)
   │ (Celery: parse)
[parse]  → PARSING → PARSED      # хондани header + total_rows + sample; charset/format detect
   │
[map]                            # column_mapping (дастӣ ё аз ImportProfile) — дар PARSED/VALIDATED
   │ (Celery: validate — dry-run)
[validate] → VALIDATING → VALIDATED
   │                             # per-row typed parse + BR-и target (read-only) + dedup scan
[preview]                        # корбар counts + sample-и valid/invalid/duplicate-ро мебинад
   │  (map-ро иваз кунад? → бозгашт ба map, дубора validate)
[dedup]                          # корбар dedup_action-и умумӣ/пер-сатрро интихоб мекунад
   │ (POST confirm, Idempotency-Key)
[confirm] → CONFIRMED
   │ (Celery: import)
[import] → IMPORTING → COMPLETED | COMPLETED_WITH_ERRORS | FAILED
   │                             # сатрҳои VALID тавассути service layer сохта/навсозӣ мешаванд
[report]                         # result_summary + error_file_key (файли хатоҳо)
   │ (агар лозим: POST rollback)
[rollback] → ROLLED_BACK         # provenance-based, бо маҳдудият (§12)
```

### 7.2 State transition table (қатъӣ)

| # | Аз | Ба | Trigger / action | Guard | Actor |
|---|---|---|---|---|---|
| I1 | (нав) | `UPLOADED` | `imports.create` (upload файл) | type/size/format OK; permission composite (§14) | Operator |
| I2 | `UPLOADED` | `PARSING`→`PARSED` | Celery parse | файл хонда шуд; header ёфт шуд | System |
| I3 | `UPLOADED`/`PARSED` | `FAILED` | parse error | файли вайрон/формати нодуруст | System |
| I4 | `PARSED`/`VALIDATED` | (ҳамон) | `imports.map` set/update mapping | ҳама майдони required map шуд | Operator |
| I5 | `PARSED`/`VALIDATED` | `VALIDATING`→`VALIDATED` | Celery validate (dry-run) | mapping мавҷуд | System |
| I6 | `VALIDATED` | `CONFIRMED` | `imports.confirm` (Idempotency-Key) | ≥1 сатри VALID; dedup_policy set | Operator |
| I7 | `CONFIRMED` | `IMPORTING` | Celery import оғоз | — | System |
| I8 | `IMPORTING` | `COMPLETED` | ҳамаи VALID импорт, 0 failed | — | System |
| I9 | `IMPORTING` | `COMPLETED_WITH_ERRORS` | қисме импорт, баъзе `FAILED` дар навишт | — | System |
| I10 | `IMPORTING` | `FAILED` | нокомии ҷиддӣ (масалан target service down) | сатрҳои коркардшуда боқӣ (provenance) | System |
| I11 | `COMPLETED`/`COMPLETED_WITH_ERRORS` | `ROLLED_BACK` | `imports.rollback` | дар тирезаи rollback; сатрҳо бехатар (§12) | Admin |
| I12 | `UPLOADED`/`PARSED`/`VALIDATED` | `CANCELLED` | `imports.cancel` | ҳанӯз confirm нашуд | Operator |
| I13 | `UPLOADED`/`PARSED`/`VALIDATED` | `EXPIRED` | Celery Beat cleanup | `now ≥ expires_at`, confirm нашуд (§7.5) | System |

**Гузаришҳои МАНЪ (намуна):**
- Аз terminal (`COMPLETED*`/`FAILED`/`ROLLED_BACK`/`CANCELLED`/`EXPIRED`) → ба validate/confirm манъ.
- `CONFIRMED`/`IMPORTING` → `CANCELLED` манъ (навишт оғоз шуд; истифода бар rollback баъди тамом).
- `ROLLED_BACK` → import дубора манъ (job-и нав созед).

### 7.3 Изоҳи мантиқи map⇄validate

> **Decision — validation ду маротиба: `validate` (dry-run, read-only) ва import (write).**
> - Rationale: корбар бояд **пеш аз навишт** дид (preview) ки чанд сатр valid/invalid/duplicate
>   аст; ин хатогиро дар манбаъ (файл) ислоҳ мекунад, на дар DB.
> - Trade-off: коркарди дукарата (validate + import) — ҳисоби иловагӣ.
> - Risk: байни validate ва import маълумоти target тағйир ёбад (масалан Unit-и нав бо ҳамон
>   `code` сохта шуд) → **re-check дар import** ҳатмист (validate кофӣ нест, §10.3).
> - Alternative (рад): танҳо validate-и optimistic + import → бе preview корбар кӯр импорт мекунад,
>   хатогиҳо танҳо баъд маълум → таҷрибаи бад ва тоза кардани сахт.

### 7.4 Report (ҳисобот)

Баъди import:
- `result_summary` (jsonb): `{total, imported, updated, skipped, invalid, failed, duration_ms, started_at, finished_at}`.
- `error_file_key`: файли **XLSX/CSV-и хатоҳо** — ҳамон сутунҳои аслӣ + сутунҳои иловагӣ
  `_row`, `_status`, `_errors` (рамз+паём) — то корбар онро ислоҳ карда **дубора бор кунад**.
- WS event `imports.job.completed` (→ [../06-api/websocket-events.md](../06-api/websocket-events.md)) +
  notification (→ [../02-product/notification-matrix.md](../02-product/notification-matrix.md)).

### 7.5 Cleanup-и job-и нотамом

> **Decision — job-и `UPLOADED`/`PARSED`/`VALIDATED`-и confirm-нашуда `expires_at` дорад ва
> auto-cleanup мешавад (Celery Beat, масалан 7 рӯз, Assumption A-IE-4).**
> - Rationale: файлҳои бор-шуда-вале-рад-шуда дар storage ва `ImportRow`-ҳо ҷамъ мешаванд.
> - Trade-off: корбар бояд дар тиреза confirm кунад, вагарна аз нав бор мекунад.
> - Risk: гум шудани кори нотамом → notification пеш аз expiry.
> - Alternative (рад): нигоҳдории бемаҳдуд — storage/DB bloat.

---

## 8. Column mapping & profiles

### 8.1 Сохтори `column_mapping`

Харитаи сутуни файл (аз рӯи **сарлавҳа** ё **индекс**) → майдони entity, бо transform-и ихтиёрӣ.

```json
{
  "version": 1,
  "match_by": "header",
  "columns": [
    { "source": "Рақами хона", "target": "code",       "required": true },
    { "source": "Ошёна",        "target": "floor_number","transform": "int" },
    { "source": "Масоҳат, м2",  "target": "area_total",  "transform": "decimal", "decimal_sep": "," },
    { "source": "Нарх/м2",      "target": "price_per_sqm","transform": "money",   "currency": "TJS" },
    { "source": "Ҳолат",         "target": "status",      "transform": "enum",
      "map": { "озод": "available", "фурӯхта": "sold", "бронь": "reserved" } }
  ],
  "constants": { "project_id": "…uuid…" }
}
```

- **`match_by`**: `header` (аз номи сутун) ё `index` (аз рақами сутун — барои файли бесарлавҳа).
- **`transform`**: `text`/`int`/`decimal`/`money`/`bool`/`enum`/`date`/`phone`/`email` —
  parser-и муайян бо коди хатои муайян (§9.2). Ба таври қатъӣ **whitelisted** (бе eval).
- **`constants`**: арзиши устувор барои ҳама сатрҳо (масалан `project_id` барои target UNIT).

### 8.2 Auto-map ва profile

- Ҳангоми parse, система кӯшиш мекунад сутунҳоро бо номи майдонҳо/alias-ҳо (fuzzy, TJ/RU/EN)
  **пешниҳод** кунад; корбар тасдиқ/ислоҳ мекунад.
- Корбар метавонад mapping-ро ҳамчун `ImportProfile` захира кунад ва дафъаи оянда авто истифода барад.
- **Assumption A-IE-2:** BuildHub **шаблони расмии Excel** барои ҳар target медиҳад (сарлавҳаҳои
  стандартӣ) — ин auto-map-ро қариб комил мекунад (ҳамоҳанг бо A-019 «формати шаблон аз BuildHub»).

### 8.3 Validation-и mapping

- Ҳама майдони `required`-и target бояд map шаванд, вагарна `mapping_incomplete`.
- Як майдони target ду сутун гирад → `mapping_conflict`.
- Сутуни номаълум (бе target) → нодида (warning), НЕ хато.

---

## 9. Validation

### 9.1 File-level (ҳангоми upload/parse)

| Санҷиш | Қоида | Error code |
|---|---|---|
| Format | танҳо `.xlsx`/`.csv` (content-type + magic bytes, на танҳо пасванд) | `unsupported_format` |
| Size | `file_size ≤` лимит (Assumption A-IE-5: 20 MB) | `file_too_large` |
| Rows | `total_rows ≤` лимит (A-019: 5 000; hard cap config) | `too_many_rows` |
| Charset | UTF-8/UTF-8-BOM; агар не → detect (windows-1251); агар номаълум | `charset_undetected` |
| Sheet | XLSX: sheet мавҷуд; бе sheet-и холӣ | `sheet_not_found`/`empty_file` |
| Header | сатри сарлавҳа ёфт шуд (`header_row`) | `header_not_found` |
| Corrupt | файли вайрон/паролдор | `file_corrupt`/`file_encrypted` |

### 9.2 Row-level (ҳангоми validate — dry-run)

Барои ҳар сатр: parse-и typed мутобиқи `transform`, баъд **BR-и домени ҳадаф** (read-only,
тавассути validator-и service layer). Хатоҳо ба `ImportRowError` навишта мешаванд.

| Намуна (target=UNIT) | Қоида | Error code |
|---|---|---|
| `code` | ҳатмӣ; unique дар project (scope) | `required` / `duplicate_code` |
| `floor_number` | integer; дар ҳудуди building | `invalid_number` / `floor_out_of_range` |
| `area_total` | Decimal > 0 | `invalid_number` |
| `price_per_sqm` | Decimal ≥ 0, currency ∈ {TJS, USD} | `invalid_money` / `currency_unsupported` |
| `status` | ∈ enum-и Unit (баъди map) | `invalid_enum` |
| project ref | `project_id` мавҷуд ва ҳамон Company | `unknown_project` |
| (target=LEAD) contact | яке аз (phone∨email) | `contact_required` |
| (target=LEAD) phone | E.164/normalizable | `phone_invalid` |

- **`severity=ERROR`** → сатр `INVALID`, импорт намешавад. **`WARNING`** → импорт мешавад,
  вале дар report қайд (масалан «нарх аз миёнаи project хеле дур»).
- Формати хатоҳо → unified error envelope: [../06-api/errors.md](../06-api/errors.md).

---

## 10. Deduplication & write modes

### 10.1 Natural key (калиди табиӣ) барои dedup

| Target | Natural key (дар як Company + scope) |
|---|---|
| `UNIT` | `(project_id, code)` |
| `UNIT_PRICING` | `(unit_id)` ё `(project_id, unit_code)` |
| `LEAD` | `phone_normalized` **ё** `email_normalized` (ниг. [./crm.md](./crm.md) §10) |
| `CLIENT` | `(type, tax_id/passport)` ё `phone_normalized` (O-IE-2) |

`source_row_key` = ҳамин natural key (нормализатсияшуда) — барои idempotency ва re-import.

### 10.2 Write modes ва dedup actions

| `mode` | Duplicate ёфт шуд | Duplicate ёфт нашуд |
|---|---|---|
| `CREATE_ONLY` | `dedup_action` (`SKIP` default / `ERROR`) | `CREATE` |
| `UPSERT` | `UPDATE` (майдонҳои map-шуда) | `CREATE` |
| `UPDATE_ONLY` | `UPDATE` | `SKIP` (ё `ERROR` — «не ёфт шуд») |

- `dedup_policy` метавонад **умумӣ** (ба ҳама сатрҳо) ё корбар онро **пер-сатр** дар preview
  иваз кунад (масалан ин duplicate-ро `SKIP`, онро `UPDATE`).
- `ATTACH` (барои LEAD) = сатри навро насоз, балки activity/note ба Lead-и мавҷуд илова кун
  (ҳамоҳанг бо [./crm.md](./crm.md) §10.2).

### 10.3 In-batch dedup + race

- **Дар дохили батч:** ду сатр бо ҳамон `source_row_key` → аввалин коркард, дуюм `SKIP`
  (ё merge-и warning) — вагарна файл худаш duplicate месозад.
- **Race (validate→import):** байни dry-run ва import, entity-и мавҷуд метавонад тағйир ёбад.
  Бинобар ин **import phase дубора dedup-check** мекунад дар транзаксия (бо unique constraint-и
  target ҳамчун кафолати ниҳоӣ). Агар дар import духела шуд → сатр `FAILED` бо `duplicate_code`,
  на вайрон кардани unique index.

> **Decision — kафолати ниҳоӣ = unique constraint-и домени ҳадаф, на танҳо санҷиши application.**
> - Rationale: validate дар лаҳзаи t1, import дар t2; байни онҳо ҳолат тағйир мехӯрад. DB
>   constraint (масалан `(project_id, code)` unique дар Unit) ягона кафолати ҳақиқист.
> - Trade-off: баъзе сатр танҳо дар import phase рад мешаванд (не дар preview) — бо catch +
>   `FAILED` идора мешавад.
> - Risk: истифодабар preview-и «тоза» дид, вале баъзе сатр failed → дар report возеҳ.
> - Alternative (рад): lock кардани тамоми target table ҳангоми validate → concurrency-и бад.

---

## 11. Idempotency

Се сатҳи ҳимоя аз дубора-коркард (ҳамоҳанг бо [../DECISIONS.md](../DECISIONS.md) — Idempotency-Key):

1. **Job-level (upload).** Header `Idempotency-Key` **ё** `file_sha256` дар ҳамон Company →
   агар job-и фаъол/тамомшуда бо ҳамон hash вуҷуд дошта бошад, **ҳамон job** бармегардад,
   файл дубора коркард намешавад. Пешгирии double-upload ҳангоми retry-и шабака.
2. **Confirm-level.** `POST confirm` бо Idempotency-Key: агар job аллакай `CONFIRMED`/`IMPORTING`/
   terminal бошад → ҳамон натиҷа, import дубора оғоз намешавад (guard бо `status`).
3. **Row-level (re-import).** `source_row_key` (natural key) — агар корбар ҳамон файлро (пас аз
   ислоҳи баъзе сатр) дубора бор кунад бо `mode=UPSERT`, сатрҳои қаблан импортшуда **update**
   мешаванд, на duplicate. Ин re-import-и амн (safe re-run)-ро таъмин мекунад.

- **Consumer idempotency:** event-ҳои import (§16) бо `event_id` idempotent (at-least-once
  delivery — ниг. [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)).
- **Export:** idempotency камтар муҳим (read-only); вале ҳамон Idempotency-Key дар тиреза →
  ҳамон ExportJob (пешгирии тавлиди такрории файли гарон).

---

## 12. Rollback

Импорт метавонад **сатрҳои сохтаи ҳамин job**-ро баргардонад (provenance-based), НЕ DB-transaction
rollback (чун import per-row/per-chunk commit мешавад, §6 BR-IE-07).

### 12.1 Стратегия

- Ҳар entity-и сохта → `created_entity_id` дар `ImportRow` + `import_job_id` дар худи entity
  (provenance). Rollback ин рӯйхатро мегирад ва тавассути **service layer**-и домени ҳадаф
  ҳар entity-ро **soft-delete/deactivate** ё **reverse** мекунад.
- **`CREATE`-шудаҳо:** агар бе dependent — hard/soft delete (тибқи домен). Масалан Unit-и
  импортшудаи бе Booking/Contract → безарар ҳазф/архив.
- **`UPDATE`-шудаҳо (UPSERT):** rollback = баргардонидан ба арзиши пешина **танҳо агар** мо
  `old`-ро дар audit/snapshot нигоҳ дошта бошем (Assumption A-IE-6); вагарна rollback-и update
  манъ (Open Question O-IE-3).

### 12.2 Маҳдудиятҳои қатъӣ

| Ҳолат | Rollback |
|---|---|
| Entity-и импортшуда dependent-и муҳим гирифт (Unit → Booking/Contract) | **манъ** (`rollback_blocked_has_dependents`); тавсия — дастӣ |
| Immutable/ledger (Payment, Receipt) импорт шуда бошад | **манъ**; ба ҷои он reversal/сторно (→ [./finance.md](./finance.md)) |
| Берун аз тирезаи rollback (Assumption A-IE-7: масалан 24–72 соат) | манъ ё танҳо Admin бо reason |
| Job аллакай `ROLLED_BACK` | idempotent → ҳамон натиҷа |

> **Decision — rollback = провенанс-based reverse тавассути service layer, бо маҳдудияти
> dependent, НЕ DB rollback.**
> - Rationale: import per-row commit мешавад (файли калон як транзаксияи азим намешавад,
>   BR-IE-07); DB transaction-и ягона имконнопазир. Provenance + service-reverse ягона роҳи
>   бехатар аст, ки invariant-и домени ҳадафро эҳтиром мекунад.
> - Trade-off: rollback метавонад **қисман** бошад (баъзе сатр dependent гирифта → манъ);
>   report возеҳ мегӯяд чӣ баргашт ва чӣ не.
> - Risk: агар provenance гум шавад, rollback нопурра → provenance ҳатмӣ ва audit.
> - Alternative (рад): staging table + swap — мураккаб ва барои upsert ба maвҷуда номувофиқ;
>   full DB snapshot restore — cross-tenant хатарнок ва вазнин.

---

## 13. Export

### 13.1 Flow

```
[request]  POST /exports  {target, format, filters}
   │  (1) authorization: permission + scope (BR-IE-10) — ПЕШ аз ҳама
   │  (2) filters санҷида + tenant/scope inject мешавад (applied_scope)
   │  (Celery: generate)
[QUEUED → RUNNING]
   │  streaming query (tenant-scoped) → XLSX/CSV/PDF → S3 private bucket
[COMPLETED]  → file_key, expires_at (TTL), audit
   │  (3) download: GET /exports/{id}/download → authorization дубора → signed URL (кӯтоҳмуддат)
[EXPIRED]  → Celery Beat file-ро auto-delete
```

### 13.2 Формат ва target

| Target | Format | Эзоҳ |
|---|---|---|
| `CLIENT` | XLSX/CSV | рӯйхати Client (scoped); PII → §18.2 |
| `UNIT` | XLSX/CSV | chessboard/каталог snapshot |
| `FINANCE` | XLSX/CSV | маълумоти молиявӣ; `finance.export`; ҳассос (§18.2) |
| `REPORT` | XLSX/PDF | гузоришҳои [../02-product/reports-catalog.md](../02-product/reports-catalog.md); PDF барои чоп |
| `AUDIT` | XLSX/CSV | `audit_log` export; `audit.export` (Admin only) |

- **Streaming:** барои dataset-и калон, генератсия streaming (openpyxl write-only / CSV chunk)
  то memory нашиканад.
- **Column set:** аз рӯи scope — масалан менеҷер танҳо field-ҳои иҷозатдодашударо мебинад
  (field-level scope, §18.2).

---

## 14. Permissions

Permission = string `"domain.action"`. RBAC + scope. Матрисаи пурра →
[../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

**Job management (generic):**

| Permission code | Амал | Scope-и маъмул |
|---|---|---|
| `imports.view` | дидани job-ҳо/натиҷа | own / branch / company |
| `imports.create` | оғози import (upload) | branch / company |
| `imports.map` | танзими column_mapping/profile | branch / company |
| `imports.confirm` | тасдиқ ва оғози навишт | branch / company |
| `imports.cancel` | бекор пеш аз confirm | own / branch |
| `imports.rollback` | баргардонидани batch | company (Admin) |
| `exports.create` | оғози export | own / branch / company |
| `exports.view` | дидани export job-ҳо | own / branch / company |
| `exports.download` | боргирии файли export | own (созанда) / scope |

**Resource-level gate (композит, AND):** оғози import/export иловатан permission-и захираро
талаб мекунад (мавҷуд дар matrix):

| Target | Import gate | Export gate |
|---|---|---|
| Unit/pricing | `unit.import` | (унит екпорт — часте `report.export`) |
| Lead | `lead.import` | — |
| Client | `client.import` (пешниҳод, O-IE-2) | `client.export` |
| Finance | — | `finance.export` |
| Report | — | `report.export` |
| Audit | — | `audit.export` |

> **Мисол:** оғози импорти воҳидҳо = `imports.create` **AND** `unit.import`. Экспорти
> молиявӣ = `exports.create` **AND** `finance.export`. Ин ҷудоӣ имкон медиҳад ки «идораи
> механизми import/export» аз «дастрасӣ ба маълумоти мушаххас» алоҳида бошад.

---

## 15. API considerations

REST, versioned `/api/v1/`. Unified error envelope, cursor/page pagination, **Idempotency-Key**
барои upload/confirm, **optimistic lock** (`If-Match: row_version`) барои mapping update. Каталоги
пурра → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md); хатогиҳо → [../06-api/errors.md](../06-api/errors.md).

| Method + Path | Амал | Эзоҳ |
|---|---|---|
| `POST /api/v1/imports` | оғоз (multipart upload ё pre-signed) | **Idempotency-Key**; body §15.1; permission composite |
| `GET /api/v1/imports` | рӯйхати job | filter: `target_type`, `status`; pagination |
| `GET /api/v1/imports/{id}` | ҳолати job | counts, progress, preview summary |
| `PUT /api/v1/imports/{id}/mapping` | танзими mapping | `If-Match`; re-triggers validate |
| `GET /api/v1/imports/{id}/preview` | preview | sample-и valid/invalid/duplicate (paginated) |
| `POST /api/v1/imports/{id}/validate` | dry-run дубора | баъди тағйири mapping/dedup_policy |
| `POST /api/v1/imports/{id}/confirm` | тасдиқ ва навишт | **Idempotency-Key**; body `{dedup_policy, row_overrides?}` |
| `POST /api/v1/imports/{id}/cancel` | бекор | танҳо пеш аз confirm |
| `POST /api/v1/imports/{id}/rollback` | баргардонидан | Admin; §12 |
| `GET /api/v1/imports/{id}/errors` | файли хатоҳо | signed URL ба `error_file_key` |
| `POST /api/v1/exports` | оғози export | authorization ПЕШ; body `{target, format, filters}` |
| `GET /api/v1/exports/{id}` | ҳолат | |
| `GET /api/v1/exports/{id}/download` | боргирӣ | authorization дубора → signed URL кӯтоҳмуддат |
| `GET /api/v1/import-profiles?target=` | шаблонҳо | |

### 15.1 Namunaи POST import (short)

```json
{
  "target_type": "UNIT",
  "target_scope": { "project_id": "…uuid…" },
  "mode": "UPSERT",
  "file_format": "XLSX",
  "profile_id": "…uuid…",
  "dedup_policy": { "on_duplicate": "update" }
}
```
Response (202): `{ "id", "status": "UPLOADED", "upload_url"?: "…pre-signed…" }` — файл ба
`upload_url` (S3) ё дар ҳамон multipart. Баъд Celery parse → poll `GET /imports/{id}` ё WS.

### 15.2 Namunaи error envelope (short)

```json
{
  "error": {
    "code": "too_many_rows",
    "message": "Файл аз ҳадди 5000 сатр зиёд аст.",
    "details": [{ "field": "file", "limit": 5000, "actual": 8123 }],
    "request_id": "req_01H…"
  }
}
```

**Кодҳои хоси домен** (→ [../06-api/errors.md](../06-api/errors.md)): `unsupported_format`,
`file_too_large`, `too_many_rows`, `charset_undetected`, `file_corrupt`, `mapping_incomplete`,
`mapping_conflict`, `not_validated`, `no_valid_rows`, `already_confirmed` (409),
`rollback_blocked_has_dependents`, `rollback_window_expired`, `export_forbidden`,
`idempotency_key_conflict` (409), `optimistic_lock_conflict` (409).

---

## 16. Events (domain events)

Publish тавассути event bus (**outbox pattern** барои atomicity; →
[../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)). WS payload →
[../06-api/websocket-events.md](../06-api/websocket-events.md).

| Event | Вақти тавлид | Consumer-и намуна | Таъсир |
|---|---|---|---|
| `imports.job.created` | upload | Audit | — |
| `imports.job.parsed` | parse тамом | WS (progress) | preview омода |
| `imports.job.validated` | validate тамом | WS, Notifications | corbar preview-ро мебинад |
| `imports.job.progress` | ҳар N% ҳангоми import | WS (progress bar) | — |
| `imports.job.completed` | import тамом | Notifications, Audit | report омода |
| `imports.job.failed` | нокомии ҷиддӣ | Notifications, Audit | — |
| `imports.job.rolled_back` | rollback | Audit, Notifications | — |
| `exports.job.completed` | export омода | Notifications (link), Audit | signed download |
| `exports.job.failed` | нокомии export | Notifications, Audit | — |

### 16.1 Импорт ва event-ҳои домени ҳадаф

> **Decision — импорт тавассути service layer сатр месозад; per-row domain event-и муқаррарӣ
> (масалан `unit.created`, `crm.lead.created`) бо `source=IMPORT` бароварда мешавад, ВАЛЕ
> notification-ҳои оммавӣ метавонанд дар batch mode ҷамъбандӣ/пахш карда шаванд.**
> - Rationale: dependency rule (BR-IE-02) — imports домени ҳадафро мустақим намекушояд; ҳамаи
>   side-effect (chessboard sync, scoring) бояд аз event-и домени ҳамон рӯй диҳанд.
> - Trade-off: импорти 5 000 Unit → 5 000 event → эҳтимоли **notification storm** ва бори WS/Celery.
> - Risk: спами огоҳинома ба корбарон.
> - Mitigation/Alternative: дар import context, notification-и per-entity **suppressed** ва як
>   **summary notification** (`imports.job.completed`) фиристода мешавад; domain event-и техникӣ
>   (sync-и chessboard/score) боқӣ мемонад. `source=IMPORT` дар payload → consumer метавонад
>   рафтори худро танзим кунад. Ниг. O-IE-1.

Event envelope: `{event, event_id, company_id, job_id, target_type, actor_id, request_id,
occurred_at, data:{counts…}}` — бе PII-и сатрҳо.

---

## 17. Background processing & performance

- **Ҳама вазнинҳо Celery:** `parse`, `validate`, `import`, `export`, `rollback`, `cleanup` —
  ҳеҷ гоҳ дар request. Синхронӣ танҳо upload-и худи файл ва poll/preview (BR-IE-12, A-017).
- **Streaming/chunking:** XLSX бо `openpyxl read_only` (streaming), CSV бо iterator; import
  per-chunk (масалан 200–500 сатр) commit — то memory ва lock-и дароз набошад (A-019
  «streaming parse ва chunking» ҳангоми файли калон).
- **Progress:** `processed_rows/total_rows` навсозӣ + `imports.job.progress` event ба WS (ҳар
  N% ё N сатр), то UI progress bar нишон диҳад.
- **Concurrency:** якчанд import-и як Company бо навбат/limit (пешгирии изтироб ба target service);
  round-robin/queue-и алоҳида барои import vs export (Assumption A-IE-8).
- **Retry:** parse/validate/export idempotent-и Celery retry доранд; import **per-row** idempotent
  (source_row_key) → retry-и chunk дубора насоз (upsert).
- **Retention:** `ImportRow`/`ImportRowError`-и job-и кӯҳна баъди тиреза prune (масалан 30 рӯз),
  `result_summary` ва audit боқӣ мемонанд (O-IE-8).
- **Index-ҳо:** `(company_id, status)`, `(import_job_id)` дар `ImportRow`,
  `(import_job_id, status)` барои counts, `(company_id, file_sha256)` барои idempotency,
  `(company_id, created_at)` барои рӯйхат.
- **File storage:** private bucket; upload metadata дар Postgres, binary дар MinIO/S3
  (→ [../10-infrastructure/](../10-infrastructure/)); export file lifecycle-policy → auto-expire.

---

## 18. Security

Модели таҳдид → [../08-security/threat-model.md](../08-security/threat-model.md).

### 18.1 Import security & tenant isolation (CRITICAL)

- **`company_id` ҳеҷ гоҳ аз файл.** Ҳамаи entity-и сохта `company_id`-ро аз **context (JWT/
  membership)** мегирад. Агар файл сутуни `company_id`/`tenant` дошта бошад → **нодида**
  (ё рад бо warning). Cross-tenant import = **CRITICAL** манъ. Тест-и махсус (§21).
- **Scope-и target:** import ба `target_scope` (масалан `project_id`) маҳдуд; корбар танҳо ба
  project-и дар scope-и худ импорт карда метавонад (санҷиш пеш аз parse).
- **Service-layer only (BR-IE-02):** ҳамаи навишт аз validator/service-и домени ҳадаф; ин
  ба import имкон намедиҳад invariant-ро (масалан unique code, money non-negative) убур кунад.
- **Injection:** `column_mapping` transform whitelisted (бе eval/formula); формулаи Excel
  (`=cmd|…`, CSV injection) **neutralize** мешавад — ҳангоми **export** низ (prefix `'` ба
  ячейкаи бо `= + - @` оғозёбанда, то формула иҷро нашавад).
- **File safety:** type/size/magic-byte check; паролдор/вайрон рад; virus-scan recommended
  (O-IE-5); файл дар private bucket, ҳеҷ гоҳ public.
- **Resource abuse:** rate-limit ба upload/confirm; лимити ҳамзамони job per Company (DoS-и
  storage/CPU пешгирӣ).

### 18.2 Export security (муҳим)

- **Authorization ПЕШ аз signing (BR-IE-10).** Signed URL танҳо баъди санҷиши permission +
  scope тавлид мешавад; худи URL «дастрасӣ» нест — download endpoint дубора authorize мекунад.
  (Ҳамоҳанг бо сиёсати файл дар [../DECISIONS.md](../DECISIONS.md): «authorization ПЕШ аз signing».)
- **Tenant + field-level scope дар query.** Export танҳо маълумоти Company-и ҷорӣ; ва танҳо
  сатр/сутунҳои дар scope-и корбар (менеҷер = own leads; field-и ҳассос танҳо ба нақши молиявӣ).
  `applied_scope` дар ExportJob барои audit сабт мешавад.
- **PII/финансӣ.** Export-и Client/Finance/Audit → permission-и ҷудогона (`client.export`,
  `finance.export`, `audit.export`) + **rate-limit** + **audit-и ҳатмӣ** + (пешниҳод) watermark/
  редакцияи сутунҳои ҳассос (O-IE-7, ҳамоҳанг бо finance OQ-FIN-5).
- **Signed URL кӯтоҳмуддат** (масалан 5–15 дақиқа, Assumption A-IE-9), як/маҳдуд-истифода;
  `download_count` сабт. Файл **TTL** дорад ва Celery Beat auto-delete мекунад (маълумоти
  ҳассос дар storage дер намемонад).
- **CSV formula injection** (ниг. §18.1) — экспорт низ neutralize мекунад.
- **No sensitive data дар filename/URL** — ном бетараф (`export_clients_2026-07-25.xlsx`),
  ID дар URL random/UUID.

---

## 19. Edge cases & failure scenarios

### 19.1 Edge cases

| # | Ҳолат | Рафтори интизорӣ |
|---|---|---|
| E1 | Файл бе сатри маълумот (танҳо header) | `empty_file`; job → FAILED/CANCELLED |
| E2 | Дубораи ҳамон файл (ҳамон sha256) | idempotent → ҳамон job (BR-IE-06) |
| E3 | Ду сатр дар файл бо ҳамон `code`/phone | in-batch dedup: аввал коркард, дуюм SKIP/warning (§10.3) |
| E4 | Сутуни номаълум дар файл | нодида (warning), НЕ хато |
| E5 | Ҳама сатр INVALID | confirm манъ (`no_valid_rows`); корбар файлро ислоҳ мекунад |
| E6 | Charset нодуруст (кириллӣ каҷ) | detect windows-1251; агар номаълум → `charset_undetected` |
| E7 | Файл сутуни `company_id` дорад | нодида гирифта мешавад (tenant аз context, §18.1) |
| E8 | Import Unit-е ки аллакай Booking дорад (UPSERT) | update-и майдонҳои иҷозатӣ; status аз каталог override намешавад (BR домени Unit) |
| E9 | Formula дар ячейка (`=SUM…`) | ҳамчун text хонда/neutralize; дар export prefix `'` |
| E10 | Export бе ягон сатр (filter холӣ) | файли холӣ бо header; COMPLETED, row_count=0 |
| E11 | Rollback баъди Booking сохта шуд | `rollback_blocked_has_dependents` (§12.2) |
| E12 | Re-upload баъди ислоҳ (UPSERT) | сатрҳои қаблӣ update, нав create (source_row_key) |

### 19.2 Failure scenarios

| # | Нокомӣ | Таъсир | Mitigation |
|---|---|---|---|
| F1 | Celery worker хобид ҳангоми import | import нотамом (қисме COMPLETED) | provenance + resume/retry; per-row idempotent (upsert) |
| F2 | Target service нокомӣ (масалан Properties down) | сатрҳо `FAILED` | retry chunk; job → COMPLETED_WITH_ERRORS/FAILED, report |
| F3 | Файл дар S3 гум/дастнорас | parse хато | job FAILED; audit; корбар аз нав бор мекунад |
| F4 | Validate «тоза» дид, вале import duplicate | сатр FAILED (unique constraint) | DB constraint кафолати ниҳоӣ (§10.3) |
| F5 | Event дублӣ (at-least-once) | side-effect такрор | consumer idempotent бо `event_id` |
| F6 | Cross-tenant import (файл company_id-и дигар) | **CRITICAL leak** | company аз context; сутуни файл нодида; тест §21 |
| F7 | Export URL leak (share шуд) | дастрасии ғайримуҷоз | download re-authorize + short TTL + limited use |
| F8 | Import storm → notification flood | спам | suppress per-entity notif, summary only (§16.1) |
| F9 | Файли азим (OOM) | worker crash | streaming parse + size/row cap + chunk |
| F10 | Rollback-и қисман (баъзе dependent) | ҳолати омехта | report возеҳ (чӣ баргашт/не); manual follow-up |

---

## 20. Audit

Append-only `audit_log` (ниг. context/business rules). Ҳар амали import/export сабт мешавад:

- **Амалҳо:** import create/upload, mapping set, validate, confirm, import complete (бо
  `{imported, updated, skipped, failed}`), cancel, rollback; export create, download (ҳар
  боргирӣ), expire.
- **Fields:** `actor` (ё `system` барои Celery), `company`, `branch`, `role`, `action`,
  `entity_type='ImportJob'|'ExportJob'`, `entity_id`, `old`, `new`, `reason`, `request_id`,
  `ip`, `user_agent`, `ts`, `source`.
- **Export-и ҳатман audit-шаванда:** PII/финансӣ/audit export → сабти `applied_scope`,
  `row_count`, `format`, ва ҳар `download`.
- **Rollback** ҳатман `reason` талаб мекунад.
- **Provenance:** пайванди `import_job_id`↔entity дар audit барои traceability.
- Audit **immutable**; таҳрир/ҳазф намешавад.

---

## 21. Testing

- **Tenant isolation (муҳимтарин, CI gate):** файл бо сутуни `company_id`-и дигар → entity бо
  company-и context сохта мешавад, НЕ файл; import/export-и Company A аз context-и Company B
  имконнопазир (`404`/`403`). Cross-tenant тест сабз.
- **Row-level validation:** файли омехта (valid+invalid) → танҳо valid импорт, invalid дар
  error report бо коди дуруст (partial success, BR-IE-03).
- **Idempotency:** re-upload (ҳамон sha256) → ҳамон job; double-confirm → як натиҷа;
  re-import (UPSERT) → update, на duplicate.
- **Dedup:** in-batch дубора (E3); validate-clean-but-import-duplicate race (F4) → FAILED, унит
  constraint убур нашуд.
- **State machine:** ҳамаи гузаришҳои §7.2, аз ҷумла манъҳо (terminal, cancel баъди confirm).
- **Mapping:** required нопурра → `mapping_incomplete`; conflict → `mapping_conflict`;
  transform (decimal comma, enum map TJ) дуруст.
- **Charset:** UTF-8/BOM/windows-1251 файлҳо → кириллӣ дуруст; номаълум → `charset_undetected`.
- **Rollback:** create-only rollback safe; upsert rollback (агар snapshot); dependent → blocked;
  ledger → blocked; idempotent.
- **Export security:** authorization ПЕШ аз signing; scope filter (менеҷер = own); PII audit;
  URL re-authorize; TTL expire; CSV formula neutralize.
- **Background:** файли 5 000 сатр (A-019) → вақт/хотира дар ҳудуд; progress event; chunk retry.
- **Notification storm:** import-и калон → summary notif, не per-entity (§16.1).

---

## 22. Risks

| Risk | Severity | Коҳиш |
|---|---|---|
| Cross-tenant import/export (data leak) | **CRITICAL** | company аз context; сутуни файл нодида; service-layer; CI gate тест |
| Export URL leak / PII-и ҳассос берун | **High** | authorization ПЕШ аз signing; short TTL; re-authorize; audit; watermark (O-IE-7) |
| Import invariant убур (масалан duplicate code) | High | service-layer + DB unique constraint кафолати ниҳоӣ (§10.3) |
| Файли азим OOM/timeout | High | streaming parse + size/row cap + chunking (A-019) |
| CSV/formula injection (import ва export) | Medium | whitelist transform; neutralize formula дар export |
| Rollback-и нопурра/номумкин → ҳолати омехта | Medium | provenance; маҳдудияти dependent; report возеҳ; O-IE-3 |
| Notification storm ҳангоми import-и калон | Medium | suppress per-entity, summary only (§16.1) |
| Файли захирашуда (job рад) storage bloat | Low | expires_at + Celery cleanup (A-IE-4); export TTL |
| Charset-и мероси русӣ (каҷ) | Low | detect windows-1251 fallback (A-IE-1) |

---

## 23. Open questions & Assumptions

**Assumptions** (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md); мувофиқ бо A-017/A-019):
- **A-IE-1** — Encoding-и default UTF-8/UTF-8-BOM; барои файлҳои мероси русӣ fallback
  `windows-1251` (charset detection). Тасдиқи намунаҳои воқеӣ лозим.
- **A-IE-2** — BuildHub шаблони расмии Excel (сарлавҳаҳои стандартӣ) барои ҳар target медиҳад
  (ҳамоҳанг бо A-019).
- **A-IE-3** — Preview метавонад барои файли хеле хурд (масалан ≤ 100 сатр) синхронӣ бошад;
  вагарна async.
- **A-IE-4** — Job-и confirm-нашуда баъди ~7 рӯз auto-cleanup (файл + `ImportRow`).
- **A-IE-5** — Лимити файл ~20 MB; **A-019** лимити сатр ≤ 5 000 (hard cap config).
- **A-IE-6** — Барои rollback-и `UPDATE`, `old`-и майдонҳо дар audit/snapshot нигоҳ дошта мешавад.
- **A-IE-7** — Тирезаи rollback ~24–72 соат (config); берун аз он танҳо Admin бо reason.
- **A-IE-8** — Import ва export queue-и Celery-и алоҳида доранд (concurrency limit per Company).
- **A-IE-9** — Signed download URL кӯтоҳмуддат (~5–15 дақиқа), limited-use.

**Open questions** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):
- **O-IE-1** — Дар import-и калон, per-entity domain event пахш шавад ё ҷамъбандӣ? (notification
  storm vs sync-и chessboard/score). Пешниҳод §16.1.
- **O-IE-2** — `CLIENT` import дар MVP ҳаст? Permission `client.import` илова шавад? (Matrix ҳоло
  `unit.import`/`lead.import` дорад).
- **O-IE-3** — Rollback-и `UPDATE` (upsert) — снапшоти пешина ҳатман нигоҳ дошта шавад ё
  update rollback манъ?
- **O-IE-4** — Scheduled/recurring export (cron) лозим аст (future)?
- **O-IE-5** — Virus scan-и файли upload дар MVP ё future? Кадом сканер?
- **O-IE-6** — Форматҳои иловагӣ (XLS кӯҳна, ODS, JSON) — талабот ҳаст?
- **O-IE-7** — Export watermark/редакцияи PII ва rate-limit сиёсат (ҳамоҳанг бо OQ-FIN-5,
  CRM OQ-7).
- **O-IE-8** — Retention-и `ImportRow`/error файл (муддат) ва bank statement import (future,
  ниг. [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).

---

## 24. Acceptance criteria

- [ ] Файли **XLSX ва CSV** (UTF-8/BOM; windows-1251 fallback) бор карда, parse мешавад; header
      ва `total_rows` муайян.
- [ ] Pipeline пурра: upload → parse → map → validate → **preview** → dedup → confirm → import →
      **report** кор мекунад; ҳеҷ навишт то confirm (dry-run).
- [ ] **Row-level validation**: файли омехта → сатрҳои VALID импорт, INVALID дар error report бо
      коди дуруст (partial success).
- [ ] **Mapping** дастӣ + auto + `ImportProfile`; required нопурра → `mapping_incomplete`.
- [ ] **Dedup** бо natural key: `SKIP`/`ATTACH`/`CREATE`/`UPDATE`; in-batch dedup + import-phase
      re-check (DB constraint кафолати ниҳоӣ).
- [ ] Write modes `CREATE_ONLY`/`UPSERT`/`UPDATE_ONLY` дуруст рафтор мекунанд.
- [ ] **Idempotency**: re-upload (sha256) → ҳамон job; double-confirm → як натиҷа; re-import
      (UPSERT) → update, не duplicate.
- [ ] Импорт **тавассути service layer** (direct ORM манъ); invariant-и домени ҳадаф эҳтиром.
- [ ] **Background (Celery)**: файли 5 000 сатр (A-019) бе OOM/timeout; progress event; chunk retry.
- [ ] **Provenance + rollback**: batch баргардонида мешавад; dependent/ledger → blocked; idempotent.
- [ ] **Export**: authorization **ПЕШ аз** signing; tenant/scope filter; PII/финансӣ audit +
      rate-limit; signed URL кӯтоҳмуддат + TTL auto-delete.
- [ ] **CSV formula injection** дар import ва export neutralize.
- [ ] Ҳар амал (аз ҷумла system) дар `audit_log`; export-и ҳассос ва ҳар download сабт.
- [ ] **Cross-tenant import/export имконнопазир** (сутуни `company_id`-и файл нодида; CI gate тест сабз).

---

### Ҳуҷҷатҳои алоқаманд
- Истилоҳот: [../GLOSSARY.md](../GLOSSARY.md) · Workflow Excel: [../07-workflows/excel-import.md](./imports-exports.md)
- Домҳои ҳадаф: [./properties.md](./properties.md) · [./crm.md](./crm.md) · [./clients.md](./clients.md) · [./finance.md](./finance.md) · [./bookings.md](./bookings.md)
- Roles/Permissions: [../02-product/user-roles.md](../02-product/user-roles.md) · [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)
- Business rules: [../02-product/business-rules.md](../02-product/business-rules.md) · Reports: [../02-product/reports-catalog.md](../02-product/reports-catalog.md) · Notifications: [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Entities: [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Transitions: [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants: [../05-data/invariants.md](../05-data/invariants.md)
- API: [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors: [../06-api/errors.md](../06-api/errors.md) · WS events: [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events arch: [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Security: [../08-security/threat-model.md](../08-security/threat-model.md) · Infra/storage: [../10-infrastructure/](../10-infrastructure/)
- Decisions: [../DECISIONS.md](../DECISIONS.md) · ADRs: [../14-decisions/](../14-decisions/) · Assumptions: [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions: [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
