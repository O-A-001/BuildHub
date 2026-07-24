# ADR-006 — File storage: S3/MinIO object storage (S3/MinIO vs DB blobs vs filesystem)

> **Status:** Accepted · **Санаи баррасӣ:** 2026-07-25 · **Phase:** 1 (Core)
> **Регистр:** [DECISIONS.md](../DECISIONS.md) · **Ҷойгузин/иваз:** нест (active)
>
> **Эзоҳ оид ба нумератсия:** дар индекси [DECISIONS.md](../DECISIONS.md) file storage ҳамчун ADR-008-file-storage сабт шудааст; ин файл ҳамон қарор аст, дар доираи вазифа бо номи `ADR-006-object-storage.md`. Ихтилофи ном → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 1. Purpose (Мақсад)

Интихоби ҷои нигоҳдории **файлҳои корбарӣ** — шартномаҳо (Contract PDF), receipt-ҳо, аксҳои Unit/каталог, замимаҳои CRM, Excel import, аватар — ва тарзи дастрасии бехатари онҳо дар архитектураи multi-tenant.

## 2. Scope (Доира)

- **Дар доира:** blob storage backend, metadata store, дастрасии бехатар (signed URL + authorization), tenant isolation-и файлҳо.
- **Берун аз доира:** тафсили амниятии файл ([`08-security/file-security.md`](../08-security/file-security.md)); backup ([`10-infrastructure/backup-restore.md`](../10-infrastructure/backup-restore.md)); backend/API → [ADR-004](ADR-004-django-drf.md).

## 3. Context / Actors

