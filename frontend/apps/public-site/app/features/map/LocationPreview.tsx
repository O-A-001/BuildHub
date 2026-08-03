"use client";

// Корти пешнамоиши маркери интихобшуда.
//
// ДУ ҲОЛАТ, ЯК КОМПОНЕНТ:
//   * экрани васеъ — панели паҳлуӣ (`role="region"`): модалӣ кардани он хато
//     мебуд, зеро харита ва рӯйхат ҳамзамон дида мешаванд;
//   * экрани хурд — bottom sheet-и МОДАЛӢ (`role="dialog"`, `aria-modal`,
//     доми фокус, Esc, қулфи скролл, баргардонидани фокус). Дар мобилӣ варақ
//     воқеан тамоми экранро мепӯшонад, бинобар ин ҳама чизи дигар бояд аз
//     навигатсия хориҷ шавад.
//
// Ҳеҷ маълумоти ЯГОНА ин ҷо нест: ҳамаи ҳамин майдонҳо дар рӯйхати доимӣ низ
// ҳастанд — корт танҳо миёнбури интихоби ҷорист.

import Link from "next/link";
import type { Locale } from "@buildhub/i18n";

import { formatCoordinates } from "./geo";
import { formatStartingPrice, isProjectLocation, markerKindKey } from "./format";
import { useFocusTrap } from "./hooks";
import { MAP, type Translate } from "./messages";
import type { MapLocation } from "./types";

export interface LocationPreviewProps {
  items: readonly MapLocation[];
  locale: Locale;
  prefix: string;
  t: Translate;
  onClose: () => void;
  /** Дар экрани хурд — bottom sheet-и модалӣ. */
  modal: boolean;
}

function Row({ label, value }: { label: string; value: string }) {
  if (value === "") return null;
  return (
    <div className="pubmap-fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function LocationPreview({
  items,
  locale,
  prefix,
  t,
  onClose,
  modal,
}: LocationPreviewProps) {
  const containerRef = useFocusTrap<HTMLDivElement>({ active: modal, onClose });
  if (items.length === 0) return null;

  const titleId = "pubmap-preview-title";
  const container = (
    <div
      className="pubmap-preview"
      ref={containerRef}
      {...(modal
        ? { role: "dialog" as const, "aria-modal": true, "aria-labelledby": titleId }
        : { role: "region" as const, "aria-labelledby": titleId })}
    >
      <div className="pubmap-preview-header">
        <h2 id={titleId}>{t(MAP.previewTitle)}</h2>
        <button type="button" className="pubmap-preview-close" onClick={onClose}>
          {t(MAP.previewClose)}
        </button>
      </div>

      <ul className="pubmap-preview-body">
        {items.map((item) => {
          const price = isProjectLocation(item) ? formatStartingPrice(locale, item) : "";
          return (
            <li key={item.key} className="pubmap-preview-item" data-kind={item.kind}>
              {isProjectLocation(item) && item.image ? (
                <img
                  className="pubmap-preview-image"
                  src={item.image}
                  alt={item.image_alt}
                  width={480}
                  height={300}
                  loading="lazy"
                  decoding="async"
                />
              ) : null}
              <p className="pubmap-kind">{t(markerKindKey(item))}</p>
              <h3>{item.title}</h3>
              {item.address === "" ? null : <p className="pubmap-address">{item.address}</p>}
              {isProjectLocation(item) && item.short_description !== "" ? (
                <p className="pubmap-summary">{item.short_description}</p>
              ) : null}

              <dl className="pubmap-facts">
                {isProjectLocation(item) ? (
                  <>
                    <Row label={t(MAP.previewStatus)} value={item.status} />
                    <Row
                      label={t(MAP.previewAvailableUnits)}
                      value={item.available_units > 0 ? String(item.available_units) : ""}
                    />
                    <Row label={t(MAP.previewStartingPrice)} value={price} />
                  </>
                ) : (
                  <>
                    <Row label={t(MAP.previewPhone)} value={item.phone ?? ""} />
                    <Row label={t(MAP.previewEmail)} value={item.email ?? ""} />
                  </>
                )}
                <Row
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
                <a href={item.map_url} target="_blank" rel="noopener noreferrer nofollow">
                  {t(MAP.actionOpenExternal)}
                  <span className="pubmap-visually-hidden"> ({t(MAP.externalHint)})</span>
                </a>
                <a href={item.geo_uri}>{t(MAP.actionNavigate)}</a>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );

  if (!modal) return container;

  return (
    <div className="pubmap-sheet-root">
      {/* Пасзамина: клик берун аз варақ онро мебандад. */}
      <div className="pubmap-sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="pubmap-sheet">{container}</div>
    </div>
  );
}
