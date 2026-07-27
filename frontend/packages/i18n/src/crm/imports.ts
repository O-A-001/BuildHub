// Матнҳои домени "imports" (воридот ва содироти CRM). Ин файлро танҳо agent-и
// imports пур мекунад.
//
// Қоида: калидҳо ҲАМВОР ва бо префикси `crm.imports.`; ҳар се забон бояд
// АЙНАН ҳамон маҷмӯи калидҳоро дошта бошанд (`__tests__/parity.test.ts`).
// Матни хатоҳои `import_*`/`export_*` аллакай дар `crm.errors.*` ҳаст —
// онро такрор накунед.

import type { CrmNamespace } from "./types";

export const imports: CrmNamespace = { tg: {}, ru: {}, en: {} };
