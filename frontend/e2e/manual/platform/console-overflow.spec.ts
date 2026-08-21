// Муҳофиз аз регрессия: ҳеҷ саҳифаи КОНСОЛИ ПЛАТФОРМА набояд дар экрани
// телефон LATERAL SCROLL (лағжиши уфуқӣ) диҳад.
//
// *** ЧИ ЧИЗ ИН ҶО ҲИМОЯ МЕШАВАД ***
// Ченкунии зинда дар 390px саҳифаи `/platform/operations`-ро ҳамчун ЯГОНА
// айбдори воқеӣ нишон дод: `scrollWidth=424` дар назди `innerWidth=390`.
// Унсури лағжонанда `div.field` бо паҳнои 395px дар дохили `.filters`-и
// 358-пиксела буд, ва сабаби решагӣ дар `<select id="ops-code">` мебошад:
// паҳнои `max-content`-и он аз дарозтарин `<option>` («Endpoint-и webhook аз
// ҷониби система хомӯш шуд», ~393px) ҳисоб мешавад, ва `align-items: stretch`
// -и контейнери сутунӣ ҳадди БОЛОӢ намегузорад.
//
// Ҳалли қабулшуда — `.field { max-width: 100% }` дар `globals.css`.
// ҚАСДАН НЕ `min-width: 0`: он дар ҳамин саҳифа дар браузери зинда санҷида
// шуд ва натиҷаро БЕТАҒЙИР гузошт (`scrollWidth=424`), зеро дар контейнери
// СУТУНӢ `min-width: auto` аллакай ба сифр ҳал мешавад. ҚАСДАН НЕ
// `overflow: hidden` дар сатҳи саҳифа: он сутунҳоро мебурид ва масъаларо
// пинҳон мекард, на ҳал.
//
// *** ЧАРО `isMobile` ИН ҶО ГУЗОШТА НАМЕШАВАД — ИН ҶОИ ДОМ АСТ ***
// Бо `isMobile: true` Chromium «shrink-to-fit» мекунад ва саҳифаро худаш
// zoom-out менамояд: `window.innerWidth` аз 390 то паҳнои контенти лағжанда
// меафзояд, `scrollWidth > innerWidth` ҲАМЕША false мешавад ва тест «сабзи
// бардурӯғ» медиҳад. Бинобар ин viewport-и танг + `isMobile` ПЕШФАРЗИ
// `Desktop Chrome` (false), ва assertion-и ОШКОРА, ки `innerWidth` воқеан
// 390 мондааст. (Ҳамон қарори `e2e/core/responsive-overflow.spec.ts`.)
//
// *** ЧАРО ИН ФАЙЛ ДАР `e2e/manual/**` АСТ ***
// Ҳар тест ба консоли ЗИНДАИ платформа ворид мешавад ва
// `platform_login` = 5/min — сахттарин доираи throttle-и система. Гузоштани
// он ба маҷмӯаи ҳаррӯзаи `e2e/core` маънои онро дошт, ки ҳар давр як қисми
// ин ҳадди камро мехӯрад ва тестҳои дигар 429 мегиранд. Барои давондан:
//   npm run test:e2e:manual -- platform

import crypto from "node:crypto";

import { test, expect, type APIRequestContext, type Page } from "@playwright/test";

/** Паҳнои iPhone 12/13/14 — тангтарин ҳолати воқеии дастгирӣшаванда. */
const PHONE = { width: 390, height: 844 } as const;

const API = "/api/v1";
const PLATFORM_USER = "platform@demo.buildhub.local";
const PLATFORM_PASSWORD = "DemoPlatform!2026";

/** Сирри намоишӣ аз seed — ҳамон қимати `e2e/manual/phase11-qa.spec.ts`. */
const DEMO_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

const LOCALE_STORAGE_KEY = "bh.locale";

/** Матни огоҳии ҳадди суръат — ҳамон сатре, ки `platformErrorKey` медиҳад. */
const TXT_THROTTLED = "Хеле зиёд дархост";

test.use({ viewport: PHONE });

// -----------------------------------------------------------------------------
// TOTP — татбиқи ТОЗАИ Node (RFC 6238, SHA-1, 6 рақам, тирезаи 30 с).
//
// Ҳар ҳисоби платформа 2FA-и тасдиқшуда дорад ва бе рамз вуруд
// `platform_mfa_required` мегирад. Даъвати `docker compose exec` аз дохили
// тест ба муҳити берунӣ вобастагӣ меовард; ин ҷо ҳамон коди 6-рақама маҳаллӣ
// ҳисоб мешавад.
// -----------------------------------------------------------------------------

