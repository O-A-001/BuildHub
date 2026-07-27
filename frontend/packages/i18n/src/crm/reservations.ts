// Матнҳои домени "reservations" (банди объект). Ин файлро танҳо agent-и
// reservations пур мекунад.
//
// Қоида: калидҳо ҲАМВОР ва бо префикси `crm.reservations.`; ҳар се забон бояд
// АЙНАН ҳамон маҷмӯи калидҳоро дошта бошанд (`__tests__/parity.test.ts`).
// Ҳолати банд ва навъи он аз `/crm/meta/enums/` меоянд — на аз ин ҷо.

import type { CrmNamespace } from "./types";

export const reservations: CrmNamespace = { tg: {}, ru: {}, en: {} };
