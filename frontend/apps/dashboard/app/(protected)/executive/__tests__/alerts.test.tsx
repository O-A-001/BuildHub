// Тестҳои саҳифаҳои ОГОҲӢ ва QУТТИИ КОРӢ (Phase 10.6).
//
// Мавзӯи ин файл ПАНҶ дарвозаи домен аст:
//   1. `dismiss` бе сабаб УМУМАН фиристода намешавад (§: 422-и домен);
//   2. `resolve`-и такрорӣ (409) паёми ФАҲМО медиҳад, на «Хатогӣ»;
//   3. банди бе манбаъ тугмаи ҒАЙРИФАЪОЛ мегирад — ҳеҷ огоҳии «мурда» (§132);
//   4. метрикаи қоида ТАНҲО аз рӯйхати сафед интихоб мешавад (§111);
//   5. Inbox шаш бахш бо шумора ва пайванди манбаъ дорад (§66, §68).

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  ALERT_ROUTES,
  apiError,
  makeAlert,
  makeAlertMetric,
  makeAlertRule,
  makeEvaluateResult,
  makeExecutiveClient,
  makeInbox,
  makeInboxEntry,
  paginated,
  type RouteHandler,
  type TestExecutiveHttp,
} from "../../../features/executive/inbox/__tests__/_support";
import ExecutiveAlertsPage from "../alerts/page";
import ExecutiveAlertRulesPage from "../alerts/rules/page";
import ExecutiveInboxPage from "../inbox/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

const VIEW_ONLY = ["executive.view"];
const MANAGE = ["executive.view", "executive.manage_alerts"];

function setup(
  handlers: Record<string, RouteHandler>,
  permissions: readonly string[]
): TestExecutiveHttp {
  const { client, http } = makeExecutiveClient(handlers);
  auth.state = makeAuthState({ client: client as unknown as ClientStub, permissions });
  return http;
}

beforeEach(() => {
  auth.state = null;
});

// =============================================================================
describe("рӯйхати огоҳиномаҳо (§132)", () => {
  beforeEach(() => resetNavigation("/executive/alerts"));

  const listOf = (...alerts: ReturnType<typeof makeAlert>[]): Record<string, RouteHandler> => ({
    [ALERT_ROUTES.alerts]: () => paginated(alerts),
  });

  it("бе `executive.manage_alerts` ҳеҷ амал нест", async () => {
    setup(listOf(makeAlert()), VIEW_ONLY);
    renderWithLocale(<ExecutiveAlertsPage />);

    await screen.findByRole("link", { name: tg("executive.alerts.openSource") });
    expect(
      screen.queryByRole("button", { name: tg("executive.alerts.action.dismiss") })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: tg("executive.alerts.action.resolve") })
    ).not.toBeInTheDocument();
  });

  it("`title_key`-и ҳалнашуда ба номи фаҳмо меафтад, на ба коди хом", async () => {
    setup(listOf(makeAlert()), VIEW_ONLY);
    renderWithLocale(<ExecutiveAlertsPage />);

    expect(await screen.findByText(tg("executive.alerts.untitled"))).toBeInTheDocument();
    expect(
      screen.queryByText("executive.alert.rule.schedule_delay")
    ).not.toBeInTheDocument();
    // §127: ҳолати хом низ ба матн намерасад.
    expect(screen.queryByText("open")).not.toBeInTheDocument();
    // `getAllByText`: ҳамон матн дар `<option>`-и филтр низ ҳаст.
    expect(screen.getAllByText(tg("executive.alertStatus.open")).length).toBeGreaterThan(0);
  });

  it("банди бе манбаи шинос тугмаи ҒАЙРИФАЪОЛ мегирад", async () => {
    setup(
      listOf(
        makeAlert({
          id: "alert-2",
          source_type: "",
          source_id: "",
          source_link: { type: "", id: "" },
        })
      ),
      VIEW_ONLY
    );
    renderWithLocale(<ExecutiveAlertsPage />);

    const button = await screen.findByRole("button", {
      name: tg("executive.alerts.sourceMissing"),
    });
    expect(button).toBeDisabled();
    expect(
      screen.queryByRole("link", { name: tg("executive.alerts.openSource") })
    ).not.toBeInTheDocument();
  });

  it("`dismiss` бе сабаб фиристода намешавад", async () => {
    const http = setup(
      { ...listOf(makeAlert()), [ALERT_ROUTES.dismiss("alert-1")]: () => makeAlert() },
      MANAGE
    );
    renderWithLocale(<ExecutiveAlertsPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("executive.alerts.action.dismiss") })
    );

    const dialog = screen.getByRole("dialog", { name: tg("executive.alerts.dismissTitle") });
    const confirm = within(dialog).getByRole("button", { name: tg("executive.alerts.confirm") });
    expect(confirm).toBeDisabled();
    await userEvent.click(confirm);
    expect(http.last(ALERT_ROUTES.dismiss("alert-1"))).toBeUndefined();

    await userEvent.type(
      within(dialog).getByLabelText(tg("executive.alerts.field.reason")),
      "Мушкил бартараф шуд"
    );
    await userEvent.click(confirm);

    expect(http.last(ALERT_ROUTES.dismiss("alert-1"))?.body).toEqual({
      reason: "Мушкил бартараф шуд",
    });
  });

  it("`resolve`-и такрорӣ (409) паёми ФАҲМО медиҳад", async () => {
    setup(
      {
        ...listOf(makeAlert({ status: "in_progress" })),
        [ALERT_ROUTES.resolve("alert-1")]: () => {
          throw apiError(409, "alert_already_resolved");
        },
      },
      MANAGE
    );
    renderWithLocale(<ExecutiveAlertsPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("executive.alerts.action.resolve") })
    );
    await userEvent.click(
      screen.getByRole("button", { name: tg("executive.alerts.confirm") })
    );

    expect(await screen.findByText(tg("executive.alerts.alreadyResolved"))).toBeInTheDocument();
  });
});

