// Луғати саҳифаи «Офисҳо»-и dashboard (Phase 4.13).
//
// Ҳамон намунаи `./unitPublic.ts`: барои ҲАР забон луғати ҲАМВОР, ҳамаи
// калидҳо бо префикси `officeSettings.` ва дар се забон АЙНАН якхела.
//
// Калидҳои `officeSettings.blocker.*` АЙНАН рамзҳои
// `services_office.office_publish_blockers`-и backend-ро такрор мекунанд
// (`company_not_active`, `site_not_configured`, `default_locale_title_required`,
// `location_required`, `contact_required`, `coordinates_required`). Матни
// backend ҳеҷ гоҳ ба корбар нишон дода намешавад — танҳо рамз ҳамчун калид.
//
// Калидҳои умумӣ (`common.save`, `locale.tg`, `error.<code>`) ин ҷо ТАКРОР
// намешаванд — онҳо аллакай дар луғати асосии `index.ts` ҳастанд.

import type { Locale } from "./index";

const tg: Record<string, string> = {
  "officeSettings.title": "Офисҳои оммавӣ",
  "officeSettings.subtitle":
    "Суроға, тамос ва соатҳои корӣ, ки дар сайти оммавӣ нишон дода мешаванд.",
  "officeSettings.deniedTitle": "Дастрасӣ маҳдуд аст",
  "officeSettings.deniedText": "Барои дидани ин саҳифа иҷозати public_site.view лозим аст.",
  "officeSettings.loadFailed": "Рӯйхати офисҳо бор нашуд.",
  "officeSettings.loading": "Бор мешавад…",
  "officeSettings.empty": "Ҳанӯз ягон офис сохта нашудааст.",
  "officeSettings.count": "Шумораи офисҳо",

  "officeSettings.action.create": "Офиси нав",
  "officeSettings.action.edit": "Таҳрир",
  "officeSettings.action.delete": "Нест кардан",
  "officeSettings.action.publish": "Нашр кардан",
  "officeSettings.action.unpublish": "Аз нашр гирифтан",
  "officeSettings.action.moveUp": "Ба боло",
  "officeSettings.action.moveDown": "Ба поён",
  "officeSettings.action.save": "Нигоҳ доштан",
  "officeSettings.action.cancel": "Бекор кардан",
  "officeSettings.action.saving": "Нигоҳ дошта истодааст…",

  "officeSettings.status.draft": "Лоиҳа",
  "officeSettings.status.published": "Нашршуда",
  "officeSettings.status.unpublished": "Аз нашр гирифташуда",
  "officeSettings.primaryBadge": "Офиси асосӣ",

  "officeSettings.field.name": "Номи дохилӣ",
  "officeSettings.field.nameHint":
    "Дар сайт нишон дода намешавад — танҳо вақте тарҷума набошад.",
  "officeSettings.field.officeType": "Навъи офис",
  "officeSettings.field.address": "Суроға",
  "officeSettings.field.city": "Шаҳр",
  "officeSettings.field.district": "Ноҳия",
  "officeSettings.field.region": "Вилоят",
  "officeSettings.field.country": "Кишвар",
  "officeSettings.field.postalCode": "Индекси почта",
  "officeSettings.field.latitude": "Арзи ҷуғрофӣ",
  "officeSettings.field.longitude": "Тӯли ҷуғрофӣ",
  "officeSettings.field.phones": "Телефонҳо",
  "officeSettings.field.emails": "Почтаи электронӣ",
  "officeSettings.field.listHint": "Ҳар қимат дар сатри алоҳида.",
  "officeSettings.field.workingHours": "Соатҳои корӣ",
  "officeSettings.field.isPrimary": "Офиси асосӣ",
  "officeSettings.field.isPrimaryHint": "Дар як ширкат танҳо як офиси асосӣ мешавад.",
  "officeSettings.field.showMap": "Координатаро нишон додан",
  "officeSettings.field.showPhones": "Телефонҳоро нишон додан",
  "officeSettings.field.showEmails": "Почтаро нишон додан",
  "officeSettings.field.showWorkingHours": "Соатҳои кориро нишон додан",

  "officeSettings.hours.closed": "Истироҳат",
  "officeSettings.hours.opens": "Аз",
  "officeSettings.hours.closes": "То",

  "officeSettings.translations.title": "Матни оммавӣ",
  "officeSettings.translations.hint":
    "Матни забони пешфарз ҳатмист — бе он офис нашр намешавад.",
  "officeSettings.translations.name": "Номи намоишӣ",
  "officeSettings.translations.addressLine": "Суроға дар ин забон",
  "officeSettings.translations.description": "Тавсиф",
  "officeSettings.translations.directions": "Роҳи расидан",

  "officeSettings.blockers.title": "Барои нашр лозим аст",
  "officeSettings.blocker.company_not_active": "Ширкат фаъол нест.",
  "officeSettings.blocker.site_not_configured": "Сайти оммавӣ ҳанӯз танзим нашудааст.",
  "officeSettings.blocker.default_locale_title_required":
    "Номи намоишӣ дар забони пешфарз лозим аст.",
  "officeSettings.blocker.location_required": "Суроға ё координата лозим аст.",
  "officeSettings.blocker.contact_required": "Ақаллан як телефон ё почта лозим аст.",
  "officeSettings.blocker.coordinates_required":
    "Намоиши харита фаъол аст, вале координата холист.",

  "officeSettings.confirm.delete": "Ин офис нест карда шавад?",
  "officeSettings.confirm.unpublish": "Ин офис аз сайти оммавӣ гирифта шавад?",
  "officeSettings.error.publishedDelete": "Офиси нашршуда аввал бояд аз нашр гирифта шавад.",
  "officeSettings.error.primaryExists": "Офиси асосӣ аллакай мавҷуд аст.",
  "officeSettings.error.stale": "Маълумот аз ҷониби корбари дигар тағйир ёфт. Саҳифа нав шавад.",
};

