// Ҳисоботи рӯзона дар БРАУЗЕР: форма (mobile-first, draft) ва корти ҳисобот.
//
// Ҳамон қоидаи `taskList.test.tsx`: тест ба МАТНИ тарҷума такя намекунад —
// реестри луғат ба orchestrator тааллуқ дорад. Ин ҷо РАФТОР санҷида мешавад.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type { DailySiteReport } from "@buildhub/types";

// i18n ҳоло васл шудааст: `t()` матни ВОҚЕИИ тарҷумашударо медиҳад, на калиди
// хомро. Пас тест низ бояд аз ҳамон реестр матни интизоршавандаро бигирад —
// `translate("tg", key)` айнан ҳамон чизе, ки корбар мебинад. `exact: false`
// барои он ки label-ҳо аломати «ҳатмӣ» (`*` + матни пинҳонӣ) илова мекунанд.
const tg = (key: string) => translate("tg", key);

import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { DailyReportFormView } from "../DailyReportFormView";
import { DailyReportDetailView } from "../DailyReportDetailView";
import { DRAFT_SCHEMA_VERSION, draftKey } from "../draft";
import type { ConstructionWorkApi } from "../api";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const TODAY = "2026-08-03";

function makeReport(overrides: Partial<DailySiteReport> = {}): DailySiteReport {
  return {
    id: "r-1",
    project: "p-1",
    report_date: TODAY,
    shift: "day",
    status: "draft",
    author: "u-1",
    supervisor: null,
    weather: "clear",
    weather_source: "manual",
    temperature_c: "21.00",
    site_conditions: "",
    worker_count: 12,
    submitted_at: null,
    approved_at: null,
    reject_reason: "",
    is_editable: true,
    allowed_transitions: [
      { to_status: "submitted", requires_reason: false, required_permission: "" },
    ],
    work_entries: [],
    worker_entries: [],
    equipment_entries: [],
    material_notes: [],
    issues: [],
    attachments: [],
    created_by: "u-1",
    created_at: "2026-08-03T06:00:00Z",
    updated_at: "2026-08-03T06:00:00Z",
    row_version: 4,
    ...overrides,
  };
}

function makeApi(report: DailySiteReport = makeReport()) {
  type Write = (
    id: string,
    body: Record<string, unknown>,
    version: number
  ) => Promise<DailySiteReport>;

  const create =
    vi.fn<(body: Record<string, unknown>) => Promise<DailySiteReport>>(() =>
      Promise.resolve(report)
    );
  const update = vi.fn<Write>(() => Promise.resolve(report));
  const get = vi.fn<(id: string) => Promise<DailySiteReport>>(() => Promise.resolve(report));
  const history = vi.fn<(id: string) => Promise<unknown[]>>(() => Promise.resolve([]));
  const submit = vi.fn<Write>(() =>
    Promise.resolve({ ...report, status: "submitted", row_version: report.row_version + 1 })
  );
  const approve = vi.fn<Write>(() => Promise.resolve(report));
  const duplicate = vi.fn<Write>(() => Promise.resolve(report));
  const api = {
    tasks: {},
    dailyReports: { create, update, get, history, submit, approve, duplicate },
  };
  return {
    api: api as unknown as ConstructionWorkApi,
    create,
    update,
    get,
    history,
    submit,
    approve,
    duplicate,
  };
}

beforeEach(() => {
  resetNavigation("/construction/daily-reports/new");
  window.localStorage.clear();
  auth.state = makeAuthState({ permissions: ["construction.view", "construction.manage"] });
});

// =============================================================================
// Форма
// =============================================================================

describe("DailyReportFormView — гейти иҷозат", () => {
  it("бе `construction.manage` форма кушода намешавад", () => {
    auth.state = makeAuthState({ permissions: ["construction.view"] });
    const { api, create } = makeApi();
    renderWithLocale(<DailyReportFormView api={api} today={TODAY} />);

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });
});

