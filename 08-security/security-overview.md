# Security Overview — Умумии амният (BuildHub)

> Замони охирин навсозӣ: 2026-07-25
> Ҳолат: Draft (Core / Марҳилаи 1)
> Соҳиб (owner): Security Architect

Ин ҳуҷҷат **posture** (ҳолати умумии амниятӣ)-и BuildHub-ро тасвир мекунад: принсипҳо,
`defense-in-depth`, ва феҳристи ҳамаи мавзӯъҳои амниятӣ бо линкҳо ба ҳуҷҷатҳои амиқтар.
Ин **overview** аст — тафсилот дар ҳуҷҷатҳои алоҳида. Барои таҳдидҳо → [threat-model.md](./threat-model.md).

Истилоҳҳо → [../GLOSSARY.md](../GLOSSARY.md). Қарорҳо → [../DECISIONS.md](../DECISIONS.md).
Фарзияҳо → [../ASSUMPTIONS.md](../ASSUMPTIONS.md). Саволҳои кушода → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 1. Purpose (Мақсад)

Муайян кардани **чаҳорчӯбаи амниятии ягона** барои тамоми BuildHub: кадом принсипҳо
ҳатмӣ, кадом мавзӯъҳо бояд дар ҳар домен риоя шаванд, ва куҷо тафсилоти техникӣ зиндагӣ
мекунад. Ин ҳуҷҷат нуқтаи вуруд (entry point) барои developer, reviewer ва auditor аст.

Мақсади махсус: BuildHub **multi-tenant SaaS** аст (SHARED DB + SHARED SCHEMA), бинобар ин
таҳдиди №1 = **cross-tenant data leakage**. Тамоми posture гирди ин хатар сохта шудааст.

---

## 2. Scope (Доира)

**Дар доира (in scope) — Core / MVP:**
- Application-level security: authn, authz, tenant isolation, input validation.
- API security: DRF, JWT, rate-limit, error envelope, CORS/CSRF.
- Data security: encryption at rest/in transit, files (S3/MinIO), secrets.
- Operational security: logging, audit, backup, dependency & container hygiene, incident.

**Берун аз доира (out of scope) барои Марҳилаи 1** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):
- SOC2/ISO 27001 сертификатсия (танҳо readiness).
- WAF-и махсус, DDoS scrubbing service, SIEM корпоративӣ.
- Own payment gateway, mortgage/bank интеграцияҳо (NOT MVP).
- Penetration test-и расмии беруна (ба релиз наздик ба нақша).

---

## 3. Actors (Иштирокчиён — модели trust)

| Actor | Trust level | Дастрасӣ | Хатари асосӣ |
|---|---|---|---|
| Anonymous / Public | Untrusted | Public catalog, OTP request, login | Enumeration, brute-force, scraping |
| Customer (харидор) | Low-trusted | Customer Portal (танҳо доменҳои худ) | IDOR, session theft |
| Staff (employee) | Trusted, scoped | web-dashboard дар доираи `company` + `scope` | Priv-escalation, insider |
| Company Admin | Trusted, tenant-wide | Ҳама чиз дар як `company_id` | Misconfiguration, ковок гузоштани роль |
| Super-admin (platform) | Highly privileged | Cross-tenant ops (super-admin app) | Compromise = ҳама tenant-ҳо |
| System (Celery/Beat) | Service identity | Background jobs, бе тирезаи UI | Забти secret, SSRF аз job |
| External (S3, SMS, Email) | Semi-trusted | Танҳо тавассути adapter | SSRF, поисункашии калид |

Нақшҳои пурра → [../02-product/user-roles.md](../02-product/user-roles.md).
Матритсаи иҷозат → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

---

## 4. Security Principles (Принсипҳои асосӣ)

Ҳар принсип бо **rationale** ва тарзи татбиқ:

1. **Secure by default** — ҳама endpoint пешфарз `IsAuthenticated` + tenant-scoped; кушода
   кардан бояд возеҳ (explicit `AllowAny`) бошад. *Rationale:* фаромӯшӣ бояд ба «баста» биафтад,
   на ба «кушода» (fail-closed).
2. **Defense-in-depth (эшелони муҳофизат)** — як қабат кофӣ нест; tenant isolation дар
   middleware **ва** manager **ва** DB constraint такрор мешавад. → §5.
3. **Least privilege (ҳадди ақали салоҳият)** — RBAC + scope; service account-ҳо танҳо
   ҳуқуқи заруриро мегиранд. → [../06-api/authorization.md](../06-api/authorization.md).
4. **Zero trust ба input** — ҳар вуруд валидатсия/санитизатсия мешавад дар марзи API;
   ORM/serializer параметризатсияшуда. → §6.13.
