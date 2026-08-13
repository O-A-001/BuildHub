// Матни хатоҳои платформаи SaaS (Phase 11).
//
// *** САРЧАШМАИ РӮЙХАТ ***
// 12 коди ДОМЕНӢ АЙНАН аз блоки «Phase 11: saas platform»-и
// `backend/apps/common/api/errors.py` гирифта шудаанд (ҳамон анкери дақиқ, ки
// худи Python дорад). Рӯйхат дар `__tests__/parity.test.ts` ДАСТӢ такрор
// мешавад; вақте ки `SAAS_DOMAIN_ERROR_CODES` дар `@buildhub/types` пайдо
// шавад, тести қарордоди `api-client` онро бо худи Python дуҷониба муқоиса
// мекунад (ҳамон нақшаи Phase 8/9/10).
//
// *** ЧАРО ДУ КОДИ «STALE» ***
// Транспорт коди умумии `stale_version`-ро мефиристад, вале домени SaaS коди
// худи `saas_stale_version`-ро дорад (409). Ҳарду ҲАМОН маъноро доранд ва
// ҳарду матн мегиранд — вагарна саҳифаи обуна вобаста ба он, ки кадом қабат
// хаторо партофт, як бор паёми фаҳмо ва як бор коди хом нишон медод.
//
// *** ЧАРО МАТНИ ҲАДДИ ПЛАН ҚАДАМИ БАЪДИРО МЕГӮЯД ***
// `plan_limit_reached` ягона хатоест, ки корбар онро ХУДАШ ҳал карда
// метавонад: план такмил дода мешавад. Матн маҳз ҳаминро мегӯяд; рақамҳои
// `details` (`resource/current/limit`) -ро худи UI дар паҳлӯи он нишон
// медиҳад.

import type { SaasNamespace } from "./types";

