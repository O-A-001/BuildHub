// Матни МУШТАРАКи платформаи SaaS (Phase 11): номи модул, навигатсия,
// амалҳо, ҳолатҳои саҳифа ва ВОҲИДҲО (байт/КБ/МБ/ГБ, «бемаҳдудият»).
//
// *** ЧАРО ИН ҶО ҲЕҶ PLACEHOLDER НЕСТ ***
// Тести parity ҳар қимати `{name}`-монандро сурх мекунад. Матнҳои таркибӣ
// («8 аз 10», «2,5 ГБ аз 10 ГБ») аз ҶУЗЪҲО сохта мешаванд: рақам + воҳид +
// калимаи пайвасткунанда (`saas.usage.of`). Ҳамин тавр тартиби калимаҳо дар
// ҳар се забон табиӣ мемонад ва ҳеҷ калиди «нимкора» ба корбар намерасад.
//
// *** ЧАРО ВОҲИДҲО ТАРҶУМА ДОРАНД ***
// Ҳисобкунаки истифода дар ҳар се забон хонда мешавад. «GB» барои корбари
// тоҷикзабон ҳамон қадар хом аст, ки коди `plan_limit_reached` — §127 ба
// ҳарду баробар дахл дорад.

import type { SaasNamespace } from "./types";

