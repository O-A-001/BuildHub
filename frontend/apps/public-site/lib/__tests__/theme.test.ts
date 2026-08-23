// Тестҳои валидатсияи theme дар frontend (қарордод §7: валидатсияи ранг дар
// frontend ҲАМ): қимати вайрон ҳеҷ гоҳ ба style намерасад.

import { describe, expect, it } from "vitest";

import {
  DEFAULT_THEME_COLORS,
  FONT_ALLOWLIST,
  buildThemeStyle,
  safeColor,
  safeFooterStyle,
  safeFontStack,
  safeHeaderStyle,
} from "../theme";
import type { PublicTheme } from "../types";

const theme: PublicTheme = {
  colors: {
    primary: "#112233",
    secondary: "#445566",
    accent: "#AABBCC",
    background: "#ffffff",
    surface: "#f8fafc",
    text: "#0f172a",
  },
  fonts: { heading: "Inter", body: "Roboto" },
  header_style: "default",
  footer_style: "default",
};

describe("safeColor", () => {
  it("accepts a 6-digit hex color and lowercases it", () => {
    expect(safeColor("#AABBCC", "#000000")).toBe("#aabbcc");
  });

  it("rejects everything that is not #rrggbb (CSS injection ҳам)", () => {
    expect(safeColor("red", "#000000")).toBe("#000000");
    expect(safeColor("#abc", "#000000")).toBe("#000000");
    expect(safeColor("#11223", "#000000")).toBe("#000000");
    expect(safeColor("#112233; background:url(x)", "#000000")).toBe("#000000");
    expect(safeColor("url(javascript:alert(1))", "#000000")).toBe("#000000");
    expect(safeColor(null, "#000000")).toBe("#000000");
  });
});

describe("safeFontStack", () => {
  it("builds a stack from an allowlisted font (case-insensitive)", () => {
    expect(safeFontStack("inter")).toContain("'Inter'");
  });

  it("falls back to the system stack for unknown fonts", () => {
    const fallback = safeFontStack("Comic Sans MS");
    expect(fallback.startsWith("system-ui")).toBe(true);
    expect(fallback).not.toContain("Comic Sans");
  });

  it("keeps system-ui as the plain system stack", () => {
    expect(safeFontStack("system-ui").startsWith("system-ui")).toBe(true);
  });

  it("has a non-empty allowlist mirroring the backend", () => {
    expect(FONT_ALLOWLIST.length).toBeGreaterThan(0);
    expect(FONT_ALLOWLIST).toContain("Inter");
  });
});

describe("buildThemeStyle", () => {
  it("emits every --pub-* CSS variable from a valid theme", () => {
    const style = buildThemeStyle(theme);
    expect(style["--pub-color-primary"]).toBe("#112233");
    expect(style["--pub-color-accent"]).toBe("#aabbcc");
    expect(style["--pub-color-background"]).toBe("#ffffff");
    expect(style["--pub-font-heading"]).toContain("'Inter'");
    expect(style["--pub-font-body"]).toContain("'Roboto'");
  });

  it("falls back to the neutral defaults for a null theme (unavailable page)", () => {
    const style = buildThemeStyle(null);
    expect(style["--pub-color-primary"]).toBe(DEFAULT_THEME_COLORS.primary);
    expect(style["--pub-color-text"]).toBe(DEFAULT_THEME_COLORS.text);
    expect((style["--pub-font-body"] ?? "").startsWith("system-ui")).toBe(true);
  });

  it("replaces invalid colors with defaults instead of passing them through", () => {
    const broken: PublicTheme = {
      ...theme,
      colors: { ...theme.colors, primary: "javascript:alert(1)" },
    };
    expect(buildThemeStyle(broken)["--pub-color-primary"]).toBe(DEFAULT_THEME_COLORS.primary);
  });
});

describe("safeHeaderStyle / safeFooterStyle", () => {
  it("passes an allowlisted variant through and falls back to default otherwise", () => {
    expect(safeHeaderStyle("centered")).toBe("centered");
    expect(safeHeaderStyle("transparent")).toBe("transparent");
    expect(safeFooterStyle("expanded")).toBe("expanded");
    // қимати бегона ҳеҷ гоҳ ба атрибути data-* намерасад
    expect(safeHeaderStyle("neon; background:url(x)")).toBe("default");
    expect(safeFooterStyle(null)).toBe("default");
    expect(safeHeaderStyle(undefined)).toBe("default");
  });
});
