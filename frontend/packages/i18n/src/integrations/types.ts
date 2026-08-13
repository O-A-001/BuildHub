// Типҳои муштараки луғати МАРКАЗИ ИНТЕГРАТСИЯ (Phase 12) — ҳамон қоидаи
// `saas/types.ts`: `Locale` танҳо `import type`, то ҳалқаи даврии модулҳо
// (TDZ) пайдо нашавад.

import type { Locale } from "../index";

/**
 * Як namespace-и модули интегратсия: барои ҲАР забон луғати ҲАМВОР
 * `калид -> матн`. Калидҳо бо `integrations.` сар мешаванд ва дар ҳама
 * забонҳо АЙНАН якхелаанд (санҷиш дар `__tests__/parity.test.ts`).
 */
export type IntegrationsNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type IntegrationsNamespaceEntry = readonly [
  name: string,
  namespace: IntegrationsNamespace,
];
