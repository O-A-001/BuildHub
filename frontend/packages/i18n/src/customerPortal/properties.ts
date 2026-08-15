// Матни «Квартираҳои ман» (Phase 9.2): ҳолатҳо, нақшҳо ва майдонҳои квартира.
//
// *** ҲОЛАТИ ДОХИЛӢ -> ҶУМЛАИ ФАҲМО (§96) ***
// Backend ҳолати алоқаро ҳамчун код медиҳад (`contract_pending`,
// `handover_pending`). Ин кодҳо барои КОРМАНД навишта шудаанд ва харидор
// онҳоро на мехонад, на мефаҳмад. Ҳар код ин ҷо ба ҷумлаи одӣ табдил меёбад
// ва ҲЕҶ коди хом ба экран намебарояд — тести компонентии
// `apps/customer-portal` инро ошкоро месанҷад.
//
// *** ЧИ ИН ҶО НЕСТ ***
// Матни `Unit.status` (`available`, `sold`, `blocked`) — он ҳолати ФУРӮШИ
// дохилист ва дар портал ҳеҷ гоҳ намоиш дода намешавад. Барои харидор
// ҳолати АЛОҚАИ ӯ маъно дорад, на ҳолати анбори фурӯш.

import type { CustomerPortalNamespace } from "./types";

