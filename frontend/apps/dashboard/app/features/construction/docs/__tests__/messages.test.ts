// Луғат: се забон пурра ва ҲЕҶ калиди хом дар экран.
//
// *** ЧАРО ИН ТЕСТ САРЧАШМАРО МЕХОНАД ***
// `translate()` барои калиди номаълум ХУДИ КАЛИДРО бармегардонад. Яъне
// фаромӯш кардани як тарҷума ҳеҷ хато намедиҳад — саҳифа сохта мешавад, тестҳо
// сабз мемонанд, ва корбар дар экран `construction.analytics.metric.passRate`
// мебинад. Маҳз ҳамон намуди «гейтҳо сабз, браузер хароб»-и Phase 4.5.
//
// Барои ҳамин тест ҳамаи файлҳои бахшро МЕХОНАД, ҳар даъвати `dt("…")`-ро
// мебарорад ва талаб мекунад, ки калид дар ҳар СЕ забон ҳал шавад.

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import { DOCS_MESSAGES, docsText } from "../messages";
import {
  certificateRows,
  dailyReportRows,
  defectRows,
  documentApprovalRows,
  documentDistributionRows,
  documentRows,
  inspectionRows,
  progressRows,
  scheduleGroups,
  summaryGroups,
  taskRows,
  type MetricRow,
} from "../analyticsMetrics";
import { constructionMessages } from "../../../../../../../packages/i18n/src/construction";
import {
  dashboardPath,
  makeDailyReportAnalytics,
  makeDefectAnalytics,
  makeDocumentAnalytics,
  makeInspectionAnalytics,
  makeProgressAnalytics,
  makeScheduleAnalytics,
  makeSummary,
  makeTaskAnalytics,
} from "./_support";

const FEATURE_DIR = dashboardPath("app/features/construction/docs");
const ROUTES_DIR = dashboardPath("app/(protected)/construction");

/** Ҳамаи файлҳои `.ts`/`.tsx` (ғайр аз худи тестҳо). */
function sourceFiles(root: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__") continue;
      result.push(...sourceFiles(full));
    } else if (/\.tsx?$/.test(entry.name)) {
      result.push(full);
    }
  }
  return result;
}

/**
 * Калимаҳое, ки дар ЯК калима ҳарфи кириллӣ ва лотиниро омехта мекунанд.
 *
 * `"Ҳамаи marraҳо"` -> `["marraҳо"]`; `"Экспорт в CSV"` -> `[]`.
 */
function mixedScriptWords(text: string): string[] {
  const CYRILLIC = /[Ѐ-ӿԀ-ԯ]/;
  const LATIN = /[A-Za-z]/;
  return (text.match(/[\p{L}]+/gu) ?? []).filter(
    (word) => CYRILLIC.test(word) && LATIN.test(word)
  );
}

/** Ҳамаи калидҳое, ки код тавассути `dt("…")` талаб мекунад. */
function usedKeys(): Set<string> {
  const keys = new Set<string>();
  for (const file of [...sourceFiles(FEATURE_DIR), ...sourceFiles(ROUTES_DIR)]) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/\bdt\("([^"]+)"\)/g)) {
      const key = match[1];
      if (key !== undefined) keys.add(key);
    }
  }
  return keys;
}

/**
 * Ҳамаи калидҳои `construction.*`, ки код тавассути `t("…")`-и ГЛОБАЛӢ мехонад.
 *
 * *** ЧАРО ТӮРИ ДУЮМ ***
 * Тӯри болоӣ танҳо `dt("…")`-ро мегирифт. Барчаспи филтр
 * `t("construction.severity")` менавишт — калиде, ки ҳеҷ гоҳ вуҷуд надошт
 * (домен танҳо `construction.severity.low` ва ҳамсояҳои онро дорад) — ва
 * `translate()` ХУДИ КАЛИДРО ба экран мебаровард. Ҳеҷ гейт инро надид.
 *
 * `\bt\(` дохили `dt(` наметобад: байни `d` ва `t` сарҳади калима нест.
 */
function globalConstructionKeys(): Set<string> {
  const keys = new Set<string>();
  for (const file of [...sourceFiles(FEATURE_DIR), ...sourceFiles(ROUTES_DIR)]) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/\bt\("(construction\.[^"${}]+)"\)/g)) {
      const key = match[1];
      if (key !== undefined) keys.add(key);
    }
  }
  return keys;
}

/**
 * Ҳамаи `labelKey`-ҳое, ки сохторсозҳои метрика ВОҚЕАН месозанд.
 *
 * ЧАРО бо фикстура, на бо regex аз сарчашма: `MetricRow` ду калиди гуногун
 * дорад — `key` (танҳо барои React ва CSV) ва `labelKey` (матни намоиш).
 * Regex ҳарду-ро мегирифт ва тест тарҷумаи калидҳоеро талаб мекард, ки ҳеҷ
 * гоҳ ба экран намераванд. Иҷрои воқеӣ маҳз ҳамонҳоро медиҳад, ки корбар
 * мебинад.
 */
function metricLabelKeys(): Set<string> {
  const rows: MetricRow[] = [
    ...summaryGroups(makeSummary()).flatMap((group) => group.rows),
    ...progressRows(makeProgressAnalytics()),
    ...scheduleGroups(makeScheduleAnalytics()).flatMap((group) => group.rows),
    ...taskRows(makeTaskAnalytics()),
    ...dailyReportRows(makeDailyReportAnalytics()),
    ...inspectionRows(makeInspectionAnalytics()),
    ...certificateRows(makeInspectionAnalytics().certificates),
    ...defectRows(makeDefectAnalytics()),
    ...documentRows(makeDocumentAnalytics()),
    ...documentApprovalRows(makeDocumentAnalytics().approvals),
    ...documentDistributionRows(makeDocumentAnalytics().distributions),
  ];
  const groups = summaryGroups(makeSummary()).map((group) => group.labelKey);
  const scheduleLabels = scheduleGroups(makeScheduleAnalytics()).map((group) => group.labelKey);
  return new Set([...rows.map((row) => row.labelKey), ...groups, ...scheduleLabels]);
}

