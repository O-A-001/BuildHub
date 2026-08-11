// Матни огоҳиномаҳои in-app (Phase 9.7, §117).
//
// *** ЧАРО САРЛАВҲАИ РӮЙДОД ИН ҶО ТАРҶУМА МЕШАВАД ***
// Backend `Notification.title`-ро ба забони ТОҶИКӢ ва СТАТИКӢ нигоҳ медорад
// (`portal/notifications.py::EVENT_TITLES`) — он матни як забон аст.
// Ин ҷо ҳамон рӯйдодҳо аз рӯи КОДи `type` тарҷума мешаванд, то харидори
// русзабон ҳам ҷумлаи худро бинад. Агар код тарҷума надошта бошад, экран
// худи `title`-и серверро мегузорад — коди хом (`portal.request.replied`)
// ҳеҷ гоҳ намоиш дода намешавад.
//
// *** ЧАРО МАТНИ РӮЙДОД КӮТОҲ АСТ ***
// Огоҳинома ФАКТро эълон мекунад, на тафсилотро: маблағ, ном ва сабаб дар он
// нестанд (қарори `portal/notifications.py`). Тафсилот аз худи бахши
// муҳофизатшуда гирифта мешавад.

import type { CustomerPortalNamespace } from "./types";

export const notifications: CustomerPortalNamespace = {
  tg: {
    "customerPortal.notifications.title": "Огоҳиномаҳо",
    "customerPortal.notifications.subtitle": "Хабарҳои муҳим дар бораи корҳои шумо.",
    "customerPortal.notifications.empty": "Ҳоло огоҳинома надоред.",
    "customerPortal.notifications.error": "Огоҳиномаҳоро гирифта нашуд.",
    "customerPortal.notifications.nav": "Огоҳиномаҳо",
    "customerPortal.notifications.unread": "Нахондашуда",
    "customerPortal.notifications.readAll": "Ҳамаро хондашуда кардан",
    "customerPortal.notifications.readAllDone": "Ҳамаи огоҳиномаҳо хонда шуданд.",
    "customerPortal.notifications.readAllError": "Амалро иҷро карда нашуд.",
    "customerPortal.notifications.markRead": "Хондашуда",
    "customerPortal.notifications.field.createdAt": "Сана",

    // --- матни рӯйдодҳо аз рӯи `Notification.type` ---
    "customerPortal.notifications.event.portal.contract.available":
      "Шартнома дастрас шуд",
    "customerPortal.notifications.event.portal.document.available":
      "Ҳуҷҷати нав дастрас шуд",
    "customerPortal.notifications.event.portal.installment.due_soon":
      "Мӯҳлати қист наздик аст",
    "customerPortal.notifications.event.portal.installment.overdue":
      "Мӯҳлати қист гузашт",
    "customerPortal.notifications.event.portal.payment.confirmed": "Пардохт тасдиқ шуд",
    "customerPortal.notifications.event.portal.payment.rejected": "Пардохт рад шуд",
    "customerPortal.notifications.event.portal.progress.updated":
      "Рафти сохтмон нав шуд",
    "customerPortal.notifications.event.portal.request.replied":
      "Ба дархости шумо ҷавоб омад",
    "customerPortal.notifications.event.portal.request.resolved":
      "Дархости шумо ҳал шуд",
    // --- 9.8: супоридан ва кафолат ---
    "customerPortal.notifications.event.portal.handover.scheduled":
      "Санаи қабули квартира таъин шуд",
    "customerPortal.notifications.event.portal.handover.ready":
      "Квартира барои қабул омода аст",
    "customerPortal.notifications.event.portal.warranty.updated":
      "Даъвои кафолатии шумо нав шуд",
  },

  ru: {
    "customerPortal.notifications.title": "Уведомления",
    "customerPortal.notifications.subtitle": "Важные новости по вашим делам.",
    "customerPortal.notifications.empty": "Уведомлений пока нет.",
    "customerPortal.notifications.error": "Не удалось получить уведомления.",
    "customerPortal.notifications.nav": "Уведомления",
    "customerPortal.notifications.unread": "Непрочитанные",
    "customerPortal.notifications.readAll": "Отметить все прочитанными",
    "customerPortal.notifications.readAllDone": "Все уведомления прочитаны.",
    "customerPortal.notifications.readAllError": "Не удалось выполнить действие.",
    "customerPortal.notifications.markRead": "Прочитано",
    "customerPortal.notifications.field.createdAt": "Дата",

    "customerPortal.notifications.event.portal.contract.available":
      "Договор стал доступен",
    "customerPortal.notifications.event.portal.document.available":
      "Появился новый документ",
    "customerPortal.notifications.event.portal.installment.due_soon":
      "Скоро срок платежа",
    "customerPortal.notifications.event.portal.installment.overdue":
      "Срок платежа прошёл",
    "customerPortal.notifications.event.portal.payment.confirmed": "Платёж подтверждён",
    "customerPortal.notifications.event.portal.payment.rejected": "Платёж отклонён",
    "customerPortal.notifications.event.portal.progress.updated":
      "Обновился ход строительства",
    "customerPortal.notifications.event.portal.request.replied":
      "На ваше обращение ответили",
    "customerPortal.notifications.event.portal.request.resolved":
      "Ваше обращение решено",
    "customerPortal.notifications.event.portal.handover.scheduled":
      "Назначена дата приёмки квартиры",
    "customerPortal.notifications.event.portal.handover.ready":
      "Квартира готова к приёмке",
    "customerPortal.notifications.event.portal.warranty.updated":
      "Ваше гарантийное обращение обновлено",
  },

  en: {
    "customerPortal.notifications.title": "Notifications",
    "customerPortal.notifications.subtitle": "Important news about your case.",
    "customerPortal.notifications.empty": "You have no notifications yet.",
    "customerPortal.notifications.error": "Could not load the notifications.",
    "customerPortal.notifications.nav": "Notifications",
    "customerPortal.notifications.unread": "Unread",
    "customerPortal.notifications.readAll": "Mark all as read",
    "customerPortal.notifications.readAllDone": "All notifications are read.",
    "customerPortal.notifications.readAllError": "Could not complete the action.",
    "customerPortal.notifications.markRead": "Read",
    "customerPortal.notifications.field.createdAt": "Date",

    "customerPortal.notifications.event.portal.contract.available":
      "A contract became available",
    "customerPortal.notifications.event.portal.document.available":
      "A new document is available",
    "customerPortal.notifications.event.portal.installment.due_soon":
      "An instalment is due soon",
    "customerPortal.notifications.event.portal.installment.overdue":
      "An instalment is overdue",
    "customerPortal.notifications.event.portal.payment.confirmed":
      "Your payment was confirmed",
    "customerPortal.notifications.event.portal.payment.rejected":
      "Your payment was rejected",
    "customerPortal.notifications.event.portal.progress.updated":
      "Construction progress was updated",
    "customerPortal.notifications.event.portal.request.replied":
      "Your request got a reply",
    "customerPortal.notifications.event.portal.request.resolved":
      "Your request was resolved",
    "customerPortal.notifications.event.portal.handover.scheduled":
      "The apartment handover date is set",
    "customerPortal.notifications.event.portal.handover.ready":
      "The apartment is ready for handover",
    "customerPortal.notifications.event.portal.warranty.updated":
      "Your warranty claim was updated",
  },
};
