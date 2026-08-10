// Тестҳои `/workforce/availability`: ҳар шаш ҳолати серверӣ render мешавад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { WORKER_AVAILABILITY_STATUSES } from "@buildhub/types";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import {
  makeAuthState,
  type ClientStub,
} from "../../../../components/__tests__/_harness/stubs";
import {
  makeAvailabilityResponse,
  makeAvailabilityRow,
  makeWorkforceClient,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../../features/workforce/operations/__tests__/_support";
import AvailabilityPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const AVAILABILITY = "/workforce/availability/";

function setup(options: { handlers?: Record<string, RouteHandler> } = {}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [AVAILABILITY]: () =>
      makeAvailabilityResponse(
        WORKER_AVAILABILITY_STATUSES.map((status, index) =>
          makeAvailabilityRow({
            worker_id: `wrk-${index + 1}`,
            worker_number: `WRK-00000${index + 1}`,
            status,
            details:
              status === "certification_block"
                ? { missing: ["CRANE-OP"] }
                : status === "assigned"
                  ? { assignments: ["wa-1", "wa-2"] }
                  : {},
          })
        )
      ),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["workforce.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/availability");
  auth.state = null;
});

describe("дастрасии кормандон", () => {
  it("ҳар шаш ҳолат бо нишонаи матнии худ render мешавад", async () => {
    setup();
    renderWithLocale(<AvailabilityPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.availability.title") });

    for (const status of WORKER_AVAILABILITY_STATUSES) {
      expect(
        screen.getAllByText(t(`workforce.availabilityStatus.${status}`)).length
      ).toBeGreaterThanOrEqual(1);
    }
  });

  it("тафсилоти сервер (сертификатҳои намерасида, таъинот) нишон дода мешавад", async () => {
    setup();
    renderWithLocale(<AvailabilityPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.availability.title") });

    expect(
      screen.getByText(new RegExp(t("workforce.availability.detailsMissing")))
    ).toBeInTheDocument();
    expect(screen.getByText(/CRANE-OP/)).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`${t("workforce.availability.detailsAssignments")}: 2`))
    ).toBeInTheDocument();
  });

  it("санаи ҷавоби сервер дар сарлавҳа меояд", async () => {
    setup();
    renderWithLocale(<AvailabilityPage />);

    expect(
      await screen.findByText(`${t("workforce.availability.forDate")}: 2026-08-10`)
    ).toBeInTheDocument();
  });
});