export const properties: CustomerPortalNamespace = {
  tg: {
    // --- рӯйхат ---
    "customerPortal.properties.title": "Квартираҳои ман",
    "customerPortal.properties.subtitle": "Ҳамаи квартираҳое, ки ба шумо бастаанд.",
    "customerPortal.properties.empty":
      "Ҳоло ба шумо ягон квартира баста нашудааст. Бо менеҷери худ дар тамос шавед.",
    "customerPortal.properties.error": "Рӯйхати квартираҳоро гирифта нашуд.",
    "customerPortal.properties.open": "Тафсилот",

    // --- майдонҳо ---
    "customerPortal.properties.field.project": "Лоиҳа",
    "customerPortal.properties.field.building": "Бино",
    "customerPortal.properties.field.address": "Суроға",
    "customerPortal.properties.field.floor": "Ошёна",
    "customerPortal.properties.field.unit": "Квартира",
    "customerPortal.properties.field.rooms": "Шумораи ҳуҷраҳо",
    "customerPortal.properties.field.totalArea": "Масоҳати умумӣ",
    "customerPortal.properties.field.livingArea": "Масоҳати зист",
    "customerPortal.properties.field.finishing": "Ороиш",
    "customerPortal.properties.field.role": "Мақоми шумо",
    "customerPortal.properties.field.share": "Ҳиссаи шумо",
    "customerPortal.properties.field.status": "Ҳолат",
    "customerPortal.properties.field.startedAt": "Оғози муомила",

    // --- планировка ---
    "customerPortal.properties.plan.title": "Планировка",
    "customerPortal.properties.plan.alt": "Нақшаи квартира",
    "customerPortal.properties.plan.missing": "Планировка ҳанӯз бор карда нашудааст.",

    // --- тафсилот ---
    "customerPortal.properties.detail.title": "Квартираи шумо",
    "customerPortal.properties.detail.error": "Маълумоти квартираро гирифта нашуд.",

    // --- бахшҳое, ки дар мавҷи оянда кушода мешаванд ---
    "customerPortal.properties.section.contract": "Шартнома",
    "customerPortal.properties.section.finance": "Молия",
    "customerPortal.properties.section.progress": "Рафти сохтмон",
    "customerPortal.properties.section.handover": "Қабул",
    "customerPortal.properties.section.pending": "Ин маълумот ҳанӯз дастрас нест.",

    // --- бахши шартномаи ҲАМИН квартира ---
    //
    // *** ЧАРО МАТНИ ҶУДО, НА `customerPortal.contracts.empty` ***
    // Он ҷумла ГЛОБАЛӢ аст («шумо ягон шартнома надоред») ва дар саҳифаи як
    // квартира дурӯғ мебуд: харидор метавонад барои квартираи дигар шартнома
    // дошта бошад. Ҳар ду матн ба ҳамон савол ҷавоб медиҳанд, вале ба ду
    // саволи ГУНОГУН — «шумо» ва «ин квартира».
    "customerPortal.properties.contract.empty":
      "Барои ин квартира ҳанӯз шартнома кушода нашудааст. Вақте он омода шавад, маҳз ҳамин ҷо пайдо мешавад.",
    "customerPortal.properties.contract.error":
      "Маълумоти шартномаи ин квартираро хонда натавонистем. Онро дар бахши «Шартномаҳои ман» кушоед ё бо менеҷери худ дар тамос шавед.",

    // --- ҳолати алоқа ---
    "customerPortal.properties.status.reserved": "Банд карда шудааст",
    "customerPortal.properties.status.contract_pending": "Дар интизори шартнома",
    "customerPortal.properties.status.contracted": "Шартнома баста шуд",
    "customerPortal.properties.status.active": "Дар ҷараён",
    "customerPortal.properties.status.handover_pending": "Омодагӣ ба супоридани калид",
    "customerPortal.properties.status.handed_over": "Калид супорида шуд",
    "customerPortal.properties.status.cancelled": "Бекор карда шуд",

    // --- нақши муштарӣ ---
    "customerPortal.properties.role.buyer": "Харидор",
    "customerPortal.properties.role.co_buyer": "Ҳамхаридор",
    "customerPortal.properties.role.authorized_person": "Шахси боваринок",
    "customerPortal.properties.role.future_owner": "Соҳиби оянда",
  },

  ru: {
    "customerPortal.properties.title": "Мои квартиры",
    "customerPortal.properties.subtitle": "Все квартиры, закреплённые за вами.",
    "customerPortal.properties.empty":
      "Пока за вами не закреплена ни одна квартира. Свяжитесь со своим менеджером.",
    "customerPortal.properties.error": "Не удалось получить список квартир.",
    "customerPortal.properties.open": "Подробнее",

    "customerPortal.properties.field.project": "Проект",
    "customerPortal.properties.field.building": "Дом",
    "customerPortal.properties.field.address": "Адрес",
    "customerPortal.properties.field.floor": "Этаж",
    "customerPortal.properties.field.unit": "Квартира",
    "customerPortal.properties.field.rooms": "Количество комнат",
    "customerPortal.properties.field.totalArea": "Общая площадь",
    "customerPortal.properties.field.livingArea": "Жилая площадь",
    "customerPortal.properties.field.finishing": "Отделка",
    "customerPortal.properties.field.role": "Ваш статус",
    "customerPortal.properties.field.share": "Ваша доля",
    "customerPortal.properties.field.status": "Состояние",
    "customerPortal.properties.field.startedAt": "Начало сделки",

    "customerPortal.properties.plan.title": "Планировка",
    "customerPortal.properties.plan.alt": "План квартиры",
    "customerPortal.properties.plan.missing": "Планировка пока не загружена.",

    "customerPortal.properties.detail.title": "Ваша квартира",
    "customerPortal.properties.detail.error": "Не удалось получить данные квартиры.",

    "customerPortal.properties.section.contract": "Договор",
    "customerPortal.properties.section.finance": "Финансы",
    "customerPortal.properties.section.progress": "Ход строительства",
    "customerPortal.properties.section.handover": "Приёмка",
    "customerPortal.properties.section.pending": "Эти данные пока недоступны.",

    "customerPortal.properties.contract.empty":
      "По этой квартире договор пока не оформлен. Как только он будет готов, он появится именно здесь.",
    "customerPortal.properties.contract.error":
      "Не удалось прочитать данные договора по этой квартире. Откройте его в разделе «Мои договоры» или свяжитесь со своим менеджером.",

    "customerPortal.properties.status.reserved": "Забронирована",
    "customerPortal.properties.status.contract_pending": "Ожидается договор",
    "customerPortal.properties.status.contracted": "Договор заключён",
    "customerPortal.properties.status.active": "В процессе",
    "customerPortal.properties.status.handover_pending": "Готовится передача ключей",
    "customerPortal.properties.status.handed_over": "Ключи переданы",
    "customerPortal.properties.status.cancelled": "Отменена",

    "customerPortal.properties.role.buyer": "Покупатель",
    "customerPortal.properties.role.co_buyer": "Со-покупатель",
    "customerPortal.properties.role.authorized_person": "Доверенное лицо",
    "customerPortal.properties.role.future_owner": "Будущий собственник",
  },

  en: {
    "customerPortal.properties.title": "My apartments",
    "customerPortal.properties.subtitle": "Every apartment assigned to you.",
    "customerPortal.properties.empty":
      "No apartment is assigned to you yet. Please contact your manager.",
    "customerPortal.properties.error": "Could not load the list of apartments.",
    "customerPortal.properties.open": "Details",

    "customerPortal.properties.field.project": "Project",
    "customerPortal.properties.field.building": "Building",
    "customerPortal.properties.field.address": "Address",
    "customerPortal.properties.field.floor": "Floor",
    "customerPortal.properties.field.unit": "Apartment",
    "customerPortal.properties.field.rooms": "Rooms",
    "customerPortal.properties.field.totalArea": "Total area",
    "customerPortal.properties.field.livingArea": "Living area",
    "customerPortal.properties.field.finishing": "Finishing",
    "customerPortal.properties.field.role": "Your role",
    "customerPortal.properties.field.share": "Your share",
    "customerPortal.properties.field.status": "State",
    "customerPortal.properties.field.startedAt": "Deal started",

    "customerPortal.properties.plan.title": "Floor plan",
    "customerPortal.properties.plan.alt": "Apartment floor plan",
    "customerPortal.properties.plan.missing": "The floor plan is not uploaded yet.",

    "customerPortal.properties.detail.title": "Your apartment",
    "customerPortal.properties.detail.error": "Could not load the apartment data.",

    "customerPortal.properties.section.contract": "Contract",
    "customerPortal.properties.section.finance": "Finance",
    "customerPortal.properties.section.progress": "Construction progress",
    "customerPortal.properties.section.handover": "Handover",
    "customerPortal.properties.section.pending": "This information is not available yet.",

    "customerPortal.properties.contract.empty":
      "No contract has been opened for this apartment yet. It will appear right here once it is ready.",
    "customerPortal.properties.contract.error":
      "We could not read the contract data for this apartment. Open it under «My contracts» or contact your manager.",

    "customerPortal.properties.status.reserved": "Reserved",
    "customerPortal.properties.status.contract_pending": "Waiting for the contract",
    "customerPortal.properties.status.contracted": "Contract signed",
    "customerPortal.properties.status.active": "In progress",
    "customerPortal.properties.status.handover_pending": "Preparing the handover",
    "customerPortal.properties.status.handed_over": "Keys handed over",
    "customerPortal.properties.status.cancelled": "Cancelled",

    "customerPortal.properties.role.buyer": "Buyer",
    "customerPortal.properties.role.co_buyer": "Co-buyer",
    "customerPortal.properties.role.authorized_person": "Authorized person",
    "customerPortal.properties.role.future_owner": "Future owner",
  },
};
