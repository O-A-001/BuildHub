// Матни МУШТАРАКи консоли платформа: номи модул, banner-и реҷа, навигатсия,
// амалҳо, ҳолатҳои саҳифа ва воҳидҳои ҳаҷм.
//
// *** ЧАРО BANNER-И «РЕҶАИ ПЛАТФОРМА» КАЛИДИ АЛОҲИДА ДОРАД ***
// Консол ва мизи кории корманд дар ЯК браузер, ҳамон origin ва (то пайдо
// шудани `/platform/auth/refresh/`) ҳатто ҳамон cookie-и сессия кор мекунанд.
// Ягона чизе, ки оператори платформаро аз он нигоҳ медорад, ки маълумоти
// cross-tenant-ро бо маълумоти як ширкат омехта кунад, ин banner-и доимист.
// Бинобар ин матни он ҳеҷ гоҳ шартӣ нест ва ҳамеша дар DOM меистад — тести
// компонентӣ маҳз инро месанҷад.
//
// *** ЧАРО ВОҲИДҲОИ ҲАҶМ ТАРҶУМА ДОРАНД ***
// `storage_bytes` рақами хом аст ва саҳифаи асосӣ онро ба МБ/ГБ табдил
// медиҳад. «GB» барои корбари тоҷикзабон ҳамон қадар хом аст, ки коди
// `platform_mfa_required` — §127 ба ҳарду баробар дахл дорад.

import type { PlatformNamespace } from "./types";

