// Матни «Ҳуҷҷатҳои ман» (Phase 9.3).
//
// *** ЧАРО МАТНИ БОРГИРӢ СЕ ҲОЛАТ ДОРАД ***
// URL-и боргирӣ имзошуда ва КӮТОҲМУДДАТ аст: он аз як дархости алоҳида
// (`…/download/`) меояд. Бинобар ин тугма се ҳолат дорад — «Боргирӣ»,
// «Тайёр мешавад…» ва хато. Бе ҳолати миёна харидор тугмаро дубора мезад ва
// ду URL-и имзошуда мегирифт.
//
// *** НАМОЁНӢ ***
// `internal` дар портал ҳеҷ гоҳ намеояд (backend онро аз queryset мебарорад),
// вале матн ҳаст: агар рӯзе филтр вайрон шавад, экран ҷумла нишон медиҳад,
// на коди `internal` — ва тести компонентӣ маҳз ҳамин фарқро мебинад.

import type { CustomerPortalNamespace } from "./types";

export const documents: CustomerPortalNamespace = {
  tg: {
    "customerPortal.documents.title": "Ҳуҷҷатҳои ман",
    "customerPortal.documents.subtitle": "Ҳуҷҷатҳое, ки барои шумо кушода шудаанд.",
    "customerPortal.documents.empty":
      "Ҳоло ягон ҳуҷҷат кушода нашудааст. Бо менеҷери худ дар тамос шавед.",
    "customerPortal.documents.error": "Рӯйхати ҳуҷҷатҳоро гирифта нашуд.",

    // --- боргирӣ ---
    "customerPortal.documents.download": "Боргирӣ",
    "customerPortal.documents.downloading": "Тайёр мешавад…",
    "customerPortal.documents.downloadError": "Ҳуҷҷатро боргирӣ карда нашуд.",
    "customerPortal.documents.downloadHint": "Истинод чанд дақиқа эътибор дорад.",

    // --- майдонҳо ---
    "customerPortal.documents.field.title": "Ном",
    "customerPortal.documents.field.type": "Навъ",
    "customerPortal.documents.field.issuedAt": "Санаи ҳуҷҷат",
    "customerPortal.documents.field.createdAt": "Санаи боркунӣ",
    "customerPortal.documents.field.size": "Ҳаҷм",

    // --- навъи ҳуҷҷат (`CustomerDocumentType`) ---
    "customerPortal.documents.type.contract": "Шартнома",
    "customerPortal.documents.type.addendum": "Иловаи шартнома",
    "customerPortal.documents.type.payment_schedule": "Ҷадвали пардохт",
    "customerPortal.documents.type.receipt": "Расид",
    "customerPortal.documents.type.floor_plan": "Планировка",
    "customerPortal.documents.type.handover_act": "Санади супоридан",
    "customerPortal.documents.type.technical_passport": "Шиносномаи техникӣ",
    "customerPortal.documents.type.certificate": "Шаҳодатнома",
    "customerPortal.documents.type.warranty": "Кафолат",
    "customerPortal.documents.type.other": "Дигар",

    // --- намоёнӣ (`DocumentVisibility`) ---
    "customerPortal.documents.visibility.internal": "Ҳуҷҷати дохилӣ",
    "customerPortal.documents.visibility.customer_visible": "Барои шинос шудан",
    "customerPortal.documents.visibility.customer_required": "Имзои шумо лозим аст",
  },

  ru: {
    "customerPortal.documents.title": "Мои документы",
    "customerPortal.documents.subtitle": "Документы, открытые для вас.",
    "customerPortal.documents.empty":
      "Пока ни один документ не открыт. Свяжитесь со своим менеджером.",
    "customerPortal.documents.error": "Не удалось получить список документов.",

    "customerPortal.documents.download": "Скачать",
    "customerPortal.documents.downloading": "Готовим…",
    "customerPortal.documents.downloadError": "Не удалось скачать документ.",
    "customerPortal.documents.downloadHint": "Ссылка действует несколько минут.",

    "customerPortal.documents.field.title": "Название",
    "customerPortal.documents.field.type": "Тип",
    "customerPortal.documents.field.issuedAt": "Дата документа",
    "customerPortal.documents.field.createdAt": "Дата загрузки",
    "customerPortal.documents.field.size": "Размер",

    "customerPortal.documents.type.contract": "Договор",
    "customerPortal.documents.type.addendum": "Дополнительное соглашение",
    "customerPortal.documents.type.payment_schedule": "График платежей",
    "customerPortal.documents.type.receipt": "Квитанция",
    "customerPortal.documents.type.floor_plan": "Планировка",
    "customerPortal.documents.type.handover_act": "Акт передачи",
    "customerPortal.documents.type.technical_passport": "Технический паспорт",
    "customerPortal.documents.type.certificate": "Свидетельство",
    "customerPortal.documents.type.warranty": "Гарантия",
    "customerPortal.documents.type.other": "Другое",

    "customerPortal.documents.visibility.internal": "Внутренний документ",
    "customerPortal.documents.visibility.customer_visible": "Для ознакомления",
    "customerPortal.documents.visibility.customer_required": "Нужна ваша подпись",
  },

  en: {
    "customerPortal.documents.title": "My documents",
    "customerPortal.documents.subtitle": "Documents that are open for you.",
    "customerPortal.documents.empty":
      "No document is available yet. Please contact your manager.",
    "customerPortal.documents.error": "Could not load the list of documents.",

    "customerPortal.documents.download": "Download",
    "customerPortal.documents.downloading": "Preparing…",
    "customerPortal.documents.downloadError": "Could not download the document.",
    "customerPortal.documents.downloadHint": "The link stays valid for a few minutes.",

    "customerPortal.documents.field.title": "Title",
    "customerPortal.documents.field.type": "Type",
    "customerPortal.documents.field.issuedAt": "Document date",
    "customerPortal.documents.field.createdAt": "Uploaded on",
    "customerPortal.documents.field.size": "Size",

    "customerPortal.documents.type.contract": "Contract",
    "customerPortal.documents.type.addendum": "Addendum",
    "customerPortal.documents.type.payment_schedule": "Payment schedule",
    "customerPortal.documents.type.receipt": "Receipt",
    "customerPortal.documents.type.floor_plan": "Floor plan",
    "customerPortal.documents.type.handover_act": "Handover act",
    "customerPortal.documents.type.technical_passport": "Technical passport",
    "customerPortal.documents.type.certificate": "Certificate",
    "customerPortal.documents.type.warranty": "Warranty",
    "customerPortal.documents.type.other": "Other",

    "customerPortal.documents.visibility.internal": "Internal document",
    "customerPortal.documents.visibility.customer_visible": "For your information",
    "customerPortal.documents.visibility.customer_required": "Your signature is required",
  },
};
