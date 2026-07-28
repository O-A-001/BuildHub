// Матнҳои домени "analytics" (саҳифаи `/crm/analytics`).
//
// Қоида: калидҳо ҲАМВОР ва бо префикси `crm.analytics.`; ҳар се забон бояд
// АЙНАН ҳамон маҷмӯи калидҳоро дошта бошанд (`__tests__/parity.test.ts`).
//
// СОХТОРИ КАЛИДҲО
// ---------------
// `crm.analytics.<бахш>.<метрика>`       — сарлавҳаи метрика (сутун ё корт);
// `crm.analytics.<бахш>.<метрика>.hint`  — ТАЪРИФИ метрика (tooltip).
//
// Ҷуфти «сарлавҳа + таъриф» ҳатмист: рақами таҳлилӣ бе таъриф хатарнок аст —
// «конверсия 12%» бе донистани он ки махраҷ чист, ду одамро ба ду хулосаи
// гуногун меорад. Барои ҳамин ҳар метрика `hint`-и худро дорад ва UI онро ҳам
// дар `title` ва ҳам ҳамчун матни намоён/ноаён барои screen reader медиҳад.
//
// ҲЕҶ PLACEHOLDER (`{count}`): пакет интерполятсия надорад ва сатри ҳалнашуда
// ба корбар мерасид. Рақам дар компонент ба матн часпонида мешавад.
//
// Матнҳои ин namespace аз `crm.dashboard.*` ҶУДОанд, ҳарчанд баъзе метрикаҳо
// такрор мешаванд: калиди такрорӣ дар ду namespace `Error` мепартояд, ва
// саҳифаи асосӣ матни кӯтоҳтари худро дорад (корт), таҳлил — матни пурратар
// (ҷадвал).

import type { CrmNamespace } from "./types";

