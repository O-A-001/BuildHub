// Харитаи калидҳо + нусхаи назоратшавандаи луғати `public.inquiry.*`
// (Phase 4.9).
//
// ЧАРО ЛУҒАТ ИН ҶО ТАКРОР МЕШАВАД:
//   Сарчашмаи каноникӣ `packages/i18n/src/public/inquiry.ts` аст, вале то он
//   ки orchestrator онро ба barrel-и `packages/i18n/src/public/index.ts` васл
//   кунад, `translate()` барои калидҳои `public.inquiry.*` худи КАЛИДРО
//   бармегардонад — яъне форма ба ҷои «Телефон» матни `public.inquiry.field.phone`
//   нишон медод. Барои сайти зинда ин қобили қабул нест.
//
//   Ҳамон намунаи Phase 4.10 (`features/mortgage/messages.ts`) такрор мешавад:
//   нусхаи назоратшаванда + тести қарордод. `__tests__/messages.test.ts` ҳарду
//   луғатро БАРОБАР (===) муқоиса мекунад, бинобар ин фарқи хомӯшона
//   имконнопазир аст. Пас аз васл шудани barrel `resolveInquiryMessage` худкор
//   ба луғати пакет мегузарад (ниг. `./i18n.ts`).

import type { Locale } from "@buildhub/i18n";

/** Харитаи «ном -> калид»: ҳангоми тағйири луғат ТАНҲО ҳамин ҷо иваз мешавад. */
export const INQ = {
  // --- сарлавҳаҳо ---
  title: "public.inquiry.title",
  subtitle: "public.inquiry.subtitle",
  legend: "public.inquiry.legend",
  reservationTitle: "public.inquiry.reservation.title",
  reservationSubtitle: "public.inquiry.reservation.subtitle",
  reservationNotice: "public.inquiry.reservation.notice",

  // --- майдонҳо ---
  name: "public.inquiry.field.name",
  nameHint: "public.inquiry.field.nameHint",
  phone: "public.inquiry.field.phone",
  phoneHint: "public.inquiry.field.phoneHint",
  email: "public.inquiry.field.email",
  emailHint: "public.inquiry.field.emailHint",
  language: "public.inquiry.field.language",
  message: "public.inquiry.field.message",
  messageHint: "public.inquiry.field.messageHint",
  topic: "public.inquiry.field.topic",
  financing: "public.inquiry.field.financing",
  contactTime: "public.inquiry.field.contactTime",
  consent: "public.inquiry.field.consent",
  consentText: "public.inquiry.field.consentText",
  marketing: "public.inquiry.field.marketing",
  optional: "public.inquiry.field.optional",
  required: "public.inquiry.field.required",

  // --- амалҳо ---
  submit: "public.inquiry.submit",
  submitReservation: "public.inquiry.submitReservation",
  submitting: "public.inquiry.submitting",
  retry: "public.inquiry.retry",

  // --- хатоҳо ---
  errorSummary: "public.inquiry.error.summary",

  // --- муваффақият ---
  successTitle: "public.inquiry.success.title",
  successMessage: "public.inquiry.success.message",
  successReference: "public.inquiry.success.reference",
  successReferenceHint: "public.inquiry.success.referenceHint",
  successStepsTitle: "public.inquiry.success.stepsTitle",
  successAgain: "public.inquiry.success.again",

  // --- дастрасӣ ---
  a11yForm: "public.inquiry.a11y.form",
  a11yErrorSummary: "public.inquiry.a11y.errorSummary",
  a11yStatus: "public.inquiry.a11y.status",
} as const;

/** Калиди матни хатои майдон (`name.required` -> калиди пурра). */
export function inquiryErrorKey(code: string): string {
  return `public.inquiry.error.${code}`;
}

/** Калиди матни хатои сервер аз рӯи коди қарордоди backend. */
export function inquiryServerErrorKey(code: string): string {
  return `public.inquiry.error.server.${code}`;
}

/** Калиди номи қимати интихоб (`topic`, `financing`, `contactTime`, `language`). */
export function inquiryOptionKey(group: string, value: string): string {
  return `public.inquiry.${group}.${value}`;
}

