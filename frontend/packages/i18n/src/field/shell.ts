// Матни ҚАБАТИ БЕРУНИИ BuildHub Field — `field.shell.*`.
//
// Ин ҷо се гурӯҳи матн ҳаст ва ҳар се ба як савол ҷавоб медиҳанд: «ҳозир бо
// барнома ЧӢ шуд?». Маҳз ин матнҳо дар вазъияти бад хонда мешаванд — дар
// таҳхона, дар лифт, дар майдони бе шабака.
//
// *** ЧАРО МАТНИ ОФЛАЙН АЗ МАТНИ «ШУМО БАРОМАДЕД» ҶУДОСТ ***
//
// Ин фарқи ҲАЛКУНАНДА аст, на нозукии услуб. Модели сессияи
// `packages/auth/src/index.tsx` чунин аст:
//
//   * `access` ТАНҲО дар хотираи модул зиндагӣ мекунад (на дар localStorage);
//   * `refresh` дар cookie-и HttpOnly аст ва танҳо СЕРВЕР онро иваз карда
//     метавонад;
//   * ҳар боркунии нави саҳифа `refreshSession()`-и ШАБАКАВӢ талаб мекунад.
//
// Аз ин бармеояд: дар ОФЛАЙН вуруд имконнопазир аст, ва ҳатто сессияи фаъол
// пас аз он ки tab аз хотира берун шуд, кушода намешавад. Ин маҳдудияти
// ВОҚЕИИ меъморист — на нуқси ин мавҷ.
//
// Барои корбар ду ҳолат ба ҳам монанданд (экран холӣ), вале маънои онҳо
// комилан фарқ мекунад:
//
//   «Шумо аз система баромадед»  -> корбар парол меҷӯяд, аз нав ворид мешавад,
//                                   ба админ занг мезанад. Ҳамааш беҳуда.
//   «Пайваст нест»               -> корбар ба ҷои шабакадор мебарояд. Дуруст.
//
// Матни аввал ДУРӮҒ мебуд ва вақти одамро дар майдон мехӯрд. Аз ин рӯ shell
// ҳангоми набудани шабака ҲЕҶ ГОҲ ба саҳифаи вуруд намебарад ва ҳеҷ гоҳ
// намегӯяд, ки сессия тамом шуд — он маҳз ҳаминро мегӯяд, ки ҳаст: шабака нест.

import type { FieldNamespace } from "./types";

export const shell: FieldNamespace = {
  tg: {
    // --- ҳолати шабака ---
    "field.shell.offline": "Пайваст нест",
    "field.shell.offlineHint": "Маълумоти захирашуда нишон дода мешавад.",
    "field.shell.offlineBadge": "Офлайн",
    "field.shell.online": "Пайваст барқарор шуд",

    // --- офлайн + сессия (ҳолати САХТТАРИН) ---
    "field.shell.offlineLocked": "Барои кушодани барнома пайваст лозим аст",
    "field.shell.offlineLockedHint":
      "Шумо аз система набаромадаед. Сессия ҳангоми ҳар кушодани барнома аз сервер тасдиқ мешавад, ва ҳозир сервер дастрас нест.",
    "field.shell.offlineLockedAction": "Вақте интернет пайдо шуд, аз нав кушоед.",

    // --- навсозии барнома ---
    "field.shell.updateReady": "Нусхаи нав тайёр аст",
    "field.shell.updateHint": "Барои гузаштан ба нусхаи нав барномаро аз нав бор кунед.",
    "field.shell.updateAction": "Нав кардан",
    "field.shell.updateDismiss": "Баъдтар",

    // --- сессия ---
    "field.shell.checking": "Сессия тафтиш мешавад…",
    "field.shell.redirecting": "Гузариш…",

    // --- сохтори саҳифа ---
    "field.shell.skipToContent": "Ба мазмуни асосӣ гузаштан",
    "field.shell.mainContent": "Мазмуни асосӣ",
  },

  ru: {
    "field.shell.offline": "Нет связи",
    "field.shell.offlineHint": "Показаны сохранённые данные.",
    "field.shell.offlineBadge": "Офлайн",
    "field.shell.online": "Связь восстановлена",

    "field.shell.offlineLocked": "Чтобы открыть приложение, нужна связь",
    "field.shell.offlineLockedHint":
      "Вы не вышли из системы. Сессия подтверждается на сервере при каждом запуске, а сервер сейчас недоступен.",
    "field.shell.offlineLockedAction": "Откройте снова, когда появится интернет.",

    "field.shell.updateReady": "Готова новая версия",
    "field.shell.updateHint": "Перезагрузите приложение, чтобы перейти на новую версию.",
    "field.shell.updateAction": "Обновить",
    "field.shell.updateDismiss": "Позже",

    "field.shell.checking": "Проверяем сессию…",
    "field.shell.redirecting": "Переход…",

    "field.shell.skipToContent": "Перейти к основному содержимому",
    "field.shell.mainContent": "Основное содержимое",
  },

  en: {
    "field.shell.offline": "No connection",
    "field.shell.offlineHint": "Showing saved data.",
    "field.shell.offlineBadge": "Offline",
    "field.shell.online": "Connection is back",

    "field.shell.offlineLocked": "Opening the app needs a connection",
    "field.shell.offlineLockedHint":
      "You are not signed out. The session is confirmed with the server on every launch, and the server is unreachable right now.",
    "field.shell.offlineLockedAction": "Open it again once you are back online.",

    "field.shell.updateReady": "A new version is ready",
    "field.shell.updateHint": "Reload the app to switch to the new version.",
    "field.shell.updateAction": "Update",
    "field.shell.updateDismiss": "Later",

    "field.shell.checking": "Checking the session…",
    "field.shell.redirecting": "Redirecting…",

    "field.shell.skipToContent": "Skip to main content",
    "field.shell.mainContent": "Main content",
  },
};
