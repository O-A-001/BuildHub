// Реестри KPI ва қиматҳои он (Phase 10.4).
//
// Ду гурӯҳи ҶУДО:
//   * `registry` — `GET /executive/kpis/` ва `…/{code}/`: ТАЪРИФ + ҳадаф;
//   * `values`/`projectValues`/`portfolioValues` — қиматҳои ҳисобшуда.
//
// *** ЧАРО `kpis/values/` ҶАВОБИ САҲИФАБАНДӢ НЕСТ ***
// `ExecutiveCompanyKPIView` `APIView`-и оддист ва луғати `{count, kpis}`
// бармегардонад — на `{count, next, previous, results}`. Аз ин рӯ ин ҷо
// `http.get`, на `http.getList`.
//
// *** ЧАРО `kpis/` (реестр) ҳам `get` аст ***
// `ExecutiveKPIViewSet` `viewsets.ViewSet`-и хониш аст ва `list` массиви
// СОДДА бармегардонад (`Response(serializer.data)`), бе саҳифабандӣ.

import type {
  ExecutiveKPIDefinition,
  ExecutiveKPIRegistryParams,
  ExecutiveKPIValueList,
  ExecutiveKPIValueParams,
  ExecutiveQueryParams,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { EXECUTIVE_ROOT, type ExecutiveHttp } from "./http";

type ValueParams = ExecutiveQueryParams & ExecutiveKPIValueParams;

function valueQuery(params?: ValueParams): QueryParams | undefined {
  return params as QueryParams | undefined;
}

export function createExecutiveKpisApi(http: ExecutiveHttp) {
  return {
    /**
     * `GET /executive/kpis/` — реестри 53 KPI + ҳадафи амалкунандаи ҳар яке.
     *
     * Манбаъ РЕЕСТРИ КОД аст (`kpi_registry.py`), на база: майдони
     * `formula` вуҷуд надорад ва §112 онро манъ мекунад.
     */
    registry: (params?: ExecutiveKPIRegistryParams) =>
      http.get<ExecutiveKPIDefinition[]>(
        `${EXECUTIVE_ROOT}kpis/`,
        params as QueryParams | undefined
      ),

    /**
     * `GET /executive/kpis/{code}/` — таърифи як KPI.
     *
     * Коди KPI НУҚТА дорад (`sales.win_rate`) — backend маҳз барои ҳамин
     * `lookup_value_regex="[^/]+"` гузоштааст. Мизоҷ кодро ҳамон тавр
     * мефиристад ва онро ҳеҷ гоҳ намебурад.
     */
    definition: (code: string, params?: ExecutiveKPIRegistryParams) =>
      http.get<ExecutiveKPIDefinition>(
        `${EXECUTIVE_ROOT}kpis/${code}/`,
        params as QueryParams | undefined
      ),

    /** `GET /executive/kpis/values/` — қиматҳои тамоми доираи дастрас. */
    values: (params?: ValueParams) =>
      http.get<ExecutiveKPIValueList>(`${EXECUTIVE_ROOT}kpis/values/`, valueQuery(params)),

    /** `GET /executive/projects/{id}/kpis/`. */
    projectValues: (projectId: UUID, params?: ValueParams) =>
      http.get<ExecutiveKPIValueList>(
        `${EXECUTIVE_ROOT}projects/${projectId}/kpis/`,
        valueQuery(params)
      ),

    /** `GET /executive/portfolios/{id}/kpis/`. */
    portfolioValues: (portfolioId: UUID, params?: ValueParams) =>
      http.get<ExecutiveKPIValueList>(
        `${EXECUTIVE_ROOT}portfolios/${portfolioId}/kpis/`,
        valueQuery(params)
      ),
  };
}

export type ExecutiveKpisApi = ReturnType<typeof createExecutiveKpisApi>;
