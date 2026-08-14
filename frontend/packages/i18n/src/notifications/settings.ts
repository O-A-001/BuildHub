// Матни саҳифаи ТАНЗИМОТ — `notifications.settings.*` ва
// `notifications.quietHours.*`.
//
// *** ЧАРО СОАТҲОИ ХОМӮШӢ NAMESPACE-И ПРЕФИКСИ ХУДРО ДОРАНД ***
// Онҳо як механизми ЯКҶОЯи серверанд (`services_gate.in_quiet_window`) ва
// қоидаҳои худро доранд: тиреза ё ПУРРА гузошта мешавад, ё пурра бекор; тирезаи
// шабонарӯзӣ (оғоз == анҷом) манъ аст; тирезаи аз нимишаб гузаранда (22:00–07:00)
// ҲОЛАТИ МУҚАРРАРӢ аст, на хато. Ҳар се қоида матни ҶУДО мехоҳанд, вагарна
// корбар «Сатр қабул нашуд»-ро мегирад ва намедонад, кадом майдонро ислоҳ кунад.

import type { NotificationsNamespace } from "./types";

export const settings: NotificationsNamespace = {
  tg: {
    "notifications.settings.title": "Танзимоти огоҳинома",
    "notifications.settings.subtitle":
      "Интихоб кунед, кадом каналҳо кор кунанд ва дар кадом соатҳо огоҳинома нафиристад.",
    "notifications.settings.save": "Нигоҳ доштан",
    "notifications.settings.saving": "Нигоҳ дошта мешавад…",
    "notifications.settings.saved": "Танзимот нигоҳ дошта шуд.",
    "notifications.settings.eventTypeLabel": "Навъи рӯйдод",
    "notifications.settings.eventTypeAll": "Ҳамаи рӯйдодҳо",
    "notifications.settings.eventTypeHint":
      "Соатҳои хомӯшӣ дар сатри «Ҳамаи рӯйдодҳо» нигоҳ дошта мешаванд ва ба ҳама намудҳо тааллуқ доранд.",
    "notifications.settings.channelsLocked":
      "Каналҳое, ки сервер онҳоро тасдиқ накардааст, интихоб намешаванд.",
    "notifications.quietHours.title": "Соатҳои хомӯшӣ",
    "notifications.quietHours.hint":
      "Дар ин фосила паём фиристода намешавад, балки ба лаҳзаи анҷоми тиреза кӯчонида мешавад.",
    "notifications.quietHours.start": "Оғоз",
    "notifications.quietHours.end": "Анҷом",
    "notifications.quietHours.enable": "Соатҳои хомӯширо фаъол кардан",
    "notifications.quietHours.disabled": "Соатҳои хомӯшӣ хомӯшанд — паём дар ҳар вақт меояд.",
    "notifications.quietHours.window": "Тирезаи ҷорӣ",
    "notifications.quietHours.overnight": "Тиреза аз нимишаб мегузарад",
    "notifications.quietHours.overnightHint":
      "Оғоз аз анҷом дертар аст, яъне тиреза шабро дар бар мегирад — ин ҳолати муқаррарӣ аст.",
    "notifications.quietHours.incomplete": "Оғоз ва анҷом якҷоя гузошта мешаванд.",
    "notifications.quietHours.equal":
      "Тирезаи шабонарӯзӣ манъ аст: оғоз ва анҷом набояд баробар бошанд.",
    "notifications.quietHours.clear": "Тирезаро бекор кардан",
  },
  ru: {
    "notifications.settings.title": "Настройки уведомлений",
    "notifications.settings.subtitle":
      "Выберите, какие каналы работают и в какие часы уведомления не отправляются.",
    "notifications.settings.save": "Сохранить",
    "notifications.settings.saving": "Сохранение…",
    "notifications.settings.saved": "Настройки сохранены.",
    "notifications.settings.eventTypeLabel": "Тип события",
    "notifications.settings.eventTypeAll": "Все события",
    "notifications.settings.eventTypeHint":
      "Тихие часы хранятся в строке «Все события» и действуют на все типы.",
    "notifications.settings.channelsLocked":
      "Каналы, которые сервер не подтвердил, выбрать нельзя.",
    "notifications.quietHours.title": "Тихие часы",
    "notifications.quietHours.hint":
      "В этом интервале сообщение не отправляется, а переносится на момент окончания окна.",
    "notifications.quietHours.start": "Начало",
    "notifications.quietHours.end": "Окончание",
    "notifications.quietHours.enable": "Включить тихие часы",
    "notifications.quietHours.disabled": "Тихие часы выключены — сообщения приходят в любое время.",
    "notifications.quietHours.window": "Текущее окно",
    "notifications.quietHours.overnight": "Окно переходит через полночь",
    "notifications.quietHours.overnightHint":
      "Начало позже окончания, то есть окно охватывает ночь — это нормальный случай.",
    "notifications.quietHours.incomplete": "Начало и окончание задаются вместе.",
    "notifications.quietHours.equal":
      "Круглосуточное окно запрещено: начало и окончание не должны совпадать.",
    "notifications.quietHours.clear": "Отменить окно",
  },
  en: {
    "notifications.settings.title": "Notification settings",
    "notifications.settings.subtitle":
      "Choose which channels are active and during which hours notifications are not sent.",
    "notifications.settings.save": "Save",
    "notifications.settings.saving": "Saving…",
    "notifications.settings.saved": "Settings saved.",
    "notifications.settings.eventTypeLabel": "Event type",
    "notifications.settings.eventTypeAll": "All events",
    "notifications.settings.eventTypeHint":
      "Quiet hours are stored in the “All events” row and apply to every type.",
    "notifications.settings.channelsLocked":
      "Channels the server has not confirmed cannot be selected.",
    "notifications.quietHours.title": "Quiet hours",
    "notifications.quietHours.hint":
      "During this interval a message is not sent but deferred to the end of the window.",
    "notifications.quietHours.start": "Start",
    "notifications.quietHours.end": "End",
    "notifications.quietHours.enable": "Enable quiet hours",
    "notifications.quietHours.disabled": "Quiet hours are off — messages arrive at any time.",
    "notifications.quietHours.window": "Current window",
    "notifications.quietHours.overnight": "The window crosses midnight",
    "notifications.quietHours.overnightHint":
      "The start is later than the end, so the window covers the night — this is a normal case.",
    "notifications.quietHours.incomplete": "Start and end are set together.",
    "notifications.quietHours.equal":
      "A round-the-clock window is forbidden: start and end must not be equal.",
    "notifications.quietHours.clear": "Clear the window",
  },
};