const ru: Record<string, string> = {
  "officeSettings.title": "Публичные офисы",
  "officeSettings.subtitle": "Адрес, контакты и часы работы, которые видны на публичном сайте.",
  "officeSettings.deniedTitle": "Доступ ограничен",
  "officeSettings.deniedText": "Для просмотра этой страницы нужно право public_site.view.",
  "officeSettings.loadFailed": "Не удалось загрузить список офисов.",
  "officeSettings.loading": "Загрузка…",
  "officeSettings.empty": "Пока не создан ни один офис.",
  "officeSettings.count": "Количество офисов",

  "officeSettings.action.create": "Новый офис",
  "officeSettings.action.edit": "Редактировать",
  "officeSettings.action.delete": "Удалить",
  "officeSettings.action.publish": "Опубликовать",
  "officeSettings.action.unpublish": "Снять с публикации",
  "officeSettings.action.moveUp": "Вверх",
  "officeSettings.action.moveDown": "Вниз",
  "officeSettings.action.save": "Сохранить",
  "officeSettings.action.cancel": "Отмена",
  "officeSettings.action.saving": "Сохранение…",

  "officeSettings.status.draft": "Черновик",
  "officeSettings.status.published": "Опубликован",
  "officeSettings.status.unpublished": "Снят с публикации",
  "officeSettings.primaryBadge": "Главный офис",

  "officeSettings.field.name": "Внутреннее название",
  "officeSettings.field.nameHint": "На сайте не показывается — только если нет перевода.",
  "officeSettings.field.officeType": "Тип офиса",
  "officeSettings.field.address": "Адрес",
  "officeSettings.field.city": "Город",
  "officeSettings.field.district": "Район",
  "officeSettings.field.region": "Область",
  "officeSettings.field.country": "Страна",
  "officeSettings.field.postalCode": "Почтовый индекс",
  "officeSettings.field.latitude": "Широта",
  "officeSettings.field.longitude": "Долгота",
  "officeSettings.field.phones": "Телефоны",
  "officeSettings.field.emails": "Электронная почта",
  "officeSettings.field.listHint": "Каждое значение с новой строки.",
  "officeSettings.field.workingHours": "Часы работы",
  "officeSettings.field.isPrimary": "Главный офис",
  "officeSettings.field.isPrimaryHint": "В компании может быть только один главный офис.",
  "officeSettings.field.showMap": "Показывать координаты",
  "officeSettings.field.showPhones": "Показывать телефоны",
  "officeSettings.field.showEmails": "Показывать почту",
  "officeSettings.field.showWorkingHours": "Показывать часы работы",

  "officeSettings.hours.closed": "Выходной",
  "officeSettings.hours.opens": "С",
  "officeSettings.hours.closes": "До",

  "officeSettings.translations.title": "Публичный текст",
  "officeSettings.translations.hint":
    "Текст на языке по умолчанию обязателен — без него офис не публикуется.",
  "officeSettings.translations.name": "Отображаемое название",
  "officeSettings.translations.addressLine": "Адрес на этом языке",
  "officeSettings.translations.description": "Описание",
  "officeSettings.translations.directions": "Как добраться",

  "officeSettings.blockers.title": "Для публикации нужно",
  "officeSettings.blocker.company_not_active": "Компания неактивна.",
  "officeSettings.blocker.site_not_configured": "Публичный сайт ещё не настроен.",
  "officeSettings.blocker.default_locale_title_required":
    "Нужно отображаемое название на языке по умолчанию.",
  "officeSettings.blocker.location_required": "Нужен адрес или координаты.",
  "officeSettings.blocker.contact_required": "Нужен хотя бы один телефон или почта.",
  "officeSettings.blocker.coordinates_required":
    "Показ карты включён, но координаты не заполнены.",

  "officeSettings.confirm.delete": "Удалить этот офис?",
  "officeSettings.confirm.unpublish": "Снять этот офис с публичного сайта?",
  "officeSettings.error.publishedDelete": "Опубликованный офис сначала нужно снять с публикации.",
  "officeSettings.error.primaryExists": "Главный офис уже существует.",
  "officeSettings.error.stale": "Данные изменил другой пользователь. Обновите страницу.",
};

