// Матнҳои ҷустуҷӯи ягонаи сайти оммавӣ (Phase 4.7, namespace-и
// `public.search.*`).
//
// ҚОИДАҲО (ҳамон қоидаҳои `./apartments.ts`):
//   1. ҲЕҶ enum-и хом дар UI. Ҳар навъи натиҷа, ҳар ҳолат ва ҳар навъи бахши
//      CMS калиди худро дорад; агар backend қимати ношиносе диҳад, компонент
//      худи қиматро НАМЕБАРОРАД, балки ба калиди умумӣ мегузарад.
//   2. ҲЕҶ placeholder-и интерполятсия (`{count}`) — тести parity онҳоро рад
//      мекунад. Ададҳо дар компонент алоҳида намоиш дода мешаванд.
//   3. Мазмуни tenant (номи лоиҳа, бино, шаҳр) аз API меояд ва ҳеҷ гоҳ дар ин
//      луғат сахткод намешавад.
//   4. Калидҳои нархи пинҳон/бо дархост ТАКРОР НАМЕШАВАНД: онҳо дар
//      `public.apartments.price.*` ҳастанд ва backend худи ҳамон калидро дар
//      `price_display` бармегардонад. Такрор кардани онҳо ду манбаи ҳақиқат
//      месохт.

import type { PublicNamespace } from "./types";

