// Тестҳои саҳифаи `/construction/inspections/[inspectionId]`.
//
// ЧОР САМТИ АСОСӢ:
//   1. ҶАМЪБАСТ — рақамҳо аз сатрҳои НИГОҲДОШТАи `item_results` ҳисоб
//      мешаванд, на аз ҳолати форма;
//   2. ТУГМАҲО — танҳо аз `allowed_transitions`-и сервер; иҷозати норасо
//      тугмаро хомӯш мекунад, вале пинҳон намекунад;
//   3. `expected_version` — пешниҳоди натиҷа версияи ҷавоби ОХИРИНи серверро
//      мефиристад;
//   4. ҲОЛАТҲО — гейти иҷозат, 404, checklist-и холӣ ва истиноди нуқси
//      вобаста.
//
// Мисли тестҳои дигар: `createConstructionApi`-и ВОҚЕӢ бо HTTP-и санҷишӣ —
// stub-и дастӣ роҳи нодурустро пинҳон мекард (дарси Phase 4.5).

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type {
  ConstructionDefectListItem,
  Inspection,
  InspectionItemResult,
} from "@buildhub/types";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  makeConstructionClient,
  makeProject,
  paginated,
  type RouteHandler,
  type TestConstructionHttp,
} from "../../../../features/construction/docs/__tests__/_support";
import DetailPage from "../[inspectionId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const BASE = "/construction/inspections/insp-1/";
const HISTORY = `${BASE}history/`;
const SUBMIT = `${BASE}submit-results/`;
const DEFECTS = "/construction/defects/";

function makeItemResult(overrides: Partial<InspectionItemResult> = {}): InspectionItemResult {
  return {
    id: "res-1",
    item_key: "itm-1",
    title: "Санҷиши қолаб",
    is_critical: false,
    requires_evidence: false,
    sort_order: 0,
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

function makeInspection(overrides: Partial<Inspection> = {}): Inspection {
  return {
    id: "insp-1",
    project: "project-1",
    location: null,
    template: null,
    template_version: 0,
    title: "Санҷиши бетонрезӣ",
    inspection_type: "concrete",
    status: "draft",
    inspector: null,
    scheduled_at: null,
    started_at: null,
    completed_at: null,
    conditions_due_at: null,
    result_summary: {},
    reopened_count: 0,
    approved_at: null,
    created_at: "2026-08-01T08:00:00Z",
    updated_at: "2026-08-02T08:00:00Z",
    row_version: 7,
    notes: "",
    template_snapshot: {},
    approved_by: null,
    item_results: [],
    evidence: [],
    approvals: [],
    allowed_transitions: ["scheduled", "cancelled"],
    // Ин саҳифа ҳанӯз `allowed_transitions`-и кӯҳнаро мехонад, вале навъ
    // акнун `allowed_actions`-и навро низ ҳатмӣ мешуморад — сервер ҳарду
    // майдонро медиҳад. Фикстура бояд ҷавоби ВОҚЕИИ серверро такрор кунад.
    allowed_actions: [],
    ...overrides,
  };
}

function makeDefectListItem(
  overrides: Partial<ConstructionDefectListItem> = {}
): ConstructionDefectListItem {
  return {
    id: "d-1",
    short_code: "DF-001",
    project: "project-1",
    project_name: "Боғи Шифо",
    location: "loc-1",
    location_label: "Блоки А",
    title: "Тарқиш дар бетон",
    category: "",
    severity: "high",
    priority: "",
    status: "open",
    assigned_to: null,
    assigned_to_name: "",
    due_date: null,
    detected_at: "2026-08-02T09:00:00Z",
    reopened_count: 0,
    archived_at: null,
    row_version: 1,
    ...overrides,
  };
}

function setup(options: {
  permissions?: readonly string[];
  inspection?: Inspection;
  handlers?: Record<string, RouteHandler>;
  defects?: ConstructionDefectListItem[];
}): TestConstructionHttp {
  const handlers: Record<string, RouteHandler> = {
    [BASE]: () => options.inspection ?? makeInspection(),
    [HISTORY]: () => [],
    [DEFECTS]: () => paginated(options.defects ?? []),
    ...options.handlers,
  };
  const { client, http } = makeConstructionClient(handlers, [makeProject()]);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["construction.view"],
  });
  return http;
}

/** Чор банд: pass, fail-и критикӣ, not_applicable, not_checked. */
function fourItems(): InspectionItemResult[] {
  return [
    makeItemResult({ id: "res-1", item_key: "itm-1", result: "pass" }),
    makeItemResult({
      id: "res-2",
      item_key: "itm-2",
      title: "Банди критикӣ",
      result: "fail",
      is_critical: true,
      severity: "critical",
    }),
    makeItemResult({ id: "res-3", item_key: "itm-3", result: "not_applicable" }),
    makeItemResult({ id: "res-4", item_key: "itm-4", result: "not_checked" }),
  ];
}

beforeEach(() => {
  resetNavigation("/construction/inspections/insp-1");
  setTestParams({ inspectionId: "insp-1" });
  auth.state = null;
});

