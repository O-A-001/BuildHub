// Ҷустуҷӯи умумии Маркази назорат (Phase 10.9 — §87, §135).
//
// Роҳ аз `views_trends.EXECUTIVE_TREND_URLPATTERNS`: `search/`.
//
// *** ЧАРО ФИЛТРҲОИ ДАВРА ИН ҶО НЕСТАНД ***
// `ExecutiveSearchView` `build_query`-ро даъват НАМЕКУНАД — он рост ба
// `services_search.search(company, membership=…)` меравад ва ҳеҷ давра
// намебинад. Фиристодани `?period=` танҳо калиди кэши браузерро мешикаст ва
// ба сервер ҳеҷ маъно надошт.

import type { ExecutiveSearchParams, ExecutiveSearchResponse } from "@buildhub/types";
import type { QueryParams } from "../index";
import { EXECUTIVE_ROOT, type ExecutiveHttp } from "./http";

export function createExecutiveSearchApi(http: ExecutiveHttp) {
  return {
    /**
     * `GET /executive/search/?q=&types=&limit=`.
     *
     * `q` 2..128 аломат; кӯтоҳтар ё дарозтар 400 мегирад. UI debounce-и
     * ≥300ms дорад ва матни кӯтоҳро умуман намефиристад — вале қарори ниҳоӣ
     * ҳамоно аз они сервер аст.
     */
    search: (params: ExecutiveSearchParams) =>
      http.get<ExecutiveSearchResponse>(
        `${EXECUTIVE_ROOT}search/`,
        params as unknown as QueryParams
      ),
  };
}

export type ExecutiveSearchApi = ReturnType<typeof createExecutiveSearchApi>;
