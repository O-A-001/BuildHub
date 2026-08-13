// Типҳои муштараки луғати КОНСОЛИ ПЛАТФОРМА (Phase 11) — ҳамон қоидаи
// `saas/types.ts` ва `executive/types.ts`: `Locale` танҳо `import type`, то
// ҳалқаи даврии модулҳо (TDZ) пайдо нашавад.

import type { Locale } from "../index";

/**
 * Як namespace-и модули platform: барои ҲАР забон луғати ҲАМВОР
 * `калид -> матн`. Калидҳо бо `platform.` сар мешаванд ва дар ҳама забонҳо
 * АЙНАН якхелаанд (санҷиш дар `__tests__/parity.test.ts`).
 */
export type PlatformNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type PlatformNamespaceEntry = readonly [name: string, namespace: PlatformNamespace];
