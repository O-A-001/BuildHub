// Матни «Шартномаҳои ман» (Phase 9.3).
//
// *** ҲОЛАТИ ДОХИЛӢ -> ҶУМЛАИ ФАҲМО (§96) ***
// Backend ҳолати шартномаро ҳамчун код медиҳад (`awaiting_signature`,
// `sent_to_customer`, `superseded`). Ин кодҳо барои КОРМАНД навишта шудаанд.
// Ҳар код ин ҷо ба ҷумлаи одӣ табдил меёбад ва ҲЕҶ коди хом ба экран
// намебарояд — тести компонентии `apps/customer-portal` инро ошкоро месанҷад.
//
// *** ЧИ ИН ҶО НЕСТ ***
// `internal_note` ва қарори тасдиқи дохилӣ (`approved`/`rejected`) — онҳо аз
// сарҳади муштарӣ умуман намебароянд, бинобар ин матн ҳам лозим нест.
// `draft` бошад ҳаст: он ҳамчун ҳолати enum вуҷуд дорад ва агар рӯзе ба
// портал афтад, бояд ҷумла дошта бошад, на код.

import type { CustomerPortalNamespace } from "./types";

export const contracts: CustomerPortalNamespace = {
  tg: {
    // --- рӯйхат ---
    "customerPortal.contracts.title": "Шартномаҳои ман",
    "customerPortal.contracts.subtitle": "Ҳамаи шартномаҳое, ки бо шумо баста шудаанд.",
    "customerPortal.contracts.empty":
      "Ҳоло ягон шартнома кушода нашудааст. Бо менеҷери худ дар тамос шавед.",
    "customerPortal.contracts.error": "Рӯйхати шартномаҳоро гирифта нашуд.",
    "customerPortal.contracts.open": "Тафсилот",

    // --- тафсилот ---
    "customerPortal.contracts.detail.title": "Шартномаи шумо",
    "customerPortal.contracts.detail.error": "Маълумоти шартномаро гирифта нашуд.",

    // --- майдонҳо ---
    "customerPortal.contracts.field.number": "Рақами шартнома",
    "customerPortal.contracts.field.externalNumber": "Рақами беруна",
    "customerPortal.contracts.field.type": "Навъ",
    "customerPortal.contracts.field.status": "Ҳолат",
    "customerPortal.contracts.field.value": "Маблағи шартнома",
    "customerPortal.contracts.field.signedDate": "Санаи имзо",
    "customerPortal.contracts.field.effectiveDate": "Аз эътибор",
    "customerPortal.contracts.field.version": "Таҳрир",
    "customerPortal.contracts.field.unit": "Квартира",
    "customerPortal.contracts.field.project": "Лоиҳа",

    // --- тарафҳо ---
    "customerPortal.contracts.parties.title": "Тарафҳои шартнома",
    "customerPortal.contracts.parties.empty": "Тарафҳо нишон дода нашудаанд.",
    "customerPortal.contracts.party.buyer": "Харидор",
    "customerPortal.contracts.party.co_buyer": "Ҳамхаридор",
    "customerPortal.contracts.party.seller": "Фурӯшанда",
    "customerPortal.contracts.party.guarantor": "Кафил",
    "customerPortal.contracts.party.representative": "Намоянда",

    // --- ҳуҷҷатҳои алоқаманд ---
    "customerPortal.contracts.documents.title": "Ҳуҷҷатҳои шартнома",
    "customerPortal.contracts.documents.empty": "Барои ин шартнома ҳуҷҷат кушода нашудааст.",
    "customerPortal.contracts.documents.count": "Ҳуҷҷатҳои дастрас",

    // --- навъи шартнома (`CustomerContractType`) ---
    "customerPortal.contracts.type.reservation_agreement": "Созишномаи банд кардан",
    "customerPortal.contracts.type.sale_contract": "Шартномаи хариду фурӯш",
    "customerPortal.contracts.type.installment_agreement": "Созишномаи қистӣ",
    "customerPortal.contracts.type.handover_agreement": "Созишномаи супоридани калид",
    "customerPortal.contracts.type.addendum": "Иловаи шартнома",
    "customerPortal.contracts.type.other": "Дигар",

    // --- ҳолати шартнома (`CustomerContractStatus`) ---
    "customerPortal.contracts.status.draft": "Дар тайёрӣ",
    "customerPortal.contracts.status.prepared": "Тайёр карда шуд",
    "customerPortal.contracts.status.sent_to_customer": "Ба шумо фиристода шуд",
    "customerPortal.contracts.status.awaiting_signature": "Дар интизори имзо",
    "customerPortal.contracts.status.signed": "Имзо шуд",
    "customerPortal.contracts.status.active": "Амал мекунад",
    "customerPortal.contracts.status.completed": "Иҷро шуд",
    "customerPortal.contracts.status.cancelled": "Бекор карда шуд",
    "customerPortal.contracts.status.superseded": "Бо таҳрири нав иваз шуд",
  },

  ru: {
    "customerPortal.contracts.title": "Мои договоры",
    "customerPortal.contracts.subtitle": "Все договоры, заключённые с вами.",
    "customerPortal.contracts.empty":
      "Пока ни один договор не открыт. Свяжитесь со своим менеджером.",
    "customerPortal.contracts.error": "Не удалось получить список договоров.",
    "customerPortal.contracts.open": "Подробнее",

    "customerPortal.contracts.detail.title": "Ваш договор",
    "customerPortal.contracts.detail.error": "Не удалось получить данные договора.",

    "customerPortal.contracts.field.number": "Номер договора",
    "customerPortal.contracts.field.externalNumber": "Внешний номер",
    "customerPortal.contracts.field.type": "Тип",
    "customerPortal.contracts.field.status": "Состояние",
    "customerPortal.contracts.field.value": "Сумма договора",
    "customerPortal.contracts.field.signedDate": "Дата подписания",
    "customerPortal.contracts.field.effectiveDate": "Действует с",
    "customerPortal.contracts.field.version": "Редакция",
    "customerPortal.contracts.field.unit": "Квартира",
    "customerPortal.contracts.field.project": "Проект",

    "customerPortal.contracts.parties.title": "Стороны договора",
    "customerPortal.contracts.parties.empty": "Стороны не указаны.",
    "customerPortal.contracts.party.buyer": "Покупатель",
    "customerPortal.contracts.party.co_buyer": "Со-покупатель",
    "customerPortal.contracts.party.seller": "Продавец",
    "customerPortal.contracts.party.guarantor": "Поручитель",
    "customerPortal.contracts.party.representative": "Представитель",

    "customerPortal.contracts.documents.title": "Документы договора",
    "customerPortal.contracts.documents.empty": "По этому договору документов пока нет.",
    "customerPortal.contracts.documents.count": "Доступные документы",

    "customerPortal.contracts.type.reservation_agreement": "Соглашение о бронировании",
    "customerPortal.contracts.type.sale_contract": "Договор купли-продажи",
    "customerPortal.contracts.type.installment_agreement": "Соглашение о рассрочке",
    "customerPortal.contracts.type.handover_agreement": "Соглашение о передаче ключей",
    "customerPortal.contracts.type.addendum": "Дополнительное соглашение",
    "customerPortal.contracts.type.other": "Другое",

    "customerPortal.contracts.status.draft": "Готовится",
    "customerPortal.contracts.status.prepared": "Подготовлен",
    "customerPortal.contracts.status.sent_to_customer": "Отправлен вам",
    "customerPortal.contracts.status.awaiting_signature": "Ожидает подписи",
    "customerPortal.contracts.status.signed": "Подписан",
    "customerPortal.contracts.status.active": "Действует",
    "customerPortal.contracts.status.completed": "Исполнен",
    "customerPortal.contracts.status.cancelled": "Отменён",
    "customerPortal.contracts.status.superseded": "Заменён новой редакцией",
  },

  en: {
    "customerPortal.contracts.title": "My contracts",
    "customerPortal.contracts.subtitle": "Every contract signed with you.",
    "customerPortal.contracts.empty":
      "No contract is available yet. Please contact your manager.",
    "customerPortal.contracts.error": "Could not load the list of contracts.",
    "customerPortal.contracts.open": "Details",

    "customerPortal.contracts.detail.title": "Your contract",
    "customerPortal.contracts.detail.error": "Could not load the contract data.",

    "customerPortal.contracts.field.number": "Contract number",
    "customerPortal.contracts.field.externalNumber": "External number",
    "customerPortal.contracts.field.type": "Type",
    "customerPortal.contracts.field.status": "State",
    "customerPortal.contracts.field.value": "Contract amount",
    "customerPortal.contracts.field.signedDate": "Signed on",
    "customerPortal.contracts.field.effectiveDate": "Effective from",
    "customerPortal.contracts.field.version": "Revision",
    "customerPortal.contracts.field.unit": "Apartment",
    "customerPortal.contracts.field.project": "Project",

    "customerPortal.contracts.parties.title": "Contract parties",
    "customerPortal.contracts.parties.empty": "No parties are listed.",
    "customerPortal.contracts.party.buyer": "Buyer",
    "customerPortal.contracts.party.co_buyer": "Co-buyer",
    "customerPortal.contracts.party.seller": "Seller",
    "customerPortal.contracts.party.guarantor": "Guarantor",
    "customerPortal.contracts.party.representative": "Representative",

    "customerPortal.contracts.documents.title": "Contract documents",
    "customerPortal.contracts.documents.empty": "No document is attached to this contract yet.",
    "customerPortal.contracts.documents.count": "Available documents",

    "customerPortal.contracts.type.reservation_agreement": "Reservation agreement",
    "customerPortal.contracts.type.sale_contract": "Sale contract",
    "customerPortal.contracts.type.installment_agreement": "Installment agreement",
    "customerPortal.contracts.type.handover_agreement": "Handover agreement",
    "customerPortal.contracts.type.addendum": "Addendum",
    "customerPortal.contracts.type.other": "Other",

    "customerPortal.contracts.status.draft": "Being prepared",
    "customerPortal.contracts.status.prepared": "Prepared",
    "customerPortal.contracts.status.sent_to_customer": "Sent to you",
    "customerPortal.contracts.status.awaiting_signature": "Awaiting signature",
    "customerPortal.contracts.status.signed": "Signed",
    "customerPortal.contracts.status.active": "In force",
    "customerPortal.contracts.status.completed": "Fulfilled",
    "customerPortal.contracts.status.cancelled": "Cancelled",
    "customerPortal.contracts.status.superseded": "Replaced by a new revision",
  },
};
