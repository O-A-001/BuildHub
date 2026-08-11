// «Объектҳои ман» дар портали муштарӣ — `/portal/properties/` (Phase 9.2).
//
// ТАНҲО ХОНДАН. `PortalPropertyViewSet.http_method_names` дар backend
// ошкоро `["get", "head", "options"]` аст: муштарӣ алоқаи худро на месозад,
// на тағйир медиҳад. Аз ин рӯ ин ҷо ҳеҷ `create`/`update`/`remove` НЕСТ — ва
// набудани онҳо қасдан аст, то саҳифаи оянда тасодуфан тугмаи «таҳрир»
// насозад.

import type {
  CustomerPropertyDetail,
  CustomerPropertyFilters,
  CustomerPropertyId,
  CustomerPropertyListItem,
  Paginated,
} from "@buildhub/types";
import { PORTAL_ROOT, type CustomerPortalHttp } from "./http";

const PROPERTIES = `${PORTAL_ROOT}properties/`;

export function createPortalPropertiesApi(http: CustomerPortalHttp) {
  return {
    /**
     * Рӯйхати объектҳои муштарии ҶОРӢ.
     *
     * Изолятсия дар backend аст (`CustomerScopedViewSetMixin`): ҳеҷ параметри
     * `customer` фиристода намешавад ва фиристодани он ҳам чизе намедод —
     * queryset ҳамеша ба профили худи дархосткунанда маҳдуд мешавад.
     *
     * Алоқаҳои `cancelled` умуман намеоянд (таърихи ДОХИЛӢ).
     */
    list(params?: CustomerPropertyFilters): Promise<Paginated<CustomerPropertyListItem>> {
      return http.getList<CustomerPropertyListItem>(PROPERTIES, { ...params });
    },

    /**
     * Тафсилоти як объект аз рӯи UUID-и АЛОҚА (на UUID-и квартира).
     *
     * Объекти муштарии дигар 404 медиҳад, на 403 — ҷавоби 403 худи
     * мавҷудияти сатрро тасдиқ мекард (§98).
     */
    get(propertyId: CustomerPropertyId): Promise<CustomerPropertyDetail> {
      return http.get<CustomerPropertyDetail>(`${PROPERTIES}${propertyId}/`);
    },
  };
}

export type PortalPropertiesApi = ReturnType<typeof createPortalPropertiesApi>;
