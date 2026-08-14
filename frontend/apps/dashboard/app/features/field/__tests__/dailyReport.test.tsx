// Тестҳои экрани «Ҳисоботи рӯзона» (`/field/daily-report`).
//
// Панҷ даъвои асосӣ, ва ҳар кадоме камбудии ВОҚЕИРО мебандад:
//
//   1. матритсаи гузариш аз СЕРВЕР меояд — тест рӯйхати ғайриоддиеро медиҳад,
//      ки ҳеҷ матритсаи frontend-ӣ онро намесохт;
//   2. `requires_reason` майдони сабабро ҲАТМӢ мекунад ва санҷиш дар МИЗОҶ рух
//      медиҳад — бе он рафтуомади беҳуда дар шабакаи заиф даҳ сония буд;
//   3. 409 диалоги ихтилофро мекушояд ва ҲЕҶ бознавишти хомӯш намешавад;
//   4. draft пас аз қатъи пайваст боқӣ мемонад, вале серверро ХОМӮШОНА иваз
//      намекунад;
//   5. амале, ки корбар иҷозат надорад, ТУГМА надорад — на тугмаи ғайрифаъол ва
//      на «хато баъди пахш».

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type { DailySiteReport, DailySiteReportListItem, Paginated } from "@buildhub/types";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, paginated } from "../../../components/__tests__/_harness/stubs";
import {
  FIELD_DRAFT_SCHEMA,
  fieldDraftKey,
} from "../views/reporting-shared";
import { FieldDailyReportView, emptyDailyForm } from "../views/daily-report-view";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const USER_ID = "u-1";
const PROJECT_ID = "p-1";
const REPORT_ID = "dr-1";

function makeMe(): AuthState["me"] {
  return {
    user: { id: USER_ID, email: "brigadir@demo.local", full_name: "Аҳмад Раҳимов" },
    current_company_id: "company-1",
    permissions: [],
    companies: [],
  } as unknown as AuthState["me"];
}

function makeReport(overrides: Partial<DailySiteReport> = {}): DailySiteReport {
  return {
    id: REPORT_ID,
    project: PROJECT_ID,
    report_date: "2026-08-14",
    shift: "day",
    status: "draft",
    author: "u-9",
    supervisor: null,
    weather: "clear",
    weather_source: "manual",
    temperature_c: "27.0",
    site_conditions: "хушк",
    worker_count: 12,
    submitted_at: null,
    approved_at: null,
    reject_reason: "",
    is_editable: true,
    allowed_transitions: [],
    work_entries: [],
    worker_entries: [],
    equipment_entries: [],
    material_notes: [],
    issues: [],
    attachments: [],
    created_by: null,
    created_at: "2026-08-14T05:00:00Z",
    updated_at: "2026-08-14T05:00:00Z",
    row_version: 7,
    ...overrides,
  };
}

function listItem(): DailySiteReportListItem {
  const full = makeReport();
  return {
    id: full.id,
    project: full.project,
    report_date: full.report_date,
    shift: full.shift,
    status: full.status,
    author: full.author,
    supervisor: full.supervisor,
    weather: full.weather,
    temperature_c: full.temperature_c,
    worker_count: full.worker_count,
    submitted_at: full.submitted_at,
    approved_at: full.approved_at,
    created_at: full.created_at,
    row_version: full.row_version,
  };
}

interface MountOptions {
  report?: DailySiteReport | null;
  permissions?: readonly string[];
  /** Дубли `dailyReports` — агар дода шавад, пурра ҷои пешфарзро мегирад. */
  api?: Record<string, unknown>;
}

interface Harness {
  list: ReturnType<typeof vi.fn>;
  get: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  submit: ReturnType<typeof vi.fn>;
  approve: ReturnType<typeof vi.fn>;
  reject: ReturnType<typeof vi.fn>;
  reopen: ReturnType<typeof vi.fn>;
}

