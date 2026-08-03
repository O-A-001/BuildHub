// Луғати саҳифаи «Профили оммавии объект» ва панели bulk (dashboard, Phase 4.5).
//
// Ҳамон намунаи `./websiteSettings.ts` ва namespace-ҳои CRM: барои ҲАР забон
// луғати ҲАМВОР, ҳамаи калидҳо бо префикси `unitPublic.` ва дар се забон
// АЙНАН якхела (тести `i18n.test.ts` parity-ро месанҷад). Модул дар `index.ts`
// бо ҳамон роҳи `websiteSettingsMessages` ба `DICTS` васл мешавад.
//
// Калидҳои умумӣ (`common.save`, `locale.tg`, `error.<code>`) ин ҷо ТАКРОР
// намешаванд — онҳо аллакай дар луғати асосӣ ҳастанд.
//
// Калидҳои `unitPublic.blocker.*` АЙНАН рамзҳои `unit_publish_blockers`-и
// backend-ро такрор мекунанд (`company_inactive`, `site_not_published`,
// `parent_*_not_published`, `unit_not_publishable`, `price_*`,
// `currency_invalid`, `*_not_public`, `default_locale_title`). Матни backend
// ҳеҷ гоҳ ба корбар нишон дода намешавад — танҳо рамз ҳамчун калид.

import type { Locale } from "./index";

