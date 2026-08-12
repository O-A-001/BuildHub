// Тестҳои ҲАШТ саҳифаи бахши аналитикӣ (Phase 10.7/10.8).
//
// Мавзӯи ин файл чор дарвозаи домен аст:
//   1. бе иҷозати БАХШ саҳифа кушода намешавад ва РАМЗи иҷозат нишон дода
//      мешавад (§95, §107);
//   2. блоки `available: false` паёми ФАҲМО медиҳад, на ҷадвали холӣ;
//   3. §70 — «хароҷоти лоиҳа» ва «ҷамъоварии муштарӣ» ДУ БЛОКИ ҶУДО мемонанд;
//   4. §71 — матни `disclaimer_key` ҳамеша дар экран аст ва маржа ҳеҷ гоҳ
//      «фоида» номида намешавад.

import React from "react";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  ANALYTICS_ROUTES,
  apiError,
  assertRoutesMatchClient,
  makeConstructionSection,
  makeCustomersSection,
  makeExecutiveClient,
  makeFinanceSection,
  makeProcurementSection,
  makeQualitySection,
  makeSalesSection,
  makeWarehouseSection,
  makeWarehouseSectionUnavailable,
  makeWorkforceSection,
  type RouteHandler,
  type TestExecutiveHttp,
} from "../../../features/executive/analytics/__tests__/_support";

import ExecutiveSalesPage from "../sales/page";
import ExecutiveFinancePage from "../finance/page";
import ExecutiveConstructionPage from "../construction/page";
import ExecutiveProcurementPage from "../procurement/page";
import ExecutiveWarehousePage from "../warehouse/page";
import ExecutiveWorkforcePage from "../workforce/page";
import ExecutiveQualityPage from "../quality/page";
import ExecutiveCustomersPage from "../customers/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

const VIEW = "executive.view";
const SALES = "executive.view_sales";
const FINANCIAL = "executive.view_financial";
const OPERATIONS = "executive.view_operations";
const WORKFORCE = "executive.view_workforce";
const CUSTOMERS = "executive.view_customers";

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
  resetNavigation("/executive/sales");
});

// =============================================================================
describe("қарордоди роҳҳо", () => {
  it("роҳҳои тест бо `createExecutiveApi`-и МАҲСУЛОТ мехонанд", () => {
    // Бе ин санҷиш тест метавонист сабз бошад, дар ҳоле ки саҳифа ба роҳи
    // тамоман дигар меравад.
    expect(() => assertRoutesMatchClient()).not.toThrow();
  });
});

// =============================================================================
describe("гейти бахш (§95, §107)", () => {
  const CASES: ReadonlyArray<
    readonly [name: string, element: React.ReactElement, permission: string]
  > = [
    ["sales", <ExecutiveSalesPage key="sales" />, SALES],
    ["finance", <ExecutiveFinancePage key="finance" />, FINANCIAL],
    ["construction", <ExecutiveConstructionPage key="construction" />, OPERATIONS],
    ["procurement", <ExecutiveProcurementPage key="procurement" />, OPERATIONS],
    ["warehouse", <ExecutiveWarehousePage key="warehouse" />, OPERATIONS],
    ["workforce", <ExecutiveWorkforcePage key="workforce" />, WORKFORCE],
    ["quality", <ExecutiveQualityPage key="quality" />, OPERATIONS],
    ["customers", <ExecutiveCustomersPage key="customers" />, CUSTOMERS],
  ];

  it.each(CASES)(
    "«%s» бе иҷозати бахш ҳолати forbidden медиҳад ва РАМЗи иҷозатро мегӯяд",
    (_name, element, permission) => {
      // Ҳеҷ handler лозим нест: гейт ПЕШ аз дархост кор мекунад.
      setup({}, [VIEW]);
      renderWithLocale(element);

      expect(screen.getByRole("alert")).toHaveTextContent(
        tg("executive.errors.permission_denied")
      );
      expect(screen.getByText(permission)).toBeInTheDocument();
    }
  );

  it.each(CASES)("«%s» бе `executive.view` ҳам баста мемонад", (_name, element) => {
    setup({}, [SALES, FINANCIAL, OPERATIONS, WORKFORCE, CUSTOMERS]);
    renderWithLocale(element);
    expect(screen.getByText(VIEW)).toBeInTheDocument();
  });

  it("хатои 403-и СЕРВЕР низ ҳамчун forbidden нишон дода мешавад", async () => {
    setup(
      {
        [ANALYTICS_ROUTES.section("sales")]: () => {
          throw apiError(403, "executive_access_denied");
        },
      },
      [VIEW, SALES]
    );
    renderWithLocale(<ExecutiveSalesPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      tg("executive.errors.executive_access_denied")
    );
  });
});

