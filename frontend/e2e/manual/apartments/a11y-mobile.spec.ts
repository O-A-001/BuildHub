// E2E-и дастрасӣ ва экрани хурд: drawer-и филтр (доми фокус, Esc, қулфи
// скролл, бозгашти фокус), ҷараёни клавиатурӣ, набудани overflow-и уфуқӣ дар
// 390px ва сканкунии axe (§66-и супориши Phase 4.5).
//
// *** ЧАРО axe-core, НА @axe-core/playwright ***
// `@axe-core/playwright` дар `frontend/package.json` НЕСТ ва илова кардани
// dependency манъ аст. Вале худи `axe-core` дар дарахти вобастагиҳо ҳаст ва
// маҷмӯаи МАВҶУДА (`e2e/public/projects-catalog.spec.ts`) аллакай онро бо
// `page.addScriptTag({ content: axe.source })` истифода мебарад — ҳамон роҳ
// ин ҷо такрор мешавад, бинобар ин ҳеҷ вобастагии нав пайдо намешавад.
// Ғайр аз он санҷишҳои ДАСТИИ a11y низ ҳастанд (role/aria/focus trap/Esc),
// зеро axe доми фокус ва бозгашти фокусро умуман намесанҷад.

import axe from "axe-core";

import {
  SEL,
  TEXT_TG,
  apartmentTest as test,
  applyCatalogChange,
  buildingScope,
  expect,
  field,
  openCatalog,
  optionBox,
} from "../../support/apartments";

/** Андозаи экрани мобилии маъмул (iPhone 12/13/14). */
const MOBILE = { width: 390, height: 844 } as const;

interface AxeResult {
  violations: Array<{ id: string; impact: string | null; nodes: unknown[] }>;
}

