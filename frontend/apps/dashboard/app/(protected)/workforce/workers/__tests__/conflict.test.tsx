// Тести 409 `stale_version` дар гузариши корманд: диалоги ихтилоф бо
// `request_id` ва роҳи ягона — «аз нав бор кардан» (маҷбуран нест).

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
  apiError,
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

function setup(handlers: Record<string, RouteHandler> = {}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [WORKER]: () => makeWorker(),
    ...handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["workforce.view", "workforce.manage"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/workers/wrk-1");
  setTestParams({ workerId: "wrk-1" });
  auth.state = null;
});

async function openSuspendAndConfirm(): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", { name: t("workforce.common.action.suspend") })
  );
  await userEvent.type(
    screen.getByLabelText(new RegExp(t("workforce.common.field.reason"))),
    "сабаби санҷишӣ"
  );
  await userEvent.click(screen.getByRole("button", { name: t("workforce.common.confirm") }));
}

describe("409 stale_version", () => {
  it("диалоги ихтилоф бо request_id ва тугмаи «аз нав бор кардан»", async () => {
    const http = setup({
      [SUSPEND]: () => {
        throw apiError(409, "stale_version", { requestId: "req-409" });
      },
    });
    renderWithLocale(<WorkforceWorkerDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Салим Раҳимов" });

    await openSuspendAndConfirm();

    await waitFor(() => {
      expect(http.last(SUSPEND)?.body).toMatchObject({ expected_version: 3 });
    });

    expect(await screen.findByText(t("workforce.errors.stale_version"))).toBeInTheDocument();
    expect(screen.getByText("req-409")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("workforce.common.reload") })).toBeInTheDocument();
  });

  it("«аз нав бор кардан» маълумоти тозаро мегирад ва диалог пӯшида мешавад", async () => {
    let version = 3;
    const http = setup({
      [WORKER]: () => makeWorker({ row_version: version }),
      [SUSPEND]: () => {
        version = 7;
        throw apiError(409, "stale_version", { requestId: "req-409" });
      },
    });
    renderWithLocale(<WorkforceWorkerDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Салим Раҳимов" });

    await openSuspendAndConfirm();
    await screen.findByText(t("workforce.errors.stale_version"));

    await userEvent.click(screen.getByRole("button", { name: t("workforce.common.reload") }));

    await waitFor(() => {
      expect(screen.queryByText(t("workforce.errors.stale_version"))).toBeNull();
    });
    // Хониши дубора воқеан рафт (GET-и дуюм).
    expect(
      http.requests.filter((request) => request.path === WORKER && request.method === "get").length
    ).toBeGreaterThan(1);
  });

  it("422-и қоидаи домен диалоги stale-ро НАМЕКУШОЯД — паём дар ҳамон диалог мемонад", async () => {
    setup({
      [SUSPEND]: () => {
        throw apiError(422, "worker_not_active", { requestId: "req-422" });
      },
    });
    renderWithLocale(<WorkforceWorkerDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Салим Раҳимов" });

    await openSuspendAndConfirm();

    expect(
      await screen.findByText(t("workforce.errors.worker_not_active"))
    ).toBeInTheDocument();
    expect(screen.queryByText(t("workforce.errors.stale_version"))).toBeNull();
  });
});
