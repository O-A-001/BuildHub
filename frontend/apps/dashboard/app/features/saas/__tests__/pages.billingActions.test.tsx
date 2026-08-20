// Се холигии UI-и билинг, ки backend аллакай онҳоро дорад.
//
// *** ЧАРО ИН ФАЙЛ ЛОЗИМ ШУД ***
//
//   1. `POST /subscriptions/cancel/` ва `POST /subscriptions/reactivate/` дар
//      backend кор мекарданд, методи мизоҷ (`api-client/src/saas/subscription.ts`)
//      вуҷуд дошт, тарҷумаҳо (`saas.subscription.cancel|resume`) вуҷуд доштанд —
//      вале ҲЕҶ компонент онҳоро даъват намекард:
//
//          grep -rn "subscription.cancel(\|reactivate(" frontend/apps  ->  0
//
//      Саҳифаи обуна `cancel_at_period_end`-ро НИШОН медод ва онро тағйир дода
//      наметавонист. SaaS-е, ки муштарӣ обунаро бекор карда наметавонад, дар
//      бисёр ҳудудҳо масъалаи ҳуқуқӣ ва ҳама ҷо масъалаи эътимод аст.
//
//   2. `GET/PUT /billing/profile/` кор мекард ва backend хатои МАХСУСИ
//      `422 billing_profile_required`-ро маҳз барои он мебарорад, ки UI
//      формаро кушояд (`views_billing.py`) — вале форма набуд. Хатои
//      тарҷумашуда корбарро ба ҷои холӣ мебурд ва гардиши ҳисобнома баста
//      мемонд (`services_billing.require_profile`).
//
//   3. Тугмаи «Боргирии PDF» дар се забон PDF ваъда медод ва
//      `window.print()`-ро даъват мекард. Дар лоиҳа рендери PDF ҚАСДАН вуҷуд
//      надорад (`views_billing` docstring, `executive/services_reports`).
//      Ҳалли ростқавлона иваз кардани НОМ аст, на сохтани PDF.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import type { BillingProfile, Subscription } from "@buildhub/types";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import BillingPage from "../../../(protected)/settings/billing/page";
import InvoicesPage from "../../../(protected)/settings/billing/invoices/page";
import {
  apiError,
  makeBillingProfile,
  makeInvoice,
  makeSaasAuth,
  makeSubscription,
  paginated,
} from "./_pageSupport";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

beforeEach(() => {
  resetNavigation("/settings/billing");
});

afterEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

// =============================================================================
// Ёридиҳанда
// =============================================================================

interface MountOptions {
  subscription?: Partial<Subscription>;
  cancel?: ReturnType<typeof vi.fn>;
  reactivate?: ReturnType<typeof vi.fn>;
  profile?: ReturnType<typeof vi.fn>;
  updateProfile?: ReturnType<typeof vi.fn>;
  permissions?: readonly string[];
}

function mountBilling(options: MountOptions = {}) {
  const cancel = options.cancel ?? vi.fn(async () => makeSubscription({ cancel_at_period_end: true }));
  const reactivate =
    options.reactivate ?? vi.fn(async () => makeSubscription({ cancel_at_period_end: false }));
  const profile = options.profile ?? vi.fn(async () => makeBillingProfile());
  const updateProfile = options.updateProfile ?? vi.fn(async (body: Partial<BillingProfile>) =>
    makeBillingProfile(body)
  );

  auth.state = makeSaasAuth({
    permissions: options.permissions ?? [
      "billing.view",
      "billing.manage",
      "subscription.change",
    ],
    saas: {
      subscription: {
        current: async () => makeSubscription(options.subscription ?? {}),
        cancel: cancel as never,
        reactivate: reactivate as never,
      },
      billing: {
        invoices: async () => paginated([]),
        profile: profile as never,
        updateProfile: updateProfile as never,
      },
    },
  });
  renderWithLocale(<BillingPage />);
  return { cancel, reactivate, profile, updateProfile };
}

/** Диалоги бекоркуниро мекушояд ва худи `<dialog>`-ро бармегардонад. */
async function openCancelDialog(
  user: ReturnType<typeof userEvent.setup>
): Promise<HTMLElement> {
  await user.click(await screen.findByTestId("subscription-cancel"));
  return screen.findByRole("dialog");
}

