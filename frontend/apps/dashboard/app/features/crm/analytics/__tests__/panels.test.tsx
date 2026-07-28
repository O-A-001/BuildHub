// Тестҳои бахшҳои боқимондаи таҳлил: қубур, намоишҳо ва бандҳо.
//
// Ҳар бахш аз `?tab=` кушода мешавад — ҳамон роҳе, ки корбар бо пайванд меояд.
// Ин ҳамзамон қарордоди «бахши фаъол дар URL» -ро месанҷад.
//
// СЕ ЧИЗИ ХОСИ ИН ФАЙЛ
// --------------------
// 1. **Роҳҳои API.** Ҳар бахш бояд МАҲЗ роҳи худро пурсад. Дарзи шабака роҳро
//    сабт мекунад, бинобар ин хатои чопӣ дар `packages/api-client/src/crm/
//    analytics.ts` ҳамин ҷо ошкор мешавад, на дар production.
// 2. **Таърифи `stale` аз СЕРВЕР.** Ҳадди рӯзҳо танзимшаванда аст; матни
//    сахткодшуда барои ширкати дигар дурӯғ мебуд.
// 3. **Тақсим ба сифр дар бандҳо.** Агар дар давра ягон банд хотима наёфта
//    бошад, махраҷи ҳисса 0 мешавад — ҷадвал бояд «маълумот нест» диҳад, на
//    `NaN`.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { createCrmApi } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, paginated, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../shared/hooks";
import { CrmAnalyticsPage } from "../CrmAnalyticsPage";
import {
  analyticsRoutes,
  createTestCrmHttp,
  makeBuildingStub,
  makePipeline,
  makeProjectStub,
  makeReservations,
  makeShowings,
  makeStage,
  respond,
  type RouteHandler,
  type TestCrmHttp,
} from "./_support";

const PERMISSIONS = ["crm_analytics.view_company"];

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

vi.mock("@buildhub/permissions", () => ({
  PermissionGate: ({
    code,
    children,
    fallback,
  }: {
    code: string;
    children: React.ReactNode;
    fallback?: React.ReactNode;
  }) => {
    const state = auth.state;
    if (state === null) throw new Error("auth stub is not configured");
    return state.hasPermission(code) ? <>{children}</> : <>{fallback ?? null}</>;
  },
}));

function setup(routes: Readonly<Record<string, RouteHandler>> = {}): TestCrmHttp {
  const transport = createTestCrmHttp(analyticsRoutes(routes));
  const client: ClientStub = {
    crm: createCrmApi(transport.http),
    projects: vi.fn(() => Promise.resolve(paginated([makeProjectStub("p-1", "Tower A")]))),
    buildings: vi.fn(() => Promise.resolve(paginated([makeBuildingStub("b-1", "Block A", "p-1")]))),
  };
  auth.state = makeAuthState({ client, permissions: PERMISSIONS });
  return transport;
}

beforeEach(() => {
  clearCrmDictionariesCache();
});

afterEach(() => {
  auth.state = null;
});

describe("PipelinePanel", () => {
  it("shows the stale threshold and definition exactly as the server reports them", async () => {
    resetNavigation("/crm/analytics?tab=pipeline");
    const transport = setup({
      "/crm/analytics/pipeline/": respond(
        makePipeline([makeStage("s-1", "Аввалин тамос", { deal_count: 3, total_value: "9000.00" })], {
          stale_days: 21,
          stale_definition: "Deal-и OPEN, ки 21 рӯз ҳаракат накардааст.",
        })
      ),
    });
    renderWithLocale(<CrmAnalyticsPage />);

    expect(await screen.findByText(/21 рӯз ҳаракат накардааст/)).toBeInTheDocument();
    expect(screen.getByText(/Ҳадди кӯҳнашавӣ, рӯз: 21/)).toBeInTheDocument();
    expect(transport.callCount("/crm/analytics/pipeline/")).toBe(1);
  });

  it("keeps the company stage name untranslated and renders money exactly", async () => {
    resetNavigation("/crm/analytics?tab=pipeline");
    setup({
      "/crm/analytics/pipeline/": respond(
        makePipeline([
          makeStage("s-1", "Переговоры", {
            deal_count: 2,
            total_value: "98765432109876.54",
            average_age_days: null,
          }),
        ])
      ),
    });
    renderWithLocale(<CrmAnalyticsPage />);

    const table = await screen.findByRole("table");
    expect(within(table).getByRole("rowheader", { name: "Переговоры" })).toBeInTheDocument();
    // Рақами аз 2^53 калон бе гум шудани дақиқӣ.
    expect(within(table).getByText(/98[\s ]?765[\s ]?432[\s ]?109[\s ]?876,54/)).toBeInTheDocument();
    // `average_age_days: null` -> «маълумот нест», на «0».
    expect(within(table).getByText("маълумот нест")).toBeInTheDocument();
  });

  it("explains an empty pipeline instead of drawing nothing", async () => {
    resetNavigation("/crm/analytics?tab=pipeline");
    setup({ "/crm/analytics/pipeline/": respond(makePipeline([])) });
    renderWithLocale(<CrmAnalyticsPage />);

    expect(await screen.findByText("Дар қубур deal-и кушода нест")).toBeInTheDocument();
  });
});

