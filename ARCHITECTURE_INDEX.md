# BuildHub — ARCHITECTURE INDEX (Индекси навигатсия)

> Индекси пурраи пакети архитектура. Ҳамаи линкҳо relative ва тафтишшуда. Забон: тоҷикӣ (кириллӣ), истилоҳ англисӣ.
> Марказҳои **source of truth**: терминология → [GLOSSARY.md](GLOSSARY.md) · қарорҳо → [DECISIONS.md](DECISIONS.md) · фарзияҳо → [ASSUMPTIONS.md](ASSUMPTIONS.md) · саволҳо → [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).

## Навигатсия аз рӯи рол
- **Developer (оғози coding):** [IMPLEMENTATION_START_CHECKLIST.md](IMPLEMENTATION_START_CHECKLIST.md) · [FIRST_30_DAYS_PLAN.md](FIRST_30_DAYS_PLAN.md) · [12-roadmap/mvp.md](12-roadmap/mvp.md) · [05-data/entity-catalog.md](05-data/entity-catalog.md) · [06-api/endpoint-catalog.md](06-api/endpoint-catalog.md)
- **Architect:** [04-architecture/system-context.md](04-architecture/system-context.md) · [14-decisions/](14-decisions/) · [05-data/data-model-overview.md](05-data/data-model-overview.md)
- **Product/PM:** [00-vision/product-vision.md](00-vision/product-vision.md) · [02-product/product-map.md](02-product/product-map.md) · [12-roadmap/master-roadmap.md](12-roadmap/master-roadmap.md)
- **Security:** [08-security/threat-model.md](08-security/threat-model.md) · [08-security/tenant-isolation-security.md](08-security/tenant-isolation-security.md) · [03-domains/audit.md](03-domains/audit.md)

---

## Root (файлҳои асосӣ)
- [README.md](README.md) — Нуқтаи вуруд: тавсиф, конвенцияҳо, тартиби хониш
- [ARCHITECTURE_INDEX.md](ARCHITECTURE_INDEX.md) — Ҳамин файл — индекси пурраи навигатсия
- [GLOSSARY.md](GLOSSARY.md) — Луғати ягонаи истилоҳот (source of truth)
- [DECISIONS.md](DECISIONS.md) — Регистри ADR ва қарорҳои трансверсалӣ
- [ASSUMPTIONS.md](ASSUMPTIONS.md) — Фарзияҳои рақамгузоришуда (A-001..) ва NFR-и ибтидоӣ
- [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md) — Саволҳои ҳалношуда (Q-001..) ва blocker-ҳо
- [CHANGELOG.md](CHANGELOG.md) — Таърихи версияҳои ҳуҷҷат (Keep a Changelog)

## 00-vision/
*Vision — дурнамо ва скоуп*

- [00-vision/problem-statement.md](00-vision/problem-statement.md) — Дарди воқеии ширкатҳои сохтмонӣ
- [00-vision/product-principles.md](00-vision/product-principles.md) — Принсипҳои маҳсулот ва меъморӣ
- [00-vision/product-vision.md](00-vision/product-vision.md) — Дурнамо ва се марҳилаи маҳсулот
- [00-vision/scope.md](00-vision/scope.md) — MVP vs Later vs Future (in/out)
- [00-vision/success-metrics.md](00-vision/success-metrics.md) — Метрикаҳои муваффақият ва формула
- [00-vision/target-users.md](00-vision/target-users.md) — Персонаҳо ва бозори ҳадаф
- [00-vision/value-proposition.md](00-vision/value-proposition.md) — Арзиши пешниҳодӣ аз рӯи персона

## 01-research/
*Research — discovery ва бозор*

- [01-research/competitor-framework.md](01-research/competitor-framework.md) — Чаҳорчӯбаи таҳлили рақибон
- [01-research/discovery-plan.md](01-research/discovery-plan.md) — Нақшаи discovery ва гипотезаҳо
- [01-research/interview-questions.md](01-research/interview-questions.md) — Саволҳои интервю аз рӯи рол
- [01-research/market-assumptions.md](01-research/market-assumptions.md) — Фарзияҳои бозор (TJ/минтақа)
- [01-research/pilot-plan.md](01-research/pilot-plan.md) — Нақшаи пилот ва exit criteria

