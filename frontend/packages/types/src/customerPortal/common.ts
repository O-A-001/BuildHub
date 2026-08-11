// Типҳои базавии портали муштарӣ (Phase 9.1) — профил, забон ва ҳолати портал.
//
// *** САРЧАШМАИ ҲАҚИҚАТ ***
// Ҳар майдони ин файл аз `backend/apps/portal/serializers_portal.py`
// (`PortalMeSerializer`, `PortalMeUpdateSerializer`,
// `PortalTokenResponseSerializer`) ва аз `models_customer.py`
// (`PortalStatus`, `PortalLanguage`) гирифта шудааст. Ҳеҷ майдон «аз хотир»
// навишта нашудааст: тарҳи аввалияи ин файл (мавҷи W0) `full_name`/`phone`/
// `company`/`summary` дошт, ки дар backend ҲЕҶ ГОҲ вуҷуд надоштанд —
// `api-client/src/customerPortal/__tests__/contract.test.ts` акнун ҳарду
// тарафро бо ҳам муқоиса мекунад.
//
// *** ЧИ ДАР ИН ҶО НЕСТ ***
// `notes` (ёддошти дохилӣ), `contact_id`/`user_id`/`membership_id`,
// `is_vip`/`lead_score`, нарх ва маржа. Онҳо аз сарҳади муштарӣ умуман
// намебароянд (§81) ва набудани тип роҳи тасодуфан render кардани онҳоро
// мебандад.

import type { ISODateTime, UUID } from "../index";

/**
 * Ҳолати дастрасии муштарӣ ба портал.
 *
 * Сарчашма: `PortalStatus`-и `models_customer.py`. ТАРТИБ ҳамон тартиби
 * Python аст — тести contract онро дуҷониба месанҷад.
 *
 * `active` ЯГОНА ҳолатест, ки вуруд иҷозат дода мешавад
 * (`ACTIVE_PORTAL_STATUSES` дар backend қасдан як элемент дорад).
 */
export const PORTAL_STATUSES = [
  "invited",
  "active",
  "suspended",
  "disabled",
  "archived",
] as const;

export type PortalStatus = (typeof PORTAL_STATUSES)[number];

/**
 * Забони интерфейси портал — `PortalLanguage`-и `models_customer.py`.
 *
 * Айнан ба `Locale`-и `@buildhub/i18n` баробар аст, вале ҶУДО эълон мешавад:
 * `packages/types` ба пакети i18n вобаста нест ва набояд шавад.
 */
export const PORTAL_LANGUAGES = ["tg", "ru", "en"] as const;

export type PortalLanguage = (typeof PORTAL_LANGUAGES)[number];

/** Танзимоти огоҳинома — `PortalPreferenceSerializer`. */
export interface CustomerNotificationPreference {
  channel_in_app: boolean;
  channel_email: boolean;
  channel_sms: boolean;
  /**
   * Рӯйхати ХОЛӢ маънои «ҲАМА рӯйдодҳо»-ро дорад (ниг. `CustomerPreference`
   * дар backend) — на «ҳеҷ огоҳинома». UI бояд маҳз ҳаминро нависад.
   */
  event_types: string[];
}

/**
 * Профили худи муштарӣ — ҷавоби `GET /portal/me/` (`PortalMeSerializer`).
 *
 * `display_name` аз `CRMContact` read-through меояд; телефон ва email ин ҷо
 * НЕСТАНД — портал онҳоро намедиҳад, бинобар ин экрани профил низ онҳоро
 * нишон дода наметавонад.
 */
export interface CustomerProfileSummary {
  customer_number: string;
  display_name: string;
  preferred_language: PortalLanguage;
  portal_status: PortalStatus;
  phone_verified: boolean;
  email_verified: boolean;
  last_login_at: ISODateTime | null;
  properties_count: number;
  notifications: CustomerNotificationPreference;
}

/**
 * Ҷавоби `GET /portal/me/`.
 *
 * Alias аст, на interface-и дуюм: backend ЯК сохтор медиҳад ва ду тип бо ду
 * рӯйхати майдон рӯзе аз ҳам ҷудо мешуданд. Ном барои хонданӣ мемонад —
 * `useCustomerAuth().me` маҳз ҳамин аст.
 */
export type CustomerPortalMe = CustomerProfileSummary;

