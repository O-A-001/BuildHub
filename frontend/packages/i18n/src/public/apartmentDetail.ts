// Матнҳои саҳифаи тафсилоти квартира (Phase 4.6).
//
// ЧАРО ФАЙЛИ ҶУДОГОНА, ВАЛЕ НА NAMESPACE-И ҶУДОГОНА: тести
// `__tests__/parity.test.ts` шумораи namespace-ҳоро ОШКОРО мебандад, ва
// саҳифаи тафсилот мантиқан ҳамон домени `apartments` аст — қисми дуюми
// ҳамон каталог, на бахши нав. Бинобар ин ҳамаи калидҳо префикси
// `public.apartments.detail.` доранд ва дар `./apartments.ts` ба ҳамон
// namespace ҳамроҳ мешаванд.
//
// ҚОИДАҲО (ҳамонҳое, ки Phase 4.5 гузошт):
//   1. ҲЕҶ enum-и хом дар UI — ҳар қимат калиди худро дорад.
//   2. ҲЕҶ placeholder-и интерполятсия (`{count}`) — тести parity онҳоро рад
//      мекунад; ададҳо дар компонент ҷудо ҷойгир мешаванд.
//   3. Мазмуни tenant (номи лоиҳа, бино, хусусият) аз API меояд ва ҳеҷ гоҳ
//      ин ҷо сахткод намешавад.
//   4. Ҳеҷ калиди ин файл бо калиди каталог бархӯрд намекунад: ҳамааш зери
//      `…detail.` аст.

import type { PublicNamespace } from "./types";