test.describe("Phase 4.5 — дастрасӣ ва экрани хурд", () => {
  test("каталог ROLE ва ARIA-и лозимиро дорад (санҷиши дастӣ)", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    // Ҳудуди натиҷаҳо номи дастрас ва ҳолати боркунӣ дорад.
    const results = page.locator(SEL.results);
    await expect(results).toHaveAttribute("aria-label", /.+/);
    await expect(results).toHaveAttribute("aria-busy", "false");
    // Шумораи натиҷа ҳамчун ҳудуди зинда эълон мешавад.
    await expect(page.locator(SEL.count)).toHaveAttribute("role", "status");
    await expect(page.locator(SEL.count)).toHaveAttribute(
      "aria-live",
      "polite",
    );
    // Панели филтр форма бо номи дастрас аст.
    await expect(page.locator(SEL.panel)).toHaveAttribute(
      "aria-label",
      TEXT_TG.filtersTitle,
    );
    // Гузариши намуд — гурӯҳи тугмаҳо бо `aria-pressed`, на радио.
    await expect(
      page.locator(`${SEL.viewToggle} button[data-view="grid"]`),
    ).toHaveAttribute("aria-pressed", "true");
    // Ҳар корт бо сарлавҳаи худ ном мегирад.
    const firstCard = page.locator(SEL.card).first();
    const labelledBy = await firstCard.getAttribute("aria-labelledby");
    expect(labelledBy).not.toBeNull();
    await expect(page.locator(`#${labelledBy}`)).not.toBeEmpty();
  });

  test("ҳар input-и филтр label-и худро дорад ва ҳар гурӯҳ legend", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    const orphans = await page.locator(SEL.panel).evaluate((form) => {
      const missing: string[] = [];
      for (const control of form.querySelectorAll("input, select")) {
        const id = control.getAttribute("id");
        const hasLabel =
          (id !== null && form.querySelector(`label[for="${id}"]`) !== null) ||
          control.getAttribute("aria-label") !== null;
        if (!hasLabel) missing.push(control.outerHTML.slice(0, 80));
      }
      return missing;
    });
    expect(orphans).toEqual([]);

    const legendless = await page
      .locator(SEL.panel)
      .evaluate(
        (form) =>
          [...form.querySelectorAll("fieldset")].filter(
            (set) => set.querySelector("legend") === null,
          ).length,
      );
    expect(legendless).toBe(0);
  });

  test("ҷараёни клавиатурӣ: филтрро бо клавиатура иваз кардан мумкин аст", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    const checkbox = page.locator(optionBox("apt-panel", "rooms", "1"));
    await checkbox.focus();
    await expect(checkbox).toBeFocused();

    await applyCatalogChange(page, async () => {
      await page.keyboard.press("Space");
    });
    await expect(checkbox).toBeChecked();
    expect(new URL(page.url()).searchParams.get("rooms")).toBe("1");

    // Фокус пас аз татбиқи филтр аз даст намеравад (вагарна корбари
    // клавиатура ба аввали саҳифа партофта мешуд).
    await expect(checkbox).toBeFocused();
  });

  test("гузариши саҳифа фокусро ба ҳудуди натиҷаҳо мебарад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(
      page,
      apartments,
      buildingScope(apartments, { page_size: "12" }),
    );
    await applyCatalogChange(page, async () => {
      await page.locator(SEL.nextPage).click();
    });
    await expect(page.locator(SEL.results)).toBeFocused();
  });

  test.describe("экрани мобилӣ (390px)", () => {
    test.use({ viewport: MOBILE });

    test("drawer бо тугма кушода мешавад, бо Esc пӯшида ва фокус бармегардад", async ({
      page,
      apartments,
    }) => {
      await openCatalog(page, apartments, buildingScope(apartments));

      const trigger = page.locator(SEL.drawerTrigger);
      await expect(trigger).toBeVisible();
      // Дар экрани хурд панели канорӣ пинҳон аст — филтр ТАНҲО дар drawer.
      await expect(page.locator(SEL.panel)).toBeHidden();
      await expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
      await expect(trigger).toHaveAttribute("aria-expanded", "false");

      await trigger.click();
      const drawer = page.locator(SEL.drawer);
      await expect(drawer).toBeVisible();
      await expect(drawer).toHaveAttribute("aria-modal", "true");
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      // Сарлавҳаи dialog воқеан вуҷуд дорад ва ба он ишора шудааст.
      const labelledBy = await drawer.getAttribute("aria-labelledby");
      await expect(page.locator(`#${labelledBy}`)).toHaveText(
        TEXT_TG.filtersTitle,
      );
      // Скролли саҳифа қулф мешавад.
      expect(await page.evaluate(() => document.body.style.overflow)).toBe(
        "hidden",
      );
      // Фокус ба дохили drawer мегузарад.
      expect(
        await page.evaluate(
          () =>
            document
              .querySelector(".apt-drawer")
              ?.contains(document.activeElement) ?? false,
        ),
      ).toBe(true);

      await page.keyboard.press("Escape");
      await expect(drawer).toHaveCount(0);
      expect(await page.evaluate(() => document.body.style.overflow)).not.toBe(
        "hidden",
      );
      await expect(trigger).toBeFocused();
    });

    test("drawer фокусро дар дохили худ нигоҳ медорад (focus trap)", async ({
      page,
      apartments,
    }) => {
      await openCatalog(page, apartments, buildingScope(apartments));
      await page.locator(SEL.drawerTrigger).click();
      await expect(page.locator(SEL.drawer)).toBeVisible();

      const insideAfter = async (presses: number): Promise<boolean> => {
        for (let index = 0; index < presses; index += 1)
          await page.keyboard.press("Tab");
        return page.evaluate(
          () =>
            document
              .querySelector(".apt-drawer")
              ?.contains(document.activeElement) ?? false,
        );
      };
      // Шумораи Tab-ҳо қасдан аз шумораи унсурҳои drawer зиёд аст — агар дом
      // набошад, фокус ҳатман ба саҳифаи паси drawer мебаромад.
      expect(await insideAfter(40)).toBe(true);

      await page.keyboard.press("Shift+Tab");
      expect(
        await page.evaluate(
          () =>
            document
              .querySelector(".apt-drawer")
              ?.contains(document.activeElement) ?? false,
        ),
      ).toBe(true);

      await page.locator(SEL.drawerClose).click();
      await expect(page.locator(SEL.drawer)).toHaveCount(0);
    });

    test("филтри drawer фавран татбиқ мешавад ва тугмаи «Нишон додан» онро мебандад", async ({
      page,
      apartments,
    }) => {
      await openCatalog(page, apartments, buildingScope(apartments));
      await page.locator(SEL.drawerTrigger).click();
      await expect(page.locator(SEL.drawer)).toBeVisible();

      await applyCatalogChange(page, async () => {
        await page.locator(optionBox("apt-drawer", "rooms", "1")).check();
      });
      expect(new URL(page.url()).searchParams.get("rooms")).toBe("1");
      await expect(page.locator(SEL.drawerApply)).toContainText(
        TEXT_TG.drawerApply,
      );

      await page.locator(SEL.drawerApply).click();
      await expect(page.locator(SEL.drawer)).toHaveCount(0);
      await expect(page.locator(SEL.card).first()).toBeVisible();
    });

    test("дар 390px ягон скролли уфуқӣ нест", async ({ page, apartments }) => {
      await openCatalog(page, apartments, buildingScope(apartments));

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);

      // Намуди «Рӯйхат» дар экрани хурд ба кортҳо табдил меёбад ва ҳам набояд
      // саҳифаро васеъ кунад.
      await applyCatalogChange(page, async () => {
        await page
          .locator(`${SEL.viewToggle} button[data-view="list"]`)
          .click();
      });
      const listOverflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(listOverflow.scrollWidth).toBeLessThanOrEqual(
        listOverflow.clientWidth,
      );
    });
  });

  test("axe: каталог вайронии критикӣ ё ҷиддӣ надорад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));
    await page.addScriptTag({ content: axe.source });

    const result = (await page.evaluate(() =>
      (
        window as unknown as { axe: { run: () => Promise<AxeResult> } }
      ).axe.run(),
    )) as AxeResult;
    const serious = result.violations.filter((violation) =>
      ["critical", "serious"].includes(violation.impact ?? ""),
    );
    expect(serious.map((violation) => violation.id)).toEqual([]);
  });

  test("axe: drawer-и кушода дар экрани хурд вайронии критикӣ надорад", async ({
    page,
    apartments,
  }) => {
    await page.setViewportSize(MOBILE);
    await openCatalog(page, apartments, buildingScope(apartments));
    await page.locator(SEL.drawerTrigger).click();
    await expect(page.locator(SEL.drawer)).toBeVisible();
    await page.addScriptTag({ content: axe.source });

    const result = (await page.evaluate(() =>
      (
        window as unknown as { axe: { run: () => Promise<AxeResult> } }
      ).axe.run(),
    )) as AxeResult;
    const serious = result.violations.filter((violation) =>
      ["critical", "serious"].includes(violation.impact ?? ""),
    );
    expect(serious.map((violation) => violation.id)).toEqual([]);
  });

  test("фокуси намоён дар унсурҳои интерактивӣ гум намешавад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    const sort = page.locator(SEL.sort);
    await sort.focus();
    const outline = await sort.evaluate((element) => {
      const style = getComputedStyle(element);
      return `${style.outlineStyle}|${style.outlineWidth}|${style.boxShadow}`;
    });
    // Ҳадди ақал яке аз нишонаҳои фокус ҳаст (outline ё сояи фокус).
    expect(outline).not.toBe("none|0px|none");
    await expect(page.locator(field("apt-panel", "search"))).toBeVisible();
  });
});
