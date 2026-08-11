// Мизи кории роҳбар (Phase 10.3) — §24, §26, §27, §95, §129, §130.
//
// *** ЧАРО КОДҲОИ BACKEND ИН ҶО ТАРҶУМА МЕШАВАНД ***
// `services_dashboard.py` матни тайёр НАМЕДИҲАД: он `code`-и корт
// (`_cards`), `reason_key`-и масъала (`executive.action.<code>`), `severity`,
// `impact` ва номи бахшро (`_SECTION_FIELDS`) мефиристад. Ҳар кадоми онҳо
// маҳз дар ҳамин ҷо ба матни инсонӣ табдил меёбад — вагарна роҳбар дар экран
// `cost.budget_overrun` мебинад (§127).
//
// Формулаи афзалият (`priority = вазни шиддат × вазни таъсир × омили
// кӯҳнагӣ`) низ калидҳои худро дорад: ҷавоби backend `priority_inputs`-ро
// бармегардонад ва саҳифа бояд битавонад «чаро ин банд аввал аст?»-ро шарҳ
// диҳад, на танҳо рақам нишон диҳад.

import type { ExecutiveNamespace } from "./types";

export const dashboard: ExecutiveNamespace = {
  tg: {
    // --- саҳифа ---
    "executive.dashboard.title": "Мизи кории роҳбар",
    "executive.dashboard.subtitle":
      "Ҷамъбасти портфел, саломатии лоиҳаҳо ва масъалаҳои таъхирнопазир",
    "executive.dashboard.healthDistribution": "Тақсимоти саломатӣ",
    "executive.dashboard.healthDistributionHint":
      "Шумораи лоиҳаҳо аз рӯи ҳолати саломатии онҳо",
    "executive.dashboard.projectsTotal": "Ҳамагӣ лоиҳаҳо",
    "executive.dashboard.actionRequired": "Амал талаб мекунад",
    "executive.dashboard.actionRequiredHint":
      "Масъалаҳо аз рӯи афзалияти дар сервер ҳисобшуда",
    "executive.dashboard.actionRequiredEmpty": "Ягон масъалаи кушода нест",
    "executive.dashboard.noProjects": "Ягон лоиҳа ёфт нашуд",
    "executive.dashboard.cachedData": "Маълумот аз кэш",
    "executive.dashboard.freshData": "Маълумот аз нав ҳисоб шуд",
    "executive.dashboard.portfolioFilter": "Филтри портфел",
    "executive.dashboard.allPortfolios": "Ҳамаи портфелҳо",
    "executive.dashboard.allProjects": "Ҳамаи лоиҳаҳо",
    "executive.dashboard.projectHealth": "Саломатии лоиҳаҳо",
    "executive.dashboard.projectHealthHint": "Ҳолати ҳар лоиҳа аз рӯи шаш ченак",
    "executive.dashboard.openSource": "Кушодани манбаъ",
    "executive.dashboard.priority": "Афзалият",
    "executive.dashboard.priorityHint":
      "Афзалият = вазни шиддат × вазни таъсир × омили кӯҳнагӣ",
    "executive.dashboard.severityWeight": "Вазни шиддат",
    "executive.dashboard.impactWeight": "Вазни таъсир",
    "executive.dashboard.ageFactor": "Омили кӯҳнагӣ",
    "executive.dashboard.overdueDays": "Рӯзҳои мӯҳлатгузашта",
    "executive.dashboard.occurrences": "Шумораи ҳолатҳо",
    "executive.dashboard.viewProject": "Кушодани лоиҳа",
    "executive.dashboard.topCards": "Кортҳои ҷамъбастӣ",
    "executive.dashboard.subnav": "Бахшҳои мизи корӣ",

    // --- кортҳои боло (`services_dashboard._cards`) ---
    "executive.card.projects": "Лоиҳаҳо",
    "executive.card.budget": "Буҷа",
    "executive.card.actual": "Хароҷоти воқеӣ",
    "executive.card.variance_percent": "Инҳироф, фоиз",
    "executive.card.units_sold": "Объектҳои фурӯхташуда",
    "executive.card.sell_through_rate": "Фоизи фурӯши фонд",
    "executive.card.receivables_overdue": "Қарзи мӯҳлатгузашта",
    "executive.card.tasks_overdue": "Вазифаҳои мӯҳлатгузашта",

    // --- масъалаҳо (`ACTION_RULES` -> `executive.action.<code>`) ---
    "executive.action.schedule.delay": "Лоиҳа аз ҷадвал ҷиддӣ қафо мондааст",
    "executive.action.schedule.entries_overdue": "Бандҳои ҷадвал мӯҳлатгузашта",
    "executive.action.schedule.milestones_missed": "Марҳилаҳои аз даст рафта",
    "executive.action.cost.budget_overrun": "Хароҷот аз буҷа баромад",
    "executive.action.quality.critical_defects": "Нуқсҳои критикии кушода",
    "executive.action.quality.defects_overdue": "Нуқсҳои мӯҳлатгузашта",
    "executive.action.procurement.deliveries_overdue": "Таҳвилҳои мӯҳлатгузашта",
    "executive.action.customer.receivables_overdue": "Пардохтҳои мӯҳлатгузаштаи муштариён",
    "executive.action.construction.tasks_overdue": "Вазифаҳои сохтмонии мӯҳлатгузашта",

    // --- шиддат (`SEVERITY_WEIGHTS`) ---
    "executive.severity.critical": "Бӯҳронӣ",
    "executive.severity.high": "Баланд",
    "executive.severity.medium": "Миёна",
    "executive.severity.low": "Паст",

    // --- домени таъсир (`IMPACT_WEIGHTS`) ---
    "executive.impact.schedule": "Ҷадвал",
    "executive.impact.cost": "Хароҷот",
    "executive.impact.quality": "Сифат",
    "executive.impact.customer": "Муштарӣ",
    "executive.impact.procurement": "Таъминот",
    "executive.impact.workforce": "Қувваи корӣ",

    // --- бахшҳои тафсилоти лоиҳа (`_SECTION_FIELDS`) ---
    "executive.section.finance": "Молия",
    "executive.section.progress": "Пешрафт",
    "executive.section.schedule": "Ҷадвал",
    "executive.section.quality": "Сифат ва вазифаҳо",
    "executive.section.procurement": "Таъминот",
    "executive.section.sales": "Фурӯш",
    "executive.section.workforce": "Қувваи корӣ",
    "executive.section.customers": "Муштариён",
    // --- сабабҳои блоки ДАСТНОРАС (`services_sections`) ---
    // Ҳарду `reason_key`-и backend мебошанд ва бо ҳамон префикси
    // `executive.section.` меоянд, бинобар ин соҳиби онҳо ҳамин namespace аст.
    "executive.section.scope_not_expressible":
      "Ин рақам барои чанд лоиҳа якҷоя ҳисоб намешавад — сервиси домен танҳо як лоиҳаро ифода мекунад.",
    "executive.section.permission_required":
      "Барои дидани ин блок иҷозати алоҳидаи домен лозим аст.",

    // --- танзимоти мизи корӣ ---
    "executive.settings.title": "Танзимоти мизи корӣ",
    "executive.settings.subtitle":
      "Тартиби кортҳо, виҷетҳои пинҳон ва филтрҳои пешфарз",
    "executive.settings.cardOrder": "Тартиби кортҳо",
    "executive.settings.hiddenWidgets": "Виҷетҳои пинҳон",
    "executive.settings.defaultProject": "Лоиҳаи пешфарз",
    "executive.settings.defaultPortfolio": "Портфели пешфарз",
    "executive.settings.dateRange": "Давраи пешфарз",
    "executive.settings.compact": "Намуди фишурда",
    "executive.settings.saved": "Танзимот нигоҳ дошта шуд",
    "executive.settings.savedViewsTitle": "Намудҳои нигоҳдошташуда",
    "executive.settings.savedViewsHint": "Маҷмӯи филтрҳо бо ном нигоҳ дошта мешавад",
    "executive.settings.none": "Интихоб нашудааст",

    // --- намудҳои нигоҳдошташуда (`ExecutiveSavedView`) ---
    "executive.savedView.name": "Ном",
    "executive.savedView.slug": "Идентификатори матнӣ",
    "executive.savedView.scope": "Доираи дидан",
    "executive.savedView.route": "Саҳифаи бозгашт",
    "executive.savedView.filters": "Филтрҳо",
    "executive.savedView.create": "Намуди нав",
    "executive.savedView.update": "Навсозии намуд",
    "executive.savedView.delete": "Нест кардани намуд",
    "executive.savedView.empty": "Ягон намуди нигоҳдошташуда нест",
    "executive.savedView.owner": "Соҳиб",
    "executive.savedView.shared": "Барои тамоми ширкат кушода",
    "executive.savedView.saved": "Намуд нигоҳ дошта шуд",
    "executive.savedView.deleted": "Намуд нест карда шуд",

    "executive.savedViewScope.private": "Танҳо ман",
    "executive.savedViewScope.company": "Тамоми ширкат",
  },

  ru: {
    "executive.dashboard.title": "Панель руководителя",
    "executive.dashboard.subtitle":
      "Сводка портфеля, здоровье проектов и срочные задачи",
    "executive.dashboard.healthDistribution": "Распределение здоровья",
    "executive.dashboard.healthDistributionHint":
      "Количество проектов по состоянию их здоровья",
    "executive.dashboard.projectsTotal": "Всего проектов",
    "executive.dashboard.actionRequired": "Требует действия",
    "executive.dashboard.actionRequiredHint":
      "Проблемы по рассчитанному на сервере приоритету",
    "executive.dashboard.actionRequiredEmpty": "Открытых проблем нет",
    "executive.dashboard.noProjects": "Проекты не найдены",
    "executive.dashboard.cachedData": "Данные из кэша",
    "executive.dashboard.freshData": "Данные рассчитаны заново",
    "executive.dashboard.portfolioFilter": "Фильтр по портфелю",
    "executive.dashboard.allPortfolios": "Все портфели",
    "executive.dashboard.allProjects": "Все проекты",
    "executive.dashboard.projectHealth": "Здоровье проектов",
    "executive.dashboard.projectHealthHint": "Состояние каждого проекта по шести метрикам",
    "executive.dashboard.openSource": "Открыть источник",
    "executive.dashboard.priority": "Приоритет",
    "executive.dashboard.priorityHint":
      "Приоритет = вес критичности × вес влияния × коэффициент давности",
    "executive.dashboard.severityWeight": "Вес критичности",
    "executive.dashboard.impactWeight": "Вес влияния",
    "executive.dashboard.ageFactor": "Коэффициент давности",
    "executive.dashboard.overdueDays": "Дней просрочки",
    "executive.dashboard.occurrences": "Количество случаев",
    "executive.dashboard.viewProject": "Открыть проект",
    "executive.dashboard.topCards": "Сводные карточки",
    "executive.dashboard.subnav": "Разделы панели",

    "executive.card.projects": "Проекты",
    "executive.card.budget": "Бюджет",
    "executive.card.actual": "Фактические затраты",
    "executive.card.variance_percent": "Отклонение, процент",
    "executive.card.units_sold": "Проданные объекты",
    "executive.card.sell_through_rate": "Доля реализации фонда",
    "executive.card.receivables_overdue": "Просроченная задолженность",
    "executive.card.tasks_overdue": "Просроченные задачи",

    "executive.action.schedule.delay": "Проект серьёзно отстаёт от графика",
    "executive.action.schedule.entries_overdue": "Просроченные позиции графика",
    "executive.action.schedule.milestones_missed": "Пропущенные вехи",
    "executive.action.cost.budget_overrun": "Затраты вышли за бюджет",
    "executive.action.quality.critical_defects": "Открытые критические дефекты",
    "executive.action.quality.defects_overdue": "Просроченные дефекты",
    "executive.action.procurement.deliveries_overdue": "Просроченные поставки",
    "executive.action.customer.receivables_overdue": "Просроченные платежи клиентов",
    "executive.action.construction.tasks_overdue": "Просроченные строительные задачи",

    "executive.severity.critical": "Критичная",
    "executive.severity.high": "Высокая",
    "executive.severity.medium": "Средняя",
    "executive.severity.low": "Низкая",

    "executive.impact.schedule": "Сроки",
    "executive.impact.cost": "Затраты",
    "executive.impact.quality": "Качество",
    "executive.impact.customer": "Клиент",
    "executive.impact.procurement": "Снабжение",
    "executive.impact.workforce": "Персонал",

    "executive.section.finance": "Финансы",
    "executive.section.progress": "Прогресс",
    "executive.section.schedule": "Сроки",
    "executive.section.quality": "Качество и задачи",
    "executive.section.procurement": "Снабжение",
    "executive.section.sales": "Продажи",
    "executive.section.workforce": "Персонал",
    "executive.section.customers": "Клиенты",
    "executive.section.scope_not_expressible":
      "Это число не рассчитывается сразу по нескольким проектам — доменный сервис работает только с одним проектом.",
    "executive.section.permission_required":
      "Для просмотра этого блока нужно отдельное доменное право.",

    "executive.settings.title": "Настройки панели",
    "executive.settings.subtitle":
      "Порядок карточек, скрытые виджеты и фильтры по умолчанию",
    "executive.settings.cardOrder": "Порядок карточек",
    "executive.settings.hiddenWidgets": "Скрытые виджеты",
    "executive.settings.defaultProject": "Проект по умолчанию",
    "executive.settings.defaultPortfolio": "Портфель по умолчанию",
    "executive.settings.dateRange": "Период по умолчанию",
    "executive.settings.compact": "Компактный вид",
    "executive.settings.saved": "Настройки сохранены",
    "executive.settings.savedViewsTitle": "Сохранённые представления",
    "executive.settings.savedViewsHint": "Набор фильтров сохраняется под именем",
    "executive.settings.none": "Не выбрано",

    "executive.savedView.name": "Название",
    "executive.savedView.slug": "Текстовый идентификатор",
    "executive.savedView.scope": "Область видимости",
    "executive.savedView.route": "Страница возврата",
    "executive.savedView.filters": "Фильтры",
    "executive.savedView.create": "Новое представление",
    "executive.savedView.update": "Обновить представление",
    "executive.savedView.delete": "Удалить представление",
    "executive.savedView.empty": "Сохранённых представлений нет",
    "executive.savedView.owner": "Владелец",
    "executive.savedView.shared": "Открыто всей компании",
    "executive.savedView.saved": "Представление сохранено",
    "executive.savedView.deleted": "Представление удалено",

    "executive.savedViewScope.private": "Только я",
    "executive.savedViewScope.company": "Вся компания",
  },

  en: {
    "executive.dashboard.title": "Executive dashboard",
    "executive.dashboard.subtitle":
      "Portfolio summary, project health and issues that cannot wait",
    "executive.dashboard.healthDistribution": "Health distribution",
    "executive.dashboard.healthDistributionHint": "Number of projects by health status",
    "executive.dashboard.projectsTotal": "Projects in total",
    "executive.dashboard.actionRequired": "Action required",
    "executive.dashboard.actionRequiredHint": "Issues ordered by the server-computed priority",
    "executive.dashboard.actionRequiredEmpty": "No open issues",
    "executive.dashboard.noProjects": "No projects found",
    "executive.dashboard.cachedData": "Cached data",
    "executive.dashboard.freshData": "Freshly computed data",
    "executive.dashboard.portfolioFilter": "Portfolio filter",
    "executive.dashboard.allPortfolios": "All portfolios",
    "executive.dashboard.allProjects": "All projects",
    "executive.dashboard.projectHealth": "Project health",
    "executive.dashboard.projectHealthHint": "Each project's status across six dimensions",
    "executive.dashboard.openSource": "Open the source record",
    "executive.dashboard.priority": "Priority",
    "executive.dashboard.priorityHint":
      "Priority = severity weight × impact weight × age factor",
    "executive.dashboard.severityWeight": "Severity weight",
    "executive.dashboard.impactWeight": "Impact weight",
    "executive.dashboard.ageFactor": "Age factor",
    "executive.dashboard.overdueDays": "Overdue days",
    "executive.dashboard.occurrences": "Occurrences",
    "executive.dashboard.viewProject": "Open project",
    "executive.dashboard.topCards": "Summary cards",
    "executive.dashboard.subnav": "Dashboard sections",

    "executive.card.projects": "Projects",
    "executive.card.budget": "Budget",
    "executive.card.actual": "Actual cost",
    "executive.card.variance_percent": "Variance, percent",
    "executive.card.units_sold": "Units sold",
    "executive.card.sell_through_rate": "Sell-through rate",
    "executive.card.receivables_overdue": "Overdue receivables",
    "executive.card.tasks_overdue": "Overdue tasks",

    "executive.action.schedule.delay": "The project is significantly behind schedule",
    "executive.action.schedule.entries_overdue": "Overdue schedule entries",
    "executive.action.schedule.milestones_missed": "Missed milestones",
    "executive.action.cost.budget_overrun": "Cost has gone over budget",
    "executive.action.quality.critical_defects": "Open critical defects",
    "executive.action.quality.defects_overdue": "Overdue defects",
    "executive.action.procurement.deliveries_overdue": "Overdue deliveries",
    "executive.action.customer.receivables_overdue": "Overdue customer payments",
    "executive.action.construction.tasks_overdue": "Overdue construction tasks",

    "executive.severity.critical": "Critical",
    "executive.severity.high": "High",
    "executive.severity.medium": "Medium",
    "executive.severity.low": "Low",

    "executive.impact.schedule": "Schedule",
    "executive.impact.cost": "Cost",
    "executive.impact.quality": "Quality",
    "executive.impact.customer": "Customer",
    "executive.impact.procurement": "Procurement",
    "executive.impact.workforce": "Workforce",

    "executive.section.finance": "Finance",
    "executive.section.progress": "Progress",
    "executive.section.schedule": "Schedule",
    "executive.section.quality": "Quality and tasks",
    "executive.section.procurement": "Procurement",
    "executive.section.sales": "Sales",
    "executive.section.workforce": "Workforce",
    "executive.section.customers": "Customers",
    "executive.section.scope_not_expressible":
      "This number cannot be computed across several projects at once — the domain service works with a single project only.",
    "executive.section.permission_required":
      "Viewing this block requires a separate domain permission.",

    "executive.settings.title": "Dashboard settings",
    "executive.settings.subtitle": "Card order, hidden widgets and default filters",
    "executive.settings.cardOrder": "Card order",
    "executive.settings.hiddenWidgets": "Hidden widgets",
    "executive.settings.defaultProject": "Default project",
    "executive.settings.defaultPortfolio": "Default portfolio",
    "executive.settings.dateRange": "Default period",
    "executive.settings.compact": "Compact view",
    "executive.settings.saved": "Settings saved",
    "executive.settings.savedViewsTitle": "Saved views",
    "executive.settings.savedViewsHint": "A set of filters stored under a name",
    "executive.settings.none": "Not selected",

    "executive.savedView.name": "Name",
    "executive.savedView.slug": "Slug",
    "executive.savedView.scope": "Visibility scope",
    "executive.savedView.route": "Target page",
    "executive.savedView.filters": "Filters",
    "executive.savedView.create": "New view",
    "executive.savedView.update": "Update view",
    "executive.savedView.delete": "Delete view",
    "executive.savedView.empty": "No saved views",
    "executive.savedView.owner": "Owner",
    "executive.savedView.shared": "Shared with the whole company",
    "executive.savedView.saved": "View saved",
    "executive.savedView.deleted": "View deleted",

    "executive.savedViewScope.private": "Only me",
    "executive.savedViewScope.company": "Whole company",
  },
};
