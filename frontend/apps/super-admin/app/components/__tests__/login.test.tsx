// Саҳифаи вуруд ба консол: сарҳади ХУДИ платформа, 404 ҳамчун «дастрасӣ
// нест», 2FA ва роҳи дуруст.
//
// *** ЧАРО ҲАМАИ РОҲҲО `/platform/auth/**` ШУДАНД (11.W4-A) ***
// Пештар консол `POST /api/v1/auth/login|refresh/`-и КОРМАНДӢ-ро мезад ва
// дарвоза дар қадами ДУЮМ (`/platform/dashboard/`) кор мекард — яъне корбари
// бе узвият аллакай сессияи кормандии зинда мегирифт ва танҳо баъд «ҳақ
// надорӣ» мешунид. Ҳоло дарвоза дар ХУДИ вуруд аст: 404 пеш аз ҳар токен.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import { PLATFORM_ROLE_PERMISSIONS } from "@buildhub/types";
import LoginPage from "../../login/page";
import { resetNavigation, routerCalls } from "./_harness/nextNavigation";
import { apiError, installFetch, platformSession, type InstalledFetch } from "./_harness/platformFetch";
import { fakeDashboard, renderPlatform } from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

const LOGIN_PATH = "/platform/auth/login/";

/** Сессияи набуда: `refresh` 401 медиҳад ва провайдер ба ҳолати меҳмон меафтад. */
const GUEST = { "/platform/auth/refresh/": apiError(401, "authentication_required") };

/** Ҷавоби `PlatformSessionSerializer` — `me` + ҷуфти токен, БЕ `refresh`. */
const SESSION_BODY = {
  access: "a",
  csrf_token: "c",
  user: { id: "u-1", email: "ops@buildhub.tj", full_name: "Ops" },
  platform_membership: { role: "super_admin", granted_at: "2026-01-01T00:00:00Z" },
  permissions: PLATFORM_ROLE_PERMISSIONS.super_admin,
};

describe("platform login page", () => {
  beforeEach(() => {
    resetNavigation("/login");
  });

  it("asks for the 2FA code alongside the credentials", async () => {
    installFetch(GUEST);
    renderPlatform(<LoginPage />);

    // Майдони 2FA ҳамеша ҳаст: `IsPlatformStaff` дастгоҳи тасдиқшударо ТАЛАБ
    // мекунад ва пинҳон кардани майдон 403-и «номафҳум»-ро месохт.
    expect(await screen.findByLabelText(tg("platform.auth.login.totp"))).toBeInTheDocument();
    expect(screen.getByLabelText(tg("platform.auth.login.identifier"))).toBeInTheDocument();
    expect(screen.getByLabelText(tg("platform.auth.login.password"))).toBeInTheDocument();
  });

  it("sends the TOTP code to the PLATFORM login endpoint", async () => {
    const fetchState: InstalledFetch = installFetch({
      ...GUEST,
      [LOGIN_PATH]: { status: 200, body: SESSION_BODY },
      ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    });
    renderPlatform(<LoginPage />);

    const user = userEvent.setup();
    await user.type(
      await screen.findByLabelText(tg("platform.auth.login.identifier")),
      "ops@buildhub.tj"
    );
    await user.type(screen.getByLabelText(tg("platform.auth.login.password")), "secret");
    await user.type(screen.getByLabelText(tg("platform.auth.login.totp")), "123456");
    await user.click(screen.getByRole("button", { name: tg("platform.auth.login.submit") }));

    await waitFor(() => {
      expect(fetchState.matching(LOGIN_PATH).length).toBe(1);
    });
    expect(fetchState.matching(LOGIN_PATH)[0]?.body).toMatchObject({
      identifier: "ops@buildhub.tj",
      password: "secret",
      totp_code: "123456",
    });
    // Сарҳади КОРМАНДӢ умуман даст нахӯрд — ин гарави ҷудоии сессия аст.
    expect(fetchState.calls.some((call) => call.url.endsWith("/api/v1/auth/login/"))).toBe(false);
    await waitFor(() => {
      expect(routerCalls().some((call) => call.url === "/dashboard")).toBe(true);
    });
  });

  it("asks for the role only once — no probe requests any more", async () => {
    // Қарзи `probeRole`: се дархости озмоишӣ дар ҳар логин. Нақш акнун дар
    // ҳамон ҷавоби вуруд меояд.
    const fetchState = installFetch({
      ...GUEST,
      [LOGIN_PATH]: { status: 200, body: SESSION_BODY },
      ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    });
    renderPlatform(<LoginPage />);

    const user = userEvent.setup();
    await user.type(
      await screen.findByLabelText(tg("platform.auth.login.identifier")),
      "ops@buildhub.tj"
    );
    await user.type(screen.getByLabelText(tg("platform.auth.login.password")), "secret");
    await user.click(screen.getByRole("button", { name: tg("platform.auth.login.submit") }));

    await waitFor(() => {
      expect(routerCalls().some((call) => call.url === "/dashboard")).toBe(true);
    });
    expect(fetchState.matching("/platform/members/")).toEqual([]);
    expect(fetchState.matching("/platform/audit/")).toEqual([]);
    expect(fetchState.matching("/platform/support-sessions/")).toEqual([]);
  });

  it("shows a 404 from the platform gate as «no access», not as a technical failure", async () => {
    // `PlatformLoginView` барои корбари бе узвияти платформа ҚАСДАН 404
    // мепартояд, то мавҷудияти консол пинҳон монад. Барои корбаре, ки то ин
    // ҷо расид, ин маънои «шумо ҳақ надоред»-ро дорад.
    installFetch({ ...GUEST, [LOGIN_PATH]: apiError(404, "not_found") });
    renderPlatform(<LoginPage />);

    const user = userEvent.setup();
    await user.type(
      await screen.findByLabelText(tg("platform.auth.login.identifier")),
      "nobody@x.tj"
    );
    await user.type(screen.getByLabelText(tg("platform.auth.login.password")), "secret");
    await user.click(screen.getByRole("button", { name: tg("platform.auth.login.submit") }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(tg("platform.errors.accessDenied404"));
    // Ҳеҷ redirect ба консол рух намедиҳад.
    expect(routerCalls().some((call) => call.url === "/dashboard")).toBe(false);
  });

  it("explains `platform_mfa_required` instead of showing a raw code", async () => {
    installFetch({ ...GUEST, [LOGIN_PATH]: apiError(403, "platform_mfa_required") });
    renderPlatform(<LoginPage />);

    const user = userEvent.setup();
    await user.type(
      await screen.findByLabelText(tg("platform.auth.login.identifier")),
      "ops@buildhub.tj"
    );
    await user.type(screen.getByLabelText(tg("platform.auth.login.password")), "secret");
    await user.click(screen.getByRole("button", { name: tg("platform.auth.login.submit") }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(tg("platform.errors.platform_mfa_required"));
    expect(alert.textContent).not.toContain("platform_mfa_required");
  });

  it("does not call the network when the form is empty", async () => {
    const fetchState = installFetch(GUEST);
    renderPlatform(<LoginPage />);

    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: tg("platform.auth.login.submit") })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      tg("platform.auth.login.error.required")
    );
    expect(fetchState.matching(LOGIN_PATH)).toEqual([]);
  });
});