5. **Complete mediation** — ҳар дархост ба ресурс аз нав санҷида мешавад (authorization ПЕШ
   аз signing барои файлҳо; ҳеҷ гоҳ дар client cache намемонад). → [../04-architecture/file-storage.md](../04-architecture/file-storage.md).
6. **Immutable audit** — append-only, ислоҳ = reversal (сторно), на UPDATE/DELETE. → §6.16.
7. **Fail securely** — хатогӣ маълумоти ботинро фош намекунад; error envelope ягона бе stack
   trace дар prod. → [../06-api/errors.md](../06-api/errors.md).
8. **Economy of mechanism** — modular monolith, як trust boundary; микросервис ва мураккабии
   иловагӣ ҳозир НЕ (→ [../04-architecture/modular-monolith.md](../04-architecture/modular-monolith.md)).
9. **Separation of duties** — discount approval, payment confirm ду роли гуногунро талаб
   мекунад (maker-checker). → [../07-workflows/discount-approval.md](../07-workflows/discount-approval.md).
10. **Privacy by design** — PII (телефон, паспорт) ҳадди ақал ҷамъ, log-ҳо PII-redact.

---

## 5. Defense-in-Depth Layers (Қабатҳои муҳофизат)

Тартиб аз беруна ба дарунӣ; ҳар дархост аз ин қабатҳо мегузарад:

```
[ Client / Browser / Mobile ]
        │  TLS 1.2+ (HTTPS everywhere, HSTS)
        ▼
[ Edge: reverse proxy / CDN ]  ── security headers, IP allowlist (super-admin)
        │
        ▼
[ Rate-limit / Throttle ]  ── per-IP, per-user, per-endpoint (login/OTP қатъӣ)
        │
        ▼
[ Auth middleware ]  ── JWT verify + rotation, session/device check
        │
        ▼
[ Tenant middleware ]  ── company_id-ро аз token мегирад → request context
        │
        ▼
[ Permission layer (DRF) ]  ── RBAC + scope, "domain.action"
        │
        ▼
[ Service layer ]  ── business invariants, maker-checker, idempotency
        │
        ▼
[ TenantScopedManager ]  ── ҳар query авто company_id-filter
        │
        ▼
[ PostgreSQL ]  ── FK constraints, (нав) RLS фарзия, encryption at rest, backup
```

**Cross-tenant** дар се қабат баста мешавад: middleware (context), manager (query filter),
DB constraint (FK + composite unique бо `company_id`). → [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md)
ва [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md).

> **Assumption (A-SEC-01):** PostgreSQL Row-Level Security (RLS) ҳамчун қабати чорум
> баррасӣ мешавад, вале дар MVP ҳатмӣ нест — TenantScopedManager кофӣ ҳисобида мешавад.
> → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) Q-SEC-RLS.

---

## 6. Security Topics Index (Феҳристи мавзӯъҳо)

Ҳар мавзӯъ: тавсифи кӯтоҳ + қарори калидӣ + линк ба ҳуҷҷати амиқ.

### 6.1 Authentication (authn)
JWT access+refresh бо **rotation**. Staff = email/username + password (+ ихтиёрӣ TOTP).
Customer = phone + OTP. Password hashing = Argon2 (Django `PBKDF2` fallback).
Session/device management, refresh reuse detection → revoke.
→ [../06-api/authentication.md](../06-api/authentication.md).