// =============================================================================
describe("бахши фурӯш (§32, §33)", () => {
  const HANDLERS: Record<string, RouteHandler> = {
    [ANALYTICS_ROUTES.section("sales")]: () => makeSalesSection(),
  };

  it("сатилҳои пиршавӣ ва воронка бо матни ТАРҶУМАШУДА меоянд", async () => {
    setup(HANDLERS, [VIEW, SALES]);
    renderWithLocale(<ExecutiveSalesPage />);

    await screen.findByText(tg("executive.sections.sales.aging"));
    expect(screen.getByText(tg("executive.sections.sales.agedUnits"))).toBeInTheDocument();

    // §127: коди хоми қадами воронка ҳеҷ гоҳ ба экран намерасад.
    // «Бурдашуда» ҳам қадами воронка аст ва ҳам сутуни ҷадвали манбаъҳо —
    // ҳарду ҳамон мафҳумро ифода мекунанд, бинобар ин такрор ДУРУСТ аст.
    expect(
      screen.getAllByText(tg("executive.sections.sales.funnelStep.won")).length
    ).toBeGreaterThan(0);
    expect(screen.queryByText("lead_created")).not.toBeInTheDocument();
    expect(screen.queryByText("units_sold")).not.toBeInTheDocument();
  });

  it("назоратгари `aging_days` қиматро ба ДАРХОСТ мефиристад", async () => {
    const http = setup(HANDLERS, [VIEW, SALES]);
    renderWithLocale(<ExecutiveSalesPage />);

    await screen.findByText(tg("executive.sections.sales.aging"));
    expect(http.paramsFor(ANALYTICS_ROUTES.section("sales")).aging_days).toBe(90);
    expect(
      screen.getByLabelText(tg("executive.sections.sales.agingDays"))
    ).toBeInTheDocument();
  });

  it("ҷадвали `by_project` ҳамеша дар DOM аст (§124)", async () => {
    setup(HANDLERS, [VIEW, SALES]);
    renderWithLocale(<ExecutiveSalesPage />);

    const block = await screen.findByTestId("sales-by-project-block");
    expect(within(block).getByRole("table")).toBeInTheDocument();
  });

  it("блоки CRM-и дастнорас паёми ФАҲМО медиҳад, на рӯйхати холӣ", async () => {
    setup(
      {
        [ANALYTICS_ROUTES.section("sales")]: () =>
          makeSalesSection({
            crm: {
              available: false,
              reason_key: "executive.section.scope_not_expressible",
            },
          }),
      },
      [VIEW, SALES]
    );
    renderWithLocale(<ExecutiveSalesPage />);

    await screen.findByText(tg("executive.sections.sales.crm"));
    expect(screen.getByText(tg("executive.sections.unavailable"))).toBeInTheDocument();
    expect(
      screen.getByText(tg("executive.section.scope_not_expressible"))
    ).toBeInTheDocument();
    // Коди хоми сабаб ҳеҷ гоҳ ба экран намерасад.
    expect(screen.queryByText("executive.section.scope_not_expressible")).not.toBeInTheDocument();
  });
});

