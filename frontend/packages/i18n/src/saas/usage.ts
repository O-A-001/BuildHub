// Матни ИСТИФОДАИ ҲУДУДҲО (Phase 11): шаш метрика ва матни «X аз Y».
//
// *** ЧАРО «X аз Y» БЕ PLACEHOLDER ***
// Тести parity ҳар `{name}`-ро манъ мекунад: калиди нимкора ба корбар
// мерасид, агар як забон онро тарҷума мекард ва дигараш не. Ба ҷои он
// `UsageMeter` матнро аз ҶУЗЪҲО месозад: `8` + `saas.usage.of` + `10`
// (+ воҳид). Дар ҳар се забон тартиб табиӣ мемонад.
//
// *** ЧАРО ШАШ МЕТРИКА ***
// Шаш код АЙНАН аз `limit_registry.LIMIT_CODES`-и backend гирифта шудаанд, ва
// ШАКЛИ калид низ аз он ҷост: `saas.limits.<code>.name`. Такрори дастии
// шакли дигар маънои онро дошт, ки `name_key`-и сервер ба ҳеҷ тарҷума
// намерасад ва корбар коди хомро мебинад.
// Метрикаи НОШИНОС дар UI ҳамчун коди хом намемонад: ҳисобкунак ба
// `saas.usage.unknownMetric` меафтад, ва худи код танҳо дар `title` мемонад.
//
// *** «БЕМАҲДУДИЯТ» ҲОЛАТИ ЯКУМДАРАҶА АСТ ***
// `limit === null` маънои «ҳудуд нест» дорад. Навор дар он ҳолат пур
// намешавад ва матн ошкоро мегӯяд «бемаҳдудият» — навори холии бе матн
// корбарро водор мекард фикр кунад, ки истифода сифр аст.

import type { SaasNamespace } from "./types";

export const usage: SaasNamespace = {
  tg: {
    // --- шаш метрикаи ҳудуд ---
    "saas.limits.users.name": "Корбарон",
    "saas.limits.projects.name": "Лоиҳаҳо",
    "saas.limits.units.name": "Объектҳо",
    "saas.limits.storage_bytes.name": "Ҳаҷми файлҳо",
    "saas.limits.api_requests_month.name": "Дархостҳои API дар як моҳ",
    "saas.limits.custom_domains.name": "Домейнҳои худӣ",

    // --- саҳифа ---
    "saas.usage.title": "Истифодаи ҳудудҳо",
    "saas.usage.subtitle": "Ҳар ҳудуди плани ҷорӣ ва ҳиссаи истифодашуда.",
    "saas.usage.metric": "Метрика",
    "saas.usage.used": "Истифода шуд",
    "saas.usage.limit": "Ҳудуд",
    "saas.usage.remaining": "Боқӣ мондааст",
    "saas.usage.percent": "Ҳисса",
    "saas.usage.updatedAt": "Ҳисоб шуд",
    "saas.usage.period": "Давра",

    // --- матни таркибии «X аз Y» ---
    "saas.usage.of": "аз",
    "saas.usage.unlimited": "Бемаҳдудият",
    // *** ЧАРО КАЛИДИ ҶУДО АЗ «БЕМАҲДУДИЯТ» (P1-1) ***
    // Ҳудуди `0` дар қарордоди backend «тамоман манъ» аст ва он ЗИДДИ
    // «бемаҳдудият» меистад. То ин калид ҳарду як матн мегирифтанд ва
    // корбари плани `starter` мехонд «Домейнҳои худӣ 3 · Бемаҳдудият».
    "saas.usage.forbidden": "Дар ин план дастрас нест",
    "saas.usage.unknownMetric": "Метрикаи номаълум",

    // --- огоҳиҳо ---
    "saas.usage.nearLimit": "Ба ҳудуд наздик",
    "saas.usage.nearLimitHint": "Аз 80% зиёд истифода шуд — планро санҷед.",
    "saas.usage.overLimit": "Ҳудуд пур шуд",
    "saas.usage.overLimitHint": "Сохтани сабти нав то такмили план имконнопазир аст.",
    "saas.usage.empty": "Плани ҷорӣ ҳудуди ададӣ надорад",
  },

  ru: {
    "saas.limits.users.name": "Пользователи",
    "saas.limits.projects.name": "Проекты",
    "saas.limits.units.name": "Объекты",
    "saas.limits.storage_bytes.name": "Объём файлов",
    "saas.limits.api_requests_month.name": "Запросы API за месяц",
    "saas.limits.custom_domains.name": "Свои домены",

    "saas.usage.title": "Использование лимитов",
    "saas.usage.subtitle": "Каждый лимит текущего плана и израсходованная доля.",
    "saas.usage.metric": "Метрика",
    "saas.usage.used": "Использовано",
    "saas.usage.limit": "Лимит",
    "saas.usage.remaining": "Осталось",
    "saas.usage.percent": "Доля",
    "saas.usage.updatedAt": "Рассчитано",
    "saas.usage.period": "Период",

    "saas.usage.of": "из",
    "saas.usage.unlimited": "Без ограничений",
    "saas.usage.forbidden": "Недоступно на этом плане",
    "saas.usage.unknownMetric": "Неизвестная метрика",

    "saas.usage.nearLimit": "Близко к лимиту",
    "saas.usage.nearLimitHint": "Израсходовано более 80% — проверьте план.",
    "saas.usage.overLimit": "Лимит исчерпан",
    "saas.usage.overLimitHint": "Создание новых записей невозможно до перехода на старший план.",
    "saas.usage.empty": "У текущего плана нет числовых лимитов",
  },

  en: {
    "saas.limits.users.name": "Users",
    "saas.limits.projects.name": "Projects",
    "saas.limits.units.name": "Units",
    "saas.limits.storage_bytes.name": "File storage",
    "saas.limits.api_requests_month.name": "API requests per month",
    "saas.limits.custom_domains.name": "Custom domains",

    "saas.usage.title": "Limit usage",
    "saas.usage.subtitle": "Every limit of the current plan and the share already used.",
    "saas.usage.metric": "Metric",
    "saas.usage.used": "Used",
    "saas.usage.limit": "Limit",
    "saas.usage.remaining": "Remaining",
    "saas.usage.percent": "Share",
    "saas.usage.updatedAt": "Computed at",
    "saas.usage.period": "Period",

    "saas.usage.of": "of",
    "saas.usage.unlimited": "Unlimited",
    "saas.usage.forbidden": "Not available on this plan",
    "saas.usage.unknownMetric": "Unknown metric",

    "saas.usage.nearLimit": "Close to the limit",
    "saas.usage.nearLimitHint": "More than 80% is used — review the plan.",
    "saas.usage.overLimit": "Limit reached",
    "saas.usage.overLimitHint": "New records cannot be created until the plan is upgraded.",
    "saas.usage.empty": "The current plan has no numeric limits",
  },
};
