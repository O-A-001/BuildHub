// Алтернативаи РӮЙХАТИИ харита (талаби §4-и супориш).
//
// ИНВАРИАНТИ МАРКАЗӢ: ҳеҷ маълумот ТАНҲО дар харита нест. Ҳар маркер дар ин
// рӯйхат бо номи худ, суроғаи МАТНӢ, координати хондашаванда ва ҳамаи
// истинодҳо (тафсилот, харитаи беруна, роҳнамоӣ) ҳозир аст. Рӯйхат дар
// СЕРВЕР render мешавад, бинобар ин корбари бе JS, screen reader ва crawler
// маҳз ҳамон маълумотро мебинанд, ки харита нишон медиҳад.
//
// Ҳар банд элементи `<li>` бо сарлавҳаи худ аст ва навигатсияи клавиатурӣ бо
// Tab-и оддӣ кор мекунад — ҳеҷ ҳиллаи `tabindex` лозим нест.

import Link from "next/link";
import type { Locale } from "@buildhub/i18n";

import { formatCoordinates } from "./geo";
import { formatStartingPrice, isProjectLocation, markerKindKey } from "./format";
import { MAP, type Translate } from "./messages";
import type { MapLocation } from "./types";

export interface LocationListProps {
  locations: readonly MapLocation[];
  locale: Locale;
  /** Префикси роҳ (`/c/<slug>` ё холӣ). */
  prefix: string;
  t: Translate;
  /** Калиди маркери интихобшуда (барои ҳамоҳангӣ бо харита). */
  selectedKey?: string | null;
  /**
   * Интихоби маркер аз рӯйхат.
   *
   * Ихтиёрист: дар режими бе JS (ва дар render-и серверӣ) тугмаи «нишон
   * додан дар харита» умуман render НАМЕШАВАД — тугмаи корнакунанда аз
   * набудани тугма бадтар аст.
   */
  onSelect?: (key: string) => void;
}

/** Як банди фактӣ; қимати холӣ тамоман render намешавад. */
function Fact({ label, value }: { label: string; value: string }) {
  if (value === "") return null;
  return (
    <div className="pubmap-fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function LocationList({
  locations,
  locale,
  prefix,
  t,
  selectedKey = null,
  onSelect,
}: LocationListProps) {
  if (locations.length === 0) {
    return (
      <div className="pubmap-empty" role="status">
        <h3>{t(MAP.emptyTitle)}</h3>
        <p>{t(MAP.emptyText)}</p>
      </div>
    );
  }

  return (
    <ul className="pubmap-list" aria-label={t(MAP.a11yList)}>
      {locations.map((item) => {
        const titleId = `pubmap-item-${item.key.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
        const price = isProjectLocation(item) ? formatStartingPrice(locale, item) : "";
        return (
          <li
            key={item.key}
            className="pubmap-list-item"
            data-kind={item.kind}
            data-selected={selectedKey === item.key ? "true" : undefined}
          >
            <article aria-labelledby={titleId}>
              <p className="pubmap-kind">{t(markerKindKey(item))}</p>
              <h3 id={titleId}>{item.title}</h3>
              {item.address === "" ? null : <p className="pubmap-address">{item.address}</p>}

              <dl className="pubmap-facts">
                {isProjectLocation(item) ? (
                  <>
                    <Fact label={t(MAP.previewStatus)} value={item.status} />
                    <Fact
                      label={t(MAP.previewAvailableUnits)}
                      value={item.available_units > 0 ? String(item.available_units) : ""}
                    />
                    <Fact label={t(MAP.previewStartingPrice)} value={price} />
                  </>
                ) : (
                  <>
                    <Fact label={t(MAP.previewPhone)} value={item.phone ?? ""} />
                    <Fact label={t(MAP.previewEmail)} value={item.email ?? ""} />
                  </>
                )}
                <Fact
                  label={t(MAP.a11yCoordinates)}
                  value={formatCoordinates({ lat: item.lat, lng: item.lng })}
                />
              </dl>

              <div className="pubmap-actions">
                {isProjectLocation(item) ? (
                  <Link className="pub-cta" href={`${prefix}${item.detail_path}`}>
                    {t(MAP.actionDetails)}
                  </Link>
                ) : null}
                <a
                  href={item.map_url}
                  target="_blank"
                  // `noopener` ҳатмист: бе он саҳифаи беруна тавассути
                  // `window.opener` метавонад ин ҷадвалро иваз кунад.
                  rel="noopener noreferrer nofollow"
                >
                  {t(MAP.actionOpenExternal)}
                  <span className="pubmap-visually-hidden"> ({t(MAP.externalHint)})</span>
                </a>
                <a href={item.geo_uri}>{t(MAP.actionNavigate)}</a>
                {onSelect ? (
                  <button type="button" onClick={() => onSelect(item.key)}>
                    {t(MAP.actionShowOnMap)}
                  </button>
                ) : null}
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
