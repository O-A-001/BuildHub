// Матни бахши таъминкунандагон (Phase 6.2): рӯйхат, корточка, гузаришҳо,
// контактҳо/суроғаҳо/ҳуҷҷатҳо/арзёбӣ/шартномаҳо ва реквизити бонкӣ.

import type { ProcurementNamespace } from "./types";

export const suppliers: ProcurementNamespace = {
  tg: {
    "procurement.suppliers.title": "Таъминкунандагон",
    "procurement.suppliers.subtitle": "Феҳристи таъминкунандагон ва ҳуҷҷатҳои онҳо",
    "procurement.suppliers.createTitle": "Таъминкунандаи нав",
    "procurement.suppliers.editTitle": "Таҳрири таъминкунанда",
    "procurement.suppliers.emptyTitle": "Ҳоло таъминкунанда нест",
    "procurement.suppliers.emptyHint": "Таъминкунандаи аввалро ба феҳрист илова кунед.",

    // --- майдонҳо ---
    "procurement.suppliers.field.supplierCode": "Код",
    "procurement.suppliers.field.legalName": "Номи ҳуқуқӣ",
    "procurement.suppliers.field.displayName": "Номи намоишӣ",
    "procurement.suppliers.field.taxId": "РМА",
    "procurement.suppliers.field.registrationNumber": "Рақами сабт",
    "procurement.suppliers.field.status": "Ҳолат",
    "procurement.suppliers.field.categories": "Категорияҳо",
    "procurement.suppliers.field.paymentTerms": "Шартҳои пардохт",
    "procurement.suppliers.field.currency": "Асъор",
    "procurement.suppliers.field.leadTimeDays": "Мӯҳлати расонидан (рӯз)",
    "procurement.suppliers.field.minimumOrderAmount": "Ҳадди ақалли фармоиш",
    "procurement.suppliers.field.rating": "Рейтинг",
    "procurement.suppliers.field.riskStatus": "Ҳолати хатар",
    "procurement.suppliers.field.notes": "Қайдҳо",

    // --- амалҳо (гузаришҳо) ---
    "procurement.suppliers.action.submitForReview": "Ба баррасӣ фиристодан",
    "procurement.suppliers.action.approve": "Тасдиқ",
    "procurement.suppliers.action.suspend": "Боздоштан",
    "procurement.suppliers.action.block": "Блок кардан",
    "procurement.suppliers.action.archive": "Бойгонӣ",
    "procurement.suppliers.action.addContact": "Иловаи контакт",
    "procurement.suppliers.action.addAddress": "Иловаи суроға",
    "procurement.suppliers.action.addDocument": "Иловаи ҳуҷҷат",
    "procurement.suppliers.action.addEvaluation": "Иловаи арзёбӣ",
    "procurement.suppliers.action.addContract": "Иловаи шартнома",

    // --- контактҳо ---
    "procurement.suppliers.contacts.title": "Контактҳо",
    "procurement.suppliers.contacts.empty": "Контакт нест",
    "procurement.suppliers.contacts.name": "Ном",
    "procurement.suppliers.contacts.role": "Вазифа",
    "procurement.suppliers.contacts.phone": "Телефон",
    "procurement.suppliers.contacts.email": "Почтаи электронӣ",
    "procurement.suppliers.contacts.isPrimary": "Контакти асосӣ",
    "procurement.suppliers.contacts.locale": "Забони мукотиба",
    "procurement.suppliers.contacts.notify": "Огоҳ кардан",

    // --- суроғаҳо ---
    "procurement.suppliers.addresses.title": "Суроғаҳо",
    "procurement.suppliers.addresses.empty": "Суроға нест",
    "procurement.suppliers.addresses.kind": "Навъ",
    "procurement.suppliers.addresses.addressLine": "Суроға",
    "procurement.suppliers.addresses.city": "Шаҳр",
    "procurement.suppliers.addresses.country": "Кишвар",

    // --- ҳуҷҷатҳо ---
    "procurement.suppliers.documents.title": "Ҳуҷҷатҳо",
    "procurement.suppliers.documents.empty": "Ҳуҷҷат нест",
    "procurement.suppliers.documents.kind": "Навъ",
    "procurement.suppliers.documents.docTitle": "Номи ҳуҷҷат",
    "procurement.suppliers.documents.expiresAt": "Мӯҳлат то",

    // --- арзёбӣ ---
    "procurement.suppliers.evaluations.title": "Арзёбиҳо",
    "procurement.suppliers.evaluations.empty": "Арзёбӣ нест",
    "procurement.suppliers.evaluations.period": "Давра",
    "procurement.suppliers.evaluations.quality": "Сифат",
    "procurement.suppliers.evaluations.delivery": "Расонидан",
    "procurement.suppliers.evaluations.price": "Нарх",
    "procurement.suppliers.evaluations.communication": "Муошират",
    "procurement.suppliers.evaluations.compliance": "Риояи талабот",
    "procurement.suppliers.evaluations.manual": "Дастӣ",

    // --- шартномаҳо ---
    "procurement.suppliers.contracts.title": "Шартномаҳо",
    "procurement.suppliers.contracts.empty": "Шартнома нест",
    "procurement.suppliers.contracts.number": "Рақами шартнома",
    "procurement.suppliers.contracts.startDate": "Оғоз",
    "procurement.suppliers.contracts.endDate": "Анҷом",
    "procurement.suppliers.contracts.limitAmount": "Лимити маблағ",
    "procurement.suppliers.contracts.deliveryTerms": "Шартҳои расонидан",

    // --- реквизити бонкӣ (PII) ---
    "procurement.suppliers.bank.title": "Реквизити бонкӣ",
    "procurement.suppliers.bank.empty": "Реквизит нест",
    "procurement.suppliers.bank.bankName": "Бонк",
    "procurement.suppliers.bank.accountNumber": "Рақами ҳисоб",
    "procurement.suppliers.bank.bik": "БИК",
    "procurement.suppliers.bank.swift": "SWIFT-код",
    "procurement.suppliers.bank.comment": "Шарҳ",
    "procurement.suppliers.bank.maskedHint":
      "Рақами пурра танҳо бо иҷозати идора нишон дода мешавад.",
    "procurement.suppliers.bank.showFull": "Нишон додани реквизити пурра",
    "procurement.suppliers.bank.addTitle": "Реквизити нав",
  },

  ru: {
    "procurement.suppliers.title": "Поставщики",
    "procurement.suppliers.subtitle": "Реестр поставщиков и их документы",
    "procurement.suppliers.createTitle": "Новый поставщик",
    "procurement.suppliers.editTitle": "Изменение поставщика",
    "procurement.suppliers.emptyTitle": "Поставщиков пока нет",
    "procurement.suppliers.emptyHint": "Добавьте первого поставщика в реестр.",

    // --- поля ---
    "procurement.suppliers.field.supplierCode": "Код",
    "procurement.suppliers.field.legalName": "Юридическое название",
    "procurement.suppliers.field.displayName": "Отображаемое имя",
    "procurement.suppliers.field.taxId": "ИНН",
    "procurement.suppliers.field.registrationNumber": "Регистрационный номер",
    "procurement.suppliers.field.status": "Статус",
    "procurement.suppliers.field.categories": "Категории",
    "procurement.suppliers.field.paymentTerms": "Условия оплаты",
    "procurement.suppliers.field.currency": "Валюта",
    "procurement.suppliers.field.leadTimeDays": "Срок поставки (дней)",
    "procurement.suppliers.field.minimumOrderAmount": "Минимальный заказ",
    "procurement.suppliers.field.rating": "Рейтинг",
    "procurement.suppliers.field.riskStatus": "Статус риска",
    "procurement.suppliers.field.notes": "Заметки",

    // --- действия (переходы) ---
    "procurement.suppliers.action.submitForReview": "Отправить на рассмотрение",
    "procurement.suppliers.action.approve": "Утвердить",
    "procurement.suppliers.action.suspend": "Приостановить",
    "procurement.suppliers.action.block": "Заблокировать",
    "procurement.suppliers.action.archive": "В архив",
    "procurement.suppliers.action.addContact": "Добавить контакт",
    "procurement.suppliers.action.addAddress": "Добавить адрес",
    "procurement.suppliers.action.addDocument": "Добавить документ",
    "procurement.suppliers.action.addEvaluation": "Добавить оценку",
    "procurement.suppliers.action.addContract": "Добавить договор",

    // --- контакты ---
    "procurement.suppliers.contacts.title": "Контакты",
    "procurement.suppliers.contacts.empty": "Контактов нет",
    "procurement.suppliers.contacts.name": "Имя",
    "procurement.suppliers.contacts.role": "Должность",
    "procurement.suppliers.contacts.phone": "Телефон",
    "procurement.suppliers.contacts.email": "Электронная почта",
    "procurement.suppliers.contacts.isPrimary": "Основной контакт",
    "procurement.suppliers.contacts.locale": "Язык переписки",
    "procurement.suppliers.contacts.notify": "Уведомлять",

    // --- адреса ---
    "procurement.suppliers.addresses.title": "Адреса",
    "procurement.suppliers.addresses.empty": "Адресов нет",
    "procurement.suppliers.addresses.kind": "Тип",
    "procurement.suppliers.addresses.addressLine": "Адрес",
    "procurement.suppliers.addresses.city": "Город",
    "procurement.suppliers.addresses.country": "Страна",

    // --- документы ---
    "procurement.suppliers.documents.title": "Документы",
    "procurement.suppliers.documents.empty": "Документов нет",
    "procurement.suppliers.documents.kind": "Тип",
    "procurement.suppliers.documents.docTitle": "Название документа",
    "procurement.suppliers.documents.expiresAt": "Действует до",

    // --- оценки ---
    "procurement.suppliers.evaluations.title": "Оценки",
    "procurement.suppliers.evaluations.empty": "Оценок нет",
    "procurement.suppliers.evaluations.period": "Период",
    "procurement.suppliers.evaluations.quality": "Качество",
    "procurement.suppliers.evaluations.delivery": "Поставки",
    "procurement.suppliers.evaluations.price": "Цена",
    "procurement.suppliers.evaluations.communication": "Коммуникация",
    "procurement.suppliers.evaluations.compliance": "Соблюдение требований",
    "procurement.suppliers.evaluations.manual": "Вручную",

    // --- договоры ---
    "procurement.suppliers.contracts.title": "Договоры",
    "procurement.suppliers.contracts.empty": "Договоров нет",
    "procurement.suppliers.contracts.number": "Номер договора",
    "procurement.suppliers.contracts.startDate": "Начало",
    "procurement.suppliers.contracts.endDate": "Окончание",
    "procurement.suppliers.contracts.limitAmount": "Лимит суммы",
    "procurement.suppliers.contracts.deliveryTerms": "Условия поставки",

    // --- банковские реквизиты (PII) ---
    "procurement.suppliers.bank.title": "Банковские реквизиты",
    "procurement.suppliers.bank.empty": "Реквизитов нет",
    "procurement.suppliers.bank.bankName": "Банк",
    "procurement.suppliers.bank.accountNumber": "Номер счёта",
    "procurement.suppliers.bank.bik": "БИК",
    "procurement.suppliers.bank.swift": "SWIFT-код",
    "procurement.suppliers.bank.comment": "Комментарий",
    "procurement.suppliers.bank.maskedHint":
      "Полный номер показывается только с правом управления.",
    "procurement.suppliers.bank.showFull": "Показать полные реквизиты",
    "procurement.suppliers.bank.addTitle": "Новые реквизиты",
  },

  en: {
    "procurement.suppliers.title": "Suppliers",
    "procurement.suppliers.subtitle": "Supplier registry and their documents",
    "procurement.suppliers.createTitle": "New supplier",
    "procurement.suppliers.editTitle": "Edit supplier",
    "procurement.suppliers.emptyTitle": "No suppliers yet",
    "procurement.suppliers.emptyHint": "Add the first supplier to the registry.",

    // --- fields ---
    "procurement.suppliers.field.supplierCode": "Code",
    "procurement.suppliers.field.legalName": "Legal name",
    "procurement.suppliers.field.displayName": "Display name",
    "procurement.suppliers.field.taxId": "Tax ID",
    "procurement.suppliers.field.registrationNumber": "Registration number",
    "procurement.suppliers.field.status": "Status",
    "procurement.suppliers.field.categories": "Categories",
    "procurement.suppliers.field.paymentTerms": "Payment terms",
    "procurement.suppliers.field.currency": "Currency",
    "procurement.suppliers.field.leadTimeDays": "Lead time (days)",
    "procurement.suppliers.field.minimumOrderAmount": "Minimum order amount",
    "procurement.suppliers.field.rating": "Rating",
    "procurement.suppliers.field.riskStatus": "Risk status",
    "procurement.suppliers.field.notes": "Notes",

    // --- actions (transitions) ---
    "procurement.suppliers.action.submitForReview": "Submit for review",
    "procurement.suppliers.action.approve": "Approve",
    "procurement.suppliers.action.suspend": "Suspend",
    "procurement.suppliers.action.block": "Block",
    "procurement.suppliers.action.archive": "Archive",
    "procurement.suppliers.action.addContact": "Add contact",
    "procurement.suppliers.action.addAddress": "Add address",
    "procurement.suppliers.action.addDocument": "Add document",
    "procurement.suppliers.action.addEvaluation": "Add evaluation",
    "procurement.suppliers.action.addContract": "Add contract",

    // --- contacts ---
    "procurement.suppliers.contacts.title": "Contacts",
    "procurement.suppliers.contacts.empty": "No contacts",
    "procurement.suppliers.contacts.name": "Name",
    "procurement.suppliers.contacts.role": "Role",
    "procurement.suppliers.contacts.phone": "Phone",
    "procurement.suppliers.contacts.email": "Email",
    "procurement.suppliers.contacts.isPrimary": "Primary contact",
    "procurement.suppliers.contacts.locale": "Preferred language",
    "procurement.suppliers.contacts.notify": "Notify",

    // --- addresses ---
    "procurement.suppliers.addresses.title": "Addresses",
    "procurement.suppliers.addresses.empty": "No addresses",
    "procurement.suppliers.addresses.kind": "Kind",
    "procurement.suppliers.addresses.addressLine": "Address",
    "procurement.suppliers.addresses.city": "City",
    "procurement.suppliers.addresses.country": "Country",

    // --- documents ---
    "procurement.suppliers.documents.title": "Documents",
    "procurement.suppliers.documents.empty": "No documents",
    "procurement.suppliers.documents.kind": "Kind",
    "procurement.suppliers.documents.docTitle": "Document title",
    "procurement.suppliers.documents.expiresAt": "Valid until",

    // --- evaluations ---
    "procurement.suppliers.evaluations.title": "Evaluations",
    "procurement.suppliers.evaluations.empty": "No evaluations",
    "procurement.suppliers.evaluations.period": "Period",
    "procurement.suppliers.evaluations.quality": "Quality",
    "procurement.suppliers.evaluations.delivery": "Delivery",
    "procurement.suppliers.evaluations.price": "Price",
    "procurement.suppliers.evaluations.communication": "Communication",
    "procurement.suppliers.evaluations.compliance": "Compliance",
    "procurement.suppliers.evaluations.manual": "Manual",

    // --- contracts ---
    "procurement.suppliers.contracts.title": "Contracts",
    "procurement.suppliers.contracts.empty": "No contracts",
    "procurement.suppliers.contracts.number": "Contract number",
    "procurement.suppliers.contracts.startDate": "Start",
    "procurement.suppliers.contracts.endDate": "End",
    "procurement.suppliers.contracts.limitAmount": "Amount limit",
    "procurement.suppliers.contracts.deliveryTerms": "Delivery terms",

    // --- bank details (PII) ---
    "procurement.suppliers.bank.title": "Bank details",
    "procurement.suppliers.bank.empty": "No bank details",
    "procurement.suppliers.bank.bankName": "Bank",
    "procurement.suppliers.bank.accountNumber": "Account number",
    "procurement.suppliers.bank.bik": "BIC",
    "procurement.suppliers.bank.swift": "SWIFT code",
    "procurement.suppliers.bank.comment": "Comment",
    "procurement.suppliers.bank.maskedHint":
      "The full number is shown only with the manage permission.",
    "procurement.suppliers.bank.showFull": "Show full bank details",
    "procurement.suppliers.bank.addTitle": "New bank details",
  },
};
