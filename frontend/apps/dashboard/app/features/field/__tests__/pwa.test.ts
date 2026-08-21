// Тестҳои қабати PWA: `viewport`, манифест, Service Worker ва ҳадди ЛАМС.
//
// *** ЧАРО ИН ТЕСТҲО ФАЙЛҲОРО АЗ ДИСК МЕХОНАНД ***
// `manifest.json` ва `sw.js` аз қабати build НАМЕГУЗАРАНД — онҳо ҳамон тавр,
// ки навишта шудаанд, ба браузер мераванд. Нусхаи мувозии қоидаҳои онҳо дар
// TypeScript рӯзе аз файли ҳақиқӣ ҷудо мешуд ва тест ҳамоно сабз мемонд. Аз ин
// рӯ ин ҷо маҳз файли ФИРИСТОДАШАВАНДА хонда ва ИҶРО карда мешавад.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { viewport as rootViewport } from "../../../layout";
import { metadata as fieldMetadata } from "../../../(field)/layout";
import {
  FIELD_INPUT_FONT_SIZE,
  FIELD_PWA_SCOPE,
  FIELD_START_URL,
  FIELD_SW_URL,
  FIELD_THEME_COLOR,
  FIELD_TOUCH_TARGET_MIN,
  fieldRoutes,
} from "../shared/constants";
import { FIELD_SHARED_CSS } from "../shared/styles";
import { FIELD_SW_SKIP_WAITING } from "../shared/serviceWorker";

/**
 * Директорияи `public/`-и барнома.
 *
 * *** ЧАРО НА `import.meta.url` ***
 * Муҳити тест `jsdom` аст ва дар он глобали `URL` ба худи jsdom тааллуқ дорад,
 * на ба Node. `new URL(relative, import.meta.url)` дар он ҷо роҳи ГУМРОҲ
 * медиҳад (масалан `C:\public\…`) ё умуман схемаи ғайри-`file` бармегардонад.
 * Ҷустуҷӯи болораванда аз директорияи ҷорӣ аз ин доми муҳит озод аст ва аз он
 * ҷое, ки vitest оғоз шудааст, вобаста нест.
 */
