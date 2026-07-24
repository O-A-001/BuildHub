# Domain: Documents (Document Center) — типология, folder/tags, versioning, access-control, review/approval, expiry/reminder, signed & immutable docs

> Domain package: `documents` (Django app). Layer: **supporting domain** — ба `common`, `companies` (tenant) ва `files` (storage primitive) вобаста аст; домен-ҳои дигар (Contracts, Payments, Clients, Properties) аз он тавассути service layer + owner-linkage истифода мебаранд.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст: (документ), (смета), (доверенность), (сторно).

Ҳуҷҷатҳои алоқаманд:
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) (ниг. «Document `[MVP]`»)
- Storage primitive (`FileObject`, upload, signed URL) → [./files.md](../04-architecture/file-storage.md)
- File security (private bucket, authz-before-signing, virus scan) → [../08-security/file-security.md](../08-security/file-security.md) · Threat model → [../08-security/threat-model.md](../08-security/threat-model.md)
- Истифодабарандагони document: Contracts → [./contracts.md](./contracts.md) · Payments/Receipts → [./payments.md](./payments.md) · Clients/KYC → [./clients.md](./clients.md) · Properties → [./properties.md](./properties.md) · CRM → [./crm.md](./crm.md)
- Rollҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Multi-tenancy → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)
- Backup/retention → [../10-infrastructure/backup-recovery.md](../10-infrastructure/backup-restore.md) · Object storage ADR → [../14-decisions/ADR-008-file-storage.md](../14-decisions/ADR-006-object-storage.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose (Мақсад)

Домени **Documents (Document Center)** идораи ягонаи ҳуҷҷатҳои корӣ (шартнома, квитанция, смета, чертёж, разрешение, доверенность, скани паспорт, акт, ҳисобот)-ро дар доираи як **Company (ширкат/tenant)** таъмин мекунад. Ин домен **қабати бизнес** дар болои storage primitive-и `FileObject` (домени [./files.md](../04-architecture/file-storage.md)) аст: `FileObject` танҳо binary-и хом + метамаълумоти storage + signed URL медиҳад, вале Document Center **семантикаи ҳуҷҷат** илова мекунад:

- **типология** (`doc_type`) ва **folder / tags** барои таснифот ва ҷустуҷӯ;
- **versioning** (таърихи нусхаҳо) бо нигоҳдории ҳар нусха ҳамчун `FileObject`-и алоҳида;
- **access-control** дар сатҳи ҳуҷҷат (RBAC + ACL + portal visibility), болотар аз tenant isolation;
- **review / approval** workflow (санҷиш ва тасдиқ пеш аз фаъол шудан);
- **expiry / reminder** (муҳлати эътибор ва огоҳии таҷдид — барои разрешение/лицензия/доверенность);
- **secure download + signed URL + preview** бо **authorization ПЕШ аз signing**;
- **immutable signed documents** — ҳуҷҷати имзошуда (масалан Contract PDF) content-и қулфшуда дорад; ислоҳ = supersede/reversal (сторно), **на** edit-и хомӯш;
- **retention / backup** ва (future) **virus-scan**.

Метамаълумот дар **PostgreSQL**, binary дар **object storage (S3-compatible / MinIO), private bucket** — мутобиқи [ADR-008](../14-decisions/ADR-006-object-storage.md).

Ин домен **ҷавобгар нест** барои: генератсияи PDF-и шартнома/квитанция (онро домени [./contracts.md](./contracts.md) / [./payments.md](./payments.md) месозад ва натиҷаро ҳамчун Document нигоҳ медорад), authentication, ledger-и пул, ё storage primitive-и хом (→ [./files.md](../04-architecture/file-storage.md)).

---

## 2. Scope (Доира)

**Дар доира (MVP):**
- CRUD-и `Document` бо tenant isolation (`company_id`), owner-linkage (polymorphic ба Contract/Client/Unit/Project/Payment/Company).
- `DocumentVersion` — versioning бо ҳар нусха → `FileObject` (immutable content per version).
- `DocumentFolder` — дарахти папкаҳо (per company), аз ҷумла system-folder-ҳои худкор (масалан папкаи ҳар Project/Contract).
- Tags (`text[]`) + фильтр/ҷустуҷӯ.
- Access-level (`PRIVATE | RESTRICTED | BRANCH | COMPANY | PORTAL`) + `DocumentAccessRule` (ACL) + portal visibility барои Customer.
- Presigned **upload** ва **download**, **preview (inline)** бо authz-before-signing; `DocumentAccessLog` (кӣ/кай download кард).
- Review/approval-и **як-қадама** (single approver) — ниг. Open Q O-DOC-4 барои multi-step.
- Expiry + reminder (Celery Beat) → Notifications.
- **Immutable signed docs** (sign/lock, supersede).
- Retention class + legal hold; soft-archive (hard-delete маҳдуд).
- Excel/bulk metadata import (attach ба owner) — ниг. business rules.

**Берун аз доира (future / домени дигар):**
- **Virus scan** — MVP: `scan_status=SKIPPED`; async AV (ClamAV/сервис) → **future** (тавсияшуда). Ниг. §14, §21.
- **E-signature** (ЭЦП/digital signature integration) — future. MVP «signed» = lock-и дохилӣ + audit, на криптографӣ.
- Server-side preview-и Office (docx/xlsx) → rendering service — future; MVP: танҳо PDF/image inline preview, боқӣ = download.
- OCR / full-text search-и дохили файл, AI-таснифот — future (Intelligence phase).
- Генератсияи худи PDF-ҳо (шаблонсозӣ) — домени сарчашма.

---

## 3. Actors (Иштирокчиён)

| Actor | Кӣ | Муносибат бо домен |
|---|---|---|
| **Staff (uploader)** | Менеҷер/корманд | upload, view, download, preview дар доираи scope-и худ (own/branch) |
| **Reviewer / Legal** | Санҷандаи ҳуҷҷат | `documents.review`, `documents.approve`, `documents.sign` |
| **Back-office** | Идораи бойгонӣ | folder management, retention, access rules |
| **Company Admin** | Маъмури ширкат | ҳама амалҳо дар доираи company (аз ҷумла access-log, legal-hold) |
| **Super-Admin (platform)** | Оператори BuildHub | **фақат** metadata/support, **бидуни** дастрасии binary-и tenant бе сабаб (ниг. [../08-security/threat-model.md](../08-security/threat-model.md)) |
| **Customer (харидор)** | Client-и дорои portal access | танҳо ҳуҷҷатҳои `access_level=PORTAL` ва ба Client/Contract-и худ пайвастшуда — **view/download**, upload-и маҳдуд (масалан скани паспорт) |
| **System (Celery / Beat)** | Задачаҳо | expiry transition, reminder scan, orphan GC, (future) virus scan, retention purge |
| **Producer domains** | Contracts, Payments, … | тавассути **service layer** Document месозанд (owner-linkage), direct ORM reach-in манъ |

Тафсилоти нақшҳо → [../02-product/user-roles.md](../02-product/user-roles.md).

---

## 4. Definitions (Таърифҳо)

Манбаи ягона → [../GLOSSARY.md](../GLOSSARY.md).

- **FileObject** — storage primitive: як binary дар object storage + метамаълумоти техникӣ (`file_key`, `mime`, `size`, `checksum`, `company_id`). Домени [./files.md](../04-architecture/file-storage.md). **Бе** мафҳуми version/folder/review.
- **Document** — ҳуҷҷати мантиқии идорашаванда: типология, folder, tags, lifecycle, access-control, versioning. Як Document → **1..N** `DocumentVersion`, ҳар нусха → як `FileObject`.
- **DocumentVersion** — як нусхаи мушаххаси content-и Document; content **immutable** аст (нусхаи нав = version-и нав, на overwrite).
- **Current version** — нусхаи фаъоли ҳозира (`is_current=true`), ки download/preview пешфарз онро медиҳад.
- **Owner (owner_type + owner_id)** — entity-и соҳиби ҳуҷҷат (Contract/Client/Unit/Project/Payment/Company); polymorphic linkage. Ҳуҷҷат метавонад бе owner (папка-и озод) низ бошад.
- **Signed / immutable document** — ҳуҷҷате, ки `is_signed=true` шуд; current version-и он `is_immutable=true` (WORM). Ислоҳ танҳо тавассути **supersede** (ҳуҷҷати нав + reversal), на edit.
- **Access level** — сатҳи намоиш: `PRIVATE` (соҳиб/uploader), `RESTRICTED` (танҳо ACL), `BRANCH`, `COMPANY`, `PORTAL` (ба Customer намоён).
- **Signed URL** — истиноди муваққатии имзошуда ба object storage (upload PUT ё download/preview GET) бо TTL-и кӯтоҳ; **фақат баъди authorization** тавлид мешавад.
- **Supersede (замена)** — ҳуҷҷати нав ҳуҷҷати кӯҳнаро иваз мекунад; кӯҳна → `SUPERSEDED`, пайванди `supersedes_id`/`superseded_by_id`.
- **Retention class** — синфи нигоҳдорӣ, ки муҳлати минималии нигоҳдорӣ ва имкони purge-ро муайян мекунад; **legal hold** purge-ро манъ мекунад.

---

## 5. Data model (Модели маълумот)

> Store: PostgreSQL, shared DB + shared schema. Ҳар сатр `company_id` дорад (tenant scope). ID = UUID (UUIDv7, ниг. A-DOC-1). Binary → object storage тавассути `FileObject`. Optimistic locking = `row_version`. Каталоги пурра → [../05-data/entity-catalog.md](../05-data/entity-catalog.md).

### 5.1 `Document` (jadval: `documents_document`)

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope; index; **ҳамеша** дар filter |
| `branch_id` | FK→Branch | ҳа | scope-и филиал |
| `doc_type` | enum `DocumentType` | не | ниг. §5.7 |
| `title` | varchar(255) | не | номи намоишӣ; барои ҷустуҷӯ (trigram) |
| `description` | text | ҳа | эзоҳ |
| `folder_id` | FK→DocumentFolder | ҳа | папка (ниг. §5.3) |
| `owner_type` | varchar(32) | ҳа | `contract`\|`client`\|`unit`\|`project`\|`payment`\|`company`\|… (polymorphic) |
| `owner_id` | UUID | ҳа | ID-и owner (ҳамон `company_id`, INV-DOC-3) |
| `status` | enum `DocumentStatus` | не | §7.1; default `DRAFT` (ё `ACTIVE` агар review лозим нест) |
| `access_level` | enum `AccessLevel` | не | default `COMPANY` |
| `is_customer_visible` | bool | не | derived: `access_level=PORTAL`; portal gate (§14) |
| `current_version_id` | FK→DocumentVersion | ҳа | нусхаи ҷорӣ (null то версияи аввал) |
| `current_version_no` | int | не | default 0; monotonic |
| `is_signed` | bool | не | default false; true → immutable (BR-DOC-6) |
| `signed_at` | timestamptz | ҳа | вақти sign |
| `signed_by` | FK→User | ҳа | имзокунанда |
| `issue_date` | date | ҳа | санаи содир (выдачи) |
| `expiry_date` | date | ҳа | муҳлати эътибор (ниг. §7.4); required барои баъзе type (A-DOC-5) |
| `review_required` | bool | не | default аз policy-и `doc_type` |
| `review_status` | enum `ReviewDecision` | не | default `PENDING` агар review лозим |
| `retention_class` | enum `RetentionClass` | не | default `STANDARD` |
| `retention_until` | date | ҳа | derived аз class + issue/created (§18) |
| `legal_hold` | bool | не | default false; true → purge манъ |
| `supersedes_id` | FK→Document | ҳа | ин ҳуҷҷат кадомро иваз мекунад |
| `superseded_by_id` | FK→Document | ҳа | ин ҳуҷҷат бо кадом ивазшуда |
| `tags` | text[] | ҳа | GIN index; фильтр/ҷустуҷӯ |
| `source` | enum `DocumentSource` | не | `UPLOAD`\|`GENERATED`\|`IMPORT`\|`PORTAL_UPLOAD`\|`SCAN` |
| `row_version` | int | не | optimistic locking |
| `created_at` / `updated_at` | timestamptz | не | |
| `created_by` / `updated_by` | FK→User | ҳа | null барои system/import |

### 5.2 `DocumentVersion` (jadval: `documents_document_version`)

Як Document → 1..N version. **Content-и ҳар version immutable** аст.

| Field | Type | Null | Қоида |
|---|---|---|---|
| `id` | UUID | не | |
| `company_id` | FK→Company | не | tenant scope |
| `document_id` | FK→Document | не | index |
| `version_no` | int | не | 1..N; **unique per `document_id`** (§11) |
| `file_id` | FK→FileObject | не | binary дар object storage → [./files.md](../04-architecture/file-storage.md) |
| `checksum_sha256` | char(64) | не | яклухтии content; дубликат-детект (§12) |
| `size_bytes` | bigint | не | санҷиш бо HEAD-и storage (§12) |
| `mime_type` | varchar(127) | не | whitelist per `doc_type` (§11) |
| `original_filename` | varchar(255) | ҳа | номи аслии файл |
| `is_current` | bool | не | **фақат яке** `true` per document (partial unique, §11) |
| `is_immutable` | bool | не | true агар version қулф/имзошуда (WORM) |
| `scan_status` | enum `ScanStatus` | не | MVP `SKIPPED`; future virus scan (§14) |
| `upload_source` | enum `DocumentSource` | не | |
| `comment` | varchar(500) | ҳа | эзоҳи version (масалан «нусхаи ислоҳшуда») |
| `uploaded_by` | FK→User | ҳа | (null барои system/portal) |
| `created_at` | timestamptz | не | |

### 5.3 `DocumentFolder` (jadval: `documents_folder`)

Дарахти папкаҳо per company. Materialized-path барои subtree-и зуд (ниг. §16).

| Field | Type | Null | Қоида |
|---|---|---|---|
| `id` | UUID | не | |
| `company_id` | FK→Company | не | tenant scope |
| `parent_id` | FK→DocumentFolder | ҳа | дарахт; null = решаи ширкат |
| `name` | varchar(255) | не | unique per `(company_id, parent_id)` (§11) |
| `path` | varchar / ltree | не | materialized path (масалан `/projects/<id>/contracts`) |
| `owner_type` / `owner_id` | varchar/UUID | ҳа | папкаи худкор барои entity (масалан ҳар Project) |
| `is_system` | bool | не | папкаи худкор (нест кардан манъ) |
| `default_access_level` | enum `AccessLevel` | не | пешфарзи ҳуҷҷатҳои нав дар папка |
| `created_by` | FK→User | ҳа | |
| `created_at` / `updated_at` | timestamptz | не | |

### 5.4 `DocumentAccessRule` (jadval: `documents_access_rule`) — ACL

Танҳо вақте `access_level=RESTRICTED` (ё ба folder). Дар болои RBAC-и пешфарз кор мекунад.

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK→Company | tenant scope |
| `document_id` | FK→Document | (ё `folder_id` — яке ҳатмӣ) |
| `folder_id` | FK→DocumentFolder | мерос ба ҳуҷҷатҳои дохил |
| `principal_type` | enum `PrincipalType` | `ROLE`\|`USER`\|`BRANCH` |
| `principal_id` | UUID | ID-и role/user/branch (ҳамон company) |
| `permission` | enum `AclPermission` | `VIEW`\|`DOWNLOAD`\|`EDIT`\|`APPROVE` |
| `created_by` | FK→User | |
| `created_at` | timestamptz | |

### 5.5 `DocumentReminder` (jadval: `documents_reminder`)

Огоҳии expiry/review/renewal; Celery Beat scan мекунад.

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK→Company | tenant scope |
| `document_id` | FK→Document | |
| `reminder_type` | enum `ReminderType` | `EXPIRY`\|`REVIEW_DUE`\|`RENEWAL`\|`CUSTOM` |
| `remind_at` | timestamptz | вақти огоҳӣ (`expiry_date − lead_days`) |
| `lead_days` | int | чанд рӯз пеш (default аз policy) |
| `status` | enum `ReminderStatus` | `SCHEDULED`\|`SENT`\|`DISMISSED`\|`CANCELLED` |
| `notify_roles` | text[] | нақшҳо/корбарони мақсаднок |
| `sent_at` | timestamptz | |
| `created_by` | FK→User | |

### 5.6 `DocumentReview` (jadval: `documents_review`) — review/approval

Қарори санҷиш барои як version. Як-қадама дар MVP (multi-step → O-DOC-4).

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK→Company | tenant scope |
| `document_id` | FK→Document | |
| `version_id` | FK→DocumentVersion | кадом нусха санҷида шуд |
| `step_no` | int | барои multi-step (MVP=1) |
| `reviewer_id` | FK→User | санҷанда |
| `decision` | enum `ReviewDecision` | `PENDING`\|`APPROVED`\|`REJECTED`\|`CHANGES_REQUESTED` |
| `comment` | text | сабаб (ҳатмӣ агар reject/changes) |
| `decided_at` | timestamptz | |
| `created_at` | timestamptz | |

### 5.7 `DocumentAccessLog` (jadval: `documents_access_log`) — append-only

Лог-и ҳаҷман калон-и download/preview/signed-URL. Ҷудо аз `audit_log` (§15).

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK→Company | tenant scope |
| `document_id` | FK→Document | |
| `version_id` | FK→DocumentVersion | |
| `actor_type` | enum | `USER`\|`CUSTOMER`\|`SYSTEM` |
| `actor_id` | UUID | |
| `action` | enum `AccessAction` | `PREVIEW`\|`DOWNLOAD`\|`SIGNED_URL_ISSUED`\|`VIEW_META` |
| `signed_url_ttl_sec` | int | TTL-и додашуда |
| `ip` / `user_agent` | varchar | |
| `request_id` | varchar | |
| `ts` | timestamptz | append-only |

### 5.8 Enums (ҷамъбаст)

```
DocumentType   = CONTRACT | RECEIPT | INVOICE | ACT | ESTIMATE | DRAWING |
                 PERMIT | LICENSE | POA | IDENTITY | PHOTO | REPORT | TEMPLATE | OTHER
DocumentStatus = DRAFT | UNDER_REVIEW | APPROVED | ACTIVE | REJECTED |
                 EXPIRED | SUPERSEDED | ARCHIVED
AccessLevel    = PRIVATE | RESTRICTED | BRANCH | COMPANY | PORTAL
AclPermission  = VIEW | DOWNLOAD | EDIT | APPROVE
PrincipalType  = ROLE | USER | BRANCH
ReviewDecision = PENDING | APPROVED | REJECTED | CHANGES_REQUESTED
ReminderType   = EXPIRY | REVIEW_DUE | RENEWAL | CUSTOM
ReminderStatus = SCHEDULED | SENT | DISMISSED | CANCELLED
ScanStatus     = SKIPPED | PENDING | CLEAN | INFECTED | ERROR
DocumentSource = UPLOAD | GENERATED | IMPORT | PORTAL_UPLOAD | SCAN
RetentionClass = SHORT | STANDARD | LONG | PERMANENT | LEGAL_HOLD
AccessAction   = PREVIEW | DOWNLOAD | SIGNED_URL_ISSUED | VIEW_META
```

**`DocumentType` — маънои корӣ:**
```
CONTRACT   # шартнома (обычно signed/immutable)
RECEIPT    # квитанция/чек (GENERATED аз Payments)
INVOICE    # ҳисоб-фактура
ACT        # акти иҷрои корҳо (подрядчик — Future)
ESTIMATE   # смета
DRAWING    # чертёж/план/схема (versioned — тез иваз мешавад)
PERMIT     # разрешение (сохтмон/ввод) — expiry дорад
LICENSE    # лицензия — expiry дорад
POA        # доверенность (power of attorney) — expiry дорад
IDENTITY   # скани паспорт/ID (PII ҳассос; ниг. clients KYC — §14)
PHOTO      # сурати объект/прогресс
REPORT     # ҳисобот (export/PDF)
TEMPLATE   # шаблони ҳуҷҷат
OTHER
```

### 5.9 Муносибатҳо (ER, кӯтоҳ)

```
Company (1) ──< Document ──< DocumentVersion ──1 FileObject   → ./files.md
   │                │  │  (1)
   │                │  ├──< DocumentReview        # per version
   │                │  ├──< DocumentReminder
   │                │  ├──< DocumentAccessRule    # ACL (RESTRICTED)
   │                │  └──< DocumentAccessLog      # append-only
   │                └── supersedes/superseded_by (self, 0..1)
   ├──< DocumentFolder (tree, parent_id self)
   └── owner (polymorphic): Contract | Client | Unit | Project | Payment | …
```

> **Decision D-DOC-1 — Document Center ҳамчун қабат дар болои `FileObject`, на такрори storage.**
> - *Rationale:* `FileObject` = storage primitive (binary + signed URL), барои ҳамаи домен-ҳо умумӣ; Document Center семантикаи бизнесро (type/folder/version/review/expiry) илова мекунад. Ин имкон медиҳад домен-ҳои содда (масалан скани KYC дар [./clients.md](./clients.md)) `FileObject`-ро **мустақим** истифода баранд, вале ҳуҷҷатҳои идорашаванда аз Document Center гузаранд.
> - *Trade-off:* ду сатҳи модел (Document + FileObject); ҳар upload confirm-и алоҳида мехоҳад.
> - *Risk:* нофаҳмии кай `FileObject` кай `Document` истифода шавад. *Mitigation:* қоида — ҳуҷҷати lifecycle/version/review дошта = Document; замимаи содда/якдафъаина = FileObject.
> - *Alternative (рад):* ҳама файлҳо ҳатман Document — overhead-и барзиёд барои замимаҳои содда (аватар, лого).

---

## 6. Business rules (Қоидаҳои корӣ)

> Формат `BR-DOC-n`; синхрон ба [../02-product/business-rules.md](../02-product/business-rules.md).

- **BR-DOC-1** — Ҳар Document ба **як** Company тааллуқ дорад; `company_id` immutable. `DocumentVersion.file_id` бояд ба `FileObject`-и **ҳамон** `company_id` ишора кунад (INV-DOC-3). Cross-tenant reference манъи қатъӣ (CRITICAL, §14).
- **BR-DOC-2** — Content-и ҳар `DocumentVersion` **immutable** аст: тағйири content = version-и нав (version_no+1), **на** overwrite-и `FileObject`.
- **BR-DOC-3** — Дақиқ **як** version бо `is_current=true` per Document. Download/preview пешфарз current-ро медиҳад.
- **BR-DOC-4** — `owner_type/owner_id` (агар пур бошад) бояд ба entity-и ҳамон `company_id` ишора кунад; ҳуҷҷат метавонад бе owner (папкаи озод) бошад.
- **BR-DOC-5** — Ҳуҷҷати ба owner-и фаъол (масалан Contract-и амалкунанда) пайваст **hard-delete** намешавад; фақат `ARCHIVED`.
- **BR-DOC-6** — Ҳуҷҷати **signed** (`is_signed=true`): current version `is_immutable=true`; version-и нав илова кардан **манъ**; ислоҳ танҳо тавассути **supersede** (ҳуҷҷати нав, кӯҳна→`SUPERSEDED`). Ин ба фалсафаи «reversal-not-silent-edit» (immutable ledger) мувофиқ аст (ниг. [./payments.md](./payments.md), [./contracts.md](./contracts.md)).
- **BR-DOC-7** — **Authorization ПЕШ аз signing.** Ҳеҷ signed URL (upload/download/preview) бе санҷиши permission + scope + tenant match тавлид намешавад (INV-DOC-1).
- **BR-DOC-8** — Агар `review_required=true`, ҳуҷҷат то `APPROVED`/`ACTIVE` намешавад; ба Customer (PORTAL) намоён намешавад то тасдиқ.
- **BR-DOC-9** — Reject/`CHANGES_REQUESTED` дар review **сабаб (comment) ҳатмӣ**. Sign ва supersede низ `reason` талаб мекунанд (§15).
- **BR-DOC-10** — `PORTAL` ҳуҷҷат ба Customer танҳо вақте намоён, ки owner-и он ба **ҳамон Client/Contract-и Customer** пайваст бошад (§14). Дигар ҳуҷҷатҳо → `404` (не `403`).
- **BR-DOC-11** — Ҳуҷҷати `legal_hold=true` ё дар `LEGAL_HOLD` retention-class **purge/archive-и худкор намешавад** то hold бардошта шавад.
- **BR-DOC-12** — Ҳуҷҷати `EXPIRED` дастрасии **read-only** дорад (download ҳа, вале ба сифати «эътибордор» истифода намешавад); тавлиди Contract-и нав дар асоси ҳуҷҷати expired манъ (policy → owner domain).
- **BR-DOC-13** — Version-и `scan_status=INFECTED` (future) **ҳеҷ гоҳ** signed URL намегирад — quarantine (§14).

---

## 7. Workflow & state (Ҳолат ва ҷараён)

### 7.1 `Document.status` — state machine

| Аз \ Ба | DRAFT | UNDER_REVIEW | APPROVED | ACTIVE | REJECTED | EXPIRED | SUPERSEDED | ARCHIVED |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| **DRAFT** | — | ✅ submit | — | ✅ publish¹ | — | — | — | ✅ |
| **UNDER_REVIEW** | ✅ recall | — | ✅ approve | — | ✅ reject | — | — | ✅ |
| **APPROVED** | — | — | — | ✅ activate | — | — | ✅ | ✅ |
| **ACTIVE** | — | — | — | — | — | ✅ auto² | ✅ supersede | ✅ |
| **REJECTED** | ✅ revise | — | — | — | — | — | — | ✅ |
| **EXPIRED** | — | — | — | ✅ renew³ | — | — | ✅ | ✅ |
| **SUPERSEDED** | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | ⛔ | — | ✅ (terminal-ish) |
| **ARCHIVED** | — | — | — | ✅ restore⁴ | — | — | — | — |

¹ `publish` танҳо агар `review_required=false`. ² Celery Beat дар `expiry_date`. ³ renew = version-и нав + expiry-и нав. ⁴ restore фақат агар supersede нашуда.

- Гузаришҳо event тавлид мекунанд (§10) ва дар `audit_log` сабт мешаванд (§15).
- Гузариши ғайримумкин → `409 invalid_state_transition`.

```mermaid
stateDiagram-v2
    [*] --> DRAFT: create/upload
    DRAFT --> UNDER_REVIEW: submit_review
    DRAFT --> ACTIVE: publish (review не лозим)
    UNDER_REVIEW --> APPROVED: approve
    UNDER_REVIEW --> REJECTED: reject / changes
    REJECTED --> DRAFT: revise
    APPROVED --> ACTIVE: activate
    ACTIVE --> EXPIRED: expiry (Beat)
    ACTIVE --> SUPERSEDED: supersede
    EXPIRED --> ACTIVE: renew (new version)
    ACTIVE --> ARCHIVED: archive
    ARCHIVED --> ACTIVE: restore
```

### 7.2 Versioning flow (нусхабандӣ)

1. Upload-и нав → `POST /documents/{id}/versions` (presigned confirm, §9).
2. Service: `version_no = current+1`, `FileObject`-ро месозад/пайваст мекунад, `is_current=true`, version-и қаблӣ `is_current=false`.
3. Event `document.version_added`.
4. Агар Document `is_signed=true` → **манъ** (BR-DOC-6): бояд supersede.

### 7.3 Review / approval flow

1. `DRAFT → UNDER_REVIEW` (`submit_review`); `DocumentReview(decision=PENDING)`.
2. Reviewer `approve` / `reject` / `changes_requested` (+ comment).
3. `approve → APPROVED → activate → ACTIVE`. `reject/changes → REJECTED → revise (DRAFT)`.
4. Event `document.reviewed`. (Multi-step sequential → O-DOC-4.)

### 7.4 Expiry & reminder flow

1. Ҳуҷҷати дорои `expiry_date` (PERMIT/LICENSE/POA/IDENTITY) `DocumentReminder`-и худкор мегирад (`remind_at = expiry_date − lead_days`).
2. **Celery Beat** ҳаррӯза reminder-ҳои `SCHEDULED` ва `remind_at ≤ now`-ро скан мекунад → event `document.expiry_reminder_due` → Notifications (→ [../02-product/notification-matrix.md](../02-product/notification-matrix.md)); `status=SENT`.
3. Дар худи `expiry_date` Beat `ACTIVE → EXPIRED` мегузаронад → event `document.expired`.
4. `renew` = version-и нав + `expiry_date`-и нав → `ACTIVE` (reminder-и нав).

### 7.5 Sign & supersede (immutable)

1. `sign` → `is_signed=true`, current version `is_immutable=true`, `signed_at/by`, (тавсия) object-lock/WORM дар storage (§18). Event `document.signed`.
2. Ислоҳ = `supersede`: ҳуҷҷати нав (`supersedes_id=<old>`) сохта; кӯҳна `SUPERSEDED` (`superseded_by_id`). Event `document.superseded`. Ҳарду боқӣ мемонанд (traceability), ҳеҷ чиз нест намешавад.

---

## 8. Permissions (Дастрасӣ)

Permission = string `"domain.action"`. RBAC + scope (company/branch/own) + ACL (RESTRICTED) + portal-gate. Матритсаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

| Permission code | Амал | Scope-и маъмул |
|---|---|---|
| `documents.view` | рӯйхат/метамаълумот | own / branch / company / ACL |
| `documents.preview` | inline preview (signed URL) | ҳамчун view + safe-type |
| `documents.download` | download (signed URL) | own / branch / company / ACL |
| `documents.upload` | ҳуҷҷат/version-и нав | branch / company |
| `documents.update` | таҳрири metadata (title, tags, folder, expiry) | own / branch |
| `documents.archive` | archive/restore | branch / company |
| `documents.delete` | hard-delete (маҳдуд; ниг. BR-DOC-5) | company |
| `documents.manage_folders` | сохт/ном/кӯчонии папка | company |
| `documents.share` | access-rule (ACL) / portal visibility | company |
| `documents.review` | пешниҳод/қарори review | Reviewer/Legal |
| `documents.approve` | approve/reject | Reviewer/Legal |
| `documents.sign` | sign/lock (immutable) | Legal / Admin |
| `documents.manage_retention` | retention class / legal-hold | Admin |
| `documents.view_access_log` | дидани access-log | Admin |

**Scope-и муҳим:**
- `documents.preview`/`download` ≠ `documents.view` (метамаълумотро дидан метавонад, вале binary-ро на) — барои ҳуҷҷати ҳассос (IDENTITY/POA).
- `IDENTITY` (скани паспорт) = PII-и ҳассос → бо permission-и алоҳида/ACL, ба менеҷери оддӣ намоён нест (мувофиқи [./clients.md](./clients.md) §14).
- **Customer (portal):** танҳо `documents.view`/`documents.download` барои ҳуҷҷатҳои `PORTAL` ва ба Client/Contract-и худ пайваст; upload-и маҳдуд (`PORTAL_UPLOAD`).
- **Super-admin** бе дастрасии binary-и tenant (ниг. threat model).

---

## 9. API considerations

REST, versioned `/api/v1/`. Unified error envelope, cursor/page pagination, `Idempotency-Key` барои unsafe repeatable. Каталоги пурра → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md); хатогиҳо → [../06-api/errors.md](../06-api/errors.md).

