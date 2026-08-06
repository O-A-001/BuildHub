# Phase 6 — Ҳисоботи API

**Шоха:** `feat/phase-6-procurement-warehouse`
Prefix-ҳо: `/api/v1/procurement/` · `/api/v1/warehouse/` · `/api/v1/equipment/`
(тавассути `apps/common/api/urls_v1.py`).

---

## 1. Ҳаҷм (аз реестри router-ҳо)

| App | ViewSet | Analytics APIView | `@action`-и фармоишӣ |
|---|---|---|---|
| procurement | 18 | 3 (`analytics/summary/`, `analytics/suppliers/`, `analytics/purchase-orders/`) | 20 |
| warehouse | 19 | 3 (`analytics/stock/`, `analytics/consumption/`, `analytics/movements/`) | 27 |
| equipment | 8 | 1 (`analytics/`) | 8 |
| **Ҷамъ** | **45** | **7** | **55** |

Роҳҳои analytics ПЕШ аз `router.urls` меоянд (доми Phase 5: сегменти собит пеш аз `pk`).
Schema дар `backend/openapi.yaml` нав шудааст ва бо drift-gate-и CI ҳифз мешавад.

## 2. procurement — router ва амалҳо

| Prefix | ViewSet | Амалҳои фармоишӣ |
|---|---|---|
| `settings`, `approval-policies` | Settings/ApprovalPolicy | CRUD |
| `suppliers` | `SupplierViewSet` (`views_suppliers.py:109`) | `submit-for-review`, `approve`, `suspend`, `block`, `archive`, `bank-details` (GET+POST) |
| `supplier-categories/-contacts/-addresses/-documents/-evaluations/-contracts` | 6 ViewSet-и фарзанд | CRUD |
| `material-requirements` | MaterialRequirement | CRUD |
| `purchase-requests` (+`purchase-request-lines`) | `PurchaseRequestViewSet` (`views_requests.py:119`) | `submit`, `approve`, `reject`, `cancel`, `close` |
| `rfqs` | `RFQViewSet` (`views_requests.py:337`) | `issue`, `record-response`, `award`, `comparison` (GET) |
| `supplier-quotations` | SupplierQuotation | CRUD |
| `purchase-orders` (+`purchase-order-lines`) | `PurchaseOrderViewSet` (`views_orders.py:57`) | `submit`, `approve`, `issue`, `cancel`, `amend` |
| `delivery-schedules`, `supplier-deliveries` | 2 ViewSet | CRUD |

Mutation-и фарзандон тавассути қулфи волид меравад: `_locked_order`
(`views_orders.py:237–241`), `_locked_parent` (`views_requests.py:280–284`).

## 3. warehouse — router ва амалҳо

| Prefix | Амалҳои фармоишӣ |
|---|---|
| `units`, `unit-conversions`, `material-categories`, `material-barcodes` | CRUD |
| `materials` | `archive` |
| `warehouses`, `locations`, `stock-items` (танҳо хониш) | CRUD/list |
| `movements` | `post`, `reverse`, `cancel` (иҷозат аз рӯи НАВЪи ҳаракат — `views_stock.py:75–86`) |
| `transfers` | ҷуфти атомии transfer_out/transfer_in |
| `reservations` | `release`, `consume` |
| `stock-counts` | `start`, `submit`, `approve`, `post`, `cancel` |
| `goods-receipts` | `receive`, `inspect`, `post`, `reverse` |
| `receiving-inspections` | CRUD |
| `supplier-returns` | `approve`, `dispatch` (метод `dispatch_return` бо `url_path="dispatch"` — ниг. SECURITY §2) |
| `material-issues` | `submit`, `approve`, `issue`, `close` |
| `material-consumptions`, `material-returns`, `material-wastes` | `submit`/`approve`/`receive`/`post` |

## 4. equipment — router ва амалҳо

`categories`, `equipment` (`assign`, `return`, `start-maintenance`), `assignments`,
`usage-logs`, `maintenance-plans`, `maintenance-records` (`schedule`, `start`,
`complete`, `cancel`), `downtimes` (`resolve`), `documents`, `analytics/`.

## 5. Қарордодҳои умумӣ (ҳамон Phase 1–5)

* **Auth:** JWT; ҳар viewset `TenantScopedViewSetMixin` — cross-tenant → **404**.
* **Иҷозат:** `required_permissions = {action: perm}` + `HasPermission` → 403 бо
  `details.required_permission`; action-и бехарита бо `default`-и deny баста мешавад
  (намуна: `views_receiving.py:235`, `equipment/views.py:62`).
* **Versioning:** ҳар mutation `expected_version` мехоҳад → 409 `stale_version`.
* **Idempotency:** create/post/approve бо `Idempotency-Key`
  (`apps/common/idempotency.py`).
* **Error envelope:** ҳамон реестри се-ҷоя (`apps/common/api/errors.py` +
  `exceptions.py`).

## 6. Кодҳои нави хато (§20) — 32 адад

`apps/common/api/errors.py:219–283`, аз ҷумла:

| Гурӯҳ | Кодҳо |
|---|---|
| Таъминкунанда | `supplier_not_found`, `supplier_blocked`, `supplier_duplicate` |
| Феҳрист | `material_not_found`, `material_unit_invalid`, `unit_conversion_invalid`, `warehouse_not_found`, `warehouse_location_invalid` |
| Захира | `stock_insufficient`, `stock_negative_not_allowed`, `stock_movement_already_posted`, `stock_movement_reversal_invalid`, `stock_transfer_invalid`, `stock_count_already_posted` |
| PR/RFQ/PO | `purchase_request_transition_invalid`, `purchase_request_approval_required`, `rfq_transition_invalid`, `quotation_invalid`, `quotation_award_invalid`, `purchase_order_transition_invalid`, `purchase_order_total_mismatch` |
| Қабул | `goods_receipt_over_receipt`, `goods_receipt_already_posted`, `receiving_inspection_failed` |
| Додан | `material_issue_insufficient_stock`, `material_consumption_exceeds_issued`, `material_return_invalid` |
| Таҷҳизот | `equipment_not_available`, `equipment_already_assigned`, `equipment_maintenance_due` |
| Tenant | `procurement_wrong_tenant`, `warehouse_wrong_tenant` |

Статусҳои HTTP дар `DEFAULT_HTTP_STATUS`: `*_not_found` → 404, transition/insufficient
→ 422, `already_posted`/`stale_version` → 409.

## 7. Иҷозатҳо (12 коди нав)

`apps/permissions/constants.py:512–592`: `procurement.view/request/manage/approve/cancel`
(5) ва `warehouse.view/manage/receive/issue/transfer/adjust/audit` (7).
`equipment.*` ҚАСДАН нест — реюзи `warehouse.*`. Гурӯҳҳо (`:1002–1015`):
`_PROCUREMENT_MANAGE` БЕ `approve` (ҷудоии вазифаҳо), `_WAREHOUSE_OPS`
(receive+issue+transfer) БЕ `adjust/audit`. Тақсим ба `ROLE_TEMPLATES`: director —
FULL; procurement_manager — MANAGE (бе approve); warehouse_manager — WAREHOUSE_FULL;
engineer/foreman — танҳо `procurement.request` + `warehouse.view`.

## 8. Throttling

Scope-и нав ворид нашуд — навиштан зери `default_write` (120/min) мемонад;
analytics-и Phase 6 scope-и худӣ надорад (қарори бошуурона, ниг. PERFORMANCE §5).
