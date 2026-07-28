// Тестҳои саҳифаи ТАФСИЛОТИ фаъолият.
//
// Чор фарзияи асосӣ:
//   1. ТУГМАҲО АЗ СЕРВЕР — рӯйхати амалҳо танҳо аз `allowed-actions` меояд ва
//      ҳеҷ гузариш дар клиент ҳисоб намешавад;
//   2. ҳар амал `expected_version`-и ТОЗАРО мефиристад (аз `allowed-actions`),
//      на версияи бадани саҳифа;
//   3. натиҷа/сабаб ҲАТМианд — бе онҳо дархост НАМЕРАВАД;
//   4. 409 `stale_version` -> диалоги ихтилофи версия, дигар 409-ҳо не.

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
  makeActivity,
  makeCrmAuthState,
  makeMe,
  page,
  resetCrmCaches,
} from "../../../../features/crm/activities/__tests__/_support";
import DetailRoute from "../[activityId]/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const PERMISSIONS = ["crm_activity.view", "crm_note.view"];

/** Ҷавоби `allowed-actions` бо версияи ТОЗА (аз бадани саҳифа фарқ мекунад). */
function allowedActions(actions: string[], rowVersion = 7) {
  return {
    activity_id: "act-1",
    status: "planned",
    is_overdue: false,
    row_version: rowVersion,
    actions,
    allowed_actions: actions.map((action) => ({
      action,
      requires_reason: action === "cancel" || action === "reopen",
      required_permission: `crm_activity.${action}`,
    })),
    allowed_status_transitions: [],
  };
}

interface DetailSetup {
  actions?: string[];
  rowVersion?: number;
  activities?: Record<string, unknown>;
}

function setup(options: DetailSetup = {}): void {
  auth.state = makeCrmAuthState(
    {
      activities: {
        get: () => Promise.resolve(makeActivity()),
        history: () => Promise.resolve(page([])),
        allowedActions: () =>
          Promise.resolve(allowedActions(options.actions ?? ["view"], options.rowVersion ?? 7)),
        ...options.activities,
      },
    },
    { permissions: PERMISSIONS, me: makeMe() }
  );
}

beforeEach(() => {
  resetNavigation("/crm/activities/act-1");
  setTestParams({ activityId: "act-1" });
  resetCrmCaches();
});

afterEach(() => {
  auth.state = null;
});

describe("тафсилоти фаъолият: ҳолатҳо", () => {
  it("маълумоти сатрро нишон медиҳад", async () => {
    setup();
    renderWithLocale(<DetailRoute />);
    expect(await screen.findByRole("heading", { name: "Занги аввал" })).toBeInTheDocument();
    expect(screen.getByText("Душанбе")).toBeInTheDocument();
  });

  it("барои 404 ҳолати «ёфт нашуд» медиҳад", async () => {
    auth.state = makeCrmAuthState(
      {
        activities: {
          get: () =>
            Promise.reject(
              new ApiClientError(404, {
                code: "not_found",
                message: "no",
                details: null,
                request_id: "r",
              })
            ),
          history: () => Promise.resolve(page([])),
          allowedActions: () => Promise.resolve(allowedActions([])),
        },
      },
      { permissions: PERMISSIONS, me: makeMe() }
    );

    renderWithLocale(<DetailRoute />);

    expect(await screen.findByText(t("crm.common.notFoundTitle"))).toBeInTheDocument();
  });

  it("барои 403 ҳолати «дастрасӣ нест» медиҳад", async () => {
    auth.state = makeCrmAuthState(
      {
        activities: {
          get: () =>
            Promise.reject(
              new ApiClientError(403, {
                code: "permission_denied",
                message: "no",
                details: null,
                request_id: "r",
              })
            ),
          history: () => Promise.resolve(page([])),
          allowedActions: () => Promise.resolve(allowedActions([])),
        },
      },
      { permissions: PERMISSIONS, me: makeMe() }
    );

    renderWithLocale(<DetailRoute />);

    expect(await screen.findByText(t("crm.common.forbiddenTitle"))).toBeInTheDocument();
  });
});

