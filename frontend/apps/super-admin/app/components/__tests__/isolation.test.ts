// Муҳофизати меъморӣ: консоли платформа аз dashboard ва аз қабати ИҶОЗАТИ
// TENANT-Ӣ ПУРРА ҷудо аст.
//
// *** ЧАРО МАҲЗ ИН ДУ МАНЪ ***
// 1. `apps/dashboard/...` — ҳар компоненти dashboard дар доираи ЯК ширкат
//    навишта шудааст (`X-Company-ID`, сутунҳои tenant-ӣ, амалҳои дохилӣ). Як
//    import кофист, ки экрани cross-tenant ба мантиқи як tenant баста шавад
//    ва оператор рӯйхати НОПУРРА бинад — хатои бадтарин дар консоли платформа.
// 2. `@buildhub/permissions` ва `@buildhub/auth` — қабати иҷозати TENANT-Ӣ
//    (`hasPermission`-и узвияти ширкат, `selectCompany`, `X-Company-ID`).
//    Иҷозатҳои платформа реестри КОМИЛАН ҶУДО доранд (`platform.*` дар
//    `apps/platform_admin/constants.py`) ва дарвозаи онҳо
//    `HasPlatformPermission` аст, на `HasPermission`. Омехтани ду реестр
//    маҳз ҳамон эскалатсияи имтиёзест, ки backend бо ду ҷадвали ҷудо
//    пешгирӣ кардааст.
//
// Иҷозат: `@buildhub/api-client`, `@buildhub/types`, `@buildhub/i18n`,
// `@buildhub/ui` — қабатҳои БЕТАРАФ (транспорт, тип, матн, намуд).
//
// Тест ҳамаи файлҳои сарчашмаи `app/`-ро мехонад — ҳамин тавр қоида на дар
// ҳуҷҷат, балки дар CI зиндагӣ мекунад.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** Решаи `app/`-и консол: се зина боло аз ин файл. */
const APP_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Пакетҳо/роҳҳое, ки дар консол МАМНӮЪанд. */
const FORBIDDEN_PATTERNS: readonly RegExp[] = [
  /from\s+["']@buildhub\/(auth|permissions)["']/,
  /import\s+["']@buildhub\/(auth|permissions)["']/,
  /require\(\s*["']@buildhub\/(auth|permissions)["']\s*\)/,
  /from\s+["'][^"']*apps\/dashboard/,
  /require\(\s*["'][^"']*apps\/dashboard["']\s*\)/,
  // Портали муштарӣ низ сарҳади бегона аст: он қабати `bh_portal_*` дорад.
  /from\s+["'][^"']*apps\/customer-portal/,
];

/** Пакетҳое, ки консол ҲАҚ дорад ворид кунад. */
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

/**
 * Мазмуни файл БЕ сатрҳои шарҳ.
 *
 * Тасдиқҳои «ин калима дар код набошад» бе ин филтр бемаъно буданд: маҳз
 * ШАРҲҲО тавзеҳ медиҳанд, ки чаро `companyId` ё `parseFloat` ин ҷо нест — ва
 * бо ҳамин худашон тестро сурх мекарданд.
 */
function codeOf(file: string): string {
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => {
      const trimmed = line.trimStart();
      return !trimmed.startsWith("//") && !trimmed.startsWith("*") && !trimmed.startsWith("/*");
    })
    .join("\n");
}

describe("architectural isolation of the platform console", () => {
  it("imports neither the dashboard nor the tenant permission layer", () => {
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

  it("never sends X-Company-ID — the console has no tenant", () => {
    // `ApiClient` сарлавҳаро танҳо ҳангоми додани `companyId` мефиристад.
    // Як `companyId: () => …` дар `app/auth.tsx` кофист, ки ҳар дархости
    // cross-tenant ба як ширкат баста шавад ва рӯйхати ширкатҳо ХОЛӢ шавад.
    const offenders: string[] = [];
    for (const file of sourceFiles()) {
      const content = codeOf(file);
      if (/companyId\s*:/.test(content) || content.includes("X-Company-ID")) {
        offenders.push(relative(APP_ROOT, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("routes every API call through `client.platform.*`", () => {
    // *** ИСТИСНО БАРТАРАФ ШУД (11.W4-A) ***
    // Пештар `app/auth.tsx` аз ин қоида берун буд: backend барои консол ҳеҷ
    // endpoint-и auth надошт ва провайдер маҷбур буд `client.login()`,
    // `client.me()` ва `client.logout()`-и КОРМАНДӢ-ро даъват кунад — маҳз
    // ҳамон се сатр ду сессияро ба ҳам мебастанд. Ҳоло ҳама чиз тавассути
    // `client.platform.auth.*` меравад ва истисно лозим НЕСТ.
    const offenders: string[] = [];
    for (const file of sourceFiles()) {
      const relativePath = relative(APP_ROOT, file);
      const content = codeOf(file);
      for (const match of content.matchAll(/client\.([a-zA-Z]+)/g)) {
        if (match[1] !== "platform") offenders.push(`${relativePath}: client.${match[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("never parses server money in the UI layer", () => {
    // `mrr`/`arr` сатрҳои `Decimal(16,2)` мебошанд ва танҳо АЙНАН чоп
    // мешаванд. `parseFloat("41250.10") * 12` рақами дигар медиҳад ва
    // ҳисоботи платформа бо худаш баҳс мекард.
    const offenders: string[] = [];
    for (const file of sourceFiles()) {
      const content = codeOf(file);
      for (const forbidden of ["parseFloat", "parseInt"]) {
        if (content.includes(forbidden)) {
          offenders.push(`${relative(APP_ROOT, file)}: ${forbidden}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
