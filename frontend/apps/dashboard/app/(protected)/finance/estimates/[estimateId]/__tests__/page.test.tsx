// Тафсилоти смета: ҷамъи СЕРВЕР, муқоисаи ду версия ва «сохтани буҷети draft»,
// ки ба ҲУҶҶАТИ ДИГАР мебарад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
  setTestParams,
} from "../../../../../components/__tests__/_harness/nextNavigation";
import {
  makeAuthState,
  type ClientStub,
} from "../../../../../components/__tests__/_harness/stubs";
import {
  ROUTES,
  makeBudget,
  makeComparison,
  makeEstimate,
  makeFinanceClient,
  paginated,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../../features/finance/planning/__tests__/_support";
import EstimatePage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const DETAIL = "/finance/estimates/est-1/";
const DRAFT = "/finance/estimates/est-1/create-budget-draft/";
const COMPARE = "/finance/estimates/est-1/compare/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [DETAIL]: () => makeEstimate(),
    [ROUTES.estimates]: () => paginated([makeEstimate(), makeEstimate({ id: "est-2", version: 2 })]),
    [COMPARE]: () => makeComparison(),
    [DRAFT]: () => makeBudget({ id: "bud-9", project: "prj-1" }),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["finance.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/estimates/est-1");
  setTestParams({ estimateId: "est-1" });
  auth.state = null;
});

describe("тафсилот", () => {
  it("ҷамъи серверро нишон медиҳад ва сатрҳоро ҷамъ намекунад", async () => {
    setup({});
    renderWithLocale(<EstimatePage />);

    expect(await screen.findByRole("heading", { level: 1, name: "EST-0001" })).toBeInTheDocument();
    // `total` = 10 200.00 -и сервер; сатр 250 × 40 × 1.02 аст, вале мо онро
    // ҳисоб намекунем — `data-raw` маҳз сатри серверро нигоҳ медорад.
    expect(document.querySelector('[data-raw="10200.00"]')).not.toBeNull();
  });

  it("404 ҳолати «ёфт нашуд» бо истинод ба рӯйхат медиҳад", async () => {
    setup({
      handlers: {
        [DETAIL]: () => {
          throw new ApiClientError(404, {
            code: "estimate_not_found",
            message: "missing",
            details: null,
            request_id: "req-404",
          });
        },
      },
    });
    renderWithLocale(<EstimatePage />);

    expect(await screen.findByText(t("finance.common.notFound"))).toBeInTheDocument();
    expect(screen.getByText("req-404")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("finance.common.retry") })
    ).not.toBeInTheDocument();
  });
});

describe("муқоисаи ду версия", () => {
  it("то интихоби версияи дуюм дархости `compare/` намеравад", async () => {
    const http = setup({});
    renderWithLocale(<EstimatePage />);

    await screen.findByRole("heading", { level: 1, name: "EST-0001" });
    expect(http.requests.some((request) => request.path === COMPARE)).toBe(false);
  });

  it("тафовути серверро бо `?other=` мегирад", async () => {
    const http = setup({});
    renderWithLocale(<EstimatePage />);

    await screen.findByRole("heading", { level: 1, name: "EST-0001" });

    // Рӯйхати версияҳо дархости ҶУДО дорад ва пас аз сарлавҳа меояд. Бе ин
    // интизорӣ тест ба ТАРТИБИ microtask вобаста мешуд: `selectOptions` ба
    // `<select>`-и ҳанӯз холӣ мерасид ва «Value "est-2" not found in options»
    // медод. Интизории ошкори худи ОПЦИЯ ин вобастагиро мебандад.
    const compare = screen.getByLabelText(t("finance.estimates.compareSelect"));
    await waitFor(() => {
      // Интизорӣ ба ҚИМАТИ опция мебандад, на ба матни он: матн аз луғат меояд
      // ва тағйири ибора набояд ин тестро бишканад.
      expect(compare.querySelector('option[value="est-2"]')).not.toBeNull();
    });
    await userEvent.selectOptions(compare, "est-2");

    await waitFor(() => {
      expect(http.last(COMPARE)).toBeDefined();
    });
    expect(http.last(COMPARE)?.params).toMatchObject({ other: "est-2" });
    expect(await screen.findByText(t("finance.compareRowStatus.changed"))).toBeInTheDocument();
  });
});

describe("сохтани буҷети draft", () => {
  it("бе `manage_budget` тугма нест", async () => {
    setup({ permissions: ["finance.view", "finance.manage_estimate"] });
    renderWithLocale(<EstimatePage />);

    await screen.findByRole("heading", { level: 1, name: "EST-0001" });
    expect(
      screen.queryByRole("button", { name: t("finance.estimates.budgetDraftTitle") })
    ).not.toBeInTheDocument();
  });

  it("бо `manage_budget` буҷети draft месозад ва ба саҳифаи он мегузарад", async () => {
    const http = setup({ permissions: ["finance.view", "finance.manage_budget"] });
    renderWithLocale(<EstimatePage />);

    await screen.findByRole("heading", { level: 1, name: "EST-0001" });
    await userEvent.click(
      screen.getByRole("button", { name: t("finance.estimates.budgetDraftTitle") })
    );

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(t("finance.estimates.budgetDraftHint"))).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("finance.estimates.budgetDraftTitle") })
    );

    await waitFor(() => {
      expect(http.last(DRAFT)).toBeDefined();
    });
    expect(http.last(DRAFT)?.body).toMatchObject({ expected_version: 9 });

    // Ҷавоб ҲУҶҶАТИ ДИГАР аст — навигатсия ба буҷети ҳамон лоиҳа меравад.
    await waitFor(() => {
      expect(currentUrl()).toBe("/finance/projects/prj-1/budget");
    });
  });
});
