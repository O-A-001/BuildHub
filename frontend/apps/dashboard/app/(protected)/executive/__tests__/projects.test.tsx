// Тестҳои `/executive/projects`, `…/compare` ва `…/{id}` (Phase 10.3).
//
// Се гейт ин ҷо баста мешаванд:
//   * §22 — ҳудуди муқоиса (камтар аз 2 ва бештар аз 10) паёми ФАҲМО медиҳад
//     ва дархости бемаъно ФИРИСТОДА НАМЕШАВАД;
//   * §29 — ченакҳои саломатӣ бо `points` ва матни сабаб намоён мешаванд;
//     ранг ягона ҳомили маъно нест;
//   * 404-и лоиҳаи берун аз scope паёми «ёфт нашуд» медиҳад, на «хатои
//     техникӣ» (backend қасдан 404 медиҳад, на 403).

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  FINANCIAL_FIELDS,
  ROUTES,
  type RouteHandler,
  type TestExecutiveHttp,
  apiError,
  makeCompare,
  makeExecutiveClient,
  makeKpiValueList,
  makeProjectDetail,
  makeProjectList,
  makeProjectRow,
  omitFields,
} from "../../../features/executive/overview/__tests__/_support";
import ExecutiveProjectsPage from "../projects/page";
import ExecutiveComparePage from "../projects/compare/page";
import ExecutiveProjectDetailPage from "../projects/[projectId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

const ALL_PERMISSIONS = [
  "executive.view",
  "executive.view_financial",
  "executive.view_operations",
  "executive.view_sales",
  "executive.view_customers",
];

function setup(
  handlers: Record<string, RouteHandler>,
  permissions: readonly string[] = ALL_PERMISSIONS
): TestExecutiveHttp {
  const { client, http } = makeExecutiveClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions,
  });
  return http;
}

beforeEach(() => {
  auth.state = null;
});

// =============================================================================
describe("рӯйхати лоиҳаҳо (§91)", () => {
  beforeEach(() => resetNavigation("/executive/projects"));

  it("сутуни молиявӣ бе `executive.view_financial` умуман сохта намешавад", async () => {
    setup(
      {
        [ROUTES.projects]: () =>
          makeProjectList([omitFields(makeProjectRow(), FINANCIAL_FIELDS)]),
      },
      ["executive.view", "executive.view_operations"]
    );

    renderWithLocale(<ExecutiveProjectsPage />);
    await screen.findByRole("link", { name: "Tower A" });

    expect(
      screen.queryByRole("columnheader", { name: tg("executive.field.current_budget") })
    ).not.toBeInTheDocument();
    // Сутуни амалиётӣ ҳамоно ҳаст — маска ба ЯК домен дахл дорад.
    expect(
      screen.getByRole("columnheader", { name: tg("executive.field.schedule_delay_days") })
    ).toBeInTheDocument();
  });

  it("камтар аз ду лоиҳа — тугмаи муқоиса нест ва паёми ҳудуд ҳаст", async () => {
    setup({ [ROUTES.projects]: () => makeProjectList() });
    renderWithLocale(<ExecutiveProjectsPage />);
    await screen.findByRole("link", { name: "Tower A" });

    expect(screen.queryByTestId("executive-compare-link")).not.toBeInTheDocument();
    expect(screen.getByTestId("executive-compare-hint")).toHaveTextContent(
      tg("executive.compare.tooFew")
    );
  });
});

// =============================================================================
describe("муқоиса (§22)", () => {
  it("бо ЯК ID дархост фиристода намешавад ва паёми фаҳмо мебарояд", async () => {
    resetNavigation("/executive/projects/compare?ids=prj-1");
    const http = setup({});

    renderWithLocale(<ExecutiveComparePage />);

    expect(await screen.findByText(tg("executive.compare.tooFew"))).toBeInTheDocument();
    // Гейти асосӣ: ҳеҷ дархости 422-и пешбинишаванда фиристода намешавад.
    expect(http.requests).toEqual([]);
  });

  it("бо ёздаҳ ID маҳдудияти боло гуфта мешавад", async () => {
    const ids = Array.from({ length: 11 }, (_unused, index) => `prj-${index}`).join(",");
    resetNavigation(`/executive/projects/compare?ids=${ids}`);
    const http = setup({});

    renderWithLocale(<ExecutiveComparePage />);

    expect(await screen.findByText(tg("executive.compare.tooMany"))).toBeInTheDocument();
    expect(http.requests).toEqual([]);
  });

  it("бо ду ID ҷадвали муқоиса аз сутунҳои ҶАВОБ сохта мешавад", async () => {
    resetNavigation("/executive/projects/compare?ids=prj-1,prj-2");
    const http = setup({ [ROUTES.compare]: () => makeCompare() });

    renderWithLocale(<ExecutiveComparePage />);
    await screen.findByRole("link", { name: "P-001 — Tower A" });

    expect(http.paramsFor(ROUTES.compare)).toMatchObject({ ids: "prj-1,prj-2" });
    expect(
      screen.getByRole("columnheader", { name: tg("executive.field.current_budget") })
    ).toBeInTheDocument();
    // Сутуни бегона сохта намешавад: рӯйхат аз `columns`-и ҷавоб меояд.
    expect(
      screen.queryByRole("columnheader", { name: tg("executive.field.units_sold") })
    ).not.toBeInTheDocument();
  });
});

