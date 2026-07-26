// Тестҳои саҳифаи рӯйхати лоиҳаҳо (`app/(protected)/projects/page.tsx`).
//
// Саҳифа ба шабака НАМЕРАВАД: `useAuth()` mock карда шудааст ва `client`
// дубли оддист. Ин ба мо имкон медиҳад ҳар чор ҳолати рӯйхатро тафтиш кунем —
// боркунӣ, сатрҳо, холӣ, хато — ва инчунин маҳдудкунии иҷозатҳоро.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import type { Paginated, Project } from "@buildhub/types";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
  setTestLocation,
} from "../../../components/__tests__/_harness/nextNavigation";
import {
  deferred,
  makeAuthState,
  makeProject,
  paginated,
  type ClientStub,
} from "../../../components/__tests__/_harness/stubs";
import ProjectsPage from "../page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

/** Иҷозатҳое, ки саҳифаи рӯйхат мепурсад. */
const ALL_PERMISSIONS = ["project.view", "project.create"];

function setup(client: ClientStub, permissions: readonly string[] = ALL_PERMISSIONS): void {
  auth.state = makeAuthState({ client, permissions });
}

/** Дубли `client.projects`, ки ҳамеша ҳамон саҳифаро бармегардонад. */
function projectsMock(page: Paginated<Project>) {
  return vi.fn((): Promise<Paginated<Project>> => Promise.resolve(page));
}

