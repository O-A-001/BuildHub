// Типҳои базавии портали муштарӣ (Phase 9) — ҳоло ТАНҲО auth/me.
//
// Типҳои домен (квартираҳо, шартномаҳо, пардохтҳо, рафти сохтмон, ҳуҷҷатҳо,
// дархостҳо, қабул) дар мавҷи оянда илова мешаванд, вақте ки backend-и
// Phase 9 сохта шавад. Ин файл қасдан хурд аст: беҳтар аст, ки тип дертар
// аз рӯи serializer-и ВОҚЕӢ навишта шавад, назар ба он ки ҳозир тахмин
// карда шавад ва тести contract онро сурх кунад.

import type { UUID } from "../index";

/**
 * Ҳолати дастрасии харидор ба кабинет.
 *
 * `invited` — даъват фиристода шуд, вале парол ҳанӯз гузошта нашудааст
 * (ниг. `POST /portal/auth/activate/`); `suspended` — муваққатан хомӯш;
 * `revoked` — дастрасӣ абадӣ бекор шуд.
 */
export type PortalStatus = "invited" | "active" | "suspended" | "revoked";

/**
 * Профили худи харидор.
 *
 * *** PII ***
 * `phone`/`email` метавонанд аз тарафи backend ниқобпӯш (`****1234`) оянд —
 * ин МАҲДУДИЯТИ ИҶОЗАТ аст, на маълумоти вайрон (ҳамон қоидаи Phase 8).
 */
export interface CustomerPortalProfile {
  id: UUID;
  full_name: string;
  phone: string;
  email: string | null;
  /** Забони интихобкардаи харидор (`tg` | `ru` | `en`). */
  language: string;
  status: PortalStatus;
}

/** Ширкате (tenant), ки кабинетро додааст — барои сарлавҳа ва тамос. */
export interface CustomerPortalCompany {
  id: UUID;
  name: string;
  logo_url: string | null;
  support_phone: string | null;
}

/**
 * Ҷамъбасти кӯтоҳи саҳифаи «Асосӣ». Ҳамаи майдонҳо ададанд, то саҳифа
 * placeholder-ҳоро бе дархости иловагӣ пур кунад.
 */
export interface CustomerPortalSummary {
  units: number;
  contracts: number;
  open_requests: number;
  pending_payments: number;
  overdue_payments: number;
  unread_documents: number;
}

/** Ҷавоби `GET /portal/me/`. */
export interface CustomerPortalMe {
  customer: CustomerPortalProfile;
  company: CustomerPortalCompany;
  summary: CustomerPortalSummary;
}

/** Бадани `POST /portal/auth/login/`. */
export interface CustomerPortalLoginBody {
  /** Телефон ё почтаи электронӣ — backend худаш фарқ мекунад. */
  identifier: string;
  password: string;
}

/**
 * Ҷавоби вуруд/фаъолсозӣ.
 *
 * `refresh` ин ҷо НЕСТ — он дар cookie-и HttpOnly-и ҶУДОГОНАИ портал
 * (`bh_portal_refresh`) меравад, то сессияи харидор ва сессияи корманд дар
 * ҳамон origin ҳамдигарро напӯшонанд.
 */
export interface CustomerPortalSessionResponse {
  access: string;
  csrf_token?: string;
  customer: CustomerPortalProfile;
}

/** Ҷавоби `POST /portal/auth/refresh/`. */
export interface CustomerPortalRefreshResponse {
  access: string;
  csrf_token?: string;
}

/** Бадани `POST /portal/auth/activate/` — token аз истиноди SMS. */
export interface CustomerPortalActivateBody {
  token: string;
  password: string;
}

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