## 02-product/
*Product — модул, рол, permission, қоидаҳо*

- [02-product/business-rules.md](02-product/business-rules.md) — Қоидаҳои бизнес BR-001.. (source of truth)
- [02-product/localization.md](02-product/localization.md) — Стратегияи i18n (TJ/RU)
- [02-product/modules.md](02-product/modules.md) — Феҳристи модулҳо (MVP/future, вобастагӣ)
- [02-product/notification-matrix.md](02-product/notification-matrix.md) — Матрицаи огоҳинома (source of truth)
- [02-product/permissions-matrix.md](02-product/permissions-matrix.md) — Матрицаи Role×Permission (source of truth)
- [02-product/product-map.md](02-product/product-map.md) — Харитаи маҳсулот ва гурӯҳбандии модулҳо
- [02-product/reports-catalog.md](02-product/reports-catalog.md) — Каталоги ҳисобот ва метрика (source of truth)
- [02-product/user-journeys.md](02-product/user-journeys.md) — Journey-ҳои асосии корбарон
- [02-product/user-roles.md](02-product/user-roles.md) — Нақшҳо (source of truth барои roles)

## 03-domains/
*Domains — 24 домени backend*

- [03-domains/accounts-memberships.md](03-domains/accounts-memberships.md) — User, Membership, invite, session
- [03-domains/analytics.md](03-domains/analytics.md) — Read models, метрика, refresh
- [03-domains/approvals.md](03-domains/approvals.md) — Approval engine (умумӣ)
- [03-domains/audit.md](03-domains/audit.md) — Append-only audit_log (source of truth)
- [03-domains/bookings.md](03-domains/bookings.md) — Booking lifecycle, locking, expiry
- [03-domains/clients.md](03-domains/clients.md) — Client (шахс/ташкилот), Customer portal
- [03-domains/companies.md](03-domains/companies.md) — Company/Tenant, Branch, tenant lifecycle
- [03-domains/construction.md](03-domains/construction.md) — Stage/WorkPackage/Task/Progress/Issue
- [03-domains/contractors.md](03-domains/contractors.md) — Contractor, WP, payment basis, rating
- [03-domains/contracts.md](03-domains/contracts.md) — Contract, PDF, immutable snapshot
- [03-domains/crm.md](03-domains/crm.md) — Lead, pipeline, assignment, scoring
- [03-domains/documents.md](03-domains/documents.md) — Document Center, versioning, signed URL
- [03-domains/employees.md](03-domains/employees.md) — Employee, attendance, productivity
- [03-domains/finance.md](03-domains/finance.md) — Budget, Expense, cost center
- [03-domains/imports-exports.md](03-domains/imports-exports.md) — Import job, validate/preview/rollback
- [03-domains/notifications.md](03-domains/notifications.md) — Notification event/template/delivery
- [03-domains/payments.md](03-domains/payments.md) — PaymentPlan/Payment/Receipt/Refund, ledger
- [03-domains/procurement.md](03-domains/procurement.md) — PR→RFQ→PO→GRN→Invoice
- [03-domains/properties.md](03-domains/properties.md) — Project→Unit, pricing, chessboard
- [03-domains/subscriptions.md](03-domains/subscriptions.md) — Plan/Subscription, лимитҳо, billing
- [03-domains/suppliers.md](03-domains/suppliers.md) — Supplier profile, rating, debt
- [03-domains/support.md](03-domains/support.md) — Support ticket (customer+internal)
- [03-domains/tasks-daily-reports.md](03-domains/tasks-daily-reports.md) — Task ва DailyReport
- [03-domains/warehouses-inventory.md](03-domains/warehouses-inventory.md) — Warehouse, StockMovement, GRN

## 04-architecture/
*Architecture — система, tenancy, event, realtime*

