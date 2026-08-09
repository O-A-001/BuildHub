// Матни хатоҳои модули анбор — калид `code`-и backend аст.
//
// САРЧАШМА: `apps/common/api/errors.py`, блоки «Phase 6» (қисмати
// warehouse/receiving/issues — 18 код) + кодҳои умумии транспорт.

import type { WarehouseNamespace } from "./types";

export const errors: WarehouseNamespace = {
  tg: {
    // --- 18 коди домении Phase 6 (warehouse) ---
    "warehouse.errors.material_not_found": "Мавод ёфт нашуд.",
    "warehouse.errors.material_unit_invalid":
      "Ин воҳид ба мавод мувофиқ нест — воҳиди асосӣ ё табдили сабтшударо истифода баред.",
    "warehouse.errors.unit_conversion_invalid":
      "Табдили воҳидҳо номумкин аст ё давра месозад.",
    "warehouse.errors.warehouse_not_found": "Анбор ёфт нашуд.",
    "warehouse.errors.warehouse_location_invalid":
      "Ҷойгир нодуруст аст: анбори дигар, ғайрифаъол ё давра.",
    "warehouse.errors.stock_insufficient":
      "Захираи дастрас намерасад — миқдорро кам кунед ё аз анбори дигар гиред.",
    "warehouse.errors.stock_negative_not_allowed":
      "Захираи манфӣ бо сиёсати ҷорӣ манъ аст.",
    "warehouse.errors.stock_movement_already_posted":
      "Ҳаракат аллакай пост шудааст — таҳрир ё пости такрорӣ номумкин.",
    "warehouse.errors.stock_movement_reversal_invalid":
      "Баръакскунии ин ҳаракат номумкин: он пост нашудааст ё аллакай баръакс шудааст.",
    "warehouse.errors.stock_transfer_invalid":
      "Интиқол нодуруст аст: ҳамон анбор ё ҳолати номувофиқ.",
    "warehouse.errors.stock_count_already_posted": "Барӯйхатгирӣ аллакай пост шудааст.",
    "warehouse.errors.goods_receipt_over_receipt":
      "Қабул аз миқдори фармоиш ва таҳаммул зиёд аст.",
    "warehouse.errors.goods_receipt_already_posted": "Қабул аллакай пост шудааст.",
    "warehouse.errors.receiving_inspection_failed":
      "Санҷиши қабул ноком — мавод ба захираи дастрас намедарояд.",
    "warehouse.errors.material_issue_insufficient_stock":
      "Барои додани мавод захира намерасад.",
    "warehouse.errors.material_consumption_exceeds_issued":
      "Истеъмол аз миқдори додашуда (бе баргардонида) зиёд аст.",
    "warehouse.errors.material_return_invalid":
      "Баргардонӣ нодуруст: аз миқдори додашуда зиёд ё ҳолати номувофиқ.",
    "warehouse.errors.warehouse_wrong_tenant": "Ин сабт ба ширкати дигар тааллуқ дорад.",

    // --- кодҳои умумии транспорт ---
    "warehouse.errors.stale_version":
      "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "warehouse.errors.expected_version_required":
      "Версияи интизорӣ фиристода нашуд. Саҳифаро нав кунед.",
    "warehouse.errors.invalid_expected_version": "Версияи интизорӣ нодуруст аст.",
    "warehouse.errors.conflict":
      "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "warehouse.errors.validation_error": "Маълумоти воридшуда нодуруст аст.",
    "warehouse.errors.permission_denied": "Барои ин амал иҷозат надоред.",
    "warehouse.errors.not_found": "Сабт ёфт нашуд.",
    "warehouse.errors.internal_error": "Хатои дохилии сервер.",
    "warehouse.errors.rate_limited": "Хеле зиёд дархост; лутфан интизор шавед.",
    "warehouse.errors.rate_limit_exceeded": "Хеле зиёд дархост; лутфан интизор шавед.",

    // --- калидҳои умумии UI ---
    "warehouse.errors.unknown": "Хатои номаълум рух дод.",
    "warehouse.errors.network": "Пайвасти шабака нест. Интернетро тафтиш кунед.",
    "warehouse.errors.forbidden": "Ба ин бахш дастрасӣ надоред.",
    "warehouse.errors.notFound": "Саҳифа ё сабт ёфт нашуд.",
    "warehouse.errors.requestId": "Рамзи дархост",
    "warehouse.errors.requiredPermission": "Иҷозати лозимӣ",
    "warehouse.errors.title": "Амал иҷро нашуд",
    "warehouse.errors.reportHint":
      "Агар хато такрор шавад, рамзи дархостро ба дастгирӣ диҳед.",
  },

  ru: {
    // --- 18 доменных кодов Phase 6 (warehouse) ---
    "warehouse.errors.material_not_found": "Материал не найден.",
    "warehouse.errors.material_unit_invalid":
      "Единица не подходит материалу — используйте базовую или сохранённую конверсию.",
    "warehouse.errors.unit_conversion_invalid":
      "Конверсия единиц невозможна или создаёт цикл.",
    "warehouse.errors.warehouse_not_found": "Склад не найден.",
    "warehouse.errors.warehouse_location_invalid":
      "Локация некорректна: другой склад, неактивна или цикл.",
    "warehouse.errors.stock_insufficient":
      "Доступного запаса не хватает — уменьшите количество или возьмите с другого склада.",
    "warehouse.errors.stock_negative_not_allowed":
      "Отрицательный запас запрещён текущей политикой.",
    "warehouse.errors.stock_movement_already_posted":
      "Движение уже проведено — правка или повторное проведение невозможны.",
    "warehouse.errors.stock_movement_reversal_invalid":
      "Сторно этого движения невозможно: оно не проведено или уже сторнировано.",
    "warehouse.errors.stock_transfer_invalid":
      "Перемещение некорректно: тот же склад или неподходящий статус.",
    "warehouse.errors.stock_count_already_posted": "Инвентаризация уже проведена.",
    "warehouse.errors.goods_receipt_over_receipt":
      "Приёмка превышает количество заказа с учётом допуска.",
    "warehouse.errors.goods_receipt_already_posted": "Приёмка уже проведена.",
    "warehouse.errors.receiving_inspection_failed":
      "Входная проверка провалена — материал не попадёт в доступный запас.",
    "warehouse.errors.material_issue_insufficient_stock":
      "Для выдачи материала не хватает запаса.",
    "warehouse.errors.material_consumption_exceeds_issued":
      "Потребление превышает выданное количество (за вычетом возвратов).",
    "warehouse.errors.material_return_invalid":
      "Возврат некорректен: больше выданного или неподходящий статус.",
    "warehouse.errors.warehouse_wrong_tenant": "Эта запись принадлежит другой компании.",

    // --- общие транспортные коды ---
    "warehouse.errors.stale_version":
      "Запись изменена другим пользователем. Обновите страницу.",
    "warehouse.errors.expected_version_required":
      "Ожидаемая версия не отправлена. Обновите страницу.",
    "warehouse.errors.invalid_expected_version": "Ожидаемая версия некорректна.",
    "warehouse.errors.conflict":
      "Запись изменена другим пользователем. Обновите страницу.",
    "warehouse.errors.validation_error": "Введённые данные некорректны.",
    "warehouse.errors.permission_denied": "Нет прав на это действие.",
    "warehouse.errors.not_found": "Запись не найдена.",
    "warehouse.errors.internal_error": "Внутренняя ошибка сервера.",
    "warehouse.errors.rate_limited": "Слишком много запросов; подождите.",
    "warehouse.errors.rate_limit_exceeded": "Слишком много запросов; подождите.",

    // --- общие ключи UI ---
    "warehouse.errors.unknown": "Произошла неизвестная ошибка.",
    "warehouse.errors.network": "Нет сети. Проверьте подключение к интернету.",
    "warehouse.errors.forbidden": "Нет доступа к этому разделу.",
    "warehouse.errors.notFound": "Страница или запись не найдена.",
    "warehouse.errors.requestId": "Код запроса",
    "warehouse.errors.requiredPermission": "Требуемое разрешение",
    "warehouse.errors.title": "Действие не выполнено",
    "warehouse.errors.reportHint":
      "Если ошибка повторяется, передайте код запроса в поддержку.",
  },

  en: {
    // --- 18 Phase-6 domain codes (warehouse) ---
    "warehouse.errors.material_not_found": "The material was not found.",
    "warehouse.errors.material_unit_invalid":
      "This unit does not fit the material — use the base unit or a saved conversion.",
    "warehouse.errors.unit_conversion_invalid":
      "The unit conversion is impossible or creates a cycle.",
    "warehouse.errors.warehouse_not_found": "The warehouse was not found.",
    "warehouse.errors.warehouse_location_invalid":
      "The location is invalid: another warehouse, inactive or a cycle.",
    "warehouse.errors.stock_insufficient":
      "Not enough available stock — reduce the quantity or take from another warehouse.",
    "warehouse.errors.stock_negative_not_allowed":
      "Negative stock is forbidden by the current policy.",
    "warehouse.errors.stock_movement_already_posted":
      "The movement is already posted — editing or re-posting is impossible.",
    "warehouse.errors.stock_movement_reversal_invalid":
      "This movement cannot be reversed: it is not posted or already reversed.",
    "warehouse.errors.stock_transfer_invalid":
      "The transfer is invalid: same warehouse or wrong status.",
    "warehouse.errors.stock_count_already_posted": "The stock count is already posted.",
    "warehouse.errors.goods_receipt_over_receipt":
      "The receipt exceeds the ordered quantity plus the tolerance.",
    "warehouse.errors.goods_receipt_already_posted": "The receipt is already posted.",
    "warehouse.errors.receiving_inspection_failed":
      "The receiving inspection failed — the material will not enter available stock.",
    "warehouse.errors.material_issue_insufficient_stock":
      "Not enough stock to issue the material.",
    "warehouse.errors.material_consumption_exceeds_issued":
      "The consumption exceeds the issued quantity (minus returns).",
    "warehouse.errors.material_return_invalid":
      "The return is invalid: more than issued or wrong status.",
    "warehouse.errors.warehouse_wrong_tenant": "This record belongs to another company.",

    // --- shared transport codes ---
    "warehouse.errors.stale_version":
      "The record was changed by another user. Reload the page.",
    "warehouse.errors.expected_version_required":
      "The expected version was not sent. Reload the page.",
    "warehouse.errors.invalid_expected_version": "The expected version is invalid.",
    "warehouse.errors.conflict":
      "The record was changed by another user. Reload the page.",
    "warehouse.errors.validation_error": "The submitted data is invalid.",
    "warehouse.errors.permission_denied": "You have no permission for this action.",
    "warehouse.errors.not_found": "The record was not found.",
    "warehouse.errors.internal_error": "Internal server error.",
    "warehouse.errors.rate_limited": "Too many requests; please wait.",
    "warehouse.errors.rate_limit_exceeded": "Too many requests; please wait.",

    // --- generic UI keys ---
    "warehouse.errors.unknown": "An unknown error occurred.",
    "warehouse.errors.network": "No network. Check the internet connection.",
    "warehouse.errors.forbidden": "You have no access to this section.",
    "warehouse.errors.notFound": "The page or the record was not found.",
    "warehouse.errors.requestId": "Request ID",
    "warehouse.errors.requiredPermission": "Required permission",
    "warehouse.errors.title": "The action failed",
    "warehouse.errors.reportHint":
      "If the error repeats, share the request ID with support.",
  },
};
