// Муҳофизати меъморӣ (қарордод §7.2): public-site аз dashboard ПУРРА ҷудо
// аст — ҳеҷ компоненти dashboard ва ҳеҷ пакети қабати дохилӣ (auth,
// permissions, ui, api-client) ворид намешавад. Иҷозат танҳо ба
// `@buildhub/i18n` (матнҳои системавӣ) дода шудааст.
//
// Тест ҳамаи файлҳои сарчашмаи app/ ва lib/-ро мехонад ва import-ҳоро
// месанҷад — ҳамин тавр қоида на дар ҳуҷҷат, балки дар CI зиндагӣ мекунад.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** Решаи app-и public-site: се зина боло аз ин файл. */
const APP_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** Пакетҳо/роҳҳое, ки дар public-site МАМНӮЪанд. */
const FORBIDDEN_PATTERNS: readonly RegExp[] = [
  /from\s+["']@buildhub\/(ui|auth|permissions|api-client|types)["']/,
  /import\s+["']@buildhub\/(ui|auth|permissions|api-client|types)["']/,
  /from\s+["'][^"']*apps\/dashboard/,
  /require\(\s*["']@buildhub\/(ui|auth|permissions|api-client|types)["']\s*\)/,
];

const SOURCE_DIRS = ["app", "lib", "middleware.ts"] as const;
const SKIPPED_DIRS = new Set(["node_modules", ".next", "__tests__"]);

function collectSourceFiles(path: string, found: string[]): void {
  const stats = statSync(path);
  if (stats.isFile()) {
    if (/\.(ts|tsx)$/.test(path)) found.push(path);
    return;
  }
  for (const entry of readdirSync(path)) {
    if (SKIPPED_DIRS.has(entry)) continue;
    collectSourceFiles(join(path, entry), found);
  }
}

describe("architectural isolation from the dashboard", () => {
  it("imports no dashboard component and no internal-layer package", () => {
    const files: string[] = [];
    for (const dir of SOURCE_DIRS) {
      collectSourceFiles(join(APP_ROOT, dir), files);
    }
    // санҷиши худи тест: файлҳои сарчашма воқеан ёфт шудаанд
    expect(files.length).toBeGreaterThan(10);

    const violations: string[] = [];
    for (const file of files) {
      const content = readFileSync(file, "utf8");
      for (const pattern of FORBIDDEN_PATTERNS) {
        if (pattern.test(content)) {
          violations.push(`${relative(APP_ROOT, file)}: ${String(pattern)}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
