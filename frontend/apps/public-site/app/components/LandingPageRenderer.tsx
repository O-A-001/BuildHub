import React from "react";
import { translate, type Locale } from "@buildhub/i18n";

import { routeHref } from "../../lib/navigation";
import { IconArrowRight } from "./icons";
import type {
  PublicHomepage,
  PublicLandingAction,
  PublicLandingSection,
  PublicRoute,
} from "../../lib/types";

interface RendererProps {
  homepage: PublicHomepage;
  locale: Locale;
  prefix: string;
  preview: boolean;
  exitPreviewHref: string;
}

function actionHref(
  action: PublicLandingAction | null | undefined,
  prefix: string,
  locale: Locale,
): string | null {
  if (!action) return null;
  if (action.type === "route") {
    return routeHref(prefix, locale, action.value as PublicRoute);
  }
  return action.value;
}

function Actions({
  section,
  prefix,
  locale,
  eventPrefix,
}: {
  section: PublicLandingSection;
  prefix: string;
  locale: Locale;
  eventPrefix: string;
}) {
  const primary = section.settings.primary_action;
  const secondary = section.settings.secondary_action;
  const primaryHref = actionHref(primary, prefix, locale);
  const secondaryHref = actionHref(secondary, prefix, locale);
  if (!primaryHref && !secondaryHref) return null;
  return (
    <div className="landing-actions">
      {primaryHref && section.content.primary_cta_label ? (
        <a
          className="landing-button landing-button-primary"
          href={primaryHref}
          target={primary?.new_tab ? "_blank" : undefined}
          rel={primary?.new_tab ? "noopener noreferrer" : undefined}
          data-analytics-event={`${eventPrefix}_primary_cta_click`}
          data-section-key={section.key}
        >
          {section.content.primary_cta_label}
        </a>
      ) : null}
      {secondaryHref && section.content.secondary_cta_label ? (
        <a
          className="landing-button landing-button-secondary"
          href={secondaryHref}
          target={secondary?.new_tab ? "_blank" : undefined}
          rel={secondary?.new_tab ? "noopener noreferrer" : undefined}
          data-analytics-event={`${eventPrefix}_secondary_cta_click`}
          data-section-key={section.key}
        >
          {section.content.secondary_cta_label}
        </a>
      ) : null}
    </div>
  );
}

function SectionHeading({ section }: { section: PublicLandingSection }) {
  const headingId = `${section.key}-title`;
  return (
    <div className="landing-heading">
      {section.content.eyebrow ? (
        <p className="landing-eyebrow">{section.content.eyebrow}</p>
      ) : null}
      {section.content.title ? (
        <h2 id={headingId}>{section.content.title}</h2>
      ) : null}
      {section.content.subtitle ? (
        <p className="landing-subtitle">{section.content.subtitle}</p>
      ) : null}
    </div>
  );
}

function sectionLabel(section: PublicLandingSection): string {
  return (
    section.content.eyebrow ||
    section.content.subtitle ||
    section.type.replaceAll("_", " ")
  );
}

