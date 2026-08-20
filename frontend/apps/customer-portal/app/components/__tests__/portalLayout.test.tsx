// Қабати ҳимояшуда: навигатсия, забон, баромад ва ГЕЙТи сессия.
//
// Гейт муҳимтарин чизи ин файл аст: агар он бишиканад, ҳар саҳифаи домени
// мавҷи оянда худ ба худ кушода мешавад.

import React from "react";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import type { CustomerPortalMe, PortalLanguage } from "@buildhub/types";
import PortalLayout from "../../(portal)/layout";
import { resetUnreadCount } from "../unreadNotifications";
import { resetNavigation, routerCalls, setTestLocation } from "./_harness/nextNavigation";
import { apiError, installFetch, type FakeReply } from "./_harness/portalFetch";
import { fakeMe, LOCALE_STORAGE_KEY, renderPortal } from "./_harness/render";

const t = (key: string): string => translate("tg", key);

/** Ҳамаи бахшҳои меню бо тартиби қарордод. */
const NAV = [
  ["/dashboard", "customerPortal.nav.dashboard"],
  // Роҳ `properties` аст (ҳамон номи router-и backend), матн — «Квартираҳои
  // ман»: истилоҳи дохилӣ дар роҳ мемонад, дар экран не.
  ["/properties", "customerPortal.nav.units"],
  ["/contracts", "customerPortal.nav.contracts"],
  ["/installments", "customerPortal.nav.installments"],
  ["/payments", "customerPortal.nav.payments"],
  ["/progress", "customerPortal.nav.progress"],
  ["/documents", "customerPortal.nav.documents"],
  ["/requests", "customerPortal.nav.requests"],
  // 9.8: банди ягонаи «Қабул» ба ДУ банд тақсим шуд — раванди супоридан як
  // бор рух медиҳад ва тамом мешавад, кафолат бошад солҳо давом мекунад.
  ["/handover", "customerPortal.nav.handover"],
  ["/warranty", "customerPortal.nav.warranty"],
  ["/profile", "customerPortal.nav.profile"],
] as const;

/** Сессияи фаъол: refresh -> access, баъд me -> профил. */
const ACTIVE_SESSION = {
  "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
  "/portal/me/": { status: 200, body: fakeMe() },
  "/portal/auth/logout/": { status: 204 },
  // Нишони огоҳинома ЯК бор пас аз барқарор шудани сессия пурсида мешавад.
  "/portal/notifications/unread-count/": { status: 200, body: { count: 0 } },
};

/**
 * Брендинги ширкат — `GET /portal/branding/` (Phase 16).
 *
 * ҚАСДАН дар `ACTIVE_SESSION` НЕСТ: тестҳои кӯҳна бе он мемонанд ва маҳз
 * ҳамин исбот мекунад, ки набудани брендинг (404-и роҳи номаълуми
 * `installFetch`) ҳеҷ чизро намешиканад.
 */
const BRANDED = {
  "/portal/branding/": {
    status: 200,
    body: {
      company_name: "Сафед Дара",
      logo_url: "https://cdn.example.com/logo.png?X-Amz-Signature=abc",
      primary_color: "#0F766E",
    },
  },
};

/**
 * Контраст — ҳисоби МУСТАҚИЛ, ки ба коди санҷидашаванда ҳеҷ рабте надорад.
 *
 * Формула ҚАСДАН аз `layout.tsx` ИМПОРТ намешавад: агар тест ҳамон функсияро
 * даъват мекард, хатои худи формула дар ҳарду тараф якхела «дуруст» мебаромад.
 * Ин ҷо WCAG 2.1 §1.4.3 аз нав навишта шудааст ва тест натиҷаро месанҷад, на
 * усулро.
 */
function contrastWithWhite(hex: string): number {
  const channel = (value: number): number => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const at = (start: number): number => parseInt(hex.slice(start, start + 2), 16);
  const lum = 0.2126 * channel(at(1)) + 0.7152 * channel(at(3)) + 0.0722 * channel(at(5));
  return 1.05 / (lum + 0.05);
}

