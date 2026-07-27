// API-и activities-и CRM. Ин файлро танҳо agent-и activities пур мекунад.
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
import type { CrmHttp } from "./http";

export function createActivitiesApi(http: CrmHttp) {
  void http;
  return {};
}

export type ActivitiesApi = ReturnType<typeof createActivitiesApi>;
