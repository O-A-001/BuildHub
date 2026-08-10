// Ҷамъбасти луғати модули қувваи корӣ (Phase 8) — ҳамон нақшаи
// `finance/index.ts`: namespace-ҳо ба се луғати ҲАМВОР ҷамъ мешаванд ва
// бархӯрди калид хомӯшона намегузарад (Error).
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type`
// дар `./types`) — вагарна ҳалқаи даврии модулҳо пайдо мешуд.

import type { Locale } from "../index";
import type { WorkforceNamespace, WorkforceNamespaceEntry } from "./types";

import { analytics } from "./analytics";
import { attendance } from "./attendance";
import { common } from "./common";
import { errors } from "./errors";
import { leave } from "./leave";
import { org } from "./org";
import { qualifications } from "./qualifications";
import { safety } from "./safety";
import { time } from "./time";
import { workers } from "./workers";

export type { WorkforceNamespace, WorkforceNamespaceEntry } from "./types";

export { analytics, attendance, common, errors, leave, org, qualifications, safety, time, workers };

/**
 * Ҳамаи namespace-ҳои модул бо ном. Тартиб муайян аст: аввал муштарак
 * (common/errors), баъд бахшҳо бо тартиби 8.1 -> 8.9.
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * Ҳар namespace якчанд префикси калид дорад (масалан `org` ҳам
 * `workforce.contractors.*`, ҳам `workforce.teams.*`, ҳам
 * `workforce.assignments.*`-ро дорад). Соҳибият дар
 * `__tests__/parity.test.ts` ошкоро сабт шудааст.
 */
export const workforceNamespaces: readonly WorkforceNamespaceEntry[] = [
  ["common", common],
  ["errors", errors],
  ["workers", workers],
  ["qualifications", qualifications],
  ["org", org],
  ["attendance", attendance],
  ["time", time],
  ["leave", leave],
  ["safety", safety],
  ["analytics", analytics],
];

/**
 * Namespace-ҳоро барои ЯК забон ба луғати ҳамвор ҷамъ мекунад; калиди
 * такрорӣ `Error` мепартояд ва номи ҲАРДУ namespace-ро нишон медиҳад.
 */
export function mergeWorkforceNamespaces(
  entries: readonly WorkforceNamespaceEntry[],
  locale: Locale
): Record<string, string> {
  const merged: Record<string, string> = {};
  const owner = new Map<string, string>();

  for (const [name, namespace] of entries) {
    for (const [key, value] of Object.entries(namespace[locale])) {
      const previous = owner.get(key);
      if (previous !== undefined) {
        throw new Error(
          `Калиди такрории i18n: "${key}" ҳам дар namespace-и «${previous}» ва ` +
            `ҳам дар «${name}» таъриф шудааст (забони "${locale}").`
        );
      }
      owner.set(key, name);
      merged[key] = value;
    }
  }

  return merged;
}

/** Луғати ҳамвори модул барои ҳар се забон. */
export const workforceMessages: Record<Locale, Record<string, string>> = {
  tg: mergeWorkforceNamespaces(workforceNamespaces, "tg"),
  ru: mergeWorkforceNamespaces(workforceNamespaces, "ru"),
  en: mergeWorkforceNamespaces(workforceNamespaces, "en"),
};

/**
 * Матни хато аз рӯи `code`-и backend: `workforce.errors.<code>`, баъд
 * `fallback`, баъд `workforce.errors.unknown` — корбар ҳеҷ гоҳ коди хомро
 * намебинад.
 */
export function workforceErrorMessage(locale: Locale, code: string, fallback?: string): string {
  return (
    workforceMessages[locale][`workforce.errors.${code}`] ??
    fallback ??
    workforceMessages[locale]["workforce.errors.unknown"] ??
    "Unknown error."
  );
}

/**
 * Матни рамзи enum аз рӯи гурӯҳ: `workforce.<group>.<code>`; рамзи номаълум
 * худи рамзро бармегардонад (ҳамон қоидаи finance/procurement).
 */
export function workforceStatusLabel(locale: Locale, group: string, code: string): string {
  if (code === "") return "";
  return workforceMessages[locale][`workforce.${group}.${code}`] ?? code;
}
