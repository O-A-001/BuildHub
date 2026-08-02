// Матнҳои саҳифаҳои «Тамос», «Офисҳо» ва «Дар бораи мо» (Phase 4.13).
//
// Ду namespace дар ЯК файл:
//   * `contact` (`public.contact.*`) — саҳифаи тамос, рӯйхати офисҳо, форма;
//   * `about`   (`public.about.*`)   — саҳифаи «Дар бораи ширкат».
//
// Онҳо ҷудо нигоҳ дошта мешаванд, зеро тести parity талаб мекунад, ки ҳар
// калид бо префикси namespace-и худ сар шавад — «дар бораи мо» зери
// `public.contact.` маънои нодуруст медод.
//
// ҚОИДАҲО (ҳамон қоидаҳои `./apartments.ts` ва `./map.ts`):
//   1. ҲЕҶ placeholder-и интерполятсия (`{count}` ва монанди он) — тести
//      parity онҳоро рад мекунад. Ададҳо дар компонент ҷудо render мешаванд.
//   2. Мазмуни tenant (ном, суроға, телефон, соатҳо) аз API меояд ва ҳеҷ гоҳ
//      дар ин луғат сахткод намешавад.
//   3. Ҳар матни a11y (`aria-label`) калиди худро дорад.
//   4. Матни ризоият ҲАТМИСТ ва бояд ошкоро бошад: он асоси ҳуқуқии сабти
//      маълумоти шахсист, на ороиши форма.
//   5. Хатогиҳои форма ҳеҷ гоҳ «чизе хато шуд» намегӯянд: корбар бояд фаҳмад,
//      ки такрор кунад, интизор шавад ё майдонро ислоҳ кунад.

import type { PublicNamespace } from "./types";

