// Рӯйхати вазифаҳо дар БРАУЗЕР (jsdom).
//
// *** ЧАРО ТЕСТ ҲОЛО МАТНИ ВОҚЕИРО ИНТИЗОР ДОРАД ***
// Пештар `construction` дар `DOMAIN_DICTIONARIES` (`packages/i18n/src/index.ts`)
// сабт нашуда буд ва `t()` худи КАЛИДРО бармегардонд, бинобар ин тест метавонист
// бо калиди хом (масалан `construction.tasks.emptyTitle`) мувофиқат кунад. Ҳоло
// i18n ВАСЛ шудааст ва `t()` матни ВОҚЕИИ тарҷумашударо медиҳад. Барои ҳамин ҷое
// ки label/матн санҷида мешавад, интизори тест аз ҳамон сарчашмаи ягона —
// `translate(DEFAULT_LOCALE, key)` — гирифта мешавад, то калиди хом ба корбар
// нарасад. Дар ҷои имкон рафтор ҳанӯз тавассути `data-testid`/`role` санҷида
// мешавад; мавҷудияти калидҳо дар `i18n-keys.test.ts` алоҳида санҷида мешавад.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "@buildhub/auth";
import { DEFAULT_LOCALE, translate } from "@buildhub/i18n";
import type { ConstructionTaskListItem, Paginated } from "@buildhub/types";

/** Матни ВОҚЕИИ тарҷумашуда бо забони пешфарзи тест (`tg`). */
const tg = (key: string): string => translate(DEFAULT_LOCALE, key);

