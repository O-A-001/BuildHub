// Форматкунии маркерҳо барои намоиш.
//
// Ҳеҷ матни корбар ин ҷо сахткод намешавад — ҳамааш калиди i18n аст ва
// тавассути `t` мегузарад. Ададҳои пулӣ ҳамеша аз САТРИ Decimal-и backend
// сохта мешаванд (`formatMoney`), ҳеҷ гоҳ аз `parseFloat`.

import { formatMoney, type Locale } from "@buildhub/i18n";

import { MAP, type Translate } from "./messages";
import type { MapLocation, ProjectLocation } from "./types";

/** Оё ин маркери лоиҳа аст? (муҳофизи навъ барои `MapLocation`). */
export function isProjectLocation(item: MapLocation): item is ProjectLocation {
  return item.kind === "project";
}

/** Калиди i18n-и навъи маркер. */
export function markerKindKey(item: MapLocation): string {
  return item.kind === "project" ? MAP.markerProject : MAP.markerOffice;
}

/**
 * Матни дастрасии маркер.
 *
 * Тугмаи маркер танҳо аломати графикӣ дорад, бинобар ин `aria-label` ҲАТМАН
 * навъ ва номро дар бар мегирад — вагарна хонандаи экран танҳо «button»
 * мешунид.
 */
export function markerLabel(item: MapLocation, t: Translate): string {
  return `${t(markerKindKey(item))}: ${item.title}`;
}

/** Матни дастрасии кластер: навъ + шумораи объектҳо. */
export function clusterLabel(count: number, t: Translate): string {
  return `${t(MAP.cluster)}: ${count}`;
}

/**
 * Нархи «аз …» барои корти пешнамоиш.
 *
 * `starting_price === null` маънои «пинҳон ё нест» дорад — дар ин ҳолат
 * сатри холӣ бармегардад ва сатри тамоман render НАМЕШАВАД (§4-и сиёсати
 * нарх: ҳеҷ «0» ва ҳеҷ «—»-и гумроҳкунанда).
 */
export function formatStartingPrice(locale: Locale, item: ProjectLocation): string {
  if (item.starting_price === null || item.currency === null) return "";
  return formatMoney(locale, item.starting_price, item.currency);
}

/**
 * Матни суроға.
 *
 * Backend аллакай `location_label` ё «шаҳр, ноҳия»-ро медиҳад; агар ҳарду
 * набошанд, сатри холӣ бармегардад ва блоки суроға render намешавад.
 */
export function locationAddress(item: MapLocation): string {
  return item.address.trim();
}
