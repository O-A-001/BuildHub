// Рамзҳои ҲАМАИ enum-ҳои таҷҳизот дар шакли ҲАМВОР: `equipment.<гурӯҳ>.<код>`.
//
// САРЧАШМА: `apps/equipment/models_equipment.py` (TextChoices).

import type { EquipmentNamespace } from "./types";

export const status: EquipmentNamespace = {
  tg: {
    // --- Equipment.Status ---
    "equipment.status.available": "Дастрас",
    "equipment.status.assigned": "Таъиншуда",
    "equipment.status.in_use": "Дар истифода",
    "equipment.status.maintenance": "Дар хизматрасонӣ",
    "equipment.status.out_of_service": "Аз кор баромада",
    "equipment.status.retired": "Аз ҳисоб бароварда",

    // --- Equipment.Ownership ---
    "equipment.ownership.owned": "Худӣ",
    "equipment.ownership.rented": "Иҷоравӣ",
    "equipment.ownership.leased": "Лизингӣ",

    // --- Equipment.MeterType ---
    "equipment.meterType.none": "Бе ҳисобкунак",
    "equipment.meterType.hours": "Соатҳо",
    "equipment.meterType.km": "Километрҳо",

    // --- EquipmentAssignment.Status ---
    "equipment.assignmentStatus.active": "Фаъол",
    "equipment.assignmentStatus.returned": "Баргардонида",
    "equipment.assignmentStatus.overdue": "Мӯҳлаташ гузашта",

    // --- MaintenanceKind ---
    "equipment.maintenanceKind.preventive": "Пешгирикунанда",
    "equipment.maintenanceKind.corrective": "Ислоҳкунанда",
    "equipment.maintenanceKind.inspection": "Санҷиш",
    "equipment.maintenanceKind.calibration": "Танзим (калибровка)",

    // --- EquipmentMaintenanceRecord.Status ---
    "equipment.maintenanceStatus.planned": "Нақшавӣ",
    "equipment.maintenanceStatus.scheduled": "Ҷадвалбандишуда",
    "equipment.maintenanceStatus.in_progress": "Дар ҷараён",
    "equipment.maintenanceStatus.completed": "Анҷомёфта",
    "equipment.maintenanceStatus.cancelled": "Бекоршуда",

    // --- EquipmentDowntime.Severity ---
    "equipment.downtimeSeverity.low": "Паст",
    "equipment.downtimeSeverity.medium": "Миёна",
    "equipment.downtimeSeverity.high": "Баланд",

    // --- EquipmentDowntime.Status ---
    "equipment.downtimeStatus.open": "Кушода",
    "equipment.downtimeStatus.resolved": "Ҳалшуда",

    // --- EquipmentDocument.Kind ---
    "equipment.documentKind.registration": "Сабти давлатӣ",
    "equipment.documentKind.certificate": "Сертификат",
    "equipment.documentKind.manual": "Дастурамал",
    "equipment.documentKind.inspection": "Санҷиш",
    "equipment.documentKind.insurance": "Суғурта",
    "equipment.documentKind.service_report": "Ҳисоботи хизматрасонӣ",

    // --- EquipmentDowntimeAttachment.Kind ва EquipmentMeterReading.Source ---
    // Ду enum-и охирини домен, ки ярлык надоштанд. `usage_log`
    // барои корбар маънои муҳим дорад: нишондодро одам навиштааст ё
    // система аз журнали кор гирифт — аз ин бовари рақам вобаста аст.
    "equipment.downtimeAttachmentKind.breakdown": "Акси вайронӣ",
    "equipment.downtimeAttachmentKind.repair": "Акси таъмир",
    "equipment.meterSource.manual": "Дастӣ",
    "equipment.meterSource.usage_log": "Аз журнали кор",
  },

  ru: {
    // --- Equipment.Status ---
    "equipment.status.available": "Доступна",
    "equipment.status.assigned": "Назначена",
    "equipment.status.in_use": "В работе",
    "equipment.status.maintenance": "На обслуживании",
    "equipment.status.out_of_service": "Неисправна",
    "equipment.status.retired": "Списана",

    // --- Equipment.Ownership ---
    "equipment.ownership.owned": "Собственная",
    "equipment.ownership.rented": "Арендованная",
    "equipment.ownership.leased": "Лизинговая",

    // --- Equipment.MeterType ---
    "equipment.meterType.none": "Без счётчика",
    "equipment.meterType.hours": "Моточасы",
    "equipment.meterType.km": "Километры",

    // --- EquipmentAssignment.Status ---
    "equipment.assignmentStatus.active": "Активно",
    "equipment.assignmentStatus.returned": "Возвращено",
    "equipment.assignmentStatus.overdue": "Просрочено",

    // --- MaintenanceKind ---
    "equipment.maintenanceKind.preventive": "Профилактика",
    "equipment.maintenanceKind.corrective": "Ремонт",
    "equipment.maintenanceKind.inspection": "Осмотр",
    "equipment.maintenanceKind.calibration": "Калибровка",

    // --- EquipmentMaintenanceRecord.Status ---
    "equipment.maintenanceStatus.planned": "Запланировано",
    "equipment.maintenanceStatus.scheduled": "Назначено время",
    "equipment.maintenanceStatus.in_progress": "В процессе",
    "equipment.maintenanceStatus.completed": "Завершено",
    "equipment.maintenanceStatus.cancelled": "Отменено",

    // --- EquipmentDowntime.Severity ---
    "equipment.downtimeSeverity.low": "Низкая",
    "equipment.downtimeSeverity.medium": "Средняя",
    "equipment.downtimeSeverity.high": "Высокая",

    // --- EquipmentDowntime.Status ---
    "equipment.downtimeStatus.open": "Открыт",
    "equipment.downtimeStatus.resolved": "Устранён",

    // --- EquipmentDocument.Kind ---
    "equipment.documentKind.registration": "Регистрация",
    "equipment.documentKind.certificate": "Сертификат",
    "equipment.documentKind.manual": "Инструкция",
    "equipment.documentKind.inspection": "Осмотр",
    "equipment.documentKind.insurance": "Страховка",
    "equipment.documentKind.service_report": "Отчёт об обслуживании",

    "equipment.downtimeAttachmentKind.breakdown": "Фото поломки",
    "equipment.downtimeAttachmentKind.repair": "Фото ремонта",
    "equipment.meterSource.manual": "Вручную",
    "equipment.meterSource.usage_log": "Из журнала работы",
  },

  en: {
    // --- Equipment.Status ---
    "equipment.status.available": "Available",
    "equipment.status.assigned": "Assigned",
    "equipment.status.in_use": "In use",
    "equipment.status.maintenance": "Under maintenance",
    "equipment.status.out_of_service": "Out of service",
    "equipment.status.retired": "Retired",

    // --- Equipment.Ownership ---
    "equipment.ownership.owned": "Owned",
    "equipment.ownership.rented": "Rented",
    "equipment.ownership.leased": "Leased",

    // --- Equipment.MeterType ---
    "equipment.meterType.none": "No meter",
    "equipment.meterType.hours": "Hours",
    "equipment.meterType.km": "Kilometres",

    // --- EquipmentAssignment.Status ---
    "equipment.assignmentStatus.active": "Active",
    "equipment.assignmentStatus.returned": "Returned",
    "equipment.assignmentStatus.overdue": "Overdue",

    // --- MaintenanceKind ---
    "equipment.maintenanceKind.preventive": "Preventive",
    "equipment.maintenanceKind.corrective": "Corrective",
    "equipment.maintenanceKind.inspection": "Inspection",
    "equipment.maintenanceKind.calibration": "Calibration",

    // --- EquipmentMaintenanceRecord.Status ---
    "equipment.maintenanceStatus.planned": "Planned",
    "equipment.maintenanceStatus.scheduled": "Scheduled",
    "equipment.maintenanceStatus.in_progress": "In progress",
    "equipment.maintenanceStatus.completed": "Completed",
    "equipment.maintenanceStatus.cancelled": "Cancelled",

    // --- EquipmentDowntime.Severity ---
    "equipment.downtimeSeverity.low": "Low",
    "equipment.downtimeSeverity.medium": "Medium",
    "equipment.downtimeSeverity.high": "High",

    // --- EquipmentDowntime.Status ---
    "equipment.downtimeStatus.open": "Open",
    "equipment.downtimeStatus.resolved": "Resolved",

    // --- EquipmentDocument.Kind ---
    "equipment.documentKind.registration": "Registration",
    "equipment.documentKind.certificate": "Certificate",
    "equipment.documentKind.manual": "Manual",
    "equipment.documentKind.inspection": "Inspection",
    "equipment.documentKind.insurance": "Insurance",
    "equipment.documentKind.service_report": "Service report",

    "equipment.downtimeAttachmentKind.breakdown": "Breakdown photo",
    "equipment.downtimeAttachmentKind.repair": "Repair photo",
    "equipment.meterSource.manual": "Manual entry",
    "equipment.meterSource.usage_log": "From usage log",
  },
};
