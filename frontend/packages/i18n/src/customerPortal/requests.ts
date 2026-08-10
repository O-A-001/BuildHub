// Матни «Дархостҳо» ва мукотиба (Phase 9.7).
//
// *** ҲОЛАТ БО ЗАБОНИ ХАРИДОР, НА БО ЗАБОНИ CRM (§96) ***
// `waiting_customer` -> «дар интизори ҷавоби шумо»: маҳз ҳамин ҷумла ба
// харидор мегӯяд, ки навбат аз ӯст. Тарҷумаи ҳарфии «интизори муштарӣ» аз
// нуқтаи назари ШИРКАТ навишта шуда буд ва хонанда онро баръакс мефаҳмид.
// `in_progress` -> «дар ҷараён», `resolved` -> «ҳал шуд», `closed` -> «баста
// шуд» (фарқи онҳо: ҳалшуда ҳанӯз кушода буда метавонад).
//
// *** ЧАРО «ШУМО»/«ШИРКАТ», НА НОМИ КОРМАНД ***
// Паём танҳо `author_kind` дорад. Номи корманд PII аст ва сохтори дастаро
// ошкор мекунад — бинобар ин дар мукотиба ду тарафи ошкор мемонад: «Шумо» ва
// «Ширкат» (+ сатри «Система» барои гузаришҳои худкор).
//
// *** ХАТОИ 429 МАТНИ ХУДРО ДОРАД ***
// `customer_request_rate_limited` дар `errors.ts` ҷумлаи худро дорад; ин ҷо
// матни ФОРМА мемонад, ки илова мегӯяд чӣ кор кардан лозим аст.

import type { CustomerPortalNamespace } from "./types";

