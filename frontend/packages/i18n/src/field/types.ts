// Типҳои муштараки луғати BuildHub Field (Phase 15) — ҳамон қоидаи
// `documents/types.ts`: `Locale` танҳо `import type`, то ҳалқаи даврии модулҳо
// (TDZ) пайдо нашавад.

import type { Locale } from "../index";

/**
 * Як namespace-и модули майдонӣ: барои ҲАР забон луғати ҲАМВОР
 * `калид -> матн`. Калидҳо бо `field.` сар мешаванд ва дар ҳама забонҳо АЙНАН
 * якхелаанд (санҷиш дар `__tests__/parity.test.ts`).
 */
export type FieldNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type FieldNamespaceEntry = readonly [name: string, namespace: FieldNamespace];
