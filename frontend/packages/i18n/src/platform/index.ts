// Ҷамъбасти луғати КОНСОЛИ ПЛАТФОРМА (Phase 11) — ҳамон нақшаи
// `saas/index.ts`: namespace-ҳо ба се луғати ҲАМВОР ҷамъ мешаванд ва бархӯрди
// калид хомӯшона намегузарад (`Error`).
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type` дар
// `./types`) — вагарна ҳалқаи даврии модулҳо пайдо мешуд.

import type { Locale } from "../index";
import type { PlatformNamespace, PlatformNamespaceEntry } from "./types";

import { analytics } from "./analytics";
import { auth } from "./auth";
import { billing } from "./billing";
import { common } from "./common";
import { companies } from "./companies";
import { dashboard } from "./dashboard";
import { errors } from "./errors";
import { operations } from "./operations";
import { plans } from "./plans";
import { support } from "./support";
import { team } from "./team";
import { usage } from "./usage";

export type { PlatformNamespace, PlatformNamespaceEntry } from "./types";

export {
  analytics,
  auth,
  billing,
  common,
  companies,
  dashboard,
  errors,
  operations,
  plans,
  support,
  team,
  usage,
};

/**
 * Ҳамаи namespace-ҳои модул бо ном. Тартиб муайян аст: аввал муштарак
 * (common/errors), баъд вуруд, баъд экранҳо аз чап ба рости меню.
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * `common` се префикс дорад (`platform.common.`, `platform.nav.`,
 * `platform.unit.`), `companies` — панҷ ва ғайра. Соҳибият дар
 * `__tests__/parity.test.ts` ОШКОРО сабт шудааст.
 */
export const platformNamespaces: readonly PlatformNamespaceEntry[] = [
  ["common", common],
  ["errors", errors],
  ["auth", auth],
  ["dashboard", dashboard],
  ["companies", companies],
  // Мавҷи биллинги платформа: каталоги планҳо, чор рӯйхати биллинг ва
  // саҳифаи ҳосилшудаи истифода — маҳз бо ҳамон тартибе, ки дар меню
  // меистанд.
  ["plans", plans],
  ["billing", billing],
  ["usage", usage],
  // Phase 17: аналитика пас аз истифода меистад (ҳарду саволи МАҲСУЛОТ
  // мепурсанд), амалиёт бошад пеш аз сессияҳои дастгирӣ — маҳз ҳамон
  // тартибе, ки дар меню аст.
  ["analytics", analytics],
  ["operations", operations],
  ["support", support],
  ["team", team],
];

/**
 * Namespace-ҳоро барои ЯК забон ба луғати ҳамвор ҷамъ мекунад; калиди
 * такрорӣ `Error` мепартояд ва номи ҲАРДУ namespace-ро нишон медиҳад.
 */
export function mergePlatformNamespaces(
  entries: readonly PlatformNamespaceEntry[],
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
export const platformMessages: Record<Locale, Record<string, string>> = {
  tg: mergePlatformNamespaces(platformNamespaces, "tg"),
  ru: mergePlatformNamespaces(platformNamespaces, "ru"),
  en: mergePlatformNamespaces(platformNamespaces, "en"),
};

/**
 * Матни хато аз рӯи `code`-и backend: `platform.errors.<code>`, баъд
 * `fallback`, баъд `platform.errors.unknown` — оператор ҳеҷ гоҳ коди хомро
 * намебинад (§127).
 */
export function platformErrorMessage(locale: Locale, code: string, fallback?: string): string {
  return (
    platformMessages[locale][`platform.errors.${code}`] ??
    fallback ??
    platformMessages[locale]["platform.errors.unknown"] ??
    "Unknown error."
  );
}

/**
 * Матни рамзи enum аз рӯи гурӯҳ: `platform.<group>.<code>`.
 *
 * Рамзи номаълум ХУДИ рамзро бармегардонад (ҳамон қоидаи saas/executive) —
 * саҳифа намешиканад, вале коди хом ҳамчун «ҳақиқати ҳадди ақал» дида
 * мешавад. Ин ҷо он махсусан муҳим аст: ҳолати нави `Subscription.Status`
 * дар backend набояд ҷадвали ширкатҳоро холӣ кунад.
 */
export function platformStatusLabel(locale: Locale, group: string, code: string): string {
  if (code === "") return "";
  return platformMessages[locale][`platform.${group}.${code}`] ?? code;
}

/**
 * Номи нақши платформа. Нақши номаълум ба `platform.auth.role.unknown`
 * меафтад, на ба худи рамз: рӯйхати нақшҳо СОБИТ аст (се дона, дар код) ва
 * рамзи бегона ин ҷо маънои хатои ҷиддӣ дорад, на маълумоти нав.
 */
export function platformRoleLabel(locale: Locale, role: string): string {
  return (
    platformMessages[locale][`platform.auth.role.${role}`] ??
    platformMessages[locale]["platform.auth.role.unknown"] ??
    role
  );
}