export const requests: CustomerPortalNamespace = {
  tg: {
    "customerPortal.requests.title": "Дархостҳои ман",
    "customerPortal.requests.subtitle": "Саволҳо ва муроҷиатҳои шумо ба ширкат.",
    "customerPortal.requests.empty": "Ҳоло ягон дархост надоред.",
    "customerPortal.requests.error": "Рӯйхати дархостҳоро гирифта нашуд.",
    "customerPortal.requests.open": "Кушодан",
    "customerPortal.requests.new": "Дархости нав",
    "customerPortal.requests.unread": "Ҷавоби нахонда",
    "customerPortal.requests.closed":
      "Ин дархост баста шудааст — паёми нав қабул намешавад.",

    "customerPortal.requests.detail.title": "Дархост",
    "customerPortal.requests.detail.error": "Ин дархостро кушода нашуд.",

    "customerPortal.requests.field.number": "Рақам",
    "customerPortal.requests.field.subject": "Мавзӯъ",
    "customerPortal.requests.field.type": "Навъ",
    "customerPortal.requests.field.priority": "Муҳиммӣ",
    "customerPortal.requests.field.status": "Ҳолат",
    "customerPortal.requests.field.createdAt": "Санаи муроҷиат",
    "customerPortal.requests.field.lastMessageAt": "Паёми охирин",
    "customerPortal.requests.field.resolvedAt": "Санаи ҳал",
    "customerPortal.requests.field.unit": "Квартира",
    "customerPortal.requests.field.description": "Тавсиф",

    // --- форма ---
    "customerPortal.requests.form.title": "Дархости нав",
    "customerPortal.requests.form.hint":
      "Мавзӯъро кӯтоҳ нависед ва дар тавсиф ҳама тафсилотро оред.",
    "customerPortal.requests.form.subject": "Мавзӯъ",
    "customerPortal.requests.form.description": "Тавсиф",
    "customerPortal.requests.form.type": "Навъи дархост",
    "customerPortal.requests.form.priority": "Муҳиммӣ",
    "customerPortal.requests.form.property": "Квартира (ихтиёрӣ)",
    "customerPortal.requests.form.propertyNone": "Ба квартираи мушаххас нест",
    "customerPortal.requests.form.submit": "Фиристодан",
    "customerPortal.requests.form.submitting": "Фиристода истодааст…",
    "customerPortal.requests.form.success": "Дархости шумо қабул шуд.",
    "customerPortal.requests.form.error.required": "Мавзӯъро нависед.",
    "customerPortal.requests.form.error.failed": "Дархостро фиристода нашуд.",
    "customerPortal.requests.form.error.rateLimited":
      "Шумо имрӯз дархостҳои зиёд фиристодед. Пагоҳ такрор кунед ё ба менеҷери худ занг занед.",

    // --- мукотиба ---
    "customerPortal.requests.messages.title": "Мукотиба",
    "customerPortal.requests.messages.empty": "Ҳоло паём нест.",
    "customerPortal.requests.messages.error": "Паёмҳоро гирифта нашуд.",
    "customerPortal.requests.messages.you": "Шумо",
    "customerPortal.requests.messages.company": "Ширкат",
    "customerPortal.requests.messages.system": "Система",
    "customerPortal.requests.messages.new": "Паёми нав",
    "customerPortal.requests.messages.placeholder": "Паёми худро нависед",
    "customerPortal.requests.messages.send": "Фиристодан",
    "customerPortal.requests.messages.sending": "Фиристода истодааст…",
    "customerPortal.requests.messages.error.required": "Матни паёмро нависед.",
    "customerPortal.requests.messages.error.failed": "Паёмро фиристода нашуд.",
    "customerPortal.requests.messages.attach": "Замима (ихтиёрӣ)",
    "customerPortal.requests.messages.attachments": "Замимаҳо",
    "customerPortal.requests.messages.uploading": "Файл бор шуда истодааст…",
    "customerPortal.requests.messages.error.upload": "Файлро бор карда нашуд.",

    // --- бекор кардан ---
    "customerPortal.requests.cancel.action": "Дархостро бекор кардан",
    "customerPortal.requests.cancel.reason": "Сабаби бекоркунӣ",
    "customerPortal.requests.cancel.submit": "Тасдиқ",
    "customerPortal.requests.cancel.submitting": "Бекор шуда истодааст…",
    "customerPortal.requests.cancel.error.required": "Сабабро нависед.",
    "customerPortal.requests.cancel.error.failed": "Дархостро бекор карда нашуд.",
    "customerPortal.requests.cancel.unavailable":
      "Танҳо дархости ҳанӯз ба кор гирифтанашуда бекор карда мешавад.",

    // --- 9 навъи `CustomerRequestType` ---
    "customerPortal.requests.type.general": "Саволи умумӣ",
    "customerPortal.requests.type.document_request": "Дархости ҳуҷҷат",
    "customerPortal.requests.type.payment_question": "Саволи пардохт",
    "customerPortal.requests.type.contract_question": "Саволи шартнома",
    "customerPortal.requests.type.property_question": "Саволи квартира",
    "customerPortal.requests.type.handover_question": "Саволи супоридани калид",
    "customerPortal.requests.type.defect_warranty": "Нуқс ё кафолат",
    "customerPortal.requests.type.appointment": "Вохӯрӣ таъин кардан",
    "customerPortal.requests.type.other": "Дигар",

    // --- 4 дараҷаи `CustomerRequestPriority` ---
    "customerPortal.requests.priority.low": "Шитоб нест",
    "customerPortal.requests.priority.normal": "Оддӣ",
    "customerPortal.requests.priority.high": "Муҳим",
    "customerPortal.requests.priority.urgent": "Таъҷилӣ",

    // --- 6 ҳолати `CustomerRequestStatus` (§96) ---
    "customerPortal.requests.status.open": "Қабул шуд",
    "customerPortal.requests.status.in_progress": "Дар ҷараён",
    "customerPortal.requests.status.waiting_customer": "Дар интизори ҷавоби шумо",
    "customerPortal.requests.status.resolved": "Ҳал шуд",
    "customerPortal.requests.status.closed": "Баста шуд",
    "customerPortal.requests.status.cancelled": "Бекор карда шуд",
  },

  ru: {
    "customerPortal.requests.title": "Мои обращения",
    "customerPortal.requests.subtitle": "Ваши вопросы и обращения в компанию.",
    "customerPortal.requests.empty": "У вас пока нет обращений.",
    "customerPortal.requests.error": "Не удалось получить список обращений.",
    "customerPortal.requests.open": "Открыть",
    "customerPortal.requests.new": "Новое обращение",
    "customerPortal.requests.unread": "Непрочитанный ответ",
    "customerPortal.requests.closed":
      "Обращение закрыто — новые сообщения не принимаются.",

    "customerPortal.requests.detail.title": "Обращение",
    "customerPortal.requests.detail.error": "Не удалось открыть это обращение.",

    "customerPortal.requests.field.number": "Номер",
    "customerPortal.requests.field.subject": "Тема",
    "customerPortal.requests.field.type": "Тип",
    "customerPortal.requests.field.priority": "Важность",
    "customerPortal.requests.field.status": "Статус",
    "customerPortal.requests.field.createdAt": "Дата обращения",
    "customerPortal.requests.field.lastMessageAt": "Последнее сообщение",
    "customerPortal.requests.field.resolvedAt": "Дата решения",
    "customerPortal.requests.field.unit": "Квартира",
    "customerPortal.requests.field.description": "Описание",

    "customerPortal.requests.form.title": "Новое обращение",
    "customerPortal.requests.form.hint":
      "Напишите короткую тему, а подробности укажите в описании.",
    "customerPortal.requests.form.subject": "Тема",
    "customerPortal.requests.form.description": "Описание",
    "customerPortal.requests.form.type": "Тип обращения",
    "customerPortal.requests.form.priority": "Важность",
    "customerPortal.requests.form.property": "Квартира (необязательно)",
    "customerPortal.requests.form.propertyNone": "Не по конкретной квартире",
    "customerPortal.requests.form.submit": "Отправить",
    "customerPortal.requests.form.submitting": "Отправляем…",
    "customerPortal.requests.form.success": "Ваше обращение принято.",
    "customerPortal.requests.form.error.required": "Укажите тему.",
    "customerPortal.requests.form.error.failed": "Не удалось отправить обращение.",
    "customerPortal.requests.form.error.rateLimited":
      "Сегодня вы отправили слишком много обращений. Повторите завтра или позвоните своему менеджеру.",

    "customerPortal.requests.messages.title": "Переписка",
    "customerPortal.requests.messages.empty": "Сообщений пока нет.",
    "customerPortal.requests.messages.error": "Не удалось получить сообщения.",
    "customerPortal.requests.messages.you": "Вы",
    "customerPortal.requests.messages.company": "Компания",
    "customerPortal.requests.messages.system": "Система",
    "customerPortal.requests.messages.new": "Новое сообщение",
    "customerPortal.requests.messages.placeholder": "Напишите сообщение",
    "customerPortal.requests.messages.send": "Отправить",
    "customerPortal.requests.messages.sending": "Отправляем…",
    "customerPortal.requests.messages.error.required": "Введите текст сообщения.",
    "customerPortal.requests.messages.error.failed": "Не удалось отправить сообщение.",
    "customerPortal.requests.messages.attach": "Вложение (необязательно)",
    "customerPortal.requests.messages.attachments": "Вложения",
    "customerPortal.requests.messages.uploading": "Загружаем файл…",
    "customerPortal.requests.messages.error.upload": "Не удалось загрузить файл.",

    "customerPortal.requests.cancel.action": "Отменить обращение",
    "customerPortal.requests.cancel.reason": "Причина отмены",
    "customerPortal.requests.cancel.submit": "Подтвердить",
    "customerPortal.requests.cancel.submitting": "Отменяем…",
    "customerPortal.requests.cancel.error.required": "Укажите причину.",
    "customerPortal.requests.cancel.error.failed": "Не удалось отменить обращение.",
    "customerPortal.requests.cancel.unavailable":
      "Отменить можно только обращение, которое ещё не взяли в работу.",

    "customerPortal.requests.type.general": "Общий вопрос",
    "customerPortal.requests.type.document_request": "Запрос документа",
    "customerPortal.requests.type.payment_question": "Вопрос по оплате",
    "customerPortal.requests.type.contract_question": "Вопрос по договору",
    "customerPortal.requests.type.property_question": "Вопрос по квартире",
    "customerPortal.requests.type.handover_question": "Вопрос по передаче ключей",
    "customerPortal.requests.type.defect_warranty": "Недостаток или гарантия",
    "customerPortal.requests.type.appointment": "Назначить встречу",
    "customerPortal.requests.type.other": "Другое",

    "customerPortal.requests.priority.low": "Не срочно",
    "customerPortal.requests.priority.normal": "Обычная",
    "customerPortal.requests.priority.high": "Важно",
    "customerPortal.requests.priority.urgent": "Срочно",

    "customerPortal.requests.status.open": "Принято",
    "customerPortal.requests.status.in_progress": "В работе",
    "customerPortal.requests.status.waiting_customer": "Ждём вашего ответа",
    "customerPortal.requests.status.resolved": "Решено",
    "customerPortal.requests.status.closed": "Закрыто",
    "customerPortal.requests.status.cancelled": "Отменено",
  },

  en: {
    "customerPortal.requests.title": "My requests",
    "customerPortal.requests.subtitle": "Your questions and requests to the company.",
    "customerPortal.requests.empty": "You have no requests yet.",
    "customerPortal.requests.error": "Could not load the list of requests.",
    "customerPortal.requests.open": "Open",
    "customerPortal.requests.new": "New request",
    "customerPortal.requests.unread": "Unread reply",
    "customerPortal.requests.closed":
      "This request is closed — new messages are not accepted.",

    "customerPortal.requests.detail.title": "Request",
    "customerPortal.requests.detail.error": "Could not open this request.",

    "customerPortal.requests.field.number": "Number",
    "customerPortal.requests.field.subject": "Subject",
    "customerPortal.requests.field.type": "Type",
    "customerPortal.requests.field.priority": "Importance",
    "customerPortal.requests.field.status": "Status",
    "customerPortal.requests.field.createdAt": "Submitted on",
    "customerPortal.requests.field.lastMessageAt": "Last message",
    "customerPortal.requests.field.resolvedAt": "Resolved on",
    "customerPortal.requests.field.unit": "Apartment",
    "customerPortal.requests.field.description": "Description",

    "customerPortal.requests.form.title": "New request",
    "customerPortal.requests.form.hint":
      "Keep the subject short and put the details into the description.",
    "customerPortal.requests.form.subject": "Subject",
    "customerPortal.requests.form.description": "Description",
    "customerPortal.requests.form.type": "Request type",
    "customerPortal.requests.form.priority": "Importance",
    "customerPortal.requests.form.property": "Apartment (optional)",
    "customerPortal.requests.form.propertyNone": "Not about a specific apartment",
    "customerPortal.requests.form.submit": "Send",
    "customerPortal.requests.form.submitting": "Sending…",
    "customerPortal.requests.form.success": "Your request has been received.",
    "customerPortal.requests.form.error.required": "Please write a subject.",
    "customerPortal.requests.form.error.failed": "Could not send the request.",
    "customerPortal.requests.form.error.rateLimited":
      "You have sent too many requests today. Try again tomorrow or call your manager.",

    "customerPortal.requests.messages.title": "Conversation",
    "customerPortal.requests.messages.empty": "No messages yet.",
    "customerPortal.requests.messages.error": "Could not load the messages.",
    "customerPortal.requests.messages.you": "You",
    "customerPortal.requests.messages.company": "Company",
    "customerPortal.requests.messages.system": "System",
    "customerPortal.requests.messages.new": "New message",
    "customerPortal.requests.messages.placeholder": "Write your message",
    "customerPortal.requests.messages.send": "Send",
    "customerPortal.requests.messages.sending": "Sending…",
    "customerPortal.requests.messages.error.required": "Please write a message.",
    "customerPortal.requests.messages.error.failed": "Could not send the message.",
    "customerPortal.requests.messages.attach": "Attachment (optional)",
    "customerPortal.requests.messages.attachments": "Attachments",
    "customerPortal.requests.messages.uploading": "Uploading the file…",
    "customerPortal.requests.messages.error.upload": "Could not upload the file.",

    "customerPortal.requests.cancel.action": "Cancel the request",
    "customerPortal.requests.cancel.reason": "Reason for cancelling",
    "customerPortal.requests.cancel.submit": "Confirm",
    "customerPortal.requests.cancel.submitting": "Cancelling…",
    "customerPortal.requests.cancel.error.required": "Please give a reason.",
    "customerPortal.requests.cancel.error.failed": "Could not cancel the request.",
    "customerPortal.requests.cancel.unavailable":
      "Only a request that has not been picked up yet can be cancelled.",

    "customerPortal.requests.type.general": "General question",
    "customerPortal.requests.type.document_request": "Document request",
    "customerPortal.requests.type.payment_question": "Payment question",
    "customerPortal.requests.type.contract_question": "Contract question",
    "customerPortal.requests.type.property_question": "Apartment question",
    "customerPortal.requests.type.handover_question": "Handover question",
    "customerPortal.requests.type.defect_warranty": "Defect or warranty",
    "customerPortal.requests.type.appointment": "Book an appointment",
    "customerPortal.requests.type.other": "Other",

    "customerPortal.requests.priority.low": "Not urgent",
    "customerPortal.requests.priority.normal": "Normal",
    "customerPortal.requests.priority.high": "Important",
    "customerPortal.requests.priority.urgent": "Urgent",

    "customerPortal.requests.status.open": "Received",
    "customerPortal.requests.status.in_progress": "In progress",
    "customerPortal.requests.status.waiting_customer": "Waiting for your reply",
    "customerPortal.requests.status.resolved": "Resolved",
    "customerPortal.requests.status.closed": "Closed",
    "customerPortal.requests.status.cancelled": "Cancelled",
  },
};
