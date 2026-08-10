// Муҳофизати меъморӣ: портали муштарӣ аз dashboard ва аз қабати ИҶОЗАТИ
// кормандӣ ПУРРА ҷудо аст.
//
// *** ЧАРО МАҲЗ ИН ДУ МАНЪ ***
// 1. `apps/dashboard/...` — ҳар компоненти dashboard бо назардошти корманд
//    навишта шудааст (сутунҳои дохилӣ, амалҳои таҳрир, истилоҳи ERP). Як
//    import кофист, ки маълумоти дохилӣ ба экрани харидор барояд.
// 2. `@buildhub/permissions` ва `@buildhub/auth` — қабати иҷозати КОРМАНДӢ
//    (`hasPermission`, `selectCompany`, `X-Company-ID`). Харидор ҳеҷ
//    permission надорад; доираи ӯ аз token меояд. Агар портал ин қабатро
//    гирад, ҳар хатои он ба ҳамдастрасии байни ду навъи корбар мубаддал
//    мешавад.
//
// Иҷозат: `@buildhub/api-client`, `@buildhub/types`, `@buildhub/i18n`,
// `@buildhub/ui` — қабатҳои БЕТАРАФ (транспорт, тип, матн, намуд).
//
// Тест ҳамаи файлҳои сарчашмаи `app/`-ро мехонад — ҳамин тавр қоида на дар
// ҳуҷҷат, балки дар CI зиндагӣ мекунад (намунаи
// `apps/public-site/app/components/__tests__/noDashboardImport.test.ts`).

import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** Решаи `app/`-и портал: се зина боло аз ин файл. */
const APP_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Пакетҳо/роҳҳое, ки дар портал МАМНӮЪанд. */
const FORBIDDEN_PATTERNS: readonly RegExp[] = [
  /from\s+["']@buildhub\/(auth|permissions)["']/,
  /import\s+["']@buildhub\/(auth|permissions)["']/,
  /require\(\s*["']@buildhub\/(auth|permissions)["']\s*\)/,
  /from\s+["'][^"']*apps\/dashboard/,
  /require\(\s*["'][^"']*apps\/dashboard["']\s*\)/,
];

/** Пакетҳое, ки портал ҲАҚ дорад ворид кунад. */
const ALLOWED_PACKAGES = new Set([
  "@buildhub/api-client",
  "@buildhub/i18n",
  "@buildhub/types",
  "@buildhub/ui",
]);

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

function sourceFiles(): string[] {
  const files: string[] = [];
  collectSourceFiles(APP_ROOT, files);
  return files;
}

describe("architectural isolation of the customer portal", () => {
  it("imports neither the dashboard nor the staff permission layer", () => {
    const files = sourceFiles();
    // санҷиши худи тест: файлҳои сарчашма воқеан ёфт шудаанд
    expect(files.length).toBeGreaterThan(5);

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

  it("imports no @buildhub package beyond the allowed four", () => {
    const unexpected: string[] = [];
    for (const file of sourceFiles()) {
      const content = readFileSync(file, "utf8");
      for (const match of content.matchAll(/["'](@buildhub\/[a-z-]+)["']/g)) {
        const name = match[1] ?? "";
        if (!ALLOWED_PACKAGES.has(name)) unexpected.push(`${relative(APP_ROOT, file)}: ${name}`);
      }
    }
    expect(unexpected).toEqual([]);
  });

  it("keeps the portal API rooted at /portal/ — never the staff auth endpoints", () => {
    // `apps/customer-portal` ҳеҷ гоҳ набояд роҳи `/auth/...`-и кормандиро
    // рост нависад: ҳамаи вуруд/refresh аз `client.customerPortal` ва
    // `refreshPath`-и портал мераванд.
    const offenders: string[] = [];
    for (const file of sourceFiles()) {
      const content = readFileSync(file, "utf8");
      for (const match of content.matchAll(/["']\/auth\/[a-z-]+\/["']/g)) {
        offenders.push(`${relative(APP_ROOT, file)}: ${match[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
