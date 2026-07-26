// Тестҳои саҳифаи «Тағйири нарх»
// (`app/(protected)/units/[unitId]/pricing/page.tsx`).
//
// ФАРЗИЯҲОИ АСОСӢ:
//  * MANBAI ҲАҚИҚАТ — SERVER: пешнамоиш танҳо тахмин аст ва баъди муваффақият
//    қиматҳои нишондодашуда аз ҶАВОБИ server гирифта мешаванд;
//  * `expected_version` ҳамеша мераваду 409 паёми маҳаллисозишуда медиҳад;
//  * `price_locked_until` бе иҷозати `unit.lock_price` умуман фиристода
//    намешавад — майдон ғайрифаъол мешавад;
//  * бе иҷозати `unit.change_price` саҳифа умуман кушода намешавад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import type { Unit, UnitChangePriceBody } from "@buildhub/types";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  routerCalls,
  setTestParams,
} from "../../../components/__tests__/_harness/nextNavigation";
import {
  callArgs,
  makeAuthState,
  makePriceHistory,
  makeUnit,
  paginated,
  type ClientStub,
} from "../../../components/__tests__/_harness/stubs";
import UnitPricingPage from "../[unitId]/pricing/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const UNIT: Unit = makeUnit({
  id: "u-1",
  row_version: 7,
  currency: "TJS",
  base_price: "480000.00",
  price_per_m2: "6620.69",
  pricing_area_type: "total",
  discount_type: "none",
  discount_value: "0.00",
  discount_amount: "0.00",
  final_price: "480000.00",
  current_price: "480000.00",
  price_locked_until: null,
});

function pricingClient(overrides: ClientStub = {}): ClientStub {
  return {
    unit: vi.fn(() => Promise.resolve(UNIT)),
    unitPriceHistory: vi.fn(() => Promise.resolve(paginated([]))),
    changeUnitPrice: vi.fn(() => Promise.resolve(UNIT)),
    ...overrides,
  };
}

async function renderPricing(
  overrides: ClientStub = {},
  permissions: readonly string[] = ["unit.change_price"]
) {
  const client = pricingClient(overrides);
  auth.state = makeAuthState({ client, permissions });
  renderWithLocale(<UnitPricingPage />);
  await screen.findByRole("heading", { name: /Тағйири нарх/ });
  return { client, user: userEvent.setup() };
}

/** Қимати ҷуфти «ном — қимат» дар `DefinitionGrid`. */
function definitionValue(label: string): HTMLElement {
  const key = screen.getAllByText(label, { exact: true })[0] as HTMLElement;
  const value = key.nextElementSibling;
  if (!(value instanceof HTMLElement)) throw new Error(`no value cell for "${label}"`);
  return value;
}

describe("UnitPricingPage — current values and permissions", () => {
  beforeEach(() => {
    resetNavigation("/units/u-1/pricing");
    setTestParams({ unitId: "u-1" });
  });

  afterEach(() => {
    auth.state = null;
  });

  it("refuses to render without the change_price permission", async () => {
    auth.state = makeAuthState({ client: pricingClient(), permissions: [] });
    renderWithLocale(<UnitPricingPage />);

    expect(screen.getByText("Иҷозат дода нашуд.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Нархи асосӣ")).toBeNull();
  });

  it("shows every current pricing value including the expected version", async () => {
    await renderPricing();

    expect(definitionValue("Асъор")).toHaveTextContent("TJS");
    expect(definitionValue("Нарх барои 1 м²")).toHaveTextContent("6");
    expect(definitionValue("Масоҳати нархгузорӣ")).toHaveTextContent("Масоҳати умумӣ");
    expect(definitionValue("Навъи тахфиф")).toHaveTextContent("Бе тахфиф");
    expect(definitionValue("Маблағи тахфиф")).toHaveTextContent("0");
    expect(definitionValue("Нархи ниҳоӣ")).toHaveTextContent("480");
    expect(definitionValue("Нархи ҷорӣ")).toHaveTextContent("480");
    expect(definitionValue("Версияи сабт")).toHaveTextContent("7");
  });

  it("disables the price lock without the unit.lock_price permission", async () => {
    await renderPricing();

    expect(screen.getByLabelText("Нарх қулф то")).toBeDisabled();
    expect(screen.getByText("Барои қулфи нарх иҷозат надоред.")).toBeInTheDocument();
  });

  it("enables the price lock when unit.lock_price is granted", async () => {
    await renderPricing({}, ["unit.change_price", "unit.lock_price"]);

    expect(screen.getByLabelText("Нарх қулф то")).toBeEnabled();
    expect(
      screen.getByText("Барои гузоштани қулф иҷозати 'unit.lock_price' лозим аст.")
    ).toBeInTheDocument();
  });

  it("marks the local preview as an estimate only", async () => {
    await renderPricing();

    expect(
      screen.getByText(
        "Пешнамоиш танҳо тахминист — қимати ниҳоиро сервер ҳисоб мекунад ва баъди нигоҳдорӣ аз ҷавоби он гирифта мешавад."
      )
    ).toBeInTheDocument();
  });
});