// =============================================================================
// 1. Бекор кардан ва барқарор кардани обуна
// =============================================================================
describe("saas · бекоркунӣ ва барқарорсозии обуна", () => {
  it("обунаи фаъол тугмаи БЕКОРКУНӢ дорад", async () => {
    // Даъвои асосӣ: то ин мавҷ саҳифа `cancel_at_period_end`-ро танҳо НИШОН
    // медод ва ҳеҷ роҳи тағйир надошт.
    mountBilling();

    expect(await screen.findByTestId("subscription-cancel")).toBeInTheDocument();
  });

  it("бекоркуниро бо САБАБ ва `at_period_end: true` мефиристад", async () => {
    // Пешфарзи backend `at_period_end=True`: дастрасӣ то охири давраи
    // пардохтшуда КОР МЕКУНАД (`services_subscription.cancel`). Сабаб дар
    // `SubscriptionEvent.reason` меафтад ва ҳисоботи churn аз он сохта
    // мешавад — тугмаи бе сабаб журнали холии бефоида месохт.
    const user = userEvent.setup();
    const { cancel } = mountBilling();

    const dialog = await openCancelDialog(user);
    await user.type(within(dialog).getByRole("textbox"), "Лоиҳа тамом шуд");
    await user.click(
      within(dialog).getByRole("button", { name: t("saas.common.action.confirm") })
    );

    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
    expect(cancel.mock.calls[0]?.[0]).toEqual({
      at_period_end: true,
      reason: "Лоиҳа тамом шуд",
    });
  });

  it("бе сабаб тугмаи тасдиқ БАСТА аст", async () => {
    const user = userEvent.setup();
    const { cancel } = mountBilling();

    const dialog = await openCancelDialog(user);

    expect(
      within(dialog).getByRole("button", { name: t("saas.common.action.confirm") })
    ).toBeDisabled();
    expect(cancel).not.toHaveBeenCalled();
  });

  it("қатъи ФАВРӢ танҳо аз паси дарвозаи ОШКОР мегузарад", async () => {
    // `at_period_end=false` рӯзҳои боқимондаи пардохтшударо нест мекунад.
    // Ҳамон нақшаи `downgrade-force`-и саҳифаи планҳо: байрақи пинҳон не —
    // сандуқи ошкор бо огоҳии худаш.
    const user = userEvent.setup();
    const { cancel } = mountBilling();

    const dialog = await openCancelDialog(user);
    await user.type(within(dialog).getByRole("textbox"), "Ширкат баста мешавад");
    await user.click(screen.getByTestId("subscription-cancel-immediate"));
    await user.click(
      within(dialog).getByRole("button", { name: t("saas.common.action.confirm") })
    );

    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
    expect(cancel.mock.calls[0]?.[0]).toMatchObject({ at_period_end: false });
  });

  it("пас аз бекоркунӣ ҳолати НАВРО нишон медиҳад, на кӯҳнаро", async () => {
    const user = userEvent.setup();
    mountBilling();

    const dialog = await openCancelDialog(user);
    await user.type(within(dialog).getByRole("textbox"), "Сабаб");
    await user.click(
      within(dialog).getByRole("button", { name: t("saas.common.action.confirm") })
    );

    // Ҷавоби сервер (`cancel_at_period_end: true`) фавран ба экран меафтад —
    // бе F5. Ҳоло тугма ба БАРҚАРОРСОЗӢ иваз мешавад.
    expect(await screen.findByTestId("subscription-reactivate")).toBeInTheDocument();
    expect(screen.queryByTestId("subscription-cancel")).not.toBeInTheDocument();
  });

  it("обунаи бекоршуда тугмаи БАРҚАРОРСОЗӢ дорад ва онро даъват мекунад", async () => {
    const user = userEvent.setup();
    const { reactivate } = mountBilling({ subscription: { cancel_at_period_end: true } });

    await user.click(await screen.findByTestId("subscription-reactivate"));

    await waitFor(() => expect(reactivate).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId("subscription-cancel")).toBeInTheDocument();
  });

  it("дарвозаи ҳисобномаи пардохтнашударо бо матни ХУДАШ нишон медиҳад", async () => {
    // `reactivate` ду дарвоза дорад (`services_subscription.reactivate`):
    // ҳисобномаи пардохтнашуда ва ҳолати `suspended`. Матни умумии «хатогӣ»
    // маҳз он чизеро пинҳон мекард, ки корбар бояд иҷро кунад.
    const user = userEvent.setup();
    mountBilling({
      subscription: { cancel_at_period_end: true },
      reactivate: vi.fn(async () => {
        throw apiError(422, "subscription_unpaid_invoices");
      }),
    });

    await user.click(await screen.findByTestId("subscription-reactivate"));

    expect(
      await screen.findByText(t("saas.errors.subscription_unpaid_invoices"))
    ).toBeInTheDocument();
  });

  it("бе иҷозати `subscription.change` тугмаи бекоркунӣ БАСТА аст", async () => {
    // Гейти UI қарори ниҳоӣ нест — сервер ҳамонро аз нав месанҷад. Вале
    // тугмаи «кор мекунад»-и корнакарда бадтар аз тугмаи баста аст.
    mountBilling({ permissions: ["billing.view"] });

    expect(await screen.findByTestId("subscription-cancel")).toBeDisabled();
    expect(screen.getByText(new RegExp("subscription\\.change"))).toBeInTheDocument();
  });
});

