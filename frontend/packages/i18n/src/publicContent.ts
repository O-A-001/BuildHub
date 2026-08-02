// Луғати саҳифаи «Мазмуни сайти оммавӣ» дар dashboard (Phase 4.12).
//
// Ҳамон намунаи `./unitPublic.ts`: барои ҲАР забон луғати ҲАМВОР, ҳамаи
// калидҳо бо префикси `publicContent.` ва дар се забон АЙНАН якхела (тести
// parity инро месанҷад). Модул дар `index.ts` бо ҳамон роҳи
// `unitPublicMessages` ба `DICTS` васл мешавад — сатри васл дар қадами
// orchestrator аст (файли муштарак).
//
// Калидҳои умумӣ (`common.save`, `locale.tg`, `error.<code>`) ин ҷо ТАКРОР
// намешаванд — онҳо аллакай дар луғати асосӣ ҳастанд.
//
// `publicContent.blocker.*` АЙНАН рамзҳои `services_content.publish_blockers`
// -и backend-ро такрор мекунанд. Матни backend ҳеҷ гоҳ ба корбар нишон дода
// намешавад — танҳо рамз ҳамчун калид.

import type { Locale } from "./index";

const tg: Record<string, string> = {
  "publicContent.title": "Мазмуни сайти оммавӣ",
  "publicContent.subtitle": "Хабар, блог, FAQ, аксия, баннер ва саҳифаҳои статикӣ.",
  "publicContent.deniedTitle": "Дастрасӣ маҳдуд аст",
  "publicContent.deniedText": "Барои ин саҳифа иҷозати public_site.view лозим аст.",
  "publicContent.loadFailed": "Мазмун бор нашуд.",

  // --- навъҳо ---
  "publicContent.type.news": "Хабарҳо",
  "publicContent.type.blog": "Блог",
  "publicContent.type.faq": "FAQ",
  "publicContent.type.promotion": "Аксияҳо",
  "publicContent.type.banner": "Баннерҳо",
  "publicContent.type.page": "Саҳифаҳои статикӣ",

  // --- ҳолат ---
  "publicContent.status": "Ҳолат",
  "publicContent.status.draft": "Лоиҳа",
  "publicContent.status.published": "Нашршуда",
  "publicContent.status.unpublished": "Аз нашр гирифташуда",

  // --- амалҳо ---
  "publicContent.action.create": "Сохтани мазмун",
  "publicContent.action.edit": "Таҳрир",
  "publicContent.action.delete": "Ба бойгонӣ",
  "publicContent.action.publish": "Нашр кардан",
  "publicContent.action.unpublish": "Аз нашр гирифтан",
  "publicContent.action.preview": "Пешнамоиш",
  "publicContent.action.reorder": "Тартиб",
  "publicContent.action.moveUp": "Ба боло",
  "publicContent.action.moveDown": "Ба поён",

  // --- майдонҳо ---
  "publicContent.field.slug": "Slug",
  "publicContent.field.slugHint": "Пас аз нашр иваз намешавад.",
  "publicContent.field.category": "Рубрика",
  "publicContent.field.displayOrder": "Тартиб",
  "publicContent.field.isFeatured": "Тавсияшуда",
  "publicContent.field.coverImage": "Расми муқова",
  "publicContent.field.ogImage": "Расми OpenGraph",
  "publicContent.field.publishAt": "Нашр аз",
  "publicContent.field.unpublishAt": "Гирифтан аз",
  "publicContent.field.promoStartsAt": "Оғози аксия",
  "publicContent.field.promoEndsAt": "Охири аксия",
  "publicContent.field.promoBadge": "Нишонаи аксия",
  "publicContent.field.bannerPlacement": "Ҷойгиршавии баннер",
  "publicContent.field.bannerLinkUrl": "Пайванди баннер",
  "publicContent.field.title": "Сарлавҳа",
  "publicContent.field.summary": "Тавсифи кӯтоҳ",
  "publicContent.field.body": "Матни асосӣ",
  "publicContent.field.seoTitle": "SEO-сарлавҳа",
  "publicContent.field.seoDescription": "SEO-тавсиф",
  "publicContent.field.ctaLabel": "Матни тугма",
  "publicContent.field.ctaUrl": "Пайванди тугма",
  "publicContent.field.imageAlt": "Матни алтернативии расм",

  // --- ҷойгиршавии баннер ---
  "publicContent.placement.home_top": "Саҳифаи асосӣ, боло",
  "publicContent.placement.home_bottom": "Саҳифаи асосӣ, поён",
  "publicContent.placement.catalog_top": "Каталог, боло",
  "publicContent.placement.sidebar": "Сутуни канорӣ",

  // --- тарҷумаҳо ---
  "publicContent.translations": "Тарҷумаҳо",
  "publicContent.translations.hint": "Локали пешфарз барои нашр ҳатмист.",

  // --- ҷадвал ---
  "publicContent.schedule": "Ҷадвали нашр",
  "publicContent.schedule.hint": "Вақти гузашта дар давраи наздиктарин иҷро мешавад.",

  // --- монеаҳои нашр (рамзҳои backend) ---
  "publicContent.blockers": "Монеаҳои нашр",
  "publicContent.blocker.company_not_active": "Ширкат фаъол нест",
  "publicContent.blocker.site_not_published": "Сайти оммавӣ нашр нашудааст",
  "publicContent.blocker.feature_disabled": "Ин бахши сайт хомӯш аст",
  "publicContent.blocker.slug_reserved": "Slug бо route-и мавҷуда бархӯрд мекунад",
  "publicContent.blocker.default_translation_required": "Тарҷумаи локали пешфарз нест",
  "publicContent.blocker.title_required": "Сарлавҳа холӣ аст",
  "publicContent.blocker.body_required": "Матни асосӣ холӣ аст",
  "publicContent.blocker.banner_placement_required": "Ҷойгиршавии баннер интихоб нашуд",
  "publicContent.blocker.banner_image_required": "Баннер расм надорад",
  "publicContent.blocker.cover_image_not_public": "Расми муқова оммавӣ нест",
  "publicContent.blocker.cover_image_wrong_tenant": "Расми муқова аз ширкати дигар аст",
  "publicContent.blocker.og_image_not_public": "Расми OpenGraph оммавӣ нест",
  "publicContent.blocker.og_image_wrong_tenant": "Расми OpenGraph аз ширкати дигар аст",

  // --- ҳолатҳои рӯйхат ---
  "publicContent.empty.title": "Ҳанӯз мазмун нест",
  "publicContent.empty.text": "Аввалин хабар ё саҳифаро созед.",
  "publicContent.saved": "Нигоҳ дошта шуд",
  "publicContent.published": "Нашр шуд",
  "publicContent.unpublished": "Аз нашр гирифта шуд",
  "publicContent.previewCopied": "Пайванди пешнамоиш нусхабардорӣ шуд",
  "publicContent.confirmDelete": "Ин мазмунро ба бойгонӣ мефиристед?",
};

