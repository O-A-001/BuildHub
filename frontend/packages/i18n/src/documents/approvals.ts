// Матни САБАДи ягонаи тасдиқ — `documents.approvals.*` ва
// `documents.approvalDecision.*` (Phase 13).
//
// *** ЧАРО РӮЙХАТИ НАВЪҲО АЗ РӮЙХАТИ ФЕҲРИСТ ФАРҚ МЕКУНАД ***
// Сабад реестри ХУДРО дорад (`services_inbox.inbox_kinds`): ҳафт навъи
// муҳаррики марказӣ (`purchase_request`, `purchase_order`, `project_budget`,
// `estimate`, `project_contract`, `vendor_invoice`, `change_order`) ва ду
// навъи домен (`construction_document`, `customer_contract`). Ду навъ бо
// феҳрист мувофиқанд, боқӣ не: `purchase_request` умуман файл надорад, ва
// `customer_contract` дар феҳрист `customer_contract_document` ном дорад.
// Калиди онҳо низ ҷудост — `documents.approvals.<code>.label`.
//
// *** ЧАРО «АЗ НОМИ КӢ» МАТНИ ҶУДО ДОРАД ***
// Банди делегатӣ маънои «шумо ҳозир ба ҷои фалонӣ имзо мегузоред»-ро дорад ва
// ин муҳимтарин фарқи сабад аст. Нишонаи бе матн (танҳо ранг) §28-ро вайрон
// мекард ва корбар онро дар ҷадвали 40-сатра умуман намедид.

import type { DocumentsNamespace } from "./types";

