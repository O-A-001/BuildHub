// Роҳҳои ВОҚЕИИ саҳифаҳои Маркази назорат (Phase 10.2–10.4).
//
// *** ЧАРО ИН ФАЙЛ ДАР ПАҲЛӮИ `shared/constants.ts` ҲАСТ ***
// `executiveRoutes`-и қабати муштарак дар мавҷи W1 навишта шудааст ва
// бахшҳои ОЯНДАРО (sales, financial, operations, risks, alerts, reports)
// низ дар бар мегирад. Ин мавҷ маҳз чор бахшро месозад ва ду роҳи нав
// лозим дорад (`/executive/projects…`, `/executive/settings`), ки дар он
// рӯйхат нестанд. Иваз кардани файли муштарак экранҳои гурӯҳҳои дигарро
// мешикаст, бинобар ин ин ҷо ФАҚАТ ИЛОВА мешавад — ҳеҷ роҳи мавҷуда
// такрор ё бознавис намешавад.

import { executiveRoutes as sharedRoutes } from "../shared";

export const executiveRoutes = {
  ...sharedRoutes,

  /** `/executive/projects` — рӯйхати лоиҳаҳо бо саломатӣ (§91). */
  projects: "/executive/projects",
  /** `/executive/projects/{id}` — тафсилоти як лоиҳа (§129, §130). */
  project: (id: string): string => `/executive/projects/${id}`,
  /** `/executive/projects/compare?ids=a,b` — ҷадвали муқоиса (§22). */
  compare: "/executive/projects/compare",
  /** `/executive/settings` — танзимоти шахсӣ ва намудҳои нигоҳдошташуда. */
  settings: "/executive/settings",
} as const;

/**
 * Истиноди банди «талаби амал» аз рӯи `source_link`.
 *
 * Backend НАВЪ ва ID медиҳад, на URL (қарордоди Phase 5–9): роҳи frontend
 * дар backend навишта намешавад. Навъи ношинос `null` бармегардонад ва UI
 * банди бе истинодро нишон медиҳад — саҳифа намешиканад.
 */
export function sourceLinkHref(link: { type: string; id: string }): string | null {
  if (link.type === "project") return executiveRoutes.project(link.id);
  if (link.type === "portfolio") return executiveRoutes.portfolioProject(link.id);
  return null;
}
