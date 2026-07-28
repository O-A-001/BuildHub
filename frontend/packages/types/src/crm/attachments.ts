// Замимаҳои CRM (`CRMAttachment`) — файл + маҳз ЯК пайванд ба сабти CRM.
//
// Сарчашма: `backend/apps/crm/serializers_attachments.py`,
// `attachment_models.py`, `views_attachments.py`.
//
// *** ЧАРО ҲЕҶ `object_key`/`bucket`/`checksum` ДАР ИН ФАЙЛ НЕСТ ***
// Serializer-и backend онҳоро ҚАСДАН намедиҳад: роҳи хоми MinIO набояд ба
// клиент барояд. Агар ин ҷо чунин майдон эълон мешуд, ягон рӯз касе онро
// render мекард ва ҳеҷ тест инро намегирифт — типи набуда ягона ҳимояи
// боэътимод аст.
//
// *** ҲАЗФ ВУҶУД НАДОРАД ***
// `http_method_names = ["get", "post", ...]` — `DELETE` 405 медиҳад. Танҳо
// `archive`/`restore`, бинобар ин ин ҷо ҳеҷ бадани ҳазф нест.
//
// *** VERSIONED ***
// `CRMAttachment` аз `VersionedModel` мерос мегирад: `complete`, `archive` ва
// `restore` ҳатман `expected_version` мехоҳанд (`parse_expected_version(...,
// required=True)`), ва `download-url` онро ИХТИЁРӢ мегирад.

import type { CrmListParams, ISODateTime, UUID } from "./common";

// --- Навъи замима -------------------------------------------------------------
/**
 * Навъи замима — `CRMAttachmentType` (`attachment_models.py`).
 *
 * ЧАРО ИН ҶО UNION АСТ, на `string`. Дар `./common` қоида чунин аст: ҳар enum
 * аз `/crm/meta/enums/` меояд ва бинобар ин `string` мемонад. Вале
 * `CRMAttachmentType` дар реестри `apps/crm/meta.py` НЕСТ (ниг. `CrmEnumName`)
 * — сервер ин рӯйхатро тамоман намедиҳад, ҳол он ки форма бояд интихобро
 * нишон диҳад. Аз ду бадӣ union-и баста камтарин аст: қимати нави backend
 * хатои КОМПИЛЯТСИЯ медиҳад, на тугмаи хомӯшона гумшуда. Матни ҳар қимат дар
 * `crm.files.type.<code>`-и `@buildhub/i18n` аллакай ҳаст.
 */
export type CrmAttachmentType =
  | "identity_reference"
  | "customer_document"
  | "application"
  | "proposal"
  | "price_offer"
  | "reservation_form"
  | "photo"
  | "call_recording_reference"
  | "other";

/**
 * Ҳамаи навъҳо бо тартиби эълони backend — барои `<select>`.
 *
 * Тартиб ҳамон тартиби `CRMAttachmentType.choices` аст, то рӯйхати форма ва
 * ҳуҷҷати backend як хел хонда шаванд.
 */
export const CRM_ATTACHMENT_TYPES: readonly CrmAttachmentType[] = [
  "identity_reference",
  "customer_document",
  "application",
  "proposal",
  "price_offer",
  "reservation_form",
  "photo",
  "call_recording_reference",
  "other",
];

/**
 * Ҳолати файли зерин (`files.FileObject.status`).
 *
 * `pending` — сатр сохта шуд, вале PUT ҳанӯз тамом нашудааст; `ready` — баъди
 * `complete`. UI аз рӯи ҳамин фарқ мекунад, ки замима боркашӣ мешавад ё не.
 * Рӯйхат КУШОДА аст (`string`), зеро он ба app-и `files` тааллуқ дорад ва
 * қарордоди CRM онро кафолат намедиҳад.
 */
export type CrmAttachmentFileStatus = string;

// --- Пайванд ------------------------------------------------------------------
/**
 * Пайванди замима — МАҲЗ ЯК майдон пур мешавад.
 *
 * «Маҳз як»-ро база (`CheckConstraint`) ва
 * `services_attachments.resolve_entity_link` месанҷанд. Ин ҷо он ТАКРОР
 * намешавад: ду сарчашмаи як қоида зуд ё дер аз ҳам фарқ мекунанд.
 *
 * `reservation_id` FK нест — `apps.reservations` аз `apps.crm` вобаста аст ва
 * FK-и муқобил вобастагии даврӣ месохт.
 */
export interface CrmAttachmentLink {
  contact?: UUID | null;
  lead?: UUID | null;
  opportunity?: UUID | null;
  activity?: UUID | null;
  showing?: UUID | null;
  reservation_id?: UUID | null;
}

/**
 * Навъи сабти пайвандшуда дар шакли «доменӣ».
 *
 * `CRMAttachment.linked_entity`-и backend маҳз ҳамин калимаҳоро бармегардонад
 * (`reservation_id` -> `reservation`).
 */
export type CrmAttachmentSubject =
  | "contact"
  | "lead"
  | "opportunity"
  | "activity"
  | "showing"
  | "reservation";

