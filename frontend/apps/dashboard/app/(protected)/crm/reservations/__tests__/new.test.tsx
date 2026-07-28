// Тестҳои шакли банди нав.
//
// Се савол:
//   1. оё шакл ҳолат ва нархи ҶОРИИ объектро мегирад ва маҳз версияи онро
//      мефиристад?
//   2. оё submit-и дукарата ЯК дархост медиҳад (такрор = ихтилофи воқеӣ)?
//   3. оё 409-и ихтилоф ба корбар мегӯяд, КАДОМ объект ва ЧАРО?

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type { ContactRef, Paginated, ReservationDetail } from "@buildhub/types";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  routerCalls,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../../../features/crm/shared/hooks";
import NewReservationPage from "../new/page";
import {
  legacyStubs,
  makeContactRef,
  makeCrmHttp,
  makeReservationDetail,
  makeUnitDetail,
  makeUnitListItem,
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

interface SetupOptions {
  permissions?: readonly string[];
  unitRowVersion?: number;
  onPost?: (path: string, body: unknown) => Promise<ReservationDetail>;
}

function setup(options: SetupOptions = {}): { calls: HttpRecorder } {
  const {
    permissions = ["reservation.create_hold"],
    unitRowVersion = 7,
    onPost = () => Promise.resolve(makeReservationDetail({ id: "r-1" })),
  } = options;

  const { crm, calls } = makeCrmHttp({
    getList: (path): Promise<Paginated<ContactRef>> | undefined =>
      path === "/crm/contacts/"
        ? Promise.resolve(paginated([makeContactRef({ id: "c-1", display_name: "Карим Раҳимов" })]))
        : undefined,
    get: (path) => (path === "/crm/contacts/c-1/" ? Promise.resolve(makeContactRef()) : undefined),
    post: (path, body) => onPost(path, body),
  });

  auth.state = makeAuthState({
    client: {
      crm,
      ...legacyStubs({
        listUnits: () =>
          Promise.resolve(paginated([makeUnitListItem({ id: "u-1", number: "101" })])),
        getUnit: () => Promise.resolve(makeUnitDetail({ row_version: unitRowVersion })),
      }),
    },
    permissions,
  });
  return { calls };
}

/** Тамос ва объектро аз рӯйхати ҷустуҷӯ интихоб мекунад. */
async function pickContactAndUnit(): Promise<void> {
  const contactGroup = await screen.findByRole("list", {
    name: tg("crm.reservations.form.contact"),
  });
  await userEvent.click(within(contactGroup).getByRole("button", { name: /Карим Раҳимов/ }));

  const unitGroup = await screen.findByRole("list", { name: tg("crm.reservations.form.unit") });
  await userEvent.click(within(unitGroup).getByRole("button", { name: /101/ }));
}

describe("NewReservationPage — иҷозат", () => {
  beforeEach(() => {
    resetNavigation("/crm/reservations/new");
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("бе `reservation.create_hold` шаклро намекушояд", async () => {
    setup({ permissions: [] });

    renderWithLocale(<NewReservationPage />);

    expect(await screen.findByText(tg("crm.permissions.deniedTitle"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: tg("crm.reservations.form.submit") })).toBeNull();
  });
});

describe("NewReservationPage — интихоб ва маълумоти объект", () => {
  beforeEach(() => {
    resetNavigation("/crm/reservations/new");
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("баъди интихоби объект ҳолат ва нархи ҶОРИИ онро бор мекунад", async () => {
    setup();

    renderWithLocale(<NewReservationPage />);
    await pickContactAndUnit();

    const current = await screen.findByTestId("hold-unit-current");
    expect(within(current).getByText(translate("tg", "status.available"))).toBeInTheDocument();
    expect(within(current).getByText(/450\s?000/)).toBeInTheDocument();
    expect(
      within(current).getByText(tg("crm.reservations.form.unitVersionHelp"))
    ).toBeInTheDocument();
  });

  it("контексти URL-ро мегирад ва тамос/объектро аз нав напурсида пур мекунад", async () => {
    resetNavigation("/crm/reservations/new?unit=u-1&contact=c-1&lead=l-1");
    setup();

    renderWithLocale(<NewReservationPage />);

    // Ҳарду интихоб аллакай пуранд — рӯйхати ҷустуҷӯ намоён нест.
    expect(await screen.findByText("Карим Раҳимов")).toBeInTheDocument();
    expect(await screen.findByTestId("hold-unit-current")).toBeInTheDocument();
    expect(screen.getByText("l-1")).toBeInTheDocument();
  });

  it("вақти тахминии анҷомро аз мӯҳлат ҳисоб мекунад ва тахминӣ буданашро мегӯяд", async () => {
    setup();

    renderWithLocale(<NewReservationPage />);

    const duration = await screen.findByLabelText(tg("crm.reservations.form.duration"));
    // То ворид кардани мӯҳлат — пешфарзи сервер.
    expect(screen.getByTestId("hold-estimated-end")).toHaveTextContent(
      tg("crm.reservations.form.durationServerDefault")
    );

    await userEvent.type(duration, "12");

    await waitFor(() =>
      expect(screen.getByTestId("hold-estimated-end")).not.toHaveTextContent(
        tg("crm.reservations.form.durationServerDefault")
      )
    );
    expect(screen.getByText(tg("crm.reservations.form.endsAtHelp"))).toBeInTheDocument();
  });
});

describe("NewReservationPage — валидатсия ва фиристодан", () => {
  beforeEach(() => {
    resetNavigation("/crm/reservations/new");
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("бе тамос ва объект дархост намефиристад", async () => {
    const { calls } = setup();

    renderWithLocale(<NewReservationPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("crm.reservations.form.submit") })
    );

    expect(
      await screen.findByText(tg("crm.reservations.form.pickContactFirst"))
    ).toBeInTheDocument();
    expect(screen.getByText(tg("crm.reservations.form.pickUnitFirst"))).toBeInTheDocument();
    expect(calls.post).toHaveLength(0);
  });

  it("мӯҳлати нодурустро рад мекунад", async () => {
    const { calls } = setup();

    renderWithLocale(<NewReservationPage />);
    await pickContactAndUnit();

    await userEvent.type(
      await screen.findByLabelText(tg("crm.reservations.form.duration")),
      "0"
    );
    await userEvent.click(
      screen.getByRole("button", { name: tg("crm.reservations.form.submit") })
    );

    expect(await screen.findByText(tg("crm.validation.mustBePositive"))).toBeInTheDocument();
    expect(calls.post).toHaveLength(0);
  });

  it("бандро бо версияи ОБЪЕКТ мефиристад ва ба саҳифаи он мебарад", async () => {
    const { calls } = setup({ unitRowVersion: 9 });

    renderWithLocale(<NewReservationPage />);
    await pickContactAndUnit();

    await userEvent.type(
      await screen.findByLabelText(tg("crm.reservations.form.duration")),
      "12"
    );
    await userEvent.click(
      screen.getByRole("button", { name: tg("crm.reservations.form.submit") })
    );

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/reservations/holds/");
    expect(calls.post[0]?.body).toMatchObject({
      unit: "u-1",
      contact: "c-1",
      duration_hours: 12,
      // Маҳз версияи ОБЪЕКТ, на версияи банд.
      expected_version: 9,
    });

    await waitFor(() =>
      expect(routerCalls().some((call) => call.url === "/crm/reservations/r-1")).toBe(true)
    );
  });

  it("пахши дукарата ЯК дархост медиҳад", async () => {
    let release: (value: ReservationDetail) => void = () => undefined;
    const { calls } = setup({
      onPost: () =>
        new Promise<ReservationDetail>((resolve) => {
          release = resolve;
        }),
    });

    renderWithLocale(<NewReservationPage />);
    await pickContactAndUnit();

    const submit = screen.getByRole("button", { name: tg("crm.reservations.form.submit") });
    await userEvent.click(submit);
    await userEvent.click(submit, { pointerEventsCheck: 0 });

    expect(calls.post).toHaveLength(1);
    release(makeReservationDetail({ id: "r-1" }));
  });
});

describe("NewReservationPage — ихтилофҳо", () => {
  beforeEach(() => {
    resetNavigation("/crm/reservations/new");
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("409 `unit_already_reserved` рақами банди рақиб ва истиноди онро медиҳад", async () => {
    setup({
      onPost: () =>
        Promise.reject(
          new ApiClientError(409, {
            code: "unit_already_reserved",
            message: "банд аст",
            details: {
              unit_id: "u-1",
              reservation_id: "r-99",
              reservation_number: "RES-2026-000099",
              reservation_status: "active",
            },
            request_id: "req-conflict",
          })
        ),
    });

    renderWithLocale(<NewReservationPage />);
    await pickContactAndUnit();
    await userEvent.click(
      screen.getByRole("button", { name: tg("crm.reservations.form.submit") })
    );

    expect(await screen.findByText(tg("crm.reservations.conflict.unitTaken"))).toBeInTheDocument();
    expect(screen.getByTestId("conflict-reservation-number")).toHaveTextContent(
      "RES-2026-000099"
    );
    expect(
      screen.getByRole("link", { name: tg("crm.reservations.conflict.openRival") })
    ).toHaveAttribute("href", "/crm/reservations/r-99");
  });

  it("ихтилофи ҲАМЗАМОН паёми дигар медиҳад — такрор ёрӣ намекунад", async () => {
    setup({
      onPost: () =>
        Promise.reject(
          new ApiClientError(409, {
            code: "unit_already_reserved",
            message: "банд аст",
            details: { reason: "concurrent_hold", constraint: "uq_reservation_active_unit" },
            request_id: "req-race",
          })
        ),
    });

    renderWithLocale(<NewReservationPage />);
    await pickContactAndUnit();
    await userEvent.click(
      screen.getByRole("button", { name: tg("crm.reservations.form.submit") })
    );

    expect(await screen.findByText(tg("crm.reservations.conflict.concurrent"))).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: tg("crm.reservations.conflict.openRival") })
    ).toBeNull();
  });

  it("409 `unit_not_available` ҳолатҳои иҷозатдодашудаи СЕРВЕРро нишон медиҳад", async () => {
    setup({
      onPost: () =>
        Promise.reject(
          new ApiClientError(409, {
            code: "unit_not_available",
            message: "дастрас нест",
            details: {
              unit_id: "u-1",
              status: "sold",
              allowed_statuses: ["available", "draft"],
            },
            request_id: "req-status",
          })
        ),
    });

    renderWithLocale(<NewReservationPage />);
    await pickContactAndUnit();
    await userEvent.click(
      screen.getByRole("button", { name: tg("crm.reservations.form.submit") })
    );

    expect(
      await screen.findByText(tg("crm.reservations.conflict.unitNotAvailable"))
    ).toBeInTheDocument();
    // Ҳолатҳо ҳамчун МАТН нишон дода мешаванд, на ҳамчун коди хом.
    expect(
      screen.getByText(
        `${translate("tg", "status.available")}, ${translate("tg", "status.draft")}`
      )
    ).toBeInTheDocument();
  });

  it("409 `stale_version`-и ОБЪЕКТ диалоги ихтилофро мекушояд", async () => {
    setup({
      onPost: () =>
        Promise.reject(
          new ApiClientError(409, {
            code: "stale_version",
            message: "кӯҳна",
            details: {
              reason: "row_version_mismatch",
              entity_type: "unit",
              entity_id: "u-1",
              expected_version: 7,
              current_version: 9,
            },
            request_id: "req-stale",
          })
        ),
    });

    renderWithLocale(<NewReservationPage />);
    await pickContactAndUnit();
    await userEvent.click(
      screen.getByRole("button", { name: tg("crm.reservations.form.submit") })
    );

    expect(await screen.findByText(tg("crm.errors.stale_version"))).toBeInTheDocument();
    expect(screen.getByText(tg("crm.reservations.conflict.unitStale"))).toBeInTheDocument();
  });
});