// =============================================================================
// 2. Формаи профили билинг
// =============================================================================
describe("saas · профили ҳисоббаробаркунӣ", () => {
  it("реквизитҳои мавҷударо аз сервер нишон медиҳад", async () => {
    mountBilling();

    expect(await screen.findByText("ҶДММ BuildHub QA")).toBeInTheDocument();
    expect(screen.getByText("010012345")).toBeInTheDocument();
  });

  it("`422 billing_profile_required` ФОРМА мекушояд, на ҷои холӣ", async () => {
    // Маҳз ин ҳолати ширкати НАВ аст ва backend коди ҷудо мебарорад
    // (`views_billing.py`) — «ёфт нашуд»-и умумӣ корбарро ба бунбаст мебурд.
    mountBilling({
      profile: vi.fn(async () => {
        throw apiError(422, "billing_profile_required");
      }),
    });

    expect(await screen.findByText(t("saas.billing.profileMissing"))).toBeInTheDocument();
    expect(screen.getByTestId("billing-profile-edit")).toBeEnabled();
  });

  it("формаро бо `PUT` мефиристад ва ҷавоби серверро нишон медиҳад", async () => {
    const user = userEvent.setup();
    const { updateProfile } = mountBilling({
      profile: vi.fn(async () => {
        throw apiError(422, "billing_profile_required");
      }),
      updateProfile: vi.fn(async () =>
        makeBillingProfile({ legal_name: "ҶДММ Сохтмон", tax_id: "020099887" })
      ),
    });

    await user.click(await screen.findByTestId("billing-profile-edit"));
    await user.type(await screen.findByTestId("profile-legal-name"), "ҶДММ Сохтмон");
    await user.type(screen.getByTestId("profile-tax-id"), "020099887");
    await user.type(screen.getByTestId("profile-billing-email"), "hisob@sokhtmon.tj");
    await user.type(screen.getByTestId("profile-address"), "х. Рӯдакӣ 12");
    await user.click(screen.getByTestId("billing-profile-save"));

    await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1));
    expect(updateProfile.mock.calls[0]?.[0]).toMatchObject({
      // `0` = профил ҳанӯз НЕСТ (ин ҳолат маҳз `422 billing_profile_required`
      // аст). Бе он backend `400`-и `expected_version` медиҳад — қоидаи §32
      // барои ҳуҷҷати молиявӣ.
      expected_version: 0,
      legal_name: "ҶДММ Сохтмон",
      tax_id: "020099887",
      billing_email: "hisob@sokhtmon.tj",
      address: "х. Рӯдакӣ 12",
    });
    // Ҷавоби сервер фавран дар экран — бе дархости дуюм.
    expect(await screen.findByText("ҶДММ Сохтмон")).toBeInTheDocument();
  });

  it("бе номи ҳуқуқӣ тугмаи нигоҳдорӣ БАСТА аст", async () => {
    // Ҳисобномаи бе номи ҳуқуқӣ ҳуҷҷати нопурра аст — маҳз ҳамин ҷумларо
    // `services_billing.require_profile` менависад.
    const user = userEvent.setup();
    const { updateProfile } = mountBilling({
      profile: vi.fn(async () => {
        throw apiError(422, "billing_profile_required");
      }),
    });

    await user.click(await screen.findByTestId("billing-profile-edit"));
    await screen.findByTestId("profile-legal-name");

    expect(screen.getByTestId("billing-profile-save")).toBeDisabled();
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it("хатои МАЙДОНИ сервер дар паҳлӯи ҳамон майдон меистад", async () => {
    // `upsert_profile` валютаи ношиносро рад мекунад
    // (`details: [{field: "currency", code: "unsupported"}]`).
    const user = userEvent.setup();
    mountBilling({
      updateProfile: vi.fn(async () => {
        throw apiError(400, "validation_error", {
          details: [{ field: "currency", code: "unsupported", message: "Валюта дастгирӣ намешавад." }],
        });
      }),
    });

    await user.click(await screen.findByTestId("billing-profile-edit"));
    await user.clear(await screen.findByTestId("profile-currency"));
    await user.type(screen.getByTestId("profile-currency"), "EUR");
    await user.click(screen.getByTestId("billing-profile-save"));

    const field = await screen.findByTestId("profile-currency");
    await waitFor(() => expect(field).toHaveAttribute("aria-invalid", "true"));
  });

  it("бе иҷозати `billing.manage` тугмаи тағйир НЕСТ", async () => {
    // Муҳосиб ҳисобномаҳоро мебинад, вале `billing_email`-ро иваз карда
    // наметавонад — ивази он роҳи хомӯшонаи гардонидани ҳуҷҷатҳои молиявӣ ба
    // почтаи бегона мебуд (`views_billing.BillingProfileView`).
    mountBilling({ permissions: ["billing.view"] });

    await screen.findByText("ҶДММ BuildHub QA");
    expect(screen.queryByTestId("billing-profile-edit")).not.toBeInTheDocument();
  });
});

