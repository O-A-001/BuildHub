// Матни ТАНЗИМОТИ ШИРКАТ, АЪЗОЁН ва АМНИЯТ (Phase 11).
//
// *** ЧАРО ЯК NAMESPACE БАРОИ СЕ САҲИФА ***
// `/settings/company`, `/settings/company/members` ва
// `/settings/company/security` як бахши ягона мебошанд ва матни онҳо ба ҳам
// мегузарад («ширкат», «аъзо», «нақш»). Се namespace-и хурд се ҷадвали
// `NAMESPACE_PREFIXES` ва се ҷои эҳтимолии бархӯрд месохт.
//
// *** ЧАРО ҲОЛАТИ УЗВИЯТ ИН ҶОСТ, НА ДАР `@buildhub/i18n`-и умумӣ ***
// Дар пакет аллакай `enumLabel(locale, "membershipStatus", …)` вуҷуд дорад ва
// саҳифаи кӯҳнаи `/members` онро истифода мебарад. Вале модули SaaS қоидаи
// ХУДРО дорад: ҳар матни он бо `saas.` сар мешавад ва аз ҷадвали ягонаи
// модул меояд (тести parity маҳз ҳаминро талаб мекунад). Такрор ошкор аст ва
// қасдан: сарҳади модул аз сарфаи чанд сатр муҳимтар аст.

import type { SaasNamespace } from "./types";

