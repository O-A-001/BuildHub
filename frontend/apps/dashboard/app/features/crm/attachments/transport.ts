"use client";

// Transport-и ҷараёни боркунии замима барои `CrmFileUploader`.
//
// `CrmFileUploader` (қабати муштарак) ҷараёни сеқадамаро иҷро мекунад, вале
// худаш ҳеҷ метод-и `ApiClient`-ро намедонад: он ба interface-и `CrmUploadTransport`
// такя мекунад ва даъватҳои воқеиро аз реестр мегирад. Сабаб дар худи
// `CrmFileUploader` навишта шудааст — компоненти муштарак набояд ба API-и
// домени мушаххас вобаста бошад.
//
// *** ЧАРО САБТ ДАР ЛАҲЗАИ БОР ШУДАНИ МОДУЛ ***
// `registerCrmUploadTransport` маҳз барои ҳамин сохта шудааст («transport як
// бор ба реестр баста мешавад»). Ҳар саҳифае, ки `CrmFileUploader`-ро
// БЕВОСИТА истифода мебарад, транспортро намедонад ва набояд донад — сабти
// глобалӣ ягона роҳест, ки чунин саҳифа кор кунад. Даъвати такрорӣ бехатар
// аст: реестр қимати пешинаро иваз мекунад.
//
// `CrmAttachmentPanel` ба ҳар ҳол транспортро ОШКОРО ҳамчун prop медиҳад —
// ҳамин тавр панел аз тартиби импорт вобаста намемонад ва дар тест бе ҳеҷ
// ҳолати глобалӣ санҷида мешавад.

import type { ApiClient } from "@buildhub/api-client";
import { CRM_ATTACHMENT_TYPES, type CrmAttachmentType, type UUID } from "@buildhub/types";
import {
  registerCrmUploadTransport,
  type CrmAttachmentSummary,
  type CrmCompleteUploadBody,
  type CrmRequestUploadBody,
  type CrmRequestUploadResponse,
  type CrmUploadTransport,
} from "../shared/stateful";

/**
 * Оё сатр коди навъи ҳақиқии замима аст?
 *
 * `CrmFileUploader.attachmentType` ҳамчун `string` эълон шудааст (компоненти
 * муштарак луғати доменро намедонад), вале API-и мо `CrmAttachmentType`-и танг
 * мехоҳад. Ин муҳофиз ягона ҷоест, ки ду ҷаҳон ба ҳам мерасанд — ва он БЕ
 * `as` кор мекунад: сатри бегона хатои возеҳ медиҳад, на дархости вайрон.
 */
export function isCrmAttachmentType(value: string): value is CrmAttachmentType {
  return (CRM_ATTACHMENT_TYPES as readonly string[]).includes(value);
}

/** Навъи замимаи ношинос ба `request-upload` дода шуд. */
export class CrmUnknownAttachmentTypeError extends Error {
  readonly attachmentType: string;

  constructor(attachmentType: string) {
    super(`Unknown CRM attachment type: ${attachmentType}`);
    this.name = "CrmUnknownAttachmentTypeError";
    this.attachmentType = attachmentType;
  }
}

/**
 * Ду даъвати API, ки ҷараёни боркунӣ лозим дорад.
 *
 * Қадами ДУЮМ (PUT ба MinIO) ин ҷо НЕСТ ва ҳеҷ гоҳ намешавад: он бояд бе
 * сарлавҳаҳои `ApiClient` равад, вагарна имзои SigV4 мешиканад.
 */
export const crmAttachmentUploadTransport: CrmUploadTransport = {
  requestUpload(client: ApiClient, body: CrmRequestUploadBody): Promise<CrmRequestUploadResponse> {
    const { attachment_type: attachmentType, ...rest } = body;
    if (!isCrmAttachmentType(attachmentType)) {
      return Promise.reject(new CrmUnknownAttachmentTypeError(attachmentType));
    }
    return client.crm.attachments.requestUpload({ ...rest, attachment_type: attachmentType });
  },

  complete(
    client: ApiClient,
    id: UUID,
    body: CrmCompleteUploadBody
  ): Promise<CrmAttachmentSummary> {
    const { expected_version: expectedVersion, ...rest } = body;
    return client.crm.attachments.complete(id, expectedVersion, rest);
  },
};

// Реестрро ҳамин ҷо мебандем — ниг. эзоҳи болоӣ.
registerCrmUploadTransport(crmAttachmentUploadTransport);
