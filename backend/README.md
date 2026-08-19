# BuildHub Backend (Django modular monolith)

Python 3.11 · Django 5.2.16 · DRF 3.16.1 · Channels · Celery · PostgreSQL · Redis · MinIO.
Versions are pinned in `requirements/base.txt` (Django 5.2 is the LTS line; the 5.1 → 5.2.16
upgrade closed six CVEs — see `docs/PHASE_18_SECURITY_AUDIT_TJ.md` §2.1).

29 apps, 353 models, 113 migrations, 257 test files.

## Layout

```
config/            settings (base/local/test/production), urls, asgi, wsgi, celery
apps/
  common/          base models, tenant managers, middleware, error envelope, idempotency, utils
  accounts/        custom User (email identity)
  companies/       Company (tenant) + Branch + provisioning
  subscriptions/   Plan + Subscription foundation
  memberships/     Membership + Invitation + services
  permissions/     Role/Permission/RolePermission/MembershipRole/MembershipScope + authz + seeding
  audit/           append-only AuditEvent + service
  authentication/  JWT rotation + sessions + OTP + TOTP + channels auth
  files/           FileObject + S3/MinIO storage abstraction
  notifications/   Notification + preferences + consent + channels + Celery delivery + WS consumer
  health/          liveness/readiness
  projects, properties, reservations    property inventory (Phase 2)
  crm, public_site                      sales CRM + tenant public website (Phase 3-4)
  construction                          WBS, schedule, progress, inspections, defects (Phase 5)
  procurement, warehouse, equipment     supply chain and stock ledger (Phase 6)
  finance                               estimates, budgets, contracts, costs, invoices (Phase 7)
  workforce                             workers, org chart, assignments, attendance, safety (Phase 8)
  portal                                buyer accounts, installments, handover, warranty (Phase 9)
  executive                             KPIs, portfolio, project health, risks, alerts (Phase 10)
  platform_admin                        cross-tenant super-admin console (Phase 11)
  integrations                          API keys, webhooks, event catalog, external API (Phase 12)
  documents                             single document registry + approvals (Phase 13)
  field                                 offline-first field API for the Field PWA (Phase 15)
  compliance                            GDPR data export + account deletion (Phase 17)
tests/             cross-cutting test suite (isolation, permissions, security, api)
```

## Architecture rules (enforced)

- **Tenant isolation**: every tenant-owned model extends `TenantOwnedModel` (has `company_id`);
  API querysets scope via `TenantScopedViewSetMixin` → `Model.objects.for_company(company)`.
  Cross-tenant access returns **404** (not 403). See `apps/common/tenancy.py`, `apps/common/mixins.py`.
- **Dependency rule**: domains depend on `common` + downward; cross-domain via services/events only.
- **Money**: `Decimal` (`apps/common/utils/money.py`), never float.
- **Audit**: append-only (`apps/audit`), immutable at model level; sensitive values masked.

## Commands

```bash
python manage.py migrate
python manage.py seed_foundation [--demo]
python manage.py createsuperuser
python manage.py runserver              # HTTP
daphne config.asgi:application          # HTTP + WebSocket
celery -A config worker -l info
celery -A config beat -l info
pytest --cov=apps
ruff check . && ruff format --check .
python manage.py spectacular --file openapi.yaml --validate
```

## Settings

`config.settings.local` (dev, SQLite fallback), `.test` (SQLite in-memory, eager Celery),
`.production` (fail-fast on missing secrets, strict cookies/HSTS, `TENANT_HEADER_TRUSTED=False`).

## API

Versioned under `/api/v1/`. Unified error envelope (`{error:{code,message,details,request_id}}`) —
see `apps/common/api/`. OpenAPI at `/api/schema/`, Swagger at `/api/docs/`.