const ru: Record<string, string> = {
  "publicContent.title": "Контент публичного сайта",
  "publicContent.subtitle": "Новости, блог, FAQ, акции, баннеры и статические страницы.",
  "publicContent.deniedTitle": "Доступ ограничен",
  "publicContent.deniedText": "Для этой страницы нужно право public_site.view.",
  "publicContent.loadFailed": "Не удалось загрузить контент.",

  "publicContent.type.news": "Новости",
  "publicContent.type.blog": "Блог",
  "publicContent.type.faq": "FAQ",
  "publicContent.type.promotion": "Акции",
  "publicContent.type.banner": "Баннеры",
  "publicContent.type.page": "Статические страницы",

  "publicContent.status": "Статус",
  "publicContent.status.draft": "Черновик",
  "publicContent.status.published": "Опубликовано",
  "publicContent.status.unpublished": "Снято с публикации",

  "publicContent.action.create": "Создать материал",
  "publicContent.action.edit": "Редактировать",
  "publicContent.action.delete": "В архив",
  "publicContent.action.publish": "Опубликовать",
  "publicContent.action.unpublish": "Снять с публикации",
  "publicContent.action.preview": "Предпросмотр",
  "publicContent.action.reorder": "Порядок",
  "publicContent.action.moveUp": "Вверх",
  "publicContent.action.moveDown": "Вниз",

  "publicContent.field.slug": "Slug",
  "publicContent.field.slugHint": "После публикации не меняется.",
  "publicContent.field.category": "Рубрика",
  "publicContent.field.displayOrder": "Порядок",
  "publicContent.field.isFeatured": "Рекомендуем",
  "publicContent.field.coverImage": "Обложка",
  "publicContent.field.ogImage": "Изображение OpenGraph",
  "publicContent.field.publishAt": "Публикация с",
  "publicContent.field.unpublishAt": "Снятие с",
  "publicContent.field.promoStartsAt": "Начало акции",
  "publicContent.field.promoEndsAt": "Конец акции",
  "publicContent.field.promoBadge": "Бейдж акции",
  "publicContent.field.bannerPlacement": "Размещение баннера",
  "publicContent.field.bannerLinkUrl": "Ссылка баннера",
  "publicContent.field.title": "Заголовок",
  "publicContent.field.summary": "Краткое описание",
  "publicContent.field.body": "Основной текст",
  "publicContent.field.seoTitle": "SEO-заголовок",
  "publicContent.field.seoDescription": "SEO-описание",
  "publicContent.field.ctaLabel": "Текст кнопки",
  "publicContent.field.ctaUrl": "Ссылка кнопки",
  "publicContent.field.imageAlt": "Альт-текст изображения",

  "publicContent.placement.home_top": "Главная, верх",
  "publicContent.placement.home_bottom": "Главная, низ",
  "publicContent.placement.catalog_top": "Каталог, верх",
  "publicContent.placement.sidebar": "Боковая колонка",

  "publicContent.translations": "Переводы",
  "publicContent.translations.hint": "Локаль по умолчанию обязательна для публикации.",

  "publicContent.schedule": "Расписание публикации",
  "publicContent.schedule.hint": "Прошедшее время сработает в ближайшем цикле.",

  "publicContent.blockers": "Что мешает публикации",
  "publicContent.blocker.company_not_active": "Компания неактивна",
  "publicContent.blocker.site_not_published": "Публичный сайт не опубликован",
  "publicContent.blocker.feature_disabled": "Этот раздел сайта выключен",
  "publicContent.blocker.slug_reserved": "Slug конфликтует с существующим маршрутом",
  "publicContent.blocker.default_translation_required": "Нет перевода локали по умолчанию",
  "publicContent.blocker.title_required": "Заголовок пуст",
  "publicContent.blocker.body_required": "Основной текст пуст",
  "publicContent.blocker.banner_placement_required": "Не выбрано размещение баннера",
  "publicContent.blocker.banner_image_required": "У баннера нет изображения",
  "publicContent.blocker.cover_image_not_public": "Обложка не публичная",
  "publicContent.blocker.cover_image_wrong_tenant": "Обложка из другой компании",
  "publicContent.blocker.og_image_not_public": "Изображение OpenGraph не публичное",
  "publicContent.blocker.og_image_wrong_tenant": "Изображение OpenGraph из другой компании",

  "publicContent.empty.title": "Контента пока нет",
  "publicContent.empty.text": "Создайте первую новость или страницу.",
  "publicContent.saved": "Сохранено",
  "publicContent.published": "Опубликовано",
  "publicContent.unpublished": "Снято с публикации",
  "publicContent.previewCopied": "Ссылка предпросмотра скопирована",
  "publicContent.confirmDelete": "Отправить материал в архив?",
};

