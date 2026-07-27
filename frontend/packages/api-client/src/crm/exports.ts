// API-и exports-и CRM. Ин файлро танҳо agent-и exports пур мекунад.
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
import type { CrmHttp } from "./http";

export function createExportsApi(http: CrmHttp) {
  void http;
  return {};
}

export type ExportsApi = ReturnType<typeof createExportsApi>;
