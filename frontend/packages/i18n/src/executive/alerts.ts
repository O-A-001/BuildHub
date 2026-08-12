// Огоҳиномаҳои роҳбарӣ (Phase 10.6): категория, дараҷаи вазнинӣ, ҳолати
// коркард, оператори қоида ва РЕЕСТРИ МЕТРИКАҲО.
//
// *** ЧАРО SEVERITY ВА STATUS ҶУДОанд ***
// «Вазнинӣ» хосияти худи ҳодиса аст (сервер онро аз қоида ҳисоб мекунад), ва
// «ҳолат» — марҳилаи КОРКАРДи он аз ҷониби одам. Омехтани онҳо (масалан
// `critical_resolved`) рӯйхати enum-ро таркиш медод ва филтри дуҷонибаро
// ғайриимкон мекард.
//
// *** ЧАРО `executive.alert.metric.*` ДАР ҲАМИН ФАЙЛ АСТ ***
// `alert_metrics.py` калиди номро ХУДАШ ҳосил мекунад:
// `name_key = f"executive.alert.metric.{code}"`. Яъне ҳар метрикаи
// фаромӯшшуда дар конструктори қоида коди хомро нишон медиҳад — маҳз ҳамон
// камбудии §127. Ҳар 19 код ин ҷо ҳаст ва тести parity онро мебандад.
//
// *** ЧАРО `executive.alert.rule.*` ИН ҶО НЕСТ ***
// `title_key`-и огоҳии қоидавӣ `executive.alert.rule.{rule.code}` аст ва
// `rule.code`-ро КОРБАР месозад. Тарҷумаи он дар пакет ғайриимкон аст;
// UI калиди ҳалнашударо ба `executive.alerts.untitled` иваз мекунад ва номи
// қоидаро дар паҳлӯ нишон медиҳад.

import type { ExecutiveNamespace } from "./types";

