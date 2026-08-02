"use client";

// Корти як банди дилхоҳ.
//
// Корти каталог (`../apartments/ApartmentCard.tsx`) такрор карда НАМЕШАВАД:
// он файли agent-и дигар аст ва шакли дигари маълумотро интизор аст. Ин ҷо
// намуди фишурда — тасвир, ном, волидон, ду-се факт, нарх ва амалҳо.

import Link from "next/link";
import type { Locale } from "@buildhub/i18n";

import { CompareButton } from "../compare/CompareButton";

import { FavoriteButton } from "./FavoriteButton";
import {
  apartmentStatusGlyph,
  cardHeading,
  cardImageAlt,
  cardInitial,
  formatApartmentStatus,
  formatArea,
  formatPrice,
  formatPricePerM2,
  type Translate,
} from "./format";
import { FAV } from "./messages";
import type { PublicApartmentCard } from "./types";

export interface FavoriteCardProps {
  card: PublicApartmentCard;
  locale: Locale;
  /** Префикси роҳ (`/c/<slug>` ё холӣ). */
  prefix: string;
  t: Translate;
  /** Оё саҳифаи тафсилот вуҷуд дорад (Phase 4.6)? */
  detailEnabled?: boolean;
  /** Нишон додани тугмаи муқоиса. */
  compareEnabled?: boolean;
}

function Fact({ label, value }: { label: string; value: string }) {
  if (value === "") return null;
  return (
    <div className="fav-fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function FavoriteCard({
  card,
  locale,
  prefix,
  t,
  detailEnabled = false,
  compareEnabled = true,
}: FavoriteCardProps) {
  const heading = cardHeading(card);
  const titleId = `fav-title-${card.public_id}`;
  const detailHref =
    detailEnabled && card.detail_path !== "" ? `${prefix}${card.detail_path}` : null;
  const price = formatPrice(locale, card, t);
  const pricePerM2 = formatPricePerM2(locale, card, t);

  return (
    <article className="fav-card" aria-labelledby={titleId} data-apartment-id={card.slug}>
      <div className="fav-card-media">
        {card.image ? (
          <img
            src={card.image}
            alt={cardImageAlt(card)}
            width={640}
            height={480}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <span className="fav-card-placeholder" role="img" aria-label={t(FAV.cardNoImage)}>
            <span aria-hidden="true">{cardInitial(card)}</span>
          </span>
        )}
      </div>

      <div className="fav-card-body">
        <h3 id={titleId} className="fav-card-title">
          {detailHref ? <Link href={detailHref}>{heading}</Link> : heading}
        </h3>

        <p className="fav-card-parents">
          {card.project ? <span>{card.project.title}</span> : null}
          {card.project && card.building ? <span aria-hidden="true"> · </span> : null}
          {card.building ? <span>{card.building.title}</span> : null}
        </p>

        <p className="fav-card-status" data-status={card.status ?? "hidden"}>
          <span aria-hidden="true">{apartmentStatusGlyph(card.status)}</span>{" "}
          {formatApartmentStatus(card.status, t)}
        </p>

        <dl className="fav-card-facts">
          <Fact
            label={t(FAV.rowRooms)}
            value={card.rooms === null ? "" : String(card.rooms)}
          />
          <Fact label={t(FAV.rowTotalArea)} value={formatArea(locale, card.total_area, t)} />
          <Fact
            label={t(FAV.rowFloor)}
            value={card.floor?.label ?? (card.floor?.number == null ? "" : String(card.floor.number))}
          />
        </dl>

        <p className="fav-card-price" data-hidden-price={card.price === null ? "true" : "false"}>
          {price}
        </p>
        {pricePerM2 === "" ? null : <p className="fav-card-price-m2">{pricePerM2}</p>}

        <div className="fav-card-actions">
          <FavoriteButton apartmentId={card.slug} title={heading} t={t} showLabel />
          {compareEnabled ? (
            <CompareButton apartmentId={card.slug} title={heading} t={t} showLabel />
          ) : null}
          {detailHref ? (
            <Link className="pub-cta" href={detailHref}>
              {t(FAV.cardDetails)}
              <span className="pub-visually-hidden"> — {heading}</span>
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}
