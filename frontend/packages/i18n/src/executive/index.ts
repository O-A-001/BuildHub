// Ҷамъбасти луғати Маркази идораи роҳбарӣ (Phase 10) — ҳамон нақшаи
// `workforce/index.ts` ва `customerPortal/index.ts`: namespace-ҳо ба се
// луғати ҲАМВОР ҷамъ мешаванд ва бархӯрди калид хомӯшона намегузарад (Error).
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type`
// дар `./types`) — вагарна ҳалқаи даврии модулҳо пайдо мешуд.

import type { Locale } from "../index";
import type { ExecutiveNamespace, ExecutiveNamespaceEntry } from "./types";

import { alerts } from "./alerts";
import { common } from "./common";
import { dashboard } from "./dashboard";
import { errors } from "./errors";
import { health } from "./health";
import { inbox } from "./inbox";
import { kpi } from "./kpi";
import { portfolio } from "./portfolio";
import { project } from "./project";
import { reports } from "./reports";
import { review } from "./review";
import { risk } from "./risk";
import { search } from "./search";
import { sections } from "./sections";
import { trends } from "./trends";

export type { ExecutiveNamespace, ExecutiveNamespaceEntry } from "./types";

export {
  alerts,
  common,
  dashboard,
  errors,
  health,
  inbox,
  kpi,
  portfolio,
  project,
  reports,
  review,
  risk,
  search,
  sections,
  trends,
};

/**
 * Ҳамаи namespace-ҳои модул бо ном. Тартиб муайян аст: аввал муштарак
 * (common/errors), баъд мазмун (kpi -> health -> risk -> alerts).
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * `common` ду префикс дорад (`executive.common.`, `executive.nav.`), `kpi` —
 * чор (`executive.kpi.`, `executive.period.`, `executive.targetStatus.`,
 * `executive.targets.`), `risk` — шаш, `dashboard` — нӯҳ ва ғайра.
 * Соҳибият дар `__tests__/parity.test.ts` ошкоро сабт шудааст.
 */
export const executiveNamespaces: readonly ExecutiveNamespaceEntry[] = [
  ["common", common],
  ["errors", errors],
  ["kpi", kpi],
  ["health", health],
  ["risk", risk],
  ["alerts", alerts],
  ["inbox", inbox],
  ["dashboard", dashboard],
  ["portfolio", portfolio],
  ["project", project],
  // --- 10.7/10.8/10.9: бахшҳо, тренд, ҷустуҷӯ, ҳисобот ва баррасӣ ---
  ["sections", sections],
  ["trends", trends],
  ["search", search],
  ["reports", reports],
  ["review", review],
];

/**
 * Namespace-ҳоро барои ЯК забон ба луғати ҳамвор ҷамъ мекунад; калиди
 * такрорӣ `Error` мепартояд ва номи ҲАРДУ namespace-ро нишон медиҳад.
 */
export function mergeExecutiveNamespaces(
  entries: readonly ExecutiveNamespaceEntry[],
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
export const executiveMessages: Record<Locale, Record<string, string>> = {
  tg: mergeExecutiveNamespaces(executiveNamespaces, "tg"),
  ru: mergeExecutiveNamespaces(executiveNamespaces, "ru"),
  en: mergeExecutiveNamespaces(executiveNamespaces, "en"),
};

/**
 * Матни хато аз рӯи `code`-и backend: `executive.errors.<code>`, баъд
 * `fallback`, баъд `executive.errors.unknown` — роҳбар ҳеҷ гоҳ коди хомро
 * намебинад (§127).
 */
export function executiveErrorMessage(locale: Locale, code: string, fallback?: string): string {
  return (
    executiveMessages[locale][`executive.errors.${code}`] ??
    fallback ??
    executiveMessages[locale]["executive.errors.unknown"] ??
    "Unknown error."
  );
}

/**
 * Матни рамзи enum аз рӯи гурӯҳ: `executive.<group>.<code>`; рамзи номаълум
 * худи рамзро бармегардонад (ҳамон қоидаи workforce/finance) — саҳифа
 * намешиканад, вале коди хом ҳамчун «ҳақиқати ҳадди ақал» дида мешавад.
 */
export function executiveStatusLabel(locale: Locale, group: string, code: string): string {
  if (code === "") return "";
  return executiveMessages[locale][`executive.${group}.${code}`] ?? code;
}
