// Таҳлили модули сохтмон: ҳисоботи пешрафти лоиҳа, муқоиса бо baseline ва
// роҳи критикӣ.
//
// Манбаи номи майдонҳо:
//   `serializers_progress.py` — `ProjectProgressReportSerializer`,
//     `ProgressNodeReportSerializer`, `ProgressBuildingReportSerializer`
//     (ҷавоби `GET /construction/projects/{id}/progress/`);
//   `serializers_schedule.py` — `BaselineCompareResponseSerializer`,
//     `BaselineCompareSummarySerializer`, `BaselineCompareRowSerializer`,
//     `CriticalPathResponseSerializer`, `CriticalPathNodeSerializer`.
//
// Ҳолати сатри муқоиса дар `status.ts` аст
// (`construction.baselineRow.*`) — он ҳамон рамзи
// `services_schedule.COMPARE_*` аст.

import type { ConstructionNamespace } from "./types";

export const analytics: ConstructionNamespace = {
  tg: {
    // --- ҳисоботи пешрафти лоиҳа ---
    "construction.analytics.progress.title": "Пешрафти лоиҳа",
    "construction.analytics.progress.subtitle": "Ҷамъбасти пешрафт аз рӯи дарахти WBS",
    "construction.analytics.progress.field.asOf": "Ба ҳолати сана",
    "construction.analytics.progress.field.method": "Усули ҷамъбаст",
    "construction.analytics.progress.field.percent": "Пешрафти умумӣ, %",
    "construction.analytics.progress.field.plannedProgress": "Пешрафти нақшавӣ, %",
    "construction.analytics.progress.field.actualProgress": "Пешрафти воқеӣ, %",
    "construction.analytics.progress.field.variance": "Фарқият, %",
    "construction.analytics.progress.field.scheduleDelayDays": "Таъхир аз ҷадвал, рӯз",
    "construction.analytics.progress.field.forecastCompletion": "Анҷоми пешбинишуда",
    "construction.analytics.progress.field.atRisk": "Зери хатар",
    "construction.analytics.progress.field.isStale": "Маълумот кӯҳна",
    "construction.analytics.progress.field.lastProgressAt": "Эълони охирин",
    "construction.analytics.progress.field.plannedStart": "Оғози нақшавӣ",
    "construction.analytics.progress.field.plannedEnd": "Анҷоми нақшавӣ",
    "construction.analytics.progress.atRiskHint":
      "Лоиҳа зери хатар аст: фарқияти нақша ва воқеият аз ҳадди иҷозат гузашт.",
    "construction.analytics.progress.staleHint":
      "Эълони пешрафт кӯҳна аст — рақамҳо метавонанд воқеиятро инъикос накунанд.",
    "construction.analytics.progress.aheadOfPlan": "Пеш аз нақша",
    "construction.analytics.progress.behindPlan": "Ақиб аз нақша",
    "construction.analytics.progress.onPlan": "Мувофиқи нақша",

    // --- сатри дарахти ҳисобот ---
    "construction.analytics.node.title": "Пешрафт аз рӯи гиреҳҳо",
    "construction.analytics.node.field.code": "Код",
    "construction.analytics.node.field.name": "Ном",
    "construction.analytics.node.field.nodeType": "Навъи гиреҳ",
    "construction.analytics.node.field.depth": "Умқ",
    "construction.analytics.node.field.weight": "Вазн",
    "construction.analytics.node.field.percent": "Пешрафт, %",
    "construction.analytics.node.field.ownPercent": "Пешрафти худӣ, %",
    "construction.analytics.node.field.plannedQuantity": "Миқдори нақшавӣ",
    "construction.analytics.node.field.completedQuantity": "Миқдори иҷрошуда",
    "construction.analytics.node.field.unit": "Воҳиди ченак",
    "construction.analytics.node.field.isLeaf": "Гиреҳи ниҳоӣ",
    "construction.analytics.node.field.hasOwnProgress": "Пешрафти худӣ дорад",
    "construction.analytics.node.rollupHint":
      "Пешрафти гиреҳи волид аз фарзандон ҷамъ мешавад; пешрафти худӣ танҳо барои гиреҳи ниҳоӣ маъно дорад.",

    // --- ҷамъбаст аз рӯи бино ---
    "construction.analytics.building.title": "Пешрафт аз рӯи биноҳо",
    "construction.analytics.building.field.building": "Бино",
    "construction.analytics.building.field.percent": "Пешрафт, %",
    "construction.analytics.building.field.nodeCount": "Шумораи гиреҳҳо",
    "construction.analytics.building.emptyTitle": "Маълумот аз рӯи биноҳо нест",

    // --- муқоиса бо baseline ---
    "construction.analytics.baseline.title": "Муқоиса бо baseline",
    "construction.analytics.baseline.subtitle": "Нақшаи ҷорӣ бар зидди нақшаи собитшуда",
    "construction.analytics.baseline.field.baselineName": "Номи baseline",
    "construction.analytics.baseline.field.capturedAt": "Санаи гирифтан",
    "construction.analytics.baseline.field.isActive": "Фаъол",
    "construction.analytics.baseline.summary.total": "Ҳамагӣ сатрҳо",
    "construction.analytics.baseline.summary.onTrack": "Мувофиқи нақша",
    "construction.analytics.baseline.summary.delayed": "Бо таъхир",
    "construction.analytics.baseline.summary.ahead": "Пеш аз нақша",
    "construction.analytics.baseline.summary.removed": "Аз нақша хориҷ шуд",
    "construction.analytics.baseline.summary.added": "Ба нақша илова шуд",
    "construction.analytics.baseline.summary.maxFinishSlip": "Бузургтарин таъхири анҷом, рӯз",
    "construction.analytics.baseline.row.nodeCode": "Коди гиреҳ",
    "construction.analytics.baseline.row.nodeName": "Номи гиреҳ",
    "construction.analytics.baseline.row.baselineStart": "Оғоз (baseline)",
    "construction.analytics.baseline.row.baselineEnd": "Анҷом (baseline)",
    "construction.analytics.baseline.row.currentStart": "Оғози ҷорӣ",
    "construction.analytics.baseline.row.currentEnd": "Анҷоми ҷорӣ",
    "construction.analytics.baseline.row.startVariance": "Фарқияти оғоз, рӯз",
    "construction.analytics.baseline.row.finishVariance": "Фарқияти анҷом, рӯз",
    "construction.analytics.baseline.row.status": "Ҳолати сатр",
    "construction.analytics.baseline.emptyTitle": "Baseline барои муқоиса нест",
    "construction.analytics.baseline.emptyHint":
      "Аввал baseline гиред — бе он таъхирро ҳисоб кардан мумкин нест.",

    // --- роҳи критикӣ ---
    "construction.analytics.criticalPath.title": "Роҳи критикӣ",
    "construction.analytics.criticalPath.subtitle":
      "Кадом корҳо санаи анҷоми лоиҳаро муайян мекунанд",
    "construction.analytics.criticalPath.field.projectStart": "Оғози лоиҳа",
    "construction.analytics.criticalPath.field.projectFinish": "Анҷоми лоиҳа",
    "construction.analytics.criticalPath.field.code": "Код",
    "construction.analytics.criticalPath.field.name": "Ном",
    "construction.analytics.criticalPath.field.durationDays": "Давомнокӣ, рӯз",
    "construction.analytics.criticalPath.field.earlyStart": "Оғози барвақт",
    "construction.analytics.criticalPath.field.earlyFinish": "Анҷоми барвақт",
    "construction.analytics.criticalPath.field.lateStart": "Оғози дертар",
    "construction.analytics.criticalPath.field.lateFinish": "Анҷоми дертар",
    "construction.analytics.criticalPath.field.totalFloat": "Захираи вақт, рӯз",
    "construction.analytics.criticalPath.field.isCritical": "Критикӣ",
    "construction.analytics.criticalPath.field.isNearCritical": "Наздик ба критикӣ",
    "construction.analytics.criticalPath.field.isBlocked": "Баста",
    "construction.analytics.criticalPath.field.blockedBy": "Бо кадом корҳо баста",
    "construction.analytics.criticalPath.field.deadline": "Мӯҳлати ниҳоӣ",
    "construction.analytics.criticalPath.field.isLate": "Аз мӯҳлат гузашт",
    "construction.analytics.criticalPath.field.daysLate": "Таъхир, рӯз",
    "construction.analytics.criticalPath.floatHint":
      "Захираи вақти сифр маънои онро дорад, ки як рӯзи таъхир тамоми лоиҳаро мекашад.",
    "construction.analytics.criticalPath.emptyTitle": "Роҳи критикӣ ҳисоб нашуд",
    "construction.analytics.criticalPath.emptyHint":
      "Барои ҳисоб санаҳо ва вобастагиҳо лозиманд.",
  },

  ru: {
    // --- отчёт о прогрессе проекта ---
    "construction.analytics.progress.title": "Прогресс проекта",
    "construction.analytics.progress.subtitle": "Свод прогресса по дереву WBS",
    "construction.analytics.progress.field.asOf": "По состоянию на дату",
    "construction.analytics.progress.field.method": "Метод свода",
    "construction.analytics.progress.field.percent": "Общий прогресс, %",
    "construction.analytics.progress.field.plannedProgress": "Плановый прогресс, %",
    "construction.analytics.progress.field.actualProgress": "Фактический прогресс, %",
    "construction.analytics.progress.field.variance": "Отклонение, %",
    "construction.analytics.progress.field.scheduleDelayDays": "Отставание от графика, дней",
    "construction.analytics.progress.field.forecastCompletion": "Прогноз завершения",
    "construction.analytics.progress.field.atRisk": "Под угрозой",
    "construction.analytics.progress.field.isStale": "Данные устарели",
    "construction.analytics.progress.field.lastProgressAt": "Последнее объявление",
    "construction.analytics.progress.field.plannedStart": "Плановое начало",
    "construction.analytics.progress.field.plannedEnd": "Плановое окончание",
    "construction.analytics.progress.atRiskHint":
      "Проект под угрозой: расхождение плана и факта превысило допустимый порог.",
    "construction.analytics.progress.staleHint":
      "Объявления прогресса устарели — цифры могут не отражать реальность.",
    "construction.analytics.progress.aheadOfPlan": "С опережением плана",
    "construction.analytics.progress.behindPlan": "С отставанием от плана",
    "construction.analytics.progress.onPlan": "По плану",

    // --- строки дерева отчёта ---
    "construction.analytics.node.title": "Прогресс по узлам",
    "construction.analytics.node.field.code": "Код",
    "construction.analytics.node.field.name": "Название",
    "construction.analytics.node.field.nodeType": "Тип узла",
    "construction.analytics.node.field.depth": "Глубина",
    "construction.analytics.node.field.weight": "Вес",
    "construction.analytics.node.field.percent": "Прогресс, %",
    "construction.analytics.node.field.ownPercent": "Собственный прогресс, %",
    "construction.analytics.node.field.plannedQuantity": "Плановое количество",
    "construction.analytics.node.field.completedQuantity": "Выполненное количество",
    "construction.analytics.node.field.unit": "Единица измерения",
    "construction.analytics.node.field.isLeaf": "Конечный узел",
    "construction.analytics.node.field.hasOwnProgress": "Есть собственный прогресс",
    "construction.analytics.node.rollupHint":
      "Прогресс родителя складывается из потомков; собственный прогресс имеет смысл только у конечного узла.",

    // --- свод по зданиям ---
    "construction.analytics.building.title": "Прогресс по зданиям",
    "construction.analytics.building.field.building": "Здание",
    "construction.analytics.building.field.percent": "Прогресс, %",
    "construction.analytics.building.field.nodeCount": "Количество узлов",
    "construction.analytics.building.emptyTitle": "Данных по зданиям нет",

    // --- сравнение с базовым планом ---
    "construction.analytics.baseline.title": "Сравнение с базовым планом",
    "construction.analytics.baseline.subtitle": "Текущий план против зафиксированного",
    "construction.analytics.baseline.field.baselineName": "Название базового плана",
    "construction.analytics.baseline.field.capturedAt": "Дата снятия",
    "construction.analytics.baseline.field.isActive": "Активный",
    "construction.analytics.baseline.summary.total": "Всего строк",
    "construction.analytics.baseline.summary.onTrack": "По плану",
    "construction.analytics.baseline.summary.delayed": "С отставанием",
    "construction.analytics.baseline.summary.ahead": "С опережением",
    "construction.analytics.baseline.summary.removed": "Удалено из плана",
    "construction.analytics.baseline.summary.added": "Добавлено в план",
    "construction.analytics.baseline.summary.maxFinishSlip":
      "Максимальное смещение окончания, дней",
    "construction.analytics.baseline.row.nodeCode": "Код узла",
    "construction.analytics.baseline.row.nodeName": "Название узла",
    "construction.analytics.baseline.row.baselineStart": "Начало (базовый план)",
    "construction.analytics.baseline.row.baselineEnd": "Окончание (базовый план)",
    "construction.analytics.baseline.row.currentStart": "Текущее начало",
    "construction.analytics.baseline.row.currentEnd": "Текущее окончание",
    "construction.analytics.baseline.row.startVariance": "Отклонение начала, дней",
    "construction.analytics.baseline.row.finishVariance": "Отклонение окончания, дней",
    "construction.analytics.baseline.row.status": "Статус строки",
    "construction.analytics.baseline.emptyTitle": "Базового плана для сравнения нет",
    "construction.analytics.baseline.emptyHint":
      "Сначала снимите базовый план — без него отставание не посчитать.",

    // --- критический путь ---
    "construction.analytics.criticalPath.title": "Критический путь",
    "construction.analytics.criticalPath.subtitle":
      "Какие работы определяют дату окончания проекта",
    "construction.analytics.criticalPath.field.projectStart": "Начало проекта",
    "construction.analytics.criticalPath.field.projectFinish": "Окончание проекта",
    "construction.analytics.criticalPath.field.code": "Код",
    "construction.analytics.criticalPath.field.name": "Название",
    "construction.analytics.criticalPath.field.durationDays": "Длительность, дней",
    "construction.analytics.criticalPath.field.earlyStart": "Раннее начало",
    "construction.analytics.criticalPath.field.earlyFinish": "Раннее окончание",
    "construction.analytics.criticalPath.field.lateStart": "Позднее начало",
    "construction.analytics.criticalPath.field.lateFinish": "Позднее окончание",
    "construction.analytics.criticalPath.field.totalFloat": "Резерв времени, дней",
    "construction.analytics.criticalPath.field.isCritical": "Критическая",
    "construction.analytics.criticalPath.field.isNearCritical": "Почти критическая",
    "construction.analytics.criticalPath.field.isBlocked": "Заблокирована",
    "construction.analytics.criticalPath.field.blockedBy": "Заблокирована работами",
    "construction.analytics.criticalPath.field.deadline": "Крайний срок",
    "construction.analytics.criticalPath.field.isLate": "Срок нарушен",
    "construction.analytics.criticalPath.field.daysLate": "Опоздание, дней",
    "construction.analytics.criticalPath.floatHint":
      "Нулевой резерв означает, что один день задержки сдвигает весь проект.",
    "construction.analytics.criticalPath.emptyTitle": "Критический путь не рассчитан",
    "construction.analytics.criticalPath.emptyHint":
      "Для расчёта нужны даты и зависимости.",
  },

  en: {
    // --- project progress report ---
    "construction.analytics.progress.title": "Project progress",
    "construction.analytics.progress.subtitle": "Progress rolled up over the WBS tree",
    "construction.analytics.progress.field.asOf": "As of date",
    "construction.analytics.progress.field.method": "Rollup method",
    "construction.analytics.progress.field.percent": "Overall progress, %",
    "construction.analytics.progress.field.plannedProgress": "Planned progress, %",
    "construction.analytics.progress.field.actualProgress": "Actual progress, %",
    "construction.analytics.progress.field.variance": "Variance, %",
    "construction.analytics.progress.field.scheduleDelayDays": "Schedule delay, days",
    "construction.analytics.progress.field.forecastCompletion": "Forecast completion",
    "construction.analytics.progress.field.atRisk": "At risk",
    "construction.analytics.progress.field.isStale": "Data is stale",
    "construction.analytics.progress.field.lastProgressAt": "Last update",
    "construction.analytics.progress.field.plannedStart": "Planned start",
    "construction.analytics.progress.field.plannedEnd": "Planned finish",
    "construction.analytics.progress.atRiskHint":
      "The project is at risk: the gap between plan and actual passed the allowed threshold.",
    "construction.analytics.progress.staleHint":
      "The progress updates are stale — the numbers may not reflect reality.",
    "construction.analytics.progress.aheadOfPlan": "Ahead of plan",
    "construction.analytics.progress.behindPlan": "Behind plan",
    "construction.analytics.progress.onPlan": "On plan",

    // --- report tree rows ---
    "construction.analytics.node.title": "Progress by node",
    "construction.analytics.node.field.code": "Code",
    "construction.analytics.node.field.name": "Name",
    "construction.analytics.node.field.nodeType": "Node type",
    "construction.analytics.node.field.depth": "Depth",
    "construction.analytics.node.field.weight": "Weight",
    "construction.analytics.node.field.percent": "Progress, %",
    "construction.analytics.node.field.ownPercent": "Own progress, %",
    "construction.analytics.node.field.plannedQuantity": "Planned quantity",
    "construction.analytics.node.field.completedQuantity": "Completed quantity",
    "construction.analytics.node.field.unit": "Unit of measure",
    "construction.analytics.node.field.isLeaf": "Leaf node",
    "construction.analytics.node.field.hasOwnProgress": "Has own progress",
    "construction.analytics.node.rollupHint":
      "A parent's progress is rolled up from its children; own progress only makes sense on a leaf.",

    // --- rollup by building ---
    "construction.analytics.building.title": "Progress by building",
    "construction.analytics.building.field.building": "Building",
    "construction.analytics.building.field.percent": "Progress, %",
    "construction.analytics.building.field.nodeCount": "Nodes",
    "construction.analytics.building.emptyTitle": "No data by building",

    // --- baseline comparison ---
    "construction.analytics.baseline.title": "Baseline comparison",
    "construction.analytics.baseline.subtitle": "The current plan against the frozen one",
    "construction.analytics.baseline.field.baselineName": "Baseline name",
    "construction.analytics.baseline.field.capturedAt": "Captured at",
    "construction.analytics.baseline.field.isActive": "Active",
    "construction.analytics.baseline.summary.total": "Rows in total",
    "construction.analytics.baseline.summary.onTrack": "On track",
    "construction.analytics.baseline.summary.delayed": "Delayed",
    "construction.analytics.baseline.summary.ahead": "Ahead of plan",
    "construction.analytics.baseline.summary.removed": "Removed from plan",
    "construction.analytics.baseline.summary.added": "Added to plan",
    "construction.analytics.baseline.summary.maxFinishSlip": "Largest finish slip, days",
    "construction.analytics.baseline.row.nodeCode": "Node code",
    "construction.analytics.baseline.row.nodeName": "Node name",
    "construction.analytics.baseline.row.baselineStart": "Start (baseline)",
    "construction.analytics.baseline.row.baselineEnd": "Finish (baseline)",
    "construction.analytics.baseline.row.currentStart": "Current start",
    "construction.analytics.baseline.row.currentEnd": "Current finish",
    "construction.analytics.baseline.row.startVariance": "Start variance, days",
    "construction.analytics.baseline.row.finishVariance": "Finish variance, days",
    "construction.analytics.baseline.row.status": "Row status",
    "construction.analytics.baseline.emptyTitle": "No baseline to compare against",
    "construction.analytics.baseline.emptyHint":
      "Capture a baseline first — without one the slip cannot be measured.",

    // --- critical path ---
    "construction.analytics.criticalPath.title": "Critical path",
    "construction.analytics.criticalPath.subtitle":
      "Which work drives the project finish date",
    "construction.analytics.criticalPath.field.projectStart": "Project start",
    "construction.analytics.criticalPath.field.projectFinish": "Project finish",
    "construction.analytics.criticalPath.field.code": "Code",
    "construction.analytics.criticalPath.field.name": "Name",
    "construction.analytics.criticalPath.field.durationDays": "Duration, days",
    "construction.analytics.criticalPath.field.earlyStart": "Early start",
    "construction.analytics.criticalPath.field.earlyFinish": "Early finish",
    "construction.analytics.criticalPath.field.lateStart": "Late start",
    "construction.analytics.criticalPath.field.lateFinish": "Late finish",
    "construction.analytics.criticalPath.field.totalFloat": "Total float, days",
    "construction.analytics.criticalPath.field.isCritical": "Critical",
    "construction.analytics.criticalPath.field.isNearCritical": "Near critical",
    "construction.analytics.criticalPath.field.isBlocked": "Blocked",
    "construction.analytics.criticalPath.field.blockedBy": "Blocked by",
    "construction.analytics.criticalPath.field.deadline": "Deadline",
    "construction.analytics.criticalPath.field.isLate": "Past the deadline",
    "construction.analytics.criticalPath.field.daysLate": "Days late",
    "construction.analytics.criticalPath.floatHint":
      "Zero float means a single day of delay pushes the whole project.",
    "construction.analytics.criticalPath.emptyTitle": "The critical path was not computed",
    "construction.analytics.criticalPath.emptyHint":
      "Dates and dependencies are required for the computation.",
  },
};
