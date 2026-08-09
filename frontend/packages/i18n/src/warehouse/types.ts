// Типҳои муштараки луғати анбор (Phase 6) — `Locale` танҳо `import type`.

import type { Locale } from "../index";

/** Як namespace: барои ҳар забон луғати ҳамвор `калид -> матн`. */
export type WarehouseNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он». */
export type WarehouseNamespaceEntry = readonly [
  name: string,
  namespace: WarehouseNamespace,
];
