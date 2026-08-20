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

    // --- Қабули ДАЪВАТ (Phase 19) — саҳифаи ОММАВИИ `/accept-invitation` ---
    //
    // *** ЧАРО ИН МАТН ДАР ҲАМИН NAMESPACE АСТ ***
    // Саҳифаро корбари ҲАНӮЗ НОМАЪЛУМ мекушояд, вале мавзӯи он маҳз узвият
    // аст — ҳамон мавзӯи `saas.members.*`. Ҷудо кардани он ба namespace-и нав
    // ду ҷои соҳибии «даъват»-ро месохт.
    "saas.members.accept.title": "Қабули даъват",
    "saas.members.accept.subtitle":
      "Барои ҳамроҳ шудан ба ширкат ном ва пароли худро нависед.",
    "saas.members.accept.firstName": "Ном",
    "saas.members.accept.lastName": "Насаб",
    "saas.members.accept.password": "Парол",
    "saas.members.accept.passwordConfirm": "Такрори парол",
    // Даъватшуда метавонад ҳисоби МАВҶУДА дошта бошад: он гоҳ сервер парол ва
    // номро умуман нодида мегирад ва танҳо узвияти навро илова мекунад. Матн
    // бояд инро пешакӣ гӯяд, вагарна корбар фикр мекунад, ки пароли ҷориаш
    // иваз шуд.
    "saas.members.accept.passwordHint":
      "Агар шумо аллакай ҳисоби BuildHub дошта бошед, пароли ҷории шумо бетағйир мемонад.",
    "saas.members.accept.submit": "Қабул кардан",
    "saas.members.accept.submitting": "Қабул шуда истодааст…",
    "saas.members.accept.success": "Шумо ба ширкат ҳамроҳ шудед.",
    "saas.members.accept.successHint":
      "Акнун бо почта ва пароли худ ворид шавед — қабули даъват сессия намедиҳад.",
    "saas.members.accept.toLogin": "Ба саҳифаи вуруд",
    // --- ҲОЛАТИ «ҳисоб аллакай ҳаст» ---
    // Backend `409 invitation_account_exists` медиҳад, вақте ки email-и
    // даъватнома ҳисоби мавҷуд дорад. То ин ҷо форма аз чунин одам пароли
    // ҲАТМӢ мепурсид, ва он парол хомӯшона партофта мешуд.
    "saas.members.accept.existing.notice":
      "Ин суроға аллакай ҳисоби BuildHub дорад. Барои қабули даъват парол лозим нест — тугмаро зер кунед ва баъд бо пароли ҲАМЕШАГИИ худ ворид шавед.",
    "saas.members.accept.existing.successHint":
      "Ҳоло бо пароли ҳамешагии худ ворид шавед ва ширкати навро интихоб кунед.",
    "saas.members.accept.error.required": "Ном ва паролро нависед.",
    "saas.members.accept.error.mismatch": "Паролҳо мувофиқ нестанд.",
    "saas.members.accept.error.missingToken":
      "Дар истинод токен нест. Истинодро аз мактуб пурра нусхабардорӣ кунед.",
    "saas.members.accept.error.invitation_invalid":
      "Даъватнома эътибор надорад ё бекор карда шуд. Аз ширкат даъвати нав пурсед.",
    "saas.members.accept.error.invitation_expired":
      "Мӯҳлати даъватнома гузашт. Аз ширкат даъвати нав пурсед.",
    "saas.members.accept.error.plan_limit_reached":
      "Дар плани ширкат ҷои холӣ нест. Ба даъваткунанда хабар диҳед.",
    "saas.members.accept.error.validation_error":
      "Парол талаботро қонеъ намекунад. Пароли дарозтар ва мураккабтар интихоб кунед.",
    "saas.members.accept.error.rate_limited": "Хеле зиёд кӯшиш; чанд дақиқа интизор шавед.",
    "saas.members.accept.error.failed": "Қабул нашуд. Каме дертар аз нав кӯшиш кунед.",

    // --- Танзими 2FA (Phase 19) ---
    //
    // *** ЧАРО ИН БЛОК ЛОЗИМ ШУД ***
    // `apps/super-admin` барои ҲАР дархост TOTP-и тасдиқшударо талаб мекунад,
    // вале ҳеҷ саҳифаи UI сирри TOTP-ро гирифта наметавонист — админи нави
    // платформа танҳо аз `manage.py shell` сабт мешуд.
    "saas.security.twoFactorOn": "Фаъол аст",
    "saas.security.twoFactorOff": "Фаъол нест",
    "saas.security.twoFactorSetup": "Танзими 2FA",
    "saas.security.twoFactorReplace": "Иваз кардани дастгоҳ",
    "saas.security.twoFactorDisable": "Хомӯш кардани 2FA",
    "saas.security.setupIntro":
      "Барномаи authenticator-ро кушоед ва калиди зеринро дастӣ ворид кунед ё истиноди otpauth-ро истифода баред.",
    "saas.security.secret": "Калиди махфӣ (base32)",
    "saas.security.uri": "Истиноди otpauth",
    "saas.security.passwordForReplace": "Пароли ҷорӣ",
    "saas.security.passwordForReplaceHint":
      "Ҳангоми иваз кардани дастгоҳи ФАЪОЛ парол ҳатмист — ҳамон талабе, ки хомӯш кардан дорад.",
    "saas.security.passwordForDisable": "Пароли ҷорӣ",
    "saas.security.start": "Оғози танзим",
    "saas.security.starting": "Оғоз шуда истодааст…",
    "saas.security.code": "Рамзи шашрақама",
    "saas.security.codeHint": "Рамзи ҷориро аз барномаи authenticator нависед.",
    "saas.security.confirm": "Тасдиқ кардан",
    "saas.security.confirming": "Санҷида истодааст…",
    "saas.security.cancel": "Бекор кардан",
    "saas.security.recoveryTitle": "Рамзҳои барқарорсозӣ",
    // Рамзҳо дар база танҳо ҳамчун hash мемонанд — дуюмбора нишон додани онҳо
    // ғайриимкон аст, ва саҳифа бояд инро ошкоро гӯяд.
    "saas.security.recoveryHint":
      "Ин рамзҳо ЯК МАРОТИБА нишон дода мешаванд. Онҳоро дар ҷои бехатар нигоҳ доред — дуюмбора гирифтан мумкин нест.",
    "saas.security.recoveryDone": "Нигоҳ доштам",
    "saas.security.enabled": "2FA фаъол шуд.",
    "saas.security.disabled": "2FA хомӯш шуд.",
    "saas.security.disableWarning":
      "Пас аз хомӯш кардан дастрасии консоли платформа баста мешавад.",
    "saas.security.error.required": "Майдонро пур кунед.",
    "saas.security.error.invalid_credentials": "Парол нодуруст аст.",
    "saas.security.error.otp_invalid": "Рамз нодуруст аст. Рамзи ҶОРИи барномаро нависед.",
    "saas.security.error.mfa_required": "Аввал танзимро оғоз кунед.",
    "saas.security.error.rate_limited": "Хеле зиёд кӯшиш; чанд дақиқа интизор шавед.",
    "saas.security.error.failed": "Амал иҷро нашуд. Каме дертар аз нав кӯшиш кунед.",

    // --- Иваз кардани парол ва бастани сессияҳо (Phase 19) ---
    //
    // *** ЧАРО ИН ДУ БЛОК ЛОЗИМ ШУДАНД ***
    // `POST /auth/password/change/` ва `POST /auth/logout-all/` аз Phase 1 кор
    // мекунанд ва ҳарду СИФР даъваткунанда доштанд. Дар натиҷа корманд
    // паролашро иваз карда наметавонист (маҷбур буд ҷараёни «фаромӯш
    // кардам»-ро аз почта гузарад) ва пас аз гум шудани дастгоҳ ҳеҷ роҳи
    // бастани сессияҳои бегона надошт.
    "saas.security.changePassword": "Иваз кардани парол",
    "saas.security.oldPassword": "Пароли ҷории шумо",
    "saas.security.newPassword": "Пароли нав",
    "saas.security.newPasswordConfirm": "Такрори пароли нав",
    // Сервер пас аз иваз кардан ҲАМАИ сессияҳоро мебандад — корбар бояд инро
    // ПЕШАКӢ бидонад, вагарна баромади ногаҳонӣ ба «система вайрон шуд»
    // монанд мешуд.
    "saas.security.changePasswordHint":
      "Пас аз иваз кардани парол ҳамаи сессияҳо баста мешаванд ва шумо аз нав ворид мешавед.",
    "saas.security.changePasswordSubmit": "Иваз кардан",
    "saas.security.changePasswordDone": "Парол иваз шуд. Аз нав ворид шавед.",
    "saas.security.logoutAll": "Бастани ҳамаи сессияҳо",
    "saas.security.logoutAllHint":
      "Ҳамаи дастгоҳҳо аз ҳисоб мебароянд — ҳамроҳи дастгоҳи ҷории шумо.",
    "saas.security.logoutAllDone": "Ҳамаи сессияҳо баста шуданд.",
    "saas.security.error.invalid_password": "Пароли ҷорӣ нодуруст аст.",
    "saas.security.error.weakPassword":
      "Пароли нав талаботро қонеъ намекунад. Пароли дарозтар ва мураккабтар интихоб кунед.",
    "saas.security.error.mismatch": "Паролҳо мувофиқ нестанд.",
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

    // --- Принятие ПРИГЛАШЕНИЯ (Phase 19) — см. блок `tg` ---
    "saas.members.accept.title": "Принятие приглашения",
    "saas.members.accept.subtitle": "Чтобы присоединиться к компании, укажите имя и пароль.",
    "saas.members.accept.firstName": "Имя",
    "saas.members.accept.lastName": "Фамилия",
    "saas.members.accept.password": "Пароль",
    "saas.members.accept.passwordConfirm": "Повторите пароль",
    "saas.members.accept.passwordHint":
      "Если у вас уже есть учётная запись BuildHub, текущий пароль останется прежним.",
    "saas.members.accept.submit": "Принять",
    "saas.members.accept.submitting": "Принимаем…",
    "saas.members.accept.success": "Вы присоединились к компании.",
    "saas.members.accept.successHint":
      "Теперь войдите со своей почтой и паролем — принятие приглашения не создаёт сессию.",
    "saas.members.accept.toLogin": "На страницу входа",
    "saas.members.accept.existing.notice":
      "У этого адреса уже есть учётная запись BuildHub. Пароль для принятия приглашения не нужен — нажмите кнопку, а затем войдите со своим обычным паролем.",
    "saas.members.accept.existing.successHint":
      "Теперь войдите со своим обычным паролем и выберите новую компанию.",
    "saas.members.accept.error.required": "Укажите имя и пароль.",
    "saas.members.accept.error.mismatch": "Пароли не совпадают.",
    "saas.members.accept.error.missingToken":
      "В ссылке нет токена. Скопируйте ссылку из письма целиком.",
    "saas.members.accept.error.invitation_invalid":
      "Приглашение недействительно или отозвано. Попросите новое приглашение.",
    "saas.members.accept.error.invitation_expired":
      "Срок приглашения истёк. Попросите новое приглашение.",
    "saas.members.accept.error.plan_limit_reached":
      "В плане компании нет свободных мест. Сообщите пригласившему.",
    "saas.members.accept.error.validation_error":
      "Пароль не отвечает требованиям. Выберите более длинный и сложный.",
    "saas.members.accept.error.rate_limited": "Слишком много попыток; подождите несколько минут.",
    "saas.members.accept.error.failed": "Принять не удалось. Повторите чуть позже.",

    // --- Настройка 2FA (Phase 19) — см. блок `tg` ---
    "saas.security.twoFactorOn": "Включено",
    "saas.security.twoFactorOff": "Выключено",
    "saas.security.twoFactorSetup": "Настроить 2FA",
    "saas.security.twoFactorReplace": "Заменить устройство",
    "saas.security.twoFactorDisable": "Выключить 2FA",
    "saas.security.setupIntro":
      "Откройте приложение-аутентификатор и введите ключ вручную либо используйте ссылку otpauth.",
    "saas.security.secret": "Секретный ключ (base32)",
    "saas.security.uri": "Ссылка otpauth",
    "saas.security.passwordForReplace": "Текущий пароль",
    "saas.security.passwordForReplaceHint":
      "При замене АКТИВНОГО устройства пароль обязателен — то же требование, что и при выключении.",
    "saas.security.passwordForDisable": "Текущий пароль",
    "saas.security.start": "Начать настройку",
    "saas.security.starting": "Начинаем…",
    "saas.security.code": "Шестизначный код",
    "saas.security.codeHint": "Введите текущий код из приложения-аутентификатора.",
    "saas.security.confirm": "Подтвердить",
    "saas.security.confirming": "Проверяем…",
    "saas.security.cancel": "Отмена",
    "saas.security.recoveryTitle": "Коды восстановления",
    "saas.security.recoveryHint":
      "Эти коды показываются ОДИН раз. Сохраните их в надёжном месте — получить их снова нельзя.",
    "saas.security.recoveryDone": "Я сохранил",
    "saas.security.enabled": "2FA включено.",
    "saas.security.disabled": "2FA выключено.",
    "saas.security.disableWarning":
      "После выключения доступ к консоли платформы будет закрыт.",
    "saas.security.error.required": "Заполните поле.",
    "saas.security.error.invalid_credentials": "Неверный пароль.",
    "saas.security.error.otp_invalid": "Код неверный. Введите ТЕКУЩИЙ код приложения.",
    "saas.security.error.mfa_required": "Сначала начните настройку.",
    "saas.security.error.rate_limited": "Слишком много попыток; подождите несколько минут.",
    "saas.security.error.failed": "Действие не выполнено. Повторите чуть позже.",

    // --- Смена пароля и закрытие сессий (Phase 19) — см. блок `tg` ---
    "saas.security.changePassword": "Смена пароля",
    "saas.security.oldPassword": "Ваш текущий пароль",
    "saas.security.newPassword": "Новый пароль",
    "saas.security.newPasswordConfirm": "Повторите новый пароль",
    "saas.security.changePasswordHint":
      "После смены пароля все сессии закрываются, и вы войдёте заново.",
    "saas.security.changePasswordSubmit": "Сменить",
    "saas.security.changePasswordDone": "Пароль изменён. Войдите заново.",
    "saas.security.logoutAll": "Закрыть все сессии",
    "saas.security.logoutAllHint":
      "Со всех устройств выполнится выход — включая ваше текущее устройство.",
    "saas.security.logoutAllDone": "Все сессии закрыты.",
    "saas.security.error.invalid_password": "Текущий пароль неверный.",
    "saas.security.error.weakPassword":
      "Новый пароль не отвечает требованиям. Выберите более длинный и сложный.",
    "saas.security.error.mismatch": "Пароли не совпадают.",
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

    // --- Accepting an INVITATION (Phase 19) — see the `tg` block ---
    "saas.members.accept.title": "Accept the invitation",
    "saas.members.accept.subtitle": "Enter your name and a password to join the company.",
    "saas.members.accept.firstName": "First name",
    "saas.members.accept.lastName": "Last name",
    "saas.members.accept.password": "Password",
    "saas.members.accept.passwordConfirm": "Repeat the password",
    "saas.members.accept.passwordHint":
      "If you already have a BuildHub account, your current password stays unchanged.",
    "saas.members.accept.submit": "Accept",
    "saas.members.accept.submitting": "Accepting…",
    "saas.members.accept.success": "You have joined the company.",
    "saas.members.accept.successHint":
      "Now sign in with your email and password — accepting an invitation does not create a session.",
    "saas.members.accept.toLogin": "Go to sign in",
    "saas.members.accept.existing.notice":
      "This address already has a BuildHub account. No password is needed to accept the invitation — press the button, then sign in with your usual password.",
    "saas.members.accept.existing.successHint":
      "Now sign in with your usual password and pick the new company.",
    "saas.members.accept.error.required": "Enter your name and a password.",
    "saas.members.accept.error.mismatch": "The passwords do not match.",
    "saas.members.accept.error.missingToken":
      "The link carries no token. Copy the link from the email in full.",
    "saas.members.accept.error.invitation_invalid":
      "The invitation is invalid or was revoked. Ask for a new one.",
    "saas.members.accept.error.invitation_expired":
      "The invitation has expired. Ask for a new one.",
    "saas.members.accept.error.plan_limit_reached":
      "The company plan has no free seats. Tell the person who invited you.",
    "saas.members.accept.error.validation_error":
      "The password does not meet the requirements. Pick a longer, more complex one.",
    "saas.members.accept.error.rate_limited": "Too many attempts; wait a few minutes.",
    "saas.members.accept.error.failed": "Accepting failed. Try again shortly.",

    // --- 2FA setup (Phase 19) — see the `tg` block ---
    "saas.security.twoFactorOn": "Enabled",
    "saas.security.twoFactorOff": "Disabled",
    "saas.security.twoFactorSetup": "Set up 2FA",
    "saas.security.twoFactorReplace": "Replace the device",
    "saas.security.twoFactorDisable": "Turn 2FA off",
    "saas.security.setupIntro":
      "Open your authenticator app and enter the key below by hand, or use the otpauth link.",
    "saas.security.secret": "Secret key (base32)",
    "saas.security.uri": "otpauth link",
    "saas.security.passwordForReplace": "Current password",
    "saas.security.passwordForReplaceHint":
      "Replacing an ACTIVE device requires the password — the same bar as turning 2FA off.",
    "saas.security.passwordForDisable": "Current password",
    "saas.security.start": "Start the setup",
    "saas.security.starting": "Starting…",
    "saas.security.code": "Six-digit code",
    "saas.security.codeHint": "Type the current code from your authenticator app.",
    "saas.security.confirm": "Confirm",
    "saas.security.confirming": "Checking…",
    "saas.security.cancel": "Cancel",
    "saas.security.recoveryTitle": "Recovery codes",
    "saas.security.recoveryHint":
      "These codes are shown ONCE. Store them somewhere safe — they cannot be shown again.",
    "saas.security.recoveryDone": "I saved them",
    "saas.security.enabled": "2FA is on.",
    "saas.security.disabled": "2FA is off.",
    "saas.security.disableWarning":
      "Once it is off, access to the platform console is closed.",
    "saas.security.error.required": "Fill in the field.",
    "saas.security.error.invalid_credentials": "Wrong password.",
    "saas.security.error.otp_invalid": "The code is wrong. Type the CURRENT code from the app.",
    "saas.security.error.mfa_required": "Start the setup first.",
    "saas.security.error.rate_limited": "Too many attempts; wait a few minutes.",
    "saas.security.error.failed": "The action failed. Try again shortly.",

    // --- Changing the password and closing sessions (Phase 19) — see `tg` ---
    "saas.security.changePassword": "Change the password",
    "saas.security.oldPassword": "Your current password",
    "saas.security.newPassword": "New password",
    "saas.security.newPasswordConfirm": "Repeat the new password",
    "saas.security.changePasswordHint":
      "Changing the password closes every session, and you will sign in again.",
    "saas.security.changePasswordSubmit": "Change",
    "saas.security.changePasswordDone": "The password was changed. Sign in again.",
    "saas.security.logoutAll": "Close every session",
    "saas.security.logoutAllHint":
      "Every device is signed out — including the one you are using now.",
    "saas.security.logoutAllDone": "Every session was closed.",
    "saas.security.error.invalid_password": "The current password is wrong.",
    "saas.security.error.weakPassword":
      "The new password does not meet the requirements. Pick a longer, more complex one.",
    "saas.security.error.mismatch": "The passwords do not match.",
  },
};
