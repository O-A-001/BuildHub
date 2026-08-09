// Smoke-и сайти оммавӣ (Phase 4.1): менюи мобилӣ ва accessibility-и он —
// aria-expanded/aria-controls, Esc мепӯшад ва фокусро бармегардонад,
// клик ба истинод менюро мепӯшад (қарордод §7.2).

import { expect, publicTest as test } from "../../support/public";

// Viewport-и мобилӣ: тугмаи меню танҳо дар <900px намоён аст (public.css).
test.use({ viewport: { width: 390, height: 844 } });

test.describe("Сайти оммавӣ — менюи мобилӣ", () => {
  test("кушодан, Esc ва бозгашти фокус", async ({ page, publicSite }) => {
    await page.goto(`${publicSite.origin}/tg`);

    const button = page.getByRole("button", { name: "Кушодани меню" });
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute("aria-expanded", "false");

    // Кушодан: aria-expanded=true, панел бо менюи мобилӣ пайдо мешавад
    await button.click();
    const openButton = page.getByRole("button", { name: "Пӯшидани меню" });
    await expect(openButton).toHaveAttribute("aria-expanded", "true");
    const mobileNav = page.getByRole("navigation", { name: "Менюи мобилӣ" });
    await expect(mobileNav).toBeVisible();
    await expect(mobileNav.getByRole("link", { name: "Дар бораи мо" })).toBeVisible();

    // aria-controls ба панели воқеӣ ишора мекунад
    const controls = await openButton.getAttribute("aria-controls");
    expect(controls).toBeTruthy();
    await expect(page.locator(`[id="${controls}"]`)).toBeVisible();

    // Esc: меню пӯшида, фокус ба тугма бармегардад
    await page.keyboard.press("Escape");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(mobileNav).toBeHidden();
    await expect(button).toBeFocused();
  });

  test("клик ба истинод менюро мепӯшад ва навигатсия мекунад", async ({
    page,
    publicSite,
  }) => {
    await page.goto(`${publicSite.origin}/tg`);
    await page.getByRole("button", { name: "Кушодани меню" }).click();
    const mobileNav = page.getByRole("navigation", { name: "Менюи мобилӣ" });
    await mobileNav.getByRole("link", { name: "Дар бораи мо" }).click();
    await expect(page).toHaveURL(`${publicSite.origin}/tg/about`);
    // Пас аз навигатсия меню пӯшида аст
    await expect(page.getByRole("button", { name: "Кушодани меню" })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
  });
});
