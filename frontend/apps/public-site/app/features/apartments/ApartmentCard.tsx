import Link from "next/link";
import type { Locale } from "@buildhub/i18n";

import { ApartmentActions } from "../../components/ApartmentActions";
import {
  apartmentFeatureText,
  apartmentFinishingLabel,
  apartmentFloorText,
  apartmentOrientationLabel,
} from "./facets";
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
  const floorText = apartmentFloorText(item);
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
        {/*
          `status === null` маънои «профил ҳолатро нишон намедиҳад» дорад —
          дар ин ҳолат нишона тамоман render НАМЕШАВАД. Навиштани «Ҳолат
          нишон дода намешавад» рӯи корт шавқовар нест ва ҷои муфидро
          мегирад; худи набудани нишона аллакай ҳамон маъноро дорад.
        */}
        {item.status === null ? null : (
          <span className="apt-badge apt-status" data-status={item.status}>
            <span aria-hidden="true">{apartmentStatusGlyph(item.status)}</span> {statusLabel}
          </span>
        )}
      </div>

      <div className="apt-card-body">
        <h3 id={titleId} className="apt-card-title">
          {detailHref ? <Link href={detailHref}>{item.title}</Link> : item.title}
        </h3>

        {item.number ? (
          <p className="apt-card-number">
            {t(APT.cardUnitNumber)}: {item.number}
          </p>
        ) : null}

        <p className="apt-card-parents">
          {item.project ? <span className="apt-card-project">{item.project.title}</span> : null}
          {item.project && item.building ? <span aria-hidden="true"> · </span> : null}
          {item.building ? <span className="apt-card-building">{item.building.title}</span> : null}
        </p>

        <dl className="apt-card-facts">
          {/*
            Ададҳо ҳамеша меоянд (backend `IntegerField`-и ғайри-null медиҳад).
            Сифр маънои «нест» дорад ва банди беарзиш намесозад.
          */}
          <Fact label={t(APT.cardRooms)} value={item.rooms > 0 ? String(item.rooms) : ""} />
          <Fact
            label={t(APT.cardBedrooms)}
            value={item.bedrooms > 0 ? String(item.bedrooms) : ""}
          />
          <Fact
            label={t(APT.cardBathrooms)}
            value={item.bathrooms > 0 ? String(item.bathrooms) : ""}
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
          {/* `floor` ОБЪЕКТ аст — танҳо матни он ба DOM меравад. */}
          <Fact label={t(APT.cardFloor)} value={floorText} />
          <Fact
            label={t(APT.cardFinishing)}
            value={apartmentFinishingLabel(t, item.finishing, item.finishing_label)}
          />
          <Fact
            label={t(APT.cardOrientation)}
            value={apartmentOrientationLabel(t, item.orientation, item.orientation_label)}
          />
          <Fact
            label={t(APT.cardAvailableFrom)}
            value={item.available_from ?? ""}
          />
        </dl>

        {/*
          Хусусиятҳо РӮЙХАТИ ОБЪЕКТанд (`code`/`name`/`value_type`/`value`).
          `code` калиди устувори React аст — он дар доираи як объект ягона аст,
          бинобар ин index-и массив лозим нест.
        */}
        {item.features.length > 0 ? (
          <ul className="apt-card-features" aria-label={t(APT.cardFeatures)}>
            {item.features.map((feature) => (
              <li key={`${item.public_id}-feature-${feature.code}`}>
                {apartmentFeatureText(feature)}
              </li>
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

        {/*
          Амалҳои корбар (дилхоҳ, муқоиса, калкулятор). Идентификатор МАҲЗ
          `slug`-и корт аст — ҳамон калиде, ки саҳифаҳои `/favorites` ва
          `/compare` барои барқарорсозӣ ба API мефиристанд. `public_id` ҳеҷ
          гоҳ ба нигоҳдорӣ намеравад.

          Худи компонент гейти feature-ҳоро мекунад: агар ҳамаи се хомӯш
          бошанд, ҳеҷ чиз render намешавад ва тарҳи корт бетағйир мемонад.
        */}
        <ApartmentActions
          slug={item.slug}
          title={item.title}
          price={item.price}
          currency={item.currency}
          className="apt-card-actions"
        />
      </div>
    </article>
  );
}