describe("гейт ва ҳолатҳои хато", () => {
  it("бе `construction.view` ҳеҷ дархост намеравад", () => {
    const http = setup({ permissions: [] });
    renderWithLocale(<DetailPage />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(http.requests.length).toBe(0);
  });

  it("404 экрани сафед намедиҳад ва тавзеҳи фаҳмо дорад", async () => {
    setup({
      handlers: {
        [BASE]: () => {
          throw new ApiClientError(404, {
            code: "not_found",
            message: "no",
            details: null,
            request_id: "req-1",
          });
        },
      },
    });
    renderWithLocale(<DetailPage />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(t("construction.common.notFoundTitle"))).toBeInTheDocument();
  });
});

describe("корт ва ҷамъбаст", () => {
  it("ҷамъбаст аз `item_results`-и сабтшуда ҳисоб мешавад", async () => {
    setup({
      inspection: makeInspection({
        status: "failed",
        item_results: fourItems(),
        allowed_transitions: ["in_progress"],
      }),
      defects: [makeDefectListItem()],
    });
    renderWithLocale(<DetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Санҷиши бетонрезӣ" });

    expect(screen.getByTestId("inspection-summary-total").textContent).toBe("4");
    expect(screen.getByTestId("inspection-summary-passed").textContent).toBe("1");
    expect(screen.getByTestId("inspection-summary-failed").textContent).toBe("1");
    expect(screen.getByTestId("inspection-summary-not-checked").textContent).toBe("1");
    expect(screen.getByTestId("inspection-summary-critical").textContent).toBe("1");
    // 3 банди ҷавобгирифта аз 4 = 75%.
    expect(screen.getByTestId("inspection-summary-completion").textContent).toBe("75%");
  });

  it("checklist-и холӣ саҳифаро намешиканад — ҷамъбаст сифр мемонад", async () => {
    setup({ inspection: makeInspection({ item_results: [] }) });
    renderWithLocale(<DetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Санҷиши бетонрезӣ" });

    expect(screen.getByTestId("inspection-summary-total").textContent).toBe("0");
    expect(screen.getByTestId("inspection-summary-completion").textContent).toBe("0%");
  });

  it("нуқси вобаста истинод ба корти нуқс дорад", async () => {
    setup({
      inspection: makeInspection({ status: "failed", allowed_transitions: ["in_progress"] }),
      defects: [makeDefectListItem()],
    });
    renderWithLocale(<DetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Санҷиши бетонрезӣ" });

    const link = await screen.findByRole("link", { name: /DF-001/ });
    expect(link.getAttribute("href")).toBe("/construction/defects/d-1");
  });
});

describe("тугмаҳо аз `allowed_transitions`", () => {
  it("дар `draft` танҳо «ба нақша» ва «бекор» ҳастанд", async () => {
    setup({
      permissions: ["construction.view", "construction.manage", "construction.assign"],
      inspection: makeInspection(),
    });
    renderWithLocale(<DetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Санҷиши бетонрезӣ" });

    expect(document.querySelector('[data-action="schedule"]')).not.toBeNull();
    expect(document.querySelector('[data-action="cancel"]')).not.toBeNull();
    // `draft -> in_progress` дар матритса нест — тугмаи оғоз набояд бошад.
    expect(document.querySelector('[data-action="start"]')).toBeNull();
    expect(document.querySelector('[data-action="reopen"]')).toBeNull();
  });

  it("бозкушоӣ бе `construction.approve` ХОМӮШ аст, вале намоён мемонад", async () => {
    setup({
      permissions: ["construction.view", "construction.manage"],
      inspection: makeInspection({
        status: "failed",
        allowed_transitions: ["in_progress"],
      }),
    });
    renderWithLocale(<DetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Санҷиши бетонрезӣ" });

    const reopen = document.querySelector('[data-action="reopen"]');
    expect(reopen).not.toBeNull();
    expect((reopen as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("пешниҳоди натиҷаҳо", () => {
  it("`expected_version`-и ҷавоби охирини сервер меравад", async () => {
    const http = setup({
      permissions: ["construction.view", "construction.manage"],
      inspection: makeInspection({
        status: "in_progress",
        item_results: [
          makeItemResult({ result: "pass" }),
          makeItemResult({ id: "res-2", item_key: "itm-2", result: "pass" }),
        ],
        allowed_transitions: ["passed", "failed", "conditional", "cancelled"],
      }),
      handlers: {
        [SUBMIT]: () =>
          makeInspection({
            status: "passed",
            row_version: 8,
            allowed_transitions: ["in_progress"],
          }),
      },
    });
    renderWithLocale(<DetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Санҷиши бетонрезӣ" });

    const submit = screen.getByTestId("inspection-submit-results");
    expect((submit as HTMLButtonElement).disabled).toBe(false);
    await userEvent.click(submit);

    await waitFor(() => expect(http.last(SUBMIT)).toBeDefined());
    const body = http.last(SUBMIT)?.body as {
      expected_version?: number;
      items?: Array<{ item_key: string; result: string }>;
      outcome?: string;
    };
    expect(body.expected_version).toBe(7);
    expect(body.items?.map((item) => item.item_key)).toEqual(["itm-1", "itm-2"]);
    expect(body.items?.[0]?.result).toBe("pass");
    // `outcome` дода нашуд — service худаш аз ҷавобҳо мебарорад.
    expect(body).not.toHaveProperty("outcome");
  });

  it("то ҷавоб гирифтани ҳар банд пешниҳод баста аст", async () => {
    setup({
      permissions: ["construction.view", "construction.manage"],
      inspection: makeInspection({
        status: "in_progress",
        item_results: [makeItemResult({ result: "not_checked" })],
        allowed_transitions: ["passed", "failed", "conditional", "cancelled"],
      }),
    });
    renderWithLocale(<DetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Санҷиши бетонрезӣ" });

    const submit = screen.getByTestId("inspection-submit-results");
    expect((submit as HTMLButtonElement).disabled).toBe(true);
  });
});
