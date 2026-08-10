// Боркунии файли МУШТАРӢ — `/portal/uploads/` (Phase 9.8, лозими 9.7).
//
// *** ЧАРО ҚАДАМИ МИЁНА ИН ҶО НЕСТ ***
// `PUT`-и мустақим ба анбор БЕ `Authorization` меравад (имзо дар худи URL
// аст) ва бинобар ин ба seam-и `CustomerPortalHttp` тааллуқ надорад: он seam
// ҳамеша токен ва CSRF мегузорад. Ду қадами REST ин ҷоянд, ва қадами дуюми
// «худи байтҳо» дар қабати app иҷро мешавад
// (`apps/customer-portal/app/components/portalUpload.ts`).
//
// *** ЧАРО РОҲИ КОРМАНДИИ `/files/` КОР НАМЕКУНАД ***
// Backend акнун ошкоро талаб мекунад, ки файл `uploaded_by = ҳамин корбар`
// ва `category ∈ PORTAL_UPLOAD_CATEGORIES` бошад
// (`services_upload.ensure_customer_file`). Файли аз `/files/presign-upload/`
// омада ҳарду шартро иҷро карда наметавонад ва 404 мегирад.

import type {
  PortalUploadCompleteBody,
  PortalUploadFile,
  PortalUploadPresignBody,
  PortalUploadPresignResponse,
} from "@buildhub/types";
import { PORTAL_ROOT, type CustomerPortalHttp } from "./http";

const UPLOADS = `${PORTAL_ROOT}uploads/`;

/**
 * `/portal/uploads/` — ду action-и СОБИТ.
 *
 * `list`/`retrieve` ҚАСДАН нестанд (backend низ надорад): муштарӣ файлро на
 * «дар анбор», балки дар сатри вобастааш мебинад — далели пардохт, замимаи
 * дархост ё далели кафолат.
 */
export function createPortalUploadsApi(http: CustomerPortalHttp) {
  return {
    /** Қадами 1 — иҷозат ва URL-и имзошуда. */
    presign(body: PortalUploadPresignBody): Promise<PortalUploadPresignResponse> {
      return http.post<PortalUploadPresignResponse>(`${UPLOADS}presign/`, body);
    },

    /** Қадами 3 — файл ҳамчун `ready` қайд мешавад. */
    complete(body: PortalUploadCompleteBody): Promise<PortalUploadFile> {
      return http.post<PortalUploadFile>(`${UPLOADS}complete/`, body);
    },
  };
}

export type PortalUploadsApi = ReturnType<typeof createPortalUploadsApi>;
