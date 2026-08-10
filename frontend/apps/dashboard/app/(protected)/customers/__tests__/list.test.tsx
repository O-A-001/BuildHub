// Тестҳои реестри муштариён: гейти иҷозат ва маски PII (§37, §46).

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import { customersText } from "../../../features/customers/shared/labels";
import {
  ROUTES,
  makeCustomer,
  makeCustomerSensitive,
  makePortalClient,
  paginated,
  type RouteHandler,
} from "../../../features/customers/shared/__tests__/_support";
import CustomersPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const ct = (key: string): string => customersText("tg", key);

function setup(
  options: { permissions?: readonly string[]; handlers?: Record<string, RouteHandler> } = {}
): void {
  const { client } = makePortalClient({
    [ROUTES.customers]: () => paginated([makeCustomer()]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["customers.view"],
  });
}

beforeEach(() => {
  resetNavigation("/customers");
  auth.state = null;
});

describe("реестри муштариён", () => {
  it("бе `customers.view` саҳифа баста аст", async () => {
    setup({ permissions: [] });
    renderWithLocale(<CustomersPage />);

    expect(await screen.findByText(ct("customers.common.forbidden"))).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    // Гейт рамзи лозимиро ошкоро мегӯяд — корбар медонад, чиро талаб кунад.
    expect(screen.getByText("customers.view")).toBeInTheDocument();
  });

  it("бо `customers.view` рӯйхат render мешавад ва PII МАСКШУДА аст", async () => {
    setup({ permissions: ["customers.view"] });
    renderWithLocale(<CustomersPage />);

    expect(await screen.findByText("CUS-000001")).toBeInTheDocument();
    expect(screen.getByText("Фирӯза Раҳимова")).toBeInTheDocument();

    // Ҳам телефон ва ҳам почта нишонаи НАМОЁНи «Пинҳон» мегиранд.
    expect(screen.getByText("+992•••••6161")).toBeInTheDocument();
    expect(screen.getByText("f•••@example.com")).toBeInTheDocument();
    expect(screen.getAllByText(ct("customers.common.masked"))).toHaveLength(2);
  });

  it("бо `customers.view_sensitive` қимати пурра бе нишонаи «Пинҳон»", async () => {
    setup({
      permissions: ["customers.view", "customers.view_sensitive"],
      handlers: { [ROUTES.customers]: () => paginated([makeCustomerSensitive()]) },
    });
    renderWithLocale(<CustomersPage />);

    expect(await screen.findByText("+992446006161")).toBeInTheDocument();
    expect(screen.getByText("firuza@example.com")).toBeInTheDocument();
    expect(screen.queryByText(ct("customers.common.masked"))).toBeNull();
  });
});