const tg: Record<string, string> = {
  // --- сарлавҳа ва дастрасӣ ---
  "unitPublic.title": "Профили оммавии объект",
  "unitPublic.backToUnit": "← Ба объект",
  "unitPublic.deniedTitle": "Дастрасӣ маҳдуд аст",
  "unitPublic.deniedText":
    "Барои дидани ин саҳифа иҷозати units.public_view_config лозим аст.",
  "unitPublic.loadFailed": "Профил бор нашуд.",

  // --- ҳолати нашр ---
  "unitPublic.publicationStatus": "Ҳолати нашр",
  "unitPublic.status.draft": "Лоиҳа",
  "unitPublic.status.published": "Дар каталог",
  "unitPublic.status.unpublished": "Аз каталог гирифташуда",
  "unitPublic.version": "Версия",
  "unitPublic.publishedAt": "Санаи нашр",
  "unitPublic.isPublic": "Дар каталоги оммавӣ",
  "unitPublic.isPublicHint":
    "Ин парчамро танҳо «Нашр кардан»/«Аз нашр гирифтан» иваз мекунад.",

  // --- ҳолати оммавии объект ---
  "unitPublic.publicStatus": "Ҳолати оммавӣ",
  "unitPublic.publicStatus.available": "Дастрас",
  "unitPublic.publicStatus.reserved": "Захира",
  "unitPublic.publicStatus.sold": "Фурӯхта шуд",
  "unitPublic.publicStatus.not_available": "Дастнорас",
  "unitPublic.publicStatus.excluded": "Аз каталог хориҷ",

  // --- амалҳо ---
  "unitPublic.save": "Нигоҳ доштан",
  "unitPublic.saved": "Тағйирот нигоҳ дошта шуд.",
  "unitPublic.preview": "Пешнамоиш",
  // --- Phase 4.6: саҳифаи оммавии тафсилот ---
  "unitPublic.publicPage": "Саҳифаи оммавӣ",
  "unitPublic.publicPageOpen": "Кушодани саҳифаи оммавӣ",
  "unitPublic.publicPageHint":
    "Саҳифа танҳо пас аз нашр дастрас мешавад; то он вақт пешнамоишро истифода баред.",
  "unitPublic.publish": "Нашр кардан",
  "unitPublic.unpublish": "Аз нашр гирифтан",
  "unitPublic.publishedNotice": "Объект ба каталог бароварда шуд.",
  "unitPublic.unpublishedNotice": "Объект аз каталог гирифта шуд.",
  "unitPublic.unpublishConfirm":
    "Объект аз каталоги оммавӣ мебарояд ва аз блоки тавсияшуда хориҷ мешавад. Идома диҳем?",
  "unitPublic.saveFirst": "Аввал тағйиротро нигоҳ доред.",

  // --- монеаҳои нашр ---
  "unitPublic.blockers.title":
    "Нашр имконнопазир аст — аввал инҳоро ислоҳ кунед:",
  "unitPublic.blocker.company_inactive": "Ширкат фаъол нест.",
  "unitPublic.blocker.site_not_published":
    "Сомонаи оммавӣ фаъол ё нашршуда нест.",
  "unitPublic.blocker.parent_project_not_published": "Лоиҳа нашр нашудааст.",
  "unitPublic.blocker.parent_building_not_published": "Бино нашр нашудааст.",
  "unitPublic.blocker.parent_floor_not_published": "Ошёна нашр ё намоён нест.",
  "unitPublic.blocker.unit_not_publishable":
    "Ҳолати объект (лоиҳа/бекоршуда/бойгонӣ) нашрро иҷозат намедиҳад.",
  "unitPublic.blocker.price_invalid": "Нарх нодуруст аст (сифр ё манфӣ).",
  "unitPublic.blocker.price_missing":
    "Нарх гузошта нашудааст, вале намоиши нарх фаъол аст.",
  "unitPublic.blocker.currency_invalid": "Асъори объект нодуруст аст.",
  "unitPublic.blocker.cover_image_not_public": "Сурати муқова оммавӣ нест.",
  "unitPublic.blocker.floor_plan_image_not_public": "Нақшаи ошёна оммавӣ нест.",
  "unitPublic.blocker.default_locale_title":
    "Сарлавҳа барои забони пешфарз холӣ аст.",

  // --- бахшҳо ---
  "unitPublic.section.content": "Мазмун",
  "unitPublic.section.text": "Матни бисёрзабона",
  "unitPublic.section.visibility": "Намоиш дар каталог",
  "unitPublic.section.media": "Медиа",
  "unitPublic.section.features": "Хусусиятҳои оммавӣ",

  // --- майдонҳо ---
  "unitPublic.field.publicSlug": "Slug-и оммавӣ",
  "unitPublic.field.publicSlugLocked": "Баъди нашр slug тағйирнопазир аст.",
  "unitPublic.field.publicTitle": "Сарлавҳаи оммавӣ",
  "unitPublic.field.publicTitleHint": "Fallback барои ҳамаи забонҳо.",
  "unitPublic.field.displayOrder": "Тартиби намоиш",
  "unitPublic.field.isFeatured": "Тавсияшуда",
  "unitPublic.field.shortDescription": "Тавсифи кӯтоҳ",
  "unitPublic.field.coverImage": "Сурати муқова",
  "unitPublic.field.floorPlanImage": "Нақшаи хона",

  // --- медиа ---
  "unitPublic.media.upload": "Файли нав бор кунед",
  "unitPublic.media.none": "Интихоб нашудааст",
  "unitPublic.media.clear": "Тоза кардан",
  "unitPublic.media.hint": "Танҳо файлҳои оммавии ҳамин ширкат қабул мешаванд.",

  // --- парчамҳои намоиш ---
  "unitPublic.show.show_unit_number": "Рақами объект",
  "unitPublic.show.show_price": "Нарх",
  "unitPublic.show.show_price_per_m2": "Нарх барои 1 м²",
  "unitPublic.show.show_status": "Ҳолат",
  "unitPublic.show.show_area": "Масоҳат",
  "unitPublic.show.show_floor": "Ошёна",
  "unitPublic.show.show_project": "Лоиҳа",
  "unitPublic.show.show_building": "Бино",
  "unitPublic.show.show_features": "Хусусиятҳо",

  // --- хусусиятҳо ---
  "unitPublic.features.hint":
    "Хусусиятҳои объект танҳо ҳангоми фаъол будани парчами «Хусусиятҳо» намоён мешаванд.",
  "unitPublic.features.hidden": "Ҳоло хусусиятҳо дар каталог намоён нестанд.",
  "unitPublic.features.empty": "Ин объект хусусият надорад.",

  // --- диалоги версияи кӯҳна ---
  "unitPublic.stale.title": "Сабт тағйир ёфт",
  "unitPublic.stale.text":
    "Профилро корбари дигар тағйир дод. Барои идома саҳифаро аз нав бор кунед.",
  "unitPublic.stale.reload": "Аз нав бор кардан",

  // --- панели bulk ---
  "unitPublic.bulk.title": "Амали оммавии каталог",
  "unitPublic.bulk.selected": "Интихобшуда",
  "unitPublic.bulk.limitExceeded":
    "Аз 500 объект зиёд интихоб шуд — интихобро кам кунед.",
  "unitPublic.bulk.action": "Амал",
  "unitPublic.bulk.action.publish": "Нашр кардан",
  "unitPublic.bulk.action.unpublish": "Аз нашр гирифтан",
  "unitPublic.bulk.action.set_visibility": "Танзими намоиш",
  "unitPublic.bulk.action.set_features": "Танзими хусусиятҳо",
  "unitPublic.bulk.action.clear_featured": "Хориҷ аз тавсияшудаҳо",
  "unitPublic.bulk.previewCount": "Пешнамоиши шумора",
  "unitPublic.bulk.apply": "Иҷро кардан",
  "unitPublic.bulk.requested": "Фиристодашуда",
  "unitPublic.bulk.matched": "Ёфтшуда",
  "unitPublic.bulk.changed": "Тағйирёфта",
  "unitPublic.bulk.previewNote": "Пешнамоиш — ҳеҷ чиз навишта нашуд.",
  "unitPublic.bulk.done": "Амали оммавӣ иҷро шуд.",
  "unitPublic.bulk.errors": "Хатоҳои сатрӣ",
  "unitPublic.bulk.noErrors": "Ҳеҷ сатр хато надод.",
  "unitPublic.bulk.visibilityHint":
    "Танҳо парчамҳои интихобшуда навсозӣ мешаванд.",
  "unitPublic.bulk.valueOn": "Фаъол",
  "unitPublic.bulk.valueOff": "Хомӯш",
  "unitPublic.bulk.pickField": "Парчамро интихоб кунед",
  "unitPublic.bulk.featuresValue": "Намоиши хусусиятҳо",
};

