# File Storage — S3/MinIO Object Storage

> Модули нигаҳдории файлҳо (file storage) барои BuildHub: binary дар **object storage** (S3/MinIO), metadata дар **PostgreSQL**, дастрасӣ танҳо тавассути **signed URL** бо **authorization ПЕШ аз имзо**.

Марбут ба қарор: [ADR-008 — File storage](../14-decisions/ADR-006-object-storage.md) · [DECISIONS.md](../DECISIONS.md)
Истилоҳот: [GLOSSARY.md](../GLOSSARY.md) · Assumptions: [ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open Questions: [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Мақсад)

Ин ҳуҷҷат тарзи нигоҳдорӣ, боркунӣ (upload), дастрасӣ (download) ва идоракунии тамоми файлҳои binary-и BuildHub-ро муайян мекунад: расмҳои Unit/Building, ҳуҷҷатҳои Contract (PDF), receipt-ҳо, аватар, replan (планировка), video-и объект, Excel-и import ва ғ.

Ҳадафҳо:
- Ҷудо кардани **binary** аз базаи реляционӣ (RDBMS) — база танҳо **metadata** нигоҳ медорад.
- **Multi-tenant isolation** дар сатҳи storage (per-tenant prefix) ва authz.
- Дастрасии файл фақат баъд аз санҷиши ҳуқуқ — **hech як bucket public нест**.
- Масштабпазирӣ ва арзиши паст (object storage vs BLOB дар PG).

## 2. Scope (Доира)

**Дар доира (MVP):**
- S3-compatible object storage (production: AWS S3 ё худмизбон MinIO; dev: MinIO local).
- Presigned **upload** (боркунии мустақим аз client) ва presigned **download** (signed URL бо TTL).
- Metadata-и файл дар PG (модели `FileObject`), пайвасти polymorphic ба entity.
- Image processing (thumbnail/resize) ба таври асинхронӣ тавассути Celery.
- Retention ва backup policy.

**Берун аз доира (NOT MVP → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):**
- Virus scan (антивирус) — future, вале hook-и он ҳозир тарҳрезӣ мешавад.
- Video transcoding pipeline (HLS/DASH) — future.
- CDN бо signed cookie — future.
- Client-side / server-side encryption бо KMS-и алоҳида (Assumption: SSE-и default-и bucket истифода мешавад).

## 3. Actors (Иштироккунандагон)

| Actor | Амал |
|---|---|
| Staff user (менеҷер/админ) | upload расм/ҳуҷҷат ба Unit, Contract, Client |
| Customer (portal) | download-и Contract/receipt-и худ; upload-и ҳуҷҷат (масалан нусхаи паспорт) |
| System (Celery worker) | generate thumbnail, receipt PDF, virus scan future |
| Public visitor | download-и расмҳои каталоги омма — вале ҳатто инҳо тавассути signed URL (short-lived) хизмат мешаванд, на public bucket |
| Object storage (S3/MinIO) | нигоҳдории binary, TTL enforcement дар signature |

Нақшҳо/ҳуқуқ → [../02-product/user-roles.md](../02-product/user-roles.md) · [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)

## 4. Definitions (Таърифҳо)

- **Object storage** — нигоҳдории файл ҳамчун объект бо калид (key), S3 API.
- **Bucket** — контейнери сатҳи боло барои объектҳо.
- **Key / prefix** — роҳи (path) объект дар дохили bucket; `prefix` = қисми ибтидоӣ барои гурӯҳбандӣ ва isolation.
- **Presigned URL** — URL-и муваққатӣ бо имзои криптографӣ, ки амали мушаххас (GET ё PUT) ва TTL дорад; калиди махфии сервер (secret) ошкор намешавад.
- **Signed upload** — client мустақиман ба storage бор мекунад бо PUT-и presigned; binary аз backend намегузарад.
- **FileObject** — сатри metadata дар PG (→ [../05-data/entity-catalog.md](../05-data/entity-catalog.md)).
- **TTL** — муддати эътибори signed URL (масалан 300 сония).

Company=Tenant=ширкат (→ [GLOSSARY.md](../GLOSSARY.md)).

## 5. Business rules (Қоидаҳои корӣ)

1. **BR-FS-01** — Ҳар `FileObject` ҳатман `company_id` дорад; storage key бо per-tenant prefix оғоз мешавад. Cross-tenant дастрасӣ = **CRITICAL**, манъи қатъӣ (→ [../08-security/threat-model.md](../08-security/threat-model.md)).
2. **BR-FS-02** — Hech як bucket public нест. Ҳама download танҳо тавассути signed URL.
3. **BR-FS-03** — **Authorization ПЕШ аз signing**: backend аввал ҳуқуқи actor-ро ба entity-и марбута месанҷад, баъд URL имзо мекунад. Имзо бе authz = баг.
4. **BR-FS-04** — TTL-и signed URL кӯтоҳ: download default **300s (5 дақ)**, upload **900s (15 дақ)**. (Assumption; танзимшаванда.)
5. **BR-FS-05** — Upload аввал ба `status=pending` сабт мешавад; фақат баъди **commit/verify** (санҷиши мавҷудияти объект + size + content-type) `status=ready` мегардад. Object-ҳои `pending`-и кӯҳна (>24h) тавассути Celery Beat тоза мешаванд (garbage collection).
6. **BR-FS-06** — Ҳаҷм ва MIME маҳдуд: тасвир ≤ 15 MB, ҳуҷҷат PDF ≤ 25 MB, video ≤ 500 MB (Assumption). Санҷиш ҳам дар presign (content-length-range) ҳам дар commit.
7. **BR-FS-07** — Файлҳои ба ledger/Contract/Receipt пайваст (масалан receipt PDF) **immutable** — иваз намешаванд; тасҳеҳ = версияи нав + reversal-и логикӣ (мувофиқи сиёсати Money/ledger).
8. **BR-FS-08** — Delete = **soft delete** (`deleted_at`), binary фавран нест намешавад; нест кардани воқеӣ баъди retention (lifecycle rule).
9. **BR-FS-09** — Virus scan (future): то `scan_status != clean`, файл барои дигар корбарон **quarantined**, download манъ (ба ғайр аз uploader/admin) → Open Question.

## 6. Data model (Модели маълумот)

Metadata дар PG. Entity канон → [../05-data/entity-catalog.md](../05-data/entity-catalog.md). Инвариантҳо → [../05-data/invariants.md](../05-data/invariants.md).

### `FileObject`

| Field | Type | Тавсиф |
|---|---|---|
| `id` | UUID (PK) | |
| `company_id` | FK → Company | tenant; TenantScopedManager |
| `bucket` | varchar | номи bucket (масалан `buildhub-prod`) |
| `key` | varchar (unique) | пурраи storage key (бо prefix) |
| `original_name` | varchar | номи аслии файл аз client |
| `content_type` | varchar | MIME (`image/jpeg`, `application/pdf`, ...) |
| `size_bytes` | bigint | ҳаҷм; аз commit тасдиқ мешавад |
| `checksum_sha256` | varchar(64) | барои dedup/integrity (nullable дар MVP) |
| `category` | enum | `unit_photo`, `unit_video`, `building_photo`, `floor_plan`, `contract_doc`, `receipt`, `client_doc`, `avatar`, `import_excel`, `other` |
| `status` | enum | `pending`, `ready`, `quarantined`, `failed`, `deleted` |
| `scan_status` | enum | `not_scanned`, `pending`, `clean`, `infected` (future) |
| `owner_type` | varchar | polymorphic entity type (`unit`,`contract`,`client`,`receipt`,...) |
| `owner_id` | UUID | id-и entity |
| `visibility` | enum | `internal`, `customer`, `public_catalog` (authz гейт, на public bucket) |
| `uploaded_by` | FK → User | nullable барои system-generated |
| `variants` | jsonb | thumbnail/resize keys (масалан `{"thumb":"...","md":"..."}`) |
| `metadata` | jsonb | width/height/duration ва ғ. |
| `created_at` / `updated_at` | ts | |
| `deleted_at` | ts (nullable) | soft delete |
| `row_version` | int | optimistic locking |

Indexes: `(company_id, owner_type, owner_id)`, `(company_id, category, status)`, `key` unique.

### Bucket layout (per-tenant prefix)

Ягона bucket барои муҳит (environment), isolation тавассути prefix ва authz (мувофиқ ба SHARED DB + SHARED SCHEMA-и умумӣ):

```
s3://buildhub-{env}/
  companies/{company_id}/
    units/{unit_id}/photos/{file_id}.{ext}
    units/{unit_id}/videos/{file_id}.{ext}
    buildings/{building_id}/photos/{file_id}.{ext}
    floors/{floor_id}/plans/{file_id}.{ext}
    contracts/{contract_id}/{file_id}.pdf
    receipts/{receipt_id}/{file_id}.pdf
    clients/{client_id}/docs/{file_id}.{ext}
    imports/{import_id}/{file_id}.xlsx
    avatars/{user_id}/{file_id}.{ext}
    _variants/{file_id}/thumb.jpg
  _tmp/{company_id}/{uuid}          # pending uploads пеш аз commit
```

**Сабаби ягона bucket + prefix (на bucket-per-tenant):**
- *Rationale:* MinIO/S3 маҳдудияти амалӣ ба шумораи bucket дорад; per-tenant bucket барои ҳазорон ширкат идоранашаванда мешавад. Prefix + IAM/policy + authz-и app kifоя аст.
- *Trade-off:* isolation дар сатҳи storage сустар — такя ба authz-и app.
- *Risk:* баги authz → cross-tenant leak. *Mitigation:* authz-и марказӣ, тестҳои isolation, key ҳамеша аз `company_id`-и session сохта мешавад, на аз input.
- *Alternative:* bucket-per-tenant (rejected — scale), ё DB BLOB (rejected — arзиш/масштаб).

## 7. Workflow (Ҷараён)

### 7.1 Presigned upload (боркунии мустақим)

```
Client                    Backend (DRF)                 Object Storage (S3/MinIO)
  |  POST /files/presign      |                                |
  |  {category,owner,ct,size} |                                |
  |-------------------------->| 1. authz (метавонад ба owner нависад?)
  |                           | 2. validate content_type,size маҳдудият
  |                           | 3. сохтани key бо company_id-и session
  |                           | 4. FileObject status=pending
  |                           | 5. presign PUT (TTL, content-length-range, ct)
  |<--------------------------| {file_id, url, fields}         |
  |  PUT url (binary)  --------------------------------------->| 6. объект сабт
  |<---------------------------------------------------------- | 200
  |  POST /files/{id}/commit  |                                |
  |-------------------------->| 7. HEAD объект (size,ct санҷиш) |
  |                           | 8. status=ready; enqueue thumbnail/scan
  |<--------------------------| {file, download_url}           |
```

### 7.2 Signed download

```
Client → GET /files/{id}/url
Backend: 1. FileObject-ро бо company_id-и session меёбад (tenant scope)
         2. authz: actor ба owner_entity дастрасӣ дорад? visibility?
         3. агар scan_status=infected → 403 (future)
         4. presign GET, TTL=300s
Response: {url, expires_at}
Client → GET presigned url → binary мустақим аз storage
```

Endpoint-ҳо → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md).

