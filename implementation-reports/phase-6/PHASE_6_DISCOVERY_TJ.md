# Phase 6 — Discovery (таъминот, анбор, таҷҳизот)

Baseline: `main` = `95df9c8` (Phase 5 CLOSED, tag `phase-5-construction-management-complete` → `8388130`).
Шоха: `feat/phase-6-procurement-warehouse`.

## 1. Чӣ аллакай мавҷуд аст ва ТАКРОР НАМЕШАВАД

| Блок | Ҷой | Қарор барои Phase 6 |
|---|---|---|
| `InventoryModel` (tenant + version + created_by/updated_by/archived_at) | `apps/common/domain.py:23` | ҳамаи моделҳои нав аз ҳамин мерос мегиранд |
| `TenantScopedViewSetMixin` (cross-tenant → 404) | `apps/common/mixins.py:34` | ҳамаи viewset-ҳо |
| Optimistic locking: `lock_and_check` + `LockedVersionMixin` | `apps/common/versioning.py` | ҳамаи mutation-ҳои versioned; дарси Phase 5: query зери қулф ҳатман `order_by()` дорад |
| Error envelope + registry (3 ҷой: `ErrorCode`, `DEFAULT_HTTP_STATUS`, exception) | `apps/common/api/errors.py`, `exceptions.py` | кодҳои нави §20 ҳамин ҷо |
| Idempotency: `@idempotent(scope=...)` + `Idempotency-Key` header | `apps/common/idempotency.py` | create/post/approve-ҳои Phase 6 |
| Permissions: `PERMISSIONS`, `_merge`, `ROLE_TEMPLATES` | `apps/permissions/constants.py` | 12 иҷозати нав ҳамин услуб |
| Audit append-only | `apps/audit` | ҳамаи амалҳо `audit.record(...)` |
| Files: initiate→complete→download_url, private MinIO | `apps/files` | ҳуҷҷатҳои supplier/equipment/receipt |
| Notifications + realtime `group_send(company.<id>)` + ws-ticket | `apps/notifications` | рӯйдодҳои §18.7; JWT дар query МАНЪ |
| Celery: `tasks.py` barrel ҳатмист (доми Phase 3/5) | ҳар app | се app-и нав ҳар кадом `tasks.py` barrel |
| Пул: `DecimalField` + `currency=CharField(3, default="TJS")` | `apps/crm/models.py:19` | ҳамин конвенсия; float МАНЪ |
| i18n: `DOMAIN_DICTIONARIES` + файлҳои domain | `frontend/packages/i18n/src/<domain>/` | се домени нав: `procurement`, `warehouse`, `equipment` |
| api-client: класси domain + барел + `remove(body)` DELETE | `frontend/packages/api-client/src/` | се модули нав |
| Гейти routing бар зидди `pytest.mark.urls` | `backend/tests/test_construction_routing.py` | ҳамто барои се app-и нав |
| Гейти outer-join зери қулф | `backend/tests/test_versioning_lock_sql.py` | моделҳои нав худкор дохил мешаванд (ҷорӯб аз рӯи `row_version`) |
| OpenAPI drift gate | `.github/workflows/ci.yml` (backend job) | schema пас аз ҳар зерфаза нав мешавад |
| Марзи нимашаб: `cal.today(spec, moment)` дарси Phase 5 | `apps/construction/services_calendar.py` | task-ҳои нави Celery ҳамеша `moment`-ро то охир мебаранд |

## 2. Чӣ ВУҶУД НАДОРАД ва Phase 6 месозад

* **Number sequences** — ҳеҷ механизми tenant-scoped-и рақамгузорӣ нест → `procurement.NumberSequence` (concurrency-safe, `select_for_update`, prefix конфигуратсияшаванда, immutable пас аз issue).
* **Approval engine-и умумӣ** — дар `construction.models_document` танҳо занҷири document-approval мавҷуд; Phase 6 муҳаррики умумии қадамдор месозад (`ApprovalPolicy`/`ApprovalStep`/`ApprovalDecision`) бо қоидаҳои self-approval, cross-tenant, idempotent decision.
* **Stock ledger** — append-only `StockMovement` + `StockItem` balance бо invariant `available = on_hand - reserved`; таҳрири мустақими balance манъ; ислоҳ танҳо reversal.
* **Equipment registry** — `DailyReportEquipmentEntry`-и Phase 5 танҳо сатри ҳисоботи рӯзона аст (label-based) ва бо registry-и нав тавассути nullable FK пайваст мешавад, na duplicate.

## 3. Меъмории app

Се app-и нав (ҳудуди возеҳи domain, мигратсияҳои мустақил, имкони кори параллелии агентҳо):

```
apps/procurement   → suppliers, contracts, PR, RFQ, quotations, PO, deliveries + foundation (sequences, approvals)
apps/warehouse     → materials, units, warehouses, locations, stock, movements, receipts*, issues, transfers, counts
apps/equipment     → equipment, assignments, usage, maintenance, downtime
```

\* GoodsReceipt дар `warehouse` зиндагӣ мекунад (посгузорӣ stock-ро тағйир медиҳад), вале ба PO-и `procurement` FK дорад — самти вобастагӣ: warehouse → procurement (майл ба як самт, cycle нест).

API prefixes: `/api/v1/procurement/`, `/api/v1/warehouse/`, `/api/v1/equipment/` — тавассути `apps/common/api/urls_v1.py`.

## 4. Файлҳои муштарак — танҳо оркестратор

`config/settings/base.py` (LOCAL_APPS, beat, throttle, ENUM_NAME_OVERRIDES) · `apps/common/api/urls_v1.py` · `apps/common/api/errors.py` + `exceptions.py` · `apps/permissions/constants.py` · `apps/<app>/urls.py` (реестри router) · барелҳои api-client/types/i18n · navigation · `ci.yml` · `openapi.yaml`.

## 5. Қоидаҳои маҳкам барои stock (аз §7/§13 дастур)

* Ҳар mutation: `transaction.atomic` → `select_for_update` бо тартиби детерминистии қулф (аз рӯи `pk`-и StockItem, сортшуда) → санҷиши version → мутатсия → `row_version += 1`.
* Negative stock: рад бо `stock_insufficient` / `stock_negative_not_allowed` (магар policy-и ошкоро иҷозат диҳад).
* Double-post: ҳолати `posted` + idempotency-key + قуфли сатр.
* Transfer: ҷуфти `transfer_out`/`transfer_in` дар ЯК transaction.
* Ислоҳ: танҳо reversal movement; reversal-и такрорӣ рад.

## 6. Тартиби мавҷҳо

W0 discovery (ин файл) → W1: скелет (оркестратор) + suppliers ∥ materials → W2: warehouse core → W3: PR/RFQ ∥ PO/receiving ∥ issue/consumption ∥ equipment → W4: analytics + frontend + E2E + smoke → W5: full validation як бор, adversarial audit, CI, merge, tag.

Migration-ҳоро танҳо оркестратор дар охири ҳар мавҷ месозад (`makemigrations` як бор барои ҳар app) — то бархӯрди рақамҳо байни агентҳо набошад.

## 7. Сиёсати тест ҳангоми сохтмон

Танҳо targeted (model/service/API-и ҳамон модул + permission + як тести concurrency барои stock дар PostgreSQL); full suite, Playwright, Docker, smoke, CI — ТАНҲО дар охири W5, як бор.
