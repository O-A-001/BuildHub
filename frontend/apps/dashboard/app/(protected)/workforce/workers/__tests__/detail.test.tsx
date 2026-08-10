// Тестҳои `/workforce/workers/[workerId]`: МАСКИНГИ PII.
//
// Бе `workforce.view_sensitive`: қимати `****XXXX` бо нишонаи НАМОЁНи
// «Пинҳон» ва шарҳ нишон дода мешавад (на ситорачаҳои хоми бе шарҳ), рӯйхати
// суроғаҳо/тамосҳо УМУМАН дархост намешавад. Бо иҷозат — қимати пурра.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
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
  makeWorkerSensitive,
  makeWorkforceClient,
  paginated,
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
const ADDRESSES = "/workforce/worker-addresses/";
const EMERGENCY = "/workforce/worker-emergency-contacts/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
} = {}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [WORKER]: () => makeWorker(),
    [ADDRESSES]: () => paginated([]),
    [EMERGENCY]: () => paginated([]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["workforce.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/workers/wrk-1");
  setTestParams({ workerId: "wrk-1" });
  auth.state = null;
});

describe("PII бе view_sensitive", () => {
  it("қимати маскшуда бо нишонаи «Пинҳон» ва шарҳи иҷозат нишон дода мешавад", async () => {
    setup();
    renderWithLocale(<WorkforceWorkerDetailPage />);

    await screen.findByRole("heading", { level: 1, name: "Салим Раҳимов" });

    // Думчаи маскшудаи сервер ҳаст, вале на ҳамчун матни танҳо.
    expect(screen.getByText("****7890")).toBeInTheDocument();
    // Нишонаи НАМОЁН (на танҳо title) — дар телефон hover нест.
    expect(screen.getAllByText(t("workforce.common.masked")).length).toBeGreaterThan(0);
    expect(screen.getAllByTitle(t("workforce.common.maskedHint")).length).toBeGreaterThan(0);
  });

  it("суроғаҳо/тамосҳо дархост НАМЕШАВАНД ва паёми «дастрасӣ маҳдуд» меояд", async () => {
    const http = setup();
    renderWithLocale(<WorkforceWorkerDetailPage />);

    await screen.findByRole("heading", { level: 1, name: "Салим Раҳимов" });

    expect(screen.getAllByText(t("workforce.common.piiListRestricted")).length).toBe(2);
    expect(http.last(ADDRESSES)).toBeUndefined();
    expect(http.last(EMERGENCY)).toBeUndefined();
  });
});

describe("PII бо view_sensitive", () => {
  it("қимати пурра бе нишонаи «Пинҳон» нишон дода мешавад ва рӯйхатҳо дархост мешаванд", async () => {
    const http = setup({
      permissions: ["workforce.view", "workforce.view_sensitive"],
      handlers: { [WORKER]: () => makeWorkerSensitive() },
    });
    renderWithLocale(<WorkforceWorkerDetailPage />);

    await screen.findByRole("heading", { level: 1, name: "Салим Раҳимов" });

    expect(screen.getByText("+992901234567")).toBeInTheDocument();
    expect(screen.getByText("salim@mail.tj")).toBeInTheDocument();
    expect(screen.queryByText(t("workforce.common.masked"))).toBeNull();
    expect(screen.queryByText(t("workforce.common.piiListRestricted"))).toBeNull();

    await waitFor(() => {
      expect(http.last(ADDRESSES)?.params).toMatchObject({ worker: "wrk-1" });
      expect(http.last(EMERGENCY)?.params).toMatchObject({ worker: "wrk-1" });
    });
  });
});
