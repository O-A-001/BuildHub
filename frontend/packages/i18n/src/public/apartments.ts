// Матнҳои каталоги оммавии квартираҳо (Phase 4.5, namespace-и
// `public.apartments.*`).
//
// ҚОИДАҲО:
//   1. ҲЕҶ enum-и хом дар UI. Ҳар қимати `status`, `sort`, `finishing`,
//      `orientation` ва категорияи навъ калиди худро дорад; агар backend
//      қимати ношиносе диҳад, компонент ба `…orientation.unknown` (ё худи
//      қимат) мегузарад, вале ҳеҷ гоҳ `not_available`-и хомро намебарорад.
//   2. ҲЕҶ placeholder-и интерполятсия (`{count}` ва монанди он) — тести
//      parity онҳоро рад мекунад. Ададҳо дар компонент ҷудо намоиш дода
//      мешаванд, матн танҳо қисми луғавист.
//   3. Ду калиди нарх (`price.hidden`, `price.on_request`) АЙНАН ҳамонанд, ки
//      backend дар `price_display` бармегардонад
//      (`apps/properties/public_services.py`: `UNIT_PRICE_HIDDEN_KEY`,
//      `UNIT_PRICE_ON_REQUEST_KEY`). Тағйири ном ҳатман дар ҳарду ҷо.
//   4. Мазмуни tenant (номи лоиҳа, бино, феатура, ороиши махсус) аз API меояд
//      ва ҳеҷ гоҳ дар ин луғат сахткод намешавад.

import type { PublicNamespace } from "./types";
import { apartmentDetail } from "./apartmentDetail";

