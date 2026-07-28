// Тестҳои саҳифаи deal.
//
// Асосӣ: ҲЕҶ тугма аз ҳолати объект ҳисоб намешавад — ҳама аз
// `allowed-actions` меоянд. Ҳамон ҷавоб рӯйхати марҳилаҳо ва ТАЛАБОТИ
// иҷронашудаи онҳоро низ медиҳад.
//
// Инчунин: `expected_version` аз ҷавоби ОХИРИНи сервер меравад, 409
// `stale_version` диалоги ихтилофро мекушояд, ва диалогҳои бурд/бохт
// майдонҳои ҲАТМИИ backend-ро талаб мекунанд.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../../../features/crm/shared/hooks";
import OpportunityDetailPage from "../[opportunityId]/page";
import {
  legacyStubs,
  makeAllowedActions,
  makeAllowedStage,
  makeCrmHttp,
  makeOpportunityDetail,
  makeOpportunityListItem,
  makeStageHistory,
  paginated,
  type CrmHttpRoutes,
  type HttpRecorder,
} from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

const DETAIL_PATH = "/crm/opportunities/op-1/";
const ACTIONS_PATH = "/crm/opportunities/op-1/allowed-actions/";
const HISTORY_PATH = "/crm/opportunities/op-1/history/";
const STAGE_PATH = "/crm/opportunities/op-1/change-stage/";
const WON_PATH = "/crm/opportunities/op-1/mark-won/";
const LOST_PATH = "/crm/opportunities/op-1/mark-lost/";

interface SetupOptions {
  detail?: () => Promise<unknown>;
  actions?: () => Promise<unknown>;
  post?: CrmHttpRoutes["post"];
  permissions?: readonly string[];
}

function setup(options: SetupOptions = {}): HttpRecorder {
  const { crm, calls } = makeCrmHttp({
    get: (path) => {
      if (path === DETAIL_PATH) {
        return options.detail?.() ?? Promise.resolve(makeOpportunityDetail());
      }
      if (path === ACTIONS_PATH) {
        return options.actions?.() ?? Promise.resolve(makeAllowedActions());
      }
      return undefined;
    },
    getList: (path) => {
      if (path === HISTORY_PATH) return Promise.resolve(paginated([makeStageHistory()]));
      if (path === "/crm/timeline/") return Promise.resolve(paginated([]));
      if (path === "/crm/opportunities/") {
        return Promise.resolve(paginated([makeOpportunityListItem()]));
      }
      return undefined;
    },
    post: options.post,
  });

  auth.state = makeAuthState({
    client: { crm, ...legacyStubs() },
    permissions: options.permissions ?? ["crm_opportunity.view"],
  });
  return calls;
}

function postCalls(calls: HttpRecorder, path: string) {
  return calls.post.filter((call) => call.path === path);
}

