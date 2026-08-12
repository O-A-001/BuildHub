// Матни саҳифаи тренд (Phase 10.9 — §82, §136).
//
// Ду префикс:
//   * `executive.trend.<код>` — номи ЧЕНАК. Backend онро ХУДАШ месозад
//     (`name_key = f"executive.trend.{code}"`), бинобар ин як коди
//     фаромӯшшуда дар интихобкунанда матни хом медиҳад (§127);
//   * `executive.trends.*` — худи саҳифа: тиреза, манбаъ, ҷадвал.
//
// *** ЧАРО «АЗ СУРАТ» ВА «ЗИНДА» ДУ МАТНИ ҶУДО ДОРАНД (§136) ***
// Ду графики шабеҳ метавонанд тамоман ду чиз бошанд: яке таърихи яхкардашуда,
// дигаре ЯК нуқтаи имрӯза. Бе ин ду матн роҳбар онҳоро якхела мехонд.

import type { ExecutiveNamespace } from "./types";

export const trends: ExecutiveNamespace = {
  tg: {
    // --- саҳифа ---
    "executive.trends.title": "Тамоюлҳо",
    "executive.trends.subtitle":
      "Тағйири ченакҳо дар вақт — аз суратҳои ҳаррӯзаи яхкардашуда",
    "executive.trends.metric": "Ченак",
    "executive.trends.window": "Тиреза",
    "executive.trends.chart": "Диаграммаи тамоюл",
    "executive.trends.table": "Ҷадвали тамоюл",
    "executive.trends.tableCaption": "Қимати ченак аз рӯи сана бо фарқи давра ба давра",
    "executive.trends.date": "Сана",
    "executive.trends.value": "Қимат",
    "executive.trends.delta": "Фарқ",
    "executive.trends.deltaPercent": "Фарқ бо фоиз",
    "executive.trends.period": "Давра",
    "executive.trends.asOf": "Маълумот то",
    "executive.trends.noMetrics": "Ягон ченаки дастрас нест",
    "executive.trends.noMetricsHint":
      "Ченакҳо ба иҷозати домен вобастаанд. Барои дастрасӣ ба маъмури система муроҷиат кунед.",
    "executive.trends.noPoints": "Барои ин тиреза ягон нуқта нест",
    "executive.trends.noPointsHint":
      "Ҳанӯз ягон сурат сабт нашудааст ё дар ин давра маълумот вуҷуд надорад.",

    // --- манбаъ (§136) ---
    "executive.trends.source": "Манбаи рақам",
    "executive.trends.source.snapshot": "Аз суратҳои яхкардашуда",
    "executive.trends.source.live": "Як нуқтаи зинда (ҳанӯз сурат нест)",
    "executive.trends.sourceHint.snapshot":
      "Рақами ҳар рӯз дар ҳамон рӯз ях карда шудааст ва аз тағйироти минбаъдаи база вобаста нест.",
    "executive.trends.sourceHint.live":
      "Ҳанӯз ягон сурати ҳаррӯза нест, бинобар ин график ЯК нуқтаи имрӯзаро аз ҳисоби зинда нишон медиҳад. Ин таърих НЕСТ.",

    // --- тирезаҳо ---
    "executive.trends.window.7d": "7 рӯз",
    "executive.trends.window.30d": "30 рӯз",
    "executive.trends.window.90d": "90 рӯз",
    "executive.trends.window.12m": "12 моҳ",
    "executive.trends.window12mHint":
      "Тирезаи 12-моҳа сурати ОХИРИНИ ҳар моҳро мегирад, на миёнаи моҳро.",

    // --- номи ченакҳо (`services_trends.TREND_METRICS`) ---
    "executive.trend.sales.units_sold": "Объектҳои фурӯхташуда",
    "executive.trend.sales.value_sold": "Арзиши фурӯхташуда",
    "executive.trend.cash.collected": "Пули ҷамъоваришуда",
    "executive.trend.customers.receivables_overdue": "Қарзи мӯҳлатгузашта",
    "executive.trend.customers.receivables_overdue_items": "Қистҳои мӯҳлатгузашта",
    "executive.trend.construction.progress_actual": "Пешрафти воқеӣ",
    "executive.trend.finance.budget": "Буҷети ҷорӣ",
    "executive.trend.finance.actual": "Хароҷоти воқеӣ",
    "executive.trend.finance.forecast": "Хароҷоти пешбинишуда",
    "executive.trend.quality.defects_critical_open": "Нуқсҳои ҷиддии кушода",
    "executive.trend.workforce.headcount": "Шумораи кормандон",
    "executive.trend.risk.open_risks": "Хатарҳои кушода",
  },

  ru: {
    "executive.trends.title": "Тренды",
    "executive.trends.subtitle":
      "Изменение показателей во времени — по ежедневным зафиксированным снимкам",
    "executive.trends.metric": "Показатель",
    "executive.trends.window": "Окно",
    "executive.trends.chart": "График тренда",
    "executive.trends.table": "Таблица тренда",
    "executive.trends.tableCaption": "Значение показателя по датам с разницей период к периоду",
    "executive.trends.date": "Дата",
    "executive.trends.value": "Значение",
    "executive.trends.delta": "Разница",
    "executive.trends.deltaPercent": "Разница в процентах",
    "executive.trends.period": "Период",
    "executive.trends.asOf": "Данные по",
    "executive.trends.noMetrics": "Нет доступных показателей",
    "executive.trends.noMetricsHint":
      "Показатели зависят от доменных прав. За доступом обратитесь к администратору системы.",
    "executive.trends.noPoints": "Для этого окна нет ни одной точки",
    "executive.trends.noPointsHint":
      "Снимки ещё не записаны либо в этом периоде данных нет.",

    "executive.trends.source": "Источник числа",
    "executive.trends.source.snapshot": "Из зафиксированных снимков",
    "executive.trends.source.live": "Одна живая точка (снимков ещё нет)",
    "executive.trends.sourceHint.snapshot":
      "Число каждого дня зафиксировано в тот же день и не зависит от последующих изменений базы.",
    "executive.trends.sourceHint.live":
      "Ежедневных снимков ещё нет, поэтому график показывает ОДНУ сегодняшнюю точку из живого расчёта. Это не история.",

    "executive.trends.window.7d": "7 дней",
    "executive.trends.window.30d": "30 дней",
    "executive.trends.window.90d": "90 дней",
    "executive.trends.window.12m": "12 месяцев",
    "executive.trends.window12mHint":
      "12-месячное окно берёт ПОСЛЕДНИЙ снимок каждого месяца, а не среднее за месяц.",

    "executive.trend.sales.units_sold": "Проданные объекты",
    "executive.trend.sales.value_sold": "Стоимость проданного",
    "executive.trend.cash.collected": "Собранные деньги",
    "executive.trend.customers.receivables_overdue": "Просроченная задолженность",
    "executive.trend.customers.receivables_overdue_items": "Просроченные рассрочки",
    "executive.trend.construction.progress_actual": "Фактический прогресс",
    "executive.trend.finance.budget": "Текущий бюджет",
    "executive.trend.finance.actual": "Фактические затраты",
    "executive.trend.finance.forecast": "Прогнозные затраты",
    "executive.trend.quality.defects_critical_open": "Открытые критические дефекты",
    "executive.trend.workforce.headcount": "Численность персонала",
    "executive.trend.risk.open_risks": "Открытые риски",
  },

  en: {
    "executive.trends.title": "Trends",
    "executive.trends.subtitle":
      "How metrics move over time — built from frozen daily snapshots",
    "executive.trends.metric": "Metric",
    "executive.trends.window": "Window",
    "executive.trends.chart": "Trend chart",
    "executive.trends.table": "Trend table",
    "executive.trends.tableCaption": "Metric value by date with period-over-period change",
    "executive.trends.date": "Date",
    "executive.trends.value": "Value",
    "executive.trends.delta": "Change",
    "executive.trends.deltaPercent": "Change in percent",
    "executive.trends.period": "Period",
    "executive.trends.asOf": "Data as of",
    "executive.trends.noMetrics": "No metric is available",
    "executive.trends.noMetricsHint":
      "Metrics depend on domain permissions. Ask your system administrator for access.",
    "executive.trends.noPoints": "No data point for this window",
    "executive.trends.noPointsHint":
      "No snapshot has been recorded yet, or this period holds no data.",

    "executive.trends.source": "Number source",
    "executive.trends.source.snapshot": "From frozen snapshots",
    "executive.trends.source.live": "A single live point (no snapshot yet)",
    "executive.trends.sourceHint.snapshot":
      "Each day's number was frozen on that day and does not change when the database moves on.",
    "executive.trends.sourceHint.live":
      "No daily snapshot exists yet, so the chart shows ONE point computed live for today. This is not history.",

    "executive.trends.window.7d": "7 days",
    "executive.trends.window.30d": "30 days",
    "executive.trends.window.90d": "90 days",
    "executive.trends.window.12m": "12 months",
    "executive.trends.window12mHint":
      "The 12-month window takes the LAST snapshot of each month, not the monthly average.",

    "executive.trend.sales.units_sold": "Units sold",
    "executive.trend.sales.value_sold": "Value sold",
    "executive.trend.cash.collected": "Cash collected",
    "executive.trend.customers.receivables_overdue": "Overdue receivables",
    "executive.trend.customers.receivables_overdue_items": "Overdue instalments",
    "executive.trend.construction.progress_actual": "Actual progress",
    "executive.trend.finance.budget": "Current budget",
    "executive.trend.finance.actual": "Actual cost",
    "executive.trend.finance.forecast": "Forecast cost",
    "executive.trend.quality.defects_critical_open": "Open critical defects",
    "executive.trend.workforce.headcount": "Headcount",
    "executive.trend.risk.open_risks": "Open risks",
  },
};
