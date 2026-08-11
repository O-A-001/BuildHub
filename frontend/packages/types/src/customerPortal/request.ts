// Дархостҳои муштарӣ ва мукотиба (Phase 9.7).
//
// *** САРЧАШМАИ ҲАҚИҚАТ ***
// `backend/apps/portal/serializers_portal_request.py` (сарҳади МУШТАРӢ),
// `backend/apps/portal/serializers_staff_request.py` (сарҳади КОРМАНД) ва
// `backend/apps/portal/models_request.py` (ҳамаи `TextChoices`).
//
// *** ЧИ БА МУШТАРӢ ҲЕҶ ГОҲ НАМЕБАРОЯД ***
// `assigned_to` (ҳам номи корманд, ҳам худи ФАКТи таъинот), `crm_activity_id`,
// `unread_for_staff`, `read_by_staff_at`, `created_by`/`updated_by`, матни
// сабаби гузариш ва тамоми `status_history`. Ҳамаи инҳо ташкили ДОХИЛИИ корро
// ошкор мекунанд — бинобар ин `CustomerRequestListItem` онҳоро ТИП ҳам
// надорад.
//
// *** ЧАРО `author_kind`, НА НОМИ МУАЛЛИФ ***
// Муштарӣ бояд бидонад «ин ҷавоби ширкат аст» ё «ин матни худи ман аст».
// Номи корманди мушаххас ба ин савол чизе илова намекунад, вале PII-и корманд
// ва сохтори дастаро ошкор мекунад.
//
// *** МАТНИ ПАЁМ — МАТНИ ОДДӢ ***
// `body` дар backend бо `services_request.plain_text` тоза мешавад ва ҳеҷ
// HTML надорад. UI онро ҳамчун МАТН (`{body}`) render мекунад —
// `dangerouslySetInnerHTML` дар портал МАМНӮЪ аст.

// ҲАМАИ санаҳои ин домен `ISODateTime` мебошанд (`DateTimeField`-и Django),
// на `ISODate` — бинобар ин `ISODate` ин ҷо умуман ворид намешавад.
import type { ISODateTime, UUID } from "../index";

// =============================================================================
// Enum-ҳо — `models_request.py`
// =============================================================================

/** Мавзӯи дархост — `CustomerRequestType`. ТАРТИБ ҳамон тартиби Python. */
export const REQUEST_TYPES = [
  "general",
  "document_request",
  "payment_question",
  "contract_question",
  "property_question",
  "handover_question",
  "defect_warranty",
  "appointment",
  "other",
] as const;

export type RequestType = (typeof REQUEST_TYPES)[number];

/**
 * Дараҷаи муҳиммӣ — `CustomerRequestPriority`.
 *
 * Қиматҳо айнан ба `CRMPriority` баробаранд (қарори backend), вале ин ҷо
 * ҷудо эълон мешаванд: домени портал ба типи CRM вобаста нест.
 */
export const REQUEST_PRIORITIES = ["low", "normal", "high", "urgent"] as const;

export type RequestPriority = (typeof REQUEST_PRIORITIES)[number];

/**
 * Ҳолати дархост — `CustomerRequestStatus`.
 *
 * `waiting_customer` ҳолати ҶУДОГОНА аст, на `in_progress`: маҳз он ҷавоб
 * медиҳад «мо интизори кӣ ҳастем». Дар экран он ҳеҷ гоҳ ҳамчун код намебарояд
 * — луғати `@buildhub/i18n` онро ба «дар интизори ҷавоби шумо» табдил медиҳад
 * (§96).
 */
export const REQUEST_STATUSES = [
  "open",
  "in_progress",
  "waiting_customer",
  "resolved",
  "closed",
  "cancelled",
] as const;

export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** Кӣ навишт — `RequestAuthorKind`. `system` сатри ХУДКОР аст. */
export const REQUEST_AUTHOR_KINDS = ["customer", "staff", "system"] as const;

export type RequestAuthorKind = (typeof REQUEST_AUTHOR_KINDS)[number];

