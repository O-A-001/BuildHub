// Саҳифаи вуруд: гейти воқеии транспорт + матни i18n.
//
// Ҳеҷ mock-и `ApiClient` ин ҷо нест — танҳо `fetch` иваз мешавад, бинобар ин
// тест роҳи ВОҚЕИИ дархостро мебинад (`/portal/auth/login/`, на
// `/auth/login/`) ва хатои backend-ро аз ҳамон гузаргоҳи ҳақиқӣ мегирад.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import LoginPage from "../../login/page";
import { resetNavigation, routerCalls } from "./_harness/nextNavigation";
import { apiError, installFetch, type InstalledFetch } from "./_harness/portalFetch";
import { fakeMe, renderPortal } from "./_harness/render";

const t = (key: string): string => translate("tg", key);

/** Ҷавобҳои «сессия нест» — ҳолати оддии саҳифаи вуруд. */
const NO_SESSION = { "/portal/auth/refresh/": apiError(401, "customer_not_found") };

describe("login page", () => {
  let http: InstalledFetch;

  beforeEach(() => {
    resetNavigation("/login");
  });

  it("shows the form in the portal wording", async () => {
    http = installFetch(NO_SESSION);
    renderPortal(<LoginPage />);

    expect(
      await screen.findByRole("heading", { name: t("customerPortal.auth.login.title") })
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(t("customerPortal.auth.login.identifier"))
    ).toBeInTheDocument();
    expect(screen.getByLabelText(t("customerPortal.auth.login.password"))).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("customerPortal.auth.login.submit") })
    ).toBeEnabled();
    // Бе пур кардани майдонҳо ҳеҷ дархост нарафтааст, ғайр аз барқарорсозӣ.
    expect(http.calls.filter((call) => call.url.endsWith("/portal/auth/login/"))).toEqual([]);
  });

  it("refuses to send an empty form and says which fields are missing", async () => {
    http = installFetch(NO_SESSION);
    const user = userEvent.setup();
    renderPortal(<LoginPage />);

    await user.click(
      await screen.findByRole("button", { name: t("customerPortal.auth.login.submit") })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      t("customerPortal.auth.login.error.required")
    );
    expect(http.calls.some((call) => call.url.endsWith("/portal/auth/login/"))).toBe(false);
  });

  it("signs in through /portal/auth/login/ and goes to the dashboard", async () => {
    http = installFetch({
      ...NO_SESSION,
      "/portal/auth/login/": {
        status: 200,
        body: { access: "access-token", csrf_token: "csrf", customer: fakeMe().customer },
      },
      "/portal/me/": { status: 200, body: fakeMe() },
    });
    const user = userEvent.setup();
    renderPortal(<LoginPage />);

    await user.type(
      await screen.findByLabelText(t("customerPortal.auth.login.identifier")),
      "+992900000000"
    );
    await user.type(screen.getByLabelText(t("customerPortal.auth.login.password")), "secret123");
    await user.click(screen.getByRole("button", { name: t("customerPortal.auth.login.submit") }));

    await waitFor(() => {
      expect(routerCalls().some((call) => call.url === "/dashboard")).toBe(true);
    });

    const login = http.calls.find((call) => call.url.endsWith("/portal/auth/login/"));
    expect(login?.method).toBe("POST");
    expect(login?.body).toEqual({ identifier: "+992900000000", password: "secret123" });
    // Роҳи КОРМАНДӢ ҳеҷ гоҳ даъват намешавад.
    expect(http.calls.some((call) => /\/api\/v1\/auth\//.test(call.url))).toBe(false);
  });

  it("translates the backend error code instead of showing it raw", async () => {
    http = installFetch({
      ...NO_SESSION,
      "/portal/auth/login/": apiError(403, "customer_portal_disabled"),
    });
    const user = userEvent.setup();
    renderPortal(<LoginPage />);

    await user.type(
      await screen.findByLabelText(t("customerPortal.auth.login.identifier")),
      "+992900000000"
    );
    await user.type(screen.getByLabelText(t("customerPortal.auth.login.password")), "secret123");
    await user.click(screen.getByRole("button", { name: t("customerPortal.auth.login.submit") }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t("customerPortal.errors.customer_portal_disabled"));
    expect(alert.textContent).not.toContain("customer_portal_disabled");
  });

  it("falls back to the login message for a code without a translation", async () => {
    http = installFetch({
      ...NO_SESSION,
      "/portal/auth/login/": apiError(401, "brand_new_backend_code"),
    });
    const user = userEvent.setup();
    renderPortal(<LoginPage />);

    await user.type(
      await screen.findByLabelText(t("customerPortal.auth.login.identifier")),
      "+992900000000"
    );
    await user.type(screen.getByLabelText(t("customerPortal.auth.login.password")), "secret123");
    await user.click(screen.getByRole("button", { name: t("customerPortal.auth.login.submit") }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      t("customerPortal.auth.login.error.failed")
    );
  });
});