- [04-architecture/background-jobs.md](04-architecture/background-jobs.md) — Celery/Beat ва tenant context
- [04-architecture/caching.md](04-architecture/caching.md) — Redis caching ва invalidation
- [04-architecture/component-architecture.md](04-architecture/component-architecture.md) — Layering дар Django app
- [04-architecture/container-architecture.md](04-architecture/container-architecture.md) — Container diagram ва масъулиятҳо
- [04-architecture/data-isolation.md](04-architecture/data-isolation.md) — Механизми tenant isolation (CRITICAL)
- [04-architecture/event-architecture.md](04-architecture/event-architecture.md) — Domain/integration events (source of truth)
- [04-architecture/file-storage.md](04-architecture/file-storage.md) — S3/MinIO ва signed URL
- [04-architecture/future-service-extraction.md](04-architecture/future-service-extraction.md) — Ҷудо кардани service дар оянда
- [04-architecture/integration-architecture.md](04-architecture/integration-architecture.md) — Интегратсияҳо (SMS/email/Telegram)
- [04-architecture/modular-monolith.md](04-architecture/modular-monolith.md) — Modular monolith ва dependency rule
- [04-architecture/multi-tenancy.md](04-architecture/multi-tenancy.md) — Муқоисаи моделҳои multi-tenancy
- [04-architecture/realtime-architecture.md](04-architecture/realtime-architecture.md) — Django Channels realtime
- [04-architecture/scalability.md](04-architecture/scalability.md) — Стратегияи миқёспазирӣ
- [04-architecture/search.md](04-architecture/search.md) — Postgres FTS/trigram search
- [04-architecture/system-context.md](04-architecture/system-context.md) — C4 System Context

## 05-data/
*Data — модел, invariant, transition, ER*

- [05-data/data-model-overview.md](05-data/data-model-overview.md) — Умумии data model ва PK/soft-delete
- [05-data/domain-diagrams/construction-inventory.mmd](05-data/domain-diagrams/construction-inventory.mmd) — ER: Construction+Inventory (Mermaid)
- [05-data/domain-diagrams/crm-payments.mmd](05-data/domain-diagrams/crm-payments.mmd) — ER: CRM+Payments (Mermaid)
- [05-data/entity-catalog.md](05-data/entity-catalog.md) — Феҳристи entity-ҳо (source of truth)
- [05-data/er-diagram.mmd](05-data/er-diagram.mmd) — ER diagram-и core (Mermaid)
- [05-data/indexing-strategy.md](05-data/indexing-strategy.md) — Стратегияи индексатсия
- [05-data/invariants.md](05-data/invariants.md) — Инвариантҳо INV-001.. (source of truth)
- [05-data/migration-strategy.md](05-data/migration-strategy.md) — Django migrations ва zero-downtime
- [05-data/relationships.md](05-data/relationships.md) — Муносибатҳо ва ON DELETE
- [05-data/retention-policy.md](05-data/retention-policy.md) — Сиёсати нигоҳдорӣ (retention)
- [05-data/status-transitions.md](05-data/status-transitions.md) — State machine-ҳо (source of truth)

## 06-api/
*API — принсип, endpoint, auth, error, idempotency*

- [06-api/api-examples.md](06-api/api-examples.md) — Мисолҳои request/response
- [06-api/api-principles.md](06-api/api-principles.md) — Принсипҳои REST API
- [06-api/authentication.md](06-api/authentication.md) — Auth API (JWT/OTP)
- [06-api/authorization.md](06-api/authorization.md) — AuthZ (RBAC+scope, IDOR prevention)
- [06-api/concurrency.md](06-api/concurrency.md) — Optimistic locking ва row lock
- [06-api/endpoint-catalog.md](06-api/endpoint-catalog.md) — Каталоги endpoint-ҳо (source of truth)
- [06-api/errors.md](06-api/errors.md) — Формати ягонаи хато (source of truth)
- [06-api/idempotency.md](06-api/idempotency.md) — Idempotency-Key
- [06-api/pagination-filtering.md](06-api/pagination-filtering.md) — Pagination/filtering/sorting
- [06-api/webhooks.md](06-api/webhooks.md) — Webhook-ҳо (HMAC, retry)
- [06-api/websocket-events.md](06-api/websocket-events.md) — Контракти WS event (source of truth)

