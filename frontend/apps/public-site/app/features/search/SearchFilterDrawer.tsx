"use client";

// Drawer-и филтри ҷустуҷӯ барои экрани хурд.
//
// Талаботи дастрасӣ, ки ин ҷо ВОҚЕАН татбиқ шудаанд:
//   * `role="dialog"` + `aria-modal="true"` + сарлавҳаи бо `aria-labelledby`;
//   * доми фокус (Tab/Shift+Tab дар дохили drawer давр мезанад);
//   * `Escape` мебандад;
//   * қулфи скролли саҳифа ҳангоми кушода будан;
//   * баргардонидани фокус ба тугмае, ки drawer-ро кушода буд;
//   * пасзамина `aria-hidden="true"` аст ва фокус ба он намеравад.

import { useEffect, useRef } from "react";

import { SEARCH } from "./messages";
import { SearchFilterFields } from "./SearchFilterFields";
import type { Translate } from "./format";
import type { SearchQuery } from "./types";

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

export interface SearchFilterDrawerProps {
  open: boolean;
  onClose: () => void;
  query: SearchQuery;
  currencies: readonly string[];
  t: Translate;
  onChange: (patch: Partial<SearchQuery>) => void;
  onClear: () => void;
  hasActiveFilters: boolean;
  /** Шумораи натиҷаи ҷорӣ барои тугмаи «Татбиқ». */
  resultCount: number;
}

export function SearchFilterDrawer({
  open,
  onClose,
  query,
  currencies,
  t,
  onChange,
  onClear,
  hasActiveFilters,
  resultCount,
}: SearchFilterDrawerProps) {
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
    <div className="search-drawer-root">
      <div className="search-drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        className="search-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-drawer-title"
        ref={dialogRef}
      >
        <div className="search-drawer-header">
          <h2 id="search-drawer-title">{t(SEARCH.filtersTitle)}</h2>
          <button type="button" className="search-drawer-close" onClick={onClose}>
            {t(SEARCH.filtersClose)}
          </button>
        </div>

        <div className="search-drawer-body">
          <SearchFilterFields
            query={query}
            currencies={currencies}
            t={t}
            onChange={onChange}
            idPrefix="search-drawer"
          />
        </div>

        <div className="search-drawer-footer">
          <button type="button" onClick={onClear} disabled={!hasActiveFilters}>
            {t(SEARCH.clearAll)}
          </button>
          <button type="button" className="pub-cta" onClick={onClose}>
            {t(SEARCH.filtersApply)} ({resultCount})
          </button>
        </div>
      </div>
    </div>
  );
}
