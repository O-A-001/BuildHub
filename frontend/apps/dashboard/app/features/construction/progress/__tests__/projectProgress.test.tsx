// Саҳифаи «Пешрафти лоиҳа» дар БРАУЗЕР (jsdom).
//
// Mock дар САТҲИ api-client аст (`client.project`,
// `client.construction.analytics.projectProgress`,
// `client.construction.progress.list`) — худи саҳифа ҳеҷ mock data надорад ва
// маҳз ҳамон методҳоеро даъват мекунад, ки дар браузер даъват мешаванд.
//
// Матни интизорӣ аз ҳамон сарчашмаи ягона — `translate(DEFAULT_LOCALE, key)` —
// гирифта мешавад (ниг. шарҳи `work/__tests__/taskList.test.tsx`): i18n васл
// аст ва калиди хом ҳеҷ гоҳ ба корбар намерасад.

import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import { DEFAULT_LOCALE, translate } from "@buildhub/i18n";
import type {
  Paginated,
  ProgressNodeReport,
  ProgressUpdate,
  Project,
  ProjectProgressReport,
} from "@buildhub/types";

/** Матни ВОҚЕИИ тарҷумашуда бо забони пешфарзи тест (`tg`). */
const tg = (key: string): string => translate(DEFAULT_LOCALE, key);