### 6.2 Authorization (authz)
RBAC + `scope` (company/branch/project/own). Permission формат = `"domain.action"`.
Санҷиш дар DRF permission class + service layer (не танҳо дар UI).
→ [../06-api/authorization.md](../06-api/authorization.md), [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

### 6.3 Multi-tenant isolation
SHARED DB + SHARED SCHEMA; `company_id` дар ҳар сатр. Cross-tenant query = **CRITICAL**,
манъи қатъӣ. Tenant middleware + TenantScopedManager + composite unique.
→ [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md), [threat-model.md](./threat-model.md) (T-01).

### 6.4 OTP (Customer login / verification)
6-рақамӣ, TTL кӯтоҳ (~5 дақ), hashed дар store, ҳадди кӯшишҳо + lockout, resend cooldown,
per-phone + per-IP rate-limit. OTP ҳеҷ гоҳ дар log-и plaintext.
→ §6.5 (rate-limit), [threat-model.md](./threat-model.md) (T-11 brute-force).

### 6.5 JWT
Access кӯтоҳумр (~15 дақ), refresh дарозумр бо rotation + reuse detection. Алгоритм RS256/HS256
(→ Open Question). `company_id`, `user_id`, `role`, `scope`, `jti` дар claim. Blacklist барои
logout/revoke дар Redis. Ҳеҷ маълумоти махфӣ дар payload.
→ [../06-api/authentication.md](../06-api/authentication.md).

### 6.6 CORS
Allowlist қатъӣ per-app origin (web-dashboard, customer-portal, public-website, super-admin).
`Access-Control-Allow-Credentials` танҳо барои origin-ҳои маълум. Wildcard `*` манъ.

### 6.7 CSRF
JWT дар `Authorization: Bearer` (на cookie) барои API → CSRF surface кам. Агар refresh дар
`HttpOnly SameSite=Strict` cookie нигоҳ дошта шавад, CSRF token барои unsafe methods ҳатмӣ.
→ [threat-model.md](./threat-model.md) (T-06).

### 6.8 Rate limiting / Throttling
Қабатҳо: per-IP (anon), per-user (auth), per-endpoint. Қатъӣ барои: login, OTP request/verify,
password reset, public catalog (anti-scrape), idempotent write retries. `429` + `Retry-After`.
Redis backend.

### 6.9 Encryption
- In transit: TLS 1.2+ everywhere, HSTS.
- At rest: PostgreSQL volume encryption + S3/MinIO SSE.
- Application-level: PII-и ҳассос (паспорт) → фарзия column-level encryption (Open Question).
→ §6.11 (secrets).

### 6.10 File security
S3/MinIO **private bucket** + signed URL кӯтоҳумр. **Authorization ПЕШ аз signing** (complete
mediation). Metadata дар PG. Upload: content-type allowlist, size limit, magic-byte санҷиш,
антивирус scan (фарзия), нест кардани EXIF, рад кардани `.svg`/HTML inline.
→ [../04-architecture/file-storage.md](../04-architecture/file-storage.md), [threat-model.md](./threat-model.md) (T-08).

### 6.11 Secrets management
Ҳеҷ secret дар код/git. `.env` танҳо dev; prod = secret manager (Vault/cloud KMS — Open Question).
Ротатсияи калидҳо (JWT signing, DB, S3, SMS). Least-privilege service credentials.
→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md).

### 6.12 Security headers
`Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options: nosniff`,
`X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Permissions-Policy`. CSP қатъӣ барои public-website (anti-XSS).

### 6.13 Input validation
DRF serializer валидатсия дар марзи API; ORM параметризатсияшуда (анти-SQLi). Output encoding
дар frontend (React авто-escape). Rich-text → sanitize (allowlist). → [threat-model.md](./threat-model.md) (T-04, T-05).

### 6.14 Backup & recovery
PostgreSQL automated backup (encrypted, off-site), нуқтаи барқарорсозӣ (PITR фарзия). Backup
дастрасӣ least-privilege, дар алоҳида. Тестҳои restore давра ба давра. RPO/RTO → Open Question.
→ [../10-infrastructure](../10-infrastructure), [threat-model.md](./threat-model.md) (T-15).

### 6.15 Dependency security
`pip`/`npm` lockfiles, автоматии `pip-audit`/`npm audit`/Dependabot, SBOM (фарзия). Pin versions.
CI-и рад кардани `critical` vuln.

### 6.16 Container security
Минималии base image, non-root user, read-only FS (ҷои имконпазир), image scan (Trivy фарзия),
ҳеҷ secret дар layer. → [../04-architecture/container-architecture.md](../04-architecture/container-architecture.md).

### 6.17 Logging & monitoring
Structured JSON log бо `request_id`; **PII-redaction** (телефон, паспорт, token, OTP, password).
Security event log-и алоҳида (login fail, permission denied, cross-tenant attempt). Alert барои
аномалия. → [../04-architecture/background-jobs.md](../04-architecture/background-jobs.md).

### 6.18 Audit trail
Append-only `audit_log`: `actor, company, branch, role, action, entity_type, entity_id, old, new,
reason, request_id, ip, user_agent, ts, source`. Immutable; ислоҳ = reversal. → §6.16 threat-model,
[../05-data/invariants.md](../05-data/invariants.md).

### 6.19 Incident response
Нақшаи: detect → contain → eradicate → recover → post-mortem. Роли on-call, severity matrix,
communication plan. → [threat-model.md](./threat-model.md) §Response ва Open Question (runbook).

### 6.20 Data retention & privacy
PII ҳадди ақал; retention policy per entity (audit нигоҳ дошта мешавад дарозтар). Ҳуқуқи
ҳазфи субъект (customer) → фарзия soft-delete + anonymization. → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 7. Data Model (security-related)

Ин ҳуҷҷат entity насохта — вале мавҷудиятҳои амниятии калидӣ:

| Entity | Мақсад | Ҷои таъриф |
|---|---|---|
| `audit_log` | append-only trail | [../05-data/invariants.md](../05-data/invariants.md) |
| `session` / `device` | JWT refresh, device mgmt | [../06-api/authentication.md](../06-api/authentication.md) |
| `refresh_token` (jti/blacklist) | rotation, revoke | §6.5 |
| `otp_challenge` | phone OTP (hashed) | §6.4 |
| `permission` / `role` | RBAC | [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) |
| `file_object` (metadata) | private files | [../04-architecture/file-storage.md](../04-architecture/file-storage.md) |

