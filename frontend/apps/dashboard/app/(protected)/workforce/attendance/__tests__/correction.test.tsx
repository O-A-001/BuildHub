// Тестҳои `/workforce/attendance`: ислоҳи сабт бо сабаби ҲАТМӢ ва
// expected_version.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import {
  makeAuthState,
  type ClientStub,
} from "../../../../components/__tests__/_harness/stubs";
import {
  makeAttendanceRecord,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../../features/workforce/operations/__tests__/_support";
import AttendancePage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const RECORDS = "/workforce/attendance-records/";
const CORRECT = "/workforce/attendance-records/att-1/correct/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [RECORDS]: () => paginated([makeAttendanceRecord()]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? [
      "workforce.view_attendance",
      "workforce.correct_attendance",
    ],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/attendance");
  auth.state = null;
});

describe("ислоҳи ҳозирӣ", () => {
  it("бе сабаб тасдиқ ғайрифаъол аст — сабаб ҲАТМист", async () => {
    setup({});
    renderWithLocale(<AttendancePage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.attendance.title") });
    await userEvent.click(
      await screen.findByRole("button", { name: t("workforce.common.action.correct") })
    );

    const confirm = screen.getByRole("button", { name: t("workforce.common.confirm") });
    expect(confirm).toBeDisabled();

    // Қимати нав ҳаст, вале сабаб нест — ҳанӯз ғайрифаъол.
    fireEvent.change(document.getElementById("correction-value") as HTMLInputElement, {
      target: { value: "2026-08-10T17:00" },
    });
    expect(confirm).toBeDisabled();

    await userEvent.type(
      screen.getByLabelText(new RegExp(t("workforce.common.field.reason"))),
      "Корманд check-out-ро фаромӯш кард"
    );
    expect(confirm).not.toBeDisabled();
  });

  it("field/new_value/reason ва expected_version ба сервер мераванд", async () => {
    const http = setup({
      handlers: {
        [CORRECT]: () =>
          makeAttendanceRecord({
            check_out: "2026-08-10T17:00:00+05:00",
            status: "present",
            row_version: 4,
          }),
      },
    });
    renderWithLocale(<AttendancePage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.attendance.title") });
    await userEvent.click(
      await screen.findByRole("button", { name: t("workforce.common.action.correct") })
    );

    fireEvent.change(document.getElementById("correction-value") as HTMLInputElement, {
      target: { value: "2026-08-10T17:00" },
    });
    await userEvent.type(
      screen.getByLabelText(new RegExp(t("workforce.common.field.reason"))),
      "Фаромӯшӣ"
    );
    await userEvent.click(screen.getByRole("button", { name: t("workforce.common.confirm") }));

    await waitFor(() => {
      expect(http.last(CORRECT)?.body).toMatchObject({
        field: "check_out",
        new_value: "2026-08-10T17:00",
        reason: "Фаромӯшӣ",
        expected_version: 3,
      });
    });
  });

  it("бе correct_attendance тугмаи ислоҳ нест, вале таърих дастрас аст", async () => {
    setup({ permissions: ["workforce.view_attendance"] });
    renderWithLocale(<AttendancePage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.attendance.title") });

    expect(
      screen.queryByRole("button", { name: t("workforce.common.action.correct") })
    ).toBeNull();
    expect(
      await screen.findByRole("button", { name: t("workforce.corrections.title") })
    ).toBeInTheDocument();
  });
});
