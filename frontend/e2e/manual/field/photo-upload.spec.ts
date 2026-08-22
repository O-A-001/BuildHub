// Санҷиши ЗИНДАи занҷири акс дар PWA-и саҳро (Phase 18).
//
// Ин spec ба стеки ВОҚЕӢ мезанад ва се чизро дар як гузариш тасдиқ мекунад:
//   1. `/field/today` бахшҳоро аз ЯК дархости `GET /api/v1/field/today/`
//      месозад — шумораи дархостҳо аз худи ШАБАКА чен мешавад, на аз мок;
//   2. `/field/materials` аксро воқеан ба анбор мебарорад (presign -> `PUT`-и
//      мустақим -> `complete`) ва id-и замимаи сохташуда чоп мешавад;
//   3. дар viewport-и 390px ҳеҷ сарриз (`scrollWidth > innerWidth`) нест.
//
// *** ЧАРО `isMobile: false` ***
// Бо `isMobile: true` Chromium shrink-to-fit мекунад ва `scrollWidth` ҳамеша
// ба `innerWidth` баробар мешавад — ченаки сарриз сабзи ДУРӮҒ медод.
//
// Ин spec дар `manual/` аст: он маълумоти зиндаи ширкати `demo`-ро талаб
// мекунад ва дар CI-и тоза худ ба худ намеравад.

import { expect } from "@playwright/test";

import { test } from "../../support/fixtures";

/** Экрани телефони маъмулӣ — ҳамон паҳноии таҳияи PWA. */
const FIELD_VIEWPORT = { width: 390, height: 844 };

/** JPEG-и ҳақиқии 1×1 (base64) — файли воқеӣ, на матни «сохта». */
const TINY_JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0a" +
    "HBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAA" +
    "AAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==",
  "base64"
);

test.describe("BuildHub Field · занҷири акс", () => {
  test.use({ viewport: FIELD_VIEWPORT, isMobile: false });

  // *** ЧАРО ИН ҶО ТАКРОР ЛОЗИМ АСТ ***
  //
  // Ҳар боркунии саҳифа `refreshSession()` меандозад ва токени `refresh`
  // ГАРДИШ мекунад. Вақте ду тест паиҳам дар ЯК worker мераванд, дархости
  // гардиши тести пешин метавонад ба тести нав дарояд ва backend онро ҳамчун
  // `token_refresh_reuse` (401) мешуморад — тамоми оилаи токенҳо бекор
  // мешавад ва саҳифа ба `/field/login` мебарояд.
  //
  // Ин ҳамон домест, ки дар сарлавҳаи `support/field.ts` ошкоро сабт шудааст ва
  // ба коди маҳсулот ҲЕҶ рабте надорад: ҳар ду тест ҷудогона ҳамеша сабзанд.
  // Такрори ЯКкарата ҳамон гардишро ба сессияи тоза мебарорад.
  test.describe.configure({ retries: 1 });

  test("имрӯз аз ЯК дархост меояд", async ({ authedPage: page }) => {
    const todayCalls: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/v1/field/today/")) todayCalls.push(request.url());
    });

    await page.goto("/field/today");
    await expect(page.getByTestId("field-today")).toBeVisible();
    await expect(page.getByTestId("field-today-section-tasks")).toBeVisible();

    const sections = await page
      .locator('[data-testid^="field-today-section-"]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-testid")));
    console.log("ЗИНДА · бахшҳои имрӯз:", sections.join(", "));
    console.log("ЗИНДА · шумораи дархости today/:", todayCalls.length);

    expect(todayCalls).toHaveLength(1);
    // Соҳиб ҳамаи ҳашт бахшро мебинад — ҳамон чизе, ки сарҳад медиҳад.
    expect(sections).toHaveLength(8);

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    console.log("ЗИНДА · сарриз:", JSON.stringify(overflow));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);

    await page.screenshot({ path: "e2e-out/field-today-390.png", fullPage: true });
  });

  test("акси қабул воқеан ба анбор мебарояд", async ({ authedPage: page }) => {
    const attachmentPosts: string[] = [];
    const storagePuts: string[] = [];
    page.on("request", (request) => {
      const url = request.url();
      if (/\/goods-receipts\/[^/]+\/attachments\//.test(url) && request.method() === "POST") {
        attachmentPosts.push(url);
      }
      // `PUT`-и мустақим ба анбор — ҳеҷ гоҳ аз `/api/v1/` намегузарад.
      if (request.method() === "PUT" && !url.includes("/api/v1/")) storagePuts.push(url);
    });

    const created: { id: string; receipt: string }[] = [];
    page.on("response", async (response) => {
      if (!/\/goods-receipts\/[^/]+\/attachments\/$/.test(response.url())) return;
      if (response.status() !== 201) return;
      try {
        const body = (await response.json()) as {
          attachment?: { id?: string; receipt?: string };
        };
        if (body.attachment?.id) {
          created.push({ id: body.attachment.id, receipt: body.attachment.receipt ?? "" });
        }
      } catch {
        /* ҷавоби нохондашаванда — санҷиши поён онро ошкор мекунад */
      }
    });

    // Ҳар ҷавоби НОМУВАФФАҚ чоп мешавад: бе он «failed»-и компонент сабаби
    // воқеиро пинҳон мекунад.
    page.on("response", async (response) => {
      if (response.status() < 400) return;
      let text = "";
      try {
        text = (await response.text()).slice(0, 300);
      } catch {
        text = "<unreadable>";
      }
      console.log("ЗИНДА · ХАТО", response.status(), response.request().method(), response.url(), text);
    });
    page.on("requestfailed", (request) => {
      console.log("ЗИНДА · REQ-FAILED", request.method(), request.url(), request.failure()?.errorText);
    });
    page.on("console", (message) => {
      if (message.type() === "error") console.log("ЗИНДА · CONSOLE", message.text());
    });

    await page.goto("/field/materials");
    const picker = page.getByTestId("field-materials-photos").first();
    await expect(picker).toBeVisible({ timeout: 30_000 });

    await picker.locator("input[type=file]").setInputFiles({
      name: "grn-live.jpg",
      mimeType: "image/jpeg",
      buffer: TINY_JPEG,
    });

    const item = page.getByTestId("field-photo-item").first();
    await expect(item).toHaveAttribute("data-status", "done", { timeout: 45_000 });

    console.log("ЗИНДА · POST-и presign:", attachmentPosts.length);
    console.log("ЗИНДА · PUT-и мустақим ба анбор:", storagePuts.length);
    console.log("ЗИНДА · замимаи сохташуда:", JSON.stringify(created));

    // presign + complete = ду POST; байтҳо ҷудогона ба анбор рафтанд.
    expect(attachmentPosts.length).toBeGreaterThanOrEqual(2);
    expect(storagePuts).toHaveLength(1);
    expect(created).toHaveLength(1);

    await page.screenshot({ path: "e2e-out/field-materials-photo-390.png", fullPage: true });
  });
});
