// Саҳифаи «Дар бораи мо» (қарордод §7.4): маълумоти ВОҚЕӢ аз bootstrap —
// тавсиф, суроға, контактҳо, координатҳои харита ҳамчун матн (харитаи воқеӣ
// дар 4.x меояд). Ҳеҷ placeholder-и бемаънӣ.

import type { Metadata } from "next";
import React from "react";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import { fetchBootstrap, publicRequestContext } from "../../../lib/bootstrap";
import { routeHref } from "../../../lib/navigation";
import { isPublicLocale } from "../../../lib/tenant";

interface PageParams {
  params: Promise<{ locale: string }>;
}

function pageLocale(raw: string): Locale {
  return isPublicLocale(raw) ? raw : DEFAULT_LOCALE;
}

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const bootstrap = await fetchBootstrap();
  const locale = pageLocale(rawLocale);
  const title = translate(locale, "public.pages.about.title");
  return { title: bootstrap ? `${title} — ${bootstrap.site.name}` : title };
}

export default async function AboutPage({ params }: PageParams) {
  const { locale: rawLocale } = await params;
  const [bootstrap, context] = await Promise.all([fetchBootstrap(), publicRequestContext()]);
  if (!bootstrap) return null;
  const locale = pageLocale(rawLocale);

  const { company } = bootstrap;
  const stats = company.stats;
  const statItems = [
    { key: "completedProjects", value: stats?.completed_projects ?? 0 },
    { key: "activeProjects", value: stats?.active_projects ?? 0 },
    { key: "deliveredUnits", value: stats?.delivered_units ?? 0 },
  ].filter((item) => item.value > 0);
  const hasCoordinates = company.map?.lat !== null && company.map?.lng !== null;

  return (
    <div className="pub-container pub-section">
      <h1>{translate(locale, "public.pages.about.title")}</h1>

      {company.description ? <p>{company.description}</p> : null}

      {statItems.length > 0 ? (
        <div className="pub-stats" style={{ justifyContent: "flex-start" }}>
          {statItems.map((item) => (
            <div className="pub-stat" key={item.key}>
              <div className="v">{item.value}</div>
              <div className="k">{translate(locale, `public.common.stats.${item.key}`)}</div>
            </div>
          ))}
        </div>
      ) : null}

      {company.address ? (
        <p>
          <strong>{translate(locale, "public.common.address")}:</strong> {company.address}
        </p>
      ) : null}

      {hasCoordinates ? (
        <p>
          <strong>{translate(locale, "public.common.coordinates")}:</strong> {company.map.lat},{" "}
          {company.map.lng}
        </p>
      ) : null}

      <p>
        <a className="pub-cta" href={routeHref(context.prefix, locale, "contact")}>
          {translate(locale, "public.pages.about.contactsTitle")}
        </a>
      </p>
    </div>
  );
}