// =============================================================================
describe("қоидаҳои огоҳинома (§111)", () => {
  beforeEach(() => resetNavigation("/executive/alerts/rules"));

  const HANDLERS: Record<string, RouteHandler> = {
    [ALERT_ROUTES.metrics]: () => [
      makeAlertMetric(),
      makeAlertMetric({
        code: "finance.vac",
        name_key: "executive.alert.metric.finance.vac",
        category: "finance",
        unit: "currency",
        permission: "executive.view_financial",
        higher_is_worse: false,
      }),
    ],
    [ALERT_ROUTES.rules]: () => paginated([makeAlertRule()]),
  };

  it("метрика ТАНҲО `<select>`-и рӯйхати сафед аст", async () => {
    setup(HANDLERS, MANAGE);
    renderWithLocale(<ExecutiveAlertRulesPage />);

    const select = await screen.findByLabelText(tg("executive.alerts.ruleMetric"));
    expect(select.tagName).toBe("SELECT");

    const options = within(select as HTMLSelectElement)
      .getAllByRole("option")
      .map((option) => (option as HTMLOptionElement).value);
    // Холӣ + маҳз ду коди реестр; ҳеҷ роҳи вуруди метрикаи ихтироъшуда нест.
    expect(options).toEqual(["", "schedule.delay_days", "finance.vac"]);
    // Ҳамон ном дар ҷадвали қоидаҳо низ меояд — ду ҷо, як манбаъ (`name_key`).
    expect(
      screen.getAllByText(tg("executive.alert.metric.schedule.delay_days")).length
    ).toBeGreaterThan(0);
  });

  it("қоидаи нав бо метрикаи реестр ва оператори enum фиристода мешавад", async () => {
    const http = setup(HANDLERS, MANAGE);
    renderWithLocale(<ExecutiveAlertRulesPage />);

    await screen.findByLabelText(tg("executive.alerts.ruleMetric"));
    await userEvent.type(screen.getByLabelText(tg("executive.alerts.ruleCode")), "delay_rule");
    await userEvent.type(screen.getByLabelText(tg("executive.alerts.ruleName")), "Таъхир");
    await userEvent.selectOptions(
      screen.getByLabelText(tg("executive.alerts.ruleMetric")),
      "finance.vac"
    );
    await userEvent.type(screen.getByLabelText(tg("executive.alerts.ruleThreshold")), "14");
    await userEvent.click(screen.getByRole("button", { name: tg("executive.common.action.save") }));

    // `last()` не: пас аз сохтан рӯйхат аз нав бор мешавад ва охирин дархост
    // ба ҳамон роҳ `getList` мебошад.
    const posted = http.requests.find(
      (request) => request.path === ALERT_ROUTES.rules && request.method === "post"
    );
    expect(posted).toBeDefined();
    expect(posted?.body).toMatchObject({
      code: "delay_rule",
      metric: "finance.vac",
      operator: "gt",
      threshold: "14",
      auto_resolve: true,
      cooldown_hours: 0,
    });
  });

  it("«Ҳозир арзёбӣ кун» ба `alerts/evaluate/` меравад ва натиҷаро мехонад", async () => {
    const http = setup(
      { ...HANDLERS, [ALERT_ROUTES.evaluate]: () => makeEvaluateResult() },
      MANAGE
    );
    renderWithLocale(<ExecutiveAlertRulesPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("executive.alerts.action.evaluate") })
    );

    expect(http.last(ALERT_ROUTES.evaluate)?.method).toBe("post");
    expect(await screen.findByRole("status")).toHaveTextContent(
      tg("executive.alerts.evaluateCreated")
    );
  });

  it("бе `executive.manage_alerts` форма ва арзёбӣ нестанд", async () => {
    setup(HANDLERS, VIEW_ONLY);
    renderWithLocale(<ExecutiveAlertRulesPage />);

    await screen.findByRole("table", { name: tg("executive.alerts.rulesTitle") });
    expect(
      screen.queryByLabelText(tg("executive.alerts.ruleMetric"))
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: tg("executive.alerts.action.evaluate") })
    ).not.toBeInTheDocument();
  });
});

