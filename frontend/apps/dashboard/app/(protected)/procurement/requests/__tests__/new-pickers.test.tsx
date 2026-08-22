// P0-1: формаи `/procurement/requests/new` набояд UUID-и ХОМ талаб кунад.
//
// Пеш аз ислоҳ «Мавод» ва «Воҳид» `<input>`-и матнӣ буданд ва худи файл дар
// эзоҳи сарлавҳа эътироф мекард, ки «онҳо ҳамчун ID ворид мешаванд». Дар
// амал ин маънои онро дошт, ки дархости харид БЕ дастрасӣ ба DB сохта
// намешуд — корбар UUID-ро аз куҷо намедонист.
//
// Ин ҷо санҷида мешавад, ки: (1) ҳарду майдон picker-и воқеӣ (`combobox`)-анд,
// (2) корбар аз рӯи НОМ интихоб мекунад ва (3) ба сервер ID меравад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  CATALOG_ROUTES,
  makeMaterial,
  makeProcurementClient,
  makePurchaseRequest,
  makeUnit,
  paginated,
  type RouteHandler,
  type TestProcurementHttp,
} from "../../../../features/procurement/__tests__/_support";
import RequestNewPage from "../new/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

// Нишонаи `ProcurementField` барои майдони ҳатмӣ пасванди ноаён («*» +
// матни sr-only) дорад, бинобар ин номи дастрас бо REGEX ҷустуҷӯ мешавад —
// ҳамон қолабе, ки `transfer-wizard.test.tsx` истифода мебарад.
const label = (key: string): RegExp => new RegExp(`^${t(key)}`);

const REQUESTS = "/procurement/purchase-requests/";

const MATERIAL_ID = "16c54908-a6f5-4149-a488-27c05cc8d08a";
const UNIT_ID = "4345aa44-b87e-43d7-aafa-1f782cee84b0";

function setup(): TestProcurementHttp {
  const handlers: Record<string, RouteHandler> = {
    [REQUESTS]: () => makePurchaseRequest(),
    [CATALOG_ROUTES.materials]: () =>
      paginated([
        makeMaterial({ id: MATERIAL_ID, sku: "CEM-001", name: "Семент М400" }),
      ]),
    [CATALOG_ROUTES.units]: () => paginated([makeUnit({ id: UNIT_ID, code: "kg" })]),
  };
  const { client, http } = makeProcurementClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["procurement.view", "procurement.request"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/procurement/requests/new");
  auth.state = null;
});

describe("picker-и мавод ва воҳид", () => {
  it("«Мавод» ва «Воҳид» picker-анд, на майдони матнии UUID", async () => {
    setup();
    renderWithLocale(<RequestNewPage />);

    const material = await screen.findByRole("combobox", {
      name: label("procurement.requests.line.material"),
    });
    const unit = screen.getByRole("combobox", {
      name: label("procurement.requests.line.unit"),
    });

    // `<select>` аст — яъне корбар аз рӯйхат интихоб мекунад, на UUID менависад.
    expect(material.tagName).toBe("SELECT");
    expect(unit.tagName).toBe("SELECT");
  });

  it("рӯйхат НОМи хондашавандаро нишон медиҳад", async () => {
    setup();
    renderWithLocale(<RequestNewPage />);

    expect(
      await screen.findByRole("option", { name: "CEM-001 — Семент М400" })
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "kg" })).toBeInTheDocument();
  });

  it("интихоб аз рӯи НОМ ба сервер ID мефиристад", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<RequestNewPage />);

    const material = await screen.findByRole("combobox", {
      name: label("procurement.requests.line.material"),
    });

    // Корбар ҳеҷ UUID намедонад — танҳо номро мебинад ва интихоб мекунад.
    await user.selectOptions(material, "CEM-001 — Семент М400");
    await user.selectOptions(
      screen.getByRole("combobox", { name: label("procurement.requests.line.unit") }),
      "kg"
    );
    await user.type(
      screen.getByLabelText(label("procurement.requests.line.quantity")),
      "50"
    );
    await user.type(
      screen.getByLabelText(label("procurement.requests.field.requiredDate")),
      "2026-09-01"
    );

    await user.click(screen.getByRole("button", { name: t("procurement.common.create") }));

    const posted = http.last(REQUESTS);
    expect(posted?.method).toBe("post");
    expect(posted?.body).toMatchObject({
      required_date: "2026-09-01",
      lines: [{ material: MATERIAL_ID, quantity: "50", unit: UNIT_ID }],
    });
  });
});
