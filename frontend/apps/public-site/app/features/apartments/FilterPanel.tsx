"use client";

// Панели филтр барои экрани калон: ҳамеша дар саҳифа, филтрҳо ФАВРАН
// татбиқ мешаванд (URL манбаи ҳақиқат аст, тугмаи «Нишон додан» лозим нест).
// Тугмаи «Тоза кардан» ҳамаи филтрҳоро мебарорад, вале тартиб ва намуди
// намоишро нигоҳ медорад.

import { APT } from "./messages";
import { FilterFields } from "./FilterFields";
import type { Translate } from "./format";
import type { ApartmentFilterOptions, ApartmentQuery } from "./types";

export interface FilterPanelProps {
  query: ApartmentQuery;
  options: ApartmentFilterOptions | null;
  t: Translate;
  onChange: (patch: Partial<ApartmentQuery>) => void;
  onClear: () => void;
  hasActiveFilters: boolean;
}

export function FilterPanel({
  query,
  options,
  t,
  onChange,
  onClear,
  hasActiveFilters,
}: FilterPanelProps) {
  return (
    <form
      className="apt-filter-panel"
      aria-label={t(APT.filtersTitle)}
      // Филтрҳо фавран татбиқ мешаванд; submit-и модарзод (Enter дар input)
      // набояд саҳифаро аз нав бор кунад.
      onSubmit={(event) => event.preventDefault()}
    >
      <h2 className="apt-filter-title">{t(APT.filtersTitle)}</h2>
      <FilterFields
        query={query}
        options={options}
        t={t}
        onChange={onChange}
        idPrefix="apt-panel"
      />
      <button type="button" className="apt-filter-clear" onClick={onClear} disabled={!hasActiveFilters}>
        {t(APT.clearAll)}
      </button>
    </form>
  );
}