## 8. Permissions (Ҳуқуқ)

Format: `domain.action` (→ [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)). RBAC + scope.

| Permission | Тавсиф |
|---|---|
| `files.upload` | presign+commit-и upload |
| `files.read` | гирифтани download URL |
| `files.delete` | soft delete |
| `files.manage` | admin — restore, hard-delete trigger |

**Authz ПЕШ аз signing** — гейти асосӣ ин **ҳуқуқ ба owner entity** аст, на ба худи файл. Мисол: барои `contract_doc` актор бояд `contracts.read`-и он Contract-ро дошта бошад (scope company/branch/project/own). `visibility=customer` танҳо ба Customer-и соҳиби portal ва staff. `public_catalog` — ба ҳама, вале ҳам аз signed URL.

## 9. API

Пурра → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md). REST `/api/v1/`, error envelope → [../06-api/errors.md](../06-api/errors.md).

| Method | Path | Мақсад | Idempotency |
|---|---|---|---|
| `POST` | `/api/v1/files/presign` | presigned upload гирифтан | — |
| `POST` | `/api/v1/files/{id}/commit` | тасдиқи upload | Idempotency-Key |
| `GET` | `/api/v1/files/{id}/url` | signed download URL | — |
| `GET` | `/api/v1/files/{id}` | metadata | — |
| `DELETE` | `/api/v1/files/{id}` | soft delete | — |
| `GET` | `/api/v1/units/{id}/photos` | рӯйхати расм | — |