/**
 * Ҳолатҳое, ки дархост ҳанӯз КОР талаб мекунад
 * (`OPEN_REQUEST_STATUSES`-и backend).
 *
 * Ин ҷо ҳамчун собит мемонад, то саҳифаи «Асосӣ» «дархостҳои кушода»-ро аз
 * ҳамон рӯйхат бишуморад ва ҳар экран қоидаи худро насозад.
 */
export const OPEN_REQUEST_STATUSES: readonly RequestStatus[] = [
  "open",
  "in_progress",
  "waiting_customer",
];

/**
 * Ҳолатҳои ХОТИМА — паёми нав қабул намекунанд
 * (`CLOSED_REQUEST_STATUSES`-и backend).
 */
export const CLOSED_REQUEST_STATUSES: readonly RequestStatus[] = ["closed", "cancelled"];

// =============================================================================
// Сарҳади МУШТАРӢ
// =============================================================================

/**
 * Замимаи паём — `PortalRequestAttachmentSerializer`.
 *
 * `url` имзошуда ва КӮТОҲМУДДАТ аст; `object_key`/`file_id` намебароянд.
 */
export interface RequestAttachment {
  id: UUID;
  caption: string;
  filename: string;
  url: string | null;
}

/** Паём дар мукотиба — `PortalRequestMessageSerializer`. */
export interface CustomerRequestMessage {
  id: UUID;
  /** «Ин матни ман» ё «ин ҷавоби ширкат» — БЕ номи муаллиф. */
  author_kind: RequestAuthorKind;
  /** Матни ОДДӢ (backend тегҳоро аллакай бароварда аст). */
  body: string;
  created_at: ISODateTime;
  /** Кай ХУДИ муштарӣ онро хондааст (`read_by_customer_at`). */
  read_at: ISODateTime | null;
  attachments: RequestAttachment[];
}

/** Сатри рӯйхати «дархостҳои ман» — `PortalRequestListSerializer`. */
export interface CustomerRequestListItem {
  id: UUID;
  request_number: string;
  request_type: RequestType;
  subject: string;
  priority: RequestPriority;
  status: RequestStatus;
  created_at: ISODateTime;
  last_message_at: ISODateTime | null;
  resolved_at: ISODateTime | null;
  /** ТАНҲО ҳисоби ХУДИ муштарӣ — `unread_for_staff` ин ҷо нест. */
  unread_count: number;
  unit_number: string;
}

/** Тафсилоти дархост — `PortalRequestDetailSerializer`. */
export interface CustomerRequestDetail extends CustomerRequestListItem {
  description: string;
  /** Аз СЕРВЕР меояд — frontend паёмҳоро намешуморад (§42). */
  messages_count: number;
}

/**
 * Бадани `POST /portal/requests/` — `PortalRequestCreateSerializer`.
 *
 * `status`, `assigned_to` ва `request_number` ин ҷо ҚАСДАН нестанд: ҳолати
 * ибтидоӣ ҳамеша `open` аст, таъинот кори корманд ва рақам аз ҳисобкунаки
 * ягона меояд.
 *
 * `property` UUID-и АЛОҚАи муштарӣ ↔ объект аст (`CustomerProperty.id`), на
 * UUID-и квартира.
 */
export interface CreateRequestBody {
  subject: string;
  description?: string;
  request_type?: RequestType;
  priority?: RequestPriority;
  property?: UUID | null;
}

/**
 * Бадани `POST /portal/requests/{id}/messages/` —
 * `PortalRequestMessageCreateSerializer`.
 *
 * `file_ids` ID-ҳои `FileObject`-и ҳамин tenant мебошанд: файл бояд аллакай
 * `ready` бошад (presign -> PUT -> complete).
 */
export interface CreateMessageBody {
  body: string;
  file_ids?: UUID[];
}