export const analytics: CrmNamespace = {
  tg: {
    // --- саҳифа ---
    "crm.analytics.title": "Таҳлили фурӯш",
    "crm.analytics.subtitle": "Воронка, қубур, манбаъҳо ва самаранокии даста",
    "crm.analytics.tabsLabel": "Бахшҳои таҳлил",
    "crm.analytics.tab.summary": "Ҷамъбаст",
    "crm.analytics.tab.funnel": "Воронка",
    "crm.analytics.tab.pipeline": "Қубур",
    "crm.analytics.tab.sources": "Манбаъҳо",
    "crm.analytics.tab.agents": "Агентҳо",
    "crm.analytics.tab.activities": "Фаъолиятҳо",
    "crm.analytics.tab.showings": "Намоишҳо",
    "crm.analytics.tab.reservations": "Бандҳо",

    // --- доира ва давра ---
    "crm.analytics.scope": "Доираи маълумот",
    "crm.analytics.scope.own": "Танҳо сатрҳои ман",
    "crm.analytics.scope.team": "Дастаҳои ман",
    "crm.analytics.scope.company": "Тамоми ширкат",
    "crm.analytics.scope.hint":
      "Доираро сервер аз рӯи иҷозати шумо муайян мекунад, на ин саҳифа. Ҳамон метрика дар доираи гуногун рақами гуногун медиҳад.",
    "crm.analytics.period": "Давраи ҳисоб",
    "crm.analytics.period.hint":
      "Агар сана интихоб нашуда бошад, сервер 90 рӯзи охирро мегирад. Дар ин ҷо давраи АМАЛКУНАНДА нишон дода мешавад.",
    "crm.analytics.timezoneNotice":
      "Сана ва вақт дар минтақаи вақти браузери шумо нишон дода мешаванд; сервер рӯзро аз рӯи минтақаи вақти лоиҳа мешуморад.",
    "crm.analytics.snapshotNotice":
      "Метрикаҳои бо аломати «ҳозира» ба филтри сана итоат намекунанд — онҳо ҳолати ҳозираро нишон медиҳанд.",
    "crm.analytics.snapshotBadge": "ҳозира",
    "crm.analytics.periodBadge": "давра",

    // --- филтрҳо ---
    "crm.analytics.filters.dateFrom": "Сана аз",
    "crm.analytics.filters.dateTo": "Сана то",
    "crm.analytics.filters.project": "Лоиҳа",
    "crm.analytics.filters.building": "Бино",
    "crm.analytics.filters.salesTeam": "Дастаи фурӯш",
    "crm.analytics.filters.agent": "Агент",
    "crm.analytics.filters.source": "Манбаи lead",
    "crm.analytics.filters.stage": "Марҳилаи қубур",
    "crm.analytics.filters.buildingHint":
      "Аввал лоиҳаро интихоб кунед, то рӯйхати бинҳо танг шавад.",
    "crm.analytics.filters.dateRangeInvalid":
      "Санаи оғоз аз санаи анҷом дертар буда наметавонад.",
    "crm.analytics.filters.optionsFailed":
      "Рӯйхати филтрҳо бор нашуд — метавонед онро аз нав кӯшиш кунед.",

    // --- ҷадвал ва диаграмма ---
    "crm.analytics.table.metric": "Метрика",
    "crm.analytics.table.value": "Қимат",
    "crm.analytics.table.share": "Ҳисса",
    "crm.analytics.chartAlternative":
      "Маълумоти диаграмма дар ҷадвали зерин пурра такрор мешавад.",
    "crm.analytics.noData": "маълумот нест",
    "crm.analytics.emptyTitle": "Барои ин давра маълумот нест",
    "crm.analytics.emptyHint": "Давраро васеътар кунед ё филтрҳоро суст кунед.",
    "crm.analytics.definitionLabel": "Таъриф",
    "crm.analytics.unit.days": "рӯз",
    "crm.analytics.unit.hours": "соат",
    "crm.analytics.total": "Ҳамагӣ",

    // --- ҷамъбаст ---
    "crm.analytics.summary.title": "Рақамҳои асосӣ",
    "crm.analytics.summary.newLeads": "Lead-ҳои нав",
    "crm.analytics.summary.newLeads.hint": "Lead-ҳое, ки дар давраи интихобшуда сохта шудаанд.",
    "crm.analytics.summary.unassignedLeads": "Бе масъул",
    "crm.analytics.summary.unassignedLeads.hint":
      "Lead-ҳои кушодае, ки ҳоло ба ҳеҷ агент таъин нашудаанд. Онҳо танҳо дар доираи тамоми ширкат намоёнанд.",
    "crm.analytics.summary.hotLeads": "Lead-ҳои гарм",
    "crm.analytics.summary.hotLeads.hint": "Lead-ҳои кушода бо ҳарорати «гарм».",
    "crm.analytics.summary.overdueFollowups": "Пайгирии гузашта",
    "crm.analytics.summary.overdueFollowups.hint":
      "Lead-ҳои кушода, ки санаи пайгирии навбатии онҳо аллакай гузаштааст.",
    "crm.analytics.summary.todayActivities": "Фаъолиятҳои имрӯз",
    "crm.analytics.summary.todayActivities.hint":
      "Фаъолиятҳое, ки оғози онҳо ба рӯзи ҷории минтақаи вақти лоиҳа рост меояд.",
    "crm.analytics.summary.todayShowings": "Намоишҳои имрӯз",
    "crm.analytics.summary.todayShowings.hint":
      "Намоишҳое, ки оғози онҳо ба рӯзи ҷории минтақаи вақти лоиҳа рост меояд.",
    "crm.analytics.summary.activeHolds": "Бандҳои фаъол",
    "crm.analytics.summary.activeHolds.hint":
      "Бандҳо дар ҳолати банднигоҳдоранда: интизорӣ, фаъол ё тасдиқшуда.",
    "crm.analytics.summary.expiringHolds": "Мӯҳлаташон ба анҷом",
    "crm.analytics.summary.expiringHolds.hint":
      "Бандҳои фаъоле, ки дар 24 соати оянда ба анҷом мерасанд.",
    "crm.analytics.summary.pipelineValue": "Арзиши қубур",
    "crm.analytics.summary.pipelineValue.hint": "Ҷамъи арзиши тахминии ҳамаи deal-ҳои кушода.",
    "crm.analytics.summary.weightedPipelineValue": "Арзиши вазндор",
    "crm.analytics.summary.weightedPipelineValue.hint":
      "Ҳамон ҷамъ, вале ҳар deal ба эҳтимоли бастани худ зарб шудааст.",
    "crm.analytics.summary.wonThisPeriod": "Дар давра бурдашуда",
    "crm.analytics.summary.wonThisPeriod.hint": "Deal-ҳое, ки санаи бурди онҳо дар давра аст.",
    "crm.analytics.summary.conversionRate": "Конверсия",
    "crm.analytics.summary.conversionRate.hint":
      "Ҳиссаи deal-ҳои бурдашудаи давра нисбат ба lead-ҳои нави ҳамон давра.",

    // --- воронка ---
    "crm.analytics.funnel.title": "Воронкаи фурӯш",
    "crm.analytics.funnel.caption": "Қадамҳои воронка: шумора, конверсия ва рехтани маротибӣ",
    "crm.analytics.funnel.emptyTitle": "Воронка холӣ аст",
    "crm.analytics.funnel.emptyHint":
      "Воронка аз ҷадвалҳои таърихи ҳолат ҳисоб мешавад. Агар дар база ҳанӯз ягон гузариши ҳолат сабт нашуда бошад, ҳамаи қадамҳо сифр мемонанд — ин камбудӣ нест.",
    "crm.analytics.funnel.step": "Қадам",
    "crm.analytics.funnel.count": "Шумора",
    "crm.analytics.funnel.count.hint":
      "Шумораи субъектҳои беназире, ки дар давра ба ин қадам расидаанд.",
    "crm.analytics.funnel.conversionFromPrevious": "Аз қадами пешина",
    "crm.analytics.funnel.conversionFromPrevious.hint":
      "Ҳиссаи субъектҳои ин қадам нисбат ба қадами бевоситаи пешина.",
    "crm.analytics.funnel.conversionFromStart": "Аз қадами якум",
    "crm.analytics.funnel.conversionFromStart.hint":
      "Ҳиссаи субъектҳои ин қадам нисбат ба қадами якуми воронка.",
    "crm.analytics.funnel.dropOff": "Рехтан",
    "crm.analytics.funnel.dropOff.hint":
      "Фарқи миқдорӣ бо қадами пешина. Қимати манфӣ маънои бозгашти субъектҳоро дорад.",
    "crm.analytics.funnel.avgTransitionDays": "Вақти миёнаи гузариш",
    "crm.analytics.funnel.avgTransitionDays.hint":
      "Миёнаи рӯзҳо аз аввалин расидан ба қадами пешина то аввалин расидан ба ин қадам.",
    "crm.analytics.funnel.step.lead_created": "Lead сохта шуд",
    "crm.analytics.funnel.step.contacted": "Тамос гирифта шуд",
    "crm.analytics.funnel.step.qualified": "Тасдиқи ниёз",
    "crm.analytics.funnel.step.opportunity_created": "Deal сохта шуд",
    "crm.analytics.funnel.step.showing": "Намоиш",
    "crm.analytics.funnel.step.reservation": "Банди объект",
    "crm.analytics.funnel.step.ready_for_contract": "Тайёр ба шартнома",
    "crm.analytics.funnel.step.won": "Бурд",
    "crm.analytics.funnel.step.unknown": "Қадами номаълум",

    // --- қубур ---
    "crm.analytics.pipeline.title": "Қубур аз рӯи марҳила",
    "crm.analytics.pipeline.caption": "Марҳилаҳои кушодаи қубур: шумора, арзиш ва кӯҳнашавӣ",
    "crm.analytics.pipeline.emptyTitle": "Дар қубур deal-и кушода нест",
    "crm.analytics.pipeline.emptyHint":
      "Танҳо марҳилаҳои ғайрихотимавӣ нишон дода мешаванд. Филтрҳоро суст кунед ё deal-и нав созед.",
    "crm.analytics.pipeline.stage": "Марҳила",
    "crm.analytics.pipeline.dealCount": "Deal-ҳо",
    "crm.analytics.pipeline.dealCount.hint": "Шумораи deal-ҳои кушодаи ин марҳила.",
    "crm.analytics.pipeline.totalValue": "Арзиши умумӣ",
    "crm.analytics.pipeline.totalValue.hint": "Ҷамъи арзиши тахминии deal-ҳои кушодаи марҳила.",
    "crm.analytics.pipeline.weightedValue": "Арзиши вазндор",
    "crm.analytics.pipeline.weightedValue.hint":
      "Ҷамъи арзиш, ки ҳар deal ба эҳтимоли бастани худ зарб шудааст.",
    "crm.analytics.pipeline.averageValue": "Арзиши миёна",
    "crm.analytics.pipeline.averageValue.hint": "Арзиши миёнаи як deal-и ин марҳила.",
    "crm.analytics.pipeline.averageAgeDays": "Синну соли миёна",
    "crm.analytics.pipeline.averageAgeDays.hint":
      "Миёнаи рӯзҳое, ки deal дар ин марҳила меистад.",
    "crm.analytics.pipeline.staleCount": "Статсионарӣ",
    "crm.analytics.pipeline.staleCount.hint":
      "Deal-ҳои кушода, ки қадами навбатии онҳо гузаштааст ё муддати дароз ҳаракат накардаанд.",
    "crm.analytics.pipeline.expectedCloseValue": "Бастани интизорӣ",
    "crm.analytics.pipeline.expectedCloseValue.hint":
      "Ҷамъи deal-ҳое, ки санаи интизории бастани онҳо дар давраи филтр аст.",
    "crm.analytics.pipeline.staleDays": "Ҳадди кӯҳнашавӣ, рӯз",
    "crm.analytics.pipeline.staleDefinition": "Таърифи «статсионарӣ»",

    // --- манбаъҳо ---
    "crm.analytics.sources.title": "Самаранокии манбаъҳо",
    "crm.analytics.sources.caption": "Манбаъҳои lead: когорта, конверсия ва арзиши қубур",
    "crm.analytics.sources.emptyTitle": "Дар ин давра lead аз ягон манбаъ нест",
    "crm.analytics.sources.emptyHint": "Давраро васеътар кунед ё филтрҳоро суст кунед.",
    "crm.analytics.sources.cohortNotice":
      "Ҳамаи сутунҳо аз ЯК когорта ҳисоб мешаванд: lead-ҳое, ки дар давра сохта шудаанд. Deal ва банд тавассути lead-и худ ба манбаъ пайваст мешаванд.",
    "crm.analytics.sources.source": "Манбаъ",
    "crm.analytics.sources.unknown": "Бе манбаъ",
    "crm.analytics.sources.unknown.hint": "Lead-ҳое, ки манбаи онҳо нишон дода нашудааст.",
    "crm.analytics.sources.leadCount": "Lead-ҳо",
    "crm.analytics.sources.leadCount.hint": "Lead-ҳои дар давра сохташуда аз ин манбаъ.",
    "crm.analytics.sources.qualifiedCount": "Тасдиқшуда",
    "crm.analytics.sources.qualifiedCount.hint": "Lead-ҳои когорта, ки ниёзи онҳо тасдиқ шудааст.",
    "crm.analytics.sources.opportunityCount": "Deal-ҳо",
    "crm.analytics.sources.opportunityCount.hint":
      "Deal-ҳое, ки аз lead-ҳои ҳамин когорта сохта шудаанд.",
    "crm.analytics.sources.reservationCount": "Бандҳо",
    "crm.analytics.sources.reservationCount.hint":
      "Бандҳое, ки ба lead-ҳои ҳамин когорта тааллуқ доранд.",
    "crm.analytics.sources.wonCount": "Бурдашуда",
    "crm.analytics.sources.wonCount.hint": "Deal-ҳои бурдашудаи ҳамин когорта.",
    "crm.analytics.sources.conversionRate": "Конверсия",
    "crm.analytics.sources.conversionRate.hint":
      "Ҳиссаи deal-ҳои бурдашуда нисбат ба lead-ҳои когорта.",
    "crm.analytics.sources.pipelineValue": "Арзиши қубур",
    "crm.analytics.sources.pipelineValue.hint": "Ҷамъи арзиши deal-ҳои кушодаи ҳамин когорта.",
    "crm.analytics.sources.averageDealValue": "Арзиши миёнаи deal",
    "crm.analytics.sources.averageDealValue.hint": "Арзиши миёнаи як deal-и ҳамин когорта.",

    // --- агентҳо ---
    "crm.analytics.agents.title": "Самаранокии агентҳо",
    "crm.analytics.agents.caption": "Агентҳо: сарборӣ, қубур ва натиҷаи давра",
    "crm.analytics.agents.emptyTitle": "Дар доираи шумо агент нест",
    "crm.analytics.agents.emptyHint":
      "Рӯйхати агентҳо аз доираи иҷозати шумо вобаста аст. Барои дидани тамоми ширкат иҷозати мувофиқ лозим аст.",
    "crm.analytics.agents.agent": "Агент",
    "crm.analytics.agents.assignedLeads": "Lead-ҳои таъиншуда",
    "crm.analytics.agents.assignedLeads.hint": "Ҳамаи lead-ҳое, ки ҳоло ба ин агент таъин шудаанд.",
    "crm.analytics.agents.newLeads": "Lead-ҳои нав",
    "crm.analytics.agents.newLeads.hint":
      "Lead-ҳои дар давра сохташуда ва ба ин агент таъиншуда.",
    "crm.analytics.agents.qualifiedLeads": "Тасдиқшуда",
    "crm.analytics.agents.qualifiedLeads.hint":
      "Lead-ҳое, ки ин агент ниёзи онҳоро тасдиқ кардааст.",
    "crm.analytics.agents.activeDeals": "Deal-ҳои кушода",
    "crm.analytics.agents.activeDeals.hint": "Deal-ҳои кушодае, ки ин агент масъули онҳост.",
    "crm.analytics.agents.pipelineValue": "Арзиши қубур",
    "crm.analytics.agents.pipelineValue.hint": "Ҷамъи арзиши deal-ҳои кушодаи ин агент.",
    "crm.analytics.agents.weightedValue": "Арзиши вазндор",
    "crm.analytics.agents.weightedValue.hint": "Арзиши қубур бо назардошти эҳтимоли бастан.",
    "crm.analytics.agents.activitiesCompleted": "Фаъолиятҳои анҷомёфта",
    "crm.analytics.agents.activitiesCompleted.hint": "Фаъолиятҳое, ки дар давра анҷом ёфтаанд.",
    "crm.analytics.agents.overdueActivities": "Фаъолиятҳои гузашта",
    "crm.analytics.agents.overdueActivities.hint":
      "Фаъолиятҳои иҷронашуда, ки вақти онҳо гузаштааст. Ин ҳолати ҳозира аст.",
    "crm.analytics.agents.showingsCompleted": "Намоишҳои анҷомёфта",
    "crm.analytics.agents.showingsCompleted.hint": "Намоишҳое, ки дар давра анҷом ёфтаанд.",
    "crm.analytics.agents.reservationsCreated": "Бандҳои сохташуда",
    "crm.analytics.agents.reservationsCreated.hint": "Бандҳое, ки ин агент дар давра сохтааст.",
    "crm.analytics.agents.reservationsConfirmed": "Бандҳои тасдиқшуда",
    "crm.analytics.agents.reservationsConfirmed.hint": "Бандҳое, ки дар давра тасдиқ шудаанд.",
    "crm.analytics.agents.conversionRate": "Конверсия",
    "crm.analytics.agents.conversionRate.hint":
      "Ҳиссаи deal-ҳои бурдашудаи давра нисбат ба lead-ҳои таъиншудаи ин агент.",
    "crm.analytics.agents.avgFirstResponseHours": "Аввалин вокуниш",
    "crm.analytics.agents.avgFirstResponseHours.hint":
      "Миёнаи соатҳо аз сохта шудани lead то аввалин тамоси агент.",

    // --- фаъолиятҳо ---
    "crm.analytics.activities.title": "Фаъолиятҳо",
    "crm.analytics.activities.caption": "Фаъолиятҳои давра аз рӯи ҳолати ҷорӣ",
    "crm.analytics.activities.emptyTitle": "Дар ин давра фаъолият нест",
    "crm.analytics.activities.emptyHint": "Давраро васеътар кунед ё филтрҳоро суст кунед.",
    "crm.analytics.activities.status": "Ҳолат",
    "crm.analytics.activities.count": "Шумора",
    "crm.analytics.activities.byStatus": "Тақсимот аз рӯи ҳолат",
    "crm.analytics.activities.byStatus.hint":
      "Фаъолиятҳое, ки дар давра сохта шудаанд, аз рӯи ҳолати ҳозираи худ гурӯҳбандӣ шудаанд.",
    "crm.analytics.activities.completedInPeriod": "Анҷомёфта",
    "crm.analytics.activities.completedInPeriod.hint":
      "Фаъолиятҳое, ки санаи анҷоми онҳо дар давра аст.",
    "crm.analytics.activities.overdueNow": "Мӯҳлат гузашт",
    "crm.analytics.activities.overdueNow.hint":
      "Фаъолиятҳои нақшавӣ ё дар ҷараён, ки вақти онҳо гузаштааст. Ин ҳолати ҳозира аст ва ба филтри сана итоат намекунад.",
    "crm.analytics.activities.avgCompletionHours": "Вақти миёнаи иҷро",
    "crm.analytics.activities.avgCompletionHours.hint":
      "Миёнаи соатҳо аз сохта шудани фаъолият то анҷоми он.",

    // --- намоишҳо ---
    "crm.analytics.showings.title": "Намоишҳо",
    "crm.analytics.showings.caption": "Намоишҳои давра аз рӯи ҳолати ҷорӣ",
    "crm.analytics.showings.emptyTitle": "Дар ин давра намоиш нест",
    "crm.analytics.showings.emptyHint": "Давраро васеътар кунед ё филтрҳоро суст кунед.",
    "crm.analytics.showings.status": "Ҳолат",
    "crm.analytics.showings.count": "Шумора",
    "crm.analytics.showings.byStatus": "Тақсимот аз рӯи ҳолат",
    "crm.analytics.showings.byStatus.hint":
      "Намоишҳое, ки оғози таъиншудаи онҳо дар давра аст, аз рӯи ҳолати ҳозираи худ гурӯҳбандӣ шудаанд.",
    "crm.analytics.showings.totalInPeriod": "Ҳамагӣ дар давра",
    "crm.analytics.showings.totalInPeriod.hint": "Ҳамаи намоишҳое, ки оғози онҳо дар давра аст.",
    "crm.analytics.showings.noShowRate": "Ҳиссаи наомадан",
    "crm.analytics.showings.noShowRate.hint":
      "Ҳиссаи намоишҳое, ки мизоҷ наомад, нисбат ба ҳамаи намоишҳои давра.",
    "crm.analytics.showings.completedInPeriod": "Анҷомёфта",
    "crm.analytics.showings.completedInPeriod.hint":
      "Намоишҳое, ки маҳз дар давра ба ҳолати «анҷомёфта» гузаштаанд, новобаста аз санаи таъиншуда.",
    "crm.analytics.showings.upcoming7Days": "7 рӯзи оянда",
    "crm.analytics.showings.upcoming7Days.hint":
      "Намоишҳои пешистода дар ҳафт рӯзи оянда. Ин ҳолати ҳозира аст ва ба филтри сана итоат намекунад.",

    // --- бандҳо ---
    "crm.analytics.reservations.title": "Бандҳои объект",
    "crm.analytics.reservations.currentTitle": "Ҳолати ҳозира",
    "crm.analytics.reservations.currentCaption": "Бандҳои фаъол дар лаҳзаи ҳозира",
    "crm.analytics.reservations.periodTitle": "Натиҷаи давра",
    "crm.analytics.reservations.periodCaption": "Бандҳое, ки дар давра хотима ёфтаанд",
    "crm.analytics.reservations.emptyTitle": "Дар ин давра банд нест",
    "crm.analytics.reservations.emptyHint": "Давраро васеътар кунед ё филтрҳоро суст кунед.",
    "crm.analytics.reservations.activeHolds": "Бандҳои фаъол",
    "crm.analytics.reservations.activeHolds.hint":
      "Бандҳо дар ҳолати банднигоҳдоранда: интизорӣ, фаъол ё тасдиқшуда.",
    "crm.analytics.reservations.expiringSoon": "Мӯҳлаташон ба анҷом",
    "crm.analytics.reservations.expiringSoon.hint":
      "Бандҳои фаъоле, ки дар 24 соати оянда ба анҷом мерасанд.",
    "crm.analytics.reservations.reservedInventoryValue": "Арзиши бандшуда",
    "crm.analytics.reservations.reservedInventoryValue.hint":
      "Ҷамъи нархи объектҳое, ки ҳоло дар банди фаъоланд.",
    "crm.analytics.reservations.confirmed": "Тасдиқшуда",
    "crm.analytics.reservations.confirmed.hint": "Бандҳое, ки дар давра тасдиқ шудаанд.",
    "crm.analytics.reservations.expired": "Мӯҳлат гузашт",
    "crm.analytics.reservations.expired.hint":
      "Бандҳое, ки дар давра бо гузаштани мӯҳлат хотима ёфтаанд.",
    "crm.analytics.reservations.cancelled": "Бекоршуда",
    "crm.analytics.reservations.cancelled.hint": "Бандҳое, ки дар давра бекор карда шудаанд.",
    "crm.analytics.reservations.released": "Озодшуда",
    "crm.analytics.reservations.released.hint":
      "Бандҳое, ки дар давра ихтиёран озод карда шудаанд.",
    "crm.analytics.reservations.avgHoldDurationHours": "Давомнокии миёна",
    "crm.analytics.reservations.avgHoldDurationHours.hint":
      "Миёнаи соатҳо аз оғози банд то хотимаи он барои бандҳои дар давра хотимаёфта.",
    "crm.analytics.reservations.confirmationRate": "Ҳиссаи тасдиқ",
    "crm.analytics.reservations.confirmationRate.hint":
      "Ҳиссаи бандҳои тасдиқшуда нисбат ба ҳамаи бандҳои дар давра хотимаёфта.",
    "crm.analytics.reservations.expiryRate": "Ҳиссаи гузашти мӯҳлат",
    "crm.analytics.reservations.expiryRate.hint":
      "Ҳиссаи бандҳое, ки мӯҳлаташон гузашт, нисбат ба ҳамаи бандҳои дар давра хотимаёфта.",
  },

  ru: {
    // --- страница ---
    "crm.analytics.title": "Аналитика продаж",
    "crm.analytics.subtitle": "Воронка, пайплайн, источники и эффективность команды",
    "crm.analytics.tabsLabel": "Разделы аналитики",
    "crm.analytics.tab.summary": "Сводка",
    "crm.analytics.tab.funnel": "Воронка",
    "crm.analytics.tab.pipeline": "Пайплайн",
    "crm.analytics.tab.sources": "Источники",
    "crm.analytics.tab.agents": "Агенты",
    "crm.analytics.tab.activities": "Активности",
    "crm.analytics.tab.showings": "Показы",
    "crm.analytics.tab.reservations": "Брони",

    // --- охват и период ---
    "crm.analytics.scope": "Охват данных",
    "crm.analytics.scope.own": "Только мои записи",
    "crm.analytics.scope.team": "Мои команды",
    "crm.analytics.scope.company": "Вся компания",
    "crm.analytics.scope.hint":
      "Охват определяет сервер по вашим правам, а не эта страница. Одна и та же метрика в разном охвате даёт разные числа.",
    "crm.analytics.period": "Расчётный период",
    "crm.analytics.period.hint":
      "Если даты не выбраны, сервер берёт последние 90 дней. Здесь показан ДЕЙСТВУЮЩИЙ период.",
    "crm.analytics.timezoneNotice":
      "Даты и время показаны в часовом поясе вашего браузера; сервер считает сутки по часовому поясу проекта.",
    "crm.analytics.snapshotNotice":
      "Метрики с пометкой «сейчас» не подчиняются фильтру дат — они показывают текущее состояние.",
    "crm.analytics.snapshotBadge": "сейчас",
    "crm.analytics.periodBadge": "период",

    // --- фильтры ---
    "crm.analytics.filters.dateFrom": "Дата с",
    "crm.analytics.filters.dateTo": "Дата по",
    "crm.analytics.filters.project": "Проект",
    "crm.analytics.filters.building": "Здание",
    "crm.analytics.filters.salesTeam": "Команда продаж",
    "crm.analytics.filters.agent": "Агент",
    "crm.analytics.filters.source": "Источник лида",
    "crm.analytics.filters.stage": "Стадия пайплайна",
    "crm.analytics.filters.buildingHint": "Сначала выберите проект, чтобы сузить список зданий.",
    "crm.analytics.filters.dateRangeInvalid": "Дата начала не может быть позже даты окончания.",
    "crm.analytics.filters.optionsFailed":
      "Списки фильтров не загрузились — можно повторить попытку.",

    // --- таблица и диаграмма ---
    "crm.analytics.table.metric": "Метрика",
    "crm.analytics.table.value": "Значение",
    "crm.analytics.table.share": "Доля",
    "crm.analytics.chartAlternative": "Данные диаграммы полностью повторены в таблице ниже.",
    "crm.analytics.noData": "нет данных",
    "crm.analytics.emptyTitle": "За этот период данных нет",
    "crm.analytics.emptyHint": "Расширьте период или ослабьте фильтры.",
    "crm.analytics.definitionLabel": "Определение",
    "crm.analytics.unit.days": "дн.",
    "crm.analytics.unit.hours": "ч",
    "crm.analytics.total": "Итого",

    // --- сводка ---
    "crm.analytics.summary.title": "Ключевые цифры",
    "crm.analytics.summary.newLeads": "Новые лиды",
    "crm.analytics.summary.newLeads.hint": "Лиды, созданные в выбранном периоде.",
    "crm.analytics.summary.unassignedLeads": "Без ответственного",
    "crm.analytics.summary.unassignedLeads.hint":
      "Открытые лиды, ещё не назначенные ни на одного агента. Видны только в охвате всей компании.",
    "crm.analytics.summary.hotLeads": "Горячие лиды",
    "crm.analytics.summary.hotLeads.hint": "Открытые лиды с температурой «горячий».",
    "crm.analytics.summary.overdueFollowups": "Просроченные касания",
    "crm.analytics.summary.overdueFollowups.hint":
      "Открытые лиды, у которых дата следующего касания уже прошла.",
    "crm.analytics.summary.todayActivities": "Активности сегодня",
    "crm.analytics.summary.todayActivities.hint":
      "Активности, начало которых приходится на текущие сутки часового пояса проекта.",
    "crm.analytics.summary.todayShowings": "Показы сегодня",
    "crm.analytics.summary.todayShowings.hint":
      "Показы, начало которых приходится на текущие сутки часового пояса проекта.",
    "crm.analytics.summary.activeHolds": "Активные брони",
    "crm.analytics.summary.activeHolds.hint":
      "Брони в удерживающем статусе: ожидание, активна или подтверждена.",
    "crm.analytics.summary.expiringHolds": "Истекают",
    "crm.analytics.summary.expiringHolds.hint":
      "Активные брони, срок которых истекает в ближайшие 24 часа.",
    "crm.analytics.summary.pipelineValue": "Сумма пайплайна",
    "crm.analytics.summary.pipelineValue.hint": "Сумма оценочной стоимости всех открытых сделок.",
    "crm.analytics.summary.weightedPipelineValue": "Взвешенная сумма",
    "crm.analytics.summary.weightedPipelineValue.hint":
      "Та же сумма, но каждая сделка умножена на свою вероятность закрытия.",
    "crm.analytics.summary.wonThisPeriod": "Выиграно за период",
    "crm.analytics.summary.wonThisPeriod.hint": "Сделки, дата выигрыша которых попадает в период.",
    "crm.analytics.summary.conversionRate": "Конверсия",
    "crm.analytics.summary.conversionRate.hint":
      "Доля выигранных сделок периода к новым лидам того же периода.",

    // --- воронка ---
    "crm.analytics.funnel.title": "Воронка продаж",
    "crm.analytics.funnel.caption": "Шаги воронки: количество, конверсия и отток",
    "crm.analytics.funnel.emptyTitle": "Воронка пуста",
    "crm.analytics.funnel.emptyHint":
      "Воронка считается по таблицам истории статусов. Если в базе ещё нет ни одного перехода, все шаги останутся нулевыми — это не ошибка.",
    "crm.analytics.funnel.step": "Шаг",
    "crm.analytics.funnel.count": "Количество",
    "crm.analytics.funnel.count.hint":
      "Число уникальных объектов, дошедших до этого шага в периоде.",
    "crm.analytics.funnel.conversionFromPrevious": "От предыдущего шага",
    "crm.analytics.funnel.conversionFromPrevious.hint":
      "Доля объектов этого шага относительно непосредственно предыдущего.",
    "crm.analytics.funnel.conversionFromStart": "От первого шага",
    "crm.analytics.funnel.conversionFromStart.hint":
      "Доля объектов этого шага относительно первого шага воронки.",
    "crm.analytics.funnel.dropOff": "Отток",
    "crm.analytics.funnel.dropOff.hint":
      "Разница в количестве с предыдущим шагом. Отрицательное значение означает возврат объектов.",
    "crm.analytics.funnel.avgTransitionDays": "Среднее время перехода",
    "crm.analytics.funnel.avgTransitionDays.hint":
      "Среднее число дней от первого достижения предыдущего шага до первого достижения этого.",
    "crm.analytics.funnel.step.lead_created": "Лид создан",
    "crm.analytics.funnel.step.contacted": "Состоялся контакт",
    "crm.analytics.funnel.step.qualified": "Квалифицирован",
    "crm.analytics.funnel.step.opportunity_created": "Сделка создана",
    "crm.analytics.funnel.step.showing": "Показ",
    "crm.analytics.funnel.step.reservation": "Бронь объекта",
    "crm.analytics.funnel.step.ready_for_contract": "Готов к договору",
    "crm.analytics.funnel.step.won": "Выигрыш",
    "crm.analytics.funnel.step.unknown": "Неизвестный шаг",

    // --- пайплайн ---
    "crm.analytics.pipeline.title": "Пайплайн по стадиям",
    "crm.analytics.pipeline.caption": "Открытые стадии пайплайна: количество, сумма и старение",
    "crm.analytics.pipeline.emptyTitle": "В пайплайне нет открытых сделок",
    "crm.analytics.pipeline.emptyHint":
      "Показаны только незакрывающие стадии. Ослабьте фильтры или создайте новую сделку.",
    "crm.analytics.pipeline.stage": "Стадия",
    "crm.analytics.pipeline.dealCount": "Сделки",
    "crm.analytics.pipeline.dealCount.hint": "Число открытых сделок на этой стадии.",
    "crm.analytics.pipeline.totalValue": "Общая сумма",
    "crm.analytics.pipeline.totalValue.hint": "Сумма оценочной стоимости открытых сделок стадии.",
    "crm.analytics.pipeline.weightedValue": "Взвешенная сумма",
    "crm.analytics.pipeline.weightedValue.hint":
      "Сумма, где каждая сделка умножена на свою вероятность закрытия.",
    "crm.analytics.pipeline.averageValue": "Средняя сумма",
    "crm.analytics.pipeline.averageValue.hint": "Средняя стоимость одной сделки на этой стадии.",
    "crm.analytics.pipeline.averageAgeDays": "Средний возраст",
    "crm.analytics.pipeline.averageAgeDays.hint":
      "Среднее число дней, которое сделка стоит на стадии.",
    "crm.analytics.pipeline.staleCount": "Застойные",
    "crm.analytics.pipeline.staleCount.hint":
      "Открытые сделки, у которых просрочен следующий шаг или давно не было движения.",
    "crm.analytics.pipeline.expectedCloseValue": "Ожидаемое закрытие",
    "crm.analytics.pipeline.expectedCloseValue.hint":
      "Сумма сделок, ожидаемая дата закрытия которых попадает в период фильтра.",
    "crm.analytics.pipeline.staleDays": "Порог застоя, дней",
    "crm.analytics.pipeline.staleDefinition": "Определение «застойной» сделки",

    // --- источники ---
    "crm.analytics.sources.title": "Эффективность источников",
    "crm.analytics.sources.caption": "Источники лидов: когорта, конверсия и сумма пайплайна",
    "crm.analytics.sources.emptyTitle": "За период нет лидов ни из одного источника",
    "crm.analytics.sources.emptyHint": "Расширьте период или ослабьте фильтры.",
    "crm.analytics.sources.cohortNotice":
      "Все столбцы считаются по ОДНОЙ когорте: лиды, созданные в периоде. Сделки и брони привязаны к источнику через свой лид.",
    "crm.analytics.sources.source": "Источник",
    "crm.analytics.sources.unknown": "Без источника",
    "crm.analytics.sources.unknown.hint": "Лиды, у которых источник не указан.",
    "crm.analytics.sources.leadCount": "Лиды",
    "crm.analytics.sources.leadCount.hint": "Лиды, созданные в периоде из этого источника.",
    "crm.analytics.sources.qualifiedCount": "Квалифицированы",
    "crm.analytics.sources.qualifiedCount.hint": "Лиды когорты, потребность которых подтверждена.",
    "crm.analytics.sources.opportunityCount": "Сделки",
    "crm.analytics.sources.opportunityCount.hint": "Сделки, созданные из лидов этой же когорты.",
    "crm.analytics.sources.reservationCount": "Брони",
    "crm.analytics.sources.reservationCount.hint": "Брони, относящиеся к лидам этой же когорты.",
    "crm.analytics.sources.wonCount": "Выиграно",
    "crm.analytics.sources.wonCount.hint": "Выигранные сделки этой же когорты.",
    "crm.analytics.sources.conversionRate": "Конверсия",
    "crm.analytics.sources.conversionRate.hint": "Доля выигранных сделок к лидам когорты.",
    "crm.analytics.sources.pipelineValue": "Сумма пайплайна",
    "crm.analytics.sources.pipelineValue.hint": "Сумма открытых сделок этой же когорты.",
    "crm.analytics.sources.averageDealValue": "Средняя сумма сделки",
    "crm.analytics.sources.averageDealValue.hint": "Средняя стоимость одной сделки этой когорты.",

    // --- агенты ---
    "crm.analytics.agents.title": "Эффективность агентов",
    "crm.analytics.agents.caption": "Агенты: нагрузка, пайплайн и результат периода",
    "crm.analytics.agents.emptyTitle": "В вашем охвате нет агентов",
    "crm.analytics.agents.emptyHint":
      "Список агентов зависит от охвата ваших прав. Чтобы видеть всю компанию, нужно соответствующее право.",
    "crm.analytics.agents.agent": "Агент",
    "crm.analytics.agents.assignedLeads": "Назначенные лиды",
    "crm.analytics.agents.assignedLeads.hint": "Все лиды, назначенные на этого агента сейчас.",
    "crm.analytics.agents.newLeads": "Новые лиды",
    "crm.analytics.agents.newLeads.hint": "Лиды, созданные в периоде и назначенные этому агенту.",
    "crm.analytics.agents.qualifiedLeads": "Квалифицированы",
    "crm.analytics.agents.qualifiedLeads.hint": "Лиды, потребность которых подтвердил этот агент.",
    "crm.analytics.agents.activeDeals": "Открытые сделки",
    "crm.analytics.agents.activeDeals.hint": "Открытые сделки, за которые отвечает этот агент.",
    "crm.analytics.agents.pipelineValue": "Сумма пайплайна",
    "crm.analytics.agents.pipelineValue.hint": "Сумма открытых сделок этого агента.",
    "crm.analytics.agents.weightedValue": "Взвешенная сумма",
    "crm.analytics.agents.weightedValue.hint": "Сумма пайплайна с учётом вероятности закрытия.",
    "crm.analytics.agents.activitiesCompleted": "Завершённые активности",
    "crm.analytics.agents.activitiesCompleted.hint": "Активности, завершённые в периоде.",
    "crm.analytics.agents.overdueActivities": "Просроченные активности",
    "crm.analytics.agents.overdueActivities.hint":
      "Незавершённые активности, время которых прошло. Это текущее состояние.",
    "crm.analytics.agents.showingsCompleted": "Завершённые показы",
    "crm.analytics.agents.showingsCompleted.hint": "Показы, завершённые в периоде.",
    "crm.analytics.agents.reservationsCreated": "Созданные брони",
    "crm.analytics.agents.reservationsCreated.hint": "Брони, созданные этим агентом в периоде.",
    "crm.analytics.agents.reservationsConfirmed": "Подтверждённые брони",
    "crm.analytics.agents.reservationsConfirmed.hint": "Брони, подтверждённые в периоде.",
    "crm.analytics.agents.conversionRate": "Конверсия",
    "crm.analytics.agents.conversionRate.hint":
      "Доля выигранных за период сделок к назначенным лидам этого агента.",
    "crm.analytics.agents.avgFirstResponseHours": "Первый отклик",
    "crm.analytics.agents.avgFirstResponseHours.hint":
      "Среднее число часов от создания лида до первого контакта агента.",

    // --- активности ---
    "crm.analytics.activities.title": "Активности",
    "crm.analytics.activities.caption": "Активности периода по текущему статусу",
    "crm.analytics.activities.emptyTitle": "За этот период активностей нет",
    "crm.analytics.activities.emptyHint": "Расширьте период или ослабьте фильтры.",
    "crm.analytics.activities.status": "Статус",
    "crm.analytics.activities.count": "Количество",
    "crm.analytics.activities.byStatus": "Распределение по статусам",
    "crm.analytics.activities.byStatus.hint":
      "Активности, созданные в периоде, сгруппированы по своему текущему статусу.",
    "crm.analytics.activities.completedInPeriod": "Завершено",
    "crm.analytics.activities.completedInPeriod.hint":
      "Активности, дата завершения которых в периоде.",
    "crm.analytics.activities.overdueNow": "Просрочено",
    "crm.analytics.activities.overdueNow.hint":
      "Запланированные или выполняемые активности, время которых прошло. Это текущее состояние, фильтру дат не подчиняется.",
    "crm.analytics.activities.avgCompletionHours": "Среднее время выполнения",
    "crm.analytics.activities.avgCompletionHours.hint":
      "Среднее число часов от создания активности до её завершения.",

    // --- показы ---
    "crm.analytics.showings.title": "Показы",
    "crm.analytics.showings.caption": "Показы периода по текущему статусу",
    "crm.analytics.showings.emptyTitle": "За этот период показов нет",
    "crm.analytics.showings.emptyHint": "Расширьте период или ослабьте фильтры.",
    "crm.analytics.showings.status": "Статус",
    "crm.analytics.showings.count": "Количество",
    "crm.analytics.showings.byStatus": "Распределение по статусам",
    "crm.analytics.showings.byStatus.hint":
      "Показы, назначенное начало которых попадает в период, сгруппированы по текущему статусу.",
    "crm.analytics.showings.totalInPeriod": "Всего за период",
    "crm.analytics.showings.totalInPeriod.hint": "Все показы, начало которых попадает в период.",
    "crm.analytics.showings.noShowRate": "Доля неявок",
    "crm.analytics.showings.noShowRate.hint":
      "Доля показов, на которые клиент не пришёл, ко всем показам периода.",
    "crm.analytics.showings.completedInPeriod": "Завершено",
    "crm.analytics.showings.completedInPeriod.hint":
      "Показы, которые именно в периоде перешли в статус «завершён», независимо от назначенной даты.",
    "crm.analytics.showings.upcoming7Days": "Ближайшие 7 дней",
    "crm.analytics.showings.upcoming7Days.hint":
      "Предстоящие показы на ближайшие семь дней. Это текущее состояние, фильтру дат не подчиняется.",

    // --- брони ---
    "crm.analytics.reservations.title": "Брони объектов",
    "crm.analytics.reservations.currentTitle": "Текущее состояние",
    "crm.analytics.reservations.currentCaption": "Активные брони на текущий момент",
    "crm.analytics.reservations.periodTitle": "Результат периода",
    "crm.analytics.reservations.periodCaption": "Брони, завершившиеся в периоде",
    "crm.analytics.reservations.emptyTitle": "За этот период броней нет",
    "crm.analytics.reservations.emptyHint": "Расширьте период или ослабьте фильтры.",
    "crm.analytics.reservations.activeHolds": "Активные брони",
    "crm.analytics.reservations.activeHolds.hint":
      "Брони в удерживающем статусе: ожидание, активна или подтверждена.",
    "crm.analytics.reservations.expiringSoon": "Истекают",
    "crm.analytics.reservations.expiringSoon.hint":
      "Активные брони, срок которых истекает в ближайшие 24 часа.",
    "crm.analytics.reservations.reservedInventoryValue": "Сумма забронированного",
    "crm.analytics.reservations.reservedInventoryValue.hint":
      "Сумма стоимости объектов, находящихся в активной броне.",
    "crm.analytics.reservations.confirmed": "Подтверждено",
    "crm.analytics.reservations.confirmed.hint": "Брони, подтверждённые в периоде.",
    "crm.analytics.reservations.expired": "Истекло",
    "crm.analytics.reservations.expired.hint": "Брони, завершившиеся в периоде по истечении срока.",
    "crm.analytics.reservations.cancelled": "Отменено",
    "crm.analytics.reservations.cancelled.hint": "Брони, отменённые в периоде.",
    "crm.analytics.reservations.released": "Освобождено",
    "crm.analytics.reservations.released.hint": "Брони, добровольно освобождённые в периоде.",
    "crm.analytics.reservations.avgHoldDurationHours": "Средняя длительность",
    "crm.analytics.reservations.avgHoldDurationHours.hint":
      "Среднее число часов от начала брони до её завершения для завершившихся в периоде броней.",
    "crm.analytics.reservations.confirmationRate": "Доля подтверждений",
    "crm.analytics.reservations.confirmationRate.hint":
      "Доля подтверждённых броней ко всем завершившимся в периоде броням.",
    "crm.analytics.reservations.expiryRate": "Доля истечений",
    "crm.analytics.reservations.expiryRate.hint":
      "Доля броней с истёкшим сроком ко всем завершившимся в периоде броням.",
  },

  en: {
    // --- page ---
    "crm.analytics.title": "Sales analytics",
    "crm.analytics.subtitle": "Funnel, pipeline, sources and team performance",
    "crm.analytics.tabsLabel": "Analytics sections",
    "crm.analytics.tab.summary": "Summary",
    "crm.analytics.tab.funnel": "Funnel",
    "crm.analytics.tab.pipeline": "Pipeline",
    "crm.analytics.tab.sources": "Sources",
    "crm.analytics.tab.agents": "Agents",
    "crm.analytics.tab.activities": "Activities",
    "crm.analytics.tab.showings": "Showings",
    "crm.analytics.tab.reservations": "Reservations",

    // --- scope and period ---
    "crm.analytics.scope": "Data scope",
    "crm.analytics.scope.own": "My records only",
    "crm.analytics.scope.team": "My teams",
    "crm.analytics.scope.company": "Whole company",
    "crm.analytics.scope.hint":
      "The scope is decided by the server from your permissions, not by this page. The same metric returns different numbers in different scopes.",
    "crm.analytics.period": "Reporting period",
    "crm.analytics.period.hint":
      "When no dates are chosen the server uses the last 90 days. The EFFECTIVE period is shown here.",
    "crm.analytics.timezoneNotice":
      "Dates and times are shown in your browser time zone; the server counts days in the project time zone.",
    "crm.analytics.snapshotNotice":
      "Metrics marked as “now” ignore the date filter — they show the current state.",
    "crm.analytics.snapshotBadge": "now",
    "crm.analytics.periodBadge": "period",

    // --- filters ---
    "crm.analytics.filters.dateFrom": "Date from",
    "crm.analytics.filters.dateTo": "Date to",
    "crm.analytics.filters.project": "Project",
    "crm.analytics.filters.building": "Building",
    "crm.analytics.filters.salesTeam": "Sales team",
    "crm.analytics.filters.agent": "Agent",
    "crm.analytics.filters.source": "Lead source",
    "crm.analytics.filters.stage": "Pipeline stage",
    "crm.analytics.filters.buildingHint": "Pick a project first to narrow the building list.",
    "crm.analytics.filters.dateRangeInvalid": "The start date cannot be later than the end date.",
    "crm.analytics.filters.optionsFailed": "Filter lists failed to load — you can try again.",

    // --- table and chart ---
    "crm.analytics.table.metric": "Metric",
    "crm.analytics.table.value": "Value",
    "crm.analytics.table.share": "Share",
    "crm.analytics.chartAlternative": "The chart data is repeated in full in the table below.",
    "crm.analytics.noData": "no data",
    "crm.analytics.emptyTitle": "No data for this period",
    "crm.analytics.emptyHint": "Widen the period or relax the filters.",
    "crm.analytics.definitionLabel": "Definition",
    "crm.analytics.unit.days": "d",
    "crm.analytics.unit.hours": "h",
    "crm.analytics.total": "Total",

    // --- summary ---
    "crm.analytics.summary.title": "Key numbers",
    "crm.analytics.summary.newLeads": "New leads",
    "crm.analytics.summary.newLeads.hint": "Leads created within the selected period.",
    "crm.analytics.summary.unassignedLeads": "Unassigned",
    "crm.analytics.summary.unassignedLeads.hint":
      "Open leads not yet assigned to any agent. Visible only in the company-wide scope.",
    "crm.analytics.summary.hotLeads": "Hot leads",
    "crm.analytics.summary.hotLeads.hint": "Open leads with the “hot” temperature.",
    "crm.analytics.summary.overdueFollowups": "Overdue follow-ups",
    "crm.analytics.summary.overdueFollowups.hint":
      "Open leads whose next follow-up date has already passed.",
    "crm.analytics.summary.todayActivities": "Activities today",
    "crm.analytics.summary.todayActivities.hint":
      "Activities starting within the current day of the project time zone.",
    "crm.analytics.summary.todayShowings": "Showings today",
    "crm.analytics.summary.todayShowings.hint":
      "Showings starting within the current day of the project time zone.",
    "crm.analytics.summary.activeHolds": "Active holds",
    "crm.analytics.summary.activeHolds.hint":
      "Reservations in a holding status: pending, active or confirmed.",
    "crm.analytics.summary.expiringHolds": "Expiring holds",
    "crm.analytics.summary.expiringHolds.hint": "Active holds expiring within the next 24 hours.",
    "crm.analytics.summary.pipelineValue": "Pipeline value",
    "crm.analytics.summary.pipelineValue.hint": "Sum of the estimated value of all open deals.",
    "crm.analytics.summary.weightedPipelineValue": "Weighted value",
    "crm.analytics.summary.weightedPipelineValue.hint":
      "The same sum with every deal multiplied by its own close probability.",
    "crm.analytics.summary.wonThisPeriod": "Won in period",
    "crm.analytics.summary.wonThisPeriod.hint": "Deals whose win date falls within the period.",
    "crm.analytics.summary.conversionRate": "Conversion",
    "crm.analytics.summary.conversionRate.hint":
      "Share of deals won in the period against new leads of the same period.",

    // --- funnel ---
    "crm.analytics.funnel.title": "Sales funnel",
    "crm.analytics.funnel.caption": "Funnel steps: counts, conversion and drop-off",
    "crm.analytics.funnel.emptyTitle": "The funnel is empty",
    "crm.analytics.funnel.emptyHint":
      "The funnel is computed from status history tables. If the database holds no status transitions yet, every step stays at zero — this is not a defect.",
    "crm.analytics.funnel.step": "Step",
    "crm.analytics.funnel.count": "Count",
    "crm.analytics.funnel.count.hint":
      "Number of distinct subjects that reached this step in the period.",
    "crm.analytics.funnel.conversionFromPrevious": "From previous step",
    "crm.analytics.funnel.conversionFromPrevious.hint":
      "Share of subjects at this step relative to the immediately previous one.",
    "crm.analytics.funnel.conversionFromStart": "From first step",
    "crm.analytics.funnel.conversionFromStart.hint":
      "Share of subjects at this step relative to the first step of the funnel.",
    "crm.analytics.funnel.dropOff": "Drop-off",
    "crm.analytics.funnel.dropOff.hint":
      "Count difference against the previous step. A negative value means subjects came back.",
    "crm.analytics.funnel.avgTransitionDays": "Average transition time",
    "crm.analytics.funnel.avgTransitionDays.hint":
      "Average days from first reaching the previous step to first reaching this one.",
    "crm.analytics.funnel.step.lead_created": "Lead created",
    "crm.analytics.funnel.step.contacted": "Contacted",
    "crm.analytics.funnel.step.qualified": "Qualified",
    "crm.analytics.funnel.step.opportunity_created": "Deal created",
    "crm.analytics.funnel.step.showing": "Showing",
    "crm.analytics.funnel.step.reservation": "Unit reserved",
    "crm.analytics.funnel.step.ready_for_contract": "Ready for contract",
    "crm.analytics.funnel.step.won": "Won",
    "crm.analytics.funnel.step.unknown": "Unknown step",

    // --- pipeline ---
    "crm.analytics.pipeline.title": "Pipeline by stage",
    "crm.analytics.pipeline.caption": "Open pipeline stages: counts, value and ageing",
    "crm.analytics.pipeline.emptyTitle": "No open deals in the pipeline",
    "crm.analytics.pipeline.emptyHint":
      "Only non-closing stages are listed. Relax the filters or create a new deal.",
    "crm.analytics.pipeline.stage": "Stage",
    "crm.analytics.pipeline.dealCount": "Deals",
    "crm.analytics.pipeline.dealCount.hint": "Number of open deals in this stage.",
    "crm.analytics.pipeline.totalValue": "Total value",
    "crm.analytics.pipeline.totalValue.hint": "Sum of the estimated value of the open deals.",
    "crm.analytics.pipeline.weightedValue": "Weighted value",
    "crm.analytics.pipeline.weightedValue.hint":
      "The sum with every deal multiplied by its own close probability.",
    "crm.analytics.pipeline.averageValue": "Average value",
    "crm.analytics.pipeline.averageValue.hint": "Average value of a single deal in this stage.",
    "crm.analytics.pipeline.averageAgeDays": "Average age",
    "crm.analytics.pipeline.averageAgeDays.hint": "Average number of days a deal sits in this stage.",
    "crm.analytics.pipeline.staleCount": "Stale",
    "crm.analytics.pipeline.staleCount.hint":
      "Open deals whose next action is overdue or which have not moved for a long time.",
    "crm.analytics.pipeline.expectedCloseValue": "Expected close",
    "crm.analytics.pipeline.expectedCloseValue.hint":
      "Sum of deals whose expected close date falls within the filter period.",
    "crm.analytics.pipeline.staleDays": "Stale threshold, days",
    "crm.analytics.pipeline.staleDefinition": "Definition of a stale deal",

    // --- sources ---
    "crm.analytics.sources.title": "Source performance",
    "crm.analytics.sources.caption": "Lead sources: cohort, conversion and pipeline value",
    "crm.analytics.sources.emptyTitle": "No leads from any source in this period",
    "crm.analytics.sources.emptyHint": "Widen the period or relax the filters.",
    "crm.analytics.sources.cohortNotice":
      "Every column comes from ONE cohort: leads created within the period. Deals and reservations attach to a source through their own lead.",
    "crm.analytics.sources.source": "Source",
    "crm.analytics.sources.unknown": "No source",
    "crm.analytics.sources.unknown.hint": "Leads with no source recorded.",
    "crm.analytics.sources.leadCount": "Leads",
    "crm.analytics.sources.leadCount.hint": "Leads created in the period from this source.",
    "crm.analytics.sources.qualifiedCount": "Qualified",
    "crm.analytics.sources.qualifiedCount.hint": "Cohort leads whose need has been qualified.",
    "crm.analytics.sources.opportunityCount": "Deals",
    "crm.analytics.sources.opportunityCount.hint": "Deals created from leads of the same cohort.",
    "crm.analytics.sources.reservationCount": "Reservations",
    "crm.analytics.sources.reservationCount.hint":
      "Reservations belonging to leads of the same cohort.",
    "crm.analytics.sources.wonCount": "Won",
    "crm.analytics.sources.wonCount.hint": "Won deals of the same cohort.",
    "crm.analytics.sources.conversionRate": "Conversion",
    "crm.analytics.sources.conversionRate.hint": "Share of won deals against the cohort's leads.",
    "crm.analytics.sources.pipelineValue": "Pipeline value",
    "crm.analytics.sources.pipelineValue.hint": "Sum of the cohort's open deals.",
    "crm.analytics.sources.averageDealValue": "Average deal value",
    "crm.analytics.sources.averageDealValue.hint": "Average value of a single deal in this cohort.",

    // --- agents ---
    "crm.analytics.agents.title": "Agent performance",
    "crm.analytics.agents.caption": "Agents: workload, pipeline and period result",
    "crm.analytics.agents.emptyTitle": "No agents in your scope",
    "crm.analytics.agents.emptyHint":
      "The agent list follows the scope of your permissions. Seeing the whole company requires the matching permission.",
    "crm.analytics.agents.agent": "Agent",
    "crm.analytics.agents.assignedLeads": "Assigned leads",
    "crm.analytics.agents.assignedLeads.hint": "All leads currently assigned to this agent.",
    "crm.analytics.agents.newLeads": "New leads",
    "crm.analytics.agents.newLeads.hint": "Leads created in the period and assigned to this agent.",
    "crm.analytics.agents.qualifiedLeads": "Qualified",
    "crm.analytics.agents.qualifiedLeads.hint": "Leads this agent has qualified.",
    "crm.analytics.agents.activeDeals": "Open deals",
    "crm.analytics.agents.activeDeals.hint": "Open deals this agent is responsible for.",
    "crm.analytics.agents.pipelineValue": "Pipeline value",
    "crm.analytics.agents.pipelineValue.hint": "Sum of this agent's open deals.",
    "crm.analytics.agents.weightedValue": "Weighted value",
    "crm.analytics.agents.weightedValue.hint": "Pipeline value adjusted by close probability.",
    "crm.analytics.agents.activitiesCompleted": "Activities completed",
    "crm.analytics.agents.activitiesCompleted.hint": "Activities completed within the period.",
    "crm.analytics.agents.overdueActivities": "Overdue activities",
    "crm.analytics.agents.overdueActivities.hint":
      "Unfinished activities whose time has passed. This is the current state.",
    "crm.analytics.agents.showingsCompleted": "Showings completed",
    "crm.analytics.agents.showingsCompleted.hint": "Showings completed within the period.",
    "crm.analytics.agents.reservationsCreated": "Reservations created",
    "crm.analytics.agents.reservationsCreated.hint": "Reservations this agent created in the period.",
    "crm.analytics.agents.reservationsConfirmed": "Reservations confirmed",
    "crm.analytics.agents.reservationsConfirmed.hint": "Reservations confirmed within the period.",
    "crm.analytics.agents.conversionRate": "Conversion",
    "crm.analytics.agents.conversionRate.hint":
      "Share of deals won in the period against this agent's assigned leads.",
    "crm.analytics.agents.avgFirstResponseHours": "First response",
    "crm.analytics.agents.avgFirstResponseHours.hint":
      "Average hours from lead creation to the agent's first contact.",

    // --- activities ---
    "crm.analytics.activities.title": "Activities",
    "crm.analytics.activities.caption": "Period activities by current status",
    "crm.analytics.activities.emptyTitle": "No activities in this period",
    "crm.analytics.activities.emptyHint": "Widen the period or relax the filters.",
    "crm.analytics.activities.status": "Status",
    "crm.analytics.activities.count": "Count",
    "crm.analytics.activities.byStatus": "Breakdown by status",
    "crm.analytics.activities.byStatus.hint":
      "Activities created in the period, grouped by their current status.",
    "crm.analytics.activities.completedInPeriod": "Completed",
    "crm.analytics.activities.completedInPeriod.hint":
      "Activities whose completion date is in the period.",
    "crm.analytics.activities.overdueNow": "Overdue",
    "crm.analytics.activities.overdueNow.hint":
      "Planned or in-progress activities whose time has passed. This is the current state and ignores the date filter.",
    "crm.analytics.activities.avgCompletionHours": "Average completion time",
    "crm.analytics.activities.avgCompletionHours.hint":
      "Average hours from creating an activity to completing it.",

    // --- showings ---
    "crm.analytics.showings.title": "Showings",
    "crm.analytics.showings.caption": "Period showings by current status",
    "crm.analytics.showings.emptyTitle": "No showings in this period",
    "crm.analytics.showings.emptyHint": "Widen the period or relax the filters.",
    "crm.analytics.showings.status": "Status",
    "crm.analytics.showings.count": "Count",
    "crm.analytics.showings.byStatus": "Breakdown by status",
    "crm.analytics.showings.byStatus.hint":
      "Showings whose scheduled start falls in the period, grouped by their current status.",
    "crm.analytics.showings.totalInPeriod": "Total in period",
    "crm.analytics.showings.totalInPeriod.hint": "All showings whose start falls within the period.",
    "crm.analytics.showings.noShowRate": "No-show rate",
    "crm.analytics.showings.noShowRate.hint":
      "Share of showings the client did not attend against all showings of the period.",
    "crm.analytics.showings.completedInPeriod": "Completed",
    "crm.analytics.showings.completedInPeriod.hint":
      "Showings that moved to the “completed” status inside the period, regardless of the scheduled date.",
    "crm.analytics.showings.upcoming7Days": "Next 7 days",
    "crm.analytics.showings.upcoming7Days.hint":
      "Upcoming showings in the next seven days. This is the current state and ignores the date filter.",

    // --- reservations ---
    "crm.analytics.reservations.title": "Unit reservations",
    "crm.analytics.reservations.currentTitle": "Current state",
    "crm.analytics.reservations.currentCaption": "Active holds as of now",
    "crm.analytics.reservations.periodTitle": "Period result",
    "crm.analytics.reservations.periodCaption": "Reservations that ended within the period",
    "crm.analytics.reservations.emptyTitle": "No reservations in this period",
    "crm.analytics.reservations.emptyHint": "Widen the period or relax the filters.",
    "crm.analytics.reservations.activeHolds": "Active holds",
    "crm.analytics.reservations.activeHolds.hint":
      "Reservations in a holding status: pending, active or confirmed.",
    "crm.analytics.reservations.expiringSoon": "Expiring soon",
    "crm.analytics.reservations.expiringSoon.hint": "Active holds expiring within the next 24 hours.",
    "crm.analytics.reservations.reservedInventoryValue": "Reserved value",
    "crm.analytics.reservations.reservedInventoryValue.hint":
      "Sum of the price of units currently held under an active reservation.",
    "crm.analytics.reservations.confirmed": "Confirmed",
    "crm.analytics.reservations.confirmed.hint": "Reservations confirmed within the period.",
    "crm.analytics.reservations.expired": "Expired",
    "crm.analytics.reservations.expired.hint": "Reservations that ended in the period by expiry.",
    "crm.analytics.reservations.cancelled": "Cancelled",
    "crm.analytics.reservations.cancelled.hint": "Reservations cancelled within the period.",
    "crm.analytics.reservations.released": "Released",
    "crm.analytics.reservations.released.hint": "Reservations voluntarily released within the period.",
    "crm.analytics.reservations.avgHoldDurationHours": "Average duration",
    "crm.analytics.reservations.avgHoldDurationHours.hint":
      "Average hours from hold start to hold end for reservations that ended in the period.",
    "crm.analytics.reservations.confirmationRate": "Confirmation rate",
    "crm.analytics.reservations.confirmationRate.hint":
      "Share of confirmed reservations against all reservations that ended in the period.",
    "crm.analytics.reservations.expiryRate": "Expiry rate",
    "crm.analytics.reservations.expiryRate.hint":
      "Share of expired reservations against all reservations that ended in the period.",
  },
};
