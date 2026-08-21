// Фикстураи E2E-и сайти оммавӣ (Phase 4.1).
//
// Вазифа: тавассути manage API (`/api/v1/public-site/`) танзимоти tenant-и
// demo-ро ба ҳолати маълуми published меорад — ИДЕМПОТЕНТ: агар сайт аллакай
// бо ҳамин қиматҳо published бошад, ҳеҷ навиштан рух намедиҳад.
//
// *** ЧАРО ИНТИЗОРИИ САҲИФА ҶУДО АЗ PUBLISH АСТ ***
// Backend пас аз publish фавран 200 медиҳад (cache-и худи backend дар service
// invalidate мешавад), вале SSR-и public-site bootstrap-ро бо
// `next.revalidate = 60` кэш мекунад (қарордод §7). Пас саҳифа то 60 сония
// метавонад ҳолати пешинаро («сайт дастнорас») нишон диҳад. `waitForPublicPage`
// маҳз ба ҲОЛАТ интизор мешавад (HTML-и published пайдо шуд), на ба вақт —
// ҳамон қоидаи умумии маҷмӯа.
//
// *** ЧАРО Host-header, на DNS ***
// Node (Windows ва баъзе runner-ҳо) `demo.localhost`-ро ҳал намекунад
// (ENOTFOUND), дар ҳоле ки БРАУЗЕР `*.localhost`-ро худаш ба loopback мебарад.
// Бинобар ин дархостҳои API/HTML-и берун аз браузер ба `E2E_BASE_URL`
// мераванд ва танҳо сарлавҳаи `Host` иваз мешавад — nginx маҳз аз рӯи он
// server block-и зерсоҳаро интихоб мекунад.

import { expect, test as base, type APIRequestContext } from "@playwright/test";
import { API, apiLogin, type Session } from "./backend";

/** Slug-и tenant-и demo (аз seed_foundation) — барои режими роҳ `/c/<slug>`. */
export const PUBLIC_TENANT_SLUG = "demo";

/**
 * Subdomain-и сайти оммавӣ. ҚАСДАН на «demo»: он дар RESERVED_SUBDOMAINS-и
 * backend (`apps/public_site/validators.py`) аст ва PATCH онро бо
 * `reserved_subdomain` рад мекунад — қоидаи дуруст, тест онро эҳтиром мекунад.
 * Режими роҳ бошад бо `path_slug`-и ширкат (`demo`) кор мекунад.
 */
export const PUBLIC_TENANT_SUBDOMAIN = "demo-e2e";

/** Cookie-и забони сайти оммавӣ — ойинаи `apps/public-site/lib/tenant.ts`. */
export const PUBLIC_LOCALE_COOKIE = "bh.public.locale";

/** Zerсоҳае, ки ба ҳеҷ tenant тааллуқ надорад — барои санҷиши изолятсия. */
export const UNKNOWN_TENANT_SLUG = "e2e-no-tenant";

/**
 * Қиматҳои каноникии E2E — фикстура танзимотро маҳз ба ҳамин ҳолат меорад,
 * то assert-ҳои spec-ҳо ба қиматҳои маълум такя кунанд.
 */
export const PUBLIC_SITE_VALUES = {
  subdomain: PUBLIC_TENANT_SUBDOMAIN,
  tagline: "Иншооти боэътимод барои шаҳри шумо",
  contact_phone: "+992 90 000 00 01",
  contact_email: "office@demo.buildhub.local",
  feature_projects: true,
  // Ранги қасдан ғайрипешфарз — исботи он ки branding-и ВОҚЕИИ tenant ба
  // саҳифа расид (пешфарз #1d4ed8 мебуд).
  primary_color: "#7C3AED",
} as const;

export const LANDING_HERO = {
  tg: "Хонаҳои боэътимод барои фардои шумо",
  ru: "Надёжные дома для вашего будущего",
  en: "Trusted homes for your future",
} as const;

/** PNG-и 1x1 (шаффоф) барои logo — publish бе logo манъ аст (§25). */
const LOGO_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

export interface ManageSettings {
  row_version: number;
  status: string;
  subdomain: string;
  tagline: string;
  contact_phone: string;
  contact_email: string;
  primary_color: string;
  feature_projects: boolean;
  site_name: string;
  logo: string | null;
  supported_locales: string[];
  default_locale: string;
}

