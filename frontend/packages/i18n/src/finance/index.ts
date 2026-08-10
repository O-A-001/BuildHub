// Ҷамъбасти луғати модули молия (Phase 7) — ҳамон нақшаи
// `procurement/index.ts`: namespace-ҳо ба се луғати ҲАМВОР ҷамъ мешаванд ва
// бархӯрди калид хомӯшона намегузарад (Error).
//
// Ҳеҷ қимати иҷроии `../index` ин ҷо ворид намешавад (танҳо `import type`
// дар `./types`) — вагарна ҳалқаи даврии модулҳо пайдо мешуд.

import type { Locale } from "../index";
import type { FinanceNamespace, FinanceNamespaceEntry } from "./types";

import { common } from "./common";
import { contracts } from "./contracts";
import { costs } from "./costs";
import { errors } from "./errors";
import { foundation } from "./foundation";
import { insights } from "./insights";
import { payables } from "./payables";
import { planning } from "./planning";
import { status } from "./status";

export type { FinanceNamespace, FinanceNamespaceEntry } from "./types";

export { common, contracts, costs, errors, foundation, insights, payables, planning, status };

/**
 * Ҳамаи namespace-ҳои модул бо ном. Тартиб муайян аст: аввал муштарак
 * (common/status/errors), баъд бахшҳо бо тартиби 7.1 -> 7.9.
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * `status` ҳамаи гурӯҳҳои enum-ро ҳамвор дорад (`finance.invoiceStatus.*` ва
 * ғ.); `planning` панҷ префикс (буҷет + смета), `payables` чор,
 * `contracts` панҷ, `costs` шаш, `insights` панҷ. Соҳибият дар
 * `__tests__/parity.test.ts` ошкоро сабт шудааст.
 */
export const financeNamespaces: readonly FinanceNamespaceEntry[] = [
  ["common", common],
  ["status", status],
  ["errors", errors],
  ["foundation", foundation],
  ["planning", planning],
  ["contracts", contracts],
  ["payables", payables],
  ["costs", costs],
  ["insights", insights],
];

/**
 * Namespace-ҳоро барои ЯК забон ба луғати ҳамвор ҷамъ мекунад; калиди
 * такрорӣ `Error` мепартояд ва номи ҲАРДУ namespace-ро нишон медиҳад.
 */
export function mergeFinanceNamespaces(
  entries: readonly FinanceNamespaceEntry[],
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
export const financeMessages: Record<Locale, Record<string, string>> = {
  tg: mergeFinanceNamespaces(financeNamespaces, "tg"),
  ru: mergeFinanceNamespaces(financeNamespaces, "ru"),
  en: mergeFinanceNamespaces(financeNamespaces, "en"),
};

/**
 * Матни хато аз рӯи `code`-и backend: `finance.errors.<code>`, баъд
 * `fallback`, баъд `finance.errors.unknown` — корбар ҳеҷ гоҳ коди хомро
 * намебинад.
 */
export function financeErrorMessage(locale: Locale, code: string, fallback?: string): string {
  return (
    financeMessages[locale][`finance.errors.${code}`] ??
    fallback ??
    financeMessages[locale]["finance.errors.unknown"] ??
    "Unknown error."
  );
}

/**
 * Матни рамзи enum аз рӯи гурӯҳ: `finance.<group>.<code>`; рамзи номаълум
 * худи рамзро бармегардонад (ҳамон қоидаи procurement/construction).
 */
export function financeStatusLabel(locale: Locale, group: string, code: string): string {
  if (code === "") return "";
  return financeMessages[locale][`finance.${group}.${code}`] ?? code;
}
