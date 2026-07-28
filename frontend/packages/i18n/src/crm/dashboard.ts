// Матнҳои домени "dashboard" (саҳифаи асосии CRM — `/crm/dashboard`).
//
// Қоида: калидҳо ҲАМВОР ва бо префикси `crm.dashboard.`; ҳар се забон бояд
// АЙНАН ҳамон маҷмӯи калидҳоро дошта бошанд (`__tests__/parity.test.ts`).
//
// ЧАРО МАТНҲО АЗ `crm.analytics.*` ТАКРОР МЕШАВАНД ВА ИН ДУРУСТ АСТ
// ----------------------------------------------------------------
// Ҳарду саҳифа ҳамон endpoint-и `summary`-ро мехонанд, вале ду вазифаи гуногун
// доранд: саҳифаи асосӣ КОРТи кӯтоҳ бо тугмаи амал аст («10 lead-и бе масъул ->
// онҳоро таъин кунед»), таҳлил — ҷадвали пурраи муқоиса. Матни якхела дар ду
// ҷой ба сарлавҳаи хеле дароз дар корт ё ба сарлавҳаи хеле кӯтоҳ дар ҷадвал
// меовард. Ғайр аз ин, ҷамъбасти i18n калиди такрориро дар ду namespace бо
// `Error` рад мекунад — яъне ин ҷудоӣ на танҳо салиқа, балки талаботи техникист.
//
// Филтрҳо ва матнҳои умумии диаграмма ТАКРОР НАМЕШАВАНД: саҳифаи асосӣ ҳамон
// панели филтри таҳлилро истифода мебарад ва калидҳои `crm.analytics.filters.*`
// -ро мегирад (луғат ҳамвор аст ва namespace марзи иҷроӣ надорад).

import type { CrmNamespace } from "./types";