- **Multi-tenant, shared DB/schema** ([`04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md)): ҳар файл ба як `company_id` тааллуқ дорад ва isolation-и қатъӣ талаб мекунад.
- **Deployment портативӣ:** dev/self-host бо MinIO, cloud бо S3 — як API.
- **Файлҳо метавонанд калон бошанд** (PDF-и шартнома, аксҳои каталог) ва тавассути WebSocket/HTTP бисёр хонда шаванд.
- **Actors:** корманд (upload/download шартнома, receipt), харидор (Portal — receipt/шартномаи худ), система (Excel import, receipt-generation), DevOps.

## 4. Decision (Қарор)

**Object storage бо S3 API:** production → **AWS S3** (ё S3-compatible); dev/self-host → **MinIO**. Абстраксия тавассути як interface (масалан `django-storages` S3 backend) → код аз provider новобаста.

**Модели дастрасӣ:**

| Ҷанба | Қарор |
| --- | --- |
| Bucket | **private** (public-read манъ) |
| Metadata | дар **PostgreSQL** (`FileObject`: id, company_id, entity_type, entity_id, key, filename, content_type, size, checksum, uploaded_by, created_at) |
| Download | **pre-signed URL** бо TTL кӯтоҳ (масалан 5 дақиқа) |
| Authorization | **ПЕШ аз signing** санҷида мешавад (RBAC + tenant scope) |
| Upload | pre-signed PUT ё server-proxied (аз рӯи ҳаҷм) |

```jsonc
// FileObject (metadata дар PG) — намунаи мухтасар
{
  "id": "uuid",
  "company_id": "uuid",          // tenant isolation
  "entity_type": "contract",     // contract|receipt|unit_photo|attachment|import
  "entity_id": "uuid",
  "key": "co/<company_id>/contract/<uuid>.pdf",  // key ба tenant prefix-шуда
  "filename": "shartnoma-102.pdf",
  "content_type": "application/pdf",
  "size": 248193,
  "checksum": "sha256:...",
  "uploaded_by": "user_uuid",
  "created_at": "2026-07-25T10:00:00Z"
}
```

**Ҷараёни download (pseudocode):**
```
GET /api/v1/files/{id}/url
  fo = FileObject.objects.get(id)          # TenantScopedManager → company автоматӣ
  authorize(user, "files.read", scope=fo)  # RBAC + scope, ПЕШ аз signing
  return presign(fo.key, ttl=5m)           # signed URL
```

## 5. Options considered

### Option A — S3/MinIO object storage ✅ (интихобшуда)
- **+** Барои blob-ҳои калон/зиёд сохта шудааст; DB-ро аз bloat озод мекунад.
- **+** Pre-signed URL → download-и мустақим аз storage, app CPU/bandwidth сарф намекунад.
- **+** MinIO↔S3 як API → dev/self-host↔cloud портативӣ.
- **+** Versioning, lifecycle (archive/expire), server-side encryption built-in.
- **−** Инфрасохтори иловагӣ (MinIO дар dev, IAM/bucket-policy дар prod).
- **−** Consistency байни metadata (PG) ва object (S3) — orphan-file имконпазир (ниг. R2).

### Option B — Blob дар PostgreSQL (`bytea`/large object) ❌
- **+** Транзаксияи ягона (metadata + content atomic); backup якҷо; consistency осон.
- **−** DB size таркиш мекунад → backup/restore ва replication сусттар ва гаронтар.
- **−** Стриминги файли калон DB connection-ро банд мекунад; cache-и DB ифлос мешавад.
- **−** Signed-URL/CDN offload имконнопазир — ҳар download аз app мегузарад.
- **Вазъият:** танҳо барои файлҳои хеле хурд/кам; барои PDF/аксҳои ERP номувофиқ.

### Option C — Filesystem-и локалӣ (disk) ❌
- **+** Соддатарин барои dev.
- **−** Бо horizontal scaling/replica кор намекунад (файл дар як node).
- **−** Container ephemeral — файл ҳангоми redeploy гум мешавад ([`10-infrastructure/docker-architecture.md`](../10-infrastructure/docker-architecture.md)).
- **−** Backup/isolation/signed-access ҳамаро дастӣ; tenant isolation осебпазир.
- **Вазъият:** зидди deployment-и container-based/scalable.

## 6. Rationale · Trade-off · Risk · Alternative

- **Rationale:** ERP файлҳои калону сершумор дорад ва deployment container-based/scalable аст. Object storage ин profile-ро мепӯшонад, DB-ро сабук нигоҳ медорад, ва бо MinIO↔S3 портативии dev↔prod медиҳад. Metadata дар PG → query/authZ/audit дар як ҷои транзаксионӣ.
- **Trade-off:** ду system (PG + S3) ва эҳтимоли orphan ба ивази scalability ва DB-health; ин trade-off барои blob-и калон стандарти саноатӣ аст.
- **Risk:**
  - *R1 — Cross-tenant file access:* key-и як tenant-ро дигаре бигирад. **Mitigation:** authorization ПЕШ аз signing + key бо `company_id` prefix + TTL кӯтоҳ ([`08-security/file-security.md`](../08-security/file-security.md)).
  - *R2 — Orphan/inconsistency:* object ҳаст, metadata нест (ё баръакс). **Mitigation:** upload → аввал object, баъд metadata дар транзаксия; janitor-и Celery orphan-ро тоза мекунад ([`04-architecture/background-jobs.md`](../04-architecture/background-jobs.md)).
  - *R3 — Signed URL leak:* URL share шавад. **Mitigation:** TTL кӯтоҳ (≤5м), audit-и ҳар signing ([`08-security/audit-policy.md`](../08-security/audit-policy.md)).
  - *R4 — Malware upload:* **Mitigation:** content-type/size validation, checksum, (Assumption) AV-scan-и оянда.
- **Alternative-и оянда:** CDN дар пеши bucket барои аксҳои каталоги оммавӣ (`public-website`) — ниг. [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 7. Consequences

- **Мусбат:** DB сабук; download-и scalable тавассути signed URL; портативии dev/prod; versioning/lifecycle омода.
- **Манфӣ:** ду store-ро идора/monitor кардан лозим; orphan-cleanup зарур; MinIO дар dev/self-host бояд provision шавад.
- **Ҳатмӣ мешавад:** private bucket, `django-storages`(S3), MinIO дар dev, `FileObject`-и PG, signed-URL endpoint ([`04-architecture/file-storage.md`](../04-architecture/file-storage.md)).

## 8. Security notes

- **Private bucket** — public-read ҳаргиз; ҳар дастрасӣ танҳо тавассути signed URL.
- **Authorization ПЕШ аз signing** — enforcement-и ягона; UI/link ҳеҷ гоҳ мустақим access намедиҳад ([`08-security/authorization-security.md`](../08-security/authorization-security.md)).
- Key бо `company_id` prefix + `TenantScopedManager` дар metadata → cross-tenant = CRITICAL, манъ ([`04-architecture/data-isolation.md`](../04-architecture/data-isolation.md)).
- Server-side encryption at rest; TLS in transit ([`08-security/data-protection.md`](../08-security/data-protection.md)).
- Audit: signing/upload/delete дар audit_log ([`08-security/audit-policy.md`](../08-security/audit-policy.md)).

## 9. Testing / Acceptance

- **Testing:** upload/download round-trip; signed-URL expiry; cross-tenant access-deny test (ҳатмӣ); orphan-janitor test.
- **Acceptance:**
  1. Bucket private аст; download-и мустақими бе-sign fail мешавад (403).
  2. Signed URL пас аз TTL корношоям мешавад.
  3. Корбари tenant A файли tenant B-ро гирифта наметавонад (test сабз).
  4. Metadata дар PG бо `company_id` сабт мешавад; ORM cross-tenant-ро намедиҳад.
  5. Ҳамон код бо MinIO (dev) ва S3 (prod) бе тағйир кор мекунад.
  6. Signing/upload/delete дар audit_log сабт мешавад.

## 10. Open questions

- CDN барои аксҳои каталоги оммавӣ — оre/чӣ гуна? → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- AV/malware scan-и upload — Phase 1 ё баъд? (**Assumption:** validation ҳоло, AV-scan баъд).
- Signed-URL TTL-и дақиқ (3м vs 5м vs 15м) → [`08-security/file-security.md`](../08-security/file-security.md).

## Related

[ADR-004 — Django + DRF](ADR-004-django-drf.md) · [ADR-005 — Next.js](ADR-005-nextjs.md) · [`04-architecture/file-storage.md`](../04-architecture/file-storage.md) · [`08-security/file-security.md`](../08-security/file-security.md) · [`04-architecture/data-isolation.md`](../04-architecture/data-isolation.md) · [DECISIONS.md](../DECISIONS.md)
