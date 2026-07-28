// Тестҳои чор саҳифаи танзимоти CRM (луғатҳо + дастаҳо).
//
// Панҷ самт:
//   1. СATРИ ГЛОБАЛӢ — танҳохонданист ва тугмаи таҳрир НАДОРАД;
//   2. СATРИ СИСТЕМАВӢ (`DealStage.is_system`) — қисман қулф: код ва
//      «фаъол» дастнорасанд ва ба бадани `PATCH` умуман намеафтанд;
//   3. CRUD-и сатри ширкат — роҳ, бадан ва хатои коди такрорӣ;
//   4. ФИЛТРҲО — доира ва «ғайрифаъолҳоро нишон деҳ» ба query мераванд;
//   5. ИҶОЗАТҲО ва УЗВИЯТИ ДАСТА.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { clearCrmDictionariesCache } from "../../../../features/crm/shared";
import {
  makeCrmHttp,
  makeDealStage,
  makeLeadSource,
  makeSalesTeam,
  paginated,
  type CrmHttpRoutes,
  type HttpRecorder,
} from "../../../../features/crm/imports/__tests__/_support";
import CrmActivityTypesPage from "../activity-types/page";
import CrmLeadSourcesPage from "../sources/page";
import CrmLostReasonsPage from "../lost-reasons/page";
import CrmDealStagesPage from "../stages/page";
import CrmSalesTeamsPage from "../teams/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const MANAGE_ALL = [
  "crm_settings.view",
  "crm_settings.manage_sources",
  "crm_settings.manage_stages",
  "crm_settings.manage_teams",
];

function setup(routes: CrmHttpRoutes, permissions: readonly string[] = MANAGE_ALL): HttpRecorder {
  const { crm, calls } = makeCrmHttp(routes);
  auth.state = makeAuthState({ client: { crm }, permissions });
  return calls;
}

/** Хатои 409-и такрори код. */
function duplicateCodeError(): ApiClientError {
  return new ApiClientError(409, {
    code: "conflict",
    message: "Дар ин ширкат сатри луғат бо ҳамин код аллакай вуҷуд дорад.",
    details: { reason: "duplicate_code", entity: "crm_lead_source", code: "instagram" },
    request_id: "req-1",
  });
}

/** Хатои 400-и қулфи сатри системавӣ. */
function systemLockError(): ApiClientError {
  return new ApiClientError(400, {
    code: "validation_error",
    message: "Марҳилаи системавӣ ғайрифаъол карда намешавад.",
    details: {
      reason: "system_dictionary_cannot_be_deactivated",
      entity: "crm_deal_stage",
      fields: ["is_active"],
      editable_fields: ["name", "description", "color", "icon", "sort_order"],
    },
    request_id: "req-2",
  });
}

/** Даъватҳои `getList` ба як роҳ. */
function listCalls(calls: HttpRecorder, path: string) {
  return calls.getList.filter((call) => call.path === path);
}

beforeEach(() => {
  resetNavigation("/crm/settings/sources");
  // Кэши луғатҳо дар сатҳи МОДУЛ аст — бе тозакунӣ тести дуюм маълумоти
  // тести якумро мебинад.
  clearCrmDictionariesCache();
});

afterEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

