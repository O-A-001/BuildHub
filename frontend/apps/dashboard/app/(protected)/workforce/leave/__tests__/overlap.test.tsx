// Тестҳои `/workforce/leave`: 409 `leave_overlap` ҳангоми approve.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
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
  apiError,
  makeLeaveRequest,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../../features/workforce/operations/__tests__/_support";
import LeavePage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const LIST = "/workforce/leave-requests/";
const APPROVE = "/workforce/leave-requests/lr-1/approve/";

/** Диалоги кушода — тугмаи «Тасдиқ»-и он аз тугмаи сатр ҷудо карда мешавад. */
function openDialog(): ReturnType<typeof within> {
  const dialog = document.querySelector("dialog");
  if (dialog === null) throw new Error("диалог кушода нест");
  return within(dialog as HTMLElement);
}

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [LIST]: () => paginated([makeLeaveRequest()]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["workforce.view", "workforce.approve_leave"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/leave");
  auth.state = null;
});

describe("рухсатӣ — overlap ҳангоми approve", () => {
  it("409 leave_overlap бо паёми фаҳмо нишон дода мешавад", async () => {
    setup({
      handlers: {
        [APPROVE]: () => {
          throw apiError(409, "leave_overlap");
        },
      },
    });
    renderWithLocale(<LeavePage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.leaveRequests.title") });

    await userEvent.click(
      screen.getByRole("button", { name: t("workforce.common.action.approve") })
    );
    await userEvent.click(
      openDialog().getByRole("button", { name: t("workforce.common.confirm") })
    );

    expect(await screen.findByText(t("workforce.errors.leave_overlap"))).toBeInTheDocument();
  });

  it("approve-и бомуваффақият expected_version-ро мефиристад ва сатрро нав мекунад", async () => {
    const http = setup({
      handlers: {
        [APPROVE]: () => makeLeaveRequest({ status: "approved", row_version: 4 }),
      },
    });
    renderWithLocale(<LeavePage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.leaveRequests.title") });

    await userEvent.click(
      screen.getByRole("button", { name: t("workforce.common.action.approve") })
    );
    await userEvent.click(
      openDialog().getByRole("button", { name: t("workforce.common.confirm") })
    );

    await waitFor(() => {
      expect(http.last(APPROVE)?.body).toMatchObject({ expected_version: 3 });
    });
    // Ном ҳам дар нишонаи сатр, ҳам дар филтри `<option>` меояд.
    await waitFor(() => {
      expect(screen.getAllByText(t("workforce.leaveStatus.approved")).length).toBeGreaterThanOrEqual(2);
    });
  });

  it("бе approve_leave тугмаи approve нест", async () => {
    setup({ permissions: ["workforce.view"] });
    renderWithLocale(<LeavePage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.leaveRequests.title") });

    expect(
      screen.queryByRole("button", { name: t("workforce.common.action.approve") })
    ).toBeNull();
  });
});
