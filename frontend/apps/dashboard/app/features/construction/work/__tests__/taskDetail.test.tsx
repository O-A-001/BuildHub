// Корти вазифа дар БРАУЗЕР: гузариш, сабаб, иҷозат, рӯйхати санҷиш, шарҳ, 409.
//
// Ҳамон қоида: тест ба матни тарҷума такя намекунад (реестри луғат ба
// orchestrator тааллуқ дорад) — санҷиш аз рӯи `data-testid`, `role` ва `label`.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@buildhub/api-client";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import type { ConstructionTask, Paginated, TaskChecklistItem } from "@buildhub/types";

import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { makeAuthState, paginated } from "../../../../components/__tests__/_harness/stubs";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { TaskDetailView } from "../TaskDetailView";
import type { ConstructionWorkApi } from "../api";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const TODAY = "2026-08-03";

// i18n ҳоло васл шудааст — `translate("tg", key)` матни ВОҚЕИРО бармегардонад,
// на калиди хом. Тест бояд ба ҳамон матне такя кунад, ки корбар мебинад.
const t = (key: string): string => translate("tg", key);

function makeChecklistItem(overrides: Partial<TaskChecklistItem> = {}): TaskChecklistItem {
  return {
    id: "c-1",
    position: 0,
    text: "Қолабро тафтиш кунед",
    is_required: true,
    is_completed: false,
    completed_by: null,
    completed_by_name: "",
    completed_at: null,
    evidence: null,
    note: "",
    created_at: "2026-08-01T08:00:00Z",
    ...overrides,
  };
}

function makeTask(overrides: Partial<ConstructionTask> = {}): ConstructionTask {
  return {
    id: "t-1",
    project: "p-1",
    wbs_node: null,
    location: null,
    title: "Бетонрезии фундамент",
    description: "Блоки А",
    status: "in_progress",
    priority: "high",
    planned_start_date: "2026-08-01",
    planned_end_date: "2026-08-05",
    actual_start_date: "2026-08-01",
    actual_end_date: null,
    progress_percent: "40.00",
    responsible_user: "u-1",
    estimated_hours: "16.00",
    blocked_reason: "",
    cancel_reason: "",
    started_at: "2026-08-01T08:00:00Z",
    completed_at: null,
    completed_by: null,
    verified_at: null,
    verified_by: null,
    archived_at: null,
    created_at: "2026-07-30T08:00:00Z",
    updated_at: "2026-08-01T08:00:00Z",
    row_version: 5,
    responsible_user_name: "Аҳмад",
    checklist_items: [makeChecklistItem()],
    task_assignees: [],
    predecessor_ids: [],
    allowed_transitions: [
      { to_status: "completed", requires_reason: true, required_permission: "", is_reopen: false },
      {
        to_status: "verified",
        requires_reason: false,
        required_permission: "construction.approve",
        is_reopen: false,
      },
    ],
    ...overrides,
  };
}

function makeApi(task: ConstructionTask = makeTask()) {
  const get = vi.fn<(id: string) => Promise<ConstructionTask>>(() => Promise.resolve(task));
  const transition =
    vi.fn<
      (id: string, body: Record<string, unknown>, version: number) => Promise<ConstructionTask>
    >(() => Promise.resolve({ ...task, status: "completed", row_version: task.row_version + 1 }));
  const listChecklist = vi.fn<(id: string) => Promise<TaskChecklistItem[]>>(() =>
    Promise.resolve(task.checklist_items)
  );
  const completeChecklistItem =
    vi.fn<
      (
        id: string,
        itemId: string,
        body: Record<string, unknown>,
        version: number
      ) => Promise<TaskChecklistItem>
    >(() => Promise.resolve(makeChecklistItem({ is_completed: true })));
  const listComments =
    vi.fn<(id: string, params?: unknown) => Promise<Paginated<unknown>>>(() =>
      Promise.resolve(paginated([]))
    );
  const addComment =
    vi.fn<(id: string, body: Record<string, unknown>) => Promise<unknown>>(() =>
      Promise.resolve({})
    );
  const listAttachments = vi.fn<(id: string) => Promise<unknown[]>>(() => Promise.resolve([]));
  const history =
    vi.fn<(id: string, params?: unknown) => Promise<Paginated<unknown>>>(() =>
      Promise.resolve(paginated([]))
    );

  const api = {
    tasks: {
      get,
      transition,
      listChecklist,
      completeChecklistItem,
      listComments,
      addComment,
      listAttachments,
      history,
    },
    dailyReports: {},
  };
  return {
    api: api as unknown as ConstructionWorkApi,
    get,
    transition,
    listChecklist,
    completeChecklistItem,
    listComments,
    addComment,
  };
}

beforeEach(() => {
  resetNavigation("/construction/tasks/t-1");
  auth.state = makeAuthState({ permissions: ["construction.view", "construction.manage"] });
});

describe("TaskDetailView — гейтҳо", () => {
  it("бе `construction.view` ҳеҷ дархост намеравад", () => {
    auth.state = makeAuthState({ permissions: [] });
    const { api, get } = makeApi();
    renderWithLocale(<TaskDetailView taskId="t-1" api={api} today={TODAY} />);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(get).not.toHaveBeenCalled();
  });

  it("404 ҳолати «ёфт нашуд» медиҳад, на саҳифаи сафед", async () => {
    const { api, get } = makeApi();
    get.mockImplementation(() =>
      Promise.reject(new ApiClientError(404, { code: "not_found", message: "", request_id: "rq-1", details: null }))
    );
    renderWithLocale(<TaskDetailView taskId="t-1" api={api} today={TODAY} />);

    const alert = await screen.findByRole("alert");
    expect(alert.getAttribute("data-variant")).toBe("notFound");
  });
});

