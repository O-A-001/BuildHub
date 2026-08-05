// Матни хизматрасонӣ, корношоямӣ ва ҳуҷҷатҳои таҷҳизот (Phase 6.8).
//
// СЕ префикс дар ЯК файл (maintenance/downtimes/documents) — ҳамаашон
// қисми нигоҳубини таҷҳизотанд ва якҷоя тағйир меёбанд.

import type { EquipmentNamespace } from "./types";

export const maintenance: EquipmentNamespace = {
  tg: {
    // --- нақшаҳо ва сабтҳо ---
    "equipment.maintenance.title": "Хизматрасонӣ",
    "equipment.maintenance.subtitle": "Нақшаҳо ва сабтҳои хизматрасонӣ",
    "equipment.maintenance.plansTitle": "Нақшаҳои хизматрасонӣ",
    "equipment.maintenance.plansEmpty": "Ҳоло нақша нест",
    "equipment.maintenance.plansEmptyHint":
      "Барои таҷҳизот нақшаи даврии хизматрасонӣ созед.",
    "equipment.maintenance.plan.kind": "Навъ",
    "equipment.maintenance.plan.intervalDays": "Фосила (рӯз)",
    "equipment.maintenance.plan.intervalMeter": "Фосила (ҳисобкунак)",
    "equipment.maintenance.plan.nextDueAt": "Навбати оянда (вақт)",
    "equipment.maintenance.plan.nextDueMeter": "Навбати оянда (ҳисобкунак)",
    "equipment.maintenance.plan.isActive": "Фаъол",
    "equipment.maintenance.plan.eitherIntervalHint":
      "Ақаллан яке аз фосилаи рӯз ё ҳисобкунак ҳатмист.",
    "equipment.maintenance.recordsTitle": "Сабтҳои хизматрасонӣ",
    "equipment.maintenance.recordsEmpty": "Ҳоло сабт нест",
    "equipment.maintenance.record.kind": "Навъ",
    "equipment.maintenance.record.status": "Ҳолат",
    "equipment.maintenance.record.plan": "Нақша",
    "equipment.maintenance.record.scheduledAt": "Вақти таъиншуда",
    "equipment.maintenance.record.startedAt": "Оғоз",
    "equipment.maintenance.record.completedAt": "Анҷом",
    "equipment.maintenance.record.cost": "Арзиш",
    "equipment.maintenance.record.performedBy": "Иҷрокунанда",
    "equipment.maintenance.action.schedule": "Таъини вақт",
    "equipment.maintenance.action.start": "Оғоз",
    "equipment.maintenance.action.complete": "Анҷом додан",
    "equipment.maintenance.action.cancel": "Бекор кардан",

    // --- корношоямӣ ---
    "equipment.downtimes.title": "Корношоямӣ",
    "equipment.downtimes.subtitle": "Сабти истодан ва нуқсонҳои таҷҳизот",
    "equipment.downtimes.createTitle": "Сабти нав",
    "equipment.downtimes.emptyTitle": "Ҳоло сабти корношоямӣ нест",
    "equipment.downtimes.emptyHint": "Истодани таҷҳизотро бо сабаб сабт кунед.",
    "equipment.downtimes.field.startedAt": "Оғоз",
    "equipment.downtimes.field.endedAt": "Анҷом",
    "equipment.downtimes.field.reason": "Сабаб",
    "equipment.downtimes.field.severity": "Шиддат",
    "equipment.downtimes.field.maintenance": "Сабти хизматрасонӣ",
    "equipment.downtimes.field.status": "Ҳолат",
    "equipment.downtimes.action.resolve": "Ҳал кардан",

    // --- ҳуҷҷатҳо ---
    "equipment.documents.title": "Ҳуҷҷатҳои таҷҳизот",
    "equipment.documents.subtitle": "Сертификатҳо, суғурта ва дастурамалҳо",
    "equipment.documents.createTitle": "Ҳуҷҷати нав",
    "equipment.documents.emptyTitle": "Ҳоло ҳуҷҷат нест",
    "equipment.documents.emptyHint": "Ҳуҷҷати аввалро замима кунед.",
    "equipment.documents.field.kind": "Навъ",
    "equipment.documents.field.docTitle": "Номи ҳуҷҷат",
    "equipment.documents.field.expiresAt": "Мӯҳлат то",
    "equipment.documents.fileReadyHint": "Файл бояд аллакай бор ва тайёр шуда бошад.",
  },

  ru: {
    // --- планы и записи ---
    "equipment.maintenance.title": "Обслуживание",
    "equipment.maintenance.subtitle": "Планы и записи обслуживания",
    "equipment.maintenance.plansTitle": "Планы обслуживания",
    "equipment.maintenance.plansEmpty": "Планов пока нет",
    "equipment.maintenance.plansEmptyHint":
      "Создайте периодический план обслуживания для техники.",
    "equipment.maintenance.plan.kind": "Тип",
    "equipment.maintenance.plan.intervalDays": "Интервал (дней)",
    "equipment.maintenance.plan.intervalMeter": "Интервал (счётчик)",
    "equipment.maintenance.plan.nextDueAt": "Следующий срок (время)",
    "equipment.maintenance.plan.nextDueMeter": "Следующий срок (счётчик)",
    "equipment.maintenance.plan.isActive": "Активен",
    "equipment.maintenance.plan.eitherIntervalHint":
      "Обязателен хотя бы один интервал: в днях или по счётчику.",
    "equipment.maintenance.recordsTitle": "Записи обслуживания",
    "equipment.maintenance.recordsEmpty": "Записей пока нет",
    "equipment.maintenance.record.kind": "Тип",
    "equipment.maintenance.record.status": "Статус",
    "equipment.maintenance.record.plan": "План",
    "equipment.maintenance.record.scheduledAt": "Назначенное время",
    "equipment.maintenance.record.startedAt": "Начало",
    "equipment.maintenance.record.completedAt": "Завершение",
    "equipment.maintenance.record.cost": "Стоимость",
    "equipment.maintenance.record.performedBy": "Исполнитель",
    "equipment.maintenance.action.schedule": "Назначить время",
    "equipment.maintenance.action.start": "Начать",
    "equipment.maintenance.action.complete": "Завершить",
    "equipment.maintenance.action.cancel": "Отменить",

    // --- простои ---
    "equipment.downtimes.title": "Простои",
    "equipment.downtimes.subtitle": "Фиксация простоев и неисправностей техники",
    "equipment.downtimes.createTitle": "Новая запись",
    "equipment.downtimes.emptyTitle": "Записей о простоях пока нет",
    "equipment.downtimes.emptyHint": "Зафиксируйте простой техники с причиной.",
    "equipment.downtimes.field.startedAt": "Начало",
    "equipment.downtimes.field.endedAt": "Окончание",
    "equipment.downtimes.field.reason": "Причина",
    "equipment.downtimes.field.severity": "Серьёзность",
    "equipment.downtimes.field.maintenance": "Запись обслуживания",
    "equipment.downtimes.field.status": "Статус",
    "equipment.downtimes.action.resolve": "Устранить",

    // --- документы ---
    "equipment.documents.title": "Документы техники",
    "equipment.documents.subtitle": "Сертификаты, страховка и инструкции",
    "equipment.documents.createTitle": "Новый документ",
    "equipment.documents.emptyTitle": "Документов пока нет",
    "equipment.documents.emptyHint": "Прикрепите первый документ.",
    "equipment.documents.field.kind": "Тип",
    "equipment.documents.field.docTitle": "Название документа",
    "equipment.documents.field.expiresAt": "Действует до",
    "equipment.documents.fileReadyHint": "Файл должен быть уже загружен и готов.",
  },

  en: {
    // --- plans and records ---
    "equipment.maintenance.title": "Maintenance",
    "equipment.maintenance.subtitle": "Maintenance plans and records",
    "equipment.maintenance.plansTitle": "Maintenance plans",
    "equipment.maintenance.plansEmpty": "No plans yet",
    "equipment.maintenance.plansEmptyHint":
      "Create a recurring maintenance plan for the equipment.",
    "equipment.maintenance.plan.kind": "Kind",
    "equipment.maintenance.plan.intervalDays": "Interval (days)",
    "equipment.maintenance.plan.intervalMeter": "Interval (meter)",
    "equipment.maintenance.plan.nextDueAt": "Next due (time)",
    "equipment.maintenance.plan.nextDueMeter": "Next due (meter)",
    "equipment.maintenance.plan.isActive": "Active",
    "equipment.maintenance.plan.eitherIntervalHint":
      "At least one interval is required: days or meter.",
    "equipment.maintenance.recordsTitle": "Maintenance records",
    "equipment.maintenance.recordsEmpty": "No records yet",
    "equipment.maintenance.record.kind": "Kind",
    "equipment.maintenance.record.status": "Status",
    "equipment.maintenance.record.plan": "Plan",
    "equipment.maintenance.record.scheduledAt": "Scheduled at",
    "equipment.maintenance.record.startedAt": "Started",
    "equipment.maintenance.record.completedAt": "Completed",
    "equipment.maintenance.record.cost": "Cost",
    "equipment.maintenance.record.performedBy": "Performed by",
    "equipment.maintenance.action.schedule": "Schedule",
    "equipment.maintenance.action.start": "Start",
    "equipment.maintenance.action.complete": "Complete",
    "equipment.maintenance.action.cancel": "Cancel",

    // --- downtimes ---
    "equipment.downtimes.title": "Downtimes",
    "equipment.downtimes.subtitle": "Recording equipment downtime and faults",
    "equipment.downtimes.createTitle": "New record",
    "equipment.downtimes.emptyTitle": "No downtime records yet",
    "equipment.downtimes.emptyHint": "Record the equipment downtime with a reason.",
    "equipment.downtimes.field.startedAt": "Started",
    "equipment.downtimes.field.endedAt": "Ended",
    "equipment.downtimes.field.reason": "Reason",
    "equipment.downtimes.field.severity": "Severity",
    "equipment.downtimes.field.maintenance": "Maintenance record",
    "equipment.downtimes.field.status": "Status",
    "equipment.downtimes.action.resolve": "Resolve",

    // --- documents ---
    "equipment.documents.title": "Equipment documents",
    "equipment.documents.subtitle": "Certificates, insurance and manuals",
    "equipment.documents.createTitle": "New document",
    "equipment.documents.emptyTitle": "No documents yet",
    "equipment.documents.emptyHint": "Attach the first document.",
    "equipment.documents.field.kind": "Kind",
    "equipment.documents.field.docTitle": "Document title",
    "equipment.documents.field.expiresAt": "Valid until",
    "equipment.documents.fileReadyHint": "The file must be already uploaded and ready.",
  },
};
