// Типҳои муштараки луғати МАРКАЗИ ҲУҶҶАТ (Phase 13) — ҳамон қоидаи
// `integrations/types.ts`: `Locale` танҳо `import type`, то ҳалқаи даврии
// модулҳо (TDZ) пайдо нашавад.

import type { Locale } from "../index";

/**
 * Як namespace-и модули ҳуҷҷат: барои ҲАР забон луғати ҲАМВОР
 * `калид -> матн`. Калидҳо бо `documents.` сар мешаванд ва дар ҳама забонҳо
 * АЙНАН якхелаанд (санҷиш дар `__tests__/parity.test.ts`).
 */
export type DocumentsNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type DocumentsNamespaceEntry = readonly [
  name: string,
  namespace: DocumentsNamespace,
];
