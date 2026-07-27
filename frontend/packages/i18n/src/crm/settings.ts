// Матнҳои домени "settings" (танзимоти CRM). Ин файлро танҳо agent-и settings
// пур мекунад.
//
// Қоида: калидҳо ҲАМВОР ва бо префикси `crm.settings.`; ҳар се забон бояд
// АЙНАН ҳамон маҷмӯи калидҳоро дошта бошанд (`__tests__/parity.test.ts`).
// Матни худи луғатҳо дар `crm.dictionaries.*` аст — онро такрор накунед.

import type { CrmNamespace } from "./types";

export const settings: CrmNamespace = { tg: {}, ru: {}, en: {} };
