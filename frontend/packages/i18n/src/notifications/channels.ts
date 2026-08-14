// Номи каналҳо ва матни ҲОЛАТИ онҳо — `notifications.channel.*` ва
// `notifications.channels.*`.
//
// *** ЧАРО ДУ ПРЕФИКСИ НАЗДИК ***
// `notifications.channel.<code>.name` қарордоди BACKEND аст: `channels.py`
// маҳз ҳамин сатрро дар майдони `name_key`-и ҷавоб мефиристад ва тести
// қарордоди `api-client` онро айнан муқоиса мекунад. Тағйири он — тағйири
// қарордод. `notifications.channels.*` бошад матни ХУДИ саҳифаи танзимот аст ва
// ба ҳеҷ ҷавоби сервер вобаста нест. Ду масъулияти гуногун, ду префикси ҷудо.
//
// *** МАТНҲОИ «ХОМӮШ» СЕТОЯНД, НА ЯКТО ***
// Ин ҷои марказии ҳамин мавҷ аст. Канал бо СЕ сабаби тамоман гуногун
// ғайрифаъол мешавад ва корбар бояд ҳар серо фарқ кунад:
//
//   * `demo`    — канал ҲАСТ, вале ба консол менависад; паём ба ҳеҷ кас
//                 намеравад. Роҳи ҳал: маъмур провайдери воқеиро васл кунад;
//   * `unavailable` — сервер ошкоро гуфт, ки канал дар ин муҳит кор намекунад;
//   * `unknown` — сарҳади реестр ҳанӯз вуҷуд надорад ва мизоҷ ҳолати воқеиро
//                 НАМЕДОНАД. Маҳз ин ҳолат пештар ҳамчун «ҳама чиз кор
//                 мекунад» нишон дода мешуд — чекбокси фаъол, ки ба харидор
//                 ваъдаи паём медод ва ҳеҷ паём намерафт.
//
// Матни умумии «дастнорас» ҳар серо мепӯшонд ва маъмур намедонист, кадомашро
// ислоҳ кунад.

import type { NotificationsNamespace } from "./types";

export const channels: NotificationsNamespace = {
  tg: {
    // --- номҳо (қарордоди `channels.py::name_key`) ---
    "notifications.channel.in_app.name": "Дар барнома",
    "notifications.channel.email.name": "Почтаи электронӣ",
    "notifications.channel.sms.name": "SMS",
    // --- тавсифи кӯтоҳи ҳар канал ---
    "notifications.channel.in_app.hint":
      "Зангӯла ва саҳифаи огоҳинома — ҳамеша кор мекунад ва ба провайдери берунӣ вобаста нест.",
    "notifications.channel.email.hint": "Мактуб ба суроғаи почтаи профили шумо.",
    "notifications.channel.sms.hint": "Паёми кӯтоҳ ба рақами телефони профили шумо.",
    // --- матни саҳифаи танзимот ---
    "notifications.channels.title": "Каналҳои таҳвил",
    "notifications.channels.description":
      "Ҳар канал алоҳида хомӯш ё фурӯзон мешавад. Каналҳое, ки дар ин насб кор намекунанд, интихоб намешаванд.",
    "notifications.channels.demo": "Ҳанӯз васл нашудааст",
    "notifications.channels.demoHint":
      "Канал дар ҳолати намоишӣ аст: паём ба ҷои провайдер ба журнал навишта мешавад ва ба гиранда НАМЕРАСАД. То васли провайдери воқеӣ интихоби он маъно надорад.",
    "notifications.channels.unavailable": "Дар ин насб дастрас нест",
    "notifications.channels.unavailableHint":
      "Сервер эълон кард, ки ин канал дар муҳити ҷорӣ кор намекунад.",
    "notifications.channels.unknown": "Ҳолати канал маълум нест",
    "notifications.channels.unknownHint":
      "Реестри каналҳо ҳанӯз аз сервер дастрас нест, бинобар ин мо кор кардани ин каналро тасдиқ карда наметавонем. То он вақт он интихоб намешавад — ваъдаи хондашуда додан аз хомӯш мондан бадтар аст.",
    "notifications.channels.available": "Кор мекунад",
    "notifications.channels.providerHint": "Роҳи таҳвил",
    "notifications.channels.stateColumn": "Ҳолат",
  },
  ru: {
    "notifications.channel.in_app.name": "В приложении",
    "notifications.channel.email.name": "Электронная почта",
    "notifications.channel.sms.name": "SMS",
    "notifications.channel.in_app.hint":
      "Колокольчик и страница уведомлений — работает всегда и не зависит от внешнего провайдера.",
    "notifications.channel.email.hint": "Письмо на адрес почты из вашего профиля.",
    "notifications.channel.sms.hint": "Короткое сообщение на телефон из вашего профиля.",
    "notifications.channels.title": "Каналы доставки",
    "notifications.channels.description":
      "Каждый канал включается и выключается отдельно. Каналы, которые не работают в этой установке, выбрать нельзя.",
    "notifications.channels.demo": "Пока не подключён",
    "notifications.channels.demoHint":
      "Канал в демонстрационном режиме: сообщение пишется в журнал вместо провайдера и до получателя НЕ доходит. До подключения реального провайдера выбирать его бессмысленно.",
    "notifications.channels.unavailable": "Недоступен в этой установке",
    "notifications.channels.unavailableHint":
      "Сервер сообщил, что этот канал не работает в текущей среде.",
    "notifications.channels.unknown": "Состояние канала неизвестно",
    "notifications.channels.unknownHint":
      "Реестр каналов пока недоступен с сервера, поэтому мы не можем подтвердить работу этого канала. До тех пор он не выбирается — дать ложное обещание хуже, чем оставить выключенным.",
    "notifications.channels.available": "Работает",
    "notifications.channels.providerHint": "Способ доставки",
    "notifications.channels.stateColumn": "Состояние",
  },
  en: {
    "notifications.channel.in_app.name": "In app",
    "notifications.channel.email.name": "Email",
    "notifications.channel.sms.name": "SMS",
    "notifications.channel.in_app.hint":
      "The bell and the notifications page — always works and does not depend on an external provider.",
    "notifications.channel.email.hint": "A letter to the email address in your profile.",
    "notifications.channel.sms.hint": "A short message to the phone number in your profile.",
    "notifications.channels.title": "Delivery channels",
    "notifications.channels.description":
      "Each channel is turned on and off separately. Channels that do not work in this installation cannot be selected.",
    "notifications.channels.demo": "Not connected yet",
    "notifications.channels.demoHint":
      "The channel is in demo mode: the message is written to the log instead of a provider and never reaches the recipient. Selecting it before a real provider is connected is meaningless.",
    "notifications.channels.unavailable": "Not available in this installation",
    "notifications.channels.unavailableHint":
      "The server reported that this channel does not work in the current environment.",
    "notifications.channels.unknown": "Channel state unknown",
    "notifications.channels.unknownHint":
      "The channel registry is not available from the server yet, so we cannot confirm that this channel works. Until then it stays unselectable — a false promise is worse than leaving it off.",
    "notifications.channels.available": "Working",
    "notifications.channels.providerHint": "Delivery path",
    "notifications.channels.stateColumn": "State",
  },
};