const PUBLIC_DIR = (() => {
  let current = resolve(process.cwd());
  for (let depth = 0; depth < 8; depth += 1) {
    const candidate = join(current, "public");
    if (existsSync(join(candidate, "manifest.json"))) return candidate;
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error("Директорияи `public/` бо `manifest.json` ёфт нашуд");
})();

const publicFile = (name: string): string => join(PUBLIC_DIR, name);

const readPublic = (name: string): string => readFileSync(publicFile(name), "utf8");

// =============================================================================
// 1. `viewport` — нуқси мавҷуда, ки ин мавҷ баст
// =============================================================================

describe("PWA · viewport-и қабати решагӣ", () => {
  it("`width=device-width` ва `initialScale` эълон мешаванд", () => {
    // То ин мавҷ `app/layout.tsx` `viewport` УМУМАН надошт ва браузери мобилӣ
    // саҳифаро дар viewport-и хаёлии ≈980px месохт ва фишурда нишон медод.
    expect(rootViewport).toBeDefined();
    expect(rootViewport.width).toBe("device-width");
    expect(rootViewport.initialScale).toBe(1);
  });

  it("зуми корбарро НАМЕБАНДАД", () => {
    // *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД ***
    // `user-scalable=no` ва `maximum-scale` роҳи «осон»-и бастани зуми худкори
    // iOS-анд ва маҳз онҳо WCAG 1.4.4-ро мешикананд: коргари 50-сола дар нури
    // офтоб бе зум бе роҳ мемонад. Мушкили аслӣ бо роҳи ДУРУСТ ҳал шудааст —
    // `font-size: ${FIELD_INPUT_FONT_SIZE}px` дар худи майдони воридот.
    expect(rootViewport.userScalable).toBeUndefined();
    expect(rootViewport.maximumScale).toBeUndefined();
  });
});

// =============================================================================
// 2. Манифест
// =============================================================================

describe("PWA · manifest.json", () => {
  const manifest = JSON.parse(readPublic("manifest.json")) as Record<string, unknown>;

  it("доира МАҲЗ `/field/` аст", () => {
    // *** ТЕСТИ ҲАЛКУНАНДАИ ИН ФАЙЛ ***
    // Доира саҳифаҳои таҳти назорати Service Worker-ро муайян мекунад. Бо
    // доираи `/` ҳар саҳифаи dashboard идора мешуд ва ҳамаи қисмҳои bundle-и он
    // (≈7 MB) ба кэши телефони коргар мерафтанд. `/field/` инро аз реша
    // мебандад.
    expect(manifest.scope).toBe("/field/");
    expect(manifest.scope).toBe(FIELD_PWA_SCOPE);
  });

  it("`start_url` дар ДОХИЛИ доира аст", () => {
    // *** ЧАРО ИН ҶУФТ ҶУДО САНҶИДА МЕШАВАД ***
    // Chrome ҳангоми таҳлил месанҷад, ки `start_url` дар доира бошад. Агар не —
    // он `scope`-и эълоншударо ПАРТОФТА, доираро аз директорияи `start_url`
    // месозад. Барои `start_url: "/field"` ин `/` медод, яъне маҳз ҳамон офате,
    // ки доираи `/field/` барои пешгирии он гузошта шудааст. Хатои хомӯш:
    // манифест «дуруст» менамояд, вале доира комилан дигар аст.
    const start = String(manifest.start_url);
    expect(start.startsWith(String(manifest.scope))).toBe(true);
    expect(start).toBe(FIELD_START_URL);
    // …ва он саҳифаи ВОҚЕӢ аст, на redirect: `/field` бо 308 ба `/field`
    // мерафт ва боз берун аз доира меафтод.
    expect(start).toBe(fieldRoutes.today);
  });

  it("режими барнома ва самти экран эълон шудаанд", () => {
    expect(manifest.display).toBe("standalone");
    expect(manifest.orientation).toBe("portrait");
    expect(manifest.theme_color).toBe(FIELD_THEME_COLOR);
    expect(manifest.background_color).toBeTruthy();
    expect(manifest.name).toBeTruthy();
    expect(manifest.short_name).toBeTruthy();
  });

  it("иконаҳои 192, 512 ва `maskable` ҳастанд", () => {
    const icons = manifest.icons as { sizes: string; purpose: string; src: string }[];
    const any = icons.filter((icon) => icon.purpose === "any").map((icon) => icon.sizes);
    const maskable = icons.filter((icon) => icon.purpose === "maskable").map((icon) => icon.sizes);

    expect(any).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    // Бе `maskable` Android иконаро дар доираи худ мебурад ва канори ҳарф гум
    // мешуд — иконаи «нимкора» дар экрани асосӣ.
    expect(maskable).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  });

  it("ҳар файли икона воқеан дар диск ҳаст ва PNG-и ҳақиқист", () => {
    const icons = manifest.icons as { src: string }[];
    for (const icon of icons) {
      const bytes = readFileSync(publicFile(icon.src.replace(/^\//, "")));
      // Имзои PNG — файли холӣ ё HTML-и 404 ин ҷо намегузарад.
      expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    }
  });

  it("иконаи iOS низ ҳаст — вагарна iPhone СУРАТИ саҳифаро мегирад", () => {
    // iOS манифестро намебинад ва танҳо `apple-touch-icon`-ро мегирад. Ин тест
    // ҳалқаро мебандад: истиноди `(field)/layout.tsx` ва файли воқеӣ.
    const apple = fieldMetadata.icons as { apple: { url: string }[] };
    const url = apple.apple[0]?.url ?? "";
    expect(url).toBeTruthy();
    const bytes = readFileSync(publicFile(url.replace(/^\//, "")));
    expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it("манифест маҳз аз қабати `(field)` пайваст мешавад, на аз реша", () => {
    // Дар қабати решагӣ он ба ҲАР саҳифаи dashboard мерасид ва браузер таклифи
    // «барномаро насб кунед»-ро дар `/projects` низ нишон медод — барномае, ки
    // ба `/field/today` мекушояд.
    expect(fieldMetadata.manifest).toBe("/manifest.json");
  });
});

// =============================================================================
// 3. Service Worker — ИҶРОИ файли ҳақиқӣ
// =============================================================================

/** Кэши сохта — ҳар навишт сабт мешавад. */
interface FakeCache {
  puts: { url: string }[];
  entries: Map<string, unknown>;
}

interface SwSandbox {
  self: Record<string, unknown>;
  cache: FakeCache;
  listeners: Map<string, (event: unknown) => void>;
  fetchMock: ReturnType<typeof vi.fn>;
}

/**
 * `public/sw.js`-ро дар муҳити сохта ИҶРО мекунад.
 *
 * Файл ҳамаи глобалҳоро тавассути `self` даъват мекунад (ҳамон тавре ки дар
 * Service Worker-и ҳақиқӣ), бинобар ин иваз кардани ЯК объект кифоя аст —
 * polyfill-и пурраи SW лозим нест ва ҳеҷ нусхаи мувозии қоидаҳо пайдо
 * намешавад.
 */
function loadServiceWorker(): SwSandbox {
  const source = readPublic("sw.js");

  const cache: FakeCache = { puts: [], entries: new Map() };
  const listeners = new Map<string, (event: unknown) => void>();

  const cacheObject = {
    put: async (request: { url: string }, response: unknown) => {
      cache.puts.push({ url: request.url });
      cache.entries.set(request.url, response);
    },
    add: async () => undefined,
    match: async (request: { url: string }) => cache.entries.get(request.url),
  };

  const fetchMock = vi.fn(async (request: { url: string }) => makeResponse(request.url));

  const selfStub: Record<string, unknown> = {
    location: { origin: "https://app.example.com" },
    URL,
    Response,
    Request: class {
      url: string;
      constructor(input: string) {
        this.url = new URL(input, "https://app.example.com").toString();
      }
    },
    caches: {
      open: async () => cacheObject,
      keys: async () => [],
      delete: async () => true,
      match: async (target: { url: string } | string) => {
        const key = typeof target === "string" ? target : target.url;
        return cache.entries.get(key);
      },
    },
    clients: { claim: async () => undefined },
    skipWaiting: vi.fn(),
    fetch: fetchMock,
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      listeners.set(type, handler);
    },
  };

  // eslint-disable-next-line no-new-func -- маҳз ҳадаф: иҷрои файли ФИРИСТОДАШАВАНДА.
  const run = new Function("self", source);
  run(selfStub);

  return { self: selfStub, cache, listeners, fetchMock };
}

/** Ҷавоби «оддии» ҳамон origin — маҳз он чи ба кэш иҷозат дорад. */
function makeResponse(url: string, init: { status?: number; type?: string } = {}): unknown {
  const { status = 200, type = "basic" } = init;
  return {
    url,
    status,
    ok: status >= 200 && status < 300,
    type,
    clone() {
      return this;
    },
  };
}

/** Дархости сохта. */
function makeRequest(
  path: string,
  init: { method?: string; mode?: string } = {}
): { url: string; method: string; mode: string } {
  const { method = "GET", mode = "no-cors" } = init;
  return { url: `https://app.example.com${path}`, method, mode };
}

/** Ҳодисаи `fetch`-и сохта — `respondWith` ҷавобро нигоҳ медорад. */
function dispatchFetch(sandbox: SwSandbox, request: ReturnType<typeof makeRequest>) {
  const handler = sandbox.listeners.get("fetch");
  if (handler === undefined) throw new Error("sw.js ҳодисаи `fetch`-ро сабт накардааст");

  let responded: Promise<unknown> | null = null;
  handler({
    request,
    respondWith: (value: Promise<unknown>) => {
      responded = value;
    },
  });
  return responded as Promise<unknown> | null;
}

describe("PWA · service worker · сабти ҳодисаҳо", () => {
  it("ҳар чор ҳодисаи лозимиро сабт мекунад", () => {
    const sandbox = loadServiceWorker();
    expect([...sandbox.listeners.keys()].sort()).toEqual(
      ["activate", "fetch", "install", "message"].sort()
    );
  });

  it("ҳангоми насб ХУДКОР ҷои нусхаи кӯҳнаро НАМЕГИРАД", () => {
    // `skipWaiting()` дар `install` набояд бошад: гузариши худкор саҳифаро дар
    // мобайни кор аз нав бор мекард ва маълумоти нонигоҳдошта гум мешуд.
    // Корбар худаш тавассути навори «Нав кардан» иҷозат медиҳад.
    const sandbox = loadServiceWorker();
    expect(sandbox.self.skipWaiting).not.toHaveBeenCalled();
  });

  it("танҳо бо паёми ошкор ба нусхаи нав мегузарад", () => {
    const sandbox = loadServiceWorker();
    const handler = sandbox.listeners.get("message");
    expect(handler).toBeDefined();

    handler?.({ data: { type: "чизи дигар" } });
    expect(sandbox.self.skipWaiting).not.toHaveBeenCalled();

    // Қимат бо ҳамон константае муқоиса мешавад, ки саҳифа мефиристад — ду
    // сатри ҷудо рӯзе аз ҳам фарқ мекарданд ва навсозӣ хомӯшона аз кор мемонд.
    handler?.({ data: { type: FIELD_SW_SKIP_WAITING } });
    expect(sandbox.self.skipWaiting).toHaveBeenCalled();
  });
});

describe("PWA · service worker · ҶАВОБИ API ҲЕҶ ГОҲ КЭШ НАМЕШАВАД", () => {
  // Ин муҳимтарин гурӯҳи тестҳои файл аст. Кэши SW дар диск мемонад, аз
  // `logout()` зинда мемонад ва ба корбари ДИГАРи ҳамон телефон дастрас аст.
  // Ҷавоби `/api/` ном, маош ва нархи қарордод дорад — гузоштани он ба кэш
  // ИХРОҶИ PII мебуд.

  it("`/api/` ҳатто ба `respondWith` намерасад", () => {
    const sandbox = loadServiceWorker();
    const responded = dispatchFetch(sandbox, makeRequest("/api/v1/construction/tasks/"));

    // Бе `respondWith` браузер дархостро ХУДАШ иҷро мекунад — ҳеҷ кэш, ҳеҷ
    // дасти SW.
    expect(responded).toBeNull();
    expect(sandbox.cache.puts).toEqual([]);
    expect(sandbox.fetchMock).not.toHaveBeenCalled();
  });

  it("қарори роҳҳои шахсӣ ҳамеша `network-only` аст", () => {
    const sandbox = loadServiceWorker();
    const mode = sandbox.self.bhflCacheMode as (request: unknown) => string;

    for (const path of [
      "/api/v1/me/",
      "/api/v1/workforce/attendance/",
      "/ws/notifications/",
      "/media/documents/scan.pdf",
      "/admin/",
      "/_next/data/build/field/today.json",
      "/_next/image?url=x",
    ]) {
      expect(mode(makeRequest(path))).toBe("network-only");
    }
  });

  it("посбони ДУЮМ навиштани ҷавоби API-ро рад мекунад", async () => {
    // Ҳатто агар рӯзе даъваткунанда хато кунад ва `putInCache`-ро мустақиман
    // барои `/api/` даъват намояд, маълумот ба диск НАМЕРАСАД. Такрори посбон
    // қасдан аст.
    const sandbox = loadServiceWorker();
    const put = sandbox.self.bhflPutInCache as (
      request: unknown,
      response: unknown
    ) => Promise<void>;

    const request = makeRequest("/api/v1/workforce/attendance/");
    await put(request, makeResponse(request.url));

    expect(sandbox.cache.puts).toEqual([]);
  });

  it("дархости НАВИШТАН (POST) кэш намешавад", async () => {
    const sandbox = loadServiceWorker();
    const mode = sandbox.self.bhflCacheMode as (request: unknown) => string;
    expect(mode(makeRequest("/field/tasks", { method: "POST", mode: "navigate" }))).toBe(
      "network-only"
    );
  });

  it("суроғаи cross-origin кэш намешавад", () => {
    const sandbox = loadServiceWorker();
    const mode = sandbox.self.bhflCacheMode as (request: unknown) => string;
    expect(mode({ url: "https://cdn.example.net/x.js", method: "GET", mode: "no-cors" })).toBe(
      "network-only"
    );
  });

  it("суроғаи НОШИНОС пешфарз ба `network-only` меафтад", () => {
    // Манъи ПЕШФАРЗ: сарҳади нави backend ё роҳи нави Next худ ба худ ба кэш
    // намеафтад. Иҷозат ҳамеша ОШКОР дода мешавад.
    const sandbox = loadServiceWorker();
    const mode = sandbox.self.bhflCacheMode as (request: unknown) => string;
    expect(mode(makeRequest("/some/new/endpoint"))).toBe("network-only");
    expect(mode(makeRequest("/dashboard", { mode: "navigate" }))).toBe("network-only");
  });
});

describe("PWA · service worker · shell-и офлайн", () => {
  it("асосҳои тағйирнопазир `cache-first` мегиранд", () => {
    const sandbox = loadServiceWorker();
    const mode = sandbox.self.bhflCacheMode as (request: unknown) => string;

    // `/_next/static/` номи hash-дор дорад — мазмуни он ҳеҷ гоҳ иваз намешавад.
    expect(mode(makeRequest("/_next/static/chunks/main-abc123.js"))).toBe("cache-first");
    expect(mode(makeRequest("/icons/icon-192.png"))).toBe("cache-first");
    expect(mode(makeRequest("/manifest.json"))).toBe("cache-first");
  });

  it("навигатсияи `/field/*` `network-first` мегирад ва ба кэш меафтад", async () => {
    const sandbox = loadServiceWorker();
    const request = makeRequest("/field/tasks", { mode: "navigate" });

    const responded = dispatchFetch(sandbox, request);
    expect(responded).not.toBeNull();
    await responded;

    // Шабака аввал даъват шуд…
    expect(sandbox.fetchMock).toHaveBeenCalled();
    // …ва HTML-и shell барои офлайн нигоҳ дошта шуд.
    expect(sandbox.cache.puts.map((entry) => entry.url)).toEqual([request.url]);
  });

  it("навигатсияи `/dashboard` кэш НАМЕШАВАД", async () => {
    // Маҳз ҳамин bundle-и вазнинро берун мемонад: агар корбар аз `/field` ба
    // dashboard гузарад, саҳифаи он ба кэши телефон намеафтад.
    const sandbox = loadServiceWorker();
    const responded = dispatchFetch(sandbox, makeRequest("/dashboard", { mode: "navigate" }));

    expect(responded).toBeNull();
    expect(sandbox.cache.puts).toEqual([]);
  });

  it("ҳангоми набудани шабака нусхаи захирашударо медиҳад", async () => {
    const sandbox = loadServiceWorker();
    const request = makeRequest("/field/tasks", { mode: "navigate" });

    // Аввал бо шабака — сатр ба кэш меафтад.
    await dispatchFetch(sandbox, request);
    expect(sandbox.cache.entries.has(request.url)).toBe(true);

    // Баъд шабака меафтад — ҷавоб ҳамоно меояд.
    sandbox.fetchMock.mockRejectedValueOnce(new Error("офлайн"));
    const offline = await dispatchFetch(sandbox, request);
    expect(offline).toBeDefined();
    expect((offline as { url: string }).url).toBe(request.url);
  });

  it("ҷавоби нокомил ба кэш намеравад", async () => {
    // 404/500 ва ҷавоби `opaque` набояд «ҳақиқати захирашуда» шаванд: як
    // хатои лаҳзавӣ ба хатои ДОИМИИ офлайн табдил меёфт.
    const sandbox = loadServiceWorker();
    const put = sandbox.self.bhflPutInCache as (r: unknown, x: unknown) => Promise<void>;
    const request = makeRequest("/field/tasks", { mode: "navigate" });

    await put(request, makeResponse(request.url, { status: 500 }));
    await put(request, makeResponse(request.url, { type: "opaque" }));

    expect(sandbox.cache.puts).toEqual([]);
  });

  it("рӯйхати пешакӣ танҳо саҳифаи shell ва иконаҳоро дорад", () => {
    // Рӯйхати дароз насбро суст ва шикананда мекард — қисмҳои JS номи hash-дор
    // доранд ва дар ин ҷо номбар шуда наметавонанд.
    const sandbox = loadServiceWorker();
    const precache = sandbox.self.BHFL_PRECACHE as string[];

    expect(precache).toContain(fieldRoutes.today);
    expect(precache.filter((path) => path.startsWith("/api/"))).toEqual([]);
  });

  it("доираи сабт ва суроғаи файл бо доимиҳои саҳифа мувофиқанд", () => {
    // `sw.js` дар решаи `public/` мехобад, яъне доираи ПЕШФАРЗи он `/` мебуд.
    // Саҳифа онро ошкоро ба `/field/` маҳдуд мекунад.
    expect(FIELD_SW_URL).toBe("/sw.js");
    expect(readPublic("sw.js")).toContain('"/field/"');
  });
});

// =============================================================================
// 4. Ҳадди ЛАМС
// =============================================================================

describe("PWA · ҳадафи ламс", () => {
  it("ҳадди ақал 48px аст", () => {
    // 48dp — ҳадди Material ва WCAG 2.2 (2.5.8). Дар майдон корбар бо дасткаш
    // ва бо як даст кор мекунад.
    expect(FIELD_TOUCH_TARGET_MIN).toBeGreaterThanOrEqual(48);
  });

  it("ҳар унсури ламсшаванда ҳамон константаро дар CSS мегирад", () => {
    // Тест рақами КОНСТАНТАро месанҷад, на рақами дастиро: вагарна CSS ва тест
    // ду ҳақиқати ҷудо мешуданд ва ҳеҷ гейт фарқро намедид.
    const rule = `min-height: ${FIELD_TOUCH_TARGET_MIN}px`;
    for (const selector of [".bhfl-nav-item", ".bhfl-touch", ".bhfl-btn", ".bhfl-input"]) {
      const block = FIELD_SHARED_CSS.split(selector)[1] ?? "";
      expect(block.slice(0, 200)).toContain(rule);
    }
  });

  it("майдони воридот 16px аст — зуми худкори iOS", () => {
    expect(FIELD_INPUT_FONT_SIZE).toBe(16);
    expect(FIELD_SHARED_CSS).toContain(`font-size: ${FIELD_INPUT_FONT_SIZE}px`);
  });

  it("навори поёнӣ `safe-area-inset-bottom`-ро ҳисоб мекунад", () => {
    // *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД ***
    // Дар iPhone-и дорои home indicator сатри поёнии экран ба нишондиҳандаи
    // системавӣ тааллуқ дорад. Бе ин фосила банди панҷум ба ҷои гузариш
    // нишондиҳандаи системаро фаъол мекард — корбар «барнома кор намекунад»
    // мегуфт. Дар тамоми лоиҳа ин ягона ҷои истифодаи `env()` аст.
    const nav = FIELD_SHARED_CSS.split(".bhfl-nav {")[1]?.split("}")[0] ?? "";
    expect(nav).toContain("padding-bottom: env(safe-area-inset-bottom");
  });

  it("чархиши ламсӣ барои iOS эълон шудааст", () => {
    expect(FIELD_SHARED_CSS).toContain("-webkit-overflow-scrolling: touch");
    expect(FIELD_SHARED_CSS).toContain("touch-action: manipulation");
  });
});

// =============================================================================
// N. `controllerchange` — боркунии дубораи АВВАЛИН кушодани барнома
// =============================================================================
//
// *** НУҚСИ ВОҚЕӢ, КИ ИН БЛОК ОНРО МЕБАНДАД ***
// `useFieldServiceWorker` ба `controllerchange` обуна мешавад ва саҳифаро аз
// нав бор мекунад. Мақсад ЯГОНА аст: пас аз `SKIP_WAITING` нусхаи НАВ идораро
// мегирад ва саҳифа бояд онро бигирад. Вале ҳамон ҳодиса дар АВВАЛИН насб низ
// меояд, зеро `public/sw.js` дар `activate` `clients.claim()` мекунад — ва
// саҳифае, ки ҳанӯз ҳеҷ контроллер надошт, бе ҳеҷ сабаб reload мешуд.
//
// ЧЕНИ ЗИНДА (Chromium, стеки корӣ, профили тоза, як `goto`):
//     /field/today -> POST /auth/refresh/, GET /auth/me/,
//                     POST /auth/refresh/, GET /auth/me/      (ду мавҷ)
//     /projects    -> POST /auth/refresh/, GET /auth/me/       (як мавҷ)
// ва `GET /api/v1/field/today/` низ ду бор мерафт — маҳз он чи
// `e2e/manual/field/photo-upload.spec.ts` бо `toHaveLength(1)` мебандад.
//
// Ин ҷо ҲАРДУ ҳолат санҷида мешаванд: насби АВВАЛ (бе контроллер) reload
// НАКУНАД, ва НАВСОЗӢ (контроллери мавҷуд) reload КУНАД.

describe("PWA · Service Worker ва боркунии дубора", () => {
  interface Harness {
    reloads: () => number;
    fire: () => void;
  }

  /**
   * Муҳити SW-и сохта.
   *
   * `window` ЯКҶОЯ stub КАРДА НАМЕШАВАД: `renderHook` ба худи `window`-и jsdom
   * ниёз дорад ва ивазкунии он React-ро бо «Should not already be working»
   * мекушад (санҷида шуд). Иваз мешавад ТАНҲО `window.location` — ҳамон як
   * чизе, ки санҷиданӣ аст.
   */
  function mountHarness(hadController: boolean): Harness {
    const listeners: Array<() => void> = [];
    let reloads = 0;

    vi.stubGlobal("navigator", {
      serviceWorker: {
        controller: hadController ? {} : null,
        register: vi.fn().mockResolvedValue({
          waiting: null,
          installing: null,
          addEventListener: () => undefined,
        }),
        addEventListener: (type: string, listener: () => void) => {
          if (type === "controllerchange") listeners.push(listener);
        },
        removeEventListener: () => undefined,
      },
    });

    const original = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      writable: true,
      value: {
        ...original,
        reload: () => {
          reloads += 1;
        },
      },
    });
    restore = () => {
      Object.defineProperty(window, "location", {
        configurable: true,
        writable: true,
        value: original,
      });
      vi.unstubAllGlobals();
    };

    return {
      reloads: () => reloads,
      fire: () => {
        for (const listener of listeners) listener();
      },
    };
  }

  let restore: () => void = () => undefined;
  afterEach(() => {
    restore();
    restore = () => undefined;
  });

  it("насби АВВАЛ (`clients.claim()`) саҳифаро аз нав бор НАМЕКУНАД", async () => {
    const { useFieldServiceWorker } = await import("../shared/serviceWorker");
    const { renderHook } = await import("@testing-library/react");
    const harness = mountHarness(false);
    const { unmount } = renderHook(() => useFieldServiceWorker());
    harness.fire();
    expect(harness.reloads()).toBe(0);
    // Ошкоро — то тозакунии effect ҳанӯз `navigator`-и сохтаро бинад.
    unmount();
  });

  it("НАВСОЗӢ (контроллери мавҷуд) саҳифаро ЯК бор аз нав бор мекунад", async () => {
    const { useFieldServiceWorker } = await import("../shared/serviceWorker");
    const { renderHook } = await import("@testing-library/react");
    const harness = mountHarness(true);
    const { unmount } = renderHook(() => useFieldServiceWorker());
    harness.fire();
    harness.fire();
    expect(harness.reloads()).toBe(1);
    unmount();
  });
});