/**
 * Бадани `POST /portal/requests/{id}/cancel/` —
 * `PortalRequestCancelSerializer` БЕ `expected_version` (онро
 * `http.withVersion` мегузорад).
 *
 * Ин ЯГОНА гузаришест, ки муштарӣ иҷро карда метавонад ва танҳо аз `open`:
 * матритсаи `CUSTOMER_TRANSITIONS` дар backend аст ва frontend онро такрор
 * намекунад.
 */
export interface CustomerRequestCancelBody {
  reason: string;
}

/** Филтрҳои `GET /portal/requests/` (`filterset_fields`-и viewset). */
export interface CustomerRequestFilters {
  status?: RequestStatus;
  request_type?: RequestType;
  priority?: RequestPriority;
  /** `created_at`, `last_message_at` ё `status`. */
  ordering?: string;
  page?: number;
  page_size?: number;
}

// =============================================================================
// Сарҳади КОРМАНД — `/customers/requests/`
// =============================================================================

/** Замима барои корманд — `CustomerRequestAttachmentSerializer.Meta.fields`. */
export interface StaffRequestAttachment {
  id: UUID;
  message: UUID;
  file: UUID;
  file_name: string;
  caption: string;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Паём барои корманд — `CustomerRequestMessageSerializer.Meta.fields`. */
export interface StaffRequestMessage {
  id: UUID;
  request: UUID;
  author_kind: RequestAuthorKind;
  author: UUID | null;
  body: string;
  read_by_customer_at: ISODateTime | null;
  read_by_staff_at: ISODateTime | null;
  attachments: StaffRequestAttachment[];
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Сатри таърихи ҳолат — `CustomerRequestStatusHistorySerializer.Meta.fields`.
 *
 * APPEND-ONLY: сатр ҳеҷ гоҳ таҳрир намешавад. Ба сарҳади МУШТАРӢ намебарояд.
 */
export interface StaffRequestStatusHistory {
  id: UUID;
  request: UUID;
  from_status: RequestStatus | "";
  to_status: RequestStatus;
  reason: string;
  actor: UUID | null;
  actor_kind: RequestAuthorKind;
  created_at: ISODateTime;
}

/** Дархост барои корманд — `CustomerRequestSerializer.Meta.fields`. */
export interface StaffCustomerRequest {
  id: UUID;
  customer: UUID;
  customer_number: string;
  property: UUID | null;
  unit_number: string;
  request_number: string;
  request_type: RequestType;
  subject: string;
  description: string;
  priority: RequestPriority;
  status: RequestStatus;
  assigned_to: UUID | null;
  resolved_at: ISODateTime | null;
  closed_at: ISODateTime | null;
  last_message_at: ISODateTime | null;
  unread_for_customer: number;
  unread_for_staff: number;
  crm_activity_id: UUID | null;
  messages_count: number;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Бадани `POST /customers/requests/` — `CustomerRequestCreateSerializer`. */
export interface StaffRequestCreateBody {
  customer: UUID;
  property?: UUID | null;
  subject: string;
  description?: string;
  request_type?: RequestType;
  priority?: RequestPriority;
}

/** Бадани `PATCH …/{id}/` — `CustomerRequestUpdateSerializer.Meta.fields`. */
export interface StaffRequestUpdateBody {
  request_type?: RequestType;
  priority?: RequestPriority;
  subject?: string;
  description?: string;
}

/** Бадани `POST …/messages/` — `CustomerRequestMessageCreateSerializer`. */
export interface StaffRequestMessageCreateBody {
  body: string;
  files?: UUID[];
}

/** Бадани `POST …/transition/` — БЕ `expected_version`. */
export interface StaffRequestTransitionBody {
  to_status: RequestStatus;
  reason?: string;
}

/** Бадани `POST …/assign/` — `null` маънои «таъинотро гирифтан». */
export interface StaffRequestAssignBody {
  assigned_to?: UUID | null;
}

/** Филтрҳои `GET /customers/requests/` (тарафи корманд). */
export interface StaffRequestFilters {
  status?: RequestStatus;
  request_type?: RequestType;
  priority?: RequestPriority;
  customer?: UUID;
  assigned_to?: UUID;
  search?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}
