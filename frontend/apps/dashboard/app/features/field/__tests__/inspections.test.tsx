// Тестҳои экранҳои санҷиш (`/field/inspections` ва `/field/inspections/[id]`).
//
// Даъвои МАРКАЗӢ: банди критикии афтода натиҷаи «Гузашт»-ро ПЕШАКӢ мебандад —
// корбар онро дар рӯйхат НАМЕБИНАД ва сабабро бо номи банд мехонад. Экрани
// «фиристем ва баъд хато нишон диҳем» дар объект қабулнашаванда аст: прораб
// бист банди checklist-ро пур мекунад ва даҳ сония интизор мешавад, то бифаҳмад,
// ки роҳ баста буд.
//
// Даъвои дуюм: филтри «имрӯза» ба СЕРВЕР меравад (`scheduled_at__gte/lte`), на
// ба телефон — вагарна `count`-и саҳифабандӣ дурӯғ мешуд.
//
// Даъвои сеюм: нуқси аз санҷиш сохташуда `source_inspection`-ро мефиристад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type { Inspection, InspectionItemResult, InspectionListItem } from "@buildhub/types";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, paginated } from "../../../components/__tests__/_harness/stubs";
import { FieldInspectionsView } from "../views/inspections-view";
import {
  FieldInspectionDetailView,
  inspectionOutcomeGate,
} from "../views/inspection-detail-view";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const PROJECT_ID = "p-1";
const INSPECTION_ID = "ins-1";

function item(overrides: Partial<InspectionItemResult> = {}): InspectionItemResult {
  return {
    id: "ir-1",
    item_key: "A1",
    title: "Ҳимояи заминӣ",
    is_critical: false,
    requires_evidence: false,
    sort_order: 1,
    result: "not_checked",
    comment: "",
    severity: "",
    corrective_action_required: false,
    checked_at: null,
    checked_by: null,
    row_version: 1,
    ...overrides,
  };
}

/** Санҷиши пурра; `allowed_actions` майдони НАВи backend аст (ниг. view). */
function makeInspection(overrides: Partial<Inspection> = {}, actions: unknown[] = []): Inspection {
  const base: Inspection = {
    id: INSPECTION_ID,
    project: PROJECT_ID,
    location: "loc-1",
    template: null,
    template_version: 1,
    title: "Санҷиши барқ",
    inspection_type: "electrical",
    status: "in_progress",
    inspector: "u-1",
    scheduled_at: "2026-08-14T09:00:00Z",
    started_at: "2026-08-14T09:05:00Z",
    completed_at: null,
    conditions_due_at: null,
    result_summary: {},
    reopened_count: 0,
    approved_at: null,
    created_at: "2026-08-14T08:00:00Z",
    updated_at: "2026-08-14T09:05:00Z",
    row_version: 4,
    notes: "",
    template_snapshot: {},
    approved_by: null,
    item_results: [],
    evidence: [],
    approvals: [],
    allowed_transitions: [],
    allowed_actions: [],
    ...overrides,
  };
  return { ...base, allowed_actions: actions } as unknown as Inspection;
}

function listRow(): InspectionListItem {
  const full = makeInspection();
  const {
    notes: _notes,
    template_snapshot: _snapshot,
    approved_by: _approvedBy,
    item_results: _items,
    evidence: _evidence,
    approvals: _approvals,
    allowed_transitions: _transitions,
    ...rest
  } = full;
  return rest;
}

interface DetailOptions {
  inspection?: Inspection;
  permissions?: readonly string[];
  api?: Record<string, unknown>;
  defectsApi?: Record<string, unknown>;
}

interface DetailHarness {
  get: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  submitResults: ReturnType<typeof vi.fn>;
  createDefect: ReturnType<typeof vi.fn>;
}

function mountDetail(options: DetailOptions = {}): DetailHarness {
  const {
    inspection = makeInspection(),
    permissions = ["construction.view", "construction.manage"],
  } = options;

  const harness: DetailHarness = {
    get: vi.fn(() => Promise.resolve(inspection)),
    start: vi.fn(() => Promise.resolve(inspection)),
    submitResults: vi.fn(() => Promise.resolve(inspection)),
    createDefect: vi.fn(() => Promise.resolve({ id: "df-1" })),
  };

  const client = {
    construction: {
      inspections: {
        list: vi.fn(),
        get: harness.get,
        start: harness.start,
        submitResults: harness.submitResults,
        cancel: vi.fn(),
        reopen: vi.fn(),
        requestEvidenceUpload: vi.fn(),
        completeEvidenceUpload: vi.fn(),
        ...(options.api ?? {}),
      },
      defects: { create: harness.createDefect, ...(options.defectsApi ?? {}) },
    },
  };

  auth.state = {
    ...makeAuthState({ permissions, client: client as never }),
    me: { user: { id: "u-1" }, companies: [] } as unknown as AuthState["me"],
  };

  renderWithLocale(<FieldInspectionDetailView inspectionId={INSPECTION_ID} />);
  return harness;
}

