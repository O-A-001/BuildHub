// Канали зинда (Phase 14) — ЯК ҷои танзим ва ЯК socket.
//
// *** КАМБУДИИ ВОҚЕӢ, КИ ИН ФАЙЛ МЕБАНДАД ***
// `configureRealtime` ИДЕМПОТЕНТ НЕСТ: ҳар даъват пайвасти пешинаро пурра
// мебандад (`connection?.shutdown()`), сарфи назар аз шумораи компонентҳои
// обунашуда. То Phase 14 ду ҷои даъват буд (`crm/layout.tsx` ва
// `construction/analytics/page.tsx`) ва онҳо кам вақт ба ҳам мерасиданд.
//
// Зангӯла ин ҳолатро тағйир медиҳад: он дар ҲАР саҳифа ҳаст. Бо се ҷои даъват
// ҳар гузариш аз `/crm` `configureRealtime(null)`-и қабати CRM-ро иҷро мекард
// ва socket-и зангӯларо МЕКУШТ. Ин тестҳо ду чизро сабт мекунанд:
//
//   1. дар тамоми `app/**` ЯГОНА ҷои даъват мондааст — `(protected)/layout.tsx`;
//   2. даъвати такрорӣ воқеан socket-ро мекушад (яъне идемпотентӣ ФАРЗ карда
//      намешавад ва ҳалли «як ҷои танзим» ҳатмист).

import { afterEach, describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  REALTIME_NOTIFICATION_PREFIX,
  configureRealtime,
  type RealtimeConfig,
} from "../../realtime";
import { useRealtime } from "../../realtime";
import { renderHook, act } from "@testing-library/react";

/**
 * Решаи `app/**`.
 *
 * `import.meta.url` ин ҷо кор НАМЕКУНАД: дар муҳити `jsdom` Vitest онро ба
 * суроғаи `http://localhost/...` табдил медиҳад ва `fileURLToPath` бо
 * «The URL must be of scheme file» мепартояд. `process.cwd()` бошад ҳамеша
 * решаи худи workspace аст (`vitest.config.ts` дар ҳамон ҷо меистад).
 */
const APP_ROOT = join(process.cwd(), "app");

/** Ҳамаи файлҳои `.ts`/`.tsx`-и `app/**` ба ҷуз худи тестҳо. */
function sourceFiles(root: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(root)) {
    const path = join(root, entry);
    if (statSync(path).isDirectory()) {
      if (entry === "node_modules" || entry === ".next") continue;
      out.push(...sourceFiles(path));
      continue;
    }
    if (!/\.tsx?$/.test(entry)) continue;
    if (path.includes("__tests__")) continue;
    out.push(path);
  }
  return out;
}

afterEach(() => {
  configureRealtime(null);
});

/**
 * Оё ин САТР даъвати танзим аст?
 *
 * *** ЧАРО САТР БА САТР, НА ТОЗАКУНИИ ЭЗОҲҲО ***
 * Кӯшиши аввал эзоҳҳоро бо regex мебурид ва ХОМӮШОНА мешикаст: дар
 * `(protected)/layout.tsx` як эзоҳи `//` роҳи `packages/i18n/src/customerPortal/*`
 * -ро дар бар мегирад, ва `/*`-и он бо аввалин `*​/`-и JSX-и поёнтар ҷуфт
 * мешуд — таҳлилгар тамоми миёнаи файлро мехӯрд ва даъвати ВОҚЕИРО гум мекард.
 * Тест сабз мешуд, дар ҳоле ки гейт умуман кор намекард.
 *
 * Даъвати воқеӣ ҳамеша сатрро ОҒОЗ мекунад (ё пас аз `return () =>` меояд), ва
 * ҳар эзоҳ бо `//`, `*` ё `/*` сар мешавад — ҳеҷ кадоме ба ин намуна рост
 * намеояд.
 */
function isConfigureCall(line: string): boolean {
  return /^\s*(?:return\s*\(\)\s*=>\s*)?(?:configureCrmRealtime|configureRealtime)\s*\(/.test(
    line,
  );
}

describe("канали зинда · ЯК ҷои танзим", () => {
  it("танҳо `(protected)/layout.tsx` каналро танзим мекунад", () => {
    const callers = sourceFiles(APP_ROOT)
      .map((path) => ({
        relative: path
          .slice(APP_ROOT.length)
          .replace(/\\/g, "/")
          .replace(/^\//, ""),
        lines: readFileSync(path, "utf8").split("\n"),
      }))
      .filter((file) => file.lines.some(isConfigureCall))
      .map((file) => file.relative);

    // `features/realtime/index.ts` танҳо содирот мекунад ва даъват НАМЕКУНАД;
    // `useCrmRealtime.ts` функсияро ЭЪЛОН мекунад (`export function …`), ва
    // эълон низ сатрро бо `export` оғоз мекунад, на бо номи функсия.
    expect(callers).toEqual(["(protected)/layout.tsx"]);
  });

  it("префикси рӯйдоди огоҳинома лифофаи consumer-ро мегирад", () => {
    // `NotificationConsumer` `{"type": "notification", "data": {…}}` мефиристад
    // ва `parseRealtimeMessage` номро аз `data.event` мегирад; агар он набошад,
    // номи лифофа истифода мешавад. Ҳарду шакл бо ҳамин ЯК префикс мегузаранд.
    expect("notification".startsWith(REALTIME_NOTIFICATION_PREFIX)).toBe(true);
    expect(
      "notification.created".startsWith(REALTIME_NOTIFICATION_PREFIX),
    ).toBe(true);
  });
});

describe("канали зинда · даъвати такрорӣ пайвастро мекушад", () => {
  it("`configureRealtime` идемпотент НЕСТ — socket аз нав сохта мешавад", async () => {
    // Маҳз ҳамин рафтор сабабест, ки ҳалли «як ҷои танзим» интихоб шуд.
    const closed: number[] = [];
    let created = 0;

    const config = (): RealtimeConfig => ({
      getToken: () => "tok",
      getTicket: async () => "ticket",
      socketFactory: () => {
        const id = (created += 1);
        return {
          send: () => undefined,
          close: () => closed.push(id),
          onopen: null,
          onclose: null,
          onmessage: null,
        };
      },
    });

    configureRealtime(config());
    const view = renderHook(() => useRealtime());
    // `getTicket` асинхронист — як гардиши микровазифа лозим аст.
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(created).toBe(1);

    // Даъвати ДУЮМ (маҳз он чизе, ки қабати CRM мекард) пайвасти пешинаро
    // мебандад, гарчанде компонент ҳанӯз онро истифода мебарад.
    await act(async () => {
      configureRealtime(config());
      await Promise.resolve();
    });
    expect(closed).toContain(1);

    view.unmount();
  });
});
