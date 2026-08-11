// Типҳои муштараки луғати МАРКАЗИ ИДОРАИ РОҲБАРӢ (Phase 10) — ҳамон қоидаи
// `workforce/types.ts` ва `customerPortal/types.ts`: `Locale` танҳо
// `import type`, то ҳалқаи даврии модулҳо пайдо нашавад (TDZ).

import type { Locale } from "../index";

/**
 * Як namespace-и модули executive: барои ҲАР забон луғати ҲАМВОР
 * `калид -> матн`. Калидҳо бо `executive.` сар мешаванд ва дар ҳама забонҳо
 * АЙНАН якхелаанд (санҷиш дар `__tests__/parity.test.ts`).
 */
export type ExecutiveNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type ExecutiveNamespaceEntry = readonly [name: string, namespace: ExecutiveNamespace];
