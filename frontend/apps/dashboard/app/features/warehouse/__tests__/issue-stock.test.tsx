// Тестҳои тафсилоти додани мавод: 422 «норасоии захира» graceful ва тугмаҳо
// аз рӯи status + permission.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  makeIssue,
  makeWarehouseClient,
  type RouteHandler,
  type TestWarehouseHttp,
} from "./_support";
import IssueDetailPage from "../../../(protected)/warehouse/issues/[issueId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const ISSUE = "/warehouse/material-issues/iss-1/";
const ISSUE_ACTION = "/warehouse/material-issues/iss-1/issue/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestWarehouseHttp {
  const handlers: Record<string, RouteHandler> = {
    [ISSUE]: () => makeIssue(),
    ...options.handlers,
  };
  const { client, http } = makeWarehouseClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["warehouse.view", "warehouse.issue"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/warehouse/issues/iss-1");
  setTestParams({ issueId: "iss-1" });
  auth.state = null;
});

describe("тугмаҳо аз рӯи status + permission", () => {
  it("барои approved танҳо тугмаи «додан» ҳаст", async () => {
    setup({});
    renderWithLocale(<IssueDetailPage />);

    expect(
      await screen.findByRole("button", { name: t("warehouse.issues.action.issue") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("warehouse.issues.action.submit") })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("warehouse.issues.action.approve") })
    ).toBeNull();
  });

  it("бе `warehouse.issue` ҳеҷ тугмаи амал нест", async () => {
    setup({ permissions: ["warehouse.view"] });
    renderWithLocale(<IssueDetailPage />);

    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.textContent).toContain("MI-0001");
    expect(
      screen.queryByRole("button", { name: t("warehouse.issues.action.issue") })
    ).toBeNull();
  });
});

describe("норасоии захира (422)", () => {
  it("`material_issue_insufficient_stock` graceful render мешавад — бе диалог", async () => {
    const http = setup({
      handlers: {
        [ISSUE_ACTION]: () => {
          throw new ApiClientError(422, {
            code: "material_issue_insufficient_stock",
            message: "insufficient",
            details: null,
            request_id: "req-ins",
          });
        },
      },
    });
    renderWithLocale(<IssueDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: t("warehouse.issues.action.issue") })
    );

    // Варианти «қоидаи домен»: матни мушаххаси код + маслиҳати тағйири маълумот.
    expect(
      await screen.findByText(t("warehouse.errors.material_issue_insufficient_stock"))
    ).toBeInTheDocument();
    expect(screen.getByText(t("warehouse.common.ruleTitle"))).toBeInTheDocument();
    expect(screen.getByText("req-ins")).toBeInTheDocument();
    // Диалоги ихтилофи версия НАБОЯД кушода шавад.
    expect(screen.queryByText(t("warehouse.errors.stale_version"))).toBeNull();

    // Дархост маҳз бо версияи ҷорӣ рафтааст.
    expect(http.last(ISSUE_ACTION)?.body).toEqual({ expected_version: 5 });
  });
});
