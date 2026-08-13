// Танзимоти ШИРКАТ ва идораи АЪЗОЁН — он чи бахши `/settings/company/**`
// мехонад ва менависад (Phase 11).
//
// *** ЧАРО ИН ТИПҲО ДАР ДОМЕНИ `saas` ЗИНДАГӢ МЕКУНАНД ***
// Худи endpoint-ҳо кӯҳнаанд (`apps/companies`, `apps/memberships`,
// `apps/permissions`) ва ба Phase 11 тааллуқ надоранд. Вале ЯГОНА
// истеъмолкунандаи онҳо дар UI — бахши танзимоти платформа аст, ва
// `packages/types/src/index.ts` файли МУШТАРАК мебошад, ки дар он ҳамзамон
// чанд агент менависанд. Гузоштани онҳо ин ҷо ду фоида дорад: сарҳади
// соҳибият равшан аст ва тести қарордоди ҳамин домен онҳоро бо Python
// муқоиса мекунад.
//
// Ҳар рӯйхати майдон АЙНАН аз serializer-и мувофиқ гирифта шудааст:
//   * `CompanySerializer` / `CompanyUpdateSerializer` — `companies/serializers.py`;
//   * `MembershipSerializer` / `InvitationSerializer` / `InvitationCreateSerializer`
//     / `AssignRolesSerializer` — `memberships/serializers.py`;
//   * `RoleSerializer` — `permissions/serializers.py`.

import type { ISODateTime, User, UUID } from "../index";

// =============================================================================
// 1. Ширкат
// =============================================================================

/**
 * `GET /api/v1/companies/current/` — `CompanySerializer`.
 *
 * `slug` ва `status` ТАНҲО-ХОНИШанд (`read_only_fields`): суроғаи корфазо пас
 * аз бақайдгирӣ иваз намешавад ва ҳолати ширкатро танҳо панели платформа
 * тағйир медиҳад. Форма набояд барои онҳо майдони таҳрир нишон диҳад.
 */
export interface CompanyProfile {
  id: UUID;
  name: string;
  legal_name: string;
  slug: string;
  status: string;
  /** Забони пешфарзи ширкат — ҳамон ду қимати `User.Language`. */
  default_language: User["preferred_language"];
  timezone: string;
  base_currency: string;
  registration_number: string;
  tax_number: string;
  phone: string;
  email: string;
  website: string;
  created_at: ISODateTime;
}

/**
 * `PATCH /api/v1/companies/current/` — `CompanyUpdateSerializer`.
 *
 * Ҳамаи майдонҳо ихтиёрӣ мебошанд (`partial=True` дар view). Иҷозат
 * `company.manage_settings` аст, на `company.manage` — ду коди ҶУДО, ва гейти
 * UI маҳз якумро месанҷад.
 */
export interface CompanyUpdateBody {
  name?: string;
  legal_name?: string;
  default_language?: User["preferred_language"];
  timezone?: string;
  base_currency?: string;
  registration_number?: string;
  tax_number?: string;
  phone?: string;
  email?: string;
  website?: string;
}

// =============================================================================
// 2. Аъзоён
// =============================================================================

/** `Membership.Status` — панҷ ҳолат. */
export const MEMBERSHIP_STATUSES = [
  "invited",
  "active",
  "suspended",
  "left",
  "revoked",
] as const;

export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

/**
 * `Invitation.status` — ҳолати даъватнома.
 *
 * `InvitationSerializer.status` `CharField(read_only=True)` аст (майдони
 * ҳисобшаванда), бинобар ин тип ин ҷо васеъ мемонад: `string`.
 */
export interface Invitation {
  id: UUID;
  channel: "email" | "phone";
  email: string;
  phone: string;
  status: string;
  intended_roles: string[];
  expires_at: ISODateTime;
  accepted_at: ISODateTime | null;
  created_at: ISODateTime;
}

/**
 * `POST /api/v1/invitations/` — `InvitationCreateSerializer`.
 *
 * *** ДУ ДАРВОЗАИ БЕХАТАРӢ, КИ UI НАБОЯД ТАКРОР КУНАД ***
 * 1. `require_verified_email` — то тасдиқи email даъват баста аст (403
 *    `email_verification_required`). Ин ЯГОНА ҳалқаи бастаи ҳисоби нав аст.
 * 2. `can_invite_with_role` — даъваткунанда танҳо нақшеро пешакӣ дода
 *    метавонад, ки худаш доданаш мумкин бошад. Рад 403 бо
 *    `details.reason = "role_assignment_not_permitted"` медиҳад.
 */
export interface InvitationCreateBody {
  /** Пешфарзи backend: `email`. */
  channel?: "email" | "phone";
  email?: string;
  phone?: string;
  /** Кодҳои нақш; пешфарз рӯйхати холӣ. */
  roles?: string[];
  /** 1…720; пешфарз 72. */
  ttl_hours?: number;
}

/** `POST /api/v1/memberships/{id}/roles/` — `AssignRolesSerializer`. */
export interface AssignRolesBody {
  /** `allow_empty=False` — рӯйхати холӣ 400 мегирад. */
  roles: string[];
}

// =============================================================================
// 3. Нақшҳо
// =============================================================================

/**
 * `GET /api/v1/roles/` — `RoleSerializer`.
 *
 * Рӯйхат ҳам нақшҳои СИСТЕМАВӢ (`company === null`) ва ҳам нақшҳои ХУДИ
 * ширкатро дар бар мегирад (`Q(company=…) | Q(company__isnull=True)`).
 */
export interface RoleSummary {
  id: UUID;
  code: string;
  name: string;
  description: string;
  is_system: boolean;
  is_custom: boolean;
  is_active: boolean;
  /** `null` = нақши системавии платформа. */
  company: UUID | null;
  permissions: string[];
  created_at: ISODateTime;
}

/**
 * Коди нақши соҳиб — `permissions/constants.py: OWNER_ROLE_CODE`.
 *
 * Ду ҳимояи UI маҳз ба ҳамин код такя мекунанд (§15):
 *
 *   1. тугмаи «худро owner кун» ВУҶУД НАДОРАД — `can_assign_role`
 *      худдиҳиро барои ғайри-owner рад мекунад, вале тугмаи ҳамеша
 *      ноком роҳи бадтарин аст;
 *   2. хориҷ/боздошти охирин owner паёми фаҳмо мегирад —
 *      `protect_last_owner` 422 `business_rule_violation` бо
 *      `details.rule = "membership.last_owner_protected"` медиҳад.
 */
export const OWNER_ROLE_CODE = "owner";

/**
 * Қоидаи бизнеси ҳимояи охирин соҳиб — қимати `details.rule`.
 *
 * Саҳифа маҳз ҳамин сатрро месанҷад, на матни серверро: матн тарҷумашаванда
 * аст ва ҳар тағйири он паёми UI-ро хомӯшона мешикаст.
 */
export const LAST_OWNER_PROTECTED_RULE = "membership.last_owner_protected";
