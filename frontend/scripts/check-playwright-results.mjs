#!/usr/bin/env node
// Санҷиши ҳисоботи JSON-и Playwright — «exit 0» ҳанӯз исбот нест.
//
// *** ЧАРО ИН СКРИПТ ЛОЗИМ АСТ ***
// `npx playwright test` метавонад сабз анҷом ёбад, дар ҳоле ки:
//   * қисми тестҳо skip шудаанд (масалан, маркери demo ёфт нашуд);
//   * шумораи тестҳо ногаҳон кам шуд (файл нест шуд, grep хато шуд);
//   * тесте танҳо баъди retry гузашт (flaky) — барои иҷрои @slow-ci ин манъ аст.
// Ин скрипт ҳисоботи JSON-ро мехонад ва ҳар яке аз ин ҳолатҳоро ба FAIL-и
// ошкоро мубаддал мекунад.
//
// Истифода:
//   node scripts/check-playwright-results.mjs <results.json> \
//     --min-total 191 --min-crm 75 [--max-flaky N] [--drift-tolerance N]
//   node scripts/check-playwright-results.mjs --self-test
//
// Бе `--max-flaky` тестҳои flaky иҷозат доранд (иҷрои пурра retries=1 дорад);
// барои иҷрои @slow-ci `--max-flaky 0` дода мешавад.
//
// *** ДУ КАМБУДИИ ИСЛОҲШУДА (Phase 4, интегратсияи ниҳоӣ) ***
//
// 1. SKIP танҳо барои `e2e/crm` манъ буд. Ҳамаи маҷмӯаҳои Phase 4
//    (`e2e/public`, `e2e/apartments` ва иҷрои пурра) skip-ро ХОМӮШОНА
//    мегузарониданд: он танҳо дар сатри ҷамъбастӣ чоп мешуд. Яъне ҳар
//    `test.skip(<шарти runtime>)`, ки бинобар вайрон шудани фикстура ё seed
//    оташ мегирифт, гейтро сабз мемонд ва санҷиши воқеӣ рух намедод. Акнун
//    skip дар ҲАР ҷой FAIL аст.
//
// 2. `--min-total` танҳо ҲАДДИ ПОЁН буд, бинобар ин рақами дар `ci.yml`
//    сабтшуда аз маҷмӯаи воқеӣ ақиб мемонд (186 дар ҳоле ки маҷмӯа 191 тест
//    дошт; 31 дар ҳоле ки `e2e/public` 36 дошт) — яъне нест шудани 5 тест
//    ноаён мемонд. Акнун `--min-total`/`--min-crm` интизории ДАҚИҚанд:
//    камтар = тест гум шуд, БЕШТАР = рақами `ci.yml` кӯҳна шуд ва бояд ҳамон
//    ҷо нав карда шавад. Ҳамин тавр ҳадҳо худ ба худ тоза мемонанд.
//    `--drift-tolerance N` танҳо ҳудуди БОЛОро мулоим мекунад ва бояд
//    истисно бошад, на қоида.

import fs from "node:fs";

// --- ҷамъоварии тестҳо аз дарахти suite-ҳо -----------------------------------

/**
 * Ҳамаи тестҳоро аз дарахти suite-ҳо ҷамъ мекунад.
 * Ҳар test дар ҳисоботи JSON `status`-и ҷамъбастӣ дорад:
 * "expected" | "unexpected" | "flaky" | "skipped".
 * @param {any} report
 * @returns {{file: string, title: string, status: string}[]}
 */
function collectTests(report) {
  const collected = [];
  const walkSuite = (suite, inheritedFile) => {
    const suiteFile = suite.file ?? inheritedFile;
    for (const child of suite.suites ?? []) walkSuite(child, suiteFile);
    for (const spec of suite.specs ?? []) {
      const specFile = (spec.file ?? suiteFile ?? "").replace(/\\/g, "/");
      for (const test of spec.tests ?? []) {
        collected.push({ file: specFile, title: spec.title, status: test.status ?? "unknown" });
      }
    }
  };
  for (const suite of report.suites ?? []) walkSuite(suite, suite.file);
  return collected;
}

const isCrm = (test) => test.file.startsWith("crm/") || test.file.includes("/crm/");

/** Номи хондашавои тест барои паёми хато. */
const label = (test) => `${test.file} > ${test.title}`;

// --- худи санҷиш --------------------------------------------------------------

/**
 * Ҳисоботро месанҷад ва рӯйхати камбудиҳоро бармегардонад (холӣ = ҳама хуб).
 * ҲЕҶ чоп ва ҳеҷ `process.exit` ин ҷо нест — то `--self-test` ҳамон мантиқро
 * бе таъсири ҷонибӣ санҷида тавонад.
 *
 * @param {any} report
 * @param {{minTotal: number, minCrm: number, maxFlaky: number | null, driftTolerance: number}} options
 * @returns {{problems: string[], summary: string}}
 */