describe("Lead sources page", () => {
  it("marks a global row read-only and offers no edit button", async () => {
    setup({
      getList: (path) =>
        path === "/crm/lead-sources/"
          ? Promise.resolve(
              paginated([
                makeLeadSource({ id: "g-1", code: "website", name: "Сайт", company: null, is_global: true }),
                makeLeadSource(),
              ])
            )
          : undefined,
    });

    renderWithLocale(<CrmLeadSourcesPage />);

    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row");
    const globalRow = rows[1];
    if (globalRow === undefined) throw new Error("сатри глобалӣ ёфт нашуд");

    expect(within(globalRow).getByText(t("crm.dictionaries.globalRow"))).toBeInTheDocument();
    expect(within(globalRow).getByText(t("crm.dictionaries.readOnly"))).toBeInTheDocument();
    expect(within(globalRow).queryByRole("button", { name: t("crm.common.edit") })).toBeNull();
  });

  it("creates a company row with the exact request body", async () => {
    const user = userEvent.setup();
    const calls = setup({
      getList: (path) =>
        path === "/crm/lead-sources/" ? Promise.resolve(paginated([])) : undefined,
      post: () => Promise.resolve(makeLeadSource()),
    });

    renderWithLocale(<CrmLeadSourcesPage />);

    await user.click(await screen.findByRole("button", { name: t("crm.settings.newEntry") }));
    await user.type(screen.getByLabelText(/Код/), "instagram");
    await user.type(screen.getByLabelText(/^Ном/), "Instagram");
    await user.selectOptions(screen.getByLabelText(t("crm.settings.sourceType")), "social_media");
    await user.click(screen.getByRole("button", { name: t("crm.common.save") }));

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/crm/lead-sources/");
    expect(calls.post[0]?.body).toEqual({
      code: "instagram",
      name: "Instagram",
      description: "",
      sort_order: 0,
      is_active: true,
      source_type: "social_media",
    });
    // Луғат `expected_version` талаб намекунад — он versioned нест.
    expect(calls.post[0]?.body).not.toHaveProperty("expected_version");
  });

  it("shows the source types the meta endpoint returned", async () => {
    const user = userEvent.setup();
    setup({
      getList: (path) =>
        path === "/crm/lead-sources/" ? Promise.resolve(paginated([])) : undefined,
    });

    renderWithLocale(<CrmLeadSourcesPage />);
    await user.click(await screen.findByRole("button", { name: t("crm.settings.newEntry") }));

    const select = screen.getByLabelText(t("crm.settings.sourceType"));
    // Матни варианти интихоб аз `/crm/meta/enums/` меояд, на аз коди хом.
    expect(within(select).getByRole("option", { name: "Тавсия" })).toBeInTheDocument();
  });

  it("reports a duplicate code next to the field", async () => {
    const user = userEvent.setup();
    setup({
      getList: (path) =>
        path === "/crm/lead-sources/" ? Promise.resolve(paginated([])) : undefined,
      post: () => Promise.reject(duplicateCodeError()),
    });

    renderWithLocale(<CrmLeadSourcesPage />);

    await user.click(await screen.findByRole("button", { name: t("crm.settings.newEntry") }));
    await user.type(screen.getByLabelText(/Код/), "instagram");
    await user.type(screen.getByLabelText(/^Ном/), "Instagram");
    await user.click(screen.getByRole("button", { name: t("crm.common.save") }));

    expect(
      await screen.findByText(new RegExp(t("crm.dictionaries.duplicateCode")))
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Код/)).toHaveAttribute("aria-invalid", "true");
  });

  it("locks the code while editing an existing row", async () => {
    const user = userEvent.setup();
    const calls = setup({
      getList: (path) =>
        path === "/crm/lead-sources/" ? Promise.resolve(paginated([makeLeadSource()])) : undefined,
      patch: () => Promise.resolve(makeLeadSource({ name: "Instagram Ads" })),
    });

    renderWithLocale(<CrmLeadSourcesPage />);

    await user.click(await screen.findByRole("button", { name: t("crm.common.edit") }));
    expect(screen.getByLabelText(/Код/)).toBeDisabled();

    await user.clear(screen.getByLabelText(/^Ном/));
    await user.type(screen.getByLabelText(/^Ном/), "Instagram Ads");
    await user.click(screen.getByRole("button", { name: t("crm.common.save") }));

    await waitFor(() => expect(calls.patch).toHaveLength(1));
    expect(calls.patch[0]?.path).toBe("/crm/lead-sources/src-1/");
    expect(calls.patch[0]?.body).not.toHaveProperty("code");
  });

  it("sends the scope and include_inactive filters to the api", async () => {
    const user = userEvent.setup();
    const calls = setup({
      getList: (path) =>
        path === "/crm/lead-sources/" ? Promise.resolve(paginated([makeLeadSource()])) : undefined,
    });

    renderWithLocale(<CrmLeadSourcesPage />);
    await screen.findByRole("table");

    await user.selectOptions(screen.getByLabelText(t("crm.settings.scope")), "company");
    await user.click(screen.getByRole("checkbox", { name: t("crm.settings.showInactive") }));

    await waitFor(() => {
      const last = listCalls(calls, "/crm/lead-sources/").at(-1);
      expect(last?.params).toMatchObject({ scope: "company", include_inactive: true });
    });
  });

  it("hides every write control without the manage permission", async () => {
    setup(
      {
        getList: (path) =>
          path === "/crm/lead-sources/" ? Promise.resolve(paginated([makeLeadSource()])) : undefined,
      },
      ["crm_settings.view"]
    );

    renderWithLocale(<CrmLeadSourcesPage />);

    await screen.findByRole("table");
    expect(screen.queryByRole("button", { name: t("crm.settings.newEntry") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("crm.common.edit") })).toBeNull();
    expect(screen.getAllByText(t("crm.settings.cannotManage")).length).toBeGreaterThan(0);
  });

  it("blocks the page without the settings view permission", async () => {
    setup({}, []);

    renderWithLocale(<CrmLeadSourcesPage />);

    expect(await screen.findByText(t("crm.permissions.deniedTitle"))).toBeInTheDocument();
  });
});

