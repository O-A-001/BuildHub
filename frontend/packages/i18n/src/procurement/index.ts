// Ҷамъбасти луғати модули таъминот (Phase 6) — ҳамон нақшаи
// `construction/index.ts`: намespace-ҳо ба се луғати ҲАМВОР ҷамъ мешаванд,
// бархӯрди калид хомӯшона намегузарад (Error).
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type`
// дар `./types`) — вагарна ҳалқаи даврии модулҳо пайдо мешуд.

import type { Locale } from "../index";
import type { ProcurementNamespace, ProcurementNamespaceEntry } from "./types";

import { common } from "./common";
import { errors } from "./errors";
import { foundation } from "./foundation";
import { orders } from "./orders";
import { requests } from "./requests";
import { status } from "./status";
import { suppliers } from "./suppliers";

export type { ProcurementNamespace, ProcurementNamespaceEntry } from "./types";

export { common, errors, foundation, orders, requests, status, suppliers };

/**
 * Ҳамаи namespace-ҳои модул бо ном. Тартиб муайян аст: аввал муштарак
 * (common/status/errors), баъд бахшҳо бо тартиби Phase 6.1 -> 6.6.
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * `status` ҳамаи гурӯҳҳои enum-ро ҳамвор дорад (`procurement.orderStatus.*`
 * ва ғ.); `requests` чор префикси як флоу (requirements/requests/rfq/
 * quotations), `orders` — ду (orders/deliveries), `foundation` — ду
 * (settings/approvalPolicies). Соҳибият дар `__tests__/parity.test.ts`.
 */
export const procurementNamespaces: readonly ProcurementNamespaceEntry[] = [
  ["common", common],
  ["status", status],
  ["errors", errors],
  ["foundation", foundation],
  ["suppliers", suppliers],
  ["requests", requests],
  ["orders", orders],
];

/**
 * Namespace-ҳоро барои ЯК забон ба луғати ҳамвор ҷамъ мекунад; калиди
 * такрорӣ `Error` мепартояд ва номи ҲАРДУ namespace-ро нишон медиҳад.
 */
export function mergeProcurementNamespaces(
  entries: readonly ProcurementNamespaceEntry[],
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
export const procurementMessages: Record<Locale, Record<string, string>> = {
  tg: mergeProcurementNamespaces(procurementNamespaces, "tg"),
  ru: mergeProcurementNamespaces(procurementNamespaces, "ru"),
  en: mergeProcurementNamespaces(procurementNamespaces, "en"),
};

/**
 * Матни хато аз рӯи `code`-и backend: `procurement.errors.<code>`, баъд
 * `fallback`, баъд `procurement.errors.unknown` — корбар ҳеҷ гоҳ коди хомро
 * намебинад.
 */
export function procurementErrorMessage(locale: Locale, code: string, fallback?: string): string {
  return (
    procurementMessages[locale][`procurement.errors.${code}`] ??
    fallback ??
    procurementMessages[locale]["procurement.errors.unknown"] ??
    "Unknown error."
  );
}

/**
 * Матни рамзи enum аз рӯи гурӯҳ: `procurement.<group>.<code>`; рамзи
 * номаълум худи рамзро бармегардонад (ҳамон қоидаи construction).
 */
export function procurementStatusLabel(locale: Locale, group: string, code: string): string {
  if (code === "") return "";
  return procurementMessages[locale][`procurement.${group}.${code}`] ?? code;
}
