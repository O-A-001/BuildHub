# Security Checklist — рӯйхати санҷиши пеш аз prod (pre-production hardening)

> Рӯйхати амалии checkbox барои санҷиши амният **пеш аз ба prod баровардан** ва ҳамчун gate-и даврӣ.
> Ҳар банд бо ҳуҷҷати манбаъ пайванд аст. Ин файл дубора шарҳ намедиҳад — танҳо **тасдиқ мекунад**.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳ — English. Русӣ дар қавс ҷое ки фоиданок.

Ҳуҷҷатҳои алоқаманд:
- File security → [./file-security.md](./file-security.md) · Data protection → [./data-protection.md](./data-protection.md) · Audit policy → [./audit-policy.md](./audit-policy.md) · Incident response → [./incident-response.md](./incident-response.md) · Threat model → [./threat-model.md](./threat-model.md)
- AuthN → [../06-api/authentication.md](../06-api/authentication.md) · AuthZ → [../06-api/authorization.md](../06-api/authorization.md) · API principles → [../06-api/api-principles.md](../06-api/api-principles.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · Idempotency → [../06-api/idempotency.md](../06-api/idempotency.md)
- Multi-tenancy → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md) · Data isolation → [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md)
- Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Roles → [../02-product/user-roles.md](../02-product/user-roles.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## Чӣ гуна истифода бурдан

- **Gate:** ягон release ба prod бе гузаштани бандҳои **[BLOCKER]** ҷоиз нест.
- **Даврӣ:** ин checklist ҳар чоряк ва баъд аз тағйири ҷиддии меъморӣ аз нав иҷро мешавад.
- Ҳар банди номувофиқ → ё ислоҳ, ё ба [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)/risk register бо соҳиб ва мӯҳлат.
- Легенда: **[BLOCKER]** = prod-ро блок мекунад · **[SHOULD]** = пеш аз prod тавсия, вале қобили waiver бо сабт.

---

## 1. Authentication (аутентификатсия) → [../06-api/authentication.md](../06-api/authentication.md)

- [ ] **[BLOCKER]** JWT access + refresh бо rotation; refresh дар DB hashed, revoke имконпазир.
- [ ] **[BLOCKER]** Access token TTL кӯтоҳ (масалан 15 дақ); refresh TTL маҳдуд.
- [ ] **[BLOCKER]** Password Argon2id/bcrypt (cost ≥ 12); ҳеҷ plaintext; password policy (дарозӣ/мураккабӣ).
- [ ] **[BLOCKER]** Login brute-force protection: rate-limit + lockout/backoff; login-fail audit.
- [ ] **[SHOULD]** Staff TOTP (2FA) дастрас; барои role-и ҳассос тавсия/ҳатмӣ.
- [ ] **[BLOCKER]** Customer OTP: hashed, TTL кӯтоҳ, rate-limit (SMS abuse), attempt limit.
- [ ] **[SHOULD]** Session/device management: рӯйхат + revoke.
- [ ] **[BLOCKER]** JWT signing key дар secrets manager; asymmetric (RS256/EdDSA) тавсия; rotation planned.

## 2. Authorization (авторизатсия) → [../06-api/authorization.md](../06-api/authorization.md)

- [ ] **[BLOCKER]** RBAC + scope (company/branch/project/own) дар ҳама endpoint; permission = `domain.action`.
- [ ] **[BLOCKER]** Default-deny: endpoint бе permission check вуҷуд надорад (тест-и пӯшиш).
- [ ] **[BLOCKER]** Object-level authz (IDOR): дастрасӣ ба resource-и мушаххас тафтиш мешавад, на танҳо type.
- [ ] **[BLOCKER]** Файл/download: authorization **ПЕШ аз** signing (→ [./file-security.md](./file-security.md)).
- [ ] **[SHOULD]** Permission matrix бо код мувофиқ (тест ки matrix ↔ enforcement).

## 3. Multi-tenant isolation (ҷудосозии tenant) → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)

- [ ] **[BLOCKER]** Tenant middleware `company_id`-ро аз JWT мегирад; ягон tenant аз input/param.
- [ ] **[BLOCKER]** `TenantScopedManager` default дар ҳама модели tenant-scoped; ҳар query филтр мешавад.
- [ ] **[BLOCKER]** Cross-tenant query тест-covered → ҳамеша 0 сатр / 404 (regression suite).
- [ ] **[BLOCKER]** Object key дар storage бо `company_id`-prefix (→ [./file-security.md](./file-security.md)).
- [ ] **[BLOCKER]** 404-not-403 барои resource-и tenant-и дигар (пешгирии enumeration).
- [ ] **[SHOULD]** Platform cross-tenant access танҳо бо `platform.*` + audit.

## 4. Security headers & transport → [./data-protection.md](./data-protection.md)

- [ ] **[BLOCKER]** TLS 1.2+ everywhere; HTTP→HTTPS (301); TLS 1.0/1.1 ғайрифаъол.
- [ ] **[BLOCKER]** `Strict-Transport-Security` (HSTS, ≥ 1 сол, includeSubDomains).
- [ ] **[BLOCKER]** `Content-Security-Policy` (frontend + inline-preview sandbox барои файл).
- [ ] **[SHOULD]** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`/frame-ancestors, `Referrer-Policy: no-referrer`/strict.
- [ ] **[BLOCKER]** CORS allowlist қатъӣ (танҳо origin-ҳои маълум); ягон `*` бо credentials.
- [ ] **[SHOULD]** `Permissions-Policy` минималӣ; cookie-ҳо `Secure; HttpOnly; SameSite`.
- [ ] **[BLOCKER]** Django `DEBUG=False`, `ALLOWED_HOSTS` танг, `SECRET_KEY` аз secrets.

## 5. Rate limiting & abuse → [../06-api/api-principles.md](../06-api/api-principles.md)

- [ ] **[BLOCKER]** Rate-limit дар auth (login/OTP/refresh) — per-IP + per-account.
- [ ] **[SHOULD]** Rate-limit умумии API (per-tenant/per-user) + endpoint-ҳои гарон (export/import).
- [ ] **[BLOCKER]** SMS/OTP abuse throttle (хароҷот + DoS).
- [ ] **[SHOULD]** Idempotency-Key барои unsafe repeatable ops (→ [../06-api/idempotency.md](../06-api/idempotency.md)).
- [ ] **[SHOULD]** Pagination limit-и максималӣ (пешгирии scrape-и калон).

## 6. Secrets management → [./data-protection.md](./data-protection.md) §6

- [ ] **[BLOCKER]** Ягон secret дар код/repo/Docker image (DB, storage, JWT, SMS, `SECRET_KEY`).
- [ ] **[BLOCKER]** Secrets аз environment/secrets manager; `.env` танҳо dev + `.gitignore`.
- [ ] **[BLOCKER]** Secret scanning дар CI (gitleaks/trufflehog) сабз; pre-commit hook.
- [ ] **[SHOULD]** Rotation-и планшуда барои signing key + storage/DB credential.
- [ ] **[BLOCKER]** Least-privilege: DB app-user бе superuser; audit_log танҳо INSERT+SELECT (→ [./audit-policy.md](./audit-policy.md)).

## 7. Dependencies & supply chain

- [ ] **[BLOCKER]** Dependency scan (pip-audit / npm audit / Dependabot) — ягон CVE-и critical/high кушода.
- [ ] **[SHOULD]** Lockfile pin (poetry.lock / package-lock) + reproducible build.
- [ ] **[SHOULD]** Container base image scan; минималӣ + non-root user.
- [ ] **[SHOULD]** SAST/lint амниятӣ (bandit барои Python) дар CI.

## 8. Backup & recovery → [./incident-response.md](./incident-response.md), A-012

- [ ] **[BLOCKER]** Backup-и даврии DB + object storage; encrypted at rest + TLS transfer.
- [ ] **[BLOCKER]** Backup encryption key **ҷудо** аз backup нигоҳ дошта мешавад.
- [ ] **[SHOULD]** Immutable/offline backup copy (зидди ransomware).
- [ ] **[BLOCKER]** Restore-drill гузаронида шуд ва дар доираи RPO/RTO (A-012).
- [ ] **[SHOULD]** Audit-backup ҷудо ва encrypted.

## 9. Logging & monitoring → [./data-protection.md](./data-protection.md) §8, [./audit-policy.md](./audit-policy.md)

- [ ] **[BLOCKER]** Log scrubber фаъол: password/token/OTP/PII/Authorization ҳаргиз дар лог.
- [ ] **[BLOCKER]** Audit log append-only (app+ORM+grant+trigger) + hash-chain + verification job.
- [ ] **[BLOCKER]** Ҳама амалҳои ҳатмии audit (→ [./audit-policy.md](./audit-policy.md) §6) сабт мешаванд.
- [ ] **[SHOULD]** Alert: login-fail spike, cross-tenant access, mass export, hash-chain break, error rate.
- [ ] **[SHOULD]** Error handler → unified envelope, ягон stack trace/PII ба клиент (→ [../06-api/errors.md](../06-api/errors.md)).
- [ ] **[SHOULD]** Мониторинги expiry-и TLS cert.

## 10. File security → [./file-security.md](./file-security.md)

- [ ] **[BLOCKER]** Ҳама bucket private; Block Public Access enforced + IaC test.
- [ ] **[BLOCKER]** Presigned URL танҳо баъд аз authz + scope; TTL кӯтоҳ; single-object.
- [ ] **[BLOCKER]** Object key = `company_id`-prefix + server UUID basename; ягон input-derived path.
- [ ] **[BLOCKER]** Upload validation: size + MIME allowlist + magic-byte + filename sanitize + denylist (exe/svg/html).
- [ ] **[BLOCKER]** Cross-tenant download → 404 (тест).
- [ ] **[SHOULD]** `scan_status` hook мавҷуд; infected/pending download блок; AV → Q-017.
- [ ] **[SHOULD]** Content-Disposition attachment + CSP sandbox барои inline preview.

## 11. Data protection & privacy → [./data-protection.md](./data-protection.md)

- [ ] **[BLOCKER]** Encryption at rest: DB + storage (SSE) + backup.
- [ ] **[SHOULD]** PII inventory нав ва мукаммал; serializer-ҳо field-и ҳассосро scope мекунанд.
- [ ] **[SHOULD]** Export permission-gated + audit + rate-limit.
- [ ] **[SHOULD]** Retention baseline муайян (A-013); TJ law → Q-010 дар risk register.

## 12. Incident readiness → [./incident-response.md](./incident-response.md)

- [ ] **[SHOULD]** Severity matrix + нақшҳо (IC/Tech/Comms/Scribe/Legal) ҳуҷҷатшуда.
- [ ] **[SHOULD]** Runbook (tenant breach, backup leakage, credential compromise) мавҷуд.
- [ ] **[SHOULD]** Kill-switch/feature-flag барои endpoint-ҳои ҳассос омода.
- [ ] **[SHOULD]** Tabletop exercise якмаротиба гузаронида шуд.

---

## Sign-off

| Ҳудуд | Масъул | Сана | Ҳолат |
|---|---|---|---|
| AuthN/AuthZ | | | ☐ |
| Tenant isolation | | | ☐ |
| Headers/Transport | | | ☐ |
| Secrets/Deps | | | ☐ |
| Backup/Logging/Audit | | | ☐ |
| File/Data protection | | | ☐ |
| **Prod release gate** | (Security owner) | | ☐ |

> Ягон **[BLOCKER]** кушода → release блок. Waiver-и **[SHOULD]** бо сабаб ва мӯҳлат дар risk register.

## Open questions

- Q-010 — TJ data-protection/notification law → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- Q-017 — Virus scan кай/чӣ гуна
- A-012 — RPO/RTO-и ниҳоӣ ва immutable backup
