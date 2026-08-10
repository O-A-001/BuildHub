// Кафолат дар портали МУШТАРӢ (Phase 9.8) — `/portal/warranty/`.
//
// *** ЧАРО ҲЕҶ `update`/`remove` НЕСТ ***
// `PortalWarrantyRequestViewSet.http_method_names` = `["get", "post", "head",
// "options"]`. Даъвои фиристодашуда таърих аст ва корманд аллакай онро
// мебинад — таҳрири он маънои иваз кардани матнеро дошт, ки бар асоси он
// қарор қабул шудааст. Ҳамон қарори `PortalRequestViewSet`-и 9.7.
//
// *** `periods/` РОҲИ СОБИТ АСТ ***
// Action-и `detail=False` мебошад ва DRF онро ПЕШ аз route-и `{pk}`
// мегузорад. Агар мизоҷ онро ҳамчун `{id}` менавишт, DRF «periods»-ро ҳамчун
// UUID мехонд ва 404 медод. Ҷавоб саҳифабандӣ НАМЕШАВАД — рӯйхати оддист.
//
// *** ФАЙЛ ПЕШ АЗ ДАЪВО МЕОЯД ***
// Далел тавассути `/portal/uploads/presign/` бо категорияи
// `warranty_evidence` бор мешавад ва баъд ID-и он ба `…/{id}/evidence/`
// дода мешавад. Боркунии мустақим маънои онро дошт, ки нокомии S3 худи
// даъвои муштариро гум мекунад.

import type {
  CreateWarrantyRequestBody,
  CustomerWarrantyFilters,
  CustomerWarrantyPeriod,
  CustomerWarrantyRequest,
  CustomerWarrantyRequestDetail,
  Paginated,
  UUID,
  WarrantyEvidenceBody,
} from "@buildhub/types";
import { PORTAL_ROOT, type CustomerPortalHttp } from "./http";

const WARRANTY = `${PORTAL_ROOT}warranty/`;

function warrantyPath(requestId: UUID): string {
  return `${WARRANTY}${requestId}/`;
}

/** `/portal/warranty/` — даъвоҳои ман, сохтани даъво, далел ва давраҳо. */
export function createPortalWarrantyApi(http: CustomerPortalHttp) {
  return {
    list(params?: CustomerWarrantyFilters): Promise<Paginated<CustomerWarrantyRequest>> {
      return http.getList<CustomerWarrantyRequest>(WARRANTY, { ...params });
    },

    get(requestId: UUID): Promise<CustomerWarrantyRequestDetail> {
      return http.get<CustomerWarrantyRequestDetail>(warrantyPath(requestId));
    },

    /**
     * Даъвои нав. `expected_version` НЕСТ — сатр ҳанӯз вуҷуд надорад.
     *
     * Агар мӯҳлати кафолат гузашта бошад, backend 422 бо коди
     * `warranty_expired` медиҳад; агар квартира ҳанӯз супорида нашуда бошад —
     * `warranty_request_invalid`. Ҳарду ҷумлаи ХУДРО доранд.
     */
    create(body: CreateWarrantyRequestBody): Promise<CustomerWarrantyRequestDetail> {
      return http.post<CustomerWarrantyRequestDetail>(WARRANTY, body);
    },

    /**
     * `POST …/{id}/evidence/` — васли файлҳои аллакай БОРШУДА (то 10 адад).
     *
     * Ҷавоб худи даъвои НАВШУДА аст, на сатрҳои далел: муштарӣ анбори
     * файлҳоро намебинад, ӯ даъворо мебинад.
     */
    evidence(requestId: UUID, body: WarrantyEvidenceBody): Promise<CustomerWarrantyRequestDetail> {
      return http.post<CustomerWarrantyRequestDetail>(
        `${warrantyPath(requestId)}evidence/`,
        body
      );
    },

    /**
     * `GET …/periods/` — давраҳои кафолати ҲАМАИ объектҳои ман.
     *
     * Рӯйхати ОДДӢ (бе `count`/`results`): backend онро худаш ҷамъ мекунад
     * ва такрорро мебарорад.
     */
    periods(): Promise<CustomerWarrantyPeriod[]> {
      return http.get<CustomerWarrantyPeriod[]>(`${WARRANTY}periods/`);
    },
  };
}

export type PortalWarrantyApi = ReturnType<typeof createPortalWarrantyApi>;
