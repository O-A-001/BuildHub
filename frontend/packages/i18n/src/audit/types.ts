// Типҳои муштараки луғати ЖУРНАЛИ АУДИТ — ҳамон қоидаи `integrations/types.ts`:
// `Locale` танҳо `import type`, то ҳалқаи даврии модулҳо (TDZ) пайдо нашавад.

import type { Locale } from "../index";

/**
 * Як namespace-и домени аудит: барои ҲАР забон луғати ҲАМВОР `калид -> матн`.
 * Калидҳо бо `audit.` сар мешаванд ва дар ҳама забонҳо АЙНАН якхелаанд
 * (санҷиш дар `__tests__/parity.test.ts`).
 */
export type AuditNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type AuditNamespaceEntry = readonly [name: string, namespace: AuditNamespace];