### 9.1 Endpoints

| Method + Path | Амал | Эзоҳ |
|---|---|---|
| `GET /api/v1/documents` | рӯйхат | filter: `type`, `status`, `folder`, `owner_type`+`owner_id`, `tag`, `expiring_before`, `q`; pagination |
| `POST /api/v1/documents` | сохти metadata + upload target | Idempotency-Key; бармегардонад presigned PUT (§9.2) |
| `GET /api/v1/documents/{id}` | карточка | current version + versions summary + review + expiry |
| `PATCH /api/v1/documents/{id}` | таҳрири metadata | `If-Match: <row_version>` |
| `POST /api/v1/documents/{id}/versions` | version-и нав (presigned) | манъ агар `is_signed` (BR-DOC-6) |
| `POST /api/v1/documents/{id}/versions/confirm` | тасдиқи upload | body: `file_id, checksum, size` (§9.3) |
| `GET /api/v1/documents/{id}/versions` | рӯйхати version | |
| `POST /api/v1/documents/{id}/download` | signed download URL | **authz-before-signing**; log (§9.4) |
| `POST /api/v1/documents/{id}/preview` | signed inline URL | safe-type; Content-Disposition inline |
| `POST /api/v1/documents/{id}/submit-review` | `DRAFT→UNDER_REVIEW` | |
| `POST /api/v1/documents/{id}/review` | қарори reviewer | body: `{decision, comment}`; `approve`/`reject`/`changes` |
| `POST /api/v1/documents/{id}/sign` | sign/lock | body: `{reason}`; immutable (§7.5) |
| `POST /api/v1/documents/{id}/supersede` | иваз бо ҳуҷҷати нав | body: `{new_document|upload, reason}` |
| `POST /api/v1/documents/{id}/archive` \| `/restore` | status | |
| `POST /api/v1/documents/{id}/reminders` | reminder | body: `{reminder_type, lead_days, notify_roles}` |
| `POST /api/v1/documents/{id}/access-rules` | ACL (RESTRICTED) | `documents.share` |
| `GET /api/v1/documents/{id}/access-log` | кӣ download кард | `documents.view_access_log` |
| `GET/POST/PATCH /api/v1/document-folders` | дарахти папка | `documents.manage_folders` |

