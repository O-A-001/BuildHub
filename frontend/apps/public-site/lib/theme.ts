// Табдили theme-и bootstrap ба CSS variables барои `<html style>` (SSR — бе
// flash-и рангҳо).
//
// Backend рангҳоро аллакай месанҷад, вале қарордод (§7) валидатсияи рангро дар
// frontend ҲАМ талаб мекунад: қимати вайрон ҳеҷ гоҳ ба атрибути style намерасад
// (муҳофизат аз CSS injection ва аз маълумоти кӯҳнаи вайрон).

import type { PublicTheme } from "./types";

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/**
 * Фонтҳои иҷозатдодашуда — ойинаи FONT_ALLOWLIST-и backend
 * (`apps/public_site/validators.py`). Фонти берун аз рӯйхат ба пешфарз меафтад.
 */
export const FONT_ALLOWLIST: readonly string[] = [
  "system-ui",
  "Inter",
  "Roboto",
  "Open Sans",
  "Montserrat",
  "Lato",
  "Noto Sans",
  "PT Sans",
  "Source Sans 3",
  "Manrope",
  "Golos Text",
];

/**
 * Вариантҳои услуби header/footer — ойинаи `HEADER_STYLES`/`FOOTER_STYLES`-и
 * backend (`apps/public_site/validators.py`). Қимати бегона ҳеҷ гоҳ ба
 * атрибути `data-*` намерасад: он ба «default» меафтад, то CSS ҳамеша
 * варианти маълумро render кунад.
 */
export const HEADER_STYLES = ["default", "centered", "minimal", "transparent"] as const;
export const FOOTER_STYLES = ["default", "minimal", "expanded"] as const;

export type HeaderStyle = (typeof HEADER_STYLES)[number];
export type FooterStyle = (typeof FOOTER_STYLES)[number];

/** Услуби header-и санҷидашуда ё «default». */
export function safeHeaderStyle(value: string | null | undefined): HeaderStyle {
  return (HEADER_STYLES as readonly string[]).includes(value ?? "")
    ? (value as HeaderStyle)
    : "default";
}

/** Услуби footer-и санҷидашуда ё «default». */
export function safeFooterStyle(value: string | null | undefined): FooterStyle {
  return (FOOTER_STYLES as readonly string[]).includes(value ?? "")
    ? (value as FooterStyle)
    : "default";
}

/** Рангҳои пешфарз — театри бетараф вақте tenant ҳанӯз ранг надорад. */
export const DEFAULT_THEME_COLORS = {
  primary: "#1d4ed8",
  secondary: "#0f172a",
  accent: "#f59e0b",
  background: "#ffffff",
  surface: "#f8fafc",
  text: "#0f172a",
} as const;

const DEFAULT_FONT_STACK = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

/** Ранги санҷидашуда ё фолбэк. */
export function safeColor(value: string | null | undefined, fallback: string): string {
  return typeof value === "string" && HEX_COLOR.test(value) ? value.toLowerCase() : fallback;
}

/** Фонт аз allowlist ҳамчун стеки пурраи CSS; берун аз рӯйхат — пешфарз. */
export function safeFontStack(value: string | null | undefined): string {
  const name = (value ?? "").trim();
  const allowed = FONT_ALLOWLIST.find((font) => font.toLowerCase() === name.toLowerCase());
  if (!allowed || allowed === "system-ui") return DEFAULT_FONT_STACK;
  return `'${allowed}', ${DEFAULT_FONT_STACK}`;
}

/**
 * CSS variables барои `<html style>`.
 *
 * `theme` метавонад null бошад (сайт дастнорас) — он гоҳ пешфарзҳо meраванд,
 * то саҳифаҳои система (unavailable, 404) ҳам намуди мураттаб дошта бошанд.
 */
export function buildThemeStyle(theme: PublicTheme | null): Record<string, string> {
  const colors = theme?.colors;
  return {
    "--pub-color-primary": safeColor(colors?.primary, DEFAULT_THEME_COLORS.primary),
    "--pub-color-secondary": safeColor(colors?.secondary, DEFAULT_THEME_COLORS.secondary),
    "--pub-color-accent": safeColor(colors?.accent, DEFAULT_THEME_COLORS.accent),
    "--pub-color-background": safeColor(colors?.background, DEFAULT_THEME_COLORS.background),
    "--pub-color-surface": safeColor(colors?.surface, DEFAULT_THEME_COLORS.surface),
    "--pub-color-text": safeColor(colors?.text, DEFAULT_THEME_COLORS.text),
    "--pub-font-heading": safeFontStack(theme?.fonts.heading),
    "--pub-font-body": safeFontStack(theme?.fonts.body),
  };
}
