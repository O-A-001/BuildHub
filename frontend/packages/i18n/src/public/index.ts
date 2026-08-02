// Ҷамъбасти луғати сайти оммавӣ (namespace-и `public.*`, Phase 4.1).
//
// Ҳамон намунаи `../crm/index.ts`: ҳар namespace файли ҷудогона дорад, ҷамъбаст
// бошад тавассути `mergeCrmNamespaces`-и МАВҶУДА меравад (утилитаи умумист —
// ҳангоми бархӯрди калид `Error` мепартояд ва номи ҳарду namespace-ро нишон
// медиҳад; дубораи он сохта намешавад).
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type` дар
// `./types`) — вагарна ҳалқаи даврии модулҳо пайдо мешуд.

import type { Locale } from "../index";
import { mergeCrmNamespaces } from "../crm";
import type { PublicNamespace, PublicNamespaceEntry } from "./types";

import { common } from "./common";
import { errors } from "./errors";
import { navigation } from "./navigation";
import { pages } from "./pages";
import { apartments } from "./apartments";
import { favorites } from "./favorites";
import { search } from "./search";
import { map } from "./map";
import { mortgage } from "./mortgage";

export type { PublicNamespace, PublicNamespaceEntry } from "./types";

export { common, errors, navigation, pages };
// Phase 4.5 — каталоги оммавии квартираҳо.
export { apartments };
// Phase 4.11 — дилхоҳҳо ва муқоиса.
export { favorites };
export { search };
export { map };
export { mortgage };

/**
 * Ҳамаи namespace-ҳои сайти оммавӣ бо ном.
 *
 * Тартиб муайян аст (аввал муштарак, баъд бо алифбо), то паёми хатои бархӯрд
 * ҳамеша якхела бошад ва тестҳо детерминистӣ монанд.
 */
export const publicNamespaces: readonly PublicNamespaceEntry[] = [
  ["common", common],
  ["navigation", navigation],
  ["errors", errors],
  ["pages", pages],
  ["apartments", apartments],
  ["favorites", favorites],
  ["search", search],
  ["map", map],
  ["mortgage", mortgage],
];

/**
 * Луғати ҳамвори сайти оммавӣ барои ҳар се забон.
 *
 * Объект бо се калиди ошкоро сохта мешавад, то TypeScript пуррагии
 * `Record<Locale, ...>`-ро худаш санҷад.
 */
export const publicMessages: Record<Locale, Record<string, string>> = {
  tg: mergeCrmNamespaces(publicNamespaces, "tg"),
  ru: mergeCrmNamespaces(publicNamespaces, "ru"),
  en: mergeCrmNamespaces(publicNamespaces, "en"),
};
