// Матни саҳифаи РӮЙХАТ — `notifications.list.*`.
//
// *** ЧАРО «ФИЛТР ДАР СЕРВЕР НЕСТ» МАТНИ ОШКОР ДОРАД ***
// `NotificationViewSet` ҳанӯз `filterset_fields` надорад ва DRF параметри
// ношиноси query-ро ХОМӮШОНА мепартояд. Ду роҳи нодуруст вуҷуд дошт: (а) филтр
// нишон дода шавад ва ҳеҷ кор накунад — корбар фикр мекунад, ки рӯйхат нодуруст
// аст; (б) филтр умуман набошад — саҳифа бе он бекора мешавад. Роҳи сеюм
// интихоб шуд: филтр КОР МЕКУНАД, вале дар саҳифаи ҶОРӢ, ва баннер ошкоро
// мегӯяд, ки рақами умумӣ ба филтр тааллуқ надорад.
//
// *** «ҲАМАРО ХОНДАН» АКНУН ЯК ДАРХОСТ АСТ (Phase 19) ***
// Нусхаи пешинаи ҳамин эзоҳ мегуфт: «сарҳади `read-all/` вуҷуд надорад ва
// мизоҷ ҳар сатрро ҷудогона мехонад». Ин НОДУРУСТ буд —
// `NotificationViewSet.read_all` аз рӯзи аввал вуҷуд дошт (`GET` ба он `405`
// медиҳад, яъне роҳ ҳаст ва танҳо методи дигар мехоҳад). Матни кӯҳна ба
// корбар маҳдудияти ихтироъшударо мегуфт ва мизоҷ як клики ӯро ба даҳҳо
// дархост табдил медод.
//
// *** ЧАРО ID-и ХОМ ДИГАР НАМОЁН НЕСТ ***
// `data.document_id` ҳамчун `document_id: 5838e8fe-…` render мешуд — сатри
// мошинӣ, ки барои корбар маънои нол дорад. Акнун калид ТАРҶУМА мешавад ва
// худи UUID ба шакли кӯтоҳ меафтад; нусхаи пурра дар `title` мемонад, зеро
// дастгирӣ маҳз онро мепурсад.

import type { NotificationsNamespace } from "./types";

