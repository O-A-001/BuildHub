// Луғати саҳифаи «Танзимоти сомонаи оммавӣ» (dashboard, Phase 4.1).
//
// Ҳамон намунаи namespace-ҳои CRM (`./crm/*`): барои ҲАР забон луғати ҲАМВОР,
// ҳамаи калидҳо бо префикси `websiteSettings.` ва дар се забон АЙНАН якхела
// (тести parity-и пакет инро месанҷад). Модул дар `index.ts` бо ҳамон роҳи
// `crmMessages` ба `DICTS` васл мешавад.
//
// Калидҳои умумӣ (`common.save`, `success.saved`, `error.<code>`) ин ҷо ТАКРОР
// намешаванд — онҳо аллакай дар луғати асосӣ ҳастанд.

import type { Locale } from "./index";

const tg: Record<string, string> = {
  "websiteSettings.title": "Сомонаи оммавӣ",
  "websiteSettings.hint":
    "Танзимоти сомонаи оммавии ширкат: брендинг, тамос, забонҳо, SEO ва доменҳо.",
  "websiteSettings.deniedTitle": "Дастрасӣ маҳдуд аст",
  "websiteSettings.deniedText": "Барои дидани ин саҳифа иҷозати public_site.view лозим аст.",
  "websiteSettings.readOnly": "Шумо иҷозати тағйир надоред — саҳифа танҳо барои хондан аст.",
  "websiteSettings.loadFailed": "Танзимот бор нашуд.",

  // --- ҳолат ва нашр ---
  "websiteSettings.state": "Ҳолати сомона",
  "websiteSettings.state.draft": "Лоиҳа",
  "websiteSettings.state.ready": "Омода",
  "websiteSettings.state.published": "Нашршуда",
  "websiteSettings.state.unpublished": "Аз нашр гирифташуда",
  "websiteSettings.state.disabled": "Хомӯш",
  "websiteSettings.enabled": "Сомона фаъол аст",
  "websiteSettings.publishedAt": "Санаи нашр",
  "websiteSettings.publish": "Нашр кардан",
  "websiteSettings.unpublish": "Аз нашр гирифтан",
  "websiteSettings.publishConfirm": "Сомона барои ҳама дастрас мешавад. Нашр кунем?",
  "websiteSettings.unpublishConfirm": "Сомона аз дастрасии оммавӣ мебарояд. Идома диҳем?",
  "websiteSettings.publishFailed": "Нашр нашуд — аввал камбудиҳои зеринро ислоҳ кунед:",
  "websiteSettings.published": "Сомона нашр шуд.",
  "websiteSettings.unpublished": "Сомона аз нашр гирифта шуд.",

  // --- брендинг ---
  "websiteSettings.branding": "Брендинг",
  "websiteSettings.siteName": "Номи сомона",
  "websiteSettings.tagline": "Шиор",
  "websiteSettings.colors": "Рангҳо",
  "websiteSettings.color.primary": "Ранги асосӣ",
  "websiteSettings.color.secondary": "Ранги дуюм",
  "websiteSettings.color.accent": "Ранги таъкид",
  "websiteSettings.color.background": "Ранги замина",
  "websiteSettings.color.surface": "Ранги рӯя",
  "websiteSettings.color.text": "Ранги матн",
  "websiteSettings.colorPicker": "интихоби ранг",
  "websiteSettings.fonts": "Фонтҳо",
  "websiteSettings.font.heading": "Фонти сарлавҳа",
  "websiteSettings.font.body": "Фонти матн",
  "websiteSettings.logo": "Логотип",
  "websiteSettings.logoUpload": "Боркунии логотип",
  "websiteSettings.logoNone": "Логотип интихоб нашудааст",
  "websiteSettings.logoClear": "Хориҷ кардани логотип",
  "websiteSettings.logoUploadFailed": "Боркунии логотип ноком шуд.",

  // --- тамос ---
  "websiteSettings.contacts": "Тамос ва суроға",
  "websiteSettings.contact.phone": "Телефон",
  "websiteSettings.contact.email": "Почтаи электронӣ",
  "websiteSettings.contact.whatsapp": "WhatsApp",
  "websiteSettings.contact.telegram": "Telegram",
  "websiteSettings.contact.instagram": "Instagram",
  "websiteSettings.contact.facebook": "Facebook",
  "websiteSettings.contact.youtube": "YouTube",

  // --- забонҳо ---
  "websiteSettings.locales": "Забонҳои сомона",
  "websiteSettings.defaultLocale": "Забони пешфарз",
  "websiteSettings.localeRequired": "Ақаллан як забон бояд фаъол бошад.",

  // --- SEO ---
  "websiteSettings.seo": "SEO (пешфарзҳо)",
  "websiteSettings.seo.title": "Сарлавҳаи SEO",
  "websiteSettings.seo.description": "Тавсифи SEO",
  "websiteSettings.seo.keywords": "Калидвожаҳо",
  "websiteSettings.seo.robotsIndex": "Индексатсия (robots index)",
  "websiteSettings.seo.robotsFollow": "Пайгирии пайвандҳо (robots follow)",

  // --- суроғадиҳӣ ---
  "websiteSettings.addressing": "Суроғаи сомона",
  "websiteSettings.subdomain": "Subdomain",
  "websiteSettings.pathSlug": "Slug-и роҳ",
  "websiteSettings.fullUrl": "URL-и пурра",

  // --- доменҳо ---
  "websiteSettings.domains": "Доменҳо",
  "websiteSettings.domain.add": "Иловаи домен",
  "websiteSettings.domain.name": "Домен",
  "websiteSettings.domain.type": "Навъ",
  "websiteSettings.domain.state": "Ҳолат",
  "websiteSettings.domain.primary": "Асосӣ",
  "websiteSettings.domain.verify": "Тасдиқ кардан",
  "websiteSettings.domain.empty": "Ҳанӯз ягон домен нест.",
  "websiteSettings.domain.status.pending": "Дар интизорӣ",
  "websiteSettings.domain.status.verified": "Тасдиқшуда",
  "websiteSettings.domain.status.active": "Фаъол",
  "websiteSettings.domain.status.failed": "Ноком",
  "websiteSettings.domain.status.disabled": "Хомӯш",
  "websiteSettings.domain.type.subdomain": "Subdomain",
  "websiteSettings.domain.type.path": "Роҳ (path)",
  "websiteSettings.domain.type.custom": "Домени худӣ",

  // --- тасдиқи DNS ва ҳолати воқеии TLS ---
  "websiteSettings.domain.tls": "TLS",
  "websiteSettings.domain.tls.unknown": "Санҷида нашуд",
  "websiteSettings.domain.tls.ok": "Сертификат дуруст",
  "websiteSettings.domain.tls.invalid": "Сертификат нодуруст",
  "websiteSettings.domain.tls.unreachable": "Дастнорас",
  "websiteSettings.domain.reason.txt_missing": "Сабти TXT ёфт нашуд",
  "websiteSettings.domain.reason.txt_mismatch": "Қимати сабти TXT рост намеояд",
  "websiteSettings.domain.reason.domain_not_found": "Домен дар DNS вуҷуд надорад",
  "websiteSettings.domain.reason.dns_timeout": "DNS ҷавоб надод (timeout)",
  "websiteSettings.domain.reason.dns_error": "Хатои DNS",
  "websiteSettings.domain.reason.resolver_unavailable": "Санҷиши DNS дастрас нест",
  "websiteSettings.domain.reason.not_applicable": "Барои ин навъ DNS лозим нест",
  "websiteSettings.domain.activate": "Фаъол кардан",
  "websiteSettings.domain.activateWarning":
    "Диққат: платформа сертификати TLS-ро ХУДКОР насб намекунад. Пеш аз фаъол кардан боварӣ ҳосил кунед, ки маъмури сервер `server_name` ва сертификатро танзим кардааст — вагарна домен дар браузер кушода намешавад.",
  "websiteSettings.domain.dnsTitle": "Танзими DNS",
  "websiteSettings.domain.dnsHint":
    "Ин сабтҳоро дар зонаи DNS-и домени худ созед. Тасдиқ вақте мегузарад, ки сервер сабти TXT-ро аз берун бихонад.",
  "websiteSettings.domain.dns.txtStep": "1) Сабти тасдиқи моликият:",
  "websiteSettings.domain.dns.targetStep": "2) Сабти равонасозии трафик:",
  "websiteSettings.domain.dns.recordType": "Навъи сабт",
  "websiteSettings.domain.dns.recordName": "Ном",
  "websiteSettings.domain.dns.recordValue": "Қимат",
  "websiteSettings.domain.dns.apexWarning":
    "Ин домени решагӣ (apex) аст: CNAME дар он аз рӯи стандарт иҷозат нест. Ба ҷои он сабти A (ё ALIAS/ANAME-и провайдери шумо) бо суроғаи IP-и платформа лозим аст — онро аз маъмури сервер гиред.",
  "websiteSettings.domain.dns.propagationHint":
    "Сабти нав дарҳол паҳн намешавад — вобаста ба TTL то якчанд соат вақт мегирад. Платформа худаш даврӣ такрор месанҷад.",
  "websiteSettings.domain.lastChecked": "Охирин санҷиш",
  "websiteSettings.domain.notChecked": "Ҳанӯз санҷида нашудааст.",

  // --- навигатсия ---
  "websiteSettings.navigation": "Навигатсияи сомона",
  "websiteSettings.nav.empty": "Бандҳои навигатсия нестанд.",
  "websiteSettings.nav.moveUp": "Ба боло",
  "websiteSettings.nav.moveDown": "Ба поён",
  "websiteSettings.nav.show": "Нишон додан",
  "websiteSettings.nav.hide": "Пинҳон кардан",
  "websiteSettings.nav.hidden": "Пинҳон",
  "websiteSettings.nav.visible": "Намоён",

  // --- ихтилофи версия (409) ---
  "websiteSettings.stale.title": "Маълумот кӯҳна шуд",
  "websiteSettings.stale.text":
    "Танзимотро корбари дигар тағйир дод. Маълумоти навро бор кунед ва амалро такрор кунед.",
  "websiteSettings.stale.reload": "Аз нав бор кардан",
};

