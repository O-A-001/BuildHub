# Data Protection — ҳифзи маълумот (PII, encryption, secrets, minimization, masking)

> Ин ҳуҷҷат **манбаи ягонаи ҳақиқат** барои ҳифзи маълумот дар BuildHub аст: инвентаризатсияи PII,
> encryption in transit (TLS) ва at rest, идораи secrets, минимизатсия, log masking, ва назорати export.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс: (персональные данные),
> (шифрование), (секреты), (минимизация), (маскирование), (в покое / в передаче).

Ҳуҷҷатҳои алоқаманд:
- File security → [./file-security.md](./file-security.md) · Threat model → [./threat-model.md](./threat-model.md) · Audit policy → [./audit-policy.md](./audit-policy.md) · Incident response → [./incident-response.md](./incident-response.md) · Checklist → [./security-checklist.md](./security-checklist.md)
- Multi-tenancy → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md) · Data isolation → [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md)
- AuthN → [../06-api/authentication.md](../06-api/authentication.md) · AuthZ → [../06-api/authorization.md](../06-api/authorization.md)
- Domains бо PII: Clients → [../03-domains/clients.md](../03-domains/clients.md) · CRM/Leads → [../03-domains/crm.md](../03-domains/crm.md) · Accounts → [../03-domains/accounts-memberships.md](../03-domains/accounts-memberships.md) · Employees → [../03-domains/employees.md](../03-domains/employees.md) · Payments → [../03-domains/payments.md](../03-domains/payments.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) (A-013 retention, A-017 ҳудуди ҳуқуқӣ/PII) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) (Q-010 retention/PII TJ, Q-018 tenant export) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose (Мақсад)

BuildHub маълумоти шахсии (PII) харидорон, лидҳо, кормандон ва маълумоти молиявии ҳассосро нигоҳ медорад.
Ҳадаф: **confidentiality + integrity** тавассути encryption, минимизатсия, secrets hygiene ва masking, то:
1. дарзи маълумот (data breach) камтарин зарар расонад;
2. дастрасӣ танҳо ба ниёзи корӣ маҳдуд бошад (least privilege / need-to-know);
3. мутобиқат бо қонуни оянда оид ба ҳимояи маълумот дар Тоҷикистон имконпазир бошад (Q-010).

## 2. Scope

**In scope (MVP):** PII inventory + классификатсия, TLS everywhere, encryption at rest (DB, storage, backup),
secrets management, data minimization, log/PII masking, export controls, retention baseline.

**Out of scope (MVP):** field-level application-layer encryption (envelope) барои ҳама PII, tokenization/vault
барои маълумоти корт (пардохти корт дар MVP нест), formal DPA/GDPR compliance (TJ law → Q-010).

## 3. PII inventory ва классификатсия

Классҳои маълумот:

| Класс | Таъриф | Мисол дар BuildHub |
|---|---|---|
| **Restricted** | Компромисс = зарари ҷиддӣ ба шахс/ширкат | Скани паспорт, суроға, маълумоти пардохт, password hash, TOTP secret, JWT refresh, API key |
| **Confidential** | Дохилӣ, tenant-scoped | Нарх/тахфифи Contract, маошҳо, ҳисоботи молиявӣ, audit log |
| **Internal** | Дохилӣ, ҳассосии паст | Номи Project, вазъи Unit, task |
| **Public** | Ошкоро | Каталоги оммавии Unit (нарх/масоҳат бе PII) |

**PII inventory (МVP — асосӣ):**

| Майдон | Домен | Класс | Дар transit | At rest | Дар лог | Export |
|---|---|---|---|---|---|---|
| ФИО (full name) | Clients, Leads, Employees | Confidential/PII | TLS | DB SSE | masked (қисман) | бо иҷозат |
| Телефон | Clients, Leads, Customer | PII | TLS | DB SSE | masked (`+992***4567`) | бо иҷозат |
| Email | Accounts, Clients | PII | TLS | DB SSE | masked | бо иҷозат |
| Суроға | Clients | PII | TLS | DB SSE | masked | бо иҷозат |
| Скани паспорт / ИНН | Clients/KYC | **Restricted** PII | TLS | storage SSE, private bucket | **ҳаргиз** дар лог | танҳо `client.export_pii` + audit |
| Password | Accounts | **Restricted** secret | TLS | **Argon2/bcrypt hash**, ҳеҷ гоҳ plaintext | ҳаргиз | ҳаргиз |
| TOTP secret | Accounts | **Restricted** secret | TLS | encrypted at rest | ҳаргиз | ҳаргиз |
| JWT refresh token | Accounts | **Restricted** secret | TLS | hashed дар DB | ҳаргиз (masked) | ҳаргиз |
| OTP code (Customer) | Accounts | **Restricted** transient | TLS | hashed + TTL кӯтоҳ | ҳаргиз | ҳаргиз |
| Нарх/тахфиф/маош | Pricing, Payments, Employees | Confidential | TLS | DB SSE | scope-масдуд | бо иҷозат |