export interface PublicSiteState {
  /** Танзимоти ниҳоӣ пас аз convergence (published). */
  settings: ManageSettings;
  /** Session-и manage API — барои unpublish/republish дар тести изолятсия. */
  session: Session;
}

export function manageHeaders(session: Session): Record<string, string> {
  return {
    Authorization: `Bearer ${session.access}`,
    "X-Company-ID": session.companyId,
    "Content-Type": "application/json",
  };
}

async function ensureLandingHomepagePublished(
  request: APIRequestContext,
  session: Session,
): Promise<void> {
  const readPage = async () => {
    const response = await request.get(`${API}/public-site/homepage/`, {
      headers: manageHeaders(session),
    });
    if (!response.ok()) {
      throw new Error(
        `GET homepage -> ${response.status()} ${await response.text()}`,
      );
    }
    return (await response.json()) as {
      row_version: number;
      sections: Array<{
        id: string;
        section_type: string;
        row_version: number;
      }>;
    };
  };

  let page = await readPage();
  const translations = (
    Object.keys(LANDING_HERO) as Array<keyof typeof LANDING_HERO>
  ).map((locale) => ({
    locale,
    eyebrow: "BuildHub",
    title: LANDING_HERO[locale],
    subtitle: "Phase 4.2 public landing page",
    body: "",
    primary_cta_label: "",
    secondary_cta_label: "",
    image_alt: "",
    items: [],
  }));
  const existingHero = page.sections.find(
    (section) => section.section_type === "hero",
  );
  const sectionBody = {
    section_type: "hero",
    is_enabled: true,
    status: "draft",
    layout_variant: "centered",
    background_variant: "primary",
    anchor_id: "hero",
    settings: { schema_version: 1 },
    translations,
  };
  const saved = existingHero
    ? await request.patch(
        `${API}/public-site/homepage/sections/${existingHero.id}/`,
        {
          headers: manageHeaders(session),
          data: { ...sectionBody, expected_version: existingHero.row_version },
        },
      )
    : await request.post(`${API}/public-site/homepage/sections/`, {
        headers: manageHeaders(session),
        data: sectionBody,
      });
  if (!saved.ok()) {
    throw new Error(
      `save homepage hero -> ${saved.status()} ${await saved.text()}`,
    );
  }

  page = await readPage();
  const featuredTranslations = (["tg", "ru", "en"] as const).map((locale) => ({
    locale,
    eyebrow: "",
    title:
      locale === "tg"
        ? "Лоиҳаҳои мо"
        : locale === "ru"
          ? "Наши проекты"
          : "Our projects",
    subtitle: "",
    body: "",
    primary_cta_label: "",
    secondary_cta_label: "",
    image_alt: "",
    items: [],
  }));
  const existingFeatured = page.sections.find(
    (section) => section.section_type === "featured_projects",
  );
  const featuredBody = {
    section_type: "featured_projects",
    is_enabled: true,
    status: "draft",
    layout_variant: "grid",
    background_variant: "surface",
    anchor_id: "projects",
    settings: {
      schema_version: 1,
      mode: "active",
      limit: 6,
      sort: "newest",
    },
    translations: featuredTranslations,
  };
  const featuredSaved = existingFeatured
    ? await request.patch(
        `${API}/public-site/homepage/sections/${existingFeatured.id}/`,
        {
          headers: manageHeaders(session),
          data: {
            ...featuredBody,
            expected_version: existingFeatured.row_version,
          },
        },
      )
    : await request.post(`${API}/public-site/homepage/sections/`, {
        headers: manageHeaders(session),
        data: featuredBody,
      });
  if (!featuredSaved.ok()) {
    throw new Error(
      `save homepage featured projects -> ${featuredSaved.status()} ${await featuredSaved.text()}`,
    );
  }

  page = await readPage();
  const published = await request.post(`${API}/public-site/homepage/publish/`, {
    headers: manageHeaders(session),
    data: { expected_version: page.row_version },
  });
  if (!published.ok()) {
    throw new Error(
      `publish homepage -> ${published.status()} ${await published.text()}`,
    );
  }
}