### 9.2 Upload flow (presigned, direct-to-storage)

```
1. POST /documents            → server: authz(documents.upload)+folder/owner scope
                                → бармегардонад {document_id, upload:{url, file_id, ttl, max_size, mime_whitelist}}
2. PUT <presigned url> binary → мустақим ба object storage (app-серверро proxy намекунад)
3. POST /documents/{id}/versions/confirm {file_id, checksum, size}
                                → server: HEAD-и storage (мавҷудият/size), checksum санҷ,
                                  DocumentVersion сохт, is_current=true,
                                  (future) enqueue virus scan
                                → event document.version_added
```

> **Decision D-DOC-2 — presigned direct upload/download (app binary-ро proxy намекунад).**
> - *Rationale:* файлҳои калон (чертёж/скан/PDF) тавассути Django гузаронидан = memory/латентӣ/масштаб-и бад; presigned URL binary-ро мустақим ба storage мебарад, app танҳо authz + metadata.
> - *Trade-off:* ду-се round-trip (create → PUT → confirm); эҳтимоли orphan (upload бе confirm, §12).
> - *Risk:* client метавонад confirm накунад → orphan `FileObject`. *Mitigation:* GC job-и Celery (§13).
> - *Alternative (рад):* upload-и through-API — содда, вале масштабнопазир барои файли калон.

