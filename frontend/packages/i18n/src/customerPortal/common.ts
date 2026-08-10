// Матни МУШТАРАКи портали муштарӣ (Phase 9): номи портал, навигатсияи
// мобилӣ, тугмаҳо, ҳолатҳои саҳифа ва кортҳои саҳифаи «Асосӣ».
//
// *** ЗАБОНИ ПОРТАЛ ≠ ЗАБОНИ DASHBOARD ***
// Хонандаи ин матнҳо КОРМАНД НЕСТ — харидори квартира аст. Бинобар ин
// истилоҳи дохилӣ («объект», «сабт», «версия», «tenant», «expected_version»)
// манъ аст; ҷумлаҳо кӯтоҳ ва рӯзмарра бошанд.
//
// *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
// Ин namespace се префикси калид дорад — `customerPortal.common.`,
// `customerPortal.nav.` ва `customerPortal.dashboard.`. Соҳибият дар
// `__tests__/parity.test.ts` ошкоро сабт шудааст.

import type { CustomerPortalNamespace } from "./types";

export const common: CustomerPortalNamespace = {
  tg: {
    // --- портал ---
    "customerPortal.common.appName": "Кабинети харидор",
    "customerPortal.common.appSubtitle": "Квартира, шартнома ва пардохтҳои шумо",

    // --- амалҳо ---
    "customerPortal.common.action.retry": "Аз нав кӯшиш кунед",
    "customerPortal.common.action.refresh": "Навсозӣ",
    "customerPortal.common.action.back": "Бозгашт",
    "customerPortal.common.action.close": "Пӯшидан",
    "customerPortal.common.action.logout": "Баромад",
    "customerPortal.common.action.save": "Нигоҳ доштан",
    "customerPortal.common.action.details": "Тафсилот",

    // --- ҳолатҳои саҳифа ---
    "customerPortal.common.state.loading": "Бор шуда истодааст…",
    "customerPortal.common.state.empty": "Ҳоло чизе нест.",
    "customerPortal.common.state.error": "Маълумотро гирифта нашуд.",
    "customerPortal.common.state.comingSoon": "Ин бахш ба зудӣ кушода мешавад.",

    // --- қиматҳо ---
    // «маълумот нест» ≠ «сифр»: майдони холии backend набояд ба `0` ё ба
    // хати холӣ табдил ёбад — харидор бояд фарқи «нест» ва «ҳаст, вале
    // холист»-ро бинад.
    "customerPortal.common.value.none": "маълумот нест",
    "customerPortal.common.value.squareMeters": "м²",

    // --- забон ---
    "customerPortal.common.language.label": "Забон",
    "customerPortal.common.language.tg": "Тоҷикӣ",
    "customerPortal.common.language.ru": "Русӣ",
    "customerPortal.common.language.en": "Англисӣ",

    // --- ёрӣ ---
    "customerPortal.common.help.title": "Ёрӣ лозим аст?",
    "customerPortal.common.help.text":
      "Ба менеҷери худ занг занед ё аз бахши «Дархостҳо» паём фиристед.",

    // --- навигатсия ---
    "customerPortal.nav.label": "Менюи асосӣ",
    "customerPortal.nav.dashboard": "Асосӣ",
    "customerPortal.nav.units": "Квартираҳои ман",
    "customerPortal.nav.contracts": "Шартномаҳо",
    "customerPortal.nav.installments": "Ҷадвали пардохт",
    "customerPortal.nav.payments": "Пардохтҳо",
    "customerPortal.nav.progress": "Рафти сохтмон",
    "customerPortal.nav.documents": "Ҳуҷҷатҳо",
    "customerPortal.nav.requests": "Дархостҳо",
    "customerPortal.nav.acceptance": "Қабул",
    "customerPortal.nav.profile": "Профил",

    // --- саҳифаи «Асосӣ» (ҳоло placeholder) ---
    "customerPortal.dashboard.title": "Асосӣ",
    "customerPortal.dashboard.greeting": "Хуш омадед!",
    "customerPortal.dashboard.subtitle": "Ин ҷо ҳолати кӯтоҳи корҳои шумо ҷамъ мешавад.",
    "customerPortal.dashboard.card.units": "Квартираҳои ман",
    "customerPortal.dashboard.card.contracts": "Шартномаҳо",
    "customerPortal.dashboard.card.payments": "Пардохтҳои наздик",
    "customerPortal.dashboard.card.progress": "Рафти сохтмон",
    "customerPortal.dashboard.card.requests": "Дархостҳои кушода",
    "customerPortal.dashboard.card.acceptance": "Қабули квартира",
    "customerPortal.dashboard.placeholder": "Маълумот ба зудӣ пайдо мешавад.",
    "customerPortal.dashboard.units.count": "Ба шумо баста шудааст",
    "customerPortal.dashboard.units.empty": "Ҳоло ягон квартира баста нашудааст.",
    "customerPortal.dashboard.units.link": "Ҳамаи квартираҳо",

    // --- кортҳои МОЛИЯВӢ (9.4/9.5) ---
    // Ҳамаи рақамҳо аз `GET /portal/balance/` меоянд — саҳифаи «Асосӣ»
    // ҳеҷ ҷамъро худаш намебарорад.
    "customerPortal.dashboard.finance.nextDue": "Пардохти навбатӣ",
    "customerPortal.dashboard.finance.nextDueNone": "Пардохти навбатӣ таъин нашудааст.",
    "customerPortal.dashboard.finance.paid": "Пардохт шуд",
    "customerPortal.dashboard.finance.outstanding": "Боқимонда",
    "customerPortal.dashboard.finance.overdue": "Мӯҳлат гузашт",
    "customerPortal.dashboard.finance.error": "Маълумоти пардохтро гирифта нашуд.",
    "customerPortal.dashboard.finance.link": "Ҷадвали пардохт",
    "customerPortal.dashboard.contracts.count": "Шартномаҳои шумо",
    "customerPortal.dashboard.contracts.empty": "Ҳоло шартнома баста нашудааст.",
    "customerPortal.dashboard.contracts.link": "Ҳамаи шартномаҳо",
    "customerPortal.dashboard.documents.latest": "Ҳуҷҷати нав",
    "customerPortal.dashboard.documents.empty": "Ҳоло ҳуҷҷат кушода нашудааст.",
    "customerPortal.dashboard.documents.link": "Ҳамаи ҳуҷҷатҳо",
    "customerPortal.dashboard.progress.latest": "Навсозии охирин",
    "customerPortal.dashboard.progress.empty": "Ҳоло навсозии сохтмон нашр нашудааст.",
    "customerPortal.dashboard.progress.link": "Ҳамаи навсозиҳо",
    "customerPortal.dashboard.requests.count": "Дархостҳои кушода",
    "customerPortal.dashboard.requests.empty": "Дархости кушода надоред.",
    "customerPortal.dashboard.requests.link": "Ҳамаи дархостҳо",
    "customerPortal.dashboard.requests.new": "Дархости нав",
  },

  ru: {
    "customerPortal.common.appName": "Кабинет покупателя",
    "customerPortal.common.appSubtitle": "Ваша квартира, договоры и платежи",

    "customerPortal.common.action.retry": "Попробовать снова",
    "customerPortal.common.action.refresh": "Обновить",
    "customerPortal.common.action.back": "Назад",
    "customerPortal.common.action.close": "Закрыть",
    "customerPortal.common.action.logout": "Выйти",
    "customerPortal.common.action.save": "Сохранить",
    "customerPortal.common.action.details": "Подробнее",

    "customerPortal.common.state.loading": "Загрузка…",
    "customerPortal.common.state.empty": "Пока ничего нет.",
    "customerPortal.common.state.error": "Не удалось получить данные.",
    "customerPortal.common.state.comingSoon": "Этот раздел скоро откроется.",

    "customerPortal.common.value.none": "нет данных",
    "customerPortal.common.value.squareMeters": "м²",

    "customerPortal.common.language.label": "Язык",
    "customerPortal.common.language.tg": "Таджикский",
    "customerPortal.common.language.ru": "Русский",
    "customerPortal.common.language.en": "Английский",

    "customerPortal.common.help.title": "Нужна помощь?",
    "customerPortal.common.help.text":
      "Позвоните своему менеджеру или напишите в разделе «Обращения».",

    "customerPortal.nav.label": "Главное меню",
    "customerPortal.nav.dashboard": "Главная",
    "customerPortal.nav.units": "Мои квартиры",
    "customerPortal.nav.contracts": "Договоры",
    "customerPortal.nav.installments": "График платежей",
    "customerPortal.nav.payments": "Платежи",
    "customerPortal.nav.progress": "Ход строительства",
    "customerPortal.nav.documents": "Документы",
    "customerPortal.nav.requests": "Обращения",
    "customerPortal.nav.acceptance": "Приёмка",
    "customerPortal.nav.profile": "Профиль",

    "customerPortal.dashboard.title": "Главная",
    "customerPortal.dashboard.greeting": "Добро пожаловать!",
    "customerPortal.dashboard.subtitle": "Здесь собирается краткая сводка по вашим делам.",
    "customerPortal.dashboard.card.units": "Мои квартиры",
    "customerPortal.dashboard.card.contracts": "Договоры",
    "customerPortal.dashboard.card.payments": "Ближайшие платежи",
    "customerPortal.dashboard.card.progress": "Ход строительства",
    "customerPortal.dashboard.card.requests": "Открытые обращения",
    "customerPortal.dashboard.card.acceptance": "Приёмка квартиры",
    "customerPortal.dashboard.placeholder": "Данные появятся совсем скоро.",
    "customerPortal.dashboard.units.count": "Закреплено за вами",
    "customerPortal.dashboard.units.empty": "Пока ни одна квартира не закреплена.",
    "customerPortal.dashboard.units.link": "Все квартиры",

    "customerPortal.dashboard.finance.nextDue": "Следующий платёж",
    "customerPortal.dashboard.finance.nextDueNone": "Следующий платёж не назначен.",
    "customerPortal.dashboard.finance.paid": "Оплачено",
    "customerPortal.dashboard.finance.outstanding": "Остаток",
    "customerPortal.dashboard.finance.overdue": "Просрочено",
    "customerPortal.dashboard.finance.error": "Не удалось получить данные по платежам.",
    "customerPortal.dashboard.finance.link": "График платежей",
    "customerPortal.dashboard.contracts.count": "Ваши договоры",
    "customerPortal.dashboard.contracts.empty": "Пока договор не заключён.",
    "customerPortal.dashboard.contracts.link": "Все договоры",
    "customerPortal.dashboard.documents.latest": "Новый документ",
    "customerPortal.dashboard.documents.empty": "Пока документы не открыты.",
    "customerPortal.dashboard.documents.link": "Все документы",
    "customerPortal.dashboard.progress.latest": "Последнее обновление",
    "customerPortal.dashboard.progress.empty": "Пока обновления стройки не опубликованы.",
    "customerPortal.dashboard.progress.link": "Все обновления",
    "customerPortal.dashboard.requests.count": "Открытые обращения",
    "customerPortal.dashboard.requests.empty": "Открытых обращений нет.",
    "customerPortal.dashboard.requests.link": "Все обращения",
    "customerPortal.dashboard.requests.new": "Новое обращение",
  },

  en: {
    "customerPortal.common.appName": "Customer portal",
    "customerPortal.common.appSubtitle": "Your apartment, contracts and payments",

    "customerPortal.common.action.retry": "Try again",
    "customerPortal.common.action.refresh": "Refresh",
    "customerPortal.common.action.back": "Back",
    "customerPortal.common.action.close": "Close",
    "customerPortal.common.action.logout": "Sign out",
    "customerPortal.common.action.save": "Save",
    "customerPortal.common.action.details": "Details",

    "customerPortal.common.state.loading": "Loading…",
    "customerPortal.common.state.empty": "Nothing here yet.",
    "customerPortal.common.state.error": "Could not load the data.",
    "customerPortal.common.state.comingSoon": "This section opens soon.",

    "customerPortal.common.value.none": "no data",
    "customerPortal.common.value.squareMeters": "m²",

    "customerPortal.common.language.label": "Language",
    "customerPortal.common.language.tg": "Tajik",
    "customerPortal.common.language.ru": "Russian",
    "customerPortal.common.language.en": "English",

    "customerPortal.common.help.title": "Need help?",
    "customerPortal.common.help.text":
      "Call your manager or send a message from the Requests section.",

    "customerPortal.nav.label": "Main menu",
    "customerPortal.nav.dashboard": "Home",
    "customerPortal.nav.units": "My apartments",
    "customerPortal.nav.contracts": "Contracts",
    "customerPortal.nav.installments": "Payment schedule",
    "customerPortal.nav.payments": "Payments",
    "customerPortal.nav.progress": "Construction progress",
    "customerPortal.nav.documents": "Documents",
    "customerPortal.nav.requests": "Requests",
    "customerPortal.nav.acceptance": "Handover",
    "customerPortal.nav.profile": "Profile",

    "customerPortal.dashboard.title": "Home",
    "customerPortal.dashboard.greeting": "Welcome!",
    "customerPortal.dashboard.subtitle": "A short summary of your case will appear here.",
    "customerPortal.dashboard.card.units": "My apartments",
    "customerPortal.dashboard.card.contracts": "Contracts",
    "customerPortal.dashboard.card.payments": "Upcoming payments",
    "customerPortal.dashboard.card.progress": "Construction progress",
    "customerPortal.dashboard.card.requests": "Open requests",
    "customerPortal.dashboard.card.acceptance": "Apartment handover",
    "customerPortal.dashboard.placeholder": "The data arrives soon.",
    "customerPortal.dashboard.units.count": "Assigned to you",
    "customerPortal.dashboard.units.empty": "No apartment is assigned yet.",
    "customerPortal.dashboard.units.link": "All apartments",

    "customerPortal.dashboard.finance.nextDue": "Next payment",
    "customerPortal.dashboard.finance.nextDueNone": "No next payment is scheduled.",
    "customerPortal.dashboard.finance.paid": "Paid",
    "customerPortal.dashboard.finance.outstanding": "Outstanding",
    "customerPortal.dashboard.finance.overdue": "Overdue",
    "customerPortal.dashboard.finance.error": "Could not load the payment data.",
    "customerPortal.dashboard.finance.link": "Payment schedule",
    "customerPortal.dashboard.contracts.count": "Your contracts",
    "customerPortal.dashboard.contracts.empty": "No contract has been signed yet.",
    "customerPortal.dashboard.contracts.link": "All contracts",
    "customerPortal.dashboard.documents.latest": "New document",
    "customerPortal.dashboard.documents.empty": "No document is available yet.",
    "customerPortal.dashboard.documents.link": "All documents",
    "customerPortal.dashboard.progress.latest": "Latest update",
    "customerPortal.dashboard.progress.empty": "No construction update is published yet.",
    "customerPortal.dashboard.progress.link": "All updates",
    "customerPortal.dashboard.requests.count": "Open requests",
    "customerPortal.dashboard.requests.empty": "You have no open request.",
    "customerPortal.dashboard.requests.link": "All requests",
    "customerPortal.dashboard.requests.new": "New request",
  },
};