/** GET-и танзимоти manage — барои тестҳое, ки ҳолатро месанҷанд. */
export async function fetchManageSettings(
  request: APIRequestContext,
  session: Session,
): Promise<ManageSettings> {
  const response = await request.get(`${API}/public-site/settings/`, {
    headers: manageHeaders(session),
  });
  if (!response.ok()) {
    throw new Error(
      `GET public-site/settings -> ${response.status()} ${await response.text()}`,
    );
  }
  return (await response.json()) as ManageSettings;
}

async function managePost(
  request: APIRequestContext,
  session: Session,
  path: string,
  data: Record<string, unknown>,
): Promise<ManageSettings> {
  const response = await request.post(`${API}${path}`, {
    headers: manageHeaders(session),
    data,
  });
  if (!response.ok()) {
    throw new Error(
      `POST ${path} -> ${response.status()} ${await response.text()}`,
    );
  }
  return (await response.json()) as ManageSettings;
}

/** Logo-ро тавассути ҷараёни воқеии файлҳо бор мекунад: presign → PUT → complete. */
async function uploadLogo(
  request: APIRequestContext,
  session: Session,
): Promise<string> {
  const bytes = Buffer.from(LOGO_PNG_BASE64, "base64");
  const presignResponse = await request.post(`${API}/files/presign-upload/`, {
    headers: manageHeaders(session),
    data: {
      filename: "e2e-public-logo.png",
      content_type: "image/png",
      size: bytes.length,
      category: "branding",
      is_private: false,
    },
  });
  if (!presignResponse.ok()) {
    throw new Error(
      `presign-upload -> ${presignResponse.status()} ${await presignResponse.text()}`,
    );
  }
  const presign = (await presignResponse.json()) as {
    file: { id: string };
    upload: { url: string; headers: Record<string, string> };
  };

  // PUT ба URL-и presigned (MinIO тавассути nginx /storage/ — same-origin).
  const putResponse = await request.fetch(presign.upload.url, {
    method: "PUT",
    headers: presign.upload.headers,
    data: bytes,
  });
  if (!putResponse.ok()) {
    throw new Error(
      `PUT logo -> ${putResponse.status()} ${await putResponse.text()}`,
    );
  }

  const completeResponse = await request.post(`${API}/files/complete-upload/`, {
    headers: manageHeaders(session),
    data: { file_id: presign.file.id },
  });
  if (!completeResponse.ok()) {
    throw new Error(
      `complete-upload -> ${completeResponse.status()} ${await completeResponse.text()}`,
    );
  }
  return presign.file.id;
}

/**
 * Танзимоти demo-ро ба ҳолати каноникии published меорад (идемпотент).
 *
 * Тартиб: GET → (агар фарқ бошад) PATCH бо expected_version → (агар published
 * набошад) POST publish. Ҳар қадам аз болои manage API-и воқеӣ меравад — ин
 * худи ҷараёни корбар аст, на роҳи миёнбури тестӣ.
 */
export async function ensurePublicSitePublished(
  request: APIRequestContext,
): Promise<PublicSiteState> {
  const session = await apiLogin(request);
  let settings = await fetchManageSettings(request, session);

  const patch: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(PUBLIC_SITE_VALUES)) {
    if ((settings as unknown as Record<string, unknown>)[field] !== value)
      patch[field] = value;
  }
  if (settings.logo === null) {
    patch["logo"] = await uploadLogo(request, session);
  }
  if (Object.keys(patch).length > 0) {
    const response = await request.patch(`${API}/public-site/settings/`, {
      headers: manageHeaders(session),
      data: { ...patch, expected_version: settings.row_version },
    });
    if (!response.ok()) {
      throw new Error(
        `PATCH public-site/settings -> ${response.status()} ${await response.text()}`,
      );
    }
    settings = (await response.json()) as ManageSettings;
  }

  if (settings.status !== "published") {
    settings = await managePost(
      request,
      session,
      "/public-site/settings/publish/",
      {
        expected_version: settings.row_version,
      },
    );
  }
  if (settings.status !== "published") {
    throw new Error(`publish накард: status=${settings.status}`);
  }
  await ensureLandingHomepagePublished(request, session);
  return { settings, session };
}

