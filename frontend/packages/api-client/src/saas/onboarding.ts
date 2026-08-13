// Онбординги ширкат (Phase 11.3) — `apps/companies/urls_onboarding.py`.
//
// *** ҲЕҶ ID ДАР РОҲ НЕСТ ***
// Онбординг ба ШИРКАТ тааллуқ дорад ва ширкат ҳамеша аз `request.company`
// меояд. Аз ин рӯ ин ҷо ҳеҷ калиди дархостӣ вуҷуд надорад, ки бо он ба
// tenant-и бегона расидан мумкин бошад.
//
// *** ҲАР ЧОР ENDPOINT ҲАМОН ҶАВОБРО МЕДИҲАД ***
// `OnboardingStateSerializer` ҳам барои `GET`, ҳам барои `complete`,
// `skip` ва `finish` истифода мешавад. Ин қасдан аст: саҳифа пас аз ҳар
// амал ҳолати ПУРРАИ навро мегирад ва дархости дуюми `GET` намефиристад —
// вагарна байни ду дархост ҳолати кӯҳна намоён мешуд.

import type { OnboardingState } from "@buildhub/types";
import { SAAS_ONBOARDING_ROOT, type SaasHttp } from "./http";

export function createSaasOnboardingApi(http: SaasHttp) {
  return {
    /** `GET /api/v1/onboarding/` — ҳолати пурраи роҳбалад. */
    state: () => http.get<OnboardingState>(SAAS_ONBOARDING_ROOT),

    /**
     * `POST /api/v1/onboarding/steps/{code}/complete/`.
     *
     * Сервер шарти ВОҚЕИИ қадамро иҷро мекунад ва нокомӣ 422
     * `onboarding_step_invalid` бо `details.reason` медиҳад. Мизоҷ ҳеҷ
     * санҷиши маҳаллӣ намекунад: майдони `satisfied`-и худи ҳолат барои
     * ғайрифаъол кардани тугма кофист ва такрори шарт дар frontend танҳо
     * роҳи аз ҳам ҷудо шудани ду мантиқ мебуд.
     */
    completeStep: (code: string) =>
      http.post<OnboardingState>(`${SAAS_ONBOARDING_ROOT}steps/${code}/complete/`),

    /**
     * `POST /api/v1/onboarding/steps/{code}/skip/` — ТАНҲО қадами ғайриҳатмӣ.
     *
     * Қадами ҳатмӣ 422 бо `reason: "step_is_required"` мегирад.
     */
    skipStep: (code: string) =>
      http.post<OnboardingState>(`${SAAS_ONBOARDING_ROOT}steps/${code}/skip/`),

    /**
     * `POST /api/v1/onboarding/finish/` — ҷамъбаст.
     *
     * Рӯйхати `completed_steps` санҷида НАМЕШАВАД: он тасдиқи корбар аст.
     * Шарт аз нав аз домен хонда мешавад, то «тасдиқ кардам, баъд лоиҳаро
     * нест кардам» ба хотимаи қалбакӣ наанҷомад.
     */
    finish: () => http.post<OnboardingState>(`${SAAS_ONBOARDING_ROOT}finish/`),
  };
}

export type SaasOnboardingApi = ReturnType<typeof createSaasOnboardingApi>;
