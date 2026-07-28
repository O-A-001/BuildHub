// Номи бахшҳои CRM барои shell-и навигатсия.
//
// Рӯйхат ба сохтори маршрутҳои backend мувофиқ аст (`apps/crm/urls*.py` +
// `apps/reservations/urls.py`): 14 бахши асосӣ ва 5 зербахши танзимот.
//
// Истилоҳот: «lead» ва «deal» дар тоҷикӣ ҳамчун истилоҳи қабулшудаи фурӯш
// нигоҳ дошта мешаванд — ҳамон тавре ки дар худи backend навишта шудааст
// (`services_opportunities.py`, `timeline.py`). Тарҷумаи сунъӣ («имконият»)
// барои корбари фурӯш нофаҳмо мебуд.

import type { CrmNamespace } from "./types";

export const navigation: CrmNamespace = {
  tg: {
    "crm.navigation.crm": "CRM",
    "crm.navigation.sectionLabel": "Бахшҳои CRM",
    "crm.navigation.backToCrm": "Бозгашт ба CRM",
    // Роҳи ноншикаста НОМИ ҶУДОГОНА мехоҳад: дар ҳар саҳифаи CRM ҳам меню ва
    // ҳам он landmark-и `navigation` мебошанд, ва бо номи якхела корбари screen
    // reader онҳоро аз ҳам фарқ карда наметавонист.
    "crm.navigation.breadcrumbs": "Роҳи ноншикаста",

    // --- гурӯҳҳои меню ---
    "crm.navigation.group.work": "Кор",
    "crm.navigation.group.insights": "Таҳлил ва маълумот",
    "crm.navigation.group.setup": "Танзим",

    // --- 14 бахши асосӣ ---
    "crm.navigation.dashboard": "Асосӣ",
    "crm.navigation.contacts": "Тамосҳо",
    "crm.navigation.leads": "Lead-ҳо",
    "crm.navigation.opportunities": "Deal-ҳо",
    "crm.navigation.pipeline": "Ҷараёни фурӯш",
    "crm.navigation.matching": "Интихоби объект",
    "crm.navigation.activities": "Фаъолиятҳо",
    "crm.navigation.calendar": "Тақвим",
    "crm.navigation.showings": "Намоишҳо",
    "crm.navigation.reservations": "Бандҳо",
    "crm.navigation.analytics": "Таҳлил",
    "crm.navigation.import": "Воридот",
    "crm.navigation.exports": "Содирот",
    "crm.navigation.settings": "Танзимоти CRM",

    // --- зербахшҳои танзимот ---
    "crm.navigation.settings.sources": "Сарчашмаҳои lead",
    "crm.navigation.settings.stages": "Марҳилаҳои deal",
    "crm.navigation.settings.lostReasons": "Сабабҳои гумшавӣ",
    "crm.navigation.settings.teams": "Дастаҳои фурӯш",
    "crm.navigation.settings.activityTypes": "Навъҳои фаъолият",
  },

  ru: {
    "crm.navigation.crm": "CRM",
    "crm.navigation.sectionLabel": "Разделы CRM",
    "crm.navigation.backToCrm": "Вернуться в CRM",
    "crm.navigation.breadcrumbs": "Хлебные крошки",

    // --- группы меню ---
    "crm.navigation.group.work": "Работа",
    "crm.navigation.group.insights": "Аналитика и данные",
    "crm.navigation.group.setup": "Настройка",

    // --- 14 основных разделов ---
    "crm.navigation.dashboard": "Обзор",
    "crm.navigation.contacts": "Контакты",
    "crm.navigation.leads": "Лиды",
    "crm.navigation.opportunities": "Сделки",
    "crm.navigation.pipeline": "Воронка продаж",
    "crm.navigation.matching": "Подбор объектов",
    "crm.navigation.activities": "Активности",
    "crm.navigation.calendar": "Календарь",
    "crm.navigation.showings": "Показы",
    "crm.navigation.reservations": "Брони",
    "crm.navigation.analytics": "Аналитика",
    "crm.navigation.import": "Импорт",
    "crm.navigation.exports": "Экспорт",
    "crm.navigation.settings": "Настройки CRM",

    // --- подразделы настроек ---
    "crm.navigation.settings.sources": "Источники лидов",
    "crm.navigation.settings.stages": "Стадии сделок",
    "crm.navigation.settings.lostReasons": "Причины проигрыша",
    "crm.navigation.settings.teams": "Команды продаж",
    "crm.navigation.settings.activityTypes": "Типы активностей",
  },

  en: {
    "crm.navigation.crm": "CRM",
    "crm.navigation.sectionLabel": "CRM sections",
    "crm.navigation.backToCrm": "Back to CRM",
    "crm.navigation.breadcrumbs": "Breadcrumbs",

    // --- menu groups ---
    "crm.navigation.group.work": "Work",
    "crm.navigation.group.insights": "Insights and data",
    "crm.navigation.group.setup": "Setup",

    // --- 14 main sections ---
    "crm.navigation.dashboard": "Dashboard",
    "crm.navigation.contacts": "Contacts",
    "crm.navigation.leads": "Leads",
    "crm.navigation.opportunities": "Deals",
    "crm.navigation.pipeline": "Pipeline",
    "crm.navigation.matching": "Unit matching",
    "crm.navigation.activities": "Activities",
    "crm.navigation.calendar": "Calendar",
    "crm.navigation.showings": "Showings",
    "crm.navigation.reservations": "Reservations",
    "crm.navigation.analytics": "Analytics",
    "crm.navigation.import": "Import",
    "crm.navigation.exports": "Exports",
    "crm.navigation.settings": "CRM settings",

    // --- settings subsections ---
    "crm.navigation.settings.sources": "Lead sources",
    "crm.navigation.settings.stages": "Deal stages",
    "crm.navigation.settings.lostReasons": "Lost reasons",
    "crm.navigation.settings.teams": "Sales teams",
    "crm.navigation.settings.activityTypes": "Activity types",
  },
};