// =============================================================================
describe("тафсилоти лоиҳа (§29, §129, §130)", () => {
  beforeEach(() => {
    resetNavigation("/executive/projects/prj-1");
    setTestParams({ projectId: "prj-1" });
  });

  it("ченакҳо бо ҷазо ва МАТНи сабаб нишон дода мешаванд", async () => {
    setup({
      [ROUTES.project("prj-1")]: () => makeProjectDetail(),
      [ROUTES.projectKpis("prj-1")]: () => makeKpiValueList(),
    });

    renderWithLocale(<ExecutiveProjectDetailPage />);

    const schedule = await screen.findByTestId("executive-dimension-schedule");
    // §28 — ранг ягона ҳомили маъно нест: матни сабаб ҲАМЕША ҳаст.
    expect(schedule).toHaveTextContent(tg("executive.health.schedule.delay_critical"));
    // §29 — ҷазои рақамӣ дар паҳлӯи он.
    expect(
      within(schedule).getByTestId("executive-dimension-points-schedule")
    ).toHaveTextContent("3");
    expect(screen.getByTestId("executive-health-score")).toHaveTextContent("4");
    expect(document.body.textContent ?? "").not.toContain("executive.health.schedule");
  });

  it("танҳо бахшҳое, ки дар ҷавоб ҲАСТАНД, render мешаванд", async () => {
    setup({
      [ROUTES.project("prj-1")]: () => makeProjectDetail(),
      [ROUTES.projectKpis("prj-1")]: () => makeKpiValueList(),
    });

    renderWithLocale(<ExecutiveProjectDetailPage />);

    expect(await screen.findByTestId("executive-section-finance")).toBeInTheDocument();
    expect(screen.getByTestId("executive-section-progress")).toBeInTheDocument();
    // Бахшҳое, ки backend нафиристод, УМУМАН нестанд — на «блоки холӣ».
    expect(screen.queryByTestId("executive-section-workforce")).not.toBeInTheDocument();
    expect(screen.queryByTestId("executive-section-customers")).not.toBeInTheDocument();
  });

  it("лоиҳаи берун аз scope паёми «ёфт нашуд» медиҳад, на хатои техникӣ", async () => {
    setup({
      [ROUTES.project("prj-1")]: () => {
        throw apiError(404, "executive_project_not_found");
      },
      [ROUTES.projectKpis("prj-1")]: () => makeKpiValueList(),
    });

    renderWithLocale(<ExecutiveProjectDetailPage />);

    expect(await screen.findByText(tg("executive.project.notFound"))).toBeInTheDocument();
    expect(screen.getByText(tg("executive.project.notFoundHint"))).toBeInTheDocument();
    expect(screen.queryByText(tg("executive.common.errorHint"))).not.toBeInTheDocument();
  });

  it("маблағи калон бе гум шудани дақиқӣ дар бахши молия меояд", async () => {
    setup({
      [ROUTES.project("prj-1")]: () =>
        makeProjectDetail({
          sections: {
            finance: { currency: "TJS", current_budget: "123456789012345678.99" },
          },
        }),
      [ROUTES.projectKpis("prj-1")]: () => makeKpiValueList(),
    });

    renderWithLocale(<ExecutiveProjectDetailPage />);
    const finance = await screen.findByTestId("executive-section-finance");

    const digits = (finance.textContent ?? "").replace(/\D/g, "");
    expect(digits).toContain("12345678901234567899");
  });
});
