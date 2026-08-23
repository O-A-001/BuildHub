"use client";

// Қабати ҲИМОЯШУДАИ консол: ҳар чизе, ки дар `app/(platform)/…` меистад,
// танҳо баъди сессияи фаъол ва дарвозаи `platform.access` дида мешавад.
//
// *** ГЕЙТ ДАР ЯК ҶО ***
// Санҷиш ин ҷо (дар layout) аст, на дар ҳар саҳифа: саҳифаи нави домен, ки
// фаромӯш карда шавад, худ ба худ ҳимоя мегирад. `loading` ҳолати СЕЮМ аст —
// «ҳанӯз намедонем»: бе он консол ҳангоми ҳар навсозии саҳифа як лаҳза ба
// `/login` мепарид, зеро access-token танҳо дар хотира аст ва барқарорсозӣ
// (`platform/auth/refresh/` -> `platform/me/` + `platform/dashboard/`) вақт
// мегирад.
//
// *** BANNER-И «РЕҶАИ ПЛАТФОРМА» ШАРТӢ НЕСТ ***
// Он ҳамеша дар DOM меистад ва ҳеҷ гоҳ пӯшида намешавад. Сабаб на ороиш аст:
// консол ҳамон origin-и мизи кориро истифода мебарад ва ҳар маълумоти ин ҷо
// cross-tenant мебошад. Аз 11.W4-A сессияҳо ҶУДОанд (`bh_platform_refresh`
// дар баробари `bh_refresh`), вале маҳз ҳамин ҷудоӣ хатари ОМЕХТАИ визуалиро
// зиёдтар мекунад: ҳоло оператор метавонад дар як браузер ҳамзамон дар ҳарду
// нишинад. Ягона чизе, ки ӯро аз хондани маълумоти cross-tenant ҳамчун
// маълумоти як ширкат нигоҳ медорад, ҳамин навор аст.
// `app/components/__tests__/platformLayout.test.tsx` мавҷудияти онро талаб
// мекунад.

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { platformRoleLabel } from "@buildhub/i18n";
import {
  IconActivity,
  IconAudit,
  IconDashboard,
  IconExecutive,
  IconInventory,
  IconInvoice,
  IconLayers,
  IconLogout,
  IconMembers,
  IconPayment,
  IconSettings,
  IconSupport,
  IconWallet,
  IconWarning,
  type BhIconProps,
} from "@buildhub/ui";
import { usePlatformAuth } from "../auth";
import { LocaleSwitcher } from "../LocaleSwitcher";
import { useLocale } from "../locale";
import { visiblePlatformNavItems } from "./navigation";

// *** ЧАРО РӮЙХАТИ БАНДҲО ДИГАР ДАР ҲАМИН ФАЙЛ НЕСТ ***
// То мавҷи биллинги платформа меню панҷ банд дошт ва массив рост дар ин ҷо
// мезист. Ҳоло он даҳ банд дорад ва як банд («Планҳо») ДУ коди иҷозати
// эҳтимолиро мепазирад — ҳамон мантиқи `_PlanBaseView.READ_CODES`. Чунин
// қоида дар байни JSX пинҳон намемонад: он ба `./navigation.ts` кӯчид ва
// тест онро ҳамчун МАЪЛУМОТ месанҷад.

/**
 * Икони ҳар банд — ТАНҲО намоиш, аз ин рӯ ин ҷо, на дар `navigation.ts`:
 * реестр маълумоти холис мемонад ва тест онро бе React мехонад. Банди бе
 * икон (роҳи нав) бе икон render мешавад — ҳеҷ чиз намешиканад.
 */
const NAV_ICONS: Readonly<Record<string, (props: BhIconProps) => JSX.Element>> = {
  "/dashboard": IconDashboard,
  "/companies": IconInventory,
  "/plans": IconLayers,
  "/subscriptions": IconPayment,
  "/invoices": IconInvoice,
  "/payments": IconWallet,
  "/usage": IconActivity,
  "/analytics": IconExecutive,
  "/operations": IconSettings,
  "/support-sessions": IconSupport,
  "/members": IconMembers,
  "/audit": IconAudit,
};

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  const { me, loading, logout, hasPlatformPermission } = usePlatformAuth();
  const { locale, t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && me === null) router.replace("/login");
  }, [loading, me, router]);

  if (loading) {
    return (
      <div className="center">
        <p className="muted">{t("platform.auth.session.restoring")}</p>
      </div>
    );
  }

  // Redirect дар `useEffect` рух медиҳад; то он вақт ҳеҷ маълумоти
  // ҳимояшуда намоён намешавад.
  if (me === null) {
    return (
      <div className="center">
        <p className="muted">{t("platform.auth.session.expired")}</p>
      </div>
    );
  }

  return (
    <div className="shell">
      <div className="mode-banner" role="note">
        <IconWarning size={18} strokeWidth={2} />
        <strong>{t("platform.common.modeBanner")}</strong>
        <span>{t("platform.common.modeBannerHint")}</span>
      </div>

      <header className="topbar">
        <span className="brand">{t("platform.common.appName")}</span>
        <div className="tools">
          <span className="muted role-tag">
            {t("platform.auth.role.label")}:{" "}
            {me.role === null
              ? t("platform.auth.role.unknown")
              : platformRoleLabel(locale, me.role)}
          </span>
          {/* Ҳамон интихобкунанда, ки акнун дар `/login` низ меистад
              (`app/LocaleSwitcher.tsx`) — як разметка, ду экран. */}
          <LocaleSwitcher />
          <button type="button" className="ghost" onClick={() => void logout()}>
            <IconLogout size={16} />
            {t("platform.auth.logout.action")}
          </button>
        </div>
      </header>

      <nav className="side-nav" aria-label={t("platform.nav.label")}>
        {visiblePlatformNavItems(hasPlatformPermission).map((item) => {
          const Icon = NAV_ICONS[item.href];
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname === item.href ? "page" : undefined}
            >
              {Icon !== undefined ? <Icon size={18} /> : null}
              <span>{t(item.labelKey)}</span>
            </Link>
          );
        })}
      </nav>

      <main className="content">{children}</main>
    </div>
  );
}
