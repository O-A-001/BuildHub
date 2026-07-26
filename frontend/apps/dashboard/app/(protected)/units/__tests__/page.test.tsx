// Тестҳои саҳифаи рӯйхати воҳидҳо (`app/(protected)/units/page.tsx`).
//
// Се самти асосӣ:
//  1. МАҲДУДКУНИИ ИҶОЗАТҲО — ҳар амали хатарнок (сохтан, воридот, амалиёти
//     оммавӣ) танҳо бо рамзи мушаххас нишон дода мешавад;
//  2. ҳолатҳои рӯйхат (боркунӣ / сатрҳо / холӣ / хато);
//  3. ФИЛТРҲОИ СЕРВЕРӢ — ҳар филтри нав бояд ба `listUnits` бо КАЛИДИ ДУРУСТИ
//     `UnitFilter` бирасад ва дар URL нигоҳ дошта шавад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import type { Paginated, UnitListFilters, UnitListItem } from "@buildhub/types";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { currentUrl, resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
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
 * Дубли пурраи `client` барои ин саҳифа: ғайр аз `listUnits` он луғатҳои
 * иерархия ва хусусиятҳоро низ мепурсад — агар метод набошад, компонент дар
 * render меафтад, бинобар ин ҳамааш дода мешавад.
 */
