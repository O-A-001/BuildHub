// Тестҳои саҳифаи як банди объект.
//
// Чор саволи асосӣ:
//   1. оё ҳамаи тугмаҳо АЗ СЕРВЕР меоянд (`allowed-actions`)?
//   2. оё мӯҳлат аз рӯи ҳисоби СЕРВЕР қарор дода мешавад, на соати браузер?
//   3. оё ҳар амал `expected_version`-и дурустро мефиристад ва submit-и
//      дукарата рад мешавад?
//   4. оё 409 ва тағйири объект ба корбар фаҳмо мерасанд?

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type {
  Paginated,
  ReservationAllowedActions,
  ReservationDetail,
  ReservationStatusHistoryEntry,
} from "@buildhub/types";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../../../features/crm/shared/hooks";
import ReservationDetailPage from "../[reservationId]/page";
import {
  legacyStubs,
  makeAllowedActions,
  makeContactRef,
  makeCrmHttp,
  makeHistoryEntry,
  makeReservationDetail,
  makeUnitDetail,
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
  reservation?: ReservationDetail | (() => Promise<ReservationDetail>);
  allowed?: ReservationAllowedActions;
  history?: ReservationStatusHistoryEntry[];
  unitRowVersion?: number;
  permissions?: readonly string[];
  onPost?: (path: string, body: unknown) => Promise<ReservationDetail>;
}

function setup(options: SetupOptions = {}): { calls: HttpRecorder } {
  const {
    reservation = makeReservationDetail(),
    allowed = makeAllowedActions(),
    history = [makeHistoryEntry()],
    unitRowVersion = 7,
    permissions = ["reservation.view"],
    onPost,
  } = options;

  const readReservation = (): Promise<ReservationDetail> =>
    typeof reservation === "function" ? reservation() : Promise.resolve(reservation);

  const { crm, calls } = makeCrmHttp({
    get: (path) => {
      if (path === "/reservations/r-1/") return readReservation();
      if (path === "/reservations/r-1/allowed-actions/") return Promise.resolve(allowed);
      if (path === "/crm/contacts/c-1/") return Promise.resolve(makeContactRef());
      return undefined;
    },
    getList: (path): Promise<Paginated<ReservationStatusHistoryEntry>> | undefined =>
      path === "/reservations/r-1/history/" ? Promise.resolve(paginated(history)) : undefined,
    post: (path, body) =>
      onPost === undefined
        ? Promise.resolve(makeReservationDetail({ status: "confirmed", row_version: 4 }))
        : onPost(path, body),
  });

  auth.state = makeAuthState({
    client: {
      crm,
      ...legacyStubs({ getUnit: () => Promise.resolve(makeUnitDetail({ row_version: unitRowVersion })) }),
    },
    permissions,
  });
  return { calls };
}

/** Диалоги кушода — тугмаҳои он бо тугмаҳои панел ҳамном мешаванд. */
function dialog(): HTMLElement {
  return screen.getByRole("dialog");
}

