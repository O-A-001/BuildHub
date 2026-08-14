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
// *** ЧАРО «ҲАМАРО ХОНДАН» ҲАД ДОРАД ***
// Сарҳади `read-all/` вуҷуд надорад ва мизоҷ ҳар сатрро ҷудогона мехонад.
// Матн ин ҳақиқатро пинҳон намекунад: пас аз як зарба метавонад боқимонда
// монад ва тугма бояд дубора зада шавад.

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
      "Сатрҳои саҳифаи ҷорӣ якто-якто хондашуда карда мешаванд — сарҳади умумии «ҳамаро хондан» дар сервер ҳанӯз нест.",
    "notifications.list.readAllDone": "Ҳамаи сатрҳои интихобшуда хондашуда шуданд.",
    "notifications.list.readAllPartial":
      "Як қисми сатрҳо аз ҳадди як амал берун монд — тугмаро дубора пахш кунед.",
    "notifications.list.readAllEmpty": "Дар ин саҳифа сатри хонданашуда нест.",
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
      "Строки текущей страницы отмечаются по одной — общего серверного «прочитать всё» пока нет.",
    "notifications.list.readAllDone": "Все выбранные строки отмечены прочитанными.",
    "notifications.list.readAllPartial":
      "Часть строк не вошла в лимит одной операции — нажмите кнопку ещё раз.",
    "notifications.list.readAllEmpty": "На этой странице нет непрочитанных строк.",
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
      "Rows on the current page are marked one by one — there is no server-side mark-all endpoint yet.",
    "notifications.list.readAllDone": "All selected rows were marked as read.",
    "notifications.list.readAllPartial":
      "Some rows did not fit into one operation — press the button again.",
    "notifications.list.readAllEmpty": "There are no unread rows on this page.",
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