describe("DailyReportFormView — сохтан", () => {
  it("санаи ОЯНДА ба сервер намеравад — ДУ қабати ҳимоя", async () => {
    // Қабати 1: `max` дар худи `<input type="date">`. Браузер (ва jsdom)
    // фиристодани формаро БЛОК мекунад — яъне ҳатто як дархост намеравад.
    // Қабати 2: `validateDailyForm` (ниг. `dailyForm.test.ts`) — он ҳолатеро
    // мепӯшонад, ки қимат аз рамзи барнома ё аз draft омада бошад.
    const user = userEvent.setup();
    const { api, create } = makeApi();
    renderWithLocale(<DailyReportFormView api={api} today={TODAY} defaultProject="p-1" />);

    const date = screen.getByLabelText(tg("construction.dailyReports.field.reportDate"), {
      exact: false,
    }) as HTMLInputElement;
    expect(date.max).toBe(TODAY);

    await user.clear(date);
    await user.type(date, "2026-12-31");
    await user.click(screen.getByTestId("construction-daily-form-submit"));

    await waitFor(() => expect(create).not.toHaveBeenCalled());
  });

  it("коллексияи ХОЛӢ дар бадани сохтан умуман нест", async () => {
    const user = userEvent.setup();
    const { api, create } = makeApi();
    renderWithLocale(<DailyReportFormView api={api} today={TODAY} defaultProject="p-1" />);

    await user.click(screen.getByTestId("construction-daily-form-submit"));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    const body = create.mock.calls[0]?.[0] ?? {};
    expect(body).toMatchObject({ project: "p-1", report_date: TODAY });
    expect(body).not.toHaveProperty("work_entries");
    expect(body).not.toHaveProperty("issues");
  });

  it("сатри кор ба бадан меафтад", async () => {
    const user = userEvent.setup();
    const { api, create } = makeApi();
    renderWithLocale(<DailyReportFormView api={api} today={TODAY} defaultProject="p-1" />);

    await user.click(screen.getByText(tg("construction.dailyReports.work.addAction")));
    const rows = await screen.findAllByTestId("construction-daily-work-row");
    expect(rows).toHaveLength(1);

    await user.type(
      screen.getByLabelText(tg("construction.dailyReports.work.field.description"), {
        exact: false,
      }),
      "Бетонрезӣ"
    );
    await user.type(
      screen.getByLabelText(tg("construction.dailyReports.work.field.wbsNode"), { exact: false }),
      "w-1"
    );
    await user.click(screen.getByTestId("construction-daily-form-submit"));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    const body = (create.mock.calls[0]?.[0] ?? {}) as { work_entries?: unknown[] };
    expect(body.work_entries).toHaveLength(1);
  });
});

describe("DailyReportFormView — навсозӣ", () => {
  it("бахши ДАСТ НАРАСИДА дар `PATCH` умуман нест", async () => {
    // Маҳз ин камбудӣ метавонист ҳамаи сатрҳои коргаронро бо як таҳрири
    // «ҳарорат» нест кунад.
    const user = userEvent.setup();
    const report = makeReport();
    const { api, update } = makeApi(report);

    renderWithLocale(
      <DailyReportFormView mode="edit" report={report} api={api} today={TODAY} />
    );

    const temperature = screen.getByLabelText(tg("construction.dailyReports.field.temperature"), {
      exact: false,
    });
    await user.clear(temperature);
    await user.type(temperature, "25");
    await user.click(screen.getByTestId("construction-daily-form-submit"));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    const body = update.mock.calls[0]?.[1] ?? {};
    expect(body).toMatchObject({ expected_version: 4, temperature_c: "25" });
    expect(body).not.toHaveProperty("worker_entries");
    expect(body).not.toHaveProperty("work_entries");
    // `expected_version` низ ҳамчун аргументи алоҳида меравад.
    expect(update.mock.calls[0]?.[2]).toBe(4);
  });

  it("ҳисоботи ТАСДИҚШУДА таҳрир намешавад", () => {
    const report = makeReport({ status: "approved", is_editable: false });
    const { api } = makeApi(report);
    renderWithLocale(
      <DailyReportFormView mode="edit" report={report} api={api} today={TODAY} />
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByTestId("construction-daily-form-submit")).toBeNull();
  });
});