describe("тафсилоти фаъолият: амалҳо аз сервер", () => {
  it("танҳо амалҳои иҷозатдодашударо нишон медиҳад", async () => {
    setup({ actions: ["view", "complete"] });
    renderWithLocale(<DetailRoute />);

    expect(
      await screen.findByRole("button", { name: t("crm.activities.action.complete") })
    ).toBeInTheDocument();
    // Ҳангоми боркунӣ панел ҲАМАИ номзадҳоро ғайрифаъол нишон медиҳад — интизори
    // анҷоми дархост ҳатмист, вагарна тест ҳолати мобайниро месанҷид.
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: t("crm.activities.action.cancel") })).toBeNull()
    );
  });

  it("анҷом бе натиҷа дархост НАМЕФИРИСТАД", async () => {
    const complete = vi.fn(() => Promise.resolve(makeActivity({ status: "completed" })));
    setup({ actions: ["complete"], activities: { complete } });

    renderWithLocale(<DetailRoute />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.activities.action.complete") })
    );

    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("crm.activities.action.complete") })
    );

    expect(complete).not.toHaveBeenCalled();
    expect(
      await within(dialog).findByText(t("crm.activities.error.outcomeRequired"))
    ).toBeInTheDocument();
  });

  it("анҷом бо натиҷа версияи ТОЗАи `allowed-actions`-ро мефиристад", async () => {
    const complete = vi.fn(() => Promise.resolve(makeActivity({ status: "completed" })));
    setup({ actions: ["complete"], rowVersion: 11, activities: { complete } });

    renderWithLocale(<DetailRoute />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.activities.action.complete") })
    );

    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText(new RegExp(t("crm.activities.field.outcome"))),
      "Муштарӣ розӣ шуд"
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("crm.activities.action.complete") })
    );

    await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
    const call = callArgs(complete);
    expect(call[0]).toBe("act-1");
    expect(call[1]).toMatchObject({ outcome: "Муштарӣ розӣ шуд" });
    // Версия аз `allowed-actions` (11), на аз бадани сатр (3).
    expect(call[2]).toBe(11);
  });

  it("бекоркунӣ сабаби ҲАТМӢ мехоҳад", async () => {
    const cancel = vi.fn(() => Promise.resolve(makeActivity({ status: "cancelled" })));
    setup({ actions: ["cancel"], activities: { cancel } });

    renderWithLocale(<DetailRoute />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.activities.action.cancel") })
    );

    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", {
      name: t("crm.activities.dialog.cancelConfirm"),
    });
    await userEvent.click(confirm);
    expect(cancel).not.toHaveBeenCalled();

    await userEvent.type(
      within(dialog).getByLabelText(new RegExp(t("crm.activities.field.reason"))),
      "Мизоҷ хоҳиш кард"
    );
    await userEvent.click(confirm);

    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
  });

  it("таъини вақти нав аз вақти ҶОРИИ сатр сар мешавад", async () => {
    const reschedule = vi.fn(() => Promise.resolve(makeActivity()));
    setup({ actions: ["reschedule"], activities: { reschedule } });

    renderWithLocale(<DetailRoute />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.activities.action.reschedule") })
    );

    const dialog = await screen.findByRole("dialog");
    const start = within(dialog).getByLabelText(
      new RegExp(t("crm.activities.field.scheduledStart"))
    );
    // 2026-07-28T05:00:00Z дар Душанбе соати 10:00 аст.
    expect(start).toHaveValue("2026-07-28T10:00");
  });

  it("АЗНАВТАЪИНКУНӢ (иваз кардани иҷрокунанда) танҳо майдони тағйирёфтаро мефиристад", async () => {
    const update = vi.fn(() => Promise.resolve(makeActivity({ assigned_to: "user-2" })));
    setup({
      actions: ["update"],
      rowVersion: 11,
      activities: {
        update,
      },
    });
    auth.state = makeCrmAuthState(
      {
        activities: {
          get: () => Promise.resolve(makeActivity()),
          history: () => Promise.resolve(page([])),
          allowedActions: () => Promise.resolve(allowedActions(["update"], 11)),
          update,
        },
        root: {},
      },
      { permissions: PERMISSIONS, me: makeMe() }
    );
    // Рӯйхати аъзоён барои интихоби иҷрокунанда.
    auth.state = makeCrmAuthState(
      {
        activities: {
          get: () => Promise.resolve(makeActivity()),
          history: () => Promise.resolve(page([])),
          allowedActions: () => Promise.resolve(allowedActions(["update"], 11)),
          update,
        },
        root: {
          memberships: () =>
            Promise.resolve(
              page([
                {
                  id: "m-2",
                  user: { id: "user-2", email: "b@e.tj", full_name: "Сино Раҷабов" },
                  status: "active",
                  job_title: "",
                  roles: [],
                  joined_at: null,
                  created_at: "2026-01-01T00:00:00Z",
                },
              ])
            ),
        },
      },
      { permissions: PERMISSIONS, me: makeMe() }
    );

    renderWithLocale(<DetailRoute />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.activities.action.update") })
    );

    const dialog = await screen.findByRole("dialog");
    const assignee = within(dialog).getByLabelText(t("crm.activities.field.assignedTo"));
    await waitFor(() => expect(within(assignee).getByText("Сино Раҷабов")).toBeInTheDocument());
    await userEvent.selectOptions(assignee, "user-2");
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.save") }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    const call = callArgs(update);
    expect(call[1]).toEqual({ assigned_to: "user-2" });
    expect(call[2]).toBe(11);
  });
});

describe("тафсилоти фаъолият: ихтилофи версия", () => {
  it("409 `stale_version` диалоги ихтилофро мекушояд", async () => {
    const cancel = vi.fn(() =>
      Promise.reject(
        new ApiClientError(409, {
          code: "stale_version",
          message: "stale",
          details: null,
          request_id: "req-9",
        })
      )
    );
    setup({ actions: ["cancel"], activities: { cancel } });

    renderWithLocale(<DetailRoute />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.activities.action.cancel") })
    );

    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText(new RegExp(t("crm.activities.field.reason"))),
      "сабаб"
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("crm.activities.dialog.cancelConfirm") })
    );

    await waitFor(() => expect(cancel).toHaveBeenCalled());
    expect(await screen.findByText(t("crm.errors.stale_version"))).toBeInTheDocument();
    expect(screen.getByText("req-9")).toBeInTheDocument();
  });

  it("409-и ДОМЕН диалоги ихтилофи версияро НАМЕКУШОЯД", async () => {
    const cancel = vi.fn(() =>
      Promise.reject(
        new ApiClientError(409, {
          code: "invalid_activity_transition",
          message: "no",
          details: null,
          request_id: "req-8",
        })
      )
    );
    setup({ actions: ["cancel"], activities: { cancel } });

    renderWithLocale(<DetailRoute />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.activities.action.cancel") })
    );

    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText(new RegExp(t("crm.activities.field.reason"))),
      "сабаб"
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("crm.activities.dialog.cancelConfirm") })
    );

    expect(
      await within(dialog).findByText(t("crm.errors.invalid_activity_transition"))
    ).toBeInTheDocument();
    expect(screen.queryByText(t("crm.errors.stale_version"))).toBeNull();
  });
});