### 9.3 Namunaи confirm & response (short)

```json
// POST /documents/{id}/versions/confirm
{ "file_id": "018f…", "checksum_sha256": "9b2c…", "size_bytes": 254119, "mime_type": "application/pdf", "comment": "нусхаи имзошуда" }
// 201
{ "version_no": 3, "is_current": true, "scan_status": "SKIPPED", "document_status": "ACTIVE" }
```

### 9.4 Download (authz-before-signing)

```json
// POST /documents/{id}/download   (authz + tenant + ACL + not INFECTED → БАЪД sign)
// 200
{ "url": "https://storage.internal/…?X-Amz-Expires=300&…",
  "expires_in": 300, "disposition": "attachment", "filename": "contract-C-2026-00042.pdf" }
```

**Namunaи error envelope (short):**
```json
{ "error": { "code": "document_immutable",
    "message": "Ҳуҷҷати имзошударо тағйир додан мумкин нест; supersede кунед.",
    "request_id": "req_01H…" } }
```

> Preview (`/preview`) айни ҳамин, вале `disposition=inline` ва танҳо барои safe-type (PDF/image); дигар → download (§14, XSS).

---

## 10. Events (Domain events)

Publish тавассути event bus (cross-domain фақат бо service + events; ниг. [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)). WS payload → [../06-api/websocket-events.md](../06-api/websocket-events.md).