export const common: SaasNamespace = {
  tg: {
    // --- модул ---
    "saas.common.moduleName": "Платформа ва обуна",
    "saas.common.moduleSubtitle":
      "План, обуна, ҳисоббаробаркунӣ, истифодаи ҳудудҳо ва танзимоти ширкат",

    // --- навигатсия ---
    "saas.nav.settings": "Танзимот",
    "saas.nav.billing": "Ҳисоббаробаркунӣ",
    "saas.nav.plans": "Планҳо",
    "saas.nav.invoices": "Ҳисобномаҳо",
    "saas.nav.usage": "Истифода",
    "saas.nav.company": "Ширкат",
    "saas.nav.members": "Аъзоён",
    "saas.nav.security": "Амният",
    "saas.nav.onboarding": "Оғози кор",

    // --- гурӯҳҳои меню ---
    "saas.group.company": "Ширкат",
    "saas.group.billing": "Обуна ва пардохт",
    "saas.group.access": "Дастрасӣ",

    // --- амалҳо ---
    "saas.common.action.retry": "Такрор кӯшиш кардан",
    "saas.common.action.refresh": "Навсозӣ",
    "saas.common.action.save": "Нигоҳ доштан",
    "saas.common.action.cancel": "Бекор кардан",
    "saas.common.action.close": "Пӯшидан",
    "saas.common.action.confirm": "Тасдиқ",
    "saas.common.action.back": "Бозгашт",
    "saas.common.action.reload": "Аз нав хондан",
    "saas.common.action.upgrade": "Такмил додан",
    "saas.common.action.downgrade": "Ба плани поёнтар",
    "saas.common.action.changePlan": "Иваз кардани план",
    "saas.common.action.manage": "Идора кардан",
    "saas.common.action.stayOnPage": "Дар саҳифа мондан",
    "saas.common.action.leaveWithoutSaving": "Бе нигоҳ доштан рафтан",

    // --- ҳолатҳои саҳифа ---
    "saas.common.loading": "Бор шуда истодааст…",
    "saas.common.saving": "Нигоҳ дошта истодааст…",
    "saas.common.submitInProgress": "Дархост фиристода шуд, интизор шавед.",
    "saas.common.empty": "Ҳоло ягон сабт нест",
    "saas.common.emptyHint": "Пас аз аввалин амал маълумот ин ҷо пайдо мешавад.",
    "saas.common.noResults": "Натиҷа ёфт нашуд",
    "saas.common.noResultsHint": "Филтрҳоро сабуктар кунед.",
    "saas.common.error": "Хатогӣ рӯй дод",
    "saas.common.errorHint": "Такрор кӯшиш кунед; агар хато монад, ба дастгирӣ муроҷиат кунед.",
    "saas.common.forbidden": "Дастрасӣ манъ аст",
    "saas.common.forbiddenHint": "Ин бахш иҷозати алоҳида талаб мекунад.",
    "saas.common.notFound": "Ёфт нашуд",
    "saas.common.notFoundHint": "Сабт ҳазф ё кӯчонида шуд.",
    "saas.common.reportHint": "Такрор натиҷаро тағйир намедиҳад — маълумотро ислоҳ кунед.",
    "saas.common.requiredPermission": "Иҷозати лозимӣ",
    "saas.common.requestId": "Рамзи дархост",
    "saas.common.required": "Ҳатмӣ",
    "saas.common.unknown": "Номаълум",
    "saas.common.breadcrumbs": "Роҳи саҳифа",
    "saas.common.filters": "Филтрҳо",

    // --- ихтилофи версия ---
    "saas.common.conflictTitle": "Сабт аз ҷониби корбари дигар тағйир ёфт",
    "saas.common.conflictHint":
      "Маълумоти нав хонда мешавад; пас аз он амалро такрор кунед.",
    "saas.common.unsavedChanges": "Тағйироти нигоҳ дошта нашуда мавҷуд аст.",
    "saas.common.confirmIrreversible": "Ин амал бебозгашт аст.",
    "saas.common.reason": "Сабаб",
    "saas.common.reasonRequired": "Барои ин амал сабаб ҳатмист.",

    // --- саҳифабандӣ ---
    "saas.common.page": "Саҳифа",
    "saas.common.showing": "Нишон дода шуд",
    "saas.common.of": "аз",
    "saas.common.previous": "Қаблӣ",
    "saas.common.next": "Баъдӣ",

    // --- воҳидҳо ---
    "saas.unit.byte": "Б",
    "saas.unit.kb": "КБ",
    "saas.unit.mb": "МБ",
    "saas.unit.gb": "ГБ",
    "saas.unit.tb": "ТБ",
    "saas.unit.unlimited": "Бемаҳдудият",
    "saas.unit.perMonth": "дар як моҳ",
    "saas.unit.perYear": "дар як сол",
    "saas.unit.day": "рӯз",
    "saas.unit.month": "моҳ",
    "saas.unit.year": "сол",
  },

  ru: {
    "saas.common.moduleName": "Платформа и подписка",
    "saas.common.moduleSubtitle":
      "План, подписка, оплата, использование лимитов и настройки компании",

    "saas.nav.settings": "Настройки",
    "saas.nav.billing": "Оплата",
    "saas.nav.plans": "Планы",
    "saas.nav.invoices": "Счета",
    "saas.nav.usage": "Использование",
    "saas.nav.company": "Компания",
    "saas.nav.members": "Сотрудники",
    "saas.nav.security": "Безопасность",
    "saas.nav.onboarding": "Начало работы",

    "saas.group.company": "Компания",
    "saas.group.billing": "Подписка и оплата",
    "saas.group.access": "Доступ",

    "saas.common.action.retry": "Повторить попытку",
    "saas.common.action.refresh": "Обновить",
    "saas.common.action.save": "Сохранить",
    "saas.common.action.cancel": "Отмена",
    "saas.common.action.close": "Закрыть",
    "saas.common.action.confirm": "Подтвердить",
    "saas.common.action.back": "Назад",
    "saas.common.action.reload": "Загрузить заново",
    "saas.common.action.upgrade": "Перейти на старший план",
    "saas.common.action.downgrade": "Перейти на младший план",
    "saas.common.action.changePlan": "Сменить план",
    "saas.common.action.manage": "Управление",
    "saas.common.action.stayOnPage": "Остаться на странице",
    "saas.common.action.leaveWithoutSaving": "Уйти без сохранения",

    "saas.common.loading": "Загрузка…",
    "saas.common.saving": "Сохранение…",
    "saas.common.submitInProgress": "Запрос отправлен, подождите.",
    "saas.common.empty": "Пока нет записей",
    "saas.common.emptyHint": "Данные появятся здесь после первого действия.",
    "saas.common.noResults": "Ничего не найдено",
    "saas.common.noResultsHint": "Смягчите фильтры.",
    "saas.common.error": "Произошла ошибка",
    "saas.common.errorHint": "Повторите попытку; если ошибка остаётся — обратитесь в поддержку.",
    "saas.common.forbidden": "Доступ запрещён",
    "saas.common.forbiddenHint": "Этот раздел требует отдельного права доступа.",
    "saas.common.notFound": "Не найдено",
    "saas.common.notFoundHint": "Запись удалена или перемещена.",
    "saas.common.reportHint": "Повтор не изменит результат — исправьте данные.",
    "saas.common.requiredPermission": "Требуемое право",
    "saas.common.requestId": "Идентификатор запроса",
    "saas.common.required": "Обязательно",
    "saas.common.unknown": "Неизвестно",
    "saas.common.breadcrumbs": "Путь страницы",
    "saas.common.filters": "Фильтры",

    "saas.common.conflictTitle": "Запись изменена другим пользователем",
    "saas.common.conflictHint": "Будут загружены свежие данные; после этого повторите действие.",
    "saas.common.unsavedChanges": "Есть несохранённые изменения.",
    "saas.common.confirmIrreversible": "Это действие необратимо.",
    "saas.common.reason": "Причина",
    "saas.common.reasonRequired": "Для этого действия требуется причина.",

    "saas.common.page": "Страница",
    "saas.common.showing": "Показано",
    "saas.common.of": "из",
    "saas.common.previous": "Назад",
    "saas.common.next": "Вперёд",

    "saas.unit.byte": "Б",
    "saas.unit.kb": "КБ",
    "saas.unit.mb": "МБ",
    "saas.unit.gb": "ГБ",
    "saas.unit.tb": "ТБ",
    "saas.unit.unlimited": "Без ограничений",
    "saas.unit.perMonth": "в месяц",
    "saas.unit.perYear": "в год",
    "saas.unit.day": "день",
    "saas.unit.month": "месяц",
    "saas.unit.year": "год",
  },

  en: {
    "saas.common.moduleName": "Platform and subscription",
    "saas.common.moduleSubtitle":
      "Plan, subscription, billing, limit usage and company settings",

    "saas.nav.settings": "Settings",
    "saas.nav.billing": "Billing",
    "saas.nav.plans": "Plans",
    "saas.nav.invoices": "Invoices",
    "saas.nav.usage": "Usage",
    "saas.nav.company": "Company",
    "saas.nav.members": "Members",
    "saas.nav.security": "Security",
    "saas.nav.onboarding": "Getting started",

    "saas.group.company": "Company",
    "saas.group.billing": "Subscription and billing",
    "saas.group.access": "Access",

    "saas.common.action.retry": "Try again",
    "saas.common.action.refresh": "Refresh",
    "saas.common.action.save": "Save",
    "saas.common.action.cancel": "Cancel",
    "saas.common.action.close": "Close",
    "saas.common.action.confirm": "Confirm",
    "saas.common.action.back": "Back",
    "saas.common.action.reload": "Reload",
    "saas.common.action.upgrade": "Upgrade",
    "saas.common.action.downgrade": "Downgrade",
    "saas.common.action.changePlan": "Change plan",
    "saas.common.action.manage": "Manage",
    "saas.common.action.stayOnPage": "Stay on page",
    "saas.common.action.leaveWithoutSaving": "Leave without saving",

    "saas.common.loading": "Loading…",
    "saas.common.saving": "Saving…",
    "saas.common.submitInProgress": "Request sent, please wait.",
    "saas.common.empty": "No records yet",
    "saas.common.emptyHint": "Data will appear here after the first action.",
    "saas.common.noResults": "No results found",
    "saas.common.noResultsHint": "Relax the filters.",
    "saas.common.error": "Something went wrong",
    "saas.common.errorHint": "Try again; if the error persists, contact support.",
    "saas.common.forbidden": "Access denied",
    "saas.common.forbiddenHint": "This section requires a separate permission.",
    "saas.common.notFound": "Not found",
    "saas.common.notFoundHint": "The record was deleted or moved.",
    "saas.common.reportHint": "Retrying will not change the result — fix the data.",
    "saas.common.requiredPermission": "Required permission",
    "saas.common.requestId": "Request id",
    "saas.common.required": "Required",
    "saas.common.unknown": "Unknown",
    "saas.common.breadcrumbs": "Breadcrumbs",
    "saas.common.filters": "Filters",

    "saas.common.conflictTitle": "The record was changed by another user",
    "saas.common.conflictHint": "Fresh data will be loaded; repeat the action afterwards.",
    "saas.common.unsavedChanges": "There are unsaved changes.",
    "saas.common.confirmIrreversible": "This action cannot be undone.",
    "saas.common.reason": "Reason",
    "saas.common.reasonRequired": "This action requires a reason.",

    "saas.common.page": "Page",
    "saas.common.showing": "Showing",
    "saas.common.of": "of",
    "saas.common.previous": "Previous",
    "saas.common.next": "Next",

    "saas.unit.byte": "B",
    "saas.unit.kb": "KB",
    "saas.unit.mb": "MB",
    "saas.unit.gb": "GB",
    "saas.unit.tb": "TB",
    "saas.unit.unlimited": "Unlimited",
    "saas.unit.perMonth": "per month",
    "saas.unit.perYear": "per year",
    "saas.unit.day": "day",
    "saas.unit.month": "month",
    "saas.unit.year": "year",
  },
};
