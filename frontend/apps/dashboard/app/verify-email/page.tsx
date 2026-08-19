"use client";

// Саҳифаи ОММАВИИ тасдиқи почта (Phase 19) — `/verify-email`.
//
// *** ЧАРО ИН САҲИФА ЛОЗИМ ШУД ***
// `apps/companies/urls_signup.py` ду сарҳади тасдиқ дорад ва
// `packages/api-client/src/saas/signup.ts` ду методи тайёр — вале дар тамоми
// frontend СИФР даъваткунанда буд ва роҳи `/verify-email` умуман вуҷуд
// надошт (404). Дар натиҷа ҳар ширкати аз signup омада `require_verified_email`
// -ро ҳеҷ гоҳ гузашта наметавонист, яъне ҳеҷ гоҳ корманд илова карда
// наметавонист.
//
// *** ЧАРО САҲИФА ПОЧТАРО МЕПУРСАД ***
// `_EmailBoundView.resolve_email` почтаро аз БАДАН ё аз корбари ВОРИДШУДА
// мегирад, вале мизоҷ ин ҷо `postPublic`-ро истифода мебарад ва сарлавҳаи
// `Authorization` умуман намефиристад (қасдан — ниг. `rawPublic`). Барои
// меҳмон почта ҳатмист. Аз ин рӯ:
//
//   * агар корбар воридшуда бошад — почта аз `me` пеш пур мешавад;
//   * агар истинод `?email=`-ро дошта бошад — аз он;
//   * вагарна майдони таҳриршаванда.
//
// *** ЧАРО `<Suspense>` ДАР ҲАМИН ФАЙЛ ***
// `useSearchParams()` дар саҳифаи пешрендершаванда бояд дар дохили Suspense
// бошад — вагарна `next build` бо `missing-suspense-with-csr-bailout` меафтад
// (`tsc` инро НАМЕБИНАД). Ҳамон дарси `app/signup/page.tsx`.
//
// Дар `page.tsx` танҳо `export default` иҷозат аст (қоидаи лоиҳа), бинобар ин
// компоненти дарунӣ содир НАМЕШАВАД.

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../locale";
import { EmailVerificationPanel } from "../features/saas/emailVerification";
import { SaasPageHeader, useSaasSharedStyles } from "../features/saas/shared";

function VerifyEmailScreen() {
  const { client, me } = useAuth();
  const { t } = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  useSaasSharedStyles();

  // `token` ва `code` ҳарду ҳамон сирранд (як `code_hash` дар база) — линки
  // мактуб якумро мебарад, нусхабардории дастӣ дуюмро.
  const secret = params.get("token") ?? params.get("code") ?? "";
  const fromLink = params.get("email") ?? "";

  const [email, setEmail] = useState(fromLink);

  // Почтаи сессия БАЪДИ hydration меояд (`me` дар оғоз `null` аст) ва танҳо он
  // вақт гузошта мешавад, ки истинод почтаи ХУДРО надошта бошад: параметри
  // ошкори корбар ҳамеша болотар аст.
  useEffect(() => {
    if (fromLink !== "") return;
    const sessionEmail = me?.user.email ?? "";
    if (sessionEmail === "") return;
    setEmail((previous) => (previous === "" ? sessionEmail : previous));
  }, [fromLink, me]);

  return (
    <div className="center" style={{ alignItems: "flex-start", paddingTop: 32 }}>
      <div className="stack" style={{ width: "min(560px, 100%)", gap: 16 }}>
        <SaasPageHeader
          title={t("saas.signup.verify.title")}
          subtitle={t("saas.signup.verify.subtitle")}
        />

        <EmailVerificationPanel
          api={client.saas.signup}
          email={email}
          onEmailChange={setEmail}
          initialCode={secret}
          laterLabel={t("saas.signup.verify.toDashboard")}
          onLater={() => router.replace("/login")}
        />

        <p className="muted" style={{ margin: 0 }}>
          <Link href="/login">{t("auth.reset.backToLogin")}</Link>
        </p>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailScreen />
    </Suspense>
  );
}
