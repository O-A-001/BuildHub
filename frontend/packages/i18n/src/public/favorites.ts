// Матнҳои дилхоҳҳо ва муқоисаи квартираҳо (Phase 4.11, namespace-и
// `public.favorites.*`).
//
// ҚОИДАҲО:
//   1. ЯК namespace барои ҳарду feature. Тести parity талаб мекунад, ки ҳар
//      калид бо `public.<namespace>.` сар шавад, бинобар ин матнҳои муқоиса
//      зери `public.favorites.compare.*` меоянд — ин ҳамон як домени
//      «интихоби корбар» аст ва як файл онро якҷоя нигоҳ медорад.
//   2. ҲЕҶ placeholder-и интерполятсия (`{count}` ва монанди он) — ададҳо дар
//      компонент ҷудо чоп мешаванд, матн танҳо қисми луғавист.
//   3. Ҳолат, нарх, ороиш ва самт ТАКРОР намешаванд: онҳо аллакай дар
//      `public.apartments.*` тарҷума доранд ва нусхаи дуюм хатари ду матни
//      гуногун барои як маъноро месохт.
//   4. Мазмуни tenant (номи лоиҳа, бино, хусусият) аз API меояд ва ҳеҷ гоҳ
//      дар ин луғат сахткод намешавад.

import type { PublicNamespace } from "./types";