import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { makeAuthState, paginated } from "../../../../components/__tests__/_harness/stubs";
import {
  currentUrl,
  resetNavigation,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { TaskListView } from "../TaskListView";
import type { ConstructionWorkApi } from "../api";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const TODAY = "2026-08-03";

function makeTask(overrides: Partial<ConstructionTaskListItem> = {}): ConstructionTaskListItem {
  return {
    id: "t-1",
    project: "p-1",
    project_name: "Tower A",
    wbs_node: null,
    wbs_node_code: "",
    location: null,
    location_label: "",
    title: "Бетонрезии фундамент",
    status: "in_progress",
    priority: "high",
    planned_start_date: "2026-08-01",
    planned_end_date: "2026-08-02",
    progress_percent: "40.00",
    responsible_user: "u-1",
    responsible_user_name: "Аҳмад",
    archived_at: null,
    created_at: "2026-07-30T08:00:00Z",
    row_version: 3,
    ...overrides,
  };
}

/**
 * Дубли API.
 *
 * Ҳар метод бо навъи ОШКОРО эълон мешавад: бе он `mock.calls` навъи `[]`
 * мегирад ва тест наметавонад далели дархостро санҷад.
 */
function makeApi(rows: ConstructionTaskListItem[] = [makeTask()]) {
  const list =
    vi.fn<
      (params?: Record<string, unknown>) => Promise<Paginated<ConstructionTaskListItem>>
    >(() => Promise.resolve(paginated(rows)));
  const transition =
    vi.fn<(id: string, body: Record<string, unknown>, version: number) => Promise<unknown>>(() =>
      Promise.resolve({})
    );
  const archive =
    vi.fn<(id: string, body: Record<string, unknown>, version: number) => Promise<unknown>>(() =>
      Promise.resolve({})
    );
  const api = { tasks: { list, transition, archive }, dailyReports: {} };
  return { api: api as unknown as ConstructionWorkApi, list, transition, archive };
}

beforeEach(() => {
  resetNavigation("/construction/tasks");
  auth.state = makeAuthState({ permissions: ["construction.view", "construction.manage"] });
});

describe("TaskListView — гейти иҷозат", () => {
  it("бе `construction.view` ҳолати «дастрасӣ нест» ва ҲЕҶ дархост", () => {
    auth.state = makeAuthState({ permissions: [] });
    const { api, list } = makeApi();

    renderWithLocale(<TaskListView api={api} today={TODAY} />);

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(list).not.toHaveBeenCalled();
  });
});

describe("TaskListView — рӯйхат", () => {
  it("сатрҳоро нишон медиҳад ва мӯҳлатгузаштаро қайд мекунад", async () => {
    const { api } = makeApi([makeTask()]);
    renderWithLocale(<TaskListView api={api} today={TODAY} />);

    await waitFor(() => expect(screen.getAllByTestId("construction-task-row")).toHaveLength(1));
    // `planned_end_date` 2026-08-02, «имрӯз» 2026-08-03 -> мӯҳлат гузашт.
    expect(screen.getByTestId("construction-task-overdue")).toBeTruthy();
  });

  it("вазифаи ИҶРОШУДА ҳатто бо санаи гузашта мӯҳлатгузашта нест", async () => {
    const { api } = makeApi([makeTask({ status: "verified" })]);
    renderWithLocale(<TaskListView api={api} today={TODAY} />);

    await waitFor(() => expect(screen.getAllByTestId("construction-task-row")).toHaveLength(1));
    expect(screen.queryByTestId("construction-task-overdue")).toBeNull();
  });

  it("ҳолати ХОЛӢ вақте ҳеҷ сатр нест", async () => {
    const { api } = makeApi([]);
    renderWithLocale(<TaskListView api={api} today={TODAY} />);

    await waitFor(() => expect(screen.queryByTestId("construction-task-row")).toBeNull());
    expect(screen.getByText(tg("construction.tasks.emptyTitle"))).toBeTruthy();
  });
});

describe("TaskListView — филтрҳо дар URL", () => {
  it("интихоби ҳолат ба query string меравад ва саҳифа ба 1 бармегардад", async () => {
    const user = userEvent.setup();
    const { api, list } = makeApi();
    renderWithLocale(<TaskListView api={api} today={TODAY} />);

    await waitFor(() => expect(list).toHaveBeenCalled());

    await user.selectOptions(screen.getByLabelText(tg("construction.tasks.filter.status")), "blocked");

    await waitFor(() => expect(currentUrl()).toContain("status=blocked"));
    // Филтри холӣ УМУМАН намеравад: `?status=` дар DRF рӯйхати холӣ медиҳад.
    await waitFor(() => {
      const lastCall = list.mock.calls[list.mock.calls.length - 1];
      expect(lastCall?.[0]).toMatchObject({ status: "blocked", page: 1 });
    });
  });

  it("`view` дар URL мемонад, вале ба сервер НАМЕРАВАД", async () => {
    const user = userEvent.setup();
    const { api, list } = makeApi();
    renderWithLocale(<TaskListView api={api} today={TODAY} />);

    await waitFor(() => expect(list).toHaveBeenCalled());
    await user.click(screen.getByTestId("construction-task-view-board"));

    await waitFor(() => expect(currentUrl()).toContain("view=board"));
    await waitFor(() => expect(screen.getByTestId("construction-task-board")).toBeTruthy());

    for (const call of list.mock.calls) {
      expect(call[0]).not.toHaveProperty("view");
    }
  });

  it("намуди тақвим сатрҳоро аз рӯи санаи нақшавӣ ҷойгир мекунад", async () => {
    const user = userEvent.setup();
    const { api, list } = makeApi([makeTask({ planned_end_date: "2026-08-15" })]);
    renderWithLocale(<TaskListView api={api} today={TODAY} />);

    await waitFor(() => expect(list).toHaveBeenCalled());
    await user.click(screen.getByTestId("construction-task-view-calendar"));

    const calendar = await screen.findByTestId("construction-task-calendar");
    const day = calendar.querySelector('[data-day="2026-08-15"]');
    expect(day?.textContent).toContain("Бетонрезии фундамент");
  });
});

describe("TaskListView — амали гурӯҳӣ", () => {
  it("ҳар сатр `expected_version`-и ХУДРО мегирад", async () => {
    const user = userEvent.setup();
    const rows = [
      makeTask({ id: "t-1", row_version: 3 }),
      makeTask({ id: "t-2", row_version: 9, title: "Девор" }),
    ];
    const { api, transition } = makeApi(rows);
    renderWithLocale(<TaskListView api={api} today={TODAY} />);

    await waitFor(() => expect(screen.getAllByTestId("construction-task-row")).toHaveLength(2));

    await user.click(screen.getByLabelText(tg("construction.common.selectAll")));
    const bar = await screen.findByTestId("construction-task-bulk-bar");
    expect(bar).toBeTruthy();

    await user.selectOptions(
      screen.getByLabelText(tg("construction.tasks.transition.field.toStatus")),
      "completed"
    );
    await user.click(screen.getByText(tg("construction.common.apply")));

    // Диалоги тасдиқ — тугмаи «Тасдиқ» дар он.
    const confirm = await screen.findByRole("button", { name: tg("construction.common.confirm") });
    await user.click(confirm);

    await waitFor(() => expect(transition).toHaveBeenCalledTimes(2));
    expect(transition.mock.calls[0]?.[2]).toBe(3);
    expect(transition.mock.calls[1]?.[2]).toBe(9);
    expect(transition.mock.calls[0]?.[1]).toMatchObject({
      expected_version: 3,
      to_status: "completed",
    });
  });

  it("натиҷаи ҚИСМАН муваффақ ошкоро нишон дода мешавад", async () => {
    const user = userEvent.setup();
    const rows = [makeTask({ id: "t-1" }), makeTask({ id: "t-2", title: "Девор" })];
    const { api, transition } = makeApi(rows);
    transition.mockImplementationOnce(() => Promise.resolve({}));
    transition.mockImplementationOnce(() => Promise.reject(new Error("boom")));

    renderWithLocale(<TaskListView api={api} today={TODAY} />);
    await waitFor(() => expect(screen.getAllByTestId("construction-task-row")).toHaveLength(2));

    await user.click(screen.getByLabelText(tg("construction.common.selectAll")));
    await user.selectOptions(
      screen.getByLabelText(tg("construction.tasks.transition.field.toStatus")),
      "completed"
    );
    await user.click(screen.getByText(tg("construction.common.apply")));
    await user.click(await screen.findByRole("button", { name: tg("construction.common.confirm") }));

    const outcome = await screen.findByTestId("construction-bulk-outcome");
    expect(outcome.textContent).toContain("1/2");
  });
});

describe("TaskListView — лоиҳаи СОБИТ", () => {
  it("филтри лоиҳа намоён нест ва ҳар дархост онро маҷбурӣ мегузорад", async () => {
    const { api, list } = makeApi();
    renderWithLocale(<TaskListView api={api} lockedProject="p-9" today={TODAY} />);

    await waitFor(() => expect(list).toHaveBeenCalled());
    expect(screen.queryByLabelText(/construction\.common\.selectProject/)).toBeNull();
    expect(list.mock.calls[0]?.[0]).toMatchObject({ project: "p-9" });
  });
});

describe("TaskListView — API васл нашуд", () => {
  it("ҳолати хатои ошкоро, на саҳифаи сафед", () => {
    // Маҳз ин ҳолат дар Phase 4.12 бо `publicContent` рух дод: модул тайёр,
    // backend тайёр, вале adapter васл нашуда — саҳифа ҳеҷ дархост
    // намефиристод ва ҳеҷ чиз намегуфт.
    auth.state = makeAuthState({ permissions: ["construction.view"], client: {} });
    renderWithLocale(<TaskListView today={TODAY} />);
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});
