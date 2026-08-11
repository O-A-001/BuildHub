// Тестҳои саҳифаҳои ХАВФ (Phase 10.5): феҳрист, форма, тафсилот, матритса.
//
// Мавзӯи ин файл ЧОР дарвозаи домен аст:
//   1. `exposure`/`level`/`status` ҲЕҶ ГОҲ дар бадани дархост нестанд;
//   2. гузариши бе сабаб УМУМАН фиристода намешавад;
//   3. 409 диалоги низоъ мекушояд, на паёми умумӣ;
//   4. матритса 25 хона, `aria-label` ва алтернативаи ҶАДВАЛӢ дорад (§126).

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  RISK_ROUTES,
  apiError,
  makeExecutiveClient,
  makeRisk,
  makeRiskCategory,
  makeRiskMatrix,
  paginated,
  type RouteHandler,
  type TestExecutiveHttp,
} from "../../../features/executive/risk/__tests__/_support";
import ExecutiveRisksPage from "../risks/page";
import ExecutiveRiskCreatePage from "../risks/new/page";
import ExecutiveRiskDetailPage from "../risks/[riskId]/page";
import ExecutiveRiskMatrixPage from "../risk-matrix/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

const VIEW_ONLY = ["executive.view"];
const MANAGE = ["executive.view", "executive.manage_risks"];

function setup(
  handlers: Record<string, RouteHandler>,
  permissions: readonly string[]
): TestExecutiveHttp {
  const { client, http } = makeExecutiveClient(handlers);
  auth.state = makeAuthState({ client: client as unknown as ClientStub, permissions });
  return http;
}

beforeEach(() => {
  auth.state = null;
});

// =============================================================================
describe("феҳристи хавф (§48, §58)", () => {
  beforeEach(() => resetNavigation("/executive/risks"));

  const HANDLERS: Record<string, RouteHandler> = {
    [RISK_ROUTES.categories]: () => paginated([makeRiskCategory()]),
    [RISK_ROUTES.risks]: () => paginated([makeRisk()]),
  };

  it("сатҳ ва вазни хавфро нишон медиҳад, вале коди ХОМ дар DOM нест", async () => {
    setup(HANDLERS, VIEW_ONLY);
    renderWithLocale(<ExecutiveRisksPage />);

    await screen.findByRole("link", { name: "Таъхири бетонрезӣ" });
    // `getAllByText`, на `getByText`: ҳамон матн дар `<option>`-и филтр низ
    // ҳаст — ва маҳз ин дуруст аст, зеро филтр низ бояд тарҷумашуда бошад.
    expect(screen.getAllByText(tg("executive.riskLevel.critical")).length).toBeGreaterThan(0);
    expect(screen.getAllByText(tg("executive.riskStatus.mitigating")).length).toBeGreaterThan(0);
    // §127: ҳолати хоми backend ҳеҷ гоҳ ба матн намерасад.
    expect(screen.queryByText("mitigating")).not.toBeInTheDocument();
    expect(screen.queryByText("critical")).not.toBeInTheDocument();
    // `exposure`-и СЕРВЕРӢ (4 × 5 = 20).
    expect(screen.getByText("20")).toBeInTheDocument();
  });

  it("бе `executive.manage_risks` тугмаҳои навиштан нестанд", async () => {
    setup(HANDLERS, VIEW_ONLY);
    renderWithLocale(<ExecutiveRisksPage />);

    await screen.findByRole("link", { name: "Таъхири бетонрезӣ" });
    expect(
      screen.queryByRole("link", { name: tg("executive.risks.create") })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: tg("executive.risks.suggest") })
    ).not.toBeInTheDocument();
  });

  it("«Пешниҳоди системавӣ» ба роҳи ВОҚЕИИ backend меравад", async () => {
    const http = setup({ ...HANDLERS, [RISK_ROUTES.suggest]: () => [] }, MANAGE);
    renderWithLocale(<ExecutiveRisksPage />);

    await screen.findByRole("button", { name: tg("executive.risks.suggest") });
    await userEvent.click(screen.getByRole("button", { name: tg("executive.risks.suggest") }));

    expect(http.last(RISK_ROUTES.suggest)?.method).toBe("post");
    expect(await screen.findByText(tg("executive.risks.suggestEmpty"))).toBeInTheDocument();
  });

  it("филтри ҳолат ба дархост АЙНАН ҳамон номро мефиристад", async () => {
    const http = setup(HANDLERS, VIEW_ONLY);
    renderWithLocale(<ExecutiveRisksPage />);

    await screen.findByRole("link", { name: "Таъхири бетонрезӣ" });
    await userEvent.selectOptions(
      screen.getByLabelText(tg("executive.risks.status")),
      "monitoring"
    );

    expect(http.paramsFor(RISK_ROUTES.risks).status).toBe("monitoring");
  });
});

