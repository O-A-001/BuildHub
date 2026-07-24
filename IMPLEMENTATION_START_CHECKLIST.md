# BuildHub — IMPLEMENTATION START CHECKLIST (Checklist барои оғози coding)

> Ин checklist-и амалӣ барои **оғози development-и Phase 1 (Foundation)** аст. Тартиб муҳим аст: боло → поён. Код дар ин ҳуҷҷат нест — танҳо қадамҳо. Пайванд: [12-roadmap/phase-1-foundation.md](12-roadmap/phase-1-foundation.md), [FIRST_30_DAYS_PLAN.md](FIRST_30_DAYS_PLAN.md).

## 0. Пеш аз кор (Prerequisites / Decisions)
- [ ] Ҷавоби ҳадди ақали open question-ҳои blocker хонда шуд: Q-003 (SMS), Q-007 (PDF), Q-010 (PII/retention TJ), Q-011 (pricing), Q-012 (discount threshold), Q-013 (custom roles) → [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md)
- [ ] Тим [GLOSSARY.md](GLOSSARY.md), [DECISIONS.md](DECISIONS.md), [00-vision/scope.md](00-vision/scope.md)-ро хондааст
- [ ] Скоуп-и MVP тасдиқ шуд → [12-roadmap/mvp.md](12-roadmap/mvp.md) (future аз MVP берун мемонад)

## 1. Repo & Monorepo
- [ ] Repo (git) ва стратегияи branch (trunk-based ё GitFlow) интихоб шуд
- [ ] Сохтор: `backend/` (Django) + `frontend/` (monorepo Next.js) → [09-frontend/app-structure.md](09-frontend/app-structure.md)
- [ ] Frontend monorepo tooling (pnpm + turborepo — Assumption) насб шуд; `packages/` ва `apps/` skeleton
- [ ] `.editorconfig`, `.gitignore`, `README` дар repo
- [ ] Pre-commit hooks (lint/format) — backend: ruff/black/isort; frontend: eslint/prettier

## 2. Backend skeleton (Django)
- [ ] Django project + маҷмӯи app-и домен мутобиқи [03-domains/](03-domains/) (аввал: `common`, `companies`, `accounts`, `memberships`, `permissions`, `audit`)
- [ ] Dependency rule сохторӣ таъмин шуд (домен танҳо ба `common`; cross-domain фақат service/event) → [04-architecture/modular-monolith.md](04-architecture/modular-monolith.md)
- [ ] Layering: `api/` (views/serializers) → `services/` → `selectors/` → `models/` → [04-architecture/component-architecture.md](04-architecture/component-architecture.md)
- [ ] `settings/` per-env (base/local/staging/prod) + 12-factor config → [10-infrastructure/configuration.md](10-infrastructure/configuration.md)

## 3. Multi-tenancy (CRITICAL — аввал ин)
- [ ] `Company` (Tenant) ва `Branch` model → [03-domains/companies.md](03-domains/companies.md)
- [ ] **Tenant middleware**: company-и ҷориро аз JWT/membership ба request-scoped context (contextvar) мегузорад → [04-architecture/data-isolation.md](04-architecture/data-isolation.md)
- [ ] **`TenantScopedManager`**: ҳама query автоматӣ бо `company_id` filter; base model бо `company_id`
- [ ] Тести isolation (аввалин тест!): корбари Company A ба маълумоти Company B дастрасӣ надорад → [11-quality/critical-scenarios.md](11-quality/critical-scenarios.md)
- [ ] Қоидаи review: ҳеҷ query бе tenant scope (cross-tenant = CRITICAL)

## 4. Base models & conventions
- [ ] Base model: `id` (UUID/bigint — қарори ADR-003/data-model), `company_id`, `created_at/updated_at`, `row_version` (optimistic lock), soft-delete → [05-data/data-model-overview.md](05-data/data-model-overview.md)
- [ ] **Append-only `audit_log`** + helper `record_audit(...)` → [14-decisions/ADR-010-audit-log.md](14-decisions/ADR-010-audit-log.md), [03-domains/audit.md](03-domains/audit.md)
- [ ] Money: `Decimal` currency-aware helper (TJS/USD), НЕ float → [05-data/invariants.md](05-data/invariants.md)
- [ ] Enum/status марказӣ дар `common` (Unit/Booking/... статусҳо)

