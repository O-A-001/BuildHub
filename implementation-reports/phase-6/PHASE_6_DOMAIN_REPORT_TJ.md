# Phase 6 — Ҳисоботи домен (таъминот, анбор, таҷҳизот)

**Шоха:** `feat/phase-6-procurement-warehouse`
Се app-и нав: `apps/procurement` · `apps/warehouse` · `apps/equipment`.

---

## 1. Рақамҳои асосӣ (аз код)

| Ченак | procurement | warehouse | equipment | Ҷамъ |
|---|---|---|---|---|
| Моделҳо | 27 | 29 | 9 | **65** |
| Enum/статус-маҷмӯа | 16 | 21 | 10 | 47 |
| Мигратсияҳо | 0001–0004 | 0001–0006 | 0001 | **11** |
| Файлҳои service | 6 | 5 | 2 | 13 |
| CheckConstraint | 31 | 24 | 5 | 60 |
| UniqueConstraint | 14 | 17 | 3 | 34 |
| `models.Index` | 30 | 48 | 15 | 93 |

Ҳамаи моделҳо аз `InventoryModel` (`apps/common/domain.py:23`) мерос мегиранд:
tenant (`company`), `row_version`, `created_by/updated_by`, `archived_at`.

## 2. procurement — 27 модел

| Файл | Моделҳо |
|---|---|
| `models_foundation.py` | `ProcurementSettings`:67 (синглтони tenant), `NumberSequence`:112, `ApprovalPolicy`:153, `ApprovalStep`:191, `ApprovalDecision`:233 (append-only) |
| `models_suppliers.py` | `SupplierCategory`, `Supplier`:61 (решаи агрегат), `SupplierContact`, `SupplierAddress`, `SupplierBankDetail` (PII), `SupplierDocument`, `SupplierEvaluation` (5 меъёри 0..10), `SupplierContract` |
| `models_requests.py` | `MaterialRequirement`, `PurchaseRequest`, `PurchaseRequestLine`, `RequestForQuotation`, `RFQLine` (`awarded_quantity` + `ck_rfq_line_awarded_within_qty`:295), `RFQSupplier`, `SupplierQuotation`, `SupplierQuotationLine` |
| `models_orders.py` | `PurchaseOrder`, `PurchaseOrderLine`, `PurchaseOrderAmendment` (snapshot-и пеш/пас), `DeliverySchedule`, `SupplierDelivery`, `SupplierDeliveryLine` |

Гардишҳои калидӣ: `PurchaseRequest.Status` — 9 ҳолат (draft→submitted→in_review→approved→…→closed),
`RequestForQuotation.Status` — 8, `PurchaseOrder.Status` — 8, `Supplier.Status` — 6.

## 3. warehouse — 29 модел

| Файл | Моделҳо |
|---|---|
| `models_catalog.py` + `models_catalog_links.py` | `UnitOfMeasure`, `UnitConversion`, `MaterialCategory` (дарахт ≤4), `Material`, `MaterialBarcode`, `MaterialSupplier` |
| `models_stock.py` | `Warehouse`, `WarehouseLocation` (дарахт ≤5), `StockBatch`, `StockSerial`, `StockItem`:260 (баланси slot), `StockMovement`:326 (ledger), `StockMovementLine`, `StockReservation`, `StockCount`, `StockCountLine` (майдони `serial`:576 — иловаи аудит) |
| `models_receiving.py` | `GoodsReceipt`, `GoodsReceiptLine`, `ReceivingInspection`, `ReceivingInspectionLine`, `SupplierReturn`, `SupplierReturnLine` |
| `models_issues.py` | `MaterialIssue`, `MaterialIssueLine`, `MaterialConsumption`, `MaterialConsumptionLine`, `MaterialReturn`, `MaterialReturnLine`, `MaterialWaste` |

**Инвариантҳои захира дар сатҳи DB** (`models_stock.py:300–309`):
`ck_stock_item_on_hand_gte0` · `ck_stock_item_reserved_gte0` · `ck_stock_item_reserved_lte_on_hand`
(яъне `available = on_hand − reserved ≥ 0` дар ҳар ҳолат). Slot-и ягона:
`uq_stock_item_slot` (анбор+ҷойгир+мавод+партия+серия). Як reversal бар як ҳаракат:
`uq_stock_movement_single_posted_reversal` (қисман).

