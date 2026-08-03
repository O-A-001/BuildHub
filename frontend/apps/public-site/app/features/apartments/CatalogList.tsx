import Link from "next/link";
import type { Locale } from "@buildhub/i18n";

import { apartmentFloorText } from "./facets";
import {
  apartmentStatusGlyph,
  apartmentStatusKey,
  formatApartmentArea,
  formatApartmentPrice,
  type Translate,
} from "./format";
import { APT } from "./messages";
import type { ApartmentCatalogItem } from "./types";

export interface CatalogListProps {
  items: ApartmentCatalogItem[];
  locale: Locale;
  prefix: string;
  t: Translate;
  detailEnabled?: boolean;
  /** Матни `<caption>` — ҷадвал ҳатман сарлавҳаи дастрас дорад. */
  caption: string;
}

/**
 * Намуди рӯйхат — ЯГОНА ҷадвали семантикӣ.
 *
 * Дар экрани хурд ҳамон ҷадвал бо CSS ба кортҳо табдил меёбад
 * (`data-label` -> `::before`), бинобар ин DOM дубора render намешавад ва
 * хонандаи экран ду нусхаи ҳамон маълумотро намебинад.
 */
export function CatalogList({
  items,
  locale,
  prefix,
  t,
  detailEnabled = false,
  caption,
}: CatalogListProps) {
  // `id`-и собит: ду сутун метавонанд матни якхела гиранд, вале `key`-и React
  // ва `data-label` бояд устувор бошанд.
  const columns = [
    { id: "number", label: t(APT.cardUnitNumber) },
    { id: "project", label: t(APT.tableProject) },
    { id: "rooms", label: t(APT.cardRooms) },
    { id: "area", label: t(APT.cardArea) },
    { id: "floor", label: t(APT.cardFloor) },
    { id: "price", label: t(APT.priceTotal) },
    { id: "status", label: t(APT.status) },
  ] as const;
  const headers = columns.map((column) => column.label);

  return (
    <div className="apt-list-scroll">
      <table className="apt-list">
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.id} scope="col">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const detailHref =
              detailEnabled && item.detail_path ? `${prefix}${item.detail_path}` : null;
            return (
              // Ҳамон банди `ApartmentCard`: сатри ҷадвал низ барои қабати
              // рӯйдодҳо (`lib/analytics.ts`) «корт» аст.
              <tr
                key={item.public_id}
                data-status={item.status}
                data-apartment-id={item.public_id}
              >
                <th scope="row" data-label={headers[0]}>
                  {/*
                    `number` вақте `show_unit_number=false` `null` аст — дар
                    ин ҳолат сарлавҳаи объект нишон дода мешавад, то сатр ҳеҷ
                    гоҳ бе номи дастрас намонад.
                  */}
                  {detailHref ? (
                    <Link href={detailHref}>{item.number ?? item.title}</Link>
                  ) : (
                    (item.number ?? item.title)
                  )}
                  {item.is_featured ? (
                    <span className="apt-badge apt-badge-featured">
                      <span aria-hidden="true">★</span> {t(APT.cardFeatured)}
                    </span>
                  ) : null}
                </th>
                <td data-label={headers[1]}>
                  {[item.project?.title, item.building?.title]
                    .filter((part): part is string => Boolean(part))
                    .join(" · ")}
                </td>
                <td data-label={headers[2]}>{item.rooms > 0 ? item.rooms : "—"}</td>
                <td data-label={headers[3]}>
                  {formatApartmentArea(locale, item.total_area, t) || "—"}
                </td>
                {/*
                  `floor` ОБЪЕКТ аст (`{identifier,label,number}`). Гузоштани
                  худи он ба JSX хатои «Objects are not valid as a React
                  child» медод ва тамоми рӯйхатро мешикаст.
                */}
                <td data-label={headers[4]}>{apartmentFloorText(item) || "—"}</td>
                <td data-label={headers[5]}>{formatApartmentPrice(locale, item, t)}</td>
                <td data-label={headers[6]}>
                  {item.status === null ? (
                    "—"
                  ) : (
                    <span className="apt-status" data-status={item.status}>
                      <span aria-hidden="true">{apartmentStatusGlyph(item.status)}</span>{" "}
                      {t(apartmentStatusKey(item.status))}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
