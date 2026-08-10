// Тестҳои `/workforce/safety`: инструктажҳо ва талаботи СИЗ.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  makeInduction,
  makePpeRequirement,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../features/workforce/insights/__tests__/_support";
import WorkforceSafetyPage from "../safety/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(handlers: Record<string, RouteHandler> = {}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [PATHS.inductions]: () => paginated([makeInduction()]),
    [PATHS.ppeRequirements]: () =>
      paginated([makePpeRequirement(), makePpeRequirement({ id: "ppe-2", item: "harness", is_mandatory: false })]),
    ...handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["workforce.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/safety");
  auth.state = null;
});

describe("саҳифаи бехатарӣ", () => {
  it("инструктаж бо навъи тарҷумашуда ва статуси деривативӣ render мешавад", async () => {
    setup();
    renderWithLocale(<WorkforceSafetyPage />);

    await screen.findByRole("heading", { level: 2, name: t("workforce.inductions.title") });

    // Ҳамон матн дар `<option>`-и филтр ҳам ҳаст — мутобиқати якто кофӣ нест.
    expect(
      (await screen.findAllByText(t("workforce.inductionType.site_induction"))).length
    ).toBeGreaterThan(0);
    // Статуси valid — нишонаи матнӣ, на танҳо ранг.
    expect(screen.getAllByText(t("workforce.documentStatus.valid")).length).toBeGreaterThan(0);
    expect(screen.getByText("Раҳимов С.")).toBeInTheDocument();
  });

  it("талаботи СИЗ бо номи тарҷумашудаи ашё ва ҳатмӣ/ихтиёрӣ меояд", async () => {
    setup();
    renderWithLocale(<WorkforceSafetyPage />);

    await screen.findByRole("heading", { level: 2, name: t("workforce.ppe.title") });

    expect(await screen.findByText(t("workforce.ppeItem.helmet"))).toBeInTheDocument();
    expect(screen.getByText(t("workforce.ppeItem.harness"))).toBeInTheDocument();
    expect(screen.getAllByText(t("common.yes")).length).toBeGreaterThan(0);
    expect(screen.getAllByText(t("common.no")).length).toBeGreaterThan(0);
  });

  it("филтри навъи инструктаж бо номи параметри СЕРВЕР меравад", async () => {
    const http = setup();
    renderWithLocale(<WorkforceSafetyPage />);
    await screen.findByRole("heading", { level: 2, name: t("workforce.inductions.title") });

    fireEvent.change(screen.getByLabelText(t("workforce.common.field.type")), {
      target: { value: "toolbox_talk" },
    });

    await screen.findByRole("heading", { level: 2, name: t("workforce.inductions.title") });
    const request = http.last(PATHS.inductions);
    expect(request?.params?.induction_type).toBe("toolbox_talk");
  });

  it("рӯйхати холӣ ҳолати ХОЛӢ медиҳад, на ҷадвали холӣ", async () => {
    setup({ [PATHS.inductions]: () => paginated([]) });
    renderWithLocale(<WorkforceSafetyPage />);

    await screen.findByRole("heading", { level: 2, name: t("workforce.inductions.title") });
    expect((await screen.findAllByText(t("workforce.common.empty"))).length).toBeGreaterThan(0);
  });
});
