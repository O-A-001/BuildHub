/// <reference types="vite/client" />
// ↑ `import.meta.glob` (поён) трансформи VITE аст ва бе ин истинод `tsc`
//   онро намешиносад. Он бояд АЙНАН ҳамчун `import.meta.glob(…)` навишта
//   шавад — ҳар cast трансформро мешиканад.

// ГЕЙТИ РОҲҲО: ҳар роҳе, ки дар доимиҳои `*Routes` навишта шудааст, бояд дар
// дарахти `app/` саҳифаи ВОҚЕӢ дошта бошад.
//
// *** ЧАРО ИН ТЕСТ ҲАСТ ***
// Истиноди мурда хатои ХОМӮШ аст: TypeScript онро намебинад (сатр сатр аст),
// ESLint онро намебинад, ва тести саҳифа танҳо мегӯяд «href дуруст аст» —
// вале намегӯяд, ки дар он суроға саҳифа ҲАСТ. Дар аудити Phase 18 маҳз ҳамин
// холигӣ ду истиноди 404-ро зинда нигоҳ дошта буд:
//   * `/workforce/qualifications`        — 5 корти сертификат дар `/workforce`
//   * `/construction/inspection-templates` — тугма дар `/construction/inspections`
// Ҳарду солим ба назар мерасиданд ва ҳарду тест доштанд. Ин тест ҳардуро дар
// як иҷро мегирад — бе браузер, бе сервер, танҳо файлҳо.
//
// ЧӢ САНҶИДА НАМЕШАВАД: суроғаи БЕРУНӢ (`http…`), роҳи ПРЕФИКС (бо `/` анҷом
// меёбад — он барои сохтани URL аст, на истинод) ва роҳи API-и backend.

import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// =============================================================================
// 1. Дарахти маршрутҳои воқеӣ аз `app/`
// =============================================================================
//
// Реша аз ҶОЙГИРШАВИИ ҳамин файл ёфта мешавад, на аз `process.cwd()`: vitest
// метавонад аз реши monorepo ё аз худи app давонда шавад ва тест набояд аз он
// вобаста бошад.

function findAppDir(start: string): string {
  let dir = start;
  for (;;) {
    if (existsSync(join(dir, "next.config.js")) && existsSync(join(dir, "app"))) {
      return join(dir, "app");
    }
    const parent = dirname(dir);
    if (parent === dir) throw new Error("Директорияи `app/` ёфт нашуд");
    dir = parent;
  }
}

const APP_DIR = findAppDir(dirname(fileURLToPath(import.meta.url)));

/** Қимати ҷойивазкунӣ барои ёварони динамикӣ (`(id) => …`). */
const PARAM = "__param__";

/** Файлҳое, ки маршрути ВОҚЕӢ месозанд. */
const ROUTE_FILES = new Set(["page.tsx", "page.ts", "page.jsx", "page.js", "route.ts", "route.js"]);

/** Як сегменти шаблон: номи собит, `*` (динамикӣ) ё `**` (catch-all). */
type RoutePattern = readonly string[];

function collectRoutes(dir: string, segments: readonly string[], out: RoutePattern[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const name = entry.name;

    if (entry.isDirectory()) {
      // `node_modules`, `__tests__` ва папкаҳои ХУСУСИИ Next (`_harness`,
      // `_components`) маршрут намесозанд.
      if (name === "node_modules" || name === "__tests__" || name.startsWith("_")) continue;
      // `@slot` — parallel route: URL-и худро НАДОРАД.
      if (name.startsWith("@")) continue;

      let next: readonly string[];
      if (/^\(.+\)$/.test(name)) {
        next = segments; // route group — дар URL дида намешавад
      } else if (/^\[{1,2}\.\.\..+\]{1,2}$/.test(name)) {
        next = [...segments, "**"];
      } else if (/^\[.+\]$/.test(name)) {
        next = [...segments, "*"];
      } else {
        next = [...segments, name];
      }
      collectRoutes(join(dir, name), next, out);
      continue;
    }

    if (ROUTE_FILES.has(name)) out.push(segments);
  }
}

const ROUTE_PATTERNS: RoutePattern[] = [];
collectRoutes(APP_DIR, [], ROUTE_PATTERNS);

/**
 * Оё сегментҳои роҳ ба шаблон мувофиқанд?
 *
 * Сегменти `PARAM` (қимате, ки мо ба ёварони динамикӣ додем) ТАНҲО ба сегменти
 * динамикӣ мувофиқ мешавад — вагарна `/finance/projects/${id}` метавонист бо
 * саҳифаи собити `/finance/projects/new` «мувофиқ» шавад ва хатогӣ пинҳон монад.
 */
function matchesPattern(segments: readonly string[], pattern: RoutePattern): boolean {
  let i = 0;
  for (; i < pattern.length; i += 1) {
    const expected = pattern[i];
    if (expected === "**") return segments.length > i;
    if (i >= segments.length) return false;
    const actual = segments[i];
    if (expected === "*") continue;
    if (actual === PARAM) return false;
    if (actual !== expected) return false;
  }
  return segments.length === i;
}

