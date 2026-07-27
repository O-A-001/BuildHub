// API-и analytics-и CRM. Ин файлро танҳо agent-и analytics пур мекунад.
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
import type { CrmHttp } from "./http";

export function createAnalyticsApi(http: CrmHttp) {
  void http;
  return {};
}

export type AnalyticsApi = ReturnType<typeof createAnalyticsApi>;
