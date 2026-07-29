// Тестҳои тахтаи Kanban-и қубури фурӯш.
//
// Ин ҷо сахттарин қисми домен санҷида мешавад:
//   1. СУТУНҲО аз API-и марҳилаҳо меоянд (ҳеҷ рӯйхати сахткодшуда), ва
//      марҳилаи ХОТИМАВӢ сутун намешавад;
//   2. КӮЧОНИДАН аз клавиатура кор мекунад — на танҳо бо муш;
//   3. ҳангоми ХАТО корт ба ҷои пештара БАРМЕГАРДАД;
//   4. 409 `stale_version` диалоги ихтилофро мекушояд;
//   5. талаботи иҷронашудаи марҳила диалогро бо рӯйхати онҳо мекушояд;
//   6. бе иҷозати `change_stage` кашолакунӣ умуман имконнопазир аст;
//   7. намуди ҷадвалӣ ҳамон маълумотро бе кашолакунӣ медиҳад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../../../features/crm/shared/hooks";
import PipelinePage from "../page";
import {
  legacyStubs,
  makeCrmHttp,
  makeOpportunityDetail,
  makeOpportunityListItem,
  paginated,
  type CrmHttpRoutes,
  type HttpRecorder,
  type TestQueryParams,
} from "../../opportunities/__tests__/_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

const LIST_PATH = "/crm/opportunities/";
const STAGE_PATH = "/crm/opportunities/op-1/change-stage/";

const ALL_PERMISSIONS = [
  "crm_opportunity.view",
  "crm_opportunity.create",
  "crm_opportunity.change_stage",
];

/**
 * Тахтаи стандартӣ: як deal дар сутуни «Нав», сутуни «Тасдиқшуда» холӣ.
 *
 * Ҳар сутун дархости ҶУДОГОНАИ худро мефиристад (`?stage=<id>`), бинобар ин
 * ҷавоб аз рӯи ҳамон параметр интихоб мешавад — маҳз ҳамин тавр тест исбот
 * мекунад, ки сутунҳо мустақиланд.
 */
function setup(
  options: {
    post?: CrmHttpRoutes["post"];
    permissions?: readonly string[];
    rows?: Record<string, ReturnType<typeof makeOpportunityListItem>[]>;
  } = {}
): HttpRecorder {
  const rows = options.rows ?? {
    "stage-new": [makeOpportunityListItem({ id: "op-1", title: "Пентхаус" })],
    "stage-qualified": [],
  };

  const { crm, calls } = makeCrmHttp({
    getList: (path: string, params?: TestQueryParams) => {
      if (path !== LIST_PATH) return undefined;
      const stage = typeof params?.stage === "string" ? params.stage : "";
      return Promise.resolve(paginated(rows[stage] ?? []));
    },
    post: options.post,
  });

  auth.state = makeAuthState({
    client: { crm, ...legacyStubs() },
    permissions: options.permissions ?? ALL_PERMISSIONS,
  });
  return calls;
}

function boardCalls(calls: HttpRecorder) {
  return calls.getList.filter((call) => call.path === LIST_PATH);
}

/** Корт бо номи додашуда. */
async function findCard(name: string): Promise<HTMLElement> {
  return screen.findByRole("group", { name });
}