//: Нусхаи луғат — АЙНАН ҳамон мазмуни `packages/i18n/src/public/inquiry.ts`.
//: Тести `__tests__/messages.test.ts` баробарии дақиқро месанҷад.
export const INQUIRY_MESSAGES: Record<Locale, Record<string, string>> = {
  tg: {
    // --- сарлавҳаҳои форма ---
    "public.inquiry.title": "Ба мо нависед",
    "public.inquiry.subtitle": "Формаро пур кунед — мутахассиси мо бо шумо тамос мегирад.",
    "public.inquiry.legend": "Маълумоти тамос",
    "public.inquiry.reservation.title": "Дархости банд",
    "public.inquiry.reservation.subtitle":
      "Дархост мефиристед — менеҷер онро тасдиқ мекунад ва бо шумо тамос мегирад.",
    "public.inquiry.reservation.notice":
      "Ин дархост банди тасдиқшуда нест. Банд танҳо пас аз тасдиқи менеҷер расмӣ мешавад.",

    // --- майдонҳо ---
    "public.inquiry.field.name": "Ном ва насаб",
    "public.inquiry.field.nameHint": "Чӣ тавр ба шумо муроҷиат кунем.",
    "public.inquiry.field.phone": "Телефон",
    "public.inquiry.field.phoneHint": "Масалан: +992 44 600 61 61",
    "public.inquiry.field.email": "Email",
    "public.inquiry.field.emailHint": "Барои фиристодани маълумоти муфассал.",
    "public.inquiry.field.language": "Забони афзали тамос",
    "public.inquiry.field.message": "Паём",
    "public.inquiry.field.messageHint": "Саволи худро кӯтоҳ нависед.",
    "public.inquiry.field.topic": "Мавзӯъ",
    "public.inquiry.field.financing": "Тарзи пардохт",
    "public.inquiry.field.contactTime": "Вақти мувофиқи занг",
    "public.inquiry.field.consent": "Ба коркарди маълумоти шахсии худ розӣ ҳастам",
    "public.inquiry.field.consentText":
      "Маълумоти воридкардаи шумо танҳо барои ҷавоб ба ҳамин муроҷиат истифода мешавад.",
    "public.inquiry.field.marketing": "Хабарҳо ва пешниҳодҳоро гирифтан мехоҳам",
    "public.inquiry.field.optional": "ихтиёрӣ",
    "public.inquiry.field.required": "ҳатмӣ",

    // --- қиматҳои интихоб ---
    "public.inquiry.topic.general": "Саволи умумӣ",
    "public.inquiry.topic.apartment": "Квартира",
    "public.inquiry.topic.project": "Лоиҳа",
    "public.inquiry.topic.callback": "Занги баргардон",
    "public.inquiry.topic.viewing": "Тамошои объект",
    "public.inquiry.topic.mortgage": "Ипотека",
    "public.inquiry.financing.cash": "Пардохти пурра",
    "public.inquiry.financing.installment": "Пардохти қисм-қисм",
    "public.inquiry.financing.mortgage": "Ипотека",
    "public.inquiry.financing.unknown": "Ҳанӯз муайян накардаам",
    "public.inquiry.contactTime.any": "Ҳар вақт",
    "public.inquiry.contactTime.morning": "Субҳ",
    "public.inquiry.contactTime.afternoon": "Нимаи рӯз",
    "public.inquiry.contactTime.evening": "Бегоҳӣ",
    "public.inquiry.language.tg": "Тоҷикӣ",
    "public.inquiry.language.ru": "Русӣ",
    "public.inquiry.language.en": "Англисӣ",

    // --- амалҳо ---
    "public.inquiry.submit": "Фиристодан",
    "public.inquiry.submitReservation": "Дархост фиристодан",
    "public.inquiry.submitting": "Фиристода истодааст…",
    "public.inquiry.retry": "Такрор кардан",

    // --- хатоҳои валидатсия ---
    "public.inquiry.error.summary": "Формаро санҷед",
    "public.inquiry.error.name.required": "Ном ва насабро нависед.",
    "public.inquiry.error.name.tooShort": "Ном хеле кӯтоҳ аст.",
    "public.inquiry.error.phone.required": "Рақами телефонро нависед.",
    "public.inquiry.error.phone.invalid": "Рақами телефон нодуруст аст.",
    "public.inquiry.error.email.invalid": "Суроғаи email нодуруст аст.",
    "public.inquiry.error.message.tooLong": "Матни паём аз ҳад дароз аст.",
    "public.inquiry.error.consent.required": "Барои фиристодан ризоият ҳатмист.",
    "public.inquiry.error.apartment.required": "Квартираро интихоб кунед.",

    // --- хатоҳои сервер ---
    "public.inquiry.error.server.generic": "Дархост фиристода нашуд. Лутфан такрор кунед.",
    "public.inquiry.error.server.network": "Пайваст барқарор нашуд. Интернетро санҷед.",
    "public.inquiry.error.server.rateLimited":
      "Дархостҳо аз ҳад зиёданд. Лутфан каме баъдтар такрор кунед.",
    "public.inquiry.error.server.notFound": "Ин квартира дигар дастрас нест.",
    "public.inquiry.error.server.disabled": "Форма ҳоло дастрас нест.",

    // --- муваффақият (қарордод бо backend) ---
    "public.inquiry.success.title": "Дархости шумо қабул шуд",
    "public.inquiry.success.message":
      "Ташаккур! Мутахассиси мо ба зудӣ бо шумо тамос мегирад.",
    "public.inquiry.success.reference": "Рақами истинод",
    "public.inquiry.success.referenceHint": "Ин рақамро нигоҳ доред — ҳангоми занг лозим мешавад.",
    "public.inquiry.success.stepsTitle": "Қадамҳои баъдӣ",
    "public.inquiry.success.step.review": "Дархости шуморо менеҷер меомӯзад.",
    "public.inquiry.success.step.call": "Мо бо рақами нишондодаи шумо тамос мегирем.",
    "public.inquiry.success.step.keepReference":
      "Рақами истинодро нигоҳ доред, то гуфтугӯ зудтар пеш равад.",
    "public.inquiry.success.again": "Муроҷиати нав",

    // --- дастрасӣ ---
    "public.inquiry.a11y.form": "Формаи муроҷиат",
    "public.inquiry.a11y.errorSummary": "Рӯйхати хатоҳои форма",
    "public.inquiry.a11y.status": "Ҳолати фиристодан",
  },

  ru: {
    "public.inquiry.title": "Напишите нам",
    "public.inquiry.subtitle": "Заполните форму — наш специалист свяжется с вами.",
    "public.inquiry.legend": "Контактные данные",
    "public.inquiry.reservation.title": "Заявка на бронь",
    "public.inquiry.reservation.subtitle":
      "Вы отправляете заявку — менеджер подтвердит её и свяжется с вами.",
    "public.inquiry.reservation.notice":
      "Эта заявка не является подтверждённой бронью. Бронь оформляется только после подтверждения менеджером.",

    "public.inquiry.field.name": "Имя и фамилия",
    "public.inquiry.field.nameHint": "Как к вам обращаться.",
    "public.inquiry.field.phone": "Телефон",
    "public.inquiry.field.phoneHint": "Например: +992 44 600 61 61",
    "public.inquiry.field.email": "Email",
    "public.inquiry.field.emailHint": "Чтобы отправить подробную информацию.",
    "public.inquiry.field.language": "Предпочитаемый язык общения",
    "public.inquiry.field.message": "Сообщение",
    "public.inquiry.field.messageHint": "Кратко опишите ваш вопрос.",
    "public.inquiry.field.topic": "Тема",
    "public.inquiry.field.financing": "Способ оплаты",
    "public.inquiry.field.contactTime": "Удобное время звонка",
    "public.inquiry.field.consent": "Согласен на обработку моих персональных данных",
    "public.inquiry.field.consentText":
      "Указанные данные используются только для ответа на это обращение.",
    "public.inquiry.field.marketing": "Хочу получать новости и предложения",
    "public.inquiry.field.optional": "необязательно",
    "public.inquiry.field.required": "обязательно",

    "public.inquiry.topic.general": "Общий вопрос",
    "public.inquiry.topic.apartment": "Квартира",
    "public.inquiry.topic.project": "Проект",
    "public.inquiry.topic.callback": "Обратный звонок",
    "public.inquiry.topic.viewing": "Просмотр объекта",
    "public.inquiry.topic.mortgage": "Ипотека",
    "public.inquiry.financing.cash": "Полная оплата",
    "public.inquiry.financing.installment": "Рассрочка",
    "public.inquiry.financing.mortgage": "Ипотека",
    "public.inquiry.financing.unknown": "Пока не определился",
    "public.inquiry.contactTime.any": "В любое время",
    "public.inquiry.contactTime.morning": "Утром",
    "public.inquiry.contactTime.afternoon": "Днём",
    "public.inquiry.contactTime.evening": "Вечером",
    "public.inquiry.language.tg": "Таджикский",
    "public.inquiry.language.ru": "Русский",
    "public.inquiry.language.en": "Английский",

    "public.inquiry.submit": "Отправить",
    "public.inquiry.submitReservation": "Отправить заявку",
    "public.inquiry.submitting": "Отправляем…",
    "public.inquiry.retry": "Повторить",

    "public.inquiry.error.summary": "Проверьте форму",
    "public.inquiry.error.name.required": "Укажите имя и фамилию.",
    "public.inquiry.error.name.tooShort": "Слишком короткое имя.",
    "public.inquiry.error.phone.required": "Укажите номер телефона.",
    "public.inquiry.error.phone.invalid": "Некорректный номер телефона.",
    "public.inquiry.error.email.invalid": "Некорректный адрес email.",
    "public.inquiry.error.message.tooLong": "Сообщение слишком длинное.",
    "public.inquiry.error.consent.required": "Для отправки необходимо согласие.",
    "public.inquiry.error.apartment.required": "Выберите квартиру.",

    "public.inquiry.error.server.generic": "Заявка не отправлена. Попробуйте ещё раз.",
    "public.inquiry.error.server.network": "Нет соединения. Проверьте интернет.",
    "public.inquiry.error.server.rateLimited":
      "Слишком много запросов. Попробуйте немного позже.",
    "public.inquiry.error.server.notFound": "Эта квартира больше недоступна.",
    "public.inquiry.error.server.disabled": "Форма сейчас недоступна.",

    "public.inquiry.success.title": "Заявка принята",
    "public.inquiry.success.message": "Спасибо! Наш специалист свяжется с вами в ближайшее время.",
    "public.inquiry.success.reference": "Номер обращения",
    "public.inquiry.success.referenceHint": "Сохраните номер — он понадобится при звонке.",
    "public.inquiry.success.stepsTitle": "Что дальше",
    "public.inquiry.success.step.review": "Менеджер изучит вашу заявку.",
    "public.inquiry.success.step.call": "Мы позвоним на указанный вами номер.",
    "public.inquiry.success.step.keepReference":
      "Сохраните номер обращения, чтобы разговор прошёл быстрее.",
    "public.inquiry.success.again": "Новое обращение",

    "public.inquiry.a11y.form": "Форма обращения",
    "public.inquiry.a11y.errorSummary": "Список ошибок формы",
    "public.inquiry.a11y.status": "Статус отправки",
  },

  en: {
    "public.inquiry.title": "Write to us",
    "public.inquiry.subtitle": "Fill in the form and our specialist will contact you.",
    "public.inquiry.legend": "Contact details",
    "public.inquiry.reservation.title": "Reservation request",
    "public.inquiry.reservation.subtitle":
      "You are sending a request — a manager will confirm it and contact you.",
    "public.inquiry.reservation.notice":
      "This request is not a confirmed reservation. A reservation is created only after a manager confirms it.",

    "public.inquiry.field.name": "Full name",
    "public.inquiry.field.nameHint": "How we should address you.",
    "public.inquiry.field.phone": "Phone",
    "public.inquiry.field.phoneHint": "For example: +992 44 600 61 61",
    "public.inquiry.field.email": "Email",
    "public.inquiry.field.emailHint": "So we can send detailed information.",
    "public.inquiry.field.language": "Preferred language",
    "public.inquiry.field.message": "Message",
    "public.inquiry.field.messageHint": "Briefly describe your question.",
    "public.inquiry.field.topic": "Topic",
    "public.inquiry.field.financing": "Payment method",
    "public.inquiry.field.contactTime": "Best time to call",
    "public.inquiry.field.consent": "I agree to the processing of my personal data",
    "public.inquiry.field.consentText":
      "The data you provide is used only to answer this request.",
    "public.inquiry.field.marketing": "I want to receive news and offers",
    "public.inquiry.field.optional": "optional",
    "public.inquiry.field.required": "required",

    "public.inquiry.topic.general": "General question",
    "public.inquiry.topic.apartment": "Apartment",
    "public.inquiry.topic.project": "Project",
    "public.inquiry.topic.callback": "Call back",
    "public.inquiry.topic.viewing": "Viewing",
    "public.inquiry.topic.mortgage": "Mortgage",
    "public.inquiry.financing.cash": "Full payment",
    "public.inquiry.financing.installment": "Instalments",
    "public.inquiry.financing.mortgage": "Mortgage",
    "public.inquiry.financing.unknown": "Not decided yet",
    "public.inquiry.contactTime.any": "Any time",
    "public.inquiry.contactTime.morning": "Morning",
    "public.inquiry.contactTime.afternoon": "Afternoon",
    "public.inquiry.contactTime.evening": "Evening",
    "public.inquiry.language.tg": "Tajik",
    "public.inquiry.language.ru": "Russian",
    "public.inquiry.language.en": "English",

    "public.inquiry.submit": "Send",
    "public.inquiry.submitReservation": "Send request",
    "public.inquiry.submitting": "Sending…",
    "public.inquiry.retry": "Try again",

    "public.inquiry.error.summary": "Please check the form",
    "public.inquiry.error.name.required": "Enter your full name.",
    "public.inquiry.error.name.tooShort": "The name is too short.",
    "public.inquiry.error.phone.required": "Enter your phone number.",
    "public.inquiry.error.phone.invalid": "The phone number is not valid.",
    "public.inquiry.error.email.invalid": "The email address is not valid.",
    "public.inquiry.error.message.tooLong": "The message is too long.",
    "public.inquiry.error.consent.required": "Consent is required to send the form.",
    "public.inquiry.error.apartment.required": "Select an apartment.",

    "public.inquiry.error.server.generic": "The request was not sent. Please try again.",
    "public.inquiry.error.server.network": "No connection. Check your internet.",
    "public.inquiry.error.server.rateLimited": "Too many requests. Please try again a bit later.",
    "public.inquiry.error.server.notFound": "This apartment is no longer available.",
    "public.inquiry.error.server.disabled": "The form is not available right now.",

    "public.inquiry.success.title": "Your request has been received",
    "public.inquiry.success.message": "Thank you! Our specialist will contact you shortly.",
    "public.inquiry.success.reference": "Reference number",
    "public.inquiry.success.referenceHint": "Keep this number — you will need it on the call.",
    "public.inquiry.success.stepsTitle": "What happens next",
    "public.inquiry.success.step.review": "A manager will review your request.",
    "public.inquiry.success.step.call": "We will call the number you provided.",
    "public.inquiry.success.step.keepReference":
      "Keep the reference number so the conversation goes faster.",
    "public.inquiry.success.again": "New request",

    "public.inquiry.a11y.form": "Inquiry form",
    "public.inquiry.a11y.errorSummary": "Form error list",
    "public.inquiry.a11y.status": "Submission status",
  },
};

/** Ҳамаи калидҳое, ки компонентҳо ошкоро истифода мебаранд. */
export function inquiryMessageKeys(): string[] {
  return Object.values(INQ);
}
