"use client";

// Майдонҳои филтри ҷустуҷӯ.
//
// ЯГОНА нусхаи майдонҳо: ҳам панели рӯимизӣ ва ҳам drawer-и мобилӣ ҳамин
// компонентро истифода мебаранд. Ду нусхаи ҷудогона ҳатман аз ҳам дур мешуданд
// ва як филтр дар мобилӣ кор намекард.
//
// Филтрҳо ФАВРАН татбиқ мешаванд (ҳар тағйир ба URL меравад) — «Татбиқ»-и
// алоҳида вуҷуд надорад, ба ҷуз тугмаи пӯшидани drawer.

import { SEARCH, searchGroupKey, searchStatusKey } from "./messages";
import type { Translate } from "./format";
import { SEARCH_STATUSES, SEARCH_TYPES, type SearchQuery, type SearchType } from "./types";

const ROOM_TOKENS = ["1", "2", "3", "4+"] as const;

export interface SearchFilterFieldsProps {
  query: SearchQuery;
  /** Валютаҳои воқеии tenant (аз ҷавоби охирин). */
  currencies: readonly string[];
  t: Translate;
  onChange: (patch: Partial<SearchQuery>) => void;
  /** Префикси `id` — ду нусхаи майдонҳо набояд ҳамон `id`-ро дошта бошанд. */
  idPrefix: string;
}

function toggle<T extends string>(values: readonly T[], value: T): T[] {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];
}

export function SearchFilterFields({
  query,
  currencies,
  t,
  onChange,
  idPrefix,
}: SearchFilterFieldsProps) {
  const currencyRequired =
    currencies.length > 1 &&
    query.currency === "" &&
    (query.min_price !== "" || query.max_price !== "");

  return (
    <div className="search-filters-fields">
      <fieldset className="search-filters-group">
        <legend>{t(SEARCH.types)}</legend>
        {SEARCH_TYPES.map((type) => (
          <label key={type} htmlFor={`${idPrefix}-type-${type}`}>
            <input
              id={`${idPrefix}-type-${type}`}
              type="checkbox"
              checked={query.types.includes(type)}
              onChange={() =>
                onChange({ types: toggle<SearchType>(query.types, type).sort() })
              }
            />
            <span>{t(searchGroupKey(type))}</span>
          </label>
        ))}
      </fieldset>

      <div className="search-filters-group">
        <label htmlFor={`${idPrefix}-city`}>{t(SEARCH.city)}</label>
        <input
          id={`${idPrefix}-city`}
          type="text"
          value={query.city}
          onChange={(event) => onChange({ city: event.target.value })}
        />
      </div>

      <div className="search-filters-group">
        <label htmlFor={`${idPrefix}-project`}>{t(SEARCH.project)}</label>
        <input
          id={`${idPrefix}-project`}
          type="text"
          value={query.project}
          onChange={(event) => onChange({ project: event.target.value })}
        />
      </div>

      <fieldset className="search-filters-group">
        <legend>{t(SEARCH.rooms)}</legend>
        {ROOM_TOKENS.map((token) => (
          <label key={token} htmlFor={`${idPrefix}-rooms-${token}`}>
            <input
              id={`${idPrefix}-rooms-${token}`}
              type="checkbox"
              checked={query.rooms.includes(token)}
              onChange={() => onChange({ rooms: toggle(query.rooms, token) })}
            />
            <span>{token}</span>
          </label>
        ))}
      </fieldset>

      <fieldset className="search-filters-group">
        <legend>{t(SEARCH.status)}</legend>
        {SEARCH_STATUSES.map((status) => (
          <label key={status} htmlFor={`${idPrefix}-status-${status}`}>
            <input
              id={`${idPrefix}-status-${status}`}
              type="checkbox"
              checked={query.status.includes(status)}
              onChange={() => onChange({ status: toggle(query.status, status) })}
            />
            <span>{t(searchStatusKey(status))}</span>
          </label>
        ))}
      </fieldset>

      <fieldset className="search-filters-group">
        <legend>{t(SEARCH.area)}</legend>
        <label className="pub-visually-hidden" htmlFor={`${idPrefix}-min-area`}>
          {`${t(SEARCH.area)} — ${t(SEARCH.from)}`}
        </label>
        <input
          id={`${idPrefix}-min-area`}
          type="number"
          min="0"
          inputMode="decimal"
          placeholder={t(SEARCH.from)}
          value={query.min_area}
          onChange={(event) => onChange({ min_area: event.target.value })}
        />
        <label className="pub-visually-hidden" htmlFor={`${idPrefix}-max-area`}>
          {`${t(SEARCH.area)} — ${t(SEARCH.to)}`}
        </label>
        <input
          id={`${idPrefix}-max-area`}
          type="number"
          min="0"
          inputMode="decimal"
          placeholder={t(SEARCH.to)}
          value={query.max_area}
          onChange={(event) => onChange({ max_area: event.target.value })}
        />
      </fieldset>

      <fieldset className="search-filters-group">
        <legend>{t(SEARCH.price)}</legend>
        <label className="pub-visually-hidden" htmlFor={`${idPrefix}-min-price`}>
          {`${t(SEARCH.price)} — ${t(SEARCH.from)}`}
        </label>
        <input
          id={`${idPrefix}-min-price`}
          type="number"
          min="0"
          inputMode="decimal"
          placeholder={t(SEARCH.from)}
          value={query.min_price}
          onChange={(event) => onChange({ min_price: event.target.value })}
        />
        <label className="pub-visually-hidden" htmlFor={`${idPrefix}-max-price`}>
          {`${t(SEARCH.price)} — ${t(SEARCH.to)}`}
        </label>
        <input
          id={`${idPrefix}-max-price`}
          type="number"
          min="0"
          inputMode="decimal"
          placeholder={t(SEARCH.to)}
          value={query.max_price}
          onChange={(event) => onChange({ max_price: event.target.value })}
        />
        {currencies.length > 1 ? (
          <>
            <label htmlFor={`${idPrefix}-currency`}>{t(SEARCH.currency)}</label>
            <select
              id={`${idPrefix}-currency`}
              value={query.currency}
              onChange={(event) => onChange({ currency: event.target.value })}
            >
              <option value="">{t(SEARCH.any)}</option>
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </>
        ) : null}
        {/* Табдили валюта ҲЕҶ ГОҲ иҷро намешавад, бинобар ин филтри нарх бе
            валюта дар tenant-и дуволюта маъно надорад — ба ҷои экрани хато
            корбар хоҳиши интихоби валютаро мебинад. */}
        {currencyRequired ? (
          <p className="search-filters-note" role="status">
            {t(SEARCH.currencyRequired)}
          </p>
        ) : null}
      </fieldset>
    </div>
  );
}