export const favorites: PublicNamespace = {
  tg: {
    // --- саҳифаи дилхоҳҳо ---
    "public.favorites.title": "Дилхоҳҳо",
    "public.favorites.subtitle": "Квартираҳое, ки шумо нигоҳ доштаед.",
    "public.favorites.breadcrumb": "Дилхоҳҳо",
    "public.favorites.metaDescription":
      "Рӯйхати квартираҳои нигоҳдоштаи шумо бо нарх ва ҳолати нав.",
    "public.favorites.count": "Нигоҳ дошта шуд",
    "public.favorites.clearAll": "Рӯйхатро тоза кардан",

    // --- тугма ---
    "public.favorites.add": "Ба дилхоҳҳо илова кардан",
    "public.favorites.remove": "Аз дилхоҳҳо хориҷ кардан",
    "public.favorites.limit": "Рӯйхати дилхоҳҳо пур аст. Аввал якеро хориҷ кунед.",

    // --- ҳолати холӣ ---
    "public.favorites.empty.title": "Дилхоҳ ҳанӯз нест",
    "public.favorites.empty.text":
      "Дар каталог квартираро интихоб кунед ва тугмаи ситораро пахш кунед.",
    "public.favorites.empty.cta": "Ба каталог гузаштан",

    // --- ҳолатҳо ва қайдҳо ---
    "public.favorites.loading": "Бор шуда истодааст…",
    "public.favorites.error.title": "Рӯйхат бор нашуд",
    "public.favorites.error.text": "Хатои муваққатӣ рӯй дод. Лутфан такрор кунед.",
    "public.favorites.error.retry": "Такрор кардан",
    "public.favorites.notice.removed":
      "Баъзе квартираҳо дигар дастрас нестанд ва аз рӯйхат хориҷ шуданд.",
    "public.favorites.notice.volatile":
      "Браузери шумо нигоҳдориро иҷозат намедиҳад — интихоб танҳо то пӯшидани саҳифа мемонад.",

    // --- дастрасӣ ---
    "public.favorites.a11y.list": "Рӯйхати дилхоҳҳо",
    "public.favorites.a11y.status": "Хабарҳои саҳифа",

    // --- корт ---
    "public.favorites.card.details": "Муфассал",
    "public.favorites.card.noImage": "Тасвир нест",
    "public.favorites.card.compare": "Ба муқоиса",

    // --- муқоиса ---
    "public.favorites.compare.title": "Муқоиса",
    "public.favorites.compare.subtitle": "То чор квартираро паҳлӯи ҳам муқоиса кунед.",
    "public.favorites.compare.breadcrumb": "Муқоиса",
    "public.favorites.compare.metaDescription":
      "Муқоисаи квартираҳо аз рӯи масоҳат, нарх, ошёна ва хусусиятҳо.",
    "public.favorites.compare.add": "Ба муқоиса илова кардан",
    "public.favorites.compare.remove": "Аз муқоиса хориҷ кардан",
    "public.favorites.compare.limit": "Муқоиса то чор квартираро дар бар мегирад.",
    "public.favorites.compare.min": "Барои муқоиса ҳадди аққал ду квартира лозим аст.",
    "public.favorites.compare.clearAll": "Муқоисаро тоза кардан",
    "public.favorites.compare.open": "Кушодани муқоиса",
    "public.favorites.compare.table": "Ҷадвали муқоиса",
    "public.favorites.compare.scrollHint":
      "Ҷадвал уфуқӣ ҳаракат мекунад — тугмаҳои тир ё ангуштро истифода баред.",
    "public.favorites.compare.noValue": "Маълумот нест",
    "public.favorites.compare.empty.title": "Муқоиса холӣ аст",
    "public.favorites.compare.empty.text":
      "Дар каталог ду ё зиёда квартираро ба муқоиса илова кунед.",

    // --- пайванди мубодила ---
    "public.favorites.compare.share.label": "Пайванди муқоиса",
    "public.favorites.compare.share.copy": "Нусха бардоштан",
    "public.favorites.compare.share.copied": "Пайванд нусха бардошта шуд.",
    "public.favorites.compare.share.failed":
      "Нусхабардорӣ нашуд — пайвандро дастӣ интихоб кунед.",

    // --- сатрҳои ҷадвал ---
    "public.favorites.compare.row.apartment": "Квартира",
    "public.favorites.compare.row.project": "Лоиҳа",
    "public.favorites.compare.row.building": "Бино",
    "public.favorites.compare.row.floor": "Ошёна",
    "public.favorites.compare.row.rooms": "Ҳуҷраҳо",
    "public.favorites.compare.row.bedrooms": "Хобгоҳҳо",
    "public.favorites.compare.row.bathrooms": "Ҳаммомҳо",
    "public.favorites.compare.row.totalArea": "Масоҳати умумӣ",
    "public.favorites.compare.row.livingArea": "Масоҳати зист",
    "public.favorites.compare.row.kitchenArea": "Масоҳати ошхона",
    "public.favorites.compare.row.price": "Нарх",
    "public.favorites.compare.row.pricePerM2": "Нарх барои м²",
    "public.favorites.compare.row.status": "Ҳолат",
    "public.favorites.compare.row.finishing": "Ороиш",
    "public.favorites.compare.row.balconies": "Балконҳо",
    "public.favorites.compare.row.orientation": "Самт",
    "public.favorites.compare.row.features": "Хусусиятҳо",
  },

  ru: {
    // --- саҳифаи дилхоҳҳо ---
    "public.favorites.title": "Избранное",
    "public.favorites.subtitle": "Квартиры, которые вы сохранили.",
    "public.favorites.breadcrumb": "Избранное",
    "public.favorites.metaDescription":
      "Список сохранённых квартир с актуальной ценой и статусом.",
    "public.favorites.count": "Сохранено",
    "public.favorites.clearAll": "Очистить список",

    // --- тугма ---
    "public.favorites.add": "Добавить в избранное",
    "public.favorites.remove": "Убрать из избранного",
    "public.favorites.limit": "Список избранного заполнен. Сначала уберите одну квартиру.",

    // --- ҳолати холӣ ---
    "public.favorites.empty.title": "Пока ничего не сохранено",
    "public.favorites.empty.text":
      "Выберите квартиру в каталоге и нажмите на звёздочку.",
    "public.favorites.empty.cta": "Перейти в каталог",

    // --- ҳолатҳо ва қайдҳо ---
    "public.favorites.loading": "Загрузка…",
    "public.favorites.error.title": "Список не загрузился",
    "public.favorites.error.text": "Произошла временная ошибка. Попробуйте ещё раз.",
    "public.favorites.error.retry": "Повторить",
    "public.favorites.notice.removed":
      "Некоторые квартиры больше недоступны и были убраны из списка.",
    "public.favorites.notice.volatile":
      "Браузер не разрешает сохранение — выбор сохранится только до закрытия страницы.",

    // --- дастрасӣ ---
    "public.favorites.a11y.list": "Список избранного",
    "public.favorites.a11y.status": "Сообщения страницы",

    // --- корт ---
    "public.favorites.card.details": "Подробнее",
    "public.favorites.card.noImage": "Изображения нет",
    "public.favorites.card.compare": "К сравнению",

    // --- муқоиса ---
    "public.favorites.compare.title": "Сравнение",
    "public.favorites.compare.subtitle": "Сравните до четырёх квартир рядом.",
    "public.favorites.compare.breadcrumb": "Сравнение",
    "public.favorites.compare.metaDescription":
      "Сравнение квартир по площади, цене, этажу и характеристикам.",
    "public.favorites.compare.add": "Добавить к сравнению",
    "public.favorites.compare.remove": "Убрать из сравнения",
    "public.favorites.compare.limit": "Сравнить можно не более четырёх квартир.",
    "public.favorites.compare.min": "Для сравнения нужны минимум две квартиры.",
    "public.favorites.compare.clearAll": "Очистить сравнение",
    "public.favorites.compare.open": "Открыть сравнение",
    "public.favorites.compare.table": "Таблица сравнения",
    "public.favorites.compare.scrollHint":
      "Таблица прокручивается по горизонтали — используйте стрелки или жест прокрутки.",
    "public.favorites.compare.noValue": "Нет данных",
    "public.favorites.compare.empty.title": "Сравнение пусто",
    "public.favorites.compare.empty.text":
      "Добавьте в каталоге две или более квартиры к сравнению.",

    // --- пайванди мубодила ---
    "public.favorites.compare.share.label": "Ссылка на сравнение",
    "public.favorites.compare.share.copy": "Скопировать",
    "public.favorites.compare.share.copied": "Ссылка скопирована.",
    "public.favorites.compare.share.failed":
      "Не удалось скопировать — выделите ссылку вручную.",

    // --- сатрҳои ҷадвал ---
    "public.favorites.compare.row.apartment": "Квартира",
    "public.favorites.compare.row.project": "Проект",
    "public.favorites.compare.row.building": "Здание",
    "public.favorites.compare.row.floor": "Этаж",
    "public.favorites.compare.row.rooms": "Комнаты",
    "public.favorites.compare.row.bedrooms": "Спальни",
    "public.favorites.compare.row.bathrooms": "Санузлы",
    "public.favorites.compare.row.totalArea": "Общая площадь",
    "public.favorites.compare.row.livingArea": "Жилая площадь",
    "public.favorites.compare.row.kitchenArea": "Площадь кухни",
    "public.favorites.compare.row.price": "Цена",
    "public.favorites.compare.row.pricePerM2": "Цена за м²",
    "public.favorites.compare.row.status": "Статус",
    "public.favorites.compare.row.finishing": "Отделка",
    "public.favorites.compare.row.balconies": "Балконы",
    "public.favorites.compare.row.orientation": "Сторона света",
    "public.favorites.compare.row.features": "Характеристики",
  },

  en: {
    // --- саҳифаи дилхоҳҳо ---
    "public.favorites.title": "Favourites",
    "public.favorites.subtitle": "The apartments you have saved.",
    "public.favorites.breadcrumb": "Favourites",
    "public.favorites.metaDescription":
      "Your saved apartments with up-to-date price and availability.",
    "public.favorites.count": "Saved",
    "public.favorites.clearAll": "Clear the list",

    // --- тугма ---
    "public.favorites.add": "Add to favourites",
    "public.favorites.remove": "Remove from favourites",
    "public.favorites.limit": "The favourites list is full. Remove one apartment first.",

    // --- ҳолати холӣ ---
    "public.favorites.empty.title": "Nothing saved yet",
    "public.favorites.empty.text":
      "Pick an apartment in the catalogue and press the star button.",
    "public.favorites.empty.cta": "Go to the catalogue",

    // --- ҳолатҳо ва қайдҳо ---
    "public.favorites.loading": "Loading…",
    "public.favorites.error.title": "The list failed to load",
    "public.favorites.error.text": "A temporary error occurred. Please try again.",
    "public.favorites.error.retry": "Try again",
    "public.favorites.notice.removed":
      "Some apartments are no longer available and were removed from the list.",
    "public.favorites.notice.volatile":
      "Your browser does not allow storage — the selection lasts only until you close the page.",

    // --- дастрасӣ ---
    "public.favorites.a11y.list": "Favourites list",
    "public.favorites.a11y.status": "Page messages",

    // --- корт ---
    "public.favorites.card.details": "Details",
    "public.favorites.card.noImage": "No image",
    "public.favorites.card.compare": "To comparison",

    // --- муқоиса ---
    "public.favorites.compare.title": "Comparison",
    "public.favorites.compare.subtitle": "Compare up to four apartments side by side.",
    "public.favorites.compare.breadcrumb": "Comparison",
    "public.favorites.compare.metaDescription":
      "Compare apartments by area, price, floor and features.",
    "public.favorites.compare.add": "Add to comparison",
    "public.favorites.compare.remove": "Remove from comparison",
    "public.favorites.compare.limit": "You can compare at most four apartments.",
    "public.favorites.compare.min": "Comparison needs at least two apartments.",
    "public.favorites.compare.clearAll": "Clear the comparison",
    "public.favorites.compare.open": "Open the comparison",
    "public.favorites.compare.table": "Comparison table",
    "public.favorites.compare.scrollHint":
      "The table scrolls horizontally — use the arrow keys or a swipe.",
    "public.favorites.compare.noValue": "No data",
    "public.favorites.compare.empty.title": "The comparison is empty",
    "public.favorites.compare.empty.text":
      "Add two or more apartments to the comparison from the catalogue.",

    // --- пайванди мубодила ---
    "public.favorites.compare.share.label": "Comparison link",
    "public.favorites.compare.share.copy": "Copy",
    "public.favorites.compare.share.copied": "The link was copied.",
    "public.favorites.compare.share.failed":
      "Copying failed — select the link manually.",

    // --- сатрҳои ҷадвал ---
    "public.favorites.compare.row.apartment": "Apartment",
    "public.favorites.compare.row.project": "Project",
    "public.favorites.compare.row.building": "Building",
    "public.favorites.compare.row.floor": "Floor",
    "public.favorites.compare.row.rooms": "Rooms",
    "public.favorites.compare.row.bedrooms": "Bedrooms",
    "public.favorites.compare.row.bathrooms": "Bathrooms",
    "public.favorites.compare.row.totalArea": "Total area",
    "public.favorites.compare.row.livingArea": "Living area",
    "public.favorites.compare.row.kitchenArea": "Kitchen area",
    "public.favorites.compare.row.price": "Price",
    "public.favorites.compare.row.pricePerM2": "Price per m²",
    "public.favorites.compare.row.status": "Status",
    "public.favorites.compare.row.finishing": "Finishing",
    "public.favorites.compare.row.balconies": "Balconies",
    "public.favorites.compare.row.orientation": "Orientation",
    "public.favorites.compare.row.features": "Features",
  },
};
