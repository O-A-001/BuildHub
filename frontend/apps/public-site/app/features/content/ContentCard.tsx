// Корти як воҳиди мазмун дар рӯйхат (хабар, мақола, аксия, баннер).

import Link from "next/link";

import {
  cardHref,
  cardImageAlt,
  formatPublishedAt,
  isEndingSoon,
  type Translate,
} from "./format";
import { CNT } from "./messages";
import type { ContentCard as ContentCardData } from "./types";

export interface ContentCardProps {
  item: ContentCardData;
  locale: string;
  /** Префикси роҳи tenant (`/c/<slug>` ё холӣ). */
  prefix: string;
  t: Translate;
}

export function ContentCard({ item, locale, prefix, t }: ContentCardProps) {
  const href = cardHref(item, prefix);
  const published = formatPublishedAt(item.published_at, locale);
  const endingSoon = isEndingSoon(item.promo?.ends_at ?? null);

  return (
    <article className="cnt-card">
      {item.image ? (
        <div className="cnt-card-media">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.image} alt={cardImageAlt(item)} loading="lazy" />
        </div>
      ) : null}

      <div className="cnt-card-body">
        <div className="cnt-card-meta">
          {item.category ? (
            <span className="cnt-chip cnt-chip-category">
              <span className="pub-visually-hidden">{t(CNT.cardCategory)}: </span>
              {item.category.label}
            </span>
          ) : null}
          {item.is_featured ? (
            <span className="cnt-chip cnt-chip-featured">{t(CNT.featured)}</span>
          ) : null}
          {item.promo ? (
            <span className="cnt-chip cnt-chip-promo">
              {item.promo.badge || t(CNT.promoBadge)}
            </span>
          ) : null}
          {endingSoon ? (
            <span className="cnt-chip cnt-chip-urgent">{t(CNT.promoEndingSoon)}</span>
          ) : null}
        </div>

        <h3 className="cnt-card-title">
          {/* Корти бе route-и тафсилот (FAQ, баннер) ҲЕҶ ГОҲ пайванди мурда
              намесозад — он танҳо матн мемонад. */}
          {href ? <Link href={href}>{item.title}</Link> : item.title}
        </h3>

        {item.summary ? <p className="cnt-card-summary">{item.summary}</p> : null}

        <div className="cnt-card-footer">
          {published ? (
            <time dateTime={item.published_at ?? undefined} className="cnt-card-date">
              <span className="pub-visually-hidden">{t(CNT.published)}: </span>
              {published}
            </time>
          ) : null}
          {href ? (
            <Link href={href} className="cnt-card-more">
              {t(CNT.readMore)}
              <span className="pub-visually-hidden"> — {item.title}</span>
            </Link>
          ) : null}
          {!href && item.cta ? (
            <a
              className="cnt-card-more"
              href={item.cta.url}
              rel="noopener noreferrer nofollow"
              target="_blank"
            >
              {item.cta.label}
              <span className="pub-visually-hidden"> — {item.title}</span>
            </a>
          ) : null}
        </div>
      </div>
    </article>
  );
}
