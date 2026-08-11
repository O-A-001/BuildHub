// Кафолат дар кабинети харидор — Phase 9.8.
//
// *** ДУ САВОЛИ ГУНОГУН ***
// «Кафолати ман кай тамом мешавад» ва «даъвои ман дар кадом ҳолат аст» ду
// саволанд ва экран ҳарду ҷавобро дорад: рӯйхати ДАВРАҲО ва рӯйхати
// ДАЪВОҲО.
//
// *** МӮҲЛАТИ ГУЗАШТА ХАТОИ ТЕХНИКӢ НЕСТ ***
// Backend барои чунин ҳолат 422 бо коди `warranty_expired` медиҳад. Барои
// харидор ин на «хато», балки ҶАВОБ аст: мӯҳлат гузаштааст ва бояд ба
// менеҷер муроҷиат кунад. Ҳамин сабаб он ҷумлаи ХУДРО дорад.
//
// *** ТАЪРИХИ ҲОЛАТ БА ПОРТАЛ НАМЕОЯД ***
// `/customers/warranty-requests/{id}/history/` роҳи КОРМАНД аст ва `reason`-и
// он метавонад матни дохилӣ дошта бошад. Аз ин рӯ саҳифаи муштарӣ хатти
// вақтро аз санаҳои ХУДИ даъво месозад (фиристода шуд → таъин шуд → ҳал
// шуд) — ҳамон маълумоте, ки backend ба ӯ додааст.

import type { CustomerPortalNamespace } from "./types";