const ru: Record<string, string> = {
  "unitPublic.title": "Публичный профиль объекта",
  "unitPublic.backToUnit": "← К объекту",
  "unitPublic.deniedTitle": "Доступ ограничен",
  "unitPublic.deniedText":
    "Для просмотра страницы нужно право units.public_view_config.",
  "unitPublic.loadFailed": "Профиль не загружен.",

  "unitPublic.publicationStatus": "Статус публикации",
  "unitPublic.status.draft": "Черновик",
  "unitPublic.status.published": "В каталоге",
  "unitPublic.status.unpublished": "Снят с публикации",
  "unitPublic.version": "Версия",
  "unitPublic.publishedAt": "Дата публикации",
  "unitPublic.isPublic": "В публичном каталоге",
  "unitPublic.isPublicHint":
    "Этот флаг меняют только «Опубликовать»/«Снять с публикации».",

  "unitPublic.publicStatus": "Публичный статус",
  "unitPublic.publicStatus.available": "Свободен",
  "unitPublic.publicStatus.reserved": "Резерв",
  "unitPublic.publicStatus.sold": "Продан",
  "unitPublic.publicStatus.not_available": "Недоступен",
  "unitPublic.publicStatus.excluded": "Исключён из каталога",

  "unitPublic.save": "Сохранить",
  "unitPublic.saved": "Изменения сохранены.",
  "unitPublic.preview": "Предпросмотр",
  "unitPublic.publicPage": "Публичная страница",
  "unitPublic.publicPageOpen": "Открыть публичную страницу",
  "unitPublic.publicPageHint":
    "Страница доступна только после публикации; до этого используйте предпросмотр.",
  "unitPublic.publish": "Опубликовать",
  "unitPublic.unpublish": "Снять с публикации",
  "unitPublic.publishedNotice": "Объект добавлен в каталог.",
  "unitPublic.unpublishedNotice": "Объект убран из каталога.",
  "unitPublic.unpublishConfirm":
    "Объект уйдёт из публичного каталога и из блока рекомендованных. Продолжить?",
  "unitPublic.saveFirst": "Сначала сохраните изменения.",

  "unitPublic.blockers.title": "Публикация невозможна — сначала исправьте:",
  "unitPublic.blocker.company_inactive": "Компания неактивна.",
  "unitPublic.blocker.site_not_published":
    "Публичный сайт выключен или не опубликован.",
  "unitPublic.blocker.parent_project_not_published": "Проект не опубликован.",
  "unitPublic.blocker.parent_building_not_published": "Здание не опубликовано.",
  "unitPublic.blocker.parent_floor_not_published":
    "Этаж не опубликован или скрыт.",
  "unitPublic.blocker.unit_not_publishable":
    "Статус объекта (черновик/отменён/архив) не допускает публикацию.",
  "unitPublic.blocker.price_invalid":
    "Некорректная цена (ноль или отрицательная).",
  "unitPublic.blocker.price_missing": "Цена не задана, а показ цены включён.",
  "unitPublic.blocker.currency_invalid": "Некорректная валюта объекта.",
  "unitPublic.blocker.cover_image_not_public": "Обложка не является публичной.",
  "unitPublic.blocker.floor_plan_image_not_public":
    "Планировка не является публичной.",
  "unitPublic.blocker.default_locale_title":
    "Пустой заголовок для языка по умолчанию.",

  "unitPublic.section.content": "Контент",
  "unitPublic.section.text": "Многоязычный текст",
  "unitPublic.section.visibility": "Видимость в каталоге",
  "unitPublic.section.media": "Медиа",
  "unitPublic.section.features": "Публичные характеристики",

  "unitPublic.field.publicSlug": "Публичный slug",
  "unitPublic.field.publicSlugLocked": "После публикации slug неизменяем.",
  "unitPublic.field.publicTitle": "Публичный заголовок",
  "unitPublic.field.publicTitleHint": "Запасной вариант для всех языков.",
  "unitPublic.field.displayOrder": "Порядок показа",
  "unitPublic.field.isFeatured": "Рекомендуемый",
  "unitPublic.field.shortDescription": "Краткое описание",
  "unitPublic.field.coverImage": "Обложка",
  "unitPublic.field.floorPlanImage": "Планировка",

  "unitPublic.media.upload": "Загрузить новый файл",
  "unitPublic.media.none": "Не выбрано",
  "unitPublic.media.clear": "Очистить",
  "unitPublic.media.hint": "Принимаются только публичные файлы этой компании.",

  "unitPublic.show.show_unit_number": "Номер объекта",
  "unitPublic.show.show_price": "Цена",
  "unitPublic.show.show_price_per_m2": "Цена за 1 м²",
  "unitPublic.show.show_status": "Статус",
  "unitPublic.show.show_area": "Площадь",
  "unitPublic.show.show_floor": "Этаж",
  "unitPublic.show.show_project": "Проект",
  "unitPublic.show.show_building": "Здание",
  "unitPublic.show.show_features": "Характеристики",

  "unitPublic.features.hint":
    "Характеристики объекта видны только при включённом флаге «Характеристики».",
  "unitPublic.features.hidden": "Сейчас характеристики в каталоге не видны.",
  "unitPublic.features.empty": "У объекта нет характеристик.",

  "unitPublic.stale.title": "Запись изменена",
  "unitPublic.stale.text":
    "Профиль изменил другой пользователь. Чтобы продолжить, перезагрузите страницу.",
  "unitPublic.stale.reload": "Перезагрузить",

  "unitPublic.bulk.title": "Массовое действие каталога",
  "unitPublic.bulk.selected": "Выбрано",
  "unitPublic.bulk.limitExceeded":
    "Выбрано больше 500 объектов — уменьшите выбор.",
  "unitPublic.bulk.action": "Действие",
  "unitPublic.bulk.action.publish": "Опубликовать",
  "unitPublic.bulk.action.unpublish": "Снять с публикации",
  "unitPublic.bulk.action.set_visibility": "Настроить видимость",
  "unitPublic.bulk.action.set_features": "Настроить характеристики",
  "unitPublic.bulk.action.clear_featured": "Убрать из рекомендованных",
  "unitPublic.bulk.previewCount": "Предпросмотр количества",
  "unitPublic.bulk.apply": "Выполнить",
  "unitPublic.bulk.requested": "Отправлено",
  "unitPublic.bulk.matched": "Найдено",
  "unitPublic.bulk.changed": "Изменено",
  "unitPublic.bulk.previewNote": "Предпросмотр — ничего не записано.",
  "unitPublic.bulk.done": "Массовое действие выполнено.",
  "unitPublic.bulk.errors": "Ошибки по строкам",
  "unitPublic.bulk.noErrors": "Ни одна строка не дала ошибку.",
  "unitPublic.bulk.visibilityHint": "Обновляются только отмеченные флаги.",
  "unitPublic.bulk.valueOn": "Включить",
  "unitPublic.bulk.valueOff": "Выключить",
  "unitPublic.bulk.pickField": "Выберите флаг",
  "unitPublic.bulk.featuresValue": "Показ характеристик",
};

