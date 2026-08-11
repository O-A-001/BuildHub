// Саломатии лоиҳа/ширкат (Phase 10): ҳолати саломатӣ ва ченакҳое, ки онро
// ташкил медиҳанд.
//
// *** §28 ва §127 ***
// Ҳолати саломатӣ дар UI ҳамеша бо МАТН нишон дода мешавад — ранг (сабз/зард/
// сурх) танҳо такрори визуалист. Ҳар коди enum матни худро дорад, то коди хом
// (`at_risk`) ҳеҷ гоҳ ба экран нарасад.

import type { ExecutiveNamespace } from "./types";

export const health: ExecutiveNamespace = {
  tg: {
    // --- бахш ---
    "executive.health.title": "Саломатии портфел",
    "executive.health.subtitle": "Ҳолати ҷамъбастии ҳар лоиҳа аз рӯи ченакҳои калидӣ",
    "executive.health.score": "Холи саломатӣ",
    "executive.health.scoreHint": "Хол аз ҷониби сервер ҳисоб мешавад (0–100).",
    "executive.health.drivers": "Сабабҳои асосӣ",
    "executive.health.metric": "Ченак",
    "executive.health.overall": "Ҳолати умумӣ",
    "executive.health.trend": "Тамоюл",
    "executive.health.assessedAt": "Санаи баҳодиҳӣ",

    // --- enum: ҳолати саломатӣ ---
    "executive.healthStatus.healthy": "Солим",
    "executive.healthStatus.watch": "Зери назорат",
    "executive.healthStatus.at_risk": "Зери хавф",
    "executive.healthStatus.critical": "Бӯҳронӣ",

    // --- enum: ченакҳои саломатӣ ---
    "executive.healthMetric.schedule": "Ҷадвал",
    "executive.healthMetric.budget": "Буҷа",
    "executive.healthMetric.cash": "Пул",
    "executive.healthMetric.sales": "Фурӯш",
    "executive.healthMetric.quality": "Сифат",
    "executive.healthMetric.safety": "Бехатарӣ",
    "executive.healthMetric.workforce": "Қувваи корӣ",
    "executive.healthMetric.procurement": "Таъминот",
    "executive.healthMetric.customer": "Муштариён",
  },

  ru: {
    "executive.health.title": "Здоровье портфеля",
    "executive.health.subtitle": "Сводное состояние каждого проекта по ключевым метрикам",
    "executive.health.score": "Индекс здоровья",
    "executive.health.scoreHint": "Индекс рассчитывается на сервере (0–100).",
    "executive.health.drivers": "Основные причины",
    "executive.health.metric": "Метрика",
    "executive.health.overall": "Общее состояние",
    "executive.health.trend": "Тренд",
    "executive.health.assessedAt": "Дата оценки",

    "executive.healthStatus.healthy": "Здоров",
    "executive.healthStatus.watch": "Под наблюдением",
    "executive.healthStatus.at_risk": "Под риском",
    "executive.healthStatus.critical": "Критично",

    "executive.healthMetric.schedule": "Сроки",
    "executive.healthMetric.budget": "Бюджет",
    "executive.healthMetric.cash": "Деньги",
    "executive.healthMetric.sales": "Продажи",
    "executive.healthMetric.quality": "Качество",
    "executive.healthMetric.safety": "Безопасность",
    "executive.healthMetric.workforce": "Персонал",
    "executive.healthMetric.procurement": "Снабжение",
    "executive.healthMetric.customer": "Клиенты",
  },

  en: {
    "executive.health.title": "Portfolio health",
    "executive.health.subtitle": "Rolled-up status of each project across key metrics",
    "executive.health.score": "Health score",
    "executive.health.scoreHint": "The score is computed on the server (0–100).",
    "executive.health.drivers": "Main drivers",
    "executive.health.metric": "Metric",
    "executive.health.overall": "Overall status",
    "executive.health.trend": "Trend",
    "executive.health.assessedAt": "Assessed at",

    "executive.healthStatus.healthy": "Healthy",
    "executive.healthStatus.watch": "Watch",
    "executive.healthStatus.at_risk": "At risk",
    "executive.healthStatus.critical": "Critical",

    "executive.healthMetric.schedule": "Schedule",
    "executive.healthMetric.budget": "Budget",
    "executive.healthMetric.cash": "Cash",
    "executive.healthMetric.sales": "Sales",
    "executive.healthMetric.quality": "Quality",
    "executive.healthMetric.safety": "Safety",
    "executive.healthMetric.workforce": "Workforce",
    "executive.healthMetric.procurement": "Procurement",
    "executive.healthMetric.customer": "Customers",
  },
};
