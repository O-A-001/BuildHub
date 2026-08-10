// Воридоти сатрҳои буҷет: файл -> харитаи сутунҳо -> ПЕШНАМОИШ, ва танҳо
// баъд `import-commit/`.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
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
  makeFinanceClient,
  makeImportReport,
  paginated,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../../../../features/finance/planning/__tests__/_support";
import ImportPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const PREVIEW = "/finance/budgets/bud-1/import-preview/";
const COMMIT = "/finance/budgets/bud-1/import-commit/";

const CSV = "cost_code,description,amount\n01,Бетон,85000.00\n";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [ROUTES.budgets]: () => paginated([makeBudget()]),
    [PREVIEW]: () => makeImportReport(),
    [COMMIT]: () => makeImportReport({ committed: true, created: 1 }),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["finance.view", "finance.manage_budget"],
  });
  return http;
}

/** Файли CSV-и санҷишӣ — `File.text()` дар jsdom дастрас аст. */
function csvFile(text = CSV): File {
  return new File([text], "budget.csv", { type: "text/csv" });
}

beforeEach(() => {
  resetNavigation("/finance/projects/prj-1/budget/import");
  setTestParams({ projectId: "prj-1" });
  auth.state = null;
});

describe("дастрасӣ", () => {
  it("бе `finance.manage_budget` воридот пешниҳод намешавад", async () => {
    setup({ permissions: ["finance.view"] });
    renderWithLocale(<ImportPage />);

    expect(await screen.findByText(t("finance.errors.permission_denied"))).toBeInTheDocument();
    expect(screen.getByText("finance.manage_budget")).toBeInTheDocument();
  });
});

describe("се қадами воридот", () => {
  it("то интихоби файл харитаи сутунҳо нест ва тугмаи воридот баста аст", async () => {
    setup({});
    renderWithLocale(<ImportPage />);

    expect(await screen.findByText(t("finance.budgets.importNoFile"))).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("finance.budgets.importPreview") })
    ).not.toBeInTheDocument();
  });

  it("сарлавҳаи файлро ба сутунҳои backend худкор мепайвандад", async () => {
    setup({});
    renderWithLocale(<ImportPage />);

    const input = await screen.findByLabelText(t("finance.budgets.importFile"));
    await userEvent.upload(input, csvFile());

    await waitFor(() => {
      expect(screen.getByText(t("finance.budgets.importMappingTitle"))).toBeInTheDocument();
    });
    const first = screen.getByLabelText(
      `${t("finance.budgets.importColumn")}: cost_code`
    ) as HTMLSelectElement;
    expect(first.value).toBe("cost_code");
  });

  it("«воридот» то ПЕШНАМОИШи бехато баста мемонад", async () => {
    const http = setup({});
    renderWithLocale(<ImportPage />);

    const input = await screen.findByLabelText(t("finance.budgets.importFile"));
    await userEvent.upload(input, csvFile());
    await waitFor(() => {
      expect(screen.getByText(t("finance.budgets.importMappingTitle"))).toBeInTheDocument();
    });

    const commitButton = screen.getByRole("button", { name: t("finance.budgets.importCommit") });
    expect(commitButton).toBeDisabled();

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.budgets.importPreview") })
    );

    await waitFor(() => {
      expect(screen.getByText(t("finance.budgets.importNotCommitted"))).toBeInTheDocument();
    });
    // Пешнамоиш ҲЕҶ сатр наменависад.
    expect(http.last(PREVIEW)?.body).toMatchObject({
      expected_version: 7,
      rows: [{ cost_code: "01", description: "Бетон", amount: "85000.00" }],
    });
    expect(http.last(COMMIT)).toBeUndefined();

    expect(
      screen.getByRole("button", { name: t("finance.budgets.importCommit") })
    ).not.toBeDisabled();
  });

  it("пешнамоиши бо хато воридотро иҷозат намедиҳад ва сатрҳои нодурустро номбар мекунад", async () => {
    setup({
      handlers: {
        [PREVIEW]: () =>
          makeImportReport({
            valid_rows: 0,
            invalid_rows: 1,
            errors: [{ row: 1, field: "cost_code", message: "Коди хароҷот ёфт нашуд: 01" }],
            preview: [],
          }),
      },
    });
    renderWithLocale(<ImportPage />);

    const input = await screen.findByLabelText(t("finance.budgets.importFile"));
    await userEvent.upload(input, csvFile());
    await waitFor(() => {
      expect(screen.getByText(t("finance.budgets.importMappingTitle"))).toBeInTheDocument();
    });
    await userEvent.click(
      screen.getByRole("button", { name: t("finance.budgets.importPreview") })
    );

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: t("finance.budgets.importErrorsTitle") })
      ).toBeInTheDocument();
    });
    expect(screen.getByText("Коди хароҷот ёфт нашуд: 01")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("finance.budgets.importCommit") })).toBeDisabled();
  });

  it("баъди пешнамоиши тоза `import-commit/` бо ҳамон сатрҳо меравад", async () => {
    const http = setup({});
    renderWithLocale(<ImportPage />);

    const input = await screen.findByLabelText(t("finance.budgets.importFile"));
    await userEvent.upload(input, csvFile());
    await waitFor(() => {
      expect(screen.getByText(t("finance.budgets.importMappingTitle"))).toBeInTheDocument();
    });
    await userEvent.click(
      screen.getByRole("button", { name: t("finance.budgets.importPreview") })
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: t("finance.budgets.importCommit") })
      ).not.toBeDisabled();
    });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.budgets.importCommit") })
    );

    await waitFor(() => {
      expect(screen.getByText(t("finance.budgets.importCommitted"))).toBeInTheDocument();
    });
    expect(http.last(COMMIT)?.body).toMatchObject({
      expected_version: 7,
      rows: [{ cost_code: "01" }],
    });
  });
});
