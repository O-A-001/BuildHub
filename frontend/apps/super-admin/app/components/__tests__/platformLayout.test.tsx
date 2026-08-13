// Қабати ҳимояшуда: banner-и «Реҷаи платформа» ва менюи вобаста ба нақш.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import PlatformLayout from "../../(platform)/layout";
import { resetNavigation, routerCalls } from "./_harness/nextNavigation";
import { apiError, installFetch, platformSession } from "./_harness/platformFetch";
import { fakeDashboard, renderPlatform } from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

const DASHBOARD = { status: 200, body: fakeDashboard() };

describe("platform protected layout", () => {
  beforeEach(() => {
    resetNavigation("/dashboard");
  });

  it("always keeps the platform-mode banner in the DOM", async () => {
    // Консол ва мизи кории корманд дар як браузер кор мекунанд — аз 11.W4-A
    // ҳатто ҳамзамон, зеро сессияҳо ҷудо шуданд. Ин banner ягона чизест, ки
    // оператороро аз омехта кардани маълумоти cross-tenant бо як ширкат
    // нигоҳ медорад.
    installFetch(platformSession({ dashboard: DASHBOARD }));
    renderPlatform(
      <PlatformLayout>
        <p>мазмун</p>
      </PlatformLayout>
    );

    expect(await screen.findByText(tg("platform.common.modeBanner"))).toBeInTheDocument();
    expect(screen.getByText(tg("platform.common.modeBannerHint"))).toBeInTheDocument();
    expect(screen.getByText("мазмун")).toBeInTheDocument();
  });

  it("shows every section to a super admin", async () => {
    installFetch(platformSession({ dashboard: DASHBOARD, role: "super_admin" }));
    renderPlatform(
      <PlatformLayout>
        <p>мазмун</p>
      </PlatformLayout>
    );

    await screen.findByText(tg("platform.common.modeBanner"));
    for (const key of [
      "platform.nav.dashboard",
      "platform.nav.companies",
      "platform.nav.supportSessions",
      "platform.nav.audit",
      "platform.nav.members",
    ]) {
      expect(screen.getByRole("link", { name: tg(key) })).toBeInTheDocument();
    }
    expect(screen.getByText(new RegExp(tg("platform.auth.role.super_admin")))).toBeInTheDocument();
  });

  it("hides the sections a `support` role cannot open", async () => {
    // `support` `platform.company_manage` надорад — банди «Дастаи платформа»
    // ҳатман 403 мегирифт. Банди меню, ки ҳамеша ба хато мебарад, аз набудани
    // банд бадтар аст.
    installFetch(platformSession({ dashboard: DASHBOARD, role: "support" }));
    renderPlatform(
      <PlatformLayout>
        <p>мазмун</p>
      </PlatformLayout>
    );

    await screen.findByText(tg("platform.common.modeBanner"));
    expect(screen.getByRole("link", { name: tg("platform.nav.audit") })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: tg("platform.nav.supportSessions") })
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: tg("platform.nav.members") })).toBeNull();
    expect(screen.getByText(new RegExp(tg("platform.auth.role.support")))).toBeInTheDocument();
  });

  it("hides audit and support sessions from a `billing` role", async () => {
    installFetch(platformSession({ dashboard: DASHBOARD, role: "billing" }));
    renderPlatform(
      <PlatformLayout>
        <p>мазмун</p>
      </PlatformLayout>
    );

    await screen.findByText(tg("platform.common.modeBanner"));
    expect(screen.getByRole("link", { name: tg("platform.nav.companies") })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: tg("platform.nav.audit") })).toBeNull();
    expect(screen.queryByRole("link", { name: tg("platform.nav.supportSessions") })).toBeNull();
    expect(screen.queryByRole("link", { name: tg("platform.nav.members") })).toBeNull();
  });

  it("redirects to /login when the platform gate answers 404", async () => {
    installFetch({
      "/platform/auth/refresh/": { status: 200, body: { access: "a" } },
      // Cookie эътибор дорад, вале узвият нест — `me/` ҳамон 404-и дарвоза.
      "/platform/me/": apiError(404, "not_found"),
      "/platform/dashboard/": apiError(404, "not_found"),
    });
    renderPlatform(
      <PlatformLayout>
        <p>мазмун</p>
      </PlatformLayout>
    );

    await waitFor(() => {
      expect(routerCalls().some((call) => call.url === "/login")).toBe(true);
    });
    // Маълумоти ҳимояшуда ҳеҷ гоҳ намоён намешавад.
    expect(screen.queryByText("мазмун")).toBeNull();
  });

  it("never leaks protected content while the session is being restored", async () => {
    installFetch(platformSession({ dashboard: DASHBOARD }));
    const { unmount } = renderPlatform(
      <PlatformLayout>
        <p>мазмун</p>
      </PlatformLayout>
    );

    // Render-и аввал ҳолати «ҳанӯз намедонем» аст.
    expect(screen.getByText(tg("platform.auth.session.restoring"))).toBeInTheDocument();
    expect(screen.queryByText("мазмун")).toBeNull();
    await screen.findByText("мазмун");
    unmount();
  });
});
