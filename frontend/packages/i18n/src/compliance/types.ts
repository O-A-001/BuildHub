// Типҳои муштараки луғати МАРКАЗИ РИОЯИ ҚОНУН (Phase 17) — ҳамон қоидаи
// `integrations/types.ts`: `Locale` танҳо `import type`, то ҳалқаи даврии
// модулҳо (TDZ) пайдо нашавад.

import type { Locale } from "../index";

/**
 * Як namespace-и модул: барои ҲАР забон луғати ҲАМВОР `калид -> матн`.
 * Калидҳо бо `compliance.` сар мешаванд ва дар ҳама забонҳо АЙНАН якхелаанд
 * (санҷиш дар `__tests__/parity.test.ts`).
 */
export type ComplianceNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type ComplianceNamespaceEntry = readonly [
  name: string,
  namespace: ComplianceNamespace,
];
