// Матнҳои домени "leads". Ин файлро танҳо agent-и leads пур мекунад.
//
// Қоида: калидҳо ҲАМВОР ва бо префикси `crm.leads.`; ҳар се забон бояд
// АЙНАН ҳамон маҷмӯи калидҳоро дошта бошанд (`__tests__/parity.test.ts`).
// Номи ҳолатҳои lead аз `/crm/meta/enums/` меояд — онро ин ҷо hardcode накунед.

import type { CrmNamespace } from "./types";

export const leads: CrmNamespace = { tg: {}, ru: {}, en: {} };
