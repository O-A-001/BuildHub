// Ширкатҳо: рӯйхат, филтрҳо, шаш табу амалиёти боздоштан/барқарор кардан.
//
// Ин файл ду гурӯҳи enum-ро низ соҳибӣ мекунад:
//   `platform.companyStatus.*`      <- `Company.Status`;
//   `platform.subscriptionStatus.*` <- `Subscription.Status`.
// Ҳарду тавассути `platformStatusLabel(locale, "companyStatus", code)` хонда
// мешаванд ва рамзи номаълум ХУДИ рамзро бармегардонад — саҳифа намешиканад,
// вале коди хом ҳамчун «ҳақиқати ҳадди ақал» дида мешавад.

import type { PlatformNamespace } from "./types";

export const companies: PlatformNamespace = {
  tg: {
    // --- рӯйхат ---
    "platform.companies.title": "Ширкатҳо",
    "platform.companies.subtitle": "Ҳамаи tenant-ҳои платформа",
    "platform.companies.searchLabel": "Ҷустуҷӯ",
    "platform.companies.searchPlaceholder": "Ном, slug ё почта",
    "platform.companies.filter.status": "Ҳолат",
    "platform.companies.filter.plan": "План",
    "platform.companies.filter.country": "Кишвар",
    "platform.companies.filter.createdFrom": "Сохта шуд аз",
    "platform.companies.filter.createdTo": "Сохта шуд то",
    "platform.companies.filter.trial": "Танҳо санҷишӣ",
    "platform.companies.filter.suspended": "Танҳо боздошта",

    // --- сутунҳо ---
    "platform.companies.column.name": "Ном",
    "platform.companies.column.slug": "Slug",
    "platform.companies.column.status": "Ҳолат",
    "platform.companies.column.owner": "Соҳиб",
    "platform.companies.column.plan": "План",
    "platform.companies.column.subscription": "Обуна",
    "platform.companies.column.trialEndsAt": "Санҷишӣ то",
    "platform.companies.column.users": "Корбарон",
    "platform.companies.column.projects": "Лоиҳаҳо",
    "platform.companies.column.createdAt": "Сохта шуд",
    "platform.companies.column.lastActivity": "Фаъолияти охирин",
    "platform.companies.noOwner": "Соҳиб нест",
    "platform.companies.noSubscription": "Обуна нест",

    // --- тафсилот: табҳо ---
    "platform.company.tab.overview": "Умумӣ",
    "platform.company.tab.subscription": "Обуна",
    "platform.company.tab.usage": "Истифода",
    "platform.company.tab.users": "Корбарон",
    "platform.company.tab.security": "Амният",
    "platform.company.tab.audit": "Аудит",
    "platform.company.tab.actions": "Амалиёт",

    // --- бахши «Умумӣ» ---
    "platform.company.field.name": "Ном",
    "platform.company.field.legalName": "Номи ҳуқуқӣ",
    "platform.company.field.slug": "Slug",
    "platform.company.field.status": "Ҳолат",
    "platform.company.field.email": "Почта",
    "platform.company.field.phone": "Телефон",
    "platform.company.field.country": "Кишвар",
    "platform.company.field.baseCurrency": "Асъори асосӣ",
    "platform.company.field.timezone": "Минтақаи вақт",
    "platform.company.field.createdAt": "Сохта шуд",

    // --- бахши «Обуна» ---
    "platform.company.subscription.plan": "План",
    "platform.company.subscription.planName": "Номи план",
    "platform.company.subscription.status": "Ҳолат",
    "platform.company.subscription.startsAt": "Оғоз",
    "platform.company.subscription.endsAt": "Анҷом",
    "platform.company.subscription.trialEndsAt": "Санҷишӣ то",
    "platform.company.subscription.cancelAtPeriodEnd": "Дар охири давра бекор мешавад",

    // --- бахши «Истифода» ---
    "platform.company.usage.users": "Корбарон",
    "platform.company.usage.projects": "Лоиҳаҳо",
    "platform.company.usage.units": "Объектҳо",
    "platform.company.usage.storage_bytes": "Захира",

    // --- бахши «Корбарон» ---
    "platform.company.users.email": "Почта",
    "platform.company.users.status": "Ҳолат",
    "platform.company.users.memberType": "Навъ",
    "platform.company.users.jobTitle": "Вазифа",
    "platform.company.users.joinedAt": "Ҳамроҳ шуд",
    "platform.company.users.truncated": "То 50 сатри охирин нишон дода мешавад.",

    // --- бахши «Амният» ---
    "platform.company.security.membersTotal": "Аъзоён",
    "platform.company.security.mfaEnabled": "Бо 2FA",
    "platform.company.security.activeSessions": "Сессияҳои фаъол",
    "platform.company.security.suspensionHistory": "Таърихи боздоштан",
    "platform.company.security.noHistory": "Ширкат ҳеҷ гоҳ боздошта нашудааст.",

    // --- бахши «Аудит» ---
    "platform.company.audit.action": "Амал",
    "platform.company.audit.severity": "Дараҷа",
    "platform.company.audit.entity": "Объект",
    "platform.company.audit.occurredAt": "Вақт",
    "platform.company.audit.truncated": "То 20 рӯйдоди охирин нишон дода мешавад.",

    // --- бахши «Амалиёт» ---
    "platform.company.actions.title": "Амалиёти хатарнок",
    "platform.company.actions.warning":
      "Боздоштан тамоми API-и ин ширкатро мебандад. Ҳеҷ маълумот ҳазф намешавад.",
    "platform.company.actions.suspend": "Боздоштан",
    "platform.company.actions.reactivate": "Барқарор кардан",
    "platform.company.actions.suspendTitle": "Боздоштани ширкат",
    "platform.company.actions.reactivateTitle": "Барқарор кардани ширкат",
    "platform.company.actions.suspendSuccess": "Ширкат боздошта шуд.",
    "platform.company.actions.reactivateSuccess": "Ширкат барқарор карда шуд.",
    "platform.company.actions.alreadySuspended": "Ширкат аллакай боздошта аст.",
    "platform.company.actions.notSuspended": "Ширкат боздошта нест.",

    // --- enum: ҳолати ширкат ---
    "platform.companyStatus.pending": "Дар интизор",
    "platform.companyStatus.active": "Фаъол",
    "platform.companyStatus.suspended": "Боздошта",
    "platform.companyStatus.archived": "Дар бойгонӣ",

    // --- enum: ҳолати обуна ---
    "platform.subscriptionStatus.trial": "Санҷишӣ",
    "platform.subscriptionStatus.active": "Фаъол",
    "platform.subscriptionStatus.past_due": "Пул наомад",
    "platform.subscriptionStatus.grace_period": "Давраи имтиёз",
    "platform.subscriptionStatus.suspended": "Боздошта",
    "platform.subscriptionStatus.cancelled": "Бекоршуда",
    "platform.subscriptionStatus.expired": "Мӯҳлат гузашт",

    // --- enum: амали таърих ---
    "platform.suspensionAction.suspended": "Боздошта шуд",
    "platform.suspensionAction.reactivated": "Барқарор карда шуд",
  },

  ru: {
    "platform.companies.title": "Компании",
    "platform.companies.subtitle": "Все арендаторы платформы",
    "platform.companies.searchLabel": "Поиск",
    "platform.companies.searchPlaceholder": "Название, slug или почта",
    "platform.companies.filter.status": "Статус",
    "platform.companies.filter.plan": "План",
    "platform.companies.filter.country": "Страна",
    "platform.companies.filter.createdFrom": "Создано с",
    "platform.companies.filter.createdTo": "Создано по",
    "platform.companies.filter.trial": "Только пробные",
    "platform.companies.filter.suspended": "Только приостановленные",

    "platform.companies.column.name": "Название",
    "platform.companies.column.slug": "Slug",
    "platform.companies.column.status": "Статус",
    "platform.companies.column.owner": "Владелец",
    "platform.companies.column.plan": "План",
    "platform.companies.column.subscription": "Подписка",
    "platform.companies.column.trialEndsAt": "Пробный до",
    "platform.companies.column.users": "Пользователи",
    "platform.companies.column.projects": "Проекты",
    "platform.companies.column.createdAt": "Создано",
    "platform.companies.column.lastActivity": "Последняя активность",
    "platform.companies.noOwner": "Нет владельца",
    "platform.companies.noSubscription": "Нет подписки",

    "platform.company.tab.overview": "Общее",
    "platform.company.tab.subscription": "Подписка",
    "platform.company.tab.usage": "Использование",
    "platform.company.tab.users": "Пользователи",
    "platform.company.tab.security": "Безопасность",
    "platform.company.tab.audit": "Аудит",
    "platform.company.tab.actions": "Действия",

    "platform.company.field.name": "Название",
    "platform.company.field.legalName": "Юридическое название",
    "platform.company.field.slug": "Slug",
    "platform.company.field.status": "Статус",
    "platform.company.field.email": "Почта",
    "platform.company.field.phone": "Телефон",
    "platform.company.field.country": "Страна",
    "platform.company.field.baseCurrency": "Базовая валюта",
    "platform.company.field.timezone": "Часовой пояс",
    "platform.company.field.createdAt": "Создано",

    "platform.company.subscription.plan": "План",
    "platform.company.subscription.planName": "Название плана",
    "platform.company.subscription.status": "Статус",
    "platform.company.subscription.startsAt": "Начало",
    "platform.company.subscription.endsAt": "Окончание",
    "platform.company.subscription.trialEndsAt": "Пробный до",
    "platform.company.subscription.cancelAtPeriodEnd": "Отменяется в конце периода",

    "platform.company.usage.users": "Пользователи",
    "platform.company.usage.projects": "Проекты",
    "platform.company.usage.units": "Объекты",
    "platform.company.usage.storage_bytes": "Хранилище",

    "platform.company.users.email": "Почта",
    "platform.company.users.status": "Статус",
    "platform.company.users.memberType": "Тип",
    "platform.company.users.jobTitle": "Должность",
    "platform.company.users.joinedAt": "Присоединился",
    "platform.company.users.truncated": "Показаны до 50 последних записей.",

    "platform.company.security.membersTotal": "Участники",
    "platform.company.security.mfaEnabled": "С 2FA",
    "platform.company.security.activeSessions": "Активные сессии",
    "platform.company.security.suspensionHistory": "История приостановок",
    "platform.company.security.noHistory": "Компания никогда не приостанавливалась.",

    "platform.company.audit.action": "Действие",
    "platform.company.audit.severity": "Уровень",
    "platform.company.audit.entity": "Объект",
    "platform.company.audit.occurredAt": "Время",
    "platform.company.audit.truncated": "Показаны до 20 последних событий.",

    "platform.company.actions.title": "Опасные действия",
    "platform.company.actions.warning":
      "Приостановка закрывает весь API этой компании. Данные не удаляются.",
    "platform.company.actions.suspend": "Приостановить",
    "platform.company.actions.reactivate": "Восстановить",
    "platform.company.actions.suspendTitle": "Приостановка компании",
    "platform.company.actions.reactivateTitle": "Восстановление компании",
    "platform.company.actions.suspendSuccess": "Компания приостановлена.",
    "platform.company.actions.reactivateSuccess": "Компания восстановлена.",
    "platform.company.actions.alreadySuspended": "Компания уже приостановлена.",
    "platform.company.actions.notSuspended": "Компания не приостановлена.",

    "platform.companyStatus.pending": "Ожидает",
    "platform.companyStatus.active": "Активна",
    "platform.companyStatus.suspended": "Приостановлена",
    "platform.companyStatus.archived": "В архиве",

    "platform.subscriptionStatus.trial": "Пробная",
    "platform.subscriptionStatus.active": "Активна",
    "platform.subscriptionStatus.past_due": "Просрочена",
    "platform.subscriptionStatus.grace_period": "Льготный период",
    "platform.subscriptionStatus.suspended": "Приостановлена",
    "platform.subscriptionStatus.cancelled": "Отменена",
    "platform.subscriptionStatus.expired": "Истекла",

    "platform.suspensionAction.suspended": "Приостановлена",
    "platform.suspensionAction.reactivated": "Восстановлена",
  },

  en: {
    "platform.companies.title": "Companies",
    "platform.companies.subtitle": "Every tenant on the platform",
    "platform.companies.searchLabel": "Search",
    "platform.companies.searchPlaceholder": "Name, slug or email",
    "platform.companies.filter.status": "Status",
    "platform.companies.filter.plan": "Plan",
    "platform.companies.filter.country": "Country",
    "platform.companies.filter.createdFrom": "Created from",
    "platform.companies.filter.createdTo": "Created to",
    "platform.companies.filter.trial": "Trial only",
    "platform.companies.filter.suspended": "Suspended only",

    "platform.companies.column.name": "Name",
    "platform.companies.column.slug": "Slug",
    "platform.companies.column.status": "Status",
    "platform.companies.column.owner": "Owner",
    "platform.companies.column.plan": "Plan",
    "platform.companies.column.subscription": "Subscription",
    "platform.companies.column.trialEndsAt": "Trial ends",
    "platform.companies.column.users": "Users",
    "platform.companies.column.projects": "Projects",
    "platform.companies.column.createdAt": "Created",
    "platform.companies.column.lastActivity": "Last activity",
    "platform.companies.noOwner": "No owner",
    "platform.companies.noSubscription": "No subscription",

    "platform.company.tab.overview": "Overview",
    "platform.company.tab.subscription": "Subscription",
    "platform.company.tab.usage": "Usage",
    "platform.company.tab.users": "Users",
    "platform.company.tab.security": "Security",
    "platform.company.tab.audit": "Audit",
    "platform.company.tab.actions": "Actions",

    "platform.company.field.name": "Name",
    "platform.company.field.legalName": "Legal name",
    "platform.company.field.slug": "Slug",
    "platform.company.field.status": "Status",
    "platform.company.field.email": "Email",
    "platform.company.field.phone": "Phone",
    "platform.company.field.country": "Country",
    "platform.company.field.baseCurrency": "Base currency",
    "platform.company.field.timezone": "Timezone",
    "platform.company.field.createdAt": "Created",

    "platform.company.subscription.plan": "Plan",
    "platform.company.subscription.planName": "Plan name",
    "platform.company.subscription.status": "Status",
    "platform.company.subscription.startsAt": "Starts",
    "platform.company.subscription.endsAt": "Ends",
    "platform.company.subscription.trialEndsAt": "Trial ends",
    "platform.company.subscription.cancelAtPeriodEnd": "Cancels at period end",

    "platform.company.usage.users": "Users",
    "platform.company.usage.projects": "Projects",
    "platform.company.usage.units": "Units",
    "platform.company.usage.storage_bytes": "Storage",

    "platform.company.users.email": "Email",
    "platform.company.users.status": "Status",
    "platform.company.users.memberType": "Type",
    "platform.company.users.jobTitle": "Job title",
    "platform.company.users.joinedAt": "Joined",
    "platform.company.users.truncated": "Up to the 50 most recent rows are shown.",

    "platform.company.security.membersTotal": "Members",
    "platform.company.security.mfaEnabled": "With 2FA",
    "platform.company.security.activeSessions": "Active sessions",
    "platform.company.security.suspensionHistory": "Suspension history",
    "platform.company.security.noHistory": "This company has never been suspended.",

    "platform.company.audit.action": "Action",
    "platform.company.audit.severity": "Severity",
    "platform.company.audit.entity": "Entity",
    "platform.company.audit.occurredAt": "Time",
    "platform.company.audit.truncated": "Up to the 20 most recent events are shown.",

    "platform.company.actions.title": "Dangerous actions",
    "platform.company.actions.warning":
      "Suspending closes the entire API for this company. No data is deleted.",
    "platform.company.actions.suspend": "Suspend",
    "platform.company.actions.reactivate": "Reactivate",
    "platform.company.actions.suspendTitle": "Suspend the company",
    "platform.company.actions.reactivateTitle": "Reactivate the company",
    "platform.company.actions.suspendSuccess": "The company was suspended.",
    "platform.company.actions.reactivateSuccess": "The company was reactivated.",
    "platform.company.actions.alreadySuspended": "The company is already suspended.",
    "platform.company.actions.notSuspended": "The company is not suspended.",

    "platform.companyStatus.pending": "Pending",
    "platform.companyStatus.active": "Active",
    "platform.companyStatus.suspended": "Suspended",
    "platform.companyStatus.archived": "Archived",

    "platform.subscriptionStatus.trial": "Trial",
    "platform.subscriptionStatus.active": "Active",
    "platform.subscriptionStatus.past_due": "Past due",
    "platform.subscriptionStatus.grace_period": "Grace period",
    "platform.subscriptionStatus.suspended": "Suspended",
    "platform.subscriptionStatus.cancelled": "Cancelled",
    "platform.subscriptionStatus.expired": "Expired",

    "platform.suspensionAction.suspended": "Suspended",
    "platform.suspensionAction.reactivated": "Reactivated",
  },
};