> Ин inventory зинда аст; ҳар домени нав бо PII бояд field-ҳояшро дар ин ҷадвал сабт кунад. Манбаи майдонҳо →
> [../05-data/invariants.md](../05-data/invariants.md) ва домен-docs.

## 4. Encryption in transit (TLS)

- **TLS 1.2+ (беҳтараш 1.3) ҳатмӣ** дар ҳама edge (public API, portal, website, super-admin). HTTP → HTTPS redirect (301); ҳеҷ endpoint plaintext қабул намекунад.
- **HSTS** фаъол: `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`.
- **Internal traffic:** Django↔PostgreSQL/Redis/MinIO — TLS ё шабакаи private/isolated (VPC). Дар prod DB `sslmode=require`.
- **WebSocket (Channels):** танҳо `wss://`.
- **Certificate management:** ACME/Let's Encrypt auto-renew ё managed LB cert; expiry monitoring (ниг. [./security-checklist.md](./security-checklist.md)).
- Cipher suite modern; TLS 1.0/1.1, RC4, 3DES ғайрифаъол.

**Rationale:** TLS everywhere → пешгирии eavesdropping/MITM, шарти ибтидоии ҳама control-и дигар.
**Trade-off:** internal TLS overhead-и ками CPU/латентсия — қобили қабул.
**Risk:** cert expiry → outage; бо monitoring + auto-renew маҳдуд.
**Alternative (рад):** internal plaintext дар «шабакаи боэътимод» — trust boundary-и заиф, рад.

## 5. Encryption at rest

| Қабат | Механизм |
|---|---|
| **PostgreSQL** | Storage/volume-level encryption (managed disk / LUKS ё managed DB SSE). Field-level (application) — future барои Restricted. |
| **Object storage (S3/MinIO)** | Server-Side Encryption (SSE) фаъол дар ҳама bucket → [./file-security.md](./file-security.md) §10 |
| **Backup** | Backup-и DB ва storage **encrypted at rest** ва TLS ҳангоми transfer; калид ҷудо аз backup нигоҳ дошта мешавад → [incident-response.md](./incident-response.md) §backup leakage |
| **Redis** | Cache/broker — маълумоти доимии PII нигоҳ намедорад; агар session/cache-и ҳассос → TLS + маҳдудияти TTL |
| **Secrets** | Дар secrets manager, encrypted (§6) |

**Password/secret hashing:** password → Argon2id (ё bcrypt cost ≥ 12); OTP/refresh → hashed (SHA-256 + pepper) дар DB, ҳеҷ гоҳ plaintext.

**Open question:** оё field-level (envelope) encryption барои скани паспорт/ИНН дар MVP лозим аст, ё storage SSE
кофӣ? → Assumption: storage SSE + private bucket + strict authz кофӣ барои MVP; envelope future (агар Q-010 талаб кунад).

## 6. Secrets management

- **Ҳеҷ гоҳ дар код/repo/образ (Docker image):** DB password, storage key, JWT signing key, SMS gateway key, `SECRET_KEY`.
- Manba: **environment injection аз secrets manager** (масалан cloud secrets manager / Vault / SOPS-encrypted). `.env` танҳо dev, дар `.gitignore`.
- **JWT signing:** беҳтараш asymmetric (RS256/EdDSA) — private key дар secrets manager, public key барои verify. Ниг. [../06-api/authentication.md](../06-api/authentication.md).
- **Rotation:** signing key ва storage credential rotation-и даврӣ; JWT rotation аллакай тарҳрезӣ шуда (refresh rotation).
- **Least privilege:** storage credential танҳо ба bucket-и худаш; DB user-и app бе superuser; ба audit_log танҳо INSERT+SELECT (→ [audit-policy.md](./audit-policy.md)).
- **Secret scanning:** pre-commit + CI (gitleaks/trufflehog) барои пешгирии commit-и secret.

**Rationale:** secret-и берун аз код → компромисси repo/образ ба дарзи credential табдил намеёбад.
**Trade-off:** мураккабии operational (secrets manager) — зарурӣ.
**Risk:** secret дар CI log/env dump дарз — бо masking + scoped token маҳдуд.
**Alternative (рад):** `.env` дар сервер — заиф, rotation душвор, рад.

## 7. Data minimization (минимизатсия)

- Танҳо маълумоти барои ҳадафи корӣ зарурӣ ҷамъ карда мешавад (масалан скани паспорт танҳо агар KYC/Contract талаб кунад).
- API response-ҳо **serializer-и махсус** доранд — field-и ҳассос танҳо ба role-и ваколатдор баргардонида мешавад (масалан маош/тахфиф scope-масдуд).
- Танҳо field-ҳои зарурӣ индекс/export мешаванд.
- **Retention:** маълумоти PII беохир нигоҳ дошта намешавад; retention baseline → A-013; Lead/Contact-и ғайрифаъол баъд аз муддат anonymize/pseudonymize. Audit log истисно — append-only, retention дароз (→ [audit-policy.md](./audit-policy.md)).
- **Right to erasure (эҳтимолӣ, TJ law):** delete/anonymize-и PII-и Client бо нигоҳдории даргирии ҳуқуқӣ/молиявӣ (Contract/Payment) ва audit trail — тарҳ Open Question (Q-010).

