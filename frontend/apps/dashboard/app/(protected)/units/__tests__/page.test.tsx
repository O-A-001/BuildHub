// Тестҳои саҳифаи рӯйхати воҳидҳо (`app/(protected)/units/page.tsx`).
//
// Диққати асосӣ — МАҲДУДКУНИИ ИҶОЗАТҲО: ҳар амали хатарнок (сохтан, воридот,
// амалиёти оммавӣ) танҳо вақте нишон дода мешавад, ки `hasPermission` барои
// рамзи мушаххас `true` бармегардонад. Илова бар ин ҳолатҳои рӯйхат
// (боркунӣ / сатрҳо / холӣ / хато) тафтиш карда мешаванд.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, within } from "@testing-library/react";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import type { Paginated, UnitListItem } from "@buildhub/types";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import {
  deferred,
  makeAuthState,
  makeUnitListItem,
  paginated,
  type ClientStub,
} from "../../../components/__tests__/_harness/stubs";
import UnitsPage from "../page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

/** Рамзҳое, ки саҳифаи рӯйхати воҳидҳо мепурсад. */
const GATED_PERMISSIONS = [
  "unit.create",
  "unit.bulk_create",
  "unit.bulk_update",
  "unit_import.create",
];

/**
 * Дубли пурраи `client` барои ин саҳифа: ғайр аз `units` он луғатҳои иерархия
 * ва хусусиятҳоро низ мепурсад — агар метод набошад, компонент дар render
 * меафтад, бинобар ин ҳамааш дода мешавад.
 */
function unitsClient(units: ClientStub["units"]): ClientStub {
  return {
    units,
    unitFeatureDefinitions: vi.fn(() => Promise.resolve(paginated([]))),
    unitFeatureValues: vi.fn(() => Promise.resolve(paginated([]))),
    projects: vi.fn(() => Promise.resolve(paginated([]))),
    unitTypes: vi.fn(() => Promise.resolve(paginated([]))),
    buildings: vi.fn(() => Promise.resolve(paginated([]))),
    blocks: vi.fn(() => Promise.resolve(paginated([]))),
    entrances: vi.fn(() => Promise.resolve(paginated([]))),
    floors: vi.fn(() => Promise.resolve(paginated([]))),
  };
}

function setup(
  units: ClientStub["units"],
  permissions: readonly string[] = GATED_PERMISSIONS
): void {
  auth.state = makeAuthState({ client: unitsClient(units), permissions });
}