const ru: Record<string, string> = {
  "websiteSettings.title": "Публичный сайт",
  "websiteSettings.hint":
    "Настройки публичного сайта компании: брендинг, контакты, языки, SEO и домены.",
  "websiteSettings.deniedTitle": "Доступ ограничен",
  "websiteSettings.deniedText": "Для просмотра этой страницы нужно право public_site.view.",
  "websiteSettings.readOnly": "У вас нет права на изменение — страница только для чтения.",
  "websiteSettings.loadFailed": "Не удалось загрузить настройки.",

  "websiteSettings.state": "Состояние сайта",
  "websiteSettings.state.draft": "Черновик",
  "websiteSettings.state.ready": "Готов",
  "websiteSettings.state.published": "Опубликован",
  "websiteSettings.state.unpublished": "Снят с публикации",
  "websiteSettings.state.disabled": "Выключен",
  "websiteSettings.enabled": "Сайт включён",
  "websiteSettings.publishedAt": "Дата публикации",
  "websiteSettings.publish": "Опубликовать",
  "websiteSettings.unpublish": "Снять с публикации",
  "websiteSettings.publishConfirm": "Сайт станет доступен всем. Опубликовать?",
  "websiteSettings.unpublishConfirm": "Сайт перестанет быть публичным. Продолжить?",
  "websiteSettings.publishFailed": "Публикация не удалась — сначала исправьте следующее:",
  "websiteSettings.published": "Сайт опубликован.",
  "websiteSettings.unpublished": "Сайт снят с публикации.",

  "websiteSettings.branding": "Брендинг",
  "websiteSettings.siteName": "Название сайта",
  "websiteSettings.tagline": "Слоган",
  "websiteSettings.colors": "Цвета",
  "websiteSettings.color.primary": "Основной цвет",
  "websiteSettings.color.secondary": "Вторичный цвет",
  "websiteSettings.color.accent": "Акцентный цвет",
  "websiteSettings.color.background": "Цвет фона",
  "websiteSettings.color.surface": "Цвет поверхности",
  "websiteSettings.color.text": "Цвет текста",
  "websiteSettings.colorPicker": "выбор цвета",
  "websiteSettings.fonts": "Шрифты",
  "websiteSettings.font.heading": "Шрифт заголовков",
  "websiteSettings.font.body": "Шрифт текста",
  "websiteSettings.logo": "Логотип",
  "websiteSettings.logoUpload": "Загрузка логотипа",
  "websiteSettings.logoNone": "Логотип не выбран",
  "websiteSettings.logoClear": "Убрать логотип",
  "websiteSettings.logoUploadFailed": "Не удалось загрузить логотип.",

  "websiteSettings.contacts": "Контакты и адрес",
  "websiteSettings.contact.phone": "Телефон",
  "websiteSettings.contact.email": "Эл. почта",
  "websiteSettings.contact.whatsapp": "WhatsApp",
  "websiteSettings.contact.telegram": "Telegram",
  "websiteSettings.contact.instagram": "Instagram",
  "websiteSettings.contact.facebook": "Facebook",
  "websiteSettings.contact.youtube": "YouTube",

  "websiteSettings.locales": "Языки сайта",
  "websiteSettings.defaultLocale": "Язык по умолчанию",
  "websiteSettings.localeRequired": "Должен быть включён хотя бы один язык.",

  "websiteSettings.seo": "SEO (значения по умолчанию)",
  "websiteSettings.seo.title": "SEO-заголовок",
  "websiteSettings.seo.description": "SEO-описание",
  "websiteSettings.seo.keywords": "Ключевые слова",
  "websiteSettings.seo.robotsIndex": "Индексация (robots index)",
  "websiteSettings.seo.robotsFollow": "Переход по ссылкам (robots follow)",

  "websiteSettings.addressing": "Адрес сайта",
  "websiteSettings.subdomain": "Субдомен",
  "websiteSettings.pathSlug": "Slug пути",
  "websiteSettings.fullUrl": "Полный URL",

  "websiteSettings.domains": "Домены",
  "websiteSettings.domain.add": "Добавить домен",
  "websiteSettings.domain.name": "Домен",
  "websiteSettings.domain.type": "Тип",
  "websiteSettings.domain.state": "Статус",
  "websiteSettings.domain.primary": "Основной",
  "websiteSettings.domain.verify": "Подтвердить",
  "websiteSettings.domain.empty": "Доменов пока нет.",
  "websiteSettings.domain.status.pending": "Ожидание",
  "websiteSettings.domain.status.verified": "Подтверждён",
  "websiteSettings.domain.status.active": "Активен",
  "websiteSettings.domain.status.failed": "Ошибка",
  "websiteSettings.domain.status.disabled": "Выключен",
  "websiteSettings.domain.type.subdomain": "Субдомен",
  "websiteSettings.domain.type.path": "Путь (path)",
  "websiteSettings.domain.type.custom": "Собственный домен",

  // --- подтверждение через DNS и реальное состояние TLS ---
  "websiteSettings.domain.tls": "TLS",
  "websiteSettings.domain.tls.unknown": "Не проверялось",
  "websiteSettings.domain.tls.ok": "Сертификат действителен",
  "websiteSettings.domain.tls.invalid": "Сертификат недействителен",
  "websiteSettings.domain.tls.unreachable": "Недоступен",
  "websiteSettings.domain.reason.txt_missing": "TXT-запись не найдена",
  "websiteSettings.domain.reason.txt_mismatch": "Значение TXT-записи не совпадает",
  "websiteSettings.domain.reason.domain_not_found": "Домен не существует в DNS",
  "websiteSettings.domain.reason.dns_timeout": "DNS не ответил (таймаут)",
  "websiteSettings.domain.reason.dns_error": "Ошибка DNS",
  "websiteSettings.domain.reason.resolver_unavailable": "Проверка DNS недоступна",
  "websiteSettings.domain.reason.not_applicable": "Для этого типа DNS не нужен",
  "websiteSettings.domain.activate": "Активировать",
  "websiteSettings.domain.activateWarning":
    "Внимание: платформа НЕ выпускает TLS-сертификат автоматически. Перед активацией убедитесь, что администратор сервера настроил `server_name` и сертификат — иначе домен не откроется в браузере.",
  "websiteSettings.domain.dnsTitle": "Настройка DNS",
  "websiteSettings.domain.dnsHint":
    "Создайте эти записи в DNS-зоне своего домена. Подтверждение пройдёт, когда сервер прочитает TXT-запись извне.",
  "websiteSettings.domain.dns.txtStep": "1) Запись подтверждения владения:",
  "websiteSettings.domain.dns.targetStep": "2) Запись маршрутизации трафика:",
  "websiteSettings.domain.dns.recordType": "Тип записи",
  "websiteSettings.domain.dns.recordName": "Имя",
  "websiteSettings.domain.dns.recordValue": "Значение",
  "websiteSettings.domain.dns.apexWarning":
    "Это корневой домен (apex): CNAME на нём запрещён стандартом. Вместо него нужна запись A (или ALIAS/ANAME вашего провайдера) с IP-адресом платформы — запросите его у администратора сервера.",
  "websiteSettings.domain.dns.propagationHint":
    "Новая запись распространяется не мгновенно — в зависимости от TTL это может занять несколько часов. Платформа периодически перепроверяет сама.",
  "websiteSettings.domain.lastChecked": "Последняя проверка",
  "websiteSettings.domain.notChecked": "Ещё не проверялось.",

  "websiteSettings.navigation": "Навигация сайта",
  "websiteSettings.nav.empty": "Пунктов навигации нет.",
  "websiteSettings.nav.moveUp": "Вверх",
  "websiteSettings.nav.moveDown": "Вниз",
  "websiteSettings.nav.show": "Показать",
  "websiteSettings.nav.hide": "Скрыть",
  "websiteSettings.nav.hidden": "Скрыт",
  "websiteSettings.nav.visible": "Виден",

  "websiteSettings.stale.title": "Данные устарели",
  "websiteSettings.stale.text":
    "Настройки изменил другой пользователь. Загрузите свежие данные и повторите действие.",
  "websiteSettings.stale.reload": "Перезагрузить",
};