/** Host-и зерсоҳаи tenant аз baseURL (масалан `demo.localhost:8081`). */
export function publicHost(
  baseURL: string,
  slug: string = PUBLIC_TENANT_SUBDOMAIN,
): string {
  const url = new URL(baseURL);
  return `${slug}.${url.hostname}${url.port ? `:${url.port}` : ""}`;
}

/** Origin-и пурраи зерсоҳа барои page.goto (браузер `*.localhost`-ро худаш ҳал мекунад). */
export function publicOrigin(
  baseURL: string,
  slug: string = PUBLIC_TENANT_SUBDOMAIN,
): string {
  const url = new URL(baseURL);
  return `${url.protocol}//${publicHost(baseURL, slug)}`;
}

/** GET-и HTML/матн бо Host-и зерсоҳа (бе DNS — ниг. эзоҳи сарлавҳа). */
export async function publicFetch(
  request: APIRequestContext,
  baseURL: string,
  path: string,
  slug: string = PUBLIC_TENANT_SUBDOMAIN,
): Promise<{ status: number; body: string }> {
  const response = await request.get(`${baseURL}${path}`, {
    headers: { Host: publicHost(baseURL, slug) },
  });
  return { status: response.status(), body: await response.text() };
}

/**
 * Интизори ҲOЛАТ: саҳифаи зерсоҳа HTML-и published-ро медиҳад.
 *
 * Марз: 120s — ду сикли пурраи revalidate-и 60s. Ҳар итератсия worker-и
 * Next-ро водор мекунад кэши кӯҳнаро аз нав созад (stale-while-revalidate),
 * бинобар ин дар амал якчанд сония мегирад; марз танҳо муҳофиз аст.
 */
