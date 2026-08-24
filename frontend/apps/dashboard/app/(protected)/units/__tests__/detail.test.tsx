// Тестҳои саҳифаи тафсилоти воҳид (`app/(protected)/units/[unitId]/page.tsx`).
//
// ФАРЗИЯҲОИ АСОСӢ:
//  * ҳамаи майдонҳои нави Phase 2 render мешаванд;
//  * коди хоми enum ҲЕҶ ГОҲ намоён намешавад — танҳо label-и луғат;
//  * майдони холӣ/`null` ҳамчун «—» нишон дода мешавад, на `null`/`undefined`;
//  * тағйироти охирини ҳолат ва нарх дар ҳамин саҳифа дида мешаванд.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import type { Unit } from "@buildhub/types";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../components/__tests__/_harness/nextNavigation";
import {
  makeAllowedActions,
  makeAuthState,
  makeBuilding,
  makePriceHistory,
  makeProject,
  makeStatusHistory,
  makeUnit,
  paginated,
  type ClientStub,
} from "../../../components/__tests__/_harness/stubs";
import UnitDetailPage from "../[unitId]/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

function detailClient(unit: Unit, overrides: ClientStub = {}): ClientStub {
  return {
    unit: vi.fn(() => Promise.resolve(unit)),
    allowedActions: vi.fn(() => Promise.resolve(makeAllowedActions({ actions: ["view"] }))),
    unitFeatures: vi.fn(() => Promise.resolve([])),
    unitMedia: vi.fn(() => Promise.resolve(paginated([]))),
    unitDocuments: vi.fn(() => Promise.resolve(paginated([]))),
    unitStatusHistory: vi.fn(() => Promise.resolve(paginated([]))),
    unitPriceHistory: vi.fn(() => Promise.resolve(paginated([]))),
    projects: vi.fn(() => Promise.resolve(paginated([makeProject({ id: "p-1", name: "Tower A" })]))),
    buildings: vi.fn(() =>
      Promise.resolve(paginated([makeBuilding({ id: "b-1", name: "Block A" })]))
    ),
    unitTypes: vi.fn(() => Promise.resolve(paginated([]))),
    blocks: vi.fn(() => Promise.resolve(paginated([]))),
    entrances: vi.fn(() => Promise.resolve(paginated([]))),
    floors: vi.fn(() => Promise.resolve(paginated([]))),
    ...overrides,
  };
}

/** Қимати ҷуфти «ном — қимат» дар `DefinitionGrid`. */
function definitionValue(label: string): HTMLElement {
  const key = screen.getAllByText(label, { exact: true })[0] as HTMLElement;
  const value = key.nextElementSibling;
  if (!(value instanceof HTMLElement)) throw new Error(`no value cell for "${label}"`);
  return value;
}

async function renderDetail(unit: Unit, overrides: ClientStub = {}): Promise<void> {
  auth.state = makeAuthState({ client: detailClient(unit, overrides), permissions: [] });
  renderWithLocale(<UnitDetailPage />);
  await screen.findByRole("heading", { name: new RegExp(unit.number) });
}

describe("UnitDetailPage — Phase-2 fields", () => {
  beforeEach(() => {
    resetNavigation("/units/u-1");
    setTestParams({ unitId: "u-1" });
  });

  afterEach(() => {
    auth.state = null;
  });

  it("renders identity, hierarchy, geometry, attributes, pricing and availability", async () => {
    await renderDetail(
      makeUnit({
        internal_code: "INT-101",
        cadastral_number: "77-01-02",
        external_reference: "CRM-9",
        terrace_area: "3.25",
        commercial_area: "10.00",
        land_area: "120.00",
        availability_date: "2027-03-01",
        reservation_expires_at: "2099-03-01T12:00:00Z",
        price_note: "campaign",
        sales_note: "corner unit",
      })
    );

    for (const title of [
      "Шиносоӣ",
      "Иерархия",
      "Масоҳатҳо",
      "Хусусиятҳои асосӣ",
      "Нархгузорӣ",
      "Фурӯш",
      "Дастрасӣ ва бронь",
      "Маълумоти системавӣ",
    ]) {
      expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    }

    expect(definitionValue("Коди дохилӣ")).toHaveTextContent("INT-101");
    expect(definitionValue("Рақами кадастрӣ")).toHaveTextContent("77-01-02");
    expect(definitionValue("Истиноди берунӣ")).toHaveTextContent("CRM-9");
    expect(definitionValue("Масоҳати террас (м²)")).toHaveTextContent("3");
    expect(definitionValue("Масоҳати замин (м²)")).toHaveTextContent("120");
    expect(definitionValue("Эзоҳи нарх")).toHaveTextContent("campaign");
    expect(definitionValue("Эзоҳи фурӯш")).toHaveTextContent("corner unit");
    expect(definitionValue("Санаи дастрасӣ")).toHaveTextContent("2027");
    expect(definitionValue("Мӯҳлати захира")).toHaveTextContent("2099");
  });

  it("labels every enum through the dictionary and never shows the raw code", async () => {
    await renderDetail(
      makeUnit({
        finishing_type: "pre_finished",
        condition: "needs_repair",
        view_type: "mountain",
        discount_type: "percent",
        pricing_area_type: "weighted",
        status: "reserved",
      })
    );

    expect(definitionValue("Ороиш")).toHaveTextContent("Пеш аз ороиш");
    expect(definitionValue("Ҳолати техникӣ")).toHaveTextContent("Таъмир лозим");
    expect(definitionValue("Навъи манзара")).toHaveTextContent("Ба кӯҳ");
    expect(definitionValue("Навъи тахфиф")).toHaveTextContent("Фоизӣ");
    expect(definitionValue("Масоҳати нархгузорӣ")).toHaveTextContent("Масоҳати вазндор");

    for (const code of ["pre_finished", "needs_repair", "mountain", "percent", "weighted"]) {
      expect(screen.queryByText(code)).toBeNull();
    }
  });

  it("prints a dash for empty values instead of null or undefined", async () => {
    await renderDetail(
      makeUnit({
        cadastral_number: "",
        external_reference: "",
        terrace_area: null,
        land_area: null,
        availability_date: null,
        reservation_expires_at: null,
        price_note: "",
        sales_note: "",
        blocked_reason: "",
      })
    );

    for (const label of [
      "Рақами кадастрӣ",
      "Истиноди берунӣ",
      "Масоҳати террас (м²)",
      "Масоҳати замин (м²)",
      "Санаи дастрасӣ",
      "Мӯҳлати захира",
      "Эзоҳи нарх",
      "Эзоҳи фурӯш",
      "Сабаби бастан",
    ]) {
      expect(definitionValue(label)).toHaveTextContent("—");
    }
    expect(screen.queryByText("null")).toBeNull();
    expect(screen.queryByText("undefined")).toBeNull();
  });

  it("warns when the reservation deadline is already in the past", async () => {
    await renderDetail(makeUnit({ reservation_expires_at: "2020-01-01T10:00:00Z" }));

    expect(screen.getByText("Мӯҳлати захира гузаштааст")).toBeInTheDocument();
  });

  it("does not warn when the reservation deadline is still in the future", async () => {
    await renderDetail(makeUnit({ reservation_expires_at: "2099-01-01T10:00:00Z" }));

    expect(screen.queryByText("Мӯҳлати захира гузаштааст")).toBeNull();
  });

  it("shows the boolean attributes as localized yes/no", async () => {
    await renderDetail(makeUnit({ is_featured: true, is_public: false, is_furnished: true }));

    expect(definitionValue("Тавсияшуда")).toHaveTextContent("Ҳа");
    expect(definitionValue("Дар каталоги оммавӣ")).toHaveTextContent("Не");
    expect(definitionValue("Бо мебел")).toHaveTextContent("Ҳа");
  });
});

