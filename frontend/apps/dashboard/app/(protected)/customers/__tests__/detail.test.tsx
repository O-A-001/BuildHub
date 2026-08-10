// Тестҳои мизи кории як муштарӣ: гейти `customers.confirm_payments`,
// диалоги ихтилофи версия (409) ва сабаби ҲАТМИИ реструктуризатсия.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import { customersText } from "../../../features/customers/shared/labels";
import {
  ROUTES,
  apiError,
  makeCustomer,
  makeHandover,
  makePayment,
  makePlan,
  makePortalClient,
  makeProof,
  makeReadiness,
  makeScheduleItem,
  makeTimelineRow,
  paginated,
  type RouteHandler,
  type TestCustomerPortalHttp,
} from "../../../features/customers/shared/__tests__/_support";
import CustomerDetailPage from "../[customerId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const ct = (key: string): string => customersText("tg", key);

const BASE_HANDLERS: Record<string, RouteHandler> = {
  [ROUTES.customer("cus-1")]: () => makeCustomer(),
  [ROUTES.payments]: () => paginated([makePayment()]),
  [ROUTES.proofs]: () => paginated([makeProof()]),
  [ROUTES.plans]: () => paginated([makePlan()]),
  [ROUTES.planItems("pln-1")]: () => paginated([makeScheduleItem()]),
};

function setup(
  options: { permissions?: readonly string[]; handlers?: Record<string, RouteHandler> } = {}
): TestCustomerPortalHttp {
  const { client, http } = makePortalClient({ ...BASE_HANDLERS, ...options.handlers });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["customers.view", "customers.manage_payments"],
  });
  return http;
}

// `resetNavigation` сегментҳои динамикиро ҲАМ тоза мекунад, бинобар ин
// `setTestParams` ҲАМЕША пас аз он меояд — вагарна `useParams().customerId`
// холӣ мемонад ва саҳифа дархостро умуман намефиристад.
function goTo(url: string): void {
  resetNavigation(url);
  setTestParams({ customerId: "cus-1" });
}

beforeEach(() => {
  auth.state = null;
});

describe("таби пардохтҳо", () => {
  beforeEach(() => goTo("/customers/cus-1?tab=payments"));

  it("бе `customers.confirm_payments` тугмаи тасдиқ ғайрифаъол аст", async () => {
    setup({ permissions: ["customers.view", "customers.manage_payments"] });
    renderWithLocale(<CustomerDetailPage />);

    await screen.findByText("PAY-000001");
    const confirmButton = screen.getByRole("button", { name: ct("customers.payments.confirm") });
    expect(confirmButton).toBeDisabled();
    // Сабаб дар `title` ошкоро гуфта мешавад — на танҳо «кор намекунад».
    expect(confirmButton).toHaveAttribute("title", ct("customers.payments.needConfirmPermission"));

    // Сторно низ ҳамон гейтро дорад.
    expect(screen.getByRole("button", { name: ct("customers.payments.reverse") })).toBeDisabled();
  });

  it("бо иҷозат тасдиқ `expected_version`-и сатрро мефиристад", async () => {
    const http = setup({
      permissions: ["customers.view", "customers.manage_payments", "customers.confirm_payments"],
      handlers: {
        [ROUTES.paymentConfirm("pay-1")]: () => makePayment({ status: "confirmed", row_version: 4 }),
      },
    });
    renderWithLocale(<CustomerDetailPage />);

    await screen.findByText("PAY-000001");
    const confirmButton = screen.getByRole("button", { name: ct("customers.payments.confirm") });
    expect(confirmButton).toBeEnabled();

    await userEvent.click(confirmButton);

    await waitFor(() => {
      expect(http.last(ROUTES.paymentConfirm("pay-1"))?.body).toMatchObject({
        expected_version: 3,
      });
    });
  });

  it("409 `stale_version` диалоги низоъро мекушояд", async () => {
    setup({
      permissions: ["customers.view", "customers.manage_payments", "customers.confirm_payments"],
      handlers: {
        [ROUTES.paymentConfirm("pay-1")]: () => {
          throw apiError(409, "stale_version", { requestId: "req-conflict" });
        },
      },
    });
    renderWithLocale(<CustomerDetailPage />);

    await screen.findByText("PAY-000001");
    await userEvent.click(screen.getByRole("button", { name: ct("customers.payments.confirm") }));

    expect(await screen.findByText(ct("customers.common.conflictTitle"))).toBeInTheDocument();
    expect(screen.getByText("req-conflict")).toBeInTheDocument();
  });
});

