// Матни хатоҳои модули сохтмон (Phase 5).
//
// *** КАЛИД — `code`-и BACKEND, НА `message` ***
// Ҷустуҷӯ бо `construction.errors.<code>` меравад. `message`-и backend англисӣ
// аст ва ҳар вақт метавонад тағйир ёбад; агар UI ба он такя мекард, ҳар
// таҳрири матни Python тарҷумаро вайрон мекард.
//
// Сарчашмаи рӯйхат: `backend/apps/common/api/errors.py`, бахши
// «Phase 5: идоракунии сохтмон» — 24 код. Ба ғайр аз онҳо кодҳои умумии
// транспорт (409/403/404 ...) низ ин ҷо ҳастанд, зеро экранҳои сохтмон
// ҳамарӯза бо `stale_version` ва `permission_denied` кор мекунанд ва набояд
// барои онҳо ба луғати решагӣ ғелонда шаванд.
//
// Матн МАСЛИҲАТ медиҳад, на танҳо мушкилро номбар мекунад: «давра пайдо шуд»
// ба корбар ҳеҷ чиз намегӯяд, «гиреҳро ба насли худаш кӯчонидан мумкин нест»
// мегӯяд, ки чӣ кор кунад.

import type { ConstructionNamespace } from "./types";

export const errors: ConstructionNamespace = {
  tg: {
    // --- 24 коди Phase 5 ---
    "construction.errors.construction_project_not_found":
      "Лоиҳа ёфт нашуд ё модули сохтмон барои он фаъол нест.",
    "construction.errors.wbs_node_not_found": "Гиреҳи WBS ёфт нашуд.",
    "construction.errors.wbs_cycle_detected":
      "Гиреҳро ба насли худаш кӯчонидан мумкин нест — волиди дигарро интихоб кунед.",
    "construction.errors.wbs_move_invalid":
      "Ин ҷойивазкунӣ қоидаи навъ ё умқи дарахтро вайрон мекунад.",
    "construction.errors.schedule_date_invalid":
      "Санаҳо нодурустанд: санаи анҷом набояд аз санаи оғоз пеш бошад.",
    "construction.errors.dependency_cycle_detected":
      "Ин вобастагӣ давра месозад — вазифаҳо якдигарро интизор мешаванд.",
    "construction.errors.dependency_cross_project":
      "Вобастагӣ байни ду лоиҳаи гуногун иҷозат дода намешавад.",
    "construction.errors.milestone_transition_invalid":
      "Ин тағйири ҳолати марра иҷозат дода намешавад.",
    "construction.errors.task_transition_invalid":
      "Ин тағйири ҳолати вазифа иҷозат дода намешавад.",
    "construction.errors.task_blocked_by_dependency":
      "Вазифа то анҷоми вазифаҳои пешин оғоз шуда наметавонад.",
    "construction.errors.task_checklist_incomplete":
      "Бандҳои ҳатмии рӯйхати санҷиш пур нашудаанд.",
    "construction.errors.task_stale_version":
      "Вазифа аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "construction.errors.daily_report_already_exists":
      "Барои ин лоиҳа, сана ва баст ҳисобот аллакай вуҷуд дорад.",
    "construction.errors.daily_report_transition_invalid":
      "Ин тағйири ҳолати ҳисоботи рӯзона иҷозат дода намешавад.",
    "construction.errors.progress_measurement_invalid":
      "Ченкунӣ нодуруст аст: миқдор манфӣ ё воҳиди ченак номувофиқ.",
    "construction.errors.progress_exceeds_plan":
      "Ҷамъи ченкунӣ аз миқдори нақшавӣ мегузарад.",
    "construction.errors.inspection_result_incomplete":
      "Ҳар банди санҷиш бояд натиҷа дошта бошад.",
    "construction.errors.inspection_critical_failure":
      "Банди критикӣ нагузашт — санҷишро «гузашт» қайд кардан мумкин нест.",
    "construction.errors.defect_transition_invalid":
      "Ин тағйири ҳолати нуқс иҷозат дода намешавад.",
    "construction.errors.defect_verification_required":
      "Нуқс бе тасдиқи ҷудогона баста намешавад.",
    "construction.errors.document_revision_conflict":
      "Ревизия бо ревизияи мавҷуда бархӯрд мекунад. Рӯйхатро нав кунед.",
    "construction.errors.document_not_approved":
      "Ин амал ҳуҷҷати тасдиқшударо талаб мекунад.",
    "construction.errors.construction_wrong_tenant":
      "Ин сабт ба ширкати дигар тааллуқ дорад.",
    "construction.errors.construction_location_invalid":
      "Ҷойгиршавӣ ба ин лоиҳа тааллуқ надорад ё сохтори он нодуруст аст.",

    // --- кодҳои умумии транспорт ---
    "construction.errors.stale_version":
      "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "construction.errors.expected_version_required":
      "Версияи интизорӣ фиристода нашуд. Саҳифаро нав кунед.",
    "construction.errors.invalid_expected_version": "Версияи интизорӣ нодуруст аст.",
    "construction.errors.conflict":
      "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "construction.errors.validation_error": "Маълумоти воридшуда нодуруст аст.",
    "construction.errors.permission_denied": "Барои ин амал иҷозат надоред.",
    "construction.errors.not_found": "Сабт ёфт нашуд.",
    "construction.errors.internal_error": "Хатои дохилии сервер.",
    // Ду рамз барои ЯК ҳолат: backend вобаста ба ҷой ё `rate_limited` ё
    // `rate_limit_exceeded` мефиристад, ва `shared/errors.ts` маҳз вариантро бо
    // `_exceeded` мехонад. Ҳарду бояд матн дошта бошанд.
    "construction.errors.rate_limited": "Хеле зиёд дархост; лутфан интизор шавед.",
    "construction.errors.rate_limit_exceeded": "Хеле зиёд дархост; лутфан интизор шавед.",

    // --- калидҳои умумии UI ---
    "construction.errors.unknown": "Хатои номаълум рух дод.",
    "construction.errors.network": "Пайвасти шабака нест. Интернетро тафтиш кунед.",
    "construction.errors.forbidden": "Ба ин бахш дастрасӣ надоред.",
    "construction.errors.notFound": "Саҳифа ё сабт ёфт нашуд.",
    "construction.errors.requestId": "Рамзи дархост",
    "construction.errors.title": "Амал иҷро нашуд",
    "construction.errors.retryHint": "Пайвастро тафтиш карда, аз нав кӯшиш кунед.",
    "construction.errors.reportHint":
      "Агар хато такрор шавад, рамзи дархостро ба дастгирӣ диҳед.",
    "construction.errors.requiredPermission": "Иҷозати лозима",
    "construction.errors.contactAdmin":
      "Агар хато такрор шавад, рамзи дархостро ба маъмур диҳед.",
  },

  ru: {
    // --- 24 кода Phase 5 ---
    "construction.errors.construction_project_not_found":
      "Проект не найден или модуль строительства для него не включён.",
    "construction.errors.wbs_node_not_found": "Узел WBS не найден.",
    "construction.errors.wbs_cycle_detected":
      "Узел нельзя перенести внутрь собственного потомка — выберите другого родителя.",
    "construction.errors.wbs_move_invalid":
      "Такой перенос нарушает правило типа или глубины дерева.",
    "construction.errors.schedule_date_invalid":
      "Некорректные даты: окончание не может быть раньше начала.",
    "construction.errors.dependency_cycle_detected":
      "Эта зависимость создаёт цикл — задачи будут ждать друг друга.",
    "construction.errors.dependency_cross_project":
      "Зависимость между разными проектами запрещена.",
    "construction.errors.milestone_transition_invalid":
      "Такой переход статуса вехи запрещён.",
    "construction.errors.task_transition_invalid": "Такой переход статуса задачи запрещён.",
    "construction.errors.task_blocked_by_dependency":
      "Задачу нельзя начать, пока не завершены предшествующие задачи.",
    "construction.errors.task_checklist_incomplete":
      "Не заполнены обязательные пункты чек-листа.",
    "construction.errors.task_stale_version":
      "Задача изменена другим пользователем. Обновите страницу.",
    "construction.errors.daily_report_already_exists":
      "Отчёт за эту дату и смену по этому проекту уже существует.",
    "construction.errors.daily_report_transition_invalid":
      "Такой переход статуса ежедневного отчёта запрещён.",
    "construction.errors.progress_measurement_invalid":
      "Некорректный обмер: отрицательное количество или несовпадающая единица измерения.",
    "construction.errors.progress_exceeds_plan":
      "Суммарный обмер превышает плановое количество.",
    "construction.errors.inspection_result_incomplete":
      "У каждого пункта проверки должен быть результат.",
    "construction.errors.inspection_critical_failure":
      "Критический пункт не пройден — проверку нельзя отметить пройденной.",
    "construction.errors.defect_transition_invalid": "Такой переход статуса дефекта запрещён.",
    "construction.errors.defect_verification_required":
      "Дефект нельзя закрыть без отдельной проверки.",
    "construction.errors.document_revision_conflict":
      "Ревизия конфликтует с уже существующей. Обновите список.",
    "construction.errors.document_not_approved":
      "Действие требует утверждённого документа.",
    "construction.errors.construction_wrong_tenant": "Запись принадлежит другой компании.",
    "construction.errors.construction_location_invalid":
      "Локация не принадлежит этому проекту или её структура некорректна.",

    // --- общие коды транспорта ---
    "construction.errors.stale_version":
      "Запись изменена другим пользователем. Обновите страницу.",
    "construction.errors.expected_version_required":
      "Не передана ожидаемая версия. Обновите страницу.",
    "construction.errors.invalid_expected_version": "Некорректная ожидаемая версия.",
    "construction.errors.conflict":
      "Запись изменена другим пользователем. Обновите страницу.",
    "construction.errors.validation_error": "Введённые данные некорректны.",
    "construction.errors.permission_denied": "У вас нет прав на это действие.",
    "construction.errors.not_found": "Запись не найдена.",
    "construction.errors.internal_error": "Внутренняя ошибка сервера.",
    "construction.errors.rate_limited": "Слишком много запросов; подождите.",
    "construction.errors.rate_limit_exceeded": "Слишком много запросов; подождите.",

    // --- общие ключи UI ---
    "construction.errors.unknown": "Произошла неизвестная ошибка.",
    "construction.errors.network": "Нет соединения с сетью. Проверьте интернет.",
    "construction.errors.forbidden": "У вас нет доступа к этому разделу.",
    "construction.errors.notFound": "Страница или запись не найдена.",
    "construction.errors.requestId": "Код запроса",
    "construction.errors.title": "Действие не выполнено",
    "construction.errors.retryHint": "Проверьте соединение и повторите попытку.",
    "construction.errors.reportHint":
      "Если ошибка повторяется, передайте код запроса в поддержку.",
    "construction.errors.requiredPermission": "Требуемое право",
    "construction.errors.contactAdmin":
      "Если ошибка повторяется, передайте код запроса администратору.",
  },

  en: {
    // --- the 24 Phase 5 codes ---
    "construction.errors.construction_project_not_found":
      "The project was not found, or the construction module is not enabled for it.",
    "construction.errors.wbs_node_not_found": "The WBS node was not found.",
    "construction.errors.wbs_cycle_detected":
      "A node cannot be moved inside its own descendant — pick another parent.",
    "construction.errors.wbs_move_invalid":
      "This move breaks the node type or tree depth rule.",
    "construction.errors.schedule_date_invalid":
      "Invalid dates: the finish date cannot be earlier than the start date.",
    "construction.errors.dependency_cycle_detected":
      "This dependency creates a cycle — the tasks would wait for each other.",
    "construction.errors.dependency_cross_project":
      "Dependencies between two different projects are not allowed.",
    "construction.errors.milestone_transition_invalid":
      "This milestone status transition is not allowed.",
    "construction.errors.task_transition_invalid":
      "This task status transition is not allowed.",
    "construction.errors.task_blocked_by_dependency":
      "The task cannot start until its predecessors are complete.",
    "construction.errors.task_checklist_incomplete":
      "Required checklist items are not completed.",
    "construction.errors.task_stale_version":
      "The task was changed by another user. Refresh the page.",
    "construction.errors.daily_report_already_exists":
      "A report for this project, date and shift already exists.",
    "construction.errors.daily_report_transition_invalid":
      "This daily report status transition is not allowed.",
    "construction.errors.progress_measurement_invalid":
      "Invalid measurement: negative quantity or mismatched unit of measure.",
    "construction.errors.progress_exceeds_plan":
      "The total measured quantity exceeds the planned quantity.",
    "construction.errors.inspection_result_incomplete":
      "Every inspection item must have a result.",
    "construction.errors.inspection_critical_failure":
      "A critical item failed — the inspection cannot be marked as passed.",
    "construction.errors.defect_transition_invalid":
      "This defect status transition is not allowed.",
    "construction.errors.defect_verification_required":
      "The defect cannot be closed without a separate verification.",
    "construction.errors.document_revision_conflict":
      "The revision conflicts with an existing one. Refresh the list.",
    "construction.errors.document_not_approved":
      "This action requires an approved document.",
    "construction.errors.construction_wrong_tenant":
      "This record belongs to another company.",
    "construction.errors.construction_location_invalid":
      "The location does not belong to this project, or its structure is invalid.",

    // --- shared transport codes ---
    "construction.errors.stale_version":
      "The record was changed by another user. Refresh the page.",
    "construction.errors.expected_version_required":
      "The expected version was not sent. Refresh the page.",
    "construction.errors.invalid_expected_version": "The expected version is invalid.",
    "construction.errors.conflict":
      "The record was changed by another user. Refresh the page.",
    "construction.errors.validation_error": "The submitted data is invalid.",
    "construction.errors.permission_denied": "You do not have permission for this action.",
    "construction.errors.not_found": "The record was not found.",
    "construction.errors.internal_error": "Internal server error.",
    "construction.errors.rate_limited": "Too many requests; please wait.",
    "construction.errors.rate_limit_exceeded": "Too many requests; please wait.",

    // --- generic UI keys ---
    "construction.errors.unknown": "An unknown error occurred.",
    "construction.errors.network": "No network connection. Check your internet.",
    "construction.errors.forbidden": "You do not have access to this section.",
    "construction.errors.notFound": "The page or record was not found.",
    "construction.errors.requestId": "Request ID",
    "construction.errors.title": "The action failed",
    "construction.errors.retryHint": "Check your connection and try again.",
    "construction.errors.reportHint":
      "If the error repeats, give the request ID to support.",
    "construction.errors.requiredPermission": "Required permission",
    "construction.errors.contactAdmin":
      "If the error repeats, give the request ID to your administrator.",
  },
};