describe("UnitDetailPage — recent history", () => {
  beforeEach(() => {
    resetNavigation("/units/u-1");
    setTestParams({ unitId: "u-1" });
  });

  afterEach(() => {
    auth.state = null;
  });

  it("shows the last status and price changes with localized enums", async () => {
    await renderDetail(makeUnit(), {
      unitStatusHistory: vi.fn(() =>
        Promise.resolve(
          paginated([
            makeStatusHistory({
              id: "sh-1",
              from_status: "draft",
              to_status: "available",
              source: "manual",
              reason: "ready to sell",
            }),
          ])
        )
      ),
      unitPriceHistory: vi.fn(() =>
        Promise.resolve(
          paginated([
            makePriceHistory({
              id: "ph-1",
              old_final_price: "430000.00",
              new_final_price: "460000.00",
              source: "campaign",
            }),
          ])
        )
      ),
    });

    const statusSection = screen
      .getByRole("heading", { name: "Тағйироти охирини ҳолат" })
      .closest("section") as HTMLElement;
    expect(within(statusSection).getByText(/Лоиҳа/)).toBeInTheDocument();
    expect(within(statusSection).getByText(/Дастрас/)).toBeInTheDocument();
    expect(within(statusSection).getByText(/Дастӣ/)).toBeInTheDocument();
    expect(within(statusSection).getByText(/ready to sell/)).toBeInTheDocument();

    const priceSection = screen
      .getByRole("heading", { name: "Тағйироти охирини нарх" })
      .closest("section") as HTMLElement;
    expect(within(priceSection).getByText(/Кампания/)).toBeInTheDocument();
    expect(within(priceSection).getByRole("link", { name: "Ҳамаи таърих" })).toHaveAttribute(
      "href",
      "/units/u-1/history?tab=price"
    );
  });

  it("asks the API for a short history page only", async () => {
    const unitStatusHistory = vi.fn(() => Promise.resolve(paginated([])));
    const unitPriceHistory = vi.fn(() => Promise.resolve(paginated([])));
    await renderDetail(makeUnit(), { unitStatusHistory, unitPriceHistory });

    expect(unitStatusHistory).toHaveBeenCalledWith("u-1", { page_size: 5 });
    expect(unitPriceHistory).toHaveBeenCalledWith("u-1", { page_size: 5 });
  });

  it("shows the empty state when there is no history yet", async () => {
    await renderDetail(makeUnit());

    const statusSection = screen
      .getByRole("heading", { name: "Тағйироти охирини ҳолат" })
      .closest("section") as HTMLElement;
    expect(within(statusSection).getByText("Маълумот нест")).toBeInTheDocument();
  });
});

describe("UnitDetailPage — истинодҳои модулҳо", () => {
  beforeEach(() => {
    resetNavigation("/units/u-1");
    setTestParams({ unitId: "u-1" });
  });

  afterEach(() => {
    auth.state = null;
    vi.clearAllMocks();
  });

  // Муҳаррири профили оммавии Phase 4.5 ҳамчун route вуҷуд дошт, вале аз
  // интерфейс ба он ҳеҷ роҳ набуд: саҳифаи тафсилот танҳо ба history/media/
  // documents/pricing истинод медод. Ин тест ҳамон истинодро мебандад.
  it("ба муҳаррири профили оммавӣ истинод медиҳад", async () => {
    await renderDetail(makeUnit());

    expect(
      screen.getByRole("link", { name: "Профили оммавии объект" })
    ).toHaveAttribute("href", "/units/u-1/public");
  });
});
