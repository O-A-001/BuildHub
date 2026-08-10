// Тестҳои `/workforce/access`: арзёбии дастрасӣ — blocked бо ҲАМАИ сабабҳо.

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
  apiError,
  makeEvaluation,
  makeWorkforceClient,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../features/workforce/insights/__tests__/_support";
import WorkforceAccessPage from "../access/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(handlers: Record<string, RouteHandler>): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["workforce.view"],
  });
  return http;
}

function evaluate(worker: string, project: string): void {
  fireEvent.change(screen.getByLabelText(t("workforce.common.field.worker")), {
    target: { value: worker },
  });
  fireEvent.change(screen.getByLabelText(t("workforce.common.field.project")), {
    target: { value: project },
  });
  fireEvent.click(screen.getByRole("button", { name: t("common.apply") }));
}

beforeEach(() => {
  resetNavigation("/workforce/access");
  auth.state = null;
});

describe("арзёбии дастрасӣ", () => {
  it("то ворид кардани worker+project ҳеҷ дархост намеравад", async () => {
    const http = setup({ [PATHS.accessEvaluate]: () => makeEvaluation() });
    renderWithLocale(<WorkforceAccessPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.siteAccess.title") });
    expect(screen.getAllByText(t("workforce.analytics.accessPrompt")).length).toBeGreaterThan(0);
    expect(http.requests).toHaveLength(0);
  });

  it("МАНЪ: ҳамаи сабабҳо бо тарҷума render мешаванд, на танҳо аввалин", async () => {
    const http = setup({ [PATHS.accessEvaluate]: () => makeEvaluation() });
    renderWithLocale(<WorkforceAccessPage />);
    await screen.findByRole("heading", { level: 1, name: t("workforce.siteAccess.title") });

    evaluate("wrk-1", "prj-1");

    expect(await screen.findByText(t("workforce.siteAccess.denied"))).toBeInTheDocument();
    expect(screen.getByText(t("workforce.siteAccess.blockedTitle"))).toBeInTheDocument();
    expect(
      screen.getByText(t("workforce.accessBlock.induction_missing"))
    ).toBeInTheDocument();
    expect(
      screen.getByText(t("workforce.accessBlock.certification_missing_or_inactive"))
    ).toBeInTheDocument();

    // Огоҳӣ роҳро намебандад, вале дида мешавад.
    expect(screen.getByText(t("workforce.siteAccess.warningsTitle"))).toBeInTheDocument();
    expect(
      screen.getByText(t("workforce.accessWarning.document_expiring_soon"))
    ).toBeInTheDocument();

    // Параметрҳо АЙНАН бо номҳои сервер рафтанд.
    const request = http.last(PATHS.accessEvaluate);
    expect(request?.params).toEqual({ worker: "wrk-1", project: "prj-1" });
  });

  it("ИҶОЗАТ: нишонаи сабз бе рӯйхати сабабҳо", async () => {
    setup({
      [PATHS.accessEvaluate]: () => makeEvaluation({ allowed: true, blocked: [], warnings: [] }),
    });
    renderWithLocale(<WorkforceAccessPage />);
    await screen.findByRole("heading", { level: 1, name: t("workforce.siteAccess.title") });

    evaluate("wrk-1", "prj-1");

    expect(await screen.findByText(t("workforce.siteAccess.allowed"))).toBeInTheDocument();
    expect(screen.queryByText(t("workforce.siteAccess.blockedTitle"))).toBeNull();
  });

  it("404 (ID-и бегона) ҳолати «ёфт нашуд» бо request_id медиҳад", async () => {
    setup({
      [PATHS.accessEvaluate]: () => {
        throw apiError(404, "worker_not_found");
      },
    });
    renderWithLocale(<WorkforceAccessPage />);
    await screen.findByRole("heading", { level: 1, name: t("workforce.siteAccess.title") });

    evaluate("wrk-x", "prj-1");

    expect(await screen.findByText(t("workforce.errors.worker_not_found"))).toBeInTheDocument();
    expect(screen.getByText(/req-test-1/)).toBeInTheDocument();
    // Тугмаи такрор ҳамеша ҳаст.
    expect(
      screen.getByRole("button", { name: t("workforce.common.action.retry") })
    ).toBeInTheDocument();
  });
});
