// Тестҳои саҳифаи рӯйхати бандҳо.
//
// Се самт:
//   1. ҲОЛАТҲО — боркунӣ / сатрҳо / холӣ / хато / дастрасӣ нест;
//   2. МАЪЛУМОТИ НАМОИШӢ аз ҳамон як дархост меояд (ҳеҷ N+1);
//   3. ФИЛТРҲО ҳам ба URL ва ҳам ба параметри ВОҚЕИИ дархост мерасанд.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type { Paginated, ReservationListItem } from "@buildhub/types";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../../../features/crm/shared/hooks";
import ReservationsPage from "../page";
import {
  deferred,
  legacyStubs,
  makeCrmHttp,
  makeReservationListItem,
  paginated,
  type HttpRecorder,
} from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

interface Harness {
  calls: HttpRecorder;
}

function setup(
  respond: () => Promise<Paginated<ReservationListItem>>,
  permissions: readonly string[] = ["reservation.view", "reservation.create_hold"]
): Harness {
  const { crm, calls } = makeCrmHttp({
    getList: (path) => (path === "/reservations/" ? respond() : undefined),
  });
  auth.state = makeAuthState({ client: { crm, ...legacyStubs() }, permissions });
  return { calls };
}

/** Дархостҳои рӯйхати бандҳо (бе луғатҳо). */
function listCalls(calls: HttpRecorder): HttpRecorder["getList"] {
  return calls.getList.filter((call) => call.path === "/reservations/");
}

