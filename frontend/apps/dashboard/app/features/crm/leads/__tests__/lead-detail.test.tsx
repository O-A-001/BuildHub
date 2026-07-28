// Тестҳои саҳифаи тафсилоти lead.
//
// Санҷида мешавад:
//   1. саҳифа `allowed-actions`-ро ВОҚЕАН мепурсад ва тугмаҳоро аз он месозад;
//   2. пас аз амали муваффақ `allowed-actions` АЗ НАВ гирифта мешавад —
//      вагарна `row_version` кӯҳна мемонд ва амали дуюм 409 мегирифт;
//   3. tab-и таърих сатрҳои ВОҚЕИИ `/history/`-ро нишон медиҳад;
//   4. 404 ҳамчун ҳолати фаҳмо коркард мешавад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  apiError,
  leadAllowedActions,
  leadDetail,
  page,
  renderCrm,
  resetCrmCaches,
  setupCrm,
  type RecordedCall,
} from "../../contacts/__tests__/_support";
import LeadDetailPage from "../../../../(protected)/crm/leads/[leadId]/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function countCalls(calls: readonly RecordedCall[], path: string): number {
  return calls.filter((call) => call.path === path).length;
}

beforeEach(() => {
  resetNavigation("/crm/leads/l-1");
  setTestParams({ leadId: "l-1" });
  resetCrmCaches();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("Саҳифаи тафсилоти lead", () => {
  it("тугмаҳоро аз `allowed-actions` месозад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        { method: "GET", path: "/crm/leads/l-1/", respond: () => leadDetail() },
        {
          method: "GET",
          path: "/crm/leads/l-1/allowed-actions/",
          respond: () => leadAllowedActions({ actions: ["view", "convert"] }),
        },
      ],
    });
    auth.state = state;

    renderCrm(<LeadDetailPage />);

    expect(await screen.findByRole("heading", { name: "Хонаи семоҳа" })).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: t("crm.leads.action.convert") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("crm.leads.action.reopen") })
    ).not.toBeInTheDocument();
  });

  it("пас аз гузариши ҳолат `allowed-actions`-ро аз нав мегирад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        { method: "GET", path: "/crm/leads/l-1/", respond: () => leadDetail() },
        {
          method: "GET",
          path: "/crm/leads/l-1/allowed-actions/",
          respond: () =>
            leadAllowedActions({
              allowed_status_transitions: [{ to_status: "assigned", requires_reason: false }],
            }),
        },
        {
          method: "POST",
          path: "/crm/leads/l-1/change-status/",
          respond: () => leadDetail({ status: "assigned", row_version: 3 }),
        },
      ],
    });
    auth.state = state;

    renderCrm(<LeadDetailPage />);
    await screen.findByRole("heading", { name: "Хонаи семоҳа" });

    const before = countCalls(calls, "/crm/leads/l-1/allowed-actions/");

    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.leads.action.changeStatus") })
    );
    const dialog = await screen.findByRole("dialog", { name: t("crm.leads.status.dialogTitle") });
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.confirm") }));

    await waitFor(() =>
      expect(countCalls(calls, "/crm/leads/l-1/allowed-actions/")).toBeGreaterThan(before)
    );
  });

  it("tab-и таърих сатрҳои ВОҚЕИИ `/history/`-ро нишон медиҳад", async () => {
    resetNavigation("/crm/leads/l-1?tab=history");
    setTestParams({ leadId: "l-1" });

    const { auth: state } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        { method: "GET", path: "/crm/leads/l-1/", respond: () => leadDetail() },
        {
          method: "GET",
          path: "/crm/leads/l-1/allowed-actions/",
          respond: () => leadAllowedActions(),
        },
        {
          method: "GET",
          path: "/crm/leads/l-1/history/",
          respond: () =>
            page([
              {
                id: "h-1",
                lead: "l-1",
                from_status: "",
                to_status: "new",
                reason: "",
                source: "api",
                metadata: {},
                actor_role: "owner",
                version_before: null,
                version_after: 1,
                changed_by: null,
                created_at: "2026-05-01T10:00:00Z",
              },
            ]),
        },
      ],
    });
    auth.state = state;

    renderCrm(<LeadDetailPage />);

    // Сатри АВВАЛ `from_status`-и холӣ дорад — матни «Сохтани lead» ба ҷои
    // катаки холӣ нишон дода мешавад.
    expect(await screen.findByText(t("crm.leads.history.initial"))).toBeInTheDocument();
  });

  it("404-ро ҳамчун «ёфт нашуд» нишон медиҳад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [
        {
          method: "GET",
          path: "/crm/leads/l-1/",
          respond: () => {
            throw apiError(404, "not_found");
          },
        },
        {
          method: "GET",
          path: "/crm/leads/l-1/allowed-actions/",
          respond: () => {
            throw apiError(404, "not_found");
          },
        },
      ],
    });
    auth.state = state;

    renderCrm(<LeadDetailPage />);

    expect(await screen.findByText(t("crm.leads.notFound"))).toBeInTheDocument();
  });
});
