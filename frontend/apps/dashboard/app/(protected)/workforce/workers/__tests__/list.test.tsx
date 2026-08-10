// Тестҳои `/workforce/workers`: рӯйхат аз сервер + филтрҳо дар URL.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  makeWorker,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../../features/workforce/people/__tests__/_support";
import WorkforceWorkersPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const WORKERS = "/workforce/workers/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
} = {}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [WORKERS]: () =>
      paginated([
        makeWorker(),
        makeWorker({
          id: "wrk-2",
          worker_number: "WRK-000002",
          display_name: "Зариф Азимов",
          status: "draft",
        }),
      ]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["workforce.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/workers");
  auth.state = null;
});

describe("реестри кормандон", () => {
  it("сатрҳои сервер бо рақам, ном ва нишонаи ҳолат render мешаванд", async () => {
    setup();
    renderWithLocale(<WorkforceWorkersPage />);

    expect(await screen.findByText("WRK-000001")).toBeInTheDocument();
    expect(screen.getByText("Салим Раҳимов")).toBeInTheDocument();
    // Нишонаҳои ҳолат дар ҶАДВАЛ (филтр ҳам ҳамин матнро дорад — доира танг).
    const table = screen.getByRole("table");
    expect(within(table).getByText(t("workforce.workerStatus.active"))).toBeInTheDocument();
    expect(within(table).getByText(t("workforce.workerStatus.draft"))).toBeInTheDocument();
  });

  it("филтри ҳолат ба дархост параметри `status`-ро мефиристад", async () => {
    const http = setup();
    renderWithLocale(<WorkforceWorkersPage />);
    await screen.findByText("WRK-000001");

    await userEvent.selectOptions(
      screen.getByLabelText(t("workforce.common.field.status")),
      "active"
    );

    await waitFor(() => {
      expect(http.last(WORKERS)?.params).toMatchObject({ status: "active", page: 1 });
    });
  });

  it("ҷустуҷӯ параметри `search`-ро мефиристад ва саҳифаро ба 1 бармегардонад", async () => {
    const http = setup();
    renderWithLocale(<WorkforceWorkersPage />);
    await screen.findByText("WRK-000001");

    await userEvent.type(screen.getByLabelText(t("workforce.common.search")), "Салим");

    await waitFor(() => {
      expect(http.last(WORKERS)?.params).toMatchObject({ search: "Салим", page: 1 });
    });
  });

  it("тугмаи «корманди нав» танҳо бо `workforce.manage` пайдо мешавад", async () => {
    setup();
    renderWithLocale(<WorkforceWorkersPage />);
    await screen.findByText("WRK-000001");

    expect(screen.queryByText(t("workforce.workers.createTitle"))).toBeNull();
  });

  it("бо `workforce.manage` истиноди сохтан ҳаст", async () => {
    setup({ permissions: ["workforce.view", "workforce.manage"] });
    renderWithLocale(<WorkforceWorkersPage />);
    await screen.findByText("WRK-000001");

    expect(screen.getByText(t("workforce.workers.createTitle"))).toBeInTheDocument();
  });
});
