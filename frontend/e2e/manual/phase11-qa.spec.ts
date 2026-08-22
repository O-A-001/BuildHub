// =============================================================================
// MANUAL QA — Phase 11 (SaaS-платформа). Спеки МУВАҚҚАТӢ.
// =============================================================================
//
// Ин файл ҚАСДАН як файли ягона аст ва ба `e2e/manual/**` тааллуқ дорад, ки аз
// давиши пешфарзи Playwright истисно шудааст (ниг. `playwright.config.ts`,
// `testIgnore`). Ҳадафи он regression-и доимӣ НЕСТ — ин лаҳзаи QA-и дастӣ дар
// браузери воқеӣ аст: ҳар тест як сенарияи ҳисоботро иҷро мекунад ва
// screenshot-ҳо ба ҶОИ БЕРУН аз git навишта мешаванд.
//
// Иҷро (аз каталоги `frontend`):
//   npx playwright test e2e/manual/phase11-qa.spec.ts --project=chromium \
//       --workers=1 --reporter=line
//
// `--workers=1` ҲАТМИСТ: сценарияҳо маълумоти умумии демоиро тағйир медиҳанд
// (боздоштани ширкат, тағйири план, сессияи дастгирӣ) ва бо ҳам вобастаанд.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import {
  test,
  expect,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type ConsoleMessage,
  type Page,
} from "@playwright/test";

// -----------------------------------------------------------------------------
// Доимиҳо
// -----------------------------------------------------------------------------

const SHOTS = String.raw`C:\Users\oa\AppData\Local\Temp\claude\c--Users-oa-Documents-BuildHub\82ec4a11-8c89-4acb-919f-b17ebe5875ee\scratchpad\qa`;

const API = "/api/v1";
const COMPANY_STORAGE_KEY = "bh.company";
const LOCALE_STORAGE_KEY = "bh.locale";

const TENANT_PASSWORD = "DemoSaas!2026";
const PLATFORM_USER = "platform@demo.buildhub.local";
const PLATFORM_PASSWORD = "DemoPlatform!2026";

/** Сирри намоишӣ аз seed. Дар ҳисобот ва screenshot такрор НАМЕШАВАД. */
const DEMO_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

const owner = (key: string): string => `owner-${key}@demo.buildhub.local`;

// -----------------------------------------------------------------------------
// TOTP — татбиқи ТОЗАИ Node (RFC 6238, SHA-1, 6 рақам, тирезаи 30 с).
//
// Даъвати `docker compose exec` аз дохили тест ҳар бор ~1 сония мехӯрад ва ба
// муҳити берунӣ вобастагӣ меорад; ин ҷо ҳамон коди 6-рақама маҳаллӣ ҳисоб карда
// мешавад (натиҷа бо `pyotp` санҷида шуд ва айнан як аст).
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
  // `Uint8Array` қасдан: типҳои нави Node `Buffer`-ро ба `BinaryLike` рост
  // намеоранд, ва ҳамон қимат бе нусхабардорӣ мегузарад.
  const digest = crypto
    .createHmac("sha1", new Uint8Array(base32Decode(secret)))
    .update(new Uint8Array(message))
    .digest();
  // `noUncheckedIndexedAccess`: индекси Buffer `number | undefined` медиҳад.
  // Ҳар байт ошкоро хонда мешавад — RFC 6238 кафолат медиҳад, ки ҳар чор
  // байт дар доираи digest ҳастанд, вале компилятор инро намедонад.
  const at = (index: number): number => digest[index] ?? 0;
  const offset = at(digest.length - 1) & 0x0f;
  const binary =
    ((at(offset) & 0x7f) << 24) |
    (at(offset + 1) << 16) |
    (at(offset + 2) << 8) |
    at(offset + 3);
  return String(binary % 1_000_000).padStart(6, "0");
}

// -----------------------------------------------------------------------------
// Ҷамъоварии хатоҳои console ва ҷавобҳои сервер
// -----------------------------------------------------------------------------

export interface Probe {
  /** Хатоҳои console (бе «шуми» интизории 4xx-и худи браузер). */
  consoleErrors: string[];
  /** Ҳар ҷавоби `>= 500` — blocker. */
  serverErrors: string[];
  /** Дархостҳои шикастхӯрда (шабака), ба ҷуз бекоршудаҳо. */
  failed: string[];
  /** Ҳамаи ҷавобҳои API — барои тафтиши «дархост рафт?». */
  api: { method: string; url: string; status: number }[];
}

/**
 * 4xx-и ИНТИЗОРӢ хато нест: браузер барои ҳар ҷавоби ноком сатри
 * «Failed to load resource…»-ро ба console мебарорад ва он гоҳ ҳар сенарияи
 * 403/404/409 «хатои console» медод. Танҳо ҳамон шакли худи браузер филтр
 * мешавад — паёми хатои барнома не.
 */
const BROWSER_HTTP_NOISE = /Failed to load resource: the server responded with a status of (4\d\d)/i;

function watch(page: Page): Probe {
  const probe: Probe = { consoleErrors: [], serverErrors: [], failed: [], api: [] };

  page.on("console", (message: ConsoleMessage) => {
    if (message.type() !== "error" && message.type() !== "warning") return;
    const text = message.text();
    if (message.type() === "warning") {
      // Огоҳиро танҳо ҳангоми hydration ҷамъ мекунем — он blocker аст.
      if (!/hydrat/i.test(text)) return;
    }
    if (BROWSER_HTTP_NOISE.test(text)) return;
    probe.consoleErrors.push(text);
  });

  page.on("pageerror", (error) => {
    probe.consoleErrors.push(`pageerror: ${error.message}`);
  });

  page.on("response", (response) => {
    const url = response.url();
    const status = response.status();
    if (url.includes(`${API}/`)) {
      probe.api.push({ method: response.request().method(), url, status });
    }
    if (status >= 500) probe.serverErrors.push(`${status} ${response.request().method()} ${url}`);
  });

  page.on("requestfailed", (request) => {
    const failure = request.failure()?.errorText ?? "";
    if (/ERR_ABORTED|net::ERR_ABORTED/.test(failure)) return;
    probe.failed.push(`${request.method()} ${request.url()} — ${failure}`);
  });

  return probe;
}

/** Санҷиши ҷамъбастии проба — дар охири ҳар сенария. */
function assertClean(probe: Probe, label: string): void {
  expect(probe.serverErrors, `${label}: ҷавобҳои 5xx (blocker)`).toEqual([]);
  const hydration = probe.consoleErrors.filter((line) => /hydrat/i.test(line));
  expect(hydration, `${label}: хатои hydration (blocker)`).toEqual([]);
  const cors = probe.consoleErrors.filter((line) => /CORS|Access-Control-Allow/i.test(line));
  expect(cors, `${label}: хатои CORS (blocker)`).toEqual([]);
  if (probe.consoleErrors.length > 0) {
    console.log(`[console:${label}]`, JSON.stringify(probe.consoleErrors, null, 2));
  }
  if (probe.failed.length > 0) {
    console.log(`[netfail:${label}]`, JSON.stringify(probe.failed, null, 2));
  }
}

/** Дар URL ҳеҷ токен/сир набошад. */
function assertNoSecretInUrl(url: string): void {
  expect(url, "токен дар URL").not.toMatch(/(access|refresh|token|totp|password|secret)=/i);
}

// -----------------------------------------------------------------------------
// Screenshot
// -----------------------------------------------------------------------------

fs.mkdirSync(SHOTS, { recursive: true });

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
}

// -----------------------------------------------------------------------------
// Ёридиҳандаҳои API
// -----------------------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface TenantSession {
  access: string;
  csrf: string;
  companyId: string;
  companyName: string;
  companySlug?: string;
  userId: string;
}

/**
 * Воридшавии tenant тавассути API дар КОНТЕКСТИ БРАУЗЕР — cookie-и
 * `bh_refresh` ҳамон ҷо гузошта мешавад ва саҳифа сессияро худаш барқарор
 * мекунад. `THROTTLE_LOGIN` = 10/min, бинобар ин 429 интизор карда мешавад.
 */
async function tenantLogin(
  request: APIRequestContext,
  identifier: string,
  password = TENANT_PASSWORD,
  attempts = 6
): Promise<TenantSession> {
  for (let attempt = 1; ; attempt += 1) {
    const response = await request.post(`${API}/auth/login/`, { data: { identifier, password } });
    if (response.ok()) {
      const body = await response.json();
      const company = body.companies?.[0];
      if (!company) throw new Error(`${identifier}: ҳеҷ узвияти ширкат нест`);
      const selected = await request.post(`${API}/auth/select-company/`, {
        headers: {
          Authorization: `Bearer ${body.access}`,
          "X-CSRF-Token": body.csrf_token ?? "",
        },
        data: { company_id: company.id },
      });
      if (!selected.ok()) {
        throw new Error(`select-company: ${selected.status()} ${await selected.text()}`);
      }
      const scoped = await selected.json();
      return {
        access: scoped.access,
        csrf: body.csrf_token ?? "",
        companyId: company.id,
        companyName: company.name,
        userId: body.user.id,
      };
    }
    const payload = await response.text();
    if (response.status() === 429 && attempt < attempts) {
      const retry = Number(JSON.parse(payload)?.error?.details?.retry_after ?? 3);
      await sleep((Number.isFinite(retry) && retry > 0 ? retry : 3) * 1000 + 500);
      continue;
    }
    throw new Error(`login ${identifier}: ${response.status()} ${payload}`);
  }
}

/** Сарлавҳаҳои дархости tenant аз номи сессияи додашуда. */
function tenantHeaders(session: TenantSession): Record<string, string> {
  return {
    Authorization: `Bearer ${session.access}`,
    "X-Company-ID": session.companyId,
    "X-CSRF-Token": session.csrf,
  };
}

/**
 * Воридшавии платформа. `platform_login` = 5/min — САХТТАРИН доираи система,
 * бинобар ин 429 бо интизорӣ такрор карда мешавад.
 */
async function platformLogin(request: APIRequestContext, attempts = 6): Promise<{ access: string; csrf: string }> {
  for (let attempt = 1; ; attempt += 1) {
    const response = await request.post(`${API}/platform/auth/login/`, {
      data: {
        identifier: PLATFORM_USER,
        password: PLATFORM_PASSWORD,
        totp_code: totpCode(),
      },
    });
    if (response.ok()) {
      const body = await response.json();
      return { access: body.access, csrf: body.csrf_token ?? "" };
    }
    const payload = await response.text();
    if (response.status() === 429 && attempt < attempts) {
      const retry = Number(JSON.parse(payload)?.error?.details?.retry_after ?? 12);
      await sleep((Number.isFinite(retry) && retry > 0 ? retry : 12) * 1000 + 500);
      continue;
    }
    throw new Error(`platform login: ${response.status()} ${payload}`);
  }
}

/**
 * Обунаи ширкатро ба плани додашуда меорад (агар аллакай ҳамон набошад).
 *
 * Сценарияҳо C ва D плани `owner-c@`-ро иваз мекунанд, бинобар ин ҳар яке аз
 * онҳо бояд ХУДАШ нуқтаи оғозро таъмин кунад — вагарна давиши дуюм аз ҳолати
 * баъди давиши якум сар мешуд ва «FAIL»-и қалбакӣ медод.
 */
async function ensurePlan(
  request: APIRequestContext,
  session: TenantSession,
  planCode: string
): Promise<void> {
  const current = await request.get(`${API}/subscriptions/current/`, {
    headers: tenantHeaders(session),
  });
  expect(current.ok(), await current.text()).toBe(true);
  const body = await current.json();
  if (body.plan_code === planCode) return;
  const response = await request.post(`${API}/subscriptions/change-plan/`, {
    headers: { ...tenantHeaders(session), "Idempotency-Key": crypto.randomUUID() },
    data: { plan_code: planCode, expected_version: body.row_version, force: true },
  });
  expect(response.status(), await response.text()).toBe(200);
}

