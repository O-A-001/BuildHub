// Тестҳои `/procurement/comparisons/[rfqId]`: render-и ҷадвали муқоиса бо
// формулаи ШАФФОФ ва баллҳои сервер; award танҳо бо иҷозат.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  makeComparison,
  makeProcurementClient,
  makeQuotation,
  makeRfq,
  paginated,
  type RouteHandler,
  type TestProcurementHttp,
} from "../../../../features/procurement/__tests__/_support";
import ComparisonPage from "../../comparisons/[rfqId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const RFQ = "/procurement/rfqs/rfq-1/";
const COMPARISON = "/procurement/rfqs/rfq-1/comparison/";
const QUOTATIONS = "/procurement/supplier-quotations/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestProcurementHttp {
  const handlers: Record<string, RouteHandler> = {
    [RFQ]: () => makeRfq(),
    [COMPARISON]: () => makeComparison(),
    [QUOTATIONS]: () => paginated([makeQuotation()]),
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
  resetNavigation("/procurement/comparisons/rfq-1");
  setTestParams({ rfqId: "rfq-1" });
  auth.state = null;
});

describe("ҷадвали муқоиса", () => {
  it("формула, номи таъминкунанда, ҷамъ ва балл render мешаванд", async () => {
    setup({});
    renderWithLocale(<ComparisonPage />);

    expect(
      await screen.findByRole("heading", { level: 3, name: "Сохтмонтаъмин" })
    ).toBeInTheDocument();
    // Формулаи шаффоф аз сервер.
    expect(
      screen.getByText("score = 0.5*price + 0.25*delivery + 0.25*rating")
    ).toBeInTheDocument();
    // Балли ниҳоӣ.
    expect(screen.getByText("75.00")).toBeInTheDocument();
    // Ҷамъи нархнома бо асъор — аз сервер.
    expect(
      screen.getByText(`${t("procurement.quotations.field.total")}: 2400.00 TJS`)
    ).toBeInTheDocument();
    // Огоҳии «ҳеҷ auto-award».
    expect(screen.getByText(t("procurement.rfq.comparison.noAutoAward"))).toBeInTheDocument();
  });

  it("бе `procurement.manage` блоки award нест (approve кофӣ НЕСТ — backend manage мехоҳад)", async () => {
    setup({ permissions: ["procurement.view", "procurement.approve"] });
    renderWithLocale(<ComparisonPage />);
    await screen.findByRole("heading", { level: 3, name: "Сохтмонтаъмин" });

    expect(
      screen.queryByRole("button", { name: t("procurement.rfq.action.award") })
    ).toBeNull();
  });

  it("бо `procurement.manage` ва ҳолати иҷозатдодашуда блоки award ҳаст", async () => {
    // `RFQViewSet.required_permissions["award"] = MANAGE_PERMISSION`.
    setup({ permissions: ["procurement.view", "procurement.manage"] });
    renderWithLocale(<ComparisonPage />);
    await screen.findByRole("heading", { level: 3, name: "Сохтмонтаъмин" });

    expect(
      await screen.findByRole("button", { name: t("procurement.rfq.action.award") })
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/rfql-1/)).toBeInTheDocument();
  });
});