beforeEach(() => {
  resetNavigation("/field/inspections");
});

afterEach(() => {
  auth.state = null;
});

// =============================================================================
// 1. Дарвозаи натиҷа — функсияи СОФ
// =============================================================================

describe("санҷиш · дарвозаи натиҷа", () => {
  it("бе афтодан танҳо «Гузашт» имконпазир аст", () => {
    const gate = inspectionOutcomeGate(
      [
        { item_key: "A1", is_critical: true },
        { item_key: "A2", is_critical: false },
      ],
      { A1: "pass", A2: "not_applicable" }
    );
    expect(gate.allowed).toEqual(["passed"]);
    expect(gate.criticalFailures).toEqual([]);
    expect(gate.unanswered).toEqual([]);
  });

  it("афтодани ҒАЙРИкритикӣ байни «шартан» ва «афтод» интихоб медиҳад", () => {
    const gate = inspectionOutcomeGate(
      [
        { item_key: "A1", is_critical: true },
        { item_key: "A2", is_critical: false },
      ],
      { A1: "pass", A2: "fail" }
    );
    expect(gate.allowed).toEqual(["conditional", "failed"]);
    expect(gate.criticalFailures).toEqual([]);
  });

  it("афтодани КРИТИКӢ танҳо «афтод» мемонад", () => {
    const gate = inspectionOutcomeGate(
      [
        { item_key: "A1", is_critical: true },
        { item_key: "A2", is_critical: false },
      ],
      { A1: "fail", A2: "fail" }
    );
    expect(gate.allowed).toEqual(["failed"]);
    expect(gate.allowed).not.toContain("passed");
    expect(gate.criticalFailures).toEqual(["A1"]);
  });

  it("банди беҷавоб ошкоро ном бурда мешавад", () => {
    const gate = inspectionOutcomeGate([{ item_key: "A1", is_critical: false }], {});
    expect(gate.unanswered).toEqual(["A1"]);
  });
});

// =============================================================================
// 2. Дарвоза дар ЭКРАН — пеш аз дархост
// =============================================================================

describe("санҷиш · банди критикӣ дар экран", () => {
  it("банди критикии афтода «Гузашт»-ро аз рӯйхат МЕБАРОРАД", async () => {
    mountDetail({
      inspection: makeInspection(
        {
          item_results: [
            item({ id: "ir-1", item_key: "A1", title: "Заминӣ", is_critical: true }),
            item({ id: "ir-2", item_key: "A2", title: "Кабел", is_critical: false }),
          ],
        },
        [
          {
            action: "submit-results",
            to_status: "passed",
            requires_reason: false,
            required_permission: "construction.manage",
          },
        ]
      ),
    });

    // `selector` ҳатмист: корти бахш ҳамон номро дар `aria-label` дорад.
    const outcome = (await screen.findByLabelText(/^Натиҷаи умумӣ/, {
      selector: "select",
    })) as HTMLSelectElement;
    const optionsOf = (select: HTMLSelectElement): string[] =>
      [...select.options].map((option) => option.value);

    // Ҳанӯз ҳеҷ банд наафтодааст, вале ҳеҷ ҷавоб ҳам нест — «Гузашт» ҳаст.
    fireEvent.change(screen.getByLabelText(/^Ҷавоб/, { selector: "#bhfl-ins-result-A1" }), {
      target: { value: "pass" },
    });
    fireEvent.change(screen.getByLabelText(/^Ҷавоб/, { selector: "#bhfl-ins-result-A2" }), {
      target: { value: "pass" },
    });
    await waitFor(() => expect(optionsOf(outcome)).toContain("passed"));

    // Банди КРИТИКӢ афтод — «Гузашт» ФАВРАН нест мешавад…
    fireEvent.change(screen.getByLabelText(/^Ҷавоб/, { selector: "#bhfl-ins-result-A1" }), {
      target: { value: "fail" },
    });
    await waitFor(() => expect(optionsOf(outcome)).not.toContain("passed"));
    expect(optionsOf(outcome)).toContain("failed");

    // …ва сабаб бо НОМИ банд навишта мешавад, на «хатои умумӣ».
    const warning = screen.getByTestId("field-inspection-critical");
    expect(warning).toHaveTextContent(t("field.inspection.criticalBlocked"));
    expect(warning).toHaveTextContent("Заминӣ");
  });

  it("банди беҷавоб дархостро УМУМАН намефиристад", async () => {
    const api = mountDetail({
      inspection: makeInspection(
        { item_results: [item({ item_key: "A1", title: "Заминӣ" })] },
        [
          {
            action: "submit-results",
            to_status: "failed",
            requires_reason: false,
            required_permission: "construction.manage",
          },
        ]
      ),
    });

    fireEvent.click(
      await screen.findByRole("button", { name: t("field.inspection.submitResults") })
    );

    expect(await screen.findByText(t("field.inspection.notCheckedBlocked"))).toBeInTheDocument();
    expect(api.submitResults).not.toHaveBeenCalled();
  });

  it("натиҷаи иҷозатдодашуда бо `expected_version` мефиристад", async () => {
    const api = mountDetail({
      inspection: makeInspection(
        {
          item_results: [
            item({ id: "ir-1", item_key: "A1", title: "Заминӣ", is_critical: true }),
          ],
        },
        [
          {
            action: "submit-results",
            to_status: "failed",
            requires_reason: false,
            required_permission: "construction.manage",
          },
        ]
      ),
    });

    fireEvent.change(
      await screen.findByLabelText(/^Ҷавоб/, { selector: "#bhfl-ins-result-A1" }),
      { target: { value: "fail" } }
    );
    fireEvent.click(screen.getByRole("button", { name: t("field.inspection.submitResults") }));

    await waitFor(() => expect(api.submitResults).toHaveBeenCalledTimes(1));
    const call = api.submitResults.mock.calls[0] as unknown[];
    expect(call[0]).toBe(INSPECTION_ID);
    expect(call[1]).toMatchObject({
      expected_version: 4,
      outcome: "failed",
      items: [{ item_key: "A1", result: "fail" }],
    });
    expect(call[2]).toBe(4);
  });
});

