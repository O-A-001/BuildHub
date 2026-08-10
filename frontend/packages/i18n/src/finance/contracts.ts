// Матни шартномаи лоиҳа ва ledger-и ӯҳдадорӣ (Phase 7.4).

import type { FinanceNamespace } from "./types";

export const contracts: FinanceNamespace = {
  tg: {
    // --- шартнома ---
    "finance.contracts.title": "Шартномаҳои лоиҳа",
    "finance.contracts.subtitle": "Ӯҳдадории молиявии лоиҳа — на шартномаи чорчӯбавии таъминот",
    "finance.contracts.createTitle": "Шартномаи нав",
    "finance.contracts.editTitle": "Таҳрири шартнома",
    "finance.contracts.emptyTitle": "Ҳоло шартнома нест",
    "finance.contracts.emptyHint": "Шартномаро созед — тасдиқи он ӯҳдадорӣ месозад.",
    "finance.contracts.contractNumber": "Рақами ҳуҷҷат",
    "finance.contracts.internalNumber": "Рақами дохилӣ",
    "finance.contracts.numbersHint":
      "Рақами дохилиро система медиҳад; рақами ҳуҷҷат аз тарафи муқобил меояд.",
    "finance.contracts.contractType": "Навъи шартнома",
    "finance.contracts.counterpartyHint":
      "Ё таъминкунандаи феҳрист, ё номи матнӣ — маҳз яке ҳатмист.",
    "finance.contracts.startDate": "Санаи оғоз",
    "finance.contracts.endDate": "Санаи анҷом",
    "finance.contracts.originalValue": "Маблағи аслӣ",
    "finance.contracts.currentValue": "Маблағи ҷорӣ",
    "finance.contracts.currentValueHint": "Маблағи аслӣ + ҷамъи revision-ҳои татбиқшуда.",
    "finance.contracts.retentionPercent": "Нигоҳдошт (%)",
    "finance.contracts.paymentTerms": "Шартҳои пардохт",
    "finance.contracts.sourceSupplierContract": "Шартномаи чорчӯбавӣ",
    "finance.contracts.editOnlyDraft": "Таҳрир танҳо дар ҳолати «Лоиҳа».",
    "finance.contracts.approveHint": "Тасдиқ ӯҳдадории лоиҳаро месозад.",
    "finance.contracts.summaryTitle": "Ҷамъбасти шартнома",
    "finance.contracts.linesTotal": "Ҷамъи сатрҳо",
    "finance.contracts.milestonesTotal": "Ҷамъи марҳилаҳо",
    "finance.contracts.commitmentOpen": "Ӯҳдадории кушода",
    "finance.contracts.retentionTitle": "Маблағи нигоҳдошта",
    "finance.contracts.retentionAmount": "Нигоҳ дошта шуд",
    "finance.contracts.retentionReleased": "Баргардонида шуд",
    "finance.contracts.retentionHint":
      "Танҳо пайгирӣ — BuildHub дафтари бухгалтерӣ нест ва escrow надорад.",

    // --- сатрҳо ---
    "finance.contractLines.title": "Сатрҳои шартнома",
    "finance.contractLines.createTitle": "Сатри нав",
    "finance.contractLines.editTitle": "Таҳрири сатр",
    "finance.contractLines.emptyTitle": "Сатр нест",
    "finance.contractLines.emptyHint": "Маблағро аз рӯи кодҳои хароҷот тақсим кунед.",
    "finance.contractLines.amountHint": "Маблағ = (миқдор ё 1) × нархи воҳид, ҳисоби сервер.",

    // --- revision ---
    "finance.contractRevisions.title": "Тағйироти маблағ",
    "finance.contractRevisions.createTitle": "Тағйири нави маблағ",
    "finance.contractRevisions.emptyTitle": "Ҳоло тағйирот нест",
    "finance.contractRevisions.emptyHint": "Маблағи шартномаи тасдиқшуда танҳо ҳамин тавр иваз мешавад.",
    "finance.contractRevisions.sequence": "Тартиб",
    "finance.contractRevisions.valueDelta": "Тағйири маблағ",
    "finance.contractRevisions.valueDeltaHint": "Метавонад МАНФӢ бошад — камкунии ҳаҷм.",
    "finance.contractRevisions.applied": "Татбиқшуда",
    "finance.contractRevisions.immutable": "Сабти тағйирот таҳрир ва ҳазф намешавад.",

    // --- марҳилаҳо ---
    "finance.contractMilestones.title": "Марҳилаҳои пардохт",
    "finance.contractMilestones.createTitle": "Марҳилаи нав",
    "finance.contractMilestones.editTitle": "Таҳрири марҳила",
    "finance.contractMilestones.emptyTitle": "Марҳила нест",
    "finance.contractMilestones.emptyHint": "«Кай ва барои чӣ пул дода мешавад» -ро сабт кунед.",
    "finance.contractMilestones.dueDate": "Мӯҳлат",
    "finance.contractMilestones.noBackward": "Гузариш ба қафо нест: марҳилаи пардохтшуда бармегардад танҳо бо сторно.",

    // --- ӯҳдадорӣ ---
    "finance.commitments.title": "Ledger-и ӯҳдадорӣ",
    "finance.commitments.subtitle": "«Ваъда додаем, вале ҳанӯз пардохт накардаем»",
    "finance.commitments.emptyTitle": "Ҳоло ӯҳдадорӣ нест",
    "finance.commitments.emptyHint": "Ӯҳдадорӣ аз фармоиш, шартнома ё фармоиши тағйирот таваллуд мешавад.",
    "finance.commitments.sourceType": "Манбаъ",
    "finance.commitments.originalAmount": "Маблағи аслӣ",
    "finance.commitments.currentAmount": "Маблағи ҷорӣ",
    "finance.commitments.releasedAmount": "Озодшуда",
    "finance.commitments.openAmount": "Кушода",
    "finance.commitments.committedAt": "Санаи ӯҳдадорӣ",
    "finance.commitments.releaseTitle": "Озод кардани ӯҳдадорӣ",
    "finance.commitments.readOnlyHint":
      "Сатр танҳо аз манбаи худ сохта мешавад — навишти мустақим вуҷуд надорад.",
    "finance.commitments.sourceDocument": "Ҳуҷҷати манбаъ",
    "finance.commitments.releaseAmount": "Маблағи озодшаванда",
    "finance.commitments.releaseHint":
      "Озодкунӣ маблағро аз ledger мебарорад — сатри ҳуҷҷат тағйир намеёбад.",

    // --- бахшҳои саҳифаи тафсилот ---
    "finance.contracts.timelineTitle": "Таърихи ҳуҷҷат",
    "finance.contracts.invoicesTitle": "Ҳисобномаҳои шартнома",
    "finance.contracts.commitmentTitle": "Ӯҳдадории шартнома",
    "finance.contracts.commitmentPending":
      "Ӯҳдадорӣ ҳанӯз нест — он маҳз дар лаҳзаи тасдиқ таваллуд мешавад.",
    "finance.contracts.counterpartyName": "Номи тарафи муқобил",
    "finance.contracts.createHint":
      "Сатрҳоро ҳозир ҳам илова кардан мумкин аст; маблағи ҳар сатрро сервер ҳисоб мекунад.",
  },

  ru: {
    "finance.contracts.title": "Договоры проекта",
    "finance.contracts.subtitle": "Финансовое обязательство проекта, а не рамочный договор закупок",
    "finance.contracts.createTitle": "Новый договор",
    "finance.contracts.editTitle": "Изменение договора",
    "finance.contracts.emptyTitle": "Договоров пока нет",
    "finance.contracts.emptyHint": "Создайте договор — его утверждение создаёт обязательство.",
    "finance.contracts.contractNumber": "Номер документа",
    "finance.contracts.internalNumber": "Внутренний номер",
    "finance.contracts.numbersHint":
      "Внутренний номер выдаёт система; номер документа приходит от контрагента.",
    "finance.contracts.contractType": "Вид договора",
    "finance.contracts.counterpartyHint":
      "Либо поставщик из справочника, либо текстовое имя — ровно одно.",
    "finance.contracts.startDate": "Дата начала",
    "finance.contracts.endDate": "Дата окончания",
    "finance.contracts.originalValue": "Исходная сумма",
    "finance.contracts.currentValue": "Текущая сумма",
    "finance.contracts.currentValueHint": "Исходная сумма плюс применённые изменения.",
    "finance.contracts.retentionPercent": "Удержание (%)",
    "finance.contracts.paymentTerms": "Условия оплаты",
    "finance.contracts.sourceSupplierContract": "Рамочный договор",
    "finance.contracts.editOnlyDraft": "Редактирование только в статусе «Черновик».",
    "finance.contracts.approveHint": "Утверждение создаёт обязательство проекта.",
    "finance.contracts.summaryTitle": "Итоги по договору",
    "finance.contracts.linesTotal": "Сумма строк",
    "finance.contracts.milestonesTotal": "Сумма этапов",
    "finance.contracts.commitmentOpen": "Открытое обязательство",
    "finance.contracts.retentionTitle": "Удержанная сумма",
    "finance.contracts.retentionAmount": "Удержано",
    "finance.contracts.retentionReleased": "Возвращено",
    "finance.contracts.retentionHint":
      "Только учёт — BuildHub не бухгалтерия и не ведёт эскроу.",

    "finance.contractLines.title": "Строки договора",
    "finance.contractLines.createTitle": "Новая строка",
    "finance.contractLines.editTitle": "Изменение строки",
    "finance.contractLines.emptyTitle": "Строк нет",
    "finance.contractLines.emptyHint": "Распределите сумму по кодам затрат.",
    "finance.contractLines.amountHint": "Сумма = (количество или 1) × цена, считает сервер.",

    "finance.contractRevisions.title": "Изменения суммы",
    "finance.contractRevisions.createTitle": "Новое изменение суммы",
    "finance.contractRevisions.emptyTitle": "Изменений пока нет",
    "finance.contractRevisions.emptyHint":
      "Сумма утверждённого договора меняется только так.",
    "finance.contractRevisions.sequence": "Порядок",
    "finance.contractRevisions.valueDelta": "Изменение суммы",
    "finance.contractRevisions.valueDeltaHint": "Может быть ОТРИЦАТЕЛЬНЫМ — уменьшение объёма.",
    "finance.contractRevisions.applied": "Применено",
    "finance.contractRevisions.immutable": "Запись изменения не редактируется и не удаляется.",

    "finance.contractMilestones.title": "Этапы оплаты",
    "finance.contractMilestones.createTitle": "Новый этап",
    "finance.contractMilestones.editTitle": "Изменение этапа",
    "finance.contractMilestones.emptyTitle": "Этапов нет",
    "finance.contractMilestones.emptyHint": "Зафиксируйте, когда и за что платятся деньги.",
    "finance.contractMilestones.dueDate": "Срок",
    "finance.contractMilestones.noBackward":
      "Обратного перехода нет: оплаченный этап возвращается только сторно.",

    "finance.commitments.title": "Реестр обязательств",
    "finance.commitments.subtitle": "«Обещали, но ещё не оплатили»",
    "finance.commitments.emptyTitle": "Обязательств пока нет",
    "finance.commitments.emptyHint":
      "Обязательство рождается из заказа, договора или изменения.",
    "finance.commitments.sourceType": "Источник",
    "finance.commitments.originalAmount": "Исходная сумма",
    "finance.commitments.currentAmount": "Текущая сумма",
    "finance.commitments.releasedAmount": "Освобождено",
    "finance.commitments.openAmount": "Открыто",
    "finance.commitments.committedAt": "Дата обязательства",
    "finance.commitments.releaseTitle": "Освобождение обязательства",
    "finance.commitments.readOnlyHint":
      "Строка создаётся только из своего источника — прямой записи нет.",
    "finance.commitments.sourceDocument": "Документ-источник",
    "finance.commitments.releaseAmount": "Сумма к освобождению",
    "finance.commitments.releaseHint":
      "Освобождение убирает сумму из реестра — сам документ при этом не меняется.",

    "finance.contracts.timelineTitle": "История документа",
    "finance.contracts.invoicesTitle": "Счета по договору",
    "finance.contracts.commitmentTitle": "Обязательство по договору",
    "finance.contracts.commitmentPending":
      "Обязательства ещё нет — оно рождается в момент утверждения.",
    "finance.contracts.counterpartyName": "Имя контрагента",
    "finance.contracts.createHint":
      "Строки можно добавить сразу; сумму каждой строки считает сервер.",
  },

  en: {
    "finance.contracts.title": "Project contracts",
    "finance.contracts.subtitle": "A project financial commitment, not a framework supply contract",
    "finance.contracts.createTitle": "New contract",
    "finance.contracts.editTitle": "Edit contract",
    "finance.contracts.emptyTitle": "No contracts yet",
    "finance.contracts.emptyHint": "Create one — approving it creates a commitment.",
    "finance.contracts.contractNumber": "Document number",
    "finance.contracts.internalNumber": "Internal number",
    "finance.contracts.numbersHint":
      "The internal number is issued by the system; the document number comes from the counterparty.",
    "finance.contracts.contractType": "Contract type",
    "finance.contracts.counterpartyHint":
      "Either a registered supplier or a free-text name — exactly one.",
    "finance.contracts.startDate": "Start date",
    "finance.contracts.endDate": "End date",
    "finance.contracts.originalValue": "Original value",
    "finance.contracts.currentValue": "Current value",
    "finance.contracts.currentValueHint": "Original value plus applied revisions.",
    "finance.contracts.retentionPercent": "Retention (%)",
    "finance.contracts.paymentTerms": "Payment terms",
    "finance.contracts.sourceSupplierContract": "Framework contract",
    "finance.contracts.editOnlyDraft": "Editing is allowed in Draft only.",
    "finance.contracts.approveHint": "Approval creates the project commitment.",
    "finance.contracts.summaryTitle": "Contract summary",
    "finance.contracts.linesTotal": "Line total",
    "finance.contracts.milestonesTotal": "Milestone total",
    "finance.contracts.commitmentOpen": "Open commitment",
    "finance.contracts.retentionTitle": "Retention",
    "finance.contracts.retentionAmount": "Retained",
    "finance.contracts.retentionReleased": "Released",
    "finance.contracts.retentionHint":
      "Tracking only — BuildHub is not a ledger and holds no escrow.",

    "finance.contractLines.title": "Contract lines",
    "finance.contractLines.createTitle": "New line",
    "finance.contractLines.editTitle": "Edit line",
    "finance.contractLines.emptyTitle": "No lines",
    "finance.contractLines.emptyHint": "Split the value across cost codes.",
    "finance.contractLines.amountHint": "Amount equals (quantity or 1) times rate, server side.",

    "finance.contractRevisions.title": "Value revisions",
    "finance.contractRevisions.createTitle": "New value revision",
    "finance.contractRevisions.emptyTitle": "No revisions yet",
    "finance.contractRevisions.emptyHint":
      "This is the only way to change an approved contract value.",
    "finance.contractRevisions.sequence": "Sequence",
    "finance.contractRevisions.valueDelta": "Value change",
    "finance.contractRevisions.valueDeltaHint": "May be NEGATIVE — a scope reduction.",
    "finance.contractRevisions.applied": "Applied",
    "finance.contractRevisions.immutable": "A revision record cannot be edited or deleted.",

    "finance.contractMilestones.title": "Payment milestones",
    "finance.contractMilestones.createTitle": "New milestone",
    "finance.contractMilestones.editTitle": "Edit milestone",
    "finance.contractMilestones.emptyTitle": "No milestones",
    "finance.contractMilestones.emptyHint": "Record when and for what money is paid.",
    "finance.contractMilestones.dueDate": "Due date",
    "finance.contractMilestones.noBackward":
      "There is no way back: a paid milestone returns only through a reversal.",

    "finance.commitments.title": "Commitment ledger",
    "finance.commitments.subtitle": "Promised but not yet paid",
    "finance.commitments.emptyTitle": "No commitments yet",
    "finance.commitments.emptyHint":
      "A commitment is born from an order, a contract or a change order.",
    "finance.commitments.sourceType": "Source",
    "finance.commitments.originalAmount": "Original amount",
    "finance.commitments.currentAmount": "Current amount",
    "finance.commitments.releasedAmount": "Released",
    "finance.commitments.openAmount": "Open",
    "finance.commitments.committedAt": "Committed at",
    "finance.commitments.releaseTitle": "Release commitment",
    "finance.commitments.readOnlyHint":
      "A row is only created from its source — there is no direct write.",
    "finance.commitments.sourceDocument": "Source document",
    "finance.commitments.releaseAmount": "Amount to release",
    "finance.commitments.releaseHint":
      "Releasing removes the amount from the ledger; the source document itself does not change.",

    "finance.contracts.timelineTitle": "Document history",
    "finance.contracts.invoicesTitle": "Contract invoices",
    "finance.contracts.commitmentTitle": "Contract commitment",
    "finance.contracts.commitmentPending":
      "There is no commitment yet — it is born the moment the contract is approved.",
    "finance.contracts.counterpartyName": "Counterparty name",
    "finance.contracts.createHint":
      "Lines can be added right away; the server computes every line amount.",
  },
};