export const errors: SaasNamespace = {
  tg: {
    // --- 12 коди домении Phase 11 ---
    "saas.errors.plan_not_found": "Чунин план вуҷуд надорад ё аз каталог бароварда шудааст.",
    "saas.errors.plan_limit_reached":
      "Ҳадди плани ҷорӣ пур шуд. Барои идома план такмил дода шавад.",
    "saas.errors.feature_not_available": "Ин имконият дар плани ҷории ширкат фаъол нест.",
    "saas.errors.subscription_required": "Ин амал обунаи фаъолро талаб мекунад.",
    "saas.errors.subscription_expired": "Мӯҳлати обуна гузаштааст.",
    "saas.errors.subscription_not_found": "Обунаи ширкат ёфт нашуд.",
    "saas.errors.trial_expired": "Мӯҳлати санҷишӣ ба охир расид — планро интихоб кунед.",
    "saas.errors.invalid_plan_change":
      "Ин гузариши план иҷозат дода намешавад: плани ҳамон, архившуда ё ноаён.",
    "saas.errors.downgrade_usage_exceeded":
      "Пасткунии план номумкин: истифодаи ҷорӣ аз ҳадди плани нав зиёд аст.",
    "saas.errors.usage_metric_unknown": "Чунин метрикаи истифода дар реестр вуҷуд надорад.",
    "saas.errors.saas_wrong_tenant": "Сабт ба ширкати дигар тааллуқ дорад.",
    "saas.errors.saas_stale_version":
      "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",

    // --- кодҳои МУШТАРАКи транспорт ---
    "saas.errors.stale_version": "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "saas.errors.expected_version_required": "Версияи интизорӣ фиристода нашуд. Саҳифаро нав кунед.",
    "saas.errors.invalid_expected_version": "Версияи интизорӣ нодуруст аст.",
    "saas.errors.conflict": "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "saas.errors.validation_error": "Маълумот нодуруст аст.",
    "saas.errors.permission_denied": "Иҷозат дода нашуд.",
    "saas.errors.not_found": "Ёфт нашуд.",
    "saas.errors.business_rule_violation": "Қоидаи бизнес вайрон шуд.",
    "saas.errors.cross_tenant_reference": "Истинод ба ширкати дигар иҷозат нест.",
    "saas.errors.rate_limited": "Хеле зиёд дархост; лутфан интизор шавед.",
    "saas.errors.rate_limit_exceeded": "Хеле зиёд дархост; лутфан интизор шавед.",
    "saas.errors.internal_error": "Хатои дохилӣ.",
    "saas.errors.unknown": "Хатои номаълум рӯй дод.",
  },

  ru: {
    "saas.errors.plan_not_found": "Такого плана нет или он выведен из каталога.",
    "saas.errors.plan_limit_reached":
      "Лимит текущего плана исчерпан. Чтобы продолжить, перейдите на старший план.",
    "saas.errors.feature_not_available": "Эта возможность не включена в текущий план компании.",
    "saas.errors.subscription_required": "Действие требует активной подписки.",
    "saas.errors.subscription_expired": "Срок подписки истёк.",
    "saas.errors.subscription_not_found": "Подписка компании не найдена.",
    "saas.errors.trial_expired": "Пробный период завершён — выберите план.",
    "saas.errors.invalid_plan_change":
      "Такая смена плана запрещена: тот же план, архивный или скрытый.",
    "saas.errors.downgrade_usage_exceeded":
      "Переход на младший план невозможен: текущее использование превышает его лимит.",
    "saas.errors.usage_metric_unknown": "Такой метрики использования нет в реестре.",
    "saas.errors.saas_wrong_tenant": "Запись принадлежит другой компании.",
    "saas.errors.saas_stale_version":
      "Запись изменена другим пользователем. Обновите страницу.",

    "saas.errors.stale_version": "Запись изменена другим пользователем. Обновите страницу.",
    "saas.errors.expected_version_required": "Не передана ожидаемая версия. Обновите страницу.",
    "saas.errors.invalid_expected_version": "Некорректная ожидаемая версия.",
    "saas.errors.conflict": "Запись изменена другим пользователем. Обновите страницу.",
    "saas.errors.validation_error": "Неверные данные.",
    "saas.errors.permission_denied": "Доступ запрещён.",
    "saas.errors.not_found": "Не найдено.",
    "saas.errors.business_rule_violation": "Нарушено бизнес-правило.",
    "saas.errors.cross_tenant_reference": "Ссылка на другую компанию запрещена.",
    "saas.errors.rate_limited": "Слишком много запросов; подождите.",
    "saas.errors.rate_limit_exceeded": "Слишком много запросов; подождите.",
    "saas.errors.internal_error": "Внутренняя ошибка.",
    "saas.errors.unknown": "Произошла неизвестная ошибка.",
  },

  en: {
    "saas.errors.plan_not_found": "No such plan, or it has been removed from the catalogue.",
    "saas.errors.plan_limit_reached":
      "The current plan limit is reached. Upgrade the plan to continue.",
    "saas.errors.feature_not_available": "This feature is not enabled on the company plan.",
    "saas.errors.subscription_required": "This action requires an active subscription.",
    "saas.errors.subscription_expired": "The subscription has expired.",
    "saas.errors.subscription_not_found": "The company subscription was not found.",
    "saas.errors.trial_expired": "The trial has ended — choose a plan.",
    "saas.errors.invalid_plan_change":
      "This plan change is not allowed: same, archived or hidden plan.",
    "saas.errors.downgrade_usage_exceeded":
      "Downgrade is impossible: current usage exceeds the limit of the new plan.",
    "saas.errors.usage_metric_unknown": "No such usage metric in the registry.",
    "saas.errors.saas_wrong_tenant": "The record belongs to another company.",
    "saas.errors.saas_stale_version": "The record was changed by another user. Reload the page.",

    "saas.errors.stale_version": "The record was changed by another user. Reload the page.",
    "saas.errors.expected_version_required": "Expected version was not sent. Reload the page.",
    "saas.errors.invalid_expected_version": "Invalid expected version.",
    "saas.errors.conflict": "The record was changed by another user. Reload the page.",
    "saas.errors.validation_error": "Invalid data.",
    "saas.errors.permission_denied": "Access denied.",
    "saas.errors.not_found": "Not found.",
    "saas.errors.business_rule_violation": "A business rule was violated.",
    "saas.errors.cross_tenant_reference": "Referencing another company is not allowed.",
    "saas.errors.rate_limited": "Too many requests; please wait.",
    "saas.errors.rate_limit_exceeded": "Too many requests; please wait.",
    "saas.errors.internal_error": "Internal error.",
    "saas.errors.unknown": "An unknown error occurred.",
  },
};