describe("таби қабул", () => {
  beforeEach(() => goTo("/customers/cus-1?tab=handover"));

  it("бе `customers.manage_handover` рӯйхати санҷиш баста аст, вале омодагӣ дида мешавад", async () => {
    setup({
      permissions: ["customers.view"],
      handlers: {
        [ROUTES.handovers]: () => paginated([makeHandover()]),
        [ROUTES.handoverReadiness("hnd-1")]: () => makeReadiness(),
        [ROUTES.handoverAppointments("hnd-1")]: () => [],
        [ROUTES.handoverAcceptance("hnd-1")]: () => {
          throw apiError(404, "handover_not_found");
        },
      },
    });
    renderWithLocale(<CustomerDetailPage />);

    await userEvent.click(await screen.findByRole("button", { name: "HND-000001" }));

    // Blocker-и СЕРВЕР ҳамон тавре ки ҳаст render мешавад — ҳисоби дуюм нест.
    expect(await screen.findByText(/нуқси кушода: 3/)).toBeInTheDocument();
    // Гейти checklist: матни иҷозат + набудани тугмаи «Сохтани рӯйхат».
    expect(screen.getByText(ct("customers.handover.needManage"))).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: ct("customers.handover.createChecklist") })
    ).toBeNull();
  });
});

describe("таби timeline", () => {
  beforeEach(() => goTo("/customers/cus-1?tab=timeline"));

  it("рӯйдодҳои домен render мешаванд", async () => {
    setup({
      permissions: ["customers.view"],
      handlers: { [ROUTES.timeline("cus-1")]: () => [makeTimelineRow()] },
    });
    renderWithLocale(<CustomerDetailPage />);

    expect(await screen.findByText("Пардохти қабулшуда")).toBeInTheDocument();
    expect(screen.getByText("PAY-000001")).toBeInTheDocument();
    expect(screen.getByText(ct("customers.timelineKind.payment"))).toBeInTheDocument();
  });
});

describe("таби қистҳо", () => {
  beforeEach(() => goTo("/customers/cus-1?tab=installments"));

  it("реструктуризатсия бе сабаб фиристода намешавад", async () => {
    const http = setup({
      permissions: ["customers.view", "customers.manage_installments"],
      handlers: {
        [ROUTES.planRestructure("pln-1")]: () => makePlan({ id: "pln-2", version: 2 }),
      },
    });
    renderWithLocale(<CustomerDetailPage />);

    await screen.findByText("PLN-000001");
    await userEvent.click(screen.getByRole("button", { name: ct("customers.plans.restructure") }));

    // Сабаб холист — тугмаи тасдиқ баста ва ҳеҷ дархост нарафтааст.
    const submit = screen.getByRole("button", { name: ct("customers.common.confirm") });
    expect(submit).toBeDisabled();
    expect(http.last(ROUTES.planRestructure("pln-1"))).toBeUndefined();

    await userEvent.type(
      screen.getByLabelText(new RegExp(ct("customers.field.reason"))),
      "Дархости муштарӣ"
    );
    await userEvent.click(screen.getByRole("button", { name: ct("customers.common.confirm") }));

    await waitFor(() => {
      expect(http.last(ROUTES.planRestructure("pln-1"))?.body).toMatchObject({
        reason: "Дархости муштарӣ",
        expected_version: 3,
      });
    });
  });
});