// =============================================================================
describe("Management Inbox (§66, §68)", () => {
  beforeEach(() => resetNavigation("/executive/inbox"));

  it("шаш бахшро бо шумора нишон медиҳад ва бахши холӣ низ мемонад", async () => {
    setup(
      {
        [ALERT_ROUTES.inbox]: () =>
          makeInbox({ critical: [makeInboxEntry(), makeInboxEntry({ id: "alert-2" })] }),
      },
      VIEW_ONLY
    );
    renderWithLocale(<ExecutiveInboxPage />);

    const tablist = await screen.findByRole("tablist", {
      name: tg("executive.inbox.sectionsLabel"),
    });
    expect(within(tablist).getAllByRole("tab")).toHaveLength(6);
    expect(
      within(tablist).getByRole("tab", { name: `${tg("executive.inboxSection.critical")} (2)` })
    ).toBeInTheDocument();
    expect(
      within(tablist).getByRole("tab", { name: `${tg("executive.inboxSection.resolved")} (0)` })
    ).toBeInTheDocument();
  });

  it("банди тасдиқ рақам ва маблағро нишон медиҳад (§68)", async () => {
    setup(
      {
        [ALERT_ROUTES.inbox]: () =>
          makeInbox({
            awaiting_my_decision: [
              makeInboxEntry({
                kind: "approval",
                id: "po-1",
                title_key: "executive.inbox.approval.PO",
                severity: "warning",
                category: "compliance",
                status: "submitted",
                number: "PO-2026-001",
                amount: "125000.00",
                currency: "TJS",
                step_sequence: 1,
                source_link: {
                  type: "purchase_order",
                  id: "po-1",
                  url: "/procurement/orders/po-1",
                },
              }),
            ],
          }),
      },
      VIEW_ONLY
    );
    renderWithLocale(<ExecutiveInboxPage />);

    const tab = await screen.findByRole("tab", {
      name: `${tg("executive.inboxSection.awaiting_my_decision")} (1)`,
    });
    await userEvent.click(tab);

    expect(await screen.findByText(tg("executive.inbox.approval.PO"))).toBeInTheDocument();
    expect(screen.getByText(/PO-2026-001/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: tg("executive.inbox.open") })).toHaveAttribute(
      "href",
      "/procurement/orders/po-1"
    );
  });

  it("банди бе `source_link.url` тугмаи ҒАЙРИФАЪОЛ мегирад (§132)", async () => {
    setup(
      {
        [ALERT_ROUTES.inbox]: () =>
          makeInbox({
            critical: [
              makeInboxEntry({ source_link: { type: "mystery", id: "x", url: "" } }),
            ],
          }),
      },
      VIEW_ONLY
    );
    renderWithLocale(<ExecutiveInboxPage />);

    const button = await screen.findByRole("button", {
      name: tg("executive.inbox.sourceMissing"),
    });
    expect(button).toBeDisabled();
  });
});
