// Типҳои муштараки луғати ПЛАТФОРМАИ SaaS (Phase 11) — ҳамон қоидаи
// `executive/types.ts` ва `workforce/types.ts`: `Locale` танҳо `import type`,
// то ҳалқаи даврии модулҳо (TDZ) пайдо нашавад.

import type { Locale } from "../index";

/**
 * Як namespace-и модули saas: барои ҲАР забон луғати ҲАМВОР `калид -> матн`.
 * Калидҳо бо `saas.` сар мешаванд ва дар ҳама забонҳо АЙНАН якхелаанд
 * (санҷиш дар `__tests__/parity.test.ts`).
 */
export type SaasNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type SaasNamespaceEntry = readonly [name: string, namespace: SaasNamespace];
