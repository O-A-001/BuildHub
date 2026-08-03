// Бахши 5.7 — нуқсҳо: корт, таъин, ислоҳ, қабул, далел, шарҳ ва таърих.
//
// Манбаи номи майдонҳо: `backend/apps/construction/serializers_defect.py`
// (`_DEFECT_READ_FIELDS`, `DefectListSerializer`, `DefectAssignmentSerializer`,
// `DefectVerificationSerializer`, `DefectEvidenceSerializer`,
// `DefectCommentSerializer`, `DefectHistorySerializer`,
// `DefectAllowedActionSerializer`).
//
// Рамзҳои enum дар `status.ts`: `construction.defectStatus.*`,
// `construction.defectSeverity.*`, `construction.defectPriority.*`,
// `construction.defectCategory.*`, `construction.responsibleParty.*`,
// `construction.defectEvidenceKind.*`, `construction.defectAction.*`.

import type { ConstructionNamespace } from "./types";

export const defects: ConstructionNamespace = {
  tg: {
    // --- сарлавҳаҳо ---
    "construction.defects.title": "Нуқсҳо",
    "construction.defects.subtitle": "Камбудиҳои ошкоршуда ва ислоҳи онҳо",
    "construction.defects.createTitle": "Нуқси нав",
    "construction.defects.editTitle": "Таҳрири нуқс",
    "construction.defects.detailTitle": "Корти нуқс",
    "construction.defects.assignTitle": "Таъини масъул",
    "construction.defects.resolveTitle": "Ислоҳи нуқс",
    "construction.defects.verifyTitle": "Қабули ислоҳ",
    "construction.defects.reopenTitle": "Бозкушоии нуқс",
    "construction.defects.statusTitle": "Тағйири ҳолати нуқс",
    "construction.defects.archiveTitle": "Бойгонии нуқс",

    // --- майдонҳои асосӣ ---
    "construction.defects.field.shortCode": "Рамзи кӯтоҳ",
    "construction.defects.field.title": "Сарлавҳа",
    "construction.defects.field.description": "Тавсиф",
    "construction.defects.field.category": "Категория",
    "construction.defects.field.severity": "Шиддат",
    "construction.defects.field.priority": "Аввалият",
    "construction.defects.field.status": "Ҳолат",
    "construction.defects.field.location": "Ҷойгиршавӣ",
    "construction.defects.field.assignedTo": "Масъули ислоҳ",
    "construction.defects.field.responsibleParty": "Номи ҷониби масъул",
    "construction.defects.field.responsiblePartyKind": "Навъи ҷониби масъул",
    "construction.defects.field.dueDate": "Мӯҳлати ислоҳ",
    "construction.defects.field.isOverdue": "Мӯҳлат гузашт",
    "construction.defects.field.detectedAt": "Санаи ошкор",
    "construction.defects.field.resolvedAt": "Санаи ислоҳ",
    "construction.defects.field.resolvedBy": "Ислоҳ кардааст",
    "construction.defects.field.verifiedAt": "Санаи қабул",
    "construction.defects.field.verifiedBy": "Қабул кардааст",
    "construction.defects.field.resolutionNote": "Эзоҳи ислоҳ",
    "construction.defects.field.reopenedCount": "Шумораи бозкушоӣ",
    "construction.defects.field.sourceInspection": "Аз санҷиш",
    "construction.defects.field.sourceTask": "Аз вазифа",

    // --- амалҳо ---
    "construction.defects.action.assign": "Таъин кардан",
    "construction.defects.action.resolve": "Ислоҳшуда қайд кардан",
    "construction.defects.action.verify": "Қабул кардан",
    "construction.defects.action.reopen": "Аз нав кушодан",
    "construction.defects.action.changeStatus": "Тағйири ҳолат",
    "construction.defects.verify.field.passed": "Ислоҳ қабул шуд",
    "construction.defects.verify.failedHint":
      "Агар қабул нашавад, нуқс ба ҳолати «аз нав кушода» бармегардад.",
    "construction.defects.resolve.hint":
      "Далели аксӣ ё эзоҳ лозим аст — вагарна ислоҳро тафтиш кардан ғайриимкон мешавад.",
    "construction.defects.reopen.hint": "Сабаби бозкушоӣ ҳатмист.",

    // --- таъинот ---
    "construction.defects.assignment.title": "Таърихи таъинот",
    "construction.defects.assignment.field.assignedTo": "Таъин шуд ба",
    "construction.defects.assignment.field.assignedBy": "Таъин кардааст",
    "construction.defects.assignment.field.assignedAt": "Санаи таъин",
    "construction.defects.assignment.field.releasedAt": "Санаи озод",
    "construction.defects.assignment.field.isCurrent": "Таъиноти ҷорӣ",
    "construction.defects.assignment.field.note": "Эзоҳ",
    "construction.defects.assignment.emptyTitle": "Таъинот нест",

    // --- қабулҳо ---
    "construction.defects.verification.title": "Қабулҳо",
    "construction.defects.verification.field.verifiedBy": "Қабул кардааст",
    "construction.defects.verification.field.resolvedBy": "Ислоҳ кардааст",
    "construction.defects.verification.field.passed": "Натиҷа мусбат",
    "construction.defects.verification.field.note": "Эзоҳ",
    "construction.defects.verification.field.verifiedAt": "Санаи қабул",
    "construction.defects.verification.field.attempt": "Кӯшиши №",
    "construction.defects.verification.emptyTitle": "Қабул нест",

    // --- далелҳо ---
    "construction.defects.evidence.title": "Суратҳо",
    "construction.defects.evidence.uploadAction": "Сурат бор кардан",
    "construction.defects.evidence.field.kind": "Навъ",
    "construction.defects.evidence.field.caption": "Тавсиф",
    "construction.defects.evidence.field.fileName": "Номи файл",
    "construction.defects.evidence.field.fileStatus": "Ҳолати файл",
    "construction.defects.evidence.field.takenAt": "Санаи аксбардорӣ",
    "construction.defects.evidence.field.uploadedBy": "Бор кардааст",
    "construction.defects.evidence.emptyTitle": "Сурат нест",

    // --- шарҳҳо ---
    "construction.defects.comment.title": "Шарҳҳо",
    "construction.defects.comment.field.body": "Матни шарҳ",
    "construction.defects.comment.field.author": "Муаллиф",
    "construction.defects.comment.field.isInternal": "Танҳо барои дохилӣ",
    "construction.defects.comment.internalHint":
      "Шарҳи дохилӣ ба пудратчӣ ва фармоишгар нишон дода намешавад.",
    "construction.defects.comment.addAction": "Илова кардани шарҳ",
    "construction.defects.comment.emptyTitle": "Шарҳ нест",

    // --- таърих ---
    "construction.defects.history.title": "Таърихи нуқс",
    "construction.defects.history.field.fromStatus": "Ҳолати пешин",
    "construction.defects.history.field.toStatus": "Ҳолати нав",
    "construction.defects.history.field.reason": "Сабаб",
    "construction.defects.history.field.changedBy": "Тағйир додааст",
    "construction.defects.history.field.occurredAt": "Вақт",
    "construction.defects.history.emptyTitle": "Таърих холист",

    // --- филтрҳо ва ҳолати холӣ ---
    "construction.defects.filter.status": "Ҳолат",
    "construction.defects.filter.severity": "Шиддат",
    "construction.defects.filter.priority": "Аввалият",
    "construction.defects.filter.category": "Категория",
    "construction.defects.filter.assignedTo": "Масъул",
    "construction.defects.filter.location": "Ҷойгиршавӣ",
    "construction.defects.filter.overdueOnly": "Танҳо мӯҳлатгузашта",
    "construction.defects.emptyTitle": "Нуқс нест",
    "construction.defects.emptyHint": "Ин хушхабар аст — ё филтрҳо хеле сахтанд.",
    "construction.defects.overdueBadge": "Мӯҳлат гузашт",
    "construction.defects.reopenedBadge": "Такроран кушода шуд",
  },

  ru: {
    // --- заголовки ---
    "construction.defects.title": "Дефекты",
    "construction.defects.subtitle": "Выявленные замечания и их устранение",
    "construction.defects.createTitle": "Новый дефект",
    "construction.defects.editTitle": "Редактирование дефекта",
    "construction.defects.detailTitle": "Карточка дефекта",
    "construction.defects.assignTitle": "Назначение ответственного",
    "construction.defects.resolveTitle": "Устранение дефекта",
    "construction.defects.verifyTitle": "Приёмка устранения",
    "construction.defects.reopenTitle": "Повторное открытие дефекта",
    "construction.defects.statusTitle": "Изменение статуса дефекта",
    "construction.defects.archiveTitle": "Архивация дефекта",

    // --- основные поля ---
    "construction.defects.field.shortCode": "Короткий код",
    "construction.defects.field.title": "Заголовок",
    "construction.defects.field.description": "Описание",
    "construction.defects.field.category": "Категория",
    "construction.defects.field.severity": "Серьёзность",
    "construction.defects.field.priority": "Приоритет",
    "construction.defects.field.status": "Статус",
    "construction.defects.field.location": "Локация",
    "construction.defects.field.assignedTo": "Ответственный за устранение",
    "construction.defects.field.responsibleParty": "Название ответственной стороны",
    "construction.defects.field.responsiblePartyKind": "Тип ответственной стороны",
    "construction.defects.field.dueDate": "Срок устранения",
    "construction.defects.field.isOverdue": "Просрочен",
    "construction.defects.field.detectedAt": "Дата обнаружения",
    "construction.defects.field.resolvedAt": "Дата устранения",
    "construction.defects.field.resolvedBy": "Устранил",
    "construction.defects.field.verifiedAt": "Дата приёмки",
    "construction.defects.field.verifiedBy": "Принял",
    "construction.defects.field.resolutionNote": "Заметка об устранении",
    "construction.defects.field.reopenedCount": "Количество повторных открытий",
    "construction.defects.field.sourceInspection": "Из проверки",
    "construction.defects.field.sourceTask": "Из задачи",

    // --- действия ---
    "construction.defects.action.assign": "Назначить",
    "construction.defects.action.resolve": "Отметить устранённым",
    "construction.defects.action.verify": "Принять",
    "construction.defects.action.reopen": "Открыть повторно",
    "construction.defects.action.changeStatus": "Изменить статус",
    "construction.defects.verify.field.passed": "Устранение принято",
    "construction.defects.verify.failedHint":
      "Если не принято, дефект вернётся в статус «открыт повторно».",
    "construction.defects.resolve.hint":
      "Нужно фото или заметка — иначе устранение невозможно проверить.",
    "construction.defects.reopen.hint": "Причина повторного открытия обязательна.",

    // --- назначения ---
    "construction.defects.assignment.title": "История назначений",
    "construction.defects.assignment.field.assignedTo": "Назначен на",
    "construction.defects.assignment.field.assignedBy": "Назначил",
    "construction.defects.assignment.field.assignedAt": "Дата назначения",
    "construction.defects.assignment.field.releasedAt": "Дата снятия",
    "construction.defects.assignment.field.isCurrent": "Текущее назначение",
    "construction.defects.assignment.field.note": "Заметка",
    "construction.defects.assignment.emptyTitle": "Назначений нет",

    // --- приёмки ---
    "construction.defects.verification.title": "Приёмки",
    "construction.defects.verification.field.verifiedBy": "Принял",
    "construction.defects.verification.field.resolvedBy": "Устранил",
    "construction.defects.verification.field.passed": "Результат положительный",
    "construction.defects.verification.field.note": "Заметка",
    "construction.defects.verification.field.verifiedAt": "Дата приёмки",
    "construction.defects.verification.field.attempt": "Попытка №",
    "construction.defects.verification.emptyTitle": "Приёмок нет",

    // --- фото ---
    "construction.defects.evidence.title": "Фотографии",
    "construction.defects.evidence.uploadAction": "Загрузить фото",
    "construction.defects.evidence.field.kind": "Тип",
    "construction.defects.evidence.field.caption": "Описание",
    "construction.defects.evidence.field.fileName": "Имя файла",
    "construction.defects.evidence.field.fileStatus": "Статус файла",
    "construction.defects.evidence.field.takenAt": "Дата съёмки",
    "construction.defects.evidence.field.uploadedBy": "Загрузил",
    "construction.defects.evidence.emptyTitle": "Фотографий нет",

    // --- комментарии ---
    "construction.defects.comment.title": "Комментарии",
    "construction.defects.comment.field.body": "Текст комментария",
    "construction.defects.comment.field.author": "Автор",
    "construction.defects.comment.field.isInternal": "Только для внутреннего доступа",
    "construction.defects.comment.internalHint":
      "Внутренний комментарий не показывается подрядчику и заказчику.",
    "construction.defects.comment.addAction": "Добавить комментарий",
    "construction.defects.comment.emptyTitle": "Комментариев нет",

    // --- история ---
    "construction.defects.history.title": "История дефекта",
    "construction.defects.history.field.fromStatus": "Прежний статус",
    "construction.defects.history.field.toStatus": "Новый статус",
    "construction.defects.history.field.reason": "Причина",
    "construction.defects.history.field.changedBy": "Изменил",
    "construction.defects.history.field.occurredAt": "Время",
    "construction.defects.history.emptyTitle": "История пуста",

    // --- фильтры и пустое состояние ---
    "construction.defects.filter.status": "Статус",
    "construction.defects.filter.severity": "Серьёзность",
    "construction.defects.filter.priority": "Приоритет",
    "construction.defects.filter.category": "Категория",
    "construction.defects.filter.assignedTo": "Ответственный",
    "construction.defects.filter.location": "Локация",
    "construction.defects.filter.overdueOnly": "Только просроченные",
    "construction.defects.emptyTitle": "Дефектов нет",
    "construction.defects.emptyHint": "Это хорошая новость — или фильтры слишком строгие.",
    "construction.defects.overdueBadge": "Просрочен",
    "construction.defects.reopenedBadge": "Открыт повторно",
  },

  en: {
    // --- headings ---
    "construction.defects.title": "Defects",
    "construction.defects.subtitle": "Findings on site and how they were closed",
    "construction.defects.createTitle": "New defect",
    "construction.defects.editTitle": "Edit defect",
    "construction.defects.detailTitle": "Defect card",
    "construction.defects.assignTitle": "Assign an owner",
    "construction.defects.resolveTitle": "Resolve defect",
    "construction.defects.verifyTitle": "Verify the fix",
    "construction.defects.reopenTitle": "Reopen defect",
    "construction.defects.statusTitle": "Change defect status",
    "construction.defects.archiveTitle": "Archive defect",

    // --- main fields ---
    "construction.defects.field.shortCode": "Short code",
    "construction.defects.field.title": "Title",
    "construction.defects.field.description": "Description",
    "construction.defects.field.category": "Category",
    "construction.defects.field.severity": "Severity",
    "construction.defects.field.priority": "Priority",
    "construction.defects.field.status": "Status",
    "construction.defects.field.location": "Location",
    "construction.defects.field.assignedTo": "Owner of the fix",
    "construction.defects.field.responsibleParty": "Responsible party name",
    "construction.defects.field.responsiblePartyKind": "Responsible party kind",
    "construction.defects.field.dueDate": "Fix due date",
    "construction.defects.field.isOverdue": "Overdue",
    "construction.defects.field.detectedAt": "Detected at",
    "construction.defects.field.resolvedAt": "Resolved at",
    "construction.defects.field.resolvedBy": "Resolved by",
    "construction.defects.field.verifiedAt": "Verified at",
    "construction.defects.field.verifiedBy": "Verified by",
    "construction.defects.field.resolutionNote": "Resolution note",
    "construction.defects.field.reopenedCount": "Reopen count",
    "construction.defects.field.sourceInspection": "From inspection",
    "construction.defects.field.sourceTask": "From task",

    // --- actions ---
    "construction.defects.action.assign": "Assign",
    "construction.defects.action.resolve": "Mark as resolved",
    "construction.defects.action.verify": "Verify",
    "construction.defects.action.reopen": "Reopen",
    "construction.defects.action.changeStatus": "Change status",
    "construction.defects.verify.field.passed": "The fix is accepted",
    "construction.defects.verify.failedHint":
      "If it is not accepted, the defect goes back to «reopened».",
    "construction.defects.resolve.hint":
      "A photo or a note is required — otherwise the fix cannot be checked.",
    "construction.defects.reopen.hint": "A reopening reason is required.",

    // --- assignments ---
    "construction.defects.assignment.title": "Assignment history",
    "construction.defects.assignment.field.assignedTo": "Assigned to",
    "construction.defects.assignment.field.assignedBy": "Assigned by",
    "construction.defects.assignment.field.assignedAt": "Assigned at",
    "construction.defects.assignment.field.releasedAt": "Released at",
    "construction.defects.assignment.field.isCurrent": "Current assignment",
    "construction.defects.assignment.field.note": "Note",
    "construction.defects.assignment.emptyTitle": "No assignments",

    // --- verifications ---
    "construction.defects.verification.title": "Verifications",
    "construction.defects.verification.field.verifiedBy": "Verified by",
    "construction.defects.verification.field.resolvedBy": "Resolved by",
    "construction.defects.verification.field.passed": "Passed",
    "construction.defects.verification.field.note": "Note",
    "construction.defects.verification.field.verifiedAt": "Verified at",
    "construction.defects.verification.field.attempt": "Attempt no.",
    "construction.defects.verification.emptyTitle": "No verifications",

    // --- photos ---
    "construction.defects.evidence.title": "Photos",
    "construction.defects.evidence.uploadAction": "Upload photo",
    "construction.defects.evidence.field.kind": "Kind",
    "construction.defects.evidence.field.caption": "Caption",
    "construction.defects.evidence.field.fileName": "File name",
    "construction.defects.evidence.field.fileStatus": "File status",
    "construction.defects.evidence.field.takenAt": "Taken at",
    "construction.defects.evidence.field.uploadedBy": "Uploaded by",
    "construction.defects.evidence.emptyTitle": "No photos",

    // --- comments ---
    "construction.defects.comment.title": "Comments",
    "construction.defects.comment.field.body": "Comment text",
    "construction.defects.comment.field.author": "Author",
    "construction.defects.comment.field.isInternal": "Internal only",
    "construction.defects.comment.internalHint":
      "An internal comment is not shown to the contractor or the client.",
    "construction.defects.comment.addAction": "Add comment",
    "construction.defects.comment.emptyTitle": "No comments",

    // --- history ---
    "construction.defects.history.title": "Defect history",
    "construction.defects.history.field.fromStatus": "Previous status",
    "construction.defects.history.field.toStatus": "New status",
    "construction.defects.history.field.reason": "Reason",
    "construction.defects.history.field.changedBy": "Changed by",
    "construction.defects.history.field.occurredAt": "Time",
    "construction.defects.history.emptyTitle": "The history is empty",

    // --- filters and empty state ---
    "construction.defects.filter.status": "Status",
    "construction.defects.filter.severity": "Severity",
    "construction.defects.filter.priority": "Priority",
    "construction.defects.filter.category": "Category",
    "construction.defects.filter.assignedTo": "Owner",
    "construction.defects.filter.location": "Location",
    "construction.defects.filter.overdueOnly": "Overdue only",
    "construction.defects.emptyTitle": "No defects",
    "construction.defects.emptyHint": "That is good news — or the filters are too strict.",
    "construction.defects.overdueBadge": "Overdue",
    "construction.defects.reopenedBadge": "Reopened",
  },
};
