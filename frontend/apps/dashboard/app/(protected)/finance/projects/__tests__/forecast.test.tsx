// Тестҳои `/finance/projects/[projectId]/forecast`: чор усули ETC,
// `VAC`-и манфӣ ва қарордоди `expected_version`-и «ҳанӯз нест».

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  apiError,
  makeFinanceClient,
  makeForecastCalculation,
  makeForecastDetail,
  makeForecastSetting,
  makeSnapshot,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../features/finance/insights/__tests__/_support";
import FinanceForecastPage from "../[projectId]/forecast/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
} = {}): TestFinanceHttp {
  const handlers: Record<string, RouteHandler> = {
    [PATHS.forecast("prj-1")]: () => makeForecastDetail(),
    [PATHS.snapshots("prj-1")]: () => [makeSnapshot()],
    ...options.handlers,
  };
  const { client, http } = makeFinanceClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["finance.view", "finance.manage_forecast"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/projects/prj-1/forecast");
  setTestParams({ projectId: "prj-1" });
  auth.state = null;
});

describe("рақамҳои ҳисоб", () => {
  it("ETC, EAC ва VAC АЙНАН аз сервер меоянд", async () => {
    setup();
    renderWithLocale(<FinanceForecastPage />);

    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });
    expect(screen.getAllByText("700000.00").length).toBeGreaterThan(0); // ETC
    expect(screen.getAllByText("1150000.00").length).toBeGreaterThan(0); // EAC
    expect(screen.getAllByText("-50000.00").length).toBeGreaterThan(0); // VAC
  });

  it("`VAC`-и манфӣ огоҳии МАТНӢ мегирад", async () => {
    setup();
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });

    expect(screen.getByText(t("finance.insights.vacNegative"))).toBeInTheDocument();
  });

  it("`VAC`-и мусбат огоҳӣ намедиҳад", async () => {
    setup({
      handlers: {
        [PATHS.forecast("prj-1")]: () =>
          makeForecastDetail({ calculation: makeForecastCalculation({ vac: "25000.00" }) }),
      },
    });
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });

    expect(screen.queryByText(t("finance.insights.vacNegative"))).toBeNull();
  });

  it("`accrual` ҳаст, вале ошкоро гуфта мешавад, ки ба EAC дохил НЕСТ", async () => {
    setup();
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });

    expect(screen.getByText(t("finance.forecast.accrualNotInEac"))).toBeInTheDocument();
    expect(screen.getAllByText(t("finance.common.term.noGrandTotal")).length).toBeGreaterThan(0);
  });

  it("усули ВОҚЕАН истифодашуда алоҳида нишон дода мешавад", async () => {
    setup({
      handlers: {
        [PATHS.forecast("prj-1")]: () =>
          makeForecastDetail({
            calculation: makeForecastCalculation({
              etc_method: "progress_based",
              effective_etc_method: "budget_remaining",
            }),
          }),
      },
    });
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });

    // Сервер ба усули дигар гузашт — корбар бояд инро бубинад.
    expect(
      screen.getByText(
        `${t("finance.forecast.effectiveMethod")}: ${t("finance.etcMethod.budget_remaining")}`
      )
    ).toBeInTheDocument();
  });

  it("`progress: null` аз сифр фарқ мекунад", async () => {
    setup({
      handlers: {
        [PATHS.forecast("prj-1")]: () =>
          makeForecastDetail({ calculation: makeForecastCalculation({ progress: null }) }),
      },
    });
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });

    expect(screen.getByText(t("finance.forecast.progressUnknown"))).toBeInTheDocument();
  });

  it("`progress` барои НАМОИШ ба фоиз табдил меёбад", async () => {
    setup();
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });

    expect(screen.getByText("45.0%")).toBeInTheDocument();
  });
});