## 07-workflows/
*Workflows — ҷараёнҳои асосии end-to-end*

- [07-workflows/booking-expiry.md](07-workflows/booking-expiry.md) — booking expiry
- [07-workflows/contract-signing.md](07-workflows/contract-signing.md) — contract signing
- [07-workflows/customer-support.md](07-workflows/customer-support.md) — customer support
- [07-workflows/daily-report.md](07-workflows/daily-report.md) — daily report
- [07-workflows/discount-approval.md](07-workflows/discount-approval.md) — discount approval
- [07-workflows/handover-warranty.md](07-workflows/handover-warranty.md) — handover warranty
- [07-workflows/lead-to-sale.md](07-workflows/lead-to-sale.md) — lead to sale
- [07-workflows/material-request.md](07-workflows/material-request.md) — material request
- [07-workflows/payment-processing.md](07-workflows/payment-processing.md) — payment processing
- [07-workflows/procurement.md](07-workflows/procurement.md) — procurement
- [07-workflows/project-progress.md](07-workflows/project-progress.md) — project progress
- [07-workflows/stock-movement.md](07-workflows/stock-movement.md) — stock movement
- [07-workflows/unit-booking.md](07-workflows/unit-booking.md) — unit booking

## 08-security/
*Security — threat model, isolation, audit*

- [08-security/audit-policy.md](08-security/audit-policy.md) — Сиёсати audit ҳамчун контрол
- [08-security/authentication-security.md](08-security/authentication-security.md) — Амнияти OTP/JWT/session
- [08-security/authorization-security.md](08-security/authorization-security.md) — Broken access control/IDOR
- [08-security/data-protection.md](08-security/data-protection.md) — PII, encryption, secrets
- [08-security/file-security.md](08-security/file-security.md) — Амнияти upload/signed URL
- [08-security/incident-response.md](08-security/incident-response.md) — Ҷавоб ба ҳодиса (IR)
- [08-security/security-checklist.md](08-security/security-checklist.md) — Checklist пеш аз prod
- [08-security/security-overview.md](08-security/security-overview.md) — Умумии амният ва феҳрист
- [08-security/tenant-isolation-security.md](08-security/tenant-isolation-security.md) — Изоляцияи tenant ҳамчун CRITICAL
- [08-security/threat-model.md](08-security/threat-model.md) — Модели таҳдид (source of truth)

## 09-frontend/
*Frontend — apps, design system, chessboard UI*

- [09-frontend/accessibility.md](09-frontend/accessibility.md) — Дастрасӣ (a11y, WCAG)
- [09-frontend/app-structure.md](09-frontend/app-structure.md) — Сохтори apps/packages
- [09-frontend/chessboard-ui.md](09-frontend/chessboard-ui.md) — UI-и шахматка (chessboard)
- [09-frontend/design-system.md](09-frontend/design-system.md) — Design system ва tokens
- [09-frontend/forms-validation.md](09-frontend/forms-validation.md) — Forms ва validation (zod)
- [09-frontend/frontend-architecture.md](09-frontend/frontend-architecture.md) — Меъмории Next.js monorepo
- [09-frontend/permissions-ui.md](09-frontend/permissions-ui.md) — Permission gating дар UI
- [09-frontend/responsive-strategy.md](09-frontend/responsive-strategy.md) — Responsive ва mobile-web
- [09-frontend/routes.md](09-frontend/routes.md) — Route/layout/navigation
- [09-frontend/screens-catalog.md](09-frontend/screens-catalog.md) — Феҳристи экранҳо
- [09-frontend/state-management.md](09-frontend/state-management.md) — Server/client state, WS

## 10-infrastructure/
*Infrastructure — docker, deploy, backup, monitoring*

