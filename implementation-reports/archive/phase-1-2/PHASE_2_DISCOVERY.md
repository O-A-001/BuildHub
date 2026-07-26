# PHASE 2 — DISCOVERY (Property Inventory)

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

> Санаи: 2026-07-25 · Branch: `feat/phase-2-property-inventory` (аз `main` пас аз merge-и Phase 1). Ин ҳуҷҷат foundation-и мавҷударо сабт мекунад ва нақшаи implementation-и Phase 2-ро муайян мекунад. Ҳеҷ модел/utility такрор сохта намешавад — фақат foundation-и Phase 1 васеъ мешавад.

## 1. Base model-ҳои мавҷуда (`apps/common/models.py`) — истифода мешаванд
- `UUIDModel` — UUID primary key (public-safe).
- `TimeStampedModel` — `created_at`/`updated_at`.
- `SoftDeleteModel` — `deleted_at`/`deleted_by`; `.objects` (alive), `.all_objects`; `soft_delete(by=)`, `restore()`, `hard_delete()`.
- `VersionedModel` — `row_version` (default 1) + `bump_version()` → **optimistic locking**.
- `TenantOwnedModel(UUIDModel, TimeStampedModel, SoftDeleteModel)` — `company` FK (CASCADE), `.objects = TenantManager` (auto hides deleted; `.for_company(company)`), company **immutable** баъди create.
- **Қоидаи Phase 2:** ҳар модели tenant-owned бо optimistic lock → `class X(TenantOwnedModel, VersionedModel)`.

## 2. Tenant strategy
Shared DB + `company_id` дар ҳар сатр. API querysets тавассути `TenantScopedViewSetMixin.get_queryset()` → `qs.for_company(request.company)`. Cross-tenant → **404** (`06-api/errors.md §14`). Tenant resolution дар `apps/common/tenancy.py` (JWT claim/subdomain/header/single-membership). **Ҳар FK-и hierarchy бояд ба ҳамон `company` тааллуқ дошта бошад** (validation дар service).

## 3. Permission strategy (`apps/permissions/`)
- Registry: `constants.py` → `PERMISSIONS` (code, module, action, risk, desc) + `ROLE_TEMPLATES` (owner="*"). Owner auto-covers new codes.
- Enforce: `apps/common/permissions_drf.py::HasPermission` бо `view.required_permissions = {action: code}`; authz дар `apps/permissions/services/authz.py::has_permission`.
- Seed: `seed_foundation` → `seed_permissions()` + `seed_system_roles()` (idempotent).
- **Phase 2:** кодҳои нав (`project.*`, `building.*`, `block.*`, `entrance.*`, `floor.*`, `unit.*`, `unit.change_price`, `unit.change_status`, `unit.bulk_*`, `unit_import.*`, `unit_media.*`, `unit_document.*`, `inventory_stats.view`) ба `constants.py` илова + role mapping навсозӣ. **`unit.update` ≠ `unit.change_price`/`unit.change_status`**.

## 4. Audit strategy (`apps/audit/`)
`audit.record(action, *, company, actor, membership, entity_type, entity_id, entity_label, old_values, new_values, reason, category, severity, source, request, metadata)` — append-only, PII masked (`safe_json`). Phase 2 mutation-ҳо ҳама audit мешаванд.

## 5. Optimistic locking strategy
`VersionedModel.row_version`. Transition/price change services: `select_for_update()` + `expected_version` check → агар mismatch: `apps/common/exceptions.StaleVersion` (409, `stale_version`, `current_row_version`). Баъди амал `bump_version()` + save.

## 6. File storage strategy (`apps/files/`)
`FileObject(TenantOwnedModel)` + `apps/files/storage.py` (`get_storage()` → S3/MinIO/local, `build_object_key(company_id, category)`, `presign_upload/presign_download/delete`). `services.py`: `initiate_upload`, `complete_upload`, `download_url` (authz ПЕШ аз signing), `delete_file`.
- **Phase 2 blocker (2G):** presigned URL host = `S3_ENDPOINT_URL` (`minio:9000`, internal). Барои browser-и host public endpoint лозим → нав: `S3_PUBLIC_ENDPOINT_URL` (default `http://localhost:9002`) + presign rewrite. Internal ops `minio:9000`-ро нигоҳ медоранд.

