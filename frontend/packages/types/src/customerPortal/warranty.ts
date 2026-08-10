// Кафолат: давраҳо ва даъвоҳо — Phase 9.8.
//
// *** САРЧАШМАИ ҲАҚИҚАТ ***
// `backend/apps/portal/serializers_portal_handover.py` (блоки «Кафолат»),
// `backend/apps/portal/serializers_staff_handover.py` ва
// `backend/apps/portal/models_warranty.py`.
//
// *** ЧАРО ДАВРА ВА ДАЪВО ДУ ЧИЗИ ҶУДОГОНААНД ***
// «Давра» ваъдаи ширкат аст («сохтор — 5 сол»), «даъво» муроҷиати мушаххаси
// харидор («об мечакад»). Дар як тип ҷамъ кардани онҳо маънои онро дошт, ки
// экран наметавонад ба саволи «кафолати ман кай тамом мешавад» ҷавоб диҳад,
// агар ҳанӯз ягон даъво набошад.
//
// *** ЧИ БА МУШТАРӢ ҲЕҶ ГОҲ НАМЕБАРОЯД ***
// `construction_defect` (ID-и нуқси дохилии Phase 5), `warranty_period`
// (истиноди сатри дохилӣ), `accepted_after_expiry` (қарори имтиёзии ширкат)
// ва `preferred_contact` (он ҷавоби худи харидор аст ва ба ӯ баргардонида
// намешавад). Набудани ТИП роҳи тасодуфан render карданро мебандад (§81).

import type { ISODate, ISODateTime, UUID } from "../index";

// =============================================================================
// Enum-ҳо — `models_warranty.py`
// =============================================================================

/** Навъи фарогирии давра — `WarrantyType`. */
export const WARRANTY_TYPES = [
  "structure",
  "finishing",
  "engineering",
  "equipment",
  "other",
] as const;

export type WarrantyType = (typeof WARRANTY_TYPES)[number];

/** Категорияи даъво — `WarrantyRequestCategory` (10 қимат). */
export const WARRANTY_REQUEST_CATEGORIES = [
  "plumbing",
  "electrical",
  "heating",
  "waterproofing",
  "finishing",
  "joinery",
  "facade",
  "structural",
  "equipment",
  "other",
] as const;

export type WarrantyRequestCategory = (typeof WARRANTY_REQUEST_CATEGORIES)[number];

/**
 * Ҳолати даъво — `WarrantyRequestStatus` (8 ҳолат).
 *
 * ТАРТИБ ҳамон тартиби Python. Ҳеҷ кадоме дар экран ҳамчун код намебарояд:
 * `under_review` барои харидор «Дар баррасӣ» мешавад (§96).
 */
export const WARRANTY_REQUEST_STATUSES = [
  "submitted",
  "under_review",
  "accepted",
  "rejected",
  "scheduled",
  "in_progress",
  "resolved",
  "closed",
] as const;

export type WarrantyRequestStatus = (typeof WARRANTY_REQUEST_STATUSES)[number];

/** Ҳолатҳое, ки даъво ҳанӯз КОР талаб мекунад — `OPEN_WARRANTY_STATUSES`. */
export const OPEN_WARRANTY_STATUSES: readonly WarrantyRequestStatus[] = [
  "submitted",
  "under_review",
  "accepted",
  "scheduled",
  "in_progress",
];

/** Ҳолатҳои ХОТИМА — далели нав қабул намекунанд (`CLOSED_WARRANTY_STATUSES`). */
export const CLOSED_WARRANTY_STATUSES: readonly WarrantyRequestStatus[] = [
  "rejected",
  "resolved",
  "closed",
];

// =============================================================================
// Сарҳади МУШТАРӢ — `/portal/warranty/`
// =============================================================================

/**
 * Давраи кафолат — `PortalWarrantyPeriodSerializer`.
 *
 * `is_active` аз СЕРВЕР меояд (§42): муқоисаи сана дар браузер ба соати
 * дастгоҳ вобаста мебуд ва харидор бо соати нодуруст «кафолат тамом шуд»-ро
 * мегирифт, дар ҳоле ки сервер онро фаъол мешуморад.
 */
export interface CustomerWarrantyPeriod {
  id: UUID;
  warranty_type: WarrantyType;
  starts_at: ISODate;
  ends_at: ISODate;
  /** Шартҳои кафолат — матни ОДДӢ, `dangerouslySetInnerHTML` мамнӯъ. */
  terms: string;
  is_active: boolean;
}

/**
 * Даъвои кафолатӣ — `PortalWarrantyRequestSerializer`.
 *
 * Ҳамон serializer ҳам барои рӯйхат ва ҳам барои тафсилот кор мекунад
 * (`request_summary`-и backend), бинобар ин ин ҷо ЯК interface аст ва
 * `…Detail` alias-и он.
 */
export interface CustomerWarrantyRequest {
  id: UUID;
  request_number: string;
  category: WarrantyRequestCategory;
  description: string;
  location_note: string;
  status: WarrantyRequestStatus;
  /** Сабаби рад ба муштарӣ МЕРАВАД — маҳз он мегӯяд, чаро рад шуд. */
  reject_reason: string;
  scheduled_at: ISODateTime | null;
  resolved_at: ISODateTime | null;
  created_at: ISODateTime;
  property_id: UUID | null;
  /** Аз СЕРВЕР меояд — экран рӯйхати ҳолатро аз нав намесанҷад (§42). */
  is_open: boolean;
}

/** Тафсилоти даъво — ҲАМОН сатри рӯйхат (як serializer дар backend). */
export type CustomerWarrantyRequestDetail = CustomerWarrantyRequest;

