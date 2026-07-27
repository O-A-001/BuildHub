// API-и unit-interests-и CRM. Ин файлро танҳо agent-и unit-interests пур мекунад.
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
import type { CrmHttp } from "./http";

export function createUnitInterestsApi(http: CrmHttp) {
  void http;
  return {};
}

export type UnitInterestsApi = ReturnType<typeof createUnitInterestsApi>;