export const apartmentDetail: PublicNamespace = {
  tg: {
    // --- сарлавҳа ва навигатсия ---
    "public.apartments.detail.metaDescription":
      "Тафсилоти квартира: нақша, масоҳат, ороиш, нарх ва шароити бино.",
    "public.apartments.detail.backToCatalog": "Ба каталоги квартираҳо",
    "public.apartments.detail.breadcrumb": "Навигатсияи саҳифа",

    // --- бахшҳо ---
    "public.apartments.detail.overview": "Тавсиф",
    "public.apartments.detail.characteristics": "Хусусиятҳои техникӣ",
    "public.apartments.detail.features": "Имкониятҳо",
    "public.apartments.detail.location": "Ҷойгиршавӣ",
    "public.apartments.detail.parents": "Лоиҳа ва бино",

    // --- галерея ---
    "public.apartments.detail.gallery.title": "Суратҳо",
    "public.apartments.detail.gallery.open": "Кушодани сурат",
    "public.apartments.detail.gallery.close": "Пӯшидани сурат",
    "public.apartments.detail.gallery.next": "Сурати навбатӣ",
    "public.apartments.detail.gallery.previous": "Сурати пешина",
    "public.apartments.detail.gallery.counter": "Сурат",
    "public.apartments.detail.gallery.thumbnails": "Рӯйхати суратҳо",
    "public.apartments.detail.gallery.empty": "Барои ин квартира сурат нест.",
    "public.apartments.detail.gallery.dialog": "Тамошои сурат",

    // --- нақшаи ошёна ---
    "public.apartments.detail.floorPlan.title": "Нақшаи квартира",
    "public.apartments.detail.floorPlan.zoomIn": "Калон кардан",
    "public.apartments.detail.floorPlan.zoomOut": "Хурд кардан",
    "public.apartments.detail.floorPlan.reset": "Ба андозаи аслӣ",
    "public.apartments.detail.floorPlan.empty": "Нақша ҳанӯз нашр нашудааст.",
    "public.apartments.detail.floorPlan.hint":
      "Барои калон кардан тугмаҳоро истифода баред ё расмро кушоед.",

    // --- параметрҳо ---
    "public.apartments.detail.facts.title": "Нишондиҳандаҳо",
    "public.apartments.detail.facts.bathrooms": "Ҳаммомҳо",
    "public.apartments.detail.facts.balconies": "Балконҳо",
    "public.apartments.detail.facts.balconyArea": "Масоҳати балкон",
    "public.apartments.detail.facts.terraceArea": "Масоҳати терраса",
    "public.apartments.detail.facts.ceilingHeight": "Баландии шифт",
    "public.apartments.detail.facts.viewType": "Манзара",
    "public.apartments.detail.facts.unitType": "Навъи объект",
    "public.apartments.detail.facts.category": "Категория",
    "public.apartments.detail.facts.accessible": "Дастрас барои маъюбон",
    "public.apartments.detail.facts.furnished": "Бо мебел",
    "public.apartments.detail.facts.corner": "Кунҷӣ",
    "public.apartments.detail.facts.duplex": "Дуошёна",
    "public.apartments.detail.value.yes": "Ҳа",
    "public.apartments.detail.value.no": "Не",

    // --- амалҳо ---
    "public.apartments.detail.cta.title": "Маълумоти бештар мехоҳед?",
    "public.apartments.detail.cta.contact": "Бо мо тамос гиред",
    "public.apartments.detail.cta.call": "Занг задан",
    "public.apartments.detail.cta.email": "Навиштани почта",
    "public.apartments.detail.share.label": "Мубодила",
    "public.apartments.detail.share.copy": "Нусхаи пайванд",
    "public.apartments.detail.share.copied": "Пайванд нусха шуд",
    "public.apartments.detail.brochure.title": "Брошюра",
    "public.apartments.detail.brochure.download": "Боргирии брошюра",

    // --- монандҳо ---
    "public.apartments.detail.similar.title": "Квартираҳои монанд",
    "public.apartments.detail.similar.empty": "Ҳоло варианти монанд нест.",

    // --- ҳолатҳо ---
    "public.apartments.detail.notFound.title": "Квартира ёфт нашуд",
    "public.apartments.detail.notFound.text":
      "Шояд ин квартира фурӯхта шуда бошад ё аз нашр гирифта шудааст.",
  },
  ru: {
    "public.apartments.detail.metaDescription":
      "Детали квартиры: планировка, площадь, отделка, цена и условия дома.",
    "public.apartments.detail.backToCatalog": "К каталогу квартир",
    "public.apartments.detail.breadcrumb": "Навигация по странице",

    "public.apartments.detail.overview": "Описание",
    "public.apartments.detail.characteristics": "Технические характеристики",
    "public.apartments.detail.features": "Возможности",
    "public.apartments.detail.location": "Расположение",
    "public.apartments.detail.parents": "Проект и дом",

    "public.apartments.detail.gallery.title": "Фотографии",
    "public.apartments.detail.gallery.open": "Открыть фотографию",
    "public.apartments.detail.gallery.close": "Закрыть фотографию",
    "public.apartments.detail.gallery.next": "Следующая фотография",
    "public.apartments.detail.gallery.previous": "Предыдущая фотография",
    "public.apartments.detail.gallery.counter": "Фото",
    "public.apartments.detail.gallery.thumbnails": "Список фотографий",
    "public.apartments.detail.gallery.empty": "Для этой квартиры нет фотографий.",
    "public.apartments.detail.gallery.dialog": "Просмотр фотографии",

    "public.apartments.detail.floorPlan.title": "Планировка квартиры",
    "public.apartments.detail.floorPlan.zoomIn": "Увеличить",
    "public.apartments.detail.floorPlan.zoomOut": "Уменьшить",
    "public.apartments.detail.floorPlan.reset": "Исходный размер",
    "public.apartments.detail.floorPlan.empty": "Планировка ещё не опубликована.",
    "public.apartments.detail.floorPlan.hint":
      "Используйте кнопки масштаба или откройте изображение целиком.",

    "public.apartments.detail.facts.title": "Показатели",
    "public.apartments.detail.facts.bathrooms": "Санузлы",
    "public.apartments.detail.facts.balconies": "Балконы",
    "public.apartments.detail.facts.balconyArea": "Площадь балкона",
    "public.apartments.detail.facts.terraceArea": "Площадь террасы",
    "public.apartments.detail.facts.ceilingHeight": "Высота потолка",
    "public.apartments.detail.facts.viewType": "Вид из окна",
    "public.apartments.detail.facts.unitType": "Тип объекта",
    "public.apartments.detail.facts.category": "Категория",
    "public.apartments.detail.facts.accessible": "Доступно для маломобильных",
    "public.apartments.detail.facts.furnished": "С мебелью",
    "public.apartments.detail.facts.corner": "Угловая",
    "public.apartments.detail.facts.duplex": "Двухуровневая",
    "public.apartments.detail.value.yes": "Да",
    "public.apartments.detail.value.no": "Нет",

    "public.apartments.detail.cta.title": "Нужна дополнительная информация?",
    "public.apartments.detail.cta.contact": "Свяжитесь с нами",
    "public.apartments.detail.cta.call": "Позвонить",
    "public.apartments.detail.cta.email": "Написать письмо",
    "public.apartments.detail.share.label": "Поделиться",
    "public.apartments.detail.share.copy": "Скопировать ссылку",
    "public.apartments.detail.share.copied": "Ссылка скопирована",
    "public.apartments.detail.brochure.title": "Брошюра",
    "public.apartments.detail.brochure.download": "Скачать брошюру",

    "public.apartments.detail.similar.title": "Похожие квартиры",
    "public.apartments.detail.similar.empty": "Пока нет похожих вариантов.",

    "public.apartments.detail.notFound.title": "Квартира не найдена",
    "public.apartments.detail.notFound.text":
      "Возможно, эта квартира продана или снята с публикации.",
  },
  en: {
    "public.apartments.detail.metaDescription":
      "Apartment details: layout, area, finishing, price and building facilities.",
    "public.apartments.detail.backToCatalog": "Back to apartments",
    "public.apartments.detail.breadcrumb": "Page navigation",

    "public.apartments.detail.overview": "Description",
    "public.apartments.detail.characteristics": "Technical details",
    "public.apartments.detail.features": "Amenities",
    "public.apartments.detail.location": "Location",
    "public.apartments.detail.parents": "Project and building",

    "public.apartments.detail.gallery.title": "Photos",
    "public.apartments.detail.gallery.open": "Open photo",
    "public.apartments.detail.gallery.close": "Close photo",
    "public.apartments.detail.gallery.next": "Next photo",
    "public.apartments.detail.gallery.previous": "Previous photo",
    "public.apartments.detail.gallery.counter": "Photo",
    "public.apartments.detail.gallery.thumbnails": "Photo list",
    "public.apartments.detail.gallery.empty": "No photos for this apartment yet.",
    "public.apartments.detail.gallery.dialog": "Photo viewer",

    "public.apartments.detail.floorPlan.title": "Apartment layout",
    "public.apartments.detail.floorPlan.zoomIn": "Zoom in",
    "public.apartments.detail.floorPlan.zoomOut": "Zoom out",
    "public.apartments.detail.floorPlan.reset": "Actual size",
    "public.apartments.detail.floorPlan.empty": "The layout has not been published yet.",
    "public.apartments.detail.floorPlan.hint":
      "Use the zoom buttons or open the full image.",

    "public.apartments.detail.facts.title": "Key figures",
    "public.apartments.detail.facts.bathrooms": "Bathrooms",
    "public.apartments.detail.facts.balconies": "Balconies",
    "public.apartments.detail.facts.balconyArea": "Balcony area",
    "public.apartments.detail.facts.terraceArea": "Terrace area",
    "public.apartments.detail.facts.ceilingHeight": "Ceiling height",
    "public.apartments.detail.facts.viewType": "View",
    "public.apartments.detail.facts.unitType": "Unit type",
    "public.apartments.detail.facts.category": "Category",
    "public.apartments.detail.facts.accessible": "Step-free access",
    "public.apartments.detail.facts.furnished": "Furnished",
    "public.apartments.detail.facts.corner": "Corner unit",
    "public.apartments.detail.facts.duplex": "Duplex",
    "public.apartments.detail.value.yes": "Yes",
    "public.apartments.detail.value.no": "No",

    "public.apartments.detail.cta.title": "Need more information?",
    "public.apartments.detail.cta.contact": "Contact us",
    "public.apartments.detail.cta.call": "Call",
    "public.apartments.detail.cta.email": "Send an email",
    "public.apartments.detail.share.label": "Share",
    "public.apartments.detail.share.copy": "Copy link",
    "public.apartments.detail.share.copied": "Link copied",
    "public.apartments.detail.brochure.title": "Brochure",
    "public.apartments.detail.brochure.download": "Download brochure",

    "public.apartments.detail.similar.title": "Similar apartments",
    "public.apartments.detail.similar.empty": "No similar options right now.",

    "public.apartments.detail.notFound.title": "Apartment not found",
    "public.apartments.detail.notFound.text":
      "This apartment may have been sold or unpublished.",
  },
};
