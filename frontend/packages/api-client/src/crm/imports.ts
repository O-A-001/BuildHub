// API-и воридоти CRM (`/crm/imports/`).
//
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
//
// *** ЧАРО `create` МЕТОДИ ҶУДОГОНАИ `upload`-ро ИСТИФОДА МЕБАРАД ***
// Endpoint-и сохтан `multipart/form-data` мехоҳад (`FileField`). `http.post`
// баданро JSON мекунад ва `Content-Type: application/json` мегузорад — файл
// бо он ҳеҷ гоҳ намерасад. `http.upload` бошад `FormData`-ро чунон ки ҳаст
// мефиристад ва браузер худаш `boundary`-и дуруст мегузорад.
//
// *** JOB VERSIONED АСТ, ВАЛЕ `expected_version` ТАЛАБ КАРДА НАМЕШАВАД ***
// `CRMImportJob` аз `VersionedModel` мерос мегирад ва `row_version` дорад, вале
// ҳеҷ яке аз view-ҳо `parse_expected_version` даъват намекунад — ҳимоя дар
// қулфи сатр ва санҷиши ҲОЛАТ аст (`preview`/`confirm`/`cancel` танҳо аз
// ҳолатҳои муайян мегузаранд). Барои ҳамин ин ҷо `withVersion` НЕСТ: майдони
// иловагӣ дар бадан танҳо тасаввуроти бардурӯғи ҳимоя медод.

import type {
  CrmImportCancelBody,
  CrmImportConfirmBody,
  CrmImportErrorsUrl,
  CrmImportFilters,
  CrmImportJob,
  CrmImportJobListItem,
  CrmImportPreviewBody,
  CrmImportTarget,
  Paginated,
  UUID,
} from "@buildhub/types";
import type { CrmHttp } from "./http";

const IMPORTS = "/crm/imports/";

export function createImportsApi(http: CrmHttp) {
  return {
    /**
     * Рӯйхати job-ҳо.
     *
     * Сервер онро ба target-ҳое маҳдуд мекунад, ки корбар иҷозати воридоти
     * онҳоро дорад; бе ҳеҷ иҷозат — 403.
     */
    list(params?: CrmImportFilters): Promise<Paginated<CrmImportJobListItem>> {
      return http.getList<CrmImportJobListItem>(IMPORTS, { ...params });
    },

    /** Тафсилот — бо `preview`. Ҳамин метод барои polling-и пешрафт истифода мешавад. */
    get(id: UUID): Promise<CrmImportJob> {
      return http.get<CrmImportJob>(`${IMPORTS}${id}/`);
    },

    /**
     * Қадами 1: файлро бор мекунад ва job-и `uploaded` месозад.
     *
     * `FormData` маҳз дар ҳамин ҷо сохта мешавад, то саҳифа бо шакли multipart
     * кор накунад — вазифаи он интихоби файл аст, на ҷамъоварии бадан.
     */
    create(file: File, target: CrmImportTarget): Promise<CrmImportJob> {
      const form = new FormData();
      form.append("file", file);
      form.append("target", target);
      return http.upload<CrmImportJob>(IMPORTS, form);
    },

    /**
     * Қадами 2: preview (10 сатр + таҳлили дубликат) -> ҳолати `ready`.
     *
     * Идемпотент аст: аз `uploaded`/`validating`/`ready` такрор ҳисоб мешавад.
     * Mapping-и озмоишӣ таҳлили дубликатро дақиқтар мекунад.
     */
    preview(id: UUID, body: CrmImportPreviewBody = {}): Promise<CrmImportJob> {
      return http.post<CrmImportJob>(`${IMPORTS}${id}/preview/`, body);
    },

    /**
     * Қадами 3: тасдиқ -> `processing`.
     *
     * Гузариш ТАНҲО аз `ready` ва дар дохили қулфи сатр иҷро мешавад — тасдиқи
     * дукарата task-и дуюм намесозад, дуюмаш 409 `import_not_ready` мегирад.
     */
    confirm(id: UUID, body: CrmImportConfirmBody = {}): Promise<CrmImportJob> {
      return http.post<CrmImportJob>(`${IMPORTS}${id}/confirm/`, body);
    },

    /** Бекоркунӣ — танҳо то оғози коркард; аз `processing` 409 медиҳад. */
    cancel(id: UUID, body: CrmImportCancelBody = {}): Promise<CrmImportJob> {
      return http.post<CrmImportJob>(`${IMPORTS}${id}/cancel/`, body);
    },

    /**
     * URL-и кӯтоҳумри файли CSV-и хатоҳо.
     *
     * Ин ягона `GET`-и амалиётӣ дар ин домен аст (`@action(methods=["get"])`) —
     * бинобар ин `http.get`, на `http.post`.
     */
    errorsUrl(id: UUID): Promise<CrmImportErrorsUrl> {
      return http.get<CrmImportErrorsUrl>(`${IMPORTS}${id}/errors/`);
    },
  };
}

export type ImportsApi = ReturnType<typeof createImportsApi>;
