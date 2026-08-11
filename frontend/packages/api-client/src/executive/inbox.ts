// Management Inbox (Phase 10.6, §66) — ЯК endpoint, шаш бахш.
//
// Роҳи СОБИТ `inbox/` (`urls.py`, пеш аз `router.urls`).
//
// *** ЧАРО `section` ФИЛТРИ СЕРВЕРӢ АСТ, НА КЛИЕНТӢ ***
// Ҳар бахш ҳадди 50-бандӣ дорад ва бахши «ҳалшуда» тирезаи 7-рӯза. Буридани
// клиентӣ маънои онро дошт, ки саҳифа ҳамеша ҳамаи шаш бахшро мебардорад ва
// «бахши ман»-ро аз он мебурад — трафики зиёдатӣ ва рақами нодуруст дар
// `counts`. Ҳангоми `?section=` backend ҲАМ `sections`-ро ва ҲАМ `counts`-ро
// ба ҳамон як калид маҳдуд мекунад.

import type { ExecutiveInbox, ExecutiveInboxParams } from "@buildhub/types";
import type { QueryParams } from "../index";
import { EXECUTIVE_ROOT, type ExecutiveHttp } from "./http";

const ROOT = `${EXECUTIVE_ROOT}inbox/`;

export function createExecutiveInboxApi(http: ExecutiveHttp) {
  return {
    /** `GET /executive/inbox/?section=` — бахши ношинос 422 мегирад. */
    get: (params?: ExecutiveInboxParams) =>
      http.get<ExecutiveInbox>(ROOT, params as QueryParams | undefined),
  };
}

export type ExecutiveInboxApi = ReturnType<typeof createExecutiveInboxApi>;
