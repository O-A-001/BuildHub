// Танзимоти Playwright барои тестҳои E2E-и браузерӣ.
//
// Тестҳо ба стеки ВОҚЕИИ кориро мезананд (nginx -> frontend + /api/v1 -> backend),
// бинобар ин ин ҷо ягон `webServer` эълон намешавад: суроға аз `E2E_BASE_URL`
// гирифта мешавад ва пешфарз ба стеки маҳаллии docker ишора мекунад.

import fs from "node:fs";
import path from "node:path";

import { defineConfig, devices } from "@playwright/test";

/**
 * Суроғаи стек. Дар CI онро тавассути `E2E_BASE_URL` иваз кардан мумкин аст.
 *
 * ДИҚҚАТ: пешфарз ҲАТМАН `localhost` аст, на `127.0.0.1`. Frontend ҳангоми
 * build қимати `NEXT_PUBLIC_API_BASE_URL`-ро дар худ мегирад (ниг.
 * `docker-compose.yml`). Пешфарзи ҷорӣ НИСБӢ аст (`/api/v1`) ва он ҳамеша
 * same-origin мемонад — вале агар касе дар `.env` origin-и МУТЛАҚ гузорад
 * (масалан `http://localhost:8081/api/v1`) ва саҳифа аз `127.0.0.1` кушода
 * шавад, дархостҳои API ба origin-и ДИГАР мераванд: CORS онҳоро манъ мекунад ва
 * cookie-и `SameSite=Lax`-и `bh_refresh` фиристода намешавад — воридшавӣ бо
 * «Хатои дохилӣ» шикаст мехӯрад. Ҳангоми иваз кардани `E2E_BASE_URL` он бояд
 * бо ҳамон host-е мувофиқ бошад, ки дар `NEXT_PUBLIC_API_BASE_URL` аст.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:8081";

/**
 * Муҳофиз аз регрессия: origin-и саҳифа бояд бо origin-и API мувофиқ бошад.
 *
 * Ин маҳз ҳамон камбудиест, ки job-и `frontend-e2e` дар CI-ро мешикаст:
 * `E2E_BASE_URL` ба `127.0.0.1` ишора мекард, дар ҳоле ки
 * `NEXT_PUBLIC_API_BASE_URL` ба `localhost` — ва 12 тест бо паёмҳои норавшани
 * «element(s) not found» меафтоданд. Ин ҷо суст шикастан рад мешавад: агар
 * origin-ҳо фарқ кунанд, suite ФАВРАН бо сабаби возеҳ меафтад.
 */
function assertSameOrigin(): void {
  const envFile = path.resolve(__dirname, "..", ".env");
  if (!fs.existsSync(envFile)) return;

  const match = fs
    .readFileSync(envFile, "utf8")
    .match(/^\s*NEXT_PUBLIC_API_BASE_URL\s*=\s*(.+)$/m);
  if (!match) return;

  // Қимати НИСБӢ (`/api/v1`) — ҳолати ДУРУСТ, на хатогӣ: он ба таърифи худ
  // same-origin аст, пас ҳеҷ чиз санҷиданӣ нест. Ин ҷо `new URL(...)` бе base
  // бо `TypeError: Invalid URL` меафтод ва тамоми suite-ро дар лаҳзаи хондани
  // config мекушт — на дар як тест, балки ҳама якбора.
  // `match[1]` таҳти `noUncheckedIndexedAccess` метавонад `undefined` бошад:
  // regex гурӯҳи ҷамъоварӣ дорад, вале навъ инро намедонад. Муҳофиз арзон аст
  // ва хондани конфигро бехатар мекунад — хато дар ин ҷо тамоми suite-ро дар
  // лаҳзаи боркунӣ мекушад, на як тестро.
  const rawApiBase = match[1]?.trim();
  if (!rawApiBase || rawApiBase.startsWith("/")) return;

  const apiOrigin = new URL(rawApiBase).origin;
  const pageOrigin = new URL(baseURL).origin;
  if (apiOrigin !== pageOrigin) {
    throw new Error(
      `E2E_BASE_URL (${pageOrigin}) ба NEXT_PUBLIC_API_BASE_URL ` +
        `(${apiOrigin}) мувофиқ нест. Барои браузер инҳо origin-ҳои ҷудогонаанд: ` +
        `CORS дархостҳоро манъ мекунад ва cookie-и SameSite=Lax-и bh_refresh ` +
        `фиристода намешавад, бинобар ин ҳар тести воридшуда меафтад. ` +
        `Ҳарду бояд ҳамон host-ро истифода баранд.`,
    );
  }
}

assertSameOrigin();

/**
 * Ҳисоби файлҳои спеки `e2e/manual` — БАРОИ ОГОҲИИ ЗЕР.
 *
 * ЧАРО ҳисоб мешавад, на рақами собит навишта мешавад: рақами собит кӯҳна
 * мешавад ва маҳз ҳамон эътимоди дурӯғро месозад, ки ин ҷо шикастанӣ аст.
 */
function countManualSpecs(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  return fs.readdirSync(dir, { withFileTypes: true }).reduce((total, entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return total + countManualSpecs(full);
    return total + (entry.name.endsWith(".spec.ts") ? 1 : 0);
  }, 0);
}

