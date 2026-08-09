// Ҷамъбасти луғати модули таҷҳизот (Phase 6.8) — ҳамон нақшаи
// `construction/index.ts`.

import type { Locale } from "../index";
import type { EquipmentNamespace, EquipmentNamespaceEntry } from "./types";

import { common } from "./common";
import { errors } from "./errors";
import { items } from "./items";
import { maintenance } from "./maintenance";
import { status } from "./status";

export type { EquipmentNamespace, EquipmentNamespaceEntry } from "./types";

export { common, errors, items, maintenance, status };

/**
 * Ҳамаи namespace-ҳои модул бо ном.
 *
 * *** НОМИ NAMESPACE ≠ ПРЕФИКСИ КАЛИД ***
 * `items` се префикси як флоу дорад (items/assignments/usage), `maintenance`
 * низ се (maintenance/downtimes/documents). Соҳибият дар parity-тест.
 */
export const equipmentNamespaces: readonly EquipmentNamespaceEntry[] = [
  ["common", common],
  ["status", status],
  ["errors", errors],
  ["items", items],
  ["maintenance", maintenance],
];

/** Ҷамъбасти як забон; калиди такрорӣ Error мепартояд. */
export function mergeEquipmentNamespaces(
  entries: readonly EquipmentNamespaceEntry[],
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
export const equipmentMessages: Record<Locale, Record<string, string>> = {
  tg: mergeEquipmentNamespaces(equipmentNamespaces, "tg"),
  ru: mergeEquipmentNamespaces(equipmentNamespaces, "ru"),
  en: mergeEquipmentNamespaces(equipmentNamespaces, "en"),
};

/** Матни хато аз рӯи `code`-и backend (`equipment.errors.<code>`). */
export function equipmentErrorMessage(locale: Locale, code: string, fallback?: string): string {
  return (
    equipmentMessages[locale][`equipment.errors.${code}`] ??
    fallback ??
    equipmentMessages[locale]["equipment.errors.unknown"] ??
    "Unknown error."
  );
}

/** Матни рамзи enum: `equipment.<group>.<code>`; номаълум -> худи рамз. */
export function equipmentStatusLabel(locale: Locale, group: string, code: string): string {
  if (code === "") return "";
  return equipmentMessages[locale][`equipment.${group}.${code}`] ?? code;
}
