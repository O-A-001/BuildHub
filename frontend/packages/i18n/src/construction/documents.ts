// Бахши 5.8 — ҳуҷҷатҳои иҷроӣ: ҳуҷҷат, ревизия, тасдиқ, паҳнкунӣ ва
// transmittal.
//
// Манбаи номи майдонҳо: `backend/apps/construction/serializers_document.py`
// (`ConstructionDocumentSerializer`, `_REVISION_READ_FIELDS`,
// `ConstructionDocumentApprovalSerializer`,
// `ConstructionDocumentDistributionSerializer`,
// `DocumentTransmittalSerializer`, `ConstructionStatusHistorySerializer`).
//
// Рамзҳои enum дар `status.ts`: `construction.documentStatus.*`,
// `construction.documentType.*`, `construction.discipline.*`,
// `construction.confidentiality.*`, `construction.distributionPurpose.*`,
// `construction.documentDecision.*`, `construction.transmittalStatus.*`.

import type { ConstructionNamespace } from "./types";

export const documents: ConstructionNamespace = {
  tg: {
    // --- сарлавҳаҳо ---
    "construction.documents.title": "Ҳуҷҷатҳои сохтмон",
    "construction.documents.subtitle": "Нақшаҳо, мушаххасот ва иҷозатномаҳо бо ревизия",
    "construction.documents.createTitle": "Ҳуҷҷати нав",
    "construction.documents.editTitle": "Таҳрири ҳуҷҷат",
    "construction.documents.detailTitle": "Корти ҳуҷҷат",

    // --- майдонҳои ҳуҷҷат ---
    "construction.documents.field.documentNumber": "Рақами ҳуҷҷат",
    "construction.documents.field.title": "Сарлавҳа",
    "construction.documents.field.description": "Тавсиф",
    "construction.documents.field.docType": "Навъи ҳуҷҷат",
    "construction.documents.field.discipline": "Фан",
    "construction.documents.field.status": "Ҳолат",
    "construction.documents.field.confidentiality": "Дараҷаи махфият",
    "construction.documents.field.location": "Ҷойгиршавӣ",
    "construction.documents.field.currentRevision": "Ревизияи ҷорӣ",
    "construction.documents.field.revisionsCount": "Шумораи ревизияҳо",
    "construction.documents.field.author": "Муаллиф",
    "construction.documents.field.reviewer": "Баррасикунанда",
    "construction.documents.field.approver": "Тасдиқкунанда",
    "construction.documents.field.effectiveDate": "Санаи амал",
    "construction.documents.field.supersededDate": "Санаи ивазшавӣ",
    "construction.documents.field.supersededBy": "Иваз шуд бо",

    // --- амалҳои ҳолат ---
    "construction.documents.action.submitReview": "Ба баррасӣ фиристодан",
    "construction.documents.action.approve": "Тасдиқ кардан",
    "construction.documents.action.reject": "Рад кардан",
    "construction.documents.action.issue": "Ба иҷро додан",
    "construction.documents.action.supersede": "Бо ҳуҷҷати нав иваз кардан",
    "construction.documents.action.archive": "Ба бойгонӣ",
    "construction.documents.issueHint":
      "Ҳуҷҷати «додашуда» барои иҷро дар майдонча эътибор дорад.",
    "construction.documents.supersedeHint":
      "Ҳуҷҷати кӯҳна ҳазф намешавад — он ҳамчун «иваз карда шуд» қайд мешавад ва дар таърих мемонад.",

    // --- ревизия ---
    "construction.documents.revision.title": "Ревизияҳо",
    "construction.documents.revision.createTitle": "Ревизияи нав",
    "construction.documents.revision.field.revisionCode": "Коди ревизия",
    "construction.documents.revision.field.originalFilename": "Номи файл",
    "construction.documents.revision.field.fileSize": "Ҳаҷм",
    "construction.documents.revision.field.contentType": "Формат",
    "construction.documents.revision.field.fileStatus": "Ҳолати файл",
    "construction.documents.revision.field.checksum": "Ҷамъи назоратӣ",
    "construction.documents.revision.field.notes": "Эзоҳҳо",
    "construction.documents.revision.field.issuedAt": "Санаи додан",
    "construction.documents.revision.field.isImmutable": "Тағйирнопазир",
    "construction.documents.revision.immutableHint":
      "Ревизияи додашуда тағйир намеёбад — барои тағйирот ревизияи нав созед.",
    "construction.documents.revision.emptyTitle": "Ревизия нест",
    "construction.documents.revision.emptyHint":
      "Файлро бор кунед — ҳуҷҷат бе ревизия мазмун надорад.",

    // --- тасдиқ ---
    "construction.documents.approval.title": "Тасдиқҳо",
    "construction.documents.approval.field.approver": "Тасдиқкунанда",
    "construction.documents.approval.field.sequence": "Навбат",
    "construction.documents.approval.field.decision": "Қарор",
    "construction.documents.approval.field.comment": "Шарҳ",
    "construction.documents.approval.field.decidedAt": "Санаи қарор",
    "construction.documents.approval.emptyTitle": "Тасдиқ нест",

    // --- transmittal ва паҳнкунӣ ---
    "construction.documents.transmittal.title": "Мактубҳои ҳамроҳӣ",
    "construction.documents.transmittal.subtitle": "Ба кӣ кадом ревизия фиристода шуд",
    "construction.documents.transmittal.createTitle": "Мактуби нав",
    "construction.documents.transmittal.field.transmittalNumber": "Рақами мактуб",
    "construction.documents.transmittal.field.subject": "Мавзӯъ",
    "construction.documents.transmittal.field.note": "Эзоҳ",
    "construction.documents.transmittal.field.purpose": "Ҳадаф",
    "construction.documents.transmittal.field.status": "Ҳолат",
    "construction.documents.transmittal.field.dueDate": "Мӯҳлати ҷавоб",
    "construction.documents.transmittal.field.issuedBy": "Фиристодааст",
    "construction.documents.transmittal.field.issuedAt": "Санаи фиристодан",
    "construction.documents.transmittal.field.acknowledgedAt": "Санаи тасдиқи гирифтан",
    "construction.documents.transmittal.emptyTitle": "Мактуб нест",
    "construction.documents.distribution.title": "Гирандагон",
    "construction.documents.distribution.field.recipient": "Гиранда",
    "construction.documents.distribution.field.document": "Ҳуҷҷат",
    "construction.documents.distribution.field.revision": "Ревизия",
    "construction.documents.distribution.field.issuedAt": "Фиристода шуд",
    "construction.documents.distribution.field.acknowledgedAt": "Гирифтанаш тасдиқ шуд",
    "construction.documents.distribution.emptyTitle": "Гиранда нест",

    // --- таърих ва филтрҳо ---
    "construction.documents.history.title": "Таърихи ҳуҷҷат",
    "construction.documents.history.emptyTitle": "Таърих холист",
    "construction.documents.filter.docType": "Навъи ҳуҷҷат",
    "construction.documents.filter.discipline": "Фан",
    "construction.documents.filter.status": "Ҳолат",
    "construction.documents.filter.confidentiality": "Махфият",
    "construction.documents.emptyTitle": "Ҳуҷҷат нест",
    "construction.documents.emptyHint": "Ҳуҷҷати аввалро созед ва ревизия бор кунед.",
  },

  ru: {
    // --- заголовки ---
    "construction.documents.title": "Строительная документация",
    "construction.documents.subtitle": "Чертежи, спецификации и разрешения с ревизиями",
    "construction.documents.createTitle": "Новый документ",
    "construction.documents.editTitle": "Редактирование документа",
    "construction.documents.detailTitle": "Карточка документа",

    // --- поля документа ---
    "construction.documents.field.documentNumber": "Номер документа",
    "construction.documents.field.title": "Заголовок",
    "construction.documents.field.description": "Описание",
    "construction.documents.field.docType": "Тип документа",
    "construction.documents.field.discipline": "Раздел",
    "construction.documents.field.status": "Статус",
    "construction.documents.field.confidentiality": "Уровень конфиденциальности",
    "construction.documents.field.location": "Локация",
    "construction.documents.field.currentRevision": "Текущая ревизия",
    "construction.documents.field.revisionsCount": "Количество ревизий",
    "construction.documents.field.author": "Автор",
    "construction.documents.field.reviewer": "Рассматривающий",
    "construction.documents.field.approver": "Утверждающий",
    "construction.documents.field.effectiveDate": "Дата вступления в силу",
    "construction.documents.field.supersededDate": "Дата замены",
    "construction.documents.field.supersededBy": "Заменён документом",

    // --- действия со статусом ---
    "construction.documents.action.submitReview": "Отправить на рассмотрение",
    "construction.documents.action.approve": "Утвердить",
    "construction.documents.action.reject": "Отклонить",
    "construction.documents.action.issue": "Выдать в производство",
    "construction.documents.action.supersede": "Заменить новым документом",
    "construction.documents.action.archive": "В архив",
    "construction.documents.issueHint":
      "Выданный документ действителен для производства работ на площадке.",
    "construction.documents.supersedeHint":
      "Старый документ не удаляется — он помечается как заменённый и остаётся в истории.",

    // --- ревизии ---
    "construction.documents.revision.title": "Ревизии",
    "construction.documents.revision.createTitle": "Новая ревизия",
    "construction.documents.revision.field.revisionCode": "Код ревизии",
    "construction.documents.revision.field.originalFilename": "Имя файла",
    "construction.documents.revision.field.fileSize": "Размер",
    "construction.documents.revision.field.contentType": "Формат",
    "construction.documents.revision.field.fileStatus": "Статус файла",
    "construction.documents.revision.field.checksum": "Контрольная сумма",
    "construction.documents.revision.field.notes": "Заметки",
    "construction.documents.revision.field.issuedAt": "Дата выдачи",
    "construction.documents.revision.field.isImmutable": "Неизменяема",
    "construction.documents.revision.immutableHint":
      "Выданная ревизия не меняется — для правок создайте новую ревизию.",
    "construction.documents.revision.emptyTitle": "Ревизий нет",
    "construction.documents.revision.emptyHint":
      "Загрузите файл — без ревизии документ не имеет содержания.",

    // --- утверждения ---
    "construction.documents.approval.title": "Утверждения",
    "construction.documents.approval.field.approver": "Утверждающий",
    "construction.documents.approval.field.sequence": "Очередь",
    "construction.documents.approval.field.decision": "Решение",
    "construction.documents.approval.field.comment": "Комментарий",
    "construction.documents.approval.field.decidedAt": "Дата решения",
    "construction.documents.approval.emptyTitle": "Утверждений нет",

    // --- сопроводительные письма и рассылка ---
    "construction.documents.transmittal.title": "Сопроводительные письма",
    "construction.documents.transmittal.subtitle": "Кому какая ревизия была отправлена",
    "construction.documents.transmittal.createTitle": "Новое письмо",
    "construction.documents.transmittal.field.transmittalNumber": "Номер письма",
    "construction.documents.transmittal.field.subject": "Тема",
    "construction.documents.transmittal.field.note": "Заметка",
    "construction.documents.transmittal.field.purpose": "Цель",
    "construction.documents.transmittal.field.status": "Статус",
    "construction.documents.transmittal.field.dueDate": "Срок ответа",
    "construction.documents.transmittal.field.issuedBy": "Отправил",
    "construction.documents.transmittal.field.issuedAt": "Дата отправки",
    "construction.documents.transmittal.field.acknowledgedAt": "Дата подтверждения получения",
    "construction.documents.transmittal.emptyTitle": "Писем нет",
    "construction.documents.distribution.title": "Получатели",
    "construction.documents.distribution.field.recipient": "Получатель",
    "construction.documents.distribution.field.document": "Документ",
    "construction.documents.distribution.field.revision": "Ревизия",
    "construction.documents.distribution.field.issuedAt": "Отправлено",
    "construction.documents.distribution.field.acknowledgedAt": "Получение подтверждено",
    "construction.documents.distribution.emptyTitle": "Получателей нет",

    // --- история и фильтры ---
    "construction.documents.history.title": "История документа",
    "construction.documents.history.emptyTitle": "История пуста",
    "construction.documents.filter.docType": "Тип документа",
    "construction.documents.filter.discipline": "Раздел",
    "construction.documents.filter.status": "Статус",
    "construction.documents.filter.confidentiality": "Конфиденциальность",
    "construction.documents.emptyTitle": "Документов нет",
    "construction.documents.emptyHint": "Создайте первый документ и загрузите ревизию.",
  },

  en: {
    // --- headings ---
    "construction.documents.title": "Construction documents",
    "construction.documents.subtitle": "Drawings, specifications and permits with revisions",
    "construction.documents.createTitle": "New document",
    "construction.documents.editTitle": "Edit document",
    "construction.documents.detailTitle": "Document card",

    // --- document fields ---
    "construction.documents.field.documentNumber": "Document number",
    "construction.documents.field.title": "Title",
    "construction.documents.field.description": "Description",
    "construction.documents.field.docType": "Document type",
    "construction.documents.field.discipline": "Discipline",
    "construction.documents.field.status": "Status",
    "construction.documents.field.confidentiality": "Confidentiality",
    "construction.documents.field.location": "Location",
    "construction.documents.field.currentRevision": "Current revision",
    "construction.documents.field.revisionsCount": "Revisions",
    "construction.documents.field.author": "Author",
    "construction.documents.field.reviewer": "Reviewer",
    "construction.documents.field.approver": "Approver",
    "construction.documents.field.effectiveDate": "Effective date",
    "construction.documents.field.supersededDate": "Superseded date",
    "construction.documents.field.supersededBy": "Superseded by",

    // --- status actions ---
    "construction.documents.action.submitReview": "Submit for review",
    "construction.documents.action.approve": "Approve",
    "construction.documents.action.reject": "Reject",
    "construction.documents.action.issue": "Issue for construction",
    "construction.documents.action.supersede": "Supersede with a new document",
    "construction.documents.action.archive": "Archive",
    "construction.documents.issueHint":
      "An issued document is valid for construction work on site.",
    "construction.documents.supersedeHint":
      "The old document is not deleted — it is marked as superseded and stays in the history.",

    // --- revisions ---
    "construction.documents.revision.title": "Revisions",
    "construction.documents.revision.createTitle": "New revision",
    "construction.documents.revision.field.revisionCode": "Revision code",
    "construction.documents.revision.field.originalFilename": "File name",
    "construction.documents.revision.field.fileSize": "Size",
    "construction.documents.revision.field.contentType": "Format",
    "construction.documents.revision.field.fileStatus": "File status",
    "construction.documents.revision.field.checksum": "Checksum",
    "construction.documents.revision.field.notes": "Notes",
    "construction.documents.revision.field.issuedAt": "Issued at",
    "construction.documents.revision.field.isImmutable": "Immutable",
    "construction.documents.revision.immutableHint":
      "An issued revision cannot be changed — create a new revision instead.",
    "construction.documents.revision.emptyTitle": "No revisions",
    "construction.documents.revision.emptyHint":
      "Upload a file — without a revision the document has no content.",

    // --- approvals ---
    "construction.documents.approval.title": "Approvals",
    "construction.documents.approval.field.approver": "Approver",
    "construction.documents.approval.field.sequence": "Sequence",
    "construction.documents.approval.field.decision": "Decision",
    "construction.documents.approval.field.comment": "Comment",
    "construction.documents.approval.field.decidedAt": "Decided at",
    "construction.documents.approval.emptyTitle": "No approvals",

    // --- transmittals and distribution ---
    "construction.documents.transmittal.title": "Transmittals",
    "construction.documents.transmittal.subtitle": "Who received which revision",
    "construction.documents.transmittal.createTitle": "New transmittal",
    "construction.documents.transmittal.field.transmittalNumber": "Transmittal number",
    "construction.documents.transmittal.field.subject": "Subject",
    "construction.documents.transmittal.field.note": "Note",
    "construction.documents.transmittal.field.purpose": "Purpose",
    "construction.documents.transmittal.field.status": "Status",
    "construction.documents.transmittal.field.dueDate": "Response due",
    "construction.documents.transmittal.field.issuedBy": "Issued by",
    "construction.documents.transmittal.field.issuedAt": "Issued at",
    "construction.documents.transmittal.field.acknowledgedAt": "Acknowledged at",
    "construction.documents.transmittal.emptyTitle": "No transmittals",
    "construction.documents.distribution.title": "Recipients",
    "construction.documents.distribution.field.recipient": "Recipient",
    "construction.documents.distribution.field.document": "Document",
    "construction.documents.distribution.field.revision": "Revision",
    "construction.documents.distribution.field.issuedAt": "Sent at",
    "construction.documents.distribution.field.acknowledgedAt": "Acknowledged at",
    "construction.documents.distribution.emptyTitle": "No recipients",

    // --- history and filters ---
    "construction.documents.history.title": "Document history",
    "construction.documents.history.emptyTitle": "The history is empty",
    "construction.documents.filter.docType": "Document type",
    "construction.documents.filter.discipline": "Discipline",
    "construction.documents.filter.status": "Status",
    "construction.documents.filter.confidentiality": "Confidentiality",
    "construction.documents.emptyTitle": "No documents",
    "construction.documents.emptyHint": "Create the first document and upload a revision.",
  },
};
