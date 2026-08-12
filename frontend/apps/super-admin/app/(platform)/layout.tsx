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
import { LOCALES, platformRoleLabel, type Locale } from "@buildhub/i18n";
import type { PlatformPermissionCode } from "@buildhub/types";
import { usePlatformAuth } from "../auth";
import { useLocale } from "../locale";

/**
 * Бахшҳои консол бо тартиби меню.
 *
 * Роҳҳо БЕ префикси `/platform` навишта мешаванд: `basePath`-и
 * `next.config.js` онро худаш илова мекунад.
 *
 * *** ЧАРО «ПЛАНҲО», «ОБУНАҲО», «ҲИСОБНОМАҲО», «ПАРДОХТҲО» ВА «ИСТИФОДА»
 * ДАР ИН РӮЙХАТ НЕСТАНД ***
 * `apps/platform_admin/urls.py` барои онҳо ҳеҷ endpoint надорад — ҳашт роҳи
 * мавҷуда танҳо dashboard, ширкатҳо, узвият, аудит ва сессияҳои дастгириро
 * мепӯшонанд. Банди менюе, ки ҳатман ба саҳифаи холӣ мебарад, аз набудани
 * банд бадтар аст: он ба оператор ваъдаи дурӯғ медиҳад. Онҳо дар ҳисобот
 * ҳамчун қарзи ошкор сабт шудаанд (мавҷи оянда).
 *
 * `permission` иҷозати ЗАРУРӢ аст. Он танҳо менюро тоза мекунад — дарвозаи
 * ҳақиқӣ ҳамеша дар сервер аст.
 */
const NAV_ITEMS: readonly {
  href: string;
  labelKey: string;
  permission: PlatformPermissionCode;
}[] = [
  { href: "/dashboard", labelKey: "platform.nav.dashboard", permission: "platform.access" },
  {
    href: "/companies",
    labelKey: "platform.nav.companies",
    permission: "platform.company_view",
  },
  {
    href: "/support-sessions",
    labelKey: "platform.nav.supportSessions",
    permission: "platform.impersonate",
  },
  { href: "/audit", labelKey: "platform.nav.audit", permission: "platform.audit_view" },
  {
    href: "/members",
    labelKey: "platform.nav.members",
    permission: "platform.company_manage",
  },
];

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  const { me, loading, logout, hasPlatformPermission } = usePlatformAuth();
  const { locale, setLocale, t } = useLocale();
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
        <strong>{t("platform.common.modeBanner")}</strong>
        <span>{t("platform.common.modeBannerHint")}</span>
      </div>

      <header className="topbar">
        <span className="brand">{t("platform.common.appName")}</span>
        <div className="tools">
          <span className="muted">
            {t("platform.auth.role.label")}:{" "}
            {me.role === null
              ? t("platform.auth.role.unknown")
              : platformRoleLabel(locale, me.role)}
          </span>
          <label htmlFor="platform-locale">{t("platform.common.language.label")}</label>
          <select
            id="platform-locale"
            value={locale}
            onChange={(event) => setLocale(event.target.value as Locale)}
          >
            {LOCALES.map((code) => (
              <option key={code} value={code}>
                {t(`platform.common.language.${code}`)}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => void logout()}>
            {t("platform.auth.logout.action")}
          </button>
        </div>
      </header>

      <nav className="side-nav" aria-label={t("platform.nav.label")}>
        {NAV_ITEMS.filter((item) => hasPlatformPermission(item.permission)).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={pathname === item.href ? "page" : undefined}
          >
            {t(item.labelKey)}
          </Link>
        ))}
      </nav>

      <main className="content">{children}</main>
    </div>
  );
}
