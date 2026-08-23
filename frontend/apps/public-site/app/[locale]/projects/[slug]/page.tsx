// Саҳифаи SSR-и тафсилоти лоиҳа.
//
// REDIRECT: ҷустуҷӯи оммавии лоиҳа `public_slug__iexact` аст, бинобар ин
// `/tg/projects/DEMO-Residence` то ин ҷо ҲАМОН саҳифаро бо коди 200 медод —
// дубликати классикӣ, ки бюҷети crawl-и tenant-ро мехӯрд. Ҳоло ҳар шакли
// ғайриканоникӣ 308-и доимӣ мегирад, ва slug-и бегона пеш аз 404 як бор аз
// `/api/public/v1/site/redirect/` пурсида мешавад (Phase 4.14). Маҳз дар ин
// ҷо, на дар backend: fetch-и SSR redirect-и HTTP-ро худаш пайгирӣ мекунад ва
// меҳмон онро ҳеҷ гоҳ намедид.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { DEFAULT_LOCALE, type Locale } from "@buildhub/i18n";

import {
  fetchBootstrap,
  publicRequestContext,
  resolutionHeaders,
} from "../../../../lib/bootstrap";
import {
  fetchCanonicalPath,
  withPreviewToken,
} from "../../../../lib/canonicalRedirect";
import { fetchProjectDetail } from "../../../../lib/projects";
import { isPublicLocale } from "../../../../lib/tenant";
import { IconDocument, IconPin } from "../../../components/icons";
import { ProjectCard } from "../../../components/ProjectCard";
import { ProjectGallery } from "../../../components/ProjectGallery";
import { ProjectShare } from "../../../components/ProjectShare";

interface PageProps {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ preview_token?: string | string[] }>;
}

const text: Record<Locale, Record<string, string>> = {
  tg: {
    projects: "Лоиҳаҳо",
    progress: "Пешрафти сохтмон",
    completion: "Санаи анҷом",
    price: "Нархи ибтидоӣ",
    units: "хона дастрас",
    stats: "Нишондиҳандаҳо",
    buildings: "Биноҳо",
    apartments: "Хулосаи хонаҳо",
    amenities: "Имкониятҳо",
    documents: "Ҳуҷҷатҳо",
    related: "Лоиҳаҳои монанд",
    rooms: "ҳуҷрагӣ",
    area: "Диапазони масоҳат",
    totalUnits: "Ҳамагӣ",
    available: "Дастрас",
    reserved: "Бандшуда",
    sold: "Фурӯхташуда",
    preview: "Ин preview-и draft аст",
    share: "Мубодила",
  },
  ru: {
    projects: "Проекты",
    progress: "Ход строительства",
    completion: "Дата завершения",
    price: "Начальная цена",
    units: "квартир доступно",
    stats: "Показатели",
    buildings: "Здания",
    apartments: "Квартиры",
    amenities: "Удобства",
    documents: "Документы",
    related: "Похожие проекты",
    rooms: "комн.",
    area: "Диапазон площади",
    totalUnits: "Всего",
    available: "Доступно",
    reserved: "Забронировано",
    sold: "Продано",
    preview: "Это preview черновика",
    share: "Поделиться",
  },
  en: {
    projects: "Projects",
    progress: "Construction progress",
    completion: "Completion date",
    price: "Starting price",
    units: "homes available",
    stats: "Highlights",
    buildings: "Buildings",
    apartments: "Homes summary",
    amenities: "Amenities",
    documents: "Documents",
    related: "Related projects",
    rooms: "rooms",
    area: "Area range",
    totalUnits: "Total",
    available: "Available",
    reserved: "Reserved",
    sold: "Sold",
    preview: "This is a draft preview",
    share: "Share",
  },
};