| Event | Вақти тавлид | Consumer-и намуна |
|---|---|---|
| `document.created` | сохти metadata | Audit, Analytics |
| `document.version_added` | version-и нав confirm | (future) Virus scan, Audit, Notifications |
| `document.updated` | таҳрири metadata муҳим | Audit |
| `document.submitted_for_review` | `→UNDER_REVIEW` | Notifications (reviewer) |
| `document.reviewed` | approve/reject/changes | Notifications (uploader), owner domain |
| `document.signed` | sign/lock | Contracts (`Unit→Sale` eligibility), Audit |
| `document.superseded` | supersede | owner domain re-point, Audit |
| `document.expired` | Beat дар `expiry_date` | Notifications, owner domain guard |
| `document.expiry_reminder_due` | Beat reminder | Notifications |
| `document.archived` / `document.restored` | archive/restore | Audit |
| `document.scan_completed` | (future) AV натиҷа | quarantine/notify (§14) |
| `document.deleted` | hard-delete | Audit (heavy), storage cleanup |

Event payload: `{event, company_id, document_id, version_id?, actor_id, request_id, occurred_at, data:{…}}` — минималӣ, **бе** binary/URL/PII (§14).

---

## 11. Validation (Тасдиқ)

- `title`: required, `1..255`, trim.
- `doc_type`: required ∈ `DocumentType`.
- `mime_type`: whitelist per `doc_type` (масалан `CONTRACT/RECEIPT → application/pdf`; `PHOTO/DRAWING → image/*, application/pdf`); дигар → `415 unsupported_media_type`.
- `size_bytes`: `1 ≤ x ≤ MAX` (A-DOC-2, default 50 MB); ҳангоми confirm бо HEAD-и storage баробар.
- `checksum_sha256`: required дар confirm; агар storage-checksum ≠ дода → `422 checksum_mismatch` (object нест карда мешавад).
- `version_no`: monotonic; **unique per `document_id`**; partial unique — **як** `is_current=true` per document.
- `is_signed=true` → `POST /versions` рад (`409 document_immutable`).
- `expiry_date > issue_date`; барои `PERMIT|LICENSE|POA` (A-DOC-5) expiry **required**.
- `folder_id`, `owner`, ACL `principal_id` → ҳамон `company_id` (INV-DOC-3); вагарна рад.
- `DocumentFolder.name`: unique per `(company_id, parent_id)`; system-folder нест кардан манъ.
- Review `decision ∈ {REJECTED, CHANGES_REQUESTED}` → `comment` required (BR-DOC-9).
- `reminder.remind_at` дар оянда; `lead_days ≥ 0`.
- `row_version` mismatch дар PATCH → `409 version_conflict` (optimistic lock).
- Access-level гузариш ба `PORTAL` → санҷиши owner ба Client/Contract (BR-DOC-10).

