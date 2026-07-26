"use client";

// Интихоби оммавии рӯйхат байни саҳифаҳо тавассути `sessionStorage` мегузарад:
// рӯйхати UUID метавонад аз ҳадди URL зиёд шавад.

const SELECTION_KEY = "bh.units.selection";

export function saveSelection(ids: string[]): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(SELECTION_KEY, JSON.stringify(ids));
}

export function readSelection(): string[] {
  if (typeof window === "undefined") return [];
  const raw = window.sessionStorage.getItem(SELECTION_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

export function clearSelection(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(SELECTION_KEY);
}