export const alerts: ExecutiveNamespace = {
  tg: {
    // --- бахш ---
    "executive.alerts.title": "Огоҳиномаҳо",
    "executive.alerts.subtitle": "Инҳирофҳое, ки диққати роҳбарро талаб мекунанд",
    "executive.alerts.empty": "Огоҳиномаи кушода нест",
    "executive.alerts.untitled": "Огоҳиномаи бидуни ном",

    // --- майдонҳо ---
    "executive.alerts.field.category": "Категория",
    "executive.alerts.field.severity": "Дараҷа",
    "executive.alerts.field.status": "Ҳолат",
    "executive.alerts.field.raisedAt": "Санаи пайдоиш",
    "executive.alerts.field.lastSeenAt": "Дидаи охирин",
    "executive.alerts.field.acknowledgedAt": "Санаи қабул",
    "executive.alerts.field.resolvedAt": "Санаи ҳал",
    "executive.alerts.field.assignee": "Масъул",
    "executive.alerts.field.rule": "Қоида",
    "executive.alerts.field.threshold": "Ҳадди қоида",
    "executive.alerts.field.observed": "Қимати мушоҳидашуда",
    "executive.alerts.field.occurrences": "Шумораи такрор",
    "executive.alerts.field.project": "Лоиҳа",
    "executive.alerts.field.note": "Ёддошт",
    "executive.alerts.field.reason": "Сабаб",

    // --- амалҳо ---
    "executive.alerts.action.acknowledge": "Қабул кардан",
    "executive.alerts.action.assign": "Супоридан",
    "executive.alerts.action.resolve": "Ҳал кардан",
    "executive.alerts.action.dismiss": "Рад кардан",
    "executive.alerts.action.evaluate": "Ҳозир арзёбӣ кардан",

    // --- манбаъ (§132) ---
    "executive.alerts.source": "Манбаъ",
    "executive.alerts.openSource": "Кушодани манбаъ",
    "executive.alerts.sourceMissing": "Манбаи ин огоҳинома маълум нест",
    "executive.alerts.readyForReview": "Барои баррасӣ тайёр",

    // --- диалогҳо ---
    "executive.alerts.dismissTitle": "Рад кардани огоҳинома",
    "executive.alerts.dismissHint": "Бе сабаб рад кардан ҳазфи хомӯш мешуд — сабаб ҳатмист.",
    "executive.alerts.resolveTitle": "Ҳал кардани огоҳинома",
    "executive.alerts.resolveHint": "Сабаб ихтиёрист, вале баъди як моҳ маҳз ҳамон хонда мешавад.",
    "executive.alerts.assignTitle": "Супоридан ба корбар",
    "executive.alerts.assignUser": "Корбар",
    "executive.alerts.alreadyResolved": "Ин огоҳинома аллакай ҳал шудааст.",
    "executive.alerts.confirm": "Тасдиқ",

    // --- филтрҳо ---
    "executive.alerts.allCategories": "Ҳамаи категорияҳо",
    "executive.alerts.allSeverities": "Ҳамаи дараҷаҳо",
    "executive.alerts.allStatuses": "Ҳамаи ҳолатҳо",
    "executive.alerts.allProjects": "Ҳамаи лоиҳаҳо",

    // --- қоидаҳо ---
    "executive.alerts.rulesTitle": "Қоидаҳои огоҳинома",
    "executive.alerts.rulesSubtitle": "Метрика · оператор · остона — ҳеҷ ифодаи худсохт",
    "executive.alerts.rulesEmpty": "Қоида сохта нашудааст",
    "executive.alerts.ruleCreate": "Қоидаи нав",
    "executive.alerts.ruleDelete": "Ҳазфи қоида",
    "executive.alerts.ruleCode": "Коди қоида",
    "executive.alerts.ruleName": "Ном",
    "executive.alerts.ruleDescription": "Тавсиф",
    "executive.alerts.ruleMetric": "Метрика",
    "executive.alerts.ruleMetricHint":
      "Танҳо метрикаҳои реестри сервер; вуруди озод пешбинӣ нашудааст.",
    "executive.alerts.ruleOperator": "Оператор",
    "executive.alerts.ruleThreshold": "Остона",
    "executive.alerts.ruleSeverity": "Дараҷа",
    "executive.alerts.ruleActive": "Фаъол",
    "executive.alerts.ruleAutoResolve": "Ҳалли худкор",
    "executive.alerts.ruleAutoResolveHint":
      "Ҳангоми хомӯш будан огоҳинома кушода мемонад ва нишонаи «барои баррасӣ тайёр» мегирад.",
    "executive.alerts.ruleCooldown": "Танаффус, соат",
    "executive.alerts.ruleUnit": "Воҳид",
    "executive.alerts.rulePermission": "Иҷозати лозимӣ",
    "executive.alerts.selectMetric": "Метрикаро интихоб кунед",

    // --- натиҷаи арзёбӣ ---
    "executive.alerts.evaluateTitle": "Натиҷаи арзёбӣ",
    "executive.alerts.evaluateRules": "Қоидаҳо",
    "executive.alerts.evaluateRows": "Сатрҳои лоиҳа",
    "executive.alerts.evaluateCreated": "Сохта шуд",
    "executive.alerts.evaluateUpdated": "Навсозӣ шуд",
    "executive.alerts.evaluateResolved": "Ҳал шуд",
    "executive.alerts.evaluateFlagged": "Барои баррасӣ",
    "executive.alerts.evaluateSkipped": "Сарфи назар шуд",

    // --- enum: категория (`AlertCategory`, 11 домен) ---
    "executive.alertCategory.schedule": "Ҷадвал",
    "executive.alertCategory.finance": "Молия",
    "executive.alertCategory.sales": "Фурӯш",
    "executive.alertCategory.procurement": "Таъминот",
    "executive.alertCategory.warehouse": "Анбор",
    "executive.alertCategory.quality": "Сифат",
    "executive.alertCategory.workforce": "Қувваи корӣ",
    "executive.alertCategory.customer": "Муштариён",
    "executive.alertCategory.handover": "Супоридан",
    "executive.alertCategory.compliance": "Мутобиқат",
    "executive.alertCategory.system": "Система",

    // --- enum: дараҷаи вазнинӣ ---
    "executive.alertSeverity.info": "Иттилоот",
    "executive.alertSeverity.warning": "Ҳушдор",
    "executive.alertSeverity.high": "Баланд",
    "executive.alertSeverity.critical": "Бӯҳронӣ",

    // --- enum: ҳолати коркард ---
    "executive.alertStatus.open": "Кушода",
    "executive.alertStatus.acknowledged": "Қабулшуда",
    "executive.alertStatus.in_progress": "Дар кор",
    "executive.alertStatus.resolved": "Ҳалшуда",
    "executive.alertStatus.dismissed": "Радшуда",

    // --- enum: оператори қоида ---
    "executive.alertOperator.gt": "Зиёда аз",
    "executive.alertOperator.gte": "Зиёда ё баробар",
    "executive.alertOperator.lt": "Камтар аз",
    "executive.alertOperator.lte": "Камтар ё баробар",
    "executive.alertOperator.eq": "Баробар ба",

    // --- реестри метрика (`alert_metrics.ALERT_METRICS`, 19 код) ---
    "executive.alert.metric.schedule.delay_days": "Таъхири ҷадвал, рӯз",
    "executive.alert.metric.schedule.entries_overdue": "Бандҳои ҷадвали мӯҳлатгузашта",
    "executive.alert.metric.schedule.milestones_missed": "Марҳилаҳои аз даст рафта",
    "executive.alert.metric.schedule.progress_variance": "Инҳирофи пешрафт",
    "executive.alert.metric.finance.vac": "Инҳирофи пешбинишудаи буҷа",
    "executive.alert.metric.finance.variance_percent": "Инҳирофи буҷа, %",
    "executive.alert.metric.finance.budget_utilization": "Истифодаи буҷа, %",
    "executive.alert.metric.quality.defects_critical_open": "Нуқсҳои бӯҳронии кушода",
    "executive.alert.metric.quality.defects_overdue": "Нуқсҳои мӯҳлатгузашта",
    "executive.alert.metric.quality.tasks_overdue": "Вазифаҳои мӯҳлатгузашта",
    "executive.alert.metric.procurement.orders_overdue": "Фармоишҳои мӯҳлатгузашта",
    "executive.alert.metric.procurement.requests_pending": "Дархостҳои интизорӣ",
    "executive.alert.metric.sales.units_available": "Воҳидҳои дастрас",
    "executive.alert.metric.sales.sell_through_rate": "Сатҳи фурӯш, %",
    "executive.alert.metric.customer.receivables_overdue": "Қарзи мӯҳлатгузашта",
    "executive.alert.metric.customer.receivables_overdue_items": "Пардохтҳои мӯҳлатгузашта",
    "executive.alert.metric.customer.collection_rate": "Сатҳи ҷамъоварӣ, %",
    "executive.alert.metric.workforce.present_today": "Ҳозирон имрӯз",
    "executive.alert.metric.workforce.presence_rate": "Сатҳи ҳозирӣ, %",
  },

  ru: {
    "executive.alerts.title": "Оповещения",
    "executive.alerts.subtitle": "Отклонения, требующие внимания руководителя",
    "executive.alerts.empty": "Открытых оповещений нет",
    "executive.alerts.untitled": "Оповещение без названия",

    "executive.alerts.field.category": "Категория",
    "executive.alerts.field.severity": "Уровень",
    "executive.alerts.field.status": "Статус",
    "executive.alerts.field.raisedAt": "Дата возникновения",
    "executive.alerts.field.lastSeenAt": "Последнее появление",
    "executive.alerts.field.acknowledgedAt": "Дата принятия",
    "executive.alerts.field.resolvedAt": "Дата решения",
    "executive.alerts.field.assignee": "Ответственный",
    "executive.alerts.field.rule": "Правило",
    "executive.alerts.field.threshold": "Порог правила",
    "executive.alerts.field.observed": "Наблюдаемое значение",
    "executive.alerts.field.occurrences": "Число повторов",
    "executive.alerts.field.project": "Проект",
    "executive.alerts.field.note": "Заметка",
    "executive.alerts.field.reason": "Причина",

    "executive.alerts.action.acknowledge": "Принять",
    "executive.alerts.action.assign": "Назначить",
    "executive.alerts.action.resolve": "Решить",
    "executive.alerts.action.dismiss": "Отклонить",
    "executive.alerts.action.evaluate": "Оценить сейчас",

    "executive.alerts.source": "Источник",
    "executive.alerts.openSource": "Открыть источник",
    "executive.alerts.sourceMissing": "Источник этого оповещения неизвестен",
    "executive.alerts.readyForReview": "Готово к пересмотру",

    "executive.alerts.dismissTitle": "Отклонение оповещения",
    "executive.alerts.dismissHint":
      "Отклонение без причины стало бы тихим удалением — причина обязательна.",
    "executive.alerts.resolveTitle": "Решение оповещения",
    "executive.alerts.resolveHint":
      "Причина необязательна, но через месяц читают именно её.",
    "executive.alerts.assignTitle": "Назначить пользователю",
    "executive.alerts.assignUser": "Пользователь",
    "executive.alerts.alreadyResolved": "Это оповещение уже решено.",
    "executive.alerts.confirm": "Подтвердить",

    "executive.alerts.allCategories": "Все категории",
    "executive.alerts.allSeverities": "Все уровни",
    "executive.alerts.allStatuses": "Все статусы",
    "executive.alerts.allProjects": "Все проекты",

    "executive.alerts.rulesTitle": "Правила оповещений",
    "executive.alerts.rulesSubtitle": "Метрика · оператор · порог — без произвольных выражений",
    "executive.alerts.rulesEmpty": "Правил пока нет",
    "executive.alerts.ruleCreate": "Новое правило",
    "executive.alerts.ruleDelete": "Удалить правило",
    "executive.alerts.ruleCode": "Код правила",
    "executive.alerts.ruleName": "Название",
    "executive.alerts.ruleDescription": "Описание",
    "executive.alerts.ruleMetric": "Метрика",
    "executive.alerts.ruleMetricHint":
      "Только метрики реестра сервера; свободный ввод не предусмотрен.",
    "executive.alerts.ruleOperator": "Оператор",
    "executive.alerts.ruleThreshold": "Порог",
    "executive.alerts.ruleSeverity": "Уровень",
    "executive.alerts.ruleActive": "Активно",
    "executive.alerts.ruleAutoResolve": "Авторешение",
    "executive.alerts.ruleAutoResolveHint":
      "Если выключено, оповещение остаётся открытым и помечается «готово к пересмотру».",
    "executive.alerts.ruleCooldown": "Пауза, часов",
    "executive.alerts.ruleUnit": "Единица",
    "executive.alerts.rulePermission": "Требуемое право",
    "executive.alerts.selectMetric": "Выберите метрику",

    "executive.alerts.evaluateTitle": "Результат оценки",
    "executive.alerts.evaluateRules": "Правила",
    "executive.alerts.evaluateRows": "Строки проектов",
    "executive.alerts.evaluateCreated": "Создано",
    "executive.alerts.evaluateUpdated": "Обновлено",
    "executive.alerts.evaluateResolved": "Решено",
    "executive.alerts.evaluateFlagged": "На пересмотр",
    "executive.alerts.evaluateSkipped": "Пропущено",

    "executive.alertCategory.schedule": "Сроки",
    "executive.alertCategory.finance": "Финансы",
    "executive.alertCategory.sales": "Продажи",
    "executive.alertCategory.procurement": "Снабжение",
    "executive.alertCategory.warehouse": "Склад",
    "executive.alertCategory.quality": "Качество",
    "executive.alertCategory.workforce": "Персонал",
    "executive.alertCategory.customer": "Клиенты",
    "executive.alertCategory.handover": "Передача",
    "executive.alertCategory.compliance": "Соответствие",
    "executive.alertCategory.system": "Система",

    "executive.alertSeverity.info": "Информация",
    "executive.alertSeverity.warning": "Предупреждение",
    "executive.alertSeverity.high": "Высокий",
    "executive.alertSeverity.critical": "Критично",

    "executive.alertStatus.open": "Открыто",
    "executive.alertStatus.acknowledged": "Принято",
    "executive.alertStatus.in_progress": "В работе",
    "executive.alertStatus.resolved": "Решено",
    "executive.alertStatus.dismissed": "Отклонено",

    "executive.alertOperator.gt": "Больше",
    "executive.alertOperator.gte": "Больше или равно",
    "executive.alertOperator.lt": "Меньше",
    "executive.alertOperator.lte": "Меньше или равно",
    "executive.alertOperator.eq": "Равно",

    "executive.alert.metric.schedule.delay_days": "Задержка графика, дней",
    "executive.alert.metric.schedule.entries_overdue": "Просроченные позиции графика",
    "executive.alert.metric.schedule.milestones_missed": "Упущенные вехи",
    "executive.alert.metric.schedule.progress_variance": "Отклонение прогресса",
    "executive.alert.metric.finance.vac": "Прогнозное отклонение бюджета",
    "executive.alert.metric.finance.variance_percent": "Отклонение бюджета, %",
    "executive.alert.metric.finance.budget_utilization": "Использование бюджета, %",
    "executive.alert.metric.quality.defects_critical_open": "Открытые критические дефекты",
    "executive.alert.metric.quality.defects_overdue": "Просроченные дефекты",
    "executive.alert.metric.quality.tasks_overdue": "Просроченные задачи",
    "executive.alert.metric.procurement.orders_overdue": "Просроченные заказы",
    "executive.alert.metric.procurement.requests_pending": "Заявки в ожидании",
    "executive.alert.metric.sales.units_available": "Доступные объекты",
    "executive.alert.metric.sales.sell_through_rate": "Уровень продаж, %",
    "executive.alert.metric.customer.receivables_overdue": "Просроченная задолженность",
    "executive.alert.metric.customer.receivables_overdue_items": "Просроченные платежи",
    "executive.alert.metric.customer.collection_rate": "Уровень сбора, %",
    "executive.alert.metric.workforce.present_today": "Присутствующие сегодня",
    "executive.alert.metric.workforce.presence_rate": "Уровень присутствия, %",
  },

  en: {
    "executive.alerts.title": "Alerts",
    "executive.alerts.subtitle": "Deviations that need executive attention",
    "executive.alerts.empty": "No open alerts",
    "executive.alerts.untitled": "Untitled alert",

    "executive.alerts.field.category": "Category",
    "executive.alerts.field.severity": "Severity",
    "executive.alerts.field.status": "Status",
    "executive.alerts.field.raisedAt": "Raised at",
    "executive.alerts.field.lastSeenAt": "Last seen at",
    "executive.alerts.field.acknowledgedAt": "Acknowledged at",
    "executive.alerts.field.resolvedAt": "Resolved at",
    "executive.alerts.field.assignee": "Assignee",
    "executive.alerts.field.rule": "Rule",
    "executive.alerts.field.threshold": "Rule threshold",
    "executive.alerts.field.observed": "Observed value",
    "executive.alerts.field.occurrences": "Occurrences",
    "executive.alerts.field.project": "Project",
    "executive.alerts.field.note": "Note",
    "executive.alerts.field.reason": "Reason",

    "executive.alerts.action.acknowledge": "Acknowledge",
    "executive.alerts.action.assign": "Assign",
    "executive.alerts.action.resolve": "Resolve",
    "executive.alerts.action.dismiss": "Dismiss",
    "executive.alerts.action.evaluate": "Evaluate now",

    "executive.alerts.source": "Source",
    "executive.alerts.openSource": "Open the source",
    "executive.alerts.sourceMissing": "The source of this alert is unknown",
    "executive.alerts.readyForReview": "Ready for review",

    "executive.alerts.dismissTitle": "Dismiss the alert",
    "executive.alerts.dismissHint":
      "Dismissing without a reason would be a silent delete — a reason is required.",
    "executive.alerts.resolveTitle": "Resolve the alert",
    "executive.alerts.resolveHint":
      "The reason is optional, but a month later it is the only thing anyone reads.",
    "executive.alerts.assignTitle": "Assign to a user",
    "executive.alerts.assignUser": "User",
    "executive.alerts.alreadyResolved": "This alert has already been resolved.",
    "executive.alerts.confirm": "Confirm",

    "executive.alerts.allCategories": "All categories",
    "executive.alerts.allSeverities": "All severities",
    "executive.alerts.allStatuses": "All statuses",
    "executive.alerts.allProjects": "All projects",

    "executive.alerts.rulesTitle": "Alert rules",
    "executive.alerts.rulesSubtitle": "Metric · operator · threshold — no free-form expressions",
    "executive.alerts.rulesEmpty": "No rules yet",
    "executive.alerts.ruleCreate": "New rule",
    "executive.alerts.ruleDelete": "Delete rule",
    "executive.alerts.ruleCode": "Rule code",
    "executive.alerts.ruleName": "Name",
    "executive.alerts.ruleDescription": "Description",
    "executive.alerts.ruleMetric": "Metric",
    "executive.alerts.ruleMetricHint":
      "Only metrics from the server registry; free-form input is not offered.",
    "executive.alerts.ruleOperator": "Operator",
    "executive.alerts.ruleThreshold": "Threshold",
    "executive.alerts.ruleSeverity": "Severity",
    "executive.alerts.ruleActive": "Active",
    "executive.alerts.ruleAutoResolve": "Auto-resolve",
    "executive.alerts.ruleAutoResolveHint":
      "When off, the alert stays open and is flagged as ready for review.",
    "executive.alerts.ruleCooldown": "Cooldown, hours",
    "executive.alerts.ruleUnit": "Unit",
    "executive.alerts.rulePermission": "Required permission",
    "executive.alerts.selectMetric": "Choose a metric",

    "executive.alerts.evaluateTitle": "Evaluation result",
    "executive.alerts.evaluateRules": "Rules",
    "executive.alerts.evaluateRows": "Project rows",
    "executive.alerts.evaluateCreated": "Created",
    "executive.alerts.evaluateUpdated": "Updated",
    "executive.alerts.evaluateResolved": "Resolved",
    "executive.alerts.evaluateFlagged": "Flagged for review",
    "executive.alerts.evaluateSkipped": "Skipped",

    "executive.alertCategory.schedule": "Schedule",
    "executive.alertCategory.finance": "Finance",
    "executive.alertCategory.sales": "Sales",
    "executive.alertCategory.procurement": "Procurement",
    "executive.alertCategory.warehouse": "Warehouse",
    "executive.alertCategory.quality": "Quality",
    "executive.alertCategory.workforce": "Workforce",
    "executive.alertCategory.customer": "Customers",
    "executive.alertCategory.handover": "Handover",
    "executive.alertCategory.compliance": "Compliance",
    "executive.alertCategory.system": "System",

    "executive.alertSeverity.info": "Info",
    "executive.alertSeverity.warning": "Warning",
    "executive.alertSeverity.high": "High",
    "executive.alertSeverity.critical": "Critical",

    "executive.alertStatus.open": "Open",
    "executive.alertStatus.acknowledged": "Acknowledged",
    "executive.alertStatus.in_progress": "In progress",
    "executive.alertStatus.resolved": "Resolved",
    "executive.alertStatus.dismissed": "Dismissed",

    "executive.alertOperator.gt": "Greater than",
    "executive.alertOperator.gte": "Greater than or equal",
    "executive.alertOperator.lt": "Less than",
    "executive.alertOperator.lte": "Less than or equal",
    "executive.alertOperator.eq": "Equal to",

    "executive.alert.metric.schedule.delay_days": "Schedule delay, days",
    "executive.alert.metric.schedule.entries_overdue": "Overdue schedule entries",
    "executive.alert.metric.schedule.milestones_missed": "Missed milestones",
    "executive.alert.metric.schedule.progress_variance": "Progress variance",
    "executive.alert.metric.finance.vac": "Variance at completion",
    "executive.alert.metric.finance.variance_percent": "Budget variance, %",
    "executive.alert.metric.finance.budget_utilization": "Budget utilization, %",
    "executive.alert.metric.quality.defects_critical_open": "Open critical defects",
    "executive.alert.metric.quality.defects_overdue": "Overdue defects",
    "executive.alert.metric.quality.tasks_overdue": "Overdue tasks",
    "executive.alert.metric.procurement.orders_overdue": "Overdue purchase orders",
    "executive.alert.metric.procurement.requests_pending": "Pending purchase requests",
    "executive.alert.metric.sales.units_available": "Available units",
    "executive.alert.metric.sales.sell_through_rate": "Sell-through rate, %",
    "executive.alert.metric.customer.receivables_overdue": "Overdue receivables",
    "executive.alert.metric.customer.receivables_overdue_items": "Overdue receivable items",
    "executive.alert.metric.customer.collection_rate": "Collection rate, %",
    "executive.alert.metric.workforce.present_today": "Present today",
    "executive.alert.metric.workforce.presence_rate": "Presence rate, %",
  },
};