const en: Record<string, string> = {
  "publicContent.title": "Public site content",
  "publicContent.subtitle": "News, blog, FAQ, promotions, banners and static pages.",
  "publicContent.deniedTitle": "Access restricted",
  "publicContent.deniedText": "This page requires the public_site.view permission.",
  "publicContent.loadFailed": "Could not load content.",

  "publicContent.type.news": "News",
  "publicContent.type.blog": "Blog",
  "publicContent.type.faq": "FAQ",
  "publicContent.type.promotion": "Promotions",
  "publicContent.type.banner": "Banners",
  "publicContent.type.page": "Static pages",

  "publicContent.status": "Status",
  "publicContent.status.draft": "Draft",
  "publicContent.status.published": "Published",
  "publicContent.status.unpublished": "Unpublished",

  "publicContent.action.create": "Create item",
  "publicContent.action.edit": "Edit",
  "publicContent.action.delete": "Archive",
  "publicContent.action.publish": "Publish",
  "publicContent.action.unpublish": "Unpublish",
  "publicContent.action.preview": "Preview",
  "publicContent.action.reorder": "Order",
  "publicContent.action.moveUp": "Move up",
  "publicContent.action.moveDown": "Move down",

  "publicContent.field.slug": "Slug",
  "publicContent.field.slugHint": "Immutable once published.",
  "publicContent.field.category": "Category",
  "publicContent.field.displayOrder": "Order",
  "publicContent.field.isFeatured": "Featured",
  "publicContent.field.coverImage": "Cover image",
  "publicContent.field.ogImage": "OpenGraph image",
  "publicContent.field.publishAt": "Publish at",
  "publicContent.field.unpublishAt": "Unpublish at",
  "publicContent.field.promoStartsAt": "Promotion starts",
  "publicContent.field.promoEndsAt": "Promotion ends",
  "publicContent.field.promoBadge": "Promotion badge",
  "publicContent.field.bannerPlacement": "Banner placement",
  "publicContent.field.bannerLinkUrl": "Banner link",
  "publicContent.field.title": "Title",
  "publicContent.field.summary": "Summary",
  "publicContent.field.body": "Body",
  "publicContent.field.seoTitle": "SEO title",
  "publicContent.field.seoDescription": "SEO description",
  "publicContent.field.ctaLabel": "Button label",
  "publicContent.field.ctaUrl": "Button link",
  "publicContent.field.imageAlt": "Image alt text",

  "publicContent.placement.home_top": "Homepage, top",
  "publicContent.placement.home_bottom": "Homepage, bottom",
  "publicContent.placement.catalog_top": "Catalog, top",
  "publicContent.placement.sidebar": "Sidebar",

  "publicContent.translations": "Translations",
  "publicContent.translations.hint": "The default locale is required to publish.",

  "publicContent.schedule": "Publication schedule",
  "publicContent.schedule.hint": "A past time runs on the next cycle.",

  "publicContent.blockers": "What blocks publication",
  "publicContent.blocker.company_not_active": "Company is not active",
  "publicContent.blocker.site_not_published": "The public site is not published",
  "publicContent.blocker.feature_disabled": "This site section is switched off",
  "publicContent.blocker.slug_reserved": "The slug clashes with an existing route",
  "publicContent.blocker.default_translation_required": "The default locale has no translation",
  "publicContent.blocker.title_required": "The title is empty",
  "publicContent.blocker.body_required": "The body is empty",
  "publicContent.blocker.banner_placement_required": "No banner placement selected",
  "publicContent.blocker.banner_image_required": "The banner has no image",
  "publicContent.blocker.cover_image_not_public": "The cover image is not public",
  "publicContent.blocker.cover_image_wrong_tenant": "The cover image belongs to another company",
  "publicContent.blocker.og_image_not_public": "The OpenGraph image is not public",
  "publicContent.blocker.og_image_wrong_tenant":
    "The OpenGraph image belongs to another company",

  "publicContent.empty.title": "No content yet",
  "publicContent.empty.text": "Create the first news item or page.",
  "publicContent.saved": "Saved",
  "publicContent.published": "Published",
  "publicContent.unpublished": "Unpublished",
  "publicContent.previewCopied": "Preview link copied",
  "publicContent.confirmDelete": "Archive this item?",
};

/** Луғати намоиши мазмуни оммавӣ барои ҳар се забон. */
export const publicContentMessages: Record<Locale, Record<string, string>> = { tg, ru, en };