// =============================================================================
// 3. Тугмаи «Боргирии PDF»-и қалбакӣ
// =============================================================================
describe("saas · ҳисобнома PDF ваъда НАМЕДИҲАД", () => {
  function mountInvoices() {
    auth.state = makeSaasAuth({
      permissions: ["billing.view"],
      saas: {
        billing: {
          invoices: async () => paginated([makeInvoice()]),
          // Диалоги «Дидан» ҷузъиётро аз ҲАМОН як ҷавоб мегирад
          // (`BillingInvoiceDetailSerializer`).
          invoice: async () => ({ ...makeInvoice(), lines: [], payments: [] }),
        },
      },
    });
    renderWithLocale(<InvoicesPage />);
  }

  it("дар ягон забон калимаи PDF дар саҳифа нест", async () => {
    resetNavigation("/settings/billing/invoices");
    mountInvoices();

    await screen.findByTestId("invoice-open-inv-1");
    // Дар лоиҳа рендери PDF ҚАСДАН вуҷуд надорад — тугмае, ки PDF ваъда
    // медиҳад ва танҳо принтер мекушояд, дурӯғи мустақим аст.
    expect(screen.queryByText(/PDF/i)).toBeNull();
  });

  it("тугмаи диалог ЧОП аст ва ошкоро мегӯяд, ки PDF дар система нест", async () => {
    resetNavigation("/settings/billing/invoices");
    const user = userEvent.setup();
    const print = vi.fn();
    vi.stubGlobal("print", print);
    mountInvoices();

    await user.click(await screen.findByTestId("invoice-open-inv-1"));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByText(t("saas.billing.printHint"))).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: t("saas.billing.print") }));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("тугмаи сатр «дидан» аст, на «боргирӣ»", async () => {
    resetNavigation("/settings/billing/invoices");
    mountInvoices();

    const open = await screen.findByTestId("invoice-open-inv-1");
    expect(open).toHaveTextContent(t("saas.billing.view"));
  });
});
