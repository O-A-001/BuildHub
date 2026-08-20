// Матни МУШТАРАКи портали муштарӣ (Phase 9): номи портал, навигатсияи
// мобилӣ, тугмаҳо ва ҳолатҳои саҳифа.
//
// *** ЗАБОНИ ПОРТАЛ ≠ ЗАБОНИ DASHBOARD ***
// Хонандаи ин матнҳо КОРМАНД НЕСТ — харидори квартира аст. Бинобар ин
// истилоҳи дохилӣ («объект», «сабт», «версия», «tenant», «expected_version»)
// манъ аст; ҷумлаҳо кӯтоҳ ва рӯзмарра бошанд.
//
// *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
// Ин namespace ДУ префикси калид дорад — `customerPortal.common.` ва
// `customerPortal.nav.`. Соҳибият дар `__tests__/parity.test.ts` ошкоро сабт
// шудааст.
//
// *** ЧАРО `customerPortal.dashboard.` ИН ҶО ДИГАР НЕСТ (тағйири 9.9) ***
// То мавҷи 9.9 саҳифаи «Асосӣ» placeholder буд ва матни он ба «муштарак»
// монанд менамуд. Ҳоло он экрани пурраи домен аст (`GET /portal/dashboard/`,
// ҳафт блоки §74) ва матнаш ба namespace-и ХУДАШ — `./dashboard.ts` — кӯчид.
// Ҳамон қоидаи «як экран — як соҳиб», ки `progress`/`requests` доранд.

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
    // Забон дар ҳисоби СЕРВЕР нигоҳ дошта мешавад, бинобар ин интихоб дархост
    // мефиристад ва метавонад ноком шавад. Ҷумла ба харидор мегӯяд, ки чӣ шуд
    // ва чӣ кор кунад — на танҳо «хато».
    "customerPortal.common.language.saveFailed":
      "Забонро иваз карда нашуд. Пайвастро санҷед ва аз нав кӯшиш кунед.",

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
    "customerPortal.nav.handover": "Қабул",
    "customerPortal.nav.warranty": "Кафолат",
    "customerPortal.nav.profile": "Профил",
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
    "customerPortal.common.language.saveFailed":
      "Не удалось сменить язык. Проверьте соединение и попробуйте снова.",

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
    "customerPortal.nav.handover": "Приёмка",
    "customerPortal.nav.warranty": "Гарантия",
    "customerPortal.nav.profile": "Профиль",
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
    "customerPortal.common.language.saveFailed":
      "Could not change the language. Check your connection and try again.",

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
    "customerPortal.nav.handover": "Handover",
    "customerPortal.nav.warranty": "Warranty",
    "customerPortal.nav.profile": "Profile",
  },
};
