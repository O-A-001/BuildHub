# File Security — амнияти файлҳо (secure upload, signed URL, private bucket, tenant isolation)

> Ин ҳуҷҷат **манбаи ягонаи ҳақиқат (single source of truth)** барои амнияти файлҳо дар BuildHub аст:
> чӣ гуна файл бехатар бор карда мешавад (secure upload), чӣ гуна дастрасии хондан авторизатсия
> мешавад (authorization ПЕШ аз signing), чӣ гуна tenant isolation дар storage нигоҳ дошта мешавад ва
> чӣ гуна path traversal / IDOR / SSRF пешгирӣ мешавад.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English (ҳамон тавре дар код). Русӣ дар қавс
> ҷое ки фоиданок аст: (файл), (загрузка), (подпись/подписанная ссылка), (обход пути), (антивирус).

**Scope layer:** cross-cutting security policy болои storage primitive. Storage primitive (`FileObject`)
ва семантикаи ҳуҷҷат → домейнҳо; ин ҷо танҳо **security control**.

Ҳуҷҷатҳои алоқаманд:
- Storage/architecture қарор → [../04-architecture/file-storage.md](../04-architecture/file-storage.md) · Data isolation → [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md) · Multi-tenancy → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)
- Document domain (семантика, versioning, ACL) → [../03-domains/documents.md](../03-domains/documents.md)
- Threat model → [./threat-model.md](./threat-model.md) · Data protection → [./data-protection.md](./data-protection.md) · Incident response → [./incident-response.md](./incident-response.md) · Checklist → [./security-checklist.md](./security-checklist.md)
- AuthN → [../06-api/authentication.md](../06-api/authentication.md) · AuthZ → [../06-api/authorization.md](../06-api/authorization.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · Idempotency → [../06-api/idempotency.md](../06-api/idempotency.md)
- Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) (`document.*`) · Roles → [../02-product/user-roles.md](../02-product/user-roles.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md)
- Invariants → [../05-data/invariants.md](../05-data/invariants.md) · Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) (A-008 андозаи файл) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) (Q-017 virus scan) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose (Мақсад)

Файлҳо (скани паспорт, шартномаи PDF, квитанция, чертёж, сурати Unit, импорти Excel) **маълумоти
ҳассос ва PII** доранд ва байни tenant-ҳо тақсим намешаванд. Ҳадафи ин control:

1. **Confidentiality** — файли як Company ҳеҷ гоҳ ба Company-и дигар ё ба корбари беиҷозат дастрас нашавад.
2. **Integrity** — файли имзошуда (Contract PDF) тағйирнопазир бошад; upload зараровар (malware, polyglot) ворид нашавад.
3. **Availability** — DoS тавассути upload-и калон/сершумор маҳдуд шавад.
4. **Non-repudiation** — ҳар upload/download муҳим дар audit сабт шавад.

Ин ҳуҷҷат **ҷавобгар нест** барои: генератсияи PDF, versioning-и ҳуҷҷат, retention policy-и бизнесӣ
(→ [../03-domains/documents.md](../03-domains/documents.md)); он танҳо қабати амниятиро муайян мекунад.

## 2. Scope (Доира)

**In scope (MVP):** private bucket, presigned upload/download, authorization-before-signing, tenant
key-prefix, MIME/extension/size validation, magic-byte sniffing, path-traversal пешгирӣ, filename
sanitization, download audit, антивирус ба сифати **hook (future-ready)**.

**Out of scope (MVP, ҷудо карда):** реал-тайм virus scanning дар upload path (→ Open Question Q-017),
DRM/watermarking, client-side end-to-end encryption, CDN public caching-и файлҳои private.

## 3. Actors (Иштироккунандагон)

| Actor | Нақш дар file security |
|---|---|
| Staff user (JWT) | Upload/download бо permission `document.*`, scope company/branch/project/own |
| Customer (portal, phone+OTP) | Танҳо файлҳои ба Client/Contract-и худаш вобаста — read-only, signed URL кӯтоҳмуддат |
| Object storage (S3/MinIO) | Нигоҳдории binary дар **private bucket**; presigned URL-ро иҷро мекунад |
| API/Backend (Django) | Authorization, signing, validation, audit — **ягона** ҷои сегмент кардани дастрасӣ |
| AV scanner (future) | Async worker (Celery) ки объектро скан мекунад ва `scan_status` мегузорад |