---

## 12. Edge cases (Ҳолатҳои канорӣ)

- **Upload бе confirm** — presigned PUT иҷро, вале confirm нашуд → orphan `FileObject`; GC job нест мекунад (TTL, масалан 24h).
- **Confirm бе upload** — object дар storage нест (HEAD 404) → `422 file_not_uploaded`; version сохта намешавад.
- **Checksum mismatch** — content вайрон/иваз → рад + object нест.
- **Дубликати content** (ҳамон `checksum_sha256`) — пешниҳоди reuse-и `FileObject`-и мавҷуда (дедуп ихтиёрӣ, O-DOC-5); default — нусхаи алоҳида.
- **Version-и параллел** — ду confirm ҳамзамон → optimistic lock дар `current_version_no`, яке `409`, retry.
- **Sign-и ҳуҷҷати бе version** — манъ; sign танҳо агар current version мавҷуд.
- **Edit-и ҳуҷҷати signed** — `409 document_immutable` → supersede.
- **Expiry дар давоми Contract-и фаъол** — `EXPIRED` гузошта мешавад, вале download боқӣ (read-only); owner domain огоҳ, Contract бекор намешавад (снапшот).
- **Customer ҳуҷҷати ғайри-PORTAL мехоҳад** — `404` (не `403`; leak-и мавҷудият манъ, BR-DOC-10).
- **Delete-и ҳуҷҷати ба Contract пайваст** — hard-delete манъ (BR-DOC-5) → фақат `ARCHIVED`.
- **Folder бо ҳуҷҷат/зерпапка** — нест кардан манъ то холӣ/кӯчонида шавад; ё cascade-archive (policy → O-DOC-6).
- **Preview-и файли калон/номунтазам** — fallback ба download.
- **Preview-и HTML/SVG** — inline **манъ** (XSS, §14) → ҳамеша attachment.
- **Legal hold фаъол** — archive/purge/supersede-и худкор блок (BR-DOC-11).
- **Version INFECTED** (future) — quarantine; ҳуҷҷат view metadata дорад, вале download блок (BR-DOC-13).

---

## 13. Failure scenarios (Сенарияҳои нокомӣ)

| Ҳолат | Рафтор | Коҳиш / Код |
|---|---|---|
| Object storage дастнорас (upload confirm) | version сохта намешавад, Document `DRAFT` мемонад | `503`, retry; ҳолати доимӣ нест |
| Object storage дастнорас (download) | signed URL дода намешавад | `503 storage_unavailable`, retry |
| Signed URL leak шуд | зарар маҳдуд бо TTL кӯтоҳ + access-log; object private | authz-before-signing, TTL 5 дақ, log, (WORM барои signed) |
| Confirm-и orphan (upload бе confirm) | `FileObject` бе Document | GC Celery job (TTL 24h) |
| Checksum/size mismatch | рад + object нест | `422`, alert агар зиёд |
| Event bus нафиристод (version_added) | DB transaction иҷро, event dead-letter | outbox pattern + retry (event-architecture) |
| Virus scan service down (future) | version `PENDING`, download блок ё иҷоза (policy) | O-DOC-7 |
| Reminder job такрор иҷро | огоҳии дубл | idempotent by `reminder.id` + `status=SENT` guard |
| Race: ду reviewer ҳамзамон қарор | яке `409` (optimistic) | row_version |
| Cross-tenant leak дар query/URL | **CRITICAL** — блок дар manager/middleware + signing guard | tenant-scoped manager, `file.company_id==current`, тест §17 |

---

## 14. Security (Амният)

Домени Documents дорои binary-и ҳассос (шартнома, скани паспорт, смета) аст. Модели таҳдид → [../08-security/threat-model.md](../08-security/threat-model.md); file-security → [../08-security/file-security.md](../08-security/file-security.md).

