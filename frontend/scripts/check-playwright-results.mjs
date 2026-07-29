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
//     --min-total 86 --min-crm 58 [--max-flaky N]
//
// Бе `--max-flaky` тестҳои flaky иҷозат доранд (иҷрои пурра retries=1 дорад);
// барои иҷрои @slow-ci `--max-flaky 0` дода мешавад.

import fs from "node:fs";

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exitCode = 1;
}

// --- аргументҳо ---------------------------------------------------------------

const args = process.argv.slice(2);
const file = args[0];
if (!file || file.startsWith("--")) {
  console.error("Истифода: node check-playwright-results.mjs <results.json> --min-total N --min-crm N [--max-flaky N]");
  process.exit(2);
}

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

const minTotal = intOption("--min-total");
const minCrm = intOption("--min-crm");
const maxFlaky = intOption("--max-flaky");
if (minTotal === null || minCrm === null) {
  console.error("--min-total ва --min-crm ҳатмист — бе онҳо кам шудани шумораи тестҳо ноаён мемонад");
  process.exit(2);
}

// --- хондани ҳисобот ----------------------------------------------------------

if (!fs.existsSync(file)) {
  console.error(`FAIL: ҳисоботи JSON «${file}» ёфт нашуд — Playwright бо reporter-и json давид?`);
  process.exit(1);
}
const report = JSON.parse(fs.readFileSync(file, "utf8"));

/**
 * Ҳамаи тестҳоро аз дарахти suite-ҳо ҷамъ мекунад.
 * Ҳар test дар ҳисоботи JSON `status`-и ҷамъбастӣ дорад:
 * "expected" | "unexpected" | "flaky" | "skipped".
 */
const collected = [];
function walkSuite(suite, inheritedFile) {
  const suiteFile = suite.file ?? inheritedFile;
  for (const child of suite.suites ?? []) walkSuite(child, suiteFile);
  for (const spec of suite.specs ?? []) {
    const specFile = (spec.file ?? suiteFile ?? "").replace(/\\/g, "/");
    for (const test of spec.tests ?? []) {
      collected.push({ file: specFile, title: spec.title, status: test.status ?? "unknown" });
    }
  }
}
for (const suite of report.suites ?? []) walkSuite(suite, suite.file);

// --- санҷишҳо -----------------------------------------------------------------

const isCrm = (test) => test.file.startsWith("crm/") || test.file.includes("/crm/");
const byStatus = (status) => collected.filter((test) => test.status === status);

const total = collected.length;
const crmTests = collected.filter(isCrm);
const failed = collected.filter(
  (test) => !["expected", "flaky", "skipped"].includes(test.status)
);
const flaky = byStatus("flaky");
const skippedCrm = crmTests.filter((test) => test.status === "skipped");

// Хатоҳои глобалӣ (масалан, афтидани худи config) низ FAIL-анд.
if (Array.isArray(report.errors) && report.errors.length > 0) {
  fail(`ҳисобот ${report.errors.length} хатои глобалӣ дорад (аввалин: ${JSON.stringify(report.errors[0]).slice(0, 300)})`);
}

// stats-и худи Playwright — ҳамчун санҷиши дукарата.
const statsUnexpected = report.stats?.unexpected ?? 0;
if (statsUnexpected !== 0) fail(`stats.unexpected=${statsUnexpected}, интизор 0`);

if (failed.length > 0) {
  fail(`${failed.length} тест(ҳо) ноком: ${failed.map((test) => `${test.file} > ${test.title} [${test.status}]`).join("; ")}`);
}

if (skippedCrm.length > 0) {
  fail(
    `${skippedCrm.length} тести e2e/crm skip шудааст — seed иҷро нашудааст? ` +
      `(${skippedCrm.map((test) => `${test.file} > ${test.title}`).join("; ")})`
  );
}

if (crmTests.length < minCrm) {
  fail(`шумораи тестҳои e2e/crm ${crmTests.length} < ${minCrm} — тестҳо гум шуданд ё grep нодуруст аст`);
}
if (total < minTotal) {
  fail(`шумораи умумии тестҳо ${total} < ${minTotal} — маҷмӯа кам шудааст`);
}
if (maxFlaky !== null && flaky.length > maxFlaky) {
  fail(
    `${flaky.length} тести flaky (иҷозат ${maxFlaky}): ` +
      flaky.map((test) => `${test.file} > ${test.title}`).join("; ")
  );
}

console.log(
  `checked ${file}: total=${total} crm=${crmTests.length} failed=${failed.length} ` +
    `flaky=${flaky.length} skipped(crm)=${skippedCrm.length} skipped(all)=${byStatus("skipped").length}`
);
if (process.exitCode === 1) {
  console.error("PLAYWRIGHT RESULTS: FAIL");
} else {
  console.log("PLAYWRIGHT RESULTS: OK");
}
