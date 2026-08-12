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
    "executive.healthMetric.cost": "Хароҷот",

    // --- бекоркунии дастӣ ва шарҳи хол (§138) ---
    "executive.health.systemStatus": "Ҳолати ҳисобшуда",
    "executive.health.manualStatus": "Ҳолати дастӣ",
    "executive.health.override": "Бекоркунии дастӣ",
    "executive.health.overrideReason": "Сабаби бекоркунӣ",
    "executive.health.overrideExpires": "Мӯҳлати бекоркунӣ",
    "executive.health.noOverride": "Бекоркунии дастӣ нест",
    "executive.health.blocking": "Ченакҳои ҳалкунанда",
    "executive.health.points": "Ҷазои ҷамъшуда",
    "executive.health.dimensions": "Ченакҳо",
    "executive.health.reason": "Сабаб",
    "executive.health.detail": "Тафсилот",
    "executive.health.scoreExplained":
      "Хол ҷамъи ҷазои шаш ченак аст: сифр беҳтарин натиҷа мебошад.",

    // --- сабабҳои ченаки ҶАДВАЛ (`services_health._schedule_dimension`) ---
    "executive.health.schedule.no_access": "Дастрасӣ ба маълумоти ҷадвал нест",
    "executive.health.schedule.no_snapshot": "Сурати пешрафт вуҷуд надорад",
    "executive.health.schedule.stale_snapshot": "Сурати пешрафт кӯҳна шудааст",
    "executive.health.schedule.delay_critical": "Қафомонии ҷиддии ҷадвал",
    "executive.health.schedule.variance_critical": "Инҳирофи ҷиддии пешрафт аз нақша",
    "executive.health.schedule.delay_warning": "Қафомонии ҷадвал",
    "executive.health.schedule.variance_warning": "Инҳирофи пешрафт аз нақша",
    "executive.health.schedule.on_track": "Ҷадвал риоя мешавад",

    // --- сабабҳои ченаки ХАРОҶОТ (`_cost_dimension`) ---
    "executive.health.cost.no_access": "Дастрасӣ ба маълумоти молиявӣ нест",
    "executive.health.cost.no_budget": "Буҷа гузошта нашудааст",
    "executive.health.cost.overrun_critical": "Аз буҷа ҷиддӣ баромадан",
    "executive.health.cost.overrun_warning": "Хавфи аз буҷа баромадан",
    "executive.health.cost.within_budget": "Дар доираи буҷа",

    // --- сабабҳои ченаки СИФАТ (`_quality_dimension`) ---
    "executive.health.quality.no_access": "Дастрасӣ ба маълумоти сифат нест",
    "executive.health.quality.critical_defects": "Нуқсҳои критикии кушода",
    "executive.health.quality.overdue_defects_critical": "Шумораи зиёди нуқсҳои мӯҳлатгузашта",
    "executive.health.quality.pass_rate_critical": "Фоизи хеле пасти гузариши санҷиш",
    "executive.health.quality.critical_defects_warning": "Нуқси критикии кушода ҳаст",
    "executive.health.quality.overdue_defects_warning": "Нуқсҳои мӯҳлатгузашта ҷамъ шудаанд",
    "executive.health.quality.pass_rate_warning": "Фоизи пасти гузариши санҷиш",
    "executive.health.quality.no_data": "Маълумоти сифат ҳанӯз нест",
    "executive.health.quality.acceptable": "Сифат қобили қабул аст",

    // --- сабабҳои ченаки ТАЪМИНОТ (`_procurement_dimension`) ---
    "executive.health.procurement.no_access": "Дастрасӣ ба маълумоти таъминот нест",
    "executive.health.procurement.deliveries_critical": "Таҳвилҳои мӯҳлатгузаштаи зиёд",
    "executive.health.procurement.deliveries_warning": "Таҳвилҳои мӯҳлатгузашта ҳастанд",
    "executive.health.procurement.on_schedule": "Таҳвилҳо саривақтанд",

    // --- сабабҳои ченаки ҚУВВАИ КОРӢ (`_workforce_dimension`) ---
    "executive.health.workforce.no_access": "Дастрасӣ ба маълумоти кормандон нест",
    "executive.health.workforce.no_roster": "Рӯйхати кормандон холист",
    "executive.health.workforce.presence_critical": "Ҳозирии хеле пасти кормандон",
    "executive.health.workforce.presence_warning": "Ҳозирии пасти кормандон",
    "executive.health.workforce.staffed": "Лоиҳа бо корманд таъмин аст",

    // --- сабабҳои ченаки МУШТАРӢ (`_customer_dimension`) ---
    "executive.health.customer.no_access": "Дастрасӣ ба маълумоти муштариён нест",
    "executive.health.customer.no_schedule": "Ҷадвали пардохт вуҷуд надорад",
    "executive.health.customer.overdue_critical": "Ҳиссаи ҷиддии қарзи мӯҳлатгузашта",
    "executive.health.customer.overdue_warning": "Ҳиссаи назарраси қарзи мӯҳлатгузашта",
    "executive.health.customer.collecting": "Пардохтҳо ҷамъоварӣ мешаванд",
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
    "executive.healthMetric.cost": "Затраты",

    "executive.health.systemStatus": "Расчётное состояние",
    "executive.health.manualStatus": "Ручное состояние",
    "executive.health.override": "Ручное переопределение",
    "executive.health.overrideReason": "Причина переопределения",
    "executive.health.overrideExpires": "Срок действия переопределения",
    "executive.health.noOverride": "Ручного переопределения нет",
    "executive.health.blocking": "Определяющие метрики",
    "executive.health.points": "Накопленные штрафные баллы",
    "executive.health.dimensions": "Метрики",
    "executive.health.reason": "Причина",
    "executive.health.detail": "Детали",
    "executive.health.scoreExplained":
      "Индекс — сумма штрафных баллов шести метрик: ноль означает лучший результат.",

    "executive.health.schedule.no_access": "Нет доступа к данным сроков",
    "executive.health.schedule.no_snapshot": "Снимок прогресса отсутствует",
    "executive.health.schedule.stale_snapshot": "Снимок прогресса устарел",
    "executive.health.schedule.delay_critical": "Критическое отставание от графика",
    "executive.health.schedule.variance_critical": "Критическое отклонение прогресса от плана",
    "executive.health.schedule.delay_warning": "Отставание от графика",
    "executive.health.schedule.variance_warning": "Отклонение прогресса от плана",
    "executive.health.schedule.on_track": "График соблюдается",

    "executive.health.cost.no_access": "Нет доступа к финансовым данным",
    "executive.health.cost.no_budget": "Бюджет не задан",
    "executive.health.cost.overrun_critical": "Критический перерасход бюджета",
    "executive.health.cost.overrun_warning": "Риск перерасхода бюджета",
    "executive.health.cost.within_budget": "В рамках бюджета",

    "executive.health.quality.no_access": "Нет доступа к данным качества",
    "executive.health.quality.critical_defects": "Открытые критические дефекты",
    "executive.health.quality.overdue_defects_critical": "Слишком много просроченных дефектов",
    "executive.health.quality.pass_rate_critical": "Очень низкая доля пройденных проверок",
    "executive.health.quality.critical_defects_warning": "Есть открытый критический дефект",
    "executive.health.quality.overdue_defects_warning": "Накопились просроченные дефекты",
    "executive.health.quality.pass_rate_warning": "Низкая доля пройденных проверок",
    "executive.health.quality.no_data": "Данных по качеству пока нет",
    "executive.health.quality.acceptable": "Качество приемлемое",

    "executive.health.procurement.no_access": "Нет доступа к данным снабжения",
    "executive.health.procurement.deliveries_critical": "Много просроченных поставок",
    "executive.health.procurement.deliveries_warning": "Есть просроченные поставки",
    "executive.health.procurement.on_schedule": "Поставки идут в срок",

    "executive.health.workforce.no_access": "Нет доступа к данным персонала",
    "executive.health.workforce.no_roster": "Список персонала пуст",
    "executive.health.workforce.presence_critical": "Очень низкая явка персонала",
    "executive.health.workforce.presence_warning": "Низкая явка персонала",
    "executive.health.workforce.staffed": "Проект обеспечен персоналом",

    "executive.health.customer.no_access": "Нет доступа к данным клиентов",
    "executive.health.customer.no_schedule": "График платежей отсутствует",
    "executive.health.customer.overdue_critical": "Критическая доля просроченной задолженности",
    "executive.health.customer.overdue_warning": "Заметная доля просроченной задолженности",
    "executive.health.customer.collecting": "Платежи собираются",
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
    "executive.healthMetric.cost": "Cost",

    "executive.health.systemStatus": "System status",
    "executive.health.manualStatus": "Manual status",
    "executive.health.override": "Manual override",
    "executive.health.overrideReason": "Override reason",
    "executive.health.overrideExpires": "Override expires",
    "executive.health.noOverride": "No manual override",
    "executive.health.blocking": "Blocking dimensions",
    "executive.health.points": "Accumulated penalty points",
    "executive.health.dimensions": "Dimensions",
    "executive.health.reason": "Reason",
    "executive.health.detail": "Details",
    "executive.health.scoreExplained":
      "The score is the sum of the six dimension penalties; zero is the best result.",

    "executive.health.schedule.no_access": "No access to schedule data",
    "executive.health.schedule.no_snapshot": "No progress snapshot",
    "executive.health.schedule.stale_snapshot": "The progress snapshot is stale",
    "executive.health.schedule.delay_critical": "Critical schedule delay",
    "executive.health.schedule.variance_critical": "Critical progress variance against the plan",
    "executive.health.schedule.delay_warning": "Schedule delay",
    "executive.health.schedule.variance_warning": "Progress variance against the plan",
    "executive.health.schedule.on_track": "On schedule",

    "executive.health.cost.no_access": "No access to financial data",
    "executive.health.cost.no_budget": "No budget set",
    "executive.health.cost.overrun_critical": "Critical budget overrun",
    "executive.health.cost.overrun_warning": "Budget overrun risk",
    "executive.health.cost.within_budget": "Within budget",

    "executive.health.quality.no_access": "No access to quality data",
    "executive.health.quality.critical_defects": "Open critical defects",
    "executive.health.quality.overdue_defects_critical": "Too many overdue defects",
    "executive.health.quality.pass_rate_critical": "Very low inspection pass rate",
    "executive.health.quality.critical_defects_warning": "An open critical defect",
    "executive.health.quality.overdue_defects_warning": "Overdue defects are piling up",
    "executive.health.quality.pass_rate_warning": "Low inspection pass rate",
    "executive.health.quality.no_data": "No quality data yet",
    "executive.health.quality.acceptable": "Quality is acceptable",

    "executive.health.procurement.no_access": "No access to procurement data",
    "executive.health.procurement.deliveries_critical": "Many overdue deliveries",
    "executive.health.procurement.deliveries_warning": "There are overdue deliveries",
    "executive.health.procurement.on_schedule": "Deliveries are on schedule",

    "executive.health.workforce.no_access": "No access to workforce data",
    "executive.health.workforce.no_roster": "The roster is empty",
    "executive.health.workforce.presence_critical": "Very low workforce presence",
    "executive.health.workforce.presence_warning": "Low workforce presence",
    "executive.health.workforce.staffed": "The project is staffed",

    "executive.health.customer.no_access": "No access to customer data",
    "executive.health.customer.no_schedule": "No payment schedule",
    "executive.health.customer.overdue_critical": "Critical share of overdue receivables",
    "executive.health.customer.overdue_warning": "Notable share of overdue receivables",
    "executive.health.customer.collecting": "Payments are being collected",
  },
};
