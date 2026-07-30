// Типҳои луғати сайти оммавӣ (public site, Phase 4.1).
//
// `Locale` аз пакети асосӣ ТАНҲО ҳамчун тип ворид мешавад (`import type`) —
// ҳамон сабабе, ки дар `../crm/types.ts` шарҳ дода шудааст: `src/index.ts`
// худи `publicMessages`-ро ҳангоми ИҶРО ворид мекунад ва вобастагии иҷроии
// баръакс ҳалқаи даврӣ месохт. `import type` дар компилятсия нест мешавад.

import type { Locale } from "../index";

/**
 * Як namespace-и сайти оммавӣ.
 *
 * Барои ҲАР забон як луғати ҲАМВОР: `калид -> матн`. Калидҳо ҳатман бо
 * префикси `public.<namespace>.` сар мешаванд ва дар ҳама забонҳо АЙНАН
 * якхелаанд (санҷиш дар `__tests__/parity.test.ts`).
 */
export type PublicNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type PublicNamespaceEntry = readonly [name: string, namespace: PublicNamespace];
