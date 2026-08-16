// Матни саҳифаи «Аналитика»-и консоли платформа — `platform.analytics.`.
//
// *** ЧАРО ҲАР ДИАГРАММА ҶАДВАЛИ ҲАМРОҲ ДОРАД ***
// Қоидаи лоиҳа: ҳеҷ китобхонаи диаграмма нест ва SVG-и дастӣ барои
// скринридер, чопи сиёҳу сафед ва нусхабардорӣ ба ҳисобот НОКОФИСТ. Аз ин рӯ
// ҳар диаграмма дар паҳлӯи худ ҷадвали РАҚАМӢ дорад ва матни зерин маҳз
// ҳамин қоидаро ба корбар мефаҳмонад.
//
// *** ЧАРО `conversion` ДУ МАТНИ ҶУДО ДОРАД ***
// `rate === null` («ҳанӯз ҳеҷ trial набуд») ва `rate === 0` («ҳеҷ trial
// табдил наёфт») ду ҳолати комилан гуногунанд. Як матн барои ҳарду
// оператори платформаро ба хулосаи нодурусти фурӯш мебурд.

import type { PlatformNamespace } from "./types";

export const analytics: PlatformNamespace = {
  tg: {
    "platform.analytics.title": "Аналитика",
    "platform.analytics.subtitle": "Тамоюли рушд, conversion ва churn дар тамоми платформа",
    "platform.analytics.notice":
      "Ҳамаи рақамҳо дар СЕРВЕР ҳисоб мешаванд. Консол ҳеҷ формулаи молиявиро такрор намекунад.",
    "platform.analytics.window": "Тиреза (моҳ)",
    "platform.analytics.windowHint": "Аз 1 то 36 моҳ; пешфарз 12.",
    "platform.analytics.generatedAt": "Ҳисоб шуд",
    "platform.analytics.refresh": "Аз нав хондан",
    "platform.analytics.chartHint":
      "Ҳар диаграмма дар паҳлӯи худ ҷадвали рақамӣ дорад: диаграмма барои назар, ҷадвал барои ҳисобот ва скринридер.",
    "platform.analytics.month": "Моҳ",
    "platform.analytics.value": "Қимат",
    "platform.analytics.noData": "Дар ин тиреза маълумот нест.",

    "platform.analytics.revenue.title": "Даромади такроршаванда",
    "platform.analytics.revenue.mrr": "MRR",
    "platform.analytics.revenue.arr": "ARR",
    "platform.analytics.revenue.activeSubscriptions": "Обунаҳои фаъол",
    "platform.analytics.revenue.overdueInvoices": "Ҳисобномаҳои мӯҳлатгузашта",
    "platform.analytics.revenue.overdueHint":
      "Шумора, на маблағ: маблағи қарз дар саҳифаи «Биллинг» аст.",

    "platform.analytics.companies.title": "Ширкатҳои нав дар моҳ",
    "platform.analytics.companies.column": "Ширкатҳои нав",
    "platform.analytics.subscriptions.title": "Обунаҳои нав дар моҳ",
    "platform.analytics.subscriptions.column": "Обунаҳои нав",
    "platform.analytics.churn.title": "Churn дар моҳ",
    "platform.analytics.churn.column": "Обунаҳои рафта",
    "platform.analytics.churn.hint":
      "Обунаҳои ЯГОНАИ дорои ҳодисаи «бекор» ё «мӯҳлат тамом» дар ҳамон моҳ.",

    "platform.analytics.conversion.title": "Conversion-и trial",
    "platform.analytics.conversion.cohort": "Когорта (trial-и оғозшуда)",
    "platform.analytics.conversion.converted": "Ба план гузаштанд",
    "platform.analytics.conversion.rate": "Фоиз",
    "platform.analytics.conversion.windowStart": "Оғози тиреза",
    "platform.analytics.conversion.empty":
      "Дар ин тиреза ҳанӯз ҳеҷ trial оғоз нашудааст — фоиз ҳисоб намешавад.",
    "platform.analytics.conversion.zero":
      "Trial-ҳо буданд, вале ҳеҷ кадоме ба плани пулакӣ нагузашт.",
    "platform.analytics.conversion.hint":
      "Когорта: обунаҳое, ки дар ҳамин тиреза бо trial ОҒОЗ шудаанд. Гузариши дертар ба когортаи худ ҳисоб мешавад.",

    "platform.analytics.plans.title": "Тақсими планҳо",
    "platform.analytics.plans.column.plan": "План",
    "platform.analytics.plans.column.count": "Обунаҳо",
    "platform.analytics.plans.column.mrr": "Ҳиссаи MRR",

    "platform.analytics.usage.title": "Тақсими истифода",
    "platform.analytics.usage.column.metric": "Метрика",
    "platform.analytics.usage.column.companies": "Ширкатҳо",
    "platform.analytics.usage.column.total": "Ҷамъ",
    "platform.analytics.usage.column.average": "Миёна",
    "platform.analytics.usage.hint":
      "Манбаъ counter-и кэш аст, на манбаи ҳақиқат: барои ТАМОЮЛ кофист, вале санҷиши ҳад ҳамон тавр аз resolver мегузарад.",
  },

  ru: {
    "platform.analytics.title": "Аналитика",
    "platform.analytics.subtitle": "Тренд роста, conversion и churn по всей платформе",
    "platform.analytics.notice":
      "Все цифры считаются на СЕРВЕРЕ. Консоль не повторяет ни одну финансовую формулу.",
    "platform.analytics.window": "Окно (месяцев)",
    "platform.analytics.windowHint": "От 1 до 36 месяцев; по умолчанию 12.",
    "platform.analytics.generatedAt": "Посчитано",
    "platform.analytics.refresh": "Перечитать",
    "platform.analytics.chartHint":
      "У каждой диаграммы рядом есть числовая таблица: диаграмма — для взгляда, таблица — для отчёта и скринридера.",
    "platform.analytics.month": "Месяц",
    "platform.analytics.value": "Значение",
    "platform.analytics.noData": "В этом окне данных нет.",

    "platform.analytics.revenue.title": "Регулярная выручка",
    "platform.analytics.revenue.mrr": "MRR",
    "platform.analytics.revenue.arr": "ARR",
    "platform.analytics.revenue.activeSubscriptions": "Активные подписки",
    "platform.analytics.revenue.overdueInvoices": "Просроченные счета",
    "platform.analytics.revenue.overdueHint":
      "Количество, не сумма: сумма долга — на странице «Биллинг».",

    "platform.analytics.companies.title": "Новые компании по месяцам",
    "platform.analytics.companies.column": "Новые компании",
    "platform.analytics.subscriptions.title": "Новые подписки по месяцам",
    "platform.analytics.subscriptions.column": "Новые подписки",
    "platform.analytics.churn.title": "Churn по месяцам",
    "platform.analytics.churn.column": "Ушедшие подписки",
    "platform.analytics.churn.hint":
      "УНИКАЛЬНЫЕ подписки с событием «отменена» или «истекла» в этом месяце.",

    "platform.analytics.conversion.title": "Conversion пробных периодов",
    "platform.analytics.conversion.cohort": "Когорта (начатых trial)",
    "platform.analytics.conversion.converted": "Перешли на план",
    "platform.analytics.conversion.rate": "Процент",
    "platform.analytics.conversion.windowStart": "Начало окна",
    "platform.analytics.conversion.empty":
      "В этом окне ещё не начато ни одного trial — процент не считается.",
    "platform.analytics.conversion.zero":
      "Trial были, но ни один не перешёл на платный план.",
    "platform.analytics.conversion.hint":
      "Когорта: подписки, НАЧАВШИЕ пробный период в этом окне. Более поздний переход засчитывается своей когорте.",

    "platform.analytics.plans.title": "Распределение по планам",
    "platform.analytics.plans.column.plan": "План",
    "platform.analytics.plans.column.count": "Подписки",
    "platform.analytics.plans.column.mrr": "Доля MRR",

    "platform.analytics.usage.title": "Распределение потребления",
    "platform.analytics.usage.column.metric": "Метрика",
    "platform.analytics.usage.column.companies": "Компании",
    "platform.analytics.usage.column.total": "Всего",
    "platform.analytics.usage.column.average": "Среднее",
    "platform.analytics.usage.hint":
      "Источник — кэш-счётчик, а не источник истины: для ТРЕНДА этого достаточно, но проверка лимита по-прежнему идёт через resolver.",
  },

  en: {
    "platform.analytics.title": "Analytics",
    "platform.analytics.subtitle": "Growth trend, conversion and churn across the platform",
    "platform.analytics.notice":
      "Every figure is computed on the SERVER. The console repeats no financial formula.",
    "platform.analytics.window": "Window (months)",
    "platform.analytics.windowHint": "From 1 to 36 months; 12 by default.",
    "platform.analytics.generatedAt": "Computed at",
    "platform.analytics.refresh": "Reload",
    "platform.analytics.chartHint":
      "Every chart has a numeric table beside it: the chart is for a glance, the table for reports and screen readers.",
    "platform.analytics.month": "Month",
    "platform.analytics.value": "Value",
    "platform.analytics.noData": "No data in this window.",

    "platform.analytics.revenue.title": "Recurring revenue",
    "platform.analytics.revenue.mrr": "MRR",
    "platform.analytics.revenue.arr": "ARR",
    "platform.analytics.revenue.activeSubscriptions": "Active subscriptions",
    "platform.analytics.revenue.overdueInvoices": "Overdue invoices",
    "platform.analytics.revenue.overdueHint":
      "A count, not an amount: the outstanding sum lives on the Billing page.",

    "platform.analytics.companies.title": "New companies per month",
    "platform.analytics.companies.column": "New companies",
    "platform.analytics.subscriptions.title": "New subscriptions per month",
    "platform.analytics.subscriptions.column": "New subscriptions",
    "platform.analytics.churn.title": "Churn per month",
    "platform.analytics.churn.column": "Lost subscriptions",
    "platform.analytics.churn.hint":
      "UNIQUE subscriptions with a «cancelled» or «expired» event in that month.",

    "platform.analytics.conversion.title": "Trial conversion",
    "platform.analytics.conversion.cohort": "Cohort (trials started)",
    "platform.analytics.conversion.converted": "Moved to a plan",
    "platform.analytics.conversion.rate": "Rate",
    "platform.analytics.conversion.windowStart": "Window start",
    "platform.analytics.conversion.empty":
      "No trial has started in this window yet — no rate is computed.",
    "platform.analytics.conversion.zero":
      "There were trials, but none moved to a paid plan.",
    "platform.analytics.conversion.hint":
      "Cohort: subscriptions that STARTED a trial inside this window. A later switch counts towards its own cohort.",

    "platform.analytics.plans.title": "Plan distribution",
    "platform.analytics.plans.column.plan": "Plan",
    "platform.analytics.plans.column.count": "Subscriptions",
    "platform.analytics.plans.column.mrr": "MRR share",

    "platform.analytics.usage.title": "Usage distribution",
    "platform.analytics.usage.column.metric": "Metric",
    "platform.analytics.usage.column.companies": "Companies",
    "platform.analytics.usage.column.total": "Total",
    "platform.analytics.usage.column.average": "Average",
    "platform.analytics.usage.hint":
      "The source is a cached counter, not the source of truth: good enough for a TREND, while limit enforcement still goes through the resolver.",
  },
};
