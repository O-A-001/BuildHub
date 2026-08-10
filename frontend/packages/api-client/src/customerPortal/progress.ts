// Пешрафти сохтмон дар портали МУШТАРӢ (Phase 9.6) — `/portal/progress/`.
//
// *** ТАНҲО ХОНДАН ***
// `PortalProgressViewSet.http_method_names` ошкоро `["get", "head", "options"]`
// аст. Ин ҷо ҳеҷ `create`/`update`/`remove` НЕСТ ва набудани онҳо қасдан аст:
// нашр ва бекоркунии он амали КОРМАНД мебошанд
// (`staff.progressPublications.publish`/`unpublish`).
//
// *** НАШРИ `draft`/`unpublished` УМУМАН ВУҶУД НАДОРАД ***
// Он ба queryset намеояд ва `get()` барои чунин ID 404 медиҳад, на 403 —
// ҷавоби 403 худи МАВҶУДИЯТи нашрро тасдиқ мекард (§98). UI набояд 404-ро
// ҳамчун «хатои система» нависад.

import type {
  CustomerProgressFilters,
  CustomerProgressPublicationDetail,
  CustomerProgressPublicationListItem,
  Paginated,
  UUID,
} from "@buildhub/types";
import { PORTAL_ROOT, type CustomerPortalHttp } from "./http";

const PROGRESS = `${PORTAL_ROOT}progress/`;

/** `GET /portal/progress/` ва `…/{id}/` — лентаи навсозиҳои сохтмон. */
export function createPortalProgressApi(http: CustomerPortalHttp) {
  return {
    /**
     * Нашрҳои НАМОЁН, бо тартиби `-as_of_date` (пешфарзи backend).
     *
     * Филтр ТАНҲО `project`/`building` аст — `filterset_fields`-и backend
     * қасдан маҳдуд мебошад.
     */
    list(
      params?: CustomerProgressFilters
    ): Promise<Paginated<CustomerProgressPublicationListItem>> {
      return http.getList<CustomerProgressPublicationListItem>(PROGRESS, { ...params });
    },

    /** Тафсилоти як нашр — ҲАМОН serializer-и рӯйхат. */
    get(publicationId: UUID): Promise<CustomerProgressPublicationDetail> {
      return http.get<CustomerProgressPublicationDetail>(`${PROGRESS}${publicationId}/`);
    },
  };
}

export type PortalProgressApi = ReturnType<typeof createPortalProgressApi>;