function token(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps): Promise<Metadata> {
  const [{ locale: raw, slug }, query, context] = await Promise.all([
    params,
    searchParams,
    publicRequestContext(),
  ]);
  const locale = isPublicLocale(raw) ? raw : DEFAULT_LOCALE;
  const preview = token(query.preview_token);
  const project = await fetchProjectDetail(locale, slug, preview, context);
  if (!project)
    return {
      title: text[locale].projects,
      robots: { index: false, follow: false },
    };
  const languages: Record<string, string> = {};
  for (const language of ["tg", "ru", "en"])
    languages[language] =
      `${context.origin}${context.prefix}/${language}/projects/${project.slug}`;
  return {
    title: project.seo.title,
    description: project.seo.description,
    alternates: {
      canonical: `${context.origin}${context.prefix}${project.seo.canonical_path}`,
      languages,
    },
    openGraph: {
      title: project.seo.title,
      description: project.seo.description,
      images: project.seo.image ? [{ url: project.seo.image }] : undefined,
    },
    robots: preview ? { index: false, follow: false } : undefined,
  };
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: PageProps) {
  const [{ locale: raw, slug }, query, bootstrap, context] = await Promise.all([
    params,
    searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;
  const locale = isPublicLocale(raw) ? raw : DEFAULT_LOCALE;
  const copy = text[locale];
  const preview = token(query.preview_token);
  const project = await fetchProjectDetail(locale, slug, preview, context);
  if (!project) {
    // Slug-и бегона метавонад slug-и КӮҲНАИ ҳамон лоиҳа бошад — пеш аз 404
    // як бор ҳадафи каноникӣ пурсида мешавад.
    const target = await fetchCanonicalPath({
      kind: "project",
      slug,
      locale,
      headers: resolutionHeaders(context),
    });
    if (target) permanentRedirect(withPreviewToken(`${context.prefix}${target}`, preview));
    notFound();
  }
  if (project.slug !== slug) {
    // Шакли ғайриканоникии ҳамон slug: ҷавоб аллакай slug-и каноникӣ дорад,
    // пас дархости дуюм ба `/site/redirect/` беҳуда мебуд.
    const target = `${context.prefix}/${locale}/projects/${project.slug}`;
    permanentRedirect(withPreviewToken(target, preview));
  }
  const number = new Intl.NumberFormat(
    locale === "tg" ? "tg-TJ" : locale === "ru" ? "ru-RU" : "en-US",
    { maximumFractionDigits: 0 },
  );
  const canonical = `${context.origin}${context.prefix}/${locale}/projects/${project.slug}`;
  const homeUrl = `${context.origin}${context.prefix}/${locale}`;
  const projectsUrl = `${homeUrl}/projects`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${context.origin}${context.prefix}/#organization`,
        name: bootstrap.company.name,
        url: homeUrl,
        logo:
          bootstrap.company.logo_url || bootstrap.branding.logo || undefined,
        telephone: bootstrap.company.contacts.phone || undefined,
        email: bootstrap.company.contacts.email || undefined,
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: bootstrap.site.name,
            item: homeUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: copy.projects,
            item: projectsUrl,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: project.title,
            item: canonical,
          },
        ],
      },
      {
        "@type": "WebPage",
        "@id": canonical,
        url: canonical,
        name: project.title,
        description: project.short_description,
        image: [
          project.image,
          ...project.gallery.map((item) => item.url),
        ].filter(Boolean),
        breadcrumb: { "@id": `${canonical}#breadcrumb` },
        publisher: {
          "@id": `${context.origin}${context.prefix}/#organization`,
        },
        mainEntity: {
          "@type": "Place",
          name: project.title,
          address: {
            "@type": "PostalAddress",
            addressLocality: project.location.city,
            streetAddress: project.location.label,
          },
          geo:
            project.location.latitude !== null &&
            project.location.longitude !== null
              ? {
                  "@type": "GeoCoordinates",
                  latitude: project.location.latitude,
                  longitude: project.location.longitude,
                }
              : undefined,
        },
      },
    ],
  };
  return (
    <>
      {!preview ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      ) : null}
      {preview ? (
        <div className="project-preview-banner">
          <div className="pub-container">{copy.preview}</div>
        </div>
      ) : null}
      <nav className="pub-container project-breadcrumb" aria-label="Breadcrumb">
        <Link href={`${context.prefix}/${locale}`}>{bootstrap.site.name}</Link>
        <span aria-hidden="true">/</span>
        <Link href={`${context.prefix}/${locale}/projects`}>
          {copy.projects}
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{project.title}</span>
      </nav>
      <main
        data-analytics-event="project_view"
        data-public-project-id={project.public_id}
      >
        <section className="project-detail-hero">
          {project.image ? (
            <img
              src={project.image}
              alt={project.image_alt}
              width={1600}
              height={900}
            />
          ) : null}
          <div className="project-detail-overlay pub-container">
            <span className="project-status">{project.status}</span>
            <h1>{project.title}</h1>
            {project.short_description ? (
              <p>{project.short_description}</p>
            ) : null}
            {project.location.label ? (
              <p className="project-hero-location">
                <IconPin size={18} />
                {project.location.label}
              </p>
            ) : null}
            <div className="project-hero-facts">
              {project.starting_price ? (
                <div>
                  <small>{copy.price}</small>
                  <strong>
                    {number.format(Number(project.starting_price))}{" "}
                    {project.currency}
                  </strong>
                </div>
              ) : null}
              {project.available_units > 0 ? (
                <div>
                  <small>{copy.units}</small>
                  <strong>{project.available_units}</strong>
                </div>
              ) : null}
              {project.completion_date ? (
                <div>
                  <small>{copy.completion}</small>
                  <strong>{project.completion_date}</strong>
                </div>
              ) : null}
            </div>
            <div className="project-detail-actions">
              {project.cta.phone ? (
                <a
                  className="landing-button landing-button-primary"
                  href={`tel:${project.cta.phone}`}
                  data-analytics-event="project_phone_click"
                >
                  {project.cta.label}
                </a>
              ) : project.cta.email ? (
                <a
                  className="landing-button landing-button-primary"
                  href={`mailto:${project.cta.email}`}
                >
                  {project.cta.label}
                </a>
              ) : null}
              <ProjectShare
                label={copy.share ?? "Share"}
                title={project.title}
              />
            </div>
          </div>
        </section>
        <div className="pub-container project-detail-content">
          {project.full_description ? (
            <section>
              <h2>{project.title}</h2>
              <p className="project-description">{project.full_description}</p>
            </section>
          ) : null}
          {project.progress.value !== null ? (
            <section>
              <h2>{copy.progress}</h2>
              <div className="project-progress">
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={project.progress.value}
                  style={{ width: `${project.progress.value}%` }}
                />
              </div>
              <p>
                {project.progress.value}% {project.progress.stage}
              </p>
            </section>
          ) : null}
          <ProjectGallery images={project.gallery} />
          <section>
            <h2>{copy.stats}</h2>
            <dl className="project-stats">
              {Object.entries(project.statistics)
                .filter(([, value]) => value !== null && value !== 0)
                .map(([key, value]) => (
                  <div key={key}>
                    <dt>{key.replaceAll("_", " ")}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
            </dl>
          </section>
          {project.buildings.length ? (
            <section>
              <h2>{copy.buildings}</h2>
              <div className="building-grid">
                {project.buildings.map((building) => (
                  <article key={building.public_id || building.name}>
                    {building.image ? (
                      <img src={building.image} alt="" loading="lazy" />
                    ) : null}
                    <h3>
                      <Link href={`${context.prefix}${building.detail_path}`}>
                        {building.name}
                      </Link>
                    </h3>
                    <p>
                      {building.status} · {building.floors} ·{" "}
                      {building.available_units} {copy.units}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          ) : null}
          {project.apartment_summary.by_rooms.length ? (
            <section>
              <h2>{copy.apartments}</h2>
              <dl className="project-stats">
                {[
                  [copy.totalUnits, project.apartment_summary.total],
                  [copy.available, project.apartment_summary.available],
                  [copy.reserved, project.apartment_summary.reserved],
                  [copy.sold, project.apartment_summary.sold],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="room-summary">
                {project.apartment_summary.by_rooms.map((row) => (
                  <div key={row.rooms}>
                    <strong>
                      {row.rooms} {copy.rooms}
                    </strong>
                    <span>{row.count}</span>
                  </div>
                ))}
              </div>
              {project.apartment_summary.minimum_area ? (
                <p>
                  {copy.area}: {project.apartment_summary.minimum_area}
                  {project.apartment_summary.maximum_area
                    ? `–${project.apartment_summary.maximum_area}`
                    : ""}{" "}
                  m²
                </p>
              ) : null}
            </section>
          ) : null}
          {project.amenities.length ? (
            <section>
              <h2>{copy.amenities}</h2>
              <ul className="amenity-grid">
                {project.amenities.map((item) => (
                  <li key={item.key}>
                    <span aria-hidden="true">
                      {item.icon.slice(0, 1).toUpperCase()}
                    </span>
                    <div>
                      <strong>{item.title}</strong>
                      {item.description ? <p>{item.description}</p> : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {project.documents.length ? (
            <section>
              <h2>{copy.documents}</h2>
              <ul className="project-documents">
                {project.documents.map((item) => (
                  <li key={item.url}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      download
                      data-analytics-event="project_document_download"
                    >
                      <IconDocument size={20} />
                      {item.title}{" "}
                      <span>
                        ({item.content_type}, {Math.ceil(item.size / 1024)} KB)
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {project.related_projects.length ? (
            <section>
              <h2>{copy.related}</h2>
              <div className="project-grid">
                {project.related_projects.map((item) => (
                  <ProjectCard
                    key={item.public_id ?? item.slug}
                    project={item}
                    locale={locale}
                    prefix={context.prefix}
                    analyticsEvent="project_related_click"
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </main>
    </>
  );
}