function base32Decode(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of input.replace(/=+$/, "").toUpperCase()) {
    const index = alphabet.indexOf(char);
    if (index < 0) continue;
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function totpCode(secret = DEMO_TOTP_SECRET, atMs = Date.now()): string {
  const counter = Math.floor(atMs / 1000 / 30);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = crypto
    .createHmac("sha1", new Uint8Array(base32Decode(secret)))
    .update(new Uint8Array(message))
    .digest();
  // `noUncheckedIndexedAccess`: индекси Buffer `number | undefined` медиҳад.
  const at = (index: number): number => digest[index] ?? 0;
  const offset = at(digest.length - 1) & 0x0f;
  const binary =
    ((at(offset) & 0x7f) << 24) | (at(offset + 1) << 16) | (at(offset + 2) << 8) | at(offset + 3);
  return String(binary % 1_000_000).padStart(6, "0");
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Воридшавии платформа. `platform_login` = 5/min — 429 бо интизорӣ такрор
 * карда мешавад, вагарна маҷмӯа дар мошини банд бетартибона меафтод.
 */
async function platformLogin(request: APIRequestContext, attempts = 6): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    const response = await request.post(`${API}/platform/auth/login/`, {
      data: {
        identifier: PLATFORM_USER,
        password: PLATFORM_PASSWORD,
        totp_code: totpCode(),
      },
    });
    if (response.ok()) return;
    const payload = await response.text();
    if (response.status() === 429 && attempt < attempts) {
      let retry = 12;
      try {
        retry = Number(JSON.parse(payload)?.error?.details?.retry_after ?? 12);
      } catch {
        /* бадани ғайри-JSON — интизории пешфарз */
      }
      await sleep((Number.isFinite(retry) && retry > 0 ? retry : 12) * 1000 + 500);
      continue;
    }
    throw new Error(`platform login: ${response.status()} ${payload}`);
  }
}

/**
 * То он даме интизор мешавад, ки буҷети дархостҳои КОНСОЛ барқарор шавад.
 *
 * *** ЧАРО ин ҷудо аз `platformLogin` аст ***
 *
 * `platformLogin` аллакай 429-ро паси сар мекунад, вале он танҳо ҳадди
 * `platform_login`-ро мебинад. Дархости РӮЙХАТ доираи ҷудои худро дорад ва
 * онро спеки пешин сарф карда метавонад.
 *
 * ЧЕНИ ЗИНДА: дар иҷрои ПУРРАИ маҷмӯа ин файл маҳз пас аз `phase11-qa.spec.ts`
 * меояд (тартиби роҳ: «phase11…» < «platform/…»), ки даҳҳо дархости консол
 * мезанад. Натиҷа — саҳифа ҲАМЗАМОН ду чиз нишон медод:
 *
 *     Хеле зиёд дархост; лутфан интизор шавед.
 *     Саҳифа 1 аз 1 · Ҳамагӣ: —
 *
 * ва `<table>` умуман render намешуд (ҳолати холӣ), бинобар ин тести
 * «реҷаи кортӣ» ҷадвал намеёфт. Ҳамин файл ТАНҲО иҷро шуда ҳамеша сабз буд —
 * доми классикии тартиб, ки бе иҷрои пурраи маҷмӯа дида намешавад.
 *
 * Ин ҷо тартиб иваз карда НАМЕШАВАД ва ҳадди суръат суст карда намешавад:
 * ҳарду сиёсати ВОҚЕИИ маҳсуланд. Спек танҳо интизор мешавад, то шароити
 * пешакии худ иҷро шавад.
 */
async function waitForConsoleBudget(request: APIRequestContext, attempts = 8): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    const response = await request.get(`${API}/platform/support-sessions/?page=1&page_size=1`);
    if (response.status() !== 429) return;
    if (attempt >= attempts) {
      throw new Error(`консол пас аз ${attempts} кӯшиш ҳамоно 429 медиҳад`);
    }
    let retry = 12;
    try {
      retry = Number(JSON.parse(await response.text())?.error?.details?.retry_after ?? 12);
    } catch {
      /* бадани ғайри-JSON — интизории пешфарз */
    }
    await sleep((Number.isFinite(retry) && retry > 0 ? retry : 12) * 1000 + 500);
  }
}

interface Overflow {
  innerWidth: number;
  scrollWidth: number;
  /** Унсури воқеан лағжонанда — барои паёми хатои фаҳмо. */
  culprit: string;
}

/**
 * Ченкунии лағжиши уфуқӣ ва номи унсури айбдор.
 *
 * `documentElement.scrollWidth` гирифта мешавад, на `body`: агар унсур аз
 * `body` берун (масалан `position: fixed`) барояд, танҳо ҳуҷҷат инро нишон
 * медиҳад.
 */
