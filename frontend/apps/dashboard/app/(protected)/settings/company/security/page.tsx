"use client";

// Амнияти ширкат (Phase 11) — 2FA ва сессияҳо.
//
// =============================================================================
// ЧАРО ИН САҲИФА АСОСАН ТАНҲОХОНИШ АСТ
// =============================================================================
//
// Ҳарду мавзӯъ дар backend endpoint-и СATҲИ ШИРКАТ надоранд:
//
//   * 2FA — `apps/authentication` онро дар сатҳи ХУДИ КОРБАР идора мекунад
//     (`totp_code`-и `LoginView`). Ягон роҳи «2FA-ро барои тамоми ширкат
//     ҳатмӣ кун» вуҷуд надорад ва ихтироъ кардани он маънои тугмаи ҳамеша
//     404 мебуд;
//   * сессияҳо — ягон `GET /auth/sessions/` нест. Токени refresh дар cookie-и
//     HttpOnly аст ва рӯйхати сессияҳо дар ягон сарҳад намебарояд.
//
// Аз ин рӯ саҳифа он чиро нишон медиҳад, ки ВОҚЕАН медонад (ҳолати тасдиқи
// email-и корбари ҷорӣ ва баромад аз ҳисоби ҷорӣ) ва боқиро ошкоро ҳамчун
// «маълумот» эълон мекунад. Тугмаи корнакарда аз матни ростгӯй бадтар аст.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { Button, IconForward, IconLogout, Panel, bhFont } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { saasNavTrail, type SaasNavTrailItem } from "../../../../features/saas/navigation";
import {
  SAAS_PERMISSIONS,
  SaasGuard,
  SaasPageHeader,
  SaasStatCard,
  useSaasSharedStyles,
} from "../../../../features/saas/shared";

export default function CompanySecurityPage() {
  return (
    <SaasGuard code={SAAS_PERMISSIONS.companyManage}>
      <CompanySecurityBody />
    </SaasGuard>
  );
}

function CompanySecurityBody() {
  const { me, logout } = useAuth();
  const { t } = useLocale();
  const router = useRouter();
  useSaasSharedStyles();

  return (
    <div className="stack" style={{ gap: 16 }}>
      <SaasPageHeader
        title={t("saas.security.title")}
        subtitle={t("saas.security.subtitle")}
        breadcrumbs={saasNavTrail("/settings/company/security").map((item: SaasNavTrailItem) => ({
          label: t(item.labelKey),
          href: item.href ?? undefined,
        }))}
      />

      <div className="bhsa-metrics">
        <SaasStatCard
          tone="neutral"
          label={t("saas.company.field.email")}
          value={me?.user.email ?? "—"}
          hint={t("saas.security.readOnly")}
        />
        <SaasStatCard
          tone="neutral"
          label={t("saas.security.twoFactor")}
          value={t("saas.security.readOnly")}
          hint={t("saas.security.twoFactorHint")}
        />
      </div>

      {/* *** ЧАРО ЛИНК, НА ХУДИ ПАНЕЛ (Phase 19) ***
          2FA хосияти КОРБАР аст, на хосияти ширкат — маҳз ҳамин чиз дар
          docstring-и боло ҳамчун сабаби «танҳохониш» навишта шудааст. Панели
          воқеӣ дар `/security` мезияд, зеро он гейти ШИРКАТ надорад: админи
          нави платформа метавонад умуман узвияти ширкат надошта бошад ва ба
          ин саҳифа ҳеҷ гоҳ намерасид. Ин ҷо танҳо роҳи расидан мемонад, то
          корманде, ки аз танзимоти ширкат оғоз кард, дар бунбаст намонад. */}
      <Panel as="section" style={{ display: "grid", gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: bhFont.size.cardTitle, fontWeight: 600 }}>
          {t("saas.security.twoFactor")}
        </h2>
        <p style={{ margin: 0 }}>
          <Link
            href="/security"
            data-testid="security-twofactor-link"
            style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 500 }}
          >
            {t("saas.security.twoFactorSetup")}
            <IconForward size={14} />
          </Link>
        </p>
      </Panel>

      <Panel as="section" style={{ display: "grid", gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: bhFont.size.cardTitle, fontWeight: 600 }}>
          {t("saas.security.sessions")}
        </h2>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("saas.security.sessionsHint")}
        </p>
        <div className="row">
          <Button
            variant="secondary"
            icon={<IconLogout size={16} />}
            data-testid="security-logout"
            onClick={() => {
              void logout();
              router.replace("/login");
            }}
          >
            {t("auth.logout")}
          </Button>
        </div>
      </Panel>
    </div>
  );
}
