// Муҳофизи СТАТИКӢ: ҳар катаки ҳолат ҳадди контрасти WCAG-ро мегузарад.
//
// *** МУШКИЛИ ВОҚЕӢ ***
// Тахтаи шатранҷи хонаҳо (`/units/chessboard`, `components/unit/ui.tsx`) ҳолати
// ҳар хонаро БО РАНГ мегӯяд ва рақами хонаву нархро дар БОЛОИ ҳамон ранг чоп
// мекунад. Матн 12px аст — яъне «матни оддӣ»-и WCAG 1.4.3, ҳадди 4.5:1
// («матни калон» аз 18.66px ғафс ё 24px сар мешавад ва ҳадди сабуктари 3:1
// дорад — ин ҷо он ҲОЛАТ НЕСТ).
//
// Ҳисоби ratio-и палитраи пешин:
//   .st-reserved   #f59e0b + сафед  2.15:1
//   .st-draft      #94a3b8 + сафед  2.56:1
//   .st-available  #16a34a + сафед  3.30:1
//
// Илова бар ин `.cell .px { opacity: 0.9 }` сафедро бо замина омехта мекард ва
// ду катаки СОЗГОРро низ ба зери ҳад мебурд (`.st-sold` 4.83 -> 4.13,
// `.st-booked` 5.17 -> 4.49). Ҳарду сабаб дар `globals.css` баста шуданд.
//
// *** ЧАРО ГЕЙТ RATIO-РО ҲИСОБ МЕКУНАД, НА РАНГҲОРО МУҚОИСА ***
// Рӯйхати собити рангҳо танҳо ҲАМИН ислоҳро қулф мекард: ранги НАВИ ҳолат
// (масалан `.st-hold`) бе ҳеҷ огоҳӣ илова мешуд. Ин ҷо формулаи WCAG иҷро
// мешавад, бинобар ин ҳар сатри нави `.st-*` худ ба худ санҷида мешавад.

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const CSS = fs.readFileSync(path.resolve(__dirname, "..", "globals.css"), "utf8");

/** Ҳадди WCAG 1.4.3 (AA) барои матни оддӣ. */
const AA_NORMAL = 4.5;

/** Ранги пешфарзи матни катак — `.cell { color: #fff }`. */
const CELL_DEFAULT_COLOR = "#ffffff";

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const r = channel(Number.parseInt(full.slice(0, 2), 16));
  const g = channel(Number.parseInt(full.slice(2, 4), 16));
  const b = channel(Number.parseInt(full.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const [light, dark] = a > b ? [a, b] : [b, a];
  return (light + 0.05) / (dark + 0.05);
}

interface StatusRule {
  name: string;
  background: string;
  color: string;
}

/**
 * Гурӯҳи regex-и ҲАТМӢ.
 *
 * `noUncheckedIndexedAccess` ҳар `match[1]`-ро `string | undefined` мешуморад
 * — ва ин дуруст аст. Ин ҷо набудани гурӯҳ маънои онро дорад, ки худи намуна
 * иваз шудааст, яъне САНҶАНДА вайрон аст, на коди санҷидашаванда. Бинобар ин
 * хатои ошкор, на `??` бо қимати холӣ: қимати холӣ гейтро бесадо кӯр мекард.
 */
function group(match: RegExpMatchArray, index: number): string {
  const value = match[index];
  if (value === undefined) {
    throw new Error(`гурӯҳи ${index} дар мутобиқати «${match[0]}» нест`);
  }
  return value;
}

/** Ҳамаи қоидаҳои `.st-*` бо замина ва (ихтиёрӣ) ранги матни худашон. */
function statusRules(): StatusRule[] {
  const rules: StatusRule[] = [];
  for (const match of CSS.matchAll(/\.st-([a-z-]+)\s*\{([^}]*)\}/g)) {
    const body = group(match, 2);
    const background = /background\s*:\s*(#[0-9a-fA-F]{3,6})/.exec(body);
    if (background === null) continue;
    const color = /(?:^|[^-])color\s*:\s*(#[0-9a-fA-F]{3,6})/.exec(body);
    rules.push({
      name: `.st-${group(match, 1)}`,
      background: group(background, 1),
      color: color?.[1] ?? CELL_DEFAULT_COLOR,
    });
  }
  return rules;
}

describe("катакҳои ҳолат ҳадди контрасти WCAG-ро мегузаранд", () => {
  it("ҳар `.st-*` бо матни худ 4.5:1 медиҳад", () => {
    const failing = statusRules()
      .map((rule) => ({ ...rule, value: ratio(rule.color, rule.background) }))
      .filter((rule) => rule.value < AA_NORMAL)
      .map(
        (rule) =>
          `${rule.name} (${rule.color} дар ${rule.background}) = ${rule.value.toFixed(2)}:1`
      );

    expect(
      failing,
      `Матни катак 12px аст, яъне ҳадди WCAG 1.4.3 (AA) маҳз ${AA_NORMAL}:1 мебошад. ` +
        `Ду роҳи дуруст: заминаро торик кунед (агар матн сафед бошад), ё — вақте ` +
        `ки худи ранги ҲОЛАТ маъно дорад ва хароб кардани он мумкин нест — матнро ` +
        `торик кунед, ҳамон тавре ки «.st-reserved» ва «.st-archived» мекунанд.`
    ).toEqual([]);
  });

  // Муҳофиз аз «сабзи арзон»: агар regex-и `.st-*` вайрон шавад ва ҳеҷ қоида
  // наёбад, тести боло сабз мемонад ва ҳеҷ чизро ҳимоя намекунад.
  it("сканер воқеан қоидаҳои ҳолатро мебинад", () => {
    const rules = statusRules();
    expect(rules.length).toBeGreaterThanOrEqual(8);
    // Дар лаҳзаи навиштани гейт ду ҳолат матни ТОРИК доштанд
    // (`reserved`, `archived`) — агар ин ба сифр расад, хониши `color`
    // вайрон шудааст ва ҳама чиз бо сафеди пешфарз санҷида мешавад.
    expect(rules.filter((rule) => rule.color !== CELL_DEFAULT_COLOR).length).toBeGreaterThan(0);
  });

  /**
   * *** КОНТРОЛИ МАНФИИ ДОХИЛӢ ***
   * Худи формула бо ҷуфти маълуми БАД санҷида мешавад — маҳз ҳамон ранге, ки
   * ин мавҷ иваз кард. Агар ҳисоб вайрон шавад ва ҳамеша адади калон диҳад,
   * тести боло бемаъно мешуд.
   */
  it("формула ҷуфти маълуми бадро паст мешуморад", () => {
    expect(ratio("#ffffff", "#f59e0b")).toBeLessThan(AA_NORMAL);
    expect(ratio("#ffffff", "#94a3b8")).toBeLessThan(AA_NORMAL);
    expect(ratio("#0f172a", "#f59e0b")).toBeGreaterThan(AA_NORMAL);
  });
});