function evaluate(report, options) {
  const { minTotal, minCrm, maxFlaky, driftTolerance } = options;
  const problems = [];

  const collected = collectTests(report);
  const total = collected.length;
  const crmTests = collected.filter(isCrm);
  const failed = collected.filter(
    (test) => !["expected", "flaky", "skipped"].includes(test.status)
  );
  const flaky = collected.filter((test) => test.status === "flaky");
  const skipped = collected.filter((test) => test.status === "skipped");

  // Хатоҳои глобалӣ (масалан, афтидани худи config) низ FAIL-анд.
  if (Array.isArray(report.errors) && report.errors.length > 0) {
    problems.push(
      `ҳисобот ${report.errors.length} хатои глобалӣ дорад ` +
        `(аввалин: ${JSON.stringify(report.errors[0]).slice(0, 300)})`
    );
  }

  // stats-и худи Playwright — ҳамчун санҷиши дукарата.
  const statsUnexpected = report.stats?.unexpected ?? 0;
  if (statsUnexpected !== 0) {
    problems.push(`stats.unexpected=${statsUnexpected}, интизор 0`);
  }

  if (failed.length > 0) {
    problems.push(
      `${failed.length} тест(ҳо) ноком: ` +
        failed.map((test) => `${label(test)} [${test.status}]`).join("; ")
    );
  }

  // SKIP ДАР ҲАР МАҶМӮА манъ аст, на танҳо дар `e2e/crm`. Тести skip-шуда
  // ҳеҷ чизро исбот намекунад; агар шарти skip воқеан лозим бошад, фикстура
  // бояд онро кафолат диҳад, то шарт ҳеҷ гоҳ оташ нагирад.
  if (skipped.length > 0) {
    const crmSkipped = skipped.filter(isCrm);
    const hint =
      crmSkipped.length === skipped.length
        ? "seed иҷро нашудааст?"
        : "фикстура/seed шартеро таъмин накард?";
    problems.push(
      `${skipped.length} тест skip шудааст — ${hint} ` +
        `(${skipped.map(label).join("; ")})`
    );
  }

  if (maxFlaky !== null && flaky.length > maxFlaky) {
    problems.push(
      `${flaky.length} тести flaky (иҷозат ${maxFlaky}): ` + flaky.map(label).join("; ")
    );
  }

  // --- шумора: ҳам кам шудан, ҳам кӯҳна шудани ҳад FAIL аст ---
  if (crmTests.length < minCrm) {
    problems.push(
      `шумораи тестҳои e2e/crm ${crmTests.length} < ${minCrm} — тестҳо гум шуданд ё grep нодуруст аст`
    );
  } else if (crmTests.length > minCrm + driftTolerance) {
    problems.push(
      `шумораи тестҳои e2e/crm ${crmTests.length} > --min-crm ${minCrm} — ҳад кӯҳна шудааст; ` +
        `дар .github/workflows/ci.yml «--min-crm ${crmTests.length}» гузоред ` +
        `(вагарна нест шудани ${crmTests.length - minCrm} тест ноаён мемонад)`
    );
  }

  if (total < minTotal) {
    problems.push(`шумораи умумии тестҳо ${total} < ${minTotal} — маҷмӯа кам шудааст`);
  } else if (total > minTotal + driftTolerance) {
    problems.push(
      `шумораи умумии тестҳо ${total} > --min-total ${minTotal} — ҳад кӯҳна шудааст; ` +
        `дар .github/workflows/ci.yml «--min-total ${total}» гузоред ` +
        `(вагарна нест шудани ${total - minTotal} тест ноаён мемонад)`
    );
  }

  const summary =
    `total=${total} crm=${crmTests.length} failed=${failed.length} ` +
    `flaky=${flaky.length} skipped=${skipped.length}`;
  return { problems, summary };
}

// --- аргументҳо ---------------------------------------------------------------

const args = process.argv.slice(2);

function intOption(flag) {
  const index = args.indexOf(flag);
  if (index === -1) return null;
  const value = Number(args[index + 1]);
  if (!Number.isInteger(value) || value < 0) {
    console.error(`${flag} адади бутуни >=0 мехоҳад, гирифт: «${args[index + 1]}»`);
    process.exit(2);
  }
  return value;
}

