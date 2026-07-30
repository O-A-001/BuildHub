"use client";

// Интихобкунандаи забон: танҳо забонҳои дастгиришавандаи tenant, истинод ба
// ҲАМОН саҳифа бо сегменти дигари locale. Ҳангоми клик cookie
// `bh.public.locale` навсозӣ мешавад, то redirect-и ояндаи middleware ҳамон
// забонро интихоб кунад.

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@buildhub/i18n";

import { PUBLIC_LOCALE_COOKIE, isPublicLocale, splitPathLocale } from "../../lib/tenant";
import { useTenant } from "./TenantProvider";

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/** Cookie-и забонро мегузорад (танҳо браузер). */
function rememberLocale(locale: Locale): void {
  if (typeof document === "undefined") return;
  document.cookie =
    `${PUBLIC_LOCALE_COOKIE}=${locale}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; samesite=lax`;
}

export function LanguageSwitcher(): React.ReactElement | null {
  const { bootstrap, locale, prefix, t } = useTenant();
  const pathname = usePathname();

  const supported = bootstrap.locales.supported.filter((candidate) => isPublicLocale(candidate));
  if (supported.length <= 1) return null;

  // Роҳи ҷорӣ бе префикс ва бе сегменти locale
  const withoutPrefix =
    prefix !== "" && pathname.startsWith(prefix) ? pathname.slice(prefix.length) || "/" : pathname;
  const { rest } = splitPathLocale(withoutPrefix);

  return (
    <nav className="pub-lang" aria-label={t("public.common.language")}>
      {supported.map((candidate) => {
        const href = `${prefix}/${candidate}${rest === "/" ? "" : rest}`;
        return (
          <Link
            key={candidate}
            href={href}
            aria-current={candidate === locale ? "true" : undefined}
            aria-label={t(`public.common.locale.${candidate}`)}
            onClick={() => rememberLocale(candidate)}
          >
            {candidate}
          </Link>
        );
      })}
    </nav>
  );
}
