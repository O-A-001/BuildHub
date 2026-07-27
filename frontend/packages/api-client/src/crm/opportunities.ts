// API-и opportunities-и CRM. Ин файлро танҳо agent-и opportunities пур мекунад.
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
import type { CrmHttp } from "./http";

export function createOpportunitiesApi(http: CrmHttp) {
  void http;
  return {};
}

export type OpportunitiesApi = ReturnType<typeof createOpportunitiesApi>;