/** Локали браузерро пеш аз аввалин render мустаҳкам мекунад. */
/**
 * Саҳифаи консолро мекушояд ва то ОМАДАНИ маълумот интизор мешавад.
 *
 * *** ЧАРО ИН ЛОЗИМ АСТ ***
 * Ҳадди суръати консол ҳисобкунаки тирезавист. Ин файл даҳҳо дархости
 * платформа мезанад, бинобар ин тестҳои охири он (`M` дар 294/339) метавонанд
 * `429` гиранд. Он гоҳ рӯйхат холӣ меояд ва assertion-и «навор ҳаст» сифр
 * мебинад — на аз он ки навор шикастааст, балки аз он ки маълумот наомад.
 *
 * Дар иҷроҳои пурра ин НОУСТУВОР дида мешуд: як давра сурх, дигараш сабз, бо
 * ҳамон код. Аломати он дар саҳифа ҳаст ва акнун РОСТҚАВЛОНА навишта мешавад
 * («Ҳамагӣ: —», на «0» — ниг. `PlatformPager`).
 *
 * Ҳадди суръат суст карда НАМЕШАВАД: он дарвозаи воқеии маҳсул аст.
 */
async function gotoConsoleWithData(page: Page, path: string, attempts = 6): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    await page.goto(path);
    const throttled = await page
      .getByText("Хеле зиёд дархост", { exact: false })
      .first()
      .isVisible()
      .catch(() => false);
    if (!throttled) return;
    if (attempt >= attempts) throw new Error(`${path}: пас аз ${attempts} кӯшиш ҳадди суръат`);
    await sleep(15_000);
  }
}

async function pinLocale(context: BrowserContext, locale = "tg"): Promise<void> {
  await context.addInitScript(
    ([key, value]: [string, string]) => {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        /* about:blank ба localStorage дастрасӣ надорад */
      }
    },
    [LOCALE_STORAGE_KEY, locale] as [string, string]
  );
}

/** Ширкати ҷориро барои `AuthProvider` пеш аз боркунӣ мегузорад. */
async function pinCompany(context: BrowserContext, companyId: string): Promise<void> {
  await context.addInitScript(
    ([key, value]: [string, string]) => {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        /* сарфи назар */
      }
    },
    [COMPANY_STORAGE_KEY, companyId] as [string, string]
  );
}

/** Санҷиши overflow-и уфуқӣ. */
async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
}

/**
 * Матни намоёни саҳифа — барои санҷиши визуалӣ (кодҳои хом, UUID, калиди
 * тарҷуманашуда).
 */
async function visibleText(page: Page): Promise<string> {
  return page.evaluate(() => document.body.innerText);
}

/** Матни «холӣ»-и қарордоди UI (`EMPTY_TEXT`-и `features/saas/shared`). */
const EMPTY_TEXT = "—";

const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const I18N_KEY_RE = /\b(platform|saas)\.[a-z][A-Za-z]*\.[A-Za-z.]+\b/;

// -----------------------------------------------------------------------------
// Матнҳои интерфейс (локали пешфарз — тоҷикӣ)
// -----------------------------------------------------------------------------

const TXT = {
  signupTitle: "Сохтани ширкати нав",
  next: "Минбаъд",
  back: "Бозгашт",
  submitSignup: "Сохтани ширкат",
  choosePlan: "Интихоб кардан",
  onboardingTitle: "Оғози кор",
  markDone: "Иҷро шуд",
  notSatisfied: "Шарт ҳанӯз иҷро нашудааст",
  projectName: "Ном *",
  projectCode: "Код *",
  create: "Сохтан",
} as const;

// -----------------------------------------------------------------------------
// Ҳолати муштараки байни сценарияҳо (иҷрои ПАЙДАРПАЙ, `--workers=1`).
// -----------------------------------------------------------------------------

const state: {
  signup?: {
    email: string;
    password: string;
    slug: string;
    companyId: string;
    companyName: string;
  };
} = {};

const stamp = Date.now();

// =============================================================================
// A. Signup — 5 қадам, планҳо аз сервер, ширкати нав, гузариш ба /onboarding
// =============================================================================

test("A. signup: панҷ қадам, планҳо аз сервер, гузариш ба /onboarding", async ({
  page,
  context,
}) => {
  const probe = watch(page);
  await pinLocale(context, "tg");

  // --- OPEN ---
  const plansResponse = page.waitForResponse(
    (response) => response.url().includes(`${API}/plans/`) && response.request().method() === "GET"
  );
  await page.goto("/signup");
  await expect(page.getByRole("heading", { name: TXT.signupTitle })).toBeVisible();
  const plans = (await (await plansResponse).json()) as {
    code: string;
    name: string;
    monthly_price: string;
  }[];
  expect(plans.length, "GET /plans/ бояд планҳо диҳад").toBeGreaterThan(0);

  const email = `qa-${stamp}@demo.buildhub.local`;
  const password = "QaSignup!2026x";
  const slug = `qa-${stamp}`;
  const companyName = `QA Ширкат ${stamp}`;

  // --- ACTION: қадами 1 «Ҳисоб» ---
  await expect(page.locator('[data-step="account"][data-active="true"]')).toHaveCount(1);
  await page.locator("#signup-first-name").fill("Ку");
  await page.locator("#signup-last-name").fill("Азиз");
  await page.locator("#signup-email").fill(email);
  await page.locator("#signup-password").fill(password);
  await shot(page, "A1-signup-account");
  await page.getByRole("button", { name: TXT.next }).click();

  // --- қадами 2 «Ширкат» ---
  await expect(page.locator('[data-step="company"][data-active="true"]')).toHaveCount(1);
  await page.locator("#signup-company-name").fill(companyName);
  await page.locator("#signup-city").fill("Душанбе");
  await page.getByRole("button", { name: TXT.next }).click();

  // --- қадами 3 «Корфазо» ---
  await expect(page.locator('[data-step="workspace"][data-active="true"]')).toHaveCount(1);
  await page.locator("#signup-slug").fill(slug);
  await page.getByRole("button", { name: TXT.next }).click();

  // --- қадами 4 «План» — рӯйхат бояд АЙНАН аз ҷавоби сервер бошад ---
  await expect(page.locator('[data-step="plan"][data-active="true"]')).toHaveCount(1);
  const renderedCodes = await page
    .locator("section[data-plan]")
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-plan")));
  expect(renderedCodes.sort()).toEqual(plans.map((plan) => plan.code).sort());
  for (const plan of plans) {
    await expect(
      page.locator(`section[data-plan="${plan.code}"] [data-testid="saas-plan-price"]`)
    ).toHaveAttribute("data-price", plan.monthly_price);
  }
  await shot(page, "A2-signup-plans");
  // Плани аввали ҷавоби сервер пешфарз интихоб мешавад ва тугмаи он ғайрифаъол
  // аст — бинобар ин аввал плани ДИГАР пахш мешавад, баъд бозгашт ба `starter`:
  // ҳамин тавр худи интихоб низ санҷида мешавад.
  await expect(page.locator('section[data-plan][data-current="true"]')).toHaveCount(1);
  await page
    .locator('section[data-plan="professional"]')
    .getByRole("button", { name: TXT.choosePlan })
    .click();
  await expect(page.locator('section[data-plan="professional"]')).toHaveAttribute(
    "data-current",
    "true"
  );
  await page
    .locator('section[data-plan="starter"]')
    .getByRole("button", { name: TXT.choosePlan })
    .click();
  await expect(page.locator('section[data-plan="starter"]')).toHaveAttribute("data-current", "true");
  await page.getByRole("button", { name: TXT.next }).click();

  // --- қадами 5 «Тасдиқ» ---
  await expect(page.locator('[data-step="confirm"][data-active="true"]')).toHaveCount(1);
  await expect(page.getByText(companyName)).toBeVisible();
  await shot(page, "A3-signup-confirm");

  // --- ACTION: submit ---
  const created = page.waitForResponse(
    (response) => response.url().endsWith(`${API}/signup/`) && response.request().method() === "POST"
  );
  await page.getByRole("button", { name: TXT.submitSignup }).click();
  const signupResponse = await created;
  expect(signupResponse.status(), await signupResponse.text()).toBe(201);
  const body = await signupResponse.json();

  // --- EXPECTED: User + Company + owner membership + subscription(trial) + onboarding ---
  expect(body.user.email).toBe(email);
  expect(body.company.slug).toBe(slug);
  expect(body.subscription.plan_code).toBe("starter");
  expect(body.subscription.status, "обуна бояд дар мӯҳлати санҷишӣ бошад").toBe("trial");
  expect(body.subscription.trial_ends_at).toBeTruthy();
  expect(body.onboarding.total).toBe(8);

  // --- қадами 6 «Тасдиқи почта» (Phase 19) ---
  //
  // *** ЧАРО ИН ҶО ЯК ҚАДАМИ ИЛОВАГӢ ҲАСТ ***
  // Ин тест пештар рост ба `/onboarding` мунтазир мешуд ва сурх шуд: URL дар
  // `/signup?step=verify` меистод. Ин РЕГРЕССИЯ НЕСТ — қадам қасдан илова
  // шудааст (ниг. сарлавҳаи `app/signup/page.tsx`): `InvitationCreateView` бо
  // `require_verified_email` оғоз мешавад, пас то тасдиқи почта ширкати нав
  // ҳеҷ касро даъват карда наметавонист ва дар қадами «дастаро ҷамъ кун»
  // абадӣ меистод, бе ҳеҷ роҳи баромад.
  //
  // Дарвоза МУЛОИМ аст — мизи корӣ кушода мемонад — ва ин тест маҳз ҳамин
  // мулоимиро месанҷад: тугмаи «баъдтар» бояд корбарро ба `/onboarding`
  // барорад. Ҳамин тавр ҳам худи қадам, ҳам гузаранда буданаш баста мешавад.
  await expect(page.locator('[data-step="verify"][data-active="true"]')).toHaveCount(1);
  await expect(page.getByTestId("verify-email-target")).toHaveText(email);
  await shot(page, "A4-signup-verify-email");

  await page.getByTestId("verify-later").click();
  await page.waitForURL("**/onboarding");
  await expect(page.getByRole("heading", { name: TXT.onboardingTitle })).toBeVisible();
  await shot(page, "A5-onboarding-after-signup");

  state.signup = {
    email,
    password,
    slug,
    companyId: body.company.id,
    companyName: body.company.name,
  };

  assertNoSecretInUrl(page.url());
  assertClean(probe, "A");
});

// =============================================================================
// B. Onboarding — пешрафт, 8 қадам, рад кардани completion-и қалбакӣ
// =============================================================================

test("B. onboarding: 8 қадам ва рад кардани «Иҷро шуд»-и бе лоиҳа", async ({
  page,
  context,
  request,
}) => {
  const account = state.signup;
  test.skip(!account, "сценарияи A иҷро нашуд");
  const probe = watch(page);
  await pinLocale(context, "tg");
  await pinCompany(context, account!.companyId);

  const session = await tenantLogin(request, account!.email, account!.password);
  await tenantLogin(context.request, account!.email, account!.password);

  // --- OPEN ---
  await page.goto("/onboarding");
  await expect(page.getByRole("heading", { name: TXT.onboardingTitle })).toBeVisible();

  // --- EXPECTED: ҳисобкунак + 8 қадам ---
  const steps = page.locator("li[data-step]");
  await expect(steps).toHaveCount(8);
  await expect(page.getByTestId("onboarding-progress")).toBeVisible();
  const bar = page.locator('[role="progressbar"]').first();
  await expect(bar).toHaveAttribute("aria-valuemax", "8");
  expect(Number.isFinite(Number(await bar.getAttribute("aria-valuenow")))).toBe(true);

  const codes = await steps.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-step"))
  );
  expect(codes).toEqual([
    "company_profile",
    "branding",
    "regional",
    "invite_team",
    "first_project",
    "modules",
    "website",
    "finish",
  ]);
  await shot(page, "B1-onboarding-steps");

  // --- ACTION: «Иҷро шуд» барои «Аввалин лоиҳа» бе лоиҳа ---
  const firstProject = page.locator('li[data-step="first_project"]');
  await expect(firstProject).toHaveAttribute("data-satisfied", "false");
  await expect(
    page.getByTestId("onboarding-complete-first_project"),
    "тугма бояд ғайрифаъол бошад"
  ).toBeDisabled();
  await expect(firstProject.getByText(TXT.notSatisfied)).toBeVisible();

  // Сервер ҳам бояд рад кунад (на танҳо UI).
  const forced = await request.post(`${API}/onboarding/steps/first_project/complete/`, {
    headers: tenantHeaders(session),
  });
  expect(forced.status(), await forced.text()).toBe(422);
  const forcedBody = await forced.json();
  expect(forcedBody.error.code).toBe("onboarding_step_invalid");
  expect(forcedBody.error.details?.reason).toBe("completion_check_failed");

  // --- ACTION: лоиҳа месозем (аз UI) ---
  await page.goto("/projects/new");
  await page.getByLabel(TXT.projectName, { exact: true }).fill(`QA лоиҳа ${stamp}`);
  await page.getByLabel(TXT.projectCode, { exact: true }).fill(`QA${String(stamp).slice(-8)}`);
  await page.getByRole("button", { name: TXT.create }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}/);

  // --- EXPECTED: қадам иҷро мешавад ---
  await page.goto("/onboarding");
  await expect(page.locator('li[data-step="first_project"]')).toHaveAttribute(
    "data-satisfied",
    "true"
  );
  const enabled = page.getByTestId("onboarding-complete-first_project");
  await expect(enabled).toBeEnabled();
  await enabled.click();
  await expect(page.locator('li[data-step="first_project"]')).toHaveAttribute(
    "data-status",
    "completed"
  );
  await shot(page, "B2-onboarding-first-project-done");

  assertClean(probe, "B");
});