describe("OpportunityDetailPage", () => {
  beforeEach(() => {
    resetNavigation("/crm/opportunities/op-1");
    setTestParams({ opportunityId: "op-1" });
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("тугмаҳоро аз `allowed-actions` месозад, на аз ҳолати объект", async () => {
    setup({
      actions: () =>
        Promise.resolve(makeAllowedActions({ actions: ["view", "mark_lost"] })),
    });

    renderWithLocale(<OpportunityDetailPage />);

    expect(
      await screen.findByRole("button", { name: tg("crm.opportunities.actionMarkLost") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: tg("crm.opportunities.actionMarkWon") })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: tg("crm.opportunities.actionAssign") })
    ).toBeNull();
    expect(screen.queryByRole("link", { name: tg("crm.opportunities.actionEdit") })).toBeNull();
  });

  it("талаботи иҷронашудаи марҳиларо ПЕШ аз пахши тугма нишон медиҳад", async () => {
    setup({
      actions: () =>
        Promise.resolve(
          makeAllowedActions({
            allowed_stages: [
              makeAllowedStage({
                stage_id: "stage-reservation",
                code: "reservation",
                name: "Банд",
                requirements: ["reservation"],
                available: false,
                missing: [
                  { requirement: "reservation", message: "Банди фаъоли объект лозим аст." },
                ],
              }),
            ],
          })
        ),
    });

    renderWithLocale(<OpportunityDetailPage />);

    const panel = await screen.findByLabelText(tg("crm.opportunities.sectionStages"), {
      selector: "section",
    });
    expect(
      within(panel).getByText(tg("crm.opportunities.requirement.reservation"))
    ).toBeInTheDocument();
    expect(
      within(panel).getByRole("button", { name: tg("crm.opportunities.stageDialogConfirm") })
    ).toBeDisabled();
  });

  it("гузариши муваффақ `expected_version`-и ҷавоби охиринро мефиристад", async () => {
    const calls = setup({
      actions: () => Promise.resolve(makeAllowedActions({ row_version: 9 })),
      post: (path, body) => {
        if (path !== STAGE_PATH) return undefined;
        void body;
        return Promise.resolve(makeOpportunityDetail({ stage: "stage-qualified", row_version: 10 }));
      },
    });

    renderWithLocale(<OpportunityDetailPage />);

    const panel = await screen.findByLabelText(tg("crm.opportunities.sectionStages"), {
      selector: "section",
    });
    await userEvent.click(
      within(panel).getByRole("button", { name: tg("crm.opportunities.stageDialogConfirm") })
    );

    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: tg("crm.opportunities.stageDialogConfirm") })
    );

    await waitFor(() => expect(postCalls(calls, STAGE_PATH)).toHaveLength(1));
    expect(postCalls(calls, STAGE_PATH)[0]?.body).toEqual({
      to_stage: "stage-qualified",
      expected_version: 9,
    });
  });

  it("409 `stale_version` диалоги ихтилофи версияро мекушояд", async () => {
    setup({
      post: (path) => {
        if (path !== STAGE_PATH) return undefined;
        return Promise.reject(
          new ApiClientError(409, {
            code: "stale_version",
            message: "кӯҳна",
            details: null,
            request_id: "req-9",
          })
        );
      },
    });

    renderWithLocale(<OpportunityDetailPage />);

    const panel = await screen.findByLabelText(tg("crm.opportunities.sectionStages"), {
      selector: "section",
    });
    await userEvent.click(
      within(panel).getByRole("button", { name: tg("crm.opportunities.stageDialogConfirm") })
    );

    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: tg("crm.opportunities.stageDialogConfirm") })
    );

    expect(await screen.findByText(tg("crm.errors.stale_version"))).toBeInTheDocument();
  });

  it("хатои `missing_stage_requirements` талаботро дар диалог нишон медиҳад", async () => {
    setup({
      post: (path) => {
        if (path !== STAGE_PATH) return undefined;
        return Promise.reject(
          new ApiClientError(422, {
            code: "missing_stage_requirements",
            message: "талабот",
            details: {
              stage: "qualified",
              opportunity_id: "op-1",
              missing: [{ requirement: "contact", message: "Контакт лозим аст." }],
            },
            request_id: "req-2",
          })
        );
      },
    });

    renderWithLocale(<OpportunityDetailPage />);

    const panel = await screen.findByLabelText(tg("crm.opportunities.sectionStages"), {
      selector: "section",
    });
    await userEvent.click(
      within(panel).getByRole("button", { name: tg("crm.opportunities.stageDialogConfirm") })
    );

    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: tg("crm.opportunities.stageDialogConfirm") })
    );

    expect(
      await within(dialog).findByText(tg("crm.opportunities.requirement.contact"))
    ).toBeInTheDocument();
  });

  it("диалоги бурд то пур шудани ҲАРДУ майдони ҳатмӣ тугмаро намекушояд", async () => {
    const calls = setup({
      actions: () => Promise.resolve(makeAllowedActions({ actions: ["view", "mark_won"] })),
      post: (path) =>
        path === WON_PATH ? Promise.resolve(makeOpportunityDetail({ status: "won" })) : undefined,
    });

    renderWithLocale(<OpportunityDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("crm.opportunities.actionMarkWon") })
    );

    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", {
      name: tg("crm.opportunities.actionMarkWon"),
    });
    expect(confirm).toBeDisabled();

    await userEvent.type(
      within(dialog).getByLabelText(new RegExp(tg("crm.opportunities.wonReason"))),
      "Шартнома имзо шуд"
    );
    expect(confirm).toBeDisabled();

    await userEvent.type(
      within(dialog).getByLabelText(new RegExp(tg("crm.opportunities.wonReference"))),
      "DOG-2026-11"
    );
    expect(confirm).toBeEnabled();

    await userEvent.click(confirm);
    await waitFor(() => expect(postCalls(calls, WON_PATH)).toHaveLength(1));
    expect(postCalls(calls, WON_PATH)[0]?.body).toEqual({
      reason: "Шартнома имзо шуд",
      external_reference: "DOG-2026-11",
      expected_version: 3,
    });
  });

  it("диалоги бохт сабабро аз луғати воқеӣ мегирад", async () => {
    const calls = setup({
      actions: () => Promise.resolve(makeAllowedActions({ actions: ["view", "mark_lost"] })),
      post: (path) =>
        path === LOST_PATH ? Promise.resolve(makeOpportunityDetail({ status: "lost" })) : undefined,
    });

    renderWithLocale(<OpportunityDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("crm.opportunities.actionMarkLost") })
    );

    const dialog = await screen.findByRole("dialog");
    const select = within(dialog).getByLabelText(
      new RegExp(tg("crm.opportunities.lostReasonSelect"))
    );
    // Сатр аз луғати `/crm/lost-reasons/` меояд, на аз рӯйхати сахткодшуда.
    await waitFor(() => expect(within(select).getByText("Нарх")).toBeInTheDocument());

    await userEvent.selectOptions(select, "lost-1");
    // «Сабаб» ва «Сабаби бохт аз луғат» ҳарду бо ҳамон калима сар мешаванд —
    // фосилаи баъдина онҳоро ҷудо мекунад.
    await userEvent.type(
      within(dialog).getByRole("textbox", {
        name: new RegExp(`^${tg("crm.opportunities.lostReason")}\\s`),
      }),
      "Мизоҷ рад кард"
    );

    await userEvent.click(
      within(dialog).getByRole("button", { name: tg("crm.opportunities.actionMarkLost") })
    );

    await waitFor(() => expect(postCalls(calls, LOST_PATH)).toHaveLength(1));
    expect(postCalls(calls, LOST_PATH)[0]?.body).toEqual({
      reason: "Мизоҷ рад кард",
      lost_reason: "lost-1",
      expected_version: 3,
    });
  });

  it("404 ҳолати «ёфт нашуд»-ро бо роҳи бозгашт нишон медиҳад", async () => {
    setup({
      detail: () =>
        Promise.reject(
          new ApiClientError(404, {
            code: "not_found",
            message: "нест",
            details: null,
            request_id: "req-4",
          })
        ),
    });

    renderWithLocale(<OpportunityDetailPage />);

    expect(await screen.findByText(tg("crm.opportunities.notFound"))).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: tg("crm.opportunities.backToList") })
    ).toHaveAttribute("href", "/crm/opportunities");
  });

  it("номҳои намоиширо аз сатри рӯйхат мегирад ва ID-и хомро нишон намедиҳад", async () => {
    setup();

    renderWithLocale(<OpportunityDetailPage />);

    expect(await screen.findByText("Собир Ализода")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Карим Раҳимов" })
    ).toHaveAttribute("href", "/crm/contacts/c-1");
  });
});