describe("UnitsPage list states", () => {
  beforeEach(() => {
    resetNavigation("/units");
  });

  afterEach(() => {
    auth.state = null;
  });

  it("shows the loading text until the client resolves", async () => {
    const pending = deferred<Paginated<UnitListItem>>();
    setup(vi.fn(() => pending.promise));

    renderWithLocale(<UnitsPage />);

    expect(screen.getByText("Боркунӣ...")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();

    await act(async () => {
      pending.resolve(paginated([makeUnitListItem()]));
    });

    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("renders the rows returned by the client", async () => {
    setup(
      vi.fn(() =>
        Promise.resolve(
          paginated([
            makeUnitListItem({ id: "u-1", number: "101", label: "Corner", rooms: 3 }),
            makeUnitListItem({
              id: "u-2",
              number: "102",
              label: "",
              rooms: 2,
              status: "sold",
            }),
          ])
        )
      )
    );

    renderWithLocale(<UnitsPage />);

    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row");
    // 1 сатри сарлавҳа + 2 воҳид.
    expect(rows).toHaveLength(3);

    const first = within(rows[1] as HTMLElement);
    expect(first.getByRole("link", { name: "101" })).toHaveAttribute("href", "/units/u-1");
    expect(first.getByText("Corner")).toBeInTheDocument();
    expect(first.getByText("Дастрас")).toBeInTheDocument();
    expect(first.getByText("3")).toBeInTheDocument();
    expect(first.getByRole("checkbox", { name: "101" })).not.toBeChecked();

    const second = within(rows[2] as HTMLElement);
    expect(second.getByRole("link", { name: "102" })).toHaveAttribute("href", "/units/u-2");
    expect(second.getByText("Фурӯхта шуд")).toBeInTheDocument();
    // Барчасби холӣ бо тире иваз мешавад.
    expect(second.getByText("—")).toBeInTheDocument();
  });

  it("shows the empty state when the API returns zero results", async () => {
    setup(vi.fn(() => Promise.resolve(paginated([]))));

    renderWithLocale(<UnitsPage />);

    const table = await screen.findByRole("table");
    expect(within(table).getByText("Натиҷа ёфт нашуд")).toBeInTheDocument();
  });

  it("localizes an ApiClientError by its code", async () => {
    setup(
      vi.fn(() =>
        Promise.reject(
          new ApiClientError(403, {
            code: "permission_denied",
            message: "raw backend text",
            details: null,
            request_id: "req-7",
          })
        )
      )
    );

    renderWithLocale(<UnitsPage />);

    expect(await screen.findByText("Иҷозат дода нашуд.")).toBeInTheDocument();
    expect(screen.queryByText("raw backend text")).toBeNull();
  });

  it("falls back to the unknown-error message for a non-API failure", async () => {
    setup(vi.fn(() => Promise.reject(new Error("socket hang up"))));

    renderWithLocale(<UnitsPage />);

    expect(await screen.findByText("Хатои номаълум")).toBeInTheDocument();
  });
});

describe("UnitsPage permission gating", () => {
  beforeEach(() => {
    resetNavigation("/units");
  });

  afterEach(() => {
    auth.state = null;
  });

  const rows = () => vi.fn(() => Promise.resolve(paginated([makeUnitListItem()])));

  it("hides every gated control when no permission is granted", async () => {
    setup(rows(), []);

    renderWithLocale(<UnitsPage />);
    await screen.findByRole("table");

    expect(screen.queryByRole("button", { name: "Воҳиди нав" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Воридот" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Сохтани оммавӣ" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Тағйири оммавӣ" })).toBeNull();

    // Амали бе иҷозат (танҳо хониш) ҳамоно дастрас мемонад.
    expect(screen.getByRole("link", { name: "Ҷадвали шоҳмотӣ" })).toBeInTheDocument();
  });

  it("shows every gated control when all permissions are granted", async () => {
    setup(rows(), GATED_PERMISSIONS);

    renderWithLocale(<UnitsPage />);
    await screen.findByRole("table");

    expect(screen.getByRole("button", { name: "Воҳиди нав" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Воридот" })).toHaveAttribute("href", "/units/import");
    expect(screen.getByRole("link", { name: "Сохтани оммавӣ" })).toHaveAttribute(
      "href",
      "/units/bulk-create"
    );
    expect(screen.getByRole("link", { name: "Тағйири оммавӣ" })).toHaveAttribute(
      "href",
      "/units/bulk-update"
    );
  });

  it("gates each control on its own permission code", async () => {
    setup(rows(), ["unit.create"]);

    renderWithLocale(<UnitsPage />);
    await screen.findByRole("table");

    expect(screen.getByRole("button", { name: "Воҳиди нав" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Воридот" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Сохтани оммавӣ" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Тағйири оммавӣ" })).toBeNull();
  });

  it("asks hasPermission for the exact permission codes", async () => {
    const hasPermission = vi.fn((code: string) => GATED_PERMISSIONS.includes(code));
    auth.state = makeAuthState({ client: unitsClient(rows()), hasPermission });

    renderWithLocale(<UnitsPage />);
    await screen.findByRole("table");

    const asked = hasPermission.mock.calls.map((call) => call[0]);
    for (const code of GATED_PERMISSIONS) expect(asked).toContain(code);
  });
});
