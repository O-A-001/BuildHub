// Тестҳои гузаришҳои ҳолати корманд: тугмаҳо аз рӯи status + permission
// (матритсаи `services_worker.TRANSITIONS`) ва сабаби ҲАТМӢ барои suspend.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  makeWorker,
  makeWorkforceClient,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../../features/workforce/people/__tests__/_support";
import WorkforceWorkerDetailPage from "../[workerId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const WORKER = "/workforce/workers/wrk-1/";
const SUSPEND = "/workforce/workers/wrk-1/suspend/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
} = {}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [WORKER]: () => makeWorker(),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["workforce.view", "workforce.manage"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/workers/wrk-1");
  setTestParams({ workerId: "wrk-1" });
  auth.state = null;
});

describe("тугмаҳо аз рӯи status + permission", () => {
  it("корманди active: боздоштан ва озод кардан ҳаст, фаъол кардан нест", async () => {
    setup();
    renderWithLocale(<WorkforceWorkerDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Салим Раҳимов" });

    expect(
      screen.getByRole("button", { name: t("workforce.common.action.suspend") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("workforce.common.action.terminate") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("workforce.common.action.activate") })
    ).toBeNull();
  });

  it("корманди draft: танҳо фаъол кардан", async () => {
    setup({ handlers: { [WORKER]: () => makeWorker({ status: "draft" }) } });
    renderWithLocale(<WorkforceWorkerDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Салим Раҳимов" });

    expect(
      screen.getByRole("button", { name: t("workforce.common.action.activate") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("workforce.common.action.suspend") })
    ).toBeNull();
  });

  it("корманди archived: танҳо барқарор кардан", async () => {
    setup({ handlers: { [WORKER]: () => makeWorker({ status: "archived" }) } });
    renderWithLocale(<WorkforceWorkerDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Салим Раҳимов" });

    expect(
      screen.getByRole("button", { name: t("workforce.common.action.restore") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("workforce.common.action.terminate") })
    ).toBeNull();
  });

  it("бе `workforce.manage` ҳеҷ тугмаи гузариш нест", async () => {
    setup({ permissions: ["workforce.view"] });
    renderWithLocale(<WorkforceWorkerDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Салим Раҳимов" });

    expect(
      screen.queryByRole("button", { name: t("workforce.common.action.suspend") })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("workforce.common.action.terminate") })
    ).toBeNull();
  });
});

describe("иҷрои гузариш", () => {
  it("suspend сабаби ҲАТМӢ дорад ва бо expected_version меравад", async () => {
    const http = setup({
      handlers: {
        [SUSPEND]: () => makeWorker({ status: "suspended", row_version: 4 }),
      },
    });
    renderWithLocale(<WorkforceWorkerDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Салим Раҳимов" });

    await userEvent.click(
      screen.getByRole("button", { name: t("workforce.common.action.suspend") })
    );

    // Бе сабаб тасдиқ баста аст.
    expect(screen.getByRole("button", { name: t("workforce.common.confirm") })).toBeDisabled();

    await userEvent.type(
      screen.getByLabelText(new RegExp(t("workforce.common.field.reason"))),
      "вайронкунии интизомӣ"
    );
    await userEvent.click(screen.getByRole("button", { name: t("workforce.common.confirm") }));

    await waitFor(() => {
      expect(http.last(SUSPEND)?.body).toMatchObject({
        expected_version: 3,
        reason: "вайронкунии интизомӣ",
      });
    });

    // Ҷавоби сервер бе дархости иловагӣ ба саҳифа менишинад.
    const badges = await screen.findAllByText(t("workforce.workerStatus.suspended"));
    expect(badges.length).toBeGreaterThan(0);
  });
});
