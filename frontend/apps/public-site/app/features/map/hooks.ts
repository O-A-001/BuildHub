"use client";

// Hook-ҳои хурди бахши харита.
//
// Ҳарду ҚАСДАН аз компонентҳо ҷудо шудаанд: онҳо мантиқи браузериро дар бар
// мегиранд (matchMedia, фокус), ва ҷудо будан имкон медиҳад, ки компонентҳо
// дар тест бе ҳиллаи глобалӣ санҷида шаванд.

import { useEffect, useRef, useState } from "react";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

export function focusableItems(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
    (item) => item.getAttribute("aria-hidden") !== "true",
  );
}

/** Ҳудуди «экрани хурд» — ҲАМОН қимат дар `map.css` (`48rem`). */
export const COMPACT_VIEWPORT_QUERY = "(max-width: 47.99rem)";

/**
 * Оё экран хурд аст?
 *
 * ҲАМЕША аз `false` сар мешавад ва танҳо ПАС аз mount навсозӣ мегардад.
 * Сабаб: дар сервер `matchMedia` вуҷуд надорад, ва ҳар қимати «тахминӣ»
 * hydration mismatch медод. Бинобар ин reader-и мобилӣ пеш аз hydration
 * корти пешнамоишро ҳамчун минтақаи оддӣ мебинад (пурра дастрас), ва баъд он
 * ба bottom sheet-и модалӣ табдил меёбад.
 */
export function useCompactViewport(): boolean {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia(COMPACT_VIEWPORT_QUERY);
    setCompact(query.matches);
    const listener = (event: MediaQueryListEvent): void => setCompact(event.matches);
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  }, []);
  return compact;
}

export interface FocusTrapOptions {
  /** Оё дом фаъол аст (танҳо дар режими модалӣ). */
  active: boolean;
  onClose: () => void;
}

/**
 * Доми фокус + Esc + қулфи скролл + баргардонидани фокус.
 *
 * Ҳамон намунаи `FilterDrawer`-и Phase 4.5; нусхаи худӣ гирифта шуд, то ду
 * feature ба ҳамдигар вобаста нашаванд (файли он ба agent-и дигар тааллуқ
 * дорад ва тағйири он ин ҷо бархӯрд медод).
 */
export function useFocusTrap<T extends HTMLElement>({ active, onClose }: FocusTrapOptions) {
  const containerRef = useRef<T | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active) return undefined;
    const container = containerRef.current;
    const restoreFocusTo = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    focusableItems(container)[0]?.focus();

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusableItems(containerRef.current);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const activeElement = document.activeElement;
      const inside = containerRef.current?.contains(activeElement) ?? false;
      if (event.shiftKey) {
        if (!inside || activeElement === first) {
          event.preventDefault();
          last.focus();
        }
        return;
      }
      if (!inside || activeElement === last) {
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
  }, [active]);

  return containerRef;
}
