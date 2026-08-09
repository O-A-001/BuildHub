// Тестҳои `/procurement/requests/[requestId]`: тугмаҳои lifecycle аз рӯи
// status + permission ва намоиши GRACEFUL-и хатои 422-и гузариш.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  makeProcurementClient,
  makePurchaseRequest,
  type RouteHandler,
  type TestProcurementHttp,
} from "../../../../features/procurement/__tests__/_support";
import RequestDetailPage from "../[requestId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const REQUEST = "/procurement/purchase-requests/pr-1/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestProcurementHttp {
  const handlers: Record<string, RouteHandler> = {
    [REQUEST]: () => makePurchaseRequest(),
    ...options.handlers,
  };
  const { client, http } = makeProcurementClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["procurement.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/procurement/requests/pr-1");
  setTestParams({ requestId: "pr-1" });
  auth.state = null;
});

describe("амалҳои lifecycle", () => {
  it("дархости submitted бо approve+cancel тугмаҳои дурустро дорад", async () => {
    setup({ permissions: ["procurement.view", "procurement.approve", "procurement.cancel"] });
    renderWithLocale(<RequestDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "PR-0001" });

    expect(
      screen.getByRole("button", { name: t("procurement.requests.action.approve") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("procurement.requests.action.reject") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("procurement.requests.action.cancel") })
    ).toBeInTheDocument();
    // submit танҳо барои draft/rejected аст.
    expect(
      screen.queryByRole("button", { name: t("procurement.requests.action.submit") })
    ).toBeNull();
  });

  it("бе иҷозат тугмаи амал умуман нест", async () => {
    setup({ permissions: ["procurement.view"] });
    renderWithLocale(<RequestDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "PR-0001" });

    for (const key of [
      "procurement.requests.action.submit",
      "procurement.requests.action.approve",
      "procurement.requests.action.reject",
      "procurement.requests.action.cancel",
      "procurement.requests.action.close",
    ]) {
      expect(screen.queryByRole("button", { name: t(key) })).toBeNull();
    }
  });

  it("дархости draft бо `procurement.request` танҳо submit дорад", async () => {
    setup({
      permissions: ["procurement.view", "procurement.request"],
      handlers: { [REQUEST]: () => makePurchaseRequest({ status: "draft" }) },
    });
    renderWithLocale(<RequestDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "PR-0001" });

    expect(
      screen.getByRole("button", { name: t("procurement.requests.action.submit") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("procurement.requests.action.approve") })
    ).toBeNull();
  });

  it("422-и гузариш дар диалог GRACEFUL нишон дода мешавад", async () => {
    setup({
      permissions: ["procurement.view", "procurement.approve"],
      handlers: {
        "/procurement/purchase-requests/pr-1/approve/": () => {
          throw new ApiClientError(422, {
            code: "purchase_request_transition_invalid",
            message: "raw backend text",
            details: null,
            request_id: "req-9",
          });
        },
      },
    });
    renderWithLocale(<RequestDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "PR-0001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("procurement.requests.action.approve") })
    );
    // Номи тугмаи амал бо тугмаи тасдиқи диалог якхела аст («Тасдиқ») —
    // дохили худи диалог ҷустуҷӯ мешавад.
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("procurement.common.confirm") })
    );

    // Матни МАҲАЛЛИСОЗИШУДА, на паёми хоми backend.
    expect(
      await screen.findByText(t("procurement.errors.purchase_request_transition_invalid"))
    ).toBeInTheDocument();
    expect(screen.queryByText("raw backend text")).toBeNull();
  });
});

describe("мазмуни саҳифа", () => {
  it("сатрҳо ва ҷамъи серверӣ нишон дода мешаванд", async () => {
    setup({});
    renderWithLocale(<RequestDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "PR-0001" });

    // Ҷамъ аз сервер — 2500.00 (дар meta ва дар поёни ҷадвал).
    expect(screen.getAllByText(/2500\.00/).length).toBeGreaterThan(0);
    // Занҷири тасдиқ render мешавад.
    expect(screen.getByText(t("procurement.requests.timelineTitle"))).toBeInTheDocument();
  });
});
