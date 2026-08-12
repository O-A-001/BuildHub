// Матни хатоҳои Маркази идораи роҳбарӣ (Phase 10).
//
// *** САРЧАШМАИ РӮЙХАТ ***
// 17 коди ДОМЕНӢ АЙНАН аз блоки «Phase 10: executive control center»-и
// `backend/apps/common/api/errors.py` гирифта шудаанд (анкери ҳамон блок дар
// худи Python сабт шудааст). Рӯйхат дар `__tests__/parity.test.ts` ДАСТӢ
// такрор мешавад; вақте ки `EXECUTIVE_DOMAIN_ERROR_CODES` дар
// `@buildhub/types` пайдо шавад, тести қарордоди `api-client` онро бо худи
// Python дуҷониба муқоиса мекунад (ҳамон нақшаи Phase 8/9).
//
// *** ЧАРО НОМҲО ЯКХЕЛА НЕСТАНД (`kpi_not_found` ва `executive_wrong_tenant`) ***
// Backend префикси `executive_`-ро танҳо он ҷое мегузорад, ки код бе он бо
// домени дигар бархӯрд мекард. `risk_*`, `alert_*` ва `kpi_*` дар лоиҳа
// ягонаанд. Мо ҳамон номҳоро айнан такрор мекунем — «зеботар кардан»-и онҳо
// маънои калиди дучандро дошт.
//
// Кодҳои МУШТАРАКи транспорт низ ин ҷо матн доранд: экрани роҳбар ҳар рӯз
// `permission_denied`, `stale_version` ва `rate_limited`-ро мебинад, ва
// афтидан ба луғати домени дигар сарҳадро вайрон мекард.

import type { ExecutiveNamespace } from "./types";