describe("Dictionaries without extra fields", () => {
  it("posts a lost reason to its own endpoint", async () => {
    resetNavigation("/crm/settings/lost-reasons");
    const user = userEvent.setup();
    const calls = setup(
      {
        getList: (path) =>
          path === "/crm/lost-reasons/" ? Promise.resolve(paginated([])) : undefined,
        post: () => Promise.resolve(makeLeadSource({ code: "too_expensive" })),
      },
      [...MANAGE_ALL, "crm_settings.manage_lost_reasons"]
    );

    renderWithLocale(<CrmLostReasonsPage />);

    await user.click(await screen.findByRole("button", { name: t("crm.settings.newEntry") }));
    await user.type(screen.getByLabelText(/Код/), "too_expensive");
    await user.type(screen.getByLabelText(/^Ном/), "Гарон");
    await user.click(screen.getByRole("button", { name: t("crm.common.save") }));

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/crm/lost-reasons/");
    // Ин луғат майдони иловагӣ надорад — бадан бояд соф бошад.
    expect(calls.post[0]?.body).toEqual({
      code: "too_expensive",
      name: "Гарон",
      description: "",
      sort_order: 0,
      is_active: true,
    });
  });

  it("renders the activity types page against its own endpoint", async () => {
    resetNavigation("/crm/settings/activity-types");
    const calls = setup({
      getList: (path) =>
        path === "/crm/activity-types/"
          ? Promise.resolve(paginated([makeLeadSource({ code: "call", name: "Занг" })]))
          : undefined,
    });

    renderWithLocale(<CrmActivityTypesPage />);

    expect(await screen.findByText("Занг")).toBeInTheDocument();
    expect(listCalls(calls, "/crm/activity-types/").length).toBeGreaterThan(0);
  });
});

describe("Deal stages page", () => {
  beforeEach(() => {
    resetNavigation("/crm/settings/stages");
  });

  it("keeps a system stage partially locked and omits the locked fields", async () => {
    const user = userEvent.setup();
    const system = makeDealStage({ id: "st-sys", code: "won", name: "Бурд", is_system: true, is_closed: true });
    const calls = setup({
      getList: (path) =>
        path === "/crm/deal-stages/" ? Promise.resolve(paginated([system])) : undefined,
      patch: () => Promise.resolve(makeDealStage({ ...system, name: "Бурда шуд" })),
    });

    renderWithLocale(<CrmDealStagesPage />);

    const table = await screen.findByRole("table");
    expect(within(table).getByText(t("crm.dictionaries.systemRow"))).toBeInTheDocument();

    await user.click(within(table).getByRole("button", { name: t("crm.common.edit") }));

    // Код ҳеҷ гоҳ таҳрир намешавад, «фаъол» дар сатри системавӣ низ.
    expect(screen.getByLabelText(/Код/)).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: t("crm.dictionaries.active") })).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: t("crm.dictionaries.stage.isClosed") })
    ).toBeDisabled();
    // Ранг ва нишона дар рӯйхати `SYSTEM_EDITABLE_FIELDS` ҳастанд.
    expect(screen.getByLabelText(t("crm.dictionaries.color"))).toBeEnabled();

    await user.clear(screen.getByLabelText(/^Ном/));
    await user.type(screen.getByLabelText(/^Ном/), "Бурда шуд");
    await user.click(screen.getByRole("button", { name: t("crm.common.save") }));

    await waitFor(() => expect(calls.patch).toHaveLength(1));
    const body = calls.patch[0]?.body;
    expect(body).toMatchObject({ name: "Бурда шуд" });
    expect(body).not.toHaveProperty("is_active");
    expect(body).not.toHaveProperty("is_closed");
  });

  it("shows the fields the server refuses to change", async () => {
    const user = userEvent.setup();
    setup({
      getList: (path) =>
        path === "/crm/deal-stages/" ? Promise.resolve(paginated([makeDealStage()])) : undefined,
      patch: () => Promise.reject(systemLockError()),
    });

    renderWithLocale(<CrmDealStagesPage />);

    await user.click(await screen.findByRole("button", { name: t("crm.common.edit") }));
    await user.click(screen.getByRole("button", { name: t("crm.common.save") }));

    // Номи майдон аз `details.fields`-и сервер меояд — дар клиент рӯйхат нест.
    expect(await screen.findByText(/is_active/)).toBeInTheDocument();
  });

  it("lets a company stage change everything", async () => {
    const user = userEvent.setup();
    const calls = setup({
      getList: (path) =>
        path === "/crm/deal-stages/" ? Promise.resolve(paginated([makeDealStage()])) : undefined,
      patch: () => Promise.resolve(makeDealStage({ is_closed: true })),
    });

    renderWithLocale(<CrmDealStagesPage />);

    await user.click(await screen.findByRole("button", { name: t("crm.common.edit") }));
    await user.click(screen.getByRole("checkbox", { name: t("crm.dictionaries.stage.isClosed") }));
    await user.click(screen.getByRole("button", { name: t("crm.common.save") }));

    await waitFor(() => expect(calls.patch).toHaveLength(1));
    expect(calls.patch[0]?.body).toMatchObject({ is_closed: true, is_active: true });
  });
});

