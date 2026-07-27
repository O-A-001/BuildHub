// API-и imports-и CRM. Ин файлро танҳо agent-и imports пур мекунад.
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
import type { CrmHttp } from "./http";

export function createImportsApi(http: CrmHttp) {
  void http;
  return {};
}

export type ImportsApi = ReturnType<typeof createImportsApi>;
