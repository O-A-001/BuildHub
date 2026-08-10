// Типҳои муштараки луғати қувваи корӣ (Phase 8) — ҳамон қоидаи
// `finance/types.ts`: `Locale` танҳо `import type`, то ҳалқаи даврии
// модулҳо пайдо нашавад (TDZ).

import type { Locale } from "../index";

/**
 * Як namespace-и модули workforce: барои ҲАР забон луғати ҲАМВОР
 * `калид -> матн`. Калидҳо бо `workforce.` сар мешаванд ва дар ҳама забонҳо
 * АЙНАН якхелаанд (санҷиш дар `__tests__/parity.test.ts`).
 */
export type WorkforceNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type WorkforceNamespaceEntry = readonly [name: string, namespace: WorkforceNamespace];
