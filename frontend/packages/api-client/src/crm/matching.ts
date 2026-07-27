// API-и matching-и CRM (мутобиқати lead ↔ объект).
// Ин файлро танҳо agent-и matching пур мекунад.
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
import type { CrmHttp } from "./http";

export function createMatchingApi(http: CrmHttp) {
  void http;
  return {};
}

export type MatchingApi = ReturnType<typeof createMatchingApi>;
