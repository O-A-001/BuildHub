// Онбординги ширкат (Phase 11.3) — `GET/POST /api/v1/onboarding/…`.
//
// *** ДУ МАЙДОНИ ҲОЛАТ, НА ЯК ***
// Ҳар қадам ҳам `status`-и САБТШУДА дорад ва ҳам `satisfied`-и ЗИНДА:
//
//   * `status`    — қарори корбар («ман ин қадамро бастам»);
//   * `satisfied` — ҳолати ВОҚЕИИ домен (оё лоиҳа ҳаст, оё логотип гузошта
//                   шуд), ки `completion_check(company)` ҳозир мехонад.
//
// Танҳо бо ҳарду UI ҳолати «тасдиқ шуда буд, вале акнун вайрон» (лоиҳа нест
// карда шуд)-ро дуруст нишон дода метавонад. Тугмаи «Иҷро шуд» маҳз ба
// `satisfied` такя мекунад: сервер қадами шарти иҷронашударо 422
// `onboarding_step_invalid` мекунад ва тугмаи «ҳамеша фаъол» корбарро ба
// хатои беохир мебурд.
//
// Кодҳои қадам аз `companies/onboarding_steps.py` (`ONBOARDING_STEPS`)
// меоянд; тести қарордод рӯйхатро бо ҳамон файли Python муқоиса мекунад.

import type { ISODateTime } from "../index";

// =============================================================================
// 1. Кодҳо
// =============================================================================

/**
 * Ҳашт қадам бо ТАРТИБИ `order`-и реестр.
 *
 * ЭЗОҲ: ин рӯйхат ба калидҳои i18n мустақиман наздик нест — backend
 * `title_key`-и ХУДРО (`onboarding.steps.<code>.title`) мефиристад, вале
 * луғати `@buildhub/i18n` калиди `saas.onboardingStep.<code>`-ро дорад.
 * Саҳифа калиди луғатро аз КОД месозад, на аз `title_key`-и сервер (ниг.
 * эзоҳи `app/(protected)/onboarding/page.tsx`).
 */
export const ONBOARDING_STEP_CODES = [
  "company_profile",
  "branding",
  "regional",
  "invite_team",
  "first_project",
  "modules",
  "website",
  "finish",
] as const;

export type OnboardingStepCode = (typeof ONBOARDING_STEP_CODES)[number];

export type OnboardingStepCodeLike = OnboardingStepCode | (string & {});

/**
 * Қадамҳои ҲАТМӢ бе `finish` — `REQUIRED_STEP_CODES`-и backend.
 *
 * Маҳз ҳамин рӯйхат ба саволи «оё тугмаи "Анҷом" фаъол шавад?» ҷавоб медиҳад:
 * `finish` шарти «ҳамаи қадамҳои ҳатмии ДИГАР иҷро шудаанд»-ро дорад ва худро
 * ба ҳисоб намегирад (вагарна шарт даврӣ мешуд).
 */
export const ONBOARDING_REQUIRED_STEP_CODES = [
  "company_profile",
  "branding",
  "regional",
  "invite_team",
  "first_project",
  "modules",
] as const;

export type OnboardingRequiredStepCode =
  (typeof ONBOARDING_REQUIRED_STEP_CODES)[number];

/** Ягона қадами ҷамъбастӣ — `FINISH_STEP`. */
export const ONBOARDING_FINISH_STEP = "finish";

/** Ҳолати ЯК қадам — `OnboardingStepSerializer.status`. */
export const ONBOARDING_STEP_STATUSES = ["pending", "completed", "skipped"] as const;

export type OnboardingStepStatus = (typeof ONBOARDING_STEP_STATUSES)[number];

/**
 * Ҳолати ПУРРАИ роҳбалад — `CompanyOnboarding.Status`.
 *
 * `skipped` дар сатҳи ТАМОМИ онбординг аст (ширкате, ки аз мигратсия омад ё
 * роҳбаладро намехоҳад) ва бо `skipped`-и як ҚАДАМ омехта намешавад: якум дар
 * `state.status`, дуюм дар `step.status` меояд. Ду майдони гуногун — ду
 * рӯйхати гуногун.
 */
export const ONBOARDING_STATUSES = [
  "not_started",
  "in_progress",
  "completed",
  "skipped",
] as const;

export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];

// =============================================================================
// 2. Ҷавоб
// =============================================================================

/** Як қадам — `OnboardingStepSerializer`. */
export interface OnboardingStep {
  code: OnboardingStepCodeLike;
  /** Калиди i18n-и backend (`onboarding.steps.<code>.title`). */
  title_key: string;
  description_key: string;
  order: number;
  /** Оё қадам ҳатмист. Танҳо қадами ғайриҳатмӣ `skip` шуда метавонад. */
  required: boolean;
  status: OnboardingStepStatus;
  /** Шарти ЗИНДА — ниг. сарлавҳаи файл. */
  satisfied: boolean;
}

/** Ҳолати пурра — `OnboardingStateSerializer` (ҷавоби ҲАР чор endpoint). */
export interface OnboardingState {
  status: OnboardingStatus;
  /** Аввалин қадами `pending`; вақте ки ҳама баста шуданд — `finish`. */
  current_step: OnboardingStepCodeLike;
  /** Шумораи қадамҳои `completed` + `skipped`. */
  completed_count: number;
  total: number;
  /** Фоизи БУТУНИ сервер (`round`) — клиент онро аз нав ҳисоб намекунад. */
  progress_percent: number;
  started_at: ISODateTime | null;
  completed_at: ISODateTime | null;
  steps: OnboardingStep[];
}

// =============================================================================
// 3. Сабабҳои мошинии 422
// =============================================================================

/**
 * `OnboardingStepInvalid.details.reason` — се сабаби ВОҚЕӢ.
 *
 * Сабаб МОШИНӢ аст, то UI матни тарҷумаро худаш интихоб кунад:
 *
 *   * `completion_check_failed`   — шарти қадам ҳанӯз иҷро нашуд;
 *   * `step_is_required`          — қадами ҳатмиро партофтан мумкин нест;
 *   * `required_steps_incomplete` — `finish` бе қадамҳои ҳатмӣ (бо `pending`).
 */
export const ONBOARDING_INVALID_REASONS = [
  "completion_check_failed",
  "step_is_required",
  "required_steps_incomplete",
] as const;

export type OnboardingInvalidReason = (typeof ONBOARDING_INVALID_REASONS)[number];

/** `details`-и 422 `onboarding_step_invalid`. */
export interface OnboardingStepInvalidDetail {
  step: OnboardingStepCodeLike;
  reason: OnboardingInvalidReason | (string & {});
  /** Танҳо барои `required_steps_incomplete` — кодҳои қадамҳои иҷронашуда. */
  pending?: OnboardingStepCodeLike[];
}
