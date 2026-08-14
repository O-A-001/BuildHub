// Типҳои муштараки луғати МАРКАЗИ ОГОҲИНОМА (Phase 14) — ҳамон қоидаи
// `documents/types.ts`: `Locale` танҳо `import type`, то ҳалқаи даврии модулҳо
// (TDZ) пайдо нашавад.

import type { Locale } from "../index";

/**
 * Як namespace-и модул: барои ҲАР забон луғати ҲАМВОР `калид -> матн`.
 * Калидҳо бо `notifications.` сар мешаванд ва дар ҳама забонҳо АЙНАН
 * якхелаанд (санҷиш дар `__tests__/parity.test.ts`).
 */
export type NotificationsNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type NotificationsNamespaceEntry = readonly [
  name: string,
  namespace: NotificationsNamespace,
];