// --- худсанҷӣ -----------------------------------------------------------------
//
// Исботи он, ки гейт воқеан мегирад — бе ҳисоботи ҳақиқӣ ва бе даст расондан
// ба `ci.yml`. Маҳз ҳолати аввали рӯйхат он камбудиест, ки то Phase 4 мавҷуд
// буд: skip дар маҷмӯаи ғайри-crm хомӯшона мегузашт.
if (args.includes("--self-test")) {
  /** Ҳисоботи сунъӣ: 2 тести public + 1 тести crm. */
  const makeReport = (publicStatuses, crmStatuses) => ({
    stats: { unexpected: 0 },
    suites: [
      {
        file: "public/apartments.spec.ts",
        specs: publicStatuses.map((status, index) => ({
          title: `public ${index}`,
          tests: [{ status }],
        })),
      },
      {
        file: "crm/leads.spec.ts",
        specs: crmStatuses.map((status, index) => ({
          title: `crm ${index}`,
          tests: [{ status }],
        })),
      },
    ],
  });
  const base = { minTotal: 3, minCrm: 1, maxFlaky: null, driftTolerance: 0 };

  const cases = [
    {
      name: "маҷмӯаи солим камбудӣ надорад",
      report: makeReport(["expected", "expected"], ["expected"]),
      options: base,
      expectProblem: false,
    },
    {
      name: "skip дар маҷмӯаи ғайри-crm ошкор мешавад",
      report: makeReport(["expected", "skipped"], ["expected"]),
      options: base,
      expectProblem: true,
    },
    {
      name: "skip дар e2e/crm ошкор мешавад",
      report: makeReport(["expected", "expected"], ["skipped"]),
      options: base,
      expectProblem: true,
    },
    {
      name: "кам шудани шумора ошкор мешавад",
      report: makeReport(["expected"], ["expected"]),
      options: base,
      expectProblem: true,
    },
    {
      name: "кӯҳна шудани --min-total ошкор мешавад",
      report: makeReport(["expected", "expected", "expected"], ["expected"]),
      options: base,
      expectProblem: true,
    },
    {
      name: "--drift-tolerance ҳудуди болоро мулоим мекунад",
      report: makeReport(["expected", "expected", "expected"], ["expected"]),
      options: { ...base, driftTolerance: 1 },
      expectProblem: false,
    },
    {
      name: "flaky аз ҳад зиёд ошкор мешавад",
      report: makeReport(["expected", "flaky"], ["expected"]),
      options: { ...base, maxFlaky: 0 },
      expectProblem: true,
    },
    {
      name: "тести ноком ошкор мешавад",
      report: makeReport(["expected", "unexpected"], ["expected"]),
      options: base,
      expectProblem: true,
    },
  ];

  let broken = 0;
  for (const testCase of cases) {
    const { problems } = evaluate(testCase.report, testCase.options);
    const gotProblem = problems.length > 0;
    if (gotProblem !== testCase.expectProblem) {
      broken += 1;
      console.error(
        `SELF-TEST FAIL: «${testCase.name}» -> камбудӣ=${gotProblem}, ` +
          `интизор=${testCase.expectProblem} (${problems.join(" | ") || "ҳеҷ"})`
      );
    }
  }
  if (broken > 0) {
    console.error(`SELF-TEST FAIL: ${broken} ҳолат аз ${cases.length} нодуруст — гейт кӯр аст`);
    process.exit(1);
  }
  console.log(`SELF-TEST OK: ҳар ${cases.length} ҳолат дуруст ошкор/гузаронида шуд`);
  process.exit(0);
}

// --- иҷрои оддӣ ---------------------------------------------------------------

const file = args[0];
if (!file || file.startsWith("--")) {
  console.error(
    "Истифода: node check-playwright-results.mjs <results.json> --min-total N --min-crm N " +
      "[--max-flaky N] [--drift-tolerance N]"
  );
  process.exit(2);
}

const minTotal = intOption("--min-total");
const minCrm = intOption("--min-crm");
const maxFlaky = intOption("--max-flaky");
const driftTolerance = intOption("--drift-tolerance") ?? 0;
if (minTotal === null || minCrm === null) {
  console.error("--min-total ва --min-crm ҳатмист — бе онҳо кам шудани шумораи тестҳо ноаён мемонад");
  process.exit(2);
}

if (!fs.existsSync(file)) {
  console.error(`FAIL: ҳисоботи JSON «${file}» ёфт нашуд — Playwright бо reporter-и json давид?`);
  process.exit(1);
}
const report = JSON.parse(fs.readFileSync(file, "utf8"));

const { problems, summary } = evaluate(report, { minTotal, minCrm, maxFlaky, driftTolerance });
for (const problem of problems) console.error(`FAIL: ${problem}`);

console.log(`checked ${file}: ${summary}`);
if (problems.length > 0) {
  console.error("PLAYWRIGHT RESULTS: FAIL");
  process.exit(1);
}
console.log("PLAYWRIGHT RESULTS: OK");
