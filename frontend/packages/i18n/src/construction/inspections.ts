// Бахши 5.6 — санҷиши сифат: шаблон, санҷиш, натиҷаи бандҳо, далел, тасдиқ ва
// сертификатҳои сифат.
//
// Манбаи номи майдонҳо: `backend/apps/construction/serializers_inspection.py`
// (`InspectionTemplateSerializer`, `InspectionTemplateItemSerializer`,
// `InspectionListSerializer`, `InspectionSerializer`,
// `InspectionItemResultSerializer`, `InspectionEvidenceSerializer`,
// `InspectionApprovalSerializer`, `QualityCertificateSerializer`).
//
// Рамзҳои enum дар `status.ts`: `construction.inspectionType.*`,
// `construction.inspectionStatus.*`, `construction.itemResult.*`,
// `construction.itemSeverity.*`, `construction.inspectionDecision.*`,
// `construction.certificateType.*`, `construction.certificateStatus.*`.

import type { ConstructionNamespace } from "./types";

export const inspections: ConstructionNamespace = {
  tg: {
    // --- шаблони санҷиш ---
    "construction.inspections.template.title": "Шаблонҳои санҷиш",
    "construction.inspections.template.subtitle": "Рӯйхати бандҳои санҷиш барои такрор",
    "construction.inspections.template.createTitle": "Шаблони нав",
    "construction.inspections.template.editTitle": "Таҳрири шаблон",
    "construction.inspections.template.field.code": "Код",
    "construction.inspections.template.field.name": "Ном",
    "construction.inspections.template.field.inspectionType": "Навъи санҷиш",
    "construction.inspections.template.field.description": "Тавсиф",
    "construction.inspections.template.field.version": "Версия",
    "construction.inspections.template.field.isActive": "Фаъол",
    "construction.inspections.template.versionHint":
      "Ҳар таҳрири бандҳо версияи навро месозад; санҷишҳои кӯҳна версияи худро нигоҳ медоранд.",
    "construction.inspections.template.emptyTitle": "Шаблон нест",
    "construction.inspections.template.emptyHint":
      "Шаблон созед, то ҳар санҷиш ҳамон рӯйхати бандҳоро дошта бошад.",

    // --- банди шаблон ---
    "construction.inspections.templateItem.title": "Бандҳои шаблон",
    "construction.inspections.templateItem.addAction": "Илова кардани банд",
    "construction.inspections.templateItem.field.code": "Коди банд",
    "construction.inspections.templateItem.field.title": "Сарлавҳа",
    "construction.inspections.templateItem.field.description": "Тавсиф",
    "construction.inspections.templateItem.field.acceptanceCriteria": "Меъёри қабул",
    "construction.inspections.templateItem.field.isCritical": "Банди критикӣ",
    "construction.inspections.templateItem.field.requiresEvidence": "Далел ҳатмист",
    "construction.inspections.templateItem.criticalHint":
      "Агар банди критикӣ нагузарад, тамоми санҷиш «нагузашт» мешавад.",

    // --- санҷиш ---
    "construction.inspections.title": "Санҷишҳо",
    "construction.inspections.subtitle": "Санҷиши сифати корҳои иҷрошуда",
    "construction.inspections.createTitle": "Санҷиши нав",
    "construction.inspections.editTitle": "Таҳрири санҷиш",
    "construction.inspections.detailTitle": "Корти санҷиш",
    "construction.inspections.scheduleTitle": "Ба нақша гирифтани санҷиш",
    "construction.inspections.field.title": "Сарлавҳа",
    "construction.inspections.field.template": "Шаблон",
    "construction.inspections.field.templateVersion": "Версияи шаблон",
    "construction.inspections.field.inspectionType": "Навъи санҷиш",
    "construction.inspections.field.status": "Ҳолат",
    "construction.inspections.field.location": "Ҷойгиршавӣ",
    "construction.inspections.field.inspector": "Санҷанда",
    "construction.inspections.field.scheduledAt": "Санаи нақшавӣ",
    "construction.inspections.field.startedAt": "Оғоз ёфт",
    "construction.inspections.field.completedAt": "Анҷом ёфт",
    "construction.inspections.field.conditionsDueAt": "Мӯҳлати иҷрои шартҳо",
    "construction.inspections.field.resultSummary": "Хулосаи натиҷа",
    // Нишонаҳои ШУМОРИШи `result_summary`-и САТРи ҷадвал.
    //
    // Ду реестри ҳамсоя ин ҷо кор НАМЕКАРДАНД: `construction.itemResult.*`
    // ҳукми ЯК бандро нигоҳ медорад ва тести parity онро ба enum-и backend
    // қатъӣ мебандад (калиди зиёдатӣ сурх мешавад), ва
    // `construction.inspections.summary.*` аллакай ба панели ҶАМЪБАСТи дигар
    // тааллуқ дорад (`title`/`criticalFailed`/`completion`, camelCase).
    // Пеш аз ин ҳеҷ калиди мувофиқ набуд ва ҷадвал матни ХОМи
    // «construction.itemResult.total: 3 · construction.itemResult.failed: 1»-ро
    // дар ҲАР СЕ забон нишон медод.
    "construction.inspections.resultCount.total": "Ҳамагӣ",
    "construction.inspections.resultCount.passed": "Мувофиқ",
    "construction.inspections.resultCount.failed": "Номувофиқ",
    "construction.inspections.resultCount.critical_failed": "Номувофиқи ҷиддӣ",
    "construction.inspections.resultCount.corrective_actions": "Чораҳои ислоҳӣ",
    "construction.inspections.field.reopenedCount": "Шумораи такрор",
    "construction.inspections.field.notes": "Эзоҳҳо",
    "construction.inspections.field.approvedBy": "Тасдиқ кардааст",
    "construction.inspections.field.approvedAt": "Санаи тасдиқ",
    "construction.inspections.conditionalHint":
      "Санҷиш шартан гузашт: то мӯҳлати нишондодашуда камбудиҳо бартараф шаванд.",
    "construction.inspections.emptyTitle": "Санҷиш нест",
    "construction.inspections.emptyHint": "Санҷиши аввалро аз шаблон созед.",

    // --- амалҳои корти санҷиш ---
    "construction.inspections.action.schedule": "Ба нақша гирифтан",
    "construction.inspections.action.start": "Оғоз кардан",
    "construction.inspections.action.approve": "Тасдиқ ё рад",
    "construction.inspections.action.reopen": "Аз нав кушодан",
    "construction.inspections.action.cancel": "Бекор кардан",
    "construction.inspections.startTitle": "Оғози санҷиш",
    "construction.inspections.startHint":
      "Пас аз оғоз бандҳо аз нусхаи шаблон сохта мешаванд ва пуркунӣ дастрас мегардад.",
    "construction.inspections.approveTitle": "Тасдиқ ё радди санҷиш",
    "construction.inspections.reopenTitle": "Бозкушоии санҷиш",
    "construction.inspections.cancelTitle": "Бекоркунии санҷиш",

    // --- ҷамъбасти бандҳо ---
    "construction.inspections.summary.title": "Ҷамъбасти санҷиш",
    "construction.inspections.summary.total": "Ҳамагӣ бандҳо",
    "construction.inspections.summary.criticalFailed": "Критикии афтода",
    "construction.inspections.summary.completion": "Фоизи иҷро",

    // --- нуқсҳои вобаста ---
    "construction.inspections.linkedDefects.title": "Нуқсҳои вобаста",
    "construction.inspections.linkedDefects.emptyTitle":
      "Аз ин санҷиш ҳанӯз нуқс сохта нашудааст",

    // --- натиҷаи бандҳо ---
    "construction.inspections.result.title": "Натиҷаи бандҳо",
    "construction.inspections.result.submitAction": "Пешниҳоди натиҷаҳо",
    "construction.inspections.result.field.itemKey": "Коди банд",
    "construction.inspections.result.field.title": "Банд",
    "construction.inspections.result.field.result": "Натиҷа",
    "construction.inspections.result.field.comment": "Шарҳ",
    "construction.inspections.result.field.severity": "Шиддат",
    "construction.inspections.result.field.correctiveAction": "Чораи ислоҳӣ лозим аст",
    "construction.inspections.result.field.checkedBy": "Санҷидааст",
    "construction.inspections.result.field.checkedAt": "Санаи санҷиш",
    "construction.inspections.result.field.outcome": "Натиҷаи ниҳоӣ",
    "construction.inspections.result.outcomeAuto": "Худкор (аз ҷавобҳо)",
    "construction.inspections.result.incompleteHint":
      "Ҳар банд бояд натиҷа дошта бошад — вагарна санҷиш пешниҳод намешавад.",
    "construction.inspections.result.criticalFailure":
      "Банди критикӣ нагузашт — санҷиш «гузашт» шуда наметавонад.",

    // --- далел ---
    "construction.inspections.evidence.title": "Далелҳо",
    "construction.inspections.evidence.uploadAction": "Далел бор кардан",
    "construction.inspections.evidence.field.itemKey": "Ба кадом банд",
    "construction.inspections.evidence.field.caption": "Тавсиф",
    "construction.inspections.evidence.field.capturedAt": "Санаи гирифтан",
    "construction.inspections.evidence.field.filename": "Номи файл",
    "construction.inspections.evidence.field.size": "Ҳаҷм",
    "construction.inspections.evidence.field.fileStatus": "Ҳолати файл",
    "construction.inspections.evidence.emptyTitle": "Далел нест",

    // --- тасдиқ ---
    "construction.inspections.approval.title": "Тасдиқҳо",
    "construction.inspections.approval.field.decision": "Қарор",
    "construction.inspections.approval.field.approver": "Тасдиқкунанда",
    "construction.inspections.approval.field.decidedAt": "Санаи қарор",
    "construction.inspections.approval.field.comment": "Шарҳ",
    "construction.inspections.approval.field.statusAtDecision": "Ҳолат ҳангоми қарор",
    "construction.inspections.approval.emptyTitle": "Тасдиқ нест",

    // --- сертификатҳои сифат ---
    "construction.inspections.certificate.title": "Сертификатҳои сифат",
    "construction.inspections.certificate.subtitle": "Санадҳо ва сертификатҳои расмӣ",
    "construction.inspections.certificate.createTitle": "Сертификати нав",
    "construction.inspections.certificate.field.number": "Рақами сертификат",
    "construction.inspections.certificate.field.certificateType": "Навъи сертификат",
    "construction.inspections.certificate.field.issuer": "Додаи мақом",
    "construction.inspections.certificate.field.issueDate": "Санаи додан",
    "construction.inspections.certificate.field.expiresAt": "Мӯҳлати эътибор",
    "construction.inspections.certificate.field.status": "Ҳолат",
    "construction.inspections.certificate.field.inspection": "Санҷиши вобаста",
    "construction.inspections.certificate.field.notes": "Эзоҳҳо",
    "construction.inspections.certificate.field.revokedAt": "Санаи бекоркунӣ",
    "construction.inspections.certificate.field.revokedReason": "Сабаби бекоркунӣ",
    "construction.inspections.certificate.field.isExpired": "Мӯҳлат гузашт",
    "construction.inspections.certificate.revokeAction": "Бекор кардан",
    "construction.inspections.certificate.expiredBadge": "Мӯҳлат гузашт",
    "construction.inspections.certificate.emptyTitle": "Сертификат нест",
  },

  ru: {
    // --- шаблон проверки ---
    "construction.inspections.template.title": "Шаблоны проверок",
    "construction.inspections.template.subtitle": "Список пунктов проверки для повторного использования",
    "construction.inspections.template.createTitle": "Новый шаблон",
    "construction.inspections.template.editTitle": "Редактирование шаблона",
    "construction.inspections.template.field.code": "Код",
    "construction.inspections.template.field.name": "Название",
    "construction.inspections.template.field.inspectionType": "Тип проверки",
    "construction.inspections.template.field.description": "Описание",
    "construction.inspections.template.field.version": "Версия",
    "construction.inspections.template.field.isActive": "Активен",
    "construction.inspections.template.versionHint":
      "Каждое изменение пунктов создаёт новую версию; старые проверки сохраняют свою.",
    "construction.inspections.template.emptyTitle": "Шаблонов нет",
    "construction.inspections.template.emptyHint":
      "Создайте шаблон, чтобы каждая проверка шла по одному списку пунктов.",

    // --- пункт шаблона ---
    "construction.inspections.templateItem.title": "Пункты шаблона",
    "construction.inspections.templateItem.addAction": "Добавить пункт",
    "construction.inspections.templateItem.field.code": "Код пункта",
    "construction.inspections.templateItem.field.title": "Заголовок",
    "construction.inspections.templateItem.field.description": "Описание",
    "construction.inspections.templateItem.field.acceptanceCriteria": "Критерий приёмки",
    "construction.inspections.templateItem.field.isCritical": "Критический пункт",
    "construction.inspections.templateItem.field.requiresEvidence": "Требуется подтверждение",
    "construction.inspections.templateItem.criticalHint":
      "Если критический пункт не пройден, вся проверка считается непройденной.",

    // --- проверка ---
    "construction.inspections.title": "Проверки",
    "construction.inspections.subtitle": "Контроль качества выполненных работ",
    "construction.inspections.createTitle": "Новая проверка",
    "construction.inspections.editTitle": "Редактирование проверки",
    "construction.inspections.detailTitle": "Карточка проверки",
    "construction.inspections.scheduleTitle": "Планирование проверки",
    "construction.inspections.field.title": "Заголовок",
    "construction.inspections.field.template": "Шаблон",
    "construction.inspections.field.templateVersion": "Версия шаблона",
    "construction.inspections.field.inspectionType": "Тип проверки",
    "construction.inspections.field.status": "Статус",
    "construction.inspections.field.location": "Локация",
    "construction.inspections.field.inspector": "Проверяющий",
    "construction.inspections.field.scheduledAt": "Плановая дата",
    "construction.inspections.field.startedAt": "Начата",
    "construction.inspections.field.completedAt": "Завершена",
    "construction.inspections.field.conditionsDueAt": "Срок выполнения условий",
    "construction.inspections.field.resultSummary": "Итог результата",
    "construction.inspections.resultCount.total": "Всего",
    "construction.inspections.resultCount.passed": "Соответствует",
    "construction.inspections.resultCount.failed": "Не соответствует",
    "construction.inspections.resultCount.critical_failed": "Критических несоответствий",
    "construction.inspections.resultCount.corrective_actions": "Корректирующих действий",
    "construction.inspections.field.reopenedCount": "Количество повторов",
    "construction.inspections.field.notes": "Заметки",
    "construction.inspections.field.approvedBy": "Утвердил",
    "construction.inspections.field.approvedAt": "Дата утверждения",
    "construction.inspections.conditionalHint":
      "Проверка пройдена условно: замечания должны быть устранены к указанному сроку.",
    "construction.inspections.emptyTitle": "Проверок нет",
    "construction.inspections.emptyHint": "Создайте первую проверку из шаблона.",

    // --- действия карточки проверки ---
    "construction.inspections.action.schedule": "Запланировать",
    "construction.inspections.action.start": "Начать",
    "construction.inspections.action.approve": "Утвердить или отклонить",
    "construction.inspections.action.reopen": "Открыть заново",
    "construction.inspections.action.cancel": "Отменить",
    "construction.inspections.startTitle": "Начало проверки",
    "construction.inspections.startHint":
      "После начала пункты создаются из снимка шаблона и становятся доступными для заполнения.",
    "construction.inspections.approveTitle": "Утверждение или отклонение проверки",
    "construction.inspections.reopenTitle": "Повторное открытие проверки",
    "construction.inspections.cancelTitle": "Отмена проверки",

    // --- сводка пунктов ---
    "construction.inspections.summary.title": "Сводка проверки",
    "construction.inspections.summary.total": "Всего пунктов",
    "construction.inspections.summary.criticalFailed": "Критических не пройдено",
    "construction.inspections.summary.completion": "Процент заполнения",

    // --- связанные дефекты ---
    "construction.inspections.linkedDefects.title": "Связанные дефекты",
    "construction.inspections.linkedDefects.emptyTitle":
      "Из этой проверки дефекты ещё не создавались",

    // --- результаты пунктов ---
    "construction.inspections.result.title": "Результаты пунктов",
    "construction.inspections.result.submitAction": "Отправить результаты",
    "construction.inspections.result.field.itemKey": "Код пункта",
    "construction.inspections.result.field.title": "Пункт",
    "construction.inspections.result.field.result": "Результат",
    "construction.inspections.result.field.comment": "Комментарий",
    "construction.inspections.result.field.severity": "Серьёзность",
    "construction.inspections.result.field.correctiveAction": "Требуется корректирующее действие",
    "construction.inspections.result.field.checkedBy": "Проверил",
    "construction.inspections.result.field.checkedAt": "Дата проверки",
    "construction.inspections.result.field.outcome": "Итоговый результат",
    "construction.inspections.result.outcomeAuto": "Автоматически (из ответов)",
    "construction.inspections.result.incompleteHint":
      "У каждого пункта должен быть результат — иначе проверка не отправится.",
    "construction.inspections.result.criticalFailure":
      "Критический пункт не пройден — проверку нельзя отметить пройденной.",

    // --- подтверждения ---
    "construction.inspections.evidence.title": "Подтверждения",
    "construction.inspections.evidence.uploadAction": "Загрузить подтверждение",
    "construction.inspections.evidence.field.itemKey": "К какому пункту",
    "construction.inspections.evidence.field.caption": "Описание",
    "construction.inspections.evidence.field.capturedAt": "Дата съёмки",
    "construction.inspections.evidence.field.filename": "Имя файла",
    "construction.inspections.evidence.field.size": "Размер",
    "construction.inspections.evidence.field.fileStatus": "Статус файла",
    "construction.inspections.evidence.emptyTitle": "Подтверждений нет",

    // --- утверждение ---
    "construction.inspections.approval.title": "Утверждения",
    "construction.inspections.approval.field.decision": "Решение",
    "construction.inspections.approval.field.approver": "Утверждающий",
    "construction.inspections.approval.field.decidedAt": "Дата решения",
    "construction.inspections.approval.field.comment": "Комментарий",
    "construction.inspections.approval.field.statusAtDecision": "Статус на момент решения",
    "construction.inspections.approval.emptyTitle": "Утверждений нет",

    // --- сертификаты качества ---
    "construction.inspections.certificate.title": "Сертификаты качества",
    "construction.inspections.certificate.subtitle": "Официальные акты и сертификаты",
    "construction.inspections.certificate.createTitle": "Новый сертификат",
    "construction.inspections.certificate.field.number": "Номер сертификата",
    "construction.inspections.certificate.field.certificateType": "Тип сертификата",
    "construction.inspections.certificate.field.issuer": "Кем выдан",
    "construction.inspections.certificate.field.issueDate": "Дата выдачи",
    "construction.inspections.certificate.field.expiresAt": "Действителен до",
    "construction.inspections.certificate.field.status": "Статус",
    "construction.inspections.certificate.field.inspection": "Связанная проверка",
    "construction.inspections.certificate.field.notes": "Заметки",
    "construction.inspections.certificate.field.revokedAt": "Дата отзыва",
    "construction.inspections.certificate.field.revokedReason": "Причина отзыва",
    "construction.inspections.certificate.field.isExpired": "Срок истёк",
    "construction.inspections.certificate.revokeAction": "Отозвать",
    "construction.inspections.certificate.expiredBadge": "Срок истёк",
    "construction.inspections.certificate.emptyTitle": "Сертификатов нет",
  },

  en: {
    // --- inspection template ---
    "construction.inspections.template.title": "Inspection templates",
    "construction.inspections.template.subtitle": "A reusable list of inspection items",
    "construction.inspections.template.createTitle": "New template",
    "construction.inspections.template.editTitle": "Edit template",
    "construction.inspections.template.field.code": "Code",
    "construction.inspections.template.field.name": "Name",
    "construction.inspections.template.field.inspectionType": "Inspection type",
    "construction.inspections.template.field.description": "Description",
    "construction.inspections.template.field.version": "Version",
    "construction.inspections.template.field.isActive": "Active",
    "construction.inspections.template.versionHint":
      "Every change to the items creates a new version; existing inspections keep theirs.",
    "construction.inspections.template.emptyTitle": "No templates",
    "construction.inspections.template.emptyHint":
      "Create a template so every inspection follows the same item list.",

    // --- template item ---
    "construction.inspections.templateItem.title": "Template items",
    "construction.inspections.templateItem.addAction": "Add item",
    "construction.inspections.templateItem.field.code": "Item code",
    "construction.inspections.templateItem.field.title": "Title",
    "construction.inspections.templateItem.field.description": "Description",
    "construction.inspections.templateItem.field.acceptanceCriteria": "Acceptance criteria",
    "construction.inspections.templateItem.field.isCritical": "Critical item",
    "construction.inspections.templateItem.field.requiresEvidence": "Evidence required",
    "construction.inspections.templateItem.criticalHint":
      "If a critical item fails, the whole inspection counts as failed.",

    // --- inspection ---
    "construction.inspections.title": "Inspections",
    "construction.inspections.subtitle": "Quality control of completed work",
    "construction.inspections.createTitle": "New inspection",
    "construction.inspections.editTitle": "Edit inspection",
    "construction.inspections.detailTitle": "Inspection card",
    "construction.inspections.scheduleTitle": "Schedule inspection",
    "construction.inspections.field.title": "Title",
    "construction.inspections.field.template": "Template",
    "construction.inspections.field.templateVersion": "Template version",
    "construction.inspections.field.inspectionType": "Inspection type",
    "construction.inspections.field.status": "Status",
    "construction.inspections.field.location": "Location",
    "construction.inspections.field.inspector": "Inspector",
    "construction.inspections.field.scheduledAt": "Scheduled for",
    "construction.inspections.field.startedAt": "Started at",
    "construction.inspections.field.completedAt": "Completed at",
    "construction.inspections.field.conditionsDueAt": "Conditions due by",
    "construction.inspections.field.resultSummary": "Result summary",
    "construction.inspections.resultCount.total": "Total",
    "construction.inspections.resultCount.passed": "Passed",
    "construction.inspections.resultCount.failed": "Failed",
    "construction.inspections.resultCount.critical_failed": "Critical failures",
    "construction.inspections.resultCount.corrective_actions": "Corrective actions",
    "construction.inspections.field.reopenedCount": "Reopen count",
    "construction.inspections.field.notes": "Notes",
    "construction.inspections.field.approvedBy": "Approved by",
    "construction.inspections.field.approvedAt": "Approved at",
    "construction.inspections.conditionalHint":
      "The inspection passed conditionally: the findings must be cleared by the stated date.",
    "construction.inspections.emptyTitle": "No inspections",
    "construction.inspections.emptyHint": "Create the first inspection from a template.",

    // --- inspection card actions ---
    "construction.inspections.action.schedule": "Schedule",
    "construction.inspections.action.start": "Start",
    "construction.inspections.action.approve": "Approve or reject",
    "construction.inspections.action.reopen": "Reopen",
    "construction.inspections.action.cancel": "Cancel",
    "construction.inspections.startTitle": "Start inspection",
    "construction.inspections.startHint":
      "Starting materialises the items from the template snapshot and opens them for filling in.",
    "construction.inspections.approveTitle": "Approve or reject inspection",
    "construction.inspections.reopenTitle": "Reopen inspection",
    "construction.inspections.cancelTitle": "Cancel inspection",

    // --- item summary ---
    "construction.inspections.summary.title": "Inspection summary",
    "construction.inspections.summary.total": "Total items",
    "construction.inspections.summary.criticalFailed": "Critical failed",
    "construction.inspections.summary.completion": "Completion",

    // --- linked defects ---
    "construction.inspections.linkedDefects.title": "Linked defects",
    "construction.inspections.linkedDefects.emptyTitle":
      "No defects have been created from this inspection yet",

    // --- item results ---
    "construction.inspections.result.title": "Item results",
    "construction.inspections.result.submitAction": "Submit results",
    "construction.inspections.result.field.itemKey": "Item code",
    "construction.inspections.result.field.title": "Item",
    "construction.inspections.result.field.result": "Result",
    "construction.inspections.result.field.comment": "Comment",
    "construction.inspections.result.field.severity": "Severity",
    "construction.inspections.result.field.correctiveAction": "Corrective action required",
    "construction.inspections.result.field.checkedBy": "Checked by",
    "construction.inspections.result.field.checkedAt": "Checked at",
    "construction.inspections.result.field.outcome": "Final outcome",
    "construction.inspections.result.outcomeAuto": "Automatic (from answers)",
    "construction.inspections.result.incompleteHint":
      "Every item needs a result — otherwise the inspection cannot be submitted.",
    "construction.inspections.result.criticalFailure":
      "A critical item failed — the inspection cannot be marked as passed.",

    // --- evidence ---
    "construction.inspections.evidence.title": "Evidence",
    "construction.inspections.evidence.uploadAction": "Upload evidence",
    "construction.inspections.evidence.field.itemKey": "Linked item",
    "construction.inspections.evidence.field.caption": "Caption",
    "construction.inspections.evidence.field.capturedAt": "Captured at",
    "construction.inspections.evidence.field.filename": "File name",
    "construction.inspections.evidence.field.size": "Size",
    "construction.inspections.evidence.field.fileStatus": "File status",
    "construction.inspections.evidence.emptyTitle": "No evidence",

    // --- approval ---
    "construction.inspections.approval.title": "Approvals",
    "construction.inspections.approval.field.decision": "Decision",
    "construction.inspections.approval.field.approver": "Approver",
    "construction.inspections.approval.field.decidedAt": "Decided at",
    "construction.inspections.approval.field.comment": "Comment",
    "construction.inspections.approval.field.statusAtDecision": "Status at decision",
    "construction.inspections.approval.emptyTitle": "No approvals",

    // --- quality certificates ---
    "construction.inspections.certificate.title": "Quality certificates",
    "construction.inspections.certificate.subtitle": "Official acts and certificates",
    "construction.inspections.certificate.createTitle": "New certificate",
    "construction.inspections.certificate.field.number": "Certificate number",
    "construction.inspections.certificate.field.certificateType": "Certificate type",
    "construction.inspections.certificate.field.issuer": "Issued by",
    "construction.inspections.certificate.field.issueDate": "Issue date",
    "construction.inspections.certificate.field.expiresAt": "Valid until",
    "construction.inspections.certificate.field.status": "Status",
    "construction.inspections.certificate.field.inspection": "Linked inspection",
    "construction.inspections.certificate.field.notes": "Notes",
    "construction.inspections.certificate.field.revokedAt": "Revoked at",
    "construction.inspections.certificate.field.revokedReason": "Revocation reason",
    "construction.inspections.certificate.field.isExpired": "Expired",
    "construction.inspections.certificate.revokeAction": "Revoke",
    "construction.inspections.certificate.expiredBadge": "Expired",
    "construction.inspections.certificate.emptyTitle": "No certificates",
  },
};