/**
 * Бадани `PATCH /portal/me/` (`PortalMeUpdateSerializer`).
 *
 * ТАНҲО забон ва огоҳиномаҳо. Ном, телефон ва email аз портал тағйир дода
 * НАМЕШАВАНД — ин дар мавҷи 9.7 ҳамчун ДАРХОСТИ тасдиқшаванда меояд, на
 * навиштани мустақим ба CRM.
 *
 * `expected_version` ин ҷо НЕСТ: serializer-и backend онро эълон накардааст
 * ва view версияро худаш bump мекунад (`profile.bump_version()`).
 */
export interface CustomerPortalMeUpdateBody {
  preferred_language?: PortalLanguage;
  channel_in_app?: boolean;
  channel_email?: boolean;
  channel_sms?: boolean;
  event_types?: string[];
}

/** Бадани `POST /portal/auth/login/` (`PortalLoginSerializer`). */
export interface CustomerPortalLoginBody {
  /** Телефон ё почтаи электронӣ — backend худаш фарқ мекунад. */
  identifier: string;
  password: string;
}

/**
 * Ҷавоби вуруд/фаъолсозӣ (`_issue_portal_session`).
 *
 * `refresh` ин ҷо НЕСТ — он дар cookie-и HttpOnly-и ҶУДОГОНАИ портал
 * (`bh_portal_refresh`) меравад, то сессияи харидор ва сессияи корманд дар
 * ҳамон origin ҳамдигарро напӯшонанд.
 */
export interface CustomerPortalSessionResponse {
  access: string;
  csrf_token?: string;
  customer: CustomerProfileSummary;
}

/** Ҷавоби `POST /portal/auth/refresh/` — БЕ профил (танҳо токен). */
export interface CustomerPortalRefreshResponse {
  access: string;
  csrf_token?: string;
}

/**
 * Бадани `POST /portal/auth/activate/` (`PortalActivateSerializer`).
 *
 * `first_name`/`last_name` ихтиёрианд: агар контакти CRM аллакай ном дошта
 * бошад, харидор онро аз нав намедиҳад.
 */
export interface CustomerPortalActivateBody {
  token: string;
  password: string;
  first_name?: string;
  last_name?: string;
}

/**
 * Идентификатори алоқаи муштарӣ ↔ объект.
 *
 * Алоҳида эълон мешавад, то дар имзоҳо дида шавад, ки ин UUID-и АЛОҚА аст,
 * на UUID-и квартира: роҳи `/portal/properties/{id}/` маҳз алоқаро мегирад.
 */
export type CustomerPropertyId = UUID;

/**
 * 32 коди хатои домении портал.
 * Сарчашма: `backend/apps/common/api/errors.py`, блоки
 * «Phase 9: customer portal». ТАРТИБ ҳамон тартиби Python аст ва
 * `api-client/src/customerPortal/__tests__/contract.test.ts` онро дуҷониба
 * месанҷад — ҳам бо Python, ҳам бо луғати `@buildhub/i18n`.
 */
export const CUSTOMER_PORTAL_DOMAIN_ERROR_CODES = [
  "customer_not_found",
  "customer_portal_disabled",
  "customer_invitation_invalid",
  "customer_invitation_expired",
  "customer_property_not_found",
  "customer_property_access_denied",
  "customer_contract_not_found",
  "customer_contract_not_available",
  "installment_plan_not_found",
  "installment_schedule_invalid",
  "installment_already_paid",
  "installment_overpayment",
  "customer_payment_not_found",
  "customer_payment_invalid",
  "customer_payment_already_reversed",
  "payment_proof_invalid",
  "customer_document_not_found",
  "customer_request_not_found",
  "customer_request_transition_invalid",
  "handover_not_ready",
  "handover_not_found",
  "handover_transition_invalid",
  "warranty_expired",
  "warranty_request_invalid",
  "customer_wrong_tenant",
  "customer_stale_version",
  "customer_access_denied",
  "customer_already_active",
  "customer_plan_not_editable",
  "customer_progress_not_published",
  "customer_handover_already_accepted",
  "customer_request_rate_limited",
] as const;

/** Коди хатои домении портал (аз рӯйхати боло). */
export type CustomerPortalDomainErrorCode =
  (typeof CUSTOMER_PORTAL_DOMAIN_ERROR_CODES)[number];

/** `(string & {})` иттиҳодро кушода мекунад, вале autocomplete мемонад. */
export type CustomerPortalErrorCodeLike = CustomerPortalDomainErrorCode | (string & {});
