# PHASE 1 — ARCHITECTURE REVIEW (пеш аз implementation)

> Санаи баррасӣ: 2026-07-25. Муаллиф: implementation team (Backend/Django/Security/DevOps/Test).
> Ин ҳуҷҷат пеш аз навиштани код тартиб дода шуд ва қарорҳои implementation-ро мустаҳкам мекунад.

## 1. Файлҳое, ки хонда/баррасӣ шуданд

Тамоми пакети архитектура (192 файл) дар ин repository қаблан аз ҷониби ҳамин team сохта шуда буд; барои Phase 1 файлҳои зерини **source-of-truth** аз нав хонда/тасдиқ шуданд:

- Root: [README.md](../README.md), [ARCHITECTURE_INDEX.md](../ARCHITECTURE_INDEX.md), [DECISIONS.md](../DECISIONS.md), [ASSUMPTIONS.md](../ASSUMPTIONS.md), [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md), [IMPLEMENTATION_START_CHECKLIST.md](../IMPLEMENTATION_START_CHECKLIST.md), [FIRST_30_DAYS_PLAN.md](../FIRST_30_DAYS_PLAN.md)
- Product: [user-roles](../02-product/user-roles.md), [permissions-matrix](../02-product/permissions-matrix.md), [business-rules](../02-product/business-rules.md)
- Domains: [companies](../03-domains/companies.md), [accounts-memberships](../03-domains/accounts-memberships.md), [subscriptions](../03-domains/subscriptions.md), [audit](../03-domains/audit.md)
- Architecture: [modular-monolith](../04-architecture/modular-monolith.md), [multi-tenancy](../04-architecture/multi-tenancy.md), [data-isolation](../04-architecture/data-isolation.md), [event-architecture](../04-architecture/event-architecture.md), [realtime-architecture](../04-architecture/realtime-architecture.md), [file-storage](../04-architecture/file-storage.md), [caching](../04-architecture/caching.md), [background-jobs](../04-architecture/background-jobs.md)
- Data: [data-model-overview](../05-data/data-model-overview.md), [entity-catalog](../05-data/entity-catalog.md), [invariants](../05-data/invariants.md), [indexing-strategy](../05-data/indexing-strategy.md)
- API: [api-principles](../06-api/api-principles.md), [authentication](../06-api/authentication.md), [authorization](../06-api/authorization.md), [errors](../06-api/errors.md) *(SOURCE OF TRUTH — пурра хонда шуд)*, [idempotency](../06-api/idempotency.md), [concurrency](../06-api/concurrency.md)
- Security: [security-overview](../08-security/security-overview.md), [threat-model](../08-security/threat-model.md), [authentication-security](../08-security/authentication-security.md), [authorization-security](../08-security/authorization-security.md), [tenant-isolation-security](../08-security/tenant-isolation-security.md), [file-security](../08-security/file-security.md), [audit-policy](../08-security/audit-policy.md)
- Roadmap/ADR: [phase-1-foundation](../12-roadmap/phase-1-foundation.md), [ADR-001..010](../14-decisions/)

## 2. Architecture decisions-и татбиқшаванда (Phase 1)

| Қарор | Манбаъ | Дар код |
|---|---|---|
| Modular monolith, домен = Django app, dependency rule | ADR-001 | `backend/apps/*` бо boundary; cross-app фақат тавассути service/selectors |
| Multi-tenancy: shared DB + shared schema, `company_id` дар ҳар сатр | ADR-002 | `TenantOwnedModel` + `TenantManager`/`TenantQuerySet` |
| PostgreSQL primary, Redis cache/broker/channels | ADR-003 | settings + docker-compose (тест дар SQLite) |
| Django + DRF | ADR-004 | ҳамаи API |
| S3/MinIO, private, signed URL, authz пеш аз signing | ADR-006 | `apps/files` + `django-storages` |
| JWT access+refresh rotation; staff password + optional TOTP; customer OTP | ADR-007 | `apps/authentication` + SimpleJWT (rotation+blacklist) |
| Celery + Redis + Beat | ADR-008 | `config/celery.py` + `apps/*/tasks.py` |
| Django Channels realtime | ADR-009 | `config/asgi.py` + `apps/notifications/consumers.py` |
| Application-level append-only audit | ADR-010 | `apps/audit` (AuditEvent, immutable) |
| Money = Decimal, reversal-only ledger | invariants | value helpers дар `apps/common` (модели молиявӣ дар Phase 1 нест) |