## 7. API conventions
- Versioned `/api/v1/`; router aggregation дар `apps/common/api/urls_v1.py`.
- Error envelope: `{error:{code,message,details,request_id}}` (`apps/common/api/exception_handler.py` + `errors.py::ErrorCode`). Phase 2 кодҳои нав ба `errors.py` илова (`invalid_status_transition`, `duplicate_unit`, `hierarchy_mismatch`, `discount_out_of_range`, `bulk_limit_exceeded`, `import_*`, ...).
- Pagination: `apps/common/pagination.DefaultPageNumberPagination` (`count/next/previous/results`).
- Filtering: `django_filters` + `OrderingFilter` + `SearchFilter` (default backends дар settings).
- Idempotency: `apps/common/idempotency.@idempotent(scope, required=)`.
- Money: `apps/common/utils/money` (`to_money`, `Money`) — Decimal, HALF_UP, TJS/USD.

## 8. Frontend architecture (`frontend/`)
npm workspaces monorepo (Next 14.2.35 standalone). Packages: `@buildhub/{types,api-client,auth,permissions,ui,i18n}`. Dashboard app (App Router): `AuthProvider`/`useAuth`, `PermissionGate`/`useHasPermission`, `ApiClient` (error-envelope parsing + refresh), locale (tg/ru). **Phase 2:** типы + api-client-и project/building/unit/import, экранҳо (projects/buildings/units/chessboard/import), i18n keys. TS strict нигоҳ дошта мешавад.

## 9. Reusable components / patterns
- Backend: `TenantScopedViewSetMixin`, `HasPermission`, `AuditContextMixin`, `safe_json`, `ServiceResult`/`atomic()`, `@idempotent`.
- Frontend: `Button`/`Card`/`Field` (`@buildhub/ui`), `ApiClient`, `useAuth`, `PermissionGate`, `useLocale`.

## 10. Constraint-ҳои муҳим
- Cross-tenant FK ҳаргиз қабул нашавад (validate ҳар hierarchy FK vs `request.company`).
- Money = Decimal; frontend final price-ро source-of-truth ҳисоб накунад.
- Signed contract/immutable-ledger қоидаҳо (Phase 1) даст нахӯранд.
- Backward-safe migrations (forward-only, nullable→backfill→constraint).
- Test-ҳо PostgreSQL-backed (`docker-compose.test.yml`) — 57 мавҷуда бояд PASS монанд.
- `unit.update` ба price/status даст нарасонад (permission ҷудо).

## 11. Risk-ҳо
| Risk | Камкунӣ |
|---|---|
| Concurrent reserve/status/price race | `select_for_update` + optimistic version + unique constraint + 409 mapping + concurrency tests |
| N+1 дар chessboard/unit list | `select_related`/`prefetch_related` + indexes + query-count tests |
| Cross-tenant hierarchy FK | service-level validation vs `request.company` + tenant-scoped serializer fields |
| Import → prod table corruption | ImportJob staging + preview + checksum + transaction/chunk + Celery |
| MinIO presign browser URL | public endpoint override (2G) |
| Scope creep (Phase 2 калон) | subphase 2A–2J, ҳар як тестшуда ва commit-и алоҳида |

## 12. Implementation plan (subphase → app/models)
- **2A** `apps.projects` (Project, ConstructionStage) + `apps.properties` (Building, Block, Entrance, Floor, UnitType) — hierarchy + validation service + CRUD + permissions + audit + tests.
- **2B** `apps.properties.Unit` (+ status enum) + CRUD + serializers + tests.
- **2C** pricing service + status-transition service + `UnitPriceHistory` + `UnitStatusHistory` + tests.
- **2D** chessboard API + inventory stats.
- **2E** bulk create/update (preview+confirm).
- **2F** `apps.imports` (ImportJob, ImportRowError) + Celery + XLSX/CSV.
- **2G** media/documents (+ MinIO public endpoint) .
- **2H** dashboard frontend.
- **2I** notifications + WebSocket inventory events.
- **2J** full Docker/CI/OpenAPI/smoke validation + docs.

Ҳар subphase: models → migrations → service → API → tests (Postgres) → commit-и алоҳида.