// =============================================================================
// 3. Амалҳо аз `allowed_actions`-и сервер
// =============================================================================

describe("санҷиш · амалҳо", () => {
  it("`start` аз рӯйхати сервер меояд ва бе сабаб мефиристад", async () => {
    const api = mountDetail({
      inspection: makeInspection({ status: "scheduled" }, [
        {
          action: "start",
          to_status: "in_progress",
          requires_reason: false,
          required_permission: "construction.manage",
        },
      ]),
    });

    fireEvent.click(await screen.findByRole("button", { name: t("field.inspection.start") }));
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(1));
    expect(api.start.mock.calls[0]?.[1]).toBe(4);
  });

  it("`reopen` бе иҷозати `construction.approve` тугма НАДОРАД", async () => {
    mountDetail({
      permissions: ["construction.view", "construction.manage"],
      inspection: makeInspection({ status: "passed" }, [
        {
          action: "reopen",
          to_status: "in_progress",
          requires_reason: true,
          required_permission: "construction.approve",
        },
      ]),
    });

    await screen.findByText(new RegExp(t("field.reporting.noActions")));
    expect(
      screen.queryByRole("button", { name: t("field.dailyReport.action.reopened") })
    ).not.toBeInTheDocument();
  });

  it("бо иҷозат ҳамон `reopen` пайдо мешавад ва сабабро ТАЛАБ мекунад", async () => {
    const reopen = vi.fn(() => Promise.resolve(makeInspection()));
    mountDetail({
      permissions: ["construction.view", "construction.manage", "construction.approve"],
      inspection: makeInspection({ status: "passed" }, [
        {
          action: "reopen",
          to_status: "in_progress",
          requires_reason: true,
          required_permission: "construction.approve",
        },
      ]),
      api: { reopen },
    });

    fireEvent.click(
      await screen.findByRole("button", { name: t("field.dailyReport.action.reopened") })
    );
    fireEvent.click(await screen.findByRole("button", { name: t("field.reporting.confirm") }));
    expect(await screen.findByText(t("field.reporting.reasonRequired"))).toBeInTheDocument();
    expect(reopen).not.toHaveBeenCalled();
  });
});

// =============================================================================
// 4. Далели суратӣ — панели МУШТАРАК ва аз рӯи `requires_evidence`-и сервер
// =============================================================================