describe("чор усули ETC", () => {
  it("ҳар чор усул дар интихобгар ҳаст", async () => {
    setup();
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });

    const select = screen.getByLabelText(new RegExp(t("finance.forecast.method")));
    const values = [...select.querySelectorAll("option")].map((option) => option.value);
    expect(values).toEqual([
      "manual",
      "remaining_commitment",
      "budget_remaining",
      "progress_based",
    ]);
  });

  it("усули «дастӣ» сабабро ҲАТМӢ мекунад", async () => {
    setup();
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });

    fireEvent.change(screen.getByLabelText(new RegExp(t("finance.forecast.method"))), {
      target: { value: "manual" },
    });

    expect(
      await screen.findByLabelText(new RegExp(t("finance.forecast.manualReason")))
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("finance.common.action.save") })).toBeDisabled();

    fireEvent.change(screen.getByLabelText(new RegExp(t("finance.forecast.manualReason"))), {
      target: { value: "Нархи семент боло рафт" },
    });
    expect(screen.getByRole("button", { name: t("finance.common.action.save") })).toBeEnabled();
  });

  it("усулҳои дигар майдони сабабро талаб намекунанд", async () => {
    setup();
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });

    fireEvent.change(screen.getByLabelText(new RegExp(t("finance.forecast.method"))), {
      target: { value: "remaining_commitment" },
    });
    expect(screen.queryByLabelText(new RegExp(t("finance.forecast.manualReason")))).toBeNull();
    expect(screen.getByRole("button", { name: t("finance.common.action.save") })).toBeEnabled();
  });

  it("нигоҳдорӣ усул ва версияи ҶОРИРО мефиристад", async () => {
    const http = setup({
      handlers: {
        [PATHS.forecast("prj-1")]: (request) =>
          request.method === "post"
            ? makeForecastDetail({
                forecast: makeForecastSetting({ etc_method: "progress_based", row_version: 4 }),
              })
            : makeForecastDetail({ forecast: makeForecastSetting({ row_version: 3 }) }),
      },
    });
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });

    fireEvent.change(screen.getByLabelText(new RegExp(t("finance.forecast.method"))), {
      target: { value: "progress_based" },
    });
    fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.save") }));

    await screen.findByText(t("finance.etcMethod.progress_based"));
    expect(http.last(PATHS.forecast("prj-1"))?.body).toEqual({
      etc_method: "progress_based",
      expected_version: 3,
    });
  });

  it("лоиҳаи БЕ танзим `expected_version` умуман намефиристад", async () => {
    // Аввалин `POST` сатр насохта version надорад — «ҳанӯз нест» ОШКОРО аст.
    const http = setup({
      handlers: {
        [PATHS.forecast("prj-1")]: (request) =>
          request.method === "post"
            ? makeForecastDetail()
            : makeForecastDetail({ forecast: null }),
      },
    });
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });

    expect(screen.getByText(t("finance.forecast.emptyTitle"))).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(new RegExp(t("finance.forecast.method"))), {
      target: { value: "remaining_commitment" },
    });
    fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.save") }));

    // Матни усул дар ду ҷо такрор мешавад (интихобгар ва корти рақам),
    // бинобар ин интизорӣ ба худи ДАРХОСТ баста мешавад, на ба матн.
    await waitFor(() => {
      expect(http.last(PATHS.forecast("prj-1"))?.method).toBe("post");
    });
    const body = http.last(PATHS.forecast("prj-1"))?.body as Record<string, unknown>;
    expect(body).toEqual({ etc_method: "remaining_commitment" });
    expect("expected_version" in body).toBe(false);
  });

  it("бе `manage_forecast` танзим танҳо хондан аст", async () => {
    setup({ permissions: ["finance.view"] });
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });

    expect(screen.getByLabelText(new RegExp(t("finance.forecast.method")))).toBeDisabled();
    expect(screen.getByRole("button", { name: t("finance.common.action.save") })).toBeDisabled();
    expect(screen.queryByRole("button", { name: t("finance.forecast.takeSnapshot") })).toBeNull();
  });
});

describe("snapshot", () => {
  it("таърих бо рақамҳои яхзада render мешавад", async () => {
    setup();
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 2, name: t("finance.forecast.snapshotsTitle") });

    expect(screen.getByText("2026-08")).toBeInTheDocument();
  });

  it("«ях кардан» ба роҳи snapshot меравад", async () => {
    const http = setup({
      handlers: {
        [PATHS.snapshots("prj-1")]: (request) =>
          request.method === "post" ? makeSnapshot() : [makeSnapshot()],
      },
    });
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 2, name: t("finance.forecast.snapshotsTitle") });

    fireEvent.click(screen.getByRole("button", { name: t("finance.forecast.takeSnapshot") }));

    await screen.findByText("2026-08");
    expect(http.last(PATHS.snapshots("prj-1"))?.method).toBe("get");
    expect(http.requests.some((request) => request.method === "post")).toBe(true);
  });
});

describe("ҳолатҳои хато", () => {
  it("404 ҳолати «ёфт нашуд»-ро бе тугмаи такрор медиҳад", async () => {
    setup({
      handlers: {
        [PATHS.forecast("prj-1")]: () => {
          throw apiError(404, "not_found");
        },
      },
    });
    renderWithLocale(<FinanceForecastPage />);

    expect(await screen.findByText(t("finance.common.notFound"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("common.retry") })).toBeNull();
  });

  it("409 `stale_version` диалоги ихтилофро мекушояд", async () => {
    setup({
      handlers: {
        [PATHS.forecast("prj-1")]: (request) => {
          if (request.method === "post") throw apiError(409, "stale_version");
          return makeForecastDetail();
        },
      },
    });
    renderWithLocale(<FinanceForecastPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.forecast.title") });

    fireEvent.change(screen.getByLabelText(new RegExp(t("finance.forecast.method"))), {
      target: { value: "progress_based" },
    });
    fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.save") }));

    expect(await screen.findByText(t("finance.errors.stale_version"))).toBeInTheDocument();
    // Тағйироти нигоҳ надошта ҳаст — диалог инро ОШКОРО огоҳ мекунад.
    expect(screen.getByText(t("finance.insights.unsavedChanges"))).toBeInTheDocument();
    expect(screen.getByText(/req-test-1/)).toBeInTheDocument();
  });
});