function unitsClient(listUnits: ClientStub["listUnits"]): ClientStub {
  return {
    listUnits,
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
  listUnits: ClientStub["listUnits"],
  permissions: readonly string[] = GATED_PERMISSIONS
): void {
  auth.state = makeAuthState({ client: unitsClient(listUnits), permissions });
}

/** Ҳуҷайраҳои як сатри ҷадвал. */
function cells(row: HTMLElement): HTMLElement[] {
  return within(row).getAllByRole("cell");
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
            makeUnitListItem({
              id: "u-1",
              number: "101",
              internal_code: "INT-101",
              rooms: 3,
              total_area: "72.50",
              finishing_type: "turnkey",
              is_featured: true,
              is_public: true,
            }),
            makeUnitListItem({
              id: "u-2",
              number: "102",
              internal_code: "",
              rooms: 2,
              status: "sold",
              finishing_type: "",
              is_featured: false,
              is_public: false,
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

    const first = cells(rows[1] as HTMLElement);
    expect(within(first[1] as HTMLElement).getByRole("link", { name: "101" })).toHaveAttribute(
      "href",
      "/units/u-1"
    );
    expect(first[2]).toHaveTextContent("INT-101");
    expect(first[5]).toHaveTextContent("3");
    expect(first[7]).toHaveTextContent("Калид ба даст");
    expect(first[9]).toHaveTextContent("Дастрас");
    expect(first[10]).toHaveTextContent("Тавсияшуда");
    expect(first[10]).toHaveTextContent("Оммавӣ");
    expect(within(rows[1] as HTMLElement).getByRole("checkbox", { name: "101" })).not.toBeChecked();

    const second = cells(rows[2] as HTMLElement);
    expect(within(second[1] as HTMLElement).getByRole("link", { name: "102" })).toHaveAttribute(
      "href",
      "/units/u-2"
    );
    expect(second[9]).toHaveTextContent("Фурӯхта шуд");
    // Коди дохилии холӣ бо тире иваз мешавад, на бо «null».
    expect(second[2]).toHaveTextContent("—");
    expect(second[7]).toHaveTextContent("—");
    expect(second[10]).toHaveTextContent("—");
  });

  it("never prints a raw enum code in the finishing column", async () => {
    setup(
      vi.fn(() =>
        Promise.resolve(paginated([makeUnitListItem({ finishing_type: "pre_finished" })]))
      )
    );

    renderWithLocale(<UnitsPage />);

    const table = await screen.findByRole("table");
    const row = within(table).getAllByRole("row")[1] as HTMLElement;
    expect(cells(row)[7]).toHaveTextContent("Пеш аз ороиш");
    expect(cells(row)[7]).not.toHaveTextContent("pre_finished");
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

describe("UnitsPage server-side filters", () => {
  beforeEach(() => {
    resetNavigation("/units");
  });

  afterEach(() => {
    auth.state = null;
  });

  /** Охирин маҷмӯи филтрҳое, ки ба API рафт. */
  function lastFilters(listUnits: ReturnType<typeof vi.fn>): UnitListFilters {
    const calls = listUnits.mock.calls;
    return calls[calls.length - 1]?.[0] as UnitListFilters;
  }

  async function renderList() {
    const listUnits = vi.fn(() => Promise.resolve(paginated([makeUnitListItem()])));
    setup(listUnits);
    renderWithLocale(<UnitsPage />);
    await screen.findByRole("table");
    return { listUnits, user: userEvent.setup() };
  }

  it("sends only page and page_size when nothing is filtered", async () => {
    const { listUnits } = await renderList();
    expect(lastFilters(listUnits)).toEqual({ page: 1, page_size: 25 });
  });

  it("sends the area range as decimal strings and keeps it in the URL", async () => {
    const { listUnits, user } = await renderList();

    await user.type(screen.getByLabelText("Масоҳат аз"), "45.5");
    await user.type(screen.getByLabelText("Масоҳат то"), "80");

    await waitFor(() => expect(lastFilters(listUnits).max_area).toBe("80"));
    expect(lastFilters(listUnits).min_area).toBe("45.5");
    expect(currentUrl()).toContain("min_area=45.5");
    expect(currentUrl()).toContain("max_area=80");
  });

  it("sends the price range through min_price/max_price", async () => {
    const { listUnits, user } = await renderList();

    await user.type(screen.getByLabelText("Нарх аз"), "100000");
    await user.type(screen.getByLabelText("Нарх то"), "500000");

    await waitFor(() => expect(lastFilters(listUnits).max_price).toBe("500000"));
    expect(lastFilters(listUnits).min_price).toBe("100000");
  });

  it("never sends a non-numeric range value to the API", async () => {
    const { listUnits, user } = await renderList();

    await user.type(screen.getByLabelText("Масоҳат аз"), "abc");

    await waitFor(() => expect(currentUrl()).toContain("min_area=abc"));
    expect(lastFilters(listUnits).min_area).toBeUndefined();
  });

  it("sends the enum filters with their raw backend codes", async () => {
    const { listUnits, user } = await renderList();

    await user.selectOptions(screen.getByLabelText("Ороиш"), "turnkey");
    await user.selectOptions(screen.getByLabelText("Навъи манзара"), "park");

    await waitFor(() => expect(lastFilters(listUnits).view_type).toBe("park"));
    expect(lastFilters(listUnits).finishing_type).toBe("turnkey");
  });

  it("sends is_featured as a real boolean", async () => {
    const { listUnits, user } = await renderList();

    await user.selectOptions(screen.getByLabelText("Тавсияшуда"), "true");

    await waitFor(() => expect(lastFilters(listUnits).is_featured).toBe(true));
    expect(currentUrl()).toContain("is_featured=true");
  });

  it("sends reservation_expired and bedrooms", async () => {
    const { listUnits, user } = await renderList();

    await user.selectOptions(screen.getByLabelText("Мӯҳлати захира гузашт"), "true");
    await user.type(screen.getByLabelText("Хобгоҳҳо"), "2");

    await waitFor(() => expect(lastFilters(listUnits).bedrooms).toBe(2));
    expect(lastFilters(listUnits).reservation_expired).toBe(true);
  });

  it("resets every filter back to the defaults", async () => {
    const { listUnits, user } = await renderList();

    await user.type(screen.getByLabelText("Масоҳат аз"), "45");
    await waitFor(() => expect(lastFilters(listUnits).min_area).toBe("45"));

    await user.click(screen.getByRole("button", { name: "Тоза кардан" }));

    await waitFor(() => expect(lastFilters(listUnits)).toEqual({ page: 1, page_size: 25 }));
    expect(currentUrl()).toBe("/units");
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

describe("UnitsPage out-of-order responses", () => {
  beforeEach(() => {
    resetNavigation("/units");
  });

  afterEach(() => {
    auth.state = null;
  });

  it("keeps the newest result when an older request answers last", async () => {
    // Ин камбудии ВОҚЕӢ буд ва маҳз он job-и `frontend-e2e`-ро мешикаст: агар
    // корбар филтрро зуд гузорад, дархости кӯҳнаи филтрнашуда метавонад ДЕРТАР
    // аз дархости филтршуда ҷавоб диҳад ва ҷадвалро бо маълумоти ба филтр
    // НОМУВОФИҚ пур кунад.
    const first = deferred<Paginated<UnitListItem>>();
    const second = deferred<Paginated<UnitListItem>>();
    const calls: UnitListFilters[] = [];
    const listUnits = vi.fn((filters: UnitListFilters) => {
      calls.push(filters);
      return calls.length === 1 ? first.promise : second.promise;
    });
    setup(listUnits);

    renderWithLocale(<UnitsPage />);
    await waitFor(() => expect(calls).toHaveLength(1));

    // Филтр гузошта мешавад — дархости дуюм оғоз меёбад.
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Масоҳат аз"), "45");
    await waitFor(() => expect(calls.length).toBeGreaterThan(1));

    // Дархости НАВ аввал ҷавоб медиҳад...
    await act(async () => {
      second.resolve(paginated([makeUnitListItem({ number: "NEW-1" })]));
    });
    expect(await screen.findByText("NEW-1")).toBeInTheDocument();

    // ...ва баъд дархости КӮҲНА. Он набояд натиҷаро иваз кунад.
    await act(async () => {
      first.resolve(
        paginated([
          makeUnitListItem({ number: "OLD-1" }),
          makeUnitListItem({ number: "OLD-2" }),
        ])
      );
    });

    expect(screen.getByText("NEW-1")).toBeInTheDocument();
    expect(screen.queryByText("OLD-1")).not.toBeInTheDocument();
    expect(screen.queryByText("OLD-2")).not.toBeInTheDocument();
  });
});