export function HeroSection({
  section,
  locale,
  prefix,
}: {
  section: PublicLandingSection;
  locale: Locale;
  prefix: string;
}) {
  const style =
    section.layout === "full-background" && section.image
      ? {
          backgroundImage: `linear-gradient(180deg, rgba(5, 12, 28, 0.35) 0%, rgba(5, 12, 28, 0.82) 100%), url("${section.image}")`,
        }
      : undefined;
  return (
    <section
      id={section.anchor ?? undefined}
      className={`landing-section landing-hero landing-layout-${section.layout || "centered"} landing-bg-${section.background}`}
      aria-labelledby={
        section.content.title ? `${section.key}-title` : undefined
      }
      aria-label={!section.content.title ? sectionLabel(section) : undefined}
      style={style}
    >
      <div className="pub-container landing-hero-grid">
        <div className="landing-hero-copy">
          {section.content.eyebrow ? (
            <p className="landing-eyebrow">{section.content.eyebrow}</p>
          ) : null}
          <h1 id={`${section.key}-title`}>{section.content.title}</h1>
          {section.content.subtitle ? (
            <p className="landing-subtitle">{section.content.subtitle}</p>
          ) : null}
          {section.content.body ? <p>{section.content.body}</p> : null}
          <Actions
            section={section}
            prefix={prefix}
            locale={locale}
            eventPrefix="hero"
          />
        </div>
        {section.image && section.layout !== "full-background" ? (
          <div className="landing-media">
            <img
              src={section.image}
              alt={section.content.image_alt}
              width={720}
              height={540}
              loading="eager"
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function CompanyIntroSection({
  section,
  locale,
  prefix,
}: {
  section: PublicLandingSection;
  locale: Locale;
  prefix: string;
}) {
  return (
    <section
      id={section.anchor ?? undefined}
      className={`landing-section landing-bg-${section.background}`}
      aria-labelledby={
        section.content.title ? `${section.key}-title` : undefined
      }
      aria-label={!section.content.title ? sectionLabel(section) : undefined}
    >
      <div className="pub-container landing-split">
        {section.image && section.layout === "image-left" ? (
          <div className="landing-media">
            <img
              src={section.image}
              alt={section.content.image_alt}
              width={640}
              height={480}
              loading="lazy"
            />
          </div>
        ) : null}
        <div>
          <SectionHeading section={section} />
          {section.content.body ? (
            <p className="landing-body">{section.content.body}</p>
          ) : null}
          <Actions
            section={section}
            prefix={prefix}
            locale={locale}
            eventPrefix="company_intro"
          />
        </div>
        {section.image && section.layout !== "image-left" ? (
          <div className="landing-media">
            <img
              src={section.image}
              alt={section.content.image_alt}
              width={640}
              height={480}
              loading="lazy"
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function FeaturedProjectsSection({
  section,
  locale,
  prefix = "",
}: {
  section: PublicLandingSection;
  locale: Locale;
  prefix?: string;
}) {
  if (!section.projects?.length) return null;
  const number = new Intl.NumberFormat(locale);
  return (
    <section
      className={`landing-section landing-bg-${section.background}`}
      aria-labelledby={
        section.content.title ? `${section.key}-title` : undefined
      }
      aria-label={!section.content.title ? sectionLabel(section) : undefined}
    >
      <div className="pub-container">
        <SectionHeading section={section} />
        <div className="landing-card-grid">
          {section.projects.map((project) => (
            <article
              className="landing-card"
              key={project.slug ?? project.title}
            >
              {project.image ? (
                <img
                  src={project.image}
                  alt=""
                  width={560}
                  height={350}
                  loading="lazy"
                />
              ) : null}
              <div className="landing-card-body">
                <p className="landing-badge">{project.status}</p>
                <h3>
                  {project.clickable && project.detail_path ? (
                    <a href={`${prefix}${project.detail_path}`}>{project.title}</a>
                  ) : project.title}
                </h3>
                {project.location ? <p>{project.location}</p> : null}
                {project.starting_price ? (
                  <p className="landing-price">
                    {translate(locale, "public.common.fromPrice")}{" "}
                    {number.format(Number(project.starting_price))}{" "}
                    {project.currency}
                  </p>
                ) : null}
                {project.available_units > 0 ? (
                  <p>
                    {number.format(project.available_units)}{" "}
                    {translate(locale, "public.common.availableUnits")}
                  </p>
                ) : null}
                {project.clickable && project.detail_path ? (
                  <a className="project-card-link" href={`${prefix}${project.detail_path}`}>
                    {translate(locale, "common.details")}
                    <IconArrowRight size={16} />
                  </a>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FeaturedApartmentsSection({
  section,
  locale,
}: {
  section: PublicLandingSection;
  locale: Locale;
}) {
  if (!section.apartments?.length) return null;
  const number = new Intl.NumberFormat(locale);
  return (
    <section
      className={`landing-section landing-bg-${section.background}`}
      aria-labelledby={
        section.content.title ? `${section.key}-title` : undefined
      }
      aria-label={!section.content.title ? sectionLabel(section) : undefined}
    >
      <div className="pub-container">
        <SectionHeading section={section} />
        <div className="landing-card-grid">
          {section.apartments.map((apartment) => (
            <article className="landing-card" key={apartment.key}>
              {apartment.image ? (
                <img
                  src={apartment.image}
                  alt=""
                  width={560}
                  height={350}
                  loading="lazy"
                />
              ) : null}
              <div className="landing-card-body">
                <p className="landing-badge">{apartment.status}</p>
                <h3>{apartment.project}</h3>
                <p>{apartment.building}</p>
                <dl className="landing-inline-facts">
                  <div>
                    <dt>{translate(locale, "public.common.rooms")}</dt>
                    <dd>{number.format(apartment.rooms)}</dd>
                  </div>
                  {apartment.area ? (
                    <div>
                      <dt>{translate(locale, "public.common.area")}</dt>
                      <dd>{number.format(Number(apartment.area))} m²</dd>
                    </div>
                  ) : null}
                  {apartment.floor !== null ? (
                    <div>
                      <dt>{translate(locale, "public.common.floor")}</dt>
                      <dd>{number.format(apartment.floor)}</dd>
                    </div>
                  ) : null}
                </dl>
                {apartment.price ? (
                  <p className="landing-price">
                    {number.format(Number(apartment.price))}{" "}
                    {apartment.currency}
                  </p>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function StatisticsSection({
  section,
  locale,
}: {
  section: PublicLandingSection;
  locale: Locale;
}) {
  const items =
    section.statistics ??
    (
      (section.settings.items as Array<{
        key: string;
        value: number;
        prefix?: string;
        suffix?: string;
      }>) || []
    ).map((item) => ({
      ...item,
      label:
        section.content.items.find(
          (translation) => translation.key === item.key,
        )?.label ?? "",
    }));
  if (!items.length) return null;
  const number = new Intl.NumberFormat(locale);
  return (
    <section
      className={`landing-section landing-bg-${section.background}`}
      aria-labelledby={
        section.content.title ? `${section.key}-title` : undefined
      }
      aria-label={!section.content.title ? sectionLabel(section) : undefined}
    >
      <div className="pub-container">
        <SectionHeading section={section} />
        <dl className="landing-stats">
          {items.map((item) => (
            <div key={item.key}>
              <dd>{number.format(item.value)}</dd>
              <dt>{item.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function AdvantagesSection({
  section,
}: {
  section: PublicLandingSection;
}) {
  const configured =
    (section.settings.items as Array<{ key: string; icon: string }>) || [];
  const items: Array<{
    key: string;
    icon: string;
    title: string;
    description: string;
  }> = configured
    .map((item) => {
      const translated = section.content.items.find(
        (entry) => entry.key === item.key,
      );
      return {
        ...item,
        title: translated?.title ?? "",
        description: translated?.description ?? "",
      };
    })
    .filter((item) => item.title);
  if (!items.length) return null;
  return (
    <section
      className={`landing-section landing-bg-${section.background}`}
      aria-labelledby={
        section.content.title ? `${section.key}-title` : undefined
      }
      aria-label={!section.content.title ? sectionLabel(section) : undefined}
    >
      <div className="pub-container">
        <SectionHeading section={section} />
        <div className="landing-feature-grid">
          {items.map((item) => (
            <article key={item.key}>
              <span className="landing-icon" aria-hidden="true">
                {item.icon.slice(0, 1).toUpperCase()}
              </span>
              <h3>{item.title}</h3>
              {item.description ? <p>{item.description}</p> : null}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function TestimonialsSection({
  section,
}: {
  section: PublicLandingSection;
}) {
  if (!section.testimonials?.length) return null;
  return (
    <section
      className={`landing-section landing-bg-${section.background}`}
      aria-labelledby={
        section.content.title ? `${section.key}-title` : undefined
      }
      aria-label={!section.content.title ? sectionLabel(section) : undefined}
    >
      <div className="pub-container">
        <SectionHeading section={section} />
        <div className="landing-testimonials">
          {section.testimonials.map((item, index) => (
            <figure key={`${item.author}-${index}`}>
              <blockquote>“{item.quote}”</blockquote>
              <figcaption>
                {item.avatar ? (
                  <img
                    src={item.avatar}
                    alt=""
                    width={48}
                    height={48}
                    loading="lazy"
                  />
                ) : null}
                <span>
                  <strong>{item.author}</strong>
                  {item.role ? <small>{item.role}</small> : null}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

export function PartnersSection({
  section,
}: {
  section: PublicLandingSection;
}) {
  if (!section.partners?.length) return null;
  return (
    <section
      className={`landing-section landing-bg-${section.background}`}
      aria-labelledby={
        section.content.title ? `${section.key}-title` : undefined
      }
      aria-label={!section.content.title ? sectionLabel(section) : undefined}
    >
      <div className="pub-container">
        <SectionHeading section={section} />
        <ul className="landing-partners">
          {section.partners.map((partner) => (
            <li key={partner.name}>
              {partner.url ? (
                <a href={partner.url} target="_blank" rel="noopener noreferrer">
                  {partner.logo ? (
                    <img
                      src={partner.logo}
                      alt={partner.alt}
                      width={180}
                      height={90}
                      loading="lazy"
                    />
                  ) : (
                    partner.name
                  )}
                </a>
              ) : partner.logo ? (
                <img
                  src={partner.logo}
                  alt={partner.alt}
                  width={180}
                  height={90}
                  loading="lazy"
                />
              ) : (
                <span>{partner.name}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function ContactPreviewSection({
  section,
  locale,
}: {
  section: PublicLandingSection;
  locale: Locale;
}) {
  const contact = section.contact;
  if (!contact || (!contact.phone && !contact.email && !contact.address))
    return null;
  const phoneHref = contact.phone
    ? `tel:${contact.phone.replace(/[^0-9+]/g, "")}`
    : null;
  return (
    <section
      id={section.anchor ?? undefined}
      className={`landing-section landing-bg-${section.background}`}
      aria-labelledby={
        section.content.title ? `${section.key}-title` : undefined
      }
      aria-label={!section.content.title ? sectionLabel(section) : undefined}
    >
      <div className="pub-container landing-contact-preview">
        <SectionHeading section={section} />
        <ul>
          {contact.phone ? (
            <li>
              <span>{translate(locale, "public.common.phone")}</span>
              <a
                href={phoneHref ?? undefined}
                data-analytics-event="phone_click"
              >
                {contact.phone}
              </a>
            </li>
          ) : null}
          {contact.email ? (
            <li>
              <span>{translate(locale, "public.common.email")}</span>
              <a
                href={`mailto:${contact.email}`}
                data-analytics-event="email_click"
              >
                {contact.email}
              </a>
            </li>
          ) : null}
          {contact.address ? (
            <li>
              <span>{translate(locale, "public.common.address")}</span>
              <strong>{contact.address}</strong>
            </li>
          ) : null}
        </ul>
      </div>
    </section>
  );
}

export function CTASection({
  section,
  locale,
  prefix,
}: {
  section: PublicLandingSection;
  locale: Locale;
  prefix: string;
}) {
  return (
    <section
      className={`landing-section landing-cta landing-bg-${section.background}`}
      aria-labelledby={
        section.content.title ? `${section.key}-title` : undefined
      }
      aria-label={!section.content.title ? sectionLabel(section) : undefined}
    >
      <div className="pub-container">
        <SectionHeading section={section} />
        {section.content.body ? <p>{section.content.body}</p> : null}
        <Actions
          section={section}
          prefix={prefix}
          locale={locale}
          eventPrefix="cta"
        />
      </div>
    </section>
  );
}

function renderSection(
  section: PublicLandingSection,
  locale: Locale,
  prefix: string,
) {
  switch (section.type) {
    case "hero":
      return <HeroSection section={section} locale={locale} prefix={prefix} />;
    case "company_intro":
      return (
        <CompanyIntroSection
          section={section}
          locale={locale}
          prefix={prefix}
        />
      );
    case "featured_projects":
      return <FeaturedProjectsSection section={section} locale={locale} prefix={prefix} />;
    case "featured_apartments":
      return <FeaturedApartmentsSection section={section} locale={locale} />;
    case "statistics":
      return <StatisticsSection section={section} locale={locale} />;
    case "advantages":
      return <AdvantagesSection section={section} />;
    case "testimonials":
      return <TestimonialsSection section={section} />;
    case "partners":
      return <PartnersSection section={section} />;
    case "contact_preview":
      return <ContactPreviewSection section={section} locale={locale} />;
    case "cta":
      return <CTASection section={section} locale={locale} prefix={prefix} />;
    default:
      console.warn("Unknown landing section omitted", {
        type: (section as { type?: unknown }).type,
      });
      return null;
  }
}

export function LandingPageRenderer({
  homepage,
  locale,
  prefix,
  preview,
  exitPreviewHref,
}: RendererProps) {
  const hasHero = homepage.sections.some((section) => section.type === "hero");
  return (
    <>
      {preview ? (
        <aside
          className="landing-preview-banner"
          aria-label={translate(locale, "public.common.previewMode")}
        >
          <div className="pub-container">
            <strong>{translate(locale, "public.common.previewMode")}</strong>
            <span>{translate(locale, "public.common.previewDraft")}</span>
            <a href={exitPreviewHref}>
              {translate(locale, "public.common.exitPreview")}
            </a>
          </div>
        </aside>
      ) : null}
      {!hasHero && homepage.page.title ? (
        <h1 className="pub-visually-hidden">{homepage.page.title}</h1>
      ) : null}
      {homepage.sections.map((section) => (
        <React.Fragment key={section.key}>
          {renderSection(section, locale, prefix)}
        </React.Fragment>
      ))}
    </>
  );
}
