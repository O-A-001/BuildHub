#!/usr/bin/env node
// Муҳофизи CI аз «false pass»-и `--if-present`.
//
// *** ЧАРО ИН СКРИПТ ЛОЗИМ АСТ ***
// Фармонҳои `npm run <script> --workspaces --if-present` script-и НАБУДАро
// хомӯшона мегузаранд: агар касе `test` ё `test:components`-ро аз package.json
// нест кунад, гейти CI сабз мемонад, вале ҲЕҶ ЧИЗ санҷида намешавад. Ин скрипт
// пеш аз гейтҳо тасдиқ мекунад, ки ҳамаи script-ҳои ҲАТМӢ воқеан мавҷуданд —
// нест шудани яке аз онҳо CI-ро фавран сурх мекунад.
//
// Истифода:
//   node scripts/verify-required-scripts.mjs                # санҷиши рӯйхати ҳатмӣ
//   node scripts/verify-required-scripts.mjs --self-test    # исботи ошкоршавии script-и набуда
//   node scripts/verify-required-scripts.mjs --require apps/dashboard:name  # талаботи иловагӣ

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Рӯйхати script-ҳои ҲАТМӢ — маҳз ҳамонҳое, ки гейтҳои CI-и job-и `frontend`
 * ба онҳо такя мекунанд. Ҳар воридоти нав ин ҷо ва дар `.github/workflows/ci.yml`
 * якҷоя илова мешавад.
 */
const REQUIRED = [
  { dir: "packages/api-client", name: "@buildhub/api-client", scripts: ["test", "typecheck"] },
  { dir: "packages/i18n", name: "@buildhub/i18n", scripts: ["test"] },
  {
    dir: "apps/dashboard",
    name: "@buildhub/dashboard",
    scripts: ["test:components", "typecheck", "lint", "build"],
  },
  // Phase 4.1: гейтҳои public-site дар ci.yml маҳз ба ҳамин script-ҳо такя
  // мекунанд — нест шудани яке аз онҳо CI-ро фавран сурх мекунад.
  //
  // Phase 4 (интегратсияи ниҳоӣ): `lint` ИЛОВА шуд. То ҳол ТАМОМИ frontend-и
  // оммавӣ бе гейти lint буд — `apps/public-site` на `.eslintrc*` дошт ва на
  // script-и `lint`, ва ин ҷо низ ошкоро талаб намешуд. Дар натиҷа хатои
  // воқеии `@next/next/no-assign-module-variable` дар
  // `app/features/map/LocationsExplorer.tsx` дар шоха монд. Акнун нест
  // шудани script-и `lint` худи муҳофизро сурх мекунад.
  {
    dir: "apps/public-site",
    name: "@buildhub/public-site",
    scripts: ["test:components", "typecheck", "lint", "build"],
  },
];

/**
 * Талаботро месанҷад ва рӯйхати камбудиҳоро бармегардонад.
 * @param {{dir: string, name: string | null, scripts: string[]}[]} requirements
 * @returns {string[]}
 */
function check(requirements) {
  const problems = [];
  for (const requirement of requirements) {
    const pkgPath = path.join(frontendRoot, requirement.dir, "package.json");
    if (!fs.existsSync(pkgPath)) {
      problems.push(`${requirement.dir}/package.json ёфт нашуд`);
      continue;
    }
    let pkg;
    try {
      pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    } catch (error) {
      problems.push(`${requirement.dir}/package.json JSON-и вайрон дорад: ${String(error)}`);
      continue;
    }
    if (requirement.name !== null && pkg.name !== requirement.name) {
      problems.push(
        `${requirement.dir}: номи package «${pkg.name}» аст, интизор «${requirement.name}» — ` +
          `фармонҳои --workspace=... дигар ба он намерасанд`
      );
    }
    for (const script of requirement.scripts) {
      const command = pkg.scripts?.[script];
      if (typeof command !== "string" || command.trim() === "") {
        problems.push(
          `${requirement.name ?? requirement.dir}: script-и ҳатмии «${script}» мавҷуд нест — ` +
            `бо --if-present ин гейт хомӯшона мегузашт`
        );
      }
    }
  }
  return problems;
}

const args = process.argv.slice(2);

// Худсанҷӣ: script-и дидаю дониста НАБУДА бояд ҳамчун камбудӣ ошкор шавад.
// Ин исбот мекунад, ки муҳофиз воқеан кор мекунад, бе даст расондан ба
// package.json-и ҳақиқӣ.
if (args.includes("--self-test")) {
  const missing = check([
    { dir: "apps/dashboard", name: "@buildhub/dashboard", scripts: ["script-that-must-not-exist"] },
  ]);
  if (missing.length === 0) {
    console.error("SELF-TEST FAIL: script-и набуда ошкор нашуд — муҳофиз кӯр аст");
    process.exit(1);
  }
  console.log(`SELF-TEST OK: script-и набуда ошкор мешавад -> ${missing[0]}`);
  process.exit(0);
}

// Талаботи иловагӣ аз CLI: `--require <dir>:<script>` (барои санҷиши дастӣ).
const requirements = [...REQUIRED];
for (let index = 0; index < args.length; index += 1) {
  if (args[index] === "--require") {
    const raw = args[index + 1] ?? "";
    const separator = raw.lastIndexOf(":");
    if (separator <= 0) {
      console.error(`--require формати <dir>:<script> мехоҳад, гирифт: «${raw}»`);
      process.exit(2);
    }
    requirements.push({
      dir: raw.slice(0, separator),
      name: null,
      scripts: [raw.slice(separator + 1)],
    });
    index += 1;
  }
}

const problems = check(requirements);
if (problems.length > 0) {
  for (const problem of problems) console.error(`FAIL: ${problem}`);
  process.exit(1);
}
console.log(
  `OK: ҳамаи script-ҳои ҳатмӣ мавҷуданд (${requirements
    .map((requirement) => `${requirement.name ?? requirement.dir}: ${requirement.scripts.join(", ")}`)
    .join("; ")})`
);
