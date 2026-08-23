import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { DEFAULT_LOCALE, type Locale } from "@buildhub/i18n";

import {
  fetchBootstrap,
  publicRequestContext,
  resolutionHeaders,
} from "../../../../../../lib/bootstrap";
import { fetchBuildingDetail } from "../../../../../../lib/buildings";
import {
  fetchCanonicalPath,
  withPreviewToken,
} from "../../../../../../lib/canonicalRedirect";
import { isPublicLocale } from "../../../../../../lib/tenant";
import { BuildingCard } from "../../../../../components/BuildingCard";
import { FloorSelector } from "../../../../../components/FloorSelector";
import { IconDocument, IconPin } from "../../../../../components/icons";
import { ProjectGallery } from "../../../../../components/ProjectGallery";

interface PageProps {
  params: Promise<{
    locale: string;
    slug: string;
    buildingSlug: string;
  }>;
  searchParams: Promise<{ preview_token?: string | string[] }>;
}

const text = {
  tg: {
    projects: "Лоиҳаҳо",
    buildings: "Биноҳо",
    progress: "Пешрафти сохтмон",
    completion: "Санаи анҷом",
    price: "Нархи ибтидоӣ",
    available: "Хонаҳои дастрас",
    statistics: "Нишондиҳандаҳо",
    floors: "Ошёнаҳо",
    floorSelector: "Интихоби ошёна",
    amenities: "Имкониятҳои бино",
    documents: "Ҳуҷҷатҳои оммавӣ",
    related: "Биноҳои дигари лоиҳа",
    contact: "Тамос",
    preview: "Ин preview-и draft-и бино аст",
    gallery: "Галереяи бино",
    totalUnits: "Ҳамаи хонаҳо",
    reserved: "Бандшуда",
    sold: "Фурӯхташуда",
    minArea: "Масоҳати камтарин",
    maxArea: "Масоҳати калонтарин",
    lastUpdate: "Навсозии охирин",
  },
  ru: {
    projects: "Проекты",
    buildings: "Здания",
    progress: "Ход строительства",
    completion: "Дата завершения",
    price: "Начальная цена",
    available: "Доступные квартиры",
    statistics: "Показатели",
    floors: "Этажи",
    floorSelector: "Выбор этажа",
    amenities: "Удобства здания",
    documents: "Публичные документы",
    related: "Другие здания проекта",
    contact: "Связаться",
    preview: "Это preview черновика здания",
    gallery: "Галерея здания",
    totalUnits: "Всего квартир",
    reserved: "Забронировано",
    sold: "Продано",
    minArea: "Минимальная площадь",
    maxArea: "Максимальная площадь",
    lastUpdate: "Последнее обновление",
  },
  en: {
    projects: "Projects",
    buildings: "Buildings",
    progress: "Construction progress",
    completion: "Completion date",
    price: "Starting price",
    available: "Available homes",
    statistics: "Highlights",
    floors: "Floors",
    floorSelector: "Choose a floor",
    amenities: "Building amenities",
    documents: "Public documents",
    related: "Other buildings in this project",
    contact: "Contact",
    preview: "This is a building draft preview",
    gallery: "Building gallery",
    totalUnits: "Total homes",
    reserved: "Reserved",
    sold: "Sold",
    minArea: "Minimum area",
    maxArea: "Maximum area",
    lastUpdate: "Last update",
  },
} satisfies Record<Locale, Record<string, string>>;

function token(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps): Promise<Metadata> {
  const [route, query, context] = await Promise.all([
    params,
    searchParams,
    publicRequestContext(),
  ]);
  const locale = isPublicLocale(route.locale) ? route.locale : DEFAULT_LOCALE;
  const preview = token(query.preview_token);
  const building = await fetchBuildingDetail(
    locale,
    route.slug,
    route.buildingSlug,
    preview,
    context,
  );
  if (!building) {
    return {
      title: text[locale].buildings,
      robots: { index: false, follow: false },
    };
  }
  const languages: Record<string, string> = {};
  for (const language of ["tg", "ru", "en"]) {
    languages[language] =
      `${context.origin}${context.prefix}/${language}/projects/` +
      `${building.project.slug}/buildings/${building.slug}`;
  }
  return {
    title: building.seo.title,
    description: building.seo.description,
    alternates: {
      canonical: `${context.origin}${context.prefix}${building.seo.canonical_path}`,
      languages,
    },
    openGraph: {
      title: building.seo.title,
      description: building.seo.description,
      images: building.seo.image ? [{ url: building.seo.image }] : undefined,
    },
    robots: preview ? { index: false, follow: false } : undefined,
  };
}