export const common: PlatformNamespace = {
  tg: {
    // --- модул ---
    "platform.common.appName": "BuildHub — Консоли платформа",
    "platform.common.moduleName": "Консоли платформа",
    "platform.common.moduleSubtitle":
      "Ширкатҳо, обунаҳо, даромад ва сессияҳои дастгирӣ дар тамоми платформа",

    // --- banner-и реҷа ---
    "platform.common.modeBanner": "Реҷаи платформа",
    "platform.common.modeBannerHint":
      "Шумо маълумоти ҲАМАИ ширкатҳоро мебинед. Ин мизи кории як ширкат НЕСТ.",

    // --- навигатсия ---
    "platform.nav.label": "Бахшҳои консол",
    "platform.nav.dashboard": "Асосӣ",
    "platform.nav.companies": "Ширкатҳо",
    "platform.nav.plans": "Планҳо",
    "platform.nav.subscriptions": "Обунаҳо",
    "platform.nav.invoices": "Ҳисобномаҳо",
    "platform.nav.payments": "Пардохтҳо",
    "platform.nav.usage": "Истифода",
    "platform.nav.analytics": "Аналитика",
    "platform.nav.operations": "Амалиёт",
    "platform.nav.members": "Дастаи платформа",
    "platform.nav.supportSessions": "Сессияҳои дастгирӣ",
    "platform.nav.audit": "Аудит",

    // --- амалҳо ---
    "platform.common.action.retry": "Такрор кӯшиш кардан",
    "platform.common.action.refresh": "Навсозӣ",
    "platform.common.action.apply": "Татбиқ",
    "platform.common.action.reset": "Тоза кардан",
    "platform.common.action.cancel": "Бекор кардан",
    "platform.common.action.close": "Пӯшидан",
    "platform.common.action.confirm": "Тасдиқ",
    "platform.common.action.back": "Бозгашт",
    "platform.common.action.open": "Кушодан",
    "platform.common.action.details": "Тафсилот",
    "platform.common.action.search": "Ҷустуҷӯ",

    // --- ҳолатҳои саҳифа ---
    "platform.common.loading": "Бор шуда истодааст…",
    "platform.common.saving": "Фиристода истодааст…",
    "platform.common.empty": "Ҳоло ягон сабт нест",
    "platform.common.emptyHint": "Пас аз аввалин амал маълумот ин ҷо пайдо мешавад.",
    "platform.common.noResults": "Натиҷа ёфт нашуд",
    "platform.common.noResultsHint": "Филтрҳоро сабуктар кунед.",
    "platform.common.error": "Хатогӣ рӯй дод",
    "platform.common.errorHint": "Такрор кӯшиш кунед; агар хато монад, лог-ро бинед.",
    "platform.common.requestId": "Рамзи дархост",
    "platform.common.unknown": "Номаълум",
    "platform.common.none": "Нест",
    "platform.common.yes": "Ҳа",
    "platform.common.no": "Не",
    "platform.common.all": "Ҳама",
    "platform.common.required": "Ҳатмӣ",
    "platform.common.optional": "Ихтиёрӣ",
    // --- интихобгари ширкат ва рамзи техникӣ ---
    //
    // *** ЧАРО «Рамзи техникӣ» МАТНИ ҶУДО ДОРАД ***
    // Ҳар UUID-и намоён бояд ошкоро гӯяд, ки ӯ НОМ нест. Бе ин матн оператор
    // порчаи «414d0c50…»-ро ҳамчун «номи кӯтоҳшуда» мехонд ва мепурсид, ки
    // ширкат чаро ном надорад.
    "platform.common.technicalId": "Рамзи техникӣ",
    "platform.common.company.select": "— ширкатро интихоб кунед —",
    "platform.common.company.unknown": "Ширкати номаълум",
    "platform.common.company.directoryUnavailable":
      "Феҳристи ширкатҳо дастрас нашуд — рамзи ширкатро дастӣ ворид кунед.",
    "platform.common.filters": "Филтрҳо",
    "platform.common.actions": "Амалҳо",
    "platform.common.reason": "Сабаб",
    "platform.common.reasonRequired": "Барои ин амал сабаб ҲАТМИСТ.",
    "platform.common.reasonPlaceholder": "Сабабро ошкоро нависед — он дар журнал мемонад.",
    "platform.common.irreversible": "Ин амал дар журнали доимӣ сабт мешавад.",

    // --- саҳифабандӣ ---
    "platform.common.page": "Саҳифа",
    "platform.common.showing": "Нишон дода шуд",
    "platform.common.of": "аз",
    "platform.common.previous": "Қаблӣ",
    "platform.common.next": "Баъдӣ",
    "platform.common.total": "Ҳамагӣ",

    // --- забон ---
    "platform.common.language.label": "Забон",
    "platform.common.language.tg": "TJ",
    "platform.common.language.ru": "RU",
    "platform.common.language.en": "EN",

    // --- воҳидҳо ---
    "platform.unit.byte": "Б",
    "platform.unit.kb": "КБ",
    "platform.unit.mb": "МБ",
    "platform.unit.gb": "ГБ",
    "platform.unit.tb": "ТБ",
    "platform.unit.minute": "дақиқа",
    "platform.unit.day": "рӯз",
  },

  ru: {
    "platform.common.appName": "BuildHub — Консоль платформы",
    "platform.common.moduleName": "Консоль платформы",
    "platform.common.moduleSubtitle":
      "Компании, подписки, выручка и сессии поддержки по всей платформе",

    "platform.common.modeBanner": "Режим платформы",
    "platform.common.modeBannerHint":
      "Вы видите данные ВСЕХ компаний. Это не рабочий стол одной компании.",

    "platform.nav.label": "Разделы консоли",
    "platform.nav.dashboard": "Главная",
    "platform.nav.companies": "Компании",
    "platform.nav.plans": "Планы",
    "platform.nav.subscriptions": "Подписки",
    "platform.nav.invoices": "Счета",
    "platform.nav.payments": "Платежи",
    "platform.nav.usage": "Использование",
    "platform.nav.analytics": "Аналитика",
    "platform.nav.operations": "Операции",
    "platform.nav.members": "Команда платформы",
    "platform.nav.supportSessions": "Сессии поддержки",
    "platform.nav.audit": "Аудит",

    "platform.common.action.retry": "Повторить попытку",
    "platform.common.action.refresh": "Обновить",
    "platform.common.action.apply": "Применить",
    "platform.common.action.reset": "Очистить",
    "platform.common.action.cancel": "Отмена",
    "platform.common.action.close": "Закрыть",
    "platform.common.action.confirm": "Подтвердить",
    "platform.common.action.back": "Назад",
    "platform.common.action.open": "Открыть",
    "platform.common.action.details": "Подробности",
    "platform.common.action.search": "Поиск",

    "platform.common.loading": "Загрузка…",
    "platform.common.saving": "Отправка…",
    "platform.common.empty": "Пока нет записей",
    "platform.common.emptyHint": "Данные появятся здесь после первого действия.",
    "platform.common.noResults": "Ничего не найдено",
    "platform.common.noResultsHint": "Смягчите фильтры.",
    "platform.common.error": "Произошла ошибка",
    "platform.common.errorHint": "Повторите попытку; если ошибка остаётся — смотрите логи.",
    "platform.common.requestId": "Идентификатор запроса",
    "platform.common.unknown": "Неизвестно",
    "platform.common.none": "Нет",
    "platform.common.yes": "Да",
    "platform.common.no": "Нет",
    "platform.common.all": "Все",
    "platform.common.required": "Обязательно",
    "platform.common.optional": "Необязательно",
    "platform.common.technicalId": "Технический идентификатор",
    "platform.common.company.select": "— выберите компанию —",
    "platform.common.company.unknown": "Неизвестная компания",
    "platform.common.company.directoryUnavailable":
      "Справочник компаний недоступен — введите идентификатор компании вручную.",
    "platform.common.filters": "Фильтры",
    "platform.common.actions": "Действия",
    "platform.common.reason": "Причина",
    "platform.common.reasonRequired": "Для этого действия причина ОБЯЗАТЕЛЬНА.",
    "platform.common.reasonPlaceholder": "Опишите причину явно — она останется в журнале.",
    "platform.common.irreversible": "Действие записывается в постоянный журнал.",

    "platform.common.page": "Страница",
    "platform.common.showing": "Показано",
    "platform.common.of": "из",
    "platform.common.previous": "Назад",
    "platform.common.next": "Вперёд",
    "platform.common.total": "Всего",

    "platform.common.language.label": "Язык",
    "platform.common.language.tg": "TJ",
    "platform.common.language.ru": "RU",
    "platform.common.language.en": "EN",

    "platform.unit.byte": "Б",
    "platform.unit.kb": "КБ",
    "platform.unit.mb": "МБ",
    "platform.unit.gb": "ГБ",
    "platform.unit.tb": "ТБ",
    "platform.unit.minute": "минут",
    "platform.unit.day": "дней",
  },

  en: {
    "platform.common.appName": "BuildHub — Platform console",
    "platform.common.moduleName": "Platform console",
    "platform.common.moduleSubtitle":
      "Companies, subscriptions, revenue and support sessions across the platform",

    "platform.common.modeBanner": "Platform mode",
    "platform.common.modeBannerHint":
      "You are seeing data for ALL companies. This is not a single company workspace.",

    "platform.nav.label": "Console sections",
    "platform.nav.dashboard": "Overview",
    "platform.nav.companies": "Companies",
    "platform.nav.plans": "Plans",
    "platform.nav.subscriptions": "Subscriptions",
    "platform.nav.invoices": "Invoices",
    "platform.nav.payments": "Payments",
    "platform.nav.usage": "Usage",
    "platform.nav.analytics": "Analytics",
    "platform.nav.operations": "Operations",
    "platform.nav.members": "Platform team",
    "platform.nav.supportSessions": "Support sessions",
    "platform.nav.audit": "Audit",

    "platform.common.action.retry": "Try again",
    "platform.common.action.refresh": "Refresh",
    "platform.common.action.apply": "Apply",
    "platform.common.action.reset": "Clear",
    "platform.common.action.cancel": "Cancel",
    "platform.common.action.close": "Close",
    "platform.common.action.confirm": "Confirm",
    "platform.common.action.back": "Back",
    "platform.common.action.open": "Open",
    "platform.common.action.details": "Details",
    "platform.common.action.search": "Search",

    "platform.common.loading": "Loading…",
    "platform.common.saving": "Submitting…",
    "platform.common.empty": "No records yet",
    "platform.common.emptyHint": "Data will appear here after the first action.",
    "platform.common.noResults": "No results found",
    "platform.common.noResultsHint": "Relax the filters.",
    "platform.common.error": "Something went wrong",
    "platform.common.errorHint": "Try again; if the error persists, check the logs.",
    "platform.common.requestId": "Request id",
    "platform.common.unknown": "Unknown",
    "platform.common.none": "None",
    "platform.common.yes": "Yes",
    "platform.common.no": "No",
    "platform.common.all": "All",
    "platform.common.required": "Required",
    "platform.common.optional": "Optional",
    "platform.common.technicalId": "Technical id",
    "platform.common.company.select": "— select a company —",
    "platform.common.company.unknown": "Unknown company",
    "platform.common.company.directoryUnavailable":
      "The company directory is unavailable — enter the company id manually.",
    "platform.common.filters": "Filters",
    "platform.common.actions": "Actions",
    "platform.common.reason": "Reason",
    "platform.common.reasonRequired": "This action REQUIRES a reason.",
    "platform.common.reasonPlaceholder": "State the reason explicitly — it stays in the log.",
    "platform.common.irreversible": "This action is written to a permanent log.",

    "platform.common.page": "Page",
    "platform.common.showing": "Showing",
    "platform.common.of": "of",
    "platform.common.previous": "Previous",
    "platform.common.next": "Next",
    "platform.common.total": "Total",

    "platform.common.language.label": "Language",
    "platform.common.language.tg": "TJ",
    "platform.common.language.ru": "RU",
    "platform.common.language.en": "EN",

    "platform.unit.byte": "B",
    "platform.unit.kb": "KB",
    "platform.unit.mb": "MB",
    "platform.unit.gb": "GB",
    "platform.unit.tb": "TB",
    "platform.unit.minute": "minutes",
    "platform.unit.day": "days",
  },
};