function routeExists(pathname: string): boolean {
  const segments = pathname.split("/").filter((part) => part !== "");
  return ROUTE_PATTERNS.some((pattern) => matchesPattern(segments, pattern));
}

// =============================================================================
// 2. Ҷамъоварии роҳҳо аз доимиҳо
// =============================================================================
//
// Ҳар модули `constants.ts`/`routes.ts`-и `features/` ВОҚЕАН ворид карда
// мешавад — на бо regex хонда мешавад. Ҳамин тавр объекти воқеии иҷро санҷида
// мешавад ва ҳеҷ таҳлилгари сатр аз шакли нави навиштан намемонад.

const MODULES = import.meta.glob<Record<string, unknown>>(
  ["../**/constants.ts", "../**/routes.ts"],
  { eager: true }
);

interface RouteEntry {
  /** `features/workforce/insights/constants.ts` */
  module: string;
  /** `workforceRoutes.qualifications` */
  key: string;
  path: string;
}

/** Роҳи БЕРУНӢ ё ғайри-навигатсионӣ — санҷида намешавад. */
function isCheckable(value: string): boolean {
  if (!value.startsWith("/")) return false; // `http…`, `mailto:`, реша-и нисбӣ
  if (value.startsWith("//")) return false; // protocol-relative
  // Роҳи ПРЕФИКС: он барои `${prefix}/${id}` аст, на `href` — вагарна ҳар
  // префикс «маршрути нопадид» ҳисоб мешуд (18 натиҷаи бардурӯғи аудит).
  if (value.endsWith("/")) return false;
  return true;
}

/** Пораи query/hash-ро мепартояд: `/finance/costs?project=1` -> `/finance/costs`. */
function toPathname(value: string): string {
  const stop = Math.min(
    ...[value.indexOf("?"), value.indexOf("#")].filter((index) => index >= 0),
    value.length
  );
  return value.slice(0, stop);
}

function collectEntries(
  module: string,
  key: string,
  value: unknown,
  out: RouteEntry[],
  depth = 0
): void {
  if (typeof value === "string") {
    if (isCheckable(value)) out.push({ module, key, path: toPathname(value) });
    return;
  }

  if (typeof value === "function") {
    // Ёвари динамикӣ: ҳамаи аргументҳояш ID мебошанд.
    const build = value as (...args: string[]) => unknown;
    const built = build(...new Array<string>(Math.max(build.length, 1)).fill(PARAM));
    if (typeof built === "string" && isCheckable(built)) {
      out.push({ module, key: `${key}()`, path: toPathname(built) });
    }
    return;
  }

  if (depth < 3 && value !== null && typeof value === "object") {
    for (const [childKey, childValue] of Object.entries(value)) {
      collectEntries(module, `${key}.${childKey}`, childValue, out, depth + 1);
    }
  }
}

const ROUTE_ENTRIES: RouteEntry[] = [];
for (const [file, module] of Object.entries(MODULES)) {
  // `../warehouse/constants.ts` -> `features/warehouse/constants.ts`
  const name = file.replace(/^\.\.\//, "features/");
  for (const [exportName, exported] of Object.entries(module as Record<string, unknown>)) {
    // Танҳо ҷадвалҳои РОҲ: `qualityRoutes`, `EXECUTIVE_SOURCE_ROUTES` ва ғ.
    if (!/routes$/i.test(exportName)) continue;
    if (exported === null || typeof exported !== "object") continue;
    for (const [key, value] of Object.entries(exported as Record<string, unknown>)) {
      collectEntries(name, `${exportName}.${key}`, value, ROUTE_ENTRIES);
    }
  }
}

// =============================================================================
// 3. Худи гейт
// =============================================================================

describe("доимиҳои роҳ ба саҳифаҳои воқеии `app/` ишора мекунанд", () => {
  it("дарахти маршрутҳо ва ҷадвали доимиҳо холӣ НЕСТанд", () => {
    // Муҳофизат аз «сабзи бардурӯғ»: агар glob ё пайроҳа шиканад, тест бояд
    // фарёд занад, на хомӯшона 0 роҳро тасдиқ кунад.
    expect(ROUTE_PATTERNS.length).toBeGreaterThan(200);
    expect(ROUTE_ENTRIES.length).toBeGreaterThan(150);
    expect(routeExists("/workforce/certifications")).toBe(true);
    expect(routeExists("/workforce/this-page-does-not-exist")).toBe(false);
    // Сегменти динамикӣ бояд ба папкаи `[…]` мувофиқ шавад, на ба матни собит.
    expect(routeExists(`/finance/projects/${PARAM}`)).toBe(true);
    expect(routeExists(`/finance/${PARAM}`)).toBe(false);
  });

  it("ҳеҷ доимии роҳ ба 404 намебарад", () => {
    const dead = ROUTE_ENTRIES.filter((entry) => !routeExists(entry.path)).map(
      (entry) => `${entry.module} :: ${entry.key} -> ${entry.path}`
    );
    expect(dead).toEqual([]);
  });
});
