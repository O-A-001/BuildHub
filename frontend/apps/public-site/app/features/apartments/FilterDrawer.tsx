"use client";

// Drawer-и филтр барои экрани хурд.
//
// Талаботи дастрасӣ, ки ин ҷо ВОҚЕАН татбиқ шудаанд:
//   * `role="dialog"` + `aria-modal="true"` + сарлавҳаи бо `aria-labelledby`;
//   * доми фокус (Tab/Shift+Tab дар дохили drawer давр мезанад);
//   * Esc мебандад;
//   * қулфи скролли саҳифа ҳангоми кушода будан;
//   * баргардонидани фокус ба элементе, ки drawer-ро кушода буд.
//
// Филтрҳо ФАВРАН татбиқ мешаванд, бинобар ин тугмаи «Нишон додан» шумораи
// ҷории натиҷаро нишон медиҳад ва drawer-ро мебандад — корбар пеш аз пӯшидан
// натиҷаи интихобашро мебинад.

import { useEffect, useRef } from "react";

import { APT } from "./messages";
import { FilterFields } from "./FilterFields";
import type { Translate } from "./format";
import type { ApartmentFilterOptions, ApartmentQuery } from "./types";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

function focusableItems(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
    (item) => item.getAttribute("aria-hidden") !== "true",
  );
}

export interface FilterDrawerProps {
  open: boolean;
  onClose: () => void;
  query: ApartmentQuery;
  options: ApartmentFilterOptions | null;
  t: Translate;
  onChange: (patch: Partial<ApartmentQuery>) => void;
  onClear: () => void;
  hasActiveFilters: boolean;
  /** Шумораи натиҷаи ҷорӣ барои тугмаи «Нишон додан». */
  resultCount: number;
}

export function FilterDrawer({
  open,
  onClose,
  query,
  options,
  t,
  onChange,
  onClear,
  hasActiveFilters,
  resultCount,
}: FilterDrawerProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const dialog = dialogRef.current;
    const restoreFocusTo = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    focusableItems(dialog)[0]?.focus();

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusableItems(dialogRef.current);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      const inside = dialogRef.current?.contains(active) ?? false;
      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last.focus();
        }
        return;
      }
      if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      document.body.style.overflow = previousOverflow;
      restoreFocusTo?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="apt-drawer-root">
      {/* Пасзамина: клик берун аз drawer онро мебандад. */}
      <div className="apt-drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        className="apt-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="apt-drawer-title"
        ref={dialogRef}
      >
        <div className="apt-drawer-header">
          <h2 id="apt-drawer-title">{t(APT.filtersTitle)}</h2>
          <button type="button" className="apt-drawer-close" onClick={onClose}>
            {t(APT.drawerClose)}
          </button>
        </div>

        <div className="apt-drawer-body">
          <FilterFields
            query={query}
            options={options}
            t={t}
            onChange={onChange}
            idPrefix="apt-drawer"
          />
        </div>

        <div className="apt-drawer-footer">
          <button type="button" onClick={onClear} disabled={!hasActiveFilters}>
            {t(APT.clearAll)}
          </button>
          <button type="button" className="pub-cta" onClick={onClose}>
            {t(APT.drawerApply)} ({resultCount})
          </button>
        </div>
      </div>
    </div>
  );
}