// =============================================================================
// C. Ҳудуди план — `owner-c@` (Оғоз, лоиҳаҳо 3/3) → 409 `plan_limit_reached`
// =============================================================================

test("C. ҳудуди план: Лоиҳаҳо 3/3 ва 409 plan_limit_reached", async ({
  page,
  context,
  request,
}) => {
  const probe = watch(page);
  await pinLocale(context, "tg");
  const session = await tenantLogin(context.request, owner("c"));
  await ensurePlan(request, await tenantLogin(request, owner("c")), "starter");
  await pinCompany(context, session.companyId);

  // --- OPEN: /settings/usage ---
  await page.goto("/settings/usage");
  const projects = page.locator('[data-metric="projects"]');
  await expect(projects).toBeVisible();
  await expect(projects).toContainText("Лоиҳаҳо");
  await expect(projects).toContainText("3 аз 3");
  const bar = projects.locator('[role="progressbar"]');
  await expect(bar).toHaveAttribute("aria-valuenow", "3");
  await expect(bar).toHaveAttribute("aria-valuemax", "3");
  await expect(projects).toHaveAttribute("data-tone", "danger");
  await expect(projects).toContainText("Ҳудуд пур шуд");
  await shot(page, "C1-usage-projects-3of3");

  // --- ACTION: лоиҳаи чорум ---
  await page.goto("/projects/new");
  await page.getByLabel(TXT.projectName, { exact: true }).fill(`QA ҳудуд ${stamp}`);
  await page.getByLabel(TXT.projectCode, { exact: true }).fill(`QLIM${String(stamp).slice(-6)}`);
  const rejected = page.waitForResponse(
    (response) =>
      response.url().endsWith(`${API}/projects/`) && response.request().method() === "POST"
  );
  await page.getByRole("button", { name: TXT.create }).click();
  const response = await rejected;

  // --- EXPECTED: 409 plan_limit_reached ---
  expect(response.status()).toBe(409);
  const body = await response.json();
  expect(body.error.code).toBe("plan_limit_reached");
  expect(body.error.details).toMatchObject({
    resource: "projects",
    current: 3,
    limit: 3,
    upgrade_required: true,
  });

  // --- EXPECTED: UI бояд захира, ҷорӣ, ҳад ва зарурати такмилро нишон диҳад ---
  const alert = page.locator('div.error[role="alert"], div[role="alert"]').first();
  await expect(alert).toBeVisible();
  const alertText = (await alert.innerText()).trim();
  console.log("[C] матни хатои UI:", JSON.stringify(alertText));
  await shot(page, "C2-project-limit-error");

  expect.soft(alertText, "UI бояд номи захираро нишон диҳад").toMatch(/Лоиҳа/i);
  expect.soft(alertText, "UI бояд «3 аз 3»-ро нишон диҳад").toMatch(/3\s*(аз|\/)\s*3/);
  expect.soft(alertText, "UI бояд зарурати такмилро гӯяд").toMatch(/такмил|план/i);

  assertClean(probe, "C");
});

// =============================================================================
// D. Дарвозаи имконият — `/finance` баста → такмил ба Professional → кушода
// =============================================================================

test("D. дарвозаи имконият: /finance баста, пас аз такмил кушода мешавад", async ({
  page,
  context,
  request,
}) => {
  const probe = watch(page);
  await pinLocale(context, "tg");
  const session = await tenantLogin(context.request, owner("c"));
  await ensurePlan(request, await tenantLogin(request, owner("c")), "starter");
  await pinCompany(context, session.companyId);

  // --- OPEN: /finance бо плани `starter` ---
  const denied = page.waitForResponse(
    (response) => response.url().includes(`${API}/finance/`) && response.status() === 403
  );
  await page.goto("/finance");
  const deniedBody = await (await denied).json();
  expect(deniedBody.error.code).toBe("feature_not_available");
  expect(deniedBody.error.details).toMatchObject({ feature: "finance", plan_code: "starter" });
  const gate = page.locator('div[role="alert"]').first();
  await expect(gate).toBeVisible();
  await expect(gate).toContainText("плани");
  await shot(page, "D1-finance-locked");

  // Навигатсия: оё банди «Молия» пинҳон шуд?
  const financeLinkBefore = await page.locator('nav.nav a[href="/finance"]').count();
  console.log("[D] банди навигатсияи /finance пеш аз такмил:", financeLinkBefore);

  // --- ACTION: такмил ба `professional` ---
  await page.goto("/settings/billing/plans");
  const professional = page.locator('section[data-plan="professional"]');
  await expect(professional).toBeVisible();
  await professional.getByRole("button", { name: "Иваз кардани план" }).click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  await shot(page, "D2-plan-change-dialog");
  const changed = page.waitForResponse(
    (response) =>
      response.url().endsWith(`${API}/subscriptions/change-plan/`) &&
      response.request().method() === "POST"
  );
  await dialog.getByRole("button", { name: "Такмил додан" }).click();
  const changeResponse = await changed;
  expect(changeResponse.status(), await changeResponse.text()).toBe(200);
  await expect(page.locator('section[data-plan="professional"]')).toHaveAttribute(
    "data-current",
    "true"
  );
  await shot(page, "D3-plan-professional");

  // --- EXPECTED: /finance кушода мешавад ---
  await page.goto("/finance");
  await expect(page.getByRole("heading").first()).toBeVisible();
  // Дарвозаи план бояд ГУМ шуда бошад (минтақаи холии `role=alert`-и саҳифа
  // ҳамеша ҳаст — он ҷои эълони жиндаи toast аст, на хато).
  const openText = await visibleText(page);
  expect(openText).not.toContain("Ин имконият дар плани ҷории ширкат фаъол нест.");
  expect(page.url()).toContain("/finance");
  await shot(page, "D4-finance-open");

  const financeLinkAfter = await page.locator('nav.nav a[href="/finance"]').count();
  console.log("[D] банди навигатсияи /finance пас аз такмил:", financeLinkAfter);

  assertClean(probe, "D");
});

// =============================================================================
// E. Trial — `owner-b@`: план, ҳолат `trial`, «3 рӯз мондааст», такмил
// =============================================================================

test("E. trial: ҳолат, рӯзҳои боқимонда ва тугмаи такмил", async ({
  page,
  context,
  request,
}) => {
  const probe = watch(page);
  await pinLocale(context, "tg");
  const session = await tenantLogin(context.request, owner("b"));
  await pinCompany(context, session.companyId);

  await page.goto("/settings/billing");
  await expect(page.getByRole("heading", { name: "Обунаи ширкат" })).toBeVisible();

  // Ҳолат
  await expect(page.locator('[data-code="trial"]').first()).toBeVisible();
  // Рӯзҳои боқимонда.
  //
  // ДИҚҚАТ: рақами «3» ин ҷо САХТ навишта намешавад. `trial_days_left` фарқи
  // ВОҚЕИИ вақтро ба рӯзи пурра мебарорад (`delta.days`), бинобар ин сид
  // «се рӯз»-ро танҳо дар 12 соати аввал кафолат медиҳад. Инварианти ҳақиқӣ
  // ин аст: саҳифа АЙНАН ҳамон рақамеро нишон медиҳад, ки сервер ҳисоб кард.
  const apiSession = await tenantLogin(request, owner("b"));
  const current = await (
    await request.get(`${API}/subscriptions/current/`, { headers: tenantHeaders(apiSession) })
  ).json();
  expect(current.status).toBe("trial");
  expect(current.is_trial).toBe(true);
  expect(current.trial_days_left).toBeGreaterThanOrEqual(0);
  console.log("[E] trial_days_left аз сервер:", current.trial_days_left);
  const bodyText = await visibleText(page);
  expect(bodyText).toMatch(new RegExp(String(current.trial_days_left) + "\\s*рӯз"));
  // Истифода
  await expect(page.locator("[data-metric]").first()).toBeVisible();
  // Тугма/истиноди такмил
  await expect(page.getByRole("link", { name: "Иваз кардани план" })).toBeVisible();
  await shot(page, "E1-billing-trial");

  assertClean(probe, "E");
});

// =============================================================================
// Консоли платформа — КОНТЕКСТИ МУШТАРАК
//
// `platform_login` = 5/min аст (сахттарин доираи система). Агар ҳар сенария аз
// нав ворид шавад, 429 ногузир аст ва QA даҳҳо сония интизор мемонад. Бинобар
// ин ЯК контекст сохта мешавад ва ҳамаи сценарияҳои платформа саҳифаи худро дар
// ҳамон контекст мекушоянд — cookie-и `bh_platform_refresh` дар он мемонад.
// =============================================================================

let platformContext: BrowserContext | null = null;

async function platformConsole(browser: Browser): Promise<Page> {
  if (platformContext === null) {
    const context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
      timezoneId: "Asia/Dushanbe",
    });
    await pinLocale(context, "tg");
    await platformLogin(context.request);
    platformContext = context;
  }
  return platformContext.newPage();
}

/** ID-и ширкат аз рӯи slug (аз API-и платформа). */
async function companyIdBySlug(
  request: APIRequestContext,
  access: string,
  slug: string
): Promise<string> {
  const response = await request.get(`${API}/platform/companies/?search=${slug}`, {
    headers: { Authorization: `Bearer ${access}` },
  });
  expect(response.ok(), await response.text()).toBe(true);
  const body = await response.json();
  const row = (body.results ?? body).find((item: { slug: string }) => item.slug === slug);
  expect(row, `ширкати ${slug} ёфт нашуд`).toBeTruthy();
  return row.id as string;
}

const shared: {
  platformAccess?: string;
  demoACompanyId?: string;
  invoiceNumber?: string;
  qaPlanId?: string;
  supportSessionIds: string[];
  planOrder?: { id: string; sort_order: number }[];
} = { supportSessionIds: [] };

/**
 * Кӯшиши ХОМи вуруди платформа бо интизории 429.
 *
 * `platform_login` = 5/min аст ва сенарияи амният ҚАСДАН кӯшишҳои НОБАРОР
 * мекунад — бе интизорӣ ҳамон 429 ба ҷои 404/401-и интизорӣ мебаромад ва
 * сенария «FAIL»-и қалбакӣ медод.
 */
async function platformLoginAttempt(
  request: APIRequestContext,
  data: Record<string, string>,
  attempts = 6
): Promise<import("@playwright/test").APIResponse> {
  for (let attempt = 1; ; attempt += 1) {
    const response = await request.post(`${API}/platform/auth/login/`, { data });
    if (response.status() !== 429 || attempt >= attempts) return response;
    const payload = await response.json().catch(() => ({}));
    const retry = Number(payload?.error?.details?.retry_after ?? 12);
    await sleep((Number.isFinite(retry) && retry > 0 ? retry : 12) * 1000 + 500);
  }
}

