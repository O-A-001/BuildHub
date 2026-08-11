// Профил ва танзимот: тағйири забон ва каналҳои огоҳинома.
//
// Тести асосӣ — «забон воқеан кор мекунад»: дархост ба `/portal/me/` бо
// маҳз ҳамон майдоне меравад, ки тағйир ёфтааст (баданҳои холӣ 400 мегиранд),
// ва интерфейс баъди ҷавоби МУВАФФАҚ забонро иваз мекунад.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import ProfilePage from "../../(portal)/profile/page";
import SettingsPage from "../../(portal)/settings/page";
import { resetNavigation } from "./_harness/nextNavigation";
import { apiError, installFetch, type FakeReply, type InstalledFetch } from "./_harness/portalFetch";
import { fakeMe, renderPortal } from "./_harness/render";

const t = (key: string): string => translate("tg", key);

/**
 * Сервери намунавӣ, ки ҳолати худро НИГОҲ МЕДОРАД: `PATCH` забонро иваз
 * мекунад ва `GET`-и баъдӣ ҳамон қимати навро бармегардонад — маҳз ҳамон
 * рафтори `PortalMeView`.
 */
function statefulSession(): Record<string, FakeReply | ((body: unknown) => FakeReply)> {
  const profile = fakeMe();
  return {
    "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
    "/portal/me/": (body: unknown) => {
      if (body !== undefined && body !== null && typeof body === "object") {
        Object.assign(profile, body as Record<string, unknown>);
        const patch = body as Record<string, unknown>;
        for (const key of ["channel_in_app", "channel_email", "channel_sms"]) {
          if (key in patch) {
            (profile.notifications as unknown as Record<string, unknown>)[key] = patch[key];
            delete (profile as unknown as Record<string, unknown>)[key];
          }
        }
      }
      return { status: 200, body: { ...profile } };
    },
  };
}

describe("profile page", () => {
  let http: InstalledFetch;

  beforeEach(() => {
    resetNavigation("/profile");
  });

  it("shows the customer number, name and apartment count", async () => {
    installFetch(statefulSession());
    renderPortal(<ProfilePage />);

    expect(
      await screen.findByRole("heading", { name: t("customerPortal.profile.title"), level: 1 })
    ).toBeInTheDocument();
    expect(screen.getByText("CUS-000001")).toBeInTheDocument();
    expect(screen.getByText("Азиз Раҳимов")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("keeps the save button off until something actually changes", async () => {
    installFetch(statefulSession());
    renderPortal(<ProfilePage />);

    expect(
      await screen.findByRole("button", { name: t("customerPortal.profile.save") })
    ).toBeDisabled();
  });

  it("changes the language: PATCH /portal/me/ then the interface follows", async () => {
    http = installFetch(statefulSession());
    const user = userEvent.setup();
    renderPortal(<ProfilePage />);

    const select = await screen.findByLabelText(t("customerPortal.profile.language"));
    await user.selectOptions(select, "ru");
    await user.click(screen.getByRole("button", { name: t("customerPortal.profile.save") }));

    const patch = await waitFor(() => {
      const call = http.calls.find(
        (item) => item.method === "PATCH" && item.url.endsWith("/portal/me/")
      );
      expect(call).toBeDefined();
      return call;
    });
    // ТАНҲО майдони тағйирёфта меравад — бадани холӣ ё пурра 400 мегирифт.
    expect(patch?.body).toEqual({ preferred_language: "ru" });

    // Интерфейс акнун русист.
    expect(
      await screen.findByRole("heading", {
        name: translate("ru", "customerPortal.profile.title"),
        level: 1,
      })
    ).toBeInTheDocument();
    expect(
      await screen.findByText(translate("ru", "customerPortal.profile.saved"))
    ).toBeInTheDocument();
  });

  it("sends only the notification channel that the customer switched", async () => {
    http = installFetch(statefulSession());
    const user = userEvent.setup();
    renderPortal(<ProfilePage />);

    const sms = await screen.findByLabelText(t("customerPortal.profile.notifications.sms"));
    await user.click(sms);
    await user.click(screen.getByRole("button", { name: t("customerPortal.profile.save") }));

    await waitFor(() => {
      const call = http.calls.find(
        (item) => item.method === "PATCH" && item.url.endsWith("/portal/me/")
      );
      expect(call?.body).toEqual({ channel_sms: true });
    });
  });

  it("translates a backend failure instead of showing the raw code", async () => {
    const session = statefulSession();
    http = installFetch({
      ...session,
      "/portal/me/": (body: unknown) => {
        if (body === undefined) return { status: 200, body: fakeMe() };
        return apiError(409, "customer_stale_version");
      },
    });
    const user = userEvent.setup();
    renderPortal(<ProfilePage />);

    const select = await screen.findByLabelText(t("customerPortal.profile.language"));
    await user.selectOptions(select, "en");
    await user.click(screen.getByRole("button", { name: t("customerPortal.profile.save") }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t("customerPortal.errors.customer_stale_version"));
    expect(alert.textContent).not.toContain("customer_stale_version");
    // Забони интерфейс НАМЕҶАҲАД, вақте ки сервер рад кард.
    expect(
      screen.getByRole("heading", { name: t("customerPortal.profile.title"), level: 1 })
    ).toBeInTheDocument();
  });
});

describe("settings page", () => {
  beforeEach(() => {
    resetNavigation("/settings");
  });

  it("reuses the same form under its own heading", async () => {
    installFetch(statefulSession());
    renderPortal(<SettingsPage />);

    expect(
      await screen.findByRole("heading", { name: t("customerPortal.settings.title"), level: 1 })
    ).toBeInTheDocument();
    expect(screen.getByLabelText(t("customerPortal.profile.language"))).toBeInTheDocument();
    expect(
      screen.getByLabelText(t("customerPortal.profile.notifications.email"))
    ).toBeInTheDocument();
  });
});
