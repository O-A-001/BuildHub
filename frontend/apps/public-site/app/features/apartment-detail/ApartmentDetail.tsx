// Саҳифаи тафсилоти квартира — компоненти якҷоякунанда.
//
// Компоненти СЕРВЕРӢ аст: тамоми мазмун дар SSR меояд, бинобар ин crawler ва
// корбари бе JS ҳамон чизро мебинанд, ки браузер. Танҳо се ҷузъи ҳақиқатан
// интерактивӣ (`Gallery`, `FloorPlan`, `ShareButton`) client-анд.
//
// Ҳеҷ матни сахткодшуда — ҳамааш калиди i18n аз `messages.ts`.
// Ҳеҷ истиноди шикаста — роҳи холии волид умуман ҳамчун истинод намеояд.

import Link from "next/link";
import type { Locale } from "@buildhub/i18n";

import { ApartmentActions } from "../../components/ApartmentActions";
import { ApartmentReservation } from "../inquiry/ApartmentReservation";
import { Gallery } from "./Gallery";
import { FloorPlan } from "./FloorPlan";
import { ShareButton } from "./ShareButton";
import { APD } from "./messages";
import {
  detailFinishingLabel,
  detailInitial,
  detailOrientationLabel,
  detailViewTypeLabel,
  detailStatusKey,
  formatArea,
  formatCount,
  formatFlag,
  formatFloor,
  formatHeight,
  formatPrice,
  formatPricePerM2,
  type Translate,
} from "./format";
import type { ApartmentDetail as ApartmentDetailData, ApartmentSimilarItem } from "./types";

export interface ApartmentDetailProps {
  detail: ApartmentDetailData;
  locale: Locale;
  /** Префикси роҳ (`/c/<slug>` ё холӣ). */
  prefix: string;
  t: Translate;
}

/** Як банди `<dl>`; қимати холӣ ТАМОМАН render намешавад. */
function Fact({ label, value }: { label: string; value: string }) {
  if (value === "") return null;
  return (
    <div className="apd-fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function SimilarCard({
  item,
  locale,
  prefix,
  t,
}: {
  item: ApartmentSimilarItem;
  locale: Locale;
  prefix: string;
  t: Translate;
}) {
  const href = `${prefix}${item.detail_path}`;
  const price =
    item.price === null || item.price === ""
      ? t(
          item.price_display && item.price_display.startsWith("public.apartments.")
            ? item.price_display
            : APD.priceHidden,
        )
      : formatPrice(locale, { ...item, currency: item.currency }, t);
  return (
    <li className="apd-similar-card">
      <article>
        {item.image ? (
          <img
            src={item.image}
            alt={item.image_alt || item.title}
            width={480}
            height={320}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <span className="apd-similar-placeholder" role="img" aria-label={t(APD.noImage)}>
            <span aria-hidden="true">{detailInitial(item.title)}</span>
          </span>
        )}
        <h3>
          <Link href={href}>{item.title}</Link>
        </h3>
        <p className="apd-similar-meta">
          {formatCount(item.rooms)}
          {item.total_area ? ` · ${formatArea(locale, item.total_area, t)}` : ""}
        </p>
        <p className="apd-similar-price">{price}</p>
      </article>
    </li>
  );
}

