// Тестҳои `/workforce/settings`: чор луғати танзимот дар як саҳифа.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  apiError,
  makeAccessRule,
  makeCertificationType,
  makeDocumentType,
  makeShiftTemplate,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../features/workforce/insights/__tests__/_support";
import WorkforceSettingsPage from "../settings/page";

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
    [PATHS.shiftTemplates]: () => paginated([makeShiftTemplate()]),
    [PATHS.documentTypes]: () => paginated([makeDocumentType()]),
    [PATHS.certificationTypes]: () => paginated([makeCertificationType()]),
    [PATHS.accessRules]: () => paginated([makeAccessRule()]),
    ...handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["workforce.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/settings");
  auth.state = null;
});

describe("саҳифаи танзимот", () => {
  it("чор луғат бо сарлавҳаҳои худ render мешаванд", async () => {
    setup();
    renderWithLocale(<WorkforceSettingsPage />);

    expect(
      await screen.findByRole("heading", { level: 2, name: t("workforce.shiftTemplates.title") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: t("workforce.documentTypes.title") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: t("workforce.certificationTypes.title") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: t("workforce.siteAccess.ruleTitle") })
    ).toBeInTheDocument();
  });

  it("сатрҳои луғатҳо айнан аз сервер меоянд", async () => {
    setup();
    renderWithLocale(<WorkforceSettingsPage />);

    expect(await screen.findByText("Басти рӯзона")).toBeInTheDocument();
    expect(screen.getByText("08:00:00")).toBeInTheDocument();
    expect(screen.getByText("PASSPORT")).toBeInTheDocument();
    expect(screen.getByText("SAFETY-BASE")).toBeInTheDocument();
    // validity_months=12 — рақам айнан.
    expect(screen.getAllByText("12").length).toBeGreaterThan(0);
  });

  it("гейт: бе `workforce.view` ҳеҷ дархост намеравад", async () => {
    const { client, http } = makeWorkforceClient({});
    auth.state = makeAuthState({
      client: client as unknown as ClientStub,
      permissions: [],
    });
    renderWithLocale(<WorkforceSettingsPage />);

    expect(await screen.findByText(t("workforce.common.forbidden"))).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });

  it("хатои як луғат луғатҳои дигарро намешиканад", async () => {
    setup({
      [PATHS.shiftTemplates]: () => {
        throw apiError(500, "internal_error");
      },
    });
    renderWithLocale(<WorkforceSettingsPage />);

    expect(await screen.findByText(t("workforce.errors.internal_error"))).toBeInTheDocument();
    expect(await screen.findByText("PASSPORT")).toBeInTheDocument();
  });
});