// =============================================================================
describe("формаи хавфи нав", () => {
  beforeEach(() => resetNavigation("/executive/risks/new"));

  const HANDLERS: Record<string, RouteHandler> = {
    [RISK_ROUTES.categories]: () => paginated([makeRiskCategory()]),
    [RISK_ROUTES.risks]: () => makeRisk(),
  };

  it("`exposure`, `level` ва `status` дар бадани дархост НЕСТАНД", async () => {
    const http = setup(HANDLERS, MANAGE);
    renderWithLocale(<ExecutiveRiskCreatePage />);

    await screen.findByRole("heading", { name: tg("executive.risks.createTitle") });
    await userEvent.type(screen.getByLabelText(tg("executive.risks.name")), "Хатари нав");
    await userEvent.selectOptions(screen.getByLabelText(tg("executive.risks.category")), "schedule");
    await userEvent.click(screen.getByRole("button", { name: tg("executive.common.action.save") }));

    const posted = http.last(RISK_ROUTES.risks);
    expect(posted?.method).toBe("post");
    const body = posted?.body as Record<string, unknown>;
    expect(Object.keys(body)).not.toContain("exposure");
    expect(Object.keys(body)).not.toContain("level");
    expect(Object.keys(body)).not.toContain("status");
    expect(body.category_code).toBe("schedule");
    expect(body.probability).toBe(3);
    expect(body.impact).toBe(3);
  });

  it("пешнамоиши ҳисобшуда бо огоҳии «сервер тасдиқ мекунад» меояд", async () => {
    setup(HANDLERS, MANAGE);
    renderWithLocale(<ExecutiveRiskCreatePage />);

    const preview = await screen.findByTestId("executive-risk-exposure-preview");
    // 3 × 3 = 9 — танҳо ПЕШНАМОИШ, ба сервер намеравад.
    expect(preview).toHaveTextContent("9");
    expect(preview).toHaveTextContent(tg("executive.risks.exposureServerHint"));
  });

  it("бе `executive.manage_risks` форма умуман нест", async () => {
    setup(HANDLERS, VIEW_ONLY);
    renderWithLocale(<ExecutiveRiskCreatePage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(tg("executive.common.forbidden"));
    expect(screen.queryByLabelText(tg("executive.risks.name"))).not.toBeInTheDocument();
  });
});

// =============================================================================
describe("тафсилоти хавф (§110)", () => {
  beforeEach(() => {
    resetNavigation("/executive/risks/risk-1");
    setTestParams({ riskId: "risk-1" });
  });

  const HANDLERS: Record<string, RouteHandler> = {
    [RISK_ROUTES.risk("risk-1")]: () => makeRisk(),
    [RISK_ROUTES.mitigations("risk-1")]: () => [],
    [RISK_ROUTES.assessments("risk-1")]: () => [],
    [RISK_ROUTES.reviews("risk-1")]: () => [],
    [RISK_ROUTES.history("risk-1")]: () => [],
  };

  it("танҳо гузаришҳои матритсаи §110 пешниҳод мешаванд", async () => {
    setup(HANDLERS, MANAGE);
    renderWithLocale(<ExecutiveRiskDetailPage />);

    await screen.findByRole("heading", { name: tg("executive.risks.transitionTitle") });
    // `mitigating` -> {monitoring, cancelled} ва бас.
    expect(
      screen.getByRole("button", { name: tg("executive.riskStatus.monitoring") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: tg("executive.riskStatus.cancelled") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: tg("executive.riskStatus.closed") })
    ).not.toBeInTheDocument();
  });

  it("гузариши БЕ САБАБ умуман фиристода намешавад", async () => {
    const http = setup(
      { ...HANDLERS, [RISK_ROUTES.transition("risk-1")]: () => makeRisk({ status: "cancelled" }) },
      MANAGE
    );
    renderWithLocale(<ExecutiveRiskDetailPage />);

    await screen.findByRole("heading", { name: tg("executive.risks.transitionTitle") });
    await userEvent.click(
      screen.getByRole("button", { name: tg("executive.riskStatus.cancelled") })
    );

    const dialog = screen.getByRole("dialog", { name: tg("executive.risks.transitionConfirm") });
    const confirm = within(dialog).getByRole("button", {
      name: tg("executive.risks.transitionConfirm"),
    });
    expect(confirm).toBeDisabled();
    await userEvent.click(confirm);
    expect(http.last(RISK_ROUTES.transition("risk-1"))).toBeUndefined();

    await userEvent.type(
      within(dialog).getByLabelText(tg("executive.risks.transitionReason")),
      "Хатар бартараф шуд"
    );
    await userEvent.click(confirm);

    const posted = http.last(RISK_ROUTES.transition("risk-1"));
    expect(posted?.body).toEqual({
      to_status: "cancelled",
      reason: "Хатар бартараф шуд",
      expected_version: 3,
    });
  });

  it("409 диалоги низоъро мекушояд, на паёми умумӣ", async () => {
    setup(
      {
        ...HANDLERS,
        [RISK_ROUTES.transition("risk-1")]: () => {
          throw apiError(409, "executive_stale_version");
        },
      },
      MANAGE
    );
    renderWithLocale(<ExecutiveRiskDetailPage />);

    await screen.findByRole("heading", { name: tg("executive.risks.transitionTitle") });
    await userEvent.click(
      screen.getByRole("button", { name: tg("executive.riskStatus.monitoring") })
    );
    await userEvent.click(
      screen.getByRole("button", { name: tg("executive.risks.transitionConfirm") })
    );

    expect(
      await screen.findByRole("dialog", { name: tg("executive.risks.conflictTitle") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: tg("executive.risks.conflictReload") })
    ).toBeInTheDocument();
  });

  it("бе `executive.manage_risks` баҳогузорӣ ва гузариш нестанд", async () => {
    setup(HANDLERS, VIEW_ONLY);
    renderWithLocale(<ExecutiveRiskDetailPage />);

    await screen.findByRole("heading", { name: tg("executive.risks.mitigationsTitle") });
    expect(
      screen.queryByRole("heading", { name: tg("executive.risks.transitionTitle") })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: tg("executive.risks.assessTitle") })
    ).not.toBeInTheDocument();
  });
});

