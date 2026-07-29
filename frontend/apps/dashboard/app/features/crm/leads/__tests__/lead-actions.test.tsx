// Тестҳои амалҳои lead.
//
// *** ФАРЗИЯИ АСОСӢ ***
// Ҳеҷ тугма ва ҳеҷ гузариш аз ҳолати lead ҲИСОБ КАРДА НАМЕШАВАД. Ҳамааш аз
// ҷавоби `allowed-actions` меояд. Барои ҳамин тестҳо ҳамон як lead-ро бо
// ҷавобҳои ГУНОГУНИ `allowed-actions` месанҷанд: агар дар код шарти пинҳонии
// домен мебуд, натиҷа тағйир намеёфт ва тест сурх мешуд.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import {
  resetNavigation,
  routerCalls,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  apiError,
  leadAllowedActions,
  leadDetail,
  renderCrm,
  resetCrmCaches,
  setupCrm,
  type RecordedCall,
} from "../../contacts/__tests__/_support";
import { LeadActions } from "../LeadActions";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function findCall(calls: readonly RecordedCall[], path: string): RecordedCall | undefined {
  return [...calls].reverse().find((call) => call.path === path);
}

beforeEach(() => {
  resetNavigation("/crm/leads/l-1");
  resetCrmCaches();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("LeadActions — намоиши тугмаҳо", () => {
  it("бе амалҳои иҷозатдодашуда ҳеҷ тугма нест ва сабаб фаҳмо аст", () => {
    const { auth: state } = setupCrm({ permissions: ["crm_lead.view"] });
    auth.state = state;

    renderCrm(
      <LeadActions
        lead={leadDetail()}
        allowed={leadAllowedActions({ actions: ["view"] })}
        loading={false}
        onChanged={vi.fn()}
      />
    );

    expect(
      screen.queryByRole("button", { name: t("crm.leads.action.assign") })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("crm.leads.action.convert") })
    ).not.toBeInTheDocument();
    expect(screen.getByText(t("crm.permissions.actionUnavailable"))).toBeInTheDocument();
  });

  it("танҳо амалҳои дар ҷавоб буда нишон дода мешаванд", () => {
    const { auth: state } = setupCrm({ permissions: ["crm_lead.view"] });
    auth.state = state;

    renderCrm(
      <LeadActions
        lead={leadDetail()}
        allowed={leadAllowedActions({ actions: ["view", "convert"] })}
        loading={false}
        onChanged={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: t("crm.leads.action.convert") })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("crm.leads.action.assign") })
    ).not.toBeInTheDocument();
  });
});

describe("LeadActions — гузариши ҳолат", () => {
  it("рӯйхати ҳолатҳоро аз `allowed_status_transitions` месозад", async () => {
    const { auth: state } = setupCrm({ permissions: ["crm_lead.view"] });
    auth.state = state;

    renderCrm(
      <LeadActions
        lead={leadDetail()}
        allowed={leadAllowedActions({
          allowed_status_transitions: [
            { to_status: "assigned", requires_reason: false },
            { to_status: "lost", requires_reason: true },
          ],
        })}
        loading={false}
        onChanged={vi.fn()}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: t("crm.leads.action.changeStatus") }));

    const select = await screen.findByLabelText(t("crm.leads.status.target"));
    const options = within(select).getAllByRole("option");
    // Матни ҳолат аз луғат меояд — ҳеҷ коди хом.
    expect(options.map((option) => option.textContent)).toEqual(["Таъиншуда", "Гумшуда"]);
  });

  it("барои гузариши `requires_reason` тугмаи тасдиқ то сабаб баста аст", async () => {
    const { auth: state } = setupCrm({ permissions: ["crm_lead.view"] });
    auth.state = state;

    renderCrm(
      <LeadActions
        lead={leadDetail()}
        allowed={leadAllowedActions({
          allowed_status_transitions: [{ to_status: "lost", requires_reason: true }],
        })}
        loading={false}
        onChanged={vi.fn()}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: t("crm.leads.action.changeStatus") }));

    const dialog = await screen.findByRole("dialog", { name: t("crm.leads.status.dialogTitle") });
    expect(within(dialog).getByRole("button", { name: t("crm.common.confirm") })).toBeDisabled();

    await userEvent.type(within(dialog).getByLabelText(t("crm.common.reason")), "муштарӣ рад кард");
    expect(within(dialog).getByRole("button", { name: t("crm.common.confirm") })).toBeEnabled();
  });

  it("дархостро бо `expected_version`-и ТОЗАИ `allowed-actions` мефиристад", async () => {
    const onChanged = vi.fn();
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        {
          method: "POST",
          path: "/crm/leads/l-1/change-status/",
          respond: () => leadDetail({ status: "assigned", row_version: 6 }),
        },
      ],
    });
    auth.state = state;

    renderCrm(
      <LeadActions
        lead={leadDetail({ row_version: 2 })}
        // Версия дар сервер аллакай пеш рафтааст — маҳз ҳамин рақам бояд равад.
        allowed={leadAllowedActions({
          row_version: 5,
          allowed_status_transitions: [{ to_status: "assigned", requires_reason: false }],
        })}
        loading={false}
        onChanged={onChanged}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: t("crm.leads.action.changeStatus") }));
    const dialog = await screen.findByRole("dialog", { name: t("crm.leads.status.dialogTitle") });
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.confirm") }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(findCall(calls, "/crm/leads/l-1/change-status/")?.body).toMatchObject({
      to_status: "assigned",
      expected_version: 5,
    });
  });

  it("409 `stale_version` диалоги ихтилофро мекушояд", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        {
          method: "POST",
          path: "/crm/leads/l-1/change-status/",
          respond: () => {
            throw apiError(409, "stale_version", { expected: 5, current: 7 });
          },
        },
      ],
    });
    auth.state = state;

    renderCrm(
      <LeadActions
        lead={leadDetail()}
        allowed={leadAllowedActions({
          allowed_status_transitions: [{ to_status: "assigned", requires_reason: false }],
        })}
        loading={false}
        onChanged={vi.fn()}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: t("crm.leads.action.changeStatus") }));
    const dialog = await screen.findByRole("dialog", { name: t("crm.leads.status.dialogTitle") });
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.confirm") }));

    const conflict = await screen.findByRole("dialog", { name: t("crm.errors.title") });
    expect(within(conflict).getByText(t("crm.errors.stale_version"))).toBeInTheDocument();
  });
});