## 3. Assumption-ҳои истифодашаванда

- **A-005/A-007**: `TIME_ZONE=Asia/Dushanbe`, `USE_TZ=True`, нигоҳдорӣ дар UTC; валют TJS default, USD дастгирӣ (`base_currency` дар Company).
- **A-006**: `LANGUAGE_CODE=tg`, забонҳо `tg`, `ru`.
- **A-009/A-020**: OTP тавассути SMS gateway (Q-003 кушод) — дар Phase 1 танҳо **adapter interface** + console/dev delivery; каналҳои воқеӣ in-app + email (Mailpit).
- **A-ERR-01**: `request_id` = `X-Request-ID`-и валид (UUIDv4) ё сервер месозад.
- **A-DEV-01 (нав)**: тестҳо дар **SQLite** иҷро мешаванд (суръат, бе Docker); стек пурра (Postgres/Redis/MinIO) дар docker-compose. Партиционирование/RLS features-и Postgres-махсус дар Phase 1 истифода намешаванд, то тест dual-DB бошад.

## 4. Open question-ҳое, ки ба Phase 1 таъсир доранд

| ID | Таъсир ба Phase 1 | Роҳи бехатар (интихобшуда) |
|---|---|---|
| Q-001 provisioning-и tenant | Company чӣ гуна сохта мешавад | Super-admin/seed + provisioning service (idempotent, transactional); self-service берун аз Phase 1 |
| Q-003 SMS gateway | OTP delivery | Adapter interface (`SmsAdapter`) + `ConsoleSmsAdapter` барои dev; provider воқеӣ баъд |
| Q-004 тафсили OTP | дарозӣ/TTL/attempts | Configurable: 6 рақам, TTL 5 дақиқа, 5 кӯшиш, resend cooldown 60с (config, ниг. authentication-security) |
| Q-013 custom roles | RBAC UI | Модел ҳам `is_system` ва ҳам `is_custom` дастгирӣ мекунад; Phase 1 = system templates seeded; custom role API-и оддӣ ҳаст |
| Q-010 PII/retention TJ | audit/PII | Audit append-only + masking; retention policy иҷро нашуд (Open) |

## 5. Зиддиятҳои ёфтшуда (Prompt vs Source-of-truth) — **МУҲИМ**

1. **Error envelope.** Prompt §17 = `{error:{code, message, fields, details, request_id}}` бо кодҳои `authentication_failed`, `stale_version`, `idempotency_conflict`, `token_reuse_detected`, `scope_denied`, `company_required` ва ғ.
   **Source-of-truth** [06-api/errors.md](../06-api/errors.md) (**explicitly marked SOURCE OF TRUTH**) = `{error:{code, message, details, request_id}}` (бе `fields`; validation → `details` ҳамчун **массив**), кодҳо `authentication_required`, `conflict` (+`reason: row_version_mismatch`), `idempotency_key_conflict`, `token_refresh_reuse`, `permission_denied`, `not_found`, `tenant_mismatch`.
   **Қарори бехатар:** envelope-и **source-of-truth** истифода мешавад (`details`, бе `fields`). Registry-и §6-и errors.md асос гирифта, бо кодҳои Phase-1-и prompt **тавассути механизми санкционидаи "илова ба §6"** васеъ карда мешавад (`account_inactive`, `company_required`, `company_inactive`, `membership_required`, `membership_inactive`, `scope_denied`, `invitation_invalid`, `invitation_expired`, `otp_blocked`, `file_not_found`, `file_access_denied`). Кодҳои prompt ба registry map мешаванд: `authentication_failed`→`invalid_credentials`, `stale_version`→`conflict`(row_version_mismatch), `idempotency_conflict`→`idempotency_key_conflict`, `token_reuse_detected`→`token_refresh_reuse`.

