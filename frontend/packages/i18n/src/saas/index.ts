// Ҷамъбасти луғати ПЛАТФОРМАИ SaaS (Phase 11) — ҳамон нақшаи
// `executive/index.ts`: namespace-ҳо ба се луғати ҲАМВОР ҷамъ мешаванд ва
// бархӯрди калид хомӯшона намегузарад (`Error`).
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type` дар
// `./types`) — вагарна ҳалқаи даврии модулҳо пайдо мешуд.

import type { Locale } from "../index";
import type { SaasNamespace, SaasNamespaceEntry } from "./types";

import { billing } from "./billing";
import { common } from "./common";
import { company } from "./company";
import { errors } from "./errors";
import { onboarding } from "./onboarding";
import { plans } from "./plans";
import { signup } from "./signup";
import { subscription } from "./subscription";
import { usage } from "./usage";

export type { SaasNamespace, SaasNamespaceEntry } from "./types";

export { billing, common, company, errors, onboarding, plans, signup, subscription, usage };

/**
 * Ҳамаи namespace-ҳои модул бо ном. Тартиб муайян аст: аввал муштарак
 * (common/errors), баъд занҷири маҳсулот (план -> обуна -> истифода ->
 * пардохт) ва дар охир оғози кор.
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * `common` чор префикс дорад (`saas.common.`, `saas.nav.`, `saas.group.`,
 * `saas.unit.`), `plans` — се, `billing` — чор ва ғайра. Соҳибият дар
 * `__tests__/parity.test.ts` ОШКОРО сабт шудааст.
 */
export const saasNamespaces: readonly SaasNamespaceEntry[] = [
  ["common", common],
  ["errors", errors],
  ["plans", plans],
  ["subscription", subscription],
  ["usage", usage],
  ["billing", billing],
  // Оғози кор ва бақайдгирӣ дар охир: онҳо ба луғати боло истинод намекунанд.
  ["onboarding", onboarding],
  ["signup", signup],
  // Танзимоти ширкат/аъзоён/амният — сарҳади охирини модул.
  ["company", company],
];

/**
 * Namespace-ҳоро барои ЯК забон ба луғати ҳамвор ҷамъ мекунад; калиди
 * такрорӣ `Error` мепартояд ва номи ҲАРДУ namespace-ро нишон медиҳад.
 */
export function mergeSaasNamespaces(
  entries: readonly SaasNamespaceEntry[],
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
export const saasMessages: Record<Locale, Record<string, string>> = {
  tg: mergeSaasNamespaces(saasNamespaces, "tg"),
  ru: mergeSaasNamespaces(saasNamespaces, "ru"),
  en: mergeSaasNamespaces(saasNamespaces, "en"),
};

/**
 * Матни хато аз рӯи `code`-и backend: `saas.errors.<code>`, баъд `fallback`,
 * баъд `saas.errors.unknown` — корбар ҳеҷ гоҳ коди хомро намебинад (§127).
 */
export function saasErrorMessage(locale: Locale, code: string, fallback?: string): string {
  return (
    saasMessages[locale][`saas.errors.${code}`] ??
    fallback ??
    saasMessages[locale]["saas.errors.unknown"] ??
    "Unknown error."
  );
}

/**
 * Матни рамзи enum аз рӯи гурӯҳ: `saas.<group>.<code>`; рамзи номаълум худи
 * рамзро бармегардонад (ҳамон қоидаи workforce/executive) — саҳифа
 * намешиканад, вале коди хом ҳамчун «ҳақиқати ҳадди ақал» дида мешавад.
 */
export function saasStatusLabel(locale: Locale, group: string, code: string): string {
  if (code === "") return "";
  return saasMessages[locale][`saas.${group}.${code}`] ?? code;
}

/**
 * Номи ПЛАН: агар плани стандартӣ бошад — аз луғат; вагарна номи ХУДИ
 * сервер (`Plan.name`), ки маъмур навиштааст.
 *
 * Ҳамин тартиб ягона роҳест, ки ҳам панҷ плани маҳсулот дар се забон дуруст
 * бошанд ва ҳам плани дилхоҳи маъмур ном дошта бошад.
 */
export function saasPlanName(locale: Locale, code: string, serverName = ""): string {
  const key = `saas.plan.${code}`;
  return saasMessages[locale][key] ?? (serverName === "" ? code : serverName);
}
