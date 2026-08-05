// Типҳои муштараки луғати таъминот (Phase 6) — ҳамон қоидаи
// `construction/types.ts`: `Locale` танҳо `import type`, то ҳалқаи даврии
// модулҳо пайдо нашавад (TDZ).

import type { Locale } from "../index";

/**
 * Як namespace-и модули таъминот: барои ҲАР забон луғати ҲАМВОР
 * `калид -> матн`. Калидҳо бо `procurement.` сар мешаванд ва дар ҳама
 * забонҳо АЙНАН якхелаанд (санҷиш дар `__tests__/parity.test.ts`).
 */
export type ProcurementNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type ProcurementNamespaceEntry = readonly [
  name: string,
  namespace: ProcurementNamespace,
];
