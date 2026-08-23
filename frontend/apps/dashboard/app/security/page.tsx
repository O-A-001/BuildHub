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
import { IconBack, Panel } from "@buildhub/ui";
import { AuthFrame } from "../components/AuthFrame";
import { useLocale } from "../locale";
import { AccountPasswordPanel } from "../features/saas/accountPassword";
import { TwoFactorPanel } from "../features/saas/twoFactor";

export default function AccountSecurityPage() {
  const { client, me, loading, logout } = useAuth();
  const { t } = useLocale();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (me === null) router.replace("/login");
  }, [loading, me, router]);

  if (loading || me === null) {
    return (
      <AuthFrame title={t("saas.security.title")} maxWidth={640} align="start">
        <p role="status" className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("common.loading")}
        </p>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title={t("saas.security.title")}
      subtitle={me.user.email}
      maxWidth={640}
      align="start"
      footer={
        <Link href="/dashboard">
          <IconBack size={14} />
          {t("nav.dashboard")}
        </Link>
      }
    >
      {/* Иваз кардани парол ва бастани сессияҳо — ҳарду сарҳад аз Phase 1
          кор мекунанд ва то ин ҷо СИФР даъваткунанда доштанд. */}
      <Panel>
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
      </Panel>

      <Panel>
        <TwoFactorPanel api={client} />
      </Panel>
    </AuthFrame>
  );
}
