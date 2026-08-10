// Матни хатоҳои модули молия (Phase 7).
//
// Калид `finance.errors.<code>` аст ва `code` АЙНАН аз ҷавоби backend меояд
// (`apps/common/api/errors.py`). Ҳамон қарордоди Phase 5/6: матни backend
// метавонад тағйир ёбад, вале КОД не — бинобар ин UI ба код такя мекунад.
//
// *** ЧАРО ҲАР МАТН РОҲИ ҲАЛРО МЕГӮЯД ***
// Дар молия хатои «рад шуд» бе роҳи ҳал корбарро дар нимаи ҳуҷҷат мемонад:
// муҳосиб намедонад, ки бояд давраро кушояд ё версияи навро созад. Ҳар матн
// АМАЛИ ОЯНДАро нишон медиҳад, на танҳо сабабро.

import type { FinanceNamespace } from "./types";

export const errors: FinanceNamespace = {
  tg: {
    // --- 31 коди домении Phase 7 ---
    "finance.errors.finance_wrong_tenant": "Объекти молиявӣ ба ширкати шумо тааллуқ надорад.",
    "finance.errors.cost_code_not_found": "Коди хароҷот ёфт нашуд — рӯйхатро навсозӣ кунед.",
    "finance.errors.cost_code_cycle":
      "Ин кӯчонидан дар дарахти кодҳо давра месозад — волидайни дигар интихоб кунед.",
    "finance.errors.budget_not_found": "Буҷет ёфт нашуд.",
    "finance.errors.budget_already_approved":
      "Буҷети тасдиқшуда таҳрир намешавад — версияи навро («Тағйири версия») созед.",
    "finance.errors.budget_version_conflict":
      "Дар ин лоиҳа аллакай буҷети тасдиқшуда ҳаст — аввал онро иваз кунед.",
    "finance.errors.budget_total_invalid":
      "Ҷамъи додашуда бо сатрҳо мувофиқ нест — ҷамъро сервер ҳисоб мекунад.",
    "finance.errors.budget_approval_required": "Ин амал буҷети ТАСДИҚШУДАро талаб мекунад.",
    "finance.errors.estimate_not_found": "Смета ёфт нашуд.",
    "finance.errors.estimate_version_invalid": "Версияи смета кӯҳна ё нодуруст аст.",
    "finance.errors.contract_not_found": "Шартнома ёфт нашуд.",
    "finance.errors.contract_value_invalid": "Маблағи шартнома нодуруст аст.",
    "finance.errors.contract_limit_exceeded":
      "Ҳадди шартнома аз ҳад гузашт — фармоиши тағйирот созед.",
    "finance.errors.commitment_duplicate": "Барои ин манбаъ ӯҳдадорӣ аллакай сабт шудааст.",
    "finance.errors.commitment_invalid": "Ӯҳдадорӣ нодуруст аст (манбаъ ё ҳолати нодуруст).",
    "finance.errors.invoice_not_found": "Ҳисобнома ёфт нашуд.",
    "finance.errors.invoice_duplicate":
      "Ҳисобнома бо ҳамин рақами таъминкунанда аллакай ворид шудааст.",
    "finance.errors.invoice_total_invalid":
      "Ҷамъи даъвошуда бо ҷамъи сатрҳо мувофиқ нест — сатрҳоро тафтиш кунед.",
    "finance.errors.invoice_over_po": "Ҳисобнома аз миқдор ё нархи фармоиш зиёд аст.",
    "finance.errors.invoice_match_failed":
      "Мутобиқати сеҷониба ноком шуд — қабули мол ё фармоишро тафтиш кунед.",
    "finance.errors.invoice_already_paid": "Ҳисобнома аллакай пурра пардохт шудааст.",
    "finance.errors.payment_invalid": "Пардохт нодуруст аст.",
    "finance.errors.payment_exceeds_outstanding": "Пардохт аз қарзи боқимонда зиёд аст.",
    "finance.errors.payment_already_reversed": "Пардохт аллакай сторно шудааст.",
    "finance.errors.cost_allocation_invalid":
      "Тақсим нодуруст аст — ҷамъи он аз маблағи ҳуҷҷат зиёд шуда наметавонад.",
    "finance.errors.cost_double_count":
      "Хатари ҳисоби дукарата: ҳамон манбаъ дар ҳамин ченак аллакай сабт шудааст.",
    "finance.errors.cost_transfer_invalid": "Интиқоли хароҷот нодуруст аст.",
    "finance.errors.forecast_invalid": "Пешбинӣ нодуруст аст (усул ё қимати номумкин).",
    "finance.errors.change_order_not_found": "Фармоиши тағйирот ёфт нашуд.",
    "finance.errors.change_order_already_applied":
      "Ин фармоиши тағйирот аллакай татбиқ шудааст — такрор ҳисоби дукарата медод.",
    "finance.errors.finance_period_locked":
      "Давраи молиявӣ баста аст — сабтро ба давраи кушода гузаронед.",

    // --- кодҳои умумии транспорт ---
    "finance.errors.expected_version_required":
      "Версияи ҳуҷҷат фиристода нашуд — саҳифаро навсозӣ кунед.",
    "finance.errors.invalid_expected_version": "Версияи фиристодашуда нодуруст аст.",
    "finance.errors.stale_version":
      "Ҳуҷҷатро каси дигар навсозӣ кард — саҳифаро нав кунед ва аз нав кӯшиш кунед.",
    "finance.errors.cross_tenant_reference": "Истинод ба объекти ширкати дигар манъ аст.",
    "finance.errors.invalid_state_transition": "Ин гузариши ҳолат иҷозат дода намешавад.",
    "finance.errors.business_rule_violation": "Қоидаи бизнес иҷро нашуд.",
    "finance.errors.validation_error": "Маълумоти воридшуда нодуруст аст.",
    "finance.errors.permission_denied": "Барои ин амал иҷозат надоред.",
    "finance.errors.not_found": "Ёфт нашуд.",
    "finance.errors.conflict": "Ихтилоф — ҳолати ҳуҷҷат тағйир ёфт.",
    "finance.errors.internal_error": "Хатои дохилии сервер.",
    "finance.errors.rate_limited": "Дархостҳо аз ҳад зиёданд — каме сабр кунед.",
    "finance.errors.rate_limit_exceeded": "Ҳадди дархост гузашт — каме сабр кунед.",
    "finance.errors.idempotency_in_progress": "Ҳамон дархост дар иҷрост — интизор шавед.",
    "finance.errors.unknown": "Хатои номаълум.",
  },

  ru: {
    "finance.errors.finance_wrong_tenant": "Финансовый объект не принадлежит вашей компании.",
    "finance.errors.cost_code_not_found": "Код затрат не найден — обновите список.",
    "finance.errors.cost_code_cycle":
      "Такое перемещение создаёт цикл в дереве кодов — выберите другого родителя.",
    "finance.errors.budget_not_found": "Бюджет не найден.",
    "finance.errors.budget_already_approved":
      "Утверждённый бюджет не редактируется — создайте новую версию.",
    "finance.errors.budget_version_conflict":
      "В проекте уже есть утверждённый бюджет — сначала замените его.",
    "finance.errors.budget_total_invalid":
      "Переданная сумма не совпадает со строками — итог считает сервер.",
    "finance.errors.budget_approval_required": "Действие требует УТВЕРЖДЁННОГО бюджета.",
    "finance.errors.estimate_not_found": "Смета не найдена.",
    "finance.errors.estimate_version_invalid": "Версия сметы устарела или неверна.",
    "finance.errors.contract_not_found": "Договор не найден.",
    "finance.errors.contract_value_invalid": "Сумма договора неверна.",
    "finance.errors.contract_limit_exceeded":
      "Превышен лимит договора — оформите изменение (CO).",
    "finance.errors.commitment_duplicate": "Обязательство по этому источнику уже создано.",
    "finance.errors.commitment_invalid": "Обязательство неверно (источник или статус).",
    "finance.errors.invoice_not_found": "Счёт не найден.",
    "finance.errors.invoice_duplicate": "Счёт с таким номером поставщика уже введён.",
    "finance.errors.invoice_total_invalid":
      "Заявленная сумма не совпадает с суммой строк — проверьте строки.",
    "finance.errors.invoice_over_po": "Счёт превышает количество или цену заказа.",
    "finance.errors.invoice_match_failed":
      "Трёхсторонняя сверка не пройдена — проверьте приёмку или заказ.",
    "finance.errors.invoice_already_paid": "Счёт уже полностью оплачен.",
    "finance.errors.payment_invalid": "Платёж неверен.",
    "finance.errors.payment_exceeds_outstanding": "Платёж больше остатка долга.",
    "finance.errors.payment_already_reversed": "Платёж уже сторнирован.",
    "finance.errors.cost_allocation_invalid":
      "Распределение неверно — его сумма не может превышать сумму документа.",
    "finance.errors.cost_double_count":
      "Риск двойного учёта: этот источник уже записан в данном измерении.",
    "finance.errors.cost_transfer_invalid": "Перенос затрат неверен.",
    "finance.errors.forecast_invalid": "Прогноз неверен (метод или недопустимое значение).",
    "finance.errors.change_order_not_found": "Изменение (CO) не найдено.",
    "finance.errors.change_order_already_applied":
      "Это изменение уже применено — повтор дал бы двойной учёт.",
    "finance.errors.finance_period_locked":
      "Финансовый период закрыт — перенесите запись в открытый период.",

    "finance.errors.expected_version_required": "Версия документа не передана — обновите страницу.",
    "finance.errors.invalid_expected_version": "Переданная версия некорректна.",
    "finance.errors.stale_version":
      "Документ изменил кто-то другой — обновите страницу и повторите.",
    "finance.errors.cross_tenant_reference": "Ссылка на объект другой компании запрещена.",
    "finance.errors.invalid_state_transition": "Такой переход статуса не разрешён.",
    "finance.errors.business_rule_violation": "Нарушено бизнес-правило.",
    "finance.errors.validation_error": "Введённые данные некорректны.",
    "finance.errors.permission_denied": "У вас нет прав на это действие.",
    "finance.errors.not_found": "Не найдено.",
    "finance.errors.conflict": "Конфликт — состояние документа изменилось.",
    "finance.errors.internal_error": "Внутренняя ошибка сервера.",
    "finance.errors.rate_limited": "Слишком много запросов — подождите немного.",
    "finance.errors.rate_limit_exceeded": "Превышен лимит запросов — подождите немного.",
    "finance.errors.idempotency_in_progress": "Такой же запрос уже выполняется — подождите.",
    "finance.errors.unknown": "Неизвестная ошибка.",
  },

  en: {
    "finance.errors.finance_wrong_tenant": "This financial record belongs to another company.",
    "finance.errors.cost_code_not_found": "Cost code not found — refresh the list.",
    "finance.errors.cost_code_cycle":
      "This move would create a cycle in the cost code tree — pick another parent.",
    "finance.errors.budget_not_found": "Budget not found.",
    "finance.errors.budget_already_approved":
      "An approved budget cannot be edited — create a new revision.",
    "finance.errors.budget_version_conflict":
      "This project already has an approved budget — supersede it first.",
    "finance.errors.budget_total_invalid":
      "The submitted total does not match the lines — the server computes totals.",
    "finance.errors.budget_approval_required": "This action requires an APPROVED budget.",
    "finance.errors.estimate_not_found": "Estimate not found.",
    "finance.errors.estimate_version_invalid": "The estimate version is stale or invalid.",
    "finance.errors.contract_not_found": "Contract not found.",
    "finance.errors.contract_value_invalid": "The contract value is invalid.",
    "finance.errors.contract_limit_exceeded":
      "The contract limit is exceeded — raise a change order.",
    "finance.errors.commitment_duplicate": "A commitment for this source already exists.",
    "finance.errors.commitment_invalid": "The commitment is invalid (source or status).",
    "finance.errors.invoice_not_found": "Invoice not found.",
    "finance.errors.invoice_duplicate": "An invoice with this supplier number already exists.",
    "finance.errors.invoice_total_invalid":
      "The claimed total does not match the line total — check the lines.",
    "finance.errors.invoice_over_po": "The invoice exceeds the ordered quantity or price.",
    "finance.errors.invoice_match_failed":
      "Three-way match failed — check the goods receipt or the order.",
    "finance.errors.invoice_already_paid": "This invoice is already fully paid.",
    "finance.errors.payment_invalid": "The payment is invalid.",
    "finance.errors.payment_exceeds_outstanding": "The payment exceeds the outstanding balance.",
    "finance.errors.payment_already_reversed": "This payment has already been reversed.",
    "finance.errors.cost_allocation_invalid":
      "The allocation is invalid — its total cannot exceed the document amount.",
    "finance.errors.cost_double_count":
      "Double-count risk: this source is already recorded in that measure.",
    "finance.errors.cost_transfer_invalid": "The cost transfer is invalid.",
    "finance.errors.forecast_invalid": "The forecast is invalid (method or impossible value).",
    "finance.errors.change_order_not_found": "Change order not found.",
    "finance.errors.change_order_already_applied":
      "This change order was already applied — repeating it would double-count.",
    "finance.errors.finance_period_locked":
      "The financial period is closed — record it in an open period.",

    "finance.errors.expected_version_required":
      "The document version was not sent — refresh the page.",
    "finance.errors.invalid_expected_version": "The submitted version is malformed.",
    "finance.errors.stale_version": "Someone else updated this document — refresh and retry.",
    "finance.errors.cross_tenant_reference": "Referencing another company's record is forbidden.",
    "finance.errors.invalid_state_transition": "That status transition is not allowed.",
    "finance.errors.business_rule_violation": "A business rule was violated.",
    "finance.errors.validation_error": "The submitted data is invalid.",
    "finance.errors.permission_denied": "You do not have permission for this action.",
    "finance.errors.not_found": "Not found.",
    "finance.errors.conflict": "Conflict — the document state changed.",
    "finance.errors.internal_error": "Internal server error.",
    "finance.errors.rate_limited": "Too many requests — please wait a moment.",
    "finance.errors.rate_limit_exceeded": "Rate limit exceeded — please wait a moment.",
    "finance.errors.idempotency_in_progress": "The same request is already running — please wait.",
    "finance.errors.unknown": "Unknown error.",
  },
};
