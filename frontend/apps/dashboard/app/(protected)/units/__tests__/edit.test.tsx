// Тестҳои саҳифаи таҳрири воҳид
// (`app/(protected)/units/[unitId]/edit/page.tsx`).
//
// ФАРЗИЯҲОИ АСОСӢ:
//  * `expected_version` ҳамеша мераваду ҳангоми 409 паёми маҳаллисозишуда бо
//    ПЕШНИҲОДИ навсозии маълумот нишон дода мешавад;
//  * майдонҳои пул ҳангоми таҳрир ба backend намераванд;
//  * бе иҷозати `unit.update` саҳифа кушода намешавад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import type { Unit, UnitCreateInput } from "@buildhub/types";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  routerCalls,
  setTestParams,
} from "../../../components/__tests__/_harness/nextNavigation";
import {
  callArgs,
  makeAuthState,
  makeBuilding,
  makeProject,
  makeUnit,
  paginated,
  type ClientStub,
} from "../../../components/__tests__/_harness/stubs";
import EditUnitPage from "../[unitId]/edit/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const UNIT: Unit = makeUnit({ id: "u-1", number: "101", row_version: 7, internal_code: "INT-101" });

function editClient(overrides: ClientStub = {}): ClientStub {
  return {
    unit: vi.fn(() => Promise.resolve(UNIT)),
    updateUnit: vi.fn(() => Promise.resolve(UNIT)),
    projects: vi.fn(() => Promise.resolve(paginated([makeProject({ id: "p-1" })]))),
    buildings: vi.fn(() => Promise.resolve(paginated([makeBuilding({ id: "b-1" })]))),
    unitTypes: vi.fn(() => Promise.resolve(paginated([]))),
    blocks: vi.fn(() => Promise.resolve(paginated([]))),
    entrances: vi.fn(() => Promise.resolve(paginated([]))),
    floors: vi.fn(() => Promise.resolve(paginated([]))),
    ...overrides,
  };
}

async function renderEdit(
  overrides: ClientStub = {},
  permissions: readonly string[] = ["unit.update"]
) {
  const client = editClient(overrides);
  auth.state = makeAuthState({ client, permissions });
  renderWithLocale(<EditUnitPage />);
  await screen.findByRole("heading", { name: /Таҳрири объект/ });
  return { client, user: userEvent.setup() };
}

describe("EditUnitPage", () => {
  beforeEach(() => {
    resetNavigation("/units/u-1/edit");
    setTestParams({ unitId: "u-1" });
  });

  afterEach(() => {
    auth.state = null;
  });

  it("refuses to render without the update permission", () => {
    auth.state = makeAuthState({ client: editClient(), permissions: [] });
    renderWithLocale(<EditUnitPage />);

    expect(screen.getByText("Иҷозат дода нашуд.")).toBeInTheDocument();
  });

  it("sends the loaded row_version as the expected version", async () => {
    const updateUnit = vi.fn(() => Promise.resolve(UNIT));
    const { user } = await renderEdit({ updateUnit });

    await user.clear(screen.getByLabelText("Нишона"));
    await user.type(screen.getByLabelText("Нишона"), "Renamed");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(updateUnit).toHaveBeenCalledTimes(1));
    const call = callArgs(updateUnit);
    expect(call[0]).toBe("u-1");
    expect(call[2]).toBe(7);
    const body = call[1] as UnitCreateInput;
    expect(body.label).toBe("Renamed");
    expect(body.internal_code).toBe("INT-101");
    // Майдонҳои пул дар навсозӣ read-only мебошанд.
    expect(body.base_price).toBeUndefined();
    expect(body.currency).toBeUndefined();
  });

  it("navigates back to the detail page after a successful save", async () => {
    const { user } = await renderEdit();

    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(routerCalls().some((call) => call.url === "/units/u-1")).toBe(true));
  });

  it("shows a localized stale-version message and reloads the record on a 409", async () => {
    const unit = vi.fn(() => Promise.resolve(UNIT));
    const updateUnit = vi.fn(() =>
      Promise.reject(
        new ApiClientError(409, {
          code: "stale_version",
          message: "Expected version 7, current is 9.",
          details: null,
          request_id: "req-9",
        })
      )
    );
    const { user } = await renderEdit({ unit, updateUnit });
    const loadsBefore = unit.mock.calls.length;

    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    expect(
      await screen.findByText("Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Маълумот аз нав гирифта шуд. Тағйироти худро аз нав дохил карда, такрор нигоҳ доред.")
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Маълумотро аз нав гирифтан" })).toBeInTheDocument();
    // Матни хоми backend ба корбар намерасад.
    expect(screen.queryByText("Expected version 7, current is 9.")).toBeNull();
    await waitFor(() => expect(unit.mock.calls.length).toBeGreaterThan(loadsBefore));
    // Дар ҳамон саҳифа мемонад.
    expect(routerCalls().some((call) => call.url === "/units/u-1")).toBe(false);
  });

  it("does not offer a reload after a plain validation error", async () => {
    const updateUnit = vi.fn(() =>
      Promise.reject(
        new ApiClientError(400, {
          code: "duplicate_unit",
          message: "already exists",
          details: null,
          request_id: "req-1",
        })
      )
    );
    const { user } = await renderEdit({ updateUnit });

    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    expect(
      await screen.findByText("Объект бо ин рақам аллакай вуҷуд дорад.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Маълумотро аз нав гирифтан" })).toBeNull();
  });
});