export const contact: PublicNamespace = {
  tg: {
    // --- саҳифаи тамос ---
    "public.contact.page.title": "Тамос бо мо",
    "public.contact.page.subtitle":
      "Саволатонро диҳед — мутахассиси мо дар вақти корӣ бо шумо дар тамос мешавад.",
    "public.contact.page.metaDescription":
      "Суроға, телефон, почта ва соатҳои кории офисҳои ширкат; формаи муроҷиат.",
    "public.contact.page.channelsTitle": "Роҳҳои тамос",
    "public.contact.page.socialTitle": "Шабакаҳои иҷтимоӣ",
    "public.contact.page.officesTitle": "Офисҳои мо",
    "public.contact.page.officesLink": "Ҳамаи офисҳо",
    "public.contact.page.formTitle": "Ба мо нависед",
    "public.contact.page.formSubtitle":
      "Майдонҳои ситорадор ҳатмианд. Мо танҳо барои ҳамин муроҷиат тамос мегирем.",
    "public.contact.page.empty":
      "Маълумоти тамос ҳанӯз нашр нашудааст. Лутфан баъдтар боз назар кунед.",

    // --- рӯйхати офисҳо ---
    "public.contact.offices.title": "Офисҳо",
    "public.contact.offices.subtitle": "Суроға, соатҳои корӣ ва тамоси ҳар як офиси мо.",
    "public.contact.offices.metaDescription":
      "Рӯйхати офисҳои ширкат бо суроға, соатҳои корӣ, телефон ва роҳи расидан.",
    "public.contact.offices.breadcrumb": "Офисҳо",
    "public.contact.offices.loading": "Офисҳо бор мешаванд…",
    "public.contact.offices.count": "Шумораи офисҳо",
    "public.contact.offices.primaryBadge": "Офиси асосӣ",
    "public.contact.offices.empty.title": "Ҳанӯз ягон офис нашр нашудааст",
    "public.contact.offices.empty.text":
      "Пас аз нашри маълумоти офисҳо онҳо маҳз дар ҳамин ҷо пайдо мешаванд.",
    "public.contact.offices.error.title": "Рӯйхати офисҳо бор нашуд",
    "public.contact.offices.error.text": "Пайвастшавӣ барқарор нашуд. Лутфан такрор кунед.",
    "public.contact.offices.error.retry": "Такрор кардан",

    // --- блокҳои корти офис ---
    "public.contact.office.address": "Суроға",
    "public.contact.office.phones": "Телефон",
    "public.contact.office.emails": "Почтаи электронӣ",
    "public.contact.office.hours": "Соатҳои корӣ",
    "public.contact.office.directions": "Роҳи расидан",
    "public.contact.office.showOnMap": "Дар харита нишон додан",
    "public.contact.office.navigate": "Роҳро сохтан",
    "public.contact.office.externalHint": "Истинод дар хидмати беруна кушода мешавад.",
    "public.contact.office.a11yCard": "Маълумоти офис",

    // --- навъи офис ---
    "public.contact.officeType.head": "Дафтари марказӣ",
    "public.contact.officeType.sales": "Офиси фурӯш",
    "public.contact.officeType.showroom": "Толори намоиш",
    "public.contact.officeType.service": "Нуқтаи хизматрасонӣ",
    "public.contact.officeType.other": "Офис",

    // --- ҷадвали корӣ ---
    "public.contact.hours.closed": "Истироҳат",
    "public.contact.hours.unknown": "Ҷадвал нашр нашудааст",
    "public.contact.weekday.0": "Душанбе",
    "public.contact.weekday.1": "Сешанбе",
    "public.contact.weekday.2": "Чоршанбе",
    "public.contact.weekday.3": "Панҷшанбе",
    "public.contact.weekday.4": "Ҷумъа",
    "public.contact.weekday.5": "Шанбе",
    "public.contact.weekday.6": "Якшанбе",

    // --- майдонҳои форма ---
    "public.contact.field.name": "Ном ва насаб",
    "public.contact.field.namePlaceholder": "Масалан: Аҳмад Раҳимов",
    "public.contact.field.phone": "Телефон",
    "public.contact.field.phonePlaceholder": "+992 ХХ ХХХ ХХ ХХ",
    "public.contact.field.email": "Почтаи электронӣ",
    "public.contact.field.emailPlaceholder": "name@example.tj",
    "public.contact.field.emailHint": "Ихтиёрӣ — барои ҷавоби хаттӣ.",
    "public.contact.field.topic": "Мавзӯи муроҷиат",
    "public.contact.field.message": "Паём",
    "public.contact.field.messagePlaceholder": "Саволи худро муфассал нависед…",
    "public.contact.field.required": "Майдони ҳатмӣ",
    "public.contact.field.optional": "Ихтиёрӣ",

    // --- мавзӯъҳо (ҳамон рӯйхати backend) ---
    "public.contact.topic.general": "Саволи умумӣ",
    "public.contact.topic.apartment": "Квартира",
    "public.contact.topic.project": "Лоиҳа",
    "public.contact.topic.callback": "Занги баргардонӣ",
    "public.contact.topic.viewing": "Тамошои объект",
    "public.contact.topic.mortgage": "Ипотека",

    // --- ризоият ---
    "public.contact.consent.label":
      "Ман ба коркарди маълумоти шахсии худ барои ҷавоб додан ба ин муроҷиат розӣ ҳастам.",
    "public.contact.consent.marketing":
      "Мехоҳам хабарҳо ва пешниҳодҳои ширкатро гирам (ихтиёрӣ).",
    "public.contact.consent.required": "Бе ризоият муроҷиат фиристода намешавад.",

    // --- амалҳо ва ҳолатҳо ---
    "public.contact.form.submit": "Фиристодан",
    "public.contact.form.submitting": "Фиристода истодааст…",
    "public.contact.form.a11yForm": "Формаи муроҷиат",
    "public.contact.form.honeypotLabel": "Ин майдонро холӣ гузоред",
    "public.contact.success.title": "Муроҷиати шумо қабул шуд",
    "public.contact.success.text": "Мутахассиси мо дар вақти корӣ бо шумо дар тамос мешавад.",
    "public.contact.success.reference": "Рақами муроҷиат",
    "public.contact.success.again": "Муроҷиати нав",
    "public.contact.error.title": "Муроҷиат фиристода нашуд",
    "public.contact.error.validation": "Лутфан майдонҳои қайдшударо санҷед.",
    "public.contact.error.rateLimited":
      "Аз ҳад зиёд дархост. Лутфан якчанд дақиқа сабр кунед ва такрор кунед.",
    "public.contact.error.unavailable": "Формаи муроҷиат дар ин сайт фаъол нест.",
    "public.contact.error.network": "Пайвастшавӣ барқарор нашуд. Лутфан такрор кунед.",
    "public.contact.error.retry": "Такрор кардан",
  },

  ru: {
    "public.contact.page.title": "Свяжитесь с нами",
    "public.contact.page.subtitle":
      "Задайте вопрос — наш специалист свяжется с вами в рабочее время.",
    "public.contact.page.metaDescription":
      "Адрес, телефон, почта и часы работы офисов компании; форма обращения.",
    "public.contact.page.channelsTitle": "Способы связи",
    "public.contact.page.socialTitle": "Социальные сети",
    "public.contact.page.officesTitle": "Наши офисы",
    "public.contact.page.officesLink": "Все офисы",
    "public.contact.page.formTitle": "Напишите нам",
    "public.contact.page.formSubtitle":
      "Поля со звёздочкой обязательны. Мы свяжемся только по этому обращению.",
    "public.contact.page.empty":
      "Контактная информация ещё не опубликована. Пожалуйста, загляните позже.",

    "public.contact.offices.title": "Офисы",
    "public.contact.offices.subtitle": "Адрес, часы работы и контакты каждого офиса.",
    "public.contact.offices.metaDescription":
      "Список офисов компании с адресом, часами работы, телефоном и схемой проезда.",
    "public.contact.offices.breadcrumb": "Офисы",
    "public.contact.offices.loading": "Офисы загружаются…",
    "public.contact.offices.count": "Количество офисов",
    "public.contact.offices.primaryBadge": "Главный офис",
    "public.contact.offices.empty.title": "Офисы пока не опубликованы",
    "public.contact.offices.empty.text":
      "После публикации данных об офисах они появятся именно здесь.",
    "public.contact.offices.error.title": "Не удалось загрузить офисы",
    "public.contact.offices.error.text": "Соединение не установлено. Пожалуйста, повторите.",
    "public.contact.offices.error.retry": "Повторить",

    "public.contact.office.address": "Адрес",
    "public.contact.office.phones": "Телефон",
    "public.contact.office.emails": "Электронная почта",
    "public.contact.office.hours": "Часы работы",
    "public.contact.office.directions": "Как добраться",
    "public.contact.office.showOnMap": "Показать на карте",
    "public.contact.office.navigate": "Построить маршрут",
    "public.contact.office.externalHint": "Ссылка открывается во внешнем сервисе.",
    "public.contact.office.a11yCard": "Информация об офисе",

    "public.contact.officeType.head": "Головной офис",
    "public.contact.officeType.sales": "Отдел продаж",
    "public.contact.officeType.showroom": "Шоурум",
    "public.contact.officeType.service": "Пункт обслуживания",
    "public.contact.officeType.other": "Офис",

    "public.contact.hours.closed": "Выходной",
    "public.contact.hours.unknown": "График не опубликован",
    "public.contact.weekday.0": "Понедельник",
    "public.contact.weekday.1": "Вторник",
    "public.contact.weekday.2": "Среда",
    "public.contact.weekday.3": "Четверг",
    "public.contact.weekday.4": "Пятница",
    "public.contact.weekday.5": "Суббота",
    "public.contact.weekday.6": "Воскресенье",

    "public.contact.field.name": "Имя и фамилия",
    "public.contact.field.namePlaceholder": "Например: Ахмад Рахимов",
    "public.contact.field.phone": "Телефон",
    "public.contact.field.phonePlaceholder": "+992 ХХ ХХХ ХХ ХХ",
    "public.contact.field.email": "Электронная почта",
    "public.contact.field.emailPlaceholder": "name@example.tj",
    "public.contact.field.emailHint": "Необязательно — для письменного ответа.",
    "public.contact.field.topic": "Тема обращения",
    "public.contact.field.message": "Сообщение",
    "public.contact.field.messagePlaceholder": "Опишите ваш вопрос подробнее…",
    "public.contact.field.required": "Обязательное поле",
    "public.contact.field.optional": "Необязательно",

    "public.contact.topic.general": "Общий вопрос",
    "public.contact.topic.apartment": "Квартира",
    "public.contact.topic.project": "Проект",
    "public.contact.topic.callback": "Обратный звонок",
    "public.contact.topic.viewing": "Просмотр объекта",
    "public.contact.topic.mortgage": "Ипотека",

    "public.contact.consent.label":
      "Я согласен на обработку моих персональных данных для ответа на это обращение.",
    "public.contact.consent.marketing":
      "Хочу получать новости и предложения компании (необязательно).",
    "public.contact.consent.required": "Без согласия обращение не отправляется.",

    "public.contact.form.submit": "Отправить",
    "public.contact.form.submitting": "Отправляется…",
    "public.contact.form.a11yForm": "Форма обращения",
    "public.contact.form.honeypotLabel": "Оставьте это поле пустым",
    "public.contact.success.title": "Ваше обращение принято",
    "public.contact.success.text": "Наш специалист свяжется с вами в рабочее время.",
    "public.contact.success.reference": "Номер обращения",
    "public.contact.success.again": "Новое обращение",
    "public.contact.error.title": "Обращение не отправлено",
    "public.contact.error.validation": "Пожалуйста, проверьте отмеченные поля.",
    "public.contact.error.rateLimited":
      "Слишком много запросов. Подождите несколько минут и повторите.",
    "public.contact.error.unavailable": "Форма обращения на этом сайте отключена.",
    "public.contact.error.network": "Соединение не установлено. Пожалуйста, повторите.",
    "public.contact.error.retry": "Повторить",
  },

  en: {
    "public.contact.page.title": "Contact us",
    "public.contact.page.subtitle":
      "Ask your question — our specialist will get back to you during working hours.",
    "public.contact.page.metaDescription":
      "Address, phone, email and opening hours of the company offices; enquiry form.",
    "public.contact.page.channelsTitle": "Ways to reach us",
    "public.contact.page.socialTitle": "Social networks",
    "public.contact.page.officesTitle": "Our offices",
    "public.contact.page.officesLink": "All offices",
    "public.contact.page.formTitle": "Write to us",
    "public.contact.page.formSubtitle":
      "Fields marked with a star are required. We contact you about this enquiry only.",
    "public.contact.page.empty":
      "Contact details have not been published yet. Please check back later.",

    "public.contact.offices.title": "Offices",
    "public.contact.offices.subtitle": "Address, opening hours and contacts of every office.",
    "public.contact.offices.metaDescription":
      "List of company offices with address, opening hours, phone and directions.",
    "public.contact.offices.breadcrumb": "Offices",
    "public.contact.offices.loading": "Loading offices…",
    "public.contact.offices.count": "Number of offices",
    "public.contact.offices.primaryBadge": "Head office",
    "public.contact.offices.empty.title": "No office has been published yet",
    "public.contact.offices.empty.text":
      "Once office details are published they will appear right here.",
    "public.contact.offices.error.title": "Offices could not be loaded",
    "public.contact.offices.error.text": "The connection failed. Please try again.",
    "public.contact.offices.error.retry": "Try again",

    "public.contact.office.address": "Address",
    "public.contact.office.phones": "Phone",
    "public.contact.office.emails": "Email",
    "public.contact.office.hours": "Opening hours",
    "public.contact.office.directions": "How to get there",
    "public.contact.office.showOnMap": "Show on the map",
    "public.contact.office.navigate": "Get directions",
    "public.contact.office.externalHint": "The link opens in an external service.",
    "public.contact.office.a11yCard": "Office information",

    "public.contact.officeType.head": "Head office",
    "public.contact.officeType.sales": "Sales office",
    "public.contact.officeType.showroom": "Showroom",
    "public.contact.officeType.service": "Service point",
    "public.contact.officeType.other": "Office",

    "public.contact.hours.closed": "Closed",
    "public.contact.hours.unknown": "Opening hours are not published",
    "public.contact.weekday.0": "Monday",
    "public.contact.weekday.1": "Tuesday",
    "public.contact.weekday.2": "Wednesday",
    "public.contact.weekday.3": "Thursday",
    "public.contact.weekday.4": "Friday",
    "public.contact.weekday.5": "Saturday",
    "public.contact.weekday.6": "Sunday",

    "public.contact.field.name": "Full name",
    "public.contact.field.namePlaceholder": "For example: Ahmad Rahimov",
    "public.contact.field.phone": "Phone",
    "public.contact.field.phonePlaceholder": "+992 XX XXX XX XX",
    "public.contact.field.email": "Email",
    "public.contact.field.emailPlaceholder": "name@example.tj",
    "public.contact.field.emailHint": "Optional — for a written reply.",
    "public.contact.field.topic": "Enquiry topic",
    "public.contact.field.message": "Message",
    "public.contact.field.messagePlaceholder": "Describe your question in more detail…",
    "public.contact.field.required": "Required field",
    "public.contact.field.optional": "Optional",

    "public.contact.topic.general": "General question",
    "public.contact.topic.apartment": "Apartment",
    "public.contact.topic.project": "Project",
    "public.contact.topic.callback": "Call back",
    "public.contact.topic.viewing": "Viewing",
    "public.contact.topic.mortgage": "Mortgage",

    "public.contact.consent.label":
      "I agree to the processing of my personal data in order to answer this enquiry.",
    "public.contact.consent.marketing":
      "I would like to receive company news and offers (optional).",
    "public.contact.consent.required": "The enquiry cannot be sent without your consent.",

    "public.contact.form.submit": "Send",
    "public.contact.form.submitting": "Sending…",
    "public.contact.form.a11yForm": "Enquiry form",
    "public.contact.form.honeypotLabel": "Leave this field empty",
    "public.contact.success.title": "Your enquiry has been received",
    "public.contact.success.text": "Our specialist will contact you during working hours.",
    "public.contact.success.reference": "Enquiry number",
    "public.contact.success.again": "New enquiry",
    "public.contact.error.title": "The enquiry was not sent",
    "public.contact.error.validation": "Please check the highlighted fields.",
    "public.contact.error.rateLimited":
      "Too many requests. Please wait a few minutes and try again.",
    "public.contact.error.unavailable": "The enquiry form is disabled on this site.",
    "public.contact.error.network": "The connection failed. Please try again.",
    "public.contact.error.retry": "Try again",
  },
};