describe("ShowingsPanel", () => {
  it("separates period metrics from the seven-day snapshot", async () => {
    resetNavigation("/crm/analytics?tab=showings");
    const transport = setup();
    const { container } = renderWithLocale(<CrmAnalyticsPage />);

    expect(await screen.findByText("Ҳамагӣ дар давра")).toBeInTheDocument();
    const upcoming = screen.getByText("7 рӯзи оянда").closest("[data-metric-kind]");
    expect(upcoming).toHaveAttribute("data-metric-kind", "snapshot");
    const total = screen.getByText("Ҳамагӣ дар давра").closest("[data-metric-kind]");
    expect(total).toHaveAttribute("data-metric-kind", "period");
    expect(container.querySelectorAll("svg").length).toBeGreaterThan(0);
    expect(transport.callCount("/crm/analytics/showings/")).toBe(1);
  });

  it("uses the server no-show rate and labels statuses from the enum registry", async () => {
    resetNavigation("/crm/analytics?tab=showings");
    setup({
      "/crm/analytics/showings/": respond(
        makeShowings({
          // Тақсимот қасдан ба тавре интихоб шудааст, ки 25 % ТАНҲО ба
          // `no_show` рост ояд — вагарна санҷиш ду сатри тасодуфан ҳамҳиссаро
          // мешумурд ва маънои худро гум мекард.
          by_status: {
            scheduled: 0,
            confirmed: 0,
            completed: 3,
            cancelled: 0,
            no_show: 1,
            rescheduled: 0,
          },
          total_in_period: 4,
          no_show_rate: "0.2500",
        })
      ),
    });
    renderWithLocale(<CrmAnalyticsPage />);

    // 25,00 % ду ҷо: корти `no_show_rate`-и СЕРВЕР ва ҳиссаи ҳамон ҳолат дар
    // ҷадвал. Ҳарду бояд як хел бошанд — маҳз ҳаминро мебинем.
    await waitFor(() => expect(screen.getAllByText(/25,00\s*%/).length).toBe(2));
    const table = await screen.findByRole("table");
    expect(within(table).getByRole("rowheader", { name: "No show" })).toBeInTheDocument();
    expect(within(table).queryByText("no_show")).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
  });
});

describe("ReservationsPanel", () => {
  it("keeps the current snapshot and the period result in separate blocks", async () => {
    resetNavigation("/crm/analytics?tab=reservations");
    const transport = setup();
    renderWithLocale(<CrmAnalyticsPage />);

    expect(await screen.findByText("Ҳолати ҳозира")).toBeInTheDocument();
    expect(screen.getByText("Натиҷаи давра")).toBeInTheDocument();
    // `confirmation_rate` -и сервер (корт) ва ҳиссаи «тасдиқшуда» -и ҷадвал ҳамон
    // махраҷро доранд, бинобар ин ҳарду 40,00 % медиҳанд — ҳеҷ зиддият нест.
    expect(screen.getAllByText(/40,00\s*%/).length).toBe(2);
    expect(screen.getAllByText(/30,00\s*%/).length).toBe(2);
    expect(transport.callCount("/crm/analytics/reservations/")).toBe(1);
  });

  it("shows «no data» for the outcome shares when nothing ended in the period", async () => {
    resetNavigation("/crm/analytics?tab=reservations");
    setup({
      "/crm/analytics/reservations/": respond(
        makeReservations({
          current: { active_holds: 4, expiring_soon: 0, reserved_inventory_value: "1000.00" },
          period: {
            confirmed: 0,
            expired: 0,
            cancelled: 0,
            released: 0,
            avg_hold_duration_hours: null,
            confirmation_rate: "0.0000",
            expiry_rate: "0.0000",
          },
        })
      ),
    });
    renderWithLocale(<CrmAnalyticsPage />);

    const table = await screen.findByRole("table");
    await waitFor(() =>
      expect(within(table).getAllByText("маълумот нест").length).toBeGreaterThan(0)
    );
    expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
  });

  it("treats a completely idle period as an explained empty state", async () => {
    resetNavigation("/crm/analytics?tab=reservations");
    setup({
      "/crm/analytics/reservations/": respond(
        makeReservations({
          current: { active_holds: 0, expiring_soon: 0, reserved_inventory_value: "0.00" },
          period: {
            confirmed: 0,
            expired: 0,
            cancelled: 0,
            released: 0,
            avg_hold_duration_hours: null,
            confirmation_rate: "0.0000",
            expiry_rate: "0.0000",
          },
        })
      ),
    });
    renderWithLocale(<CrmAnalyticsPage />);

    expect(await screen.findByText("Дар ин давра банд нест")).toBeInTheDocument();
  });
});

describe("analytics API contract", () => {
  it("asks each report at its documented path with the same filter set", async () => {
    resetNavigation("/crm/analytics?tab=agents&project=p-1");
    const transport = setup();
    renderWithLocale(<CrmAnalyticsPage />);

    await screen.findByRole("table");
    // Ҳамон роҳро ду даъваткунанда мепурсанд ва ин қасдан аст: панели ФИЛТР
    // рӯйхати пурраи агентҳоро БЕ филтр мехоҳад (вагарна интихоби ҷорӣ рӯйхатро
    // ба як сатр танг мекард), ва бахши ҳисобот — бо филтрҳои ҷорӣ.
    const agentCalls = transport.calls.filter((call) => call.path === "/crm/analytics/agents/");
    expect(agentCalls.length).toBeGreaterThanOrEqual(2);
    expect(agentCalls.some((call) => call.params?.project === "p-1")).toBe(true);
    expect(agentCalls.some((call) => call.params?.project === undefined)).toBe(true);
    // Ҳеҷ бахши дигар дархост нафиристод.
    expect(transport.callCount("/crm/analytics/summary/")).toBe(0);
    expect(transport.callCount("/crm/analytics/pipeline/")).toBe(0);
  });
});
