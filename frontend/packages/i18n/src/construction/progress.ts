// Бахши 5.5 — эълони пешрафт, леджери ченкунӣ, далелҳо ва тасдиқҳо.
//
// Манбаи номи майдонҳо: `backend/apps/construction/serializers_progress.py`
// (`ProgressUpdateSerializer`, `ProgressMeasurementSerializer`,
// `ProgressEvidenceSerializer`, `ProgressSnapshotSerializer`,
// `ProgressApprovalSerializer`).
//
// Ҳисоботи пешрафти лоиҳа (`GET /projects/{id}/progress/`) дар `analytics.ts`
// аст — он ҷадвали таҳриршаванда нест, балки таҳлил.
//
// Рамзҳои enum дар `status.ts`: `construction.progressStatus.*`,
// `construction.progressMethod.*`, `construction.progressEvidenceKind.*`,
// `construction.progressDecision.*`, `construction.measurementUnit.*`.

import type { ConstructionNamespace } from "./types";

export const progress: ConstructionNamespace = {
  tg: {
    // --- сарлавҳаҳо ---
    "construction.progress.title": "Пешрафт",
    "construction.progress.subtitle": "Эълони фоиз ва ченкунии миқдор",
    "construction.progress.updateTitle": "Эълонҳои пешрафт",
    "construction.progress.rollupTitle": "Ҷамъбасти пешрафт",
    "construction.progress.asOf": "Ҳисоб то сана",
    "construction.progress.rollup.percent": "Фоизи ҷамъбаст",
    "construction.progress.rollup.ownPercent": "Фоизи худи гиреҳ",
    "construction.progress.createUpdateTitle": "Эълони нави пешрафт",
    "construction.progress.editUpdateTitle": "Таҳрири эълон",

    // --- эълони пешрафт ---
    "construction.progress.field.wbsNode": "Гиреҳи WBS",
    "construction.progress.field.location": "Ҷойгиршавӣ",
    "construction.progress.field.task": "Вазифаи вобаста",
    "construction.progress.field.method": "Усул",
    "construction.progress.field.percent": "Фоизи ҷорӣ",
    "construction.progress.field.previousPercent": "Фоизи пешин",
    "construction.progress.field.deltaPercent": "Тағйирот, %",
    "construction.progress.field.note": "Эзоҳ",
    "construction.progress.field.status": "Ҳолат",
    "construction.progress.field.reportedBy": "Эълон кардааст",
    "construction.progress.field.reportedAt": "Санаи эълон",
    "construction.progress.field.approvedAt": "Санаи тасдиқ",
    "construction.progress.field.reversalOf": "Бозгардонии эълони",
    "construction.progress.field.evidenceCount": "Шумораи далелҳо",
    "construction.progress.hint.percent":
      "Фоиз ҲАМЕША маҷмӯӣ аст: 60 маънои «ҳамагӣ 60% иҷро шуд»-ро дорад, на «боз 60%».",
    "construction.progress.emptyTitle": "Эълони пешрафт нест",
    "construction.progress.emptyHint":
      "Эълони аввалро созед, то ҳисобот рақами воқеиро нишон диҳад.",

    // --- ченкунӣ ---
    "construction.progress.measurement.title": "Леджери ченкунӣ",
    "construction.progress.measurement.subtitle": "Миқдори иҷрошуда бо воҳиди ченак",
    "construction.progress.measurement.createTitle": "Ченкунии нав",
    "construction.progress.measurement.field.unit": "Воҳиди ченак",
    "construction.progress.measurement.field.plannedQuantity": "Миқдори нақшавӣ",
    "construction.progress.measurement.field.completedQuantity": "Миқдори иҷрошуда",
    "construction.progress.measurement.field.previousQuantity": "Миқдори пешин",
    "construction.progress.measurement.field.increment": "Афзоиш",
    "construction.progress.measurement.field.cumulative": "Ҷамъи маҷмӯӣ",
    "construction.progress.measurement.field.measuredBy": "Ченкардааст",
    "construction.progress.measurement.field.measuredAt": "Санаи ченкунӣ",
    "construction.progress.measurement.field.isReversal": "Сатри бозгардонӣ",
    "construction.progress.measurement.field.idempotencyKey": "Калиди такрорнашавӣ",
    "construction.progress.measurement.hint.increment":
      "Афзоишро ворид кунед, на ҷамъро — система худаш ҷамъбаст мекунад.",
    "construction.progress.measurement.emptyTitle": "Ченкунӣ сабт нашудааст",

    // --- далелҳо ---
    "construction.progress.evidence.title": "Далелҳо",
    "construction.progress.evidence.uploadAction": "Далел бор кардан",
    "construction.progress.evidence.field.kind": "Навъи далел",
    "construction.progress.evidence.field.caption": "Тавсиф",
    "construction.progress.evidence.field.fileName": "Номи файл",
    "construction.progress.evidence.field.fileSize": "Ҳаҷм",
    "construction.progress.evidence.field.fileStatus": "Ҳолати файл",
    "construction.progress.evidence.field.capturedAt": "Санаи гирифтан",
    "construction.progress.evidence.field.isPrivate": "Танҳо барои дохилӣ",
    "construction.progress.evidence.emptyTitle": "Далел нест",

    // --- тасдиқ ва бозгардонӣ ---
    "construction.progress.approval.title": "Тасдиқҳо",
    "construction.progress.approval.field.decision": "Қарор",
    "construction.progress.approval.field.note": "Эзоҳ",
    "construction.progress.approval.field.approvedPercent": "Фоизи тасдиқшуда",
    "construction.progress.approval.field.approvedQuantity": "Миқдори тасдиқшуда",
    "construction.progress.approval.field.decidedBy": "Қарор қабул кардааст",
    "construction.progress.approval.field.decidedAt": "Санаи қарор",
    "construction.progress.transitionTitle": "Тағйири ҳолати эълон",
    "construction.progress.field.reason": "Сабаб",
    "construction.progress.action.submit": "Пешниҳод кардан",
    "construction.progress.action.approve": "Тасдиқ кардан",
    "construction.progress.action.reject": "Рад кардан",
    "construction.progress.action.reverse": "Бозгардонидан",
    "construction.progress.reverseTitle": "Бозгардонии пешрафт",
    "construction.progress.reverseHint":
      "Сатр ҳазф намешавад — сатри баръакс сохта мешавад ва ҳарду дар леджер мемонанд. Сабаб ҳатмист.",
    "construction.progress.approval.emptyTitle": "Тасдиқ нест",

    // --- снапшот ---
    "construction.progress.snapshot.title": "Снапшотҳои пешрафт",
    "construction.progress.snapshot.field.snapshotDate": "Санаи снапшот",
    "construction.progress.snapshot.field.plannedProgress": "Пешрафти нақшавӣ, %",
    "construction.progress.snapshot.field.actualProgress": "Пешрафти воқеӣ, %",
    "construction.progress.snapshot.field.variance": "Фарқият, %",
    "construction.progress.snapshot.field.scheduleDelayDays": "Таъхир, рӯз",
    "construction.progress.snapshot.field.forecastCompletion": "Анҷоми пешбинишуда",
    "construction.progress.snapshot.field.atRisk": "Зери хатар",
    "construction.progress.snapshot.field.isStale": "Маълумот кӯҳна аст",
    "construction.progress.snapshot.field.lastProgressAt": "Эълони охирин",
    "construction.progress.snapshot.staleHint":
      "Аз эълони охирин вақти зиёд гузашт — рақам метавонад воқеиятро инъикос накунад.",
    "construction.progress.snapshot.emptyTitle": "Снапшот нест",
  },

  ru: {
    // --- заголовки ---
    "construction.progress.title": "Прогресс",
    "construction.progress.subtitle": "Объявление процента и обмер количества",
    "construction.progress.updateTitle": "Объявления прогресса",
    "construction.progress.rollupTitle": "Сводка прогресса",
    "construction.progress.asOf": "Расчёт на дату",
    "construction.progress.rollup.percent": "Сводный процент",
    "construction.progress.rollup.ownPercent": "Процент самого узла",
    "construction.progress.createUpdateTitle": "Новое объявление прогресса",
    "construction.progress.editUpdateTitle": "Редактирование объявления",

    // --- объявление прогресса ---
    "construction.progress.field.wbsNode": "Узел WBS",
    "construction.progress.field.location": "Локация",
    "construction.progress.field.task": "Связанная задача",
    "construction.progress.field.method": "Метод",
    "construction.progress.field.percent": "Текущий процент",
    "construction.progress.field.previousPercent": "Прежний процент",
    "construction.progress.field.deltaPercent": "Изменение, %",
    "construction.progress.field.note": "Заметка",
    "construction.progress.field.status": "Статус",
    "construction.progress.field.reportedBy": "Объявил",
    "construction.progress.field.reportedAt": "Дата объявления",
    "construction.progress.field.approvedAt": "Дата утверждения",
    "construction.progress.field.reversalOf": "Сторно объявления",
    "construction.progress.field.evidenceCount": "Количество подтверждений",
    "construction.progress.hint.percent":
      "Процент ВСЕГДА накопительный: 60 означает «выполнено всего 60%», а не «ещё 60%».",
    "construction.progress.emptyTitle": "Объявлений прогресса нет",
    "construction.progress.emptyHint":
      "Создайте первое объявление, чтобы отчёт показал реальную цифру.",

    // --- обмеры ---
    "construction.progress.measurement.title": "Журнал обмеров",
    "construction.progress.measurement.subtitle": "Выполненное количество в единицах измерения",
    "construction.progress.measurement.createTitle": "Новый обмер",
    "construction.progress.measurement.field.unit": "Единица измерения",
    "construction.progress.measurement.field.plannedQuantity": "Плановое количество",
    "construction.progress.measurement.field.completedQuantity": "Выполненное количество",
    "construction.progress.measurement.field.previousQuantity": "Прежнее количество",
    "construction.progress.measurement.field.increment": "Прирост",
    "construction.progress.measurement.field.cumulative": "Накопительный итог",
    "construction.progress.measurement.field.measuredBy": "Замерил",
    "construction.progress.measurement.field.measuredAt": "Дата обмера",
    "construction.progress.measurement.field.isReversal": "Строка сторно",
    "construction.progress.measurement.field.idempotencyKey": "Ключ идемпотентности",
    "construction.progress.measurement.hint.increment":
      "Вводите прирост, а не итог — система сама сложит накопительный результат.",
    "construction.progress.measurement.emptyTitle": "Обмеры не записаны",

    // --- подтверждения ---
    "construction.progress.evidence.title": "Подтверждения",
    "construction.progress.evidence.uploadAction": "Загрузить подтверждение",
    "construction.progress.evidence.field.kind": "Тип подтверждения",
    "construction.progress.evidence.field.caption": "Описание",
    "construction.progress.evidence.field.fileName": "Имя файла",
    "construction.progress.evidence.field.fileSize": "Размер",
    "construction.progress.evidence.field.fileStatus": "Статус файла",
    "construction.progress.evidence.field.capturedAt": "Дата съёмки",
    "construction.progress.evidence.field.isPrivate": "Только для внутреннего доступа",
    "construction.progress.evidence.emptyTitle": "Подтверждений нет",

    // --- утверждение и сторно ---
    "construction.progress.approval.title": "Утверждения",
    "construction.progress.approval.field.decision": "Решение",
    "construction.progress.approval.field.note": "Заметка",
    "construction.progress.approval.field.approvedPercent": "Утверждённый процент",
    "construction.progress.approval.field.approvedQuantity": "Утверждённое количество",
    "construction.progress.approval.field.decidedBy": "Решение принял",
    "construction.progress.approval.field.decidedAt": "Дата решения",
    "construction.progress.transitionTitle": "Смена статуса записи",
    "construction.progress.field.reason": "Причина",
    "construction.progress.action.submit": "Отправить",
    "construction.progress.action.approve": "Утвердить",
    "construction.progress.action.reject": "Отклонить",
    "construction.progress.action.reverse": "Сторнировать",
    "construction.progress.reverseTitle": "Сторнирование прогресса",
    "construction.progress.reverseHint":
      "Строка не удаляется — создаётся обратная запись, и обе остаются в журнале. Причина обязательна.",
    "construction.progress.approval.emptyTitle": "Утверждений нет",

    // --- снимки ---
    "construction.progress.snapshot.title": "Снимки прогресса",
    "construction.progress.snapshot.field.snapshotDate": "Дата снимка",
    "construction.progress.snapshot.field.plannedProgress": "Плановый прогресс, %",
    "construction.progress.snapshot.field.actualProgress": "Фактический прогресс, %",
    "construction.progress.snapshot.field.variance": "Отклонение, %",
    "construction.progress.snapshot.field.scheduleDelayDays": "Отставание, дней",
    "construction.progress.snapshot.field.forecastCompletion": "Прогноз завершения",
    "construction.progress.snapshot.field.atRisk": "Под угрозой",
    "construction.progress.snapshot.field.isStale": "Данные устарели",
    "construction.progress.snapshot.field.lastProgressAt": "Последнее объявление",
    "construction.progress.snapshot.staleHint":
      "С последнего объявления прошло много времени — цифра может не отражать реальность.",
    "construction.progress.snapshot.emptyTitle": "Снимков нет",
  },

  en: {
    // --- headings ---
    "construction.progress.title": "Progress",
    "construction.progress.subtitle": "Declared percent and measured quantity",
    "construction.progress.updateTitle": "Progress updates",
    "construction.progress.rollupTitle": "Progress summary",
    "construction.progress.asOf": "As-of date",
    "construction.progress.rollup.percent": "Rolled-up percent",
    "construction.progress.rollup.ownPercent": "Own percent",
    "construction.progress.createUpdateTitle": "New progress update",
    "construction.progress.editUpdateTitle": "Edit progress update",

    // --- progress update ---
    "construction.progress.field.wbsNode": "WBS node",
    "construction.progress.field.location": "Location",
    "construction.progress.field.task": "Linked task",
    "construction.progress.field.method": "Method",
    "construction.progress.field.percent": "Current percent",
    "construction.progress.field.previousPercent": "Previous percent",
    "construction.progress.field.deltaPercent": "Change, %",
    "construction.progress.field.note": "Note",
    "construction.progress.field.status": "Status",
    "construction.progress.field.reportedBy": "Reported by",
    "construction.progress.field.reportedAt": "Reported at",
    "construction.progress.field.approvedAt": "Approved at",
    "construction.progress.field.reversalOf": "Reversal of update",
    "construction.progress.field.evidenceCount": "Evidence items",
    "construction.progress.hint.percent":
      "The percent is ALWAYS cumulative: 60 means «60% done in total», not «another 60%».",
    "construction.progress.emptyTitle": "No progress updates",
    "construction.progress.emptyHint":
      "Create the first update so the report shows a real number.",

    // --- measurements ---
    "construction.progress.measurement.title": "Measurement ledger",
    "construction.progress.measurement.subtitle": "Completed quantity in units of measure",
    "construction.progress.measurement.createTitle": "New measurement",
    "construction.progress.measurement.field.unit": "Unit of measure",
    "construction.progress.measurement.field.plannedQuantity": "Planned quantity",
    "construction.progress.measurement.field.completedQuantity": "Completed quantity",
    "construction.progress.measurement.field.previousQuantity": "Previous quantity",
    "construction.progress.measurement.field.increment": "Increment",
    "construction.progress.measurement.field.cumulative": "Cumulative total",
    "construction.progress.measurement.field.measuredBy": "Measured by",
    "construction.progress.measurement.field.measuredAt": "Measured at",
    "construction.progress.measurement.field.isReversal": "Reversal row",
    "construction.progress.measurement.field.idempotencyKey": "Idempotency key",
    "construction.progress.measurement.hint.increment":
      "Enter the increment, not the total — the system accumulates it for you.",
    "construction.progress.measurement.emptyTitle": "No measurements recorded",

    // --- evidence ---
    "construction.progress.evidence.title": "Evidence",
    "construction.progress.evidence.uploadAction": "Upload evidence",
    "construction.progress.evidence.field.kind": "Evidence kind",
    "construction.progress.evidence.field.caption": "Caption",
    "construction.progress.evidence.field.fileName": "File name",
    "construction.progress.evidence.field.fileSize": "Size",
    "construction.progress.evidence.field.fileStatus": "File status",
    "construction.progress.evidence.field.capturedAt": "Captured at",
    "construction.progress.evidence.field.isPrivate": "Internal only",
    "construction.progress.evidence.emptyTitle": "No evidence",

    // --- approval and reversal ---
    "construction.progress.approval.title": "Approvals",
    "construction.progress.approval.field.decision": "Decision",
    "construction.progress.approval.field.note": "Note",
    "construction.progress.approval.field.approvedPercent": "Approved percent",
    "construction.progress.approval.field.approvedQuantity": "Approved quantity",
    "construction.progress.approval.field.decidedBy": "Decided by",
    "construction.progress.approval.field.decidedAt": "Decided at",
    "construction.progress.transitionTitle": "Change report status",
    "construction.progress.field.reason": "Reason",
    "construction.progress.action.submit": "Submit",
    "construction.progress.action.approve": "Approve",
    "construction.progress.action.reject": "Reject",
    "construction.progress.action.reverse": "Reverse",
    "construction.progress.reverseTitle": "Reverse progress",
    "construction.progress.reverseHint":
      "The row is not deleted — an opposite row is written and both stay in the ledger. A reason is required.",
    "construction.progress.approval.emptyTitle": "No approvals",

    // --- snapshots ---
    "construction.progress.snapshot.title": "Progress snapshots",
    "construction.progress.snapshot.field.snapshotDate": "Snapshot date",
    "construction.progress.snapshot.field.plannedProgress": "Planned progress, %",
    "construction.progress.snapshot.field.actualProgress": "Actual progress, %",
    "construction.progress.snapshot.field.variance": "Variance, %",
    "construction.progress.snapshot.field.scheduleDelayDays": "Delay, days",
    "construction.progress.snapshot.field.forecastCompletion": "Forecast completion",
    "construction.progress.snapshot.field.atRisk": "At risk",
    "construction.progress.snapshot.field.isStale": "Data is stale",
    "construction.progress.snapshot.field.lastProgressAt": "Last update",
    "construction.progress.snapshot.staleHint":
      "A long time has passed since the last update — the number may not reflect reality.",
    "construction.progress.snapshot.emptyTitle": "No snapshots",
  },
};