export async function waitForPublicPage(
  request: APIRequestContext,
  baseURL: string,
  marker: string,
  {
    path = "/tg",
    timeoutMs = 120_000,
  }: { path?: string; timeoutMs?: number } = {},
): Promise<void> {
  const startedAt = Date.now();
  let lastSnippet = "";
  while (Date.now() - startedAt < timeoutMs) {
    const { status, body } = await publicFetch(request, baseURL, path);
    if (status === 200 && body.includes(marker)) return;
    lastSnippet = `status=${status} len=${body.length}`;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error(
    `Саҳифаи public пас аз ${timeoutMs}ms ҳанӯз "${marker}"-ро надорад (${lastSnippet}) — ` +
      `publish нагузашт ё revalidate-и SSR кор намекунад`,
  );
}

/** Сайтро unpublish мекунад (барои тести изолятсия; баъд ҲАТМАН republish). */
export async function unpublishPublicSite(
  request: APIRequestContext,
  session: Session,
): Promise<ManageSettings> {
  const current = await fetchManageSettings(request, session);
  return managePost(request, session, "/public-site/settings/unpublish/", {
    expected_version: current.row_version,
  });
}

/** Сайтро аз нав publish мекунад (ҷуфти unpublishPublicSite). */
export async function republishPublicSite(
  request: APIRequestContext,
  session: Session,
): Promise<ManageSettings> {
  const current = await fetchManageSettings(request, session);
  if (current.status === "published") return current;
  return managePost(request, session, "/public-site/settings/publish/", {
    expected_version: current.row_version,
  });
}

/**
 * Маркери устувори HTML-и published: ранги брендии E2E дар style-и `<html>`.
 *
 * Экрани «дастнорас» мавзӯи пешфарзро мегирад (#1d4ed8), пас пайдо шудани
 * маҳз ҳамин ранг исбот мекунад, ки bootstrap-и ВОҚЕИИ tenant ба SSR расид.
 */
export const PUBLISHED_HTML_MARKER = `--pub-color-primary:${PUBLIC_SITE_VALUES.primary_color.toLowerCase()}`;

export interface PublicSiteFixture {
  /** Ҳолати танзимот пас аз convergence + session-и manage API. */
  state: PublicSiteState;
  /** BaseURL-и стек (масалан http://localhost:8081). */
  baseURL: string;
  /** Origin-и зерсоҳаи demo барои page.goto. */
  origin: string;
  /** Контексти API-и worker (login аллакай гузаштааст). */
  request: APIRequestContext;
}

export interface PublicWorkerFixtures {
  publicSite: PublicSiteFixture;
}

/**
 * Тести сайти оммавӣ: фикстураи worker сайти demo-ро published мекунад ва
 * интизор мешавад, ки SSR-и зерсоҳа онро ВОҚЕАН диҳад (ниг. эзоҳи revalidate).
 * Timeout-и фикстура аз тестӣ ҷудост: интизории 60s-и revalidate набояд
 * буҷети тести аввалро хӯрад.
 */
export const publicTest = base.extend<
  Record<never, never>,
  PublicWorkerFixtures
>({
  publicSite: [
    async ({ playwright }, use, workerInfo) => {
      const baseURL = workerInfo.project.use.baseURL;
      if (!baseURL)
        throw new Error("baseURL дар танзимоти лоиҳаи Playwright нест");
      const request = await playwright.request.newContext({ baseURL });
      const state = await ensurePublicSitePublished(request);
      await waitForPublicPage(request, baseURL, PUBLISHED_HTML_MARKER);
      await waitForPublicPage(request, baseURL, LANDING_HERO.tg);
      await use({ state, baseURL, origin: publicOrigin(baseURL), request });
      await request.dispose();
    },
    { scope: "worker", timeout: 180_000 },
  ],
});

/**
 * Ченкунии лағжиши уфуқӣ, ки БЕҲУДА КАРДА НАМЕШАВАД.
 *
 * *** ЧАРО `scrollWidth` ИН ҶО КОР НАМЕКУНАД — ИН ҶОИ ДОМ БУД ***
 * `apps/public-site/app/public.css` ба `html, body` `overflow-x: clip` медод.
 * `clip` қуттии лағжиши элементро УМУМАН намесозад, бинобар ин
 * `documentElement.scrollWidth` ҲАМЕША ба `clientWidth` баробар мемонад — ҳатто
 * агар унсуре 900px аз viewport берун барояд. Ду тест
 * (`landing-page.spec.ts`, `projects-catalog.spec.ts`) маҳз ҳамин муқоисаро
 * мекарданд ва аз ин рӯ ҳамеша «сабз» буданд: ГЕЙТИ КӮР.
 *
 * ЧЕНКУНИИ ЗИНДА (Chromium 390px, `isMobile: false`, стеки корӣ), контроли
 * манфӣ — як `div` бо `width: 900px` ба `body` илова карда шуд:
 *   гейти КӮҲНА  scrollWidth=390, clientWidth=390 -> НАДИД (сабз)
 *   ин ченкунӣ   beyond=510px                    -> ДИД (сурх)
 *
 * Ин ҷо ба ҷои `scrollWidth` худи ҚУТТИҲОИ унсурҳо нисбат ба viewport ченида
 * мешаванд (`getBoundingClientRect().right`). Онҳо аз `overflow-x` ВОБАСТА
 * НЕСТАНД: `clip` танҳо лағжишро мебандад, на ҷойгиршавии қуттиро.
 *
 * *** ЧАРО АҶДОДҲО ТАФТИШ МЕШАВАНД — ИН ҶО МУСБАТИ БАРДУРӮҒ БУД ***
 *
 * Нусхаи аввал танҳо `position: fixed`-и ХУДИ унсурро истисно мекард. Ин кам
 * буд: унсуре, ки дар дохили обёрткаи `overflow-x: auto` мехобад (ҷадвали
 * васеъ, панели лағжанда), метавонад аз viewport берун барояд ва ба лағжиши
 * ҲУҶҶАТ ҳеҷ рабте надошта бошад — контейнер ХУДАШ онро мегирад.
 *
 * ДУ ЧЕНКУНИИ ЗИНДА (§20), ҳарду мусбати бардурӯғ:
 *   /units дар 390px           ин ёридиҳанда 591px гуфт, лағжиши воқеӣ 0
 *   портал, `.bottom-nav`      ин ёридиҳанда 725px гуфт; худи панель `fixed`
 *                              аст, вале ФАРЗАНДОНИ он static мемонанд
 *
 * Ду агенти мустақил маҷбур шуданд ченкунии ХУДРО нависанд ва ҳарду ҳамон
 * хулосаро гирифтанд. Мусбати бардурӯғ аз манфии бардурӯғ камтар хатарнок
 * аст, вале нархи худро дорад: он гейтро БЕЭЪТИМОД мекунад ва одам ба
 * «инро нодида гир» одат мекунад — ва рӯзи камбудии ВОҚЕӢ ҳамон одат кор
 * мекунад.
 *
 * Ҳоло занҷири аҷдодҳо тафтиш мешавад: агар ягон аҷдод `position: fixed`
 * бошад ё `overflow-x`-и он `auto`/`scroll`/`hidden`/`clip` бошад, унсур ба
 * лағжиши ҳуҷҷат саҳм гузошта НАМЕТАВОНАД.
 *
 * `html` ва `body` аз ин қоида ИСТИСНОанд ва ин ҷои нозук аст: маҳз онҳо
 * `overflow-x: clip` доранд (ҳамон доме, ки дар боло тавсиф шуд). Агар онҳо
 * ҳам ҳамчун «буранда» ҳисоб мешуданд, ҳар унсури саҳифа истисно мешуд ва
 * ёридиҳанда боз ГЕЙТИ КӮР мегашт — ин дафъа хомӯшона.
 */
export interface ViewportOverflow {
  /** Чанд пиксел тарафи рости васеътарин унсур аз viewport берун аст. */
  beyond: number;
  /** Худи унсури айбдор — барои паёми хатои фаҳмо. */
  culprit: string;
  /** Паҳноии воқеии viewport — муҳофиз аз shrink-to-fit-и режими мобилӣ. */
  clientWidth: number;
}

export async function measureViewportOverflow(
  page: import("@playwright/test").Page,
): Promise<ViewportOverflow> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const root = document.documentElement;
    const body = document.body;

    /**
     * Оё ин унсур дар дохили контейнере мехобад, ки ӯро МЕГИРАД?
     *
     * `html`/`body` ҳисоб намешаванд — ниг. эзоҳи функсия: маҳз онҳо
     * `overflow-x: clip` доранд ва бо онҳо ҳама чиз истисно мешуд.
     */
    const isContained = (element: Element): boolean => {
      let node: Element | null = element;
      while (node !== null && node !== body && node !== root) {
        const style = getComputedStyle(node);
        if (style.position === "fixed") return true;
        if (node !== element && /^(auto|scroll|hidden|clip)$/.test(style.overflowX)) return true;
        node = node.parentElement;
      }
      return false;
    };

    let beyond = 0;
    let culprit = "(ёфт нашуд)";
    for (const element of Array.from(document.querySelectorAll("body *"))) {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      if (isContained(element)) continue;
      const over = rect.right + window.scrollX - width;
      if (over > beyond) {
        beyond = over;
        const cls =
          typeof element.className === "string" && element.className.trim() !== ""
            ? `.${element.className.trim().split(/\s+/).join(".")}`
            : "";
        culprit =
          `${element.tagName.toLowerCase()}${cls} ` +
          `(паҳнои ${Math.round(rect.width)}px, канори рост ${Math.round(rect.right)}px)`;
      }
    }
    return { beyond: Math.round(beyond), culprit, clientWidth: width };
  });
}

/**
 * Assert-и «дар ин паҳноӣ ҳеҷ чиз аз viewport берун намебарояд».
 *
 * `expectedWidth` ошкоро санҷида мешавад: агар браузер режими мобилиро фаъол
 * карда, саҳифаро shrink-to-fit кунад, ҳамаи муқоисаҳои дигар бемаъно
 * мешаванд ва тест бояд маҳз ҳаминро бигӯяд, на «ҳама чиз хуб аст».
 */
export async function expectNoViewportOverflow(
  page: import("@playwright/test").Page,
  label: string,
  expectedWidth: number,
): Promise<void> {
  const { beyond, culprit, clientWidth } = await measureViewportOverflow(page);
  expect(
    clientWidth,
    `viewport «шино кард» (clientWidth=${clientWidth}, интизор ${expectedWidth}): ` +
      `эҳтимол emulation-и мобилӣ фаъол шуд ва санҷиш маънои худро гум кард`,
  ).toBe(expectedWidth);
  expect(
    beyond,
    `${label}: контент дар ${expectedWidth}px аз viewport берун меравад ` +
      `(зиёдатии ${beyond}px). Унсури айбдор: ${culprit}.`,
  ).toBeLessThanOrEqual(1);
}

export { expect };