- [10-infrastructure/alerting.md](10-infrastructure/alerting.md) — Alert threshold-ҳо
- [10-infrastructure/backup-restore.md](10-infrastructure/backup-restore.md) — Backup ва restore drill
- [10-infrastructure/ci-cd.md](10-infrastructure/ci-cd.md) — CI/CD pipeline
- [10-infrastructure/configuration.md](10-infrastructure/configuration.md) — Config ва env vars (12-factor)
- [10-infrastructure/deployment.md](10-infrastructure/deployment.md) — Deploy ва zero/low-downtime
- [10-infrastructure/disaster-recovery.md](10-infrastructure/disaster-recovery.md) — Барқарорсозии офат (DR)
- [10-infrastructure/docker-architecture.md](10-infrastructure/docker-architecture.md) — Container-ҳо ва docker-compose
- [10-infrastructure/environments.md](10-infrastructure/environments.md) — Муҳитҳо (local/dev/staging/prod)
- [10-infrastructure/logging.md](10-infrastructure/logging.md) — Structured logging ва PII redaction
- [10-infrastructure/monitoring.md](10-infrastructure/monitoring.md) — Metrics ва мониторинг
- [10-infrastructure/production-readiness.md](10-infrastructure/production-readiness.md) — Омодагӣ ба production
- [10-infrastructure/secrets.md](10-infrastructure/secrets.md) — Идоракунии secret-ҳо

## 11-quality/
*Quality — тест, DoD, сценарияҳои критикӣ*

- [11-quality/backup-restore-testing.md](11-quality/backup-restore-testing.md) — Тести backup/restore
- [11-quality/critical-scenarios.md](11-quality/critical-scenarios.md) — Сценарияҳои критикӣ ва тест
- [11-quality/definition-of-done.md](11-quality/definition-of-done.md) — Definition of Done (DoD)
- [11-quality/migration-testing.md](11-quality/migration-testing.md) — Тести миграция
- [11-quality/performance-testing.md](11-quality/performance-testing.md) — Тести performance/load
- [11-quality/security-testing.md](11-quality/security-testing.md) — Тести амният
- [11-quality/test-matrix.md](11-quality/test-matrix.md) — Матрицаи domain×test type
- [11-quality/testing-strategy.md](11-quality/testing-strategy.md) — Стратегияи тест (pyramid)

## 12-roadmap/
*Roadmap — MVP ва Phase 0..12*

- [12-roadmap/master-roadmap.md](12-roadmap/master-roadmap.md) — Roadmap-и умумӣ Phase 0..12
- [12-roadmap/mvp.md](12-roadmap/mvp.md) — Скоуп ва acceptance-и MVP
- [12-roadmap/phase-0-discovery.md](12-roadmap/phase-0-discovery.md) — phase 0 discovery
- [12-roadmap/phase-1-foundation.md](12-roadmap/phase-1-foundation.md) — phase 1 foundation
- [12-roadmap/phase-10-analytics-mobile.md](12-roadmap/phase-10-analytics-mobile.md) — phase 10 analytics mobile
- [12-roadmap/phase-11-ai.md](12-roadmap/phase-11-ai.md) — phase 11 ai
- [12-roadmap/phase-12-ecosystem.md](12-roadmap/phase-12-ecosystem.md) — phase 12 ecosystem
- [12-roadmap/phase-2-properties.md](12-roadmap/phase-2-properties.md) — phase 2 properties
- [12-roadmap/phase-3-crm.md](12-roadmap/phase-3-crm.md) — phase 3 crm
- [12-roadmap/phase-4-booking.md](12-roadmap/phase-4-booking.md) — phase 4 booking
- [12-roadmap/phase-5-contracts-payments.md](12-roadmap/phase-5-contracts-payments.md) — phase 5 contracts payments
- [12-roadmap/phase-6-public-client.md](12-roadmap/phase-6-public-client.md) — phase 6 public client
- [12-roadmap/phase-7-construction.md](12-roadmap/phase-7-construction.md) — phase 7 construction
- [12-roadmap/phase-8-warehouse-procurement.md](12-roadmap/phase-8-warehouse-procurement.md) — phase 8 warehouse procurement
- [12-roadmap/phase-9-workforce.md](12-roadmap/phase-9-workforce.md) — phase 9 workforce

## 13-future/
*Future — mobile, AI, ecosystem (implementation НЕ)*

