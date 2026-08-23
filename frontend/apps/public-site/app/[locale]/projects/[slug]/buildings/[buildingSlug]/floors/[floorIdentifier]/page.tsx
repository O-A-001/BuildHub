import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DEFAULT_LOCALE, type Locale } from "@buildhub/i18n";

import {
  fetchBootstrap,
  publicRequestContext,
} from "../../../../../../../../lib/bootstrap";
import {
  fetchBuildingDetail,
  fetchFloorDetail,
} from "../../../../../../../../lib/buildings";
import { isPublicLocale } from "../../../../../../../../lib/tenant";
import { FloorSelector } from "../../../../../../../components/FloorSelector";
import { IconPlan } from "../../../../../../../components/icons";

interface PageProps {
  params: Promise<{
    locale: string;
    slug: string;
    buildingSlug: string;
    floorIdentifier: string;
  }>;
  searchParams: Promise<{ preview_token?: string | string[] }>;
}

const text = {
  tg: {
    projects: "Лоиҳаҳо",
    floor: "Ошёна",
    selector: "Интихоби ошёна",
    plan: "Нақшаи ошёна",
    noPlan: "Барои ин ошёна нақшаи оммавӣ ҳоло илова нашудааст.",
    noUnits: "Дар ин ошёна ҳоло хонаи оммавӣ барои намоиш нест.",
    apartments: "Хонаҳо дар ин ошёна",
    availability: "Ҳолати дастрасӣ",
    rooms: "ҳуҷра",
    area: "Масоҳат",
    price: "Нарх",
    details: "Маълумоти хона",
    preview: "Ин preview-и draft-и ошёна аст",
  },
  ru: {
    projects: "Проекты",
    floor: "Этаж",
    selector: "Выбор этажа",
    plan: "План этажа",
    noPlan: "Для этого этажа публичный план пока не добавлен.",
    noUnits: "На этом этаже пока нет публичных квартир для показа.",
    apartments: "Квартиры на этаже",
    availability: "Статус доступности",
    rooms: "комн.",
    area: "Площадь",
    price: "Цена",
    details: "Данные квартиры",
    preview: "Это preview черновика этажа",
  },
  en: {
    projects: "Projects",
    floor: "Floor",
    selector: "Choose a floor",
    plan: "Floor plan",
    noPlan: "A public plan has not been added for this floor yet.",
    noUnits: "There are no public homes to show on this floor yet.",
    apartments: "Homes on this floor",
    availability: "Availability",
    rooms: "rooms",
    area: "Area",
    price: "Price",
    details: "Home details",
    preview: "This is a floor draft preview",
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
  const floor = await fetchFloorDetail(
    locale,
    route.slug,
    route.buildingSlug,
    route.floorIdentifier,
    token(query.preview_token),
    context,
  );
  if (!floor) {
    return {
      title: text[locale].floor,
      robots: { index: false, follow: false },
    };
  }
  return {
    title: floor.seo.title,
    description: floor.seo.description,
    alternates: {
      canonical: `${context.origin}${context.prefix}${floor.seo.canonical_path}`,
    },
    robots: { index: false, follow: !token(query.preview_token) },
  };
}

export default async function FloorDetailPage({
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
  const [floor, building] = await Promise.all([
    fetchFloorDetail(
      locale,
      route.slug,
      route.buildingSlug,
      route.floorIdentifier,
      preview,
      context,
    ),
    fetchBuildingDetail(
      locale,
      route.slug,
      route.buildingSlug,
      null,
      context,
    ),
  ]);
  if (!floor) notFound();

  const number = new Intl.NumberFormat(
    locale === "tg" ? "tg-TJ" : locale === "ru" ? "ru-RU" : "en-US",
    { maximumFractionDigits: 0 },
  );
  const canonical = `${context.origin}${context.prefix}${floor.seo.canonical_path}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": canonical,
    url: canonical,
    name: floor.seo.title,
    description: floor.seo.description,
    isPartOf: {
      "@type": "WebPage",
      name: floor.building.title,
      url: `${context.origin}${context.prefix}${floor.building.detail_path}`,
    },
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
        <Link href={`${context.prefix}${floor.building.detail_path}`}>
          {floor.building.title}
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{floor.label}</span>
      </nav>
      <main
        className="floor-page pub-container"
        data-analytics-event="floor_view"
        data-public-floor-id={floor.public_id}
        data-floor-identifier={floor.identifier}
      >
        <header className="floor-heading">
          <p className="landing-eyebrow">{floor.building.title}</p>
          <h1>{floor.label}</h1>
          <p>
            {copy.floor} {floor.number} · {floor.statistics.units}{" "}
            {copy.apartments.toLowerCase()}
          </p>
        </header>

        {building?.floors.length ? (
          <FloorSelector
            floors={building.floors}
            selected={floor.identifier}
            prefix={context.prefix}
            label={copy.selector}
            availableLabel={copy.availability}
          />
        ) : null}

        <section className="floor-plan-section">
          <div>
            <h2>{copy.plan}</h2>
            {floor.plan.available && floor.plan.url ? (
              <figure className="floor-plan">
                <img
                  src={floor.plan.url}
                  alt={floor.plan.alt}
                  width={1400}
                  height={900}
                />
              </figure>
            ) : (
              <div className="floor-plan-empty" role="status">
                <span aria-hidden="true" className="floor-plan-empty-mark">
                  <IconPlan size={28} />
                </span>
                <p>{copy.noPlan}</p>
              </div>
            )}
          </div>
          <aside aria-labelledby="floor-status-heading">
            <h2 id="floor-status-heading">{copy.availability}</h2>
            <ul className="status-legend">
              {floor.legend.map((item) => (
                <li key={item.status} className={`status-${item.status}`}>
                  <span aria-hidden="true" />
                  <strong>{item.label}</strong>
                  <b>{item.count}</b>
                </li>
              ))}
            </ul>
          </aside>
        </section>

        <section>
          <h2>{copy.apartments}</h2>
          {floor.units.length ? (
            <div className="unit-preview-grid">
              {floor.units.map((unit) => (
                <details
                  key={unit.public_identifier}
                  className={`unit-preview status-${unit.status}`}
                >
                  <summary
                    data-analytics-event="unit_preview_click"
                    data-floor-identifier={floor.identifier}
                  >
                    <span className="unit-status-icon" aria-hidden="true" />
                    <strong>{unit.number || copy.details}</strong>
                    <span>{unit.status_label}</span>
                  </summary>
                  {unit.image ? (
                    <img
                      src={unit.image}
                      alt=""
                      width={480}
                      height={320}
                      loading="lazy"
                    />
                  ) : null}
                  <dl>
                    <div>
                      <dt>{copy.rooms}</dt>
                      <dd>{unit.rooms}</dd>
                    </div>
                    {unit.total_area ? (
                      <div>
                        <dt>{copy.area}</dt>
                        <dd>{unit.total_area} m²</dd>
                      </div>
                    ) : null}
                    {unit.price ? (
                      <div>
                        <dt>{copy.price}</dt>
                        <dd>
                          {number.format(Number(unit.price))} {unit.currency}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                  {unit.layout ? <p>{unit.layout}</p> : null}
                  {unit.orientation ? <p>{unit.orientation}</p> : null}
                </details>
              ))}
            </div>
          ) : (
            <div className="floor-plan-empty" role="status">
              <p>{copy.noUnits}</p>
            </div>
          )}
        </section>
      </main>
    </>
  );
}