describe("ProjectsPage", () => {
  beforeEach(() => {
    resetNavigation("/projects");
  });

  afterEach(() => {
    auth.state = null;
  });

  it("shows the loading state until the client resolves", async () => {
    const pending = deferred<Paginated<Project>>();
    setup({ projects: vi.fn(() => pending.promise) });

    renderWithLocale(<ProjectsPage />);

    expect(screen.getByRole("status")).toHaveTextContent("Боркунӣ...");
    expect(screen.queryByRole("table")).toBeNull();

    await act(async () => {
      pending.resolve(paginated([makeProject()]));
    });

    expect(screen.queryByRole("status")).toBeNull();
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("renders one row per project returned by the client", async () => {
    setup({
      projects: projectsMock(
        paginated([
          makeProject({ id: "p-1", name: "Tower A", code: "TWR-A", city: "Dushanbe" }),
          makeProject({
            id: "p-2",
            name: "Green Yard",
            code: "GRN",
            city: "Khujand",
            status: "paused",
            project_type: "mixed_use",
            buildings_count: 7,
          }),
        ])
      ),
    });

    renderWithLocale(<ProjectsPage />);

    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row");
    // 1 сатри сарлавҳа + 2 лоиҳа.
    expect(rows).toHaveLength(3);

    const first = within(rows[1] as HTMLElement);
    expect(first.getByRole("link", { name: "Tower A" })).toHaveAttribute("href", "/projects/p-1");
    expect(first.getByText("TWR-A")).toBeInTheDocument();
    expect(first.getByText("Истиқоматӣ")).toBeInTheDocument();
    expect(first.getByText("Dushanbe")).toBeInTheDocument();
    expect(first.getByText("Фаъол")).toBeInTheDocument();
    expect(first.getByText("3")).toBeInTheDocument();

    const second = within(rows[2] as HTMLElement);
    expect(second.getByRole("link", { name: "Green Yard" })).toHaveAttribute(
      "href",
      "/projects/p-2"
    );
    expect(second.getByText("Омехта")).toBeInTheDocument();
    expect(second.getByText("Таваққуф")).toBeInTheDocument();
    expect(second.getByText("7")).toBeInTheDocument();
  });

  it("passes the query-string filters to the client", async () => {
    setTestLocation("/projects?q=tower&status=active&archived=1&page=2&page_size=10");
    const projects = projectsMock(paginated([]));
    setup({ projects });

    renderWithLocale(<ProjectsPage />);

    await waitFor(() => expect(projects).toHaveBeenCalledTimes(1));
    expect(projects).toHaveBeenCalledWith({
      search: "tower",
      status: "active",
      include_archived: "true",
      page: 2,
      page_size: 10,
    });
  });

  it("shows the empty state when the API returns zero results", async () => {
    setup({ projects: projectsMock(paginated([])) });

    renderWithLocale(<ProjectsPage />);

    const table = await screen.findByRole("table");
    expect(within(table).getByText("Маълумот нест")).toBeInTheDocument();
    expect(within(table).queryAllByRole("link")).toHaveLength(0);
  });

  it("localizes an ApiClientError by its code, not by the raw backend text", async () => {
    setup({
      projects: vi.fn(() =>
        Promise.reject(
          new ApiClientError(403, {
            code: "permission_denied",
            message: "You do not have permission to perform this action.",
            details: null,
            request_id: "req-42",
          })
        )
      ),
    });

    renderWithLocale(<ProjectsPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Иҷозат дода нашуд.");
    expect(alert).not.toHaveTextContent("You do not have permission");
  });

  it("falls back to the generic message for a non-API failure", async () => {
    setup({ projects: vi.fn(() => Promise.reject(new Error("socket hang up"))) });

    renderWithLocale(<ProjectsPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Хатои дохилӣ.");
    expect(alert).not.toHaveTextContent("socket hang up");
  });

  it("retries the request from the error box and clears the error", async () => {
    const user = userEvent.setup();
    const projects = projectsMock(paginated([makeProject({ name: "Tower A" })]));
    projects.mockRejectedValueOnce(
      new ApiClientError(500, {
        code: "internal_error",
        message: "boom",
        details: null,
        request_id: "req-1",
      })
    );
    setup({ projects });

    renderWithLocale(<ProjectsPage />);

    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Такрор" }));

    expect(await screen.findByRole("link", { name: "Tower A" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(projects).toHaveBeenCalledTimes(2);
  });

  it("moves to the next page through the URL and refetches", async () => {
    const user = userEvent.setup();
    const projects = projectsMock(paginated([makeProject()], 34));
    setup({ projects });

    renderWithLocale(<ProjectsPage />);

    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "Баъдӣ" }));

    expect(currentUrl()).toBe("/projects?page=2");
    await waitFor(() => expect(projects).toHaveBeenCalledTimes(2));
    expect(projects).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, page_size: 25 }));
  });
});

describe("ProjectsPage permission gating", () => {
  beforeEach(() => {
    resetNavigation("/projects");
  });

  afterEach(() => {
    auth.state = null;
  });

  it("hides the create link when project.create is not granted", async () => {
    setup({ projects: projectsMock(paginated([makeProject()])) }, ["project.view"]);

    renderWithLocale(<ProjectsPage />);

    await screen.findByRole("table");
    expect(screen.queryByRole("link", { name: "Лоиҳаи нав" })).toBeNull();
  });

  it("shows the create link when project.create is granted", async () => {
    setup({ projects: projectsMock(paginated([makeProject()])) }, [
      "project.view",
      "project.create",
    ]);

    renderWithLocale(<ProjectsPage />);

    await screen.findByRole("table");
    expect(screen.getByRole("link", { name: "Лоиҳаи нав" })).toHaveAttribute(
      "href",
      "/projects/new"
    );
  });

  it("never calls the API when project.view is missing", async () => {
    const projects = projectsMock(paginated([makeProject()]));
    setup({ projects }, []);

    renderWithLocale(<ProjectsPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Иҷозат дода нашуд.");
    expect(screen.queryByRole("table")).toBeNull();
    expect(projects).not.toHaveBeenCalled();
  });

  it("asks hasPermission for the exact permission codes", async () => {
    const hasPermission = vi.fn((code: string) => ALL_PERMISSIONS.includes(code));
    auth.state = makeAuthState({ client: { projects: projectsMock(paginated([])) }, hasPermission });

    renderWithLocale(<ProjectsPage />);

    await screen.findByRole("table");
    const asked = hasPermission.mock.calls.map((call) => call[0]);
    expect(asked).toContain("project.view");
    expect(asked).toContain("project.create");
  });
});
