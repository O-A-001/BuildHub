// Тестҳои `/procurement/suppliers/[supplierId]`: МАСКИНГи реквизити бонкӣ
// (PII) ва тугмаҳои гузариш аз рӯи status + permission.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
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
  makeBankDetail,
  makeProcurementClient,
  makeSupplier,
  paginated,
  type RouteHandler,
  type TestProcurementHttp,
} from "../../../../features/procurement/__tests__/_support";
import SupplierDetailPage from "../[supplierId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const SUPPLIER = "/procurement/suppliers/sup-1/";
const BANK = "/procurement/suppliers/sup-1/bank-details/";
const CHILD_LISTS: Record<string, RouteHandler> = {
  "/procurement/supplier-contacts/": () => paginated([]),
  "/procurement/supplier-addresses/": () => paginated([]),
  "/procurement/supplier-documents/": () => paginated([]),
  "/procurement/supplier-evaluations/": () => paginated([]),
  "/procurement/supplier-contracts/": () => paginated([]),
};

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestProcurementHttp {
  const handlers: Record<string, RouteHandler> = {
    [SUPPLIER]: () => makeSupplier(),
    ...CHILD_LISTS,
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
  resetNavigation("/procurement/suppliers/sup-1");
  setTestParams({ supplierId: "sup-1" });
  auth.state = null;
});

describe("реквизити бонкӣ (PII)", () => {
  it("рӯйхати nested ҲАМЕША маскшуда меояд ва бе иҷозат тугмаи пурра нест", async () => {
    const http = setup({ permissions: ["procurement.view"] });
    renderWithLocale(<SupplierDetailPage />);

    // Рақами маскшуда аз ҷавоби nested-и сервер.
    expect(await screen.findByText("**** 4321")).toBeInTheDocument();
    // Тугмаи «пурра» танҳо бо procurement.manage.
    expect(
      screen.queryByRole("button", { name: t("procurement.suppliers.bank.showFull") })
    ).toBeNull();
    // Endpoint-и PII умуман даъват нашудааст.
    expect(http.last(BANK)).toBeUndefined();
  });

  it("бо `procurement.manage` шакли пурра танҳо ПАС АЗ пахш бор мешавад", async () => {
    const http = setup({
      permissions: ["procurement.view", "procurement.manage"],
      handlers: {
        [BANK]: () => [makeBankDetail({ account_number: "20202810100004321" })],
      },
    });
    renderWithLocale(<SupplierDetailPage />);

    expect(await screen.findByText("**** 4321")).toBeInTheDocument();
    // То пахш дархости PII нест.
    expect(http.last(BANK)).toBeUndefined();

    await userEvent.click(
      screen.getByRole("button", { name: t("procurement.suppliers.bank.showFull") })
    );

    expect(await screen.findByText("20202810100004321")).toBeInTheDocument();
    expect(http.last(BANK)?.method).toBe("get");
  });
});

describe("амалҳои гузариш", () => {
  it("барои supplier-и approved бо `procurement.manage` тугмаҳои suspend/block ҳастанд, archive НЕСТ", async () => {
    setup({ permissions: ["procurement.view", "procurement.manage"] });
    renderWithLocale(<SupplierDetailPage />);
    await screen.findByText("SUP-001");

    expect(
      screen.getByRole("button", { name: t("procurement.suppliers.action.suspend") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("procurement.suppliers.action.block") })
    ).toBeInTheDocument();
    // Backend (`services_suppliers.TRANSITIONS`) аз approved бойгониро МАНЪ
    // мекунад — тугмаи archive набояд намоён шавад (пештар 422 медод).
    expect(
      screen.queryByRole("button", { name: t("procurement.suppliers.action.archive") })
    ).toBeNull();
    // Тасдиқ барои approved вуҷуд надорад.
    expect(
      screen.queryByRole("button", { name: t("procurement.suppliers.action.approve") })
    ).toBeNull();
  });

  it("бе иҷозати навишт ягон тугмаи гузариш нест", async () => {
    setup({ permissions: ["procurement.view"] });
    renderWithLocale(<SupplierDetailPage />);
    await screen.findByText("SUP-001");

    for (const key of [
      "procurement.suppliers.action.submitForReview",
      "procurement.suppliers.action.approve",
      "procurement.suppliers.action.suspend",
      "procurement.suppliers.action.block",
      "procurement.suppliers.action.archive",
    ]) {
      expect(screen.queryByRole("button", { name: t(key) })).toBeNull();
    }
  });

  it("`pending_review` бо `procurement.approve` тугмаи тасдиқ дорад ва POST-и дуруст мефиристад", async () => {
    const http = setup({
      permissions: ["procurement.view", "procurement.approve"],
      handlers: {
        [SUPPLIER]: () => makeSupplier({ status: "pending_review" }),
        "/procurement/suppliers/sup-1/approve/": () => makeSupplier({ status: "approved" }),
      },
    });
    renderWithLocale(<SupplierDetailPage />);
    await screen.findByText("SUP-001");

    await userEvent.click(
      screen.getByRole("button", { name: t("procurement.suppliers.action.approve") })
    );
    // Диалоги тасдиқ: сабаб ихтиёрӣ, тугмаи тасдиқ фаъол. Ном бо тугмаи амал
    // якхела аст, бинобар ин дохили худи диалог ҷустуҷӯ мешавад.
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("procurement.common.confirm") })
    );

    await waitFor(() => {
      const request = http.last("/procurement/suppliers/sup-1/approve/");
      expect(request?.method).toBe("post");
      expect(request?.body).toMatchObject({ expected_version: 3 });
    });
  });
});