export const dashboard: CrmNamespace = {
  tg: {
    "crm.dashboard.title": "Мизи корӣ",
    "crm.dashboard.subtitle": "Он чизе, ки имрӯз диққат мехоҳад",

    // --- бахшҳо ---
    "crm.dashboard.section.work": "Кори имрӯза",
    "crm.dashboard.section.pipeline": "Қубур ва натиҷа",
    "crm.dashboard.section.reservations": "Бандҳои объект",
    "crm.dashboard.section.events": "Рӯйдодҳои охирин",

    // --- widget-ҳо ---
    "crm.dashboard.newLeads": "Lead-ҳои нав",
    "crm.dashboard.newLeads.hint": "Дар давраи интихобшуда сохта шудаанд.",
    "crm.dashboard.unassignedLeads": "Lead-ҳои бе масъул",
    "crm.dashboard.unassignedLeads.hint":
      "Lead-ҳои кушода бе агент. Онҳо танҳо ба корбари дорои доираи тамоми ширкат намоёнанд.",
    "crm.dashboard.hotLeads": "Lead-ҳои гарм",
    "crm.dashboard.hotLeads.hint": "Lead-ҳои кушода бо ҳарорати «гарм» — аввал ба онҳо занг занед.",
    "crm.dashboard.overdueFollowups": "Пайгириҳои гузашта",
    "crm.dashboard.overdueFollowups.hint": "Санаи пайгирии навбатӣ аллакай гузаштааст.",
    "crm.dashboard.todayActivities": "Фаъолиятҳои имрӯз",
    "crm.dashboard.todayActivities.hint": "Оғози онҳо ба рӯзи ҷории минтақаи вақти лоиҳа рост меояд.",
    "crm.dashboard.todayShowings": "Намоишҳои имрӯз",
    "crm.dashboard.todayShowings.hint": "Оғози онҳо ба рӯзи ҷории минтақаи вақти лоиҳа рост меояд.",
    "crm.dashboard.activeHolds": "Бандҳои фаъол",
    "crm.dashboard.activeHolds.hint": "Бандҳо дар ҳолати банднигоҳдоранда.",
    "crm.dashboard.expiringHolds": "Hold-ҳои ба анҷом расанда",
    "crm.dashboard.expiringHolds.hint": "Мӯҳлати онҳо дар 24 соати оянда тамом мешавад.",
    "crm.dashboard.pipelineValue": "Арзиши қубур",
    "crm.dashboard.pipelineValue.hint": "Ҷамъи арзиши тахминии deal-ҳои кушода.",
    "crm.dashboard.weightedPipelineValue": "Арзиши вазндор",
    "crm.dashboard.weightedPipelineValue.hint": "Ҳар deal ба эҳтимоли бастани худ зарб шудааст.",
    "crm.dashboard.wonThisPeriod": "Бурдҳои давра",
    "crm.dashboard.wonThisPeriod.hint": "Deal-ҳое, ки санаи бурди онҳо дар давра аст.",
    "crm.dashboard.conversionRate": "Конверсия",
    "crm.dashboard.conversionRate.hint": "Бурдҳои давра нисбат ба lead-ҳои нави ҳамон давра.",

    // --- рӯйдодҳо ---
    "crm.dashboard.events.title": "Рӯйдодҳои охирин",
    "crm.dashboard.events.hint": "Лентаи ягонаи ҳамаи объектҳои CRM — навтаринҳо дар боло.",
    "crm.dashboard.events.emptyTitle": "Ҳанӯз рӯйдод нест",
    "crm.dashboard.events.emptyHint": "Ҳамин ки кор оғоз шавад, рӯйдодҳо дар ин ҷо пайдо мешаванд.",
    "crm.dashboard.events.forbidden":
      "Барои дидани лентаи рӯйдодҳо иҷозати дидани контакт ё lead лозим аст.",

    // --- ҳолатҳо ва амалҳо ---
    "crm.dashboard.metricsForbidden":
      "Барои дидани рақамҳои ҷамъбастӣ иҷозати таҳлил лозим аст. Боқии саҳифа дастрас мемонад.",
    "crm.dashboard.openAnalytics": "Ба таҳлили муфассал",
    "crm.dashboard.emptyTitle": "Барои ин давра рақам нест",
    "crm.dashboard.emptyHint": "Давраро васеътар кунед ё филтрҳоро суст кунед.",
  },

  ru: {
    "crm.dashboard.title": "Рабочий стол",
    "crm.dashboard.subtitle": "То, что требует внимания сегодня",

    // --- разделы ---
    "crm.dashboard.section.work": "Работа на сегодня",
    "crm.dashboard.section.pipeline": "Пайплайн и результат",
    "crm.dashboard.section.reservations": "Брони объектов",
    "crm.dashboard.section.events": "Последние события",

    // --- виджеты ---
    "crm.dashboard.newLeads": "Новые лиды",
    "crm.dashboard.newLeads.hint": "Созданы в выбранном периоде.",
    "crm.dashboard.unassignedLeads": "Лиды без ответственного",
    "crm.dashboard.unassignedLeads.hint":
      "Открытые лиды без агента. Видны только пользователю с охватом всей компании.",
    "crm.dashboard.hotLeads": "Горячие лиды",
    "crm.dashboard.hotLeads.hint": "Открытые лиды с температурой «горячий» — звоните им первыми.",
    "crm.dashboard.overdueFollowups": "Просроченные касания",
    "crm.dashboard.overdueFollowups.hint": "Дата следующего касания уже прошла.",
    "crm.dashboard.todayActivities": "Активности сегодня",
    "crm.dashboard.todayActivities.hint":
      "Их начало приходится на текущие сутки часового пояса проекта.",
    "crm.dashboard.todayShowings": "Показы сегодня",
    "crm.dashboard.todayShowings.hint":
      "Их начало приходится на текущие сутки часового пояса проекта.",
    "crm.dashboard.activeHolds": "Активные брони",
    "crm.dashboard.activeHolds.hint": "Брони в удерживающем статусе.",
    "crm.dashboard.expiringHolds": "Истекающие брони",
    "crm.dashboard.expiringHolds.hint": "Их срок заканчивается в ближайшие 24 часа.",
    "crm.dashboard.pipelineValue": "Сумма пайплайна",
    "crm.dashboard.pipelineValue.hint": "Сумма оценочной стоимости открытых сделок.",
    "crm.dashboard.weightedPipelineValue": "Взвешенная сумма",
    "crm.dashboard.weightedPipelineValue.hint":
      "Каждая сделка умножена на свою вероятность закрытия.",
    "crm.dashboard.wonThisPeriod": "Выигрыши периода",
    "crm.dashboard.wonThisPeriod.hint": "Сделки, дата выигрыша которых попадает в период.",
    "crm.dashboard.conversionRate": "Конверсия",
    "crm.dashboard.conversionRate.hint": "Выигрыши периода к новым лидам того же периода.",

    // --- события ---
    "crm.dashboard.events.title": "Последние события",
    "crm.dashboard.events.hint": "Единая лента по всем объектам CRM — новые сверху.",
    "crm.dashboard.events.emptyTitle": "Событий пока нет",
    "crm.dashboard.events.emptyHint": "Как только начнётся работа, события появятся здесь.",
    "crm.dashboard.events.forbidden":
      "Для просмотра ленты событий нужно право на просмотр контактов или лидов.",

    // --- состояния и действия ---
    "crm.dashboard.metricsForbidden":
      "Для просмотра сводных цифр нужно право на аналитику. Остальная часть страницы остаётся доступной.",
    "crm.dashboard.openAnalytics": "К подробной аналитике",
    "crm.dashboard.emptyTitle": "За этот период цифр нет",
    "crm.dashboard.emptyHint": "Расширьте период или ослабьте фильтры.",
  },

  en: {
    "crm.dashboard.title": "Workspace",
    "crm.dashboard.subtitle": "What needs attention today",

    // --- sections ---
    "crm.dashboard.section.work": "Today's work",
    "crm.dashboard.section.pipeline": "Pipeline and result",
    "crm.dashboard.section.reservations": "Unit reservations",
    "crm.dashboard.section.events": "Recent events",

    // --- widgets ---
    "crm.dashboard.newLeads": "New leads",
    "crm.dashboard.newLeads.hint": "Created within the selected period.",
    "crm.dashboard.unassignedLeads": "Unassigned leads",
    "crm.dashboard.unassignedLeads.hint":
      "Open leads with no agent. Visible only to a user with the company-wide scope.",
    "crm.dashboard.hotLeads": "Hot leads",
    "crm.dashboard.hotLeads.hint": "Open leads marked “hot” — call them first.",
    "crm.dashboard.overdueFollowups": "Overdue follow-ups",
    "crm.dashboard.overdueFollowups.hint": "The next follow-up date has already passed.",
    "crm.dashboard.todayActivities": "Activities today",
    "crm.dashboard.todayActivities.hint":
      "They start within the current day of the project time zone.",
    "crm.dashboard.todayShowings": "Showings today",
    "crm.dashboard.todayShowings.hint":
      "They start within the current day of the project time zone.",
    "crm.dashboard.activeHolds": "Active holds",
    "crm.dashboard.activeHolds.hint": "Reservations in a holding status.",
    "crm.dashboard.expiringHolds": "Expiring holds",
    "crm.dashboard.expiringHolds.hint": "Their hold ends within the next 24 hours.",
    "crm.dashboard.pipelineValue": "Pipeline value",
    "crm.dashboard.pipelineValue.hint": "Sum of the estimated value of open deals.",
    "crm.dashboard.weightedPipelineValue": "Weighted value",
    "crm.dashboard.weightedPipelineValue.hint": "Every deal multiplied by its close probability.",
    "crm.dashboard.wonThisPeriod": "Wins in period",
    "crm.dashboard.wonThisPeriod.hint": "Deals whose win date falls within the period.",
    "crm.dashboard.conversionRate": "Conversion",
    "crm.dashboard.conversionRate.hint": "Period wins against new leads of the same period.",

    // --- events ---
    "crm.dashboard.events.title": "Recent events",
    "crm.dashboard.events.hint": "One feed across every CRM record — newest first.",
    "crm.dashboard.events.emptyTitle": "No events yet",
    "crm.dashboard.events.emptyHint": "Events will appear here as soon as work begins.",
    "crm.dashboard.events.forbidden":
      "Viewing the event feed requires permission to view contacts or leads.",

    // --- states and actions ---
    "crm.dashboard.metricsForbidden":
      "Viewing the summary numbers requires the analytics permission. The rest of the page stays available.",
    "crm.dashboard.openAnalytics": "Open full analytics",
    "crm.dashboard.emptyTitle": "No numbers for this period",
    "crm.dashboard.emptyHint": "Widen the period or relax the filters.",
  },
};