Намунаи presign response:
```json
{
  "file_id": "b3c1...",
  "upload": {
    "url": "https://s3.../buildhub-prod",
    "method": "PUT",
    "headers": {"Content-Type": "image/jpeg"},
    "max_size_bytes": 15728640,
    "expires_at": "2026-07-25T10:15:00Z"
  }
}
```

## 10. Events (Ҳодисаҳо)

Domain events → [./event-architecture.md](./event-architecture.md) · WS → [../06-api/websocket-events.md](../06-api/websocket-events.md).

| Event | Кай | Consumer |
|---|---|---|
| `file.uploaded` | commit муваффақ | thumbnail worker, audit |
| `file.ready` | variants сохта шуд | UI refresh (WS) |
| `file.scan_completed` | virus scan (future) | quarantine/notify |
| `file.deleted` | soft delete | audit, cleanup |

## 11. Validation (Санҷиш)

- `content_type` дар whitelist-и `category` (масалан `unit_photo` → танҳо `image/jpeg|png|webp`).
- `size_bytes` ≤ маҳдудияти category (BR-FS-06); дар presign бо `content-length-range`, дар commit бо HEAD.
- `key` ҳамеша server-side аз `company_id`-и session сохта мешавад — **hargiz** аз client input.
- `owner_type`/`owner_id` мавҷуд ва дар ҳамон tenant.
- Extension ↔ MIME мувофиқат (magic bytes санҷиши сабук дар commit).