describe("ReservationDetailPage — намоиш", () => {
  beforeEach(() => {
    resetNavigation("/crm/reservations/r-1");
    setTestParams({ reservationId: "r-1" });
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("рақам, ҳолат ва нархи қайдшударо нишон медиҳад", async () => {
    setup();

    renderWithLocale(<ReservationDetailPage />);

    expect(await screen.findByRole("heading", { name: "RES-2026-000001" })).toBeInTheDocument();
    // Ҳолат аз луғати сервер, на коди хом.
    expect(await screen.findByText("Фаъол")).toBeInTheDocument();
    expect(screen.getByText(tg("crm.reservations.note.priceSnapshotExplained"))).toBeInTheDocument();
    // Пешпардохт дар Phase 3 танҳо иттилоотист — ин бояд ошкоро гуфта шавад.
    expect(screen.getAllByText(tg("crm.reservations.note.depositInfoOnly")).length).toBeGreaterThan(
      0
    );
  });

  it("номи муштариро аз дархости алоҳида мегирад (serializer онро надорад)", async () => {
    setup();

    renderWithLocale(<ReservationDetailPage />);

    const link = await screen.findByRole("link", { name: "Карим Раҳимов" });
    expect(link).toHaveAttribute("href", "/crm/contacts/c-1");
  });

  it("таърихи ҳолатро нишон медиҳад", async () => {
    setup({
      history: [makeHistoryEntry({ id: "h-9", to_status: "active", reason: "Дархости муштарӣ" })],
    });

    renderWithLocale(<ReservationDetailPage />);

    expect(await screen.findByText("Дархости муштарӣ")).toBeInTheDocument();
  });

  it("бе `reservation.view` мазмунро намекушояд", async () => {
    setup({ permissions: [] });

    renderWithLocale(<ReservationDetailPage />);

    expect(await screen.findByText(tg("crm.permissions.deniedTitle"))).toBeInTheDocument();
  });

  it("барои 404 ҳолати «ёфт нашуд»-ро нишон медиҳад", async () => {
    setup({
      reservation: () =>
        Promise.reject(
          new ApiClientError(404, {
            code: "not_found",
            message: "нест",
            details: null,
            request_id: "req-404",
          })
        ),
    });

    renderWithLocale(<ReservationDetailPage />);

    expect(await screen.findByText(tg("crm.common.notFoundTitle"))).toBeInTheDocument();
  });
});

describe("ReservationDetailPage — мӯҳлат", () => {
  beforeEach(() => {
    resetNavigation("/crm/reservations/r-1");
    setTestParams({ reservationId: "r-1" });
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("ҳисоби СЕРВЕРро бартар медонад, ҳатто агар соати браузер вақт нишон диҳад", async () => {
    // Мӯҳлат дар ОЯНДАИ дур аст — соати браузер мегӯяд «вақт ҳаст».
    // Сервер бошад мегӯяд `is_expired: true`. Ғолиб — сервер.
    setup({
      reservation: makeReservationDetail({ hold_expires_at: "2099-01-01T00:00:00Z" }),
      allowed: makeAllowedActions({
        hold_expires_at: "2099-01-01T00:00:00Z",
        is_expired: true,
        actions: ["view", "extend"],
      }),
    });

    renderWithLocale(<ReservationDetailPage />);

    const countdown = await screen.findByTestId("reservation-countdown");
    await waitFor(() =>
      expect(within(countdown).getAllByText(tg("crm.reservations.countdown.expired")).length)
        .toBeGreaterThan(0)
    );
    expect(within(countdown).queryByTestId("reservation-countdown-value")).toBeNull();
  });

  it("бе мӯҳлат матни «муайян нашудааст»-ро нишон медиҳад", async () => {
    setup({
      reservation: makeReservationDetail({ hold_expires_at: null }),
      allowed: makeAllowedActions({ hold_expires_at: null, is_expired: false }),
    });

    renderWithLocale(<ReservationDetailPage />);

    expect(await screen.findByText(tg("crm.reservations.countdown.none"))).toBeInTheDocument();
  });

  it("вақти боқимондаро ҳамчун ТАХМИНӢ нишон медиҳад", async () => {
    setup({
      reservation: makeReservationDetail({ hold_expires_at: "2099-01-01T00:00:00Z" }),
      allowed: makeAllowedActions({ hold_expires_at: "2099-01-01T00:00:00Z", is_expired: false }),
    });

    renderWithLocale(<ReservationDetailPage />);

    expect(await screen.findByTestId("reservation-countdown-value")).toBeInTheDocument();
    expect(
      screen.getByText(tg("crm.reservations.countdown.approximate"))
    ).toBeInTheDocument();
  });
});

describe("ReservationDetailPage — амалҳо", () => {
  beforeEach(() => {
    resetNavigation("/crm/reservations/r-1");
    setTestParams({ reservationId: "r-1" });
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("танҳо амалҳои иҷозатдодашударо нишон медиҳад", async () => {
    setup({ allowed: makeAllowedActions({ actions: ["view", "cancel"] }) });

    renderWithLocale(<ReservationDetailPage />);

    expect(
      await screen.findByRole("button", { name: tg("crm.reservations.action.cancel") })
    ).toBeEnabled();
    expect(
      screen.queryByRole("button", { name: tg("crm.reservations.action.confirm") })
    ).toBeNull();
    expect(screen.queryByRole("button", { name: tg("crm.reservations.action.extend") })).toBeNull();
  });

  it("вақте сервер ҳеҷ амалро иҷозат намедиҳад, инро ошкоро мегӯяд", async () => {
    setup({ allowed: makeAllowedActions({ actions: [], allowed_actions: [] }) });

    renderWithLocale(<ReservationDetailPage />);

    expect(
      await screen.findByText(tg("crm.permissions.actionUnavailable"))
    ).toBeInTheDocument();
  });

  it("тасдиқ версияи БАНД ва версияи ОБЪЕКТро мефиристад", async () => {
    const { calls } = setup({
      allowed: makeAllowedActions({ row_version: 5 }),
      unitRowVersion: 11,
    });

    renderWithLocale(<ReservationDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("crm.reservations.action.confirm") })
    );
    await userEvent.click(
      within(dialog()).getByRole("button", { name: tg("crm.reservations.action.confirm") })
    );

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/reservations/r-1/confirm/");
    expect(calls.post[0]?.body).toMatchObject({
      expected_version: 5,
      expected_unit_version: 11,
    });
  });

  it("«Сохтани шартнома» танҳо вақте пайдо мешавад, ки сервер онро иҷозат диҳад", async () => {
    // *** P0-1 ***
    // Пеш аз ислоҳ пас аз `confirm` рӯйхати сервер `["view","cancel","release"]`
    // буд ва ҳеҷ роҳи расмии «банд -> шартнома» вуҷуд надошт: корманд
    // шартномаро ДАСТӢ месохт ва воҳид, нарх ва муштариро аз нав ворид мекард.
    setup();

    renderWithLocale(<ReservationDetailPage />);

    await screen.findByRole("button", { name: tg("crm.reservations.action.confirm") });
    expect(
      screen.queryByRole("button", { name: tg("crm.reservations.action.convert") })
    ).not.toBeInTheDocument();
  });

  it("табдил ба шартнома роҳи худро мезанад ва ҳеҷ маълумотро такрор намепурсад", async () => {
    const { calls } = setup({
      allowed: makeAllowedActions({
        status: "confirmed",
        row_version: 9,
        is_active_hold: true,
        actions: ["view", "convert_to_contract", "cancel", "release"],
        allowed_actions: [
          { action: "view", requires_reason: false, required_permission: "reservation.view" },
          {
            action: "convert_to_contract",
            requires_reason: false,
            required_permission: "customers.manage_contracts",
          },
          { action: "cancel", requires_reason: true, required_permission: "reservation.cancel" },
          { action: "release", requires_reason: true, required_permission: "reservation.release" },
        ],
      }),
      onPost: (_path, _body) =>
        Promise.resolve({
          reservation: makeReservationDetail({
            status: "converted_to_contract",
            row_version: 10,
          }),
          contract_id: "ct-1",
          contract_number: "CSC-2026-000001",
          contract_status: "draft",
          customer_id: "cu-1",
          customer_property_id: "cp-1",
        } as unknown as ReservationDetail),
    });

    renderWithLocale(<ReservationDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("crm.reservations.action.convert") })
    );
    await userEvent.click(
      within(dialog()).getByRole("button", { name: tg("crm.reservations.action.convert") })
    );

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/reservations/r-1/convert-to-contract/");
    // ТАНҲО версия меравад: нарх, асъор ва муштарӣ дар худи банд ҳастанд.
    expect(calls.post[0]?.body).toEqual({ expected_version: 9 });
  });

  it("бе профили муштарӣ роҳи ҳалро пешниҳод карда, пас аз сохтан такрор мекунад", async () => {
    // РЕГРЕСС (чени зинда): 404 `customer_not_found` пештар ҳамчун «Сатр ёфт
    // нашуд»-и умумӣ нишон дода мешуд ва корбар дар бунбаст мемонд — UI ҳеҷ
    // роҳи сохтани профили муштарӣ надошт.
    let converts = 0;
    setup({
      allowed: makeAllowedActions({
        status: "confirmed",
        row_version: 9,
        is_active_hold: true,
        actions: ["view", "convert_to_contract"],
        allowed_actions: [
          { action: "view", requires_reason: false, required_permission: "reservation.view" },
          {
            action: "convert_to_contract",
            requires_reason: false,
            required_permission: "customers.manage_contracts",
          },
        ],
      }),
      onPost: (path) => {
        if (path !== "/reservations/r-1/convert-to-contract/") {
          return Promise.resolve(makeReservationDetail());
        }
        converts += 1;
        if (converts === 1) {
          return Promise.reject(
            new ApiClientError(404, {
              code: "customer_not_found",
              message: "Барои контакти ин банд профили муштарӣ вуҷуд надорад.",
              details: { contact_id: "c-1" },
              request_id: "req-404",
            })
          );
        }
        return Promise.resolve({
          reservation: makeReservationDetail({ status: "converted_to_contract", row_version: 10 }),
        } as unknown as ReservationDetail);
      },
    });
    const created: unknown[] = [];
    (auth.state!.client as unknown as Record<string, unknown>).customerPortal = {
      staff: {
        customers: {
          create: (body: unknown) => {
            created.push(body);
            return Promise.resolve({ id: "cu-1" });
          },
        },
      },
    };

    renderWithLocale(<ReservationDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("crm.reservations.action.convert") })
    );
    await userEvent.click(
      within(dialog()).getByRole("button", { name: tg("crm.reservations.action.convert") })
    );

    // Паёми АНИҚ, на «Сатр ёфт нашуд».
    expect(
      await within(dialog()).findByText(tg("crm.errors.customer_not_found"))
    ).toBeInTheDocument();
    // Роҳи ҳал дар ҷояш: профил сохта, табдил худкор такрор мешавад.
    await userEvent.click(within(dialog()).getByTestId("crm-reservation-create-customer"));
    await waitFor(() => expect(converts).toBe(2));
    expect(created).toEqual([{ contact: "c-1" }]);
  });

  it("бекоркунӣ бе сабаб намегузарад — сервер дархост намегирад", async () => {
    const { calls } = setup();

    renderWithLocale(<ReservationDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("crm.reservations.action.cancel") })
    );
    await userEvent.click(
      within(dialog()).getByRole("button", { name: tg("crm.reservations.action.cancel") })
    );

    expect(await screen.findByText(tg("crm.validation.reasonRequired"))).toBeInTheDocument();
    expect(calls.post).toHaveLength(0);
  });

  it("бекоркунӣ бо сабаб онро ба сервер мерасонад", async () => {
    const { calls } = setup();

    renderWithLocale(<ReservationDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("crm.reservations.action.cancel") })
    );
    const box = dialog();
    await userEvent.type(
      within(box).getByLabelText(new RegExp(tg("crm.reservations.dialog.reason"))),
      "Муштарӣ рад кард"
    );
    await userEvent.click(
      within(box).getByRole("button", { name: tg("crm.reservations.action.cancel") })
    );

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/reservations/r-1/cancel/");
    expect(calls.post[0]?.body).toMatchObject({
      expected_version: 3,
      reason: "Муштарӣ рад кард",
    });
  });

  it("озодкунӣ низ сабабро талаб мекунад ва роҳи худро дорад", async () => {
    const { calls } = setup();

    renderWithLocale(<ReservationDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("crm.reservations.action.release") })
    );
    const box = dialog();
    await userEvent.type(
      within(box).getByLabelText(new RegExp(tg("crm.reservations.dialog.reason"))),
      "Объект ба муштарии дигар"
    );
    await userEvent.click(
      within(box).getByRole("button", { name: tg("crm.reservations.action.release") })
    );

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/reservations/r-1/release/");
  });

  it("дарозкунӣ соатҳои иловагиро мефиристад ва рақами нодурустро рад мекунад", async () => {
    const { calls } = setup();

    renderWithLocale(<ReservationDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("crm.reservations.action.extend") })
    );
    const box = dialog();
    const confirmButton = within(box).getByRole("button", {
      name: tg("crm.reservations.action.extend"),
    });

    // Бе рақам — дархост намеравад.
    await userEvent.click(confirmButton);
    expect(await screen.findByText(tg("crm.validation.mustBePositive"))).toBeInTheDocument();
    expect(calls.post).toHaveLength(0);

    await userEvent.type(
      within(box).getByLabelText(new RegExp(tg("crm.reservations.dialog.extendHours"))),
      "6"
    );
    await userEvent.click(confirmButton);

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/reservations/r-1/extend/");
    expect(calls.post[0]?.body).toMatchObject({ hours: 6, expected_version: 3 });
  });

  it("пахши дукаратаи тасдиқ ЯК дархост медиҳад", async () => {
    let resolvePost: (value: ReservationDetail) => void = () => undefined;
    const { calls } = setup({
      onPost: () =>
        new Promise<ReservationDetail>((resolve) => {
          resolvePost = resolve;
        }),
    });

    renderWithLocale(<ReservationDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("crm.reservations.action.confirm") })
    );
    const button = within(dialog()).getByRole("button", {
      name: tg("crm.reservations.action.confirm"),
    });

    await userEvent.click(button);
    // Тугма фавран баста мешавад; пахши дуюм ба ҳар ҳол кӯшиш карда мешавад.
    await userEvent.click(button, { pointerEventsCheck: 0 });

    expect(calls.post).toHaveLength(1);
    resolvePost(makeReservationDetail({ status: "confirmed", row_version: 4 }));
  });
});