/** Агар ширкат боздошта бошад, онро барқарор мекунад (нуқтаи оғози тоза). */
async function reactivateIfSuspended(
  request: APIRequestContext,
  access: string,
  companyId: string
): Promise<void> {
  const detail = await request.get(`${API}/platform/companies/${companyId}/`, {
    headers: { Authorization: `Bearer ${access}` },
  });
  if (!detail.ok()) return;
  // Ҷавоби тафсилот сохтори лона дорад: ҳолат дар `overview` мезияд.
  if ((await detail.json()).overview?.status !== "suspended") return;
  const response = await request.post(`${API}/platform/companies/${companyId}/reactivate/`, {
    headers: { Authorization: `Bearer ${access}` },
    data: { reason: "Manual QA reset" },
  });
  expect(response.ok(), await response.text()).toBe(true);
}

/** Кӯшиши пурраи вуруди tenant; аввалин ҷавоби нобарор бармегардад. */
async function probeTenant(
  request: APIRequestContext,
  identifier: string,
  /**
   * ID-и ширкат барои ҳолате, ки рӯйхати `companies`-и вуруд ХОЛӢ мебарояд.
   *
   * Ширкати боздошта аз рӯйхати интихоб бароварда мешавад, бинобар ин
   * «ҳеҷ ширкат» гуфтан кофӣ нест: сарҳади ҳақиқӣ маҳз `select-company`/
   * `X-Company-ID` аст ва он бояд `company_inactive` диҳад.
   */
  fallbackCompanyId?: string
): Promise<{ status: number; code: string | null }> {
  const login = await request.post(`${API}/auth/login/`, {
    data: { identifier, password: TENANT_PASSWORD },
  });
  if (!login.ok()) {
    const body = await login.json().catch(() => ({}));
    return { status: login.status(), code: body?.error?.code ?? null };
  }
  const body = await login.json();
  const company = body.companies?.[0] ?? (fallbackCompanyId ? { id: fallbackCompanyId } : null);
  if (!company) return { status: login.status(), code: "no_company" };
  const selected = await request.post(`${API}/auth/select-company/`, {
    headers: { Authorization: `Bearer ${body.access}`, "X-CSRF-Token": body.csrf_token ?? "" },
    data: { company_id: company.id },
  });
  if (!selected.ok()) {
    const payload = await selected.json().catch(() => ({}));
    return { status: selected.status(), code: payload?.error?.code ?? null };
  }
  const scoped = await selected.json();
  const me = await request.get(`${API}/auth/me/`, {
    headers: { Authorization: `Bearer ${scoped.access}`, "X-Company-ID": company.id },
  });
  if (!me.ok()) {
    const payload = await me.json().catch(() => ({}));
    return { status: me.status(), code: payload?.error?.code ?? null };
  }
  return { status: 200, code: null };
}

// =============================================================================
// F. Боздоштани ширкат — вуруд бо TOTP → suspend → 403 → reactivate
// =============================================================================

test("F. боздоштани ширкат: suspend → company_inactive → reactivate", async ({
  browser,
  request,
}) => {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    timezoneId: "Asia/Dushanbe",
  });
  await pinLocale(context, "tg");
  const page = await context.newPage();
  const probe = watch(page);

  // --- OPEN: вуруд ба консол аз ФОРМА (бо TOTP) ---
  await page.goto("/platform/login");
  await expect(page.getByRole("heading", { name: "Консоли платформа" })).toBeVisible();
  await page.locator("#platform-identifier").fill(PLATFORM_USER);
  await page.locator("#platform-password").fill(PLATFORM_PASSWORD);
  await page.locator("#platform-totp").fill(totpCode());
  await page.getByRole("button", { name: "Ворид шудан" }).click();
  await page.waitForURL("**/platform/dashboard", { timeout: 45_000 });
  await expect(page.locator(".mode-banner")).toContainText("Реҷаи платформа");
  await shot(page, "F1-platform-dashboard");

  const platform = await platformLogin(request);
  shared.platformAccess = platform.access;
  const companyId = await companyIdBySlug(request, platform.access, "saas-demo-a");
  shared.demoACompanyId = companyId;
  // Давиши такрорӣ набояд аз ҳолати давиши қаблӣ сар шавад.
  await reactivateIfSuspended(request, platform.access, companyId);

  // --- ACTION: боздоштан бо сабаб ---
  await page.goto(`/platform/companies/${companyId}`);
  await expect(page.getByRole("heading", { name: "Сохтмони Сомон" })).toBeVisible();
  await page.getByRole("tab", { name: "Амалиёт" }).click();
  await page.getByRole("button", { name: "Боздоштан", exact: true }).click();
  await page.locator("#action-reason").fill("Manual QA suspension test");
  const suspended = page.waitForResponse(
    (response) => response.url().includes("/suspend/") && response.request().method() === "POST"
  );
  await page.getByRole("button", { name: "Тасдиқ" }).click();
  expect((await suspended).ok(), "боздоштан бояд муваффақ бошад").toBe(true);
  await expect(page.locator("p.success")).toBeVisible();
  await shot(page, "F2-company-suspended");

  // --- EXPECTED: ҳолат `suspended` + маълумот боқӣ мондааст ---
  const detail = await request.get(`${API}/platform/companies/${companyId}/`, {
    headers: { Authorization: `Bearer ${platform.access}` },
  });
  const detailBody = await detail.json();
  expect(detailBody.overview.status).toBe("suspended");
  // Маълумот нест нашудааст — ҳамон рақамҳо дар ҷои худанд.
  console.log("[F] истифодаи ширкат баъди боздошт:", JSON.stringify(detailBody.usage ?? {}));
  expect(Number(detailBody.usage?.projects ?? 0)).toBeGreaterThan(0);
  expect(Number(detailBody.usage?.users ?? 0)).toBeGreaterThan(0);

  // --- EXPECTED: рӯйдоди audit ---
  const audit = await request.get(`${API}/platform/audit/?company=${companyId}&page_size=20`, {
    headers: { Authorization: `Bearer ${platform.access}` },
  });
  const auditRows = (await audit.json()).results ?? [];
  expect(auditRows.map((row: { action: string }) => row.action)).toContain(
    "platform.company_suspended"
  );

  // --- EXPECTED: `owner-a@` → 403 `company_inactive` ---
  const blocked = await probeTenant(request, owner("a"), companyId);
  console.log("[F] ҷавоб барои owner-a ҳангоми боздошт:", JSON.stringify(blocked));
  expect(blocked.status).toBe(403);
  expect(blocked.code).toBe("company_inactive");

  // --- ACTION: барқарор кардан ---
  await page.reload();
  await page.getByRole("tab", { name: "Амалиёт" }).click();
  await page.getByRole("button", { name: "Барқарор кардан" }).click();
  await page.locator("#action-reason").fill("Manual QA restore");
  const restored = page.waitForResponse(
    (response) => response.url().includes("/reactivate/") && response.request().method() === "POST"
  );
  await page.getByRole("button", { name: "Тасдиқ" }).click();
  expect((await restored).ok(), "барқароркунӣ бояд муваффақ бошад").toBe(true);
  await shot(page, "F3-company-restored");

  // --- EXPECTED: `owner-a@` боз кор мекунад ---
  const ok = await probeTenant(request, owner("a"), companyId);
  expect(ok.status, JSON.stringify(ok)).toBe(200);

  assertClean(probe, "F");
  await context.close();
});

// =============================================================================
// G. Изолятсияи tenant — ҳисобномаи ширкати A аз ширкати C → 404 (на 403)
// =============================================================================

test("G. изолятсия: ҳисобномаи ширкати дигар 404 медиҳад ва ҳеҷ маълумот намедиҳад", async ({
  page,
  context,
  request,
}) => {
  const probe = watch(page);
  await pinLocale(context, "tg");
  const sessionA = await tenantLogin(context.request, owner("a"));
  await pinCompany(context, sessionA.companyId);

  // --- OPEN: ҳисобномаҳои ширкати A ---
  await page.goto("/settings/billing/invoices");
  const openButton = page.locator('[data-testid^="invoice-open-"]').first();
  await expect(openButton).toBeVisible();
  const testId = (await openButton.getAttribute("data-testid")) ?? "";
  const invoiceId = testId.replace("invoice-open-", "");
  expect(invoiceId).toMatch(UUID_RE);
  await openButton.click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  const invoiceNumber = (await dialog.locator("h2").first().innerText()).trim();
  shared.invoiceNumber = invoiceNumber;
  await shot(page, "G1-invoice-a");

  const sessionApi = await tenantLogin(request, owner("a"));
  const apiA = await request.get(`${API}/billing/invoices/${invoiceId}/`, {
    headers: tenantHeaders(sessionApi),
  });
  expect(apiA.status()).toBe(200);
  const invoiceA = await apiA.json();

  // --- ACTION: ҳамон ҳисобнома аз номи `owner-c@` ---
  const sessionC = await tenantLogin(request, owner("c"));
  const cross = await request.get(`${API}/billing/invoices/${invoiceId}/`, {
    headers: tenantHeaders(sessionC),
  });

  // --- EXPECTED: 404, на 403; ҳеҷ рақам/маблағ/ном дар ҷавоб ---
  expect(cross.status(), "бояд 404 бошад, на 403").toBe(404);
  const crossText = await cross.text();
  expect(crossText).not.toContain(invoiceNumber);
  expect(crossText).not.toContain(String(invoiceA.total));
  expect(crossText).not.toContain(sessionA.companyName);

  const download = await request.get(`${API}/billing/invoices/${invoiceId}/download/`, {
    headers: tenantHeaders(sessionC),
  });
  expect(download.status()).toBe(404);

  assertClean(probe, "G");
});

// =============================================================================
// H. Аъзоён — даъват, нақшҳо, ҳимояи owner
// =============================================================================

test("H. аъзоён: даъват, тағйири нақш ва ҳимояи охирин owner", async ({
  page,
  context,
  request,
}) => {
  const probe = watch(page);
  await pinLocale(context, "tg");
  const session = await tenantLogin(context.request, owner("a"));
  await pinCompany(context, session.companyId);
  const apiSession = await tenantLogin(request, owner("a"));

  await page.goto("/settings/company/members");
  await expect(page.getByRole("heading", { name: "Аъзоёни ширкат" })).toBeVisible();
  await expect(page.getByText("Нақши «Соҳиб»-ро танҳо соҳиби дигар дода метавонад.")).toBeVisible();
  await shot(page, "H1-members");

  const memberships = await request.get(`${API}/memberships/?page_size=100`, {
    headers: tenantHeaders(apiSession),
  });
  interface MembershipRow {
    id: string;
    status: string;
    roles: string[];
    user: { id: string; email: string };
  }
  const rows: MembershipRow[] = (await memberships.json()).results ?? [];
  const self = rows.find((row) => row.user.id === apiSession.userId);
  expect(self, "сатри худи корбар").toBeTruthy();

  // --- EXPECTED: дар сатри ХУД нақши owner пешниҳод намешавад ---
  await page.getByTestId(`member-roles-${self!.id}`).click();
  const ownDialog = page.locator("dialog[open]");
  await expect(ownDialog).toBeVisible();
  await expect(ownDialog.locator('[data-role-option="owner"]')).toHaveCount(0);
  await shot(page, "H2-own-roles-no-owner");
  await ownDialog.getByRole("button", { name: "Бекор кардан" }).click();

  // --- ACTION: тағйири нақши ҳамкор ---
  const other = rows.find(
    (row) =>
      row.user.id !== apiSession.userId &&
      row.status === "active" &&
      !row.roles.includes("owner")
  );
  expect(other, "ҳамкори фаъол").toBeTruthy();
  await page.getByTestId(`member-roles-${other!.id}`).click();
  const roleDialog = page.locator("dialog[open]");
  await expect(roleDialog).toBeVisible();
  await roleDialog.locator('[data-role-option="document_controller"]').check();
  const saved = page.waitForResponse(
    (response) => response.url().includes("/roles/") && response.request().method() === "POST"
  );
  await roleDialog.getByRole("button", { name: "Нигоҳ доштан" }).click();
  expect((await saved).status()).toBe(200);
  await expect(page.locator('[data-role="document_controller"]').first()).toBeVisible();
  await shot(page, "H3-role-changed");

  // Баргардонидани нақш — маълумоти демоӣ бетағйир мемонад.
  await page.getByTestId(`member-roles-${other!.id}`).click();
  const revertDialog = page.locator("dialog[open]");
  await revertDialog.locator('[data-role-option="document_controller"]').uncheck();
  await revertDialog.getByRole("button", { name: "Нигоҳ доштан" }).click();
  await expect(revertDialog).toBeHidden();

  // --- EXPECTED: хориҷи owner-и охирин манъ ---
  const revoke = await request.post(`${API}/memberships/${self!.id}/revoke/`, {
    headers: tenantHeaders(apiSession),
  });
  const revokeBody = await revoke.json().catch(() => ({}));
  console.log("[H] хориҷи owner-и охирин:", revoke.status(), JSON.stringify(revokeBody));
  expect(revoke.status(), "охирин owner набояд хориҷ шавад").toBeGreaterThanOrEqual(400);
  expect(revokeBody?.error?.details?.rule).toBe("membership.last_owner_protected");

  // --- ACTION: даъватнома ---
  const inviteEmail = `qa-invite-${stamp}@demo.buildhub.local`;
  await page.getByTestId("member-invite").click();
  const inviteDialog = page.locator("dialog[open]");
  await expect(inviteDialog).toBeVisible();
  await inviteDialog.locator("#invite-email").fill(inviteEmail);
  await inviteDialog.locator('[data-invite-role="engineer"]').check();
  const invited = page.waitForResponse(
    (response) =>
      response.url().endsWith(`${API}/invitations/`) && response.request().method() === "POST"
  );
  await inviteDialog.getByRole("button", { name: "Даъват кардан" }).click();
  const inviteResponse = await invited;
  const inviteText = await inviteResponse.text();
  console.log("[H] даъватнома:", inviteResponse.status(), inviteText.slice(0, 200));
  await shot(page, "H4-invite");
  expect(inviteResponse.status(), inviteText).toBe(201);

  // --- EXPECTED: мактуб дар Mailpit ---
  await expect
    .poll(
      async () => {
        const mail = await request.get(
          `http://localhost:8026/api/v1/search?query=${encodeURIComponent(inviteEmail)}`
        );
        if (!mail.ok()) return 0;
        return (await mail.json()).messages_count ?? 0;
      },
      { timeout: 20_000 }
    )
    .toBeGreaterThan(0);

  assertClean(probe, "H");
});

