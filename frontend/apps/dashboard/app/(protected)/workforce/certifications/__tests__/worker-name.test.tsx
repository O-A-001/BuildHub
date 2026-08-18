// РЕГРЕССИЯ (бозёфти QA): дар `/workforce/certifications` ва
// `/workforce/certifications/expiring` сутуни «КОРМАНД» порчаи UUID нишон
// медод (`row.worker.slice(0, 8)`), зеро serializer майдони номро надошт.
//
// Ҳоло serializer `worker_display`-ро медиҳад (ҳамон намунаи узвҳои даста) ва
// ҷадвал НОМро нишон медиҳад; порчаи UUID танҳо ҳамчун fallback мемонад, вақте
// ки ном холӣ бошад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  makeCertification,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
} from "../../../../features/workforce/people/__tests__/_support";
import WorkforceCertificationsPage from "../page";
import WorkforceCertificationsExpiringPage from "../expiring/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const CERTIFICATIONS = "/workforce/worker-certifications/";
const TYPES = "/workforce/certification-types/";

/** UUID-и воқеӣ — маҳз ҳамон порчае, ки QA дар экран дид. */
const WORKER_ID = "10ffc51d-9a3b-4c2e-8d51-0f4c7b2a1e60";
const UUID_FRAGMENT = WORKER_ID.slice(0, 8);
const WORKER_NAME = "Фаррух Раҳимов";

function setup(handlers: Record<string, RouteHandler>): void {
  const { client } = makeWorkforceClient({
    [TYPES]: () => paginated([]),
    ...handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["workforce.view"],
  });
}

beforeEach(() => {
  resetNavigation("/workforce/certifications");
  auth.state = null;
});

describe("сутуни «корманд» дар реестри сертификатҳо", () => {
  it("реестр НОМи кормандро нишон медиҳад, на порчаи UUID", async () => {
    setup({
      [CERTIFICATIONS]: () =>
        paginated([makeCertification({ worker: WORKER_ID, worker_display: WORKER_NAME })]),
    });
    renderWithLocale(<WorkforceCertificationsPage />);

    const cell = await screen.findByRole("link", { name: WORKER_NAME });
    expect(cell).toBeInTheDocument();
    expect(cell).toHaveAttribute("href", `/workforce/workers/${WORKER_ID}`);
    expect(screen.queryByText(UUID_FRAGMENT)).toBeNull();
  });

  it("намуди «ба анҷом наздик» ҳамон ном нишон медиҳад", async () => {
    resetNavigation("/workforce/certifications/expiring");
    setup({
      [CERTIFICATIONS]: () =>
        paginated([
          makeCertification({
            worker: WORKER_ID,
            worker_display: WORKER_NAME,
            status: "expiring_soon",
          }),
        ]),
    });
    renderWithLocale(<WorkforceCertificationsExpiringPage />);

    await screen.findByRole("table");
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: WORKER_NAME })).toBeInTheDocument();
    expect(within(table).queryByText(UUID_FRAGMENT)).toBeNull();
  });

  it("вақте ном холӣ аст, порчаи UUID ҳамчун fallback мемонад", async () => {
    setup({
      [CERTIFICATIONS]: () =>
        paginated([makeCertification({ worker: WORKER_ID, worker_display: "" })]),
    });
    renderWithLocale(<WorkforceCertificationsPage />);

    expect(await screen.findByRole("link", { name: UUID_FRAGMENT })).toBeInTheDocument();
  });
});
