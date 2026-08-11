// Огоҳиномаҳои роҳбарӣ (Phase 10): категория, дараҷаи вазнинӣ ва ҳолати
// коркард.
//
// *** ЧАРО SEVERITY ВА STATUS ҶУДОанд ***
// «Вазнинӣ» хосияти худи ҳодиса аст (сервер онро аз қоида ҳисоб мекунад), ва
// «ҳолат» — марҳилаи КОРКАРДи он аз ҷониби одам. Омехтани онҳо (масалан
// `critical_resolved`) рӯйхати enum-ро таркиш медод ва филтри дуҷонибаро
// ғайриимкон мекард.

import type { ExecutiveNamespace } from "./types";

export const alerts: ExecutiveNamespace = {
  tg: {
    // --- бахш ---
    "executive.alerts.title": "Огоҳиномаҳо",
    "executive.alerts.subtitle": "Инҳирофҳое, ки диққати роҳбарро талаб мекунанд",
    "executive.alerts.field.category": "Категория",
    "executive.alerts.field.severity": "Дараҷа",
    "executive.alerts.field.status": "Ҳолат",
    "executive.alerts.field.raisedAt": "Санаи пайдоиш",
    "executive.alerts.field.acknowledgedAt": "Санаи қабул",
    "executive.alerts.field.resolvedAt": "Санаи ҳал",
    "executive.alerts.field.assignee": "Масъул",
    "executive.alerts.field.rule": "Қоида",
    "executive.alerts.field.threshold": "Ҳадди қоида",
    "executive.alerts.field.observed": "Қимати мушоҳидашуда",
    "executive.alerts.action.acknowledge": "Қабул кардан",
    "executive.alerts.action.resolve": "Ҳал кардан",
    "executive.alerts.action.dismiss": "Рад кардан",
    "executive.alerts.empty": "Огоҳиномаи кушода нест",

    // --- enum: категория ---
    "executive.alertCategory.schedule": "Ҷадвал",
    "executive.alertCategory.budget": "Буҷа",
    "executive.alertCategory.cash": "Пул",
    "executive.alertCategory.sales": "Фурӯш",
    "executive.alertCategory.quality": "Сифат",
    "executive.alertCategory.safety": "Бехатарӣ",
    "executive.alertCategory.workforce": "Қувваи корӣ",
    "executive.alertCategory.procurement": "Таъминот",
    "executive.alertCategory.customer": "Муштариён",
    "executive.alertCategory.system": "Система",

    // --- enum: дараҷаи вазнинӣ ---
    "executive.alertSeverity.info": "Иттилоот",
    "executive.alertSeverity.warning": "Ҳушдор",
    "executive.alertSeverity.critical": "Бӯҳронӣ",

    // --- enum: ҳолати коркард ---
    "executive.alertStatus.new": "Нав",
    "executive.alertStatus.acknowledged": "Қабулшуда",
    "executive.alertStatus.in_progress": "Дар кор",
    "executive.alertStatus.resolved": "Ҳалшуда",
    "executive.alertStatus.dismissed": "Радшуда",
  },

  ru: {
    "executive.alerts.title": "Оповещения",
    "executive.alerts.subtitle": "Отклонения, требующие внимания руководителя",
    "executive.alerts.field.category": "Категория",
    "executive.alerts.field.severity": "Уровень",
    "executive.alerts.field.status": "Статус",
    "executive.alerts.field.raisedAt": "Дата возникновения",
    "executive.alerts.field.acknowledgedAt": "Дата принятия",
    "executive.alerts.field.resolvedAt": "Дата решения",
    "executive.alerts.field.assignee": "Ответственный",
    "executive.alerts.field.rule": "Правило",
    "executive.alerts.field.threshold": "Порог правила",
    "executive.alerts.field.observed": "Наблюдаемое значение",
    "executive.alerts.action.acknowledge": "Принять",
    "executive.alerts.action.resolve": "Решить",
    "executive.alerts.action.dismiss": "Отклонить",
    "executive.alerts.empty": "Открытых оповещений нет",

    "executive.alertCategory.schedule": "Сроки",
    "executive.alertCategory.budget": "Бюджет",
    "executive.alertCategory.cash": "Деньги",
    "executive.alertCategory.sales": "Продажи",
    "executive.alertCategory.quality": "Качество",
    "executive.alertCategory.safety": "Безопасность",
    "executive.alertCategory.workforce": "Персонал",
    "executive.alertCategory.procurement": "Снабжение",
    "executive.alertCategory.customer": "Клиенты",
    "executive.alertCategory.system": "Система",

    "executive.alertSeverity.info": "Информация",
    "executive.alertSeverity.warning": "Предупреждение",
    "executive.alertSeverity.critical": "Критично",

    "executive.alertStatus.new": "Новое",
    "executive.alertStatus.acknowledged": "Принято",
    "executive.alertStatus.in_progress": "В работе",
    "executive.alertStatus.resolved": "Решено",
    "executive.alertStatus.dismissed": "Отклонено",
  },

  en: {
    "executive.alerts.title": "Alerts",
    "executive.alerts.subtitle": "Deviations that need executive attention",
    "executive.alerts.field.category": "Category",
    "executive.alerts.field.severity": "Severity",
    "executive.alerts.field.status": "Status",
    "executive.alerts.field.raisedAt": "Raised at",
    "executive.alerts.field.acknowledgedAt": "Acknowledged at",
    "executive.alerts.field.resolvedAt": "Resolved at",
    "executive.alerts.field.assignee": "Assignee",
    "executive.alerts.field.rule": "Rule",
    "executive.alerts.field.threshold": "Rule threshold",
    "executive.alerts.field.observed": "Observed value",
    "executive.alerts.action.acknowledge": "Acknowledge",
    "executive.alerts.action.resolve": "Resolve",
    "executive.alerts.action.dismiss": "Dismiss",
    "executive.alerts.empty": "No open alerts",

    "executive.alertCategory.schedule": "Schedule",
    "executive.alertCategory.budget": "Budget",
    "executive.alertCategory.cash": "Cash",
    "executive.alertCategory.sales": "Sales",
    "executive.alertCategory.quality": "Quality",
    "executive.alertCategory.safety": "Safety",
    "executive.alertCategory.workforce": "Workforce",
    "executive.alertCategory.procurement": "Procurement",
    "executive.alertCategory.customer": "Customers",
    "executive.alertCategory.system": "System",

    "executive.alertSeverity.info": "Info",
    "executive.alertSeverity.warning": "Warning",
    "executive.alertSeverity.critical": "Critical",

    "executive.alertStatus.new": "New",
    "executive.alertStatus.acknowledged": "Acknowledged",
    "executive.alertStatus.in_progress": "In progress",
    "executive.alertStatus.resolved": "Resolved",
    "executive.alertStatus.dismissed": "Dismissed",
  },
};