- **Tenant isolation (CRITICAL)** — ҳар query бо `company_id` filter (tenant-scoped base manager). Пеш аз signing-и URL, санҷиши `file.company_id == current_company` **ҳатмӣ** (INV-DOC-1). Cross-tenant reach манъи қатъӣ; тест-и махсус (§17).
- **Authorization ПЕШ аз signing** — signed URL (upload/download/preview) **фақат** баъди `permission + scope + ACL + tenant` тавлид мешавад. Ҳеҷ гоҳ signing аввал, санҷиш баъд.
- **Private bucket** — bucket public ACL надорад; ҳама дастрасӣ танҳо тавассути signed URL бо TTL кӯтоҳ (A-DOC-3, download 5 дақ / upload 15 дақ). URL дар app-log **plaintext сабт намешавад**.
- **Stored XSS дар preview (муҳим)** — файли корбар-боркарда (HTML/SVG/JS) inline намоиш = XSS. *Mitigation:* (1) download ҳамеша `Content-Disposition: attachment`; (2) inline preview **танҳо** барои safe-type (PDF дар sandbox iframe, image растеризатсия); (3) SVG/HTML → attachment ё раддидан inline; (4) тавсия — preview аз **origin/subdomain-и алоҳида** хизматрасонӣ шавад (isolation аз app-и асосӣ, O-DOC-8).
- **Field/level guard** — `documents.view` (metadata) ≠ `download`/`preview` (binary). `IDENTITY` (PII) permission-и алоҳида; ба менеҷери оддӣ намоён нест (мувофиқи [./clients.md](./clients.md)).
- **Portal boundary** — Customer танҳо ҳуҷҷати `PORTAL` ва ба Client/Contract-и **худ** пайвастро мебинад/download мекунад; дигар → `404`. Upload-и Customer (`PORTAL_UPLOAD`) restricted-type ва санҷишшаванда.
- **Immutable signed docs** — `is_immutable` + (тавсия) storage **object-lock / WORM** (S3 Object Lock, O-DOC-1) → overwrite/delete-и physical манъ; ислоҳ = supersede. Integrity-и ҳуқуқӣ + audit trail.
- **Download exfiltration** — `DocumentAccessLog` (кӣ/кай/ip) + rate-limit-и download; bulk-download огоҳӣ (threat model).
- **PII дар event/log** — payload-и event/log **бе** binary/URL/PII; фақат ID + request_id.
- **Encryption-at-rest** — object storage server-side encryption (SSE) фаъол; ҳуҷҷати ҳассос (IDENTITY) — тавсия.
- **Virus scan (future, тавсияшуда)** — content-и корбар untrusted аст. MVP: `scan_status=SKIPPED`. Future: ҳангоми `version_added` Celery task ба AV (ClamAV/сервис) мефиристад; `INFECTED → quarantine` (download блок, BR-DOC-13, event `document.scan_completed`, огоҳии admin). То он вақт ин **риск** дар §20 сабт аст.

**Isolation invariants:**
- **INV-DOC-1** — Signed URL танҳо баъди authz + `file.company_id == current_company`.
- **INV-DOC-2** — Cross-tenant document/version lookup → `404` (не `403`; existence leak манъ).
- **INV-DOC-3** — `file_id`, `owner`, `folder`, ACL `principal` ҳама ҳамон `company_id`.
- **INV-DOC-4** — Signed version physically overwrite/delete намешавад (WORM/policy).
- **INV-DOC-5** — Fail-closed: набудани tenant context ё permission → рад, на URL.

---

## 15. Audit (Аудит)

Append-only `audit_log` (actor, company, branch, role, action, entity_type, entity_id, old, new, reason, request_id, ip, user_agent, ts, source) — ниг. [../DECISIONS.md](../DECISIONS.md).

- **Амалҳо:** create, version add, metadata update (diff), submit-review, review decision, **sign** (reason), **supersede** (reason), archive/restore, delete, access-rule change, retention/legal-hold change, folder create/rename/move.
- **sign / supersede / reject / legal-hold** — `reason` ҳатмӣ.
- **Ду сатҳи лог:**
  - `audit_log` — амалҳои идоракунӣ/state (ниг. боло), append-only, immutable.
  - `DocumentAccessLog` (§5.7) — download/preview/signed-URL-issued (ҳаҷман калон); барои forensics/exfiltration; append-only.
- Audit **immutable**; ислоҳ = reversal, на edit-и хомӯш (мувофиқи қоидаи умумии платформа).

---

## 16. Performance

- **Indexes:** `(company_id, owner_type, owner_id)`, `(company_id, doc_type, status)`, `(company_id, folder_id)`, partial `(company_id, expiry_date) WHERE expiry_date IS NOT NULL AND status='ACTIVE'` (expiry scan), GIN дар `tags`, trigram дар `title`; `DocumentVersion` unique `(document_id, version_no)` + partial unique `(document_id) WHERE is_current`.
- **Presigned direct up/download** — binary app-серверро proxy намекунад (D-DOC-2) → масштаб.
- **Folder subtree** — materialized path / `ltree` барои query-и зерпапка бе рекурсия.
- **List бе N+1** — prefetch `current_version` + `folder`; version-history алоҳида (lazy).
- **Reminder scan** — Celery Beat query дар index `(status, remind_at)`; batch.
- **Preview thumbnail cache** — (future) кэши превю барои image/PDF.
- **Access-log** — ҳаҷман калон → партицияи по-вақт / archival (future, O-DOC-9); дар query гарм нест.

---

## 17. Testing

- **Tenant isolation (муҳимтарин):** Document/Version-и Company A аз context-и Company B ҳатто бо ID-и мустақим дастрас нест (GET/download/preview → `404`); signed URL танҳо ҳамон company.
- **Authz-before-signing:** бе permission → signed URL дода намешавад (нест, на бо URL).
- **Immutability:** `POST /versions` ба ҳуҷҷати signed → `409`; overwrite-и `FileObject` блок; supersede кор мекунад.
- **Versioning:** version_no monotonic; як `is_current`; download current-ро медиҳад.
- **Review state machine:** ҳама гузаришҳои §7.1 (иҷоза/манъ); reject → comment ҳатмӣ.
- **Expiry:** Beat `ACTIVE→EXPIRED` дар `expiry_date`; reminder event тавлид; renew reminder-и нав.
- **Portal gate:** Customer танҳо PORTAL + owned; ғайри → `404`.
- **Access-log:** ҳар signed-URL issuance → сатр дар `DocumentAccessLog`.
- **Checksum/size:** mismatch → рад + object нест.
- **Preview safety:** HTML/SVG inline рад (attachment); XSS-и stored блок.
- **ACL:** RESTRICTED — танҳо principal-и иҷозатдодашуда мебинад/download.
- Стратегияи умумӣ → [../11-quality/](../11-quality/).

---

## 18. Retention, Backup & Object-lock (Нигоҳдорӣ ва пуштибон)

> Backup/RPO/RTO пурра → [../10-infrastructure/backup-recovery.md](../10-infrastructure/backup-restore.md).

**Retention:**
- `retention_class` → `retention_until` (derived аз `issue_date`/`created_at` + муддати class). Муддатҳои мушаххас per `doc_type`/қонуни ТҶ → O-DOC-3.
- `LEGAL_HOLD` / `legal_hold=true` → purge/archive-и худкор манъ (BR-DOC-11).
- Purge-и худкор баъди `retention_until` — **Celery Beat**, вале дар MVP **хомӯш/конфигуратсияшаванда** (эҳтиёт; ниг. O-DOC-3). Ба lifecycle-и Company `closed` (export window) пайваст (→ [./companies.md](./companies.md)).

**Backup:**
- **Metadata (PG):** дар backup-и Postgres (PITR) — Document/Version/folder/ACL/reminder/review/access-log.
- **Binary (object storage):** bucket **versioning** + офлайн/cross-region replication (offsite). RPO/RTO → Open Q (backup-recovery).
- **Signed/immutable docs:** тавсия — **object-lock (WORM)** барои шартномаҳои имзошуда, то integrity ҳатто аз admin-и storage ҳифз шавад (O-DOC-1).
- **Consistency:** metadata (PG) ва binary (S3) ду store — restore бояд ҳамоҳанг бошад; orphan/dangling `file_id` баъди restore → reconciliation job (§13 GC).