async function measureOverflow(page: Page): Promise<Overflow> {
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
        const id = el.getAttribute("id");
        culprit =
          el.tagName.toLowerCase() +
          (id ? `#${id}` : "") +
          (cls ? `.${cls.trim().split(/\s+/).join(".")}` : "") +
          ` (паҳнои ${Math.round(rect.width)}px, канори рост ${Math.round(right)}px)`;
      }
    }
    return {
      innerWidth: inner,
      scrollWidth: document.documentElement.scrollWidth,
      culprit,
    };
  });
}

/**
 * Саҳифаро мекушояд ва мунтазири ТАЙЁР шудани контент мешавад.
 *
 * *** ЧАРО ИНТИЗОРИИ ҲОЛАТ ҲАТМӢ АСТ ***
 * Қабати ҳимояшуда (banner, меню) ФАВРАН тайёр аст, вале контенти саҳифа
 * ҳанӯз «Бор шуда истодааст…» мебошад — дар он лаҳза ҳеҷ ҷадвал ва ҳеҷ
 * филтре дар DOM нест ва ченкунӣ ҳамеша `scrollWidth === innerWidth` медиҳад.
 * Ин маҳз ҳамон «сабзи бардурӯғ»-ест, ки тест бояд онро истисно кунад: бе ин
 * интизорӣ ҳамаи роҳҳо ҳатто дар build-и НОИСЛОҲ гузашта буданд.
 */
async function openConsolePage(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.locator(".mode-banner")).toBeVisible();
  // `main.content` — маҳз ҳамон унсуре, ки `(platform)/layout.tsx` месозад
  // (`<main className="content">`). Селектори `main .content` фарзанди онро
  // меҷуст ва ҳеҷ гоҳ ёфт намешуд.
  await expect(page.locator("main.content")).not.toContainText("Бор шуда истодааст", {
    timeout: 20_000,
  });
  await page.waitForLoadState("networkidle");
}

/**
 * Саҳифаи консолро мекушояд ва то ОМАДАНИ маълумот интизор мешавад.
 *
 * *** ЧАРО ҶУДО АЗ `waitForConsoleBudget` ***
 *
 * Он ёвар пеш аз тест ЯК дархост мезанад ва мебинад, ки буҷет ҳаст. Вале
 * ҳадди суръат ҳисобкунаки тирезавист: як дархости озод маънои «се саҳифаи
 * оянда низ мегузаранд»-ро НАДОРАД. Дар иҷрои пурраи маҷмӯа маҳз ҳамин рух
 * дод — санҷиши буҷет сабз буд, ва баъд ҲАМИН тест се саҳифа мекушод ва
 * саҳифаи сеюм `429` мегирифт.
 *
 * Аломати он дар снапшот равшан аст (ва акнун РОСТҚАВЛОНА навишта мешавад,
 * ниг. `PlatformPager`):
 *
 *     alert: Хеле зиёд дархост; лутфан интизор шавед.
 *     Саҳифа 1 аз — · Ҳамагӣ: —
 *
 * Бе ҷадвал тести «реҷаи кортӣ» коре карда наметавонад, бинобар ин интизорӣ
 * дар ҷои ИСТИФОДА мешавад: агар огоҳии ҳад пайдо шавад, саҳифа пас аз
 * танаффус аз нав бор мешавад. Ҳадди суръат суст карда НАМЕШАВАД — он
 * дарвозаи ВОҚЕИИ маҳсул аст ва кор карданаш камбудӣ нест.
 */
async function openConsolePageWithData(page: Page, path: string, attempts = 6): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    await openConsolePage(page, path);
    const throttled = await page
      .getByText(TXT_THROTTLED, { exact: false })
      .first()
      .isVisible()
      .catch(() => false);
    if (!throttled) return;
    if (attempt >= attempts) {
      throw new Error(`${path}: пас аз ${attempts} кӯшиш ҳамоно ҳадди суръат`);
    }
    await sleep(15_000);
  }
}

async function expectNoLateralScroll(page: Page, path: string): Promise<void> {
  await openConsolePage(page, path);

  const { innerWidth, scrollWidth, culprit } = await measureOverflow(page);

  // Муҳофиз аз «сабзи бардурӯғ»: агар браузер shrink-to-fit карда бошад,
  // ҳамаи муқоисаҳои поён бемаъно мешаванд.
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
      `Қуттиро бо «max-width: 100%» маҳдуд кунед — на бо «min-width: 0» ` +
      `(дар контейнери сутунӣ он ҳеҷ таъсир надорад) ва на бо ` +
      `«overflow: hidden» дар сатҳи саҳифа (он сутунро мебурад).`,
  ).toBeLessThanOrEqual(innerWidth);
}

