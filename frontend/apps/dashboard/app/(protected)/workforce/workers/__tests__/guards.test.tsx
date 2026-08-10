// Тестҳои гейти иҷозат (саҳифаҳои ОДАМОН): бе `workforce.view` ҳолати
// «дастрасӣ манъ» бо рамзи иҷозати лозимӣ, бе ЯГОН дархост.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  makeWorkforceClient,
  type TestWorkforceHttp,
} from "../../../../features/workforce/people/__tests__/_support";
import WorkforceWorkersPage from "../page";
import WorkforceWorkerNewPage from "../new/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(permissions: readonly string[]): TestWorkforceHttp {
  // Ҳеҷ handler нест: агар гейт дуруст кор кунад, ЯГОН дархост намеравад.
  const { client, http } = makeWorkforceClient({});
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions,
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/workers");
  auth.state = null;
});

describe("гейти workforce.view (реестри кормандон)", () => {
  it("бе иҷозат: forbidden бо рамзи иҷозат, дархост намеравад", () => {
    const http = setup([]);
    renderWithLocale(<WorkforceWorkersPage />);

    expect(screen.getByText(t("workforce.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText("workforce.view")).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });

  it("паёми хатои маҳаллисозишуда нишон дода мешавад", () => {
    setup([]);
    renderWithLocale(<WorkforceWorkersPage />);

    expect(screen.getByText(t("workforce.errors.permission_denied"))).toBeInTheDocument();
  });
});

describe("гейти workforce.manage (саҳифаи сохтан)", () => {
  it("view танҳо кофӣ НЕСТ — иҷозати manage лозим аст", () => {
    const http = setup(["workforce.view"]);
    renderWithLocale(<WorkforceWorkerNewPage />);

    expect(screen.getByText(t("workforce.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText("workforce.manage")).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });

  it("бо manage шакли сохтан кушода мешавад", () => {
    setup(["workforce.view", "workforce.manage"]);
    renderWithLocale(<WorkforceWorkerNewPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: t("workforce.workers.createTitle") })
    ).toBeInTheDocument();
  });
});
