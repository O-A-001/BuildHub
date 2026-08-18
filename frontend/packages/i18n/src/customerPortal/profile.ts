// Матни «Профил» ва «Танзимот» (Phase 9.1).
//
// *** ЧАРО ДУ ПРЕФИКС ДАР ЯК NAMESPACE ***
// Профил ва танзимот ЯК форма мебошанд (забон + огоҳиномаҳо — ягона бахши
// таҳриршавандаи `PATCH /portal/me/`). Ду namespace барои як форма маънои
// ду ҷои навсозӣ ва хатари аз ҳам дур шудани матн мебуд.
//
// *** ЧИ ИН ҶО НЕСТ ***
// Матни «телефони худро тағйир диҳед» ё «почтаро тасдиқ кунед»: backend
// чунин роҳ НАДОРАД (`PortalMeUpdateSerializer` танҳо забон ва каналҳоро
// қабул мекунад). Тугмае, ки кор намекунад, аз набудани тугма бадтар аст.

import type { CustomerPortalNamespace } from "./types";

export const profile: CustomerPortalNamespace = {
  tg: {
    "customerPortal.profile.title": "Профили ман",
    "customerPortal.profile.subtitle": "Маълумоти шумо ва танзимоти кабинет.",
    "customerPortal.profile.customerNumber": "Рақами муштарӣ",
    "customerPortal.profile.name": "Ном",
    "customerPortal.profile.properties": "Квартираҳои баста",
    "customerPortal.profile.language": "Забони кабинет",
    "customerPortal.profile.languageHint": "Забон дар ҳамаи дастгоҳҳои шумо нигоҳ дошта мешавад.",
    "customerPortal.profile.notifications.title": "Огоҳиномаҳо",
    "customerPortal.profile.notifications.hint":
      "Интихоб кунед, ки хабарҳоро аз кадом роҳ гиред.",
    "customerPortal.profile.notifications.inApp": "Дар худи кабинет",
    "customerPortal.profile.notifications.email": "Ба почтаи электронӣ",
    "customerPortal.profile.notifications.sms": "Бо SMS",
    "customerPortal.profile.notifications.inAppOffHint":
      "«Дар худи кабинет» хомӯш аст: ин хабарҳо дар ин саҳифа пайдо намешаванд ва танҳо ба каналҳои интихобкардаи шумо мераванд.",
    "customerPortal.profile.save": "Нигоҳ доштан",
    "customerPortal.profile.saving": "Нигоҳ дошта истодааст…",
    "customerPortal.profile.saved": "Танзимот нигоҳ дошта шуд.",
    "customerPortal.profile.error": "Танзимотро нигоҳ дошта нашуд.",

    "customerPortal.settings.title": "Танзимот",
    "customerPortal.settings.subtitle": "Забон ва огоҳиномаҳои кабинет.",
  },

  ru: {
    "customerPortal.profile.title": "Мой профиль",
    "customerPortal.profile.subtitle": "Ваши данные и настройки кабинета.",
    "customerPortal.profile.customerNumber": "Номер клиента",
    "customerPortal.profile.name": "Имя",
    "customerPortal.profile.properties": "Закреплённые квартиры",
    "customerPortal.profile.language": "Язык кабинета",
    "customerPortal.profile.languageHint": "Язык сохранится на всех ваших устройствах.",
    "customerPortal.profile.notifications.title": "Уведомления",
    "customerPortal.profile.notifications.hint": "Выберите, как вам удобно получать сообщения.",
    "customerPortal.profile.notifications.inApp": "В самом кабинете",
    "customerPortal.profile.notifications.email": "На электронную почту",
    "customerPortal.profile.notifications.sms": "По SMS",
    "customerPortal.profile.notifications.inAppOffHint":
      "«В самом кабинете» выключено: эти сообщения не появятся на этой странице и придут только по выбранным каналам.",
    "customerPortal.profile.save": "Сохранить",
    "customerPortal.profile.saving": "Сохраняем…",
    "customerPortal.profile.saved": "Настройки сохранены.",
    "customerPortal.profile.error": "Не удалось сохранить настройки.",

    "customerPortal.settings.title": "Настройки",
    "customerPortal.settings.subtitle": "Язык и уведомления кабинета.",
  },

  en: {
    "customerPortal.profile.title": "My profile",
    "customerPortal.profile.subtitle": "Your details and portal settings.",
    "customerPortal.profile.customerNumber": "Customer number",
    "customerPortal.profile.name": "Name",
    "customerPortal.profile.properties": "Assigned apartments",
    "customerPortal.profile.language": "Portal language",
    "customerPortal.profile.languageHint": "The language is kept on all your devices.",
    "customerPortal.profile.notifications.title": "Notifications",
    "customerPortal.profile.notifications.hint": "Choose how you want to receive messages.",
    "customerPortal.profile.notifications.inApp": "In the portal",
    "customerPortal.profile.notifications.email": "By email",
    "customerPortal.profile.notifications.sms": "By SMS",
    "customerPortal.profile.notifications.inAppOffHint":
      "“In the portal” is off: these messages will not appear on this page and will only be sent to the channels you picked.",
    "customerPortal.profile.save": "Save",
    "customerPortal.profile.saving": "Saving…",
    "customerPortal.profile.saved": "Settings saved.",
    "customerPortal.profile.error": "Could not save the settings.",

    "customerPortal.settings.title": "Settings",
    "customerPortal.settings.subtitle": "Portal language and notifications.",
  },
};