/**
 * Ҳал бо ҲАМОН занҷире, ки БАЪДИ сими домен кор мекунад.
 *
 * *** ЧАРО `constructionMessages` МУСТАҚИМАН ХОНДА МЕШАВАД ***
 * `packages/i18n/src/index.ts` (реестри `DOMAIN_DICTIONARIES`) файли
 * ОРКЕСТРАТОР аст ва ҳанӯз домени сохтмонро сабт накардааст, бинобар ин
 * `translate()` барои ҳар калиди `construction.*` ХУДИ КАЛИДРО медиҳад. Ин
 * тест бояд савол диҳад «оё МАТН вуҷуд дорад?», на «оё реестр сим шудааст?» —
 * саволи дуюм ҷои худро дар `wiring.test.ts` дорад ва он ҷо ошкоро сурх аст.
 */
const resolve = (locale: Locale, key: string): string => {
  const fromDomain = constructionMessages[locale][key];
  if (fromDomain !== undefined) return fromDomain;
  return docsText(locale, key, (candidate) => translate(locale, candidate));
};

describe("луғати маҳаллӣ", () => {
  it("ҳар се забон АЙНАН ҳамон калидҳоро доранд", () => {
    const tg = Object.keys(DOCS_MESSAGES.tg).sort();
    expect(Object.keys(DOCS_MESSAGES.ru).sort()).toEqual(tg);
    expect(Object.keys(DOCS_MESSAGES.en).sort()).toEqual(tg);
  });

  it("ҳеҷ тарҷумаи холӣ нест", () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(DOCS_MESSAGES[locale])) {
        expect(value.trim(), `${locale}:${key}`).not.toBe("");
      }
    }
  });

  it("ҳар калид бо префикси `construction.` аст — кӯчонидан ба пакети i18n осон бошад", () => {
    for (const key of Object.keys(DOCS_MESSAGES.tg)) {
      expect(key.startsWith("construction."), key).toBe(true);
    }
  });

  it("бо калиди домен бархӯрд намекунад — кӯчонидан бехатар аст", () => {
    // Агар калиде ҳам дар `packages/i18n/src/construction/*`, ҳам ин ҷо бошад,
    // пас аз сими домен ду матни гуногун барои як калид пайдо мешуд ва
    // кӯчонидани файл матни экранро хомӯшона иваз мекард.
    for (const key of Object.keys(DOCS_MESSAGES.tg)) {
      expect(constructionMessages.tg[key], key).toBeUndefined();
    }
  });

  it("ҳеҷ калима алифбои ОМЕХТА надорад", () => {
    // ЧАРО: `"Ҳамаи marraҳо"` дар экран менишаст — калимаи тоҷикӣ бо ҳарфи
    // лотинӣ навишта шуда буд. Хато на дар тарҷума, балки дар КЛАВИАТУРА аст
    // ва ҳеҷ санҷиши баробарии калидҳо онро намебинад.
    //
    // Қоида ба ҳамаи забонҳо ва ба ҳарду тараф кор мекунад: калимаи ЯГОНА
    // набояд ҳамзамон ҳарфи кириллӣ ва лотинӣ дошта бошад. Калимаи алоҳидаи
    // лотинӣ дар матни русӣ иҷозат аст ва қасдан («CSV», «checksum»).
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(DOCS_MESSAGES[locale])) {
        for (const word of mixedScriptWords(value)) {
          expect(word, `${locale}:${key} → ${value}`).toBe("");
        }
      }
    }
  });

  it("`docsText` матни ГЛОБАЛИРО афзалият медиҳад, агар он бошад", () => {
    // Калиди аллакай мавҷуди пакет (берун аз домени сохтмон).
    expect(hasTranslation("tg", "common.save")).toBe(true);
    expect(docsText("tg", "common.save", (key) => translate("tg", key))).toBe(
      translate("tg", "common.save")
    );
  });
});

describe("ҳеҷ калиди хом ба экран намерасад", () => {
  it("ҳар `dt(\"…\")`-и код дар ҳар се забон ҳал мешавад", () => {
    const keys = usedKeys();
    // Агар regex чизе наёбад, тест бемаъно мешавад — санҷиши муҳофизатӣ.
    expect(keys.size).toBeGreaterThan(20);
    for (const key of keys) {
      for (const locale of LOCALES) {
        expect(resolve(locale, key), `${locale}:${key}`).not.toBe(key);
      }
    }
  });

  it("ҳар `t(\"construction.…\")`-и код дар ҳар се забон ҳал мешавад", () => {
    const keys = globalConstructionKeys();
    expect(keys.size).toBeGreaterThan(20);
    for (const key of keys) {
      for (const locale of LOCALES) {
        expect(hasTranslation(locale, key), `${locale}:${key}`).toBe(true);
      }
    }
  });

  it("ҳар метрикаи `analyticsMetrics` матни худро дорад", () => {
    const keys = metricLabelKeys();
    expect(keys.size).toBeGreaterThan(50);
    for (const key of keys) {
      for (const locale of LOCALES) {
        expect(resolve(locale, key), `${locale}:${key}`).not.toBe(key);
      }
    }
  });
});
