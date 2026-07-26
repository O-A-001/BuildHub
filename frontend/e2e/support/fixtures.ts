// Фикстураҳои муштарак.
//
// `authedPage` сессияро БЕ гузаштан аз формаи воридшавӣ месозад:
//   1. дар контексти браузер дархости `POST /auth/login/` иҷро мешавад —
//      cookie-и HttpOnly-и `bh_refresh` ҳамон ҷо гузошта мешавад;
//   2. `bh.company` ба localStorage навишта мешавад (интихоби ширкат);
//   3. ҳангоми боркунии саҳифа `AuthProvider` худаш `refresh` -> `me` мекунад.
//
// Ҳамин тавр ҳар тест сессияи ТОЗА мегирад. `storageState`-и муштарак кор
// намекунад, зеро токени refresh ГАРДИШ мекунад ва такрор истифода шуданаш
// тамоми оилаи токенҳоро бекор мекунад.
//
// `backend` бошад ба worker пайваст аст (`scope: "worker"`) — як сессия барои
// ҳамаи тестҳои worker кифоя аст ва ин ба маҳдудияти суръати `/auth/login/`
// (`THROTTLE_LOGIN`, пешфарз `10/min`) фишор намеорад.

import { test as base, type Page } from "@playwright/test";
import { Backend, COMPANY_STORAGE_KEY, apiLogin, type Session } from "./backend";

export interface WorkerFixtures {
  /** Клиенти backend бо сессияи ҷудогона (маълумоти тестӣ, ихтилофи версия). */
  backend: Backend;
}

export interface TestFixtures {
  /** Саҳифаи браузер бо сессияи барқароршуда. */
  authedPage: Page;
  /** Маълумоти сессияи саҳифаи `authedPage`. */
  session: Session;
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  backend: [
    // `baseURL` фикстураи сатҳи ТЕСТ аст, бинобар ин барои worker онро аз
    // танзимоти лоиҳа мегирем.
    async ({ playwright }, use, workerInfo) => {
      const request = await playwright.request.newContext({
        baseURL: workerInfo.project.use.baseURL,
      });
      const backend = await Backend.connect(request);
      await use(backend);
      await backend.cleanup();
      await request.dispose();
    },
    { scope: "worker" },
  ],

  session: async ({ context }, use) => {
    const session = await apiLogin(context.request);
    // Скрипт пеш аз ҳар боркунии ҳуҷҷат иҷро мешавад, то `AuthProvider` ҳангоми
    // аввалин render аллакай ширкати интихобшударо бинад.
    await context.addInitScript(
      ([key, value]: [string, string]) => {
        try {
          window.localStorage.setItem(key, value);
        } catch {
          /* `about:blank` ба localStorage дастрасӣ надорад */
        }
      },
      [COMPANY_STORAGE_KEY, session.companyId] as [string, string]
    );
    await use(session);
  },

  authedPage: async ({ page, session }, use) => {
    // `session` аллакай cookie ва localStorage-ро омода кардааст.
    void session;
    // Режими «runner-и суст»: `E2E_CPU_THROTTLE=20` CPU-и браузерро суст
    // мекунад ва race-ҳои hydration-ро, ки дар мошини зуд ҳеҷ гоҳ дида
    // намешаванд, ошкор мегардонад. Дар CI ин ҳолат табиатан рух медиҳад,
    // бинобар ин онро маҳаллӣ такрор кардан мумкин бошад.
    const rate = Number(process.env.E2E_CPU_THROTTLE ?? "0");
    if (rate > 1) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate });
    }
    await use(page);
  },
});

export { expect } from "@playwright/test";