> **Decision D-DOC-3 — retention/purge конфигуратсияшаванда, purge-и худкор дар MVP хомӯш.**
> - *Rationale:* маҳви ҳуҷҷати ҳуқуқӣ хатари ҷуброннопазир; то тасдиқи муддатҳои ҳуқуқии ТҶ (O-DOC-3) purge-и худкор хатарнок.
> - *Trade-off:* афзоиши хароҷоти storage то purge фаъол шавад.
> - *Risk:* нигоҳдории беохир. *Mitigation:* мониторинги ҳаҷм, retention-class + legal-hold омода, purge-и дастӣ бо audit.
> - *Alternative (рад):* purge-и худкори агрессивӣ — хатари маҳви ҳуҷҷати лозимӣ/ҳуқуқӣ.

---

## 19. Risks (Хатарҳо)

| Risk | Severity | Коҳиш |
|---|---|---|
| Cross-tenant data leak (signed URL/query) | **CRITICAL** | tenant-scoped manager, `file.company_id==current` пеш аз signing, тест §17 |
| Stored XSS дар inline preview (HTML/SVG) | High | attachment-only, safe-type allowlist, sandbox iframe, origin алоҳида |
| Malware upload (MVP бе scan) | High | AV scan = future (тавсия); MVP — restricted-type + attachment + `scan=SKIPPED` documented |
| Signed URL leak | Medium | authz-before-signing, TTL кӯтоҳ, access-log, WORM барои signed |
| Immutable/signed bypass (overwrite) | Medium | `is_immutable`, object-lock, supersede-only, audit |
| Orphan files (upload бе confirm) | Low | GC Celery job (TTL) |
| Storage cost growth (бе purge) | Medium | retention-class, мониторинг, purge-и конфигуратсияшаванда (D-DOC-3) |
| Metadata↔binary inconsistency баъди restore | Medium | bucket versioning, reconciliation, consistent backup |
| PII (IDENTITY) намоиши бемавқеъ | High | permission алоҳида, ACL, SSE, portal-gate |

---

## 20. Open questions & Assumptions

### Assumptions (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md))
- **A-DOC-1** — `id` = UUIDv7 (мувофиқи стратегияи умумии платформа).
- **A-DOC-2** — Ҳаҷми максималии файл = 50 MB (MVP; конфигуратсияшаванда per company).
- **A-DOC-3** — Signed URL TTL: download/preview 5 дақ, upload 15 дақ.
- **A-DOC-4** — Virus scan = **future**; MVP `scan_status=SKIPPED`, upload restricted-type.
- **A-DOC-5** — Expiry барои `PERMIT|LICENSE|POA` required; барои `IDENTITY` тавсияшуда.
- **A-DOC-6** — Preview inline танҳо `application/pdf` + `image/*` дар MVP; боқӣ = download.
- **A-DOC-7** — Review/approval як-қадама (single approver) дар MVP.

### Open questions (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md))
- **O-DOC-1** — Оё интихобшудаи object storage (MinIO/S3) **object-lock/WORM** дастгирӣ мекунад ва барои signed docs фаъол шавад?
- **O-DOC-2** — Формати расмии numbering-и ҳуҷҷат (агар лозим) — per-company/branch?
- **O-DOC-3** — Муддатҳои retention per `doc_type` ва талаботи ҳуқуқии ТҶ (кай purge)?
- **O-DOC-4** — Multi-step sequential approval дар MVP лозим аст ё як-қадама кофӣ?
- **O-DOC-5** — Дедуплиатсия аз рӯи `checksum` (як `FileObject` барои чанд Document)?
- **O-DOC-6** — Нест кардани папкаи дорои ҳуҷҷат: block, cascade-archive, ё move-required?
- **O-DOC-7** — Ҳангоми `scan_status=PENDING` (future) download блок шавад ё иҷоза (policy)?
- **O-DOC-8** — Preview аз origin/subdomain-и алоҳида (XSS isolation) — MVP ё future?
- **O-DOC-9** — Партицияи/архиви `DocumentAccessLog` (ҳаҷми калон) — кай?
- **O-DOC-10** — E-signature (ЭЦП) integration — future scope ва провайдер?

---

## 21. Acceptance criteria (Меъёрҳои қабул)

- [ ] `Document`, `DocumentVersion`, `DocumentFolder`, `DocumentAccessRule`, `DocumentReminder`, `DocumentReview`, `DocumentAccessLog` бо майдонҳои §5 ва constraint-ҳо (company_id NOT NULL, unique version, як is_current, ACL/folder same-company) migration доранд.
- [ ] Ҳар Document/Version `company_id` дорад; ягон query/URL cross-tenant document бармегардонад НЕ (тест сабз, `404`).
- [ ] Presigned upload → confirm (checksum/size санҷ) → version сохта; presigned download/preview **фақат баъди authz** signed URL медиҳад (INV-DOC-1).
- [ ] Versioning: version_no monotonic, як `is_current`, content immutable per version.
- [ ] Signed/immutable: `POST /versions` ба ҳуҷҷати signed блок; ислоҳ фақат supersede; (тавсия) object-lock.
- [ ] Review/approval state machine (§7.1) татбиқ; reject → comment ҳатмӣ; PORTAL то approve намоён нест.
- [ ] Expiry: Beat `ACTIVE→EXPIRED`; reminder event ба Notifications; renew кор мекунад.
- [ ] Access-control: `PRIVATE/RESTRICTED/BRANCH/COMPANY/PORTAL` + ACL; Customer танҳо PORTAL + owned (ғайри → `404`).
- [ ] Preview: safe-type inline, HTML/SVG attachment (XSS блок).
- [ ] `DocumentAccessLog` ҳар signed-URL issuance-ро сабт мекунад; `audit_log` амалҳои §15-ро (sign/supersede reason).
- [ ] Retention-class + legal-hold татбиқ; purge-и худкор дар MVP хомӯш/конфигуратсияшаванда (D-DOC-3).
- [ ] Permission-ҳои `documents.*` (view ≠ download ≠ view_kyc-монанди IDENTITY) татбиқ ва тестшуда.
- [ ] `scan_status=SKIPPED` дар MVP; interface барои future AV омода (BR-DOC-13).

---

### Related docs
[GLOSSARY](../GLOSSARY.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [Files domain](../04-architecture/file-storage.md) · [File security](../08-security/file-security.md) · [Threat model](../08-security/threat-model.md) · [Contracts](./contracts.md) · [Payments](./payments.md) · [Clients](./clients.md) · [Properties](./properties.md) · [Event architecture](../04-architecture/event-architecture.md) · [Multi-tenancy](../04-architecture/multi-tenancy.md) · [Backup & recovery](../10-infrastructure/backup-restore.md) · [ADR-008 file storage](../14-decisions/ADR-006-object-storage.md) · [Entity catalog](../05-data/entity-catalog.md) · [Invariants](../05-data/invariants.md) · [Status transitions](../05-data/status-transitions.md) · [Permissions matrix](../02-product/permissions-matrix.md) · [User roles](../02-product/user-roles.md) · [Business rules](../02-product/business-rules.md) · [Notification matrix](../02-product/notification-matrix.md) · [Endpoint catalog](../06-api/endpoint-catalog.md) · [API errors](../06-api/errors.md)