describe("UnitPricingPage — submitting a change", () => {
  beforeEach(() => {
    resetNavigation("/units/u-1/pricing");
    setTestParams({ unitId: "u-1" });
  });

  afterEach(() => {
    auth.state = null;
  });

  it("sends the base price with the expected version", async () => {
    const changeUnitPrice = vi.fn(() => Promise.resolve(UNIT));
    const { user } = await renderPricing({ changeUnitPrice });

    await user.type(screen.getByLabelText("Нархи асосӣ"), "500000");
    await user.type(screen.getByLabelText("Сабаб"), "market");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(changeUnitPrice).toHaveBeenCalledTimes(1));
    expect(changeUnitPrice).toHaveBeenCalledWith(
      "u-1",
      { reason: "market", base_price: "500000" },
      7
    );
  });

  it("sends the pricing area type so the server can derive the base price", async () => {
    const changeUnitPrice = vi.fn(() => Promise.resolve(UNIT));
    const { user } = await renderPricing({ changeUnitPrice });

    await user.type(screen.getByLabelText("Нарх барои 1 м²"), "7000");
    await user.selectOptions(screen.getByLabelText("Масоҳати нархгузорӣ"), "weighted");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(changeUnitPrice).toHaveBeenCalledTimes(1));
    const body = callArgs(changeUnitPrice)[1] as UnitChangePriceBody;
    expect(body.price_per_m2).toBe("7000");
    expect(body.pricing_area_type).toBe("weighted");
    expect(body.base_price).toBeUndefined();
  });

  it("sends the discount type and value as a decimal string", async () => {
    const changeUnitPrice = vi.fn(() => Promise.resolve(UNIT));
    const { user } = await renderPricing({ changeUnitPrice });

    await user.selectOptions(screen.getByLabelText("Навъи тахфиф"), "percent");
    await user.type(screen.getByLabelText("Қимати тахфиф"), "7.5");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(changeUnitPrice).toHaveBeenCalledTimes(1));
    const body = callArgs(changeUnitPrice)[1] as UnitChangePriceBody;
    expect(body.discount_type).toBe("percent");
    expect(body.discount_value).toBe("7.5");
    expect(typeof body.discount_value).toBe("string");
  });

  it("sends the price lock as ISO when the permission is granted", async () => {
    const changeUnitPrice = vi.fn(() => Promise.resolve(UNIT));
    const { user } = await renderPricing({ changeUnitPrice }, [
      "unit.change_price",
      "unit.lock_price",
    ]);

    await user.type(screen.getByLabelText("Нарх қулф то"), "2099-01-01T10:00");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(changeUnitPrice).toHaveBeenCalledTimes(1));
    const body = callArgs(changeUnitPrice)[1] as UnitChangePriceBody;
    expect(body.price_locked_until).toMatch(/^2098-12-31T|^2099-01-01T/);
  });

  it("refuses an empty change with a localized validation message", async () => {
    const changeUnitPrice = vi.fn(() => Promise.resolve(UNIT));
    const { user } = await renderPricing({ changeUnitPrice });

    await user.type(screen.getByLabelText("Сабаб"), "typo only");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    expect(changeUnitPrice).not.toHaveBeenCalled();
    expect(screen.getByText("Маълумот нодуруст аст.")).toBeInTheDocument();
  });

  it("refuses a non-numeric price without calling the API", async () => {
    const changeUnitPrice = vi.fn(() => Promise.resolve(UNIT));
    const { user } = await renderPricing({ changeUnitPrice });

    await user.type(screen.getByLabelText("Нархи асосӣ"), "1.2.3");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    expect(changeUnitPrice).not.toHaveBeenCalled();
    expect(screen.getByText("Нарх нодуруст аст.")).toBeInTheDocument();
  });

  it("takes the applied values from the server response, not from the preview", async () => {
    // Server қимати ДИГАР бармегардонад — маҳз ҳамон бояд намоён шавад.
    const applied = makeUnit({
      ...UNIT,
      base_price: "500000.00",
      discount_type: "percent",
      discount_value: "10.00",
      discount_amount: "50000.00",
      final_price: "450000.00",
      current_price: "450000.00",
      row_version: 8,
    });
    const changeUnitPrice = vi.fn(() => Promise.resolve(applied));
    const { user } = await renderPricing({ changeUnitPrice });

    await user.type(screen.getByLabelText("Нархи асосӣ"), "500000");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(changeUnitPrice).toHaveBeenCalledTimes(1));
    // Қиматҳои ҷорӣ аз ҷавоби server навсозӣ шуданд.
    await waitFor(() => expect(definitionValue("Версияи сабт")).toHaveTextContent("8"));
    expect(definitionValue("Маблағи тахфиф")).toHaveTextContent("50");
    expect(definitionValue("Нархи ниҳоӣ")).toHaveTextContent("450");
    // Ва баъди муваффақият ба тафсилот бармегардад.
    expect(routerCalls().some((call) => call.url === "/units/u-1")).toBe(true);
  });

  it("shows a localized conflict message on a 409 and reloads the record", async () => {
    const unit = vi.fn(() => Promise.resolve(UNIT));
    const changeUnitPrice = vi.fn(() =>
      Promise.reject(
        new ApiClientError(409, {
          code: "stale_version",
          message: "Expected version 7, current is 9.",
          details: null,
          request_id: "req-9",
        })
      )
    );
    const { user } = await renderPricing({ unit, changeUnitPrice });
    const loadsBefore = unit.mock.calls.length;

    await user.type(screen.getByLabelText("Нархи асосӣ"), "500000");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    expect(
      await screen.findByText("Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.")
    ).toBeInTheDocument();
    expect(screen.queryByText("Expected version 7, current is 9.")).toBeNull();
    await waitFor(() => expect(unit.mock.calls.length).toBeGreaterThan(loadsBefore));
    // Дар ҳамон саҳифа мемонад.
    expect(routerCalls().some((call) => call.url === "/units/u-1")).toBe(false);
  });
});

describe("UnitPricingPage — price history", () => {
  beforeEach(() => {
    resetNavigation("/units/u-1/pricing");
    setTestParams({ unitId: "u-1" });
  });

  afterEach(() => {
    auth.state = null;
  });

  it("lists the latest price changes with a localized source", async () => {
    await renderPricing({
      unitPriceHistory: vi.fn(() =>
        Promise.resolve(
          paginated([
            makePriceHistory({
              id: "ph-1",
              old_final_price: "430000.00",
              new_final_price: "480000.00",
              source: "market_adjustment",
              reason: "index",
            }),
          ])
        )
      ),
    });

    expect(screen.getByRole("heading", { name: "Тағйироти охирини нарх" })).toBeInTheDocument();
    expect(screen.getByText(/Танзими бозор/)).toBeInTheDocument();
    expect(screen.getByText(/index/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Таърихи нарх" })).toHaveAttribute(
      "href",
      "/units/u-1/history?tab=price"
    );
  });

  it("asks the API for a short history page only", async () => {
    const unitPriceHistory = vi.fn(() => Promise.resolve(paginated([])));
    await renderPricing({ unitPriceHistory });

    expect(unitPriceHistory).toHaveBeenCalledWith("u-1", { page_size: 5 });
  });
});