Ҳар як бо `company_id` (ба ҷуз platform-level super-admin entity-ҳо).

---

## 8. Permissions (security governance)

- Кӣ security config-ро тағйир дода метавонад? Танҳо platform super-admin (роли/scope).
- Company Admin танҳо дар доираи tenant худ роль/иҷозат медиҳад — наметавонад ба
  platform-level дастрасӣ гирад.
- Maker-checker барои амалҳои ҳассос (discount, payment confirm, refund).
→ [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

---

## 9. Failure Scenarios (posture-level)

| Сенария | Рафтори интизорӣ (fail-secure) |
|---|---|
| Tenant middleware `company_id`-ро наёфт | `403`, дархост рад, log security event — НЕ fallback ба «ҳама» |
| JWT нодуруст/муддаташ гузашта | `401`, refresh талаб; reuse → тамоми session revoke |
| Permission check номуайян | Deny (fail-closed) |
| S3 signing пеш аз authz шикаст хӯрд | Ҳеҷ URL дода намешавад; `403` |
| Rate-limit store (Redis) афтод | Fail-closed барои login/OTP (deny), fail-open танҳо барои read-и оммавӣ (Open Question) |
| Secret manager дастнорас | App start намешавад (fail-closed), на hardcoded fallback |

---

## 10. Compliance & Standards (мувофиқат)

- Мувофиқати амалӣ бо **OWASP ASVS L2** ҳамчун ҳадаф (checklist).
- **OWASP Top 10** ба таҳдидҳо харита шудааст → [threat-model.md](./threat-model.md).
- Ҷамъоварии PII → эҳтироми қонунгузории маҳаллии ҶТ (Open Question — ҳуқуқшинос).
- SOC2/ISO → readiness танҳо дар Марҳилаи 1, сертификатсия баъдтар.

---

## 11. Testing (security)

- SAST дар CI (Bandit барои Python, ESLint security барои TS).
- Dependency audit (§6.15) дар ҳар build.
- Tenant isolation test **ҳатмӣ**: ҳар domain test бояд «дигар tenant дида намешавад»-ро исбот кунад.
- AuthZ test matrix: role × endpoint × scope.
- Пеш аз GA: pentest-и беруна (планшуда).
→ [../11-quality](../11-quality).

---

## 12. Risks (posture-level)

| Хатар | Severity | Ослаб кардан (mitigation) |
|---|---|---|
| Як bug дар TenantScopedManager = leakage-и оммавӣ | CRITICAL | Defense-in-depth §5, isolation test, code review қатъӣ |
| Super-admin compromise = ҳама tenant | HIGH | MFA ҳатмӣ, IP allowlist, audit, кам шумораи super-admin |
| Insider (кормандони боэътимод) | HIGH | Audit immutable, least privilege, maker-checker |
| Secret leakage дар git/log | HIGH | Secret scanning, PII-redaction, secret manager |
| Payment/price manipulation | HIGH | Immutable ledger, server-side pricing, maker-checker → [threat-model.md](./threat-model.md) T-09/T-11 |

---

## 13. Open Questions

→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). Асосиҳо марбут ба ин ҳуҷҷат:
- Q-SEC-RLS: PostgreSQL RLS ҳамчун қабати иловагӣ?
- Q-SEC-KMS: Кадом secret manager (Vault / cloud KMS)?
- Q-SEC-JWT-ALG: RS256 ё HS256 барои JWT?
- Q-SEC-PII: Column-level encryption барои паспорт?
- Q-SEC-RPO: RPO/RTO рақамҳо?
- Q-SEC-AV: Антивирус scan барои upload дар MVP?
- Q-SEC-RETAIN: Retention/anonymization policy?

---

## 14. Acceptance Criteria (ин ҳуҷҷат)

- [x] Принсипҳо бо rationale.
- [x] Diagram-и defense-in-depth бо тартиби қабатҳо.
- [x] Феҳристи ҳамаи 20 мавзӯъ (authn…retention) бо линк.
- [x] Fail-secure рафтор барои сенарияҳои калидӣ.
- [x] Cross-link ба [threat-model.md](./threat-model.md) ва ҳуҷҷатҳои марбут.
- [x] Unknown → Assumption/Open Question, на факт.

---

## Related

- [threat-model.md](./threat-model.md) — таҳдидҳо (STRIDE-like)
- [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md)
- [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)
- [../06-api/authentication.md](../06-api/authentication.md)
- [../06-api/authorization.md](../06-api/authorization.md)
- [../06-api/errors.md](../06-api/errors.md)
- [../04-architecture/file-storage.md](../04-architecture/file-storage.md)
- [../DECISIONS.md](../DECISIONS.md) · [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
