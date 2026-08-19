// Идоракунии бехатарӣ ва қоидаи дастрасӣ (8.8) — саҳифаҳои `/workforce/safety`
// ва `/workforce/settings`.
//
// *** ДУ КАМБУДИИ ҲАЛКУНАНДА, КИ ИН ТЕСТ МЕБАНДАД ***
// 1. Ҳарду саҳифа ҲЕҶ тугма надоштанд: инструктаж, талаботи СИЗ ва қоидаи
//    дастрасӣ танҳо аз Django admin идорашаванда буданд, ҳол он ки маҳз
//    ҳамин қоида дарвозаи объектро мебандад.
// 2. Дар ҷадвалҳо UUID-и ПУРРАИ корманд/лоиҳа меистод — корбар namefahmid
//    кӣ ва кадом лоиҳа.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  makeAccessRule,
  makeCertificationType,
  makeDocumentType,
  makeInduction,
  makePpeRequirement,
  makeProject,
  makeWorker,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "./_support";
import { WorkforceSafetyView, WorkforceSettingsView } from "../safety-views";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const MANAGE_SAFETY = "workforce.manage_safety";
const MANAGE_ACCESS = "workforce.manage_site_access";

const RULE_DETAIL = `${PATHS.accessRules}rule-1/`;
const INDUCTION_DETAIL = `${PATHS.inductions}ind-1/`;

function setup(
  options: {
    permissions?: readonly string[];
    handlers?: Record<string, RouteHandler>;
  } = {}
): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [PATHS.inductions]: () => paginated([makeInduction()]),
    [PATHS.ppeRequirements]: () => paginated([makePpeRequirement()]),
    [PATHS.accessRules]: () => paginated([makeAccessRule()]),
    [PATHS.shiftTemplates]: () => paginated([]),
    [PATHS.documentTypes]: () => paginated([makeDocumentType()]),
    [PATHS.certificationTypes]: () => paginated([makeCertificationType()]),
    [PATHS.workers]: () => paginated([makeWorker()]),
    [PATHS.projects]: () => paginated([makeProject()]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["workforce.view", MANAGE_SAFETY, MANAGE_ACCESS],
  });
  return http;
}

beforeEach(() => {
  auth.state = null;
});

describe("саҳифаи бехатарӣ — номҳо ба ҷои UUID", () => {
  beforeEach(() => resetNavigation("/workforce/safety"));

  it("сутуни корманд ном + рақами кадрӣ медиҳад, на UUID", async () => {
    setup();
    renderWithLocale(<WorkforceSafetyView />);

    expect(await screen.findByText("Салим Раҳимов · WRK-000001")).toBeInTheDocument();
    // UUID-и хом дигар дар экран нест.
    expect(screen.queryByText("wrk-1")).toBeNull();
  });

  it("сутуни лоиҳа дар инструктаж ва СИЗ номи лоиҳаро медиҳад", async () => {
    setup();
    renderWithLocale(<WorkforceSafetyView />);

    // Ҳам ҷадвали инструктаж, ҳам ҷадвали СИЗ ҳамон лоиҳаро доранд.
    await waitFor(() =>
      expect(screen.getAllByText("Бинои маъмурӣ").length).toBeGreaterThanOrEqual(2)
    );
    expect(screen.queryByText("prj-1")).toBeNull();
  });
});