describe("ReservationsPage — ҳолатҳои рӯйхат", () => {
  beforeEach(() => {
    resetNavigation("/crm/reservations");
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("то ҷавоби сервер скелети боркуниро нишон медиҳад", async () => {
    const pending = deferred<Paginated<ReservationListItem>>();
    setup(() => pending.promise);

    renderWithLocale(<ReservationsPage />);

    expect(await screen.findByRole("table")).toHaveAttribute("aria-busy", "true");

    await act(async () => {
      pending.resolve(paginated([makeReservationListItem()]));
    });

    await waitFor(() => expect(screen.getByRole("table")).not.toHaveAttribute("aria-busy"));
  });

  it("сатрҳоро бо матни намоишии ҳамон дархост нишон медиҳад (бе дархости иловагӣ)", async () => {
    const { calls } = setup(() =>
      Promise.resolve(
        paginated([
          makeReservationListItem({
            id: "r-7",
            reservation_number: "RES-2026-000007",
            contact_name: "Карим Раҳимов",
            unit_number: "101",
            project_name: "Tower A",
            agent_name: "Собир Ализода",
          }),
        ])
      )
    );

    renderWithLocale(<ReservationsPage />);

    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row");
    // 1 сатри сарлавҳа + 1 банд.
    expect(rows).toHaveLength(2);

    const row = rows[1] as HTMLElement;
    expect(within(row).getByRole("link", { name: "RES-2026-000007" })).toHaveAttribute(
      "href",
      "/crm/reservations/r-7"
    );
    expect(within(row).getByRole("link", { name: "Карим Раҳимов" })).toHaveAttribute(
      "href",
      "/crm/contacts/c-1"
    );
    expect(within(row).getByRole("link", { name: "101" })).toHaveAttribute("href", "/units/u-1");
    expect(within(row).getByText("Tower A")).toBeInTheDocument();
    expect(within(row).getByText("Собир Ализода")).toBeInTheDocument();

    // Матни намоишӣ дар ҳамон сатр буд — ягон дархости дуюм ба контакт/объект.
    expect(listCalls(calls)).toHaveLength(1);
    expect(calls.get.filter((call) => call.path.startsWith("/crm/contacts/"))).toHaveLength(0);
  });

  it("ҳолати ҳарфи ҳолатро аз луғати сервер мегирад, на аз коди хом", async () => {
    setup(() => Promise.resolve(paginated([makeReservationListItem({ status: "active" })])));

    renderWithLocale(<ReservationsPage />);

    const table = await screen.findByRole("table");
    // `active` -> матни `/crm/meta/enums/`; коди хом ба ҷадвал намеафтад.
    await waitFor(() => expect(within(table).getByText("Фаъол")).toBeInTheDocument());
    expect(within(table).queryByText("active")).toBeNull();
  });

  it("ҳолати холиро бо тавзеҳ нишон медиҳад", async () => {
    setup(() => Promise.resolve(paginated([])));

    renderWithLocale(<ReservationsPage />);

    expect(await screen.findByText(tg("crm.reservations.emptyTitle"))).toBeInTheDocument();
    expect(screen.getByText(tg("crm.reservations.emptyHint"))).toBeInTheDocument();
  });

  it("бо филтри фаъол матни ДИГАР медиҳад, на «ҳанӯз банд нест»", async () => {
    // *** GAP E ***
    // `CrmEmptyState` сарлавҳаи ОШКОРО (`title`) -ро ҳамеша аз `variant` боло
    // мегузорад. Бинобар ин ҷадвале, ки ТАНҲО АЗ САБАБИ ФИЛТР холӣ мондааст,
    // «ҳанӯз банд нест» менавишт ва корбар фикр мекард, ки маълумот гум
    // шудааст. Дарвозаи дуруст худи саҳифа аст, на компонент — ва маҳз ҳамин
    // ҷо санҷида мешавад.
    setup(() => Promise.resolve(paginated([])));
    resetNavigation("/crm/reservations?status=confirmed");

    renderWithLocale(<ReservationsPage />);

    expect(
      await screen.findByText(tg("crm.reservations.emptyFilteredTitle"))
    ).toBeInTheDocument();
    expect(screen.getByText(tg("crm.reservations.emptyFilteredHint"))).toBeInTheDocument();
    expect(screen.queryByText(tg("crm.reservations.emptyTitle"))).toBeNull();
  });

  it("хатои серверро бо тугмаи такрор нишон медиҳад", async () => {
    const failure = new ApiClientError(500, {
      code: "internal_error",
      message: "boom",
      details: null,
      request_id: "req-1",
    });
    let attempt = 0;
    setup(() => {
      attempt += 1;
      return attempt === 1
        ? Promise.reject(failure)
        : Promise.resolve(paginated([makeReservationListItem()]));
    });

    renderWithLocale(<ReservationsPage />);

    const retry = await screen.findByRole("button", { name: tg("crm.common.retry") });
    await userEvent.click(retry);

    await waitFor(() => expect(attempt).toBe(2));
    expect(await screen.findByText("RES-2026-000001")).toBeInTheDocument();
  });
});

describe("ReservationsPage — иҷозатҳо", () => {
  beforeEach(() => {
    resetNavigation("/crm/reservations");
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("бе `reservation.view` мазмунро намекушояд", async () => {
    setup(() => Promise.resolve(paginated([])), []);

    renderWithLocale(<ReservationsPage />);

    expect(await screen.findByText(tg("crm.permissions.deniedTitle"))).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    // Коди лозимӣ ба маъмур нишон дода мешавад.
    expect(screen.getByText("reservation.view")).toBeInTheDocument();
  });

  it("тугмаи «банди нав» танҳо бо `reservation.create_hold` пайдо мешавад", async () => {
    setup(() => Promise.resolve(paginated([])), ["reservation.view"]);

    renderWithLocale(<ReservationsPage />);

    await screen.findByText(tg("crm.reservations.emptyTitle"));
    expect(screen.queryByRole("link", { name: tg("crm.reservations.newHold") })).toBeNull();
  });

  it("бо иҷозати сохтан истиноди банди навро медиҳад", async () => {
    setup(() => Promise.resolve(paginated([])));

    renderWithLocale(<ReservationsPage />);

    const link = await screen.findByRole("link", { name: tg("crm.reservations.newHold") });
    expect(link).toHaveAttribute("href", "/crm/reservations/new");
  });
});

describe("ReservationsPage — филтрҳо", () => {
  beforeEach(() => {
    resetNavigation("/crm/reservations");
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("филтри ҳолатро ҳам ба URL ва ҳам ба дархост мерасонад", async () => {
    const { calls } = setup(() => Promise.resolve(paginated([makeReservationListItem()])));

    renderWithLocale(<ReservationsPage />);
    await screen.findByRole("table");

    const select = await screen.findByLabelText(tg("crm.reservations.filter.status"));
    await userEvent.selectOptions(select, "confirmed");

    await waitFor(() => expect(currentUrl()).toContain("status=confirmed"));
    await waitFor(() => {
      const last = listCalls(calls).at(-1);
      expect(last?.params).toMatchObject({ status: "confirmed", page: 1 });
    });
  });

  it("филтри марҳила ба параметри boolean-и `active` табдил меёбад", async () => {
    const { calls } = setup(() => Promise.resolve(paginated([makeReservationListItem()])));

    renderWithLocale(<ReservationsPage />);
    await screen.findByRole("table");

    const select = await screen.findByLabelText(tg("crm.reservations.filter.lifecycle"));
    await userEvent.selectOptions(select, "true");

    await waitFor(() => {
      const last = listCalls(calls).at(-1);
      expect(last?.params).toMatchObject({ active: true });
    });

    await userEvent.selectOptions(select, "false");
    await waitFor(() => {
      const last = listCalls(calls).at(-1);
      expect(last?.params).toMatchObject({ active: false });
    });
  });

  it("тартибро аз сарлавҳаи сутун мегирад", async () => {
    const { calls } = setup(() => Promise.resolve(paginated([makeReservationListItem()])));

    renderWithLocale(<ReservationsPage />);
    await screen.findByRole("table");

    await userEvent.click(
      screen.getByRole("button", { name: new RegExp(tg("crm.reservations.column.expiresAt")) })
    );

    await waitFor(() => {
      const last = listCalls(calls).at(-1);
      expect(last?.params).toMatchObject({ ordering: "hold_expires_at" });
    });
  });

  it("филтрҳоро аз URL мехонад — истиноди нусхабардошта кор мекунад", async () => {
    resetNavigation("/crm/reservations?status=expired&active=false");
    const { calls } = setup(() => Promise.resolve(paginated([])));

    renderWithLocale(<ReservationsPage />);

    await waitFor(() => {
      const first = listCalls(calls).at(0);
      expect(first?.params).toMatchObject({ status: "expired", active: false });
    });
  });
});