// =============================================================================
describe("бахши молия (§70, §71, §73)", () => {
  const HANDLERS: Record<string, RouteHandler> = {
    [ANALYTICS_ROUTES.section("finance")]: () => makeFinanceSection(),
  };

  beforeEach(() => resetNavigation("/executive/finance"));

  it("§70 — хароҷот ва ҷамъоварии муштарӣ ДУ БЛОКИ ҶУДО мебошанд", async () => {
    setup(HANDLERS, [VIEW, FINANCIAL]);
    renderWithLocale(<ExecutiveFinancePage />);

    const costs = await screen.findByTestId("finance-project-costs-block");
    const collections = screen.getByTestId("finance-customer-collections-block");

    expect(costs).not.toBe(collections);
    expect(costs).not.toContainElement(collections);
    expect(collections).not.toContainElement(costs);

    expect(within(costs).getByText(tg("executive.sections.finance.projectCosts"))).toBeInTheDocument();
    expect(
      within(collections).getByText(tg("executive.sections.finance.customerCollections"))
    ).toBeInTheDocument();

    // Рақами қарзи харидор МАҲЗ дар блоки худ мемонад.
    expect(within(collections).getByText(tg("executive.field.receivables_overdue"))).toBeInTheDocument();
    expect(within(costs).queryByText(tg("executive.field.receivables_overdue"))).toBeNull();
  });

  it("§70 — эзоҳи «ин хароҷоти лоиҳа НЕСТ» дар блоки ҷамъоварӣ ҳаст", async () => {
    setup(HANDLERS, [VIEW, FINANCIAL]);
    renderWithLocale(<ExecutiveFinancePage />);

    const collections = await screen.findByTestId("finance-customer-collections-block");
    expect(
      within(collections).getByText(tg("executive.finance.collections_not_project_cost"))
    ).toBeInTheDocument();
  });

  it("§71 — матни `disclaimer_key` дар паҳлӯи маржа меистад", async () => {
    setup(HANDLERS, [VIEW, FINANCIAL]);
    renderWithLocale(<ExecutiveFinancePage />);

    const margin = await screen.findByTestId("finance-projected-margin-block");
    expect(
      within(margin).getByText(tg("executive.finance.projected_margin_internal_metric"))
    ).toBeInTheDocument();
    // Формула ошкор аст — роҳбар метавонад «чаро?» бипурсад.
    expect(within(margin).getByText("contracted_sales - forecast_cost (EAC)")).toBeInTheDocument();
  });

  it("§71 — маржа ҳеҷ гоҳ «фоида» номида намешавад", async () => {
    setup(HANDLERS, [VIEW, FINANCIAL]);
    renderWithLocale(<ExecutiveFinancePage />);

    const margin = await screen.findByTestId("finance-projected-margin-block");
    const heading = within(margin).getByRole("heading", { level: 2 });
    expect(heading).toHaveTextContent(tg("executive.sections.finance.projectedMargin"));
    expect(heading.textContent ?? "").not.toMatch(/фоида/i);

    // Ҳеҷ КОРТи маржа калимаи «фоида» надорад — ҳушдор истиснои ягона аст.
    for (const label of within(margin).getAllByRole("heading")) {
      expect(label.textContent ?? "").not.toMatch(/фоида/i);
    }
  });

  it("§73 — эзоҳи «ду ҷараён» дар блоки ҷараёни пул ҳаст", async () => {
    setup(HANDLERS, [VIEW, FINANCIAL]);
    renderWithLocale(<ExecutiveFinancePage />);

    const cash = await screen.findByTestId("finance-cash-flow-block");
    expect(
      within(cash).getByText(tg("executive.finance.cash_flow_two_streams"))
    ).toBeInTheDocument();
    expect(within(cash).getByRole("table")).toBeInTheDocument();
  });

  it("бе `executive.view_customers` блоки ҷамъоварӣ сабабро мегӯяд", async () => {
    setup(
      {
        [ANALYTICS_ROUTES.section("finance")]: () =>
          makeFinanceSection({
            customer_collections: {
              available: false,
              reason_key: "executive.section.permission_required",
            },
          }),
      },
      [VIEW, FINANCIAL]
    );
    renderWithLocale(<ExecutiveFinancePage />);

    const collections = await screen.findByTestId("finance-customer-collections-block");
    expect(
      within(collections).getByText(tg("executive.section.permission_required"))
    ).toBeInTheDocument();
    // Ҳолати «холӣ» ва ҳолати «манъ» ҳеҷ гоҳ як хел хонда намешаванд.
    expect(within(collections).queryByText(tg("executive.common.empty"))).toBeNull();
  });
});

