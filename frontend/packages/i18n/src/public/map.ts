// Матнҳои харита ва ҷойгиршавӣ (Phase 4.8, namespace-и `public.map.*`).
//
// ҚОИДАҲО (ҳамон қоидаҳои `./apartments.ts`):
//   1. ҲЕҶ placeholder-и интерполятсия (`{count}` ва монанди он) — тести
//      parity онҳоро рад мекунад. Ададҳо дар компонент ҷудо render мешаванд.
//   2. Мазмуни tenant (номи лоиҳа, суроға, шаҳр) аз API меояд ва ҳеҷ гоҳ дар
//      ин луғат сахткод намешавад.
//   3. Ҳар матни a11y (`aria-label`) калиди худро дорад: screen reader ҳеҷ
//      гоҳ калиди хом ё матни англисиро дар саҳифаи тоҷикӣ намешунавад.
//   4. Матни `disclaimer` ҲАТМИСТ: маркерҳо ҷойгиршавии ТАХМИНИИ лоиҳаро
//      нишон медиҳанд, на суроғаи дақиқи ҳуқуқиро — ин ваъдаи ҳуқуқист, на
//      ороиш.

import type { PublicNamespace } from "./types";

export const map: PublicNamespace = {
  tg: {
    // --- саҳифа ---
    "public.map.title": "Харитаи объектҳо",
    "public.map.subtitle": "Ҷойгиршавии лоиҳаҳо ва офиси мо дар харита ва рӯйхат.",
    "public.map.breadcrumb": "Харита",
    "public.map.metaDescription":
      "Харитаи лоиҳаҳои сохтмонӣ ва офиси ширкат бо суроға ва роҳи расидан.",
    "public.map.disclaimer":
      "Ҷойгиршавии маркерҳо тахминист ва барои роҳнамоӣ пешбинӣ шудааст.",

    // --- реҷаи намоиш ---
    "public.map.view.label": "Реҷаи намоиш",
    "public.map.view.map": "Харита",
    "public.map.view.list": "Рӯйхат",

    // --- маркерҳо ---
    "public.map.markers.title": "Объектҳо дар харита",
    "public.map.markers.projects": "Лоиҳаҳо",
    "public.map.markers.offices": "Офисҳо",
    "public.map.markers.total": "Ҳамагӣ",
    "public.map.markers.cluster": "Якчанд объект дар ин ҷо",
    "public.map.markers.clusterOpen": "Кушодани рӯйхати ин гурӯҳ",
    "public.map.markers.project": "Лоиҳа",
    "public.map.markers.office": "Офис",

    // --- корти пешнамоиш ---
    "public.map.preview.title": "Маълумоти объект",
    "public.map.preview.close": "Пӯшидан",
    "public.map.preview.address": "Суроға",
    "public.map.preview.status": "Ҳолат",
    "public.map.preview.availableUnits": "Квартираҳои дастрас",
    "public.map.preview.startingPrice": "Нарх аз",
    "public.map.preview.phone": "Телефон",
    "public.map.preview.email": "Почтаи электронӣ",
    "public.map.preview.select": "Интихоб кардани ин объект",

    // --- амалҳо ---
    "public.map.actions.details": "Тафсилот",
    "public.map.actions.openExternal": "Кушодан дар харитаи беруна",
    "public.map.actions.navigate": "Роҳнамоӣ",
    "public.map.actions.showOnMap": "Нишон додан дар харита",
    "public.map.actions.externalHint": "Дар равзанаи нав кушода мешавад",

    // --- ҳолатҳо ---
    "public.map.loading": "Харита бор шуда истодааст…",
    "public.map.empty.title": "Ҳанӯз ягон объект дар харита нест",
    "public.map.empty.text": "Ҳамин ки лоиҳа координати оммавӣ гирад, он ин ҷо пайдо мешавад.",
    "public.map.error.title": "Харита кушода нашуд",
    "public.map.error.text": "Хатои муваққатӣ рӯй дод. Лутфан дубора кӯшиш кунед.",
    "public.map.error.retry": "Аз нав кӯшиш кардан",

    // --- дастрасӣ ---
    "public.map.a11y.map": "Харитаи объектҳо",
    "public.map.a11y.list": "Рӯйхати объектҳо",
    "public.map.a11y.preview": "Корти пешнамоиши объект",
    "public.map.a11y.keyboardHint":
      "Маркерҳоро бо Tab ва тугмаҳои тирча интихоб кунед; ҳамаи объектҳо дар рӯйхати поён низ ҳастанд.",
    "public.map.a11y.coordinates": "Координатҳо",
  },
  ru: {
    // --- саҳифа ---
    "public.map.title": "Карта объектов",
    "public.map.subtitle": "Расположение проектов и нашего офиса на карте и в списке.",
    "public.map.breadcrumb": "Карта",
    "public.map.metaDescription":
      "Карта строительных проектов и офиса компании с адресами и маршрутом.",
    "public.map.disclaimer":
      "Расположение меток приблизительное и приведено для ориентира.",

    // --- реҷаи намоиш ---
    "public.map.view.label": "Режим отображения",
    "public.map.view.map": "Карта",
    "public.map.view.list": "Список",

    // --- маркерҳо ---
    "public.map.markers.title": "Объекты на карте",
    "public.map.markers.projects": "Проекты",
    "public.map.markers.offices": "Офисы",
    "public.map.markers.total": "Всего",
    "public.map.markers.cluster": "Несколько объектов здесь",
    "public.map.markers.clusterOpen": "Открыть список этой группы",
    "public.map.markers.project": "Проект",
    "public.map.markers.office": "Офис",

    // --- корти пешнамоиш ---
    "public.map.preview.title": "Информация об объекте",
    "public.map.preview.close": "Закрыть",
    "public.map.preview.address": "Адрес",
    "public.map.preview.status": "Статус",
    "public.map.preview.availableUnits": "Доступные квартиры",
    "public.map.preview.startingPrice": "Цена от",
    "public.map.preview.phone": "Телефон",
    "public.map.preview.email": "Электронная почта",
    "public.map.preview.select": "Выбрать этот объект",

    // --- амалҳо ---
    "public.map.actions.details": "Подробнее",
    "public.map.actions.openExternal": "Открыть во внешней карте",
    "public.map.actions.navigate": "Маршрут",
    "public.map.actions.showOnMap": "Показать на карте",
    "public.map.actions.externalHint": "Откроется в новом окне",

    // --- ҳолатҳо ---
    "public.map.loading": "Карта загружается…",
    "public.map.empty.title": "На карте пока нет объектов",
    "public.map.empty.text": "Как только у проекта появятся публичные координаты, он появится здесь.",
    "public.map.error.title": "Карту не удалось открыть",
    "public.map.error.text": "Произошла временная ошибка. Пожалуйста, попробуйте ещё раз.",
    "public.map.error.retry": "Попробовать снова",

    // --- дастрасӣ ---
    "public.map.a11y.map": "Карта объектов",
    "public.map.a11y.list": "Список объектов",
    "public.map.a11y.preview": "Карточка предпросмотра объекта",
    "public.map.a11y.keyboardHint":
      "Выбирайте метки клавишей Tab и стрелками; все объекты также перечислены в списке ниже.",
    "public.map.a11y.coordinates": "Координаты",
  },
  en: {
    // --- саҳифа ---
    "public.map.title": "Property map",
    "public.map.subtitle": "Where our projects and office are, on a map and as a list.",
    "public.map.breadcrumb": "Map",
    "public.map.metaDescription":
      "Map of construction projects and the company office, with addresses and directions.",
    "public.map.disclaimer": "Marker positions are approximate and provided for orientation only.",

    // --- реҷаи намоиш ---
    "public.map.view.label": "Display mode",
    "public.map.view.map": "Map",
    "public.map.view.list": "List",

    // --- маркерҳо ---
    "public.map.markers.title": "Locations on the map",
    "public.map.markers.projects": "Projects",
    "public.map.markers.offices": "Offices",
    "public.map.markers.total": "Total",
    "public.map.markers.cluster": "Several locations here",
    "public.map.markers.clusterOpen": "Open this group",
    "public.map.markers.project": "Project",
    "public.map.markers.office": "Office",

    // --- корти пешнамоиш ---
    "public.map.preview.title": "Location details",
    "public.map.preview.close": "Close",
    "public.map.preview.address": "Address",
    "public.map.preview.status": "Status",
    "public.map.preview.availableUnits": "Available apartments",
    "public.map.preview.startingPrice": "Price from",
    "public.map.preview.phone": "Phone",
    "public.map.preview.email": "Email",
    "public.map.preview.select": "Select this location",

    // --- амалҳо ---
    "public.map.actions.details": "Details",
    "public.map.actions.openExternal": "Open in an external map",
    "public.map.actions.navigate": "Directions",
    "public.map.actions.showOnMap": "Show on the map",
    "public.map.actions.externalHint": "Opens in a new window",

    // --- ҳолатҳо ---
    "public.map.loading": "Loading the map…",
    "public.map.empty.title": "No locations on the map yet",
    "public.map.empty.text": "A project appears here as soon as it has public coordinates.",
    "public.map.error.title": "The map could not be loaded",
    "public.map.error.text": "A temporary error occurred. Please try again.",
    "public.map.error.retry": "Try again",

    // --- дастрасӣ ---
    "public.map.a11y.map": "Property map",
    "public.map.a11y.list": "Location list",
    "public.map.a11y.preview": "Location preview card",
    "public.map.a11y.keyboardHint":
      "Use Tab and the arrow keys to move between markers; every location is also in the list below.",
    "public.map.a11y.coordinates": "Coordinates",
  },
};
