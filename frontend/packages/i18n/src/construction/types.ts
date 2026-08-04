// Типҳои муштараки луғати сохтмон (Phase 5).
//
// `Locale` аз пакети асосӣ ТАНҲО ҳамчун тип ворид мешавад (`import type`).
// Ин муҳим аст: `src/index.ts` намунаи `constructionMessages`-ро ҳангоми ИҶРО
// ворид мекунад, пас агар ин ҷо вобастагии иҷроӣ мебуд, ҳалқаи даврии модулҳо
// пайдо мешуд ва `LOCALES` ҳангоми бор шудани модул ҳанӯз таъриф нашуда буд
// (TDZ). `import type` дар компилятсия комилан нест мешавад — ҳалқа вуҷуд
// надорад. Ҳамон қоидаи `crm/types.ts`.

import type { Locale } from "../index";

/**
 * Як namespace-и модули сохтмон.
 *
 * Барои ҲАР забон як луғати ҲАМВОР: `калид -> матн`. Калидҳо ҳатман бо
 * префикси `construction.<namespace>.` сар мешаванд ва дар ҳама забонҳо АЙНАН
 * якхелаанд (санҷиши parity дар `__tests__/parity.test.ts`).
 */
export type ConstructionNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type ConstructionNamespaceEntry = readonly [
  name: string,
  namespace: ConstructionNamespace,
];
