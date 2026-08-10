// Тестҳои `/workforce/attendance/today`: флоуи check-in/out ва 409-и такрорӣ.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../../components/__tests__/_harness/nextNavigation";
import {
  makeAuthState,
  type ClientStub,
} from "../../../../../components/__tests__/_harness/stubs";
import {
  apiError,
  makeAttendanceRecord,
  makeTodayResponse,
  makeWorker,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../../../features/workforce/operations/__tests__/_support";
import TodayPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const TODAY = "/workforce/attendance/today/";
const WORKERS = "/workforce/workers/";
const CHECK_IN = "/workforce/attendance/check-in/";
const CHECK_OUT = "/workforce/attendance/check-out/";
const COMPARISON = "/workforce/attendance/daily-report-comparison/";

const FULL_PERMISSIONS = [
  "workforce.view",
  "workforce.view_attendance",
  "workforce.manage_attendance",
];

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [TODAY]: () => makeTodayResponse(),
    [WORKERS]: () => paginated([makeWorker()]),
    [COMPARISON]: () => ({
      project_id: "prj-1",
      date: "2026-08-10",
      attendance: 1,
      reported: 1,
      difference: 0,
      has_report: true,
    }),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? FULL_PERMISSIONS,
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/attendance/today");
  auth.state = null;
});

describe("ҳозирии имрӯз — check-in", () => {
  it("check-in бадани дурустро мефиристад ва рӯйхат нав мешавад", async () => {
    const http = setup({
      handlers: {
        [CHECK_IN]: () => makeAttendanceRecord({ status: "present" }),
      },
    });
    renderWithLocale(<TodayPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.attendance.today") });

    await userEvent.type(
      screen.getByLabelText(new RegExp(t("workforce.common.field.project"))),
      "prj-1"
    );
    await userEvent.selectOptions(
      screen.getByLabelText(new RegExp(t("workforce.common.field.worker"))),
      "wrk-1"
    );

    const before = http.count(TODAY);
    await userEvent.click(
      screen.getByRole("button", { name: t("workforce.common.action.checkIn") })
    );

    await waitFor(() => {
      expect(http.last(CHECK_IN)?.body).toMatchObject({
        worker: "wrk-1",
        project: "prj-1",
        source: "web",
      });
    });
    // Пас аз check-in рӯйхати имрӯз аз нав хонда мешавад.
    await waitFor(() => {
      expect(http.count(TODAY)).toBeGreaterThan(before);
    });
  });

  it("такрори check-in 409-ро бо паёми фаҳмо нишон медиҳад — сабти дубора нест", async () => {
    setup({
      handlers: {
        [CHECK_IN]: () => {
          throw apiError(409, "attendance_already_checked_in");
        },
      },
    });
    renderWithLocale(<TodayPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.attendance.today") });

    await userEvent.type(
      screen.getByLabelText(new RegExp(t("workforce.common.field.project"))),
      "prj-1"
    );
    await userEvent.selectOptions(
      screen.getByLabelText(new RegExp(t("workforce.common.field.worker"))),
      "wrk-1"
    );
    await userEvent.click(
      screen.getByRole("button", { name: t("workforce.common.action.checkIn") })
    );

    expect(
      await screen.findByText(t("workforce.errors.attendance_already_checked_in"))
    ).toBeInTheDocument();
  });

  it("check-out аз сатр бадани дурустро мефиристад", async () => {
    const http = setup({
      handlers: {
        [CHECK_OUT]: () =>
          makeAttendanceRecord({
            check_out: "2026-08-10T17:00:00+05:00",
            worked_minutes: 475,
            status: "present",
          }),
      },
    });
    renderWithLocale(<TodayPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.attendance.today") });

    await userEvent.click(
      await screen.findByRole("button", { name: t("workforce.common.action.checkOut") })
    );

    await waitFor(() => {
      expect(http.last(CHECK_OUT)?.body).toMatchObject({
        worker: "wrk-1",
        project: "prj-1",
      });
    });
  });

  it("бе manage_attendance тугмаҳои check-in/out умуман нестанд", async () => {
    setup({ permissions: ["workforce.view", "workforce.view_attendance"] });
    renderWithLocale(<TodayPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.attendance.today") });

    expect(
      screen.queryByRole("button", { name: t("workforce.common.action.checkIn") })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("workforce.common.action.checkOut") })
    ).toBeNull();
  });
});