describe("LeadActions — таъинот", () => {
  it("ID-и корбарро мефиристад (рӯйхат бе иҷозат — майдони матнӣ)", async () => {
    const onChanged = vi.fn();
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        { method: "POST", path: "/crm/leads/l-1/assign/", respond: () => leadDetail({ assigned_to: "u-5" }) },
      ],
    });
    auth.state = state;

    renderCrm(
      <LeadActions
        lead={leadDetail()}
        allowed={leadAllowedActions({ actions: ["view", "assign"], row_version: 4 })}
        loading={false}
        onChanged={onChanged}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: t("crm.leads.action.assign") }));
    const dialog = await screen.findByRole("dialog", { name: t("crm.leads.assign.dialogTitle") });

    // `memberships` дар setup рад мешавад -> компонент ба майдони матнӣ мегузарад.
    const field = await within(dialog).findByLabelText(t("crm.leads.assign.user"));
    await userEvent.type(field, "u-5");
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.assign") }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(findCall(calls, "/crm/leads/l-1/assign/")?.body).toMatchObject({
      assigned_to: "u-5",
      expected_version: 4,
    });
  });
});

describe("LeadActions — конверсия", () => {
  it("deal месозад ва ба саҳифаи он мегузарад", async () => {
    const onChanged = vi.fn();
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        {
          method: "POST",
          path: "/crm/leads/l-1/convert/",
          respond: () => ({
            created: true,
            lead: leadDetail({ status: "converted" }),
            opportunity: { id: "o-1", title: "Deal", status: "open" },
          }),
        },
      ],
    });
    auth.state = state;

    renderCrm(
      <LeadActions
        lead={leadDetail({ status: "qualified" })}
        allowed={leadAllowedActions({ actions: ["view", "convert"], row_version: 3 })}
        loading={false}
        onChanged={onChanged}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: t("crm.leads.action.convert") }));
    const dialog = await screen.findByRole("dialog", { name: t("crm.leads.convert.dialogTitle") });
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.leads.convert.submit") }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(findCall(calls, "/crm/leads/l-1/convert/")?.body).toMatchObject({ expected_version: 3 });
    await waitFor(() =>
      expect(routerCalls().some((call) => call.url === "/crm/opportunities/o-1")).toBe(true)
    );
  });
});

describe("LeadActions — аз нав кушодан", () => {
  it("бе сабаб тугма баста аст ва сабаб ба сервер меравад", async () => {
    const onChanged = vi.fn();
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [{ method: "POST", path: "/crm/leads/l-1/reopen/", respond: () => leadDetail({ status: "new" }) }],
    });
    auth.state = state;

    renderCrm(
      <LeadActions
        lead={leadDetail({ status: "lost" })}
        allowed={leadAllowedActions({ actions: ["view", "reopen"], row_version: 8 })}
        loading={false}
        onChanged={onChanged}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: t("crm.leads.action.reopen") }));
    const dialog = await screen.findByRole("dialog", { name: t("crm.leads.reopen.dialogTitle") });

    expect(within(dialog).getByRole("button", { name: t("crm.leads.action.reopen") })).toBeDisabled();

    await userEvent.type(within(dialog).getByLabelText(t("crm.common.reason")), "муштарӣ баргашт");
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.leads.action.reopen") }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(findCall(calls, "/crm/leads/l-1/reopen/")?.body).toMatchObject({
      reason: "муштарӣ баргашт",
      expected_version: 8,
    });
  });
});
