// Танзимоти Playwright барои тестҳои E2E-и браузерӣ.
//
// Тестҳо ба стеки ВОҚЕИИ кориро мезананд (nginx -> frontend + /api/v1 -> backend),
// бинобар ин ин ҷо ягон `webServer` эълон намешавад: суроға аз `E2E_BASE_URL`
// гирифта мешавад ва пешфарз ба стеки маҳаллии docker ишора мекунад.

import { defineConfig, devices } from "@playwright/test";

/**
 * Суроғаи стек. Дар CI онро тавассути `E2E_BASE_URL` иваз кардан мумкин аст.
 *
 * ДИҚҚАТ: пешфарз ҲАТМАН `localhost` аст, на `127.0.0.1`. Frontend ҳангоми
 * build қимати `NEXT_PUBLIC_API_BASE_URL=http://localhost:8081/api/v1`-ро дар
 * худ мегирад (ниг. `docker-compose.yml`). Агар саҳифа аз `127.0.0.1` кушода
 * шавад, дархостҳои API ба origin-и ДИГАР мераванд: CORS онҳоро манъ мекунад ва
 * cookie-и `SameSite=Lax`-и `bh_refresh` фиристода намешавад — воридшавӣ бо
 * «Хатои дохилӣ» шикаст мехӯрад. Ҳангоми иваз кардани `E2E_BASE_URL` он бояд
 * бо ҳамон host-е мувофиқ бошад, ки дар `NEXT_PUBLIC_API_BASE_URL` аст.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:8081";

export default defineConfig({
  testDir: "./e2e",
  // Ҳамаи фикстураҳо маълумоти худро месозанд, вале як стеки муштарак аст —
  // бинобар ин иҷрои пайдарпай натиҷаи такроршавандатар медиҳад.
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: "e2e/.report", open: "never" }],
  ],
  outputDir: "e2e/.artifacts",
  use: {
    baseURL,
    // Cookie-и `bh_refresh` `SameSite=Lax` аст ва аз болои http кор мекунад.
    ignoreHTTPSErrors: true,
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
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
