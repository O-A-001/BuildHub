// Матни хатоҳои модули таҷҳизот — калид `code`-и backend аст.
//
// САРЧАШМА: `apps/common/api/errors.py`, блоки «Phase 6» (қисмати
// equipment — 3 код) + кодҳои умумии транспорт.

import type { EquipmentNamespace } from "./types";

export const errors: EquipmentNamespace = {
  tg: {
    // --- 3 коди домении Phase 6 (equipment) ---
    "equipment.errors.equipment_not_available":
      "Таҷҳизот дастрас нест: дар таъмир, банд ё аз кор баромадааст.",
    "equipment.errors.equipment_already_assigned":
      "Таҷҳизот аллакай ба лоиҳаи дигар таъин шудааст — аввал баргардонед.",
    "equipment.errors.equipment_maintenance_due":
      "Мӯҳлати хизматрасонӣ расидааст — то анҷоми он таъин манъ аст.",

    // --- кодҳои умумии транспорт ---
    "equipment.errors.stale_version":
      "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "equipment.errors.expected_version_required":
      "Версияи интизорӣ фиристода нашуд. Саҳифаро нав кунед.",
    "equipment.errors.invalid_expected_version": "Версияи интизорӣ нодуруст аст.",
    "equipment.errors.conflict":
      "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "equipment.errors.validation_error": "Маълумоти воридшуда нодуруст аст.",
    "equipment.errors.permission_denied": "Барои ин амал иҷозат надоред.",
    "equipment.errors.not_found": "Сабт ёфт нашуд.",
    "equipment.errors.internal_error": "Хатои дохилии сервер.",
    "equipment.errors.rate_limited": "Хеле зиёд дархост; лутфан интизор шавед.",
    "equipment.errors.rate_limit_exceeded": "Хеле зиёд дархост; лутфан интизор шавед.",

    // --- калидҳои умумии UI ---
    "equipment.errors.unknown": "Хатои номаълум рух дод.",
    "equipment.errors.network": "Пайвасти шабака нест. Интернетро тафтиш кунед.",
    "equipment.errors.forbidden": "Ба ин бахш дастрасӣ надоред.",
    "equipment.errors.notFound": "Саҳифа ё сабт ёфт нашуд.",
    "equipment.errors.requestId": "Рамзи дархост",
    "equipment.errors.requiredPermission": "Иҷозати лозимӣ",
    "equipment.errors.title": "Амал иҷро нашуд",
    "equipment.errors.reportHint":
      "Агар хато такрор шавад, рамзи дархостро ба дастгирӣ диҳед.",
  },

  ru: {
    // --- 3 доменных кода Phase 6 (equipment) ---
    "equipment.errors.equipment_not_available":
      "Техника недоступна: в ремонте, занята или неисправна.",
    "equipment.errors.equipment_already_assigned":
      "Техника уже назначена другому проекту — сначала верните её.",
    "equipment.errors.equipment_maintenance_due":
      "Наступил срок обслуживания — назначение запрещено до его завершения.",

    // --- общие транспортные коды ---
    "equipment.errors.stale_version":
      "Запись изменена другим пользователем. Обновите страницу.",
    "equipment.errors.expected_version_required":
      "Ожидаемая версия не отправлена. Обновите страницу.",
    "equipment.errors.invalid_expected_version": "Ожидаемая версия некорректна.",
    "equipment.errors.conflict":
      "Запись изменена другим пользователем. Обновите страницу.",
    "equipment.errors.validation_error": "Введённые данные некорректны.",
    "equipment.errors.permission_denied": "Нет прав на это действие.",
    "equipment.errors.not_found": "Запись не найдена.",
    "equipment.errors.internal_error": "Внутренняя ошибка сервера.",
    "equipment.errors.rate_limited": "Слишком много запросов; подождите.",
    "equipment.errors.rate_limit_exceeded": "Слишком много запросов; подождите.",

    // --- общие ключи UI ---
    "equipment.errors.unknown": "Произошла неизвестная ошибка.",
    "equipment.errors.network": "Нет сети. Проверьте подключение к интернету.",
    "equipment.errors.forbidden": "Нет доступа к этому разделу.",
    "equipment.errors.notFound": "Страница или запись не найдена.",
    "equipment.errors.requestId": "Код запроса",
    "equipment.errors.requiredPermission": "Требуемое право",
    "equipment.errors.title": "Действие не выполнено",
    "equipment.errors.reportHint":
      "Если ошибка повторяется, передайте код запроса в поддержку.",
  },

  en: {
    // --- 3 Phase-6 domain codes (equipment) ---
    "equipment.errors.equipment_not_available":
      "The equipment is not available: under maintenance, busy or out of service.",
    "equipment.errors.equipment_already_assigned":
      "The equipment is already assigned to another project — return it first.",
    "equipment.errors.equipment_maintenance_due":
      "Maintenance is due — assignment is blocked until it is completed.",

    // --- shared transport codes ---
    "equipment.errors.stale_version":
      "The record was changed by another user. Reload the page.",
    "equipment.errors.expected_version_required":
      "The expected version was not sent. Reload the page.",
    "equipment.errors.invalid_expected_version": "The expected version is invalid.",
    "equipment.errors.conflict":
      "The record was changed by another user. Reload the page.",
    "equipment.errors.validation_error": "The submitted data is invalid.",
    "equipment.errors.permission_denied": "You have no permission for this action.",
    "equipment.errors.not_found": "The record was not found.",
    "equipment.errors.internal_error": "Internal server error.",
    "equipment.errors.rate_limited": "Too many requests; please wait.",
    "equipment.errors.rate_limit_exceeded": "Too many requests; please wait.",

    // --- generic UI keys ---
    "equipment.errors.unknown": "An unknown error occurred.",
    "equipment.errors.network": "No network. Check the internet connection.",
    "equipment.errors.forbidden": "You have no access to this section.",
    "equipment.errors.notFound": "The page or the record was not found.",
    "equipment.errors.requestId": "Request ID",
    "equipment.errors.requiredPermission": "Required permission",
    "equipment.errors.title": "The action failed",
    "equipment.errors.reportHint":
      "If the error repeats, share the request ID with support.",
  },
};
