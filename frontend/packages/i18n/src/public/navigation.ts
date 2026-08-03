// Номҳои ПЕШФАРЗи менюи сайти оммавӣ.
//
// Tenant метавонад тавассути `PublicNavigationItem` номҳои худро диҳад
// (label_tg/ru/en аз bootstrap); ин калидҳо танҳо вақте истифода мешаванд, ки
// меню холӣ аст ё label-и мушаххас дода нашудааст. Рӯйхати route-ҳо ба
// ROUTE_ALLOWLIST-и backend мувофиқ аст:
// home|projects|apartments|about|contact|search|map|mortgage|favorites|compare.
//
// Бандҳои `search|favorites|compare` ҳамчун «амалҳои зуд»-и header низ
// истифода мешаванд (ниг. `app/components/PublicHeader.tsx`). Барои ҳисобкунак
// матни ҷудогона (`*Count`) лозим аст: он ба `aria-label` меравад, то хонандаи
// экран «Дилхоҳҳо — Шумораи дилхоҳҳо: 3»-ро бишнавад, на рақами танҳоро.

import type { PublicNamespace } from "./types";

export const navigation: PublicNamespace = {
  tg: {
    "public.navigation.label": "Менюи асосӣ",
    "public.navigation.home": "Асосӣ",
    "public.navigation.projects": "Лоиҳаҳо",
    "public.navigation.apartments": "Хонаҳо",
    "public.navigation.about": "Дар бораи мо",
    "public.navigation.contact": "Тамос",
    "public.navigation.search": "Ҷустуҷӯ",
    "public.navigation.map": "Харита",
    "public.navigation.mortgage": "Ипотека",
    "public.navigation.favorites": "Дилхоҳҳо",
    "public.navigation.compare": "Муқоиса",
    "public.navigation.favoritesCount": "Шумораи дилхоҳҳо",
    "public.navigation.compareCount": "Шумораи объектҳои муқоиса",
    "public.navigation.actionsLabel": "Амалҳои зуд",
    "public.navigation.mortgageCalc": "Дар калкулятор ҳисоб кардан",
    "public.navigation.apartmentActions": "Амалҳо бо квартира",
    "public.navigation.openMenu": "Кушодани меню",
    "public.navigation.closeMenu": "Пӯшидани меню",
    "public.navigation.mobileLabel": "Менюи мобилӣ",
    "public.navigation.footerLabel": "Менюи поёни саҳифа",
  },

  ru: {
    "public.navigation.label": "Главное меню",
    "public.navigation.home": "Главная",
    "public.navigation.projects": "Проекты",
    "public.navigation.apartments": "Квартиры",
    "public.navigation.about": "О нас",
    "public.navigation.contact": "Контакты",
    "public.navigation.search": "Поиск",
    "public.navigation.map": "Карта",
    "public.navigation.mortgage": "Ипотека",
    "public.navigation.favorites": "Избранное",
    "public.navigation.compare": "Сравнение",
    "public.navigation.favoritesCount": "Количество избранных",
    "public.navigation.compareCount": "Количество объектов в сравнении",
    "public.navigation.actionsLabel": "Быстрые действия",
    "public.navigation.mortgageCalc": "Рассчитать в калькуляторе",
    "public.navigation.apartmentActions": "Действия с квартирой",
    "public.navigation.openMenu": "Открыть меню",
    "public.navigation.closeMenu": "Закрыть меню",
    "public.navigation.mobileLabel": "Мобильное меню",
    "public.navigation.footerLabel": "Меню в подвале",
  },

  en: {
    "public.navigation.label": "Main menu",
    "public.navigation.home": "Home",
    "public.navigation.projects": "Projects",
    "public.navigation.apartments": "Apartments",
    "public.navigation.about": "About us",
    "public.navigation.contact": "Contact",
    "public.navigation.search": "Search",
    "public.navigation.map": "Map",
    "public.navigation.mortgage": "Mortgage",
    "public.navigation.favorites": "Favourites",
    "public.navigation.compare": "Comparison",
    "public.navigation.favoritesCount": "Number of favourites",
    "public.navigation.compareCount": "Number of apartments in the comparison",
    "public.navigation.actionsLabel": "Quick actions",
    "public.navigation.mortgageCalc": "Calculate in the calculator",
    "public.navigation.apartmentActions": "Apartment actions",
    "public.navigation.openMenu": "Open menu",
    "public.navigation.closeMenu": "Close menu",
    "public.navigation.mobileLabel": "Mobile menu",
    "public.navigation.footerLabel": "Footer menu",
  },
};