export const company: SaasNamespace = {
  tg: {
    // --- саҳифаи решагии танзимот ---
    "saas.company.settingsTitle": "Танзимот",
    "saas.company.settingsSubtitle": "Ширкат, обуна, дастрасӣ ва пардохт дар як ҷо.",

    // --- профили ширкат ---
    "saas.company.title": "Танзимоти ширкат",
    "saas.company.subtitle": "Маълумоти асосӣ, минтақа ва брендинги ширкат.",
    "saas.company.section.general": "Маълумоти асосӣ",
    "saas.company.section.regional": "Минтақа ва забон",
    "saas.company.section.branding": "Брендинг",
    "saas.company.field.name": "Номи ширкат",
    "saas.company.field.legalName": "Номи ҳуқуқӣ",
    "saas.company.field.slug": "Суроғаи корфазо",
    "saas.company.field.registrationNumber": "Рақами бақайдгирӣ",
    "saas.company.field.taxNumber": "РМА (ИНН)",
    "saas.company.field.phone": "Телефон",
    "saas.company.field.email": "Почтаи электронӣ",
    "saas.company.field.website": "Вебсайт",
    "saas.company.field.timezone": "Минтақаи вақт",
    "saas.company.field.currency": "Асъори асосӣ",
    "saas.company.field.language": "Забони пешфарз",
    "saas.company.field.status": "Ҳолати ширкат",
    "saas.company.hint.slug": "Суроға пас аз бақайдгирӣ иваз намешавад.",
    "saas.company.hint.branding":
      "Логотип ва рангҳо дар бахши «Сайти оммавӣ» танзим карда мешаванд.",
    "saas.company.brandingLink": "Ба танзимоти сайт гузаштан",
    "saas.company.saved": "Тағйирот нигоҳ дошта шуд.",

    // --- аъзоён ---
    "saas.members.title": "Аъзоёни ширкат",
    "saas.members.subtitle": "Даъват, нақш ва дастрасии ҳамкорон.",
    "saas.members.caption": "Рӯйхати аъзоёни ширкат",
    "saas.members.column.user": "Корбар",
    "saas.members.column.roles": "Нақшҳо",
    "saas.members.column.status": "Ҳолат",
    "saas.members.column.joined": "Санаи ҳамроҳшавӣ",
    "saas.members.column.actions": "Амалҳо",
    "saas.members.noRoles": "Нақш нест",
    "saas.members.action.invite": "Даъват кардан",
    "saas.members.action.changeRoles": "Иваз кардани нақш",
    "saas.members.action.suspend": "Ғайрифаъол кардан",
    "saas.members.action.activate": "Фаъол кардан",
    "saas.members.action.revoke": "Хориҷ кардан",
    "saas.members.invite.title": "Даъвати ҳамкори нав",
    "saas.members.invite.email": "Почтаи электронӣ",
    "saas.members.invite.roles": "Нақшҳо",
    "saas.members.invite.sent": "Даъватнома фиристода шуд.",
    "saas.members.roles.title": "Нақшҳои аъзо",
    "saas.members.roles.hint": "Ақаллан як нақш интихоб кунед.",
    "saas.members.confirm.suspend": "Дастрасии ин аъзо муваққатан баста мешавад.",
    "saas.members.confirm.activate": "Дастрасии ин аъзо барқарор мешавад.",
    "saas.members.confirm.revoke": "Аъзо аз ширкат хориҷ карда мешавад.",
    // Ҳимояи §15 — паёми ФАҲМО ба ҷои коди хом.
    "saas.members.error.lastOwner":
      "Ин ягона соҳиби фаъоли ширкат аст — аввал ба каси дигар нақши «Соҳиб» диҳед.",
    "saas.members.error.rolesRefused": "Ин нақшҳоро додан иҷозат дода нашуд:",
    "saas.members.error.emailNotVerified":
      "Аввал почтаи худро тасдиқ кунед — то он даъват баста аст.",
    "saas.members.ownerBadge": "Соҳиб",
    "saas.members.self": "Шумо",
    // ЧАРО тугмаи «худро owner кун» умуман НЕСТ — ниг. `members/page.tsx`.
    "saas.members.ownerHint": "Нақши «Соҳиб»-ро танҳо соҳиби дигар дода метавонад.",

    "saas.memberStatus.invited": "Даъватшуда",
    "saas.memberStatus.active": "Фаъол",
    "saas.memberStatus.suspended": "Ғайрифаъол",
    "saas.memberStatus.left": "Рафтааст",
    "saas.memberStatus.revoked": "Хориҷшуда",

    // --- амният ---
    "saas.security.title": "Амният",
    "saas.security.subtitle": "Тасдиқи дуқадама ва сессияҳои ширкат.",
    "saas.security.twoFactor": "Тасдиқи дуқадама (2FA)",
    "saas.security.twoFactorHint":
      "2FA дар профили ҳар корбар алоҳида фаъол мешавад; сиёсати ҳатмии сатҳи ширкат ҳанӯз нест.",
    "saas.security.sessions": "Сессияҳо",
    "saas.security.sessionsHint":
      "Рӯйхати сессияҳои фаъол ҳанӯз аз сервер дастрас нест — танҳо баромад аз ҳисоби ҷорӣ имконпазир аст.",
    "saas.security.emailVerified": "Почта тасдиқ шудааст",
    "saas.security.emailNotVerified": "Почта тасдиқ нашудааст",
    "saas.security.readOnly": "Танҳо барои маълумот",
  },

  ru: {
    "saas.company.settingsTitle": "Настройки",
    "saas.company.settingsSubtitle": "Компания, подписка, доступ и оплата в одном месте.",

    "saas.company.title": "Настройки компании",
    "saas.company.subtitle": "Основные данные, регион и брендинг компании.",
    "saas.company.section.general": "Основные данные",
    "saas.company.section.regional": "Регион и язык",
    "saas.company.section.branding": "Брендинг",
    "saas.company.field.name": "Название компании",
    "saas.company.field.legalName": "Юридическое название",
    "saas.company.field.slug": "Адрес пространства",
    "saas.company.field.registrationNumber": "Регистрационный номер",
    "saas.company.field.taxNumber": "ИНН",
    "saas.company.field.phone": "Телефон",
    "saas.company.field.email": "Электронная почта",
    "saas.company.field.website": "Веб-сайт",
    "saas.company.field.timezone": "Часовой пояс",
    "saas.company.field.currency": "Основная валюта",
    "saas.company.field.language": "Язык по умолчанию",
    "saas.company.field.status": "Статус компании",
    "saas.company.hint.slug": "Адрес не меняется после регистрации.",
    "saas.company.hint.branding": "Логотип и цвета настраиваются в разделе «Публичный сайт».",
    "saas.company.brandingLink": "Перейти к настройкам сайта",
    "saas.company.saved": "Изменения сохранены.",

    "saas.members.title": "Сотрудники компании",
    "saas.members.subtitle": "Приглашения, роли и доступ коллег.",
    "saas.members.caption": "Список сотрудников компании",
    "saas.members.column.user": "Пользователь",
    "saas.members.column.roles": "Роли",
    "saas.members.column.status": "Статус",
    "saas.members.column.joined": "Дата присоединения",
    "saas.members.column.actions": "Действия",
    "saas.members.noRoles": "Ролей нет",
    "saas.members.action.invite": "Пригласить",
    "saas.members.action.changeRoles": "Изменить роли",
    "saas.members.action.suspend": "Деактивировать",
    "saas.members.action.activate": "Активировать",
    "saas.members.action.revoke": "Исключить",
    "saas.members.invite.title": "Приглашение нового сотрудника",
    "saas.members.invite.email": "Электронная почта",
    "saas.members.invite.roles": "Роли",
    "saas.members.invite.sent": "Приглашение отправлено.",
    "saas.members.roles.title": "Роли сотрудника",
    "saas.members.roles.hint": "Выберите хотя бы одну роль.",
    "saas.members.confirm.suspend": "Доступ этого сотрудника будет временно закрыт.",
    "saas.members.confirm.activate": "Доступ этого сотрудника будет восстановлен.",
    "saas.members.confirm.revoke": "Сотрудник будет исключён из компании.",
    "saas.members.error.lastOwner":
      "Это единственный активный владелец — сначала назначьте роль «Владелец» другому сотруднику.",
    "saas.members.error.rolesRefused": "Эти роли назначить не разрешено:",
    "saas.members.error.emailNotVerified":
      "Сначала подтвердите свою почту — до этого приглашения недоступны.",
    "saas.members.ownerBadge": "Владелец",
    "saas.members.self": "Вы",
    "saas.members.ownerHint": "Роль «Владелец» может выдать только другой владелец.",

    "saas.memberStatus.invited": "Приглашён",
    "saas.memberStatus.active": "Активен",
    "saas.memberStatus.suspended": "Деактивирован",
    "saas.memberStatus.left": "Покинул",
    "saas.memberStatus.revoked": "Исключён",

    "saas.security.title": "Безопасность",
    "saas.security.subtitle": "Двухфакторное подтверждение и сессии компании.",
    "saas.security.twoFactor": "Двухфакторное подтверждение (2FA)",
    "saas.security.twoFactorHint":
      "2FA включается в профиле каждого пользователя; обязательной политики уровня компании пока нет.",
    "saas.security.sessions": "Сессии",
    "saas.security.sessionsHint":
      "Список активных сессий пока недоступен на сервере — возможен только выход из текущей учётной записи.",
    "saas.security.emailVerified": "Почта подтверждена",
    "saas.security.emailNotVerified": "Почта не подтверждена",
    "saas.security.readOnly": "Только для информации",
  },

  en: {
    "saas.company.settingsTitle": "Settings",
    "saas.company.settingsSubtitle": "Company, subscription, access and billing in one place.",

    "saas.company.title": "Company settings",
    "saas.company.subtitle": "Core details, region and branding.",
    "saas.company.section.general": "Core details",
    "saas.company.section.regional": "Region and language",
    "saas.company.section.branding": "Branding",
    "saas.company.field.name": "Company name",
    "saas.company.field.legalName": "Legal name",
    "saas.company.field.slug": "Workspace address",
    "saas.company.field.registrationNumber": "Registration number",
    "saas.company.field.taxNumber": "Tax number",
    "saas.company.field.phone": "Phone",
    "saas.company.field.email": "Email",
    "saas.company.field.website": "Website",
    "saas.company.field.timezone": "Time zone",
    "saas.company.field.currency": "Base currency",
    "saas.company.field.language": "Default language",
    "saas.company.field.status": "Company status",
    "saas.company.hint.slug": "The address cannot be changed after signup.",
    "saas.company.hint.branding": "Logo and colours are configured in the Public website section.",
    "saas.company.brandingLink": "Go to website settings",
    "saas.company.saved": "Changes saved.",

    "saas.members.title": "Company members",
    "saas.members.subtitle": "Invitations, roles and colleague access.",
    "saas.members.caption": "List of company members",
    "saas.members.column.user": "User",
    "saas.members.column.roles": "Roles",
    "saas.members.column.status": "Status",
    "saas.members.column.joined": "Joined",
    "saas.members.column.actions": "Actions",
    "saas.members.noRoles": "No roles",
    "saas.members.action.invite": "Invite",
    "saas.members.action.changeRoles": "Change roles",
    "saas.members.action.suspend": "Suspend",
    "saas.members.action.activate": "Activate",
    "saas.members.action.revoke": "Remove",
    "saas.members.invite.title": "Invite a new colleague",
    "saas.members.invite.email": "Email",
    "saas.members.invite.roles": "Roles",
    "saas.members.invite.sent": "Invitation sent.",
    "saas.members.roles.title": "Member roles",
    "saas.members.roles.hint": "Pick at least one role.",
    "saas.members.confirm.suspend": "This member's access will be temporarily closed.",
    "saas.members.confirm.activate": "This member's access will be restored.",
    "saas.members.confirm.revoke": "The member will be removed from the company.",
    "saas.members.error.lastOwner":
      "This is the only active owner — grant the Owner role to somebody else first.",
    "saas.members.error.rolesRefused": "These roles could not be granted:",
    "saas.members.error.emailNotVerified":
      "Confirm your email first — invitations stay locked until then.",
    "saas.members.ownerBadge": "Owner",
    "saas.members.self": "You",
    "saas.members.ownerHint": "Only another owner can grant the Owner role.",

    "saas.memberStatus.invited": "Invited",
    "saas.memberStatus.active": "Active",
    "saas.memberStatus.suspended": "Suspended",
    "saas.memberStatus.left": "Left",
    "saas.memberStatus.revoked": "Removed",

    "saas.security.title": "Security",
    "saas.security.subtitle": "Two-factor confirmation and company sessions.",
    "saas.security.twoFactor": "Two-factor authentication (2FA)",
    "saas.security.twoFactorHint":
      "2FA is enabled per user profile; there is no company-wide policy yet.",
    "saas.security.sessions": "Sessions",
    "saas.security.sessionsHint":
      "The active session list is not available from the server yet — only signing out of the current account is possible.",
    "saas.security.emailVerified": "Email confirmed",
    "saas.security.emailNotVerified": "Email not confirmed",
    "saas.security.readOnly": "Information only",
  },
};
