// Матни хатоҳои маркази риояи қонун.
//
// Префикси СОҲИБӢ: `compliance.errors.`.
//
// Ҳафт коди аввал АЗ ХУДИ backend меоянд
// (`grep 'code="' backend/apps/compliance/*.py`) ва дар
// `COMPLIANCE_ERROR_CODES`-и `@buildhub/types` собити санҷидашуда доранд.
// Боқимонда кодҳои умумии транспортанд, ки ҳар саҳифаи лоиҳа мебинад.
//
// Коди НОШИНОС ба `compliance.errors.unknown` меафтад, на ба худи код (§127):
// корбар набояд `compliance_export_too_large`-и хомро дар экран бинад.

import type { ComplianceNamespace } from "./types";

export const errors: ComplianceNamespace = {
  tg: {
    // --- кодҳои домен ---
    "compliance.errors.compliance_export_too_large":
      "Ҳаҷми маълумот аз ҳадди иҷозат зиёд аст. Доираи хурдтарро интихоб кунед.",
    "compliance.errors.compliance_export_expired":
      "Мӯҳлати ин содирот гузаштааст ва файл тоза шудааст. Содироти навро созед.",
    "compliance.errors.compliance_export_not_ready":
      "Содирот ҳанӯз тайёр нест. Пас аз тамом шудани кор аз нав кӯшиш кунед.",
    "compliance.errors.compliance_export_failed":
      "Содирот ноком шуд ва файл сохта нашуд. Содироти навро созед.",
    "compliance.errors.compliance_last_member":
      "Шумо ягона аъзои фаъоли ин ширкат ҳастед — ба ҷои ин ҳисоби ширкатро нест кунед.",
    "compliance.errors.compliance_deletion_exists":
      "Дархости кушодаи несткунӣ аллакай вуҷуд дорад. Аввал онро бекор кунед.",
    "compliance.errors.compliance_deletion_not_cancellable":
      "Иҷро аллакай оғоз шудааст — ин дархостро бекор кардан мумкин нест.",
    "compliance.errors.compliance_deletion_unavailable":
      "Несткунии худкори ҳисоб дар ин насб фаъол нест. Ба маъмури система муроҷиат кунед.",

    // --- кодҳои умумии транспорт ---
    "compliance.errors.permission_denied": "Барои ин амал иҷозат надоред.",
    "compliance.errors.not_found": "Сабт ёфт нашуд.",
    "compliance.errors.validation_error": "Маълумоти воридшуда нодуруст аст.",
    "compliance.errors.rate_limited":
      "Дархостҳо аз ҳад зиёданд. Каме сабр кунед ва аз нав кӯшиш кунед.",
    "compliance.errors.stale_version":
      "Сабт дар ҷои дигар тағйир ёфт. Саҳифаро навсозӣ кунед.",
    "compliance.errors.expected_version_required":
      "Дархост нопурра аст. Саҳифаро навсозӣ кунед.",
    "compliance.errors.idempotency_key_missing":
      "Калиди такрорнашавӣ нарасид. Аз нав кӯшиш кунед.",
    "compliance.errors.unknown": "Хатои ношинос рух дод.",
  },
  ru: {
    "compliance.errors.compliance_export_too_large":
      "Объём данных превышает допустимый предел. Выберите более узкую область.",
    "compliance.errors.compliance_export_expired":
      "Срок этого экспорта истёк, файл удалён. Создайте новый экспорт.",
    "compliance.errors.compliance_export_not_ready":
      "Экспорт ещё не готов. Повторите попытку после завершения.",
    "compliance.errors.compliance_export_failed":
      "Экспорт завершился ошибкой, файл не создан. Создайте новый экспорт.",
    "compliance.errors.compliance_last_member":
      "Вы единственный активный участник этой компании — вместо этого удалите учётную запись компании.",
    "compliance.errors.compliance_deletion_exists":
      "Открытый запрос на удаление уже существует. Сначала отмените его.",
    "compliance.errors.compliance_deletion_not_cancellable":
      "Выполнение уже началось — этот запрос нельзя отменить.",
    "compliance.errors.compliance_deletion_unavailable":
      "Автоматическое удаление учётной записи в этой установке не включено. Обратитесь к администратору системы.",

    "compliance.errors.permission_denied": "У вас нет разрешения на это действие.",
    "compliance.errors.not_found": "Запись не найдена.",
    "compliance.errors.validation_error": "Введённые данные некорректны.",
    "compliance.errors.rate_limited":
      "Слишком много запросов. Подождите немного и повторите.",
    "compliance.errors.stale_version":
      "Запись изменилась в другом месте. Обновите страницу.",
    "compliance.errors.expected_version_required":
      "Запрос неполный. Обновите страницу.",
    "compliance.errors.idempotency_key_missing":
      "Отсутствует ключ идемпотентности. Повторите попытку.",
    "compliance.errors.unknown": "Произошла неизвестная ошибка.",
  },
  en: {
    "compliance.errors.compliance_export_too_large":
      "The data volume exceeds the allowed limit. Choose a narrower scope.",
    "compliance.errors.compliance_export_expired":
      "This export has expired and the file was removed. Create a new export.",
    "compliance.errors.compliance_export_not_ready":
      "The export is not ready yet. Try again once it finishes.",
    "compliance.errors.compliance_export_failed":
      "The export failed and no file was produced. Create a new export.",
    "compliance.errors.compliance_last_member":
      "You are the only active member of this company — delete the company account instead.",
    "compliance.errors.compliance_deletion_exists":
      "An open deletion request already exists. Cancel it first.",
    "compliance.errors.compliance_deletion_not_cancellable":
      "Execution has already started — this request cannot be cancelled.",
    "compliance.errors.compliance_deletion_unavailable":
      "Automatic account deletion is not enabled in this installation. Contact your system administrator.",

    "compliance.errors.permission_denied": "You do not have permission for this action.",
    "compliance.errors.not_found": "The record was not found.",
    "compliance.errors.validation_error": "The submitted data is invalid.",
    "compliance.errors.rate_limited": "Too many requests. Wait a moment and try again.",
    "compliance.errors.stale_version":
      "The record changed elsewhere. Refresh the page.",
    "compliance.errors.expected_version_required":
      "The request is incomplete. Refresh the page.",
    "compliance.errors.idempotency_key_missing":
      "The idempotency key was missing. Try again.",
    "compliance.errors.unknown": "An unknown error occurred.",
  },
};
