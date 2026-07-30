import React from "react";
import { DEFAULT_LOCALE } from "@buildhub/i18n";

import { fetchBootstrap, publicRequestContext } from "../../lib/bootstrap";
import { fetchHomepage } from "../../lib/homepage";
import { isPublicLocale } from "../../lib/tenant";
import { LandingPageRenderer } from "../components/LandingPageRenderer";

interface PageParams {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ preview_token?: string | string[] }>;
}

export default async function HomePage({ params, searchParams }: PageParams) {
  const [{ locale: rawLocale }, query, context, bootstrap] = await Promise.all([
    params,
    searchParams,
    publicRequestContext(),
    fetchBootstrap(),
  ]);
  if (!bootstrap) return null;
  const locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const tokenValue = query.preview_token;
  const previewToken = typeof tokenValue === "string" ? tokenValue : null;
  const homepage = await fetchHomepage(locale, previewToken, context);
  const canonical = `${context.origin}${context.prefix}/${locale}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${canonical}#organization`,
        name: bootstrap.company.name,
        url: canonical,
        logo: bootstrap.branding.logo ?? undefined,
      },
      {
        "@type": "WebSite",
        "@id": `${canonical}#website`,
        name: bootstrap.site.name || bootstrap.company.name,
        url: canonical,
        inLanguage: locale,
        publisher: { "@id": `${canonical}#organization` },
      },
    ],
  };

  if (!homepage) {
    return (
      <section className="landing-section landing-empty">
        <div className="pub-container">
          <h1>{bootstrap.site.name || bootstrap.company.name}</h1>
          {bootstrap.site.tagline ? <p>{bootstrap.site.tagline}</p> : null}
          {bootstrap.company.description ? <p>{bootstrap.company.description}</p> : null}
        </div>
      </section>
    );
  }

  return (
    <>
      {!previewToken ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      ) : null}
      <LandingPageRenderer
        homepage={homepage}
        locale={locale}
        prefix={context.prefix}
        preview={Boolean(previewToken)}
        exitPreviewHref={`${context.prefix}/${locale}`}
      />
    </>
  );
}
