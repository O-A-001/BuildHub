// Гейти иҷозат: ҳар саҳифаи operations бе иҷозати хониш ҳолати forbidden-ро
// бо рамзи иҷозати ЛОЗИМӢ нишон медиҳад ва ҲЕҶ дархосте намефиристад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import { makeWorkforceClient } from "../../../features/workforce/operations/__tests__/_support";
import AssignmentsPage from "../assignments/page";
import AttendancePage from "../attendance/page";
import TimesheetsPage from "../timesheets/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(permissions: readonly string[]): ReturnType<typeof makeWorkforceClient>["http"] {
  // Ҳеҷ роҳ handler надорад: агар саҳифа дархост фиристад, тест меафтад.
  const { client, http } = makeWorkforceClient({});
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions,
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce");
  auth.state = null;
});

describe("гейти иҷозат (forbidden)", () => {
  it("assignments бе workforce.view баста аст ва рамзи иҷозатро нишон медиҳад", () => {
    const http = setup([]);
    renderWithLocale(<AssignmentsPage />);

    expect(screen.getByText(t("workforce.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText("workforce.view")).toBeInTheDocument();
    expect(http.requests.length).toBe(0);
  });

  it("attendance бе view_attendance баста аст — workforce.view кофӣ нест", () => {
    const http = setup(["workforce.view"]);
    renderWithLocale(<AttendancePage />);

    expect(screen.getByText(t("workforce.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText("workforce.view_attendance")).toBeInTheDocument();
    expect(http.requests.length).toBe(0);
  });

  it("timesheets бе view_timesheets баста аст", () => {
    const http = setup(["workforce.view", "workforce.view_attendance"]);
    renderWithLocale(<TimesheetsPage />);

    expect(screen.getByText(t("workforce.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText("workforce.view_timesheets")).toBeInTheDocument();
    expect(http.requests.length).toBe(0);
  });
});