export const list: NotificationsNamespace = {
  tg: {
    "notifications.list.title": "Огоҳиномаҳо",
    "notifications.list.subtitle": "Ҳамаи огоҳиномаҳои шумо дар ин ширкат.",
    "notifications.list.caption": "Ҷадвали огоҳиномаҳо",
    "notifications.list.column.title": "Огоҳинома",
    "notifications.list.column.type": "Навъи рӯйдод",
    "notifications.list.column.status": "Ҳолат",
    "notifications.list.column.created": "Вақт",
    "notifications.list.column.actions": "Амалҳо",
    "notifications.list.status.unread": "Хонданашуда",
    "notifications.list.status.read": "Хондашуда",
    "notifications.list.action.read": "Хондашуда кардан",
    "notifications.list.action.readAll": "Ҳамаро хондашуда кардан",
    "notifications.list.action.open": "Ба объект гузаштан",
    "notifications.list.readAllHint":
      "Ҳамаи огоҳиномаҳои хонданашудаи шумо бо ЯК дархост хондашуда карда мешаванд — на танҳо саҳифаи ҷорӣ.",
    "notifications.list.readAllDone": "Ҳамаи огоҳиномаҳои хонданашуда хондашуда шуданд.",
    "notifications.list.readAllEmpty": "Огоҳиномаи хонданашуда нест.",
    "notifications.list.target.document_id": "Ҳуҷҷат",
    "notifications.list.target.project_id": "Лоиҳа",
    "notifications.list.target.unit_id": "Воҳид",
    "notifications.list.target.lead_id": "Лид",
    "notifications.list.target.contact_id": "Контакт",
    "notifications.list.target.invoice_id": "Ҳисобнома",
    "notifications.list.target.task_id": "Вазифа",
    "notifications.list.filter.status": "Ҳолат",
    "notifications.list.filter.type": "Навъи рӯйдод",
    "notifications.list.filter.all": "Ҳама",
    "notifications.list.filter.typePlaceholder": "Масалан: membership.invited",
    "notifications.list.serverFilterMissing": "Филтр дар сервер ҳанӯз кор намекунад",
    "notifications.list.serverFilterMissingHint":
      "Сарҳади рӯйхат филтрҳоро надида мегирад, бинобар ин филтр танҳо ба сатрҳои САҲИФАИ ҶОРӢ татбиқ мешавад. Рақами умумӣ ва саҳифабандӣ ба ҳамаи сатрҳо тааллуқ доранд, на ба филтр.",
    "notifications.list.localFilterNote": "Филтри саҳифаи ҷорӣ",
    "notifications.list.targetHint": "Ин огоҳинома ба объекти мушаххас ишора мекунад.",
    "notifications.list.body": "Матни огоҳинома",
  },
  ru: {
    "notifications.list.title": "Уведомления",
    "notifications.list.subtitle": "Все ваши уведомления в этой компании.",
    "notifications.list.caption": "Таблица уведомлений",
    "notifications.list.column.title": "Уведомление",
    "notifications.list.column.type": "Тип события",
    "notifications.list.column.status": "Состояние",
    "notifications.list.column.created": "Время",
    "notifications.list.column.actions": "Действия",
    "notifications.list.status.unread": "Непрочитано",
    "notifications.list.status.read": "Прочитано",
    "notifications.list.action.read": "Отметить прочитанным",
    "notifications.list.action.readAll": "Отметить все прочитанными",
    "notifications.list.action.open": "Перейти к объекту",
    "notifications.list.readAllHint":
      "Все ваши непрочитанные уведомления отмечаются ОДНИМ запросом — не только текущая страница.",
    "notifications.list.readAllDone": "Все непрочитанные уведомления отмечены прочитанными.",
    "notifications.list.readAllEmpty": "Непрочитанных уведомлений нет.",
    "notifications.list.target.document_id": "Документ",
    "notifications.list.target.project_id": "Проект",
    "notifications.list.target.unit_id": "Объект",
    "notifications.list.target.lead_id": "Лид",
    "notifications.list.target.contact_id": "Контакт",
    "notifications.list.target.invoice_id": "Счёт",
    "notifications.list.target.task_id": "Задача",
    "notifications.list.filter.status": "Состояние",
    "notifications.list.filter.type": "Тип события",
    "notifications.list.filter.all": "Все",
    "notifications.list.filter.typePlaceholder": "Например: membership.invited",
    "notifications.list.serverFilterMissing": "Фильтр на сервере пока не работает",
    "notifications.list.serverFilterMissingHint":
      "Эндпоинт списка игнорирует фильтры, поэтому фильтр применяется только к строкам ТЕКУЩЕЙ страницы. Общее количество и постраничная навигация относятся ко всем строкам, а не к фильтру.",
    "notifications.list.localFilterNote": "Фильтр текущей страницы",
    "notifications.list.targetHint": "Это уведомление ссылается на конкретный объект.",
    "notifications.list.body": "Текст уведомления",
  },
  en: {
    "notifications.list.title": "Notifications",
    "notifications.list.subtitle": "All your notifications in this company.",
    "notifications.list.caption": "Notifications table",
    "notifications.list.column.title": "Notification",
    "notifications.list.column.type": "Event type",
    "notifications.list.column.status": "State",
    "notifications.list.column.created": "Time",
    "notifications.list.column.actions": "Actions",
    "notifications.list.status.unread": "Unread",
    "notifications.list.status.read": "Read",
    "notifications.list.action.read": "Mark as read",
    "notifications.list.action.readAll": "Mark all as read",
    "notifications.list.action.open": "Go to the object",
    "notifications.list.readAllHint":
      "All of your unread notifications are marked in ONE request — not just the current page.",
    "notifications.list.readAllDone": "All unread notifications were marked as read.",
    "notifications.list.readAllEmpty": "There are no unread notifications.",
    "notifications.list.target.document_id": "Document",
    "notifications.list.target.project_id": "Project",
    "notifications.list.target.unit_id": "Unit",
    "notifications.list.target.lead_id": "Lead",
    "notifications.list.target.contact_id": "Contact",
    "notifications.list.target.invoice_id": "Invoice",
    "notifications.list.target.task_id": "Task",
    "notifications.list.filter.status": "State",
    "notifications.list.filter.type": "Event type",
    "notifications.list.filter.all": "All",
    "notifications.list.filter.typePlaceholder": "For example: membership.invited",
    "notifications.list.serverFilterMissing": "Server-side filtering does not work yet",
    "notifications.list.serverFilterMissingHint":
      "The list endpoint ignores filters, so the filter applies only to rows on the CURRENT page. The total count and pagination refer to all rows, not to the filter.",
    "notifications.list.localFilterNote": "Current page filter",
    "notifications.list.targetHint": "This notification points to a specific object.",
    "notifications.list.body": "Notification text",
  },
};