const en: Record<string, string> = {
  "websiteSettings.title": "Public website",
  "websiteSettings.hint":
    "Company public website settings: branding, contacts, languages, SEO and domains.",
  "websiteSettings.deniedTitle": "Access restricted",
  "websiteSettings.deniedText": "The public_site.view permission is required to see this page.",
  "websiteSettings.readOnly": "You cannot make changes — the page is read-only.",
  "websiteSettings.loadFailed": "Failed to load the settings.",

  "websiteSettings.state": "Site state",
  "websiteSettings.state.draft": "Draft",
  "websiteSettings.state.ready": "Ready",
  "websiteSettings.state.published": "Published",
  "websiteSettings.state.unpublished": "Unpublished",
  "websiteSettings.state.disabled": "Disabled",
  "websiteSettings.enabled": "Site is enabled",
  "websiteSettings.publishedAt": "Published at",
  "websiteSettings.publish": "Publish",
  "websiteSettings.unpublish": "Unpublish",
  "websiteSettings.publishConfirm": "The site will become visible to everyone. Publish?",
  "websiteSettings.unpublishConfirm": "The site will no longer be public. Continue?",
  "websiteSettings.publishFailed": "Publish failed — fix the following first:",
  "websiteSettings.published": "The site has been published.",
  "websiteSettings.unpublished": "The site has been unpublished.",

  "websiteSettings.branding": "Branding",
  "websiteSettings.siteName": "Site name",
  "websiteSettings.tagline": "Tagline",
  "websiteSettings.colors": "Colors",
  "websiteSettings.color.primary": "Primary color",
  "websiteSettings.color.secondary": "Secondary color",
  "websiteSettings.color.accent": "Accent color",
  "websiteSettings.color.background": "Background color",
  "websiteSettings.color.surface": "Surface color",
  "websiteSettings.color.text": "Text color",
  "websiteSettings.colorPicker": "color picker",
  "websiteSettings.fonts": "Fonts",
  "websiteSettings.font.heading": "Heading font",
  "websiteSettings.font.body": "Body font",
  "websiteSettings.logo": "Logo",
  "websiteSettings.logoUpload": "Upload logo",
  "websiteSettings.logoNone": "No logo selected",
  "websiteSettings.logoClear": "Remove logo",
  "websiteSettings.logoUploadFailed": "Logo upload failed.",

  "websiteSettings.contacts": "Contacts and address",
  "websiteSettings.contact.phone": "Phone",
  "websiteSettings.contact.email": "Email",
  "websiteSettings.contact.whatsapp": "WhatsApp",
  "websiteSettings.contact.telegram": "Telegram",
  "websiteSettings.contact.instagram": "Instagram",
  "websiteSettings.contact.facebook": "Facebook",
  "websiteSettings.contact.youtube": "YouTube",

  "websiteSettings.locales": "Site languages",
  "websiteSettings.defaultLocale": "Default language",
  "websiteSettings.localeRequired": "At least one language must be enabled.",

  "websiteSettings.seo": "SEO defaults",
  "websiteSettings.seo.title": "SEO title",
  "websiteSettings.seo.description": "SEO description",
  "websiteSettings.seo.keywords": "Keywords",
  "websiteSettings.seo.robotsIndex": "Indexing (robots index)",
  "websiteSettings.seo.robotsFollow": "Follow links (robots follow)",

  "websiteSettings.addressing": "Site address",
  "websiteSettings.subdomain": "Subdomain",
  "websiteSettings.pathSlug": "Path slug",
  "websiteSettings.fullUrl": "Full URL",

  "websiteSettings.domains": "Domains",
  "websiteSettings.domain.add": "Add domain",
  "websiteSettings.domain.name": "Domain",
  "websiteSettings.domain.type": "Type",
  "websiteSettings.domain.state": "Status",
  "websiteSettings.domain.primary": "Primary",
  "websiteSettings.domain.verify": "Verify",
  "websiteSettings.domain.empty": "No domains yet.",
  "websiteSettings.domain.status.pending": "Pending",
  "websiteSettings.domain.status.verified": "Verified",
  "websiteSettings.domain.status.active": "Active",
  "websiteSettings.domain.status.failed": "Failed",
  "websiteSettings.domain.status.disabled": "Disabled",
  "websiteSettings.domain.type.subdomain": "Subdomain",
  "websiteSettings.domain.type.path": "Path",
  "websiteSettings.domain.type.custom": "Custom domain",

  // --- DNS verification and the real TLS state ---
  "websiteSettings.domain.tls": "TLS",
  "websiteSettings.domain.tls.unknown": "Not checked",
  "websiteSettings.domain.tls.ok": "Valid certificate",
  "websiteSettings.domain.tls.invalid": "Invalid certificate",
  "websiteSettings.domain.tls.unreachable": "Unreachable",
  "websiteSettings.domain.reason.txt_missing": "TXT record not found",
  "websiteSettings.domain.reason.txt_mismatch": "TXT record value does not match",
  "websiteSettings.domain.reason.domain_not_found": "Domain does not exist in DNS",
  "websiteSettings.domain.reason.dns_timeout": "DNS did not answer (timeout)",
  "websiteSettings.domain.reason.dns_error": "DNS error",
  "websiteSettings.domain.reason.resolver_unavailable": "DNS check unavailable",
  "websiteSettings.domain.reason.not_applicable": "DNS is not needed for this type",
  "websiteSettings.domain.activate": "Activate",
  "websiteSettings.domain.activateWarning":
    "Warning: the platform does NOT issue a TLS certificate automatically. Before activating, make sure the server administrator has configured `server_name` and a certificate — otherwise the domain will not open in a browser.",
  "websiteSettings.domain.dnsTitle": "DNS setup",
  "websiteSettings.domain.dnsHint":
    "Create these records in your domain's DNS zone. Verification passes once the server reads the TXT record from the outside.",
  "websiteSettings.domain.dns.txtStep": "1) Ownership verification record:",
  "websiteSettings.domain.dns.targetStep": "2) Traffic routing record:",
  "websiteSettings.domain.dns.recordType": "Record type",
  "websiteSettings.domain.dns.recordName": "Name",
  "websiteSettings.domain.dns.recordValue": "Value",
  "websiteSettings.domain.dns.apexWarning":
    "This is an apex (root) domain: a CNAME on it is forbidden by the standard. Use an A record instead (or your provider's ALIAS/ANAME) with the platform IP address — ask the server administrator for it.",
  "websiteSettings.domain.dns.propagationHint":
    "A new record does not propagate instantly — depending on the TTL it can take several hours. The platform re-checks periodically on its own.",
  "websiteSettings.domain.lastChecked": "Last check",
  "websiteSettings.domain.notChecked": "Not checked yet.",

  "websiteSettings.navigation": "Site navigation",
  "websiteSettings.nav.empty": "No navigation items.",
  "websiteSettings.nav.moveUp": "Move up",
  "websiteSettings.nav.moveDown": "Move down",
  "websiteSettings.nav.show": "Show",
  "websiteSettings.nav.hide": "Hide",
  "websiteSettings.nav.hidden": "Hidden",
  "websiteSettings.nav.visible": "Visible",

  "websiteSettings.stale.title": "The data is out of date",
  "websiteSettings.stale.text":
    "Another user changed the settings. Reload the fresh data and repeat the action.",
  "websiteSettings.stale.reload": "Reload",
};

/**
 * Луғати ҳамвори саҳифаи танзимоти сомона барои ҳар се забон — ба `DICTS`-и
 * `index.ts` бо spread васл мешавад (ҳамон роҳи `crmMessages`).
 */
export const websiteSettingsMessages: Record<Locale, Record<string, string>> = { tg, ru, en };