/** Роҳҳои консол, ки филтр ё ҷадвали васеъ доранд. */
const CONSOLE_PATHS = [
  "/platform/operations",
  "/platform/companies",
  "/platform/audit",
  "/platform/members",
  "/platform/support-sessions",
  "/platform/usage",
  "/platform/analytics",
  "/platform/plans",
  "/platform/subscriptions",
] as const;

test.describe("консоли платформа: лағжиши уфуқӣ дар 390px", () => {
  // Сессия ЯК бор дар як контекст сохта мешавад — ҳар тест бо логини худ
  // ҳадди `platform_login` = 5/min-ро зуд сарф мекард.
  test.beforeEach(async ({ context }) => {
    await context.addInitScript(
      ([key, value]: [string, string]) => {
        try {
          window.localStorage.setItem(key, value);
        } catch {
          /* `about:blank` ба localStorage дастрасӣ надорад */
        }
      },
      [LOCALE_STORAGE_KEY, "tg"] as [string, string],
    );
    await platformLogin(context.request);
    await waitForConsoleBudget(context.request);
  });

  test("ҳамаи саҳифаҳои консол бе лағжиши уфуқӣ кушода мешаванд", async ({ page }) => {
    for (const path of CONSOLE_PATHS) {
      await expectNoLateralScroll(page, path);
    }
  });

  test("тафсилоти ширкат дар ҲАР ШАШ табча бе лағжиши уфуқӣ мемонад", async ({ page }) => {
    // Роҳи ДИНАМИКӢ: ҷадвалҳои «Корбарон» ва «Аудит» танҳо баъди зарбаи табча
    // дар DOM пайдо мешаванд, бинобар ин ченкунии саҳифаи кушодашуда онҳоро
    // УМУМАН намедид — маҳз ҳамон холигоҳе, ки аудити пешин аз даст дод.
    await openConsolePage(page, "/platform/companies");
    const first = page.locator('a[href^="/platform/companies/"]').first();
    await expect(first).toBeVisible();
    const href = await first.getAttribute("href");
    if (href === null) throw new Error("маълумоти демо ягон ширкат надорад");

    await openConsolePage(page, href);

    const tabs = page.locator('[role="tab"]');
    const total = await tabs.count();
    expect(total).toBeGreaterThan(0);

    for (let index = 0; index < total; index += 1) {
      const name = await tabs.nth(index).textContent();
      await tabs.nth(index).click();
      await page.waitForLoadState("networkidle");

      const { innerWidth, scrollWidth, culprit } = await measureOverflow(page);
      expect(innerWidth, `viewport «шино кард» (innerWidth=${innerWidth})`).toBe(PHONE.width);
      expect(
        scrollWidth,
        `табчаи «${name ?? index}»-и тафсилоти ширкат дар ${PHONE.width}px мелағжад ` +
          `(scrollWidth=${scrollWidth}). Унсури айбдор: ${culprit}.`,
      ).toBeLessThanOrEqual(innerWidth);
    }
  });

  test("ҷадвалҳои консол дар экрани танг реҷаи КОРТӢ мегиранд", async ({ page }) => {
    // `globals.css` ҷадвалро танҳо он гоҳ ба кортҳо табдил медиҳад, ки `td`
    // атрибути `data-label` дошта бошад. Панҷ ҷадвали консол онро надоштанд ва
    // дар телефон «тирезаи хурди лағжанда» мемонданд: оператор ҳар сатрро се
    // маротиба мекашид. Ин ҷо `thead` ҳамчун ИСБОТИ иҷрошавии ҳамон қоидаи
    // CSS санҷида мешавад — дар реҷаи кортӣ он `display: none` мегирад.
    for (const path of ["/platform/audit", "/platform/members", "/platform/support-sessions"]) {
      await openConsolePageWithData(page, path);
      const table = page.locator("table").first();
      await expect(table, `${path}: ҷадвал ёфт нашуд`).toBeVisible();

      const cardMode = await table.evaluate((node) => {
        const labelled = node.querySelectorAll("td[data-label]").length;
        const head = node.querySelector("thead");
        const headHidden = head === null || getComputedStyle(head).display === "none";
        return { labelled, headHidden };
      });

      expect(cardMode.labelled, `${path}: ҳеҷ «td[data-label]» нест`).toBeGreaterThan(0);
      expect(
        cardMode.headHidden,
        `${path}: сарлавҳаи ҷадвал дар 390px пинҳон нашуд — реҷаи кортӣ фаъол нест`,
      ).toBe(true);
    }
  });
});