describe("PipelinePage — сутунҳо", () => {
  beforeEach(() => {
    resetNavigation("/crm/pipeline");
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("сутунҳоро аз луғати марҳилаҳо месозад ва марҳилаи хотимавиро хориҷ мекунад", async () => {
    const calls = setup();

    renderWithLocale(<PipelinePage />);

    expect(await screen.findByRole("heading", { name: "Нав" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Тасдиқшуда" })).toBeInTheDocument();
    // «Бурд» марҳилаи `is_closed` аст — ба он кашола кардан мумкин нест.
    expect(screen.queryByRole("heading", { name: "Бурд" })).toBeNull();

    await waitFor(() => expect(boardCalls(calls)).toHaveLength(2));
    const stages = boardCalls(calls).map((call) => call.params?.stage);
    expect(stages).toEqual(["stage-new", "stage-qualified"]);
  });

  it("ҳар сутун дархости мустақил бо `stage`-и худ мефиристад", async () => {
    const calls = setup();

    renderWithLocale(<PipelinePage />);
    await waitFor(() => expect(boardCalls(calls)).toHaveLength(2));

    for (const call of boardCalls(calls)) {
      expect(call.params?.page).toBe(1);
      expect(typeof call.params?.stage).toBe("string");
    }
  });

  it("сутуни холиро бо матни возеҳ нишон медиҳад", async () => {
    setup();

    renderWithLocale(<PipelinePage />);

    expect(await screen.findByText(tg("crm.pipeline.columnEmpty"))).toBeInTheDocument();
  });
});

describe("PipelinePage — кӯчонидан", () => {
  beforeEach(() => {
    resetNavigation("/crm/pipeline");
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("кӯчонидани муваффақ аз КЛАВИАТУРА кор мекунад ва `expected_version` мефиристад", async () => {
    const calls = setup({
      post: (path) =>
        path === STAGE_PATH
          ? Promise.resolve(
              makeOpportunityDetail({ id: "op-1", stage: "stage-qualified", row_version: 4 })
            )
          : undefined,
    });

    renderWithLocale(<PipelinePage />);

    const card = await findCard("Пентхаус");
    card.focus();
    await userEvent.keyboard("{ }");
    expect(await screen.findByText(tg("crm.pipeline.grabbed"))).toBeInTheDocument();

    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("{Enter}");

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe(STAGE_PATH);
    expect(calls.post[0]?.body).toEqual({ to_stage: "stage-qualified", expected_version: 3 });
    expect(await screen.findByText(tg("crm.pipeline.moved"))).toBeInTheDocument();
  });

  it("Esc кашолакунии клавиатуриро бекор мекунад ва ҳеҷ дархост намефиристад", async () => {
    const calls = setup();

    renderWithLocale(<PipelinePage />);

    const card = await findCard("Пентхаус");
    card.focus();
    await userEvent.keyboard("{ }");
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("{Escape}");

    expect(await screen.findByText(tg("crm.pipeline.dropCancelled"))).toBeInTheDocument();
    expect(calls.post).toHaveLength(0);
  });

  it("менюи «Ба марҳилаи…» ҳамон гузаришро иҷро мекунад", async () => {
    const calls = setup({
      post: (path) =>
        path === STAGE_PATH
          ? Promise.resolve(
              makeOpportunityDetail({ id: "op-1", stage: "stage-qualified", row_version: 4 })
            )
          : undefined,
    });

    renderWithLocale(<PipelinePage />);

    const card = await findCard("Пентхаус");
    await userEvent.click(
      within(card).getByRole("button", { name: tg("crm.pipeline.moveToLabel") })
    );
    await userEvent.click(await screen.findByRole("menuitem", { name: "Тасдиқшуда" }));

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.body).toEqual({ to_stage: "stage-qualified", expected_version: 3 });
  });

  it("ҳангоми хато корт ба сутуни пештара БАРМЕГАРДАД", async () => {
    setup({
      post: () =>
        Promise.reject(
          new ApiClientError(403, {
            code: "permission_denied",
            message: "манъ",
            details: null,
            request_id: "req-5",
          })
        ),
    });

    renderWithLocale(<PipelinePage />);

    const card = await findCard("Пентхаус");
    card.focus();
    await userEvent.keyboard("{ }");
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("{Enter}");

    expect(await screen.findByText(tg("crm.errors.permission_denied"))).toBeInTheDocument();

    // Корт боз дар сутуни «Нав» аст: сарлавҳаи сутун шумораи 1-ро нишон медиҳад.
    const heading = screen.getByRole("heading", { name: "Нав" });
    const column = heading.closest("section");
    if (column === null) throw new Error("сутун ёфт нашуд");
    expect(within(column).getByRole("group", { name: "Пентхаус" })).toBeInTheDocument();
  });

  it("409 `stale_version` диалоги ихтилофи версияро мекушояд", async () => {
    setup({
      post: () =>
        Promise.reject(
          new ApiClientError(409, {
            code: "stale_version",
            message: "кӯҳна",
            details: null,
            request_id: "req-6",
          })
        ),
    });

    renderWithLocale(<PipelinePage />);

    const card = await findCard("Пентхаус");
    card.focus();
    await userEvent.keyboard("{ }");
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("{Enter}");

    expect(await screen.findByText(tg("crm.errors.stale_version"))).toBeInTheDocument();
  });

  it("талаботи иҷронашудаи марҳиларо дар диалог нишон медиҳад", async () => {
    setup({
      post: () =>
        Promise.reject(
          new ApiClientError(422, {
            code: "missing_stage_requirements",
            message: "талабот",
            details: {
              stage: "qualified",
              opportunity_id: "op-1",
              missing: [
                { requirement: "unit_interest", message: "Объекти интихобшуда лозим аст." },
              ],
            },
            request_id: "req-7",
          })
        ),
    });

    renderWithLocale(<PipelinePage />);

    const card = await findCard("Пентхаус");
    card.focus();
    await userEvent.keyboard("{ }");
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("{Enter}");

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(tg("crm.opportunities.requirement.unit_interest"))
    ).toBeInTheDocument();
    // Марҳилаи ҳадаф қулф аст — корбар аллакай сутунро интихоб кардааст.
    expect(within(dialog).getByTestId("stage-dialog-target")).toHaveTextContent("Тасдиқшуда");
  });

  it("бе иҷозати `change_stage` кортро кашола кардан мумкин нест", async () => {
    const calls = setup({ permissions: ["crm_opportunity.view"] });

    renderWithLocale(<PipelinePage />);

    const card = await findCard("Пентхаус");
    expect(card).not.toHaveAttribute("draggable", "true");
    expect(
      within(card).queryByRole("button", { name: tg("crm.pipeline.moveToLabel") })
    ).toBeNull();

    card.focus();
    await userEvent.keyboard("{ }");
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("{Enter}");

    expect(calls.post).toHaveLength(0);
    expect(screen.queryByText(tg("crm.pipeline.grabbed"))).toBeNull();
  });
});

describe("PipelinePage — намуди ҷадвалӣ", () => {
  beforeEach(() => {
    resetNavigation("/crm/pipeline");
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("намудро дар URL нигоҳ медорад ва ҳамон маълумотро бе кашолакунӣ медиҳад", async () => {
    setup();

    renderWithLocale(<PipelinePage />);
    await findCard("Пентхаус");

    await userEvent.click(screen.getByRole("radio", { name: tg("crm.pipeline.viewTable") }));

    const table = await screen.findByRole("table");
    expect(within(table).getByRole("link", { name: "Пентхаус" })).toHaveAttribute(
      "href",
      "/crm/opportunities/op-1"
    );
    expect(screen.queryByRole("group", { name: "Пентхаус" })).toBeNull();
  });
});
