// Бақайдгирии ширкат ва тасдиқи email (Phase 11.2) —
// `apps/companies/urls_signup.py`.
//
// *** ҲАР СЕ РОҲ БЕ AUTH КОР МЕКУНАД ***
// `SignupView.authentication_classes = []`, ҳарду view-и тасдиқ
// `permission_classes = [AllowAny]`. Аз ин рӯ ҳама `postPublic`-ро истифода
// мебаранд: сарлавҳаи `Authorization` умуман фиристода намешавад ва refresh-и
// худкори 401 хомӯш аст. Бе ин ҷудокунӣ корбари дорои сессияи КӮҲНА (масалан
// пас аз logout-и нопурра) ҳангоми бақайдгирӣ занҷири refresh-ро оғоз мекард
// ва ҳам сессияи кӯҳна ва ҳам ҷараёни нав вайрон мешуд.
//
// *** `Idempotency-Key` — ҚАРЗИ КЛИЕНТ, НА СЕРВЕР ***
// `signup` калидро САХТ талаб мекунад ва онро ХУДАШ намесозад: агар ин ҷо
// `crypto.randomUUID()` мебуд, ҳар RETRY калиди НАВ мегирифт ва маънои
// идемпотентӣ пурра гум мешуд — маҳз ҳамон ҳолате, ки ду tenant-и пурра
// месохт.
//
// Қоидаи даъваткунанда (`app/signup/page.tsx`): калид ба ПАЙКАРАИ бадан
// баста мешавад. Ҳамон маълумот -> ҳамон калид (такрор бехатар); маълумоти
// ислоҳшуда -> калиди НАВ, зеро `apps/common/idempotency.py._hash_request`
// баданро hash мекунад ва «ҳамон калид + бадани дигар» 409
// `idempotency_key_conflict` мегирад.

import type {
  ResendVerificationBody,
  SignupBody,
  SignupDetailResponse,
  SignupResponse,
  VerifyEmailBody,
} from "@buildhub/types";
import { IDEMPOTENCY_HEADER, SAAS_SIGNUP_ROOT, type SaasHttp } from "./http";

export function createSaasSignupApi(http: SaasHttp) {
  return {
    /**
     * `POST /api/v1/signup/` — аз меҳмон то ширкати кории тайёр (201).
     *
     * `idempotencyKey` аргументи ҲАТМИСТ (ва на ихтиёрӣ бо пешфарз): агар он
     * `?` мебуд, даъваткунандаи фаромӯшкор дархости бе сарлавҳа мефиристод ва
     * онро танҳо дар prod мефаҳмид. Ин ҷо TypeScript худи гейт аст.
     */
    signup: (body: SignupBody, idempotencyKey: string) =>
      http.postPublic<SignupResponse>(SAAS_SIGNUP_ROOT, body, {
        [IDEMPOTENCY_HEADER]: idempotencyKey,
      }),

    /**
     * `POST /api/v1/signup/verify-email/` — `{token}` ё `{code}`.
     *
     * Ҳарду ном ҳамон сирранд (як `code_hash` дар база): линки мактуб
     * `token`-ро мебарад, формаи дастӣ `code`-ро.
     */
    verifyEmail: (body: VerifyEmailBody) =>
      http.postPublic<SignupDetailResponse>(`${SAAS_SIGNUP_ROOT}verify-email/`, body),

    /**
     * `POST /api/v1/signup/resend-verification/` — рамзи нав.
     *
     * Ҷавоб барои ҳисоби НАБУДА ҳамон аст — вагарна ин endpoint ба
     * рӯйхатбарории email-ҳои сабтшуда табдил меёфт. UI низ набояд аз ҷавоб
     * мавҷудияти ҳисобро хулоса кунад.
     */
    resendVerification: (body: ResendVerificationBody = {}) =>
      http.postPublic<SignupDetailResponse>(`${SAAS_SIGNUP_ROOT}resend-verification/`, body),
  };
}

export type SaasSignupApi = ReturnType<typeof createSaasSignupApi>;