describe("санҷиш · далели суратӣ", () => {
  it("панели акс барои банде мебарояд, ки СЕРВЕР далел талаб мекунад", async () => {
    mountDetail({
      inspection: makeInspection(
        {
          item_results: [
            item({ id: "ir-1", item_key: "A1", title: "Заминӣ", requires_evidence: true }),
            item({ id: "ir-2", item_key: "A2", title: "Кабел", requires_evidence: false }),
          ],
        },
        []
      ),
    });

    // Як панел барои банди A1 + як панели УМУМИИ санҷиш. Барои A2 панел нест:
    // бисту як панели акс дар экрани 360px рӯйхати checklist-ро ба рӯйхати
    // тугмаҳо табдил медод.
    const pickers = await screen.findAllByTestId("field-photo-picker");
    expect(pickers).toHaveLength(2);
  });

  it("бе банди далелхоҳ ТАНҲО панели умумӣ мемонад", async () => {
    mountDetail({
      inspection: makeInspection(
        { item_results: [item({ item_key: "A1", requires_evidence: false })] },
        []
      ),
    });

    const pickers = await screen.findAllByTestId("field-photo-picker");
    expect(pickers).toHaveLength(1);
  });
});

// =============================================================================
// 5. Нуқс аз санҷиш
// =============================================================================

describe("санҷиш · нуқси пайваста", () => {
  it("тугмаи «Нуқс сохтан» пайванди `source_inspection`-ро мефиристад", async () => {
    const api = mountDetail({
      inspection: makeInspection({ location: "loc-77" }, []),
    });

    fireEvent.click(await screen.findByTestId("field-create-defect"));
    fireEvent.change(await screen.findByLabelText(/^Сарлавҳа/), {
      target: { value: "Кабели луч" },
    });
    fireEvent.click(screen.getByRole("button", { name: t("field.reporting.confirm") }));

    await waitFor(() => expect(api.createDefect).toHaveBeenCalledTimes(1));
    expect(api.createDefect.mock.calls[0]?.[0]).toMatchObject({
      project: PROJECT_ID,
      location: "loc-77",
      title: "Кабели луч",
      source_inspection: INSPECTION_ID,
    });
  });

  it("бе сарлавҳа нуқс сохта НАМЕШАВАД", async () => {
    const api = mountDetail({ inspection: makeInspection({ title: "" }, []) });

    fireEvent.click(await screen.findByTestId("field-create-defect"));
    fireEvent.click(await screen.findByRole("button", { name: t("field.reporting.confirm") }));
    expect(api.createDefect).not.toHaveBeenCalled();
  });
});

// =============================================================================
// 6. Филтри «имрӯза» — дар СЕРВЕР
// =============================================================================

describe("санҷиш · филтри имрӯза", () => {
  function mountList(): ReturnType<typeof vi.fn> {
    const list = vi.fn(() => Promise.resolve(paginated([listRow()])));
    const client = {
      projects: () => Promise.resolve(paginated([{ id: PROJECT_ID, name: "Tower A", code: "TWR" }])),
      construction: {
        inspections: { list, get: vi.fn(), start: vi.fn(), submitResults: vi.fn(), cancel: vi.fn(), reopen: vi.fn(), requestEvidenceUpload: vi.fn(), completeEvidenceUpload: vi.fn() },
        defects: { create: vi.fn() },
      },
    };
    auth.state = {
      ...makeAuthState({ permissions: ["construction.view"], client: client as never }),
      me: { user: { id: "u-1" }, companies: [] } as unknown as AuthState["me"],
    };
    renderWithLocale(<FieldInspectionsView />);
    return list;
  }

  it("сарҳадҳои рӯзро ба СЕРВЕР мефиристад, на дар телефон филтр мекунад", async () => {
    const list = mountList();
    await waitFor(() => expect(list).toHaveBeenCalled());

    const params = list.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(typeof params.scheduled_at__gte).toBe("string");
    expect(typeof params.scheduled_at__lte).toBe("string");
    // Мӯҳри ПУРРА бо минтақаи вақт — на санаи соддаи `2026-08-14`. Санаи содда
    // дар минтақаи ФАЪОЛи сервер шарҳ дода мешуд ва «имрӯзи» прораб бо «имрӯзи»
    // сервер фарқ мекард (ниг. docstring-и `InspectionFieldFilter`).
    expect(String(params.scheduled_at__gte)).toMatch(/T.*Z$/);
    expect(String(params.scheduled_at__lte)).toMatch(/T.*Z$/);
  });

  it("«Ҳама» ҳамон филтрро БАРМЕДОРАД", async () => {
    const list = mountList();
    await waitFor(() => expect(list).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: t("field.inspection.all") }));
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));

    const params = list.mock.calls[1]?.[0] as Record<string, unknown>;
    expect(params.scheduled_at__gte).toBeUndefined();
    expect(params.scheduled_at__lte).toBeUndefined();
  });
});
