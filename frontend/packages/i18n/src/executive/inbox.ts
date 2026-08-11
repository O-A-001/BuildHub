// Management Inbox (Phase 10.6, §66, §67, §68).
//
// *** ЧАРО NAMESPACE-И ҶУДО ***
// Inbox се манбаъро (огоҳинома, хавф, ҳуҷҷати интизори имзо) ба ЯК рӯйхат
// меорад. Гузоштани матни он ба `alerts` ё `risk` маънои онро дошт, ки нисфи
// калидҳо дар як namespace ва нисфи дигар дар дигаре мезист — ва тести
// «ҳар калид дар префикси соҳиби худ» онро ҳеҷ гоҳ ошкор намекард.
//
// *** `executive.inbox.approval.<DOC>` — КАЛИДИ САХТИ BACKEND ***
// `services_inbox._approval_item` онро чунин месозад:
// `f"executive.inbox.approval.{row['document_type']}"`, ва `document_type`
// коди КӮТОҲи `ApprovalDocumentType` аст (`PR`, `PO`, `BUD`, `EST`, `CON`,
// `INV`, `CO`). Маҳз ҳамин ҳафт навъ аз `_pending_specs()` ба inbox мерасанд.
// Коди фаромӯшшуда дар экран ҳамчун «executive.inbox.approval.XX» дида
// мешуд — тести parity ҳамаи ҳафтро месанҷад.

import type { ExecutiveNamespace } from "./types";

