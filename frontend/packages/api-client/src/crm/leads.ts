// API-и leads-и CRM. Ин файлро танҳо agent-и leads пур мекунад.
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
import type { CrmHttp } from "./http";

export function createLeadsApi(http: CrmHttp) {
  void http;
  return {};
}

export type LeadsApi = ReturnType<typeof createLeadsApi>;