- [13-future/ai-architecture.md](13-future/ai-architecture.md) — Меъмории AI (permission-aware RAG, future)
- [13-future/ecosystem-boundaries.md](13-future/ecosystem-boundaries.md) — Сарҳадҳои ecosystem
- [13-future/equipment-rental.md](13-future/equipment-rental.md) — Иҷораи техника (future)
- [13-future/experts-crews.md](13-future/experts-crews.md) — Бозори мутахассис/бригада (future)
- [13-future/insurance.md](13-future/insurance.md) — Суғурта (future)
- [13-future/marketplace.md](13-future/marketplace.md) — Material marketplace (future)
- [13-future/mobile-architecture.md](13-future/mobile-architecture.md) — Меъмории mobile (Flutter, future)
- [13-future/mortgage-banks.md](13-future/mortgage-banks.md) — Банк/ипотека (future)
- [13-future/suppliers.md](13-future/suppliers.md) — Supplier/vendor portal (future)

## 14-decisions/
*Decisions — ADR-001..010*

- [14-decisions/ADR-001-modular-monolith.md](14-decisions/ADR-001-modular-monolith.md) — ADR-001 Modular Monolith
- [14-decisions/ADR-002-multi-tenancy.md](14-decisions/ADR-002-multi-tenancy.md) — ADR-002 Multi-tenancy shared schema
- [14-decisions/ADR-003-postgresql.md](14-decisions/ADR-003-postgresql.md) — ADR-003 PostgreSQL
- [14-decisions/ADR-004-django-drf.md](14-decisions/ADR-004-django-drf.md) — ADR-004 Django + DRF
- [14-decisions/ADR-005-nextjs.md](14-decisions/ADR-005-nextjs.md) — ADR-005 Next.js monorepo
- [14-decisions/ADR-006-object-storage.md](14-decisions/ADR-006-object-storage.md) — ADR-006 S3/MinIO object storage
- [14-decisions/ADR-007-authentication.md](14-decisions/ADR-007-authentication.md) — ADR-007 JWT + OTP auth
- [14-decisions/ADR-008-background-jobs.md](14-decisions/ADR-008-background-jobs.md) — ADR-008 Celery + Redis
- [14-decisions/ADR-009-realtime.md](14-decisions/ADR-009-realtime.md) — ADR-009 Django Channels
- [14-decisions/ADR-010-audit-log.md](14-decisions/ADR-010-audit-log.md) — ADR-010 Append-only audit

## diagrams/
*Diagrams — Mermaid (C4, state, flow)*

- [diagrams/booking-state.mmd](diagrams/booking-state.mmd) — Booking state machine (Mermaid)
- [diagrams/containers.mmd](diagrams/containers.mmd) — Container diagram (Mermaid)
- [diagrams/contract-state.mmd](diagrams/contract-state.mmd) — Contract state machine (Mermaid)
- [diagrams/deployment.mmd](diagrams/deployment.mmd) — Deployment diagram (Mermaid)
- [diagrams/lead-to-sale.mmd](diagrams/lead-to-sale.mmd) — Lead to Sale sequence (Mermaid)
- [diagrams/modules.mmd](diagrams/modules.mmd) — Module dependency (Mermaid)
- [diagrams/payment-flow.mmd](diagrams/payment-flow.mmd) — Payment flow (Mermaid)
- [diagrams/procurement-flow.mmd](diagrams/procurement-flow.mmd) — Procurement flow (Mermaid)
- [diagrams/system-context.mmd](diagrams/system-context.mmd) — C4 System Context (Mermaid)
- [diagrams/tenant-isolation.mmd](diagrams/tenant-isolation.mmd) — Tenant isolation flow (Mermaid)
- [diagrams/unit-state.mmd](diagrams/unit-state.mmd) — Unit state machine (Mermaid)

---

**Ҳамагӣ дар индекс:** 188 файл дар 17 гурӯҳ. Гузориши пурра → [ARCHITECTURE_COMPLETION_REPORT.md](ARCHITECTURE_COMPLETION_REPORT.md); валидатсия → [ARCHITECTURE_VALIDATION.md](ARCHITECTURE_VALIDATION.md).
