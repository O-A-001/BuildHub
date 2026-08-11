// Мизи кории КОРМАНД барои муштариён — `/api/v1/customers/…` (Phase 9.1–9.2).
//
// *** ЧАРО ИН ТИПҲО ДАР ҲАМИН ПӮШАИ ПОРТАЛ ИСТОДААНД ***
// Домен ЯКТОст (`backend/apps/portal/`), вале ДУ сарҳади амниятӣ дорад:
// `portal/…` он чиро медиҳад, ки МУШТАРӢ мебинад, ва `customers/…` он чиро,
// ки КОРМАНД мебинад. Типҳо низ ҷудо мемонанд — омехтани онҳо маънои онро
// дошт, ки як `notes` ё `primary_phone` тасодуфан ба экрани харидор мерасид.
//
// *** PII ***
// `primary_phone` ва `email` бе иҷозати `customers.view_sensitive` МАСКШУДА
// меоянд (`+992 ** ** 12`, `a***@example.com`). Ин МАҲДУДИЯТИ ИҶОЗАТ аст, на
// маълумоти вайрон: UI набояд онро ҳамчун «хатои маълумот» нишон диҳад.
//
// Сарчашма: `backend/apps/portal/serializers_staff.py` ва
// `backend/apps/portal/views_staff_customer.py`.

import type { DecimalString, ISODateTime, UUID } from "../index";
import type { PortalLanguage, PortalStatus } from "./common";
import type { PropertyLinkStatus, PropertyRole } from "./property";

/** Канали даъватнома — `CustomerInvitation.Channel`. */
export const CUSTOMER_INVITATION_CHANNELS = ["email", "phone"] as const;

export type CustomerInvitationChannel = (typeof CUSTOMER_INVITATION_CHANNELS)[number];

/**
 * Сатри рӯйхати муштариён барои корманд — `CustomerSerializer`.
 *
 * `read_only_fields = fields`: ҳамаи майдонҳо ТАНҲО ХОНДАНӢ мебошанд ва
 * навсозӣ аз `CustomerUpdateSerializer` (танҳо забон ва ёддошт) меравад.
 */
export interface StaffCustomerListItem {
  id: UUID;
  /** `CUS-000001` — пас аз сохтан ТАҒЙИРНОПАЗИР. */
  customer_number: string;
  contact: UUID;
  user: UUID | null;
  membership: UUID | null;
  display_name: string;
  /** Бе `customers.view_sensitive` — маскшуда. */
  primary_phone: string;
  /** Бе `customers.view_sensitive` — маскшуда. */
  email: string;
  portal_status: PortalStatus;
  preferred_language: PortalLanguage;
  phone_verified: boolean;
  email_verified: boolean;
  last_login_at: ISODateTime | null;
  /** Ёддошти ДОХИЛӢ — ба портали муштарӣ ҳеҷ гоҳ намеравад. */
  notes: string;
  properties_count: number;
  created_by: UUID | null;
  updated_by: UUID | null;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Тафсилоти муштарӣ.
 *
 * Alias аст: backend барои list ва retrieve ЯК serializer
 * (`CustomerSerializer`) истифода мебарад. Ду interface-и ҷудогона рӯзе аз
 * ҳам дур мешуданд ва ҳеҷ гейт инро намедид.
 */
export type StaffCustomerDetail = StaffCustomerListItem;

/** Бадани `POST /customers/` — `CustomerCreateSerializer`. */
export interface StaffCustomerCreateBody {
  /** Контакти МАВҶУДАи CRM; профили портал PII-и худро НАМЕДОРАД. */
  contact: UUID;
  preferred_language?: PortalLanguage | null;
  notes?: string;
}

/**
 * Бадани `PATCH /customers/{id}/` — `CustomerUpdateSerializer`.
 *
 * `portal_status` ин ҷо НЕСТ: ҳолат танҳо аз `POST …/status/` тағйир меёбад,
 * то матритсаи гузариш ягона нуқтаи ҳақиқат бошад.
 */
export interface StaffCustomerUpdateBody {
  preferred_language?: PortalLanguage;
  notes?: string;
}

/** Бадани `POST /customers/{id}/invite/` — `CustomerInviteSerializer`. */
export interface CustomerInviteBody {
  channel?: CustomerInvitationChannel;
  /** 1..720 соат; пешфарзи backend — 72. */
  ttl_hours?: number;
}

/**
 * Ҷавоби даъват — `CustomerInviteResponseSerializer`.
 *
 * `activation_token`/`activation_url` дар production ҲАМЕША `null`-анд
 * (`PORTAL_EXPOSE_INVITE_TOKEN` хомӯш аст). UI бояд ба мавҷудияти онҳо такя
 * НАКУНАД — линк аз SMS/email меравад, на аз ин ҷавоб.
 */
export interface CustomerInvitationResult {
  invitation_id: UUID;
  channel: CustomerInvitationChannel;
  expires_at: ISODateTime;
  activation_token: string | null;
  activation_url: string | null;
}

/**
 * Бадани `POST /customers/{id}/status/` — `CustomerStatusSerializer`.
 * `expected_version`-ро худи api-client илова мекунад.
 */
export interface CustomerStatusBody {
  to_status: PortalStatus;
  reason?: string;
}

/** Алоқаи муштарӣ ↔ объект дар мизи корӣ — `CustomerPropertySerializer`. */
export interface StaffCustomerPropertyLink {
  id: UUID;
  customer: UUID;
  unit: UUID;
  unit_number: string;
  project: UUID;
  project_name: string;
  reservation: UUID | null;
  opportunity: UUID | null;
  role: PropertyRole;
  status: PropertyLinkStatus;
  share_percent: DecimalString | null;
  started_at: ISODateTime | null;
  ended_at: ISODateTime | null;
  cancel_reason: string;
  created_by: UUID | null;
  updated_by: UUID | null;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Бадани `POST /customers/{id}/properties/link/` —
 * `CustomerPropertyCreateSerializer`.
 *
 * `project` эълон НАШУДААСТ: backend онро аз худи `unit` мегирад, то ду
 * манбаи ҳақиқат пайдо нашавад.
 */
export interface StaffCustomerPropertyCreateBody {
  unit: UUID;
  role?: PropertyRole;
  status?: PropertyLinkStatus;
  reservation?: UUID | null;
  opportunity?: UUID | null;
  /** 0..100 — Decimal-и САТР, на number. */
  share_percent?: DecimalString | null;
}

/**
 * Бадани `POST /customers/{id}/properties/{link_id}/status/` —
 * `CustomerPropertyTransitionSerializer`. `expected_version` аз api-client.
 */
export interface CustomerPropertyTransitionBody {
  to_status: PropertyLinkStatus;
  reason?: string;
}

/**
 * Филтрҳои `GET /customers/`.
 *
 * `search` ТАНҲО `customer_number` ва номи контактро мебинад — ҷустуҷӯ аз
 * рӯи телефон/email ҚАСДАН нест, вагарна ҳар корманд метавонист мавҷудияти
 * рақамро бе иҷозати ҳассос тасдиқ кунад.
 */
export interface StaffCustomerFilters {
  portal_status?: PortalStatus;
  preferred_language?: PortalLanguage;
  search?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}

/** Филтрҳои `GET /customers/property-links/` ва зерроҳи `…/properties/`. */
export interface StaffPropertyLinkFilters {
  status?: PropertyLinkStatus;
  role?: PropertyRole;
  project?: UUID;
  unit?: UUID;
  customer?: UUID;
  ordering?: string;
  page?: number;
  page_size?: number;
}
