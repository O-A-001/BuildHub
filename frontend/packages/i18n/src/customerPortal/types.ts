// Типҳои муштараки луғати портали муштарӣ (Phase 9) — ҳамон қоидаи
// `workforce/types.ts`: `Locale` танҳо `import type`, то ҳалқаи даврии
// модулҳо пайдо нашавад (TDZ).

import type { Locale } from "../index";

/**
 * Як namespace-и портали муштарӣ: барои ҲАР забон луғати ҲАМВОР
 * `калид -> матн`. Калидҳо бо `customerPortal.` сар мешаванд ва дар ҳама
 * забонҳо АЙНАН якхелаанд (санҷиш дар `__tests__/parity.test.ts`).
 */
export type CustomerPortalNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type CustomerPortalNamespaceEntry = readonly [
  name: string,
  namespace: CustomerPortalNamespace,
];