// =============================================================================
describe("матритсаи хавф (§58, §126)", () => {
  beforeEach(() => resetNavigation("/executive/risk-matrix"));

  const HANDLERS: Record<string, RouteHandler> = {
    [RISK_ROUTES.categories]: () => paginated([makeRiskCategory()]),
    [RISK_ROUTES.matrix]: () => makeRiskMatrix(),
    [RISK_ROUTES.risks]: () => paginated([makeRisk()]),
  };

  it("25 ҳуҷайра бо `aria-label`-и пурра дорад", async () => {
    setup(HANDLERS, VIEW_ONLY);
    renderWithLocale(<ExecutiveRiskMatrixPage />);

    const matrix = await screen.findByTestId("executive-risk-matrix");
    const cells = within(matrix).getAllByRole("button");
    expect(cells).toHaveLength(25);

    const label = cells[0]?.getAttribute("aria-label") ?? "";
    expect(label).toContain(tg("executive.risks.likelihood"));
    expect(label).toContain(tg("executive.risks.impact"));
    expect(label).toContain(tg("executive.risks.matrixUnit"));
  });

  it("алтернативаи ҶАДВАЛӢ ҳамеша дар DOM аст (§124, §126)", async () => {
    setup(HANDLERS, VIEW_ONLY);
    renderWithLocale(<ExecutiveRiskMatrixPage />);

    await screen.findByTestId("executive-risk-matrix");
    const table = screen.getByRole("table", { name: tg("executive.risks.matrixListTitle") });
    // 25 сатри маълумот + сатри сарлавҳа + сатри поёнӣ.
    expect(within(table).getAllByRole("row")).toHaveLength(27);
  });

  it("клики ҳуҷайра рӯйхати филтршударо мекушояд ва URL-ро иваз мекунад", async () => {
    setup(HANDLERS, VIEW_ONLY);
    renderWithLocale(<ExecutiveRiskMatrixPage />);

    const matrix = await screen.findByTestId("executive-risk-matrix");
    const cell = within(matrix).getAllByRole("button").find((button) => {
      return (
        button.getAttribute("data-likelihood") === "likely" &&
        button.getAttribute("data-impact") === "severe"
      );
    });
    expect(cell).toBeDefined();
    await userEvent.click(cell as HTMLElement);

    // `likely` = 4, `severe` = 5 — маҳз хонаи хавфи фабрикавӣ.
    expect(
      await screen.findByRole("button", { name: tg("executive.risks.matrixClear") })
    ).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Таъхири бетонрезӣ" })).toBeInTheDocument();
  });
});
