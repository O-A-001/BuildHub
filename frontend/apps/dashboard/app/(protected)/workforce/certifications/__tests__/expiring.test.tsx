// Тестҳои `/workforce/certifications/expiring`: филтри СЕРВЕРИИ
// `expiring_within=30` ва статуси деривативии сервер (UI ҳисоб намекунад).

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  makeCertification,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../../features/workforce/people/__tests__/_support";
import WorkforceCertificationsExpiringPage from "../expiring/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const CERTIFICATIONS = "/workforce/worker-certifications/";
const TYPES = "/workforce/certification-types/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
} = {}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [CERTIFICATIONS]: () => paginated([makeCertification()]),
    [TYPES]: () => paginated([]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["workforce.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/certifications/expiring");
  auth.state = null;
});

describe("сертификатҳои ба анҷом наздик", () => {
  it("дархост бо филтри серверии `expiring_within=30` меравад", async () => {
    const http = setup();
    renderWithLocale(<WorkforceCertificationsExpiringPage />);

    await screen.findByRole("heading", {
      level: 1,
      name: t("workforce.certifications.expiringTitle"),
    });

    await waitFor(() => {
      expect(http.last(CERTIFICATIONS)?.params).toMatchObject({ expiring_within: 30 });
    });
  });

  it("статуси ДЕРИВАТИВИИ сервер айнан нишон дода мешавад", async () => {
    setup();
    renderWithLocale(<WorkforceCertificationsExpiringPage />);

    // Матн дар филтр ҳам ҳаст — доира ба ҶАДВАЛ танг мешавад.
    await screen.findByText("****9876");
    const table = screen.getByRole("table");
    expect(
      within(table).getByText(t("workforce.certificationStatus.expiring_soon"))
    ).toBeInTheDocument();
  });

  it("рақами сертификат бе view_sensitive маскшуда бо шарҳ меояд", async () => {
    setup();
    renderWithLocale(<WorkforceCertificationsExpiringPage />);

    expect(await screen.findByText("****9876")).toBeInTheDocument();
    expect(screen.getAllByText(t("workforce.common.masked")).length).toBeGreaterThan(0);
  });

  it("тугмаи verify танҳо барои pending_verification бо иҷозати махсус", async () => {
    setup({
      permissions: ["workforce.view", "workforce.verify_certification"],
      handlers: {
        [CERTIFICATIONS]: () =>
          paginated([makeCertification({ status: "pending_verification" })]),
      },
    });
    renderWithLocale(<WorkforceCertificationsExpiringPage />);

    expect(
      await screen.findByRole("button", { name: t("workforce.common.action.verify") })
    ).toBeInTheDocument();
  });
});
