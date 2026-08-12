// Матни бастаи баррасии ҳафтагӣ (Phase 10.9 — §84).
//
// Ду гурӯҳи калид дар ЯК префикс (`executive.review.`):
//   * `executive.review.section.<код>` — номи нӯҳ бахши `REVIEW_SECTIONS`;
//   * `executive.review.<коди қоида>` — матни ҳар банди ҷамъбаст. Backend
//     онро ХУДАШ месозад (`reason_key = f"executive.review.{rule['code']}"`).
//
// *** ЧАРО МАТНИ ҶАМЪБАСТ РАҚАМ НАДОРАД ***
// Тести parity ҳар `{name}`-ро сурх мекунад ва тартиби калимаҳо дар се забон
// фарқ мекунад. Рақам дар паҳлӯи матн ҳамчун унсури ҶУДО render мешавад
// (`value` ва `threshold`-и худи ҷавоб), бинобар ин ҳеҷ ҷумлаи «нимкора»
// пайдо намешавад.
//
// *** БАХШИ `null` ***
// «Дастрасӣ нест» матни МАХСУС дорад ва бо «маълумот нест» омехта намешавад:
// якум маънои «шумо инро намебинед», дуюм — «чизе набуд».

import type { ExecutiveNamespace } from "./types";

export const review: ExecutiveNamespace = {
  tg: {
    "executive.review.title": "Баррасии ҳафтагӣ",
    "executive.review.subtitle":
      "Бастаи сохторӣ барои ҷаласа: нӯҳ бахш бо тартиби собит ва ҷамъбасти қоидавӣ",
    "executive.review.print": "Чоп",
    "executive.review.printHint":
      "Чоп дар браузер иҷро мешавад — ҳамон шрифтҳое, ки шумо аллакай доред. Формати PDF дар система нест.",
    "executive.review.generatedAt": "Сохта шуд",
    "executive.review.period": "Давра",
    "executive.review.summary": "Ҷамъбасти қоидавӣ",
    "executive.review.summaryHint":
      "Ҳар банд аз ҳадди номдори система меояд. Ҳеҷ AI ва ҳеҷ матни озод нест — рақами воридӣ дар паҳлӯи он аст.",
    "executive.review.summaryEmpty": "Ягон қоида ба кор наомад",
    "executive.review.summaryEmptyHint":
      "Ҳеҷ нишондиҳанда аз ҳадди худ нагузаштааст. Рақамҳои воридӣ дар поён нишон дода шудаанд.",
    "executive.review.summaryValue": "Рақами воридӣ",
    "executive.review.summaryThreshold": "Ҳад",
    "executive.review.summaryInputs": "Рақамҳои воридии ҳамаи қоидаҳо",
    "executive.review.summaryInputsCaption": "Рақамҳое, ки ҷамъбаст аз онҳо сохта шуд",
    "executive.review.inputName": "Нишондиҳанда",
    "executive.review.noAccess": "Дастрасӣ нест",
    "executive.review.noAccessHint":
      "Ин бахш иҷозати алоҳидаи домениро талаб мекунад. Тартиби бахшҳо нашикастааст — банд дар ҷои худ мемонад.",
    "executive.review.projects": "Лоиҳаҳо",
    "executive.review.healthCaption": "Саломатии ҳар лоиҳа бо сабабҳои мошинӣ",
    "executive.review.blockingDimensions": "Ченакҳои ҳукмбарор",
    "executive.review.score": "Ҷазо",
    "executive.review.risksCaption": "Хатарҳои феҳрист бо вазни онҳо",
    "executive.review.riskTitle": "Хатар",
    "executive.review.riskCategory": "Категория",
    "executive.review.riskExposure": "Вазн",
    "executive.review.riskDueDate": "Мӯҳлат",
    "executive.review.companyRisk": "Сатҳи ширкат",
    "executive.review.risksLimited":
      "Танҳо хатарҳои вазнинтарин нишон дода мешаванд — барои феҳристи пурра ба саҳифаи хатарҳо гузаред.",
    "executive.review.actionRequired": "Талаби амал",
    "executive.review.actionCaption": "Масъалаҳо бо тартиби афзалияти детерминистӣ",

    "executive.review.section.overview": "Шарҳи умумӣ",
    "executive.review.section.portfolio_health": "Саломатии портфел",
    "executive.review.section.financial": "Молия",
    "executive.review.section.sales": "Фурӯш",
    "executive.review.section.delivery": "Иҷрои сохтмон",
    "executive.review.section.quality": "Сифат",
    "executive.review.section.supply_chain": "Занҷири таъминот",
    "executive.review.section.people": "Одамон",
    "executive.review.section.risks_and_actions": "Хатарҳо ва амалҳо",

    "executive.review.portfolio.critical_projects":
      "Дар портфел лоиҳаҳои дар ҳолати бӯҳронӣ ҳастанд — онҳо қарори фаврӣ талаб мекунанд.",
    "executive.review.portfolio.at_risk_projects":
      "Дар портфел лоиҳаҳои дар зери хатар ҳастанд — то бӯҳрон расидан вақт ҳаст.",
    "executive.review.finance.budget_overrun":
      "Лоиҳаҳое ҳастанд, ки пешбинии хароҷоти онҳо аз буҷет мебарояд.",
    "executive.review.schedule.delayed_projects":
      "Лоиҳаҳое ҳастанд, ки аз ҷадвали худ қафо мондаанд.",
    "executive.review.quality.critical_defects":
      "Нуқсҳои ҷиддии кушода мавҷуданд — онҳо ба супоридани объект монеъ мешаванд.",
    "executive.review.customers.receivables_overdue_items":
      "Қистҳои мӯҳлатгузаштаи харидорон мавҷуданд — ҷамъоварӣ ба таъхир афтодааст.",
  },

  ru: {
    "executive.review.title": "Еженедельный обзор",
    "executive.review.subtitle":
      "Структурный пакет к совещанию: девять разделов в фиксированном порядке и правиловая сводка",
    "executive.review.print": "Печать",
    "executive.review.printHint":
      "Печать выполняется браузером — теми шрифтами, что у вас уже есть. Формата PDF в системе нет.",
    "executive.review.generatedAt": "Сформировано",
    "executive.review.period": "Период",
    "executive.review.summary": "Правиловая сводка",
    "executive.review.summaryHint":
      "Каждый пункт приходит из именованного порога системы. Ни AI, ни свободного текста — рядом стоит входное число.",
    "executive.review.summaryEmpty": "Ни одно правило не сработало",
    "executive.review.summaryEmptyHint":
      "Ни один показатель не превысил свой порог. Входные числа показаны ниже.",
    "executive.review.summaryValue": "Входное число",
    "executive.review.summaryThreshold": "Порог",
    "executive.review.summaryInputs": "Входные числа всех правил",
    "executive.review.summaryInputsCaption": "Числа, из которых собрана сводка",
    "executive.review.inputName": "Показатель",
    "executive.review.noAccess": "Нет доступа",
    "executive.review.noAccessHint":
      "Этот раздел требует отдельного доменного права. Порядок разделов не нарушен — пункт остаётся на своём месте.",
    "executive.review.projects": "Проекты",
    "executive.review.healthCaption": "Здоровье каждого проекта с машинными причинами",
    "executive.review.blockingDimensions": "Блокирующие измерения",
    "executive.review.score": "Штраф",
    "executive.review.risksCaption": "Риски реестра с их весом",
    "executive.review.riskTitle": "Риск",
    "executive.review.riskCategory": "Категория",
    "executive.review.riskExposure": "Вес",
    "executive.review.riskDueDate": "Срок",
    "executive.review.companyRisk": "Уровень компании",
    "executive.review.risksLimited":
      "Показаны только самые весомые риски — за полным реестром перейдите на страницу рисков.",
    "executive.review.actionRequired": "Требует действия",
    "executive.review.actionCaption": "Проблемы в детерминированном порядке приоритета",

    "executive.review.section.overview": "Обзор",
    "executive.review.section.portfolio_health": "Здоровье портфеля",
    "executive.review.section.financial": "Финансы",
    "executive.review.section.sales": "Продажи",
    "executive.review.section.delivery": "Ход строительства",
    "executive.review.section.quality": "Качество",
    "executive.review.section.supply_chain": "Цепочка поставок",
    "executive.review.section.people": "Люди",
    "executive.review.section.risks_and_actions": "Риски и действия",

    "executive.review.portfolio.critical_projects":
      "В портфеле есть проекты в критическом состоянии — они требуют немедленного решения.",
    "executive.review.portfolio.at_risk_projects":
      "В портфеле есть проекты в зоне риска — время до кризиса ещё есть.",
    "executive.review.finance.budget_overrun":
      "Есть проекты, прогноз затрат которых выходит за бюджет.",
    "executive.review.schedule.delayed_projects":
      "Есть проекты, отстающие от собственного графика.",
    "executive.review.quality.critical_defects":
      "Есть открытые критические дефекты — они мешают передаче объекта.",
    "executive.review.customers.receivables_overdue_items":
      "Есть просроченные рассрочки покупателей — сбор средств отстаёт.",
  },

  en: {
    "executive.review.title": "Weekly review",
    "executive.review.subtitle":
      "A structured meeting pack: nine sections in a fixed order plus a rule-based summary",
    "executive.review.print": "Print",
    "executive.review.printHint":
      "Printing happens in the browser — with the fonts you already have. The system has no PDF format.",
    "executive.review.generatedAt": "Generated",
    "executive.review.period": "Period",
    "executive.review.summary": "Rule-based summary",
    "executive.review.summaryHint":
      "Every line comes from a named system threshold. No AI and no free text — the input number sits next to it.",
    "executive.review.summaryEmpty": "No rule fired",
    "executive.review.summaryEmptyHint":
      "No indicator crossed its threshold. The input numbers are listed below.",
    "executive.review.summaryValue": "Input value",
    "executive.review.summaryThreshold": "Threshold",
    "executive.review.summaryInputs": "Input values of every rule",
    "executive.review.summaryInputsCaption": "The numbers the summary was built from",
    "executive.review.inputName": "Indicator",
    "executive.review.noAccess": "No access",
    "executive.review.noAccessHint":
      "This section needs a separate domain permission. The section order is intact — the slot stays in place.",
    "executive.review.projects": "Projects",
    "executive.review.healthCaption": "Per-project health with machine-readable reasons",
    "executive.review.blockingDimensions": "Blocking dimensions",
    "executive.review.score": "Penalty",
    "executive.review.risksCaption": "Register risks with their exposure",
    "executive.review.riskTitle": "Risk",
    "executive.review.riskCategory": "Category",
    "executive.review.riskExposure": "Exposure",
    "executive.review.riskDueDate": "Due",
    "executive.review.companyRisk": "Company level",
    "executive.review.risksLimited":
      "Only the heaviest risks are shown — open the risk page for the full register.",
    "executive.review.actionRequired": "Action required",
    "executive.review.actionCaption": "Issues in deterministic priority order",

    "executive.review.section.overview": "Overview",
    "executive.review.section.portfolio_health": "Portfolio health",
    "executive.review.section.financial": "Finance",
    "executive.review.section.sales": "Sales",
    "executive.review.section.delivery": "Construction delivery",
    "executive.review.section.quality": "Quality",
    "executive.review.section.supply_chain": "Supply chain",
    "executive.review.section.people": "People",
    "executive.review.section.risks_and_actions": "Risks and actions",

    "executive.review.portfolio.critical_projects":
      "The portfolio holds projects in a critical state — they need an immediate decision.",
    "executive.review.portfolio.at_risk_projects":
      "The portfolio holds projects at risk — there is still time before they turn critical.",
    "executive.review.finance.budget_overrun":
      "Some projects forecast a cost that exceeds their budget.",
    "executive.review.schedule.delayed_projects":
      "Some projects are running behind their own schedule.",
    "executive.review.quality.critical_defects":
      "Open critical defects exist — they block unit handover.",
    "executive.review.customers.receivables_overdue_items":
      "Buyers have overdue instalments — collection is falling behind.",
  },
};
