// API-и содироти CRM (`/crm/exports/`).
//
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
//
// *** ЧАРО `download-url` МЕТОДИ `POST` АСТ ***
// Он амали БЕТАРАФ нест: ҳар даъват имзои нав месозад ва дар audit сабт
// мешавад. `GET` онро кэшшаванда ва такроршаванда мекард (prefetch-и браузер
// низ ба он мерасид), бинобар ин backend `@action(methods=["post"])` эълон
// кардааст.
//
// *** ҲЕҶ `expected_version` ***
// Job содиротро танҳо worker пеш мебарад; клиент онро таҳрир намекунад ва
// `row_version` танҳо барои намоиш меояд.

import type {
  CrmExportCreateBody,
  CrmExportDownloadUrl,
  CrmExportFilters,
  CrmExportJob,
  Paginated,
  UUID,
} from "@buildhub/types";
import type { CrmHttp } from "./http";

const EXPORTS = "/crm/exports/";

export function createExportsApi(http: CrmHttp) {
  return {
    /**
     * Рӯйхати job-ҳои ХУДИи корбар.
     *
     * `get_queryset` ба `created_by=request.user` маҳдуд аст — job-и каси
     * дигар 404 медиҳад, бинобар ин филтри «соҳиб» вуҷуд надорад.
     */
    list(params?: CrmExportFilters): Promise<Paginated<CrmExportJob>> {
      return http.getList<CrmExportJob>(EXPORTS, { ...params });
    },

    /** Ҳолати як job — ҳамин метод барои polling истифода мешавад. */
    get(id: UUID): Promise<CrmExportJob> {
      return http.get<CrmExportJob>(`${EXPORTS}${id}/`);
    },

    /**
     * Job-и нав месозад ва онро ба навбати `files` мефиристад (201).
     *
     * Филтри номаълум 400 бо `details.allowed` медиҳад — маҳз он рӯйхат
     * сарчашмаи ҳақиқати «кадом филтрҳо мумкинанд» аст.
     */
    create(body: CrmExportCreateBody): Promise<CrmExportJob> {
      return http.post<CrmExportJob>(EXPORTS, body);
    },

    /**
     * URL-и имзошудаи кӯтоҳумр.
     *
     * Баъди `expires_at` — 410 бо коди `export_expired`; то тайёр шудани файл
     * — `export_not_ready`; баъди нокомӣ — `export_failed`.
     */
    downloadUrl(id: UUID): Promise<CrmExportDownloadUrl> {
      return http.post<CrmExportDownloadUrl>(`${EXPORTS}${id}/download-url/`);
    },
  };
}

export type ExportsApi = ReturnType<typeof createExportsApi>;