export const warranty: CustomerPortalNamespace = {
  tg: {
    "customerPortal.warranty.title": "Кафолат",
    "customerPortal.warranty.subtitle":
      "Даъвоҳои кафолатии шумо ва мӯҳлати кафолати квартира.",
    "customerPortal.warranty.empty": "Ҳоло даъвои кафолатӣ надоред.",
    "customerPortal.warranty.error": "Маълумоти кафолатро гирифта нашуд.",
    "customerPortal.warranty.open": "Кушодан",
    "customerPortal.warranty.new": "Даъвои нав",

    "customerPortal.warranty.detail.title": "Тафсилоти даъво",
    "customerPortal.warranty.detail.error": "Тафсилоти даъворо гирифта нашуд.",

    "customerPortal.warranty.field.number": "Рақами даъво",
    "customerPortal.warranty.field.category": "Мавзӯъ",
    "customerPortal.warranty.field.description": "Тавсиф",
    "customerPortal.warranty.field.location": "Ҷойгиршавӣ",
    "customerPortal.warranty.field.status": "Ҳолат",
    "customerPortal.warranty.field.createdAt": "Фиристода шуд",
    "customerPortal.warranty.field.scheduledAt": "Санаи ташриф",
    "customerPortal.warranty.field.resolvedAt": "Ҳал шуд",
    "customerPortal.warranty.field.rejectReason": "Сабаби рад",

    "customerPortal.warranty.periods.title": "Мӯҳлати кафолат",
    "customerPortal.warranty.periods.empty": "Барои квартираи шумо кафолат сабт нашудааст.",
    "customerPortal.warranty.periods.error": "Мӯҳлати кафолатро гирифта нашуд.",
    "customerPortal.warranty.periods.range": "Аз — то",
    "customerPortal.warranty.periods.active": "Амал мекунад",
    "customerPortal.warranty.periods.expired": "Мӯҳлат гузашт",
    "customerPortal.warranty.periods.terms": "Шартҳо",

    "customerPortal.warranty.form.title": "Даъвои кафолатӣ",
    "customerPortal.warranty.form.hint":
      "Мушкилиро кӯтоҳ тасвир кунед ва, агар мумкин бошад, акс замима намоед.",
    "customerPortal.warranty.form.property": "Квартира",
    "customerPortal.warranty.form.category": "Мавзӯъ",
    "customerPortal.warranty.form.description": "Чӣ рӯй дод",
    "customerPortal.warranty.form.location": "Дар кадом ҷои квартира",
    "customerPortal.warranty.form.contact": "Чӣ тавр бо шумо тамос гирем",
    "customerPortal.warranty.form.photo": "Акс",
    "customerPortal.warranty.form.photoHint": "Акс кор моро тезтар мекунад (ихтиёрӣ).",
    "customerPortal.warranty.form.submit": "Фиристодан",
    "customerPortal.warranty.form.submitting": "Фиристода истодааст…",
    "customerPortal.warranty.form.uploading": "Акс бор шуда истодааст…",
    "customerPortal.warranty.form.success": "Даъвои шумо қабул шуд.",
    "customerPortal.warranty.form.error.required": "Квартира ва тавсифро пур кунед.",
    "customerPortal.warranty.form.error.failed": "Даъворо фиристода нашуд.",
    // 422 `warranty_expired` — ҶАВОБ аст, на хатои техникӣ.
    "customerPortal.warranty.form.error.expired":
      "Мӯҳлати кафолати ин квартира гузаштааст. Лутфан ба менеҷери худ муроҷиат кунед.",
    "customerPortal.warranty.form.error.notHandedOver":
      "Даъвои кафолатӣ пас аз қабули квартира кушода мешавад.",
    "customerPortal.warranty.form.error.upload": "Аксро бор кардан нашуд.",

    "customerPortal.warranty.timeline.title": "Ҳаракати даъво",
    "customerPortal.warranty.timeline.created": "Фиристодед",
    "customerPortal.warranty.timeline.scheduled": "Ташриф таъин шуд",
    "customerPortal.warranty.timeline.resolved": "Ҳал шуд",
    "customerPortal.warranty.timeline.hint":
      "Ҳар тағйирро мо ҳамчун огоҳинома низ мефиристем.",

    "customerPortal.warranty.evidence.title": "Аксҳо",
    "customerPortal.warranty.evidence.add": "Акси нав",
    "customerPortal.warranty.evidence.hint":
      "Аксҳои иловагӣ то пӯшидани даъво замима карда мешаванд.",
    "customerPortal.warranty.evidence.uploading": "Бор шуда истодааст…",
    "customerPortal.warranty.evidence.success": "Акс замима шуд.",
    "customerPortal.warranty.evidence.error.failed": "Аксро замима кардан нашуд.",
    "customerPortal.warranty.evidence.unavailable": "Ин даъво пӯшида шуд — акс илова намешавад.",

    // --- 10 категорияи `WarrantyRequestCategory` ---
    "customerPortal.warranty.category.plumbing": "Обгузарӣ",
    "customerPortal.warranty.category.electrical": "Барқ",
    "customerPortal.warranty.category.heating": "Гармӣ ва вентилятсия",
    "customerPortal.warranty.category.waterproofing": "Изолятсияи об",
    "customerPortal.warranty.category.finishing": "Ороиш",
    "customerPortal.warranty.category.joinery": "Тирезаву дарҳо",
    "customerPortal.warranty.category.facade": "Фасад",
    "customerPortal.warranty.category.structural": "Сохтор",
    "customerPortal.warranty.category.equipment": "Таҷҳизот",
    "customerPortal.warranty.category.other": "Дигар",

    // --- 8 ҳолати `WarrantyRequestStatus` ---
    "customerPortal.warranty.status.submitted": "Фиристода шуд",
    "customerPortal.warranty.status.under_review": "Дар баррасӣ",
    "customerPortal.warranty.status.accepted": "Қабул шуд",
    "customerPortal.warranty.status.rejected": "Рад шуд",
    "customerPortal.warranty.status.scheduled": "Ташриф таъин шуд",
    "customerPortal.warranty.status.in_progress": "Дар кор",
    "customerPortal.warranty.status.resolved": "Ҳал шуд",
    "customerPortal.warranty.status.closed": "Пӯшида шуд",

    // --- 5 навъи `WarrantyType` ---
    "customerPortal.warranty.type.structure": "Сохтор",
    "customerPortal.warranty.type.finishing": "Ороиш",
    "customerPortal.warranty.type.engineering": "Шабакаҳои муҳандисӣ",
    "customerPortal.warranty.type.equipment": "Таҷҳизот",
    "customerPortal.warranty.type.other": "Дигар",
  },

  ru: {
    "customerPortal.warranty.title": "Гарантия",
    "customerPortal.warranty.subtitle": "Ваши гарантийные обращения и срок гарантии на квартиру.",
    "customerPortal.warranty.empty": "Пока у вас нет гарантийных обращений.",
    "customerPortal.warranty.error": "Не удалось получить данные по гарантии.",
    "customerPortal.warranty.open": "Открыть",
    "customerPortal.warranty.new": "Новое обращение",

    "customerPortal.warranty.detail.title": "Детали обращения",
    "customerPortal.warranty.detail.error": "Не удалось получить детали обращения.",

    "customerPortal.warranty.field.number": "Номер обращения",
    "customerPortal.warranty.field.category": "Тема",
    "customerPortal.warranty.field.description": "Описание",
    "customerPortal.warranty.field.location": "Расположение",
    "customerPortal.warranty.field.status": "Статус",
    "customerPortal.warranty.field.createdAt": "Отправлено",
    "customerPortal.warranty.field.scheduledAt": "Дата визита",
    "customerPortal.warranty.field.resolvedAt": "Решено",
    "customerPortal.warranty.field.rejectReason": "Причина отказа",

    "customerPortal.warranty.periods.title": "Срок гарантии",
    "customerPortal.warranty.periods.empty": "Для вашей квартиры гарантия не зарегистрирована.",
    "customerPortal.warranty.periods.error": "Не удалось получить срок гарантии.",
    "customerPortal.warranty.periods.range": "С — по",
    "customerPortal.warranty.periods.active": "Действует",
    "customerPortal.warranty.periods.expired": "Срок истёк",
    "customerPortal.warranty.periods.terms": "Условия",

    "customerPortal.warranty.form.title": "Гарантийное обращение",
    "customerPortal.warranty.form.hint":
      "Кратко опишите проблему и, если возможно, приложите фото.",
    "customerPortal.warranty.form.property": "Квартира",
    "customerPortal.warranty.form.category": "Тема",
    "customerPortal.warranty.form.description": "Что произошло",
    "customerPortal.warranty.form.location": "В каком месте квартиры",
    "customerPortal.warranty.form.contact": "Как с вами связаться",
    "customerPortal.warranty.form.photo": "Фото",
    "customerPortal.warranty.form.photoHint": "Фото ускорит нашу работу (необязательно).",
    "customerPortal.warranty.form.submit": "Отправить",
    "customerPortal.warranty.form.submitting": "Отправка…",
    "customerPortal.warranty.form.uploading": "Фото загружается…",
    "customerPortal.warranty.form.success": "Ваше обращение принято.",
    "customerPortal.warranty.form.error.required": "Заполните квартиру и описание.",
    "customerPortal.warranty.form.error.failed": "Не удалось отправить обращение.",
    "customerPortal.warranty.form.error.expired":
      "Срок гарантии на эту квартиру истёк. Пожалуйста, обратитесь к своему менеджеру.",
    "customerPortal.warranty.form.error.notHandedOver":
      "Гарантийное обращение открывается после приёмки квартиры.",
    "customerPortal.warranty.form.error.upload": "Не удалось загрузить фото.",

    "customerPortal.warranty.timeline.title": "Движение обращения",
    "customerPortal.warranty.timeline.created": "Вы отправили",
    "customerPortal.warranty.timeline.scheduled": "Назначен визит",
    "customerPortal.warranty.timeline.resolved": "Решено",
    "customerPortal.warranty.timeline.hint": "О каждом изменении мы также присылаем уведомление.",

    "customerPortal.warranty.evidence.title": "Фотографии",
    "customerPortal.warranty.evidence.add": "Новое фото",
    "customerPortal.warranty.evidence.hint":
      "Дополнительные фото можно прикладывать до закрытия обращения.",
    "customerPortal.warranty.evidence.uploading": "Загрузка…",
    "customerPortal.warranty.evidence.success": "Фото прикреплено.",
    "customerPortal.warranty.evidence.error.failed": "Не удалось прикрепить фото.",
    "customerPortal.warranty.evidence.unavailable":
      "Обращение закрыто — фото больше не добавляется.",

    "customerPortal.warranty.category.plumbing": "Водоснабжение",
    "customerPortal.warranty.category.electrical": "Электрика",
    "customerPortal.warranty.category.heating": "Отопление и вентиляция",
    "customerPortal.warranty.category.waterproofing": "Гидроизоляция",
    "customerPortal.warranty.category.finishing": "Отделка",
    "customerPortal.warranty.category.joinery": "Окна и двери",
    "customerPortal.warranty.category.facade": "Фасад",
    "customerPortal.warranty.category.structural": "Конструкции",
    "customerPortal.warranty.category.equipment": "Оборудование",
    "customerPortal.warranty.category.other": "Другое",

    "customerPortal.warranty.status.submitted": "Отправлено",
    "customerPortal.warranty.status.under_review": "На рассмотрении",
    "customerPortal.warranty.status.accepted": "Принято",
    "customerPortal.warranty.status.rejected": "Отклонено",
    "customerPortal.warranty.status.scheduled": "Назначен визит",
    "customerPortal.warranty.status.in_progress": "В работе",
    "customerPortal.warranty.status.resolved": "Решено",
    "customerPortal.warranty.status.closed": "Закрыто",

    "customerPortal.warranty.type.structure": "Конструкции",
    "customerPortal.warranty.type.finishing": "Отделка",
    "customerPortal.warranty.type.engineering": "Инженерные сети",
    "customerPortal.warranty.type.equipment": "Оборудование",
    "customerPortal.warranty.type.other": "Другое",
  },

  en: {
    "customerPortal.warranty.title": "Warranty",
    "customerPortal.warranty.subtitle":
      "Your warranty claims and the warranty period of your apartment.",
    "customerPortal.warranty.empty": "You have no warranty claim yet.",
    "customerPortal.warranty.error": "Could not load the warranty data.",
    "customerPortal.warranty.open": "Open",
    "customerPortal.warranty.new": "New claim",

    "customerPortal.warranty.detail.title": "Claim details",
    "customerPortal.warranty.detail.error": "Could not load the claim details.",

    "customerPortal.warranty.field.number": "Claim number",
    "customerPortal.warranty.field.category": "Topic",
    "customerPortal.warranty.field.description": "Description",
    "customerPortal.warranty.field.location": "Location",
    "customerPortal.warranty.field.status": "Status",
    "customerPortal.warranty.field.createdAt": "Submitted",
    "customerPortal.warranty.field.scheduledAt": "Visit date",
    "customerPortal.warranty.field.resolvedAt": "Resolved",
    "customerPortal.warranty.field.rejectReason": "Reason for rejection",

    "customerPortal.warranty.periods.title": "Warranty period",
    "customerPortal.warranty.periods.empty": "No warranty is registered for your apartment.",
    "customerPortal.warranty.periods.error": "Could not load the warranty period.",
    "customerPortal.warranty.periods.range": "From — to",
    "customerPortal.warranty.periods.active": "Active",
    "customerPortal.warranty.periods.expired": "Expired",
    "customerPortal.warranty.periods.terms": "Terms",

    "customerPortal.warranty.form.title": "Warranty claim",
    "customerPortal.warranty.form.hint":
      "Describe the problem briefly and attach a photo if you can.",
    "customerPortal.warranty.form.property": "Apartment",
    "customerPortal.warranty.form.category": "Topic",
    "customerPortal.warranty.form.description": "What happened",
    "customerPortal.warranty.form.location": "Where in the apartment",
    "customerPortal.warranty.form.contact": "How to reach you",
    "customerPortal.warranty.form.photo": "Photo",
    "customerPortal.warranty.form.photoHint": "A photo speeds up our work (optional).",
    "customerPortal.warranty.form.submit": "Send",
    "customerPortal.warranty.form.submitting": "Sending…",
    "customerPortal.warranty.form.uploading": "Uploading the photo…",
    "customerPortal.warranty.form.success": "Your claim has been received.",
    "customerPortal.warranty.form.error.required": "Fill in the apartment and the description.",
    "customerPortal.warranty.form.error.failed": "Could not send the claim.",
    "customerPortal.warranty.form.error.expired":
      "The warranty period of this apartment has ended. Please contact your manager.",
    "customerPortal.warranty.form.error.notHandedOver":
      "A warranty claim can be opened after the apartment handover.",
    "customerPortal.warranty.form.error.upload": "Could not upload the photo.",

    "customerPortal.warranty.timeline.title": "Claim progress",
    "customerPortal.warranty.timeline.created": "You submitted",
    "customerPortal.warranty.timeline.scheduled": "A visit was scheduled",
    "customerPortal.warranty.timeline.resolved": "Resolved",
    "customerPortal.warranty.timeline.hint": "We also send a notification for every change.",

    "customerPortal.warranty.evidence.title": "Photos",
    "customerPortal.warranty.evidence.add": "New photo",
    "customerPortal.warranty.evidence.hint":
      "You can attach more photos until the claim is closed.",
    "customerPortal.warranty.evidence.uploading": "Uploading…",
    "customerPortal.warranty.evidence.success": "The photo is attached.",
    "customerPortal.warranty.evidence.error.failed": "Could not attach the photo.",
    "customerPortal.warranty.evidence.unavailable":
      "This claim is closed — no more photos can be added.",

    "customerPortal.warranty.category.plumbing": "Plumbing",
    "customerPortal.warranty.category.electrical": "Electrical",
    "customerPortal.warranty.category.heating": "Heating and ventilation",
    "customerPortal.warranty.category.waterproofing": "Waterproofing",
    "customerPortal.warranty.category.finishing": "Finishing",
    "customerPortal.warranty.category.joinery": "Windows and doors",
    "customerPortal.warranty.category.facade": "Facade",
    "customerPortal.warranty.category.structural": "Structure",
    "customerPortal.warranty.category.equipment": "Equipment",
    "customerPortal.warranty.category.other": "Other",

    "customerPortal.warranty.status.submitted": "Submitted",
    "customerPortal.warranty.status.under_review": "Under review",
    "customerPortal.warranty.status.accepted": "Accepted",
    "customerPortal.warranty.status.rejected": "Rejected",
    "customerPortal.warranty.status.scheduled": "Visit scheduled",
    "customerPortal.warranty.status.in_progress": "In progress",
    "customerPortal.warranty.status.resolved": "Resolved",
    "customerPortal.warranty.status.closed": "Closed",

    "customerPortal.warranty.type.structure": "Structure",
    "customerPortal.warranty.type.finishing": "Finishing",
    "customerPortal.warranty.type.engineering": "Engineering systems",
    "customerPortal.warranty.type.equipment": "Equipment",
    "customerPortal.warranty.type.other": "Other",
  },
};
