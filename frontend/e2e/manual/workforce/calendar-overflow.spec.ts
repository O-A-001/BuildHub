// Муҳофиз аз регрессия: тақвими ҳозирии қувваи корӣ дар экрани телефон
// набояд LATERAL SCROLL (лағжиши уфуқӣ) диҳад.
//
// *** ЧИ ЧИЗ ИН ҶО ҲИМОЯ МЕШАВАД ***
// `.bhwo-calendar` роҳчаҳои `minmax(0, 1fr)` дорад, яъне САТУН метавонад танг
// шавад. Вале нишони ҳолат (`WorkforceStatusBadge`) `white-space: nowrap`
// дошт ва ҳамчун grid-item-и ячейка `min-width: auto` мемонд: матни дарози
// «Бе check-out» (~73px) аз ячейкаи ~48px мебаромад ва тамоми ҳуҷҷатро то
// 409px мекашид — дар viewport-и 390px.
//
// Ҳалли қабулшуда — маҳз дар НИШОН: `min-width: 0` + буриш бо эллипсис
// (`badgeStyle`-и `features/workforce/operations/styles.ts`). ҚАСДАН НЕ
// `overflow: hidden` дар сатҳи саҳифа: он лағжишро пинҳон мекард, вале матни
// нишонро ҳамон тавр бурида, ба ҷои ҳалли сабаб аломатро мепӯшонд.
//
// *** ЧАРО `isMobile` ИН ҶО ГУЗОШТА НАМЕШАВАД — ИН ҶОИ ДОМ АСТ ***
// Бо `isMobile: true` Chromium «shrink-to-fit» мекунад ва саҳифаро худаш
// zoom-out менамояд: `window.innerWidth` аз 390 то паҳнои контенти лағжанда
// меафзояд, `scrollWidth > innerWidth` ҲАМЕША false мешавад ва тест «сабзи
// бардурӯғ» медиҳад. Бинобар ин viewport-и танг + `isMobile` ПЕШФАРЗИ
// `Desktop Chrome` (false), ва assertion-и ошкоро, ки `innerWidth` воқеан
// 390 мондааст. (Ҳамон қарори `e2e/core/responsive-overflow.spec.ts`.)

import { test, expect } from "../../support/fixtures";
import { gotoProtected } from "../../support/helpers";

/** Паҳнои iPhone 12/13/14 — тангтарин ҳолати воқеии дастгирӣшаванда. */
const PHONE = { width: 390, height: 844 } as const;

test.use({ viewport: PHONE });

interface Overflow {
  innerWidth: number;
  scrollWidth: number;
  /** Унсури воқеан лағжонанда — барои паёми хатои фаҳмо. */
  culprit: string;
}

async function measureOverflow(page: import("@playwright/test").Page): Promise<Overflow> {
  return page.evaluate(() => {
    const inner = window.innerWidth;
    let culprit = "(ёфт нашуд)";
    let widest = inner;
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      const right = rect.right + window.scrollX;
      if (right > widest + 1) {
        widest = right;
        const cls = el.getAttribute("class");
        culprit =
          el.tagName.toLowerCase() +
          (cls ? `.${cls.trim().split(/\s+/).join(".")}` : "") +
          ` (паҳнои ${Math.round(rect.width)}px, канори рост ${Math.round(right)}px)`;
      }
    }
    return { innerWidth: inner, scrollWidth: document.documentElement.scrollWidth, culprit };
  });
}

async function expectNoLateralScroll(
  page: import("@playwright/test").Page,
  path: string,
  ready: string,
): Promise<void> {
  await gotoProtected(page, path);

  // Интизории ҲОЛАТ, на вақт: то тайёр шудани контент ченкунӣ ҳамеша
  // `scrollWidth === innerWidth` медиҳад — маҳз ҳамон «сабзи бардурӯғ».
  await expect(page.locator(ready).first()).toBeVisible();
  await page.waitForLoadState("networkidle");

  const { innerWidth, scrollWidth, culprit } = await measureOverflow(page);

  expect(
    innerWidth,
    `viewport «шино кард» (innerWidth=${innerWidth}, интизор ${PHONE.width}): ` +
      `эҳтимол emulation-и мобилӣ фаъол шуд ва санҷиш маънои худро гум кард`,
  ).toBe(PHONE.width);

  expect(
    scrollWidth,
    `${path}: саҳифа дар ${PHONE.width}px уфуқӣ мелағжад ` +
      `(scrollWidth=${scrollWidth}, зиёдатӣ ${scrollWidth - innerWidth}px). ` +
      `Унсури айбдор: ${culprit}. ` +
      `Нишонро шикананда кунед (min-width: 0 + эллипсис), на саҳифаро буред.`,
  ).toBeLessThanOrEqual(innerWidth);
}

test.describe("workforce: лағжиши уфуқӣ дар 390px", () => {
  test("тақвими ҳозирӣ бе лағжиши уфуқӣ кушода мешавад", async ({ authedPage }) => {
    await expectNoLateralScroll(authedPage, "/workforce/attendance/calendar", ".bhwo-calendar");
  });

  // `/workforce/leave` ҲАМОН нишонро дар рӯйхат истифода мебарад — камбудии
  // ниҳонӣ, ки аудит онро ҳамчун хатари латентӣ қайд карда буд.
  test("рӯйхати рухсатӣ бе лағжиши уфуқӣ кушода мешавад", async ({ authedPage }) => {
    await expectNoLateralScroll(authedPage, "/workforce/leave", "table, .bhwo-calendar");
  });
});
