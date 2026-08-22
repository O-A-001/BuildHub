// Тестҳои `/workforce/assignments`: render, гейти иҷозат ва гузариш бо
// expected_version.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import {
  makeAuthState,
  type ClientStub,
} from "../../../../components/__tests__/_harness/stubs";
import {
  makeTeamAssignment,
  makeWorkerAssignment,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../../features/workforce/operations/__tests__/_support";
import AssignmentsPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const WORKER_ASSIGNMENTS = "/workforce/worker-assignments/";
const TEAM_ASSIGNMENTS = "/workforce/team-assignments/";
const ACTIVATE = "/workforce/worker-assignments/wa-1/activate/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [WORKER_ASSIGNMENTS]: () => paginated([makeWorkerAssignment({ status: "planned" })]),
    [TEAM_ASSIGNMENTS]: () => paginated([makeTeamAssignment()]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["workforce.view", "workforce.assign"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/assignments");
  auth.state = null;
});

describe("таъинот", () => {
  it("сатрҳои worker ва team render мешаванд", async () => {
    setup({});
    renderWithLocale(<AssignmentsPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.assignments.title") });

    expect(await screen.findByText("Далер Раҳимов")).toBeInTheDocument();
    expect(screen.getByText("BRG-01 — Бригадаи бетонӣ")).toBeInTheDocument();
    // Ҳиссаи банд аз сервер — 100.
    expect(screen.getByText("100")).toBeInTheDocument();
  });

  // Реестр НОМи лоиҳаро нишон медиҳад, на UUID-и хом. `project_name` аллакай
  // аз serializer меояд (`serializers_assignment.py`) — саҳифа онро танҳо
  // истифода намебурд ва 24 сатри UUID-и хонданашаванда мебаровард.
  it("сутуни лоиҳа НОМ нишон медиҳад, на UUID", async () => {
    setup({});
    renderWithLocale(<AssignmentsPage />);

    // ҲАРДУ ҷадвал (таъиноти корманд ва даста) номро нишон медиҳанд, бинобар
    // ин `findAllBy…` — `findBy…` дар ин ҷо аз сабаби дубора ёфтан меафтод.
    const links = await screen.findAllByRole("link", { name: "Бинои Сомониён" });
    expect(links.length).toBe(2);
    // UUID-и хом набояд ба чашми корбар расад.
    expect(screen.queryByText("prj-1")).not.toBeInTheDocument();
  });

  it("бе workforce.assign на тугмаи сохтан ҳаст, на тугмаҳои гузариш", async () => {
    setup({ permissions: ["workforce.view"] });
    renderWithLocale(<AssignmentsPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.assignments.title") });
    await screen.findByText("Далер Раҳимов");

    expect(screen.queryByRole("button", { name: t("workforce.assignments.new") })).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("workforce.common.action.activate") })
    ).toBeNull();
  });

  it("фаъолсозӣ expected_version-ро мефиристад ва сатрро нав мекунад", async () => {
    const http = setup({
      handlers: {
        [ACTIVATE]: () => makeWorkerAssignment({ status: "active", row_version: 4 }),
      },
    });
    renderWithLocale(<AssignmentsPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.assignments.title") });

    // Ҳам worker, ҳам team assignment-и planned тугмаи фаъолсозӣ доранд —
    // якумаш (ҷадвали worker дар боло) интихоб мешавад.
    const activateButtons = await screen.findAllByRole("button", {
      name: t("workforce.common.action.activate"),
    });
    const firstActivate = activateButtons[0];
    if (firstActivate === undefined) throw new Error("тугмаи фаъолсозӣ ёфт нашуд");
    await userEvent.click(firstActivate);

    const dialog = document.querySelector("dialog");
    if (dialog === null) throw new Error("диалог кушода нест");
    await userEvent.click(
      within(dialog as HTMLElement).getByRole("button", { name: t("workforce.common.confirm") })
    );

    await waitFor(() => {
      expect(http.last(ACTIVATE)?.body).toMatchObject({ expected_version: 3 });
    });
    // Ном ҳам дар нишонаи сатр, ҳам дар филтри `<option>` меояд.
    await waitFor(() => {
      expect(
        screen.getAllByText(t("workforce.assignmentStatus.active")).length
      ).toBeGreaterThanOrEqual(2);
    });
  });
});