## 4. Definitions (Истилоҳот)

- **Private bucket** — bucket-и бе дастрасии public; ҳама объектҳо танҳо бо credential ё presigned URL хонда мешаванд.
- **Presigned URL** — URL-и муваққатии имзошуда бо TTL, ки бе credential-и IAM дастрасии як объектро медиҳад.
- **Tenant prefix / key namespace** — сохтори калиди объект бо `company_id` дар аввал, барои isolation ва blast-radius маҳдуд.
- **Magic bytes / content sniffing** — тафтиши байтҳои аввали файл барои муайян кардани навъи воқеӣ, на танҳо extension.
- **Polyglot file** — файле ки ҳамзамон ду формати эътибор дорад (масалан GIF+HTML) — вектори XSS/bypass.
- **Path traversal (обход пути)** — сӯистифода аз `../` ё absolute path барои дастрасӣ берун аз namespace.

## 5. Object key model — tenant prefix (сохтори калид)

Ҳар объект дар storage бо **калиди сохторёфта** нигоҳ дошта мешавад, ки `company_id`-ро дар решаи namespace дорад:

```
{env}/{company_id}/{domain}/{entity_type}/{yyyy}/{mm}/{uuid}{ext}
```

Мисол:

```
prod/8f2c.../contracts/contract/2026/07/6b1e9a2f-....pdf
prod/8f2c.../imports/excel/2026/07/a91c....xlsx
```

**Қоидаҳо (қатъӣ):**
- `company_id` (UUID) — ҳамеша дар аввал; blast-radius-и як компромиссшуда бо префикс маҳдуд мешавад.
- Ном (basename)-и объект **ҳамеша server-generated `uuid`** аст — номи аслии корбар ҳеҷ гоҳ ба калид ворид намешавад (пешгирии path traversal, collision, ва info-leak тавассути filename).
- Номи аслӣ (`original_filename`) танҳо дар метамаълумоти PostgreSQL нигоҳ дошта мешавад ва ҳангоми download дар `Content-Disposition` баргардонида мешавад (sanitized).
- Key-и калкулятсияшуда **ҳеҷ гоҳ** аз input-и корбар қабул намешавад — он аз `FileObject.id` дар DB ҳосил мешавад.

**Rationale:** UUID-basename + company-prefix ду ҳадафро як ҷо ҳал мекунад — collision-free ва tenant-scoped.
**Trade-off:** калид human-unfriendly; debugging душвортар — бо метамаълумоти DB ҷуброн мешавад.
**Risk:** агар `company_id` дар key нодуруст ҳисоб шавад (баг), файл дар namespace-и хато меафтад → invariant test (§17).
**Alternative (рад):** hashed path бе company_id — isolation-и заифтар, blast-radius калон.

## 6. Secure upload — flow ва validation

BuildHub **presigned direct-to-storage upload**-ро истифода мебарад (клиент бевосита ба S3/MinIO бор мекунад),
на proxy тавассути Django (сарфаи пуликкунӣ ва memory).

**Flow:**

```
1. Client → POST /api/v1/files/upload-intent   { filename, size, content_type, owner_ref }
2. Backend: authorize (document.create + scope) → validate (size,mime,ext) →
   create FileObject(status=pending) → generate presigned PUT (TTL 5 min, single key)
3. Client → PUT (binary) → storage
4. Client → POST /api/v1/files/{id}/complete    { etag }
5. Backend: HEAD object → verify size/content-type → magic-byte sniff →
   status=ready (or scanning) → audit(file.upload)
```

**Validation gates (ҳама server-side, client-side танҳо UX):**