const en: Record<string, string> = {
  "unitPublic.title": "Public unit profile",
  "unitPublic.backToUnit": "← Back to unit",
  "unitPublic.deniedTitle": "Access restricted",
  "unitPublic.deniedText":
    "Viewing this page requires the units.public_view_config permission.",
  "unitPublic.loadFailed": "The profile failed to load.",

  "unitPublic.publicationStatus": "Publication status",
  "unitPublic.status.draft": "Draft",
  "unitPublic.status.published": "In catalog",
  "unitPublic.status.unpublished": "Unpublished",
  "unitPublic.version": "Version",
  "unitPublic.publishedAt": "Published at",
  "unitPublic.isPublic": "In public catalog",
  "unitPublic.isPublicHint": "Only Publish/Unpublish changes this flag.",

  "unitPublic.publicStatus": "Public status",
  "unitPublic.publicStatus.available": "Available",
  "unitPublic.publicStatus.reserved": "Reserved",
  "unitPublic.publicStatus.sold": "Sold",
  "unitPublic.publicStatus.not_available": "Not available",
  "unitPublic.publicStatus.excluded": "Excluded from catalog",

  "unitPublic.save": "Save",
  "unitPublic.saved": "Changes saved.",
  "unitPublic.preview": "Preview",
  "unitPublic.publicPage": "Public page",
  "unitPublic.publicPageOpen": "Open the public page",
  "unitPublic.publicPageHint":
    "The page becomes available only after publishing; use the preview until then.",
  "unitPublic.publish": "Publish",
  "unitPublic.unpublish": "Unpublish",
  "unitPublic.publishedNotice": "The unit was added to the catalog.",
  "unitPublic.unpublishedNotice": "The unit was removed from the catalog.",
  "unitPublic.unpublishConfirm":
    "The unit leaves the public catalog and the featured block. Continue?",
  "unitPublic.saveFirst": "Save your changes first.",

  "unitPublic.blockers.title": "Publishing is blocked — fix these first:",
  "unitPublic.blocker.company_inactive": "The company is inactive.",
  "unitPublic.blocker.site_not_published":
    "The public site is disabled or unpublished.",
  "unitPublic.blocker.parent_project_not_published":
    "The project is not published.",
  "unitPublic.blocker.parent_building_not_published":
    "The building is not published.",
  "unitPublic.blocker.parent_floor_not_published":
    "The floor is not published or hidden.",
  "unitPublic.blocker.unit_not_publishable":
    "The unit status (draft/cancelled/archived) does not allow publishing.",
  "unitPublic.blocker.price_invalid":
    "The price is invalid (zero or negative).",
  "unitPublic.blocker.price_missing":
    "The price is empty while price display is on.",
  "unitPublic.blocker.currency_invalid": "The unit currency is invalid.",
  "unitPublic.blocker.cover_image_not_public": "The cover image is not public.",
  "unitPublic.blocker.floor_plan_image_not_public":
    "The floor plan is not public.",
  "unitPublic.blocker.default_locale_title":
    "The default locale title is empty.",

  "unitPublic.section.content": "Content",
  "unitPublic.section.text": "Localized text",
  "unitPublic.section.visibility": "Catalog visibility",
  "unitPublic.section.media": "Media",
  "unitPublic.section.features": "Public features",

  "unitPublic.field.publicSlug": "Public slug",
  "unitPublic.field.publicSlugLocked": "The slug is immutable once published.",
  "unitPublic.field.publicTitle": "Public title",
  "unitPublic.field.publicTitleHint": "Fallback for every locale.",
  "unitPublic.field.displayOrder": "Display order",
  "unitPublic.field.isFeatured": "Featured",
  "unitPublic.field.shortDescription": "Short description",
  "unitPublic.field.coverImage": "Cover image",
  "unitPublic.field.floorPlanImage": "Floor plan",

  "unitPublic.media.upload": "Upload a new file",
  "unitPublic.media.none": "Not selected",
  "unitPublic.media.clear": "Clear",
  "unitPublic.media.hint": "Only public files of this company are accepted.",

  "unitPublic.show.show_unit_number": "Unit number",
  "unitPublic.show.show_price": "Price",
  "unitPublic.show.show_price_per_m2": "Price per m²",
  "unitPublic.show.show_status": "Status",
  "unitPublic.show.show_area": "Area",
  "unitPublic.show.show_floor": "Floor",
  "unitPublic.show.show_project": "Project",
  "unitPublic.show.show_building": "Building",
  "unitPublic.show.show_features": "Features",

  "unitPublic.features.hint":
    "Unit features appear only while the Features flag is enabled.",
  "unitPublic.features.hidden": "Features are currently hidden in the catalog.",
  "unitPublic.features.empty": "This unit has no features.",

  "unitPublic.stale.title": "Record changed",
  "unitPublic.stale.text":
    "Another user changed this profile. Reload the page to continue.",
  "unitPublic.stale.reload": "Reload",

  "unitPublic.bulk.title": "Catalog bulk action",
  "unitPublic.bulk.selected": "Selected",
  "unitPublic.bulk.limitExceeded":
    "More than 500 units selected — narrow the selection.",
  "unitPublic.bulk.action": "Action",
  "unitPublic.bulk.action.publish": "Publish",
  "unitPublic.bulk.action.unpublish": "Unpublish",
  "unitPublic.bulk.action.set_visibility": "Set visibility",
  "unitPublic.bulk.action.set_features": "Set features",
  "unitPublic.bulk.action.clear_featured": "Clear featured",
  "unitPublic.bulk.previewCount": "Preview count",
  "unitPublic.bulk.apply": "Apply",
  "unitPublic.bulk.requested": "Requested",
  "unitPublic.bulk.matched": "Matched",
  "unitPublic.bulk.changed": "Changed",
  "unitPublic.bulk.previewNote": "Preview — nothing was written.",
  "unitPublic.bulk.done": "The bulk action finished.",
  "unitPublic.bulk.errors": "Row errors",
  "unitPublic.bulk.noErrors": "No row failed.",
  "unitPublic.bulk.visibilityHint": "Only the checked flags are updated.",
  "unitPublic.bulk.valueOn": "On",
  "unitPublic.bulk.valueOff": "Off",
  "unitPublic.bulk.pickField": "Pick a flag",
  "unitPublic.bulk.featuresValue": "Feature display",
};

export const unitPublicMessages: Record<Locale, Record<string, string>> = {
  tg,
  ru,
  en,
};