import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  makeAuthState,
  makeProject,
  paginated,
  type ClientStub,
} from "../../../../components/__tests__/_harness/stubs";
import {
  currentUrl,
  resetNavigation,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { ProjectProgressView } from "../ProjectProgressView";
import { RECENT_UPDATES_PAGE_SIZE } from "../rollup";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

// --- сохторҳои домен ---------------------------------------------------------

function makeNode(overrides: Partial<ProgressNodeReport> = {}): ProgressNodeReport {
  return {
    id: "n-1",
    parent_id: null,
    code: "1",
    name: "Корҳои заминӣ",
    node_type: "phase",
    depth: 0,
    weight: "1.0000",
    percent: "62.50",
    own_percent: "0.00",
    planned_quantity: "0.0000",
    completed_quantity: "0.0000",
    unit: "",
    is_leaf: false,
    has_own_progress: false,
    last_progress_at: "2026-08-01T10:00:00Z",
    ...overrides,
  };
}

function makeReport(overrides: Partial<ProjectProgressReport> = {}): ProjectProgressReport {
  return {
    project_id: "p-1",
    as_of: "2026-08-03",
    method: "weighted",
    percent: "62.50",
    planned_progress: "70.00",
    actual_progress: "62.50",
    variance: "-7.50",
    schedule_delay_days: 5,
    forecast_completion: "2026-12-01",
    at_risk: true,
    is_stale: false,
    last_progress_at: "2026-08-01T10:00:00Z",
    planned_start: "2026-01-01",
    planned_end: "2026-11-01",
    nodes: [
      makeNode(),
      makeNode({
        id: "n-2",
        parent_id: "n-1",
        code: "1.1",
        name: "Бетонрезӣ",
        node_type: "work_package",
        depth: 1,
        percent: "40.00",
        own_percent: "40.00",
        planned_quantity: "40.0000",
        completed_quantity: "16.0000",
        unit: "m3",
        is_leaf: true,
        has_own_progress: true,
      }),
    ],
    buildings: [{ building_id: "bldg-0001-aaaa", percent: "55.00", node_count: 4 }],
    ...overrides,
  };
}

function makeUpdate(overrides: Partial<ProgressUpdate> = {}): ProgressUpdate {
  return {
    id: "pu-1",
    project: "p-1",
    wbs_node: "n-2",
    wbs_node_code: "1.1",
    task_id: null,
    location: null,
    method: "percent",
    percent: "40.00",
    previous_percent: "35.00",
    delta_percent: "5.00",
    note: "",
    status: "approved",
    reported_by: "u-1",
    reported_by_name: "Аҳмад",
    reported_at: "2026-08-01T10:00:00Z",
    approved_at: "2026-08-01T12:00:00Z",
    reversal_of: null,
    evidence_count: 3,
    allowed_transitions: [],
    archived_at: null,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-01T12:00:00Z",
    row_version: 2,
    ...overrides,
  };
}

/**
 * Дубли клиент — ҳар метод бо навъи ошкоро, то `mock.calls` санҷидашаванда
 * бошад (ҳамон қоидаи `taskList.test.tsx`).
 */
function makeClient(options: {
  report?: () => Promise<ProjectProgressReport>;
  updates?: () => Promise<Paginated<ProgressUpdate>>;
} = {}) {
  const project = vi.fn<(id: string) => Promise<Project>>(() =>
    Promise.resolve(makeProject())
  );
  const projectProgress = vi.fn<
    (id: string, params?: Record<string, unknown>) => Promise<ProjectProgressReport>
  >(options.report ?? (() => Promise.resolve(makeReport())));
  const list = vi.fn<(params?: Record<string, unknown>) => Promise<Paginated<ProgressUpdate>>>(
    options.updates ?? (() => Promise.resolve(paginated([makeUpdate()])))
  );

  const client = {
    project,
    construction: { analytics: { projectProgress }, progress: { list } },
  };
  return { client: client as unknown as ClientStub, project, projectProgress, list };
}

function grantView(client: ClientStub): void {
  auth.state = makeAuthState({ permissions: ["construction.view"], client });
}

beforeEach(() => {
  resetNavigation("/construction/projects/p-1/progress");
  auth.state = null;
});

describe("ProjectProgressView — гейти иҷозат", () => {
  it("бе `construction.view` ҳолати «дастрасӣ нест» ва ҲЕҶ дархост", () => {
    const { client, project, projectProgress, list } = makeClient();
    auth.state = makeAuthState({ permissions: [], client });

    renderWithLocale(<ProjectProgressView projectId="p-1" />);

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(project).not.toHaveBeenCalled();
    expect(projectProgress).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();
  });
});

describe("ProjectProgressView — ҷамъбаст", () => {
  it("summary, дарахти гиреҳҳо, биноҳо ва эълонҳои охиринро нишон медиҳад", async () => {
    const { client, projectProgress, list } = makeClient();
    grantView(client);

    renderWithLocale(<ProjectProgressView projectId="p-1" />);

    await waitFor(() =>
      expect(screen.getAllByTestId("construction-progress-node-row")).toHaveLength(2)
    );

    // Фоизи воқеӣ айнан аз сатри Decimal-и сервер меояд.
    expect(screen.getAllByText("62.50%").length).toBeGreaterThan(0);
    // Фарқият ҳамчун нишонаи матндор, на танҳо ранг.
    expect(screen.getByText("-7.50%")).toBeTruthy();
    // Нишонаи «зери хатар» аз `at_risk`-и сервер.
    expect(
      screen.getByText(tg("construction.progress.snapshot.field.atRisk"))
    ).toBeTruthy();

    // Ҷамъбасти биноҳо — маҳз он чизе, ки payload медиҳад.
    expect(screen.getAllByTestId("construction-progress-building-row")).toHaveLength(1);

    // Эълонҳои охирин бо нишонаи ҳолат (тасдиқшуда).
    await waitFor(() =>
      expect(screen.getAllByTestId("construction-progress-update-row")).toHaveLength(1)
    );
    expect(screen.getByText(tg("construction.progressStatus.approved"))).toBeTruthy();

    // Рӯйхат дар СЕРВЕР филтр мешавад, на дар клиент.
    expect(projectProgress).toHaveBeenCalledWith("p-1", {});
    expect(list).toHaveBeenCalledWith({
      project: "p-1",
      ordering: "-reported_at",
      page_size: RECENT_UPDATES_PAGE_SIZE,
    });
  });

  it("`as_of` аз URL филтр мешавад ва ба дархост меравад", async () => {
    const { client, projectProgress } = makeClient();
    grantView(client);

    renderWithLocale(<ProjectProgressView projectId="p-1" />);
    await waitFor(() => expect(projectProgress).toHaveBeenCalled());

    // Сарлавҳа танҳо пас аз бор шудани лоиҳа render мешавад.
    const dateInput = await screen.findByLabelText(tg("construction.progress.asOf"));
    fireEvent.change(dateInput, {
      target: { value: "2026-08-01" },
    });

    await waitFor(() => expect(currentUrl()).toContain("as_of=2026-08-01"));
    await waitFor(() => {
      const lastCall = projectProgress.mock.calls[projectProgress.mock.calls.length - 1];
      expect(lastCall?.[1]).toMatchObject({ as_of: "2026-08-01" });
    });
  });
});

describe("ProjectProgressView — ҳолати холӣ", () => {
  it("лоиҳаи бе гиреҳи ҳисобшаванда ҳолати ХОЛӢ мегирад, на ҷадвали холӣ", async () => {
    const { client } = makeClient({
      report: () => Promise.resolve(makeReport({ nodes: [], buildings: [] })),
      updates: () => Promise.resolve(paginated<ProgressUpdate>([])),
    });
    grantView(client);

    renderWithLocale(<ProjectProgressView projectId="p-1" />);

    await waitFor(() =>
      expect(screen.getAllByText(tg("construction.progress.emptyTitle")).length).toBeGreaterThan(0)
    );
    expect(screen.queryByTestId("construction-progress-node-row")).toBeNull();
  });
});

describe("ProjectProgressView — хатои API", () => {
  it("хатои домении 404 бо паёми маҳаллисозишуда ва тугмаи такрор", async () => {
    const { client } = makeClient({
      report: () =>
        Promise.reject(
          new ApiClientError(404, {
            code: "construction_project_not_found",
            message: "хом",
            details: null,
            request_id: "req-1",
          })
        ),
    });
    grantView(client);

    renderWithLocale(<ProjectProgressView projectId="p-1" />);

    await waitFor(() =>
      expect(
        screen.getByText(tg("construction.errors.construction_project_not_found"))
      ).toBeTruthy()
    );
    // Матни ХОМи сервер ҳеҷ гоҳ намоён намешавад.
    expect(screen.queryByText("хом")).toBeNull();
    // `request_id` барои дастгирӣ намоён аст.
    expect(screen.getByText("req-1")).toBeTruthy();
    expect(
      screen.getAllByRole("button", { name: tg("construction.common.retry") }).length
    ).toBeGreaterThan(0);
  });
});
