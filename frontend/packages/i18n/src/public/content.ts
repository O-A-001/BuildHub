// Матнҳои CMS-и мазмуни оммавӣ (Phase 4.12, namespace-и `public.content.*`).
//
// ҚОИДАҲО (ҳамон қоидаҳои `./apartments.ts`):
//   1. ҲЕҶ enum-и хом дар UI. Ҳар навъи мазмун ва ҳар ҳолат калиди худро
//      дорад; агар backend қимати ношиносе диҳад, компонент ба матни умумӣ
//      мегузарад, вале калиди хомро ҳеҷ гоҳ намебарорад.
//   2. ҲЕҶ placeholder-и интерполятсия (`{count}` ва монанди он) — тести
//      parity онҳоро рад мекунад. Ададҳо дар компонент ҷудо render мешаванд.
//   3. Мазмуни tenant (сарлавҳаи хабар, матни FAQ, номи рубрика) аз API
//      меояд ва ҳеҷ гоҳ дар ин луғат сахткод намешавад.
//   4. Калидҳои сегменти route (`news`, `blog`, `faq`, `promotions`) АЙНАН
//      ҳамон сегментҳоеанд, ки backend дар `detail_path` бармегардонад
//      (`apps/public_site/services_content.py`: `DETAIL_ROUTE_BY_TYPE`).
//      Тағйири ном ҳатман дар ҳарду ҷо.

import type { PublicNamespace } from "./types";

