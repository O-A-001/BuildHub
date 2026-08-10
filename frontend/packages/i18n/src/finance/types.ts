// Типҳои муштараки луғати молия (Phase 7) — ҳамон қоидаи
// `procurement/types.ts`: `Locale` танҳо `import type`, то ҳалқаи даврии
// модулҳо пайдо нашавад (TDZ).

import type { Locale } from "../index";

/**
 * Як namespace-и модули молия: барои ҲАР забон луғати ҲАМВОР
 * `калид -> матн`. Калидҳо бо `finance.` сар мешаванд ва дар ҳама забонҳо
 * АЙНАН якхелаанд (санҷиш дар `__tests__/parity.test.ts`).
 */
export type FinanceNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type FinanceNamespaceEntry = readonly [name: string, namespace: FinanceNamespace];