// =============================================================================
// I. Планҳои платформа — рӯйхат, тартиб, сохтан, таҳрир, архив
// =============================================================================

test("I. планҳои платформа: рӯйхат, тартиб, сохтан, таҳрир, архив", async ({
  browser,
  request,
}) => {
  const page = await platformConsole(browser);
  const probe = watch(page);
  const access = shared.platformAccess ?? (await platformLogin(request)).access;
  shared.platformAccess = access;

  // --- OPEN ---
  await page.goto("/platform/plans");
  await expect(page.getByRole("heading", { name: "Планҳо" })).toBeVisible();
  const rows = page.locator("tbody tr");
  // Рӯйхати пешфарз БОЙГОНИРО ҲАМ нишон медиҳад, бинобар ин «панҷ план» бо
  // филтри `archived=false` санҷида мешавад — вагарна ҳар плани муваққатии
  // давиши қаблӣ ҳисобро вайрон мекард.
  await page.locator("#plans-archived").selectOption("false");
  await expect.poll(() => new URL(page.url()).searchParams.get("archived")).toBe("false");
  await expect(rows).toHaveCount(5);
  const liveCodes = await page.locator('td[data-label="Код"]').allInnerTexts();
  expect(liveCodes.map((code) => code.trim())).toEqual([
    "trial",
    "starter",
    "professional",
    "business",
    "enterprise",
  ]);
  await shot(page, "I1-plans");
  await page.getByRole("button", { name: "Тоза кардан" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.toString()).toBe("");
  await expect(rows.first()).toBeVisible();

  // --- EXPECTED: ТУГМАИ DELETE вуҷуд надорад ---
  const bodyText = await visibleText(page);
  expect(bodyText).not.toMatch(/\bҲазф\b|\bУдалить\b|\bDelete\b/);

  // Ҳудудҳо ва имкониятҳо сутун доранд.
  await expect(page.locator('td[data-label="Имкониятҳо"]').first()).toBeVisible();
  await expect(page.locator('td[data-label="Ҳудудҳо"]').first()).toBeVisible();

  // --- ACTION: тартиб (reorder) — иваз + баргардонидан ---
  //
  // *** ЧАРО ФИЛТР АЗ НАВ ГУЗОШТА МЕШАВАД ***
  // «Тоза кардан»-и боло филтрро мебардорад ва он барои санҷишҳои сутун ва
  // «тугмаи Ҳазф нест» дуруст аст. Вале кӯчонидан дар рӯйхати ПУРРА
  // ноустувор аст: `disabled={index === visible.length - 1}` ба ҷои сатр дар
  // САҲИФА нигоҳ мекунад, ва ин тест дар ҲАР иҷро як `qa-plan-…` месозад,
  // ки бо `sort_order = 0` пеш аз `trial` меистад. Вақте шумораи онҳо ба
  // ҳудуди саҳифа мерасад, `trial` сатри ОХИРИНИ саҳифа мешавад ва тугмаи
  // «Ба поён» қонунан хомӯш мегардад:
  //     locator resolved to <button disabled aria-label="Ба поён: trial">
  // Дар ду иҷрои пурраи пайдарпай маҳз ҳамин рух дод (ченшуда: 29 план,
  // 23-тояш `qa-plan-*`-и архившуда бо `sort_order = 0`).
  //
  // Дар рӯйхати ФАЪОЛ тартиб детерминистӣ аст — маҳз ҳамон панҷ коде, ки
  // тест дар боло тасдиқ кард.
  await page.locator("#plans-archived").selectOption("false");
  await expect.poll(() => new URL(page.url()).searchParams.get("archived")).toBe("false");
  await expect(rows).toHaveCount(5);

  const before = await request.get(`${API}/platform/plans/?page_size=50`, {
    headers: { Authorization: `Bearer ${access}` },
  });
  const beforeRows = (await before.json()).results ?? [];
  shared.planOrder = beforeRows.map((plan: { id: string; sort_order: number }) => ({
    id: plan.id,
    sort_order: plan.sort_order,
  }));
  const codesBefore = beforeRows.map((plan: { code: string }) => plan.code);

  await page.getByRole("button", { name: "Ба поён: trial" }).click();
  await expect(page.locator("p.notice[role='status']")).toBeVisible();
  const reordered = page.waitForResponse(
    (response) => response.url().includes("/plans/reorder/") && response.status() === 200
  );
  await page.getByRole("button", { name: "Тартибро нигоҳ доштан" }).click();
  await reordered;
  await shot(page, "I2-plans-reordered");

  const after = await request.get(`${API}/platform/plans/?page_size=50`, {
    headers: { Authorization: `Bearer ${access}` },
  });
  const codesAfter = ((await after.json()).results ?? []).map((plan: { code: string }) => plan.code);
  expect(codesAfter, "тартиб бояд иваз шуда бошад").not.toEqual(codesBefore);

  // Баргардонидани тартиби аслӣ.
  const restore = await request.post(`${API}/platform/plans/reorder/`, {
    headers: { Authorization: `Bearer ${access}` },
    data: { items: shared.planOrder },
  });
  expect(restore.status(), await restore.text()).toBe(200);
  const restored = await request.get(`${API}/platform/plans/?page_size=50`, {
    headers: { Authorization: `Bearer ${access}` },
  });
  const codesRestored = ((await restored.json()).results ?? []).map(
    (plan: { code: string }) => plan.code
  );
  expect(codesRestored).toEqual(codesBefore);

  // --- ACTION: архиви плани дорои обунаи ФАЪОЛ → бояд огоҳӣ бошад ---
  //
  // *** ЧАРО `?archived=false`, НА РОҲИ БЕҲОЛАТ ***
  // Ин ҷо `/platform/plans` буд ва тест дар ду иҷрои пайдарпай меафтод:
  //     locator.click: Timeout … tbody tr filter «professional» → «Ба бойгонӣ»
  // Сабаб дар снапшот дида мешавад: саҳифаи 1 пур аз сатрҳои
  // `qa-plan-…` бо ҳолати «Дар бойгонӣ» аст — маҳз ҳамин тест дар ҳар иҷро
  // яктоашро месозад, ва пас аз 23 иҷро `professional` аз саҳифаи 1 берун
  // монд. Ин камбудии маҳсул НЕСТ: консол филтри сеҳолатаи `archived` дорад
  // ва оператор маҳз ҳамонро мегузорад.
  //
  // Фарзияи «сатр набуд» бо ченкунӣ рад шуд: `Plan.objects` 28 сатр дорад,
  // 23-тояш `qa-plan-*`-и АРХИВШУДА бе ягон обуна.
  await page.goto("/platform/plans?archived=false");
  const professionalRow = page.locator("tbody tr", { hasText: "professional" });
  await expect(
    professionalRow,
    "плани `professional` дар рӯйхати фаъол нест"
  ).toHaveCount(1);
  await professionalRow.getByRole("button", { name: "Ба бойгонӣ" }).click();
  const warnDialog = page.locator("div.dialog[role='dialog']");
  await expect(warnDialog).toBeVisible();
  const warning = warnDialog.locator("p.warning[role='alert']");
  console.log("[I] огоҳии архив:", (await warning.count()) > 0 ? await warning.innerText() : "НЕСТ");
  await shot(page, "I3-archive-warning");
  await expect(warning, "плани дорои обунаи фаъол бояд огоҳӣ диҳад").toHaveCount(1);
  await warnDialog.getByRole("button", { name: "Бекор кардан" }).click();

  // --- ACTION: сохтани плани НАВ ---
  const planCode = `qa-plan-${String(stamp).slice(-8)}`;
  await page.goto("/platform/plans/new");
  await page.locator("#plan-code").fill(planCode);
  await page.locator("#plan-name").fill(`QA плани муваққатӣ ${stamp}`);
  await page.locator("#plan-monthly").fill("123.45");
  await page.locator("#plan-trial").fill("7");
  await page.locator("#feature-crm").check();
  await page.locator("#feature-construction").check();
  await page.locator("#limit-projects").fill("4");
  // `users` ХОЛӢ мемонад — ин «бемаҳдудият» аст, на сифр.
  await expect(page.locator("#limit-users")).toHaveAttribute("placeholder", "Бемаҳдудият");
  const created = page.waitForResponse(
    (response) =>
      response.url().endsWith(`${API}/platform/plans/`) && response.request().method() === "POST"
  );
  await page.getByRole("button", { name: "Сохтан" }).click();
  const createResponse = await created;
  expect(createResponse.status(), await createResponse.text()).toBe(201);
  const createdPlan = await createResponse.json();
  shared.qaPlanId = createdPlan.id;
  expect(createdPlan.limits.users, "майдони холӣ = бемаҳдудият").toBeNull();
  expect(createdPlan.limits.projects).toBe(4);
  await shot(page, "I4-plan-created");

  // --- ACTION: таҳрир ---
  await page.goto(`/platform/plans/${createdPlan.id}`);
  await expect(page.locator("#plan-code")).toHaveAttribute("aria-readonly", "true");
  await page.locator("#plan-name").fill(`QA плани таҳриршуда ${stamp}`);
  const patched = page.waitForResponse(
    (response) =>
      response.url().includes(`/platform/plans/${createdPlan.id}`) &&
      response.request().method() === "PATCH"
  );
  await page.getByRole("button", { name: "Нигоҳ доштан" }).click();
  expect((await patched).status()).toBe(200);
  await expect(page.locator("p.notice[role='status']")).toBeVisible();
  await shot(page, "I5-plan-edited");

  // --- ACTION: архиви плани муваққатӣ ---
  await page.goto("/platform/plans");
  await page
    .locator("tbody tr", { hasText: planCode })
    .getByRole("button", { name: "Ба бойгонӣ" })
    .click();
  const archiveDialog = page.locator("div.dialog[role='dialog']");
  await expect(archiveDialog).toBeVisible();
  await archiveDialog.locator("#archive-reason").fill("QA cleanup");
  const archived = page.waitForResponse(
    (response) => response.url().includes("/archive/") && response.request().method() === "POST"
  );
  await archiveDialog.getByRole("button", { name: "Тасдиқ" }).click();
  expect((await archived).status()).toBe(200);
  await shot(page, "I6-plan-archived");

  assertClean(probe, "I");
  await page.close();
});

// =============================================================================
// J. Обунаҳои платформа — сутунҳо, филтрҳо ва мондани филтр дар URL
// =============================================================================

test("J. обунаҳои платформа: сутунҳо ва мондани филтр дар URL", async ({ browser }) => {
  const page = await platformConsole(browser);
  const probe = watch(page);

  await page.goto("/platform/subscriptions");
  await expect(page.getByRole("heading", { name: "Обунаҳо" })).toBeVisible();
  for (const column of [
    "Ширкат",
    "План",
    "Ҳолат",
    "Санҷишӣ то",
    "Охири давра",
    "MRR",
  ]) {
    await expect(page.getByRole("columnheader", { name: column, exact: true })).toBeVisible();
  }
  // Phase 17 ин саҳифаро аз ТАНҲО ХОНИШ ба амалкунанда табдил дод. Тасдиқ
  // БАРЪАКС шуд — огоҳӣ бояд ошкоро гӯяд, ки амалҳо ВОҚЕИАНД. Ҳамон қарор дар
  // тестҳои компоненти `super-admin` низ гирифта шудааст.
  await expect(page.locator("p.notice")).toContainText("ВОҚЕИАНД");
  await shot(page, "J1-subscriptions");

  // --- ACTION: филтри «танҳо қарздор» ---
  // `check()` истифода НАМЕШАВАД: ин checkbox-и КОНТРОЛШУДА аст ва ҳолати он
  // аз URL меояд (`router.replace` → `useSearchParams`), яъне дар лаҳзаи худи
  // клик ҳанӯз иваз намешавад. Интизории ҲОЛАТ ин ҷо дуруст аст, на интизории
  // фаврии худи `check()`.
  const filtered = page.waitForResponse(
    (response) =>
      response.url().includes(`${API}/platform/subscriptions/`) &&
      response.url().includes("past_due=true")
  );
  await page.locator("#subs-past-due").click();
  await expect(page.locator("#subs-past-due")).toBeChecked();
  await expect.poll(() => new URL(page.url()).searchParams.get("past_due")).toBe("true");
  const filteredCount = (await (await filtered).json()).count as number;
  // Ҷадвал бояд АЙНАН ҳамон қадар сатр нишон диҳад, ки сервер дод.
  await expect(page.locator("tbody tr")).toHaveCount(filteredCount);
  const statuses = await page.locator('td[data-label="Ҳолат"]').allInnerTexts();
  console.log("[J] сатрҳои қарздор:", filteredCount, JSON.stringify(statuses));
  for (const status of statuses) {
    expect(["Пул наомад", "Давраи имтиёз"]).toContain(status.trim());
  }
  await shot(page, "J2-subscriptions-past-due");

  // --- EXPECTED: филтр пас аз reload боқӣ мемонад ---
  await page.reload();
  await expect(page.locator("#subs-past-due")).toBeChecked();
  expect(new URL(page.url()).searchParams.get("past_due")).toBe("true");

  // --- ACTION: филтри ҳолат ---
  await page.locator("#subs-status").selectOption("trial");
  await expect.poll(() => new URL(page.url()).searchParams.get("status")).toBe("trial");
  await page.reload();
  await expect(page.locator("#subs-status")).toHaveValue("trial");

  await page.getByRole("button", { name: "Тоза кардан" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.toString()).toBe("");

  assertClean(probe, "J");
  await page.close();
});

// =============================================================================
// K. Ҳисобномаҳои платформа — сутунҳо, филтрҳо, ТАНҲО ХОНИШ
// =============================================================================

test("K. ҳисобномаҳои платформа: сутунҳо, филтрҳо ва ТАНҲО ХОНИШ", async ({ browser }) => {
  const page = await platformConsole(browser);
  const probe = watch(page);

  await page.goto("/platform/invoices");
  await expect(page.getByRole("heading", { name: "Ҳисобномаҳо" })).toBeVisible();
  for (const column of [
    "Рақам",
    "Ширкат",
    "Давра",
    "Ҷамъи пеш аз андоз",
    "Андоз",
    "Ҷамъ",
    "Пардохтшуда",
    "Қарз",
    "Ҳолат",
    "Мӯҳлат",
  ]) {
    await expect(page.getByRole("columnheader", { name: column, exact: true })).toBeVisible();
  }
  await shot(page, "K1-invoices");

  // --- ACTION: филтрҳо ---
  await page.locator("#inv-status").selectOption("past_due");
  await expect.poll(() => new URL(page.url()).searchParams.get("status")).toBe("past_due");
  await page.locator("#inv-overdue").click();
  await expect(page.locator("#inv-overdue")).toBeChecked();
  await expect.poll(() => new URL(page.url()).searchParams.get("overdue")).toBe("true");
  await page.locator("#inv-from").fill("2026-01-01");
  await expect.poll(() => new URL(page.url()).searchParams.get("issued_from")).toBe("2026-01-01");
  await page.reload();
  await expect(page.locator("#inv-status")).toHaveValue("past_due");
  await expect(page.locator("#inv-overdue")).toBeChecked();
  await shot(page, "K2-invoices-filtered");
  await page.getByRole("button", { name: "Тоза кардан" }).click();

  // --- EXPECTED: амалҳои биллинг ВОҚЕАН ҳастанд (Phase 17) ---
  //
  // То Phase 17 ин ҷо баръакс тасдиқ мешуд: «ҳеҷ тугмаи мутатсия». Он замон
  // сарҳади платформа мутатсия НАДОШТ ва худи UI инро дар эзоҳ эътироф мекард.
  // Phase 17 сарҳадҳоро сохт, бинобар ин тасдиқ БАРЪАКС шуд — вагарна ақибгардӣ
  // хомӯшона мегузашт.
  const buttons = await page.locator("button").allInnerTexts();
  const labels = buttons.map((label) => label.trim()).filter(Boolean);
  console.log("[K] тугмаҳои саҳифа:", JSON.stringify(labels));
  expect(labels.length, "саҳифа бояд амали биллинг дошта бошад").toBeGreaterThan(3);

  assertClean(probe, "K");
  await page.close();
});

// =============================================================================
// L. Пардохтҳои платформа — provider, маблағ, `external_id`-и МАСКШУДА
// =============================================================================

test("L. пардохтҳои платформа: маскшудани external_id ва набудани сир", async ({
  browser,
  request,
}) => {
  const page = await platformConsole(browser);
  const probe = watch(page);
  const access = shared.platformAccess ?? (await platformLogin(request)).access;

  await page.goto("/platform/payments");
  await expect(page.getByRole("heading", { name: "Пардохтҳо" })).toBeVisible();
  await expect(page.locator("p.muted", { hasText: "кӯтоҳ карда шудааст" })).toBeVisible();
  await expect(page.getByText("Сабти дастӣ").first()).toBeVisible();
  await shot(page, "L1-payments");

  // Маблағ, ҳолат ва сабаби нокомӣ.
  await expect(page.locator('td[data-label="Маблағ"]').first()).toBeVisible();
  const failureCells = await page.locator('td[data-label="Сабаби нокомӣ"]').allInnerTexts();
  console.log("[L] сабабҳои нокомӣ:", JSON.stringify(failureCells));
  expect(failureCells.some((text) => text.trim() !== "" && text.trim() !== "—")).toBe(true);

  // --- EXPECTED: `external_id` ПУРРА набошад ---
  const apiPayments = await request.get(`${API}/platform/payments/?page_size=50`, {
    headers: { Authorization: `Bearer ${access}` },
  });
  const payments = (await apiPayments.json()).results ?? [];
  const pageText = await visibleText(page);
  for (const payment of payments) {
    const external = String(payment.external_id ?? "");
    if (external.length > 6) {
      expect(pageText, `external_id пурра нишон дода шуд: ${external}`).not.toContain(external);
      expect(pageText).toContain(`…${external.slice(-6)}`);
    }
  }
  // Ҳеҷ калиди сир дар матн.
  expect(pageText).not.toMatch(/secret|api[_-]?key|Bearer\s/i);

  assertClean(probe, "L");
  await page.close();
});

// =============================================================================
// M. Истифодаи платформа — наворҳо, aria-*, «бемаҳдудият», storage = «—»
// =============================================================================

test("M. истифодаи платформа: наворҳо бо aria-* ва storage-и ченнашуда", async ({ browser }) => {
  const page = await platformConsole(browser);
  const probe = watch(page);

  // `?plan=professional` рӯйхатро ба ширкатҳое маҳдуд мекунад, ки план ва
  // бинобар ин ҳудуди МАЪЛУМ доранд — ҳамон коре, ки оператор мекунад. Ин
  // санҷишро мустаҳкамтар мекунад, вале сабаби ноустуворӣ НАБУД: онро
  // интизори поён мебандад (ниг. шарҳи `bars`).
  await gotoConsoleWithData(page, "/platform/usage?plan=professional");
  await expect(page.getByRole("heading", { name: "Истифода" })).toBeVisible();
  await expect(page.locator("p.notice")).toContainText("аз рӯйхати ширкатҳо");
  await shot(page, "M1-usage");

  // --- EXPECTED: навор бо ҳамаи атрибутҳои ARIA ---
  //
  // *** ЧАРО `toBeVisible()` ПЕШ АЗ `count()` ***
  //
  // Ин ҷо рост `expect(await bars.count()).toBeGreaterThan(0)` буд ва тест
  // дар иҷроҳои пурра НОУСТУВОР буд — «Received: 0».
  //
  // Ду фарзияи ман хато баромаданд ва ҳарду бо СНАПШОТ рад шуданд:
  //   1. «ҳудуди номаълум» — не: снапшот `progressbar "Корбарон"`-ро дорад;
  //   2. «ҳадди суръат» — не: ҷадвал пур аст, ҳеҷ огоҳии `429` нест.
  //
  // Сабаби воқеӣ соддатар аст: `count()` ИНТИЗОР НАМЕШАВАД. Сарлавҳа фавран
  // меояд, ҷадвал бошад пас аз дархост — ва байни ин ду лаҳза `count()` сифр
  // медиҳад. Дар мошини бор карда шуда ин тиреза васеътар мешавад, барои
  // ҳамин нокомӣ гоҳ-гоҳ буд.
  const bars = page.locator('[role="progressbar"]');
  await expect(bars.first(), "навори истифода дар экран пайдо нашуд").toBeVisible();
  expect(await bars.count()).toBeGreaterThan(0);
  const first = bars.first();
  await expect(first).toHaveAttribute("aria-valuenow", /\d+/);
  await expect(first).toHaveAttribute("aria-valuemin", "0");
  await expect(first).toHaveAttribute("aria-valuemax", /\d+/);
  await expect(first).toHaveAttribute("aria-valuetext", /\d+\s+аз\s+\d+/);

  // --- EXPECTED: storage акнун ЧЕН карда мешавад (Phase 17) ---
  //
  // То Phase 17 ин сутун ҳамеша «—» медод ва тест маҳз ҳаминро мустаҳкам
  // мекард — он замон рӯйхати платформа `storage_bytes` УМУМАН надошт ва
  // рақами сохта нишон додан дурӯғ мебуд.
  //
  // Phase 17 майдонро ба сарҳади рӯйхат илова кард, бинобар ин тасдиқ
  // БАРЪАКС шуд: ҳуҷайра бояд қимати ВОҚЕИИ форматшуда бошад («0 Б», «12 МБ»),
  // на маркери «ченнашуда». Вагарна бозгашти он хомӯшона мегузашт.
  const storageCells = await page.locator('td[data-label="Захира"]').allInnerTexts();
  expect(storageCells.length).toBeGreaterThan(0);
  for (const cell of storageCells) {
    expect(cell.trim(), "storage бояд ченшуда бошад, на «—»").toMatch(/^[\d.,]+\s*\S+$/);
  }

  // --- EXPECTED: «аз ҳад гузашт» ҳангоми аз ҳад гузаштан ---
  const cells = await page.locator(".usage-cell").allInnerTexts();
  const notes = new Set(
    cells.flatMap((text) =>
      text
        .split("\n")
        .map((line) => line.trim())
        .filter((line) =>
          ["Дар доираи ҳад", "Аз ҳад гузашт", "Бемаҳдудият", "Ҳудуд номаълум"].includes(line)
        )
    )
  );
  console.log("[M] ҳолатҳои навор:", JSON.stringify([...notes]));
  expect(notes.size).toBeGreaterThan(0);

  assertClean(probe, "M");
  await page.close();
});

// =============================================================================
// N. Амнияти платформа — 404 барои корбари tenant, 2FA, ҷудоии сессияҳо
// =============================================================================

test("N. амният: корбари tenant 404 мегирад, 2FA ҳатмист, сессияҳо ҷудоянд", async ({
  browser,
  request,
}) => {
  // --- EXPECTED: корбари tenant дар вуруди платформа → 404 ---
  const tenantAttempt = await platformLoginAttempt(request, {
    identifier: owner("a"),
    password: TENANT_PASSWORD,
    totp_code: totpCode(),
  });
  const tenantBody = await tenantAttempt.json();
  console.log("[N] корбари tenant:", tenantAttempt.status(), JSON.stringify(tenantBody));
  expect(tenantAttempt.status(), "мавҷудияти консол фош нашавад").toBe(404);
  expect(tenantBody.error.code).toBe("not_found");

  // --- EXPECTED: ҳисоби платформа бе TOTP рад мешавад ---
  const noTotp = await platformLoginAttempt(request, {
    identifier: PLATFORM_USER,
    password: PLATFORM_PASSWORD,
  });
  const noTotpBody = await noTotp.json();
  console.log("[N] бе TOTP:", noTotp.status(), JSON.stringify(noTotpBody));
  expect(noTotp.status()).toBeGreaterThanOrEqual(401);
  expect(String(noTotpBody.error.code)).toMatch(/mfa_required/);

  // --- EXPECTED: сессияи платформа ва сессияи tenant якдигарро намекушанд ---
  const baseURL = test.info().project.use.baseURL;
  const tenantCtx = await browser.newContext({ baseURL, timezoneId: "Asia/Dushanbe" });
  const platformCtx = await browser.newContext({ baseURL, timezoneId: "Asia/Dushanbe" });
  await pinLocale(tenantCtx, "tg");
  await pinLocale(platformCtx, "tg");

  const tenantSession = await tenantLogin(tenantCtx.request, owner("a"));
  await pinCompany(tenantCtx, tenantSession.companyId);
  await platformLogin(platformCtx.request);

  const tenantPage = await tenantCtx.newPage();
  const platformPage = await platformCtx.newPage();
  await tenantPage.goto("/settings/billing");
  await expect(tenantPage.getByRole("heading", { name: "Обунаи ширкат" })).toBeVisible();
  await platformPage.goto("/platform/dashboard");
  await expect(platformPage.getByRole("heading", { name: "Ҳолати платформа" })).toBeVisible();
  // Пас аз кушодани консол сессияи tenant бояд зинда монад ва баръакс.
  await tenantPage.reload();
  await expect(tenantPage.getByRole("heading", { name: "Обунаи ширкат" })).toBeVisible();
  await platformPage.reload();
  await expect(platformPage.getByRole("heading", { name: "Ҳолати платформа" })).toBeVisible();

  const tenantCookies = (await tenantCtx.cookies()).map((cookie) => cookie.name);
  const platformCookies = (await platformCtx.cookies()).map((cookie) => cookie.name);
  expect(tenantCookies).toContain("bh_refresh");
  expect(tenantCookies).not.toContain("bh_platform_refresh");
  expect(platformCookies).toContain("bh_platform_refresh");
  expect(platformCookies).not.toContain("bh_refresh");
  await shot(tenantPage, "N1-tenant-session");
  await shot(platformPage, "N2-platform-session");

  await tenantCtx.close();
  await platformCtx.close();
});

// =============================================================================
// O. Сессияи дастгирӣ — сабаб ҲАТМӢ, TTL ≤ 60, read-only, бастан
// =============================================================================

test("O. сессияи дастгирӣ: сабаб ҳатмӣ, TTL ≤ 60, танҳо хондан, бастан", async ({
  browser,
  request,
}) => {
  const page = await platformConsole(browser);
  const probe = watch(page);
  const access = shared.platformAccess ?? (await platformLogin(request)).access;
  const target = await tenantLogin(request, owner("c"));

  await page.goto("/platform/support-sessions");
  await expect(page.getByRole("heading", { name: "Сессияҳои дастгирӣ" })).toBeVisible();
  // --- EXPECTED: баннери «Реҷаи платформа» + огоҳии дастгирӣ ---
  await expect(page.locator(".mode-banner")).toContainText("Реҷаи платформа");
  const notices = await page.locator("p.notice").allInnerTexts();
  expect(notices.join(" ")).toContain("калиди ҳисоби БЕГОНА");
  expect(notices.join(" ")).toContain("танҳо хондан");
  await shot(page, "O1-support-sessions");

  // --- EXPECTED: сабаб ҲАТМӢ (тугма ғайрифаъол) ---
  //
  // *** ЧАРО `selectOption`, НА `fill` ***
  // Ин ҷо `fill()` буд ва тест сурх шуд:
  //     Element is not an <input> … locator resolved to <select id="session-company">
  // Ин РЕГРЕССИЯ НЕСТ — форма аз майдони UUID-и ХОМ ба интихобкунаки ном
  // гузашт. Дар интихобкунаки корбар низ матн акнун почтаи ӯст, на ID.
  // (Майдони матнӣ ҳамоно вуҷуд дорад, вале ТАНҲО ҳамчун fallback вақте
  // феҳрист дастрас нест — `directory.unavailable`.)
  //
  // Тартиб МУҲИМ аст: интихоби ширкат `targetUser`-ро қасдан тоза мекунад,
  // то ҷуфти номумкин фиристода нашавад.
  await expect(page.locator("select#session-company")).toBeEnabled();
  await page.selectOption("#session-company", target.companyId);
  await expect(page.locator("select#session-target")).toBeEnabled();
  await page.selectOption("#session-target", target.userId);
  await expect(page.getByRole("button", { name: "Кушодани сессия" })).toBeDisabled();

  // --- EXPECTED: read-only пешфарз аст ---
  await expect(page.locator("#session-readonly")).toBeChecked();
  await expect(page.locator("#session-ttl")).toHaveValue("30");
  await expect(page.locator("#session-ttl")).toHaveAttribute("max", "60");

  // --- EXPECTED: TTL > 60 рад мешавад ---
  await page.locator("#session-reason").fill("Manual QA support session");
  await page.locator("#session-ttl").fill("61");
  await page.getByRole("button", { name: "Кушодани сессия" }).click();
  await expect(page.locator("p.error[role='alert']")).toContainText("аз 1 то 60");
  await shot(page, "O2-support-ttl-invalid");

  // --- ACTION: сессияи дурусти 30 дақиқа ---
  await page.locator("#session-ttl").fill("30");
  const opened = page.waitForResponse(
    (response) =>
      response.url().endsWith(`${API}/platform/support-sessions/`) &&
      response.request().method() === "POST"
  );
  await page.getByRole("button", { name: "Кушодани сессия" }).click();
  const openedResponse = await opened;
  expect(openedResponse.status(), await openedResponse.text()).toBe(201);
  const openedBody = await openedResponse.json();
  shared.supportSessionIds.push(openedBody.session.id);
  expect(openedBody.max_ttl_minutes).toBe(60);
  expect(openedBody.session.read_only).toBe(true);
  await expect(page.locator("p.success[role='status']")).toBeVisible();
  await expect(page.getByText("Танҳо хондан").first()).toBeVisible();
  await shot(page, "O3-support-created");

  // --- EXPECTED: амали навиштан бо токени сессия манъ ---
  const supportWrite = await request.post(`${API}/projects/`, {
    headers: {
      Authorization: `Bearer ${openedBody.access}`,
      "X-Company-ID": target.companyId,
    },
    data: { name: "QA support write", code: `QASUP${String(stamp).slice(-5)}` },
  });
  const writeBody = await supportWrite.json().catch(() => ({}));
  console.log("[O] навиштан бо сессияи дастгирӣ:", supportWrite.status(), JSON.stringify(writeBody));
  expect(supportWrite.status(), "сессияи read-only набояд нависад").toBeGreaterThanOrEqual(400);

  // --- ACTION: бастани сессия ---
  // ДИҚҚАТ: ин ҷо `page.reload()` НЕСТ. Доираи `platform_impersonate` = 5/min
  // аст ва ҳам GET-и рӯйхат, ҳам POST-и сохтан/бастан ба ҳамон доира дохил
  // мешаванд — навсозии иловагӣ сенарияро ба 429 мебурд, ки хатои МАҲСУЛОТ
  // нест. Сатр аллакай пас аз сохтан дар ҷадвал ҳаст.
  const closeButton = page.getByRole("button", { name: "Бастани сессия" }).first();
  await expect(closeButton).toBeEnabled();
  const closed = page.waitForResponse(
    (response) => response.url().includes("/end/") && response.request().method() === "POST"
  );
  await closeButton.click();
  expect((await closed).status()).toBe(200);
  await expect(page.getByText("Баста шуд").first()).toBeVisible();
  await shot(page, "O4-support-closed");

  assertClean(probe, "O");
  await page.close();
});

// =============================================================================
// P. Dashboard-и платформа — MRR/ARR ва ҷамъбастҳо
// =============================================================================

test("P. dashboard-и платформа: MRR/ARR ва ҷамъбасти биллинг", async ({ browser, request }) => {
  const page = await platformConsole(browser);
  const probe = watch(page);
  const access = shared.platformAccess ?? (await platformLogin(request)).access;

  await page.goto("/platform/dashboard");
  await expect(page.getByRole("heading", { name: "Ҳолати платформа" })).toBeVisible();
  await shot(page, "P1-dashboard");

  const dashboard = await (
    await request.get(`${API}/platform/dashboard/`, {
      headers: { Authorization: `Bearer ${access}` },
    })
  ).json();
  const subscriptions = (
    await (
      await request.get(`${API}/platform/subscriptions/?page_size=200`, {
        headers: { Authorization: `Bearer ${access}` },
      })
    ).json()
  ).results;

  // --- EXPECTED: MRR = ҷамъи обунаҳои `active` + `grace_period` ---
  const counted = subscriptions.filter((row: { status: string }) =>
    ["active", "grace_period"].includes(row.status)
  );
  const expectedMrr = counted.reduce(
    (total: number, row: { mrr: string }) => total + Number(row.mrr),
    0
  );
  console.log(
    "[P] MRR:",
    dashboard.mrr,
    "ARR:",
    dashboard.arr,
    "ҳисоби мустақил:",
    expectedMrr.toFixed(2),
    "обунаҳои ҳисобшуда:",
    JSON.stringify(
      counted.map((row: { company_slug: string; plan_code: string; status: string; mrr: string }) => [
        row.company_slug,
        row.plan_code,
        row.status,
        row.mrr,
      ])
    )
  );
  expect(Number(dashboard.mrr)).toBeCloseTo(expectedMrr, 2);
  expect(Number(dashboard.arr)).toBeCloseTo(Number(dashboard.mrr) * 12, 2);

  // --- EXPECTED: рақамҳои саҳифа бо API мувофиқанд ва формати пул дуруст аст ---
  const text = await visibleText(page);
  expect(text).toContain(`${dashboard.mrr} ${dashboard.currency}`);
  expect(text).toContain(`${dashboard.arr} ${dashboard.currency}`);
  expect(dashboard.mrr).toMatch(/^\d+\.\d{2}$/);
  expect(dashboard.arr).toMatch(/^\d+\.\d{2}$/);

  // Ширкатҳо, обунаҳо, trial-ҳо, боздоштаҳо.
  expect(dashboard.companies.total).toBeGreaterThan(0);
  expect(dashboard.subscriptions.trial).toBeGreaterThanOrEqual(0);
  console.log(
    "[P] ширкатҳо:",
    JSON.stringify(dashboard.companies),
    "обунаҳо:",
    JSON.stringify(dashboard.subscriptions)
  );

  // Ҷамъбасти биллинг.
  await expect(page.getByRole("heading", { name: "Биллинг" })).toBeVisible();
  await expect(page.getByText("Ҳисобномаҳои мӯҳлатгузашта")).toBeVisible();

  assertClean(probe, "P");
  await page.close();
});

// =============================================================================
// Мобил / планшет / desktop — ҳеҷ overflow-и УФУҚӢ
// =============================================================================

const VIEWPORTS = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

test("R. мобил/планшет/desktop: ҳеҷ overflow-и уфуқӣ нест", async ({
  browser,
  context,
  request,
}) => {
  await pinLocale(context, "tg");
  const session = await tenantLogin(context.request, owner("a"));
  await pinCompany(context, session.companyId);
  const tenantPage = await context.newPage();
  const probe = watch(tenantPage);

  const tenantRoutes = ["/signup", "/onboarding", "/settings/billing", "/settings/usage"];
  const platformRoutes = [
    "/platform/dashboard",
    "/platform/companies",
    "/platform/plans",
    "/platform/invoices",
  ];

  const overflows: string[] = [];

  for (const viewport of VIEWPORTS) {
    await tenantPage.setViewportSize({ width: viewport.width, height: viewport.height });
    for (const route of tenantRoutes) {
      await tenantPage.goto(route);
      await tenantPage.waitForLoadState("networkidle");
      const overflow = await horizontalOverflow(tenantPage);
      if (overflow > 0) overflows.push(`${route} @${viewport.width}px: +${overflow}px`);
      await shot(tenantPage, `R-${viewport.name}-${route.replace(/\//g, "_")}`);
    }
  }

  const platformPage = await platformConsole(browser);
  for (const viewport of VIEWPORTS) {
    await platformPage.setViewportSize({ width: viewport.width, height: viewport.height });
    for (const route of platformRoutes) {
      await platformPage.goto(route);
      await platformPage.waitForLoadState("networkidle");
      const overflow = await horizontalOverflow(platformPage);
      if (overflow > 0) overflows.push(`${route} @${viewport.width}px: +${overflow}px`);
      await shot(platformPage, `R-${viewport.name}-${route.replace(/\//g, "_")}`);
    }
  }

  // Ҷадвалҳои васеъ бояд ДАР ДОХИЛИ худ ҳаракат кунанд, на танаи саҳифа.
  await platformPage.setViewportSize({ width: 390, height: 844 });
  await platformPage.goto("/platform/invoices");
  const wrapOverflow = await platformPage
    .locator(".table-wrap")
    .first()
    .evaluate((node) => node.scrollWidth > node.clientWidth);
  console.log("[R] ҷадвали ҳисобномаҳо дар 390px дар дохили худ ҳаракат мекунад:", wrapOverflow);
  // Навигатсия дар мобил дастрас аст.
  await expect(platformPage.locator("nav.side-nav a").first()).toBeVisible();

  console.log("[R] overflow-и уфуқӣ:", JSON.stringify(overflows, null, 2));
  expect(overflows, "ҳеҷ саҳифа набояд танаи худро ба паҳно кашад").toEqual([]);

  assertClean(probe, "R");
  await platformPage.close();
});

// =============================================================================
// S. Санҷиши визуалӣ — коди хом, UUID, калиди тарҷуманашуда
// =============================================================================

/** Кодҳои ЭНУМ, ки ҳеҷ гоҳ набояд ба чашми корбар расанд. */
const RAW_ENUM_TOKENS = [
  "past_due",
  "grace_period",
  "not_started",
  "in_progress",
  "plan_limit_reached",
  "feature_not_available",
  "company_inactive",
  "completion_check_failed",
  "email_verification_required",
  "subscription_required",
];

test("S. визуалӣ: ҳеҷ коди хом, UUID ё калиди тарҷуманашуда дар матн нест", async ({
  browser,
  context,
}) => {
  await pinLocale(context, "tg");
  const session = await tenantLogin(context.request, owner("a"));
  await pinCompany(context, session.companyId);
  const tenantPage = await context.newPage();
  const probe = watch(tenantPage);

  const problems: string[] = [];

  const inspect = async (page: Page, route: string): Promise<void> => {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    const text = await visibleText(page);
    const key = I18N_KEY_RE.exec(text);
    if (key) problems.push(`${route}: калиди тарҷуманашуда «${key[0]}»`);
    const uuid = UUID_RE.exec(text);
    if (uuid) problems.push(`${route}: UUID-и хом «${uuid[0]}»`);
    for (const token of RAW_ENUM_TOKENS) {
      if (new RegExp(`(?<![\\w-])${token}(?![\\w-])`).test(text)) {
        problems.push(`${route}: коди хом «${token}»`);
      }
    }
    // Матни бурида/холӣ: ҳеҷ корти холии «—» дар сарлавҳа набошад.
    const headings = await page.getByRole("heading").allInnerTexts();
    if (headings.some((heading) => heading.trim() === "" || heading.trim() === EMPTY_TEXT)) {
      problems.push(`${route}: сарлавҳаи холӣ`);
    }
  };

  for (const route of [
    "/signup",
    "/onboarding",
    "/settings/billing",
    "/settings/billing/plans",
    "/settings/billing/invoices",
    "/settings/usage",
    "/settings/company/members",
  ]) {
    await inspect(tenantPage, route);
  }

  const platformPage = await platformConsole(browser);
  for (const route of [
    "/platform/dashboard",
    "/platform/companies",
    "/platform/plans",
    "/platform/subscriptions",
    "/platform/invoices",
    "/platform/payments",
    "/platform/usage",
  ]) {
    await inspect(platformPage, route);
  }

  console.log("[S] масъалаҳои визуалӣ:", JSON.stringify(problems, null, 2));
  expect(problems).toEqual([]);

  // Фокус — гардиши клавиатура бояд ба унсури интерактивӣ расад.
  // Пеш аз `Tab` худи ҳуҷҷат фокус мегирад: дар браузери headless пас аз
  // навигатсия `activeElement` `body` аст ва бе ин қадам `Tab` ба ҳеҷ ҷо
  // намерасид — ин камбудии тест мебуд, на камбудии саҳифа.
  await platformPage.goto("/platform/plans");
  await platformPage.locator("body").click({ position: { x: 2, y: 2 } });
  const chain: string[] = [];
  for (let step = 0; step < 5; step += 1) {
    await platformPage.keyboard.press("Tab");
    chain.push(await platformPage.evaluate(() => document.activeElement?.tagName ?? ""));
  }
  console.log("[S] гардиши фокус:", JSON.stringify(chain));
  expect(chain.some((tag) => ["A", "BUTTON", "INPUT", "SELECT"].includes(tag))).toBe(true);
  // Ҳалқаи фокус бояд НАМОЁН бошад (қоидаи `:focus-visible`-и варақаи умумӣ).
  const outline = await platformPage.evaluate(() => {
    const node = document.activeElement as HTMLElement | null;
    if (node === null) return "";
    const style = window.getComputedStyle(node);
    return `${style.outlineStyle}/${style.outlineWidth}/${style.boxShadow}`;
  });
  console.log("[S] услуби фокуси унсури ҷорӣ:", outline);

  assertClean(probe, "S");
  await platformPage.close();
});

// =============================================================================
// Z. ТОЗАКУНӢ — ҳолати демоӣ ба нуқтаи аввалия бармегардад
// =============================================================================

test("Z. тозакунӣ: ҳолати демоӣ барқарор мешавад", async ({ browser, request }) => {
  const access = shared.platformAccess ?? (await platformLogin(request)).access;
  const summary: string[] = [];

  // 1. Сессияҳои дастгирӣ — ҳамааш баста.
  const sessions = await request.get(`${API}/platform/support-sessions/?live=true&page_size=50`, {
    headers: { Authorization: `Bearer ${access}` },
  });
  if (sessions.ok()) {
    const live = (await sessions.json()).results ?? [];
    for (const row of live) {
      const closed = await request.post(
        `${API}/platform/support-sessions/${row.id}/end/`,
        { headers: { Authorization: `Bearer ${access}` }, data: { reason: "qa cleanup" } }
      );
      summary.push(`сессияи дастгирӣ ${row.id}: ${closed.status()}`);
    }
    if (live.length === 0) summary.push("сессияи дастгирии фаъол нест");
  }

  // 2. `saas-demo-a` — фаъол.
  const companyId = shared.demoACompanyId ?? (await companyIdBySlug(request, access, "saas-demo-a"));
  await reactivateIfSuspended(request, access, companyId);
  const detail = await request.get(`${API}/platform/companies/${companyId}/`, {
    headers: { Authorization: `Bearer ${access}` },
  });
  const status = (await detail.json()).overview.status;
  summary.push(`saas-demo-a: ${status}`);
  expect(status).toBe("active");

  // 3. `owner-c@` — ба плани `starter`.
  const ownerC = await tenantLogin(request, owner("c"));
  await ensurePlan(request, ownerC, "starter");
  const current = await (
    await request.get(`${API}/subscriptions/current/`, { headers: tenantHeaders(ownerC) })
  ).json();
  summary.push(`owner-c: ${current.plan_code}`);
  expect(current.plan_code).toBe("starter");
  // Сенарияи C барои корбар боз кор мекунад: 3/3 ва 409.
  const usage = await (
    await request.get(`${API}/usage/`, { headers: tenantHeaders(ownerC) })
  ).json();
  const projects = usage.metrics.find((row: { resource: string }) => row.resource === "projects");
  summary.push(`owner-c лоиҳаҳо: ${projects.current}/${projects.limit}`);
  expect(projects.current).toBe(projects.limit);

  // 4. Планҳо — тартиби аслӣ ва плани муваққатӣ дар бойгонӣ.
  if (shared.planOrder) {
    const restore = await request.post(`${API}/platform/plans/reorder/`, {
      headers: { Authorization: `Bearer ${access}` },
      data: { items: shared.planOrder },
    });
    summary.push(`тартиби планҳо: ${restore.status()}`);
  }
  const plans = (
    await (
      await request.get(`${API}/platform/plans/?page_size=50`, {
        headers: { Authorization: `Bearer ${access}` },
      })
    ).json()
  ).results;
  const qaPlans = plans.filter((plan: { code: string }) => plan.code.startsWith("qa-plan-"));
  for (const plan of qaPlans) {
    if (plan.archived_at === null) {
      const archived = await request.post(`${API}/platform/plans/${plan.id}/archive/`, {
        headers: { Authorization: `Bearer ${access}` },
        data: { reason: "qa cleanup" },
      });
      summary.push(`архиви плани ${plan.code}: ${archived.status()}`);
    } else {
      summary.push(`плани ${plan.code}: аллакай дар бойгонӣ`);
    }
  }
  const liveDemoPlans = plans.filter(
    (plan: { code: string; archived_at: string | null }) =>
      !plan.code.startsWith("qa-plan-") && plan.archived_at === null
  );
  expect(
    liveDemoPlans.map((plan: { code: string }) => plan.code),
    "планҳои асосии демоӣ бетағйир мемонанд"
  ).toEqual(["trial", "starter", "professional", "business", "enterprise"]);

  // 5. Ширкати муваққатии signup — боздошта (консол амали «архив» надорад).
  const companies = (
    await (
      await request.get(`${API}/platform/companies/?search=qa-&page_size=50`, {
        headers: { Authorization: `Bearer ${access}` },
      })
    ).json()
  ).results;
  const temporary = companies.filter((row: { slug: string; status: string }) =>
    /^qa-\d{13}$/.test(row.slug)
  );
  for (const row of temporary) {
    if (row.status === "suspended") {
      summary.push(`ширкати ${row.slug}: аллакай боздошта`);
      continue;
    }
    const suspended = await request.post(`${API}/platform/companies/${row.id}/suspend/`, {
      headers: { Authorization: `Bearer ${access}` },
      data: { reason: "QA temporary signup company — cleanup" },
    });
    summary.push(`ширкати ${row.slug}: ${suspended.status()}`);
  }

  console.log("[Z] тозакунӣ:\n" + summary.join("\n"));

  if (platformContext !== null) {
    await platformContext.close();
    platformContext = null;
  }
});
