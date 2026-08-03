// Саҳифаи «Тамос» (Phase 4.13 — васеъкунии shell-и Phase 4.1).
//
// Мазмуни ВОҚЕӢ: каналҳои тамос аз bootstrap, офисҳои нашршуда аз
// `GET /api/public/v1/offices/` ва ФОРМАИ МУРОҶИАТ.
//
// Форма ба `POST /api/public/v1/inquiries/`-и Phase 4.9 меравад — роҳи дуюм
// сохта НАШУДААСТ (ниг. `app/features/contact/api.ts`). Форма ТАНҲО вақте
// нишон дода мешавад, ки `features.contact_form` фаъол бошад: вагарна ҳар
// фиристодан 404 мегирифт ва корбар сабабро намефаҳмид.
//
// SEO: route параметр надорад — саҳифа ҳамеша `index/follow` аст ва
// `canonical` ба худи ҳамин роҳ ишора мекунад.

import type { Metadata } from "next";
import React from "react";
import { DEFAULT_LOCALE, type Locale } from "@buildhub/i18n";

import { fetchBootstrap, publicRequestContext, resolutionHeaders } from "../../../lib/bootstrap";
import { socialLinks } from "../../../lib/navigation";
import { isPublicLocale } from "../../../lib/tenant";
import {
  CONTACT,
  ContactForm,
  OfficesView,
  fetchOffices,
  mailtoHref,
  resolveTranslate,
  telHref,
} from "../../features/contact";

import "../../features/map/map.css";
import "../../features/contact/contact.css";

interface PageProps {
  params: Promise<{ locale: string }>;
}

function pageLocale(raw: string): Locale {
  return isPublicLocale(raw) ? raw : DEFAULT_LOCALE;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const [{ locale: rawLocale }, bootstrap, context] = await Promise.all([
    params,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  const locale = pageLocale(rawLocale);
  const t = resolveTranslate(locale);
  const canonical = `${context.origin}${context.prefix}/${locale}/contact`;
  const title = `${t(CONTACT.pageTitle)}${bootstrap ? ` — ${bootstrap.site.name}` : ""}`;
  return {
    title,
    description: t(CONTACT.pageMetaDescription),
    alternates: { canonical },
  };
}

export default async function ContactPage({ params }: PageProps) {
  const [{ locale: rawLocale }, bootstrap, context] = await Promise.all([
    params,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;

  const locale = pageLocale(rawLocale);
  const t = resolveTranslate(locale);
  const officesResult = await fetchOffices(locale, { headers: resolutionHeaders(context) });
  const offices = officesResult.ok ? officesResult.data.results : [];

  const { company } = bootstrap;
  const contacts = company.contacts;
  const social = socialLinks(contacts);
  const hasChannels = Boolean(contacts.phone || contacts.email || company.address);
  // «Ҳеҷ чиз нашр нашудааст» маънои ҳақиқӣ дорад ТАНҲО вақте ки на канал, на
  // офис ва на форма вуҷуд надорад — вагарна саҳифа ба корбар дурӯғ мегуфт.
  const hasAnything = hasChannels || social.length > 0 || offices.length > 0;
  const formEnabled = bootstrap.features.contact_form === true;
  const sourcePage = `${context.prefix}/${locale}/contact`;

  return (
    <div className="pub-container pub-section">
      <header>
        <p className="landing-eyebrow">{company.name}</p>
        <h1>{t(CONTACT.pageTitle)}</h1>
        <p>{t(CONTACT.pageSubtitle)}</p>
      </header>

      {hasChannels ? (
        <section aria-labelledby="contact-channels">
          <h2 id="contact-channels">{t(CONTACT.channelsTitle)}</h2>
          <ul className="pub-contact-list">
            {contacts.phone ? (
              <li>
                <strong>{t(CONTACT.officePhones)}:</strong>{" "}
                <a href={telHref(contacts.phone)}>{contacts.phone}</a>
              </li>
            ) : null}
            {contacts.email ? (
              <li>
                <strong>{t(CONTACT.officeEmails)}:</strong>{" "}
                <a href={mailtoHref(contacts.email)}>{contacts.email}</a>
              </li>
            ) : null}
            {company.address ? (
              <li>
                <strong>{t(CONTACT.officeAddress)}:</strong> {company.address}
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}

      {social.length > 0 ? (
        <section aria-labelledby="contact-social">
          <h2 id="contact-social">{t(CONTACT.socialTitle)}</h2>
          <ul className="pub-contact-list">
            {social.map((item) => (
              <li key={item.key}>
                <a href={item.href} target="_blank" rel="noopener noreferrer">
                  {item.key}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {offices.length > 0 ? (
        <>
          <OfficesView
            offices={offices}
            t={t}
            locale={locale}
            heading={t(CONTACT.officesTitle)}
          />
          <p>
            {/* `routeHref` истифода намешавад: `offices` дар `PublicRoute`-и
                `lib/navigation.ts` нест ва он файл дар ин фаза даст расонида
                намешавад (илова кардани route дар `needs` дархост шудааст).
                Роҳ ҳамон сохти он аст: префикси tenant + локал + route. */}
            <a href={`${context.prefix}/${locale}/offices`}>{t(CONTACT.officesLink)}</a>
          </p>
        </>
      ) : null}

      {formEnabled ? (
        <section aria-labelledby="contact-form-title">
          <h2 id="contact-form-title">{t(CONTACT.formTitle)}</h2>
          <p>{t(CONTACT.formSubtitle)}</p>
          <ContactForm locale={locale} sourcePage={sourcePage} />
        </section>
      ) : null}

      {!hasAnything && !formEnabled ? <p>{t(CONTACT.pageEmpty)}</p> : null}
    </div>
  );
}
