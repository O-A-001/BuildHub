// Тестҳои таби «Кафолат»: фан-аути давраҳо аз рӯи объектҳои муштарӣ, матни
// ХОСИ домен дар ҳолати холӣ ва гейти `customers.manage_warranty`.
//
// *** ЧАРО ҲАМОН SEAM-и ШАБАКА ***
// `makePortalClient` худи `createCustomerPortalApi`-ро мегирад, бинобар ин
// тест роҳи ВОҚЕИИ `/customers/warranty-periods/`-ро месанҷад: агар компонент
// ба роҳи дигар равад, `createTestPortalHttp` хатои ошкоро мепартояд.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import { customersText } from "../../../features/customers/shared/labels";
import {
  ROUTES,
  makeCustomer,
  makePortalClient,
  makePropertyLink,
  makeWarrantyPeriod,
  makeWarrantyRequest,
  paginated,
  type RouteHandler,
  type TestCustomerPortalHttp,
} from "../../../features/customers/shared/__tests__/_support";
import CustomerDetailPage from "../[customerId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const ct = (key: string): string => customersText("tg", key);

/** Иҷозати пурра: хондани алоқаҳо (`manage`) + сохтани давра. */
const FULL = ["customers.view", "customers.manage", "customers.manage_warranty"];

const BASE_HANDLERS: Record<string, RouteHandler> = {
  [ROUTES.customer("cus-1")]: () => makeCustomer(),
  [ROUTES.properties("cus-1")]: () => paginated([makePropertyLink()]),
  [ROUTES.warrantyPeriods]: () => paginated([makeWarrantyPeriod()]),
  [ROUTES.warrantyRequests]: () => paginated([makeWarrantyRequest()]),
};

function setup(
  options: { permissions?: readonly string[]; handlers?: Record<string, RouteHandler> } = {}
): TestCustomerPortalHttp {
  const { client, http } = makePortalClient({ ...BASE_HANDLERS, ...options.handlers });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? FULL,
  });
  return http;
}

beforeEach(() => {
  auth.state = null;
  resetNavigation("/customers/cus-1?tab=warranty");
  setTestParams({ customerId: "cus-1" });
});

describe("таби кафолат", () => {
  it("давраҳои сервер render мешаванд ва бо `?property=` пурсида мешаванд", async () => {
    const http = setup();
    renderWithLocale(<CustomerDetailPage />);

    // Навъи давра аз луғати УМУМИИ `customerPortal.warranty.type.*` меояд.
    expect(
      await screen.findByText(ct("customerPortal.warranty.type.structure"))
    ).toBeInTheDocument();
    expect(screen.getByText("2031-08-01")).toBeInTheDocument();
    // Нишонаи «амал мекунад» дар браузер ҳисоб мешавад (сервер `is_active`
    // барои корманд намефиристад).
    expect(screen.getByText(ct("customers.warranty.state.active"))).toBeInTheDocument();

    // Даъво низ дар ҳамон таб дида мешавад.
    expect(screen.getByText("WRQ-000001")).toBeInTheDocument();

    // Давраҳо маҳз бо ID-и АЛОҚАи объект филтр мешаванд, на бо ID-и муштарӣ.
    expect(http.last(ROUTES.warrantyPeriods)?.params).toMatchObject({ property: "lnk-1" });
    // Даъвоҳо баръакс филтри `customer` доранд.
    expect(http.last(ROUTES.warrantyRequests)?.params).toMatchObject({ customer: "cus-1" });
  });

  it("рӯйхати холӣ матни ХОСИ доменро медиҳад, на матни умумӣ", async () => {
    setup({
      handlers: {
        [ROUTES.warrantyPeriods]: () => paginated([]),
        [ROUTES.warrantyRequests]: () => paginated([]),
      },
    });
    renderWithLocale(<CustomerDetailPage />);

    expect(
      await screen.findByText(ct("customers.warranty.periods.empty"))
    ).toBeInTheDocument();
    expect(screen.getByText(ct("customers.warranty.periods.emptyHint"))).toBeInTheDocument();
    expect(screen.getByText(ct("customers.warranty.requests.empty"))).toBeInTheDocument();

    // Матни умумии «Ҳанӯз сабте нест» набояд пайдо шавад.
    expect(screen.queryByText(ct("customers.common.empty"))).toBeNull();
  });

  it("бе `customers.manage_warranty` тугмаи сохтани давра нест", async () => {
    setup({ permissions: ["customers.view", "customers.manage"] });
    renderWithLocale(<CustomerDetailPage />);

    expect(
      await screen.findByText(ct("customerPortal.warranty.type.structure"))
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: ct("customers.warranty.create") })).toBeNull();
  });

  it("бе `customers.manage` сабаби набудани давраҳо ОШКОРО навишта мешавад", async () => {
    setup({
      permissions: ["customers.view"],
      handlers: { [ROUTES.warrantyRequests]: () => paginated([makeWarrantyRequest()]) },
    });
    renderWithLocale(<CustomerDetailPage />);

    // Даъвоҳо бо `customers.view` кор мекунанд…
    expect(await screen.findByText("WRQ-000001")).toBeInTheDocument();
    // …вале давраҳо ID-и алоқаҳоро талаб мекунанд ва он гейти `manage` дорад.
    expect(screen.getByText(ct("customers.warranty.periods.needLinks"))).toBeInTheDocument();
  });
});
