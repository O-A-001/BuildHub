// Рамзҳои ҲАМАИ enum-ҳои анбор дар шакли ҲАМВОР: `warehouse.<гурӯҳ>.<код>`.
//
// САРЧАШМА: `apps/warehouse/models_*.py` (TextChoices). Рӯйхати гурӯҳҳо дар
// `__tests__/parity.test.ts` (`ENUM_GROUPS`) такрор ва санҷида мешавад.

import type { WarehouseNamespace } from "./types";

export const status: WarehouseNamespace = {
  tg: {
    // --- UnitOfMeasure.Category ---
    "warehouse.unitCategory.mass": "Вазн",
    "warehouse.unitCategory.length": "Дарозӣ",
    "warehouse.unitCategory.area": "Масоҳат",
    "warehouse.unitCategory.volume": "Ҳаҷм",
    "warehouse.unitCategory.count": "Шумора",
    "warehouse.unitCategory.other": "Дигар",

    // --- Material.MaterialType ---
    "warehouse.materialType.cement": "Семент",
    "warehouse.materialType.steel": "Пӯлод",
    "warehouse.materialType.brick": "Хишт",
    "warehouse.materialType.sand": "Рег",
    "warehouse.materialType.aggregate": "Шағал",
    "warehouse.materialType.wood": "Чӯб",
    "warehouse.materialType.cable": "Кабел",
    "warehouse.materialType.pipe": "Қубур",
    "warehouse.materialType.paint": "Ранг",
    "warehouse.materialType.tile": "Плитка",
    "warehouse.materialType.glass": "Шиша",
    "warehouse.materialType.insulation": "Изолятсия",
    "warehouse.materialType.equipment_part": "Қисми таҷҳизот",
    "warehouse.materialType.consumable": "Масрафӣ",
    "warehouse.materialType.other": "Дигар",

    // --- Material.Status ---
    "warehouse.materialStatus.draft": "Лоиҳа",
    "warehouse.materialStatus.active": "Фаъол",
    "warehouse.materialStatus.archived": "Бойгонӣ",

    // --- MaterialBarcode.BarcodeType ---
    "warehouse.barcodeType.ean13": "EAN-13",
    "warehouse.barcodeType.code128": "Code 128",
    "warehouse.barcodeType.qr": "QR-код",
    "warehouse.barcodeType.manual": "Дастӣ",

    // --- Warehouse.WarehouseType ---
    "warehouse.warehouseType.central": "Марказӣ",
    "warehouse.warehouseType.project": "Лоиҳавӣ",
    "warehouse.warehouseType.temporary": "Муваққатӣ",
    "warehouse.warehouseType.site": "Майдонча",
    "warehouse.warehouseType.returns": "Баргардониҳо",
    "warehouse.warehouseType.quarantine": "Карантин",

    // --- Warehouse.Status ---
    "warehouse.warehouseStatus.active": "Фаъол",
    "warehouse.warehouseStatus.inactive": "Ғайрифаъол",

    // --- WarehouseLocation.Kind ---
    "warehouse.locationKind.zone": "Минтақа",
    "warehouse.locationKind.aisle": "Гузаргоҳ",
    "warehouse.locationKind.rack": "Раф",
    "warehouse.locationKind.shelf": "Таб",
    "warehouse.locationKind.bin": "Чашмак",

    // --- StockMovement.MovementType ---
    "warehouse.movementType.receipt": "Қабул",
    "warehouse.movementType.issue": "Додан",
    "warehouse.movementType.transfer_out": "Интиқол (баромад)",
    "warehouse.movementType.transfer_in": "Интиқол (даромад)",
    "warehouse.movementType.return_to_warehouse": "Баргашт ба анбор",
    "warehouse.movementType.return_to_supplier": "Баргашт ба таъминкунанда",
    "warehouse.movementType.adjustment_in": "Ислоҳ (зиёд)",
    "warehouse.movementType.adjustment_out": "Ислоҳ (кам)",
    "warehouse.movementType.reservation": "Банд",
    "warehouse.movementType.reservation_release": "Озоди банд",
    "warehouse.movementType.consumption": "Истеъмол",
    "warehouse.movementType.reversal": "Баръакскунӣ",

    // --- StockMovement.Status ---
    "warehouse.movementStatus.draft": "Лоиҳа",
    "warehouse.movementStatus.posted": "Постшуда",
    "warehouse.movementStatus.reversed": "Баръаксшуда",
    "warehouse.movementStatus.cancelled": "Бекоршуда",

    // --- StockReservation.Status ---
    "warehouse.reservationStatus.active": "Фаъол",
    "warehouse.reservationStatus.released": "Озодшуда",
    "warehouse.reservationStatus.consumed": "Истеъмолшуда",
    "warehouse.reservationStatus.expired": "Мӯҳлаташ гузашта",

    // --- StockCount.Status ---
    "warehouse.countStatus.draft": "Лоиҳа",
    "warehouse.countStatus.in_progress": "Дар ҷараён",
    "warehouse.countStatus.submitted": "Пешниҳодшуда",
    "warehouse.countStatus.approved": "Тасдиқшуда",
    "warehouse.countStatus.posted": "Постшуда",
    "warehouse.countStatus.cancelled": "Бекоршуда",

    // --- GoodsReceipt.Status ---
    "warehouse.receiptStatus.draft": "Лоиҳа",
    "warehouse.receiptStatus.received": "Қабулшуда",
    "warehouse.receiptStatus.inspection_pending": "Интизори санҷиш",
    "warehouse.receiptStatus.accepted": "Пазируфта",
    "warehouse.receiptStatus.partially_accepted": "Қисман пазируфта",
    "warehouse.receiptStatus.rejected": "Радшуда",
    "warehouse.receiptStatus.posted": "Постшуда",
    "warehouse.receiptStatus.reversed": "Баръаксшуда",

    // --- ReceivingInspection.Status ---
    "warehouse.receivingInspectionStatus.pending": "Интизорӣ",
    "warehouse.receivingInspectionStatus.passed": "Гузашт",
    "warehouse.receivingInspectionStatus.failed": "Нагузашт",
    "warehouse.receivingInspectionStatus.partial": "Қисман",

    // --- SupplierReturn.Status ---
    "warehouse.supplierReturnStatus.draft": "Лоиҳа",
    "warehouse.supplierReturnStatus.approved": "Тасдиқшуда",
    "warehouse.supplierReturnStatus.dispatched": "Фиристодашуда",
    "warehouse.supplierReturnStatus.closed": "Пӯшида",
    "warehouse.supplierReturnStatus.cancelled": "Бекоршуда",

    // --- MaterialIssue.Status ---
    "warehouse.issueStatus.draft": "Лоиҳа",
    "warehouse.issueStatus.requested": "Дархостшуда",
    "warehouse.issueStatus.approved": "Тасдиқшуда",
    "warehouse.issueStatus.issued": "Додашуда",
    "warehouse.issueStatus.partially_returned": "Қисман баргардонида",
    "warehouse.issueStatus.closed": "Пӯшида",
    "warehouse.issueStatus.cancelled": "Бекоршуда",

    // --- MaterialConsumption.Status ---
    "warehouse.consumptionStatus.draft": "Лоиҳа",
    "warehouse.consumptionStatus.submitted": "Пешниҳодшуда",
    "warehouse.consumptionStatus.approved": "Тасдиқшуда",

    // --- MaterialReturn.Status ---
    "warehouse.returnStatus.draft": "Лоиҳа",
    "warehouse.returnStatus.approved": "Тасдиқшуда",
    "warehouse.returnStatus.received": "Қабулшуда",
    "warehouse.returnStatus.cancelled": "Бекоршуда",

    // --- MaterialReturn.Condition ---
    "warehouse.returnCondition.ok": "Солим",
    "warehouse.returnCondition.damaged": "Осебдида",

    // --- MaterialWaste.Status ---
    "warehouse.wasteStatus.draft": "Лоиҳа",
    "warehouse.wasteStatus.approved": "Тасдиқшуда",
    "warehouse.wasteStatus.posted": "Постшуда",

    // --- StockBatch.QualityStatus ---
    // Се enum-и зер то ин ҷо ярлык надоштанд: сатри партия, слоти серия ва
    // замимаи қабул кодҳои ХОМИ backend-ро мекашиданд.
    "warehouse.batchQuality.ok": "Дуруст",
    "warehouse.batchQuality.quarantine": "Карантин",
    "warehouse.batchQuality.rejected": "Радшуда",

    // --- StockSerial.Status ---
    "warehouse.serialStatus.in_stock": "Дар анбор",
    "warehouse.serialStatus.issued": "Дода шуда",
    "warehouse.serialStatus.retired": "Аз ҳисоб бароварда",

    // --- GoodsReceiptAttachment.Kind ---
    "warehouse.receiptAttachmentKind.goods": "Акси мол",
    "warehouse.receiptAttachmentKind.damage": "Акси осеб",
    "warehouse.receiptAttachmentKind.document": "Ҳуҷҷат",
  },

  ru: {
    // --- UnitOfMeasure.Category ---
    "warehouse.unitCategory.mass": "Масса",
    "warehouse.unitCategory.length": "Длина",
    "warehouse.unitCategory.area": "Площадь",
    "warehouse.unitCategory.volume": "Объём",
    "warehouse.unitCategory.count": "Штучные",
    "warehouse.unitCategory.other": "Прочее",

    // --- Material.MaterialType ---
    "warehouse.materialType.cement": "Цемент",
    "warehouse.materialType.steel": "Сталь",
    "warehouse.materialType.brick": "Кирпич",
    "warehouse.materialType.sand": "Песок",
    "warehouse.materialType.aggregate": "Щебень",
    "warehouse.materialType.wood": "Дерево",
    "warehouse.materialType.cable": "Кабель",
    "warehouse.materialType.pipe": "Труба",
    "warehouse.materialType.paint": "Краска",
    "warehouse.materialType.tile": "Плитка",
    "warehouse.materialType.glass": "Стекло",
    "warehouse.materialType.insulation": "Изоляция",
    "warehouse.materialType.equipment_part": "Запчасть",
    "warehouse.materialType.consumable": "Расходник",
    "warehouse.materialType.other": "Прочее",

    // --- Material.Status ---
    "warehouse.materialStatus.draft": "Черновик",
    "warehouse.materialStatus.active": "Активен",
    "warehouse.materialStatus.archived": "В архиве",

    // --- MaterialBarcode.BarcodeType ---
    "warehouse.barcodeType.ean13": "EAN-13",
    "warehouse.barcodeType.code128": "Code 128",
    "warehouse.barcodeType.qr": "QR-код",
    "warehouse.barcodeType.manual": "Вручную",

    // --- Warehouse.WarehouseType ---
    "warehouse.warehouseType.central": "Центральный",
    "warehouse.warehouseType.project": "Проектный",
    "warehouse.warehouseType.temporary": "Временный",
    "warehouse.warehouseType.site": "Площадка",
    "warehouse.warehouseType.returns": "Возвраты",
    "warehouse.warehouseType.quarantine": "Карантин",

    // --- Warehouse.Status ---
    "warehouse.warehouseStatus.active": "Активен",
    "warehouse.warehouseStatus.inactive": "Неактивен",

    // --- WarehouseLocation.Kind ---
    "warehouse.locationKind.zone": "Зона",
    "warehouse.locationKind.aisle": "Проход",
    "warehouse.locationKind.rack": "Стеллаж",
    "warehouse.locationKind.shelf": "Полка",
    "warehouse.locationKind.bin": "Ячейка",

    // --- StockMovement.MovementType ---
    "warehouse.movementType.receipt": "Приход",
    "warehouse.movementType.issue": "Выдача",
    "warehouse.movementType.transfer_out": "Перемещение (расход)",
    "warehouse.movementType.transfer_in": "Перемещение (приход)",
    "warehouse.movementType.return_to_warehouse": "Возврат на склад",
    "warehouse.movementType.return_to_supplier": "Возврат поставщику",
    "warehouse.movementType.adjustment_in": "Корректировка (плюс)",
    "warehouse.movementType.adjustment_out": "Корректировка (минус)",
    "warehouse.movementType.reservation": "Резерв",
    "warehouse.movementType.reservation_release": "Снятие резерва",
    "warehouse.movementType.consumption": "Потребление",
    "warehouse.movementType.reversal": "Сторно",

    // --- StockMovement.Status ---
    "warehouse.movementStatus.draft": "Черновик",
    "warehouse.movementStatus.posted": "Проведён",
    "warehouse.movementStatus.reversed": "Сторнирован",
    "warehouse.movementStatus.cancelled": "Отменён",

    // --- StockReservation.Status ---
    "warehouse.reservationStatus.active": "Активен",
    "warehouse.reservationStatus.released": "Снят",
    "warehouse.reservationStatus.consumed": "Использован",
    "warehouse.reservationStatus.expired": "Истёк",

    // --- StockCount.Status ---
    "warehouse.countStatus.draft": "Черновик",
    "warehouse.countStatus.in_progress": "В процессе",
    "warehouse.countStatus.submitted": "Подана",
    "warehouse.countStatus.approved": "Утверждена",
    "warehouse.countStatus.posted": "Проведена",
    "warehouse.countStatus.cancelled": "Отменена",

    // --- GoodsReceipt.Status ---
    "warehouse.receiptStatus.draft": "Черновик",
    "warehouse.receiptStatus.received": "Получено",
    "warehouse.receiptStatus.inspection_pending": "Ожидает проверки",
    "warehouse.receiptStatus.accepted": "Принято",
    "warehouse.receiptStatus.partially_accepted": "Принято частично",
    "warehouse.receiptStatus.rejected": "Отклонено",
    "warehouse.receiptStatus.posted": "Проведено",
    "warehouse.receiptStatus.reversed": "Сторнировано",

    // --- ReceivingInspection.Status ---
    "warehouse.receivingInspectionStatus.pending": "Ожидает",
    "warehouse.receivingInspectionStatus.passed": "Пройдена",
    "warehouse.receivingInspectionStatus.failed": "Провалена",
    "warehouse.receivingInspectionStatus.partial": "Частично",

    // --- SupplierReturn.Status ---
    "warehouse.supplierReturnStatus.draft": "Черновик",
    "warehouse.supplierReturnStatus.approved": "Утверждён",
    "warehouse.supplierReturnStatus.dispatched": "Отправлен",
    "warehouse.supplierReturnStatus.closed": "Закрыт",
    "warehouse.supplierReturnStatus.cancelled": "Отменён",

    // --- MaterialIssue.Status ---
    "warehouse.issueStatus.draft": "Черновик",
    "warehouse.issueStatus.requested": "Запрошена",
    "warehouse.issueStatus.approved": "Утверждена",
    "warehouse.issueStatus.issued": "Выдана",
    "warehouse.issueStatus.partially_returned": "Частично возвращена",
    "warehouse.issueStatus.closed": "Закрыта",
    "warehouse.issueStatus.cancelled": "Отменена",

    // --- MaterialConsumption.Status ---
    "warehouse.consumptionStatus.draft": "Черновик",
    "warehouse.consumptionStatus.submitted": "Подано",
    "warehouse.consumptionStatus.approved": "Утверждено",

    // --- MaterialReturn.Status ---
    "warehouse.returnStatus.draft": "Черновик",
    "warehouse.returnStatus.approved": "Утверждён",
    "warehouse.returnStatus.received": "Принят",
    "warehouse.returnStatus.cancelled": "Отменён",

    // --- MaterialReturn.Condition ---
    "warehouse.returnCondition.ok": "Исправен",
    "warehouse.returnCondition.damaged": "Повреждён",

    // --- MaterialWaste.Status ---
    "warehouse.wasteStatus.draft": "Черновик",
    "warehouse.wasteStatus.approved": "Утверждён",
    "warehouse.wasteStatus.posted": "Проведён",

    "warehouse.batchQuality.ok": "Годен",
    "warehouse.batchQuality.quarantine": "Карантин",
    "warehouse.batchQuality.rejected": "Забракован",

    "warehouse.serialStatus.in_stock": "На складе",
    "warehouse.serialStatus.issued": "Выдан",
    "warehouse.serialStatus.retired": "Списан",

    "warehouse.receiptAttachmentKind.goods": "Фото товара",
    "warehouse.receiptAttachmentKind.damage": "Фото повреждения",
    "warehouse.receiptAttachmentKind.document": "Документ",
  },

  en: {
    // --- UnitOfMeasure.Category ---
    "warehouse.unitCategory.mass": "Mass",
    "warehouse.unitCategory.length": "Length",
    "warehouse.unitCategory.area": "Area",
    "warehouse.unitCategory.volume": "Volume",
    "warehouse.unitCategory.count": "Count",
    "warehouse.unitCategory.other": "Other",

    // --- Material.MaterialType ---
    "warehouse.materialType.cement": "Cement",
    "warehouse.materialType.steel": "Steel",
    "warehouse.materialType.brick": "Brick",
    "warehouse.materialType.sand": "Sand",
    "warehouse.materialType.aggregate": "Aggregate",
    "warehouse.materialType.wood": "Wood",
    "warehouse.materialType.cable": "Cable",
    "warehouse.materialType.pipe": "Pipe",
    "warehouse.materialType.paint": "Paint",
    "warehouse.materialType.tile": "Tile",
    "warehouse.materialType.glass": "Glass",
    "warehouse.materialType.insulation": "Insulation",
    "warehouse.materialType.equipment_part": "Equipment part",
    "warehouse.materialType.consumable": "Consumable",
    "warehouse.materialType.other": "Other",

    // --- Material.Status ---
    "warehouse.materialStatus.draft": "Draft",
    "warehouse.materialStatus.active": "Active",
    "warehouse.materialStatus.archived": "Archived",

    // --- MaterialBarcode.BarcodeType ---
    "warehouse.barcodeType.ean13": "EAN-13",
    "warehouse.barcodeType.code128": "Code 128",
    "warehouse.barcodeType.qr": "QR code",
    "warehouse.barcodeType.manual": "Manual",

    // --- Warehouse.WarehouseType ---
    "warehouse.warehouseType.central": "Central",
    "warehouse.warehouseType.project": "Project",
    "warehouse.warehouseType.temporary": "Temporary",
    "warehouse.warehouseType.site": "Site",
    "warehouse.warehouseType.returns": "Returns",
    "warehouse.warehouseType.quarantine": "Quarantine",

    // --- Warehouse.Status ---
    "warehouse.warehouseStatus.active": "Active",
    "warehouse.warehouseStatus.inactive": "Inactive",

    // --- WarehouseLocation.Kind ---
    "warehouse.locationKind.zone": "Zone",
    "warehouse.locationKind.aisle": "Aisle",
    "warehouse.locationKind.rack": "Rack",
    "warehouse.locationKind.shelf": "Shelf",
    "warehouse.locationKind.bin": "Bin",

    // --- StockMovement.MovementType ---
    "warehouse.movementType.receipt": "Receipt",
    "warehouse.movementType.issue": "Issue",
    "warehouse.movementType.transfer_out": "Transfer out",
    "warehouse.movementType.transfer_in": "Transfer in",
    "warehouse.movementType.return_to_warehouse": "Return to warehouse",
    "warehouse.movementType.return_to_supplier": "Return to supplier",
    "warehouse.movementType.adjustment_in": "Adjustment in",
    "warehouse.movementType.adjustment_out": "Adjustment out",
    "warehouse.movementType.reservation": "Reservation",
    "warehouse.movementType.reservation_release": "Reservation release",
    "warehouse.movementType.consumption": "Consumption",
    "warehouse.movementType.reversal": "Reversal",

    // --- StockMovement.Status ---
    "warehouse.movementStatus.draft": "Draft",
    "warehouse.movementStatus.posted": "Posted",
    "warehouse.movementStatus.reversed": "Reversed",
    "warehouse.movementStatus.cancelled": "Cancelled",

    // --- StockReservation.Status ---
    "warehouse.reservationStatus.active": "Active",
    "warehouse.reservationStatus.released": "Released",
    "warehouse.reservationStatus.consumed": "Consumed",
    "warehouse.reservationStatus.expired": "Expired",

    // --- StockCount.Status ---
    "warehouse.countStatus.draft": "Draft",
    "warehouse.countStatus.in_progress": "In progress",
    "warehouse.countStatus.submitted": "Submitted",
    "warehouse.countStatus.approved": "Approved",
    "warehouse.countStatus.posted": "Posted",
    "warehouse.countStatus.cancelled": "Cancelled",

    // --- GoodsReceipt.Status ---
    "warehouse.receiptStatus.draft": "Draft",
    "warehouse.receiptStatus.received": "Received",
    "warehouse.receiptStatus.inspection_pending": "Inspection pending",
    "warehouse.receiptStatus.accepted": "Accepted",
    "warehouse.receiptStatus.partially_accepted": "Partially accepted",
    "warehouse.receiptStatus.rejected": "Rejected",
    "warehouse.receiptStatus.posted": "Posted",
    "warehouse.receiptStatus.reversed": "Reversed",

    // --- ReceivingInspection.Status ---
    "warehouse.receivingInspectionStatus.pending": "Pending",
    "warehouse.receivingInspectionStatus.passed": "Passed",
    "warehouse.receivingInspectionStatus.failed": "Failed",
    "warehouse.receivingInspectionStatus.partial": "Partial",

    // --- SupplierReturn.Status ---
    "warehouse.supplierReturnStatus.draft": "Draft",
    "warehouse.supplierReturnStatus.approved": "Approved",
    "warehouse.supplierReturnStatus.dispatched": "Dispatched",
    "warehouse.supplierReturnStatus.closed": "Closed",
    "warehouse.supplierReturnStatus.cancelled": "Cancelled",

    // --- MaterialIssue.Status ---
    "warehouse.issueStatus.draft": "Draft",
    "warehouse.issueStatus.requested": "Requested",
    "warehouse.issueStatus.approved": "Approved",
    "warehouse.issueStatus.issued": "Issued",
    "warehouse.issueStatus.partially_returned": "Partially returned",
    "warehouse.issueStatus.closed": "Closed",
    "warehouse.issueStatus.cancelled": "Cancelled",

    // --- MaterialConsumption.Status ---
    "warehouse.consumptionStatus.draft": "Draft",
    "warehouse.consumptionStatus.submitted": "Submitted",
    "warehouse.consumptionStatus.approved": "Approved",

    // --- MaterialReturn.Status ---
    "warehouse.returnStatus.draft": "Draft",
    "warehouse.returnStatus.approved": "Approved",
    "warehouse.returnStatus.received": "Received",
    "warehouse.returnStatus.cancelled": "Cancelled",

    // --- MaterialReturn.Condition ---
    "warehouse.returnCondition.ok": "Good",
    "warehouse.returnCondition.damaged": "Damaged",

    // --- MaterialWaste.Status ---
    "warehouse.wasteStatus.draft": "Draft",
    "warehouse.wasteStatus.approved": "Approved",
    "warehouse.wasteStatus.posted": "Posted",

    "warehouse.batchQuality.ok": "OK",
    "warehouse.batchQuality.quarantine": "Quarantine",
    "warehouse.batchQuality.rejected": "Rejected",

    "warehouse.serialStatus.in_stock": "In stock",
    "warehouse.serialStatus.issued": "Issued",
    "warehouse.serialStatus.retired": "Retired",

    "warehouse.receiptAttachmentKind.goods": "Goods photo",
    "warehouse.receiptAttachmentKind.damage": "Damage photo",
    "warehouse.receiptAttachmentKind.document": "Document",
  },
};