export function ApartmentDetail({ detail, locale, prefix, t }: ApartmentDetailProps) {
  const price = formatPrice(locale, detail, t);
  const pricePerM2 = formatPricePerM2(locale, detail, t);
  const statusLabel = detail.status === null ? "" : t(detailStatusKey(detail.status));

  return (
    <article className="apd-page" data-status={detail.status ?? "hidden"}>
      <nav className="apd-breadcrumbs" aria-label={t(APD.breadcrumb)}>
        <ol>
          <li>
            <Link href={`${prefix}${detail.catalog_path}`}>{t(APD.catalogTitle)}</Link>
          </li>
          {detail.breadcrumbs.map((crumb, index) => (
            <li key={crumb.path}>
              {index === detail.breadcrumbs.length - 1 ? (
                <span aria-current="page">{crumb.label}</span>
              ) : (
                <Link href={`${prefix}${crumb.path}`}>{crumb.label}</Link>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <header className="apd-header">
        <h1>{detail.title}</h1>
        <p className="apd-header-meta">
          {detail.number ? (
            <span className="apd-number">
              {t(APD.factUnitNumber)}: {detail.number}
            </span>
          ) : null}
          {statusLabel ? (
            <span className="apd-status" data-status={detail.status}>
              {statusLabel}
            </span>
          ) : null}
          {detail.is_featured ? (
            <span className="apd-featured">
              <span aria-hidden="true">★</span> {t(APD.featured)}
            </span>
          ) : null}
        </p>
        <p className="apd-price" data-hidden-price={detail.price === null ? "true" : "false"}>
          {price}
        </p>
        {pricePerM2 === "" ? null : <p className="apd-price-m2">{pricePerM2}</p>}
        <ShareButton title={detail.title} locale={locale} />
        {/*
          Ҳамон се амали корти каталог, бо ҲАМОН prop-ҳо. Идентификатор
          slug-и КАНОНИИ ҷавоб аст (`detail.slug`), на slug-и URL: агар меҳмон
          бо slug-и кӯҳна омада бошад, дар дилхоҳҳо бояд калиди ҷорӣ нигоҳ
          дошта шавад, вагарна саҳифаи `/favorites` онро дигар намеёфт.

          Компоненти клиентист — саҳифаи тафсилот серверӣ мемонад ва SSR-и
          пурраи мазмун (қарори SEO-и Phase 4.6) бетағйир аст.
        */}
        <ApartmentActions
          slug={detail.slug}
          title={detail.title}
          price={detail.price}
          currency={detail.currency}
          className="apd-actions"
          showLabels
        />
      </header>

      <Gallery images={detail.gallery} title={detail.title} locale={locale} />

      {detail.description ? (
        <section className="apd-overview" aria-labelledby="apd-overview-title">
          <h2 id="apd-overview-title" className="apd-section-title">
            {t(APD.overview)}
          </h2>
          <p>{detail.description}</p>
        </section>
      ) : null}

      <section className="apd-facts" aria-labelledby="apd-facts-title">
        <h2 id="apd-facts-title" className="apd-section-title">
          {t(APD.factsTitle)}
        </h2>
        <dl className="apd-fact-grid">
          <Fact label={t(APD.factRooms)} value={formatCount(detail.rooms)} />
          <Fact label={t(APD.factBedrooms)} value={formatCount(detail.bedrooms)} />
          <Fact label={t(APD.factBathrooms)} value={formatCount(detail.bathrooms)} />
          <Fact label={t(APD.factBalconies)} value={formatCount(detail.balconies)} />
          <Fact label={t(APD.factArea)} value={formatArea(locale, detail.total_area, t)} />
          <Fact label={t(APD.factLivingArea)} value={formatArea(locale, detail.living_area, t)} />
          <Fact label={t(APD.factKitchenArea)} value={formatArea(locale, detail.kitchen_area, t)} />
          <Fact
            label={t(APD.factBalconyArea)}
            value={formatArea(locale, detail.balcony_area, t)}
          />
          <Fact
            label={t(APD.factTerraceArea)}
            value={formatArea(locale, detail.terrace_area, t)}
          />
          <Fact
            label={t(APD.factCeilingHeight)}
            value={formatHeight(locale, detail.ceiling_height)}
          />
          <Fact label={t(APD.factFloor)} value={formatFloor(detail)} />
          <Fact label={t(APD.factUnitType)} value={detail.unit_type} />
          {/*
            Барчасп, на рамзи ХОМ: `detail.finishing`/`detail.orientation`
            кодҳои enum-и англисӣ мебошанд ва мустақиман дар `<dd>` баровардани
            онҳо ба меҳмони тоҷик «turnkey»/«south» нишон медод.
          */}
          <Fact label={t(APD.factFinishing)} value={detailFinishingLabel(detail, t)} />
          <Fact label={t(APD.factOrientation)} value={detailOrientationLabel(detail, t)} />
          <Fact label={t(APD.factViewType)} value={detailViewTypeLabel(detail)} />
          <Fact label={t(APD.factAvailableFrom)} value={detail.available_from ?? ""} />
          <Fact label={t(APD.factFurnished)} value={formatFlag(detail.is_furnished, t)} />
          <Fact label={t(APD.factCorner)} value={formatFlag(detail.is_corner, t)} />
          <Fact label={t(APD.factDuplex)} value={formatFlag(detail.is_duplex, t)} />
          <Fact label={t(APD.factAccessible)} value={formatFlag(detail.is_accessible, t)} />
        </dl>
      </section>

      {detail.features.length > 0 ? (
        <section className="apd-features" aria-labelledby="apd-features-title">
          <h2 id="apd-features-title" className="apd-section-title">
            {t(APD.features)}
          </h2>
          <ul>
            {detail.features.map((feature) => (
              <li key={feature.code}>
                {feature.name}
                {feature.value ? `: ${feature.value}` : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <FloorPlan plan={detail.floor_plan} title={detail.title} locale={locale} />

      {detail.project || detail.building ? (
        <section className="apd-parents" aria-labelledby="apd-parents-title">
          <h2 id="apd-parents-title" className="apd-section-title">
            {t(APD.parents)}
          </h2>
          {detail.project ? (
            <div className="apd-parent">
              <h3>{t(APD.project)}</h3>
              <p className="apd-parent-title">
                {detail.project.detail_path ? (
                  <Link href={`${prefix}${detail.project.detail_path}`}>
                    {detail.project.title}
                  </Link>
                ) : (
                  detail.project.title
                )}
              </p>
              {detail.project.summary ? <p>{detail.project.summary}</p> : null}
            </div>
          ) : null}
          {detail.building ? (
            <div className="apd-parent">
              <h3>{t(APD.building)}</h3>
              <p className="apd-parent-title">
                {detail.building.detail_path ? (
                  <Link href={`${prefix}${detail.building.detail_path}`}>
                    {detail.building.title}
                  </Link>
                ) : (
                  detail.building.title
                )}
              </p>
              {detail.building.summary ? <p>{detail.building.summary}</p> : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {detail.brochure ? (
        <section className="apd-brochure" aria-labelledby="apd-brochure-title">
          <h2 id="apd-brochure-title" className="apd-section-title">
            {t(APD.brochureTitle)}
          </h2>
          <p>
            {/* Файли берунӣ: `rel="noopener"` ҳатмист — ҳадаф `_blank` аст. */}
            <a
              className="pub-cta"
              href={detail.brochure.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t(APD.brochureDownload)}
              <span className="pub-visually-hidden"> — {detail.brochure.title}</span>
            </a>
          </p>
        </section>
      ) : null}

      <section className="apd-cta" aria-labelledby="apd-cta-title">
        <h2 id="apd-cta-title" className="apd-section-title">
          {t(APD.ctaTitle)}
        </h2>
        <p className="apd-cta-actions">
          <Link className="pub-cta" href={`${prefix}${detail.cta.contact_path}`}>
            {t(APD.ctaContact)}
          </Link>
          {detail.cta.phone ? (
            <a className="apd-cta-link" href={`tel:${detail.cta.phone}`}>
              {t(APD.ctaCall)}
            </a>
          ) : null}
          {detail.cta.email ? (
            <a className="apd-cta-link" href={`mailto:${detail.cta.email}`}>
              {t(APD.ctaEmail)}
            </a>
          ) : null}
        </p>
      </section>

      {/*
        Роҳи ВОҚЕИИ «меҳмон -> lead-и CRM» бо ҳамин квартира. Истиноди `/contact`
        боло ба endpoint-и ДИГАР меравад ва квартираро ҳамроҳ намебарад,
        бинобар ин он ҷойгузини дархости банд нест.

        Компоненти клиентист ва худаш ГЕЙТи `features.reservations`-ро мехонад
        (`useTenant`), бинобар ин саҳифаи серверӣ ҳеҷ prop-и нав намегирад ва
        SSR-и пурраи мазмун бетағйир мемонад.
      */}
      <ApartmentReservation apartment={detail.slug} />

      <section className="apd-similar" aria-labelledby="apd-similar-title">
        <h2 id="apd-similar-title" className="apd-section-title">
          {t(APD.similarTitle)}
        </h2>
        {detail.similar.length === 0 ? (
          <p>{t(APD.similarEmpty)}</p>
        ) : (
          <ul className="apd-similar-grid">
            {detail.similar.map((item) => (
              <SimilarCard
                key={item.public_id}
                item={item}
                locale={locale}
                prefix={prefix}
                t={t}
              />
            ))}
          </ul>
        )}
        <p className="apd-back">
          <Link href={`${prefix}${detail.catalog_path}`}>{t(APD.backToCatalog)}</Link>
        </p>
      </section>
    </article>
  );
}
