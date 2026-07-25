# BuildHub Backend (Django modular monolith)

Phase 1 Foundation. Python 3.11 · Django 5.1 · DRF · Channels · Celery · PostgreSQL · Redis · MinIO.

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
  notifications/   Notification + preferences + Celery delivery + WS consumer
  health/          liveness/readiness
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