/**
 * Бадани `POST /portal/warranty/` — `PortalWarrantyRequestCreateSerializer`.
 *
 * `property` UUID-и АЛОҚАи муштарӣ ↔ объект аст (`CustomerProperty.id`), на
 * UUID-и квартира — ҳамон қоидаи `CreateRequestBody`.
 *
 * `allow_expired` ин ҷо ҚАСДАН НЕСТ: он қарори ОШКОРИ ширкат аст ва танҳо
 * дар сарҳади корманд вуҷуд дорад. Агар мӯҳлати кафолат гузашта бошад,
 * backend 422 бо коди `warranty_expired` медиҳад.
 */
export interface CreateWarrantyRequestBody {
  property: UUID;
  category: WarrantyRequestCategory;
  description: string;
  location_note?: string;
  /** Чӣ тавр бо шумо тамос гирем — ҳамон матн ба муштарӣ барнамегардад. */
  preferred_contact?: string;
}

/**
 * Бадани `POST /portal/warranty/{id}/evidence/` —
 * `PortalWarrantyEvidenceCreateSerializer`.
 *
 * Файлҳо бояд аллакай тавассути `/portal/uploads/` бо категорияи
 * `warranty_evidence` бор шуда бошанд. Ҳадди backend — 10 файл; `caption`
 * ба ҲАМАИ файлҳои ҳамин баста дода мешавад.
 */
export interface WarrantyEvidenceBody {
  file_ids: UUID[];
  caption?: string;
}

/** Филтрҳои `GET /portal/warranty/` (`filterset_fields`-и viewset). */
export interface CustomerWarrantyFilters {
  status?: WarrantyRequestStatus;
  category?: WarrantyRequestCategory;
  /** `created_at` ё `status` (бо `-` барои тартиби баръакс). */
  ordering?: string;
  page?: number;
  page_size?: number;
}

// =============================================================================
// Сарҳади КОРМАНД — `/customers/warranty-periods/` ва `/warranty-requests/`
// =============================================================================

/** Давра барои корманд — `WarrantyPeriodSerializer.Meta.fields`. */
export interface StaffWarrantyPeriod {
  id: UUID;
  property: UUID | null;
  unit: UUID | null;
  project: UUID | null;
  warranty_type: WarrantyType;
  starts_at: ISODate;
  ends_at: ISODate;
  terms: string;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Бадани `POST /customers/warranty-periods/` — `WarrantyPeriodCreateSerializer`. */
export interface StaffWarrantyPeriodCreateBody {
  warranty_type?: WarrantyType;
  starts_at: ISODate;
  ends_at: ISODate;
  terms?: string;
  property?: UUID | null;
  unit?: UUID | null;
  project?: UUID | null;
}

/**
 * Бадани `PATCH /customers/warranty-periods/{id}/`.
 *
 * `read_only_fields`-и backend танҳо `id` ва майдонҳои аудит аст, бинобар ин
 * ҳамаи майдонҳои маънодор таҳриршавандаанд.
 */
export interface StaffWarrantyPeriodUpdateBody {
  warranty_type?: WarrantyType;
  starts_at?: ISODate;
  ends_at?: ISODate;
  terms?: string;
  property?: UUID | null;
  unit?: UUID | null;
  project?: UUID | null;
}

/** Даъво барои корманд — `WarrantyRequestSerializer.Meta.fields`. */
export interface StaffWarrantyRequest {
  id: UUID;
  customer: UUID;
  customer_number: string;
  property: UUID | null;
  unit_number: string;
  request_number: string;
  category: WarrantyRequestCategory;
  description: string;
  location_note: string;
  preferred_contact: string;
  status: WarrantyRequestStatus;
  reject_reason: string;
  scheduled_at: ISODateTime | null;
  resolved_at: ISODateTime | null;
  construction_defect: UUID | null;
  warranty_period: UUID | null;
  accepted_after_expiry: boolean;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Бадани `POST /customers/warranty-requests/` — `WarrantyRequestCreateSerializer`. */
export interface StaffWarrantyRequestCreateBody {
  customer: UUID;
  property: UUID;
  category?: WarrantyRequestCategory;
  description: string;
  location_note?: string;
  preferred_contact?: string;
  /** Қарори ОШКОРИ ширкат: даъворо баъди мӯҳлат ҳам қабул кунем. */
  allow_expired?: boolean;
}

/** Бадани `POST …/{id}/transition/` — БЕ `expected_version`. */
export interface StaffWarrantyTransitionBody {
  to_status: WarrantyRequestStatus;
  reason?: string;
  scheduled_at?: ISODateTime | null;
  /** Нуқси ВОҚЕИИ домени сохтмон сохта шавад ё не. */
  create_internal_defect?: boolean;
}

/**
 * Сатри таърихи ҳолат — `WarrantyStatusHistorySerializer.Meta.fields`.
 *
 * APPEND-ONLY ва ТАНҲО барои корманд: `reason` метавонад матни дохилӣ дошта
 * бошад, бинобар ин сарҳади муштарӣ ҳамин ҷадвалро умуман намебинад.
 */
export interface StaffWarrantyStatusHistory {
  id: UUID;
  request: UUID;
  from_status: WarrantyRequestStatus | "";
  to_status: WarrantyRequestStatus;
  reason: string;
  actor: UUID | null;
  created_at: ISODateTime;
}

/** Филтрҳои `GET /customers/warranty-periods/`. */
export interface StaffWarrantyPeriodFilters {
  warranty_type?: WarrantyType;
  property?: UUID;
  unit?: UUID;
  project?: UUID;
  ordering?: string;
  page?: number;
  page_size?: number;
}

/** Филтрҳои `GET /customers/warranty-requests/`. */
export interface StaffWarrantyRequestFilters {
  status?: WarrantyRequestStatus;
  category?: WarrantyRequestCategory;
  customer?: UUID;
  property?: UUID;
  search?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}
