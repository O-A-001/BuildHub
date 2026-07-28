// Тестҳои саҳифаи ТАФСИЛОТИ намоиш.
//
// Панҷ фарзия:
//   1. рӯйхати амалҳо ТАНҲО аз `allowed-actions` меояд (коди `mark_no_show` бо
//      ЗЕРХАТ, гарчанде роҳи URL бо тире аст);
//   2. ҳар амал `expected_version`-и тозаро мефиристад;
//   3. натиҷа/сабаб ҲАТМианд — бе онҳо дархост намеравад;
//   4. `warnings[]` ҳатман намоён мешавад;
//   5. 409 `stale_version` -> диалоги ихтилофи версия.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { callArgs } from "../../../../components/__tests__/_harness/stubs";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  makeCrmAuthState,
  makeMe,
  makeShowing,
  page,
  resetCrmCaches,
  withWarnings,
} from "../../../../features/crm/activities/__tests__/_support";
import DetailRoute from "../[showingId]/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const PERMISSIONS = ["crm_showing.view"];

function allowedActions(actions: string[], rowVersion = 9) {
  return {
    showing_id: "show-1",
    status: "scheduled",
    row_version: rowVersion,
    actions,
    allowed_actions: actions.map((action) => ({
      action,
      requires_reason: action === "cancel" || action === "mark_no_show",
      required_permission: `crm_showing.${action}`,
    })),
    allowed_status_transitions: [],
  };
}

function setup(options: { actions?: string[]; showings?: Record<string, unknown> } = {}): void {
  auth.state = makeCrmAuthState(
    {
      showings: {
        get: () => Promise.resolve(makeShowing()),
        history: () => Promise.resolve(page([])),
        allowedActions: () => Promise.resolve(allowedActions(options.actions ?? ["view"])),
        ...options.showings,
      },
    },
    { permissions: PERMISSIONS, me: makeMe() }
  );
}

beforeEach(() => {
  resetNavigation("/crm/showings/show-1");
  setTestParams({ showingId: "show-1" });
  resetCrmCaches();
});

afterEach(() => {
  auth.state = null;
});

describe("тафсилоти намоиш: ҳолатҳо", () => {
  it("маълумоти сатрро нишон медиҳад", async () => {
    setup();
    renderWithLocale(<DetailRoute />);
    expect(
      await screen.findByRole("heading", { name: t("crm.showings.detailTitle") })
    ).toBeInTheDocument();
    expect(screen.getByText("Даромадгоҳи 2")).toBeInTheDocument();
  });

  it("барои 404 ҳолати «ёфт нашуд» медиҳад", async () => {
    setup({
      showings: {
        get: () =>
          Promise.reject(
            new ApiClientError(404, {
              code: "not_found",
              message: "no",
              details: null,
              request_id: "r",
            })
          ),
      },
    });

    renderWithLocale(<DetailRoute />);

    expect(await screen.findByText(t("crm.common.notFoundTitle"))).toBeInTheDocument();
  });
});