| Gate | Қоида | Хатогӣ (→ [errors.md](../06-api/errors.md)) |
|---|---|---|
| **Size** | `size ≤ limit` (default 25 MB файл, 50 MB Excel import — ниг. A-008) | `file_too_large` (413) |
| **Declared MIME** | Дар allowlist бошад | `unsupported_media_type` (415) |
| **Extension** | Дар allowlist ва бо MIME мувофиқ | `invalid_file_type` (422) |
| **Magic bytes** | Байтҳои воқеӣ бо declared MIME мувофиқ (server sniff баъд аз upload) | `file_content_mismatch` (422) → объект нест карда мешавад |
| **Filename** | Sanitize: reject `../`, `\`, NUL, control chars, > 255 char; store as metadata only | `invalid_filename` (422) |
| **Ownership** | `owner_ref` ба entity-и ҳамон company тааллуқ дорад | `forbidden` (403) |

**MIME/extension allowlist (MVP):**

| Категория | MIME | Ext |
|---|---|---|
| Document | `application/pdf` | `.pdf` |
| Image | `image/jpeg`, `image/png`, `image/webp` | `.jpg .jpeg .png .webp` |
| Spreadsheet | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `text/csv` | `.xlsx .csv` |
| Office (optional) | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | `.docx` |

**Denylist (ҳамеша rad, ҳатто агар дар allowlist набошанд):** `.exe .bat .sh .js .html .svg .php .msi` ва
ҳама executable/script. **SVG rad карда мешавад** дар MVP — вектори XSS (embedded script); агар лозим шавад,
танҳо баъд аз sanitization (Open Question).

**Rationale:** presigned direct upload → Django-ро аз intake-и binary озод мекунад (scalability, DoS-resistance).
**Trade-off:** validation дар ду қадам (intent + complete) — метавонад orphan object монад (pending файле ки complete нашуд).
**Risk:** дар байни PUT ва complete файли зараровар лаҳзае дар storage мемонад — бо private bucket + TTL + `status=pending` (нодастрас барои download) маҳдуд.
**Mitigation:** Celery Beat job orphan-ҳои `pending` кӯҳнаро (> 1 соат) пок мекунад.
**Alternative (рад барои MVP):** proxy upload тавассути Django бо streaming scan — сарбории CPU/memory баланд, scalability паст.

## 7. Signed URL authorization — authorization ПЕШ аз signing

**Қоидаи бунёдӣ (invariant):** Backend **ҳаргиз** presigned URL намесозад, то authorization пурра тафтиш нашавад.
Signing = act-и авторизатсия; presigned URL bearer-token аст — ҳар кас ки онро дорад, дастрасӣ мегирад.

```
GET /api/v1/files/{id}/download-url
  1. Load FileObject by id (TenantScopedManager → company_id аз JWT)
  2. IF file.company_id != request.company_id → 404 (НЕ 403 — enumeration-ро пинҳон кун)
  3. Check permission: document.view + object-level ACL + scope (branch/project/own)
  4. Check file.status == ready (агар scanning/quarantined → 409)
  5. Generate presigned GET: TTL кӯтоҳ (default 120s), response-content-disposition set
  6. Audit(file.download_url_issued)  → return { url, expires_at }