/**
 * *** ЧАРО ИН ОГОҲӢ ВУҶУД ДОРАД ***
 *
 * `testIgnore` дар поён `e2e/manual/**`-ро БЕСАДО мепартояд. Ин қасдан аст
 * (маҷмӯаи вазнин набояд дар ҳар давр иҷро шавад), вале беовоз буданаш доме
 * сохт: `npm run test:e2e` бо «сабз» ва exit 0 анҷом меёфт, дар ҳоле ки садҳо
 * тест умуман коллексия ҳам намешуданд. Ҳеҷ ҷои код (`Makefile`, скриптҳо)
 * `E2E_MANUAL`-ро намегузошт, бинобар ин онҳо ҲЕҶ ГОҲ намедавиданд — вале аз
 * рӯи баромади суит инро фаҳмидан МУМКИН НАБУД.
 *
 * Ҳоло ҳар иҷрои пешфарз ошкоро мегӯяд, ки чанд файл партофта шуд ва бо кадом
 * фармон онҳоро давондан мумкин аст. Ин `testIgnore`-ро суст НАМЕКУНАД —
 * тақсимоти `core`/`manual` бетағйир мемонад; танҳо холигоҳ намоён мешавад.
 */
if (!process.env.E2E_MANUAL && !process.env.PW_MANUAL_NOTICE_SHOWN) {
  process.env.PW_MANUAL_NOTICE_SHOWN = "1";
  const skipped = countManualSpecs(path.resolve(__dirname, "e2e", "manual"));
  console.warn(
    `\n⚠  Playwright: ${skipped} файли спеки «e2e/manual/**» ПАРТОФТА ШУД ` +
      `(testIgnore).\n` +
      `   Ин давр ТАНҲО «e2e/core»-ро месанҷад — «сабз» ин ҷо регрессияи ` +
      `доменҳоро ИСБОТ НАМЕКУНАД.\n` +
      `   Барои давондани онҳо: npm run test:e2e:manual\n`,
  );
}

export default defineConfig({
  testDir: "./e2e",
  // ПЕШФАРЗ танҳо `e2e/core` медавад — маҷмӯаи сабуки ҳаррӯза.
  // Регрессияи пурраи доменҳо дар `e2e/manual/**` аст ва ҚАСДАН худкор
  // намедавад (300+ тест). Барои давондани он:
  //   npm run test:e2e:manual                      # ҳамааш
  //   npm run test:e2e:manual -- warehouse         # як домен
  // (роҳи дастӣ низ кор мекунад: $env:E2E_MANUAL=1; npx playwright test e2e/manual)
  testIgnore: process.env.E2E_MANUAL ? [] : ["**/manual/**"],
  // Ҳамаи фикстураҳо маълумоти худро месозанд, вале як стеки муштарак аст —
  // бинобар ин иҷрои пайдарпай натиҷаи такроршавандатар медиҳад.
  fullyParallel: false,
  workers: 1,
  // `.only`-и фаромӯшшуда маҷмӯаро то як тест кам мекунад ва CI сабз мемонад —
  // бинобар ин манъ БЕ ШАРТ аст, на танҳо дар CI: маҳаллан ҳам фавран меафтад.
  forbidOnly: true,
  retries: process.env.CI ? 1 : 0,
  // *** ЧАРО БУҶЕТИ ВАҚТ ЗЕРИ CPU-THROTTLE ВАСЕЪ МЕШАВАД ***
  // Мақсади `E2E_CPU_THROTTLE` (ниг. `support/fixtures.ts`) исботи он аст, ки
  // ҲАР интизорӣ ба ҲОЛАТ баста аст (data-hydrated, ҷавоби API, унсури DOM),
  // на ба вақт — тест зери CPU-и 20 карат сусттар ҳам бояд гузарад. Худи
  // timeout вале SLA-и латентӣ НЕСТ: агар CPU қасдан 20х суст карда шавад ва
  // буҷети деворӣ бетағйир монад, дарозтарин сенарияҳо (намоиш: сохтан +
  // тасдиқ + анҷом) на аз сабаби хато, балки аз ҳисоби худи handicap меафтанд
  // — дар сахтафзори мо ~105s лозим аст, ки аз 90s мегузарад, дар ҳоле ки бе
  // throttle ҳамон сенария зери 10s аст. Бинобар ин буҷет танҳо дар режими
  // throttle дучанд мешавад; ҳеҷ assertion ва ҳеҷ интизории ҳолат суст
  // намешавад.
  timeout: (process.env.CI ? 90_000 : 60_000) * (Number(process.env.E2E_CPU_THROTTLE ?? "0") > 1 ? 2 : 1),
  // Дар CI ҳамаи 9 контейнер, Chromium ва тестҳо дар як runner-и дуядрагӣ кор
  // мекунанд, бинобар ин дархости аввалини филтр метавонад аз ҳадди маҳаллӣ
  // дертар ҷавоб диҳад. Ин интизориро дароз мекунад, на assertion-ро суст.
  expect: { timeout: process.env.CI ? 30_000 : 15_000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: "e2e/.report", open: "never" }],
  ],
  outputDir: "e2e/.artifacts",
  use: {
    baseURL,
    // Cookie-и `bh_refresh` `SameSite=Lax` аст ва аз болои http кор мекунад.
    ignoreHTTPSErrors: true,
    actionTimeout: process.env.CI ? 30_000 : 20_000,
    // Навигатсияи App Router барои route-и нав payload-и RSC мегирад. Дар
    // runner-и дуядрагӣ, ки дар он 9 контейнер ва Chromium якҷоя кор мекунанд,
    // ин метавонад аз ҳадди маҳаллӣ хеле дертар анҷом ёбад.
    navigationTimeout: process.env.CI ? 60_000 : 30_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    locale: "ru-RU",
    timezoneId: "Asia/Dushanbe",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