2. **Cross-tenant дастрасӣ.** Ҳам prompt ва ҳам errors.md §14 розӣ: объекти tenant-и дигар → **`404 not_found`** (на 403), то existence leak нашавад. Дар layer-и болотар (набояд расад) → `403 tenant_mismatch` + audit + CRITICAL alert. Иҷро мешавад.

3. **`user-roles` scope vs Project.** Permissions scope `project` дар архитектура ҳаст, вале модели `Project` дар Phase 1 нест. Роҳи бехатар: `MembershipScope` бо `scope_type` generic (company/branch/own/project) сохта мешавад; `project` ҳамчун **extension point** ҳуҷҷатгузорӣ мешавад, вале fake Project model сохта намешавад (мутобиқи prompt §10).

## 6. Қарорҳои implementation (Phase 1)

- **Envelope & codes:** мутобиқи errors.md (боло).
- **JWT:** `djangorestframework-simplejwt` бо `ROTATE_REFRESH_TOKENS=True`, `BLACKLIST_AFTER_ROTATION=True`; илова бар он `RefreshTokenFamily` модели худӣ барои **reuse detection** ва device/session management (SimpleJWT blacklist танҳо кофӣ нест барои family-revoke).
- **Password hashing:** Argon2 (аввалин дар `PASSWORD_HASHERS`).
- **TOTP:** `pyotp`; secret encrypted-at-rest бо Fernet key аз env (`TOTP_ENCRYPTION_KEY`); recovery codes hashed.
- **OTP:** hashed code, attempts/expiry/resend cooldown; `SmsAdapter` interface + `ConsoleSmsAdapter` (dev).
- **Tenant resolution:** priority — (1) authenticated active-company (аз `select-company` → claim/session), (2) subdomain slug, (3) `X-Company-ID` **танҳо** вақте `TENANT_HEADER_TRUSTED=True` (dev/test). Production: header-и хом рад мешавад.
- **Tenant context:** `contextvars` (async-safe), дар ҳар request тоза мешавад; Celery task-ҳо `company_id`-ро explicit мегиранд.
- **Audit:** append-only; ҳеҷ update/delete API; admin read-only; sensitive fields (password/otp/token/totp secret/recovery) масккунӣ ё ҳеҷ нигоҳ надоштан.
- **Idempotency:** `IdempotencyRecord` + decorator барои endpoint-ҳои интихобшуда (invitation create/accept, OTP request, company provisioning, file completion).
- **Testing DB:** SQLite (тез); constraint-ҳо ба тарзе навишта мешаванд, ки дар ҳарду DB кор кунанд (`UniqueConstraint` бо `condition` — дастгирии SQLite).
- **Overengineering-и манъшуда:** ҳеҷ `BaseAPIView`/`BaseViewSet`-и абстрактии зиёдатӣ; DRF табиӣ; танҳо mixin-ҳои арзишдор (`TenantScopedViewSetMixin`, `AuditLogMixin`).

## 7. Модулҳое, ки Phase 1 **насохта** мешаванд (extension points)

Project, Building, Block, Entrance, Floor, Unit, Chessboard, Lead/CRM, Client (business), Booking, Approval engine-и пурра, Contract, Payment, Construction, Inventory, Procurement, Employees HR, Marketplace, AI, Mobile, billing gateway, accounting, Kubernetes, microservices. Танҳо foundation + extension point (масалан `MembershipScope.scope_type='project'` контракт).