export const errors: ExecutiveNamespace = {
  tg: {
    // --- 17 коди домении Phase 10 ---
    "executive.errors.executive_access_denied": "Ба Маркази идораи роҳбарӣ дастрасӣ надоред.",
    "executive.errors.executive_project_not_found": "Лоиҳа дар доираи дастрасии шумо ёфт нашуд.",
    "executive.errors.executive_portfolio_not_found": "Портфели лоиҳаҳо ёфт нашуд.",
    "executive.errors.kpi_not_found": "Чунин нишондиҳанда дар феҳрист нест.",
    "executive.errors.kpi_target_invalid":
      "Ҳадафи нишондиҳанда нодуруст аст: ҳудуд, давра ё худи нишондиҳандаро санҷед.",
    "executive.errors.portfolio_membership_invalid":
      "Таркиби портфел нодуруст аст: лоиҳаи бегона ё такрорӣ.",
    "executive.errors.risk_not_found": "Хавф ёфт нашуд.",
    "executive.errors.risk_transition_invalid": "Ин тағйири ҳолати хавф иҷозат дода намешавад.",
    "executive.errors.risk_assessment_invalid":
      "Баҳогузории хавф нодуруст аст: эҳтимол ё таъсир берун аз ҳудуд.",
    "executive.errors.alert_not_found": "Огоҳинома ёфт нашуд.",
    "executive.errors.alert_transition_invalid":
      "Ин тағйири ҳолати огоҳинома иҷозат дода намешавад.",
    "executive.errors.alert_already_resolved": "Огоҳинома аллакай ҳал шудааст.",
    "executive.errors.executive_date_range_invalid":
      "Давраи дархостшуда нодуруст аст: санаи оғоз ва анҷомро санҷед.",
    "executive.errors.executive_wrong_tenant": "Сабт ба ширкати дигар тааллуқ дорад.",
    "executive.errors.executive_stale_version":
      "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "executive.errors.executive_snapshot_not_found":
      "Лаҳзанигори ҳисобот барои ин давра ёфт нашуд.",
    "executive.errors.executive_saved_view_not_found": "Намуди нигоҳдошташуда ёфт нашуд.",

    // --- кодҳои муштараки транспорт ---
    "executive.errors.stale_version":
      "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "executive.errors.expected_version_required": "Версияи интизорӣ фиристода нашуд.",
    "executive.errors.invalid_expected_version": "Версияи интизорӣ нодуруст аст.",
    "executive.errors.cross_tenant_reference": "Истинод ба ширкати дигар иҷозат нест.",
    "executive.errors.invalid_state_transition": "Ин тағйири ҳолат иҷозат дода намешавад.",
    "executive.errors.business_rule_violation": "Қоидаи бизнес вайрон шуд.",
    "executive.errors.conflict": "Ихтилофи маълумот. Саҳифаро нав кунед.",
    "executive.errors.validation_error": "Маълумот нодуруст аст.",
    "executive.errors.permission_denied": "Иҷозат дода нашуд.",
    "executive.errors.not_found": "Ёфт нашуд.",
    "executive.errors.internal_error": "Хатои дохилӣ.",
    "executive.errors.rate_limited": "Хеле зиёд дархост; лутфан интизор шавед.",
    "executive.errors.rate_limit_exceeded": "Ҳадди дархостҳо гузашт; баъдтар такрор кунед.",
    "executive.errors.immutable_record": "Сабт тағйирнопазир аст.",
    "executive.errors.unknown": "Хатои номаълум рух дод.",
  },

  ru: {
    "executive.errors.executive_access_denied": "У вас нет доступа к центру управления.",
    "executive.errors.executive_project_not_found": "Проект не найден в доступной вам области.",
    "executive.errors.executive_portfolio_not_found": "Портфель проектов не найден.",
    "executive.errors.kpi_not_found": "Такого показателя нет в реестре.",
    "executive.errors.kpi_target_invalid":
      "Цель показателя некорректна: проверьте границы, период или сам показатель.",
    "executive.errors.portfolio_membership_invalid":
      "Состав портфеля некорректен: чужой или повторяющийся проект.",
    "executive.errors.risk_not_found": "Риск не найден.",
    "executive.errors.risk_transition_invalid": "Такой переход статуса риска запрещён.",
    "executive.errors.risk_assessment_invalid":
      "Оценка риска некорректна: вероятность или влияние вне допустимых значений.",
    "executive.errors.alert_not_found": "Оповещение не найдено.",
    "executive.errors.alert_transition_invalid": "Такой переход статуса оповещения запрещён.",
    "executive.errors.alert_already_resolved": "Оповещение уже решено.",
    "executive.errors.executive_date_range_invalid":
      "Запрошенный период некорректен: проверьте даты начала и окончания.",
    "executive.errors.executive_wrong_tenant": "Запись принадлежит другой компании.",
    "executive.errors.executive_stale_version":
      "Запись изменена другим пользователем. Обновите страницу.",
    "executive.errors.executive_snapshot_not_found": "Снимок отчёта за этот период не найден.",
    "executive.errors.executive_saved_view_not_found": "Сохранённое представление не найдено.",

    "executive.errors.stale_version": "Запись изменена другим пользователем. Обновите страницу.",
    "executive.errors.expected_version_required": "Не передана ожидаемая версия.",
    "executive.errors.invalid_expected_version": "Некорректная ожидаемая версия.",
    "executive.errors.cross_tenant_reference": "Ссылка на другую компанию запрещена.",
    "executive.errors.invalid_state_transition": "Такой переход статуса запрещён.",
    "executive.errors.business_rule_violation": "Нарушено бизнес-правило.",
    "executive.errors.conflict": "Конфликт данных. Обновите страницу.",
    "executive.errors.validation_error": "Неверные данные.",
    "executive.errors.permission_denied": "Доступ запрещён.",
    "executive.errors.not_found": "Не найдено.",
    "executive.errors.internal_error": "Внутренняя ошибка.",
    "executive.errors.rate_limited": "Слишком много запросов; подождите.",
    "executive.errors.rate_limit_exceeded": "Превышен лимит запросов; повторите позже.",
    "executive.errors.immutable_record": "Запись неизменяема.",
    "executive.errors.unknown": "Произошла неизвестная ошибка.",
  },

  en: {
    "executive.errors.executive_access_denied": "You do not have access to the control center.",
    "executive.errors.executive_project_not_found": "The project was not found in your scope.",
    "executive.errors.executive_portfolio_not_found": "The project portfolio was not found.",
    "executive.errors.kpi_not_found": "That metric does not exist in the registry.",
    "executive.errors.kpi_target_invalid":
      "The metric target is invalid: check the bounds, the period or the metric itself.",
    "executive.errors.portfolio_membership_invalid":
      "The portfolio composition is invalid: a foreign or duplicated project.",
    "executive.errors.risk_not_found": "The risk was not found.",
    "executive.errors.risk_transition_invalid": "This risk status transition is not allowed.",
    "executive.errors.risk_assessment_invalid":
      "The risk assessment is invalid: likelihood or impact is out of range.",
    "executive.errors.alert_not_found": "The alert was not found.",
    "executive.errors.alert_transition_invalid": "This alert status transition is not allowed.",
    "executive.errors.alert_already_resolved": "The alert is already resolved.",
    "executive.errors.executive_date_range_invalid":
      "The requested period is invalid: check the start and end dates.",
    "executive.errors.executive_wrong_tenant": "The record belongs to another company.",
    "executive.errors.executive_stale_version": "Another user changed the record. Reload the page.",
    "executive.errors.executive_snapshot_not_found":
      "No report snapshot was found for this period.",
    "executive.errors.executive_saved_view_not_found": "The saved view was not found.",

    "executive.errors.stale_version": "Another user changed the record. Reload the page.",
    "executive.errors.expected_version_required": "The expected version was not sent.",
    "executive.errors.invalid_expected_version": "The expected version is invalid.",
    "executive.errors.cross_tenant_reference": "References to another company are not allowed.",
    "executive.errors.invalid_state_transition": "This status transition is not allowed.",
    "executive.errors.business_rule_violation": "A business rule was violated.",
    "executive.errors.conflict": "Data conflict. Reload the page.",
    "executive.errors.validation_error": "The data is invalid.",
    "executive.errors.permission_denied": "Permission denied.",
    "executive.errors.not_found": "Not found.",
    "executive.errors.internal_error": "Internal error.",
    "executive.errors.rate_limited": "Too many requests; please wait.",
    "executive.errors.rate_limit_exceeded": "Request limit exceeded; try again later.",
    "executive.errors.immutable_record": "The record is immutable.",
    "executive.errors.unknown": "An unknown error occurred.",
  },
};
