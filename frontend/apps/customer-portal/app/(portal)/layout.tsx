"use client";

// Қабати ҲИМОЯШУДАИ портал: ҳар чизе, ки дар `app/(portal)/…` меистад, танҳо
// баъди сессияи фаъол дида мешавад.
//
// *** ГЕЙТ ДАР ЯК ҶО ***
// Санҷиш ин ҷо (дар layout) аст, на дар ҳар саҳифа: саҳифаи нави домен, ки
// фаромӯш карда шавад, худ ба худ ҳимоя мегирад. `loading` ҳолати СЕЮМ аст —
// «ҳанӯз намедонем»: бе он portal ҳангоми ҳар навсозии саҳифа як лаҳза ба
// `/login` мепарид, зеро access-token танҳо дар хотира аст ва барқарорсозӣ
// (refresh -> me) вақт мегирад.

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LOCALES, type Locale } from "@buildhub/i18n";
import { useCustomerAuth } from "../auth";
import { setUnreadCount, useUnreadCount } from "../components/unreadNotifications";
import { useLocale } from "../locale";

/**
 * Бахшҳои портал бо тартиби меню (қарордоди Phase 9).
 *
 * Роҳҳо БЕ префикси `/customer` навишта мешаванд: `basePath`-и
 * `next.config.js` онро худаш илова мекунад. Ҳамин ҷо ягона рӯйхат аст —
 * навигатсия ва тести он аз ҳамин мехонанд.
 */
const NAV_ITEMS: readonly { href: string; labelKey: string }[] = [
  { href: "/dashboard", labelKey: "customerPortal.nav.dashboard" },
  // Роҳ `/properties` аст, вале матн «Квартираҳои ман» — истилоҳи backend
  // (`property`) ба экран намебарояд, ва баръакс, роҳ ба ном вобаста нест.
  { href: "/properties", labelKey: "customerPortal.nav.units" },
  { href: "/contracts", labelKey: "customerPortal.nav.contracts" },
  // Ҷадвали пардохт бахши ҶУДОГОНА аст, на зерсаҳифаи «Пардохтҳо»: харидор
  // «кай ва чанд бояд диҳам»-ро дар ҳамон ҷо мепурсад, ки таърихи пардохтро
  // намебинад — ва баръакс.
  { href: "/installments", labelKey: "customerPortal.nav.installments" },
  { href: "/payments", labelKey: "customerPortal.nav.payments" },
  { href: "/progress", labelKey: "customerPortal.nav.progress" },
  { href: "/documents", labelKey: "customerPortal.nav.documents" },
  { href: "/requests", labelKey: "customerPortal.nav.requests" },
  // Банди ягонаи «Қабул» дар мавҷи 9.8 ба ДУ банд тақсим шуд: раванди
  // супоридан як бор рух медиҳад ва тамом мешавад, кафолат бошад солҳо давом
  // мекунад. Дар як экран ҷамъ кардани онҳо саволи «кафолати ман кай тамом
  // мешавад»-ро зери рӯйхати нуқсҳо пинҳон мекард.
  { href: "/handover", labelKey: "customerPortal.nav.handover" },
  { href: "/warranty", labelKey: "customerPortal.nav.warranty" },
  { href: "/profile", labelKey: "customerPortal.nav.profile" },
];

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const { me, loading, logout, client } = useCustomerAuth();
  const { locale, setLocale, t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const unread = useUnreadCount();

  useEffect(() => {
    if (!loading && me === null) router.replace("/login");
  }, [loading, me, router]);

  // *** ШУМОРАИ ОГОҲИНОМА: ЯК БОР, БЕ POLLING ***
  // Кабинет аз телефон кушода мешавад ва пурсиши даврӣ трафику батареяро
  // бемаъно масраф мекунад. Рақам ин ҷо ЯК бор — пас аз барқарор шудани
  // сессия — гирифта мешавад; баъд аз амали худи корбар саҳифаи
  // `/notifications` онро мустақим нав мекунад (`setUnreadCount`).
  useEffect(() => {
    if (loading || me === null) return;
    let cancelled = false;
    const read = async (): Promise<void> => {
      try {
        const { count } = await client.customerPortal.notifications.unreadCount();
        if (!cancelled) setUnreadCount(count);
      } catch {
        // Нишон умуман пайдо намешавад — ин хатои НОФАЪОЛ аст ва кабинетро
        // намебандад.
        if (!cancelled) setUnreadCount(null);
      }
    };
    void read();
    return () => {
      cancelled = true;
    };
  }, [client, loading, me]);

  if (loading) {
    return (
      <div className="center">
        <p className="muted">{t("customerPortal.auth.session.restoring")}</p>
      </div>
    );
  }

  // Redirect дар `useEffect` рух медиҳад; то он вақт ҳеҷ маълумоти ҳимояшуда
  // намоён намешавад.
  if (me === null) {
    return (
      <div className="center">
        <p className="muted">{t("customerPortal.auth.session.expired")}</p>
      </div>
    );
  }

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">{t("customerPortal.common.appName")}</span>
        <div className="tools">
          {/*
            Нишони огоҳинома. Рақам ҳамеша бо МАТН ҳамроҳ меравад
            (`aria-label`), вагарна барои screen-reader он танҳо як адади
            бемаъно мебуд (§95).
          */}
          <Link
            className="bell"
            href="/notifications"
            aria-label={
              unread === null || unread === 0
                ? t("customerPortal.notifications.nav")
                : `${t("customerPortal.notifications.nav")}: ${t(
                    "customerPortal.notifications.unread"
                  )} ${unread}`
            }
          >
            {t("customerPortal.notifications.nav")}
            {unread !== null && unread > 0 ? <span className="pill">{unread}</span> : null}
          </Link>
          <label htmlFor="portal-locale" className="muted">
            {t("customerPortal.common.language.label")}
          </label>
          <select
            id="portal-locale"
            value={locale}
            onChange={(event) => setLocale(event.target.value as Locale)}
          >
            {LOCALES.map((code) => (
              <option key={code} value={code}>
                {t(`customerPortal.common.language.${code}`)}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => void logout()}>
            {t("customerPortal.auth.logout.action")}
          </button>
        </div>
      </header>

      <main className="content">{children}</main>

      <nav className="bottom-nav" aria-label={t("customerPortal.nav.label")}>
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={pathname === item.href ? "page" : undefined}
          >
            {t(item.labelKey)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