/** Контрасти ду ранги дилхоҳ (яке аз дигаре равшантар). */
function contrastBetween(first: string, second: string): number {
  const lum = (hex: string): number => 1.05 / contrastWithWhite(hex) - 0.05;
  const [a, b] = [lum(first), lum(second)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * `/portal/me/`-и ЗИНДА: GET профили ҷориро медиҳад, PATCH онро ИВАЗ мекунад.
 *
 * ЧАРО ҷавоби СОБИТ кофӣ нест: тест бояд исбот кунад, ки пас аз навсозии
 * саҳифа ҳамон забон бармегардад — яъне маҳз он чизе, ки сервер НИГОҲ ДОШТ.
 * Бо ҷавоби собит ҳар «reload» ҳамон fixture-и аввалро медод ва тест навишти
 * воқеиро умуман намесанҷид.
 */
function liveMe(initial: PortalLanguage = "tg") {
  let profile = fakeMe({ preferred_language: initial });
  return {
    route: (body: unknown): FakeReply => {
      const patch = body as { preferred_language?: PortalLanguage } | undefined;
      if (patch?.preferred_language !== undefined) {
        profile = fakeMe({ preferred_language: patch.preferred_language });
      }
      return { status: 200, body: profile };
    },
    stored: (): CustomerPortalMe => profile,
  };
}

/** Ҷавоби брендинг бо ранги додашуда. */
const brandedWith = (color: string) => ({
  "/portal/branding/": {
    status: 200,
    body: { company_name: "Сафед Дара", logo_url: null, primary_color: color },
  },
});

describe("protected portal layout", () => {
  beforeEach(() => {
    resetNavigation("/dashboard");
    // Анбори шумора модулист ва байни ду тест зинда мемонад.
    resetUnreadCount();
  });

  it("shows every navigation section once the session is restored", async () => {
    installFetch(ACTIVE_SESSION);
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    const nav = await screen.findByRole("navigation", { name: t("customerPortal.nav.label") });
    expect(nav).toBeInTheDocument();

    for (const [href, labelKey] of NAV) {
      const link = screen.getByRole("link", { name: t(labelKey) });
      expect(link).toHaveAttribute("href", href);
    }
    // NAV + истиноди огоҳиномаҳо дар сарлавҳа (он ба меню дохил намешавад:
    // қарордоди Phase 9 пас аз мавҷи 9.8 маҳз ҳамин 11 бахшро дорад).
    expect(NAV).toHaveLength(11);
    expect(screen.getAllByRole("link")).toHaveLength(NAV.length + 1);
    expect(screen.getByText("мазмуни ҳимояшуда")).toBeInTheDocument();
  });

  it("shows the unread notification count once, without polling", async () => {
    const installed = installFetch({
      ...ACTIVE_SESSION,
      "/portal/notifications/unread-count/": { status: 200, body: { count: 3 } },
    });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    // Рақам ҳамроҳи МАТН меояд — «3»-и танҳо барои screen-reader бемаъно
    // мебуд (§95).
    const bell = await screen.findByRole("link", {
      name: `${t("customerPortal.notifications.nav")}: ${t(
        "customerPortal.notifications.unread"
      )} 3`,
    });
    expect(bell).toHaveAttribute("href", "/notifications");
    expect(bell).toHaveTextContent("3");

    // ЯК дархост, на ҳалқаи даврӣ.
    const counted = installed.calls.filter((call) =>
      call.url.endsWith("/portal/notifications/unread-count/")
    );
    expect(counted).toHaveLength(1);
  });

  it("hides the badge when the count endpoint fails", async () => {
    installFetch({
      ...ACTIVE_SESSION,
      "/portal/notifications/unread-count/": apiError(500, "internal_error"),
    });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    // Истинод ҳаст, вале БЕ рақам — нокомии нишон кабинетро намебандад.
    const bell = await screen.findByRole("link", {
      name: t("customerPortal.notifications.nav"),
    });
    expect(bell.querySelector(".pill")).toBeNull();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("marks the current section and offers language + sign-out", async () => {
    installFetch(ACTIVE_SESSION);
    setTestLocation("/dashboard");
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    await screen.findByRole("navigation", { name: t("customerPortal.nav.label") });
    expect(
      screen.getByRole("link", { name: t("customerPortal.nav.dashboard") })
    ).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("link", { name: t("customerPortal.nav.payments") })
    ).not.toHaveAttribute("aria-current");

    expect(screen.getByLabelText(t("customerPortal.common.language.label"))).toHaveValue("tg");
    expect(
      screen.getByRole("button", { name: t("customerPortal.auth.logout.action") })
    ).toBeInTheDocument();
  });

  it("renders every label in the chosen locale", async () => {
    // Забон дар ҲАРДУ ҷо русист: интихоби нигоҳдошташудаи браузер ва профили
    // сервер. То ин мавҷ ин ҷо танҳо `localStorage` буд ва `preferred_language`
    // -и fixture тоҷикӣ мемонд — яъне тест худи ҳамон ҷудошавиеро, ки акнун
    // манъ аст, ҳамчун ҳолати муқаррарӣ сабт мекард.
    installFetch({
      ...ACTIVE_SESSION,
      "/portal/me/": { status: 200, body: fakeMe({ preferred_language: "ru" }) },
    });
    renderPortal(
      <PortalLayout>
        <p>content</p>
      </PortalLayout>,
      { locale: "ru" }
    );

    expect(
      await screen.findByRole("link", { name: translate("ru", "customerPortal.nav.units") })
    ).toBeInTheDocument();
    // Калиди хом ҳеҷ гоҳ ба экран намебарояд.
    expect(document.body.textContent).not.toContain("customerPortal.nav.");
  });

  // ===========================================================================
  // ЗАБОН: интихоб бояд ба СЕРВЕР расад, вагарна экран ва маълумот ҷудо мешаванд
  // ===========================================================================

  it("writes the header language choice to the profile, not only to the browser", async () => {
    const me = liveMe("tg");
    const installed = installFetch({ ...ACTIVE_SESSION, "/portal/me/": me.route });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    const select = await screen.findByLabelText(t("customerPortal.common.language.label"));
    expect(select).toHaveValue("tg");

    fireEvent.change(select, { target: { value: "ru" } });

    // 1. Дархости НАВИШТ ба худи профил рафт.
    await waitFor(() => {
      const writes = installed.calls.filter(
        (call) => call.method === "PATCH" && call.url.endsWith("/portal/me/")
      );
      expect(writes).toHaveLength(1);
      expect(writes[0]?.body).toEqual({ preferred_language: "ru" });
    });

    // 2. Сервер онро нигоҳ дошт.
    expect(me.stored().preferred_language).toBe("ru");

    // 3. Ва танҳо баъд аз он забони экран иваз шуд.
    expect(
      await screen.findByRole("link", { name: translate("ru", "customerPortal.nav.units") })
    ).toBeInTheDocument();
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("ru");
  });

  it("brings the same language back after a reload in a browser that stored nothing", async () => {
    const me = liveMe("tg");
    installFetch({ ...ACTIVE_SESSION, "/portal/me/": me.route });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    const select = await screen.findByLabelText(t("customerPortal.common.language.label"));
    fireEvent.change(select, { target: { value: "en" } });
    await screen.findByRole("link", { name: translate("en", "customerPortal.nav.units") });

    // «Reload» — ва ҚАСДАН дар браузери ТОЗА: интихоби маҳаллӣ пок мешавад.
    // Агар забон танҳо дар `localStorage` мезист, ин ҷо тоҷикӣ бармегашт ва
    // ваъдаи «дар ҳамаи дастгоҳҳои шумо» дурӯғ мебуд.
    cleanup();
    window.localStorage.clear();
    resetUnreadCount();
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    expect(
      await screen.findByRole("link", { name: translate("en", "customerPortal.nav.units") })
    ).toBeInTheDocument();
  });

  it("keeps the old language on screen when the profile write fails", async () => {
    installFetch({
      ...ACTIVE_SESSION,
      "/portal/me/": (body: unknown): FakeReply =>
        body === undefined ? { status: 200, body: fakeMe() } : apiError(500, "internal_error"),
    });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    const select = await screen.findByLabelText(t("customerPortal.common.language.label"));
    fireEvent.change(select, { target: { value: "ru" } });

    // Сабаб гуфта мешавад — интихоби «нагирифта» бе шарҳ намемонад.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      t("customerPortal.common.language.saveFailed")
    );
    // Ва экран ба забони пештара мемонад: ҷудошавии экран/сервер сохта нашуд.
    expect(select).toHaveValue("tg");
    expect(screen.getByRole("link", { name: t("customerPortal.nav.units") })).toBeInTheDocument();
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("tg");
  });

  it("hides the protected content and redirects to /login without a session", async () => {
    installFetch({ "/portal/auth/refresh/": apiError(401, "customer_not_found") });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    await waitFor(() => {
      expect(routerCalls().some((call) => call.url === "/login")).toBe(true);
    });
    expect(screen.queryByText("мазмуни ҳимояшуда")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  // ===========================================================================
  // Phase 16 — сарлавҳа брендинги ШИРКАТро мегирад
  // ===========================================================================
  //
  // *** КАМБУДИИ ВОҚЕӢ ***
  // То ин мавҷ сарлавҳа номи СОБИТи «Кабинети харидор»-ро аз i18n мегирифт —
  // яъне харидори ҳар ширкат айнан ҳамон экранро мебинад ва аз он намефаҳмад,
  // ки кабинети КИ кушода аст. Сайти оммавии ҳамон ширкат (Phase 4) логотип,
  // ном ва рангро аллакай дошт.

  it("shows the company name, logo and colour from the server", async () => {
    installFetch({ ...ACTIVE_SESSION, ...BRANDED });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    expect(await screen.findByText("Сафед Дара")).toBeInTheDocument();
    const logo = await screen.findByTestId("portal-brand-logo");
    expect(logo).toHaveAttribute("src", "https://cdn.example.com/logo.png?X-Amz-Signature=abc");
    // Логотип ТАКРОРИ номест, ки дар ҳамон сатр меистад — `alt` холӣ аст, то
    // screen-reader онро ду бор нахонад.
    expect(logo).toHaveAttribute("alt", "");

    // Ранги ширкат ҳамон тағйирёбандаро иваз мекунад, ки истинодҳо истифода
    // мебаранд — ҳеҷ синфи нав ва ҳеҷ палитраи дуюм.
    const shell = document.querySelector(".shell") as HTMLElement;
    expect(shell.style.getPropertyValue("--accent")).toBe("#0F766E");

    // Номи собити кӯҳна дигар дар сарлавҳа нест.
    expect(
      screen.queryByText(t("customerPortal.common.appName"))
    ).not.toBeInTheDocument();
  });

  it("falls back to the i18n name when branding is missing", async () => {
    // Роҳи `/portal/branding/` эълон нашудааст -> `installFetch` 404 медиҳад.
    installFetch(ACTIVE_SESSION);
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    // Кабинет КОР МЕКУНАД: мазмун, меню ва номи ҷорӣ ҳама дар ҷои худанд.
    expect(await screen.findByText("мазмуни ҳимояшуда")).toBeInTheDocument();
    expect(screen.getByText(t("customerPortal.common.appName"))).toBeInTheDocument();
    expect(screen.queryByTestId("portal-brand-logo")).not.toBeInTheDocument();
    // Нокомии брендинг ХАТО нест — ҳеҷ огоҳии сурх намебарояд.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    const shell = document.querySelector(".shell") as HTMLElement;
    expect(shell.style.getPropertyValue("--accent")).toBe("");
  });

  it("hides a broken logo instead of leaving the browser icon in the header", async () => {
    // URL-и логотип ИМЗОШУДА ва кӯтоҳмуддат аст. Пас аз мӯҳлат браузер дар
    // САРЛАВҲАИ ҳар саҳифа иконкаи шикастаро мегузошт; акнун сурат бартараф
    // мешавад ва номи ширкат — ки бе ин ҳам дар ҳамон сатр буд — мемонад.
    installFetch({ ...ACTIVE_SESSION, ...BRANDED });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    const logo = await screen.findByTestId("portal-brand-logo");
    fireEvent.error(logo);

    expect(screen.queryByTestId("portal-brand-logo")).not.toBeInTheDocument();
    expect(screen.getByText("Сафед Дара")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("falls back when the server sends a blank company name", async () => {
    installFetch({
      ...ACTIVE_SESSION,
      "/portal/branding/": {
        status: 200,
        body: { company_name: "   ", logo_url: null, primary_color: null },
      },
    });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    // Сарлавҳаи БЕНОМ аз номи умумӣ бадтар аст.
    expect(await screen.findByText(t("customerPortal.common.appName"))).toBeInTheDocument();
  });

  it("refuses a colour or a logo URL that is not in the expected shape", async () => {
    installFetch({
      ...ACTIVE_SESSION,
      "/portal/branding/": {
        status: 200,
        body: {
          company_name: "Сафед Дара",
          // Ҳарду қимат аз база меоянд ва мизоҷ набояд ба валидатсияи
          // backend такя кунад: сатри `style` метавонад қоидаи бегона биёрад,
          // ва схемаи ношинос — роҳи навбатии `javascript:`.
          logo_url: "javascript:alert(1)",
          primary_color: "red; background: url(https://evil.example.com)",
        },
      },
    });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    expect(await screen.findByText("Сафед Дара")).toBeInTheDocument();
    expect(screen.queryByTestId("portal-brand-logo")).not.toBeInTheDocument();
    const shell = document.querySelector(".shell") as HTMLElement;
    expect(shell.style.getPropertyValue("--accent")).toBe("");
  });

  // ===========================================================================
  // Phase 16 — ранги ширкат бояд ХОНДАШАВАНДА бошад, на танҳо дурустшакл
  // ===========================================================================
  //
  // *** КАМБУДИИ ВОҚЕӢ ***
  // Санҷиши шакл (`#RRGGBB`) ҳеҷ чизро дар бораи РАВШАНӢ намегӯяд. Маъмури
  // ширкат метавонад комилан қонунӣ `#FFFFFF` гузорад — ҳам `validate_hex_color`
  // -и backend, ҳам `safeColor`-и мизоҷ онро қабул мекунанд. То ин ислоҳ
  // `--accent-fg` дар `globals.css` СОБИТИ сафед буд ва тугмаи асосӣ
  // сафед-дар-сафед мешуд: харидор тугмаи «Пардохт»-ро умуман намедид.

  it("keeps the primary button readable when the company picks a very light colour", async () => {
    installFetch({ ...ACTIVE_SESSION, ...brandedWith("#FFFFFF") });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    await screen.findByText("Сафед Дара");
    const shell = document.querySelector(".shell") as HTMLElement;

    // Ранги худи ширкат бетағйир мемонад — ӯ маҳз ҳаминро интихоб кардааст.
    expect(shell.style.getPropertyValue("--accent")).toBe("#FFFFFF");

    // Вале матни ДАР БОЛОИ он дигар сафед нест.
    const fg = shell.style.getPropertyValue("--accent-fg");
    expect(fg).toBe("#000000");
    expect(contrastBetween(fg, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);

    // Ва ҳамон ранг ҳамчун МАТН дар корти сафед то ҳадди WCAG AA торик шудааст.
    const text = shell.style.getPropertyValue("--accent-text");
    expect(text).not.toBe("#FFFFFF");
    expect(contrastWithWhite(text)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the primary button readable when the company picks a very dark colour", async () => {
    installFetch({ ...ACTIVE_SESSION, ...brandedWith("#0B1120") });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    await screen.findByText("Сафед Дара");
    const shell = document.querySelector(".shell") as HTMLElement;

    expect(shell.style.getPropertyValue("--accent")).toBe("#0B1120");
    expect(shell.style.getPropertyValue("--accent-fg")).toBe("#ffffff");
    expect(contrastBetween("#ffffff", "#0B1120")).toBeGreaterThanOrEqual(4.5);

    // Ранги торик дар заминаи сафед аллакай хондашаванда аст — ҳеҷ «ислоҳ»
    // лозим нест ва сатри АСЛӢ бетағйир мемонад.
    expect(shell.style.getPropertyValue("--accent-text")).toBe("#0B1120");
  });

  it("also fixes a mid-tone colour that neither eye nor shape check would flag", async () => {
    // `#F59E0B` — ҳамон ранги `accent_color`-и пешфарзи сайти оммавӣ. Чашм онро
    // «на равшан, на торик» мешуморад, вале дар заминаи сафед он 2.1:1 медиҳад.
    installFetch({ ...ACTIVE_SESSION, ...brandedWith("#F59E0B") });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    await screen.findByText("Сафед Дара");
    const shell = document.querySelector(".shell") as HTMLElement;

    expect(contrastWithWhite("#F59E0B")).toBeLessThan(4.5);
    expect(shell.style.getPropertyValue("--accent-fg")).toBe("#000000");
    expect(contrastWithWhite(shell.style.getPropertyValue("--accent-text"))).toBeGreaterThanOrEqual(
      4.5
    );
  });

  it("asks for the branding once, without polling", async () => {
    const installed = installFetch({ ...ACTIVE_SESSION, ...BRANDED });
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    await screen.findByText("Сафед Дара");
    const branding = installed.calls.filter((call) =>
      call.url.endsWith("/portal/branding/")
    );
    expect(branding).toHaveLength(1);
  });

  it("shows the restoring state before the session is known", () => {
    // Ҳеҷ ҷавоб намеояд — `fetch` то анҷоми тест овезон мемонад, яъне
    // ҳолати «ҳанӯз намедонем».
    globalThis.fetch = (() => new Promise(() => {})) as unknown as typeof fetch;
    renderPortal(
      <PortalLayout>
        <p>мазмуни ҳимояшуда</p>
      </PortalLayout>
    );

    expect(
      screen.getByText(t("customerPortal.auth.session.restoring"))
    ).toBeInTheDocument();
    expect(screen.queryByText("мазмуни ҳимояшуда")).not.toBeInTheDocument();
    // Муҳим: то маълум шудани ҳолат ҳеҷ redirect намешавад.
    expect(routerCalls()).toEqual([]);
  });
});
