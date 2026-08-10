// API-и пешбинӣ, snapshot ва ҷадвали ҷараёни пул (Phase 7.7).
//
// *** РОҲҲО АЗ КУҶО МЕОЯНД ***
// `apps/finance/views_forecast.FORECAST_URLPATTERNS` онҳоро эълон мекунад ва
// `urls.py` ҳамон рӯйхатро ПЕШ аз `router.urls` дохил мекунад — вагарна
// `DefaultRouter` калимаи собити `projects`-ро ҳамчун `pk` мегирифт.
//
// *** ЧАРО ИН ҶО `expectedVersion` ИХТИЁРАН `null` АСТ ***
// `ProjectForecastWriteSerializer.expected_version` дар сатҳи шакл ихтиёрӣ ва
// дар сатҳи service ҳатмӣ мешавад, ҳамин ки сатр вуҷуд дошта бошад: аввалин
// `POST` сатр насохта version надорад. Параметр ҲАТМист, вале навъаш
// `number | null` — «ҳанӯз нест» бояд ОШКОРО навишта шавад, на фаромӯш.

import type {
  ForecastSnapshotCreateBody,
  ForecastSnapshotQuery,
  ProjectCashFlowQuery,
  ProjectCashFlowResponse,
  ProjectForecastDetail,
  ProjectForecastSnapshot,
  ProjectForecastWriteBody,
  UUID,
} from "@buildhub/types";
import { FINANCE_ROOT, type FinanceHttp } from "./http";

const PROJECTS = `${FINANCE_ROOT}projects/`;

export function createFinanceForecastApi(http: FinanceHttp) {
  return {
    /**
     * Танзим (метавонад `null` бошад) + рақамҳои ҳисоб дар ЯК ҷавоб.
     *
     * `calculation` ҲАМЕША ҳаст — лоиҳаи бе танзим ҳам бояд ҳамон замон
     * `VAC`-и худро нишон диҳад.
     */
    get(projectId: UUID): Promise<ProjectForecastDetail> {
      return http.get<ProjectForecastDetail>(`${PROJECTS}${projectId}/forecast/`);
    },

    /**
     * Танзимро мегузорад, аз нав ҳисоб мекунад ва ҷадвали пулро тоза мекунад.
     *
     * `expectedVersion` -и `null` танҳо барои АВВАЛИН танзим дуруст аст; агар
     * сатр аллакай бошад, сервер онро талаб мекунад (`expected_version_required`).
     */
    set(
      projectId: UUID,
      body: ProjectForecastWriteBody,
      expectedVersion: number | null
    ): Promise<ProjectForecastDetail> {
      const payload =
        expectedVersion === null ? { ...body } : http.withVersion(body, expectedVersion);
      return http.post<ProjectForecastDetail>(`${PROJECTS}${projectId}/forecast/`, payload);
    },

    /** Таърихи snapshot-ҳо аз НАВ ба кӯҳна; `limit` ҳадди сахт дорад. */
    snapshots(
      projectId: UUID,
      params?: ForecastSnapshotQuery
    ): Promise<ProjectForecastSnapshot[]> {
      return http.get<ProjectForecastSnapshot[]>(`${PROJECTS}${projectId}/forecast/snapshots/`, {
        ...params,
      });
    },

    /**
     * Рақамҳои ҷориро ях мекунад. ИДЕМПОТЕНТӢ: такрор дар ҳамон давра ҲАМОН
     * сатрро бо `200` бармегардонад (на `201`) — дархости дуюм чизи НАВ
     * насохт ва `201` ба клиент дурӯғ мегуфт.
     */
    takeSnapshot(
      projectId: UUID,
      body: ForecastSnapshotCreateBody
    ): Promise<ProjectForecastSnapshot> {
      return http.post<ProjectForecastSnapshot>(
        `${PROJECTS}${projectId}/forecast/snapshots/`,
        body
      );
    },

    /** Ҷадвали моҳонаи пул — ТАНҲО хониш; `GET` ҳеҷ гоҳ наменависад. */
    cashFlow(projectId: UUID, params?: ProjectCashFlowQuery): Promise<ProjectCashFlowResponse> {
      return http.get<ProjectCashFlowResponse>(`${PROJECTS}${projectId}/cash-flow/`, {
        ...params,
      });
    },
  };
}

export type FinanceForecastApi = ReturnType<typeof createFinanceForecastApi>;