## 12. Edge cases (Ҳолатҳои канорӣ)

- Client PUT кард, вале commit нафиристод → object `pending`, GC баъди 24h.
- Commit омад, вале object дар storage нест → `422`, status=`failed`.
- Дубора commit (retry) → Idempotency-Key, ҳамон натиҷа.
- Size-и воқеӣ аз presign фарқ дорад → commit rad мешавад.
- Файли якхела (checksum) дубора бор шуд → dedup ихтиёрӣ (Open Question), MVP: сатри нав.
- Signed URL пеш аз download expire шуд → client дубора `/url` мегирад.

## 13. Failure scenarios (Сенарияҳои нокомӣ)

| Нокомӣ | Рафтор |
|---|---|
| Storage down (presign/commit) | `503`, retry-and-backoff дар client; upload navbat намешавад дар MVP |
| Celery worker (thumbnail) down | `file.ready` таъхир; UI расми аслиро нишон медиҳад (fallback) |
| Signed URL secret rotation | URL-ҳои кӯҳна expire; regenerate |
| Cross-tenant key дархост | 404 (на 403 — existence-ро ошкор накунад) |
| Partial multipart upload | storage abort баъди TTL |

## 14. Security (Амният)

Модели таҳдид → [../08-security/threat-model.md](../08-security/threat-model.md).

- **Private bucket** ҳамеша; block-public-access фаъол.
- **Authz пеш аз signing** — гейти марказӣ; тестҳои isolation ҳатмӣ.
- **Signed URL кӯтоҳмуддат** (TTL 5–15 дақ) — коҳиши хатари leak/share.
- Key аз `company_id`-и session — предотврати IDOR/path traversal.
- Encryption at rest: SSE-и bucket (Assumption — SSE-S3/SSE-KMS дар prod).
- TLS дар transit ҳатмӣ (`https` presigned).
- Content-Type response header маҷбурӣ (пешгирии XSS тавассути HTML upload) + `Content-Disposition: attachment` барои ҳуҷҷат.
- Rate limit ба `/files/presign` (пешгирии abuse).
- **Virus scan (future):** ClamAV/lambda, файли нав `quarantined` то `clean` → Open Question.

*Signed URL leak risk:* trade-off барои UX (download мустақим); mitigation TTL кӯтоҳ + authz + audit-и ҳар issue.