export const approvals: DocumentsNamespace = {
  tg: {
    "documents.approvals.title": "Сабади тасдиқ",
    "documents.approvals.subtitle":
      "Ҳамаи имзоҳои интизори шумо — аз таъминот, молия, сохтмон ва портали муштарӣ.",
    "documents.approvals.tableCaption": "Супоришҳои тасдиқи корбари ҷорӣ",
    "documents.approvals.column.kind": "Навъ",
    "documents.approvals.column.title": "Сарлавҳа",
    "documents.approvals.column.requestedBy": "Кӣ дархост кард",
    "documents.approvals.column.requestedAt": "Кай",
    "documents.approvals.column.amount": "Маблағ",
    "documents.approvals.column.onBehalfOf": "Аз номи кӣ",
    "documents.approvals.column.action": "Амал",
    "documents.approvals.onBehalfOf": "Аз номи",
    "documents.approvals.onBehalfOfHint":
      "Ин супориш аз рӯи делегатсия ба шумо расид — қарор аз номи соҳиби аслии қадам сабт мешавад.",
    "documents.approvals.own": "Супориши худи шумо",
    "documents.approvals.overdue": "Дермонда",
    "documents.approvals.overdueHint": "Зиёда аз се рӯз интизор аст.",
    "documents.approvals.onTime": "Дар мӯҳлат",
    "documents.approvals.filter.module": "Модул",
    "documents.approvals.filter.kind": "Навъи супориш",
    "documents.approvals.filter.overdueOnly": "Танҳо дермонда",
    "documents.approvals.empty": "Ягон имзои интизорӣ нест",
    "documents.approvals.emptyHint": "Ҳамаи супоришҳои тасдиқи шумо иҷро шудаанд.",
    "documents.approvals.generatedAt": "Рӯйхат сохта шуд",
    "documents.approvals.limitNotice":
      "Сабад то сад супориши кӯҳнатаринро нишон медиҳад — барои боқимонда филтрро истифода баред.",
    "documents.approvals.openInModule": "Кушодан дар модул",
    "documents.approvals.noAction": "Қарор дар ин ҷо гирифта намешавад",
    "documents.approvals.noActionHint":
      "Барои ин навъ иҷозати қарор надоред. Банд танҳо барои дидан аст — саҳифаи модул тафсилоти пурраро медиҳад.",
    "documents.approvals.decide": "Қарор",
    "documents.approvals.approve": "Тасдиқ",
    "documents.approvals.reject": "Рад",
    "documents.approvals.rejectUnavailable":
      "Барои ин навъ рад аз сабад иҷро намешавад — онро дар саҳифаи модул кунед.",
    "documents.approvals.decideReason": "Эзоҳ",
    "documents.approvals.decideReasonRequired": "Барои рад сабаб ҳатмист.",
    "documents.approvals.approveConfirm": "Ин ҳуҷҷат тасдиқ карда шавад?",
    "documents.approvals.rejectConfirm": "Ин ҳуҷҷат рад карда шавад?",
    "documents.approvals.decided": "Қарор сабт шуд.",
    "documents.approvals.countsByModule": "Аз рӯи модул",

    // --- навъҳои реестри САБАД (`services_inbox.inbox_kinds`) ---
    "documents.approvals.purchase_request.label": "Дархости харид",
    "documents.approvals.purchase_order.label": "Фармоиши харид",
    "documents.approvals.project_budget.label": "Буҷети лоиҳа",
    "documents.approvals.estimate.label": "Смета",
    "documents.approvals.project_contract.label": "Шартномаи лоиҳа",
    "documents.approvals.vendor_invoice.label": "Ҳисобномаи таъминотчӣ",
    "documents.approvals.change_order.label": "Фармони тағйирот",
    "documents.approvals.construction_document.label": "Ҳуҷҷати сохтмон",
    "documents.approvals.customer_contract.label": "Шартномаи муштарӣ",

    "documents.approvalDecision.approved": "Тасдиқшуда",
    "documents.approvalDecision.rejected": "Радшуда",
  },

  ru: {
    "documents.approvals.title": "Очередь согласования",
    "documents.approvals.subtitle":
      "Все ожидающие вашей подписи документы — из закупок, финансов, стройки и портала клиента.",
    "documents.approvals.tableCaption": "Задачи согласования текущего пользователя",
    "documents.approvals.column.kind": "Тип",
    "documents.approvals.column.title": "Заголовок",
    "documents.approvals.column.requestedBy": "Кто запросил",
    "documents.approvals.column.requestedAt": "Когда",
    "documents.approvals.column.amount": "Сумма",
    "documents.approvals.column.onBehalfOf": "От имени",
    "documents.approvals.column.action": "Действие",
    "documents.approvals.onBehalfOf": "От имени",
    "documents.approvals.onBehalfOfHint":
      "Эта задача пришла к вам по делегированию — решение фиксируется от имени владельца шага.",
    "documents.approvals.own": "Ваша собственная задача",
    "documents.approvals.overdue": "Просрочено",
    "documents.approvals.overdueHint": "Ожидает более трёх дней.",
    "documents.approvals.onTime": "В срок",
    "documents.approvals.filter.module": "Модуль",
    "documents.approvals.filter.kind": "Тип задачи",
    "documents.approvals.filter.overdueOnly": "Только просроченные",
    "documents.approvals.empty": "Нет ожидающих подписей",
    "documents.approvals.emptyHint": "Все ваши задачи согласования выполнены.",
    "documents.approvals.generatedAt": "Список сформирован",
    "documents.approvals.limitNotice":
      "Очередь показывает до ста самых старых задач — для остальных используйте фильтр.",
    "documents.approvals.openInModule": "Открыть в модуле",
    "documents.approvals.noAction": "Решение здесь не принимается",
    "documents.approvals.noActionHint":
      "У вас нет права решения по этому типу. Запись доступна только для просмотра — полные детали на странице модуля.",
    "documents.approvals.decide": "Решение",
    "documents.approvals.approve": "Утвердить",
    "documents.approvals.reject": "Отклонить",
    "documents.approvals.rejectUnavailable":
      "Для этого типа отклонение из очереди недоступно — сделайте это на странице модуля.",
    "documents.approvals.decideReason": "Комментарий",
    "documents.approvals.decideReasonRequired": "Для отклонения нужна причина.",
    "documents.approvals.approveConfirm": "Утвердить этот документ?",
    "documents.approvals.rejectConfirm": "Отклонить этот документ?",
    "documents.approvals.decided": "Решение сохранено.",
    "documents.approvals.countsByModule": "По модулям",

    "documents.approvals.purchase_request.label": "Заявка на закупку",
    "documents.approvals.purchase_order.label": "Заказ на закупку",
    "documents.approvals.project_budget.label": "Бюджет проекта",
    "documents.approvals.estimate.label": "Смета",
    "documents.approvals.project_contract.label": "Договор проекта",
    "documents.approvals.vendor_invoice.label": "Счёт поставщика",
    "documents.approvals.change_order.label": "Приказ об изменении",
    "documents.approvals.construction_document.label": "Строительный документ",
    "documents.approvals.customer_contract.label": "Договор клиента",

    "documents.approvalDecision.approved": "Утверждено",
    "documents.approvalDecision.rejected": "Отклонено",
  },

  en: {
    "documents.approvals.title": "Approval inbox",
    "documents.approvals.subtitle":
      "Everything waiting for your signature — from procurement, finance, construction and the customer portal.",
    "documents.approvals.tableCaption": "Approval tasks of the current user",
    "documents.approvals.column.kind": "Type",
    "documents.approvals.column.title": "Title",
    "documents.approvals.column.requestedBy": "Requested by",
    "documents.approvals.column.requestedAt": "When",
    "documents.approvals.column.amount": "Amount",
    "documents.approvals.column.onBehalfOf": "On behalf of",
    "documents.approvals.column.action": "Action",
    "documents.approvals.onBehalfOf": "On behalf of",
    "documents.approvals.onBehalfOfHint":
      "This task reached you through a delegation — the decision is recorded on behalf of the step owner.",
    "documents.approvals.own": "Your own task",
    "documents.approvals.overdue": "Overdue",
    "documents.approvals.overdueHint": "Waiting for more than three days.",
    "documents.approvals.onTime": "On time",
    "documents.approvals.filter.module": "Module",
    "documents.approvals.filter.kind": "Task type",
    "documents.approvals.filter.overdueOnly": "Overdue only",
    "documents.approvals.empty": "No approvals waiting",
    "documents.approvals.emptyHint": "All of your approval tasks are done.",
    "documents.approvals.generatedAt": "List generated",
    "documents.approvals.limitNotice":
      "The inbox shows up to one hundred oldest tasks — use the filter for the rest.",
    "documents.approvals.openInModule": "Open in module",
    "documents.approvals.noAction": "No decision can be made here",
    "documents.approvals.noActionHint":
      "You have no decision permission for this type. The row is read-only — full details live on the module page.",
    "documents.approvals.decide": "Decision",
    "documents.approvals.approve": "Approve",
    "documents.approvals.reject": "Reject",
    "documents.approvals.rejectUnavailable":
      "Rejecting from the inbox is not available for this type — do it on the module page.",
    "documents.approvals.decideReason": "Comment",
    "documents.approvals.decideReasonRequired": "A reason is required to reject.",
    "documents.approvals.approveConfirm": "Approve this document?",
    "documents.approvals.rejectConfirm": "Reject this document?",
    "documents.approvals.decided": "Decision recorded.",
    "documents.approvals.countsByModule": "By module",

    "documents.approvals.purchase_request.label": "Purchase request",
    "documents.approvals.purchase_order.label": "Purchase order",
    "documents.approvals.project_budget.label": "Project budget",
    "documents.approvals.estimate.label": "Estimate",
    "documents.approvals.project_contract.label": "Project contract",
    "documents.approvals.vendor_invoice.label": "Vendor invoice",
    "documents.approvals.change_order.label": "Change order",
    "documents.approvals.construction_document.label": "Construction document",
    "documents.approvals.customer_contract.label": "Customer contract",

    "documents.approvalDecision.approved": "Approved",
    "documents.approvalDecision.rejected": "Rejected",
  },
};
