// Саҳифаи «Тамос» (қарордод §7.4): контактҳои воқеӣ аз bootstrap — телефон,
// почта, шабакаҳои иҷтимоӣ, суроға ва координатҳо ҳамчун матн. Агар tenant
// ҳанӯз ҳеҷ контакте нашр накарда бошад, матни возеҳи системавӣ меояд.

import type { Metadata } from "next";
import React from "react";
import { DEFAULT_LOCALE, translate, type Locale } from "@buildhub/i18n";

import { fetchBootstrap } from "../../../lib/bootstrap";
import { socialLinks } from "../../../lib/navigation";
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
  const title = translate(locale, "public.pages.contact.title");
  return { title: bootstrap ? `${title} — ${bootstrap.site.name}` : title };
}

export default async function ContactPage({ params }: PageParams) {
  const { locale: rawLocale } = await params;
  const bootstrap = await fetchBootstrap();
  if (!bootstrap) return null;
  const locale = pageLocale(rawLocale);

  const { company } = bootstrap;
  const contacts = company.contacts;
  const social = socialLinks(contacts);
  const hasCoordinates = company.map?.lat !== null && company.map?.lng !== null;
  const hasAnything = Boolean(
    contacts.phone || contacts.email || company.address || social.length > 0
  );

  return (
    <div className="pub-container pub-section">
      <h1>{translate(locale, "public.pages.contact.title")}</h1>

      {hasAnything ? (
        <>
          <p>{translate(locale, "public.pages.contact.intro")}</p>
          <ul className="pub-contact-list">
            {contacts.phone ? (
              <li>
                <strong>{translate(locale, "public.common.phone")}:</strong>{" "}
                <a href={`tel:${contacts.phone.replace(/[^\d+]/g, "")}`}>{contacts.phone}</a>
              </li>
            ) : null}
            {contacts.email ? (
              <li>
                <strong>{translate(locale, "public.common.email")}:</strong>{" "}
                <a href={`mailto:${contacts.email}`}>{contacts.email}</a>
              </li>
            ) : null}
            {company.address ? (
              <li>
                <strong>{translate(locale, "public.common.address")}:</strong> {company.address}
              </li>
            ) : null}
            {hasCoordinates ? (
              <li>
                <strong>{translate(locale, "public.common.coordinates")}:</strong>{" "}
                {company.map.lat}, {company.map.lng}
              </li>
            ) : null}
          </ul>

          {social.length > 0 ? (
            <>
              <h2>{translate(locale, "public.common.social")}</h2>
              <ul className="pub-contact-list">
                {social.map((item) => (
                  <li key={item.key}>
                    <a href={item.href} target="_blank" rel="noopener noreferrer">
                      {item.key}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : (
        <p>{translate(locale, "public.pages.contact.empty")}</p>
      )}
    </div>
  );
}
