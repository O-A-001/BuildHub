"use client";

// Амнияти ХУДИ ҲИСОБ (Phase 19) — `/security`.
//
// *** ЧАРО САҲИФА БЕРУН АЗ `(protected)` АСТ ***
// `app/(protected)/layout.tsx` ду шартро талаб мекунад: `me` ВА `companyId` —
// бе ширкат он ба `/select-company` мебарад. Маҳз ҳамин ҷо ҳалқаи P0-5 баста
// мешуд: админи НАВи платформа метавонад умуман ҳеҷ узвияти ширкат надошта
// бошад (`PlatformMembership` ҷадвали ҶУДОст), яъне ба `/settings/company/
// security` ҳеҷ гоҳ намерасид — дар ҳоле ки маҳз ба ӯ 2FA лозим аст.
//
// Аз ин рӯ гейти ин саҳифа ТАНҲО сессия аст: 2FA хосияти КОРБАР мебошад, на
// хосияти ширкат (`apps/authentication` онро дар сатҳи `accounts.User` идора
// мекунад ва ҳеҷ endpoint-и сатҳи ширкат надорад).
//
// Дар `page.tsx` танҳо `export default` иҷозат аст, бинобар ин компоненти
// дарунӣ содир НАМЕШАВАД.

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../locale";
import { AccountPasswordPanel } from "../features/saas/accountPassword";
import { TwoFactorPanel } from "../features/saas/twoFactor";
import { SaasPageHeader, useSaasSharedStyles } from "../features/saas/shared";

export default function AccountSecurityPage() {
  const { client, me, loading, logout } = useAuth();
  const { t } = useLocale();
  const router = useRouter();
  useSaasSharedStyles();

  useEffect(() => {
    if (loading) return;
    if (me === null) router.replace("/login");
  }, [loading, me, router]);

  if (loading || me === null) return <div className="center">{t("common.loading")}</div>;

  return (
    <div className="center" style={{ alignItems: "flex-start", paddingTop: 32 }}>
      <div className="stack" style={{ width: "min(640px, 100%)", gap: 16 }}>
        <SaasPageHeader
          title={t("saas.security.title")}
          subtitle={me.user.email}
        />

        {/* Иваз кардани парол ва бастани сессияҳо — ҳарду сарҳад аз Phase 1
            кор мекунанд ва то ин ҷо СИФР даъваткунанда доштанд. */}
        <AccountPasswordPanel
          api={client}
          // Ҳарду амал сессияи ҶОРИРО низ мекушанд (`services.change_password`,
          // `services.logout_all`). Бе ин ду сатр корбар дар саҳифаи «зинда»-и
          // бо токени мурда мемонд ва ҳар клики навбатӣ 401 мегирифт.
          onSessionsClosed={() => {
            void logout();
            router.replace("/login");
          }}
        />

        <TwoFactorPanel api={client} />

        <p className="muted" style={{ margin: 0 }}>
          <Link href="/dashboard">{t("nav.dashboard")}</Link>
        </p>
      </div>
    </div>
  );
}
