// Муқоисаи ду версияи буҷет: рӯйхати версияҳо, интихоби ду версия ва
// ҲОЛАТИ САТР бе ҳисоби пулӣ дар браузер.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../../../../components/__tests__/_harness/nextNavigation";
import {
  makeAuthState,
  type ClientStub,
} from "../../../../../../../components/__tests__/_harness/stubs";
import {
  ROUTES,
  makeBudget,
  makeBudgetLine,
  makeCostCodeNode,
  makeFinanceClient,
  paginated,
  type RecordedRequest,
  type TestFinanceHttp,
} from "../../../../../../../features/finance/planning/__tests__/_support";
import VersionsPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const V1 = makeBudget({ id: "bud-1", version: 1, status: "superseded", total_budget: "85000.00" });
const V2 = makeBudget({ id: "bud-2", version: 2, status: "approved", total_budget: "91000.00" });

/** Сатрҳо аз рӯи `?budget=` — ҳамон филтре, ки саҳифа мефиристад. */
function linesFor(request: RecordedRequest): unknown {
  const budget = request.params?.budget;
  if (budget === "bud-1") {
    return paginated([
      makeBudgetLine({ id: "bl-1", budget: "bud-1", cost_code: "cc-1", amount: "85000.00" }),
    ]);
  }
  return paginated([
    makeBudgetLine({ id: "bl-2", budget: "bud-2", cost_code: "cc-1", amount: "91000.00" }),
    makeBudgetLine({ id: "bl-3", budget: "bud-2", cost_code: "cc-2", amount: "1000.00" }),
  ]);
}

function setup(): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [ROUTES.budgets]: () => paginated([V2, V1]),
    [ROUTES.budgetLines]: linesFor,
    [ROUTES.costCodeTree]: () => [
      makeCostCodeNode({ id: "cc-1", code: "01", name: "Корҳои сохтмонӣ" }),
      makeCostCodeNode({ id: "cc-2", code: "02", name: "Корҳои барқӣ" }),
    ],
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["finance.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/projects/prj-1/budget/versions");
  setTestParams({ projectId: "prj-1" });
  auth.state = null;
});

describe("рӯйхати версияҳо", () => {
  it("ҳамаи версияҳоро бо ҷамъи серверии ҳар кадом нишон медиҳад", async () => {
    const http = setup();
    renderWithLocale(<VersionsPage />);

    expect(await screen.findByText("v2")).toBeInTheDocument();
    expect(screen.getByText("v1")).toBeInTheDocument();
    expect(http.last(ROUTES.budgets)?.params).toMatchObject({
      project: "prj-1",
      ordering: "-version",
    });
    expect(document.querySelector('[data-raw="91000.00"]')).not.toBeNull();
  });

  it("то интихоби ду версия ҳеҷ дархости сатр намеравад", async () => {
    const http = setup();
    renderWithLocale(<VersionsPage />);

    await screen.findByText("v2");
    expect(screen.getByText(t("finance.budgets.compareSelectTwo"))).toBeInTheDocument();
    expect(http.requests.some((request) => request.path === ROUTES.budgetLines)).toBe(false);
  });
});

describe("муқоиса", () => {
  it("ду версияро ҷуфт мекунад ва ҳолати сатрро аз МУҚОИСАИ САТРӢ мегирад", async () => {
    setup();
    renderWithLocale(<VersionsPage />);

    await screen.findByText("v2");
    await userEvent.selectOptions(
      screen.getByLabelText(t("finance.budgets.compareFirst")),
      "bud-1"
    );
    await userEvent.selectOptions(
      screen.getByLabelText(t("finance.budgets.compareSecond")),
      "bud-2"
    );

    await waitFor(() => {
      expect(screen.getByText(t("finance.budgets.compareNoDelta"))).toBeInTheDocument();
    });

    // `cc-1`: 85 000 -> 91 000 = `changed`; `cc-2` танҳо дар v2 = `added`.
    const changed = screen.getByText("01 — Корҳои сохтмонӣ").closest("tr") as HTMLElement;
    expect(
      within(changed).getByText(t("finance.compareRowStatus.changed"))
    ).toBeInTheDocument();

    const added = screen.getByText("02 — Корҳои барқӣ").closest("tr") as HTMLElement;
    expect(within(added).getByText(t("finance.compareRowStatus.added"))).toBeInTheDocument();

    // Ҳарду сутун рақами ХОМи сервер мемонанд — фарқ ҳисоб намешавад.
    expect(within(changed).getAllByText(/85 000,00|91 000,00/)).toHaveLength(2);
  });
});