export const about: PublicNamespace = {
  tg: {
    "public.about.title": "Дар бораи ширкат",
    "public.about.subtitle": "Кӣ ҳастем, чӣ месозем ва чӣ гуна кор мекунем.",
    "public.about.metaDescription":
      "Ҳикояи ширкат, арзишҳо, омори лоиҳаҳо ва иҷозатномаҳои оммавӣ.",
    "public.about.storyTitle": "Ҳикояи мо",
    "public.about.statsTitle": "Мо дар рақамҳо",
    "public.about.valuesTitle": "Арзишҳои мо",
    "public.about.value.quality.title": "Сифати сохтмон",
    "public.about.value.quality.text":
      "Ҳар марҳилаи сохтмон назорати техникӣ мегузарад ва ҳуҷҷати худро дорад.",
    "public.about.value.transparency.title": "Шаффофият",
    "public.about.value.transparency.text":
      "Нарх, ҳолати объект ва мӯҳлати супоридан дар сайт ошкоро нашр мешаванд.",
    "public.about.value.deadline.title": "Иҷрои мӯҳлат",
    "public.about.value.deadline.text":
      "Мӯҳлати супоридан ваъдаи шартномавист, на нақшаи тахминӣ.",
    "public.about.licensesTitle": "Иҷозатномаҳо ва санадҳо",
    "public.about.licensesEmpty": "Санадҳои оммавӣ ҳанӯз нашр нашудаанд.",
    "public.about.licenseOpen": "Кушодани санад",
    "public.about.officesTitle": "Офисҳои мо",
    "public.about.contactTitle": "Робита бо мо",
    "public.about.contactCta": "Ба мо нависед",
    "public.about.empty":
      "Маълумот дар бораи ширкат ҳанӯз нашр нашудааст. Лутфан баъдтар боз назар кунед.",
  },

  ru: {
    "public.about.title": "О компании",
    "public.about.subtitle": "Кто мы, что строим и как работаем.",
    "public.about.metaDescription":
      "История компании, ценности, статистика проектов и публичные документы.",
    "public.about.storyTitle": "Наша история",
    "public.about.statsTitle": "Мы в цифрах",
    "public.about.valuesTitle": "Наши ценности",
    "public.about.value.quality.title": "Качество строительства",
    "public.about.value.quality.text":
      "Каждый этап строительства проходит технический контроль и документируется.",
    "public.about.value.transparency.title": "Прозрачность",
    "public.about.value.transparency.text":
      "Цена, статус объекта и сроки сдачи публикуются на сайте открыто.",
    "public.about.value.deadline.title": "Соблюдение сроков",
    "public.about.value.deadline.text":
      "Срок сдачи — это договорное обязательство, а не примерный план.",
    "public.about.licensesTitle": "Лицензии и документы",
    "public.about.licensesEmpty": "Публичные документы ещё не опубликованы.",
    "public.about.licenseOpen": "Открыть документ",
    "public.about.officesTitle": "Наши офисы",
    "public.about.contactTitle": "Связаться с нами",
    "public.about.contactCta": "Напишите нам",
    "public.about.empty":
      "Информация о компании ещё не опубликована. Пожалуйста, загляните позже.",
  },

  en: {
    "public.about.title": "About the company",
    "public.about.subtitle": "Who we are, what we build and how we work.",
    "public.about.metaDescription":
      "Company story, values, project statistics and public documents.",
    "public.about.storyTitle": "Our story",
    "public.about.statsTitle": "Our numbers",
    "public.about.valuesTitle": "Our values",
    "public.about.value.quality.title": "Construction quality",
    "public.about.value.quality.text":
      "Every construction stage passes technical control and is documented.",
    "public.about.value.transparency.title": "Transparency",
    "public.about.value.transparency.text":
      "Price, unit status and handover dates are published openly on the site.",
    "public.about.value.deadline.title": "Meeting deadlines",
    "public.about.value.deadline.text":
      "A handover date is a contractual obligation, not an approximate plan.",
    "public.about.licensesTitle": "Licences and documents",
    "public.about.licensesEmpty": "Public documents have not been published yet.",
    "public.about.licenseOpen": "Open the document",
    "public.about.officesTitle": "Our offices",
    "public.about.contactTitle": "Get in touch",
    "public.about.contactCta": "Write to us",
    "public.about.empty":
      "Information about the company has not been published yet. Please check back later.",
  },
};
