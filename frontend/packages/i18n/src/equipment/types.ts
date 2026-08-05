// Типҳои муштараки луғати таҷҳизот (Phase 6.8) — `Locale` танҳо `import type`.

import type { Locale } from "../index";

/** Як namespace: барои ҳар забон луғати ҳамвор `калид -> матн`. */
export type EquipmentNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он». */
export type EquipmentNamespaceEntry = readonly [
  name: string,
  namespace: EquipmentNamespace,
];
