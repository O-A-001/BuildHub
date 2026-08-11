// Қабати ҳимояшуда: навигатсия, забон, баромад ва ГЕЙТи сессия.
//
// Гейт муҳимтарин чизи ин файл аст: агар он бишиканад, ҳар саҳифаи домени
// мавҷи оянда худ ба худ кушода мешавад.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import PortalLayout from "../../(portal)/layout";
import { resetUnreadCount } from "../unreadNotifications";
import { resetNavigation, routerCalls, setTestLocation } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/portalFetch";
import { fakeMe, renderPortal } from "./_harness/render";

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
    installFetch(ACTIVE_SESSION);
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
