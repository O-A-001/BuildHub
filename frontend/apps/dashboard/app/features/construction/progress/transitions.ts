// Ёварони СОФИ гузариши эълони пешрафт (тасдиқ / рад / бозгардонӣ).
//
// Ҳеҷ React ва ҳеҷ дархост — ҳамон ҷудокунии `rollup.ts`, то тест инҳоро бе
// дарахти React санҷида тавонад.
//
// *** ЧАРО ХАРИТАИ `to_status -> action`, НА `transition(to_status)` ***
// Backend барои ҳар гузариш роҳи ХУДРО дорад (`submit/`, `approve/`,
// `reject/`, `reverse/`) ва иҷозати худро (`views_progress.required_permissions`).
// Serializer-и умумии «ҳадафро худат нависӣ» вуҷуд НАДОРАД — ниг. шарҳи
// `packages/api-client/src/construction/progress.ts`.
//
// *** ЧАРО ЯК ҲОЛАТ БЕ AMAL МЕМОНАД ***
// Матритсаи сервер (`services_progress._TRANSITIONS`) аз `submitted` ва
// `rejected` ба `draft` низ иҷозат медиҳад, вале дар `views_progress` барои
// он ҳеҷ роҳ САБТ НАШУДААСТ. `progressTransitionAction` барои чунин ҳадаф
// `null` бармегардонад ва UI тугма НАМЕСОЗАД — тугмаи роҳи 404 маҳз ҳамон
// «муваффақияти дурӯғин» мебуд, ки ин кор онро мебандад.

import type { ProgressAllowedTransition, ProgressStatus } from "@buildhub/types";
import { QUALITY_PERMISSIONS } from "../quality/constants";

/** Методи `client.construction.progress`, ки ҳадафи гузариш ба он мувофиқ аст. */
export type ProgressTransitionAction = "submit" | "approve" | "reject" | "reverse";

const ACTIONS: Readonly<Partial<Record<ProgressStatus, ProgressTransitionAction>>> = {
  submitted: "submit",
  approved: "approve",
  rejected: "reject",
  reversed: "reverse",
};

/** Калиди тугма барои ҳар гузариш — ҳамаашон дар луғати `progress`. */
export const PROGRESS_TRANSITION_LABEL_KEYS: Readonly<Partial<Record<ProgressStatus, string>>> = {
  submitted: "construction.progress.action.submit",
  approved: "construction.progress.action.approve",
  rejected: "construction.progress.action.reject",
  reversed: "construction.progress.action.reverse",
};

/** Метод барои ҳадаф ё `null`, агар роҳ вуҷуд надошта бошад. */
export function progressTransitionAction(
  toStatus: ProgressStatus
): ProgressTransitionAction | null {
  return ACTIONS[toStatus] ?? null;
}

/**
 * Коди иҷозате, ки ин гузариш ВОҚЕАН талаб мекунад.
 *
 * `allowed_transitions_detail` танҳо иҷозати ИЛОВАГӢ мефиристад ва барои
 * `submit`/`reject` `null` мемонад (`services_progress.transition_extra_permission`) —
 * дар ҳоле ки худи роҳ ба ҳар ҳол `construction.manage` мехоҳад. Бе ин
 * fallback тугма барои корбари бе иҷозат фаъол менамуд ва 403-и сервер
 * мегирифт.
 */
export function progressTransitionPermission(option: ProgressAllowedTransition): string {
  const extra: string | null | undefined = option.required_permission;
  return typeof extra === "string" && extra !== "" ? extra : QUALITY_PERMISSIONS.manage;
}

/** Оё ин гузариш сатри НАВ месозад (яъне рӯйхат пурра нав шавад)? */
export function progressTransitionRebuildsList(toStatus: ProgressStatus): boolean {
  return progressTransitionAction(toStatus) === "reverse";
}