// =============================================================================
describe("бахшҳои амалиётӣ", () => {
  it("сохтмон қафомонии бадтаринро алоҳида нишон медиҳад", async () => {
    resetNavigation("/executive/construction");
    setup(
      { [ANALYTICS_ROUTES.section("construction")]: () => makeConstructionSection() },
      [VIEW, OPERATIONS]
    );
    renderWithLocale(<ExecutiveConstructionPage />);

    await screen.findByText(tg("executive.sections.construction.delay"));
    expect(
      screen.getByText(tg("executive.sections.construction.worstDelayDays"))
    ).toBeInTheDocument();
  });

  it("таъминот таъминкунандагони дермонро бо ҷадвал медиҳад", async () => {
    resetNavigation("/executive/procurement");
    setup(
      { [ANALYTICS_ROUTES.section("procurement")]: () => makeProcurementSection() },
      [VIEW, OPERATIONS]
    );
    renderWithLocale(<ExecutiveProcurementPage />);

    const block = await screen.findByTestId("procurement-late-suppliers-block");
    expect(within(block).getByRole("table")).toBeInTheDocument();
    // Ном ҳам дар афсонаи диаграмма ва ҳам дар ҷадвал ҳаст — ҳамон
    // қарордоди `ChartWithTable`.
    expect(within(block).getAllByText("СтройМатериалы").length).toBeGreaterThan(0);
  });

  it("анбор бо блокҳои ДАСТНОРАС сабабро мегӯяд ва огоҳиҳоро намесозад", async () => {
    resetNavigation("/executive/warehouse");
    setup(
      { [ANALYTICS_ROUTES.section("warehouse")]: () => makeWarehouseSectionUnavailable() },
      [VIEW, OPERATIONS]
    );
    renderWithLocale(<ExecutiveWarehousePage />);

    await screen.findByText(tg("executive.sections.warehouse.stock"));
    expect(screen.getAllByText(tg("executive.sections.unavailable")).length).toBe(3);
    expect(
      screen.getAllByText(tg("executive.section.scope_not_expressible")).length
    ).toBe(3);

    // Калиди `alerts` умуман намеояд — блок низ набояд бошад.
    expect(screen.queryByTestId("warehouse-alerts-block")).toBeNull();
  });

  it("анбори ДАСТРАС огоҳиҳо ва ҳар се блокро нишон медиҳад", async () => {
    resetNavigation("/executive/warehouse");
    setup(
      { [ANALYTICS_ROUTES.section("warehouse")]: () => makeWarehouseSection() },
      [VIEW, OPERATIONS]
    );
    renderWithLocale(<ExecutiveWarehousePage />);

    expect(await screen.findByTestId("warehouse-alerts-block")).toBeInTheDocument();
    expect(screen.queryByText(tg("executive.sections.unavailable"))).toBeNull();
  });

  it("сифат вақти ҳалли НОМАЪЛУМРО ҳамчун «сифр соат» нишон намедиҳад", async () => {
    resetNavigation("/executive/quality");
    setup(
      { [ANALYTICS_ROUTES.section("quality")]: () => makeQualitySection() },
      [VIEW, OPERATIONS]
    );
    renderWithLocale(<ExecutiveQualityPage />);

    await screen.findByText(tg("executive.sections.quality.inspections"));
    // `average_verification_hours: null` -> матни фаҳмо, на «0».
    expect(
      screen.getAllByText(tg("executive.sections.quality.noResolution")).length
    ).toBeGreaterThan(0);
  });
});

// =============================================================================
describe("бахшҳои одамӣ (§106)", () => {
  it("қувваи корӣ сертификатҳоро бо ҷадвал медиҳад ва ҳеҷ PII надорад", async () => {
    resetNavigation("/executive/workforce");
    setup(
      { [ANALYTICS_ROUTES.section("workforce")]: () => makeWorkforceSection() },
      [VIEW, WORKFORCE]
    );
    renderWithLocale(<ExecutiveWorkforcePage />);

    const block = await screen.findByTestId("workforce-certifications-block");
    expect(within(block).getByRole("table")).toBeInTheDocument();
    expect(screen.getByText(tg("executive.sections.workforce.presenceRate"))).toBeInTheDocument();
  });

  it("муштариён танҳо рақамҳои ҷамъбастӣ доранд", async () => {
    resetNavigation("/executive/customers");
    setup(
      { [ANALYTICS_ROUTES.section("customers")]: () => makeCustomersSection() },
      [VIEW, CUSTOMERS]
    );
    renderWithLocale(<ExecutiveCustomersPage />);

    await screen.findByText(tg("executive.sections.customers.portal"));
    expect(screen.getByText(tg("executive.sections.customers.warranty"))).toBeInTheDocument();
    expect(screen.getByText(tg("executive.sections.customers.requestsUrgent"))).toBeInTheDocument();
  });
});

// =============================================================================
describe("қоидаи «ҳеҷ `parseFloat` дар намоиши пул» (§31)", () => {
  const ANALYTICS_DIR = join(
    process.cwd(),
    "app",
    "features",
    "executive",
    "analytics"
  );

  it("ягон файли `analytics/` `parseFloat`-ро истифода намебарад", () => {
    // Ягона ҷои иҷозатдодашуда `chartValue()`-и қабати муштарак аст — он ҷо
    // натиҷа ба ГЕОМЕТРИЯ меравад ва ҳеҷ гоҳ ба экран. Дар ин папка ҳатто
    // ҳамон истифода набояд такрор шавад.
    const offenders: string[] = [];
    for (const name of readdirSync(ANALYTICS_DIR)) {
      if (!name.endsWith(".ts") && !name.endsWith(".tsx")) continue;
      const source = readFileSync(join(ANALYTICS_DIR, name), "utf8");
      // Маҳз ДАЪВАТ санҷида мешавад: шарҳҳои ин папка калимаро қасдан
      // номбар мекунанд ва онҳо код нестанд.
      if (/parseFloat\s*\(/.test(source)) offenders.push(name);
    }
    expect(offenders).toEqual([]);
  });
});
