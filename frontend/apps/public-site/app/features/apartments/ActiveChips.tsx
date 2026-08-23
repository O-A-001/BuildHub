"use client";

// «Чип»-ҳои филтри фаъол: корбар ҳамеша мебинад, ки кадом филтрҳо кор
// мекунанд ва метавонад ҳар кадомро як клик хориҷ кунад.
//
// Матни чип аз метадодаи филтрҳо гирифта мешавад (label-и локализатсияшуда),
// на аз коди хом — вагарна корбар `finishing=turnkey`-ро медид.

import { IconClose } from "../../components/icons";
import { apartmentFilterValueLabel } from "./facets";
import { APT } from "./messages";
import type { ApartmentChip } from "./query";
import type { Translate } from "./format";
import type { ApartmentFilterOptions, ApartmentQuery } from "./types";

export interface ActiveChipsProps {
  chips: ApartmentChip[];
  options: ApartmentFilterOptions | null;
  /** Ҳолати ҷорӣ — барои ҳалли биною ошёна дар доираи волидашон. */
  query: ApartmentQuery;
  t: Translate;
  onRemove: (chip: ApartmentChip) => void;
  onClear: () => void;
}

/**
 * Матни хонданашавандаи қимат -> label-и локализатсияшуда.
 *
 * Ҳалли барчасп пурра ба `facets.ts` вогузор шудааст: маҳз ҳамон ҷо ҳам
 * рӯйхатҳои ҳамвори backend ва ҳам калидҳои i18n-и enum ҷамъ шудаанд, бинобар
 * ин чип ва панели филтр ҲАМЕША ЯК матнро нишон медиҳанд.
 */
export function chipValueLabel(
  chip: ApartmentChip,
  options: ApartmentFilterOptions | null,
  query: ApartmentQuery,
  t: Translate,
): string {
  return apartmentFilterValueLabel(chip.field, chip.rawValue, options, t, query);
}

export function ActiveChips({ chips, options, query, t, onRemove, onClear }: ActiveChipsProps) {
  if (chips.length === 0) return null;
  return (
    <div className="apt-chips" role="group" aria-label={t(APT.chipsTitle)}>
      <ul className="apt-chips-list">
        {chips.map((chip) => {
          // «Масоҳат аз: 40» — муайянкунанда танҳо барои ҳудудҳо ҳаст.
          const field = chip.qualifierKey
            ? `${t(chip.labelKey)} ${t(chip.qualifierKey)}`
            : t(chip.labelKey);
          const label = `${field}: ${chipValueLabel(chip, options, query, t)}`;
          return (
            <li key={chip.id}>
              <button
                type="button"
                className="apt-chip"
                onClick={() => onRemove(chip)}
                data-chip={chip.id}
              >
                <span>{label}</span>
                <span aria-hidden="true" className="apt-chip-remove">
                  <IconClose size={14} />
                </span>
                <span className="pub-visually-hidden"> — {t(APT.chipRemove)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="apt-chips-clear" onClick={onClear}>
        {t(APT.clearAll)}
      </button>
    </div>
  );
}
