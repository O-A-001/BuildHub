// API-и замимаҳои CRM (`/crm/attachments/`).
//
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст: роҳҳо нисбӣ ва бо `/`
// тамом мешаванд, филтр ҳамеша бо spread дода мешавад, ҳар mutation-и объекти
// versioned аз `http.withVersion` мегузарад.
//
// *** ҚАДАМИ PUT ИН ҶО НЕСТ ва ҲЕҶ ГОҲ НАМЕШАВАД ***
// Ҷараёни боркунӣ сеқадама аст: `requestUpload` -> PUT-и МУСТАҚИМ ба MinIO ->
// `complete`. Қадами дуюм набояд аз `ApiClient` гузарад: он ба ҳар дархост
// `Authorization`/`X-Company-ID` мегузорад, ва ҳар сарлавҳаи иловагӣ имзои
// SigV4-и presigned URL-ро мешиканад (MinIO 403 медиҳад). Қадами PUT дар
// `CrmFileUploader.putPresigned` бо `XMLHttpRequest` иҷро мешавад — он ҳам
// пешрафти боркуниро медиҳад ва ҳам воқеан `abort()` карда мешавад.
//
// *** ҲАЗФ НЕСТ ***
// Backend `http_method_names`-ро бо `get`/`post` маҳдуд кардааст — `DELETE`
// 405 медиҳад. Танҳо `archive`/`restore`, бинобар ин ин ҷо `del` нест.

import type {
  CrmAttachment,
  CrmAttachmentArchiveBody,
  CrmAttachmentCompleteBody,
  CrmAttachmentCreated,
  CrmAttachmentDownloadBody,
  CrmAttachmentDownloadUrl,
  CrmAttachmentFilters,
  CrmAttachmentRequestUploadBody,
  Paginated,
  UUID,
} from "@buildhub/types";
import type { CrmHttp } from "./http";

const ATTACHMENTS = "/crm/attachments/";

export function createAttachmentsApi(http: CrmHttp) {
  return {
    /**
     * Рӯйхати замимаҳо.
     *
     * Бе `include_archived` танҳо сатрҳои фаъол меоянд; сатри `is_confidential`
     * бе `crm_attachment.view_confidential` умуман дар ҷавоб нест (на ниқоб).
     */
    list(params?: CrmAttachmentFilters): Promise<Paginated<CrmAttachment>> {
      return http.getList<CrmAttachment>(ATTACHMENTS, { ...params });
    },

    get(id: UUID): Promise<CrmAttachment> {
      return http.get<CrmAttachment>(`${ATTACHMENTS}${id}/`);
    },

    /**
     * Қадами 1: сатри `pending` + presigned PUT.
     *
     * Дар бадан МАҲЗ ЯК пайванд бошад — «маҳз як»-ро сервер месанҷад.
     */
    requestUpload(body: CrmAttachmentRequestUploadBody): Promise<CrmAttachmentCreated> {
      return http.post<CrmAttachmentCreated>(`${ATTACHMENTS}request-upload/`, body);
    },

    /**
     * Қадами 3: боркуниро анҷом медиҳад — файл `ready` мешавад.
     *
     * Идемпотент аст: такрори он бо ҳамон checksum ҳамон сатрро бармегардонад.
     * `expected_version` ҲАТМист (`parse_expected_version(..., required=True)`).
     */
    complete(
      id: UUID,
      expectedVersion: number,
      body: Omit<CrmAttachmentCompleteBody, "expected_version"> = {}
    ): Promise<CrmAttachment> {
      return http.post<CrmAttachment>(
        `${ATTACHMENTS}${id}/complete/`,
        http.withVersion({ ...body }, expectedVersion)
      );
    },

    /**
     * URL-и имзошудаи кӯтоҳумр барои боркашӣ.
     *
     * `expected_version` ИХТИЁРӢ аст: боркашӣ чизе тағйир намедиҳад ва набояд
     * танҳо аз он сабаб рад шавад, ки дар ҷои дигар version бештар шуд. Замимаи
     * бойгонишуда 409 медиҳад — аввал `restore`.
     */
    downloadUrl(id: UUID, body: CrmAttachmentDownloadBody = {}): Promise<CrmAttachmentDownloadUrl> {
      return http.post<CrmAttachmentDownloadUrl>(`${ATTACHMENTS}${id}/download-url/`, body);
    },

    /** Ба бойгонӣ мебарад (барқароршаванда). */
    archive(
      id: UUID,
      expectedVersion: number,
      body: Omit<CrmAttachmentArchiveBody, "expected_version"> = {}
    ): Promise<CrmAttachment> {
      return http.post<CrmAttachment>(
        `${ATTACHMENTS}${id}/archive/`,
        http.withVersion({ ...body }, expectedVersion)
      );
    },

    /** Замимаи бойгонишударо бармегардонад. */
    restore(
      id: UUID,
      expectedVersion: number,
      body: Omit<CrmAttachmentArchiveBody, "expected_version"> = {}
    ): Promise<CrmAttachment> {
      return http.post<CrmAttachment>(
        `${ATTACHMENTS}${id}/restore/`,
        http.withVersion({ ...body }, expectedVersion)
      );
    },
  };
}

export type AttachmentsApi = ReturnType<typeof createAttachmentsApi>;