describe("DailyReportFormView — draft", () => {
  it("сабти маҳаллӣ пешниҳод мешавад, вале ХУДКОР татбиқ намегардад", async () => {
    const user = userEvent.setup();
    const report = makeReport();
    const key = draftKey({ reportId: report.id });
    window.localStorage.setItem(
      key,
      JSON.stringify({
        schema: DRAFT_SCHEMA_VERSION,
        savedAt: Date.now(),
        rowVersion: report.row_version,
        payload: { ...reportShape(report), worker_count: "99" },
      })
    );

    const { api } = makeApi(report);
    renderWithLocale(
      <DailyReportFormView mode="edit" report={report} api={api} today={TODAY} />
    );

    const banner = await screen.findByTestId("construction-daily-draft-banner");
    expect(banner).toBeTruthy();
    // То пахши тугма майдон қимати СЕРВЕРро дорад.
    expect(
      (
        screen.getByLabelText(tg("construction.dailyReports.field.workerCount"), {
          exact: false,
        }) as HTMLInputElement
      ).value
    ).toBe("12");

    await user.click(screen.getByText(tg("construction.common.restore")));

    await waitFor(() =>
      expect(
        (
          screen.getByLabelText(tg("construction.dailyReports.field.workerCount"), {
            exact: false,
          }) as HTMLInputElement
        ).value
      ).toBe("99")
    );
  });

  it("draft-и версияи КӮҲНА умуман пешниҳод намешавад", async () => {
    const report = makeReport({ row_version: 9 });
    window.localStorage.setItem(
      draftKey({ reportId: report.id }),
      JSON.stringify({
        schema: DRAFT_SCHEMA_VERSION,
        savedAt: Date.now(),
        // Версияи сабт аз версияи ҷории сервер фарқ мекунад: касе дигар
        // ҳисоботро иваз кард.
        rowVersion: 4,
        payload: { ...reportShape(report), worker_count: "99" },
      })
    );

    const { api } = makeApi(report);
    renderWithLocale(
      <DailyReportFormView mode="edit" report={report} api={api} today={TODAY} />
    );

    await waitFor(() =>
      expect(screen.queryByTestId("construction-daily-draft-banner")).toBeNull()
    );
  });
});

// =============================================================================
// Корти ҳисобот
// =============================================================================

describe("DailyReportDetailView", () => {
  it("гузариш `expected_version`-и ҷориро мефиристад", async () => {
    const user = userEvent.setup();
    const report = makeReport();
    const { api, submit } = makeApi(report);

    renderWithLocale(<DailyReportDetailView reportId="r-1" api={api} today={TODAY} />);

    const button = await screen.findByTestId("construction-daily-transition-submitted");
    await user.click(button);
    await user.click(await screen.findByRole("button", { name: tg("construction.common.confirm") }));

    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(submit.mock.calls[0]?.[1]).toMatchObject({ expected_version: 4 });
    expect(submit.mock.calls[0]?.[2]).toBe(4);
  });

  it("тасдиқ бе `construction.approve` ХОМӮШ аст, вале ПИНҲОН не", async () => {
    // Корбар бояд бидонад, ки чунин қадам вуҷуд дорад ва кадом ҳуқуқ намерасад.
    const report = makeReport({
      status: "submitted",
      allowed_transitions: [
        { to_status: "approved", requires_reason: false, required_permission: "construction.approve" },
      ],
    });
    const { api, approve } = makeApi(report);

    renderWithLocale(<DailyReportDetailView reportId="r-1" api={api} today={TODAY} />);

    const button = await screen.findByTestId("construction-daily-transition-approved");
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(approve).not.toHaveBeenCalled();
  });

  it("бе `construction.view` ҳеҷ дархост намеравад", () => {
    auth.state = makeAuthState({ permissions: [] });
    const { api, get } = makeApi();
    renderWithLocale(<DailyReportDetailView reportId="r-1" api={api} today={TODAY} />);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(get).not.toHaveBeenCalled();
  });
});

/** Шакли ҳамвори форма аз ҳисобот — барои сохтани draft-и эътиборнок. */
function reportShape(report: DailySiteReport): Record<string, unknown> {
  return {
    project: report.project,
    report_date: report.report_date,
    shift: report.shift,
    weather: report.weather,
    weather_source: report.weather_source,
    temperature_c: report.temperature_c ?? "",
    worker_count: String(report.worker_count),
    site_conditions: report.site_conditions,
    work_entries: [],
    worker_entries: [],
    equipment_entries: [],
    material_notes: [],
    issues: [],
  };
}