## 15. Audit (Аудит)

Append-only `audit_log` (→ [DECISIONS.md](../DECISIONS.md)). Сабт мешавад: upload (commit), download URL issue, delete, restore, scan result. Fields: `actor, company, action(files.*), entity_type=file, entity_id, request_id, ip, user_agent, ts`. Download-и оммавии каталог метавонад aggregate log шавад (Open Question — ҳаҷм).

## 16. Performance (Коршоямӣ)

- Presigned мустақим → binary аз backend намегузарад (CPU/bandwidth сарфа).
- Thumbnail/resize асинхронӣ (Celery) — response-и upload зуд.
- `variants` дар jsonb — бе join барои render.
- Index-ҳои `(company_id, owner_type, owner_id)` барои рӯйхати расм.
- CDN пеш аз storage — future (signed URL + CDN).

## 17. Testing (Тестӣ)

- **Isolation:** актор-и tenant A ба file-и tenant B → 404 (unit + integration).
- Authz пеш аз signing: бе ҳуқуқ → URL дода намешавад.
- Presign→PUT→commit happy path (MinIO дар CI).
- Commit бе object → failed.
- Size/MIME rad кардан.
- Idempotent commit.
- Expired URL рафтор.

## 18. Risks (Хатарҳо)

| Хатар | Таъсир | Mitigation |
|---|---|---|
| Authz bug → cross-tenant leak | CRITICAL | authz марказӣ, isolation тестҳо |
| Signed URL share/leak | Medium | TTL кӯтоҳ, audit |
| Orphan objects (pending) | Storage хароҷот | GC Celery Beat |
| Malware upload | High (future) | virus scan, quarantine |
| MinIO single-node data loss | High | backup + replication (prod multi-node/S3) |

## 19. Open questions (Саволҳои кушода)

→ [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- Virus scan engine ва блокировкаи synchronous vs async?
- Checksum dedup дар MVP ё future?
- Retention-и дақиқ барои ҳар category (ҳуҷҷати ҳуқуқӣ vs расм)?
- Video: transcoding/HLS лозим аст ё танҳо нигоҳдорӣ?
- CDN + signed cookie кай ҷорӣ мешавад?

## 20. Acceptance (Меъёрҳои қабул)

- [ ] Hech як bucket public нест; block-public-access фаъол.
- [ ] Ҳар download танҳо тавассути signed URL бо TTL.
- [ ] Authz пеш аз signing тасдиқшуда бо тест.
- [ ] Cross-tenant дархост → 404, тести isolation сабз.
- [ ] Presigned upload + commit + GC-и pending кор мекунад.
- [ ] Metadata дар PG, key бо per-tenant prefix.
- [ ] Audit-и upload/download/delete сабт мешавад.
- [ ] Size/MIME маҳдудият дар presign ва commit.

---

## Retention & Backup (иловагӣ)

| Category | Retention | Backup |
|---|---|---|
| `contract_doc`, `receipt` | ≥ 7 сол (ҳуҷҷати ҳуқуқӣ/молиявӣ, Assumption) | версиякунонӣ + off-site |
| `unit_photo`, `building_photo` | то ҳаёти Unit + 1 сол | стандартӣ |
| `import_excel` | 90 рӯз | стандартӣ |
| `_tmp` (pending) | 24 соат → GC | нест |

- **Soft delete** `deleted_at`; hard delete тавассути lifecycle rule баъди retention.
- **Backup:** S3 versioning + cross-region (prod); MinIO — bucket replication + snapshot-и volume.
- Point-in-time барои metadata аз PG backup (→ [../10-infrastructure/](../10-infrastructure/)).

## Image / Video (иловагӣ)

- **Image:** ҳангоми `file.uploaded`, Celery расмҳои variant месозад — `thumb` (150px), `md` (800px), `lg` (1600px); WebP + JPEG fallback; EXIF-и GPS тоза карда мешавад (privacy). Keys дар `variants` jsonb.
- **Video:** MVP танҳо нигоҳдорӣ + poster frame (thumbnail); transcoding/HLS = future (Open Question). Маҳдудияти 500MB, `content-length-range` дар presign.
