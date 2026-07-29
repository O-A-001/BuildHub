// Типҳои муштараки луғати CRM.
//
// `Locale` аз пакети асосӣ ТАНҲО ҳамчун тип ворид мешавад (`import type`).
// Ин муҳим аст: `src/index.ts` намунаи `crmMessages`-ро ҳангоми ИҶРО ворид
// мекунад, пас агар ин ҷо низ вобастагии иҷроӣ мебуд, ҳалқаи даврӣ пайдо
// мешуд ва `LOCALES` ҳангоми бор шудани модул ҳанӯз таъриф нашуда буд (TDZ).
// `import type` дар компилятсия комилан нест мешавад — ҳалқа вуҷуд надорад.

import type { Locale } from "../index";

/**
 * Як namespace-и CRM.
 *
 * Барои ҲАР забон як луғати ҲАМВОР: `калид -> матн`. Калидҳо ҳатман бо
 * префикси `crm.<namespace>.` сар мешаванд ва дар ҳама забонҳо АЙНАН якхелаанд
 * (санҷиши parity дар `__tests__/parity.test.ts`).
 */
export type CrmNamespace = Record<Locale, Record<string, string>>;

/** Ҷуфти «номи namespace + мазмуни он» — барои ҷамъбасти муайянтартиб. */
export type CrmNamespaceEntry = readonly [name: string, namespace: CrmNamespace];
