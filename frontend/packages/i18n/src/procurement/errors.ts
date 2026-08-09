// Матни хатоҳои модули таъминот — калид `code`-и backend аст, на `message`.
//
// САРЧАШМА: `apps/common/api/errors.py`, блоки «Phase 6» (қисмати
// procurement — 11 код) + кодҳои умумии транспорт + калидҳои умумии UI.
// Матн МАСЛИҲАТ медиҳад, на танҳо мушкилро номбар мекунад.

import type { ProcurementNamespace } from "./types";

export const errors: ProcurementNamespace = {
  tg: {
    // --- 11 коди домении Phase 6 (procurement) ---
    "procurement.errors.supplier_not_found": "Таъминкунанда ёфт нашуд.",
    "procurement.errors.supplier_blocked":
      "Таъминкунанда блок шудааст — ҳуҷҷати нав гирифта наметавонад.",
    "procurement.errors.supplier_duplicate":
      "Таъминкунанда бо ин РМА аллакай мавҷуд аст — сабти мавҷударо истифода баред.",
    "procurement.errors.purchase_request_transition_invalid":
      "Ин тағйири ҳолати дархости харид иҷозат дода намешавад.",
    "procurement.errors.purchase_request_approval_required":
      "Дархост аввал бояд тасдиқ шавад — занҷири тасдиқро пур кунед.",
    "procurement.errors.rfq_transition_invalid":
      "Ин тағйири ҳолати дархости нархнома иҷозат дода намешавад.",
    "procurement.errors.quotation_invalid":
      "Нархнома нодуруст аст ё мӯҳлаташ гузаштааст.",
    "procurement.errors.quotation_award_invalid":
      "Ин интихоб номумкин аст: миқдор аз ҳаҷми RFQ мегузарад ё ҳолат иҷозат намедиҳад.",
    "procurement.errors.purchase_order_transition_invalid":
      "Ин тағйири ҳолати фармоиши харид иҷозат дода намешавад.",
    "procurement.errors.purchase_order_total_mismatch":
      "Ҷамъи фиристода бо ҳисоби сервер мувофиқ нест — саҳифаро нав кунед.",
    "procurement.errors.procurement_wrong_tenant":
      "Ин сабт ба ширкати дигар тааллуқ дорад.",

    // --- кодҳои умумии транспорт ---
    "procurement.errors.stale_version":
      "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "procurement.errors.expected_version_required":
      "Версияи интизорӣ фиристода нашуд. Саҳифаро нав кунед.",
    "procurement.errors.invalid_expected_version": "Версияи интизорӣ нодуруст аст.",
    "procurement.errors.conflict":
      "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "procurement.errors.validation_error": "Маълумоти воридшуда нодуруст аст.",
    "procurement.errors.permission_denied": "Барои ин амал иҷозат надоред.",
    "procurement.errors.not_found": "Сабт ёфт нашуд.",
    "procurement.errors.internal_error": "Хатои дохилии сервер.",
    "procurement.errors.rate_limited": "Хеле зиёд дархост; лутфан интизор шавед.",
    "procurement.errors.rate_limit_exceeded": "Хеле зиёд дархост; лутфан интизор шавед.",

    // --- калидҳои умумии UI ---
    "procurement.errors.unknown": "Хатои номаълум рух дод.",
    "procurement.errors.network": "Пайвасти шабака нест. Интернетро тафтиш кунед.",
    "procurement.errors.forbidden": "Ба ин бахш дастрасӣ надоред.",
    "procurement.errors.notFound": "Саҳифа ё сабт ёфт нашуд.",
    "procurement.errors.requestId": "Рамзи дархост",
    "procurement.errors.requiredPermission": "Иҷозати лозима",
    "procurement.errors.title": "Амал иҷро нашуд",
    "procurement.errors.reportHint":
      "Агар хато такрор шавад, рамзи дархостро ба дастгирӣ диҳед.",
  },

  ru: {
    // --- 11 доменных кодов Phase 6 (procurement) ---
    "procurement.errors.supplier_not_found": "Поставщик не найден.",
    "procurement.errors.supplier_blocked":
      "Поставщик заблокирован — новые документы для него запрещены.",
    "procurement.errors.supplier_duplicate":
      "Поставщик с таким ИНН уже существует — используйте существующую запись.",
    "procurement.errors.purchase_request_transition_invalid":
      "Такой переход статуса заявки на закупку запрещён.",
    "procurement.errors.purchase_request_approval_required":
      "Сначала заявку нужно утвердить — пройдите цепочку согласования.",
    "procurement.errors.rfq_transition_invalid":
      "Такой переход статуса запроса котировок запрещён.",
    "procurement.errors.quotation_invalid":
      "Котировка некорректна или её срок истёк.",
    "procurement.errors.quotation_award_invalid":
      "Выбор невозможен: количество превышает объём RFQ или статус не позволяет.",
    "procurement.errors.purchase_order_transition_invalid":
      "Такой переход статуса заказа на закупку запрещён.",
    "procurement.errors.purchase_order_total_mismatch":
      "Присланный итог не совпадает с расчётом сервера — обновите страницу.",
    "procurement.errors.procurement_wrong_tenant":
      "Эта запись принадлежит другой компании.",

    // --- общие транспортные коды ---
    "procurement.errors.stale_version":
      "Запись изменена другим пользователем. Обновите страницу.",
    "procurement.errors.expected_version_required":
      "Ожидаемая версия не отправлена. Обновите страницу.",
    "procurement.errors.invalid_expected_version": "Ожидаемая версия некорректна.",
    "procurement.errors.conflict":
      "Запись изменена другим пользователем. Обновите страницу.",
    "procurement.errors.validation_error": "Введённые данные некорректны.",
    "procurement.errors.permission_denied": "Нет прав на это действие.",
    "procurement.errors.not_found": "Запись не найдена.",
    "procurement.errors.internal_error": "Внутренняя ошибка сервера.",
    "procurement.errors.rate_limited": "Слишком много запросов; подождите.",
    "procurement.errors.rate_limit_exceeded": "Слишком много запросов; подождите.",

    // --- общие ключи UI ---
    "procurement.errors.unknown": "Произошла неизвестная ошибка.",
    "procurement.errors.network": "Нет сети. Проверьте подключение к интернету.",
    "procurement.errors.forbidden": "Нет доступа к этому разделу.",
    "procurement.errors.notFound": "Страница или запись не найдена.",
    "procurement.errors.requestId": "Код запроса",
    "procurement.errors.requiredPermission": "Требуемое право",
    "procurement.errors.title": "Действие не выполнено",
    "procurement.errors.reportHint":
      "Если ошибка повторяется, передайте код запроса в поддержку.",
  },

  en: {
    // --- 11 Phase-6 domain codes (procurement) ---
    "procurement.errors.supplier_not_found": "The supplier was not found.",
    "procurement.errors.supplier_blocked":
      "The supplier is blocked — no new documents can be created for it.",
    "procurement.errors.supplier_duplicate":
      "A supplier with this tax ID already exists — use the existing record.",
    "procurement.errors.purchase_request_transition_invalid":
      "This purchase request status transition is not allowed.",
    "procurement.errors.purchase_request_approval_required":
      "The request must be approved first — complete the approval chain.",
    "procurement.errors.rfq_transition_invalid":
      "This RFQ status transition is not allowed.",
    "procurement.errors.quotation_invalid":
      "The quotation is invalid or has expired.",
    "procurement.errors.quotation_award_invalid":
      "The award is not possible: the quantity exceeds the RFQ volume or the status forbids it.",
    "procurement.errors.purchase_order_transition_invalid":
      "This purchase order status transition is not allowed.",
    "procurement.errors.purchase_order_total_mismatch":
      "The submitted total does not match the server calculation — reload the page.",
    "procurement.errors.procurement_wrong_tenant":
      "This record belongs to another company.",

    // --- shared transport codes ---
    "procurement.errors.stale_version":
      "The record was changed by another user. Reload the page.",
    "procurement.errors.expected_version_required":
      "The expected version was not sent. Reload the page.",
    "procurement.errors.invalid_expected_version": "The expected version is invalid.",
    "procurement.errors.conflict":
      "The record was changed by another user. Reload the page.",
    "procurement.errors.validation_error": "The submitted data is invalid.",
    "procurement.errors.permission_denied": "You have no permission for this action.",
    "procurement.errors.not_found": "The record was not found.",
    "procurement.errors.internal_error": "Internal server error.",
    "procurement.errors.rate_limited": "Too many requests; please wait.",
    "procurement.errors.rate_limit_exceeded": "Too many requests; please wait.",

    // --- generic UI keys ---
    "procurement.errors.unknown": "An unknown error occurred.",
    "procurement.errors.network": "No network. Check the internet connection.",
    "procurement.errors.forbidden": "You have no access to this section.",
    "procurement.errors.notFound": "The page or the record was not found.",
    "procurement.errors.requestId": "Request ID",
    "procurement.errors.requiredPermission": "Required permission",
    "procurement.errors.title": "The action failed",
    "procurement.errors.reportHint":
      "If the error repeats, share the request ID with support.",
  },
};
