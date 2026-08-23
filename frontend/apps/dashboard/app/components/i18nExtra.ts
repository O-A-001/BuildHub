"use client";

// Луғати иловагии саҳифаҳои Лоиҳа/Бино.
//
// ЧАРО: `@buildhub/i18n` ба агенти дигар тааллуқ дорад ва ҳоло як қатор
// калидҳои ин домен (майдонҳои бино, иерархия, саҳифабандӣ ва ғ.) надорад.
// `useT` аввал ба луғати муштарак муроҷиат мекунад ва танҳо агар калид дар он
// НАБОШАД, ба ин луғати маҳаллӣ мегузарад. Ҳамин тавр, вақте калидҳо ба
// `@buildhub/i18n` кӯчонида шаванд, ҳеҷ як компонент тағйир намеёбад.
//
// ҚОИДА: дар компонентҳо матни сахткодшуда мамнӯъ — ҳама чиз тавассути `t()`.

import { useCallback } from "react";
import { DEFAULT_LOCALE, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import { useLocale } from "../locale";

type Dict = Record<string, string>;

const tg: Dict = {
  // --- саҳифабандӣ ---
  "pagination.label": "Саҳифабандӣ",
  "pagination.pageSize": "Дар саҳифа",
  "nav.breadcrumb": "Пайроҳа",
  "form.general": "Маълумоти асосӣ",
  "form.location": "Ҷойгиршавӣ",
  "form.schedule": "Мӯҳлатҳо",
  "form.metrics": "Масоҳат ва нарх",
  "form.structure": "Сохтор",
  "form.additional": "Маълумоти иловагӣ",
  "common.overview": "Шарҳи умумӣ",
  "common.quickLinks": "Бахшҳо",

  // --- филтрҳо ва амалҳои умумӣ ---
  "filter.includeArchived": "Бо бойгонӣ",
  "common.sort": "Мураттабсозӣ",
  "common.summary": "Хулоса",
  "common.uploading": "Бор шуда истодааст...",
  "common.new": "Нав",

  // --- майдонҳои лоиҳа ---
  "field.country": "Кишвар",
  "field.region": "Вилоят",
  "field.district": "Ноҳия",
  "field.latitude": "Арзи ҷуғрофӣ",
  "field.longitude": "Тӯли ҷуғрофӣ",
  "field.plannedStartDate": "Оғози нақшавӣ",
  "field.actualStartDate": "Оғози воқеӣ",
  "field.plannedCompletionDate": "Анҷоми нақшавӣ",
  "field.actualCompletionDate": "Анҷоми воқеӣ",
  "field.totalBuildingArea": "Масоҳати сохтмон",

  // --- майдонҳои бино ---
  "field.buildingNumber": "Рақами бино",
  "field.constructionType": "Навъи сохтмон",
  "field.floorsAboveGround": "Ошёнаҳо (рӯи замин)",
  "field.floorsBelowGround": "Ошёнаҳо (зери замин)",
  "field.saleableArea": "Масоҳати фурӯшӣ",

  // --- иерархия ---
  "nav.hierarchy": "Иерархия",
  "hierarchy.blocks": "Блокҳо",
  "hierarchy.entrances": "Даромадгоҳҳо",
  "hierarchy.floors": "Ошёнаҳо",
  "hierarchy.addBlock": "Иловаи блок",
  "hierarchy.addEntrance": "Иловаи даромадгоҳ",
  "hierarchy.addFloor": "Иловаи ошёна",
  "hierarchy.noBlock": "— бе блок —",
  "hierarchy.noEntrance": "— бе даромадгоҳ —",
  "field.floorType": "Навъи ошёна",
  "field.minFloor": "Ошёнаи ҳадди ақал",
  "field.maxFloor": "Ошёнаи ҳадди аксар",

  // --- ҳисобҳо ---
  "count.buildings": "Биноҳо",
  "count.blocks": "Блокҳо",
  "count.entrances": "Даромадгоҳҳо",
  "count.floors": "Ошёнаҳо",
  "count.units": "Объектҳо",

  // --- шоҳмот ---
  "chessboard.legend": "Афсона",
  "chessboard.openUnit": "Кушодани объект",

  // --- медиа ва ҳуҷҷатҳо ---
  "field.caption": "Шарҳ",
  "field.isCover": "Сурати асосӣ",
  "field.isConfidential": "Махфӣ",
  "field.size": "Ҳаҷм",
  "field.mediaKind": "Навъи медиа",
  "field.docType": "Навъи ҳуҷҷат",
  "media.coverHint":
    "Сурати асосӣ ва тартибро танҳо ҳангоми боркунӣ таъин кардан мумкин аст — API навсозии медиаро надорад.",
  "media.sortByOrder": "Аз рӯи тартиб",
  "media.sortByNewest": "Аввал навтарин",
  "media.noPreview": "Пешнамоиш дастрас нест",
  "error.duplicate": "Сабт бо ин қимат аллакай вуҷуд дорад.",
  "document.confidential": "Махфӣ",
};

const ru: Dict = {
  "pagination.label": "Постраничная навигация",
  "pagination.pageSize": "На странице",
  "nav.breadcrumb": "Навигационная цепочка",
  "form.general": "Основные данные",
  "form.location": "Расположение",
  "form.schedule": "Сроки",
  "form.metrics": "Площадь и цена",
  "form.structure": "Конструкция",
  "form.additional": "Дополнительно",
  "common.overview": "Обзор",
  "common.quickLinks": "Разделы",

  "filter.includeArchived": "Включая архив",
  "common.sort": "Сортировка",
  "common.summary": "Сводка",
  "common.uploading": "Загрузка...",
  "common.new": "Новый",

  "field.country": "Страна",
  "field.region": "Область",
  "field.district": "Район",
  "field.latitude": "Широта",
  "field.longitude": "Долгота",
  "field.plannedStartDate": "Плановое начало",
  "field.actualStartDate": "Фактическое начало",
  "field.plannedCompletionDate": "Плановое завершение",
  "field.actualCompletionDate": "Фактическое завершение",
  "field.totalBuildingArea": "Площадь застройки",

  "field.buildingNumber": "Номер здания",
  "field.constructionType": "Тип конструкции",
  "field.floorsAboveGround": "Этажей над землёй",
  "field.floorsBelowGround": "Этажей ниже земли",
  "field.saleableArea": "Продаваемая площадь",

  "nav.hierarchy": "Иерархия",
  "hierarchy.blocks": "Блоки",
  "hierarchy.entrances": "Подъезды",
  "hierarchy.floors": "Этажи",
  "hierarchy.addBlock": "Добавить блок",
  "hierarchy.addEntrance": "Добавить подъезд",
  "hierarchy.addFloor": "Добавить этаж",
  "hierarchy.noBlock": "— без блока —",
  "hierarchy.noEntrance": "— без подъезда —",
  "field.floorType": "Тип этажа",
  "field.minFloor": "Минимальный этаж",
  "field.maxFloor": "Максимальный этаж",

  "count.buildings": "Здания",
  "count.blocks": "Блоки",
  "count.entrances": "Подъезды",
  "count.floors": "Этажи",
  "count.units": "Объекты",

  "chessboard.legend": "Легенда",
  "chessboard.openUnit": "Открыть объект",

  "field.caption": "Подпись",
  "field.isCover": "Обложка",
  "field.isConfidential": "Конфиденциально",
  "field.size": "Размер",
  "field.mediaKind": "Тип медиа",
  "field.docType": "Тип документа",
  "media.coverHint":
    "Обложку и порядок можно задать только при загрузке — API не поддерживает изменение медиа.",
  "media.sortByOrder": "По порядку",
  "media.sortByNewest": "Сначала новые",
  "media.noPreview": "Предпросмотр недоступен",
  "error.duplicate": "Запись с таким значением уже существует.",
  "document.confidential": "Конфиденциально",
};

const en: Dict = {
  "pagination.label": "Pagination",
  "pagination.pageSize": "Per page",
  "nav.breadcrumb": "Breadcrumb",
  "form.general": "General",
  "form.location": "Location",
  "form.schedule": "Schedule",
  "form.metrics": "Area and price",
  "form.structure": "Structure",
  "form.additional": "Additional",
  "common.overview": "Overview",
  "common.quickLinks": "Sections",

  "filter.includeArchived": "Include archived",
  "common.sort": "Sort",
  "common.summary": "Summary",
  "common.uploading": "Uploading...",
  "common.new": "New",

  "field.country": "Country",
  "field.region": "Region",
  "field.district": "District",
  "field.latitude": "Latitude",
  "field.longitude": "Longitude",
  "field.plannedStartDate": "Planned start",
  "field.actualStartDate": "Actual start",
  "field.plannedCompletionDate": "Planned completion",
  "field.actualCompletionDate": "Actual completion",
  "field.totalBuildingArea": "Building area",

  "field.buildingNumber": "Building number",
  "field.constructionType": "Construction type",
  "field.floorsAboveGround": "Floors above ground",
  "field.floorsBelowGround": "Floors below ground",
  "field.saleableArea": "Saleable area",

  "nav.hierarchy": "Hierarchy",
  "hierarchy.blocks": "Blocks",
  "hierarchy.entrances": "Entrances",
  "hierarchy.floors": "Floors",
  "hierarchy.addBlock": "Add block",
  "hierarchy.addEntrance": "Add entrance",
  "hierarchy.addFloor": "Add floor",
  "hierarchy.noBlock": "— no block —",
  "hierarchy.noEntrance": "— no entrance —",
  "field.floorType": "Floor type",
  "field.minFloor": "Min floor",
  "field.maxFloor": "Max floor",

  "count.buildings": "Buildings",
  "count.blocks": "Blocks",
  "count.entrances": "Entrances",
  "count.floors": "Floors",
  "count.units": "Units",

  "chessboard.legend": "Legend",
  "chessboard.openUnit": "Open unit",

  "field.caption": "Caption",
  "field.isCover": "Cover",
  "field.isConfidential": "Confidential",
  "field.size": "Size",
  "field.mediaKind": "Media kind",
  "field.docType": "Document type",
  "media.coverHint":
    "The cover and the order can only be set at upload time — the API has no media update endpoint.",
  "media.sortByOrder": "By order",
  "media.sortByNewest": "Newest first",
  "media.noPreview": "No preview available",
  "error.duplicate": "A record with this value already exists.",
  "document.confidential": "Confidential",
};

const EXTRA: Record<Locale, Dict> = { tg, ru, en };

/** Тарҷума: аввал луғати муштарак, баъд луғати маҳаллӣ, дар охир худи калид. */
export function translateExtra(locale: Locale, key: string): string {
  if (hasTranslation(locale, key) || hasTranslation(DEFAULT_LOCALE, key)) {
    return translate(locale, key);
  }
  return EXTRA[locale][key] ?? EXTRA[DEFAULT_LOCALE][key] ?? key;
}

/** `t()`-и саҳифаҳои Лоиҳа/Бино. */
export function useT(): { t: (key: string) => string; locale: Locale } {
  const { locale } = useLocale();
  const t = useCallback((key: string) => translateExtra(locale, key), [locale]);
  return { t, locale };
}