## 5. Auth & AuthZ
- [ ] `User` (global) + `Membership` (user×company×role) → [03-domains/accounts-memberships.md](03-domains/accounts-memberships.md)
- [ ] JWT access+refresh бо rotation + refresh-reuse detection → [06-api/authentication.md](06-api/authentication.md), [14-decisions/ADR-007-authentication.md](14-decisions/ADR-007-authentication.md)
- [ ] Staff login (password + optional TOTP); Customer login (phone + OTP) — OTP пас аз тасдиқи Q-003/Q-004
- [ ] RBAC + scope: permission `domain.action`; DRF permission classes; object-level (company/branch/project/own) → [06-api/authorization.md](06-api/authorization.md), [02-product/permissions-matrix.md](02-product/permissions-matrix.md)
- [ ] IDOR guard: ҳама object-lookup бо `company_id`

## 6. API foundation
- [ ] Versioned router `/api/v1/` + drf-spectacular OpenAPI → [06-api/api-principles.md](06-api/api-principles.md)
- [ ] **Unified error envelope** + exception handler → [06-api/errors.md](06-api/errors.md)
- [ ] Pagination/filtering/sorting base → [06-api/pagination-filtering.md](06-api/pagination-filtering.md)
- [ ] `Idempotency-Key` middleware барои POST-ҳои хавфнок → [06-api/idempotency.md](06-api/idempotency.md)
- [ ] Optimistic locking (ETag/If-Match ё `row_version`) → [06-api/concurrency.md](06-api/concurrency.md)

## 7. Infra (dev)
- [ ] `docker-compose`: web, worker (Celery), beat, postgres, redis, minio, nginx → [10-infrastructure/docker-architecture.md](10-infrastructure/docker-architecture.md)
- [ ] Celery + Beat бо tenant-context propagation → [04-architecture/background-jobs.md](04-architecture/background-jobs.md)
- [ ] Redis (cache + broker + channel layer) → [04-architecture/caching.md](04-architecture/caching.md)
- [ ] MinIO bucket (private) + signed URL helper + authz пеш аз signing → [04-architecture/file-storage.md](04-architecture/file-storage.md)
- [ ] Аввалин `manage.py migrate`; стратегияи migration → [05-data/migration-strategy.md](05-data/migration-strategy.md)

## 8. CI/CD & Quality gates
- [ ] CI pipeline: lint → type → test → security-scan (dep) → build → [10-infrastructure/ci-cd.md](10-infrastructure/ci-cd.md)
- [ ] **Link-checker** барои ҳуҷҷатҳо дар CI (то линкҳо шикаста нашаванд)
- [ ] Test framework (pytest + factory) + аввалин тестҳо: tenant isolation, permission, state transition → [11-quality/testing-strategy.md](11-quality/testing-strategy.md)
- [ ] Definition of Done ба тим фаҳмонида шуд → [11-quality/definition-of-done.md](11-quality/definition-of-done.md)

## 9. Frontend foundation
- [ ] `packages/`: `types`, `api-client`, `auth`, `permissions`, `i18n`, `ui` skeleton → [09-frontend/frontend-architecture.md](09-frontend/frontend-architecture.md)
- [ ] `apps/web-dashboard` scaffold + login + protected route + permission gating → [09-frontend/permissions-ui.md](09-frontend/permissions-ui.md)
- [ ] i18n (tg/ru) setup → [02-product/localization.md](02-product/localization.md)
- [ ] Server state (TanStack Query) + error/loading pattern → [09-frontend/state-management.md](09-frontend/state-management.md)

## 10. Security baseline
- [ ] TLS/HTTPS, security headers, CORS, rate-limit → [08-security/security-checklist.md](08-security/security-checklist.md)
- [ ] Secrets аз env/secret-store, НЕ дар repo → [10-infrastructure/secrets.md](10-infrastructure/secrets.md)
- [ ] Backup-и dev DB + аввалин restore drill → [10-infrastructure/backup-restore.md](10-infrastructure/backup-restore.md)

---

### Тартиби тавсияшуда (кӯтоҳ)
`Repo → Django skeleton → **Tenant isolation + base models + audit** → Auth/JWT → RBAC → API envelope/idempotency → docker-compose/Celery/MinIO → CI + аввалин тестҳо → Frontend scaffold`.

> **Қоидаи тиллоӣ:** ҳеҷ feature-и домен пеш аз он ки **tenant isolation + audit + permission** кор кунад, оғоз нашавад. Инҳо таҳкурсианд.
