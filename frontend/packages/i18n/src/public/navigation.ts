// Номҳои ПЕШФАРЗи менюи сайти оммавӣ.
//
// Tenant метавонад тавассути `PublicNavigationItem` номҳои худро диҳад
// (label_tg/ru/en аз bootstrap); ин калидҳо танҳо вақте истифода мешаванд, ки
// меню холӣ аст ё label-и мушаххас дода нашудааст. Рӯйхати route-ҳо ба
// ROUTE_ALLOWLIST-и backend мувофиқ аст: home|projects|apartments|about|contact.

import type { PublicNamespace } from "./types";

export const navigation: PublicNamespace = {
  tg: {
    "public.navigation.label": "Менюи асосӣ",
    "public.navigation.home": "Асосӣ",
    "public.navigation.projects": "Лоиҳаҳо",
    "public.navigation.apartments": "Хонаҳо",
    "public.navigation.about": "Дар бораи мо",
    "public.navigation.contact": "Тамос",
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
    "public.navigation.openMenu": "Open menu",
    "public.navigation.closeMenu": "Close menu",
    "public.navigation.mobileLabel": "Mobile menu",
    "public.navigation.footerLabel": "Footer menu",
  },
};