describe("Sales teams page", () => {
  beforeEach(() => {
    resetNavigation("/crm/settings/teams");
  });

  it("creates a team with the parsed membership lists", async () => {
    const user = userEvent.setup();
    const calls = setup({
      getList: (path) =>
        path === "/crm/sales-teams/" ? Promise.resolve(paginated([])) : undefined,
      post: () => Promise.resolve(makeSalesTeam()),
    });

    renderWithLocale(<CrmSalesTeamsPage />);

    await user.click(await screen.findByRole("button", { name: t("crm.settings.newTeam") }));
    await user.type(screen.getByLabelText(/Код/), "north");
    await user.type(screen.getByLabelText(/^Ном/), "Дастаи шимол");
    await user.type(
      screen.getByLabelText(t("crm.dictionaries.team.members")),
      "22222222-2222-4222-8222-222222222222, 33333333-3333-4333-8333-333333333333"
    );
    await user.click(screen.getByRole("button", { name: t("crm.common.save") }));

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/crm/sales-teams/");
    expect(calls.post[0]?.body).toEqual({
      code: "north",
      name: "Дастаи шимол",
      // Сатри холӣ ва `null` фарқ мекунанд: `null` = «роҳбар нест».
      manager: null,
      members: [
        "22222222-2222-4222-8222-222222222222",
        "33333333-3333-4333-8333-333333333333",
      ],
      projects: [],
      is_active: true,
    });
  });

  it("refuses to submit an id that is not a uuid", async () => {
    const user = userEvent.setup();
    const calls = setup({
      getList: (path) =>
        path === "/crm/sales-teams/" ? Promise.resolve(paginated([])) : undefined,
    });

    renderWithLocale(<CrmSalesTeamsPage />);

    await user.click(await screen.findByRole("button", { name: t("crm.settings.newTeam") }));
    await user.type(screen.getByLabelText(t("crm.dictionaries.team.members")), "not-a-uuid");

    expect(
      await screen.findByText(new RegExp(t("crm.settings.team.invalidId")))
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("crm.common.save") })).toBeDisabled();
    expect(calls.post).toHaveLength(0);
  });

  it("replaces the membership list on edit", async () => {
    const user = userEvent.setup();
    const calls = setup({
      getList: (path) =>
        path === "/crm/sales-teams/"
          ? Promise.resolve(paginated([makeSalesTeam()]))
          : undefined,
      patch: () => Promise.resolve(makeSalesTeam({ members: [] })),
    });

    renderWithLocale(<CrmSalesTeamsPage />);

    await user.click(await screen.findByRole("button", { name: t("crm.common.edit") }));
    await user.clear(screen.getByLabelText(t("crm.dictionaries.team.members")));
    await user.click(screen.getByRole("button", { name: t("crm.common.save") }));

    await waitFor(() => expect(calls.patch).toHaveLength(1));
    expect(calls.patch[0]?.path).toBe("/crm/sales-teams/team-1/");
    // Рӯйхати холӣ ПУРРА иваз мекунад — ин дар тавзеҳи майдон навишта шудааст.
    expect(calls.patch[0]?.body).toMatchObject({ members: [] });
  });

  it("hides the create button without the manage permission", async () => {
    setup(
      {
        getList: (path) =>
          path === "/crm/sales-teams/"
            ? Promise.resolve(paginated([makeSalesTeam()]))
            : undefined,
      },
      ["crm_settings.view"]
    );

    renderWithLocale(<CrmSalesTeamsPage />);

    await screen.findByRole("table");
    expect(screen.queryByRole("button", { name: t("crm.settings.newTeam") })).toBeNull();
  });
});