describe("ReservationDetailPage — ихтилофҳо", () => {
  beforeEach(() => {
    resetNavigation("/crm/reservations/r-1");
    setTestParams({ reservationId: "r-1" });
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("409 `stale_version` диалоги ихтилофи версияро мекушояд", async () => {
    setup({
      onPost: () =>
        Promise.reject(
          new ApiClientError(409, {
            code: "stale_version",
            message: "кӯҳна",
            details: {
              reason: "row_version_mismatch",
              entity_type: "reservation",
              entity_id: "r-1",
            },
            request_id: "req-409",
          })
        ),
    });

    renderWithLocale(<ReservationDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("crm.reservations.action.confirm") })
    );
    await userEvent.click(
      within(dialog()).getByRole("button", { name: tg("crm.reservations.action.confirm") })
    );

    expect(await screen.findByText(tg("crm.errors.stale_version"))).toBeInTheDocument();
  });

  it("409 `reservation_conflict` бо ҳадди мӯҳлат рақами СЕРВЕРро нишон медиҳад", async () => {
    setup({
      onPost: () =>
        Promise.reject(
          new ApiClientError(409, {
            code: "reservation_conflict",
            message: "аз ҳад",
            details: {
              reason: "max_hold_exceeded",
              max_hours: 72,
              requested_total_hours: 96.5,
              hold_started_at: "2026-07-28T08:00:00Z",
            },
            request_id: "req-max",
          })
        ),
    });

    renderWithLocale(<ReservationDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: tg("crm.reservations.action.extend") })
    );
    const box = dialog();
    await userEvent.type(
      within(box).getByLabelText(new RegExp(tg("crm.reservations.dialog.extendHours"))),
      "48"
    );
    await userEvent.click(
      within(box).getByRole("button", { name: tg("crm.reservations.action.extend") })
    );

    expect(await screen.findByText(tg("crm.reservations.conflict.maxHold"))).toBeInTheDocument();
    expect(screen.getByText("72")).toBeInTheDocument();
  });

  it("тағйири объект пас аз банд огоҳии намоён медиҳад", async () => {
    setup({
      // Snapshot версияи 7-ро нигоҳ доштааст, объект акнун 9 аст.
      unitRowVersion: 9,
    });

    renderWithLocale(<ReservationDetailPage />);

    expect(await screen.findByTestId("unit-changed-warning")).toHaveTextContent(
      tg("crm.reservations.note.unitChangedSinceHold")
    );
  });

  it("объекти тағйирнаёфта огоҳӣ намедиҳад", async () => {
    setup({ unitRowVersion: 7 });

    renderWithLocale(<ReservationDetailPage />);

    await screen.findByRole("heading", { name: "RES-2026-000001" });
    // Мунтазири он ки маълумоти объект низ ҳозир шавад — вагарна набудани
    // огоҳӣ метавонист танҳо маънои «ҳанӯз бор нашуд»-ро дошта бошад.
    await waitFor(() =>
      expect(screen.getByText(translate("tg", "status.available"))).toBeInTheDocument()
    );
    expect(screen.queryByTestId("unit-changed-warning")).toBeNull();
  });
});