describe("TaskDetailView — гузаришҳо", () => {
  it("гузаришҳо аз `allowed_transitions` меоянд, на аз ҳисоби frontend", async () => {
    const { api } = makeApi();
    renderWithLocale(<TaskDetailView taskId="t-1" api={api} today={TODAY} />);

    expect(await screen.findByTestId("construction-task-transition-completed")).toBeTruthy();
    expect(screen.getByTestId("construction-task-transition-verified")).toBeTruthy();
    // Ҳолати `blocked` дар рӯйхат нест — тугмаи он низ набояд бошад.
    expect(screen.queryByTestId("construction-task-transition-blocked")).toBeNull();
  });

  it("гузариши иҷозати иловагӣ дошта ХОМӮШ аст, вале намоён мемонад", async () => {
    const { api } = makeApi();
    renderWithLocale(<TaskDetailView taskId="t-1" api={api} today={TODAY} />);

    const verify = await screen.findByTestId("construction-task-transition-verified");
    expect((verify as HTMLButtonElement).disabled).toBe(true);
  });

  it("`requires_reason` то пур шудани сабаб тасдиқро мебандад", async () => {
    const user = userEvent.setup();
    const { api, transition } = makeApi();
    renderWithLocale(<TaskDetailView taskId="t-1" api={api} today={TODAY} />);

    await user.click(await screen.findByTestId("construction-task-transition-completed"));

    // Матни ВОҚЕӢ («Тасдиқ»), на калиди хом. Муқоисаи ДАҚИҚ лозим аст, вагарна
    // regex-и «Тасдиқ» ба тугмаи гузариши «Тасдиқшуда» низ мерасид.
    const confirm = await screen.findByRole("button", { name: t("construction.common.confirm") });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);

    // Майдони сабаб ҳатмист — label-и он «Ҳатмӣ»-и пинҳониро низ дорад, бинобар
    // ин зермуқоиса (RegExp) на баробарии дақиқ.
    await user.type(
      screen.getByLabelText(new RegExp(t("construction.tasks.history.field.reason"))),
      "Тайёр"
    );
    await waitFor(() => expect((confirm as HTMLButtonElement).disabled).toBe(false));

    await user.click(confirm);
    await waitFor(() => expect(transition).toHaveBeenCalledTimes(1));
    expect(transition.mock.calls[0]?.[1]).toMatchObject({
      expected_version: 5,
      to_status: "completed",
      reason: "Тайёр",
    });
    expect(transition.mock.calls[0]?.[2]).toBe(5);
  });

  it("409 `stale_version` диалоги ихтилофро мекушояд", async () => {
    const user = userEvent.setup();
    const { api, transition } = makeApi();
    transition.mockImplementation(() =>
      Promise.reject(
        new ApiClientError(409, { code: "stale_version", message: "", request_id: "rq-9", details: null })
      )
    );
    renderWithLocale(<TaskDetailView taskId="t-1" api={api} today={TODAY} />);

    await user.click(await screen.findByTestId("construction-task-transition-completed"));
    await user.type(
      screen.getByLabelText(new RegExp(t("construction.tasks.history.field.reason"))),
      "Тайёр"
    );
    await user.click(await screen.findByRole("button", { name: t("construction.common.confirm") }));

    await waitFor(() => expect(transition).toHaveBeenCalled());
    // Диалоги ихтилоф матни худро аз `construction.errors.stale_version`
    // мегирад (ниг. `ConstructionVersionConflictDialog`) — маҳз ин матни ВОҚЕӢ
    // дар DOM пайдо мешавад ва он ЯГОНА нишонаи кушода шудани диалог аст.
    await waitFor(() =>
      expect(screen.getAllByText(t("construction.errors.stale_version")).length).toBeGreaterThan(0)
    );
  });
});

describe("TaskDetailView — рӯйхати санҷиш", () => {
  it("банди ҳатмии пурнашуда `expected_version`-и ВАЗИФА мегирад", async () => {
    const user = userEvent.setup();
    const { api, completeChecklistItem } = makeApi();
    renderWithLocale(<TaskDetailView taskId="t-1" api={api} today={TODAY} />);

    const button = await screen.findByTestId("construction-checklist-complete-c-1");
    await user.click(button);

    await waitFor(() => expect(completeChecklistItem).toHaveBeenCalledTimes(1));
    expect(completeChecklistItem.mock.calls[0]?.[0]).toBe("t-1");
    expect(completeChecklistItem.mock.calls[0]?.[1]).toBe("c-1");
    // Версия аз ВАЗИФА меояд, на аз банд — ниг. `views_task.complete_checklist_item`.
    expect(completeChecklistItem.mock.calls[0]?.[3]).toBe(5);
  });
});

describe("TaskDetailView — шарҳ", () => {
  it("шарҳ БЕ `expected_version` фиристода мешавад", async () => {
    const user = userEvent.setup();
    const { api, addComment } = makeApi();
    renderWithLocale(<TaskDetailView taskId="t-1" api={api} today={TODAY} />);

    const box = await screen.findByLabelText(
      new RegExp(t("construction.tasks.comment.field.body"))
    );
    await user.type(box, "Бетон омад");
    await user.click(screen.getByText(t("construction.tasks.comment.addAction")));

    await waitFor(() => expect(addComment).toHaveBeenCalledTimes(1));
    const body = addComment.mock.calls[0]?.[1] ?? {};
    expect(body).toEqual({ body: "Бетон омад" });
    expect(body).not.toHaveProperty("expected_version");
  });
});