export const content: PublicNamespace = {
  tg: {
    // --- бахшҳо ---
    "public.content.news.title": "Хабарҳо",
    "public.content.news.subtitle": "Хабарҳои охирини ширкат ва лоиҳаҳо.",
    "public.content.news.metaDescription":
      "Хабарҳои ширкат: рафти сохтмон, кушодашавӣ ва эълонҳо.",
    "public.content.blog.title": "Блог",
    "public.content.blog.subtitle": "Мақолаҳо дар бораи хона, ипотека ва бозор.",
    "public.content.blog.metaDescription":
      "Мақолаҳои муфид дар бораи интихоби хона, ипотека ва раванди харид.",
    "public.content.faq.title": "Саволҳои зуд-зуд додашаванда",
    "public.content.faq.subtitle": "Ҷавоби кӯтоҳ ба саволҳои асосии муштариён.",
    "public.content.faq.metaDescription":
      "Ҷавоб ба саволҳои маъмул дар бораи харид, банд ва ҳуҷҷатҳо.",
    "public.content.promotions.title": "Аксияҳо",
    "public.content.promotions.subtitle": "Пешниҳодҳои фоиданоки муҳлатнок.",
    "public.content.promotions.metaDescription":
      "Аксияҳо ва пешниҳодҳои махсуси ҷорӣ.",

    // --- рӯйхат ---
    "public.content.list.results": "Натиҷаҳо",
    "public.content.list.found": "Ёфт шуд",
    "public.content.list.loading": "Бор шуда истодааст…",
    "public.content.list.empty.title": "Ҳанӯз ҳеҷ чиз нест",
    "public.content.list.empty.text": "Ин бахш ҳанӯз мазмуни нашршуда надорад.",
    "public.content.list.error.title": "Мазмун бор нашуд",
    "public.content.list.error.text": "Пас аз чанд лаҳза аз нав кӯшиш кунед.",
    "public.content.list.region": "Рӯйхати мазмун",

    // --- корт ---
    "public.content.card.readMore": "Пурра хондан",
    "public.content.card.published": "Нашр шуд",
    "public.content.card.featured": "Тавсияшуда",
    "public.content.card.category": "Рубрика",

    // --- филтрҳо ---
    "public.content.filters.category": "Рубрика",
    "public.content.filters.all": "Ҳама",
    "public.content.filters.sort": "Тартиб",
    "public.content.sort.newest": "Аввал навтарин",
    "public.content.sort.oldest": "Аввал кӯҳнатарин",
    "public.content.sort.order": "Тартиби таҳриргар",
    "public.content.sort.featured": "Аввал тавсияшуда",

    // --- саҳифабандӣ ---
    "public.content.pagination.label": "Саҳифаҳо",
    "public.content.pagination.previous": "Қаблӣ",
    "public.content.pagination.next": "Навбатӣ",
    "public.content.pagination.page": "Саҳифа",
    "public.content.pagination.of": "аз",

    // --- мақола ---
    "public.content.article.backToList": "Ба рӯйхат баргаштан",
    "public.content.article.body": "Матни мақола",
    "public.content.article.updated": "Навсозӣ шуд",

    // --- FAQ ---
    "public.content.faq.expand": "Кушодани ҷавоб",
    "public.content.faq.collapse": "Пӯшидани ҷавоб",
    "public.content.faq.region": "Саволҳо ва ҷавобҳо",

    // --- аксия ---
    "public.content.promo.badge": "Аксия",
    "public.content.promo.until": "То",
    "public.content.promo.from": "Аз",
    "public.content.promo.endingSoon": "Ба охир мерасад",

    // --- баннер ---
    "public.content.banner.region": "Эълон",
    "public.content.banner.close": "Пӯшидан",

    // --- пешнамоиш ---
    "public.content.preview.badge": "Пешнамоиш",
    "public.content.preview.note": "Ин мазмуни нанашршуда аст ва индекс намешавад.",
  },
  ru: {
    "public.content.news.title": "Новости",
    "public.content.news.subtitle": "Последние новости компании и проектов.",
    "public.content.news.metaDescription":
      "Новости компании: ход строительства, открытия и объявления.",
    "public.content.blog.title": "Блог",
    "public.content.blog.subtitle": "Статьи о жилье, ипотеке и рынке.",
    "public.content.blog.metaDescription":
      "Полезные статьи о выборе квартиры, ипотеке и процессе покупки.",
    "public.content.faq.title": "Частые вопросы",
    "public.content.faq.subtitle": "Короткие ответы на основные вопросы клиентов.",
    "public.content.faq.metaDescription":
      "Ответы на частые вопросы о покупке, бронировании и документах.",
    "public.content.promotions.title": "Акции",
    "public.content.promotions.subtitle": "Выгодные предложения с ограниченным сроком.",
    "public.content.promotions.metaDescription": "Текущие акции и специальные предложения.",

    "public.content.list.results": "Результаты",
    "public.content.list.found": "Найдено",
    "public.content.list.loading": "Загрузка…",
    "public.content.list.empty.title": "Пока пусто",
    "public.content.list.empty.text": "В этом разделе ещё нет опубликованных материалов.",
    "public.content.list.error.title": "Не удалось загрузить",
    "public.content.list.error.text": "Повторите попытку через несколько секунд.",
    "public.content.list.region": "Список материалов",

    "public.content.card.readMore": "Читать полностью",
    "public.content.card.published": "Опубликовано",
    "public.content.card.featured": "Рекомендуем",
    "public.content.card.category": "Рубрика",

    "public.content.filters.category": "Рубрика",
    "public.content.filters.all": "Все",
    "public.content.filters.sort": "Сортировка",
    "public.content.sort.newest": "Сначала новые",
    "public.content.sort.oldest": "Сначала старые",
    "public.content.sort.order": "Порядок редактора",
    "public.content.sort.featured": "Сначала рекомендуемые",

    "public.content.pagination.label": "Страницы",
    "public.content.pagination.previous": "Назад",
    "public.content.pagination.next": "Вперёд",
    "public.content.pagination.page": "Страница",
    "public.content.pagination.of": "из",

    "public.content.article.backToList": "Вернуться к списку",
    "public.content.article.body": "Текст статьи",
    "public.content.article.updated": "Обновлено",

    "public.content.faq.expand": "Показать ответ",
    "public.content.faq.collapse": "Скрыть ответ",
    "public.content.faq.region": "Вопросы и ответы",

    "public.content.promo.badge": "Акция",
    "public.content.promo.until": "До",
    "public.content.promo.from": "С",
    "public.content.promo.endingSoon": "Скоро завершится",

    "public.content.banner.region": "Объявление",
    "public.content.banner.close": "Закрыть",

    "public.content.preview.badge": "Предпросмотр",
    "public.content.preview.note": "Это неопубликованный материал, он не индексируется.",
  },
  en: {
    "public.content.news.title": "News",
    "public.content.news.subtitle": "Latest company and project news.",
    "public.content.news.metaDescription":
      "Company news: construction progress, openings and announcements.",
    "public.content.blog.title": "Blog",
    "public.content.blog.subtitle": "Articles about homes, mortgages and the market.",
    "public.content.blog.metaDescription":
      "Useful articles about choosing a home, mortgages and the buying process.",
    "public.content.faq.title": "Frequently asked questions",
    "public.content.faq.subtitle": "Short answers to the questions customers ask most.",
    "public.content.faq.metaDescription":
      "Answers to common questions about buying, reserving and paperwork.",
    "public.content.promotions.title": "Promotions",
    "public.content.promotions.subtitle": "Time-limited offers worth checking.",
    "public.content.promotions.metaDescription": "Current promotions and special offers.",

    "public.content.list.results": "Results",
    "public.content.list.found": "Found",
    "public.content.list.loading": "Loading…",
    "public.content.list.empty.title": "Nothing here yet",
    "public.content.list.empty.text": "This section has no published items yet.",
    "public.content.list.error.title": "Could not load",
    "public.content.list.error.text": "Please try again in a few seconds.",
    "public.content.list.region": "Content list",

    "public.content.card.readMore": "Read more",
    "public.content.card.published": "Published",
    "public.content.card.featured": "Featured",
    "public.content.card.category": "Category",

    "public.content.filters.category": "Category",
    "public.content.filters.all": "All",
    "public.content.filters.sort": "Sort",
    "public.content.sort.newest": "Newest first",
    "public.content.sort.oldest": "Oldest first",
    "public.content.sort.order": "Editor order",
    "public.content.sort.featured": "Featured first",

    "public.content.pagination.label": "Pages",
    "public.content.pagination.previous": "Previous",
    "public.content.pagination.next": "Next",
    "public.content.pagination.page": "Page",
    "public.content.pagination.of": "of",

    "public.content.article.backToList": "Back to the list",
    "public.content.article.body": "Article body",
    "public.content.article.updated": "Updated",

    "public.content.faq.expand": "Show the answer",
    "public.content.faq.collapse": "Hide the answer",
    "public.content.faq.region": "Questions and answers",

    "public.content.promo.badge": "Promotion",
    "public.content.promo.until": "Until",
    "public.content.promo.from": "From",
    "public.content.promo.endingSoon": "Ending soon",

    "public.content.banner.region": "Announcement",
    "public.content.banner.close": "Close",

    "public.content.preview.badge": "Preview",
    "public.content.preview.note": "This item is unpublished and is not indexed.",
  },
};