## 8. Log masking (маскирование дар лог)

- **Application/system log-ҳо (stdout, Sentry, request log) — на audit** (audit → [audit-policy.md](./audit-policy.md)).
- **Ҳаргиз лог намешавад:** password, OTP, TOTP secret, JWT/refresh, API key, скани паспорт, headers-и `Authorization`/`Cookie`, presigned URL пурра.
- **Masked (қисман):** телефон `+992***4567`, email `a***@d***`, ИНН/паспорт `***1234`.
- **Механизм:** структурированный logging (JSON) + масктар/фильтри марказӣ (Django logging filter + Sentry `before_send` scrubber) ки калидҳои ҳассосро аз payload/headers тоза мекунад.
- **Request body logging** барои endpoint-ҳои auth/PII ғайрифаъол ё scrubbed.
- **Error/stack trace** набояд арзиши field-и ҳассосро фош кунад (masked дар DRF exception handler → [../06-api/errors.md](../06-api/errors.md)).

**Risk:** маълумоти ҳассос дар лог/APM tool дарз мешавад — mitigated бо scrubber марказӣ + тест; боқимонда — audit-и даврии log config.

## 9. Export controls (назорати содирот)

- **Export = амали ҳассос**; ҳама export (Excel/CSV/PDF-и рӯйхат бо PII) permission-и махсус мехоҳад (`report.export`, `client.export_pii`, `audit.export`) → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).
- Export **tenant-scoped** — файли натиҷа бо company prefix, private bucket, signed URL кӯтоҳ.
- Ҳар export **audit** мешавад (кӣ, кай, кадом филтр, чанд сатр) — vector-и exfiltration-и маъмул.
- **Rate limit** ба export-ҳои калон/зуд-зуд; export-и калон async (Celery) + notification.
- **Tenant data export/offboarding** (тамоми маълумоти як Company) → jarayoni алоҳида, танҳо admin + platform, пурра audit → Open Question Q-018.
- Bulk PII export аз super-admin — cross-tenant, танҳо бо `platform.*` + audit + (эҳтимол) four-eyes.

## 10. Security (хулоса)

Threat → control (пурра → [./threat-model.md](./threat-model.md)):

| Таҳдид | Control |
|---|---|
| Eavesdropping/MITM | TLS 1.2+, HSTS, wss |
| DB/backup theft | encryption at rest, backup encrypted + key separation |
| Secret leak (repo/image/CI) | secrets manager, secret scanning, no-secret-in-code |
| PII over-collection/over-exposure | minimization, scoped serializers, retention |
| PII in logs | central scrubber, masking, no auth-body logging |
| Mass exfiltration via export | export permission + audit + rate limit + async |
| Cross-tenant PII leak | tenant scoping (→ [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)) |

## 11. Audit

Дастрасӣ ба PII-и Restricted (view скани паспорт, export PII, decrypt) ба [../03-domains/audit.md](../03-domains/audit.md)
сабт мешавад. Ниг. [./audit-policy.md](./audit-policy.md).

## 12. Testing

- TLS config scan (SSL Labs / testssl) → A+ target; HTTP → HTTPS redirect тест.
- Secret scanning дар CI сабз.
- Log scrubber unit test: password/token/OTP ҳеҷ гоҳ дар output.
- Serializer test: field-и ҳассос танҳо ба role-и ваколатдор.
- Export бе permission → 403; export audit сабт мешавад.

## 13. Risks

- **TJ data-protection law номаълум (Q-010)** — retention/erasure/consent-и дақиқ то равшан шудани қонун Assumption аст.
- **Field-level encryption нест дар MVP** — DB dump скани паспортро (агар volume encryption гузашт) фош карда метавонад; mitigated бо storage SSE + private bucket, вале боқимонда.
- **Log scrubber gap** — калиди нави ҳассос агар ба allowlist илова нашавад, дарз мекунад; review даврӣ лозим.

## 14. Open questions

- Q-010 — Retention/PII/erasure мутобиқи қонуни TJ чӣ гуна? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- Q-018 — Tenant data export/offboarding flow?
- Оё envelope (field-level) encryption барои скани паспорт/ИНН дар MVP лозим?
- Retention-и дақиқ барои Lead/Client-и ғайрифаъол (A-013)?

## 15. Acceptance criteria

- [ ] TLS 1.2+ everywhere; HTTP→HTTPS; HSTS; internal DB `sslmode=require`.
- [ ] Encryption at rest дар DB, storage, backup; backup key ҷудо.
- [ ] Password Argon2/bcrypt; OTP/refresh hashed; ягон plaintext secret.
- [ ] Ягон secret дар код/repo/образ; secret scanning дар CI.
- [ ] Log scrubber фаъол; password/token/OTP/PII ҳаргиз дар лог.
- [ ] Export permission-gated + audit + rate limit.
- [ ] PII inventory ҳуҷҷатшуда ва бо ҳар домени нав нав мешавад.
