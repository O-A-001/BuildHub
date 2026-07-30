// Саҳифаи асосӣ (home shell, қарордод §7.4): hero бо номи ширкат, tagline ва
// CTA-и тамос; агар омори воқеӣ бошад — блоки рақамҳо. Ҳамааш аз bootstrap.

import React from "react";
import { DEFAULT_LOCALE, translate } from "@buildhub/i18n";

import { fetchBootstrap, publicRequestContext } from "../../lib/bootstrap";
import { routeHref } from "../../lib/navigation";
import { isPublicLocale } from "../../lib/tenant";

interface PageParams {
  params: Promise<{ locale: string }>;
}

export default async function HomePage({ params }: PageParams) {
  const { locale: rawLocale } = await params;
  const [bootstrap, context] = await Promise.all([fetchBootstrap(), publicRequestContext()]);
  // Сайт дастнорас — layout экрани системавиро нишон медиҳад
  if (!bootstrap) return null;
  const locale = isPublicLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;

  const { site, company } = bootstrap;
  const stats = company.stats;
  const statItems = [
    { key: "completedProjects", value: stats?.completed_projects ?? 0 },
    { key: "activeProjects", value: stats?.active_projects ?? 0 },
    { key: "deliveredUnits", value: stats?.delivered_units ?? 0 },
  ].filter((item) => item.value > 0);

  return (
    <>
      <section className="pub-hero">
        <div className="pub-container">
          <h1>{site.name || company.name}</h1>
          {site.tagline ? <p>{site.tagline}</p> : null}
          <a className="pub-cta" href={routeHref(context.prefix, locale, "contact")}>
            {translate(locale, "public.common.contactCta")}
          </a>
        </div>
      </section>

      {statItems.length > 0 ? (
        <section className="pub-section">
          <div className="pub-container">
            <h2 style={{ textAlign: "center" }}>
              {translate(locale, "public.pages.home.statsTitle")}
            </h2>
            <div className="pub-stats">
              {statItems.map((item) => (
                <div className="pub-stat" key={item.key}>
                  <div className="v">{item.value}</div>
                  <div className="k">{translate(locale, `public.common.stats.${item.key}`)}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {company.description ? (
        <section className="pub-section">
          <div className="pub-container">
            <p>{company.description}</p>
          </div>
        </section>
      ) : null}
    </>
  );
}