```

**Қоидаҳои signed URL:**
- **TTL кӯтоҳ:** download 120 с (2 дақ), inline preview 300 с. Кӯтоҳтар = risk-и leak камтар.
- **Single object, single method** — ҳар URL танҳо як key ва танҳо `GET`.
- **404 на 403** барои файли company-и дигар — enumeration/existence leak-ро пешгирӣ мекунад.
- **Response-content-disposition** дар signature баста мешавад (attachment + sanitized filename) — MIME confusion/inline-XSS-ро камтар мекунад.
- **Content-Security-Policy** барои файлҳои inline-preview: `Content-Security-Policy: default-src 'none'; sandbox`.
- **Customer portal:** ҳамон flow, вале ACL сахттар — танҳо файлҳои ба Client/Contract-и он Customer вобаста; TTL боз ҳам кӯтоҳтар.

**Rationale:** authorization-before-signing IDOR-ро аз реша қатъ мекунад — bucket private аст ва URL танҳо баъд аз check дода мешавад.
**Trade-off:** ҳар download як round-trip ба backend талаб мекунад (URL-и кэшшуда истифода намешавад) — латентсияи ками бештар.
**Risk:** агар TTL дароз бошад ё URL дар лог/referer дарз кунад, дар тирезаи TTL сӯистифода имконпазир — бо TTL кӯтоҳ + log masking (→ [data-protection.md](./data-protection.md)) маҳдуд.
**Alternative (рад):** cookie-signed CloudFront/public-read + obscure path — «security by obscurity», rad.

## 8. Download authorization matrix

| Талабгар | Шарти дастрасӣ |
|---|---|
| Staff (same company) | `document.view` + object ACL + scope (company/branch/project/own) |
| Staff (other company) | Ҳаргиз — 404 |
| Customer (portal) | Файл ба Client/Contract-и худи ин Customer вобаста бошад ва `portal_visible=true` |
| Anonymous / public catalog | Танҳо файлҳои ба ошкоро таъиншуда (сурати Unit дар public catalog) — bucket-и алоҳидаи public-safe ё signed URL бе PII |
| Platform super-admin | Танҳо бо `platform.*` + audit; дастрасии cross-tenant **қатъиян** сабт мешавад |

Manzur → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) (`document.*`).

## 9. Path traversal ва injection пешгирӣ

- **Object key ҳеҷ гоҳ аз input сохта намешавад** — танҳо аз `FileObject.id` (DB). Ин path traversal-и storage-ро аз реша қатъ мекунад.
- **Filename sanitization:** `../`, `..\`, absolute path, NUL, `/`, `\`, control chars rad/тоза карда мешаванд; unicode normalize (NFC); дарозӣ ≤ 255.
- **`Content-Disposition`:** filename RFC 5987 encode (`filename*=UTF-8''...`) — header injection пешгирӣ.
- **Zip/Excel:** ҳангоми импорти Excel/CSV, номи sheet/файли дарунӣ санҷида мешавад (zip-slip пешгирӣ); архиви nested rad.
- **SSRF:** presigned URL танҳо ба endpoint-и storage-и худамон; ягон feature-и «fetch by URL» дар upload нест (агар илова шавад — allowlist + private-IP block).

## 10. Private bucket policy

- Ҳама bucket **private by default**; public access **block** дар сатҳи account (S3 Block Public Access / MinIO policy).
- Дастрасӣ танҳо тавассути **presigned URL** ки backend месозад — ягон object ACL public-read нест.
- Bucket-и алоҳида барои environment (dev/stage/prod) ва барои категорияи хатар (private-docs vs public-catalog-images).
- Encryption at rest фаъол (SSE) — ниг. [data-protection.md](./data-protection.md) §encryption.
- Storage credential-ҳо дар secrets manager, на дар код/repo — ниг. [data-protection.md](./data-protection.md) §secrets.
- **Bucket-level логи дастрасӣ** (S3 access log / MinIO audit) фаъол — барои forensics ҳангоми incident.

## 11. Virus / malware scan (future-ready)

MVP: **structural validation** (magic bytes, denylist, size) ✔; **реал AV scan** — Open Question (Q-017), баъд аз MVP.

Тарҳи future (hook аллакай гузошта мешавад):
- `FileObject.scan_status ∈ {skipped, pending, clean, infected, error}` — сутун аллакай дар MVP schema.
- Дар MVP ҳама файл `scan_status=skipped`, вале download-и файли **infected/pending** дар код блок мешавад (`409 file_not_scannable`) — вақте scan фаъол шавад, коди download тағйир намехоҳад.
- Future: Celery worker + ClamAV (ё storage-native scan) файлро баъд аз `complete` скан мекунад; то `clean` шудан download блок.
- Quarantine: файли `infected` ба namespace/bucket-и quarantine кӯчонида мешавад, audit + notification ба security.

**Rationale:** hook-ро ҳозир гузоштан → фаъолсозии баъдӣ бе migration-и калон.
**Trade-off:** дар MVP файли зараровар нигоҳ дошта мешавад (вале иҷро намешавад — private, download-only, no server-side render).
**Risk:** stored malware метавонад ба дастгоҳи корбар download шавад — бо denylist + content-disposition attachment + огоҳии корбар маҳдуд; пурра ҳал бо AV.
**Alternative (рад барои MVP):** sync inline scan ҳозир — гарони инфрасохт барои Phase-1, ба таъхир андохта шуд (Q-017).

## 12. Events

- `file.uploaded` (id, company_id, owner_ref, size, mime) → баъд AV hook / thumbnail.
- `file.download_url_issued` → audit.
- `file.scan_completed` (status) → notification агар infected.
- `file.deleted` (soft) → метамаълумот нигоҳ, binary retention policy.

Ниг. [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md).

## 13. Failure scenarios

| Сенария | Рафтор |
|---|---|
| Presigned PUT баъд аз TTL | Storage rad → client `download-url`/`intent`-ро аз нав мегирад |
| `complete` ҳеҷ гоҳ нарасид | Orphan `pending`; Beat job баъд аз 1 соат пок мекунад |
| Magic-byte mismatch | Объект нест карда мешавад, `FileObject` → `rejected`, audit |
| Storage down | Upload/download `503 storage_unavailable`; метамаълумот дар PG боқӣ, retry |
| Signed URL дар лог дарз | TTL кӯтоҳ → тиреза хурд; log masking URL-ро пинҳон мекунад |

## 14. Security (хулосаи control)

Threat → control mapping (пурра → [./threat-model.md](./threat-model.md)):

| Таҳдид | Control |
|---|---|
| Cross-tenant file access (IDOR) | authorization-before-signing + tenant prefix + 404-not-403 |
| Path traversal / zip-slip | UUID key, filename sanitize, zip entry check |
| Malware upload | denylist + magic bytes + AV hook (future) |
| XSS via SVG/HTML/polyglot | SVG/HTML denylist, content-disposition attachment, CSP sandbox |
| DoS via large/many uploads | size limit, rate-limit, presigned direct (Django bypass) |
| Public bucket misconfig | Block Public Access enforced + IaC test |
| URL leak (referer/log) | short TTL, log masking, single-object scope |

## 15. Audit

Ба [../03-domains/audit.md](../03-domains/audit.md) сабт мешавад: `file.upload`, `file.download_url_issued`
(барои файлҳои ҳассос: скани паспорт, шартнома), `file.delete`, cross-tenant дастрасии platform.
Download-и оммавии сурати catalog audit намешавад (шумораи зиёд, арзиши паст).

## 16. Performance

- Presigned direct upload/download → Django аз intake/egress-и binary озод.
- Thumbnail/preview async (Celery) сохта, кэш карда мешавад.
- `download-url` endpoint сабук (танҳо DB read + HMAC sign) — target p95 < 50 ms.

## 17. Testing

- **Invariant test:** ҳеҷ калиди объект бе `company_id`-и дуруст сохта намешавад.
- Cross-tenant download → ҳамеша 404.
- Magic-byte spoof (`.pdf` бо байтҳои PE) → rad.
- Path traversal filename (`../../etc/passwd`) → sanitize/rad.
- Signed URL баъд аз TTL → storage rad.
- SVG/HTML upload → rad.
- ACL: Customer файли Client-и дигарро дида наметавонад.

## 18. Risks

- **Stored malware то фаъолсозии AV** (Q-017) — mitigated, вале боқимонда.
- **Orphan pending objects** ҷамъ шуданашон мумкин — Beat cleanup лозим.
- **TTL tuning** — хеле кӯтоҳ UX-ро вайрон, хеле дароз risk; default 120s бо мониторинг.

## 19. Open questions

- Q-017 — Virus scan кай ва бо кадом восита (ClamAV vs storage-native)? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- Оё SVG бо sanitization дастгирӣ шавад ё пурра rad монад?
- Public catalog images — bucket-и public-safe алоҳида ё signed URL бе PII?

## 20. Acceptance criteria

- [ ] Ҳама bucket private; Block Public Access enforced ва тест шуда.
- [ ] Ягон presigned URL бе authorization + scope check сохта намешавад.
- [ ] Object key ҳамеша `company_id`-prefix + UUID basename; ягон input-derived path.
- [ ] MIME allowlist + magic-byte + size + filename sanitize фаъол.
- [ ] Cross-tenant download → 404 (тест).
- [ ] `scan_status` hook мавҷуд; infected/pending download блок.
- [ ] Upload/download-и ҳассос audit мешавад.
