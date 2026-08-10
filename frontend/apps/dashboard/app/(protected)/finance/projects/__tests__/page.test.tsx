// Рӯйхати лоиҳаҳо ва саҳифаи молиявии лоиҳа.
//
// Ҳарду роҳ дар ЯК файл санҷида мешаванд, зеро онҳо ЯК манбаъ доранд
// (`finance/analytics/*`) ва қоидаи муштарак: ҳеҷ ченак дар браузер ҳисоб
// намешавад — `at_risk` низ ҷавоби ТАЙЁРи сервер аст.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  ROUTES,
  makeFinanceClient,
  makePortfolio,
  makeProjectAnalytics,
  makeProjectRow,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../features/finance/planning/__tests__/_support";
import ProjectsPage from "../page";
import ProjectPage from "../[projectId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(handlers: Record<string, RouteHandler>): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [ROUTES.portfolio]: () => makePortfolio(),
    [ROUTES.projectAnalytics]: () => makeProjectAnalytics(),
    ...handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["finance.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/projects");
  setTestParams({});
  auth.state = null;
});

describe("рӯйхати лоиҳаҳо", () => {
  it("ҷамъи портфелро аз сервер мегирад ва «ҷамъи умумӣ» намесозад", async () => {
    setup({});
    renderWithLocale(<ProjectsPage />);

    expect(await screen.findByText("Лоиҳаи Душанбе")).toBeInTheDocument();
    // Эзоҳи ошкоро: чор ченак ҷамъ намешаванд.
    expect(screen.getByText(t("finance.common.term.noGrandTotal"))).toBeInTheDocument();
    expect(document.querySelector('[data-raw="40000.00"]')).not.toBeNull();
  });

  it("`at_risk`-и серверро мехонад ва онро аз нав ҳисоб намекунад", async () => {
    setup({
      [ROUTES.portfolio]: () =>
        makePortfolio({
          projects: [
            // VAC мусбат аст, вале сервер лоиҳаро «дар хатар» эълон кардааст —
            // UI бояд маҳз ҷавоби серверро бовар кунад.
            makeProjectRow({ vac: "1000.00", at_risk: true }),
          ],
        }),
    });
    renderWithLocale(<ProjectsPage />);

    await screen.findByText("Лоиҳаи Душанбе");
    const badge = document.querySelector('[data-at-risk="1"]');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toContain(t("finance.common.term.atRisk"));
  });

  it("филтри «дар хатар» танҳо НАМОИШро танг мекунад, на дархостро", async () => {
    const http = setup({
      [ROUTES.portfolio]: () =>
        makePortfolio({
          projects: [
            makeProjectRow(),
            makeProjectRow({ project_id: "prj-2", project_name: "Лоиҳаи Хуҷанд", at_risk: true }),
          ],
        }),
    });
    renderWithLocale(<ProjectsPage />);

    await screen.findByText("Лоиҳаи Хуҷанд");
    const before = http.requests.length;

    await userEvent.click(screen.getByLabelText(t("finance.common.term.atRisk")));

    await waitFor(() => {
      expect(screen.queryByText("Лоиҳаи Душанбе")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Лоиҳаи Хуҷанд")).toBeInTheDocument();
    expect(http.requests).toHaveLength(before);
  });
});

describe("саҳифаи молиявии лоиҳа", () => {
  it("`project` -ро ҳамчун параметри ҲАТМӢ мефиристад ва буриши кодҳоро нишон медиҳад", async () => {
    resetNavigation("/finance/projects/prj-1");
    setTestParams({ projectId: "prj-1" });
    const http = setup({});
    renderWithLocale(<ProjectPage />);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Лоиҳаи Душанбе" })
    ).toBeInTheDocument();
    expect(http.last(ROUTES.projectAnalytics)?.params).toMatchObject({ project: "prj-1" });

    const table = screen.getByRole("table");
    expect(within(table).getByText("01")).toBeInTheDocument();
  });

  it("лоиҳаи бе рақами молиявӣ матни ошкоро медиҳад, на сифрҳои сохта", async () => {
    resetNavigation("/finance/projects/prj-9");
    setTestParams({ projectId: "prj-9" });
    setup({ [ROUTES.projectAnalytics]: () => makeProjectAnalytics({ project: null }) });
    renderWithLocale(<ProjectPage />);

    expect(await screen.findByText(t("finance.common.projects.noFinance"))).toBeInTheDocument();
  });
});
