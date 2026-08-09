// Матни бахши таҷҳизот: категорияҳо, парк, таъинҳо ва сабти истифода.
//
// СЕ префикс дар ЯК файл (items/assignments/usage) — ҳамаашон як флоуи
// «таҷҳизот ба лоиҳа» ҳастанд ва якҷоя тағйир меёбанд.

import type { EquipmentNamespace } from "./types";

export const items: EquipmentNamespace = {
  tg: {
    // --- парк ---
    "equipment.items.title": "Парки таҷҳизот",
    "equipment.items.subtitle": "Ҳамаи таҷҳизоти ширкат",
    "equipment.items.createTitle": "Таҷҳизоти нав",
    "equipment.items.editTitle": "Таҳрири таҷҳизот",
    "equipment.items.emptyTitle": "Ҳоло таҷҳизот нест",
    "equipment.items.emptyHint": "Таҷҳизоти аввалро ба парк илова кунед.",
    "equipment.items.field.code": "Код",
    "equipment.items.field.name": "Ном",
    "equipment.items.field.category": "Категория",
    "equipment.items.field.manufacturer": "Истеҳсолкунанда",
    "equipment.items.field.modelName": "Модел",
    "equipment.items.field.serialNumber": "Рақами силсилавӣ",
    "equipment.items.field.year": "Соли барориш",
    "equipment.items.field.ownership": "Моликият",
    "equipment.items.field.status": "Ҳолат",
    "equipment.items.field.warehouse": "Анбори нигоҳдорӣ",
    "equipment.items.field.currentProject": "Лоиҳаи ҷорӣ",
    "equipment.items.field.meterType": "Навъи ҳисобкунак",
    "equipment.items.field.meterValue": "Нишондоди ҳисобкунак",
    "equipment.items.field.maintenanceIntervalValue": "Фосилаи хизматрасонӣ (ҳисобкунак)",
    "equipment.items.field.maintenanceIntervalDays": "Фосилаи хизматрасонӣ (рӯз)",
    "equipment.items.field.lastMaintenanceAt": "Хизматрасонии охирин",
    "equipment.items.action.assign": "Таъин ба лоиҳа",
    "equipment.items.action.return": "Баргардонидан",
    "equipment.items.action.startMaintenance": "Оғози хизматрасонӣ",
    "equipment.items.statusHint":
      "Ҳолат танҳо аз амалҳо тағйир меёбад — таҳрири одӣ онро намебинад.",

    // --- категорияҳо ---
    "equipment.items.categoriesTitle": "Категорияҳои таҷҳизот",
    "equipment.items.categoriesEmpty": "Ҳоло категория нест",
    "equipment.items.categoryName": "Ном",
    "equipment.items.categoryCode": "Код",

    // --- таъинҳо ---
    "equipment.assignments.title": "Таъинҳо",
    "equipment.assignments.subtitle": "Таърихи таъини таҷҳизот ба лоиҳаҳо",
    "equipment.assignments.emptyTitle": "Ҳоло таъин нест",
    "equipment.assignments.emptyHint":
      "Таъин аз амали «Таъин ба лоиҳа»-и таҷҳизот пайдо мешавад.",
    "equipment.assignments.field.equipment": "Таҷҳизот",
    "equipment.assignments.field.project": "Лоиҳа",
    "equipment.assignments.field.task": "Вазифа",
    "equipment.assignments.field.responsible": "Масъул",
    "equipment.assignments.field.startedAt": "Оғоз",
    "equipment.assignments.field.expectedReturnAt": "Баргашти интизорӣ",
    "equipment.assignments.field.returnedAt": "Баргашти воқеӣ",
    "equipment.assignments.field.conditionOut": "Ҳолат ҳангоми додан",
    "equipment.assignments.field.conditionIn": "Ҳолат ҳангоми баргашт",
    "equipment.assignments.field.status": "Ҳолат",

    // --- сабти истифода ---
    "equipment.usage.title": "Сабти истифода",
    "equipment.usage.subtitle": "Соатҳо ва нишондоди ҳисобкунак",
    "equipment.usage.createTitle": "Сабти нав",
    "equipment.usage.emptyTitle": "Ҳоло сабт нест",
    "equipment.usage.emptyHint": "Истифодаи ҳаррӯзаро сабт кунед.",
    "equipment.usage.field.date": "Сана",
    "equipment.usage.field.hours": "Соатҳо",
    "equipment.usage.field.meterReading": "Нишондоди ҳисобкунак",
    "equipment.usage.field.operatorLabel": "Оператор",
    "equipment.usage.appendOnlyHint":
      "Изи append-only аст: сабт таҳрир ё ҳазф намешавад.",
    "equipment.usage.eitherRequiredHint":
      "Ақаллан яке аз соатҳо ё нишондоди ҳисобкунак ҳатмист.",
  },

  ru: {
    // --- парк ---
    "equipment.items.title": "Парк техники",
    "equipment.items.subtitle": "Вся техника компании",
    "equipment.items.createTitle": "Новая техника",
    "equipment.items.editTitle": "Изменение техники",
    "equipment.items.emptyTitle": "Техники пока нет",
    "equipment.items.emptyHint": "Добавьте первую единицу техники в парк.",
    "equipment.items.field.code": "Код",
    "equipment.items.field.name": "Название",
    "equipment.items.field.category": "Категория",
    "equipment.items.field.manufacturer": "Производитель",
    "equipment.items.field.modelName": "Модель",
    "equipment.items.field.serialNumber": "Серийный номер",
    "equipment.items.field.year": "Год выпуска",
    "equipment.items.field.ownership": "Владение",
    "equipment.items.field.status": "Статус",
    "equipment.items.field.warehouse": "Склад хранения",
    "equipment.items.field.currentProject": "Текущий проект",
    "equipment.items.field.meterType": "Тип счётчика",
    "equipment.items.field.meterValue": "Показание счётчика",
    "equipment.items.field.maintenanceIntervalValue": "Интервал обслуживания (счётчик)",
    "equipment.items.field.maintenanceIntervalDays": "Интервал обслуживания (дней)",
    "equipment.items.field.lastMaintenanceAt": "Последнее обслуживание",
    "equipment.items.action.assign": "Назначить проекту",
    "equipment.items.action.return": "Вернуть",
    "equipment.items.action.startMaintenance": "Начать обслуживание",
    "equipment.items.statusHint":
      "Статус меняется только действиями — обычное редактирование его не видит.",

    // --- категории ---
    "equipment.items.categoriesTitle": "Категории техники",
    "equipment.items.categoriesEmpty": "Категорий пока нет",
    "equipment.items.categoryName": "Название",
    "equipment.items.categoryCode": "Код",

    // --- назначения ---
    "equipment.assignments.title": "Назначения",
    "equipment.assignments.subtitle": "История назначений техники проектам",
    "equipment.assignments.emptyTitle": "Назначений пока нет",
    "equipment.assignments.emptyHint":
      "Назначение появляется из действия «Назначить проекту».",
    "equipment.assignments.field.equipment": "Техника",
    "equipment.assignments.field.project": "Проект",
    "equipment.assignments.field.task": "Задача",
    "equipment.assignments.field.responsible": "Ответственный",
    "equipment.assignments.field.startedAt": "Начало",
    "equipment.assignments.field.expectedReturnAt": "Ожидаемый возврат",
    "equipment.assignments.field.returnedAt": "Фактический возврат",
    "equipment.assignments.field.conditionOut": "Состояние при выдаче",
    "equipment.assignments.field.conditionIn": "Состояние при возврате",
    "equipment.assignments.field.status": "Статус",

    // --- журнал использования ---
    "equipment.usage.title": "Журнал использования",
    "equipment.usage.subtitle": "Часы и показания счётчика",
    "equipment.usage.createTitle": "Новая запись",
    "equipment.usage.emptyTitle": "Записей пока нет",
    "equipment.usage.emptyHint": "Фиксируйте ежедневное использование.",
    "equipment.usage.field.date": "Дата",
    "equipment.usage.field.hours": "Часы",
    "equipment.usage.field.meterReading": "Показание счётчика",
    "equipment.usage.field.operatorLabel": "Оператор",
    "equipment.usage.appendOnlyHint":
      "Журнал append-only: запись нельзя изменить или удалить.",
    "equipment.usage.eitherRequiredHint":
      "Обязательно хотя бы одно: часы или показание счётчика.",
  },

  en: {
    // --- fleet ---
    "equipment.items.title": "Equipment fleet",
    "equipment.items.subtitle": "All company equipment",
    "equipment.items.createTitle": "New equipment",
    "equipment.items.editTitle": "Edit equipment",
    "equipment.items.emptyTitle": "No equipment yet",
    "equipment.items.emptyHint": "Add the first unit to the fleet.",
    "equipment.items.field.code": "Code",
    "equipment.items.field.name": "Name",
    "equipment.items.field.category": "Category",
    "equipment.items.field.manufacturer": "Manufacturer",
    "equipment.items.field.modelName": "Model",
    "equipment.items.field.serialNumber": "Serial number",
    "equipment.items.field.year": "Year",
    "equipment.items.field.ownership": "Ownership",
    "equipment.items.field.status": "Status",
    "equipment.items.field.warehouse": "Home warehouse",
    "equipment.items.field.currentProject": "Current project",
    "equipment.items.field.meterType": "Meter type",
    "equipment.items.field.meterValue": "Meter value",
    "equipment.items.field.maintenanceIntervalValue": "Maintenance interval (meter)",
    "equipment.items.field.maintenanceIntervalDays": "Maintenance interval (days)",
    "equipment.items.field.lastMaintenanceAt": "Last maintenance",
    "equipment.items.action.assign": "Assign to project",
    "equipment.items.action.return": "Return",
    "equipment.items.action.startMaintenance": "Start maintenance",
    "equipment.items.statusHint":
      "The status changes only via actions — ordinary editing never sees it.",

    // --- categories ---
    "equipment.items.categoriesTitle": "Equipment categories",
    "equipment.items.categoriesEmpty": "No categories yet",
    "equipment.items.categoryName": "Name",
    "equipment.items.categoryCode": "Code",

    // --- assignments ---
    "equipment.assignments.title": "Assignments",
    "equipment.assignments.subtitle": "History of equipment assignments to projects",
    "equipment.assignments.emptyTitle": "No assignments yet",
    "equipment.assignments.emptyHint":
      "Assignments appear from the equipment's Assign action.",
    "equipment.assignments.field.equipment": "Equipment",
    "equipment.assignments.field.project": "Project",
    "equipment.assignments.field.task": "Task",
    "equipment.assignments.field.responsible": "Responsible",
    "equipment.assignments.field.startedAt": "Started",
    "equipment.assignments.field.expectedReturnAt": "Expected return",
    "equipment.assignments.field.returnedAt": "Actual return",
    "equipment.assignments.field.conditionOut": "Condition on hand-out",
    "equipment.assignments.field.conditionIn": "Condition on return",
    "equipment.assignments.field.status": "Status",

    // --- usage log ---
    "equipment.usage.title": "Usage log",
    "equipment.usage.subtitle": "Hours and meter readings",
    "equipment.usage.createTitle": "New entry",
    "equipment.usage.emptyTitle": "No entries yet",
    "equipment.usage.emptyHint": "Record the daily usage.",
    "equipment.usage.field.date": "Date",
    "equipment.usage.field.hours": "Hours",
    "equipment.usage.field.meterReading": "Meter reading",
    "equipment.usage.field.operatorLabel": "Operator",
    "equipment.usage.appendOnlyHint":
      "The log is append-only: entries cannot be edited or deleted.",
    "equipment.usage.eitherRequiredHint":
      "At least one of hours or meter reading is required.",
  },
};