// --- Сатри замима -------------------------------------------------------------
/**
 * Замима чунон ки `CRMAttachmentSerializer` медиҳад.
 *
 * `original_filename`/`content_type`/`size`/`file_status` майдонҳои НАМОИШИИ
 * файли зериананд (`source="file.…"`) — дархости иловагӣ ба `files` лозим НЕСТ.
 */
export interface CrmAttachment {
  id: UUID;
  attachment_type: CrmAttachmentType;
  /** Бе `crm_attachment.view_confidential` чунин сатр умуман намеояд (404). */
  is_confidential: boolean;
  title: string;
  note: string;

  // --- пайванд: маҳз якто не-null ---
  contact: UUID | null;
  lead: UUID | null;
  opportunity: UUID | null;
  activity: UUID | null;
  showing: UUID | null;
  reservation_id: UUID | null;

  /** ID-и `files.FileObject`; роҳи хом ҳеҷ гоҳ дода намешавад. */
  file: UUID;
  original_filename: string;
  content_type: string;
  /** Ҳаҷм бо байт. */
  size: number;
  file_status: CrmAttachmentFileStatus;

  /** Не-`null` = дар бойгонӣ; ҳазфи сахт вуҷуд надорад. */
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

// --- Боркунӣ (presigned MinIO) ------------------------------------------------
/**
 * Қисмати presigned PUT-и ҷавоби `request-upload` (`PresignedUploadSerializer`).
 *
 * `headers` МАҲЗ ҳамон сарлавҳаҳоеанд, ки имзои SigV4 дар бар мегирад. Ҳар
 * сарлавҳаи ИЛОВАГӢ имзоро мешиканад ва MinIO 403 медиҳад — барои ҳамин
 * қадами PUT аз `ApiClient` намегузарад.
 */
export interface CrmPresignedUpload {
  method: string;
  url: string;
  headers: Record<string, string>;
  /** Мӯҳлати эътибори имзо, сония. */
  expires_in: number;
}

/** Бадани `POST /crm/attachments/request-upload/`. */
export type CrmAttachmentRequestUploadBody = CrmAttachmentLink & {
  attachment_type: CrmAttachmentType;
  filename: string;
  /** MIME аз худи браузер (`File.type`); холӣ будан 415 медиҳад. */
  content_type: string;
  /** Ҳаҷм бо байт; сервер `min_value=1` талаб мекунад. */
  size: number;
  is_confidential?: boolean;
  title?: string;
  note?: string;
};

/** Ҷавоби `request-upload` (`CRMAttachmentCreatedSerializer`), статуси 201. */
export interface CrmAttachmentCreated {
  attachment: CrmAttachment;
  upload: CrmPresignedUpload;
}

/**
 * Бадани `POST /crm/attachments/{id}/complete/`.
 *
 * `checksum` ихтиёрӣ ва бояд hex-и 32..128 аломат бошад (`_CHECKSUM_RE`);
 * `expected_version` ҲАТМист.
 */
export interface CrmAttachmentCompleteBody {
  expected_version: number;
  checksum?: string;
}

/**
 * Бадани `POST /crm/attachments/{id}/download-url/`.
 *
 * `expected_version` ИХТИЁРӢ аст — боркашӣ чизе тағйир намедиҳад ва набояд
 * танҳо аз он сабаб рад шавад, ки дар саҳифаи ҳамсоя version бештар шуд.
 */
export interface CrmAttachmentDownloadBody {
  expected_version?: number;
}

/** Бадани `archive`/`restore` — сабаб ихтиёрӣ, version ҳатмӣ. */
export interface CrmAttachmentArchiveBody {
  expected_version: number;
  reason?: string;
}

/** Ҷавоби `download-url` — URL-и имзошудаи кӯтоҳумр. */
export interface CrmAttachmentDownloadUrl {
  url: string;
  /** Мӯҳлат, сония (`FILE_SIGNED_URL_TTL`). */
  expires_in: number;
}

// --- Филтрҳои рӯйхат ----------------------------------------------------------
/**
 * Филтрҳои `GET /crm/attachments/`.
 *
 * `type` (на `interface`) — ниг. қоидаи `CrmPaginationParams` дар `./common`:
 * бе alias-и объект `buildQuery` бо TS2345 компил намешавад.
 *
 * `reservation` ва `include_archived` дар `filterset_fields` НЕСТАНД — онҳоро
 * худи `get_queryset` мехонад (`views_attachments.py`), вале онҳо ҳамон тавр
 * query param мебошанд.
 */
export type CrmAttachmentFilters = CrmListParams & {
  contact?: UUID;
  lead?: UUID;
  opportunity?: UUID;
  activity?: UUID;
  showing?: UUID;
  /** UUID-и банд; қимати нодуруст 400 медиҳад. */
  reservation?: UUID;
  attachment_type?: CrmAttachmentType;
  is_confidential?: boolean;
  /** Бе он рӯйхат танҳо сатрҳои ФАЪОЛ (`archived_at IS NULL`) медиҳад. */
  include_archived?: boolean;
};
