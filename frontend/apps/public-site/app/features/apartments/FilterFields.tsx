"use client";

// Майдонҳои филтр — ЯГОНА манбаи мантиқ ҳам барои панели desktop ва ҳам
// барои drawer-и мобилӣ. Дубора навиштани ҳамон майдонҳо ду мантиқи каҷ
// месохт, бинобар ин ҳарду танҳо лифофаи ҳамин компонент мебошанд.
//
// Ҳар гурӯҳ `fieldset`+`legend` дорад (талаби дастрасӣ), ҳар input label-и
// худро дорад, ва вобастагии лоиҳа -> бино -> ошёна ҳам дар DOM (ғайрифаъол
// шудани select) ва ҳам дар ҳолат (тоза шудани фарзанд) татбиқ мешавад.

import {
  apartmentCurrencies,
  buildingFacets,
  featureFacets,
  finishingFacets,
  floorFacets,
  numberFacets,
  orientationFacets,
  projectFacets,
  statusFacets,
  unitTypeFacets,
  type ApartmentFacetOption,
} from "./facets";
import { APT } from "./messages";
import { apartmentPriceCurrencyMissing } from "./query";
import type { Translate } from "./format";
import type { ApartmentFilterOptions, ApartmentQuery } from "./types";

export interface FilterFieldsProps {
  query: ApartmentQuery;
  options: ApartmentFilterOptions | null;
  t: Translate;
  onChange: (patch: Partial<ApartmentQuery>) => void;
  /** Префикси `id`, то панель ва drawer id-ҳои такрорӣ насозанд. */
  idPrefix: string;
}

function toggleValue(current: string[], value: string, checked: boolean): string[] {
  return checked ? [...current, value] : current.filter((item) => item !== value);
}

