// Ҷамъбасти луғати модули анбор (Phase 6) — ҳамон нақшаи
// `construction/index.ts`.

import type { Locale } from "../index";
import type { WarehouseNamespace, WarehouseNamespaceEntry } from "./types";

import { catalog } from "./catalog";
import { common } from "./common";
import { errors } from "./errors";
import { issues } from "./issues";
import { receiving } from "./receiving";
import { status } from "./status";
import { stock } from "./stock";

export type { WarehouseNamespace, WarehouseNamespaceEntry } from "./types";

export { catalog, common, errors, issues, receiving, status, stock };

/**
 * Ҳамаи namespace-ҳои модул бо ном: аввал муштарак, баъд бахшҳо бо тартиби
 * Phase 6.3 -> 6.7.
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * `status` ҳамаи гурӯҳҳои enum-ро ҳамвор дорад; `issues` чор префикси як
 * флоу (issues/consumptions/returns/wastes). Соҳибият дар parity-тест.
 */
export const warehouseNamespaces: readonly WarehouseNamespaceEntry[] = [
  ["common", common],
  ["status", status],
  ["errors", errors],
  ["catalog", catalog],
  ["stock", stock],
  ["receiving", receiving],
  ["issues", issues],
];

/** Ҷамъбасти як забон; калиди такрорӣ Error мепартояд. */
export function mergeWarehouseNamespaces(
  entries: readonly WarehouseNamespaceEntry[],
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
export const warehouseMessages: Record<Locale, Record<string, string>> = {
  tg: mergeWarehouseNamespaces(warehouseNamespaces, "tg"),
  ru: mergeWarehouseNamespaces(warehouseNamespaces, "ru"),
  en: mergeWarehouseNamespaces(warehouseNamespaces, "en"),
};

/** Матни хато аз рӯи `code`-и backend (`warehouse.errors.<code>`). */
export function warehouseErrorMessage(locale: Locale, code: string, fallback?: string): string {
  return (
    warehouseMessages[locale][`warehouse.errors.${code}`] ??
    fallback ??
    warehouseMessages[locale]["warehouse.errors.unknown"] ??
    "Unknown error."
  );
}

/** Матни рамзи enum: `warehouse.<group>.<code>`; номаълум -> худи рамз. */
export function warehouseStatusLabel(locale: Locale, group: string, code: string): string {
  if (code === "") return "";
  return warehouseMessages[locale][`warehouse.${group}.${code}`] ?? code;
}