describe("тафсилоти намоиш: амалҳо", () => {
  it("танҳо амалҳои иҷозатдодашударо нишон медиҳад", async () => {
    setup({ actions: ["view", "confirm"] });
    renderWithLocale(<DetailRoute />);

    expect(
      await screen.findByRole("button", { name: t("crm.showings.action.confirm") })
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: t("crm.showings.action.markNoShow") })
      ).toBeNull()
    );
  });

  it("тасдиқ версияи ТОЗАи `allowed-actions`-ро мефиристад", async () => {
    const confirm = vi.fn(() =>
      Promise.resolve(withWarnings(makeShowing({ status: "confirmed", row_version: 10 })))
    );
    setup({ actions: ["confirm"], showings: { confirm } });

    renderWithLocale(<DetailRoute />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.showings.action.confirm") })
    );

    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("crm.showings.action.confirm") })
    );

    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    // Версия аз `allowed-actions` (9), на аз бадани сатр (2).
    expect(callArgs(confirm)[2]).toBe(9);
  });

  it("анҷом бе натиҷа дархост НАМЕФИРИСТАД", async () => {
    const complete = vi.fn(() => Promise.resolve(withWarnings(makeShowing())));
    setup({ actions: ["complete"], showings: { complete } });

    renderWithLocale(<DetailRoute />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.showings.action.complete") })
    );

    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("crm.showings.action.complete") })
    );

    expect(complete).not.toHaveBeenCalled();
    expect(
      await within(dialog).findByText(t("crm.showings.error.outcomeRequired"))
    ).toBeInTheDocument();
  });

  it("бекоркунӣ сабаби ҲАТМӢ мехоҳад", async () => {
    const cancel = vi.fn(() =>
      Promise.resolve(withWarnings(makeShowing({ status: "cancelled" })))
    );
    setup({ actions: ["cancel"], showings: { cancel } });

    renderWithLocale(<DetailRoute />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.showings.action.cancel") })
    );

    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", {
      name: t("crm.showings.dialog.cancelConfirm"),
    });
    await userEvent.click(confirm);
    expect(cancel).not.toHaveBeenCalled();

    await userEvent.type(
      within(dialog).getByLabelText(new RegExp(t("crm.showings.field.reason"))),
      "Мизоҷ рад кард"
    );
    await userEvent.click(confirm);

    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
  });

  it("«мизоҷ наомад» коди амали ЗЕРХАТДОРи серверро истифода мебарад", async () => {
    const markNoShow = vi.fn(() =>
      Promise.resolve(withWarnings(makeShowing({ status: "no_show" })))
    );
    setup({ actions: ["mark_no_show"], showings: { markNoShow } });

    renderWithLocale(<DetailRoute />);
    const button = await screen.findByRole("button", {
      name: t("crm.showings.action.markNoShow"),
    });
    await userEvent.click(button);

    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText(new RegExp(t("crm.showings.field.reason"))),
      "Занг ҷавоб надод"
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("crm.showings.action.markNoShow") })
    );

    await waitFor(() => expect(markNoShow).toHaveBeenCalledTimes(1));
  });

  it("огоҳиҳои ҷавобро бо матни ТАРҶУМАШУДА нишон медиҳад", async () => {
    const confirm = vi.fn(() =>
      Promise.resolve(
        withWarnings(makeShowing({ status: "confirmed" }), [
          { code: "unit_closed", message: "матни хоми сервер" },
        ])
      )
    );
    setup({ actions: ["confirm"], showings: { confirm } });

    renderWithLocale(<DetailRoute />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.showings.action.confirm") })
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("crm.showings.action.confirm") })
    );

    expect(
      await screen.findByText(t("crm.showings.warning.unit_closed"))
    ).toBeInTheDocument();
    expect(screen.queryByText("матни хоми сервер")).toBeNull();
  });

  it("огоҳии НОШИНОС матни серверро нишон медиҳад (маълумот гум намешавад)", async () => {
    const confirm = vi.fn(() =>
      Promise.resolve(
        withWarnings(makeShowing({ status: "confirmed" }), [
          { code: "brand_new_code", message: "Огоҳии нави сервер" },
        ])
      )
    );
    setup({ actions: ["confirm"], showings: { confirm } });

    renderWithLocale(<DetailRoute />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.showings.action.confirm") })
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("crm.showings.action.confirm") })
    );

    expect(await screen.findByText("Огоҳии нави сервер")).toBeInTheDocument();
  });
});

describe("тафсилоти намоиш: ихтилофи версия", () => {
  it("409 `stale_version` диалоги ихтилофро мекушояд", async () => {
    const confirm = vi.fn(() =>
      Promise.reject(
        new ApiClientError(409, {
          code: "stale_version",
          message: "stale",
          details: null,
          request_id: "req-5",
        })
      )
    );
    setup({ actions: ["confirm"], showings: { confirm } });

    renderWithLocale(<DetailRoute />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.showings.action.confirm") })
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("crm.showings.action.confirm") })
    );

    expect(await screen.findByText(t("crm.errors.stale_version"))).toBeInTheDocument();
    expect(screen.getByText("req-5")).toBeInTheDocument();
  });
});
