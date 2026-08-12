// Бақайдгирии ширкати нав (Phase 11.2) — `POST /api/v1/signup/`.
//
// *** ЧАРО БАДАН ЛОНА-БА-ЛОНА АСТ ***
// Чор блоки `account` / `company` / `workspace` / `plan_code` маҳз чор қадами
// формаи ягонаанд. Хатои валидатсия бо роҳи ПУРРАИ майдон бармегардад
// (`account.email`), бинобар ин форма фавран медонад, кадом қадамро кушояд —
// ин ба ҷои чанд дархости серверӣ ЯК дархост аст (§4).
//
// *** `Idempotency-Key` ҲАТМИСТ ***
// `SignupView.post` бо `@idempotent("saas_signup")` пӯшида шудааст ва
// `required=False` НЕСТ: дархости бе сарлавҳа рад мешавад. Дукарата пахш
// кардани тугмаи «Сохтан» ё такрори шабакавӣ метавонист ДУ tenant-и пурра
// созад — гаронтарин такрори система. Клиент калидро ЯК маротиба барои ҳар
// кӯшиши форма месозад ва ҳангоми retry ҳамонро мефиристад.

import type { ISODateTime, User, UUID } from "../index";
import type { PlanCodeLike, SubscriptionStatus } from "./common";

// =============================================================================
// 1. Бадани дархост
// =============================================================================

/** `SignupAccountSerializer` — ҳисоби корбари АВВАЛ (ӯ owner мешавад). */
export interface SignupAccountInput {
  first_name: string;
  /** `allow_blank` + `default=""` — насаб дар backend ҳатмӣ НЕСТ. */
  last_name?: string;
  email: string;
  /**
   * Мазмуни парол дар backend бо `AUTH_PASSWORD_VALIDATORS` санҷида мешавад,
   * на дар serializer ва на ин ҷо: қоида дар ЯК ҷо мемонад ва нусхаи дуюми
   * он дар frontend ҳеҷ гоҳ аз асл ақиб намемонад.
   */
  password: string;
}

/** `SignupCompanySerializer`. Ҳамаи майдонҳо ғайр аз `name` пешфарз доранд. */
export interface SignupCompanyInput {
  name: string;
  legal_name?: string;
  country?: string;
  city?: string;
  /** Пешфарзи backend: `Asia/Dushanbe`. */
  timezone?: string;
  /** `User.Language.choices` — ҳамон ду забони backend. */
  preferred_language?: User["preferred_language"];
  /** Пешфарзи backend: `TJS`; ҳамеша се ҳарф. */
  currency?: string;
}

/** `SignupWorkspaceSerializer` — суроғаи корфазо (`slug`). */
export interface SignupWorkspaceInput {
  /** `SlugField(max_length=63)` — маҳз ҳамин ҳудуд дар UI санҷида мешавад. */
  slug: string;
  /**
   * Файли логотип, ки ПЕШ аз пайдо шудани tenant бор шудааст.
   *
   * Ихтиёрист ва саҳифаи ҷорӣ онро НАМЕФИРИСТАД: ҷараёни бори файли
   * пеш-аз-tenant дар мавҷи ҷорӣ нест. Майдон дар тип мемонад, то қарордоди
   * серверро гум накунем.
   */
  logo_file_id?: UUID | null;
}

/** Бадани ПУРРАИ `POST /api/v1/signup/` — `SignupSerializer`. */
export interface SignupBody {
  account: SignupAccountInput;
  company: SignupCompanyInput;
  workspace: SignupWorkspaceInput;
  plan_code: PlanCodeLike;
}

// =============================================================================
// 2. Ҷавоб
// =============================================================================

/** `SignupCompanyOutSerializer`. */
export interface SignupCompanyOut {
  id: UUID;
  name: string;
  slug: string;
}

/** `SignupSubscriptionOutSerializer`. */
export interface SignupSubscriptionOut {
  plan_code: PlanCodeLike;
  status: SubscriptionStatus;
  trial_ends_at: ISODateTime | null;
}

/** `SignupOnboardingOutSerializer` — ҳамон ҷамъбасти кӯтоҳ. */
export interface SignupOnboardingOut {
  status: string;
  current_step: string;
  total: number;
}

/**
 * Ҷавоби `201` — `SignupResponseSerializer`.
 *
 * `refresh` ин ҷо НЕСТ: он дар cookie-и HttpOnly меравад (ҳамон қарордоди
 * `LoginResponse`). `csrf_token` бошад ҳатмист — бе он ҳар дархости
 * навбатии сессияи нав 403 мегирифт.
 */
export interface SignupResponse {
  access: string;
  csrf_token: string;
  user: User;
  company: SignupCompanyOut;
  subscription: SignupSubscriptionOut;
  onboarding: SignupOnboardingOut;
  email_verification_sent: boolean;
  /** ТАНҲО дар dev/test (`OTP_EXPOSE_CODE`) — дар prod ҳеҷ гоҳ намеояд. */
  debug_code?: string;
}

// =============================================================================
// 3. Тасдиқи email
// =============================================================================

/**
 * `POST /api/v1/signup/verify-email/`.
 *
 * `token` ва `code` ҲАМОН сирр мебошанд (як `code_hash` дар база): линки
 * мактуб `token`-ро мебарад, формаи дастӣ `code`-ро. Ақаллан яке ҳатмист —
 * `VerifyEmailSerializer.validate` бе ҳарду 400 медиҳад.
 */
export interface VerifyEmailBody {
  /** Ихтиёрӣ: барои корбари ВОРИДШУДА аз худи сессия гирифта мешавад. */
  email?: string;
  token?: string;
  code?: string;
}

/** `POST /api/v1/signup/resend-verification/`. */
export interface ResendVerificationBody {
  email?: string;
}

/**
 * Ҷавоби ҳарду амали тасдиқ — `DetailSerializer`.
 *
 * Барои ҳисоби НАБУДА низ ҳамон `detail` бармегардад: вагарна ин endpoint ба
 * рӯйхатбарории email-ҳои сабтшуда табдил меёфт.
 */
export interface SignupDetailResponse {
  detail: string;
  debug_code?: string;
}

// =============================================================================
// 4. Кодҳои хатои ХОСИ бақайдгирӣ
// =============================================================================

/**
 * Се коде, ки форма бояд ба қадами ДУРУСТ бибарад:
 *
 *   * `signup_email_taken` (409) -> қадами «Ҳисоб»;
 *   * `signup_slug_taken`  (409) -> қадами «Корфазо»;
 *   * `signup_plan_invalid` (422) -> қадами «План».
 *
 * Ин харита дар `app/signup/page.tsx` истифода мешавад ва маҳз ҳамин ҷо
 * эълон мегардад, то ҳар қадами нав онро аз нав ихтироъ накунад.
 */
export const SIGNUP_ERROR_CODES = [
  "signup_email_taken",
  "signup_slug_taken",
  "signup_plan_invalid",
] as const;

export type SignupErrorCode = (typeof SIGNUP_ERROR_CODES)[number];

/** Кодҳои занҷири тасдиқи email — `EmailVerification*`-и backend. */
export const EMAIL_VERIFICATION_ERROR_CODES = [
  "email_verification_required",
  "email_verification_invalid",
  "email_verification_expired",
] as const;

export type EmailVerificationErrorCode = (typeof EMAIL_VERIFICATION_ERROR_CODES)[number];
