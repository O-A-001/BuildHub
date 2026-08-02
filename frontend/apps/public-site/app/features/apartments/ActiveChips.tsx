"use client";

// «Чип»-ҳои филтри фаъол: корбар ҳамеша мебинад, ки кадом филтрҳо кор
// мекунанд ва метавонад ҳар кадомро як клик хориҷ кунад.
//
// Матни чип аз метадодаи филтрҳо гирифта мешавад (label-и локализатсияшуда),
// на аз коди хом — вагарна корбар `finishing=turnkey`-ро медид.

import { APT } from "./messages";
import type { ApartmentChip } from "./query";
import type { Translate } from "./format";
import type { ApartmentFilterOptions, ApartmentQuery } from "./types";

export interface ActiveChipsProps {
  chips: ApartmentChip[];
  options: ApartmentFilterOptions | null;
  t: Translate;
  onRemove: (chip: ApartmentChip) => void;
  onClear: () => void;
}

/** Матни хонданашавандаи қимат -> label-и локализатсияшуда. */
export function chipValueLabel(
  chip: ApartmentChip,
  options: ApartmentFilterOptions | null,
): string {
  if (!options) return chip.rawValue;
  const search = (
    field: keyof ApartmentQuery,
    list: { value: string; label: string }[],
  ): string | null => (chip.field === field
    ? (list.find((item) => item.value === chip.rawValue)?.label ?? null)
    : null);

  const projects = options.projects;
  const buildings = projects.flatMap((project) => project.buildings);
  const floors = buildings.flatMap((building) => building.floors);

  return (
    search("project", projects) ??
    search("building", buildings) ??
    search("floor", floors) ??
    search("unit_type", options.unit_types) ??
    search("rooms", options.rooms) ??
    search("bedrooms", options.bedrooms) ??
    search("status", options.statuses) ??
    search("finishing", options.finishings) ??
    search("orientation", options.orientations) ??
    search("features", options.features) ??
    chip.rawValue
  );
}

export function ActiveChips({ chips, options, t, onRemove, onClear }: ActiveChipsProps) {
  if (chips.length === 0) return null;
  return (
    <div className="apt-chips" role="group" aria-label={t(APT.chipsTitle)}>
      <ul className="apt-chips-list">
        {chips.map((chip) => {
          // «Масоҳат аз: 40» — муайянкунанда танҳо барои ҳудудҳо ҳаст.
          const field = chip.qualifierKey
            ? `${t(chip.labelKey)} ${t(chip.qualifierKey)}`
            : t(chip.labelKey);
          const label = `${field}: ${chipValueLabel(chip, options)}`;
          return (
            <li key={chip.id}>
              <button
                type="button"
                className="apt-chip"
                onClick={() => onRemove(chip)}
                data-chip={chip.id}
              >
                <span>{label}</span>
                <span aria-hidden="true">×</span>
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
