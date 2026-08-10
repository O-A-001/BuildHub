// Саҳифаи «Асосӣ»-и кабинети харидор (Phase 9.9, §74/§93).
//
// *** ЧАРО NAMESPACE-и ҶУДОГОНА (тағйири 9.9) ***
// То ин мавҷ ин матнҳо дар `./common.ts` буданд, зеро саҳифа placeholder буд.
// Ҳоло он экрани пурраи домен аст ва ҳамон қоидаро мегирад, ки `progress` ва
// `requests` доранд: як экран — як соҳиби матн.
//
// *** ҲАМАИ РАҚАМҲО АЗ СЕРВЕР МЕОЯНД (§42) ***
// Ин ҷо ТАНҲО барчаспҳо ҳастанд. Ҳеҷ ҷумла рақамро дар худ надорад — вагарна
// экран ва сервер ду ҳисоби гуногун медоданд.
//
// *** «МАЪЛУМОТ НЕСТ» ≠ «СИФР» ***
// Матни холии корт ошкоро мегӯяд, ки чиз ҳанӯз нест («Дархости кушода
// надоред»), на «0». Рақами тахминӣ харидорро гумроҳ мекард.

import type { CustomerPortalNamespace } from "./types";

export const dashboard: CustomerPortalNamespace = {
  tg: {
    "customerPortal.dashboard.title": "Асосӣ",
    "customerPortal.dashboard.greeting": "Хуш омадед!",
    "customerPortal.dashboard.subtitle": "Ин ҷо ҳолати кӯтоҳи корҳои шумо ҷамъ мешавад.",
    // ЯК дархост — ЯК ҷумлаи хато: агар сарлавҳа наомад, ҳеҷ корт маълумот
    // надорад ва «як хатои умумӣ» маҳз ҳамин ҳолатро дуруст тасвир мекунад.
    "customerPortal.dashboard.error": "Маълумоти саҳифаи асосиро гирифта нашуд.",

    "customerPortal.dashboard.card.units": "Квартираи ман",
    "customerPortal.dashboard.card.progress": "Рафти сохтмон",
    "customerPortal.dashboard.card.documents": "Ҳуҷҷатҳо",
    "customerPortal.dashboard.card.requests": "Дархостҳои кушода",
    "customerPortal.dashboard.card.acceptance": "Ҳолати қабул",

    "customerPortal.dashboard.units.primary": "Квартираи асосӣ",
    "customerPortal.dashboard.units.count": "Ба шумо баста шудааст",
    "customerPortal.dashboard.units.empty": "Ҳоло ягон квартира баста нашудааст.",
    "customerPortal.dashboard.units.link": "Ҳамаи квартираҳо",

    "customerPortal.dashboard.finance.nextDue": "Пардохти навбатӣ",
    "customerPortal.dashboard.finance.nextDueNone": "Пардохти навбатӣ таъин нашудааст.",
    "customerPortal.dashboard.finance.paid": "Пардохт шуд",
    "customerPortal.dashboard.finance.outstanding": "Боқимонда",
    "customerPortal.dashboard.finance.overdue": "Мӯҳлат гузашт",
    "customerPortal.dashboard.finance.link": "Ҷадвали пардохт",

    "customerPortal.dashboard.documents.latest": "Ҳуҷҷати нав",
    "customerPortal.dashboard.documents.empty": "Ҳоло ҳуҷҷат кушода нашудааст.",
    "customerPortal.dashboard.documents.link": "Ҳамаи ҳуҷҷатҳо",
    "customerPortal.dashboard.documents.requiresAction": "Аз шумо имзо ё ҳуҷҷат интизор аст",

    "customerPortal.dashboard.progress.latest": "Навсозии охирин",
    "customerPortal.dashboard.progress.percent": "Иҷрои умумӣ",
    "customerPortal.dashboard.progress.empty": "Ҳоло навсозии сохтмон нашр нашудааст.",
    "customerPortal.dashboard.progress.link": "Ҳамаи навсозиҳо",

    "customerPortal.dashboard.requests.count": "Дархостҳои кушода",
    "customerPortal.dashboard.requests.unread": "Ҷавобҳои нахондашуда",
    "customerPortal.dashboard.requests.empty": "Дархости кушода надоред.",
    "customerPortal.dashboard.requests.link": "Ҳамаи дархостҳо",
    "customerPortal.dashboard.requests.new": "Дархости нав",

    "customerPortal.dashboard.acceptance.empty": "Қабули квартира ҳанӯз оғоз нашудааст.",
    "customerPortal.dashboard.acceptance.status": "Ҳолати ҷорӣ",
    "customerPortal.dashboard.acceptance.ready": "Ҳама чиз барои қабул омода аст.",
    "customerPortal.dashboard.acceptance.notReady": "Ҳанӯз чанд шарт иҷро нашудааст.",
    "customerPortal.dashboard.acceptance.appointment": "Санаи вохӯрӣ",
    "customerPortal.dashboard.acceptance.link": "Ба бахши «Қабул»",
  },

  ru: {
    "customerPortal.dashboard.title": "Главная",
    "customerPortal.dashboard.greeting": "Добро пожаловать!",
    "customerPortal.dashboard.subtitle": "Здесь собирается краткая сводка по вашим делам.",
    "customerPortal.dashboard.error": "Не удалось загрузить данные главной страницы.",

    "customerPortal.dashboard.card.units": "Моя квартира",
    "customerPortal.dashboard.card.progress": "Ход строительства",
    "customerPortal.dashboard.card.documents": "Документы",
    "customerPortal.dashboard.card.requests": "Открытые обращения",
    "customerPortal.dashboard.card.acceptance": "Статус приёмки",

    "customerPortal.dashboard.units.primary": "Основная квартира",
    "customerPortal.dashboard.units.count": "Закреплено за вами",
    "customerPortal.dashboard.units.empty": "Пока ни одна квартира не закреплена.",
    "customerPortal.dashboard.units.link": "Все квартиры",

    "customerPortal.dashboard.finance.nextDue": "Следующий платёж",
    "customerPortal.dashboard.finance.nextDueNone": "Следующий платёж не назначен.",
    "customerPortal.dashboard.finance.paid": "Оплачено",
    "customerPortal.dashboard.finance.outstanding": "Остаток",
    "customerPortal.dashboard.finance.overdue": "Просрочено",
    "customerPortal.dashboard.finance.link": "График платежей",

    "customerPortal.dashboard.documents.latest": "Новый документ",
    "customerPortal.dashboard.documents.empty": "Пока документы не открыты.",
    "customerPortal.dashboard.documents.link": "Все документы",
    "customerPortal.dashboard.documents.requiresAction": "Ждём от вас подпись или документ",

    "customerPortal.dashboard.progress.latest": "Последнее обновление",
    "customerPortal.dashboard.progress.percent": "Общая готовность",
    "customerPortal.dashboard.progress.empty": "Пока обновления стройки не опубликованы.",
    "customerPortal.dashboard.progress.link": "Все обновления",

    "customerPortal.dashboard.requests.count": "Открытые обращения",
    "customerPortal.dashboard.requests.unread": "Непрочитанные ответы",
    "customerPortal.dashboard.requests.empty": "Открытых обращений нет.",
    "customerPortal.dashboard.requests.link": "Все обращения",
    "customerPortal.dashboard.requests.new": "Новое обращение",

    "customerPortal.dashboard.acceptance.empty": "Приёмка квартиры ещё не начата.",
    "customerPortal.dashboard.acceptance.status": "Текущий статус",
    "customerPortal.dashboard.acceptance.ready": "Всё готово к приёмке.",
    "customerPortal.dashboard.acceptance.notReady": "Пока выполнены не все условия.",
    "customerPortal.dashboard.acceptance.appointment": "Дата встречи",
    "customerPortal.dashboard.acceptance.link": "В раздел «Приёмка»",
  },

  en: {
    "customerPortal.dashboard.title": "Home",
    "customerPortal.dashboard.greeting": "Welcome!",
    "customerPortal.dashboard.subtitle": "A short summary of your case appears here.",
    "customerPortal.dashboard.error": "Could not load the home page data.",

    "customerPortal.dashboard.card.units": "My apartment",
    "customerPortal.dashboard.card.progress": "Construction progress",
    "customerPortal.dashboard.card.documents": "Documents",
    "customerPortal.dashboard.card.requests": "Open requests",
    "customerPortal.dashboard.card.acceptance": "Handover status",

    "customerPortal.dashboard.units.primary": "Main apartment",
    "customerPortal.dashboard.units.count": "Assigned to you",
    "customerPortal.dashboard.units.empty": "No apartment is assigned yet.",
    "customerPortal.dashboard.units.link": "All apartments",

    "customerPortal.dashboard.finance.nextDue": "Next payment",
    "customerPortal.dashboard.finance.nextDueNone": "No next payment is scheduled.",
    "customerPortal.dashboard.finance.paid": "Paid",
    "customerPortal.dashboard.finance.outstanding": "Outstanding",
    "customerPortal.dashboard.finance.overdue": "Overdue",
    "customerPortal.dashboard.finance.link": "Payment schedule",

    "customerPortal.dashboard.documents.latest": "New document",
    "customerPortal.dashboard.documents.empty": "No document is available yet.",
    "customerPortal.dashboard.documents.link": "All documents",
    "customerPortal.dashboard.documents.requiresAction": "We are waiting for your signature or document",

    "customerPortal.dashboard.progress.latest": "Latest update",
    "customerPortal.dashboard.progress.percent": "Overall readiness",
    "customerPortal.dashboard.progress.empty": "No construction update is published yet.",
    "customerPortal.dashboard.progress.link": "All updates",

    "customerPortal.dashboard.requests.count": "Open requests",
    "customerPortal.dashboard.requests.unread": "Unread replies",
    "customerPortal.dashboard.requests.empty": "You have no open request.",
    "customerPortal.dashboard.requests.link": "All requests",
    "customerPortal.dashboard.requests.new": "New request",

    "customerPortal.dashboard.acceptance.empty": "The apartment handover has not started yet.",
    "customerPortal.dashboard.acceptance.status": "Current status",
    "customerPortal.dashboard.acceptance.ready": "Everything is ready for the handover.",
    "customerPortal.dashboard.acceptance.notReady": "Some conditions are still open.",
    "customerPortal.dashboard.acceptance.appointment": "Meeting date",
    "customerPortal.dashboard.acceptance.link": "Go to Handover",
  },
};