describe("CRUD-и инструктаж ва СИЗ", () => {
  beforeEach(() => resetNavigation("/workforce/safety"));

  it("инструктажи нав POST-и воқеӣ бо интихоби ЛОИҲА мефиристад", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<WorkforceSafetyView />);

    await screen.findByText("Салим Раҳимов · WRK-000001");
    await user.click(screen.getByRole("button", { name: t("workforce.inductions.createTitle") }));

    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(http.last(PATHS.projects)).toBeDefined());

    await user.selectOptions(
      within(dialog).getByLabelText(new RegExp(t("workforce.common.field.worker"))),
      "wrk-1"
    );
    await user.selectOptions(
      within(dialog).getByLabelText(new RegExp(t("workforce.common.field.project"))),
      "prj-1"
    );
    fireEvent.change(
      within(dialog).getByLabelText(new RegExp(t("workforce.inductions.completedAt"))),
      { target: { value: "2026-08-01T08:00" } }
    );
    await user.click(
      within(dialog).getByRole("button", { name: t("workforce.common.action.create") })
    );

    const posted = () =>
      http.requests.find(
        (request) => request.method === "post" && request.path === PATHS.inductions
      );
    await waitFor(() => expect(posted()).toBeDefined());
    expect(posted()?.body).toMatchObject({
      worker: "wrk-1",
      project: "prj-1",
      induction_type: "site_induction",
    });
    expect(typeof (posted()?.body as { completed_at?: unknown }).completed_at).toBe("string");
  });

  it("ҳазфи инструктаж DELETE бо expected_version мефиристад", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<WorkforceSafetyView />);

    await screen.findByText("Салим Раҳимов · WRK-000001");
    // Ҳарду ҷадвал тугмаи «Ҳазф» доранд — аввалин аз они инструктаж аст.
    await user.click(screen.getAllByRole("button", { name: t("workforce.common.action.delete") })[0]!);

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: t("workforce.common.confirm") }));

    await waitFor(() => expect(http.last(INDUCTION_DETAIL)?.method).toBe("del"));
    expect(http.last(INDUCTION_DETAIL)?.body).toMatchObject({ expected_version: 3 });
  });

  it("талаботи СИЗ-и нав POST мефиристад", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<WorkforceSafetyView />);

    await screen.findByText("Салим Раҳимов · WRK-000001");
    await user.click(screen.getByRole("button", { name: t("workforce.ppe.createTitle") }));

    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(http.last(PATHS.projects)).toBeDefined());

    await user.selectOptions(
      within(dialog).getByLabelText(new RegExp(t("workforce.common.field.project"))),
      "prj-1"
    );
    await user.selectOptions(
      within(dialog).getByLabelText(new RegExp(t("workforce.ppe.item"))),
      "gloves"
    );
    await user.click(
      within(dialog).getByRole("button", { name: t("workforce.common.action.create") })
    );

    const posted = () =>
      http.requests.find(
        (request) => request.method === "post" && request.path === PATHS.ppeRequirements
      );
    await waitFor(() => expect(posted()).toBeDefined());
    expect(posted()?.body).toMatchObject({
      project: "prj-1",
      item: "gloves",
      is_mandatory: true,
    });
  });

  it("бе `manage_safety` ягон тугмаи CRUD нест", async () => {
    setup({ permissions: ["workforce.view"] });
    renderWithLocale(<WorkforceSafetyView />);

    await screen.findByText("Салим Раҳимов · WRK-000001");
    expect(
      screen.queryByRole("button", { name: t("workforce.inductions.createTitle") })
    ).toBeNull();
    expect(screen.queryByRole("button", { name: t("workforce.ppe.createTitle") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("workforce.common.action.delete") })).toBeNull();
  });
});

describe("қоидаи дастрасӣ дар танзимот", () => {
  beforeEach(() => resetNavigation("/workforce/settings"));

  it("сутуни лоиҳа номро медиҳад, на UUID", async () => {
    setup();
    renderWithLocale(<WorkforceSettingsView />);

    expect(await screen.findByText("Бинои маъмурӣ")).toBeInTheDocument();
    expect(screen.queryByText("prj-1")).toBeNull();
  });

  it("қоидаи нав POST бо навъҳои ҳатмии интихобшуда мефиристад", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<WorkforceSettingsView />);

    await screen.findByText("Бинои маъмурӣ");
    await user.click(
      screen.getByRole("button", { name: t("workforce.siteAccess.ruleCreateTitle") })
    );

    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(http.last(PATHS.projects)).toBeDefined());

    await user.selectOptions(
      within(dialog).getByLabelText(new RegExp(t("workforce.common.field.project"))),
      "prj-1"
    );
    await user.selectOptions(
      within(dialog).getByLabelText(new RegExp(t("workforce.siteAccess.requiredDocumentTypes"))),
      "dt-1"
    );
    await user.click(
      within(dialog).getByRole("button", { name: t("workforce.common.action.create") })
    );

    const posted = () =>
      http.requests.find(
        (request) => request.method === "post" && request.path === PATHS.accessRules
      );
    await waitFor(() => expect(posted()).toBeDefined());
    expect(posted()?.body).toMatchObject({
      project: "prj-1",
      required_document_types: ["dt-1"],
      require_active_assignment: true,
      require_safety_induction: true,
    });
  });

  it("таҳрири қоида PATCH бо expected_version мефиристад", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<WorkforceSettingsView />);

    await screen.findByText("Бинои маъмурӣ");
    await user.click(screen.getByRole("button", { name: t("workforce.common.action.edit") }));

    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByLabelText(new RegExp(t("workforce.siteAccess.requireInduction")))
    );
    await user.click(
      within(dialog).getByRole("button", { name: t("workforce.common.action.save") })
    );

    await waitFor(() => expect(http.last(RULE_DETAIL)?.method).toBe("patch"));
    expect(http.last(RULE_DETAIL)?.body).toMatchObject({
      require_safety_induction: false,
      expected_version: 3,
    });
  });

  it("ҳазфи қоида DELETE бо expected_version мефиристад", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<WorkforceSettingsView />);

    await screen.findByText("Бинои маъмурӣ");
    await user.click(screen.getByRole("button", { name: t("workforce.common.action.delete") }));

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: t("workforce.common.confirm") }));

    await waitFor(() => expect(http.last(RULE_DETAIL)?.method).toBe("del"));
    expect(http.last(RULE_DETAIL)?.body).toMatchObject({ expected_version: 3 });
  });

  it("бе `manage_site_access` тугмаҳои қоида нестанд", async () => {
    setup({ permissions: ["workforce.view"] });
    renderWithLocale(<WorkforceSettingsView />);

    await screen.findByText("Бинои маъмурӣ");
    expect(
      screen.queryByRole("button", { name: t("workforce.siteAccess.ruleCreateTitle") })
    ).toBeNull();
    expect(screen.queryByRole("button", { name: t("workforce.common.action.edit") })).toBeNull();
  });
});
