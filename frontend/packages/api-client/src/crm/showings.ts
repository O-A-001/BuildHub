// API-и showings-и CRM. Ин файлро танҳо agent-и showings пур мекунад.
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
import type { CrmHttp } from "./http";

export function createShowingsApi(http: CrmHttp) {
  void http;
  return {};
}

export type ShowingsApi = ReturnType<typeof createShowingsApi>;
