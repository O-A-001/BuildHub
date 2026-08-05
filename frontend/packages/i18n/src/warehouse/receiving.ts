// Матни бахши 6.6 (GRN): қабули мол, санҷиши қабул, баргардонӣ ба
// таъминкунанда.

import type { WarehouseNamespace } from "./types";

export const receiving: WarehouseNamespace = {
  tg: {
    "warehouse.receiving.title": "Қабули мол",
    "warehouse.receiving.subtitle": "Қабул, санҷиш ва пости борҳо",
    "warehouse.receiving.createTitle": "Қабули нав",
    "warehouse.receiving.emptyTitle": "Ҳоло қабул нест",
    "warehouse.receiving.emptyHint": "Аз рӯи фармоиш ё бе он қабули нав созед.",

    // --- майдонҳо ---
    "warehouse.receiving.field.number": "Рақам",
    "warehouse.receiving.field.order": "Фармоиш",
    "warehouse.receiving.field.supplier": "Таъминкунанда",
    "warehouse.receiving.field.warehouse": "Анбор",
    "warehouse.receiving.field.delivery": "Интиқол",
    "warehouse.receiving.field.status": "Ҳолат",
    "warehouse.receiving.field.receivedAt": "Вақти қабул",
    "warehouse.receiving.field.postedAt": "Вақти пост",
    "warehouse.receiving.line.material": "Мавод",
    "warehouse.receiving.line.quantityReceived": "Қабулшуда",
    "warehouse.receiving.line.quantityAccepted": "Пазируфта",
    "warehouse.receiving.line.quantityRejected": "Радшуда",
    "warehouse.receiving.line.quantityDamaged": "Осебдида",
    "warehouse.receiving.line.batch": "Партия",
    "warehouse.receiving.line.batchNumber": "Рақами партия",
    "warehouse.receiving.line.expiryDate": "Мӯҳлати истифода",
    "warehouse.receiving.line.location": "Ҷойгир",
    "warehouse.receiving.line.note": "Қайд",

    // --- амалҳо ---
    "warehouse.receiving.action.receive": "Қабул кардан",
    "warehouse.receiving.action.inspect": "Санҷидан",
    "warehouse.receiving.action.post": "Пост кардан",
    "warehouse.receiving.action.reverse": "Баръакс кардан",
    "warehouse.receiving.requireInspection": "Санҷиш ҳатмӣ",
    "warehouse.receiving.requireInspectionHint":
      "Бо ин байрақ пост то анҷоми санҷиш баста мемонад.",
    "warehouse.receiving.overReceiptWarning":
      "Миқдори қабулшуда аз фармоиш зиёд аст — қабули барзиёд; сервер метавонад онро рад кунад.",

    // --- санҷиши қабул ---
    "warehouse.receiving.inspection.title": "Санҷишҳои қабул",
    "warehouse.receiving.inspection.empty": "Ҳоло санҷиш нест",
    "warehouse.receiving.inspection.inspector": "Санҷишгар",
    "warehouse.receiving.inspection.notes": "Қайдҳо",
    "warehouse.receiving.inspection.quantityPassed": "Гузашт",
    "warehouse.receiving.inspection.quantityFailed": "Нагузашт",
    "warehouse.receiving.inspection.quarantine": "Карантин",
    "warehouse.receiving.inspection.readOnlyHint":
      "Санҷишро амали «Санҷидан»-и қабул месозад — ин ҷо танҳо хониш аст.",

    // --- баргардонӣ ба таъминкунанда ---
    "warehouse.receiving.supplierReturn.title": "Баргардонӣ ба таъминкунанда",
    "warehouse.receiving.supplierReturn.empty": "Ҳоло баргардонӣ нест",
    "warehouse.receiving.supplierReturn.createTitle": "Баргардонии нав",
    "warehouse.receiving.supplierReturn.receipt": "Қабул",
    "warehouse.receiving.supplierReturn.reason": "Сабаб",
    "warehouse.receiving.supplierReturn.action.approve": "Тасдиқ",
    "warehouse.receiving.supplierReturn.action.dispatch": "Фиристодан",
  },

  ru: {
    "warehouse.receiving.title": "Приёмка товара",
    "warehouse.receiving.subtitle": "Приёмка, проверка и проведение грузов",
    "warehouse.receiving.createTitle": "Новая приёмка",
    "warehouse.receiving.emptyTitle": "Приёмок пока нет",
    "warehouse.receiving.emptyHint": "Создайте приёмку по заказу или без него.",

    // --- поля ---
    "warehouse.receiving.field.number": "Номер",
    "warehouse.receiving.field.order": "Заказ",
    "warehouse.receiving.field.supplier": "Поставщик",
    "warehouse.receiving.field.warehouse": "Склад",
    "warehouse.receiving.field.delivery": "Поставка",
    "warehouse.receiving.field.status": "Статус",
    "warehouse.receiving.field.receivedAt": "Время получения",
    "warehouse.receiving.field.postedAt": "Время проведения",
    "warehouse.receiving.line.material": "Материал",
    "warehouse.receiving.line.quantityReceived": "Получено",
    "warehouse.receiving.line.quantityAccepted": "Принято",
    "warehouse.receiving.line.quantityRejected": "Отклонено",
    "warehouse.receiving.line.quantityDamaged": "Повреждено",
    "warehouse.receiving.line.batch": "Партия",
    "warehouse.receiving.line.batchNumber": "Номер партии",
    "warehouse.receiving.line.expiryDate": "Срок годности",
    "warehouse.receiving.line.location": "Локация",
    "warehouse.receiving.line.note": "Заметка",

    // --- действия ---
    "warehouse.receiving.action.receive": "Принять",
    "warehouse.receiving.action.inspect": "Проверить",
    "warehouse.receiving.action.post": "Провести",
    "warehouse.receiving.action.reverse": "Сторнировать",
    "warehouse.receiving.requireInspection": "Проверка обязательна",
    "warehouse.receiving.requireInspectionHint":
      "С этим флагом проведение закрыто до завершения проверки.",
    "warehouse.receiving.overReceiptWarning":
      "Принятое количество больше заказанного — сверхприёмка; сервер может её отклонить.",

    // --- входная проверка ---
    "warehouse.receiving.inspection.title": "Входные проверки",
    "warehouse.receiving.inspection.empty": "Проверок пока нет",
    "warehouse.receiving.inspection.inspector": "Проверяющий",
    "warehouse.receiving.inspection.notes": "Заметки",
    "warehouse.receiving.inspection.quantityPassed": "Прошло",
    "warehouse.receiving.inspection.quantityFailed": "Не прошло",
    "warehouse.receiving.inspection.quarantine": "Карантин",
    "warehouse.receiving.inspection.readOnlyHint":
      "Проверку создаёт действие «Проверить» приёмки — здесь только чтение.",

    // --- возврат поставщику ---
    "warehouse.receiving.supplierReturn.title": "Возврат поставщику",
    "warehouse.receiving.supplierReturn.empty": "Возвратов пока нет",
    "warehouse.receiving.supplierReturn.createTitle": "Новый возврат",
    "warehouse.receiving.supplierReturn.receipt": "Приёмка",
    "warehouse.receiving.supplierReturn.reason": "Причина",
    "warehouse.receiving.supplierReturn.action.approve": "Утвердить",
    "warehouse.receiving.supplierReturn.action.dispatch": "Отправить",
  },

  en: {
    "warehouse.receiving.title": "Goods receiving",
    "warehouse.receiving.subtitle": "Receiving, inspection and posting of cargo",
    "warehouse.receiving.createTitle": "New receipt",
    "warehouse.receiving.emptyTitle": "No receipts yet",
    "warehouse.receiving.emptyHint": "Create a receipt against an order or without one.",

    // --- fields ---
    "warehouse.receiving.field.number": "Number",
    "warehouse.receiving.field.order": "Order",
    "warehouse.receiving.field.supplier": "Supplier",
    "warehouse.receiving.field.warehouse": "Warehouse",
    "warehouse.receiving.field.delivery": "Delivery",
    "warehouse.receiving.field.status": "Status",
    "warehouse.receiving.field.receivedAt": "Received at",
    "warehouse.receiving.field.postedAt": "Posted at",
    "warehouse.receiving.line.material": "Material",
    "warehouse.receiving.line.quantityReceived": "Received",
    "warehouse.receiving.line.quantityAccepted": "Accepted",
    "warehouse.receiving.line.quantityRejected": "Rejected",
    "warehouse.receiving.line.quantityDamaged": "Damaged",
    "warehouse.receiving.line.batch": "Batch",
    "warehouse.receiving.line.batchNumber": "Batch number",
    "warehouse.receiving.line.expiryDate": "Expiry date",
    "warehouse.receiving.line.location": "Location",
    "warehouse.receiving.line.note": "Note",

    // --- actions ---
    "warehouse.receiving.action.receive": "Receive",
    "warehouse.receiving.action.inspect": "Inspect",
    "warehouse.receiving.action.post": "Post",
    "warehouse.receiving.action.reverse": "Reverse",
    "warehouse.receiving.requireInspection": "Inspection required",
    "warehouse.receiving.requireInspectionHint":
      "With this flag posting stays locked until the inspection is done.",
    "warehouse.receiving.overReceiptWarning":
      "Received quantity exceeds the order — over-receipt; the server may reject it.",

    // --- receiving inspection ---
    "warehouse.receiving.inspection.title": "Receiving inspections",
    "warehouse.receiving.inspection.empty": "No inspections yet",
    "warehouse.receiving.inspection.inspector": "Inspector",
    "warehouse.receiving.inspection.notes": "Notes",
    "warehouse.receiving.inspection.quantityPassed": "Passed",
    "warehouse.receiving.inspection.quantityFailed": "Failed",
    "warehouse.receiving.inspection.quarantine": "Quarantine",
    "warehouse.receiving.inspection.readOnlyHint":
      "Inspections are created by the receipt's Inspect action — read-only here.",

    // --- supplier return ---
    "warehouse.receiving.supplierReturn.title": "Return to supplier",
    "warehouse.receiving.supplierReturn.empty": "No returns yet",
    "warehouse.receiving.supplierReturn.createTitle": "New return",
    "warehouse.receiving.supplierReturn.receipt": "Receipt",
    "warehouse.receiving.supplierReturn.reason": "Reason",
    "warehouse.receiving.supplierReturn.action.approve": "Approve",
    "warehouse.receiving.supplierReturn.action.dispatch": "Dispatch",
  },
};
