// §29 — рӯйдоди WebSocket: канали realtime-и таҳлил.
//
// Коммит `wire analytics realtime celery` каналро васл кард: ҳангоми кушодани
// саҳифаи таҳлил браузер як пайвасти WebSocket мекушояд. Ин ҷо маҳз ҳамон
// пайваст тасдиқ мешавад — исботи он, ки саҳифа ба навсозиҳои зинда гӯш медиҳад.

import {
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  test,
} from "../../support/construction";

test.describe("construction analytics realtime", () => {
  test("opens a websocket channel on the analytics page", async ({ authedPage }) => {
    // Гӯшкунак ПЕШ аз навигатсия гузошта мешавад, то фрейми аввал гум нашавад.
    const socketPromise = authedPage.waitForEvent("websocket", { timeout: 30_000 });

    await authedPage.goto(CONSTRUCTION_ROUTES.analytics);
    await expect(constructionHeading(authedPage).first()).toBeVisible();

    const socket = await socketPromise;
    // Пайваст воқеан кушода шуд (URL-и `ws://`/`wss://`).
    expect(socket.url()).toMatch(/^wss?:\/\//);
    expect(socket.isClosed()).toBe(false);
  });
});
