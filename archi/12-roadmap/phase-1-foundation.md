# Phase 1 — Foundation (Марҳилаи 1: Пойдевор)

> **Стек / Марҳила:** BuildHub Core → блоки инфрасохтории аввалин.
> **Матн:** тоҷикӣ (кириллӣ); истилоҳ — English; русӣ дар қавс.
> **Ҳолат:** Draft / Planned. Санаҳо — нисбӣ (Week N), НЕ санаҳои тақвимӣ.

Ин ҳуҷҷат **марҳилаи Foundation**-ро тавсиф мекунад — қабати поёнии тамоми маҳсулот. Ин марҳила ягон "feature" барои корбари ниҳоӣ намедиҳад, вале **бе он ҳеҷ домейни дигар кор карда наметавонад**: multi-tenancy, accounts/membership, RBAC, audit, base API/infra ва i18n.

**Алоқа бо ҳуҷҷатҳои дигар (source of truth — танҳо link, такрор НЕ):**
- Қарорҳо: [../DECISIONS.md](../DECISIONS.md), ADR-ҳо → [../14-decisions/](../14-decisions/)
- Фарзияҳо: [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Саволҳои кушода: [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- Терминология: [../GLOSSARY.md](../GLOSSARY.md)
- Домейнҳо: [companies](../03-domains/companies.md), [accounts-memberships](../03-domains/accounts-memberships.md), [audit](../03-domains/audit.md)
- Меъморӣ: [modular-monolith](../04-architecture/modular-monolith.md), [multi-tenancy](../04-architecture/multi-tenancy.md), [data-isolation](../04-architecture/data-isolation.md), [event-architecture](../04-architecture/event-architecture.md)
- API: [api-principles](../06-api/api-principles.md), [authentication](../06-api/authentication.md), [authorization](../06-api/authorization.md), [errors](../06-api/errors.md), [endpoint-catalog](../06-api/endpoint-catalog.md)
- Маҳсулот: [user-roles](../02-product/user-roles.md), [permissions-matrix](../02-product/permissions-matrix.md), [business-rules](../02-product/business-rules.md), [localization](../02-product/localization.md)
- Data: [entity/data-model-overview](../05-data/data-model-overview.md), [invariants](../05-data/invariants.md), [migration-strategy](../05-data/migration-strategy.md)
- Security: [security-overview](../08-security/security-overview.md), [authentication-security](../08-security/authentication-security.md), [audit-policy](../08-security/audit-policy.md)
- Infra: [environments](../10-infrastructure/environments.md), [ci-cd](../10-infrastructure/ci-cd.md), [docker-architecture](../10-infrastructure/docker-architecture.md), [logging](../10-infrastructure/logging.md)
- Frontend: [frontend-architecture](../09-frontend/frontend-architecture.md), [screens-catalog](../09-frontend/screens-catalog.md)

---

## 1. Objective (Мақсад)

Дар охири Phase 1 бояд як **платформаи кории multi-tenant** мавҷуд бошад, ки болои он ҳамаи домейнҳои дигар (Properties, CRM, Bookings, Payments…) бе бознависии инфрасохтор сохта шаванд.

Мушаххас, дар охири марҳила:
1. Як **Company (=Tenant, ширкат)** сохта мешавад, корбарон даъват/сабт мешаванд ва вориди система мегарданд.
2. Ҳар як API-запрос ба **як tenant** баста аст; cross-tenant дастрасӣ ғайриимкон аст (technically enforced).
3. **RBAC** кор мекунад: роль → permission (`domain.action`) + scope; UI ва API ҳарду онро риоя мекунанд.
4. Ҳар амали муҳим ба **append-only audit_log** навишта мешавад.
5. **Base API contract** (error envelope, pagination, auth, idempotency, versioning `/api/v1/`) устувор ва документатсияшуда (drf-spectacular) аст.
6. **i18n** (TJ default + RU) ҳам дар backend (сообщения/error) ва ҳам дар frontend кор мекунад.
7. **CI/CD + local dev (Docker Compose)** барои ҳамаи муҳандисон омода аст.

**Метрикаи қабул (barqet-level):** нав engineer метавонад репоро clone кунад, `docker compose up` иҷро кунад, migration-ро иҷро кунад, tenant + admin созад, ва тавассути Swagger login карда, як protected endpoint-ро бо JWT даъват кунад — ҳама дар < 30 дақиқа.

---

## 2. Scope (Доираи кор)

Дохили Phase 1:

| # | Блок | Тавзеҳ | Домейн/ҳуҷҷат |
|---|------|--------|--------------|
| S1 | **Company / Tenant** | Модели `Company`, тенант-контекст, provisioning | [companies](../03-domains/companies.md), [multi-tenancy](../04-architecture/multi-tenancy.md) |
| S2 | **Accounts & Membership** | `User`, `Membership` (User↔Company), invite, activation | [accounts-memberships](../03-domains/accounts-memberships.md) |
| S3 | **AuthN** | JWT access+refresh+rotation; staff email/username+password (+optional TOTP) | [authentication](../06-api/authentication.md), [authentication-security](../08-security/authentication-security.md) |
| S4 | **RBAC / Permissions** | `Role`, `Permission`, scope (company/branch/project/own), enforcement | [authorization](../06-api/authorization.md), [permissions-matrix](../02-product/permissions-matrix.md) |
| S5 | **Tenant isolation** | Middleware + `TenantScopedManager`; cross-tenant guard | [data-isolation](../04-architecture/data-isolation.md) |
| S6 | **Audit** | `audit_log` append-only, signal/service hook | [audit](../03-domains/audit.md), [audit-policy](../08-security/audit-policy.md) |
| S7 | **Base API / infra** | Error envelope, pagination, idempotency, versioning, OpenAPI, healthchecks | [api-principles](../06-api/api-principles.md), [errors](../06-api/errors.md), [idempotency](../06-api/idempotency.md) |
| S8 | **i18n** | Language resolution (TJ/RU), translated errors, Accept-Language / locale | [localization](../02-product/localization.md) |
| S9 | **Dev/CI foundation** | Docker Compose (PG/Redis), Celery+Beat skeleton, CI pipeline, lint/test gates | [ci-cd](../10-infrastructure/ci-cd.md), [docker-architecture](../10-infrastructure/docker-architecture.md) |
| S10 | **Frontend shell** | Monorepo, `auth`/`api-client`/`i18n`/`permissions` packages, login + shell layout | [frontend-architecture](../09-frontend/frontend-architecture.md) |

---

## 3. Out of scope (Берун аз доира)

Инҳо **дар Phase 1 НЕ** (ба марҳилаҳои баъдӣ мераванд), то доира назанад:

- Ягон **бизнес-домейн**: Properties/Units, Chessboard, CRM/Leads, Bookings, Contracts, Payments, Reports → Phase 2+.
- **Customer Portal** authN (phone+OTP) — model-ро дар назар мегирем, вале OTP flow пурра дар марҳилаи Customer Portal (танҳо schema-placeholder).
- **Billing/Subscription** (пардохти худи ширкатҳо ба BuildHub) → [subscriptions](../03-domains/subscriptions.md), баъдтар.
- **Excel import** engine — Phase 1 танҳо base file/infra; import → Data phase.
- **SSO / SAML / OAuth провайдерҳои беруна**, **SCIM** — Open Question (ниг. §12).
- **Микросервисҳо, message bus беруна (Kafka)** — қарори қатъӣ: modular monolith ([../DECISIONS.md](../DECISIONS.md)).
- **Advanced admin analytics, super-admin cross-tenant dashboards** — танҳо минималии operational.
- **Notification delivery (SMS/email провайдер интегратсия)** — event-и `audit`/`membership.invited` бароварда мешавад, вале delivery adapter баъдтар ([notifications](../03-domains/notifications.md)).

---

## 4. Dependencies (Вобастагиҳо)

**Вобастагии дарунӣ (blocking):** Ин марҳила **бе pre-req аст** — вай пойдевор аст. Ҳама марҳилаҳои дигар ба ин вобастаанд, НЕ баръакс.

**Тартиби дарунии блокҳо (кадомаш кадомро блок мекунад):**

```
S1 Company ──► S2 Accounts/Membership ──► S3 AuthN ──► S4 RBAC ──► S5 Isolation
      │                                                     │
      └──────────────► S7 Base API ◄───────────────────────┘
                           │
              S6 Audit ◄───┘        S8 i18n ──► (frontend S10)
S9 Dev/CI ──► (ҳама, аз рӯзи аввал)
```

**Вобастагиҳои беруна (infra):**
- PostgreSQL ≥ 15, Redis ≥ 7 (broker+cache) — [container-architecture](../04-architecture/container-architecture.md).
- S3/MinIO — фақат bucket provisioning дар ин марҳила (истифода баъдтар) — [file-storage](../04-architecture/file-storage.md).
- Container registry + CI runner — [ci-cd](../10-infrastructure/ci-cd.md).

**Қарорҳое, ки бояд то оғоз баста бошанд (ниг. §12 Risks & Open Q):**
- Стратегияи tenant isolation: **Shared DB + Shared schema** — баста (ADR, [../DECISIONS.md](../DECISIONS.md)).
- Permission storage model (static code enum vs DB rows) — ниг. Open Question OQ-F2.

---

## 5. Deliverables (Натиҷаҳо)

| ID | Deliverable | Намуд | Аломати тайёрӣ |
|----|-------------|-------|----------------|
| D1 | `common` Django app (base models, `TenantScopedModel`, managers, mixins) | Код | unit-test coverage, ниг. [modular-monolith](../04-architecture/modular-monolith.md) |
| D2 | `companies` app + миграцияҳо | Код | Company CRUD (super-admin), provisioning service |
| D3 | `accounts` app: User, Membership, invite/activation | Код | Login + invite flow тестшуда |
| D4 | `iam`/`authz` app: Role, Permission, scope resolver + DRF permission classes | Код | Permission enforcement тест |
| D5 | Tenant middleware + `TenantScopedManager` + cross-tenant guard | Код | isolation-test (§10) сабз |
| D6 | `audit` app: `audit_log` + `record_audit()` service/signal | Код | audit rows дар ҳар mutation |
| D7 | Base API layer: error envelope, pagination, idempotency middleware, exception handler | Код | contract-test сабз |
| D8 | OpenAPI schema (drf-spectacular) + Swagger UI | Артефакт | `/api/v1/schema/` дастрас |
| D9 | i18n: locale middleware, message catalogs (tj/ru), translated error keys | Код | RU/TJ error нишон дода мешавад |
| D10 | Frontend monorepo shell: `auth`, `api-client`, `i18n`, `permissions` packages + login screen + app shell | Код | Login → protected route |
| D11 | Docker Compose (web, worker, beat, pg, redis, minio) + `.env` намуна | Infra | `docker compose up` кор мекунад |
| D12 | CI pipeline (lint, type-check, test, migration-check, build image) | Infra | PR gate сабз |
| D13 | Seed/bootstrap command (`create_tenant`, `bootstrap_admin`) | Код | CLI ба tenant+admin месозад |
| D14 | Foundation runbook (README дар `10-infrastructure`) | Ҳуҷҷат | нав dev < 30 дақ setup |

---

## 6. Database changes (Тағйироти базаи маълумот)

> Пурраи модел → [data-model-overview](../05-data/data-model-overview.md); invariants → [invariants](../05-data/invariants.md). Инҷо танҳо ҷадвалҳои Foundation.

**Умумӣ (ба ҳама ҷадвалҳои tenant-scoped татбиқ):**
- `id` UUID (pk) · `company_id` UUID FK→company (NOT NULL, ба ҷуз `company`, `user` худ) · `created_at`, `updated_at` (tz-aware) · `created_by_id`, `updated_by_id` (nullable FK→user) · `is_deleted` bool (soft-delete, default false) · `row_version` int (optimistic locking, [concurrency](../06-api/concurrency.md)).

**Ҷадвалҳои асосии марҳила:**

| Table | Майдонҳои калидӣ | Эзоҳ |
|-------|------------------|------|
| `company` | `id`, `name`, `legal_name`, `slug` (unique), `status` (enum), `default_currency` (`TJS`\|`USD`), `default_locale` (`tg`\|`ru`), `created_at` | Tenant root. **Бе `company_id`** (худаш root). |
| `user` | `id`, `email` (nullable), `username` (nullable), `phone` (nullable), `password_hash`, `is_active`, `totp_secret` (nullable, enc), `last_login_at` | **Global** (метавонад узви якчанд company бошад). Бе `company_id`. |
| `membership` | `id`, `user_id` FK, `company_id` FK, `status` (enum), `invited_by_id`, `invited_at`, `accepted_at` | Пайванди User↔Company. Unique(`user_id`,`company_id`). |
| `role` | `id`, `company_id`, `key`, `name`, `is_system` bool | Роль дар доираи tenant (+ system-role template). |
| `membership_role` | `membership_id`, `role_id`, `scope_type` (enum), `scope_id` (nullable) | Роль бо scope ба узвият дода мешавад. |
| `permission` | `key` (`domain.action`), `description` | Каталоги статикӣ (seeded). Ниг. OQ-F2. |
| `role_permission` | `role_id`, `permission_key` | Роль → permission-ҳо. |
| `refresh_token` | `id`, `user_id`, `company_id` (nullable), `jti`, `device_id`, `issued_at`, `expires_at`, `revoked_at`, `rotated_from` | Refresh rotation + device/session mgmt. |
| `audit_log` | ниг. поён | **Append-only**, insert-only. |

**`audit_log` (append-only, ledger-like):**

```text
id, company_id, actor_user_id, actor_role, branch_id(null),
action(domain.action), entity_type, entity_id,
old_json(jsonb), new_json(jsonb), reason(text null),
request_id, ip, user_agent, source(enum: web|api|system|import),
created_at(tz)
```
- **Бе UPDATE/DELETE** — фақат INSERT (enforce дар DB grant + code); ниг. [audit-policy](../08-security/audit-policy.md).

**Enum-ҳо (state):**
- `company.status`: `active` · `suspended` · `archived`
- `membership.status`: `invited` · `active` · `suspended` · `revoked`
- `scope_type`: `company` · `branch` · `project` · `own`

**Индексҳои муҳим (детал → [indexing-strategy](../05-data/indexing-strategy.md)):**
- Ҳар tenant-table: composite index `(company_id, <query cols>)` — **company_id ҳамеша префикс**.
- `membership (user_id, company_id)` unique · `refresh_token (jti)` unique, `(user_id, expires_at)`.
- `audit_log (company_id, created_at)`, `(company_id, entity_type, entity_id)`.

**Миграцияҳо:** Django migrations; forward-only, `makemigrations --check` дар CI; стратегия → [migration-strategy](../05-data/migration-strategy.md). Cross-tenant leakage-и schema бояд ғайриимкон бошад (`company_id` NOT NULL constraint + guard).

---

## 7. APIs

> Каталоги пурра → [endpoint-catalog](../06-api/endpoint-catalog.md); принсипҳо → [api-principles](../06-api/api-principles.md). Инҷо танҳо endpoint-ҳои Foundation. Ҳама зери `/api/v1/`.

**AuthN / Session:**

| Метод | Path | Тавзеҳ | Auth |
|-------|------|--------|------|
| POST | `/auth/login` | email/username+password → access+refresh | public |
| POST | `/auth/token/refresh` | rotation (old jti revoke) | refresh |
| POST | `/auth/logout` | revoke refresh (device) | bearer |
| POST | `/auth/totp/setup` · `/auth/totp/verify` | optional TOTP | bearer |
| GET | `/auth/me` | user + memberships + active tenant | bearer |
| POST | `/auth/switch-company` | tenant-и фаъолро иваз мекунад | bearer |

**Company / Membership:**

| Метод | Path | Тавзеҳ | Permission |
|-------|------|--------|-----------|
| POST | `/companies` | Company сохтан (super-admin/provision) | super-admin |
| GET/PATCH | `/companies/{id}` | дидан/таҳрир | `company.read`/`company.update` |
| POST | `/memberships/invite` | даъвати корбар (email) | `membership.invite` |
| POST | `/memberships/accept` | қабули даъват (token) | public+token |
| GET | `/memberships` | рӯйхати аъзои tenant | `membership.read` |
| PATCH | `/memberships/{id}` | suspend/revoke/role | `membership.update` |

**RBAC:**

| Метод | Path | Тавзеҳ | Permission |
|-------|------|--------|-----------|
| GET | `/roles` · POST `/roles` | рӯйхат/сохтани роль | `role.read`/`role.create` |
| PATCH | `/roles/{id}` | таҳрири permission-ҳо | `role.update` |
| GET | `/permissions` | каталоги permission (static) | `role.read` |

**Platform:**

| Метод | Path | Тавзеҳ |
|-------|------|--------|
| GET | `/health` / `/health/ready` | liveness/readiness (public) |
| GET | `/schema` · `/docs` | OpenAPI + Swagger UI |
| GET | `/audit-logs` | (read-only) бо scope+permission `audit.read` |

**Стандартҳои муштарак (ба ҳама татбиқ):**
- **Error envelope** — [errors](../06-api/errors.md):
```json
{ "error": { "code": "validation_error", "message": "…",
  "details": [{"field":"email","code":"required"}],
  "request_id": "req_…" } }
```
- **Pagination** — cursor/offset, [pagination-filtering](../06-api/pagination-filtering.md).
- **Idempotency-Key** header барои POST-и unsafe-repeatable (invite, company create) — [idempotency](../06-api/idempotency.md).
- **Optimistic locking** `row_version` (If-Match/`version`) барои PATCH — [concurrency](../06-api/concurrency.md).
- **Tenant scoping:** active company аз JWT claim + `switch-company`; ҳар query автоматӣ scoped (middleware). Клиент `company_id`-ро дар body фиристода наметавонад дар tenant дигар.

**Events (бароварда мешаванд, [event-architecture](../04-architecture/event-architecture.md)):** `company.created`, `membership.invited`, `membership.accepted`, `membership.revoked`, `role.updated`, `auth.login_failed`. (delivery adapter — баъдтар.)

---

## 8. Screens (Экранҳо)

> Каталоги пурра → [screens-catalog](../09-frontend/screens-catalog.md); архитектура → [frontend-architecture](../09-frontend/frontend-architecture.md). Foundation танҳо shell + auth + admin-минимум.

| Экран | App | Тавзеҳ |
|-------|-----|--------|
| **Login** | web-dashboard | email/username+password, error-и локализатсияшуда, TOTP challenge |
| **TOTP setup** | web-dashboard | QR + verify (optional) |
| **App shell** | web-dashboard | sidebar/topbar, company switcher, locale switcher (TJ/RU), logout |
| **Company profile** | web-dashboard | дидан/таҳрири маълумоти ширкат (permissioned) |
| **Members list + Invite** | web-dashboard | рӯйхати аъзо, даъват, suspend/revoke, таъини роль |
| **Roles & permissions** | web-dashboard | сохтани роль, tick-и permission (`domain.action`) |
| **Audit log viewer** | web-dashboard | read-only, filter аз рӯи actor/action/entity (permissioned) |
| **403 / Not-authorized** | shared ui | вақте permission нест |

**Frontend packages (Foundation):** `auth` (JWT store, refresh, guard), `api-client` (fetcher + error envelope parse + idempotency), `permissions` (`can('domain.action', scope)` hook/HOC — UI бояд ҳамон permission-ро, ки backend enforce мекунад, риоя кунад), `i18n` (TJ/RU), `ui` (shell components). Ниг. [permissions-ui](../09-frontend/permissions-ui.md).

---

## 9. Security (Амният)

> Пурра → [security-overview](../08-security/security-overview.md). Foundation амнияти зерсохтро таъмин мекунад.

- **Tenant isolation (критикӣ):** ҳар query tenant-scoped; cross-tenant read/write = **CRITICAL bug**. Enforce дар се қабат: (1) middleware active-company, (2) `TenantScopedManager` default queryset, (3) DB `company_id` NOT NULL + object-level check дар DRF. Threat → [threat-model](../08-security/threat-model.md) (агар мавҷуд), [data-protection](../08-security/data-protection.md).
- **AuthN:** password → Argon2/bcrypt hash; JWT access short-lived (≈15 дақ), refresh rotation + reuse-detection (revoke chain); TOTP optional. Ниг. [authentication-security](../08-security/authentication-security.md).
- **AuthZ:** default-deny; permission `domain.action` + scope; object-level check ҳатман (НЕ фақат view-level). Ниг. [authorization](../06-api/authorization.md).
- **Audit:** append-only, ҳар mutation + login/logout/failed-login; reason барои амалҳои ҳассос. [audit-policy](../08-security/audit-policy.md).
- **Secrets:** аз env/secret-manager; ҳеҷ гоҳ дар код/repo. [environments](../10-infrastructure/environments.md).
- **Transport:** TLS ҳатман; secure cookie / bearer; CORS whitelist per app.
- **Input:** DRF serializer validation; rate-limit ба `/auth/login` (brute-force guard) + lockout.
- **Files (placeholder):** private bucket + signed URL, authorization ПЕШ аз signing — [file-security](../08-security/file-security.md).

---

## 10. Tests (Санҷишҳо)

> Стратегия → `11-quality/` (дар таҳия). Foundation-ро тест-ҳои зерин пӯшонанд:

**Ҳатмӣ (gate):**
1. **Tenant isolation test** — корбари Company A ба ресурси Company B дастрасӣ надорад (list, get, patch → 404/403). Ин тест наметавонад дар CI сурх шавад.
2. **RBAC matrix test** — параметрӣ болои [permissions-matrix](../02-product/permissions-matrix.md): роль × endpoint → allow/deny.
3. **AuthN flow** — login, refresh rotation, reuse-detection, logout, TOTP.
4. **Audit test** — ҳар mutation як `audit_log` row-и дуруст (old/new/actor/request_id) месозад; UPDATE/DELETE-и audit_log fail мешавад.
5. **API contract test** — error envelope, pagination, idempotency (такрори Idempotency-Key → ҳамон натиҷа), optimistic-lock conflict → 409.
6. **i18n test** — Accept-Language `tg`/`ru` → error-и тарҷумашуда.
7. **Migration check** — `makemigrations --check` тоза; forward migration аз холӣ.

**Сатҳҳо:** unit (managers, permission resolver, tenant middleware) · integration (DRF API + PG) · e2e-smoke frontend (login → protected route). Coverage-и минималии blocking барои `common`/`iam`/`accounts` — Assumption OQ-F5 (порог).

---

## 11. Acceptance criteria (Меъёрҳои қабул)

Марҳила **қабул** мешавад, агар ҳама зерин рост бошанд:

- [ ] `docker compose up` → web+worker+beat+pg+redis+minio солиманд (health сабз).
- [ ] `bootstrap` command як Company + super-admin месозад; login кор мекунад.
- [ ] Даъват → accept → корбари нав ба **танҳо ҳамон tenant** дастрас.
- [ ] Корбари Company A **ҳеҷ** ресурси Company B-ро дида/тағйир дода наметавонад (тести isolation сабз).
- [ ] Роль+permission+scope ҳам дар API ҳам дар UI риоя мешавад (RBAC matrix сабз).
- [ ] Ҳар mutation → як `audit_log` row; audit UPDATE/DELETE ғайриимкон.
- [ ] `/api/v1/schema` + Swagger дастрас; error envelope/pagination/idempotency мутобиқи [errors](../06-api/errors.md)/[api-principles](../06-api/api-principles.md).
- [ ] TJ/RU: error ва UI ду забон.
- [ ] CI: lint+type+test+migration-check+build → сабз дар PR.
- [ ] Refresh rotation + reuse-detection тестшуда.
- [ ] Foundation runbook: нав dev < 30 дақ setup (тасдиқшуда).

---

## 12. Risks (Хатарҳо) & Open Questions

Ҳар қарор бо **rationale / trade-off / risk / alternative**:

| # | Қарор/Хатар | Rationale | Trade-off | Risk | Alternative |
|---|-------------|-----------|-----------|------|-------------|
| R1 | **Shared DB + shared schema** | Арзон, оддии operation, migration ягона ([../DECISIONS.md](../DECISIONS.md)) | Isolation дар код (НЕ DB physical) | Cross-tenant leak = critical; "noisy neighbor" | Schema-per-tenant / DB-per-tenant (мураккабии operation ↑) |
| R2 | **Modular monolith** | Team хурд, deploy оддӣ | Coupling агар dependency rule вайрон шавад | "distributed monolith" агар нодуруст ҷудо шавад | Microservices (over-engineering ҳоло) |
| R3 | **JWT + refresh rotation** | Stateless scale, mobile-ready | Revoke мураккаб (blacklist/rotation) | Token theft агар rotation нодуруст | Server-side session (state ↑) |
| R4 | **Foundation-first (ягон feature)** | Пойдевори устувор, camp-ро зуд nasozad | Deliverable-и "намоён" барои business нест | Stakeholder impatience | Vertical slice (feature+infra якҷоя — риски inconsistency) |
| R5 | **Static permission catalog (код)** | Оддӣ, type-safe, versioned | Тағйир → deploy | Custom permission per-tenant душвор | DB-driven permissions (flexibility ↑, мураккабӣ ↑) → **OQ-F2** |

**Open Questions (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):**
- **OQ-F1:** Custom roles per-tenant дар Phase 1, ё танҳо system-role templates? (пешниҳод: system templates + edit баъдтар).
- **OQ-F2:** Permission storage — static enum vs DB rows (ниг. R5).
- **OQ-F3:** Customer Portal (phone+OTP) — model placeholder кофист ё flow-и пурра лозим?
- **OQ-F4:** SSO/SAML/SCIM — Phase 1 берун; кай лозим?
- **OQ-F5:** Порог-и минималии test-coverage барои blocking gate.
- **OQ-F6:** `switch-company` — active tenant дар JWT claim ё header/session?

**Фарзияҳо (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md)):** UUID pk барои ҳама; soft-delete глобалӣ; single-region deploy дар Phase 1; email-и SMTP-и оддӣ барои invite (провайдер баъдтар).

---

## 13. Definition of Done (Таърифи "Тайёр")

Марҳила **DONE** аст, агар:

1. **Ҳамаи Acceptance criteria (§11)** сабз ва тасдиқшуда.
2. **Код:** ҳамаи D1–D14 merge; dependency rule ([modular-monolith](../04-architecture/modular-monolith.md)) вайрон нашуда (import-linter/CI check).
3. **Тестҳо:** §10-и ҳатмӣ сабз; isolation + RBAC + audit тестҳо дар CI blocking.
4. **Амният:** security-checklist-и Foundation ([security-checklist](../08-security/security-checklist.md)) гузашт; ягон cross-tenant/authz gap кушода нест.
5. **Ҳуҷҷат:** OpenAPI up-to-date; runbook нашршуда; ADR-ҳои марбут дар [../14-decisions/](../14-decisions/); OPEN_QUESTIONS навсозишуда.
6. **Infra:** CI/CD → staging deploy автоматӣ; rollback тестшуда ([backup-restore](../10-infrastructure/backup-restore.md)).
7. **i18n:** ягон hard-coded user-facing string; TJ+RU catalog пурра барои Foundation.
8. **Handoff:** нав engineer < 30 дақ setup; демо: tenant → invite → login → RBAC → audit → tenant-switch.

---

### Марҳилаҳои хурд (Sub-releases / инкрементҳо)

Foundation ба 5 релизи хурд ҷудо мешавад, ҳар кадом **demoable ва testable**:

| Релиз | Ном | Дар бар мегирад (S/D) | "Демо" |
|-------|-----|------------------------|--------|
| **F.0** | *Dev bootstrap* | S9, S7 (skeleton) · D11,D12,D8 · `common` (D1) | `docker compose up`; `/health` + Swagger; CI сабз |
| **F.1** | *Tenant + Accounts* | S1,S2 · D2,D3,D13 | bootstrap tenant+admin; login (bez RBAC); `/auth/me` |
| **F.2** | *AuthN complete* | S3 · refresh rotation, TOTP, logout, switch-company | rotation+reuse-detection; TOTP; tenant switch |
| **F.3** | *RBAC + Isolation* | S4,S5 · D4,D5 · roles/permissions/members screens | isolation test сабз; RBAC matrix; member invite→role |
| **F.4** | *Audit + i18n + polish* | S6,S8 · D6,D9,D10,D14 | audit viewer; TJ/RU switch; runbook; ҳама AC сабз |

> Тартиб қатъӣ: F.0 → F.4. F.3-ро наметавон пеш аз F.2 намоиш дод (RBAC ба AuthN вобаста). Ҳар релиз бояд CI-gate-и худро (isolation аз F.3, audit аз F.4) сабз гузаронад.

---

*Навбатӣ: [Phase 2 — Core domains](./mvp.md) (Properties→Chessboard→CRM→Bookings→Contracts→Payments). Роҳнамои умумии roadmap: [../README.md](../README.md).*
