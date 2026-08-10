// Тестҳои `/finance/settings`: дастрасӣ, танзимоти singleton ва гузаришҳои
// давраи молиявӣ (қулф — бебозгашт).

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  ROUTES,
  makeFinanceClient,
  makePeriod,
  makeSettings,
  paginated,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../features/finance/planning/__tests__/_support";
import SettingsPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [ROUTES.settings]: () => makeSettings(),
    [ROUTES.periods]: () => paginated([makePeriod()]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["finance.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/settings");
  auth.state = null;
});

describe("дастрасӣ", () => {
  it("бе `finance.view` ҳеҷ дархост намеравад", async () => {
    const http = setup({ permissions: [] });
    renderWithLocale(<SettingsPage />);

    expect(await screen.findByText(t("finance.common.forbidden"))).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });

  it("бо `finance.view`-и танҳо майдонҳо баста ва тугмаи нигоҳдорӣ пинҳонанд", async () => {
    setup({});
    renderWithLocale(<SettingsPage />);

    const currency = await screen.findByLabelText(t("finance.settings.defaultCurrency"));
    expect(currency).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: t("finance.common.action.save") })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("finance.periods.createTitle") })
    ).not.toBeInTheDocument();
  });
});

describe("танзимот", () => {
  it("`PATCH` бо `expected_version`-и singleton меравад", async () => {
    const http = setup({
      permissions: ["finance.view", "finance.manage_budget"],
      handlers: { "/finance/settings/set-1/": () => makeSettings({ row_version: 5 }) },
    });
    renderWithLocale(<SettingsPage />);

    const currency = await screen.findByLabelText(t("finance.settings.defaultCurrency"));
    await userEvent.clear(currency);
    await userEvent.type(currency, "usd");
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.action.save") }));

    await waitFor(() => {
      expect(http.last("/finance/settings/set-1/")).toBeDefined();
    });
    expect(http.last("/finance/settings/set-1/")?.method).toBe("patch");
    expect(http.last("/finance/settings/set-1/")?.body).toMatchObject({
      // Асъор ҳамеша бо ҳарфи КАЛОН меравад (ISO 4217).
      default_currency: "USD",
      expected_version: 4,
    });
  });
});

describe("давраҳои молиявӣ", () => {
  it("барои давраи `open` танҳо «бастан» ва «қулф» пешниҳод мешавад", async () => {
    setup({ permissions: ["finance.view", "finance.manage_budget"] });
    renderWithLocale(<SettingsPage />);

    expect(await screen.findByText("2026-08")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("finance.common.action.close") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("finance.common.action.lock") })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("finance.common.action.reopen") })
    ).not.toBeInTheDocument();
  });

  it("давраи `locked` ҳеҷ гузариш надорад", async () => {
    setup({
      permissions: ["finance.view", "finance.manage_budget"],
      handlers: {
        [ROUTES.periods]: () =>
          paginated([makePeriod({ status: "locked", locked_at: "2026-08-05T00:00:00Z" })]),
      },
    });
    renderWithLocale(<SettingsPage />);

    expect(await screen.findByText("2026-08")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("finance.common.action.reopen") })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("finance.common.action.lock") })
    ).not.toBeInTheDocument();
  });

  it("«қулф» огоҳии бебозгашт медиҳад ва `POST lock/` -ро бо версия мефиристад", async () => {
    const http = setup({
      permissions: ["finance.view", "finance.manage_budget"],
      handlers: {
        "/finance/periods/per-1/lock/": () => makePeriod({ status: "locked" }),
      },
    });
    renderWithLocale(<SettingsPage />);

    await screen.findByText("2026-08");
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.action.lock") }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(t("finance.common.confirmIrreversible"))).toBeInTheDocument();
    expect(within(dialog).getByText(t("finance.periods.lockHint"))).toBeInTheDocument();

    await userEvent.click(
      within(dialog).getByRole("button", { name: t("finance.common.action.lock") })
    );

    await waitFor(() => {
      expect(http.last("/finance/periods/per-1/lock/")).toBeDefined();
    });
    expect(http.last("/finance/periods/per-1/lock/")?.body).toMatchObject({
      expected_version: 2,
    });
  });
});