export default async function BuildingDetailPage({
  params,
  searchParams,
}: PageProps) {
  const [route, query, bootstrap, context] = await Promise.all([
    params,
    searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;
  const locale = isPublicLocale(route.locale) ? route.locale : DEFAULT_LOCALE;
  const copy = text[locale];
  const preview = token(query.preview_token);
  const building = await fetchBuildingDetail(
    locale,
    route.slug,
    route.buildingSlug,
    preview,
    context,
  );
  if (!building) {
    // Ҳамон қоидаи саҳифаи лоиҳа: slug-и бегона метавонад slug-и КӮҲНАИ
    // ҳамин бино бошад. Бе ин шоха ҳар иваз кардани slug ҳамаи истинодҳои
    // берунӣ ва сатрҳои sitemap-и кӯҳнаро ба 404 табдил медод, дар ҳоле ки
    // `redirects.py` ҳадафи каноникиро аллакай медонист ва `kind="building"`
    // -ро дастгирӣ мекард — танҳо ҳеҷ кас онро даъват намекард.
    const target = await fetchCanonicalPath({
      kind: "building",
      slug: route.buildingSlug,
      locale,
      headers: resolutionHeaders(context),
    });
    if (target) permanentRedirect(withPreviewToken(`${context.prefix}${target}`, preview));
    notFound();
  }
  if (building.slug !== route.buildingSlug) {
    // Шакли ғайриканоникии ҳамон slug (масалан ҳарфи калон): ҷавоб аллакай
    // slug-и каноникӣ дорад, пас дархости дуюм беҳуда мебуд. Бе ин шоха
    // саҳифа 200-и ДУБЛИКАТ медод — ҳамон камбудӣ, ки барои лоиҳа баста шуд.
    const target = `${context.prefix}/${locale}/projects/${route.slug}/buildings/${building.slug}`;
    permanentRedirect(withPreviewToken(target, preview));
  }

  const number = new Intl.NumberFormat(
    locale === "tg" ? "tg-TJ" : locale === "ru" ? "ru-RU" : "en-US",
    { maximumFractionDigits: 0 },
  );
  const homeUrl = `${context.origin}${context.prefix}/${locale}`;
  const projectsUrl = `${homeUrl}/projects`;
  const projectUrl = `${context.origin}${context.prefix}${building.project.detail_path}`;
  const canonical = `${context.origin}${context.prefix}${building.seo.canonical_path}`;
  const statisticLabels: Record<string, string> = {
    floors: copy.floors,
    total_units: copy.totalUnits,
    available_units: copy.available,
    reserved_units: copy.reserved,
    sold_units: copy.sold,
    min_area: copy.minArea,
    max_area: copy.maxArea,
    starting_price: copy.price,
    progress: copy.progress,
    completion_date: copy.completion,
    progress_updated_at: copy.lastUpdate,
  };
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
            name: building.project.title,
            item: projectUrl,
          },
          {
            "@type": "ListItem",
            position: 4,
            name: building.title,
            item: canonical,
          },
        ],
      },
      {
        "@type": "WebPage",
        "@id": canonical,
        url: canonical,
        name: building.title,
        description: building.short_description,
        image: [
          building.image,
          ...building.gallery.map((item) => item.url),
        ].filter(Boolean),
        breadcrumb: { "@id": `${canonical}#breadcrumb` },
        publisher: {
          "@id": `${context.origin}${context.prefix}/#organization`,
        },
        mainEntity: {
          "@type": "Place",
          name: building.title,
          address: building.location || undefined,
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
        <Link href={`${context.prefix}${building.project.detail_path}`}>
          {building.project.title}
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{building.title}</span>
      </nav>
      <main
        data-analytics-event="building_view"
        data-public-building-id={building.public_id}
      >
        <section className="project-detail-hero building-detail-hero">
          {building.image ? (
            <img
              src={building.image}
              alt={building.image_alt}
              width={1600}
              height={900}
            />
          ) : null}
          <div className="project-detail-overlay pub-container">
            <span className="project-status">{building.status}</span>
            <p>{building.project.title}</p>
            <h1>{building.title}</h1>
            {building.short_description ? (
              <p>{building.short_description}</p>
            ) : null}
            {building.location ? (
              <p className="project-hero-location">
                <IconPin size={18} />
                {building.location}
              </p>
            ) : null}
            <div className="project-hero-facts">
              {building.starting_price ? (
                <div>
                  <small>{copy.price}</small>
                  <strong>
                    {number.format(Number(building.starting_price))}{" "}
                    {building.currency}
                  </strong>
                </div>
              ) : null}
              <div>
                <small>{copy.available}</small>
                <strong>{building.available_units}</strong>
              </div>
              {building.completion_date ? (
                <div>
                  <small>{copy.completion}</small>
                  <strong>{building.completion_date}</strong>
                </div>
              ) : null}
            </div>
            {building.cta.phone ? (
              <a
                className="landing-button landing-button-primary"
                href={`tel:${building.cta.phone}`}
                data-analytics-event="building_phone_click"
              >
                {building.cta.label || copy.contact}
              </a>
            ) : building.cta.email ? (
              <a
                className="landing-button landing-button-primary"
                href={`mailto:${building.cta.email}`}
              >
                {building.cta.label || copy.contact}
              </a>
            ) : null}
          </div>
        </section>
        <div className="pub-container project-detail-content">
          {building.full_description ? (
            <section>
              <h2>{building.title}</h2>
              <p className="project-description">{building.full_description}</p>
            </section>
          ) : null}
          {building.progress.value !== null ? (
            <section>
              <h2>{copy.progress}</h2>
              <div className="project-progress">
                <div
                  role="progressbar"
                  aria-label={copy.progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={building.progress.value}
                  style={{ width: `${building.progress.value}%` }}
                />
              </div>
              <p>
                {building.progress.value}% {building.progress.stage}
              </p>
            </section>
          ) : null}
          <ProjectGallery
            images={building.gallery}
            analyticsEvent="building_gallery_open"
            dialogLabel={copy.gallery}
          />
          <section>
            <h2>{copy.statistics}</h2>
            <dl className="project-stats">
              {Object.entries(building.statistics)
                .filter(([, value]) => value !== null)
                .map(([key, value]) => (
                  <div key={key}>
                    <dt>{statisticLabels[key] ?? key.replaceAll("_", " ")}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
            </dl>
          </section>
          {building.floors.length ? (
            <section id="floors">
              <h2>{copy.floors}</h2>
              <FloorSelector
                floors={building.floors}
                prefix={context.prefix}
                label={copy.floorSelector}
                availableLabel={copy.available}
              />
            </section>
          ) : null}
          {building.amenities.length ? (
            <section>
              <h2>{copy.amenities}</h2>
              <ul className="amenity-grid">
                {building.amenities.map((item) => (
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
          {building.documents.length ? (
            <section>
              <h2>{copy.documents}</h2>
              <ul className="project-documents">
                {building.documents.map((item) => (
                  <li key={item.url}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      download
                      data-analytics-event="building_document_download"
                    >
                      <IconDocument size={20} />
                      {item.title}
                      <span>
                        {item.content_type} · {Math.ceil(item.size / 1024)} KB
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {building.related_buildings.length ? (
            <section>
              <h2>{copy.related}</h2>
              <div className="building-card-grid">
                {building.related_buildings.map((item) => (
                  <BuildingCard
                    key={item.public_id}
                    building={item}
                    prefix={context.prefix}
                    locale={locale}
                    analyticsEvent="related_building_click"
                    labels={{
                      floors: copy.floors,
                      available: copy.available,
                      progress: copy.progress,
                    }}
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
