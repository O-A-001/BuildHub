// Тестҳои `/workforce/timesheets/[timesheetId]`: тавлиди идемпотентӣ аз
// ҳозирӣ ва варақаи қулфшудаи танҳо-хонданӣ.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../../components/__tests__/_harness/nextNavigation";
import {
  makeAuthState,
  type ClientStub,
} from "../../../../../components/__tests__/_harness/stubs";
import {
  makeTimesheet,
  makeTimesheetEntry,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../../../features/workforce/operations/__tests__/_support";
import TimesheetDetailPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const SHEET = "/workforce/timesheets/ts-1/";
const ENTRIES = "/workforce/timesheet-entries/";
const GENERATE = "/workforce/timesheets/ts-1/generate-from-attendance/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [SHEET]: () => makeTimesheet(),
    [ENTRIES]: () => paginated([makeTimesheetEntry()]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? [
      "workforce.view_timesheets",
      "workforce.manage_timesheets",
      "workforce.approve_timesheets",
    ],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/timesheets/ts-1");
  setTestParams({ timesheetId: "ts-1" });
  auth.state = null;
});

describe("тавлид аз ҳозирӣ", () => {
  it("generate expected_version-ро мефиристад ва такрораш бехатар аст", async () => {
    const http = setup({
      handlers: {
        [GENERATE]: () => makeTimesheet({ row_version: 4, regular_minutes: 2600 }),
      },
    });
    renderWithLocale(<TimesheetDetailPage />);

    await screen.findByRole("button", { name: t("workforce.timesheets.generate") });

    // Даъвати якум.
    await userEvent.click(
      screen.getByRole("button", { name: t("workforce.timesheets.generate") })
    );
    expect(await screen.findByText(t("workforce.timesheets.generateHint"))).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: t("workforce.common.confirm") }));

    await waitFor(() => {
      expect(http.last(GENERATE)?.body).toMatchObject({ expected_version: 3 });
    });

    // Даъвати дуюм — идемпотентӣ: версияи НАВи сатр меравад, хато нест.
    await userEvent.click(
      screen.getByRole("button", { name: t("workforce.timesheets.generate") })
    );
    await userEvent.click(screen.getByRole("button", { name: t("workforce.common.confirm") }));

    await waitFor(() => {
      expect(http.count(GENERATE)).toBe(2);
    });
    await waitFor(() => {
      expect(http.last(GENERATE)?.body).toMatchObject({ expected_version: 4 });
    });
  });
});

describe("варақаи қулфшуда", () => {
  it("locked танҳо-хонданист: банер ҳаст, ҳеҷ тугмаи амал нест", async () => {
    setup({
      handlers: {
        [SHEET]: () => makeTimesheet({ status: "locked" }),
      },
    });
    renderWithLocale(<TimesheetDetailPage />);

    expect(await screen.findByText(t("workforce.timesheets.lockedHint"))).toBeInTheDocument();
    expect(
      screen.getAllByText(t("workforce.timesheetStatus.locked")).length
    ).toBeGreaterThanOrEqual(1);

    expect(
      screen.queryByRole("button", { name: t("workforce.timesheets.generate") })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("workforce.common.action.submit") })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("workforce.timesheetEntries.add") })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("workforce.common.action.delete") })
    ).toBeNull();
  });

  it("дар submitted танҳо approve/reject; reject бе сабаб ғайрифаъол аст", async () => {
    setup({
      handlers: {
        [SHEET]: () => makeTimesheet({ status: "submitted" }),
      },
    });
    renderWithLocale(<TimesheetDetailPage />);

    await screen.findByRole("button", { name: t("workforce.common.action.approve") });
    expect(
      screen.queryByRole("button", { name: t("workforce.timesheets.generate") })
    ).toBeNull();

    await userEvent.click(
      screen.getByRole("button", { name: t("workforce.common.action.reject") })
    );
    const dialog = document.querySelector("dialog");
    if (dialog === null) throw new Error("диалог кушода нест");
    expect(
      within(dialog as HTMLElement).getByRole("button", { name: t("workforce.common.confirm") })
    ).toBeDisabled();
  });
});