const en: Record<string, string> = {
  "officeSettings.title": "Public offices",
  "officeSettings.subtitle": "Address, contacts and opening hours shown on the public site.",
  "officeSettings.deniedTitle": "Access restricted",
  "officeSettings.deniedText": "Viewing this page requires the public_site.view permission.",
  "officeSettings.loadFailed": "The office list could not be loaded.",
  "officeSettings.loading": "Loading…",
  "officeSettings.empty": "No office has been created yet.",
  "officeSettings.count": "Number of offices",

  "officeSettings.action.create": "New office",
  "officeSettings.action.edit": "Edit",
  "officeSettings.action.delete": "Delete",
  "officeSettings.action.publish": "Publish",
  "officeSettings.action.unpublish": "Unpublish",
  "officeSettings.action.moveUp": "Move up",
  "officeSettings.action.moveDown": "Move down",
  "officeSettings.action.save": "Save",
  "officeSettings.action.cancel": "Cancel",
  "officeSettings.action.saving": "Saving…",

  "officeSettings.status.draft": "Draft",
  "officeSettings.status.published": "Published",
  "officeSettings.status.unpublished": "Unpublished",
  "officeSettings.primaryBadge": "Head office",

  "officeSettings.field.name": "Internal name",
  "officeSettings.field.nameHint": "Not shown on the site — only used when a translation is missing.",
  "officeSettings.field.officeType": "Office type",
  "officeSettings.field.address": "Address",
  "officeSettings.field.city": "City",
  "officeSettings.field.district": "District",
  "officeSettings.field.region": "Region",
  "officeSettings.field.country": "Country",
  "officeSettings.field.postalCode": "Postal code",
  "officeSettings.field.latitude": "Latitude",
  "officeSettings.field.longitude": "Longitude",
  "officeSettings.field.phones": "Phone numbers",
  "officeSettings.field.emails": "Email addresses",
  "officeSettings.field.listHint": "One value per line.",
  "officeSettings.field.workingHours": "Opening hours",
  "officeSettings.field.isPrimary": "Head office",
  "officeSettings.field.isPrimaryHint": "A company can have only one head office.",
  "officeSettings.field.showMap": "Show coordinates",
  "officeSettings.field.showPhones": "Show phone numbers",
  "officeSettings.field.showEmails": "Show email addresses",
  "officeSettings.field.showWorkingHours": "Show opening hours",

  "officeSettings.hours.closed": "Closed",
  "officeSettings.hours.opens": "From",
  "officeSettings.hours.closes": "To",

  "officeSettings.translations.title": "Public text",
  "officeSettings.translations.hint":
    "The default-language text is required — the office cannot be published without it.",
  "officeSettings.translations.name": "Display name",
  "officeSettings.translations.addressLine": "Address in this language",
  "officeSettings.translations.description": "Description",
  "officeSettings.translations.directions": "How to get there",

  "officeSettings.blockers.title": "Publication requires",
  "officeSettings.blocker.company_not_active": "The company is not active.",
  "officeSettings.blocker.site_not_configured": "The public site is not configured yet.",
  "officeSettings.blocker.default_locale_title_required":
    "A display name in the default language is required.",
  "officeSettings.blocker.location_required": "An address or coordinates are required.",
  "officeSettings.blocker.contact_required": "At least one phone number or email is required.",
  "officeSettings.blocker.coordinates_required":
    "Map display is enabled but the coordinates are empty.",

  "officeSettings.confirm.delete": "Delete this office?",
  "officeSettings.confirm.unpublish": "Remove this office from the public site?",
  "officeSettings.error.publishedDelete": "A published office must be unpublished first.",
  "officeSettings.error.primaryExists": "A head office already exists.",
  "officeSettings.error.stale": "Another user changed the data. Please reload the page.",
};

export const officeSettingsMessages: Record<Locale, Record<string, string>> = { tg, ru, en };