function CheckboxGroup({
  legend,
  name,
  idPrefix,
  options,
  selected,
  onToggle,
}: {
  legend: string;
  name: string;
  idPrefix: string;
  options: ApartmentFacetOption[];
  selected: string[];
  onToggle: (value: string, checked: boolean) => void;
}) {
  if (options.length === 0) return null;
  return (
    <fieldset className="apt-filter-group">
      <legend>{legend}</legend>
      <div className="apt-filter-options">
        {options.map((option) => {
          const id = `${idPrefix}-${name}-${option.value}`;
          return (
            <div key={option.value} className="apt-filter-option">
              <input
                id={id}
                type="checkbox"
                name={name}
                value={option.value}
                checked={selected.includes(option.value)}
                onChange={(event) => onToggle(option.value, event.currentTarget.checked)}
              />
              <label htmlFor={id}>
                {option.label}
                <span className="apt-facet-count"> ({option.count})</span>
              </label>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

export function FilterFields({
  query,
  options,
  t,
  onChange,
  idPrefix,
}: FilterFieldsProps) {
  // Занҷири вобастагӣ АЗ ХОЛАТИ ФИЛТР меояд, на аз он ки метадода расидааст:
  // вагарна ҳангоми боркунии рӯйхати нави биноҳо select лаҳзае «мемурд» ва
  // фокуси корбар гум мешуд.
  const projects = projectFacets(options);
  const buildings = buildingFacets(options, query.project);
  const floors = floorFacets(options, query.building);
  const currencies = apartmentCurrencies(options);
  const currencyMissing = apartmentPriceCurrencyMissing(query, currencies);
  const currencyHintId = `${idPrefix}-currency-hint`;
  const allLabel = t(APT.any);

  return (
    <div className="apt-filter-fields">
      <div className="apt-filter-row">
        <label htmlFor={`${idPrefix}-search`}>{t(APT.search)}</label>
        <input
          id={`${idPrefix}-search`}
          type="search"
          name="search"
          maxLength={100}
          value={query.search}
          placeholder={t(APT.searchPlaceholder)}
          onChange={(event) => onChange({ search: event.currentTarget.value })}
        />
      </div>

      <fieldset className="apt-filter-group">
        <legend>{t(APT.location)}</legend>

        <div className="apt-filter-row">
          <label htmlFor={`${idPrefix}-project`}>{t(APT.project)}</label>
          <select
            id={`${idPrefix}-project`}
            name="project"
            value={query.project}
            onChange={(event) => onChange({ project: event.currentTarget.value })}
          >
            <option value="">{allLabel}</option>
            {projects.map((project) => (
              <option key={project.value} value={project.value}>
                {project.label} ({project.count})
              </option>
            ))}
          </select>
        </div>

        <div className="apt-filter-row">
          <label htmlFor={`${idPrefix}-building`}>{t(APT.building)}</label>
          <select
            id={`${idPrefix}-building`}
            name="building"
            value={query.building}
            disabled={query.project === ""}
            onChange={(event) => onChange({ building: event.currentTarget.value })}
          >
            <option value="">{allLabel}</option>
            {buildings.map((building) => (
              <option key={building.value} value={building.value}>
                {building.label} ({building.count})
              </option>
            ))}
          </select>
        </div>

        <div className="apt-filter-row">
          <label htmlFor={`${idPrefix}-floor`}>{t(APT.floor)}</label>
          <select
            id={`${idPrefix}-floor`}
            name="floor"
            value={query.floor}
            disabled={query.building === ""}
            onChange={(event) => onChange({ floor: event.currentTarget.value })}
          >
            <option value="">{allLabel}</option>
            {floors.map((floor) => (
              <option key={floor.value} value={floor.value}>
                {floor.label} ({floor.count})
              </option>
            ))}
          </select>
        </div>

        <div className="apt-filter-row">
          <label htmlFor={`${idPrefix}-unit-type`}>{t(APT.unitType)}</label>
          <select
            id={`${idPrefix}-unit-type`}
            name="unit_type"
            value={query.unit_type}
            onChange={(event) => onChange({ unit_type: event.currentTarget.value })}
          >
            <option value="">{allLabel}</option>
            {unitTypeFacets(options).map((unitType) => (
              <option key={unitType.value} value={unitType.value}>
                {unitType.label} ({unitType.count})
              </option>
            ))}
          </select>
        </div>
      </fieldset>

      <CheckboxGroup
        legend={t(APT.rooms)}
        name="rooms"
        idPrefix={idPrefix}
        options={numberFacets(options?.rooms)}
        selected={query.rooms}
        onToggle={(value, checked) => onChange({ rooms: toggleValue(query.rooms, value, checked) })}
      />

      <CheckboxGroup
        legend={t(APT.bedrooms)}
        name="bedrooms"
        idPrefix={idPrefix}
        options={numberFacets(options?.bedrooms)}
        selected={query.bedrooms}
        onToggle={(value, checked) =>
          onChange({ bedrooms: toggleValue(query.bedrooms, value, checked) })
        }
      />

      <fieldset className="apt-filter-group">
        <legend>{t(APT.area)}</legend>
        <div className="apt-filter-range">
          <div className="apt-filter-row">
            <label htmlFor={`${idPrefix}-min-area`}>{t(APT.from)}</label>
            <input
              id={`${idPrefix}-min-area`}
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              name="min_area"
              value={query.min_area}
              placeholder={options?.area.min ?? ""}
              onChange={(event) => onChange({ min_area: event.currentTarget.value })}
            />
          </div>
          <div className="apt-filter-row">
            <label htmlFor={`${idPrefix}-max-area`}>{t(APT.to)}</label>
            <input
              id={`${idPrefix}-max-area`}
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              name="max_area"
              value={query.max_area}
              placeholder={options?.area.max ?? ""}
              onChange={(event) => onChange({ max_area: event.currentTarget.value })}
            />
          </div>
        </div>
      </fieldset>

      <fieldset className="apt-filter-group">
        <legend>{t(APT.price)}</legend>
        <div className="apt-filter-range">
          <div className="apt-filter-row">
            <label htmlFor={`${idPrefix}-min-price`}>
              {t(APT.from)}
            </label>
            <input
              id={`${idPrefix}-min-price`}
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              name="min_price"
              value={query.min_price}
              placeholder={options?.price.min ?? ""}
              aria-invalid={currencyMissing || undefined}
              aria-describedby={currencyMissing ? currencyHintId : undefined}
              onChange={(event) => onChange({ min_price: event.currentTarget.value })}
            />
          </div>
          <div className="apt-filter-row">
            <label htmlFor={`${idPrefix}-max-price`}>
              {t(APT.to)}
            </label>
            <input
              id={`${idPrefix}-max-price`}
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              name="max_price"
              value={query.max_price}
              placeholder={options?.price.max ?? ""}
              aria-invalid={currencyMissing || undefined}
              aria-describedby={currencyMissing ? currencyHintId : undefined}
              onChange={(event) => onChange({ max_price: event.currentTarget.value })}
            />
          </div>
          {currencies.length > 1 ? (
            <div className="apt-filter-row">
              <label htmlFor={`${idPrefix}-currency`}>
                {t(APT.currency)}
              </label>
              <select
                id={`${idPrefix}-currency`}
                name="currency"
                value={query.currency}
                onChange={(event) => onChange({ currency: event.currentTarget.value })}
              >
                <option value="">{allLabel}</option>
                {currencies.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
        {currencyMissing ? (
          <p id={currencyHintId} className="apt-filter-hint" role="note">
            {t(APT.currencyRequired)}
          </p>
        ) : null}
      </fieldset>

      <CheckboxGroup
        legend={t(APT.status)}
        name="status"
        idPrefix={idPrefix}
        options={statusFacets(options, t)}
        selected={query.status}
        onToggle={(value, checked) =>
          onChange({ status: toggleValue(query.status, value, checked) })
        }
      />

      <CheckboxGroup
        legend={t(APT.finishing)}
        name="finishing"
        idPrefix={idPrefix}
        options={finishingFacets(options, t)}
        selected={query.finishing}
        onToggle={(value, checked) =>
          onChange({ finishing: toggleValue(query.finishing, value, checked) })
        }
      />

      <CheckboxGroup
        legend={t(APT.orientation)}
        name="orientation"
        idPrefix={idPrefix}
        options={orientationFacets(options, t)}
        selected={query.orientation}
        onToggle={(value, checked) =>
          onChange({ orientation: toggleValue(query.orientation, value, checked) })
        }
      />

      <CheckboxGroup
        legend={t(APT.features)}
        name="features"
        idPrefix={idPrefix}
        options={featureFacets(options)}
        selected={query.features}
        onToggle={(value, checked) =>
          onChange({ features: toggleValue(query.features, value, checked) })
        }
      />

      <div className="apt-filter-row">
        <label htmlFor={`${idPrefix}-available-from`}>
          {t(APT.availableFrom)}
        </label>
        <input
          id={`${idPrefix}-available-from`}
          type="date"
          name="available_from"
          value={query.available_from}
          onChange={(event) => onChange({ available_from: event.currentTarget.value })}
        />
      </div>
    </div>
  );
}