export const search: PublicNamespace = {
  tg: {
    // --- саҳифа ---
    "public.search.title": "Ҷустуҷӯ",
    "public.search.subtitle": "Дар лоиҳаҳо, биноҳо, квартираҳо ва саҳифаҳои сайт ҷустуҷӯ кунед.",
    "public.search.breadcrumb": "Ҷустуҷӯ",
    "public.search.metaDescription":
      "Ҷустуҷӯи ягона дар лоиҳаҳо, биноҳо, квартираҳо ва мазмуни сайт.",

    // --- майдони ҷустуҷӯ ---
    "public.search.input.label": "Матни ҷустуҷӯ",
    "public.search.input.placeholder": "Номи лоиҳа, бино, квартира ё шаҳр",
    "public.search.input.submit": "Ҷустуҷӯ кардан",
    "public.search.input.clear": "Тоза кардан",
    "public.search.input.hint": "Камаш ду аломат нависед.",

    // --- пешниҳодҳо ва таърих ---
    "public.search.suggestions.label": "Пешниҳодҳо",
    "public.search.history.title": "Ҷустуҷӯҳои охирин",
    "public.search.history.clear": "Таърихро тоза кардан",
    "public.search.history.remove": "Аз таърих хориҷ кардан",

    // --- натиҷаҳо ---
    "public.search.results.title": "Натиҷаҳо",
    "public.search.results.found": "Ёфт шуд",
    "public.search.results.loading": "Ҷустуҷӯ идома дорад…",
    "public.search.results.all": "Ҳама",

    // --- номи блокҳо ---
    "public.search.groups.projects": "Лоиҳаҳо",
    "public.search.groups.buildings": "Биноҳо",
    "public.search.groups.apartments": "Квартираҳо",
    "public.search.groups.content": "Саҳифаҳои сайт",

    // --- филтрҳо ---
    "public.search.filters.title": "Филтрҳо",
    "public.search.filters.open": "Кушодани филтрҳо",
    "public.search.filters.close": "Пӯшидани филтрҳо",
    "public.search.filters.apply": "Татбиқ кардан",
    "public.search.filters.clearAll": "Ҳамаро тоза кардан",
    "public.search.filters.any": "Ҳама",
    "public.search.filters.from": "Аз",
    "public.search.filters.to": "То",
    "public.search.filters.types": "Навъи натиҷа",
    "public.search.filters.project": "Лоиҳа",
    "public.search.filters.city": "Шаҳр",
    "public.search.filters.rooms": "Шумораи ҳуҷраҳо",
    "public.search.filters.price": "Нарх",
    "public.search.filters.area": "Масоҳат",
    "public.search.filters.currency": "Асъор",
    "public.search.filters.status": "Ҳолат",
    "public.search.filters.currencyRequired": "Барои филтри нарх аввал асъорро интихоб кунед.",
    "public.search.filters.scopeNote":
      "Филтрҳои квартира танҳо ба блоки квартираҳо дахл доранд.",

    // --- ҳолати квартира ---
    "public.search.status.available": "Дастрас",
    "public.search.status.reserved": "Банд",
    "public.search.status.sold": "Фурӯхта шуд",
    "public.search.status.not_available": "Дастнорас",

    // --- маълумоти корт ---
    "public.search.meta.city": "Шаҳр",
    "public.search.meta.status": "Ҳолат",
    "public.search.meta.project": "Лоиҳа",
    "public.search.meta.building": "Бино",
    "public.search.meta.rooms": "Ҳуҷраҳо",
    "public.search.meta.area": "Масоҳат",
    "public.search.meta.price": "Нарх",
    "public.search.meta.section": "Бахш",

    // --- навъи бахши CMS ---
    "public.search.section.hero": "Сарлавҳаи асосӣ",
    "public.search.section.company_intro": "Дар бораи ширкат",
    "public.search.section.featured_projects": "Лоиҳаҳои интихобӣ",
    "public.search.section.featured_apartments": "Квартираҳои интихобӣ",
    "public.search.section.statistics": "Рақамҳо",
    "public.search.section.advantages": "Бартариҳо",
    "public.search.section.testimonials": "Тақризҳо",
    "public.search.section.partners": "Шарикон",
    "public.search.section.contact_preview": "Тамос",
    "public.search.section.cta": "Даъват ба амал",
    "public.search.section.unknown": "Бахши сайт",

    // --- саҳифабандӣ ---
    "public.search.pagination.previous": "Қаблӣ",
    "public.search.pagination.next": "Навбатӣ",
    "public.search.pagination.page": "Саҳифа",
    "public.search.pagination.outOfRange": "Чунин саҳифа вуҷуд надорад.",

    // --- ҳолатҳо ---
    "public.search.empty.title": "Ҳеҷ чиз ёфт нашуд",
    "public.search.empty.text": "Матни дигар нависед ё филтрҳоро тоза кунед.",
    "public.search.start.title": "Ҷустуҷӯро оғоз кунед",
    "public.search.start.text": "Номи лоиҳа, бино, квартира ё шаҳрро нависед.",
    "public.search.error.title": "Ҷустуҷӯ иҷро нашуд",
    "public.search.error.text": "Дархостро такрор кунед ё каме дертар кӯшиш намоед.",
    "public.search.error.retry": "Такрор кардан",
    "public.search.error.invalidQuery": "Матни ҷустуҷӯ нодуруст ё хеле кӯтоҳ аст.",
    "public.search.error.invalidFilter": "Яке аз филтрҳо нодуруст аст.",

    // --- дастрасӣ ---
    "public.search.a11y.results": "Натиҷаҳои ҷустуҷӯ",
    "public.search.a11y.filters": "Филтрҳои ҷустуҷӯ",
    "public.search.a11y.pagination": "Саҳифабандии натиҷаҳо",
    "public.search.a11y.suggestions": "Рӯйхати пешниҳодҳо",
  },
  ru: {
    "public.search.title": "Поиск",
    "public.search.subtitle": "Ищите по проектам, зданиям, квартирам и страницам сайта.",
    "public.search.breadcrumb": "Поиск",
    "public.search.metaDescription":
      "Единый поиск по проектам, зданиям, квартирам и содержимому сайта.",

    "public.search.input.label": "Поисковый запрос",
    "public.search.input.placeholder": "Название проекта, здания, квартиры или город",
    "public.search.input.submit": "Найти",
    "public.search.input.clear": "Очистить",
    "public.search.input.hint": "Введите не менее двух символов.",

    "public.search.suggestions.label": "Подсказки",
    "public.search.history.title": "Недавние запросы",
    "public.search.history.clear": "Очистить историю",
    "public.search.history.remove": "Убрать из истории",

    "public.search.results.title": "Результаты",
    "public.search.results.found": "Найдено",
    "public.search.results.loading": "Идёт поиск…",
    "public.search.results.all": "Все",

    "public.search.groups.projects": "Проекты",
    "public.search.groups.buildings": "Здания",
    "public.search.groups.apartments": "Квартиры",
    "public.search.groups.content": "Страницы сайта",

    "public.search.filters.title": "Фильтры",
    "public.search.filters.open": "Открыть фильтры",
    "public.search.filters.close": "Закрыть фильтры",
    "public.search.filters.apply": "Применить",
    "public.search.filters.clearAll": "Сбросить всё",
    "public.search.filters.any": "Все",
    "public.search.filters.from": "От",
    "public.search.filters.to": "До",
    "public.search.filters.types": "Тип результата",
    "public.search.filters.project": "Проект",
    "public.search.filters.city": "Город",
    "public.search.filters.rooms": "Комнат",
    "public.search.filters.price": "Цена",
    "public.search.filters.area": "Площадь",
    "public.search.filters.currency": "Валюта",
    "public.search.filters.status": "Статус",
    "public.search.filters.currencyRequired": "Для фильтра по цене сначала выберите валюту.",
    "public.search.filters.scopeNote": "Фильтры квартир применяются только к блоку квартир.",

    "public.search.status.available": "Доступна",
    "public.search.status.reserved": "Забронирована",
    "public.search.status.sold": "Продана",
    "public.search.status.not_available": "Недоступна",

    "public.search.meta.city": "Город",
    "public.search.meta.status": "Статус",
    "public.search.meta.project": "Проект",
    "public.search.meta.building": "Здание",
    "public.search.meta.rooms": "Комнат",
    "public.search.meta.area": "Площадь",
    "public.search.meta.price": "Цена",
    "public.search.meta.section": "Раздел",

    "public.search.section.hero": "Главный экран",
    "public.search.section.company_intro": "О компании",
    "public.search.section.featured_projects": "Избранные проекты",
    "public.search.section.featured_apartments": "Избранные квартиры",
    "public.search.section.statistics": "Цифры",
    "public.search.section.advantages": "Преимущества",
    "public.search.section.testimonials": "Отзывы",
    "public.search.section.partners": "Партнёры",
    "public.search.section.contact_preview": "Контакты",
    "public.search.section.cta": "Призыв к действию",
    "public.search.section.unknown": "Раздел сайта",

    "public.search.pagination.previous": "Назад",
    "public.search.pagination.next": "Вперёд",
    "public.search.pagination.page": "Страница",
    "public.search.pagination.outOfRange": "Такой страницы нет.",

    "public.search.empty.title": "Ничего не найдено",
    "public.search.empty.text": "Измените запрос или сбросьте фильтры.",
    "public.search.start.title": "Начните поиск",
    "public.search.start.text": "Введите название проекта, здания, квартиры или города.",
    "public.search.error.title": "Поиск не выполнен",
    "public.search.error.text": "Повторите запрос или попробуйте чуть позже.",
    "public.search.error.retry": "Повторить",
    "public.search.error.invalidQuery": "Запрос некорректен или слишком короткий.",
    "public.search.error.invalidFilter": "Один из фильтров некорректен.",

    "public.search.a11y.results": "Результаты поиска",
    "public.search.a11y.filters": "Фильтры поиска",
    "public.search.a11y.pagination": "Постраничная навигация",
    "public.search.a11y.suggestions": "Список подсказок",
  },
  en: {
    "public.search.title": "Search",
    "public.search.subtitle": "Search across projects, buildings, apartments and site pages.",
    "public.search.breadcrumb": "Search",
    "public.search.metaDescription":
      "Unified search across projects, buildings, apartments and site content.",

    "public.search.input.label": "Search query",
    "public.search.input.placeholder": "Project, building, apartment or city",
    "public.search.input.submit": "Search",
    "public.search.input.clear": "Clear",
    "public.search.input.hint": "Enter at least two characters.",

    "public.search.suggestions.label": "Suggestions",
    "public.search.history.title": "Recent searches",
    "public.search.history.clear": "Clear history",
    "public.search.history.remove": "Remove from history",

    "public.search.results.title": "Results",
    "public.search.results.found": "Found",
    "public.search.results.loading": "Searching…",
    "public.search.results.all": "All",

    "public.search.groups.projects": "Projects",
    "public.search.groups.buildings": "Buildings",
    "public.search.groups.apartments": "Apartments",
    "public.search.groups.content": "Site pages",

    "public.search.filters.title": "Filters",
    "public.search.filters.open": "Open filters",
    "public.search.filters.close": "Close filters",
    "public.search.filters.apply": "Apply",
    "public.search.filters.clearAll": "Clear all",
    "public.search.filters.any": "Any",
    "public.search.filters.from": "From",
    "public.search.filters.to": "To",
    "public.search.filters.types": "Result type",
    "public.search.filters.project": "Project",
    "public.search.filters.city": "City",
    "public.search.filters.rooms": "Rooms",
    "public.search.filters.price": "Price",
    "public.search.filters.area": "Area",
    "public.search.filters.currency": "Currency",
    "public.search.filters.status": "Status",
    "public.search.filters.currencyRequired": "Choose a currency before filtering by price.",
    "public.search.filters.scopeNote": "Apartment filters apply to the apartment group only.",

    "public.search.status.available": "Available",
    "public.search.status.reserved": "Reserved",
    "public.search.status.sold": "Sold",
    "public.search.status.not_available": "Not available",

    "public.search.meta.city": "City",
    "public.search.meta.status": "Status",
    "public.search.meta.project": "Project",
    "public.search.meta.building": "Building",
    "public.search.meta.rooms": "Rooms",
    "public.search.meta.area": "Area",
    "public.search.meta.price": "Price",
    "public.search.meta.section": "Section",

    "public.search.section.hero": "Hero",
    "public.search.section.company_intro": "About the company",
    "public.search.section.featured_projects": "Featured projects",
    "public.search.section.featured_apartments": "Featured apartments",
    "public.search.section.statistics": "Numbers",
    "public.search.section.advantages": "Advantages",
    "public.search.section.testimonials": "Testimonials",
    "public.search.section.partners": "Partners",
    "public.search.section.contact_preview": "Contacts",
    "public.search.section.cta": "Call to action",
    "public.search.section.unknown": "Site section",

    "public.search.pagination.previous": "Previous",
    "public.search.pagination.next": "Next",
    "public.search.pagination.page": "Page",
    "public.search.pagination.outOfRange": "This page does not exist.",

    "public.search.empty.title": "Nothing found",
    "public.search.empty.text": "Try a different query or clear the filters.",
    "public.search.start.title": "Start searching",
    "public.search.start.text": "Enter a project, building, apartment or city name.",
    "public.search.error.title": "Search failed",
    "public.search.error.text": "Repeat the request or try again a little later.",
    "public.search.error.retry": "Retry",
    "public.search.error.invalidQuery": "The query is invalid or too short.",
    "public.search.error.invalidFilter": "One of the filters is invalid.",

    "public.search.a11y.results": "Search results",
    "public.search.a11y.filters": "Search filters",
    "public.search.a11y.pagination": "Results pagination",
    "public.search.a11y.suggestions": "Suggestion list",
  },
};
