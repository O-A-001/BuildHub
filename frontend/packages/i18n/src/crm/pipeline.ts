// Матнҳои домени "pipeline" (ҷараёни фурӯш). Ин файлро танҳо agent-и pipeline
// пур мекунад.
//
// Қоида: калидҳо ҲАМВОР ва бо префикси `crm.pipeline.`; ҳар се забон бояд
// АЙНАН ҳамон маҷмӯи калидҳоро дошта бошанд (`__tests__/parity.test.ts`).

import type { CrmNamespace } from "./types";

export const pipeline: CrmNamespace = { tg: {}, ru: {}, en: {} };