`StockMovement.MovementType` — 12 навъ: receipt, issue, transfer_out/in,
return_to_warehouse/supplier, adjustment_in/out, reservation(+release), consumption, reversal.

## 4. equipment — 9 модел

`models_equipment.py`: `EquipmentCategory`, `Equipment` (ownership: owned/rented/leased;
meter: none/hours/km), `EquipmentAssignment` (`uq_equipment_assignment_single_active` —
як таъиноти фаъол ба ҳар воҳид), `EquipmentUsageLog`, `EquipmentMaintenancePlan`,
`EquipmentMaintenanceRecord`, `EquipmentDowntime`, `EquipmentDocument`,
`EquipmentMeterReading` (append-only).

Пайванд бо Phase 5: `DailyReportEquipmentEntry`-и construction label-мемонад ва тавассути
FK-и nullable ба registry васл мешавад (ниг. DISCOVERY §2) — duplicate сохта нашуд.

## 5. Панҷ қарори меъмории калидӣ

1. **NumberSequence concurrency-safe** — на `F()+1`, балки `select_for_update` бар сатри
   ҳисобкунак (`services_sequences.py:57–67`); беназирӣ дар DB:
   `uq_number_sequence_company_doc_year`. Рақам пас аз issue immutable.
2. **Муҳаррики умумии тасдиқ** — `ApprovalPolicy`/`ApprovalStep`/`ApprovalDecision` барои
   PR, PO ва supplier. Пас аз аудити мухолифатӣ занҷир ВОҚЕАН иҷро мешавад:
   `advance_chain` (`services_approvals.py:185–297`) қадамҳоро бо тартиб (гурӯҳҳои
   параллелӣ — `_step_groups`:345) мегузаронад, тасдиқкунандаи таъиншударо месанҷад
   (`_membership_matches_step`:332) ва `reset_chain`:300 ҳангоми resubmit давраи кӯҳнаро
   бекор мекунад. Ду индекси қисман: `uq_approval_decision_with_step` / `_no_step`.
3. **Ledger-и append-only** — балансро ҲЕҶ КАС мустақим таҳрир намекунад; танҳо
   `StockMovement` post мешавад, ислоҳ танҳо reversal. Ҷуфти transfer бо
   `transfer_pair_id` пайваст аст (`services_stock.py:696–699`) ва reversal ҳамеша
   ҲАРДУ тарафро дар як transaction бармегардонад (`_reverse_transfer_pair`:515–554).
   Ҳаракатҳои ҳуҷҷатдор (GRN/Issue) танҳо тавассути амали худи ҳуҷҷат reversal
   мешаванд (`services_stock.py:496–507`, `use_instead`).
4. **FEFO дар issue** — `services_issues.py` партияи наздиктарин ба expiry-ро мегирад,
   танҳо аз партияҳои `quality_status=ok`.
5. **equipment иҷозатҳои warehouse-ро реюз мекунад** — коди нави `equipment.*` нест;
   viewset-ҳо `warehouse.view/manage/issue`-ро истифода мебаранд (`views.py:60–62`)
   ва action-и номаълум бо `default=_PERMISSION_DENY_ALL` баста аст.

## 6. Пул ва миқдор

`FloatField` — 0 (манъ). 73 `DecimalField`: миқдор `16,3`; нархи воҳид `14,4`;
маблағҳо `14,2`; фоизҳо `5,2`. Валюта — `CharField(3, default="TJS")` танҳо дар
сатҳи ҳуҷҷат-сарлавҳа (`models_orders.py:78` ва ғ.), мувофиқи конвенсияи
`apps/crm/models.py:19`. Ҳамаи ҷамъҳо ТАНҲО дар сервер ҳисоб мешаванд
(`services_orders.py`).

## 7. Гардиши вобастагӣ

`warehouse → procurement` (GoodsReceipt ба PO FK дорад) — як самт, cycle нест;
`equipment` мустақил. Ҳудуди app-ҳо мутобиқи DISCOVERY §3.
