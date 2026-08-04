// Бахши 5.4 — ҳисоботи рӯзонаи майдончаи сохтмон.
//
// Манбаи номи майдонҳо: `backend/apps/construction/serializers_daily.py`
// (`DailySiteReportSerializer` ва панҷ маҷмӯаи он: `work_entries`,
// `worker_entries`, `equipment_entries`, `material_notes`, `issues`, плюс
// `attachments`).
//
// Ҳолат, баст, обу ҳаво ва шиддат дар `status.ts` мебошанд
// (`construction.dailyReportStatus.*`, `construction.shift.*`,
// `construction.weather.*`, `construction.weatherSource.*`,
// `construction.materialNoteKind.*`, `construction.issueSeverity.*`,
// `construction.dailyAttachmentKind.*`).

import type { ConstructionNamespace } from "./types";

export const dailyReports: ConstructionNamespace = {
  tg: {
    // --- сарлавҳаҳо ---
    "construction.dailyReports.title": "Ҳисоботи рӯзона",
    "construction.dailyReports.subtitle": "Дар як рӯз дар майдонча чӣ шуд",
    "construction.dailyReports.createTitle": "Ҳисоботи нав",
    "construction.dailyReports.editTitle": "Таҳрири ҳисобот",
    "construction.dailyReports.detailTitle": "Ҳисоботи рӯз",
    "construction.dailyReports.duplicateTitle": "Нусхабардорӣ ба санаи дигар",
    "construction.dailyReports.transitionTitle": "Тағйири ҳолати ҳисобот",

    // --- сарлавҳаи ҳисобот ---
    "construction.dailyReports.field.reportDate": "Санаи ҳисобот",
    "construction.dailyReports.field.shift": "Баст",
    "construction.dailyReports.field.status": "Ҳолат",
    "construction.dailyReports.field.author": "Муаллиф",
    "construction.dailyReports.field.supervisor": "Сарпараст",
    "construction.dailyReports.field.weather": "Обу ҳаво",
    "construction.dailyReports.field.weatherSource": "Манбаи маълумоти обу ҳаво",
    "construction.dailyReports.field.temperature": "Ҳарорат, °C",
    "construction.dailyReports.field.siteConditions": "Ҳолати майдонча",
    "construction.dailyReports.field.workerCount": "Шумораи коргарон",
    "construction.dailyReports.field.submittedAt": "Пешниҳод шуд",
    "construction.dailyReports.field.approvedAt": "Тасдиқ шуд",
    "construction.dailyReports.field.rejectReason": "Сабаби рад",
    "construction.dailyReports.field.isEditable": "Таҳрир мумкин аст",

    // --- корҳои иҷрошуда ---
    "construction.dailyReports.work.title": "Корҳои иҷрошуда",
    "construction.dailyReports.work.addAction": "Илова кардани кор",
    "construction.dailyReports.work.field.wbsNode": "Гиреҳи WBS",
    "construction.dailyReports.work.field.location": "Ҷойгиршавӣ",
    "construction.dailyReports.work.field.description": "Тавсифи кор",
    "construction.dailyReports.work.field.quantity": "Миқдор",
    "construction.dailyReports.work.field.unitOfMeasure": "Воҳиди ченак",
    "construction.dailyReports.work.emptyTitle": "Кор сабт нашудааст",

    // --- коргарон ---
    "construction.dailyReports.workers.title": "Коргарон",
    "construction.dailyReports.workers.addAction": "Илова кардани сатр",
    "construction.dailyReports.workers.field.trade": "Ихтисос",
    "construction.dailyReports.workers.field.contractorLabel": "Пудратчӣ",
    "construction.dailyReports.workers.field.count": "Шумора",
    "construction.dailyReports.workers.field.hours": "Соат дар як нафар",
    "construction.dailyReports.workers.field.manHours": "Ҳамагӣ нафар-соат",
    "construction.dailyReports.workers.emptyTitle": "Коргар сабт нашудааст",

    // --- техника ---
    "construction.dailyReports.equipment.title": "Техника",
    "construction.dailyReports.equipment.addAction": "Илова кардани техника",
    "construction.dailyReports.equipment.field.label": "Ном",
    "construction.dailyReports.equipment.field.hoursUsed": "Соатҳои кор",
    "construction.dailyReports.equipment.field.downtimeHours": "Соатҳои бекорӣ",
    "construction.dailyReports.equipment.field.notes": "Эзоҳҳо",
    "construction.dailyReports.equipment.emptyTitle": "Техника сабт нашудааст",

    // --- маводд ---
    "construction.dailyReports.materials.title": "Маводд",
    "construction.dailyReports.materials.addAction": "Илова кардани қайд",
    "construction.dailyReports.materials.field.kind": "Навъи қайд",
    "construction.dailyReports.materials.field.materialLabel": "Номи маводд",
    "construction.dailyReports.materials.field.quantity": "Миқдор",
    "construction.dailyReports.materials.field.unitOfMeasure": "Воҳиди ченак",
    "construction.dailyReports.materials.field.note": "Эзоҳ",
    "construction.dailyReports.materials.emptyTitle": "Қайди маводд нест",

    // --- масъалаҳо ---
    "construction.dailyReports.issues.title": "Масъалаҳо ва монеаҳо",
    "construction.dailyReports.issues.addAction": "Илова кардани масъала",
    "construction.dailyReports.issues.field.severity": "Шиддат",
    "construction.dailyReports.issues.field.description": "Тавсиф",
    "construction.dailyReports.issues.field.resolved": "Ҳал шуд",
    "construction.dailyReports.issues.field.resolvedAt": "Санаи ҳал",
    "construction.dailyReports.issues.emptyTitle": "Масъала сабт нашудааст",
    "construction.dailyReports.issues.criticalNotice":
      "Масъалаи бӯҳронӣ ҳаст — пеш аз тасдиқ онро дида бароед.",

    // --- замимаҳо ---
    "construction.dailyReports.attachment.title": "Суратҳо ва ҳуҷҷатҳо",
    "construction.dailyReports.attachment.uploadAction": "Файл бор кардан",
    "construction.dailyReports.attachment.field.kind": "Навъ",
    "construction.dailyReports.attachment.field.caption": "Тавсиф",
    "construction.dailyReports.attachment.field.filename": "Номи файл",
    "construction.dailyReports.attachment.field.size": "Ҳаҷм",
    "construction.dailyReports.attachment.field.fileStatus": "Ҳолати файл",
    "construction.dailyReports.attachment.field.issue": "Ба кадом масъала тааллуқ дорад",
    "construction.dailyReports.attachment.emptyTitle": "Замима нест",

    // --- гузаришҳо ---
    "construction.dailyReports.action.submit": "Пешниҳод кардан",
    "construction.dailyReports.action.approve": "Тасдиқ кардан",
    "construction.dailyReports.action.reject": "Рад кардан",
    "construction.dailyReports.action.reopen": "Аз нав кушодан",
    "construction.dailyReports.action.duplicate": "Нусха барои санаи дигар",
    "construction.dailyReports.duplicate.field.reportDate": "Санаи нав",
    "construction.dailyReports.duplicate.field.shift": "Басти нав",
    "construction.dailyReports.duplicate.hint":
      "Нусха ҳамчун лоиҳа сохта мешавад — санаҳо ва миқдорҳоро аз нав тафтиш кунед.",

    // --- таърих ---
    "construction.dailyReports.history.title": "Таърихи ҳисобот",
    "construction.dailyReports.history.emptyTitle": "Таърих холист",

    // --- филтрҳо ва ҳолати холӣ ---
    "construction.dailyReports.filter.dateFrom": "Сана аз",
    "construction.dailyReports.filter.dateTo": "Сана то",
    "construction.dailyReports.filter.status": "Ҳолат",
    "construction.dailyReports.filter.shift": "Баст",
    "construction.dailyReports.emptyTitle": "Ҳисобот нест",
    "construction.dailyReports.emptyHint": "Ҳисоботи имрӯзаро созед ё санаи дигарро интихоб кунед.",
    "construction.dailyReports.readOnlyNotice":
      "Ҳисоботи тасдиқшуда таҳрир намешавад — барои тағйир онро аз нав кушоед.",
  },

  ru: {
    // --- заголовки ---
    "construction.dailyReports.title": "Ежедневные отчёты",
    "construction.dailyReports.subtitle": "Что произошло на объекте за день",
    "construction.dailyReports.createTitle": "Новый отчёт",
    "construction.dailyReports.editTitle": "Редактирование отчёта",
    "construction.dailyReports.detailTitle": "Отчёт за день",
    "construction.dailyReports.duplicateTitle": "Копирование на другую дату",
    "construction.dailyReports.transitionTitle": "Изменение статуса отчёта",

    // --- шапка отчёта ---
    "construction.dailyReports.field.reportDate": "Дата отчёта",
    "construction.dailyReports.field.shift": "Смена",
    "construction.dailyReports.field.status": "Статус",
    "construction.dailyReports.field.author": "Автор",
    "construction.dailyReports.field.supervisor": "Руководитель",
    "construction.dailyReports.field.weather": "Погода",
    "construction.dailyReports.field.weatherSource": "Источник данных о погоде",
    "construction.dailyReports.field.temperature": "Температура, °C",
    "construction.dailyReports.field.siteConditions": "Состояние площадки",
    "construction.dailyReports.field.workerCount": "Количество рабочих",
    "construction.dailyReports.field.submittedAt": "Отправлен",
    "construction.dailyReports.field.approvedAt": "Утверждён",
    "construction.dailyReports.field.rejectReason": "Причина отклонения",
    "construction.dailyReports.field.isEditable": "Доступен для редактирования",

    // --- выполненные работы ---
    "construction.dailyReports.work.title": "Выполненные работы",
    "construction.dailyReports.work.addAction": "Добавить работу",
    "construction.dailyReports.work.field.wbsNode": "Узел WBS",
    "construction.dailyReports.work.field.location": "Локация",
    "construction.dailyReports.work.field.description": "Описание работы",
    "construction.dailyReports.work.field.quantity": "Количество",
    "construction.dailyReports.work.field.unitOfMeasure": "Единица измерения",
    "construction.dailyReports.work.emptyTitle": "Работы не записаны",

    // --- рабочие ---
    "construction.dailyReports.workers.title": "Рабочие",
    "construction.dailyReports.workers.addAction": "Добавить строку",
    "construction.dailyReports.workers.field.trade": "Специальность",
    "construction.dailyReports.workers.field.contractorLabel": "Подрядчик",
    "construction.dailyReports.workers.field.count": "Количество",
    "construction.dailyReports.workers.field.hours": "Часов на человека",
    "construction.dailyReports.workers.field.manHours": "Всего человеко-часов",
    "construction.dailyReports.workers.emptyTitle": "Рабочие не записаны",

    // --- техника ---
    "construction.dailyReports.equipment.title": "Техника",
    "construction.dailyReports.equipment.addAction": "Добавить технику",
    "construction.dailyReports.equipment.field.label": "Название",
    "construction.dailyReports.equipment.field.hoursUsed": "Часы работы",
    "construction.dailyReports.equipment.field.downtimeHours": "Часы простоя",
    "construction.dailyReports.equipment.field.notes": "Заметки",
    "construction.dailyReports.equipment.emptyTitle": "Техника не записана",

    // --- материалы ---
    "construction.dailyReports.materials.title": "Материалы",
    "construction.dailyReports.materials.addAction": "Добавить запись",
    "construction.dailyReports.materials.field.kind": "Тип записи",
    "construction.dailyReports.materials.field.materialLabel": "Название материала",
    "construction.dailyReports.materials.field.quantity": "Количество",
    "construction.dailyReports.materials.field.unitOfMeasure": "Единица измерения",
    "construction.dailyReports.materials.field.note": "Заметка",
    "construction.dailyReports.materials.emptyTitle": "Записей по материалам нет",

    // --- проблемы ---
    "construction.dailyReports.issues.title": "Проблемы и помехи",
    "construction.dailyReports.issues.addAction": "Добавить проблему",
    "construction.dailyReports.issues.field.severity": "Серьёзность",
    "construction.dailyReports.issues.field.description": "Описание",
    "construction.dailyReports.issues.field.resolved": "Решена",
    "construction.dailyReports.issues.field.resolvedAt": "Дата решения",
    "construction.dailyReports.issues.emptyTitle": "Проблемы не записаны",
    "construction.dailyReports.issues.criticalNotice":
      "Есть критическая проблема — разберите её до утверждения.",

    // --- вложения ---
    "construction.dailyReports.attachment.title": "Фото и документы",
    "construction.dailyReports.attachment.uploadAction": "Загрузить файл",
    "construction.dailyReports.attachment.field.kind": "Тип",
    "construction.dailyReports.attachment.field.caption": "Описание",
    "construction.dailyReports.attachment.field.filename": "Имя файла",
    "construction.dailyReports.attachment.field.size": "Размер",
    "construction.dailyReports.attachment.field.fileStatus": "Статус файла",
    "construction.dailyReports.attachment.field.issue": "К какой проблеме относится",
    "construction.dailyReports.attachment.emptyTitle": "Вложений нет",

    // --- переходы ---
    "construction.dailyReports.action.submit": "Отправить",
    "construction.dailyReports.action.approve": "Утвердить",
    "construction.dailyReports.action.reject": "Отклонить",
    "construction.dailyReports.action.reopen": "Вернуть в работу",
    "construction.dailyReports.action.duplicate": "Копия на другую дату",
    "construction.dailyReports.duplicate.field.reportDate": "Новая дата",
    "construction.dailyReports.duplicate.field.shift": "Новая смена",
    "construction.dailyReports.duplicate.hint":
      "Копия создаётся черновиком — перепроверьте даты и количества.",

    // --- история ---
    "construction.dailyReports.history.title": "История отчёта",
    "construction.dailyReports.history.emptyTitle": "История пуста",

    // --- фильтры и пустое состояние ---
    "construction.dailyReports.filter.dateFrom": "Дата с",
    "construction.dailyReports.filter.dateTo": "Дата по",
    "construction.dailyReports.filter.status": "Статус",
    "construction.dailyReports.filter.shift": "Смена",
    "construction.dailyReports.emptyTitle": "Отчётов нет",
    "construction.dailyReports.emptyHint": "Создайте отчёт за сегодня или выберите другую дату.",
    "construction.dailyReports.readOnlyNotice":
      "Утверждённый отчёт не редактируется — чтобы изменить, верните его в работу.",
  },

  en: {
    // --- headings ---
    "construction.dailyReports.title": "Daily reports",
    "construction.dailyReports.subtitle": "What happened on site during the day",
    "construction.dailyReports.createTitle": "New report",
    "construction.dailyReports.editTitle": "Edit report",
    "construction.dailyReports.detailTitle": "Daily report",
    "construction.dailyReports.duplicateTitle": "Copy to another date",
    "construction.dailyReports.transitionTitle": "Change report status",

    // --- report header ---
    "construction.dailyReports.field.reportDate": "Report date",
    "construction.dailyReports.field.shift": "Shift",
    "construction.dailyReports.field.status": "Status",
    "construction.dailyReports.field.author": "Author",
    "construction.dailyReports.field.supervisor": "Supervisor",
    "construction.dailyReports.field.weather": "Weather",
    "construction.dailyReports.field.weatherSource": "Weather data source",
    "construction.dailyReports.field.temperature": "Temperature, °C",
    "construction.dailyReports.field.siteConditions": "Site conditions",
    "construction.dailyReports.field.workerCount": "Worker count",
    "construction.dailyReports.field.submittedAt": "Submitted at",
    "construction.dailyReports.field.approvedAt": "Approved at",
    "construction.dailyReports.field.rejectReason": "Rejection reason",
    "construction.dailyReports.field.isEditable": "Editable",

    // --- work done ---
    "construction.dailyReports.work.title": "Work done",
    "construction.dailyReports.work.addAction": "Add work item",
    "construction.dailyReports.work.field.wbsNode": "WBS node",
    "construction.dailyReports.work.field.location": "Location",
    "construction.dailyReports.work.field.description": "Work description",
    "construction.dailyReports.work.field.quantity": "Quantity",
    "construction.dailyReports.work.field.unitOfMeasure": "Unit of measure",
    "construction.dailyReports.work.emptyTitle": "No work recorded",

    // --- workers ---
    "construction.dailyReports.workers.title": "Workers",
    "construction.dailyReports.workers.addAction": "Add row",
    "construction.dailyReports.workers.field.trade": "Trade",
    "construction.dailyReports.workers.field.contractorLabel": "Contractor",
    "construction.dailyReports.workers.field.count": "Headcount",
    "construction.dailyReports.workers.field.hours": "Hours per person",
    "construction.dailyReports.workers.field.manHours": "Total man-hours",
    "construction.dailyReports.workers.emptyTitle": "No workers recorded",

    // --- equipment ---
    "construction.dailyReports.equipment.title": "Equipment",
    "construction.dailyReports.equipment.addAction": "Add equipment",
    "construction.dailyReports.equipment.field.label": "Name",
    "construction.dailyReports.equipment.field.hoursUsed": "Hours used",
    "construction.dailyReports.equipment.field.downtimeHours": "Downtime hours",
    "construction.dailyReports.equipment.field.notes": "Notes",
    "construction.dailyReports.equipment.emptyTitle": "No equipment recorded",

    // --- materials ---
    "construction.dailyReports.materials.title": "Materials",
    "construction.dailyReports.materials.addAction": "Add note",
    "construction.dailyReports.materials.field.kind": "Note kind",
    "construction.dailyReports.materials.field.materialLabel": "Material name",
    "construction.dailyReports.materials.field.quantity": "Quantity",
    "construction.dailyReports.materials.field.unitOfMeasure": "Unit of measure",
    "construction.dailyReports.materials.field.note": "Note",
    "construction.dailyReports.materials.emptyTitle": "No material notes",

    // --- issues ---
    "construction.dailyReports.issues.title": "Issues and blockers",
    "construction.dailyReports.issues.addAction": "Add issue",
    "construction.dailyReports.issues.field.severity": "Severity",
    "construction.dailyReports.issues.field.description": "Description",
    "construction.dailyReports.issues.field.resolved": "Resolved",
    "construction.dailyReports.issues.field.resolvedAt": "Resolved at",
    "construction.dailyReports.issues.emptyTitle": "No issues recorded",
    "construction.dailyReports.issues.criticalNotice":
      "There is a critical issue — review it before approving.",

    // --- attachments ---
    "construction.dailyReports.attachment.title": "Photos and documents",
    "construction.dailyReports.attachment.uploadAction": "Upload file",
    "construction.dailyReports.attachment.field.kind": "Kind",
    "construction.dailyReports.attachment.field.caption": "Caption",
    "construction.dailyReports.attachment.field.filename": "File name",
    "construction.dailyReports.attachment.field.size": "Size",
    "construction.dailyReports.attachment.field.fileStatus": "File status",
    "construction.dailyReports.attachment.field.issue": "Linked issue",
    "construction.dailyReports.attachment.emptyTitle": "No attachments",

    // --- transitions ---
    "construction.dailyReports.action.submit": "Submit",
    "construction.dailyReports.action.approve": "Approve",
    "construction.dailyReports.action.reject": "Reject",
    "construction.dailyReports.action.reopen": "Reopen",
    "construction.dailyReports.action.duplicate": "Copy to another date",
    "construction.dailyReports.duplicate.field.reportDate": "New date",
    "construction.dailyReports.duplicate.field.shift": "New shift",
    "construction.dailyReports.duplicate.hint":
      "The copy is created as a draft — double-check the dates and quantities.",

    // --- history ---
    "construction.dailyReports.history.title": "Report history",
    "construction.dailyReports.history.emptyTitle": "The history is empty",

    // --- filters and empty state ---
    "construction.dailyReports.filter.dateFrom": "Date from",
    "construction.dailyReports.filter.dateTo": "Date to",
    "construction.dailyReports.filter.status": "Status",
    "construction.dailyReports.filter.shift": "Shift",
    "construction.dailyReports.emptyTitle": "No reports",
    "construction.dailyReports.emptyHint": "Create today's report or pick another date.",
    "construction.dailyReports.readOnlyNotice":
      "An approved report cannot be edited — reopen it to make changes.",
  },
};
