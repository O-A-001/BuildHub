// Матнҳои домени "activities" (фаъолият ва ёддошт). Ин файлро танҳо agent-и
// activities пур мекунад.
//
// Қоида: калидҳо ҲАМВОР ва бо префикси `crm.activities.`; ҳар се забон бояд
// АЙНАН ҳамон маҷмӯи калидҳоро дошта бошанд (`__tests__/parity.test.ts`).
// Навъҳои фаъолият аз луғати `/crm/activity-types/` меоянд — на аз ин ҷо.

import type { CrmNamespace } from "./types";

export const activities: CrmNamespace = { tg: {}, ru: {}, en: {} };
