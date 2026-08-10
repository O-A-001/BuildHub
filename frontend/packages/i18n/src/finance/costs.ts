// Матни хароҷоти воқеӣ, тақсим, интиқол (Phase 7.6) ва фармоиши тағйирот
// (Phase 7.8).

import type { FinanceNamespace } from "./types";

export const costs: FinanceNamespace = {
  tg: {
    // --- ledger-и хароҷот ---
    "finance.costTransactions.title": "Хароҷоти воқеии лоиҳа",
    "finance.costTransactions.subtitle": "Ledger аз рӯи ЧЕНАК: қарзи эҳтимолӣ, воқеӣ ва пул",
    "finance.costTransactions.createTitle": "Сабти дастии хароҷот",
    "finance.costTransactions.editTitle": "Таҳрири сабт",
    "finance.costTransactions.emptyTitle": "Ҳоло сабт нест",
    "finance.costTransactions.emptyHint": "Аксари сатрҳо худкор аз қабул, ҳисобнома ва пардохт меоянд.",
    "finance.costTransactions.basis": "Ченак",
    "finance.costTransactions.basisHint":
      "Ченакро ОШКОРО интихоб кунед: пешфарз нест, зеро омехтан ҳисоби дукарата медиҳад.",
    "finance.costTransactions.sourceType": "Навъи манбаъ",
    "finance.costTransactions.transactionDate": "Санаи амалиёт",
    "finance.costTransactions.postedAt": "Санаи пост",
    "finance.costTransactions.allocatedAmount": "Тақсимшуда",
    "finance.costTransactions.unallocatedAmount": "Тақсимнашуда",
    "finance.costTransactions.editOnlyPending": "Таҳрир танҳо то пост (ҳолати «Интизори пост»).",
    "finance.costTransactions.reverseHint":
      "Сторно сатри НАВи манфӣ месозад; ҳарду дар ledger мемонанд ва ҷуфт ба сифр меафтад.",
    "finance.costTransactions.summaryTitle": "Ҷамъбасти хароҷоти лоиҳа",
    "finance.costTransactions.summaryHint":
      "Чор рақами ҶУДО. Ҷамъи онҳо рақами бемаъно медиҳад.",

    // --- тақсими хароҷот ---
    "finance.costAllocations.title": "Тақсими хароҷот",
    "finance.costAllocations.createTitle": "Тақсими нав",
    "finance.costAllocations.editTitle": "Таҳрири тақсим",
    "finance.costAllocations.emptyTitle": "Тақсим нест",
    "finance.costAllocations.emptyHint": "Хароҷотро байни кодҳо, гиреҳҳо ва биноҳо тақсим кунед.",
    "finance.costAllocations.percentage": "Ҳисса (%)",
    "finance.costAllocations.percentageHint": "Фоизро сервер ҳисоб мекунад — онро нафиристед.",
    "finance.costAllocations.partialAllowed": "Тақсими ҚИСМАН иҷозат аст; боқимонда баъдтар.",
    "finance.costAllocations.limitHint": "Ҷамъи тақсим аз маблағи ҳуҷҷат зиёд шуда наметавонад.",

    // --- интиқол ---
    "finance.costTransfers.title": "Интиқоли хароҷот",
    "finance.costTransfers.subtitle": "Аз як коди хароҷот ба дигар — БЕ даст задан ба сатри аслӣ",
    "finance.costTransfers.createTitle": "Интиқоли нав",
    "finance.costTransfers.emptyTitle": "Ҳоло интиқол нест",
    "finance.costTransfers.emptyHint": "Интиқолро бо сабаб созед ва ба тасдиқ фиристед.",
    "finance.costTransfers.fromCostCode": "Аз коди хароҷот",
    "finance.costTransfers.toCostCode": "Ба коди хароҷот",
    "finance.costTransfers.fromWbs": "Аз гиреҳи WBS",
    "finance.costTransfers.toWbs": "Ба гиреҳи WBS",
    "finance.costTransfers.transferDate": "Санаи интиқол",
    "finance.costTransfers.applyHint":
      "Татбиқ ДУ сатри нав месозад: минус аз коди кӯҳна, плюс ба коди нав.",
    "finance.costTransfers.approveHint": "Тасдиқ ваколати БУҶЕТро талаб мекунад.",
    "finance.costTransfers.reasonHint": "Сабаб ҲАТМӢ — интиқоли бесабаб маҳз он аст, ки аз аудит пинҳон мешавад.",
    "finance.costTransfers.noEditHint": "Интиқоли нодуруст бо интиқоли БАРЪАКС ислоҳ мешавад.",

    // --- фармоиши тағйирот ---
    "finance.changeOrders.title": "Фармоишҳои тағйирот",
    "finance.changeOrders.subtitle": "«Чӣ иваз мешавад, чаро ва кӣ иҷозат дод»",
    "finance.changeOrders.createTitle": "Фармоиши нави тағйирот",
    "finance.changeOrders.editTitle": "Таҳрири фармоиш",
    "finance.changeOrders.emptyTitle": "Ҳоло фармоиши тағйирот нест",
    "finance.changeOrders.emptyHint": "Ҳар тағйири буҷет бояд ҳуҷҷати худро дошта бошад.",
    "finance.changeOrders.changeType": "Навъи тағйирот",
    "finance.changeOrders.costImpact": "Таъсири молиявӣ",
    "finance.changeOrders.costImpactHint": "Метавонад МАНФӢ бошад — камкунии ҳаҷм.",
    "finance.changeOrders.scheduleImpact": "Таъсир ба ҷадвал (рӯз)",
    "finance.changeOrders.effectiveDate": "Санаи эътибор",
    "finance.changeOrders.effectiveDateHint":
      "Давраи молиявии ҳамин сана санҷида мешавад, на санаи татбиқ.",
    "finance.changeOrders.appliedAt": "Лаҳзаи татбиқ",
    "finance.changeOrders.isApplied": "Татбиқ шуд",
    "finance.changeOrders.applyHint":
      "Татбиқ буҷет, шартнома ва ӯҳдадориро дар ЯК транзаксия ва ЯК бор иваз мекунад.",
    "finance.changeOrders.approveNotApply": "Тасдиқ ҳанӯз татбиқ НЕСТ — пул баъд ҳисоб мешавад.",
    "finance.changeOrders.summaryTitle": "Ҷамъбасти фармоиш",

    // --- сатрҳо ва таъсирҳо ---
    "finance.changeOrderLines.title": "Сатрҳои фармоиш",
    "finance.changeOrderLines.createTitle": "Сатри нав",
    "finance.changeOrderLines.editTitle": "Таҳрири сатр",
    "finance.changeOrderLines.emptyTitle": "Сатр нест",
    "finance.changeOrderLines.emptyHint": "Таъсирро аз рӯи кодҳои хароҷот тақсим кунед.",
    "finance.changeOrderLines.negativeRateHint":
      "Камкуниро бо нархи МАНФӢ нависед — миқдор ҳамеша мусбат аст.",
    "finance.changeOrderImpacts.title": "Таъсирҳои воқеӣ",
    "finance.changeOrderImpacts.emptyTitle": "Ҳоло таъсир нест",
    "finance.changeOrderImpacts.emptyHint": "Таъсир танҳо пас аз татбиқ пайдо мешавад.",
    "finance.changeOrderImpacts.targetType": "Ҳадаф",
    "finance.changeOrderImpacts.amountBefore": "Пеш аз тағйир",
    "finance.changeOrderImpacts.amountAfter": "Пас аз тағйир",
    "finance.changeOrderImpacts.delta": "Фарқ",
    "finance.changeOrderImpacts.immutable": "Далели таърихӣ — тағйир дода намешавад.",
  },

  ru: {
    "finance.costTransactions.title": "Фактические затраты проекта",
    "finance.costTransactions.subtitle": "Реестр по ИЗМЕРЕНИЯМ: начисление, факт и деньги",
    "finance.costTransactions.createTitle": "Ручная запись затрат",
    "finance.costTransactions.editTitle": "Изменение записи",
    "finance.costTransactions.emptyTitle": "Записей пока нет",
    "finance.costTransactions.emptyHint":
      "Большинство строк приходит автоматически из приёмок, счетов и платежей.",
    "finance.costTransactions.basis": "Измерение",
    "finance.costTransactions.basisHint":
      "Выберите измерение ЯВНО: значения по умолчанию нет, смешение даёт двойной учёт.",
    "finance.costTransactions.sourceType": "Вид источника",
    "finance.costTransactions.transactionDate": "Дата операции",
    "finance.costTransactions.postedAt": "Дата проведения",
    "finance.costTransactions.allocatedAmount": "Распределено",
    "finance.costTransactions.unallocatedAmount": "Не распределено",
    "finance.costTransactions.editOnlyPending": "Правка возможна только до проведения.",
    "finance.costTransactions.reverseHint":
      "Сторно создаёт НОВУЮ отрицательную строку; обе остаются в реестре и в сумме дают ноль.",
    "finance.costTransactions.summaryTitle": "Свод затрат проекта",
    "finance.costTransactions.summaryHint":
      "Четыре РАЗДЕЛЬНЫХ числа. Их сумма бессмысленна.",

    "finance.costAllocations.title": "Распределение затрат",
    "finance.costAllocations.createTitle": "Новое распределение",
    "finance.costAllocations.editTitle": "Изменение распределения",
    "finance.costAllocations.emptyTitle": "Распределения нет",
    "finance.costAllocations.emptyHint": "Разнесите затраты по кодам, узлам и зданиям.",
    "finance.costAllocations.percentage": "Доля (%)",
    "finance.costAllocations.percentageHint": "Процент считает сервер — не отправляйте его.",
    "finance.costAllocations.partialAllowed": "ЧАСТИЧНОЕ распределение разрешено; остаток позже.",
    "finance.costAllocations.limitHint": "Сумма распределения не может превысить сумму документа.",

    "finance.costTransfers.title": "Перенос затрат",
    "finance.costTransfers.subtitle": "Из одного кода в другой — БЕЗ правки исходной строки",
    "finance.costTransfers.createTitle": "Новый перенос",
    "finance.costTransfers.emptyTitle": "Переносов пока нет",
    "finance.costTransfers.emptyHint": "Создайте перенос с причиной и отправьте на утверждение.",
    "finance.costTransfers.fromCostCode": "Из кода затрат",
    "finance.costTransfers.toCostCode": "В код затрат",
    "finance.costTransfers.fromWbs": "Из узла WBS",
    "finance.costTransfers.toWbs": "В узел WBS",
    "finance.costTransfers.transferDate": "Дата переноса",
    "finance.costTransfers.applyHint":
      "Применение создаёт ДВЕ новые строки: минус со старого кода, плюс на новый.",
    "finance.costTransfers.approveHint": "Утверждение требует права на БЮДЖЕТ.",
    "finance.costTransfers.reasonHint":
      "Причина ОБЯЗАТЕЛЬНА — именно перенос без причины прячут от аудита.",
    "finance.costTransfers.noEditHint": "Ошибочный перенос исправляется ОБРАТНЫМ переносом.",

    "finance.changeOrders.title": "Изменения (CO)",
    "finance.changeOrders.subtitle": "Что меняется, почему и кто разрешил",
    "finance.changeOrders.createTitle": "Новое изменение",
    "finance.changeOrders.editTitle": "Изменение документа",
    "finance.changeOrders.emptyTitle": "Изменений пока нет",
    "finance.changeOrders.emptyHint": "Любая правка бюджета должна иметь свой документ.",
    "finance.changeOrders.changeType": "Вид изменения",
    "finance.changeOrders.costImpact": "Финансовый эффект",
    "finance.changeOrders.costImpactHint": "Может быть ОТРИЦАТЕЛЬНЫМ — уменьшение объёма.",
    "finance.changeOrders.scheduleImpact": "Влияние на график (дней)",
    "finance.changeOrders.effectiveDate": "Дата вступления в силу",
    "finance.changeOrders.effectiveDateHint":
      "Проверяется финансовый период этой даты, а не даты применения.",
    "finance.changeOrders.appliedAt": "Момент применения",
    "finance.changeOrders.isApplied": "Применено",
    "finance.changeOrders.applyHint":
      "Применение меняет бюджет, договор и обязательство в ОДНОЙ транзакции и ОДИН раз.",
    "finance.changeOrders.approveNotApply":
      "Утверждение — ещё не применение: деньги пересчитываются позже.",
    "finance.changeOrders.summaryTitle": "Итоги по изменению",

    "finance.changeOrderLines.title": "Строки изменения",
    "finance.changeOrderLines.createTitle": "Новая строка",
    "finance.changeOrderLines.editTitle": "Изменение строки",
    "finance.changeOrderLines.emptyTitle": "Строк нет",
    "finance.changeOrderLines.emptyHint": "Разнесите эффект по кодам затрат.",
    "finance.changeOrderLines.negativeRateHint":
      "Уменьшение задаётся ОТРИЦАТЕЛЬНОЙ ценой — количество всегда положительно.",
    "finance.changeOrderImpacts.title": "Фактические эффекты",
    "finance.changeOrderImpacts.emptyTitle": "Эффектов пока нет",
    "finance.changeOrderImpacts.emptyHint": "Эффект появляется только после применения.",
    "finance.changeOrderImpacts.targetType": "Цель",
    "finance.changeOrderImpacts.amountBefore": "До изменения",
    "finance.changeOrderImpacts.amountAfter": "После изменения",
    "finance.changeOrderImpacts.delta": "Разница",
    "finance.changeOrderImpacts.immutable": "Исторический факт — изменению не подлежит.",
  },

  en: {
    "finance.costTransactions.title": "Actual project cost",
    "finance.costTransactions.subtitle": "A ledger split by MEASURE: accrual, actual and cash",
    "finance.costTransactions.createTitle": "Manual cost entry",
    "finance.costTransactions.editTitle": "Edit entry",
    "finance.costTransactions.emptyTitle": "No entries yet",
    "finance.costTransactions.emptyHint":
      "Most rows arrive automatically from receipts, invoices and payments.",
    "finance.costTransactions.basis": "Measure",
    "finance.costTransactions.basisHint":
      "Pick the measure EXPLICITLY: there is no default, and mixing them double-counts.",
    "finance.costTransactions.sourceType": "Source type",
    "finance.costTransactions.transactionDate": "Transaction date",
    "finance.costTransactions.postedAt": "Posted at",
    "finance.costTransactions.allocatedAmount": "Allocated",
    "finance.costTransactions.unallocatedAmount": "Unallocated",
    "finance.costTransactions.editOnlyPending": "Editing is possible only before posting.",
    "finance.costTransactions.reverseHint":
      "A reversal writes a NEW negative row; both stay in the ledger and cancel to zero.",
    "finance.costTransactions.summaryTitle": "Project cost summary",
    "finance.costTransactions.summaryHint":
      "Four SEPARATE figures. Their sum is meaningless.",

    "finance.costAllocations.title": "Cost allocation",
    "finance.costAllocations.createTitle": "New allocation",
    "finance.costAllocations.editTitle": "Edit allocation",
    "finance.costAllocations.emptyTitle": "No allocation",
    "finance.costAllocations.emptyHint": "Split the cost across codes, nodes and buildings.",
    "finance.costAllocations.percentage": "Share (%)",
    "finance.costAllocations.percentageHint": "The server computes the percentage — do not send it.",
    "finance.costAllocations.partialAllowed": "PARTIAL allocation is allowed; finish it later.",
    "finance.costAllocations.limitHint": "Allocations can never exceed the document amount.",

    "finance.costTransfers.title": "Cost transfers",
    "finance.costTransfers.subtitle": "From one cost code to another — WITHOUT touching the original",
    "finance.costTransfers.createTitle": "New transfer",
    "finance.costTransfers.emptyTitle": "No transfers yet",
    "finance.costTransfers.emptyHint": "Create a transfer with a reason and send it for approval.",
    "finance.costTransfers.fromCostCode": "From cost code",
    "finance.costTransfers.toCostCode": "To cost code",
    "finance.costTransfers.fromWbs": "From WBS node",
    "finance.costTransfers.toWbs": "To WBS node",
    "finance.costTransfers.transferDate": "Transfer date",
    "finance.costTransfers.applyHint":
      "Applying writes TWO new rows: minus on the old code, plus on the new one.",
    "finance.costTransfers.approveHint": "Approval requires the BUDGET permission.",
    "finance.costTransfers.reasonHint":
      "A reason is REQUIRED — a transfer without one is exactly what gets hidden from audit.",
    "finance.costTransfers.noEditHint": "A wrong transfer is fixed with a REVERSE transfer.",

    "finance.changeOrders.title": "Change orders",
    "finance.changeOrders.subtitle": "What changes, why, and who approved it",
    "finance.changeOrders.createTitle": "New change order",
    "finance.changeOrders.editTitle": "Edit change order",
    "finance.changeOrders.emptyTitle": "No change orders yet",
    "finance.changeOrders.emptyHint": "Every budget change must carry its own document.",
    "finance.changeOrders.changeType": "Change type",
    "finance.changeOrders.costImpact": "Cost impact",
    "finance.changeOrders.costImpactHint": "May be NEGATIVE — a scope reduction.",
    "finance.changeOrders.scheduleImpact": "Schedule impact (days)",
    "finance.changeOrders.effectiveDate": "Effective date",
    "finance.changeOrders.effectiveDateHint":
      "The financial period of THIS date is checked, not of the apply moment.",
    "finance.changeOrders.appliedAt": "Applied at",
    "finance.changeOrders.isApplied": "Applied",
    "finance.changeOrders.applyHint":
      "Applying updates budget, contract and commitment in ONE transaction, ONCE.",
    "finance.changeOrders.approveNotApply":
      "Approval is not application — the money is recalculated later.",
    "finance.changeOrders.summaryTitle": "Change order summary",

    "finance.changeOrderLines.title": "Change order lines",
    "finance.changeOrderLines.createTitle": "New line",
    "finance.changeOrderLines.editTitle": "Edit line",
    "finance.changeOrderLines.emptyTitle": "No lines",
    "finance.changeOrderLines.emptyHint": "Spread the impact across cost codes.",
    "finance.changeOrderLines.negativeRateHint":
      "Express a reduction with a NEGATIVE rate — quantity is always positive.",
    "finance.changeOrderImpacts.title": "Recorded impacts",
    "finance.changeOrderImpacts.emptyTitle": "No impacts yet",
    "finance.changeOrderImpacts.emptyHint": "Impacts appear only after the change order is applied.",
    "finance.changeOrderImpacts.targetType": "Target",
    "finance.changeOrderImpacts.amountBefore": "Before",
    "finance.changeOrderImpacts.amountAfter": "After",
    "finance.changeOrderImpacts.delta": "Delta",
    "finance.changeOrderImpacts.immutable": "A historical fact — it cannot be changed.",
  },
};
