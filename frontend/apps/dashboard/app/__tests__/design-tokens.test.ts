// Гейти системаи дизайн.
//
// Ду манбаи ҳақиқат ҳастанд, ки бояд ҳамеша мувофиқ бошанд: `globals.css`
// (`--bh-*` барои CSS) ва `@buildhub/ui/tokens.ts` (барои style-и inline ва
// CSS-и генерацияшуда). Агар касе рангро танҳо дар яке иваз кунад, маҳсулот ду
// ранги «аксент» мегирад ва ҳеҷ кас пай намебарад — ин тест пай мебарад.
//
// Қисми дуюм ҳамон қоидаест, ки `contrast.test.ts` барои `.st-*` дорад:
// ҳар ҷуфти матн/замина дар палитра бояд WCAG 1.4.3 AA (4.5:1) гирад.

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BH_TONES, bhColors, bhDark } from "@buildhub/ui";

const CSS = readFileSync(path.join(__dirname, "..", "globals.css"), "utf8");

function cssVar(name: string): string {
  const match = CSS.match(new RegExp(`--bh-${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`--bh-${name} дар globals.css нест`);
  return (match[1] ?? "").trim().toLowerCase();
}

function luminance(hex: string): number {
  const raw = hex.replace("#", "");
  const channel = (index: number) => {
    const value = parseInt(raw.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

function ratio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const LIGHT_PAIRS: Array<[keyof typeof bhColors, string]> = [
  ["canvas", "canvas"],
  ["surface", "surface"],
  ["surfaceMuted", "surface-muted"],
  ["surfaceSunken", "surface-sunken"],
  ["border", "border"],
  ["borderStrong", "border-strong"],
  ["text", "text"],
  ["textStrong", "text-strong"],
  ["textMuted", "text-muted"],
  ["textSubtle", "text-subtle"],
  ["primary", "primary"],
  ["primaryHover", "primary-hover"],
  ["accent", "accent"],
  ["accentHover", "accent-hover"],
  ["accentSoft", "accent-soft"],
  ["accentText", "accent-text"],
  ["link", "link"],
  ["danger", "danger"],
  ["dangerSoft", "danger-soft"],
  ["positive", "positive"],
  ["positiveSoft", "positive-soft"],
  ["warning", "warning"],
  ["warningSoft", "warning-soft"],
  ["info", "info"],
  ["infoSoft", "info-soft"],
  ["focus", "focus"],
];

const DARK_PAIRS: Array<[keyof typeof bhDark, string]> = [
  ["surface", "dark-surface"],
  ["surfaceRaised", "dark-raised"],
  ["border", "dark-border"],
  ["text", "dark-text"],
  ["textMuted", "dark-text-muted"],
  ["accent", "dark-accent"],
];

describe("токенҳои дизайн", () => {
  it("globals.css ва tokens.ts як палитра доранд", () => {
    for (const [key, name] of LIGHT_PAIRS) {
      expect(cssVar(name), `--bh-${name}`).toBe(bhColors[key].toLowerCase());
    }
    for (const [key, name] of DARK_PAIRS) {
      expect(cssVar(name), `--bh-${name}`).toBe(bhDark[key].toLowerCase());
    }
  });

  it("ҳар оҳанг матни хонданӣ дорад (≥ 4.5:1)", () => {
    for (const [tone, palette] of Object.entries(BH_TONES)) {
      expect(ratio(palette.color, palette.background), tone).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("ҷуфтҳои асосии матн/замина аз AA мегузаранд", () => {
    expect(ratio(bhColors.text, bhColors.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(bhColors.textMuted, bhColors.surface)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(bhColors.textMuted, bhColors.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(bhColors.accentForeground, bhColors.accent)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(bhColors.primaryForeground, bhColors.primary)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(bhColors.accentText, bhColors.surface)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(bhColors.accentText, bhColors.accentSoft)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(bhColors.link, bhColors.surface)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(bhDark.text, bhDark.surface)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(bhDark.textMuted, bhDark.surface)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(bhDark.accent, bhDark.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it("контроли манфӣ: ҷуфти заиф воқеан рад мешавад", () => {
    expect(ratio(bhColors.textSubtle, bhColors.surface)).toBeLessThan(4.5);
    expect(ratio("#ffffff", "#f59e0b")).toBeLessThan(4.5);
  });
});