/** Матнҳои худи КАТАЛОГ (Phase 4.5). */
const catalog: PublicNamespace = {
  tg: {
    // --- саҳифа ---
    "public.apartments.title": "Квартираҳо",
    "public.apartments.subtitle": "Аз рӯи лоиҳа, ҳуҷра, масоҳат ва нарх интихоб кунед.",
    "public.apartments.breadcrumb": "Квартираҳо",
    "public.apartments.metaDescription":
      "Каталоги квартираҳои дастрас бо филтрҳои лоиҳа, ҳуҷра, масоҳат ва нарх.",

    // --- натиҷаҳо ---
    "public.apartments.results.title": "Натиҷаҳо",
    "public.apartments.results.found": "Ёфт шуд",
    "public.apartments.results.showing": "Нишон дода мешавад",
    "public.apartments.results.of": "аз",
    "public.apartments.results.loading": "Бор шуда истодааст…",
    "public.apartments.results.updating": "Натиҷаҳо нав карда мешаванд…",

    // --- ҷустуҷӯ ---
    "public.apartments.search.label": "Ҷустуҷӯ",
    "public.apartments.search.placeholder": "Рақами квартира, лоиҳа ё бино",
    "public.apartments.search.clear": "Ҷустуҷӯро тоза кардан",
    "public.apartments.search.submit": "Ҷустуҷӯ кардан",

    // --- филтрҳо ---
    "public.apartments.filters.title": "Филтрҳо",
    "public.apartments.filters.open": "Кушодани филтрҳо",
    "public.apartments.filters.close": "Пӯшидани филтрҳо",
    "public.apartments.filters.apply": "Татбиқ кардан",
    "public.apartments.filters.clearAll": "Ҳамаро тоза кардан",
    "public.apartments.filters.clearOne": "Ин филтрро тоза кардан",
    "public.apartments.filters.any": "Ҳама",
    "public.apartments.filters.from": "Аз",
    "public.apartments.filters.to": "То",
    "public.apartments.filters.active": "Филтрҳои фаъол",
    "public.apartments.filters.empty": "Барои ин филтр варианте нест.",
    "public.apartments.filters.project": "Лоиҳа",
    "public.apartments.filters.building": "Бино",
    "public.apartments.filters.floor": "Ошёна",
    "public.apartments.filters.unitType": "Навъи объект",
    "public.apartments.filters.rooms": "Шумораи ҳуҷраҳо",
    "public.apartments.filters.bedrooms": "Хобгоҳҳо",
    "public.apartments.filters.area": "Масоҳат",
    "public.apartments.filters.price": "Нарх",
    "public.apartments.filters.pricePerM2": "Нарх барои як метри мураббаъ",
    "public.apartments.filters.currency": "Асъор",
    "public.apartments.filters.status": "Ҳолат",
    "public.apartments.filters.finishing": "Ороиш",
    "public.apartments.filters.orientation": "Самт",
    "public.apartments.filters.features": "Хусусиятҳо",
    "public.apartments.filters.availableFrom": "Дастрас аз",
    "public.apartments.filters.currencyRequired":
      "Барои филтри нарх аввал асъорро интихоб кунед.",

    // --- chip-ҳои филтри фаъол ---
    "public.apartments.chips.title": "Интихоби ҷорӣ",
    "public.apartments.chips.remove": "Хориҷ кардан",
    "public.apartments.chips.clearAll": "Ҳамаи филтрҳоро тоза кардан",

    // --- тартиб ---
    "public.apartments.sort.label": "Тартиб",
    "public.apartments.sort.featured": "Тавсияшуда аввал",
    "public.apartments.sort.newest": "Аввал навтарин",
    "public.apartments.sort.price_asc": "Нарх: аз арзон",
    "public.apartments.sort.price_desc": "Нарх: аз қиммат",
    "public.apartments.sort.area_asc": "Масоҳат: аз хурд",
    "public.apartments.sort.area_desc": "Масоҳат: аз калон",
    "public.apartments.sort.floor_asc": "Ошёна: аз поён",
    "public.apartments.sort.floor_desc": "Ошёна: аз боло",
    "public.apartments.sort.rooms_asc": "Ҳуҷраҳо: аз кам",
    "public.apartments.sort.rooms_desc": "Ҳуҷраҳо: аз зиёд",
    "public.apartments.sort.availability": "Аввал дастрасҳо",

    // --- намуди намоиш ---
    "public.apartments.view.label": "Намуди намоиш",
    "public.apartments.view.grid": "Тӯрӣ",
    "public.apartments.view.list": "Рӯйхат",

    // --- ҳолат ---
    "public.apartments.status.available": "Дастрас",
    "public.apartments.status.reserved": "Банд шудааст",
    "public.apartments.status.sold": "Фурӯхта шуд",
    "public.apartments.status.not_available": "Дастнорас",
    "public.apartments.status.hidden": "Ҳолат нишон дода намешавад",

    // --- нарх ---
    "public.apartments.price.hidden": "Нарх бо дархост",
    "public.apartments.price.on_request": "Нарх муайян нашудааст",
    "public.apartments.price.total": "Нархи умумӣ",
    "public.apartments.price.perM2": "Нарх барои м²",

    // --- ороиш ---
    "public.apartments.finishing.none": "Бе ороиш",
    "public.apartments.finishing.rough": "Ороиши дағал",
    "public.apartments.finishing.pre_finished": "Пеш аз ороиш",
    "public.apartments.finishing.finished": "Ороишшуда",
    "public.apartments.finishing.turnkey": "Калид ба даст",
    "public.apartments.finishing.designer": "Ороиши дизайнерӣ",

    // --- самт ---
    "public.apartments.orientation.north": "Шимол",
    "public.apartments.orientation.north_east": "Шимолу шарқ",
    "public.apartments.orientation.east": "Шарқ",
    "public.apartments.orientation.south_east": "Ҷанубу шарқ",
    "public.apartments.orientation.south": "Ҷануб",
    "public.apartments.orientation.south_west": "Ҷанубу ғарб",
    "public.apartments.orientation.west": "Ғарб",
    "public.apartments.orientation.north_west": "Шимолу ғарб",
    "public.apartments.orientation.multiple": "Ба чанд тараф",
    "public.apartments.orientation.unknown": "Самт нишон дода нашудааст",

    // --- категорияи навъи объект ---
    "public.apartments.type.residential": "Манзилӣ",
    "public.apartments.type.commercial": "Тиҷоратӣ",
    "public.apartments.type.parking": "Мошинҷой",
    "public.apartments.type.storage": "Анбор",
    "public.apartments.type.technical": "Техникӣ",
    "public.apartments.type.land": "Замин",
    "public.apartments.type.other": "Дигар",

    // --- корт ---
    "public.apartments.card.rooms": "Ҳуҷраҳо",
    "public.apartments.card.area": "Масоҳат",
    "public.apartments.card.floor": "Ошёна",
    "public.apartments.card.project": "Лоиҳа",
    "public.apartments.card.building": "Бино",
    "public.apartments.card.unitNumber": "Рақами квартира",
    "public.apartments.card.unitNumberHidden": "Рақам нишон дода намешавад",
    "public.apartments.card.features": "Хусусиятҳо",
    "public.apartments.card.featured": "Тавсияшуда",
    "public.apartments.card.noImage": "Тасвир нест",
    "public.apartments.card.details": "Муфассал",
    "public.apartments.card.availableFrom": "Дастрас аз",
    "public.apartments.card.floorPlan": "Нақшаи ошёна",

    // --- воҳидҳо ---
    "public.apartments.units.area": "м²",
    "public.apartments.units.perArea": "барои м²",
    "public.apartments.units.floorShort": "ош.",

    // --- саҳифабандӣ ---
    "public.apartments.pagination.previous": "Қаблӣ",
    "public.apartments.pagination.next": "Навбатӣ",
    "public.apartments.pagination.first": "Аввал",
    "public.apartments.pagination.last": "Охир",
    "public.apartments.pagination.page": "Саҳифа",
    "public.apartments.pagination.of": "аз",
    "public.apartments.pagination.pageSize": "Дар як саҳифа",
    "public.apartments.pagination.outOfRange":
      "Чунин саҳифа вуҷуд надорад. Ба саҳифаи аввал баргардед.",

    // --- ҳолати холӣ ---
    "public.apartments.empty.title": "Ҳеҷ квартира ёфт нашуд",
    "public.apartments.empty.text": "Кӯшиш кунед филтрҳоро васеътар кунед ё онҳоро тоза кунед.",
    "public.apartments.empty.reset": "Филтрҳоро тоза кардан",

    // --- хатоҳо ---
    "public.apartments.error.title": "Каталог бор нашуд",
    "public.apartments.error.text": "Хатои муваққатӣ рух дод. Лутфан дубора кӯшиш кунед.",
    "public.apartments.error.retry": "Такрор кардан",
    "public.apartments.error.invalidFilter": "Яке аз филтрҳо нодуруст аст ва татбиқ нашуд.",
    "public.apartments.error.invalidSort": "Чунин тартиб дастгирӣ намешавад.",

    // --- панели мобилӣ ---
    "public.apartments.drawer.title": "Филтрҳо",
    "public.apartments.drawer.close": "Пӯшидан",
    "public.apartments.drawer.apply": "Натиҷаҳоро нишон додан",
    "public.apartments.drawer.reset": "Тоза кардан",

    // --- дастрасӣ ---
    "public.apartments.a11y.results": "Рӯйхати квартираҳо",
    "public.apartments.a11y.filters": "Панели филтрҳо",
    "public.apartments.a11y.pagination": "Гузариш байни саҳифаҳо",
    "public.apartments.a11y.loading": "Маълумот бор шуда истодааст",
    "public.apartments.a11y.sort": "Интихоби тартиб",
    "public.apartments.a11y.view": "Интихоби намуди намоиш",
  },

  ru: {
    // --- саҳифа ---
    "public.apartments.title": "Квартиры",
    "public.apartments.subtitle": "Подберите по проекту, комнатам, площади и цене.",
    "public.apartments.breadcrumb": "Квартиры",
    "public.apartments.metaDescription":
      "Каталог доступных квартир с фильтрами по проекту, комнатам, площади и цене.",

    // --- натиҷаҳо ---
    "public.apartments.results.title": "Результаты",
    "public.apartments.results.found": "Найдено",
    "public.apartments.results.showing": "Показано",
    "public.apartments.results.of": "из",
    "public.apartments.results.loading": "Загрузка…",
    "public.apartments.results.updating": "Результаты обновляются…",

    // --- ҷустуҷӯ ---
    "public.apartments.search.label": "Поиск",
    "public.apartments.search.placeholder": "Номер квартиры, проект или дом",
    "public.apartments.search.clear": "Очистить поиск",
    "public.apartments.search.submit": "Найти",

    // --- филтрҳо ---
    "public.apartments.filters.title": "Фильтры",
    "public.apartments.filters.open": "Открыть фильтры",
    "public.apartments.filters.close": "Закрыть фильтры",
    "public.apartments.filters.apply": "Применить",
    "public.apartments.filters.clearAll": "Сбросить всё",
    "public.apartments.filters.clearOne": "Убрать этот фильтр",
    "public.apartments.filters.any": "Любой",
    "public.apartments.filters.from": "От",
    "public.apartments.filters.to": "До",
    "public.apartments.filters.active": "Активные фильтры",
    "public.apartments.filters.empty": "Для этого фильтра нет вариантов.",
    "public.apartments.filters.project": "Проект",
    "public.apartments.filters.building": "Дом",
    "public.apartments.filters.floor": "Этаж",
    "public.apartments.filters.unitType": "Тип объекта",
    "public.apartments.filters.rooms": "Комнатность",
    "public.apartments.filters.bedrooms": "Спальни",
    "public.apartments.filters.area": "Площадь",
    "public.apartments.filters.price": "Цена",
    "public.apartments.filters.pricePerM2": "Цена за квадратный метр",
    "public.apartments.filters.currency": "Валюта",
    "public.apartments.filters.status": "Статус",
    "public.apartments.filters.finishing": "Отделка",
    "public.apartments.filters.orientation": "Ориентация",
    "public.apartments.filters.features": "Особенности",
    "public.apartments.filters.availableFrom": "Доступна с",
    "public.apartments.filters.currencyRequired": "Для фильтра по цене сначала выберите валюту.",

    // --- chip-ҳои филтри фаъол ---
    "public.apartments.chips.title": "Текущий выбор",
    "public.apartments.chips.remove": "Убрать",
    "public.apartments.chips.clearAll": "Сбросить все фильтры",

    // --- тартиб ---
    "public.apartments.sort.label": "Сортировка",
    "public.apartments.sort.featured": "Сначала рекомендованные",
    "public.apartments.sort.newest": "Сначала новые",
    "public.apartments.sort.price_asc": "Цена: сначала дешевле",
    "public.apartments.sort.price_desc": "Цена: сначала дороже",
    "public.apartments.sort.area_asc": "Площадь: сначала меньше",
    "public.apartments.sort.area_desc": "Площадь: сначала больше",
    "public.apartments.sort.floor_asc": "Этаж: снизу вверх",
    "public.apartments.sort.floor_desc": "Этаж: сверху вниз",
    "public.apartments.sort.rooms_asc": "Комнаты: по возрастанию",
    "public.apartments.sort.rooms_desc": "Комнаты: по убыванию",
    "public.apartments.sort.availability": "Сначала доступные",

    // --- намуди намоиш ---
    "public.apartments.view.label": "Вид",
    "public.apartments.view.grid": "Плитка",
    "public.apartments.view.list": "Список",

    // --- ҳолат ---
    "public.apartments.status.available": "Свободна",
    "public.apartments.status.reserved": "Забронирована",
    "public.apartments.status.sold": "Продана",
    "public.apartments.status.not_available": "Недоступна",
    "public.apartments.status.hidden": "Статус не показывается",

    // --- нарх ---
    "public.apartments.price.hidden": "Цена по запросу",
    "public.apartments.price.on_request": "Цена не указана",
    "public.apartments.price.total": "Полная стоимость",
    "public.apartments.price.perM2": "Цена за м²",

    // --- ороиш ---
    "public.apartments.finishing.none": "Без отделки",
    "public.apartments.finishing.rough": "Черновая отделка",
    "public.apartments.finishing.pre_finished": "Предчистовая",
    "public.apartments.finishing.finished": "С отделкой",
    "public.apartments.finishing.turnkey": "Под ключ",
    "public.apartments.finishing.designer": "Дизайнерская",

    // --- самт ---
    "public.apartments.orientation.north": "Север",
    "public.apartments.orientation.north_east": "Северо-восток",
    "public.apartments.orientation.east": "Восток",
    "public.apartments.orientation.south_east": "Юго-восток",
    "public.apartments.orientation.south": "Юг",
    "public.apartments.orientation.south_west": "Юго-запад",
    "public.apartments.orientation.west": "Запад",
    "public.apartments.orientation.north_west": "Северо-запад",
    "public.apartments.orientation.multiple": "На несколько сторон",
    "public.apartments.orientation.unknown": "Ориентация не указана",

    // --- категорияи навъи объект ---
    "public.apartments.type.residential": "Жилой",
    "public.apartments.type.commercial": "Коммерческий",
    "public.apartments.type.parking": "Паркинг",
    "public.apartments.type.storage": "Кладовая",
    "public.apartments.type.technical": "Технический",
    "public.apartments.type.land": "Земля",
    "public.apartments.type.other": "Прочее",

    // --- корт ---
    "public.apartments.card.rooms": "Комнаты",
    "public.apartments.card.area": "Площадь",
    "public.apartments.card.floor": "Этаж",
    "public.apartments.card.project": "Проект",
    "public.apartments.card.building": "Дом",
    "public.apartments.card.unitNumber": "Номер квартиры",
    "public.apartments.card.unitNumberHidden": "Номер не показывается",
    "public.apartments.card.features": "Особенности",
    "public.apartments.card.featured": "Рекомендуем",
    "public.apartments.card.noImage": "Нет изображения",
    "public.apartments.card.details": "Подробнее",
    "public.apartments.card.availableFrom": "Доступна с",
    "public.apartments.card.floorPlan": "План этажа",

    // --- воҳидҳо ---
    "public.apartments.units.area": "м²",
    "public.apartments.units.perArea": "за м²",
    "public.apartments.units.floorShort": "эт.",

    // --- саҳифабандӣ ---
    "public.apartments.pagination.previous": "Назад",
    "public.apartments.pagination.next": "Вперёд",
    "public.apartments.pagination.first": "Первая",
    "public.apartments.pagination.last": "Последняя",
    "public.apartments.pagination.page": "Страница",
    "public.apartments.pagination.of": "из",
    "public.apartments.pagination.pageSize": "На странице",
    "public.apartments.pagination.outOfRange":
      "Такой страницы нет. Вернитесь на первую страницу.",

    // --- ҳолати холӣ ---
    "public.apartments.empty.title": "Квартиры не найдены",
    "public.apartments.empty.text": "Попробуйте расширить условия поиска или сбросить фильтры.",
    "public.apartments.empty.reset": "Сбросить фильтры",

    // --- хатоҳо ---
    "public.apartments.error.title": "Каталог не загрузился",
    "public.apartments.error.text": "Произошла временная ошибка. Пожалуйста, попробуйте ещё раз.",
    "public.apartments.error.retry": "Повторить",
    "public.apartments.error.invalidFilter": "Один из фильтров некорректен и не был применён.",
    "public.apartments.error.invalidSort": "Такая сортировка не поддерживается.",

    // --- панели мобилӣ ---
    "public.apartments.drawer.title": "Фильтры",
    "public.apartments.drawer.close": "Закрыть",
    "public.apartments.drawer.apply": "Показать результаты",
    "public.apartments.drawer.reset": "Сбросить",

    // --- дастрасӣ ---
    "public.apartments.a11y.results": "Список квартир",
    "public.apartments.a11y.filters": "Панель фильтров",
    "public.apartments.a11y.pagination": "Переход между страницами",
    "public.apartments.a11y.loading": "Данные загружаются",
    "public.apartments.a11y.sort": "Выбор сортировки",
    "public.apartments.a11y.view": "Выбор вида отображения",
  },

  en: {
    // --- саҳифа ---
    "public.apartments.title": "Apartments",
    "public.apartments.subtitle": "Filter by project, rooms, area and price.",
    "public.apartments.breadcrumb": "Apartments",
    "public.apartments.metaDescription":
      "Catalogue of available apartments with project, rooms, area and price filters.",

    // --- натиҷаҳо ---
    "public.apartments.results.title": "Results",
    "public.apartments.results.found": "Found",
    "public.apartments.results.showing": "Showing",
    "public.apartments.results.of": "of",
    "public.apartments.results.loading": "Loading…",
    "public.apartments.results.updating": "Updating results…",

    // --- ҷустуҷӯ ---
    "public.apartments.search.label": "Search",
    "public.apartments.search.placeholder": "Apartment number, project or building",
    "public.apartments.search.clear": "Clear search",
    "public.apartments.search.submit": "Search",

    // --- филтрҳо ---
    "public.apartments.filters.title": "Filters",
    "public.apartments.filters.open": "Open filters",
    "public.apartments.filters.close": "Close filters",
    "public.apartments.filters.apply": "Apply",
    "public.apartments.filters.clearAll": "Clear all",
    "public.apartments.filters.clearOne": "Remove this filter",
    "public.apartments.filters.any": "Any",
    "public.apartments.filters.from": "From",
    "public.apartments.filters.to": "To",
    "public.apartments.filters.active": "Active filters",
    "public.apartments.filters.empty": "No options for this filter.",
    "public.apartments.filters.project": "Project",
    "public.apartments.filters.building": "Building",
    "public.apartments.filters.floor": "Floor",
    "public.apartments.filters.unitType": "Unit type",
    "public.apartments.filters.rooms": "Rooms",
    "public.apartments.filters.bedrooms": "Bedrooms",
    "public.apartments.filters.area": "Area",
    "public.apartments.filters.price": "Price",
    "public.apartments.filters.pricePerM2": "Price per square metre",
    "public.apartments.filters.currency": "Currency",
    "public.apartments.filters.status": "Status",
    "public.apartments.filters.finishing": "Finishing",
    "public.apartments.filters.orientation": "Orientation",
    "public.apartments.filters.features": "Features",
    "public.apartments.filters.availableFrom": "Available from",
    "public.apartments.filters.currencyRequired": "Choose a currency before filtering by price.",

    // --- chip-ҳои филтри фаъол ---
    "public.apartments.chips.title": "Current selection",
    "public.apartments.chips.remove": "Remove",
    "public.apartments.chips.clearAll": "Clear all filters",

    // --- тартиб ---
    "public.apartments.sort.label": "Sort",
    "public.apartments.sort.featured": "Featured first",
    "public.apartments.sort.newest": "Newest first",
    "public.apartments.sort.price_asc": "Price: low to high",
    "public.apartments.sort.price_desc": "Price: high to low",
    "public.apartments.sort.area_asc": "Area: small to large",
    "public.apartments.sort.area_desc": "Area: large to small",
    "public.apartments.sort.floor_asc": "Floor: low to high",
    "public.apartments.sort.floor_desc": "Floor: high to low",
    "public.apartments.sort.rooms_asc": "Rooms: fewest first",
    "public.apartments.sort.rooms_desc": "Rooms: most first",
    "public.apartments.sort.availability": "Available first",

    // --- намуди намоиш ---
    "public.apartments.view.label": "View",
    "public.apartments.view.grid": "Grid",
    "public.apartments.view.list": "List",

    // --- ҳолат ---
    "public.apartments.status.available": "Available",
    "public.apartments.status.reserved": "Reserved",
    "public.apartments.status.sold": "Sold",
    "public.apartments.status.not_available": "Not available",
    "public.apartments.status.hidden": "Status is not shown",

    // --- нарх ---
    "public.apartments.price.hidden": "Price on request",
    "public.apartments.price.on_request": "Price not set",
    "public.apartments.price.total": "Total price",
    "public.apartments.price.perM2": "Price per m²",

    // --- ороиш ---
    "public.apartments.finishing.none": "No finishing",
    "public.apartments.finishing.rough": "Rough finishing",
    "public.apartments.finishing.pre_finished": "Pre-finished",
    "public.apartments.finishing.finished": "Finished",
    "public.apartments.finishing.turnkey": "Turnkey",
    "public.apartments.finishing.designer": "Designer",

    // --- самт ---
    "public.apartments.orientation.north": "North",
    "public.apartments.orientation.north_east": "North-east",
    "public.apartments.orientation.east": "East",
    "public.apartments.orientation.south_east": "South-east",
    "public.apartments.orientation.south": "South",
    "public.apartments.orientation.south_west": "South-west",
    "public.apartments.orientation.west": "West",
    "public.apartments.orientation.north_west": "North-west",
    "public.apartments.orientation.multiple": "Multiple sides",
    "public.apartments.orientation.unknown": "Orientation not specified",

    // --- категорияи навъи объект ---
    "public.apartments.type.residential": "Residential",
    "public.apartments.type.commercial": "Commercial",
    "public.apartments.type.parking": "Parking",
    "public.apartments.type.storage": "Storage",
    "public.apartments.type.technical": "Technical",
    "public.apartments.type.land": "Land",
    "public.apartments.type.other": "Other",

    // --- корт ---
    "public.apartments.card.rooms": "Rooms",
    "public.apartments.card.area": "Area",
    "public.apartments.card.floor": "Floor",
    "public.apartments.card.project": "Project",
    "public.apartments.card.building": "Building",
    "public.apartments.card.unitNumber": "Apartment number",
    "public.apartments.card.unitNumberHidden": "Number is not shown",
    "public.apartments.card.features": "Features",
    "public.apartments.card.featured": "Featured",
    "public.apartments.card.noImage": "No image",
    "public.apartments.card.details": "Details",
    "public.apartments.card.availableFrom": "Available from",
    "public.apartments.card.floorPlan": "Floor plan",

    // --- воҳидҳо ---
    "public.apartments.units.area": "m²",
    "public.apartments.units.perArea": "per m²",
    "public.apartments.units.floorShort": "fl.",

    // --- саҳифабандӣ ---
    "public.apartments.pagination.previous": "Previous",
    "public.apartments.pagination.next": "Next",
    "public.apartments.pagination.first": "First",
    "public.apartments.pagination.last": "Last",
    "public.apartments.pagination.page": "Page",
    "public.apartments.pagination.of": "of",
    "public.apartments.pagination.pageSize": "Per page",
    "public.apartments.pagination.outOfRange": "That page does not exist. Go back to page one.",

    // --- ҳолати холӣ ---
    "public.apartments.empty.title": "No apartments found",
    "public.apartments.empty.text": "Try widening your criteria or clearing the filters.",
    "public.apartments.empty.reset": "Clear filters",

    // --- хатоҳо ---
    "public.apartments.error.title": "The catalogue failed to load",
    "public.apartments.error.text": "A temporary error occurred. Please try again.",
    "public.apartments.error.retry": "Try again",
    "public.apartments.error.invalidFilter": "One of the filters is invalid and was not applied.",
    "public.apartments.error.invalidSort": "That sort order is not supported.",

    // --- панели мобилӣ ---
    "public.apartments.drawer.title": "Filters",
    "public.apartments.drawer.close": "Close",
    "public.apartments.drawer.apply": "Show results",
    "public.apartments.drawer.reset": "Reset",

    // --- дастрасӣ ---
    "public.apartments.a11y.results": "Apartment list",
    "public.apartments.a11y.filters": "Filter panel",
    "public.apartments.a11y.pagination": "Page navigation",
    "public.apartments.a11y.loading": "Data is loading",
    "public.apartments.a11y.sort": "Sort selection",
    "public.apartments.a11y.view": "Display mode selection",
  },
};

// Phase 4.6 — саҳифаи тафсилот ҳамон домен аст, на namespace-и нав: тести
// parity шумораи namespace-ҳоро ОШКОРО мебандад, ва ҷудо кардани `detail` ба
// бахши мустақил маънои домениро иваз мекард. Ҳамаи калидҳои `apartmentDetail`
// зери `public.apartments.detail.` мебошанд, бинобар ин ин ҷамъбаст ҳеҷ
// калиди каталогро намепӯшонад.
export const apartments: PublicNamespace = {
  tg: { ...catalog.tg, ...apartmentDetail.tg },
  ru: { ...catalog.ru, ...apartmentDetail.ru },
  en: { ...catalog.en, ...apartmentDetail.en },
};
