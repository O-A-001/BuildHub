// Флоуи assign: бадани дуруст бо `expected_version`, хатои 422-и домен
// (`equipment_not_available`) graceful ва 409 `stale_version` (таъини
// дукарата аз ду танзимгар) -> диалоги ихтилофи версия.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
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
  ASSIGNMENTS_PATH,
  DOCUMENTS_PATH,
  DOWNTIMES_PATH,
  ITEMS_PATH,
  MAINTENANCE_PLANS_PATH,
  USAGE_LOGS_PATH,
  makeAssignment,
  makeEquipment,
  makeEquipmentClient,
  makeMembership,
  makeProject,
  paginated,
  type RouteHandler,
  type TestEquipmentHttp,
} from "../../../../features/equipment/__tests__/_support";
import EquipmentDetailPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const ITEM_PATH = `${ITEMS_PATH}e-1/`;
const ASSIGN_PATH = `${ITEMS_PATH}e-1/assign/`;

function setup(handlers: Record<string, RouteHandler>): TestEquipmentHttp {
  const base: Record<string, RouteHandler> = {
    [ITEM_PATH]: () => makeEquipment(),
    [ASSIGNMENTS_PATH]: () => paginated([]),
    [USAGE_LOGS_PATH]: () => paginated([]),
    [DOCUMENTS_PATH]: () => paginated([]),
    [DOWNTIMES_PATH]: () => paginated([]),
    [MAINTENANCE_PLANS_PATH]: () => paginated([]),
    ...handlers,
  };
  const { client, http } = makeEquipmentClient(base, {
    projects: [makeProject()],
    memberships: [makeMembership()],
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["warehouse.view", "warehouse.issue"],
  });
  return http;
}

/** Диалогро мекушояд, лоиҳа ва масъулро интихоб карда, тасдиқ мекунад. */
async function submitAssign(): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name: t("equipment.items.action.assign") }));
  // `exact: false` — label-и майдони ҳатмӣ матни sr-only-и «ҳатмӣ»-ро низ
  // дорад; `selector: "select"` — то худи <dialog> (ки бо сарлавҳааш номгузорӣ
  // шудааст) ба ҷустуҷӯ наафтад.
  await userEvent.selectOptions(
    screen.getByLabelText(t("equipment.assignments.field.project"), {
      exact: false,
      selector: "select",
    }),
    "p-1"
  );
  await userEvent.selectOptions(
    screen.getByLabelText(t("equipment.assignments.field.responsible"), {
      exact: false,
      selector: "select",
    }),
    "u-1"
  );
  await userEvent.click(screen.getByRole("button", { name: t("equipment.common.confirm") }));
}

beforeEach(() => {
  resetNavigation("/equipment/e-1");
  setTestParams({ equipmentId: "e-1" });
  auth.state = null;
});

describe("assign", () => {
  it("бадани дуруст бо `expected_version` ва ID-и КОРБАР меравад", async () => {
    const http = setup({ [ASSIGN_PATH]: () => makeAssignment() });
    renderWithLocale(<EquipmentDetailPage />);
    await screen.findByRole("heading", { level: 1 });

    await submitAssign();

    await waitFor(() => {
      expect(http.last(ASSIGN_PATH)?.method).toBe("post");
    });
    expect(http.last(ASSIGN_PATH)?.body).toMatchObject({
      project: "p-1",
      responsible: "u-1",
      expected_version: 4,
    });
  });

  it("422 `equipment_not_available` дар диалог graceful нишон дода мешавад", async () => {
    setup({
      [ASSIGN_PATH]: () => {
        throw new ApiClientError(422, {
          code: "equipment_not_available",
          message: "хом",
          details: null,
          request_id: "req-422",
        });
      },
    });
    renderWithLocale(<EquipmentDetailPage />);
    await screen.findByRole("heading", { level: 1 });

    await submitAssign();

    // Паём аз ЛУҒАТ меояд, на матни хоми сервер.
    expect(
      await screen.findByText(t("equipment.errors.equipment_not_available"))
    ).toBeInTheDocument();
    expect(screen.queryByText("хом")).toBeNull();
  });

  it("409 `stale_version` (таъини дукарата) диалоги ихтилофи версияро мекушояд", async () => {
    setup({
      [ASSIGN_PATH]: () => {
        throw new ApiClientError(409, {
          code: "stale_version",
          message: "кӯҳна",
          details: null,
          request_id: "req-409",
        });
      },
    });
    renderWithLocale(<EquipmentDetailPage />);
    await screen.findByRole("heading", { level: 1 });

    await submitAssign();

    expect(await screen.findByText(t("equipment.errors.stale_version"))).toBeInTheDocument();
    expect(screen.getByText("req-409")).toBeInTheDocument();
    // Тугмаи «нав кардан» пешниҳод мешавад.
    expect(
      screen.getByRole("button", { name: t("equipment.common.reload") })
    ).toBeInTheDocument();
  });
});