function mount(options: MountOptions = {}): Harness {
  const { report = makeReport(), permissions = ["construction.view", "construction.manage"] } =
    options;

  const page: Paginated<DailySiteReportListItem> =
    report === null ? paginated<DailySiteReportListItem>([]) : paginated([listItem()]);

  const harness: Harness = {
    list: vi.fn(() => Promise.resolve(page)),
    get: vi.fn(() => Promise.resolve(report)),
    create: vi.fn(() => Promise.resolve(report)),
    update: vi.fn(() => Promise.resolve(report)),
    submit: vi.fn(() => Promise.resolve(report)),
    approve: vi.fn(() => Promise.resolve(report)),
    reject: vi.fn(() => Promise.resolve(report)),
    reopen: vi.fn(() => Promise.resolve(report)),
  };

  const client = {
    projects: () => Promise.resolve(paginated([{ id: PROJECT_ID, name: "Tower A", code: "TWR" }])),
    construction: { dailyReports: { ...harness, ...(options.api ?? {}) } },
  };

  auth.state = {
    ...makeAuthState({ permissions, client: client as never }),
    me: makeMe(),
  };

  renderWithLocale(<FieldDailyReportView />);
  return harness;
}

/**
 * Лоиҳаро интихоб мекунад — то он ҳеҷ дархости ҳисобот намеравад.
 *
 * `selector: "select"` ҳатмист: корти бахш ҳамон номро дар `aria-label`-и худ
 * дорад ва бе филтр RTL ду мувофиқат меёбад.
 */
async function chooseProject(): Promise<void> {
  const select = await screen.findByLabelText(/^Лоиҳа/, { selector: "select" });
  fireEvent.change(select, { target: { value: PROJECT_ID } });
}

beforeEach(() => {
  resetNavigation("/field/daily-report");
});

afterEach(() => {
  auth.state = null;
});

// =============================================================================
// 1. Матритсаи гузариш — аз СЕРВЕР
// =============================================================================

describe("ҳисоботи рӯзона · гузаришҳо", () => {
  it("МАҲЗ ҳамон гузаришҳоро нишон медиҳад, ки сервер дод", async () => {
    // *** ЧАРО ИН РӮЙХАТ ҒАЙРИОДДИСТ ***
    // Дар матритсаи ҳақиқии backend аз `draft` танҳо `submitted` дастрас аст.
    // Ин ҷо сервер `approved`-ро низ медиҳад. Агар frontend нусхаи худи
    // матритсаро медошт, ин тугма ҲЕҶ ГОҲ намебаромад — ва маҳз ҳамин фарқ
    // исбот мекунад, ки манбаъ сервер аст, на код.
    mount({
      report: makeReport({
        status: "draft",
        allowed_transitions: [
          { to_status: "submitted", requires_reason: false, required_permission: "construction.manage" },
          { to_status: "approved", requires_reason: false, required_permission: "construction.manage" },
        ],
      }),
    });
    await chooseProject();

    expect(
      await screen.findByRole("button", { name: t("field.dailyReport.action.submitted") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("field.dailyReport.action.approved") })
    ).toBeInTheDocument();
    // …ва ҳеҷ гузариши «изофӣ» аз ҷои дигар пайдо намешавад.
    expect(
      screen.queryByRole("button", { name: t("field.dailyReport.action.rejected") })
    ).not.toBeInTheDocument();
  });

  it("рӯйхати ХОЛИИ сервер маънои «амале нест»-ро дорад", async () => {
    mount({ report: makeReport({ status: "approved", allowed_transitions: [] }) });
    await chooseProject();

    expect(await screen.findByText(new RegExp(t("field.reporting.noActions")))).toBeInTheDocument();
  });

  it("амале, ки корбар иҷозат надорад, ТУГМА надорад", async () => {
    // Прораб `construction.approve` надорад. Тугма набояд ғайрифаъол бошад — он
    // умуман набояд вуҷуд дошта бошад, вагарна ҳар рӯз як умеди беҳуда ва як 403.
    mount({
      permissions: ["construction.view", "construction.manage"],
      report: makeReport({
        status: "submitted",
        author: "u-9",
        allowed_transitions: [
          { to_status: "approved", requires_reason: false, required_permission: "construction.approve" },
          { to_status: "rejected", requires_reason: true, required_permission: "construction.approve" },
          { to_status: "draft", requires_reason: false, required_permission: "construction.manage" },
        ],
      }),
    });
    await chooseProject();

    expect(
      await screen.findByRole("button", { name: t("field.dailyReport.action.draft") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("field.dailyReport.action.approved") })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("field.dailyReport.action.rejected") })
    ).not.toBeInTheDocument();
  });

  it("муаллиф ҳисоботи ХУДРО тасдиқ карда наметавонад — тугма нест ва сабаб навишта шудааст", async () => {
    mount({
      permissions: ["construction.view", "construction.manage", "construction.approve"],
      report: makeReport({
        status: "submitted",
        author: USER_ID,
        allowed_transitions: [
          { to_status: "approved", requires_reason: false, required_permission: "construction.approve" },
          { to_status: "rejected", requires_reason: true, required_permission: "construction.approve" },
        ],
      }),
    });
    await chooseProject();

    // Иҷозат ҲАСТ, вале муаллиф ҳамин корбар аст.
    expect(await screen.findByText(t("field.dailyReport.selfApprove"))).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("field.dailyReport.action.approved") })
    ).not.toBeInTheDocument();
    // …ва рад кардан ҳамоно дастрас аст — манъ танҳо ба ТАСДИҚ тааллуқ дорад.
    expect(
      screen.getByRole("button", { name: t("field.dailyReport.action.rejected") })
    ).toBeInTheDocument();
  });
});

