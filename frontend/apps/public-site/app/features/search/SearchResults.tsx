"use client";

// Натиҷаҳои ҷустуҷӯ — гурӯҳбандишуда аз рӯи навъ.
//
// Ҳар блок сарлавҳаи худ ва шумораи УМУМИИ худро дорад (на танҳо шумораи
// сатрҳои саҳифаи ҷорӣ) — вагарна корбар намедонист, ки боз чанд натиҷа ҳаст.
//
// Ҳар натиҷа истиноди ВОҚЕӢ (`<a href>`) аст: клики миёна ва «кушодан дар
// варақаи нав» кор мекунад ва crawler роҳро мебинад. Backend кафолат медиҳад,
// ки `url` ҳамеша ба route-и МАВҶУД ишора мекунад.

import { SEARCH, KNOWN_SECTION_TYPES, searchGroupKey, searchSectionKey, searchStatusKey } from "./messages";
import { formatNumeric, nonEmpty, type Translate } from "./format";
import type { SearchGroup, SearchResultItem } from "./types";

/** Тартиби намоиши майдонҳои `meta` барои ҳар навъ. */
const META_ORDER: Record<string, readonly string[]> = {
  projects: ["city", "status"],
  buildings: ["project", "city"],
  apartments: ["project", "building", "rooms", "area", "price", "status"],
  content: ["section"],
};

const META_LABELS: Record<string, string> = {
  city: SEARCH.metaCity,
  status: SEARCH.metaStatus,
  project: SEARCH.metaProject,
  building: SEARCH.metaBuilding,
  rooms: SEARCH.metaRooms,
  area: SEARCH.metaArea,
  price: SEARCH.metaPrice,
  section: SEARCH.metaSection,
};

/**
 * Матни намоиши як майдони `meta`.
 *
 * `null` маънои «нишон дода нашавад» — сатри холии backend маънои «пинҳон ё
 * нест» дорад ва набояд ҳамчун «—» ба экран барояд.
 */
function metaText(
  item: SearchResultItem,
  field: string,
  t: Translate,
  locale: string,
): string | null {
  const raw = nonEmpty(item.meta[field]);
  if (field === "status") {
    // Enum-и хом ҳеҷ гоҳ ба экран намебарояд.
    return raw ? t(searchStatusKey(raw)) : null;
  }
  if (field === "section") {
    return raw ? t(searchSectionKey(raw, KNOWN_SECTION_TYPES)) : null;
  }
  if (field === "price") {
    if (raw) {
      const currency = nonEmpty(item.meta.currency);
      return currency ? `${formatNumeric(raw, locale)} ${currency}` : formatNumeric(raw, locale);
    }
    // Нарх пинҳон ё «бо дархост» — backend КАЛИДИ i18n медиҳад, на матн.
    const display = nonEmpty(item.meta.price_display);
    return display ? t(display) : null;
  }
  if (field === "area") return raw ? formatNumeric(raw, locale) : null;
  return raw;
}

export interface SearchResultCardProps {
  item: SearchResultItem;
  prefix: string;
  t: Translate;
  locale: string;
}

export function SearchResultCard({ item, prefix, t, locale }: SearchResultCardProps) {
  const rows = (META_ORDER[item.type] ?? [])
    .map((field) => ({ field, text: metaText(item, field, t, locale) }))
    .filter((row): row is { field: string; text: string } => row.text !== null);

  return (
    <article className="search-card" data-type={item.type}>
      <a className="search-card-link" href={`${prefix}${item.url}`}>
        <span className="search-card-title">{item.title}</span>
      </a>
      {item.subtitle !== "" ? <p className="search-card-subtitle">{item.subtitle}</p> : null}
      {rows.length > 0 ? (
        <dl className="search-card-meta">
          {rows.map((row) => (
            <div key={row.field}>
              <dt>{t(META_LABELS[row.field] ?? SEARCH.metaSection)}</dt>
              <dd>{row.text}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </article>
  );
}

export interface SearchResultsProps {
  groups: readonly SearchGroup[];
  prefix: string;
  locale: string;
  t: Translate;
}

export function SearchResults({ groups, prefix, locale, t }: SearchResultsProps) {
  const visible = groups.filter((group) => group.results.length > 0);
  return (
    <div className="search-results">
      {visible.map((group) => (
        <section key={group.type} className="search-group" aria-labelledby={`grp-${group.type}`}>
          <h2 id={`grp-${group.type}`} className="search-group-title">
            {t(searchGroupKey(group.type))}
            <span className="search-group-count"> ({group.count})</span>
          </h2>
          <ul className="search-group-list">
            {group.results.map((item) => (
              <li key={`${item.type}:${item.public_id}`}>
                <SearchResultCard item={item} prefix={prefix} t={t} locale={locale} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
