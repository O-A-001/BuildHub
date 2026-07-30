// Layout-и решагии сайти оммавӣ (қарордод §7): html lang аз сегменти locale,
// CSS variables-и theme дар <html style> (SSR — бе flash), SEO аз bootstrap.
//
// ЧАРО layout-и решагӣ дар дохили [locale] аст: ҲАМАИ саҳифаҳо сегменти
// locale доранд (middleware роҳи бе locale-ро redirect мекунад), пас html
// метавонад lang-и дурустро аз аввал дошта бошад. `app/layout.tsx`-и болоӣ
// вуҷуд надорад — ин намунаи маъмулии Next барои сайтҳои бисёрзабона аст.

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import React from "react";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import "../public.css";

import { fetchBootstrap, publicRequestContext } from "../../lib/bootstrap";
import { isPublicLocale } from "../../lib/tenant";
import { buildThemeStyle } from "../../lib/theme";
import { fetchHomepage } from "../../lib/homepage";
import type { SiteBootstrap } from "../../lib/types";
import { PublicShell } from "../components/PublicShell";
import { SiteUnavailable } from "../components/SiteUnavailable";

interface LayoutParams {
  params: Promise<{ locale: string }>;
}

/** Locale-и эътимоднок аз сегменти URL (қимати вайрон -> пешфарз). */
function resolveLocale(raw: string, bootstrap: SiteBootstrap | null): Locale {
  if (!isPublicLocale(raw)) return bootstrap?.locales.default ?? DEFAULT_LOCALE;
  return raw;
}

export async function generateMetadata({ params }: LayoutParams): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const [bootstrap, context] = await Promise.all([fetchBootstrap(), publicRequestContext()]);
  const locale = resolveLocale(rawLocale, bootstrap);

  if (!bootstrap) {
    return {
      title: translate(locale, "public.errors.unavailable.title"),
      robots: { index: false, follow: false },
    };
  }

  const homepage = await fetchHomepage(locale, null, context);
  const { seo, site, branding, locales } = bootstrap;
  const title = homepage?.page.seo_title || homepage?.page.title || seo.title || site.name;
  const description = homepage?.page.seo_description || seo.description || site.tagline;
  const canonicalPath = `${context.prefix}/${locale}`;
  const languages: Record<string, string> = {};
  for (const supported of locales.supported) {
    if (isPublicLocale(supported)) {
      languages[supported] = `${context.origin}${context.prefix}/${supported}`;
    }
  }

  // unpublished ё муҳити ғайриистеҳсолӣ -> noindex (қарордод §7.3)
  const indexable =
    seo.robots_index && site.status === "published" && process.env.NODE_ENV === "production";

  return {
    title,
    description,
    keywords: seo.keywords || undefined,
    alternates: {
      canonical: `${context.origin}${canonicalPath}`,
      languages,
    },
    openGraph: {
      title,
      description,
      siteName: site.name,
      url: `${context.origin}${canonicalPath}`,
      images: homepage?.page.og_image
        ? [{ url: homepage.page.og_image }]
        : branding.og_image
          ? [{ url: branding.og_image }]
          : undefined,
    },
    icons: { icon: `${context.prefix}/favicon.ico` },
    robots: { index: indexable, follow: indexable && seo.robots_follow },
  };
}

export default async function RootLayout({
  children,
  params,
}: LayoutParams & { children: React.ReactNode }) {
  const { locale: rawLocale } = await params;
  const [bootstrap, context] = await Promise.all([fetchBootstrap(), publicRequestContext()]);
  const locale = resolveLocale(rawLocale, bootstrap);
  const themeStyle = buildThemeStyle(bootstrap?.theme ?? null) as React.CSSProperties;

  // Сайт дастнорас: tenant ёфт нашуд / нашр нашудааст / хомӯш аст.
  // Мазмуни tenant-ро render намекунем — танҳо экрани системавӣ.
  if (!bootstrap) {
    return (
      <html lang={locale} style={themeStyle}>
        <body>
          <SiteUnavailable locale={locale} />
        </body>
      </html>
    );
  }

  // Забони дархостшуда аз ҷониби ин tenant дастгирӣ намешавад -> ба забони
  // пешфарзи tenant redirect мешавад (масалан /en вақте танҳо tg/ru фаъол аст).
  if (!bootstrap.locales.supported.includes(locale)) {
    const fallback = isPublicLocale(bootstrap.locales.default)
      ? bootstrap.locales.default
      : DEFAULT_LOCALE;
    redirect(`${context.prefix}/${fallback}`);
  }

  return (
    <html lang={locale} style={themeStyle}>
      <body>
        <PublicShell bootstrap={bootstrap} locale={locale} prefix={context.prefix}>
          {children}
        </PublicShell>
      </body>
    </html>
  );
}