export const inbox: ExecutiveNamespace = {
  tg: {
    "executive.inbox.title": "Қуттии кории роҳбар",
    "executive.inbox.subtitle": "Критикӣ, мӯҳлатдор ва интизори қарори шумо",
    "executive.inbox.empty": "Дар ин бахш банде нест",
    "executive.inbox.generatedAt": "Сохта шуд",
    "executive.inbox.count": "Шумораи бандҳо",
    "executive.inbox.open": "Кушодан",
    "executive.inbox.source": "Манбаъ",
    "executive.inbox.sourceMissing": "Ин банд истиноди манбаъ надорад",
    "executive.inbox.kind": "Навъ",
    "executive.inbox.severity": "Дараҷа",
    "executive.inbox.status": "Ҳолат",
    "executive.inbox.dueDate": "Мӯҳлат",
    "executive.inbox.project": "Лоиҳа",
    "executive.inbox.number": "Рақами ҳуҷҷат",
    "executive.inbox.amount": "Маблағ",
    "executive.inbox.step": "Қадами тасдиқ",
    "executive.inbox.occurrences": "Такрор",
    "executive.inbox.exposure": "Вазни хавф",
    "executive.inbox.sectionsLabel": "Бахшҳои қуттии корӣ",

    "executive.inbox.kind.alert": "Огоҳинома",
    "executive.inbox.kind.risk": "Хавф",
    "executive.inbox.kind.approval": "Тасдиқ",

    // Ҳафт навъи ҳуҷҷат, ки ба «Тасдиқҳои ман» мерасанд (§68).
    "executive.inbox.approval.PR": "Дархости харид",
    "executive.inbox.approval.PO": "Фармоиши харид",
    "executive.inbox.approval.BUD": "Буҷаи лоиҳа",
    "executive.inbox.approval.EST": "Сметаи харҷ",
    "executive.inbox.approval.CON": "Шартномаи лоиҳа",
    "executive.inbox.approval.INV": "Ҳисобномаи таъминкунанда",
    "executive.inbox.approval.CO": "Фармоиши тағйирот",

    // Шаш бахши §66 бо тартиби намоиш.
    "executive.inboxSection.critical": "Критикӣ",
    "executive.inboxSection.due_today": "Мӯҳлат имрӯз",
    "executive.inboxSection.overdue": "Мӯҳлатгузашта",
    "executive.inboxSection.awaiting_my_decision": "Интизори қарори ман",
    "executive.inboxSection.acknowledged": "Қабулшуда",
    "executive.inboxSection.resolved": "Ҳалшуда",
  },

  ru: {
    "executive.inbox.title": "Рабочий ящик руководителя",
    "executive.inbox.subtitle": "Критичное, срочное и ждущее вашего решения",
    "executive.inbox.empty": "В этом разделе записей нет",
    "executive.inbox.generatedAt": "Сформировано",
    "executive.inbox.count": "Количество записей",
    "executive.inbox.open": "Открыть",
    "executive.inbox.source": "Источник",
    "executive.inbox.sourceMissing": "У этой записи нет ссылки на источник",
    "executive.inbox.kind": "Тип",
    "executive.inbox.severity": "Уровень",
    "executive.inbox.status": "Статус",
    "executive.inbox.dueDate": "Срок",
    "executive.inbox.project": "Проект",
    "executive.inbox.number": "Номер документа",
    "executive.inbox.amount": "Сумма",
    "executive.inbox.step": "Шаг согласования",
    "executive.inbox.occurrences": "Повторы",
    "executive.inbox.exposure": "Вес риска",
    "executive.inbox.sectionsLabel": "Разделы рабочего ящика",

    "executive.inbox.kind.alert": "Оповещение",
    "executive.inbox.kind.risk": "Риск",
    "executive.inbox.kind.approval": "Согласование",

    "executive.inbox.approval.PR": "Заявка на закупку",
    "executive.inbox.approval.PO": "Заказ на закупку",
    "executive.inbox.approval.BUD": "Бюджет проекта",
    "executive.inbox.approval.EST": "Смета",
    "executive.inbox.approval.CON": "Договор проекта",
    "executive.inbox.approval.INV": "Счёт поставщика",
    "executive.inbox.approval.CO": "Изменение к договору",

    "executive.inboxSection.critical": "Критичное",
    "executive.inboxSection.due_today": "Срок сегодня",
    "executive.inboxSection.overdue": "Просрочено",
    "executive.inboxSection.awaiting_my_decision": "Ждёт моего решения",
    "executive.inboxSection.acknowledged": "Принято",
    "executive.inboxSection.resolved": "Решено",
  },

  en: {
    "executive.inbox.title": "Management inbox",
    "executive.inbox.subtitle": "Critical, due and waiting for your decision",
    "executive.inbox.empty": "Nothing in this section",
    "executive.inbox.generatedAt": "Generated at",
    "executive.inbox.count": "Item count",
    "executive.inbox.open": "Open",
    "executive.inbox.source": "Source",
    "executive.inbox.sourceMissing": "This item has no source link",
    "executive.inbox.kind": "Kind",
    "executive.inbox.severity": "Severity",
    "executive.inbox.status": "Status",
    "executive.inbox.dueDate": "Due date",
    "executive.inbox.project": "Project",
    "executive.inbox.number": "Document number",
    "executive.inbox.amount": "Amount",
    "executive.inbox.step": "Approval step",
    "executive.inbox.occurrences": "Occurrences",
    "executive.inbox.exposure": "Risk exposure",
    "executive.inbox.sectionsLabel": "Inbox sections",

    "executive.inbox.kind.alert": "Alert",
    "executive.inbox.kind.risk": "Risk",
    "executive.inbox.kind.approval": "Approval",

    "executive.inbox.approval.PR": "Purchase request",
    "executive.inbox.approval.PO": "Purchase order",
    "executive.inbox.approval.BUD": "Project budget",
    "executive.inbox.approval.EST": "Estimate",
    "executive.inbox.approval.CON": "Project contract",
    "executive.inbox.approval.INV": "Vendor invoice",
    "executive.inbox.approval.CO": "Change order",

    "executive.inboxSection.critical": "Critical",
    "executive.inboxSection.due_today": "Due today",
    "executive.inboxSection.overdue": "Overdue",
    "executive.inboxSection.awaiting_my_decision": "Awaiting my decision",
    "executive.inboxSection.acknowledged": "Acknowledged",
    "executive.inboxSection.resolved": "Resolved",
  },
};