// =============================================================================
// 2. Сабаби ҲАТМӢ
// =============================================================================

describe("ҳисоботи рӯзона · сабаби ҳатмӣ", () => {
  it("`requires_reason` майдони сабабро мекушояд ва бе он ДАРХОСТ намефиристад", async () => {
    const api = mount({
      permissions: ["construction.view", "construction.manage", "construction.approve"],
      report: makeReport({
        status: "submitted",
        author: "u-9",
        allowed_transitions: [
          { to_status: "rejected", requires_reason: true, required_permission: "construction.approve" },
        ],
      }),
    });
    await chooseProject();

    fireEvent.click(
      await screen.findByRole("button", { name: t("field.dailyReport.action.rejected") })
    );

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();

    // Тасдиқ бо сабаби ХОЛӢ: хато дар назди майдон, ва ҳеҷ дархост.
    fireEvent.click(screen.getByRole("button", { name: t("field.reporting.confirm") }));
    expect(await screen.findByText(t("field.reporting.reasonRequired"))).toBeInTheDocument();
    expect(api.reject).not.toHaveBeenCalled();

    // Бо сабаб — дархост меравад ва маҳз ҳамон матн бо `expected_version`.
    fireEvent.change(screen.getByLabelText(new RegExp(t("field.reporting.reason"))), {
      target: { value: "бетон нарасид" },
    });
    fireEvent.click(screen.getByRole("button", { name: t("field.reporting.confirm") }));

    await waitFor(() => expect(api.reject).toHaveBeenCalledTimes(1));
    const call = api.reject.mock.calls[0] as unknown[];
    expect(call[0]).toBe(REPORT_ID);
    expect(call[1]).toMatchObject({ reason: "бетон нарасид", expected_version: 7 });
    expect(call[2]).toBe(7);
  });

  it("гузариши БЕ сабаб диалог намекушояд ва фавран меравад", async () => {
    const api = mount({
      report: makeReport({
        status: "draft",
        allowed_transitions: [
          { to_status: "submitted", requires_reason: false, required_permission: "construction.manage" },
        ],
      }),
    });
    await chooseProject();

    fireEvent.click(
      await screen.findByRole("button", { name: t("field.dailyReport.action.submitted") })
    );
    await waitFor(() => expect(api.submit).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

// =============================================================================
// 3. Ихтилофи версия
// =============================================================================

describe("ҳисоботи рӯзона · ихтилофи версия", () => {
  it("409 `stale_version` диалог мекушояд ва ҳеҷ чиз хомӯшона бознавишта намешавад", async () => {
    const stale = new ApiClientError(409, {
      code: "stale_version",
      message: "Сабт тағйир ёфт.",
      details: null,
      request_id: "req-42",
    });
    const submit = vi.fn(() => Promise.reject(stale));

    const api = mount({
      report: makeReport({
        status: "draft",
        allowed_transitions: [
          { to_status: "submitted", requires_reason: false, required_permission: "construction.manage" },
        ],
      }),
      api: { submit },
    });
    await chooseProject();

    fireEvent.click(
      await screen.findByRole("button", { name: t("field.dailyReport.action.submitted") })
    );

    expect(await screen.findByText(t("field.reporting.conflictTitle"))).toBeInTheDocument();
    expect(screen.getByText("req-42")).toBeInTheDocument();
    // Такрори ХУДКОР вуҷуд надорад: дархост ЯК бор рафт ва қарор бо корбар аст.
    expect(submit).toHaveBeenCalledTimes(1);
    expect(api.update).not.toHaveBeenCalled();
  });

  it("хатои ОДДӢ диалоги ихтилофро НАМЕКУШОЯД", async () => {
    // Ҷудокунӣ муҳим аст: «сабти тозаро гиред ва такрор кунед» барои хатои
    // қоидаи домен маслиҳати нодуруст аст — такрор ҳамон натиҷаро медиҳад.
    const submit = vi.fn(() =>
      Promise.reject(
        new ApiClientError(422, {
          code: "daily_report_transition_invalid",
          message: "Гузариш имконнопазир аст.",
          details: null,
          request_id: "req-9",
        })
      )
    );
    mount({
      report: makeReport({
        status: "draft",
        allowed_transitions: [
          { to_status: "submitted", requires_reason: false, required_permission: "construction.manage" },
        ],
      }),
      api: { submit },
    });
    await chooseProject();

    fireEvent.click(
      await screen.findByRole("button", { name: t("field.dailyReport.action.submitted") })
    );
    await waitFor(() => expect(submit).toHaveBeenCalled());
    expect(screen.queryByText(t("field.reporting.conflictTitle"))).not.toBeInTheDocument();
  });

  it("хатои `author_cannot_approve` ҷумлаи ФАҲМО медиҳад, на «хатои номаълум»", async () => {
    const approve = vi.fn(() =>
      Promise.reject(
        new ApiClientError(422, {
          code: "daily_report_transition_invalid",
          message: "Муаллиф ҳисоботи худро тасдиқ карда наметавонад.",
          details: { reason: "author_cannot_approve", author: "u-9" },
          request_id: "req-7",
        })
      )
    );
    mount({
      permissions: ["construction.view", "construction.manage", "construction.approve"],
      report: makeReport({
        status: "submitted",
        author: "u-9",
        allowed_transitions: [
          { to_status: "approved", requires_reason: false, required_permission: "construction.approve" },
        ],
      }),
      api: { approve },
    });
    await chooseProject();

    fireEvent.click(
      await screen.findByRole("button", { name: t("field.dailyReport.action.approved") })
    );
    await waitFor(() => expect(approve).toHaveBeenCalled());
    expect(await screen.findByText(t("field.dailyReport.selfApprove"))).toBeInTheDocument();
    expect(screen.queryByText(t("field.errors.unknown"))).not.toBeInTheDocument();
  });
});

// =============================================================================
// 4. Draft-и маҳаллӣ
// =============================================================================

describe("ҳисоботи рӯзона · draft-и маҳаллӣ", () => {
  it("сабти нигоҳдошташуда ПЕШНИҲОД мешавад ва серверро ХОМӮШОНА иваз намекунад", async () => {
    // Сабти «пеш аз қатъи пайваст»: корбар шароити объектро навишт, tab аз
    // хотира баромад, ва сатр дар телефон монд.
    const key = fieldDraftKey({ reportId: REPORT_ID });
    window.localStorage.setItem(
      key,
      JSON.stringify({
        schema: FIELD_DRAFT_SCHEMA,
        savedAt: Date.now(),
        rowVersion: 7,
        payload: { ...emptyDailyForm(), site_conditions: "борони сахт", worker_count: "31" },
      })
    );

    mount({ report: makeReport({ site_conditions: "хушк" }) });
    await chooseProject();

    // Пешниҳод ҳаст…
    expect(await screen.findByText(t("field.dailyReport.draftFound"))).toBeInTheDocument();
    // …вале то қабули ОШКОР маълумоти СЕРВЕР дар форма мемонад.
    const conditions = screen.getByLabelText(
      new RegExp(t("field.dailyReport.siteConditions"))
    ) as HTMLTextAreaElement;
    expect(conditions.value).toBe("хушк");

    fireEvent.click(screen.getByRole("button", { name: t("field.dailyReport.draftRestore") }));
    await waitFor(() => expect(conditions.value).toBe("борони сахт"));
  });

  it("рад кардани сабт онро аз телефон МЕБАРДОРАД", async () => {
    const key = fieldDraftKey({ reportId: REPORT_ID });
    window.localStorage.setItem(
      key,
      JSON.stringify({
        schema: FIELD_DRAFT_SCHEMA,
        savedAt: Date.now(),
        rowVersion: 7,
        payload: { ...emptyDailyForm(), site_conditions: "борони сахт" },
      })
    );

    mount();
    await chooseProject();
    fireEvent.click(
      await screen.findByRole("button", { name: t("field.dailyReport.draftDiscard") })
    );

    await waitFor(() => expect(window.localStorage.getItem(key)).toBeNull());
  });

  it("сабти ба версияи КӮҲНА баста пешниҳод НАМЕШАВАД", async () => {
    // Версияи сервер пеш рафт — яъне ҳамкор сатрро тағйир дод. Барқарорсозӣ дар
    // ин ҳолат кори ӯро хомӯшона нест мекард.
    const key = fieldDraftKey({ reportId: REPORT_ID });
    window.localStorage.setItem(
      key,
      JSON.stringify({
        schema: FIELD_DRAFT_SCHEMA,
        savedAt: Date.now(),
        rowVersion: 3,
        payload: { ...emptyDailyForm(), site_conditions: "борони сахт" },
      })
    );

    mount({ report: makeReport({ row_version: 7 }) });
    await chooseProject();

    await screen.findByLabelText(new RegExp(t("field.dailyReport.siteConditions")));
    expect(screen.queryByText(t("field.dailyReport.draftFound"))).not.toBeInTheDocument();
  });

  it("пас аз нигоҳдории муваффақ сабти маҳаллӣ бардошта мешавад", async () => {
    const api = mount({ report: makeReport() });
    await chooseProject();

    const conditions = await screen.findByLabelText(
      new RegExp(t("field.dailyReport.siteConditions"))
    );
    fireEvent.change(conditions, { target: { value: "шамол" } });
    fireEvent.click(screen.getByRole("button", { name: t("field.reporting.save") }));

    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    const call = api.update.mock.calls[0] as unknown[];
    expect(call[2]).toBe(7);
    expect(call[1]).toMatchObject({ expected_version: 7, site_conditions: "шамол" });
    await waitFor(() =>
      expect(window.localStorage.getItem(fieldDraftKey({ reportId: REPORT_ID }))).toBeNull()
    );
  });
});

// =============================================================================
// 5. Ростқавлии матн
// =============================================================================

describe("ҳисоботи рӯзона · ростқавлии матн", () => {
  it("«нигоҳ дошта шуд» ТАНҲО баъди ҷавоби муваффақ пайдо мешавад", async () => {
    const update = vi.fn(
      () =>
        new Promise<DailySiteReport>(() => {
          // Ваъдае, ки ҲЕҶ ГОҲ ҳал намешавад — ҳамон ҳолати шабакаи «часпида».
        })
    );
    mount({ api: { update } });
    await chooseProject();

    fireEvent.click(await screen.findByRole("button", { name: t("field.reporting.save") }));
    await waitFor(() => expect(update).toHaveBeenCalled());

    expect(screen.queryByText(t("field.reporting.saved"))).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("field.reporting.saving") })).toBeDisabled();
  });
});
