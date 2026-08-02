import Link from "next/link";
import type { Locale } from "@buildhub/i18n";

import {
  apartmentImageAlt,
  apartmentInitial,
  apartmentStatusGlyph,
  apartmentStatusKey,
  formatApartmentArea,
  formatApartmentPrice,
  formatApartmentPricePerM2,
  type Translate,
} from "./format";
import { APT } from "./messages";
import type { ApartmentCatalogItem } from "./types";

export interface ApartmentCardProps {
  item: ApartmentCatalogItem;
  locale: Locale;
  /** Префикси роҳ (`/c/<slug>` ё холӣ). */
  prefix: string;
  t: Translate;
  /**
   * Оё саҳифаи тафсилот вуҷуд дорад?
   *
   * Route-и тафсилот дар Phase 4.6 меояд. То он вақт корт ҲЕҶ ГОҲ ба роҳи
   * набуда истинод намедиҳад — ба ҷои он CTA ба саҳифаи тамос мебарад.
   */
  detailEnabled?: boolean;
}

/** Як банди фактӣ дар `<dl>` — қимати холӣ тамоман render намешавад. */
function Fact({ label, value }: { label: string; value: string }) {
  if (value === "") return null;
  return (
    <div className="apt-fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function ApartmentCard({
  item,
  locale,
  prefix,
  t,
  detailEnabled = false,
}: ApartmentCardProps) {
  const detailHref =
    detailEnabled && item.detail_path ? `${prefix}${item.detail_path}` : null;
  const contactHref = `${prefix}/${locale}/contact`;
  const statusLabel = t(apartmentStatusKey(item.status));
  const price = formatApartmentPrice(locale, item, t);
  const pricePerM2 = formatApartmentPricePerM2(locale, item, t);
  const titleId = `apt-title-${item.public_id}`;

  return (
    // `data-apartment-id` — ягона банди пайванди корт бо қабати рӯйдодҳо
    // (`lib/analytics.ts`): шунавандаи делегатсияшуда кортро маҳз аз рӯи ин
    // атрибут мешиносад, бинобар ин ба корт ҳеҷ prop-и analytics лозим нест.
    <article
      className="apt-card"
      aria-labelledby={titleId}
      data-status={item.status}
      data-apartment-id={item.public_id}
    >
      <div className="apt-card-media">
        {item.image ? (
          <img
            src={item.image}
            alt={apartmentImageAlt(item)}
            width={640}
            height={480}
            loading="lazy"
            decoding="async"
          />
        ) : (
          // Медиаи набуда: ҷойгузини устувор бо ҳамон таносуб — тӯр ҳангоми
          // боркунӣ ҷаҳиш намекунад.
          <span className="apt-card-placeholder" role="img" aria-label={t(APT.cardNoImage)}>
            <span aria-hidden="true">{apartmentInitial(item)}</span>
          </span>
        )}
        {item.is_featured ? (
          <span className="apt-badge apt-badge-featured">
            <span aria-hidden="true">★</span> {t(APT.cardFeatured)}
          </span>
        ) : null}
        <span className="apt-badge apt-status" data-status={item.status}>
          <span aria-hidden="true">{apartmentStatusGlyph(item.status)}</span> {statusLabel}
        </span>
      </div>

      <div className="apt-card-body">
        <h3 id={titleId} className="apt-card-title">
          {detailHref ? <Link href={detailHref}>{item.title}</Link> : item.title}
        </h3>

        {item.unit_number ? (
          <p className="apt-card-number">
            {t(APT.cardUnitNumber)}: {item.unit_number}
          </p>
        ) : null}

        <p className="apt-card-parents">
          {item.project ? <span className="apt-card-project">{item.project.title}</span> : null}
          {item.project && item.building ? <span aria-hidden="true"> · </span> : null}
          {item.building ? <span className="apt-card-building">{item.building.title}</span> : null}
        </p>

        <dl className="apt-card-facts">
          <Fact
            label={t(APT.cardRooms)}
            value={item.rooms === null ? "" : String(item.rooms)}
          />
          <Fact
            label={t(APT.cardBedrooms)}
            value={item.bedrooms === null ? "" : String(item.bedrooms)}
          />
          <Fact
            label={t(APT.cardBathrooms)}
            value={item.bathrooms === null ? "" : String(item.bathrooms)}
          />
          <Fact
            label={t(APT.cardArea)}
            value={formatApartmentArea(locale, item.total_area, t)}
          />
          <Fact
            label={t(APT.cardLivingArea)}
            value={formatApartmentArea(locale, item.living_area, t)}
          />
          <Fact
            label={t(APT.cardKitchenArea)}
            value={formatApartmentArea(locale, item.kitchen_area, t)}
          />
          <Fact
            label={t(APT.cardFloor)}
            value={item.floor_label ?? (item.floor === null ? "" : String(item.floor))}
          />
          <Fact
            label={t(APT.cardFinishing)}
            value={item.finishing_label ?? item.finishing ?? ""}
          />
          <Fact
            label={t(APT.cardOrientation)}
            value={item.orientation_label ?? item.orientation ?? ""}
          />
          <Fact
            label={t(APT.cardAvailableFrom)}
            value={item.available_from ?? ""}
          />
        </dl>

        {item.feature_labels.length > 0 ? (
          <ul className="apt-card-features" aria-label={t(APT.cardFeatures)}>
            {item.feature_labels.map((label, index) => (
              <li key={`${item.public_id}-feature-${item.features[index] ?? index}`}>{label}</li>
            ))}
          </ul>
        ) : null}

        <p className="apt-card-price" data-hidden-price={item.price === null ? "true" : "false"}>
          {price}
        </p>
        {pricePerM2 === "" ? null : <p className="apt-card-price-m2">{pricePerM2}</p>}

        <p className="apt-card-cta">
          <Link
            className="pub-cta"
            href={detailHref ?? contactHref}
            data-analytics-event={detailHref ? "apartment_detail_click" : "apartment_contact_click"}
          >
            {detailHref
              ? t(APT.cardDetails)
              : t(APT.cardContact)}
            <span className="pub-visually-hidden"> — {item.title}</span>
          </Link>
        </p>
      </div>
    </article>
  );
}
