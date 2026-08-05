// Матни бахши 6.4: анборҳо, ҷойгирҳо, баланс, ҳаракатҳо, интиқол, банд,
// барӯйхатгирӣ.

import type { WarehouseNamespace } from "./types";

export const stock: WarehouseNamespace = {
  tg: {
    // --- анборҳо ---
    "warehouse.stock.warehousesTitle": "Анборҳо",
    "warehouse.stock.warehousesEmpty": "Ҳоло анбор нест",
    "warehouse.stock.warehouse.code": "Код",
    "warehouse.stock.warehouse.name": "Ном",
    "warehouse.stock.warehouse.type": "Навъ",
    "warehouse.stock.warehouse.branch": "Филиал",
    "warehouse.stock.warehouse.project": "Лоиҳа",
    "warehouse.stock.warehouse.address": "Суроға",
    "warehouse.stock.warehouse.manager": "Мудир",
    "warehouse.stock.warehouse.status": "Ҳолат",
    "warehouse.stock.warehouse.defaultReceivingLocation": "Ҷойгири қабули пешфарз",
    "warehouse.stock.warehouse.defaultIssueLocation": "Ҷойгири додани пешфарз",

    // --- ҷойгирҳо ---
    "warehouse.stock.locationsTitle": "Ҷойгирҳо",
    "warehouse.stock.locationsEmpty": "Ҳоло ҷойгир нест",
    "warehouse.stock.location.kind": "Навъ",
    "warehouse.stock.location.code": "Код",
    "warehouse.stock.location.parent": "Ҷойгири волид",
    "warehouse.stock.location.isActive": "Фаъол",

    // --- баланс ---
    "warehouse.stock.itemsTitle": "Захира",
    "warehouse.stock.itemsEmpty": "Захира нест",
    "warehouse.stock.itemsEmptyHint": "Баланс пас аз пости аввалин қабул пайдо мешавад.",
    "warehouse.stock.item.onHand": "Дар анбор",
    "warehouse.stock.item.reserved": "Бандшуда",
    "warehouse.stock.item.inTransit": "Дар роҳ",
    "warehouse.stock.item.available": "Дастрас",
    "warehouse.stock.item.averageCost": "Арзиши миёна",
    "warehouse.stock.item.batch": "Партия",
    "warehouse.stock.item.serial": "Рақами силсилавӣ",
    "warehouse.stock.item.readOnlyHint":
      "Баланс танҳо хониш аст — онро танҳо ҳуҷҷати ҳаракат тағйир медиҳад.",

    // --- ҳаракатҳо ---
    "warehouse.stock.movementsTitle": "Ҳаракатҳои захира",
    "warehouse.stock.movementsEmpty": "Ҳоло ҳаракат нест",
    "warehouse.stock.movement.number": "Рақам",
    "warehouse.stock.movement.type": "Навъ",
    "warehouse.stock.movement.status": "Ҳолат",
    "warehouse.stock.movement.warehouse": "Анбор",
    "warehouse.stock.movement.destinationWarehouse": "Анбори қабулкунанда",
    "warehouse.stock.movement.reference": "Истинод",
    "warehouse.stock.movement.postedAt": "Вақти пост",
    "warehouse.stock.movement.fromLocation": "Аз ҷойгир",
    "warehouse.stock.movement.toLocation": "Ба ҷойгир",
    "warehouse.stock.movement.action.post": "Пост кардан",
    "warehouse.stock.movement.action.reverse": "Баръакс кардан",
    "warehouse.stock.movement.action.cancel": "Бекор кардан",
    "warehouse.stock.movement.reverseHint":
      "Баръакскунӣ ҳуҷҷати НАВи ислоҳ месозад — ҳуҷҷати кӯҳна тағйир намеёбад.",

    // --- интиқол ---
    "warehouse.stock.transferTitle": "Интиқоли байни анборҳо",
    "warehouse.stock.transfer.source": "Анбори ирсолкунанда",
    "warehouse.stock.transfer.destination": "Анбори қабулкунанда",
    "warehouse.stock.transfer.create": "Интиқоли нав",
    "warehouse.stock.transfer.atomicHint":
      "Баромад ва даромад дар як амалиёт сохта мешаванд — нимкора намемонад.",

    // --- банд ---
    "warehouse.stock.reservationsTitle": "Бандҳои захира",
    "warehouse.stock.reservationsEmpty": "Ҳоло банд нест",
    "warehouse.stock.reservation.material": "Мавод",
    "warehouse.stock.reservation.project": "Лоиҳа",
    "warehouse.stock.reservation.task": "Вазифа",
    "warehouse.stock.reservation.status": "Ҳолат",
    "warehouse.stock.reservation.expiresAt": "Мӯҳлат то",
    "warehouse.stock.reservation.action.release": "Озод кардан",
    "warehouse.stock.reservation.action.consume": "Истеъмол кардан",

    // --- барӯйхатгирӣ ---
    "warehouse.stock.countsTitle": "Барӯйхатгирӣ",
    "warehouse.stock.countsEmpty": "Ҳоло барӯйхатгирӣ нест",
    "warehouse.stock.count.number": "Рақам",
    "warehouse.stock.count.warehouse": "Анбор",
    "warehouse.stock.count.status": "Ҳолат",
    "warehouse.stock.count.snapshotTakenAt": "Вақти снапшот",
    "warehouse.stock.count.snapshotQuantity": "Миқдори снапшот",
    "warehouse.stock.count.countedQuantity": "Миқдори шумурда",
    "warehouse.stock.count.variance": "Фарқият",
    "warehouse.stock.count.action.start": "Оғоз",
    "warehouse.stock.count.action.submit": "Пешниҳод",
    "warehouse.stock.count.action.approve": "Тасдиқ",
    "warehouse.stock.count.action.post": "Пост кардан",
    "warehouse.stock.count.action.cancel": "Бекор кардан",
    "warehouse.stock.count.zeroAllowedHint":
      "Сифр иҷозат аст: «шумурдем — воқеан 0» ҳолати муқаррарист.",
  },

  ru: {
    // --- склады ---
    "warehouse.stock.warehousesTitle": "Склады",
    "warehouse.stock.warehousesEmpty": "Складов пока нет",
    "warehouse.stock.warehouse.code": "Код",
    "warehouse.stock.warehouse.name": "Название",
    "warehouse.stock.warehouse.type": "Тип",
    "warehouse.stock.warehouse.branch": "Филиал",
    "warehouse.stock.warehouse.project": "Проект",
    "warehouse.stock.warehouse.address": "Адрес",
    "warehouse.stock.warehouse.manager": "Заведующий",
    "warehouse.stock.warehouse.status": "Статус",
    "warehouse.stock.warehouse.defaultReceivingLocation": "Локация приёмки по умолчанию",
    "warehouse.stock.warehouse.defaultIssueLocation": "Локация выдачи по умолчанию",

    // --- локации ---
    "warehouse.stock.locationsTitle": "Локации",
    "warehouse.stock.locationsEmpty": "Локаций пока нет",
    "warehouse.stock.location.kind": "Тип",
    "warehouse.stock.location.code": "Код",
    "warehouse.stock.location.parent": "Родительская локация",
    "warehouse.stock.location.isActive": "Активна",

    // --- остатки ---
    "warehouse.stock.itemsTitle": "Остатки",
    "warehouse.stock.itemsEmpty": "Остатков нет",
    "warehouse.stock.itemsEmptyHint": "Остаток появится после проведения первой приёмки.",
    "warehouse.stock.item.onHand": "На складе",
    "warehouse.stock.item.reserved": "В резерве",
    "warehouse.stock.item.inTransit": "В пути",
    "warehouse.stock.item.available": "Доступно",
    "warehouse.stock.item.averageCost": "Средняя стоимость",
    "warehouse.stock.item.batch": "Партия",
    "warehouse.stock.item.serial": "Серийный номер",
    "warehouse.stock.item.readOnlyHint":
      "Остаток только для чтения — его меняет только документ движения.",

    // --- движения ---
    "warehouse.stock.movementsTitle": "Движения запаса",
    "warehouse.stock.movementsEmpty": "Движений пока нет",
    "warehouse.stock.movement.number": "Номер",
    "warehouse.stock.movement.type": "Тип",
    "warehouse.stock.movement.status": "Статус",
    "warehouse.stock.movement.warehouse": "Склад",
    "warehouse.stock.movement.destinationWarehouse": "Склад-получатель",
    "warehouse.stock.movement.reference": "Ссылка",
    "warehouse.stock.movement.postedAt": "Время проведения",
    "warehouse.stock.movement.fromLocation": "Из локации",
    "warehouse.stock.movement.toLocation": "В локацию",
    "warehouse.stock.movement.action.post": "Провести",
    "warehouse.stock.movement.action.reverse": "Сторнировать",
    "warehouse.stock.movement.action.cancel": "Отменить",
    "warehouse.stock.movement.reverseHint":
      "Сторно создаёт НОВЫЙ корректирующий документ — старый не меняется.",

    // --- перемещение ---
    "warehouse.stock.transferTitle": "Перемещение между складами",
    "warehouse.stock.transfer.source": "Склад-отправитель",
    "warehouse.stock.transfer.destination": "Склад-получатель",
    "warehouse.stock.transfer.create": "Новое перемещение",
    "warehouse.stock.transfer.atomicHint":
      "Расход и приход создаются одной операцией — половинок не бывает.",

    // --- резервы ---
    "warehouse.stock.reservationsTitle": "Резервы запаса",
    "warehouse.stock.reservationsEmpty": "Резервов пока нет",
    "warehouse.stock.reservation.material": "Материал",
    "warehouse.stock.reservation.project": "Проект",
    "warehouse.stock.reservation.task": "Задача",
    "warehouse.stock.reservation.status": "Статус",
    "warehouse.stock.reservation.expiresAt": "Действует до",
    "warehouse.stock.reservation.action.release": "Снять",
    "warehouse.stock.reservation.action.consume": "Использовать",

    // --- инвентаризация ---
    "warehouse.stock.countsTitle": "Инвентаризации",
    "warehouse.stock.countsEmpty": "Инвентаризаций пока нет",
    "warehouse.stock.count.number": "Номер",
    "warehouse.stock.count.warehouse": "Склад",
    "warehouse.stock.count.status": "Статус",
    "warehouse.stock.count.snapshotTakenAt": "Время снимка",
    "warehouse.stock.count.snapshotQuantity": "Количество по снимку",
    "warehouse.stock.count.countedQuantity": "Подсчитанное количество",
    "warehouse.stock.count.variance": "Расхождение",
    "warehouse.stock.count.action.start": "Начать",
    "warehouse.stock.count.action.submit": "Подать",
    "warehouse.stock.count.action.approve": "Утвердить",
    "warehouse.stock.count.action.post": "Провести",
    "warehouse.stock.count.action.cancel": "Отменить",
    "warehouse.stock.count.zeroAllowedHint":
      "Ноль допустим: «посчитали — действительно 0» — обычная ситуация.",
  },

  en: {
    // --- warehouses ---
    "warehouse.stock.warehousesTitle": "Warehouses",
    "warehouse.stock.warehousesEmpty": "No warehouses yet",
    "warehouse.stock.warehouse.code": "Code",
    "warehouse.stock.warehouse.name": "Name",
    "warehouse.stock.warehouse.type": "Type",
    "warehouse.stock.warehouse.branch": "Branch",
    "warehouse.stock.warehouse.project": "Project",
    "warehouse.stock.warehouse.address": "Address",
    "warehouse.stock.warehouse.manager": "Manager",
    "warehouse.stock.warehouse.status": "Status",
    "warehouse.stock.warehouse.defaultReceivingLocation": "Default receiving location",
    "warehouse.stock.warehouse.defaultIssueLocation": "Default issue location",

    // --- locations ---
    "warehouse.stock.locationsTitle": "Locations",
    "warehouse.stock.locationsEmpty": "No locations yet",
    "warehouse.stock.location.kind": "Kind",
    "warehouse.stock.location.code": "Code",
    "warehouse.stock.location.parent": "Parent location",
    "warehouse.stock.location.isActive": "Active",

    // --- stock items ---
    "warehouse.stock.itemsTitle": "Stock",
    "warehouse.stock.itemsEmpty": "No stock",
    "warehouse.stock.itemsEmptyHint": "Stock appears after the first posted receipt.",
    "warehouse.stock.item.onHand": "On hand",
    "warehouse.stock.item.reserved": "Reserved",
    "warehouse.stock.item.inTransit": "In transit",
    "warehouse.stock.item.available": "Available",
    "warehouse.stock.item.averageCost": "Average cost",
    "warehouse.stock.item.batch": "Batch",
    "warehouse.stock.item.serial": "Serial number",
    "warehouse.stock.item.readOnlyHint":
      "The balance is read-only — only a movement document changes it.",

    // --- movements ---
    "warehouse.stock.movementsTitle": "Stock movements",
    "warehouse.stock.movementsEmpty": "No movements yet",
    "warehouse.stock.movement.number": "Number",
    "warehouse.stock.movement.type": "Type",
    "warehouse.stock.movement.status": "Status",
    "warehouse.stock.movement.warehouse": "Warehouse",
    "warehouse.stock.movement.destinationWarehouse": "Destination warehouse",
    "warehouse.stock.movement.reference": "Reference",
    "warehouse.stock.movement.postedAt": "Posted at",
    "warehouse.stock.movement.fromLocation": "From location",
    "warehouse.stock.movement.toLocation": "To location",
    "warehouse.stock.movement.action.post": "Post",
    "warehouse.stock.movement.action.reverse": "Reverse",
    "warehouse.stock.movement.action.cancel": "Cancel",
    "warehouse.stock.movement.reverseHint":
      "A reversal creates a NEW correcting document — the old one never changes.",

    // --- transfer ---
    "warehouse.stock.transferTitle": "Inter-warehouse transfer",
    "warehouse.stock.transfer.source": "Source warehouse",
    "warehouse.stock.transfer.destination": "Destination warehouse",
    "warehouse.stock.transfer.create": "New transfer",
    "warehouse.stock.transfer.atomicHint":
      "The out and in legs are created in one operation — no halves.",

    // --- reservations ---
    "warehouse.stock.reservationsTitle": "Stock reservations",
    "warehouse.stock.reservationsEmpty": "No reservations yet",
    "warehouse.stock.reservation.material": "Material",
    "warehouse.stock.reservation.project": "Project",
    "warehouse.stock.reservation.task": "Task",
    "warehouse.stock.reservation.status": "Status",
    "warehouse.stock.reservation.expiresAt": "Expires at",
    "warehouse.stock.reservation.action.release": "Release",
    "warehouse.stock.reservation.action.consume": "Consume",

    // --- stock counts ---
    "warehouse.stock.countsTitle": "Stock counts",
    "warehouse.stock.countsEmpty": "No stock counts yet",
    "warehouse.stock.count.number": "Number",
    "warehouse.stock.count.warehouse": "Warehouse",
    "warehouse.stock.count.status": "Status",
    "warehouse.stock.count.snapshotTakenAt": "Snapshot taken at",
    "warehouse.stock.count.snapshotQuantity": "Snapshot quantity",
    "warehouse.stock.count.countedQuantity": "Counted quantity",
    "warehouse.stock.count.variance": "Variance",
    "warehouse.stock.count.action.start": "Start",
    "warehouse.stock.count.action.submit": "Submit",
    "warehouse.stock.count.action.approve": "Approve",
    "warehouse.stock.count.action.post": "Post",
    "warehouse.stock.count.action.cancel": "Cancel",
    "warehouse.stock.count.zeroAllowedHint":
      "Zero is allowed: counting to an actual 0 is a normal situation.",
  },
};
