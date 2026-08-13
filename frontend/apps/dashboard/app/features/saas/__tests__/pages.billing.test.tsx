// Тестҳои саҳифаҳои ИСТИФОДА, ОБУНА ва МУҚОИСАИ ПЛАНҲО.
//
// Се доми воқеӣ:
//   1. «бемаҳдудият» (`limit === null`) ва «100%» ду ҳолати ҶУДОянд —
//      омехтани онҳо ё ҳамаро мебаст, ё ҳамаро мекушод;
//   2. пул ҳеҷ гоҳ аз `parseFloat` намегузарад — садяк дар нархнома хатои
//      ВОҚЕИИ пул аст;
//   3. пасткунии план рӯйхати `over_limits`-и захираҳоро НИШОН медиҳад ва
//      ошкоро мегӯяд, ки маълумот нест намешавад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import UsagePage from "../../../(protected)/settings/usage/page";
import BillingPage from "../../../(protected)/settings/billing/page";
import PlansPage from "../../../(protected)/settings/billing/plans/page";
import type { SaasPlanChangePreview, Subscription } from "@buildhub/types";
import {
  apiError,
  makePlan,
  makeSaasAuth,
  makeSubscription,
  makeUsageOverview,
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
  resetNavigation("/settings/usage");
});

afterEach(() => {
  auth.state = null;
});

// =============================================================================
// Истифода
// =============================================================================

describe("saas · истифода", () => {
  it("«бемаҳдудият» ва «100%»-ро дуруст ҷудо мекунад", async () => {
    auth.state = makeSaasAuth({
      permissions: ["usage.view"],
      saas: { usage: { overview: async () => makeUsageOverview() } },
    });
    renderWithLocale(<UsagePage />);

    // `users`: 10 аз 10 -> маҳз 100% ва огоҳии «ҳад пур шуд».
    const users = await screen.findByRole("progressbar", { name: t("saas.limits.users.name") });
    expect(users).toHaveAttribute("aria-valuenow", "10");
    expect(users).toHaveAttribute("aria-valuemax", "10");
    expect(screen.getByText(t("saas.usage.overLimit"))).toBeInTheDocument();

    // `api_requests_month`: ҳудуд НЕСТ -> `aria-valuemax` умуман гузошта
    // намешавад («то куҷо» ҷавоб надорад) ва матни «бемаҳдудият» меояд.
    const api = screen.getByRole("progressbar", {
      name: t("saas.limits.api_requests_month.name"),
    });
    expect(api).not.toHaveAttribute("aria-valuemax");
    expect(api.getAttribute("aria-valuetext")).toContain(t("saas.usage.unlimited"));
  });

  it("ҳаҷмро бо воҳиди хондашаванда нишон медиҳад", async () => {
    auth.state = makeSaasAuth({
      permissions: ["usage.view"],
      saas: { usage: { overview: async () => makeUsageOverview() } },
    });
    renderWithLocale(<UsagePage />);

    const storage = await screen.findByRole("progressbar", {
      name: t("saas.limits.storage_bytes.name"),
    });
    // 512 байт ва 1024 байт -> «1,0 КБ» дар ҳудуд; рақами хом не.
    expect(storage.getAttribute("aria-valuetext")).toContain(t("saas.unit.kb"));
  });

  it("бе иҷозати `usage.view` дастрасӣ манъ аст", () => {
    auth.state = makeSaasAuth({ permissions: [] });
    renderWithLocale(<UsagePage />);

    expect(screen.getByText(t("saas.common.forbidden"))).toBeInTheDocument();
  });
});

// =============================================================================
// Обуна
// =============================================================================

describe("saas · обуна", () => {
  it("плани ҷорӣ, давра ва хусусиятҳоро аз ЯК ҷавоб мегирад", async () => {
    const current = vi.fn(async () => makeSubscription());
    auth.state = makeSaasAuth({
      permissions: ["billing.view"],
      saas: { subscription: { current } },
    });
    renderWithLocale(<BillingPage />);

    await screen.findByText("Professional");
    expect(current).toHaveBeenCalledTimes(1);

    // Хусусиятҳо ба ду рӯйхати ҶУДО тақсим мешаванд.
    const included = document.querySelector('[data-feature-group="included"]');
    const upgrade = document.querySelector('[data-feature-group="upgrade"]');
    expect(included?.querySelector('[data-feature="crm"]')).not.toBeNull();
    expect(upgrade?.querySelector('[data-feature="finance"]')).not.toBeNull();
    // Коди хом дар DOM нест — ҳама тарҷума шудаанд.
    expect(screen.queryByText("crm")).toBeNull();
  });

  it("набудани обунаро аз хатои сервер ҶУДО мекунад", async () => {
    auth.state = makeSaasAuth({
      permissions: ["billing.view"],
      saas: {
        subscription: {
          current: async () => {
            throw apiError(404, "subscription_not_found");
          },
        },
      },
    });
    renderWithLocale(<BillingPage />);

    expect(await screen.findByText(t("saas.subscription.none"))).toBeInTheDocument();
    expect(screen.getByText(t("saas.subscription.noneHint"))).toBeInTheDocument();
  });

  it("trial рӯзҳои боқимондаро нишон медиҳад", async () => {
    auth.state = makeSaasAuth({
      permissions: ["billing.view"],
      saas: {
        subscription: {
          current: async () =>
            makeSubscription({
              status: "trial",
              is_trial: true,
              trial_days_left: 9,
              trial_ends_at: "2026-08-21T00:00:00Z",
            }),
        },
      },
    });
    renderWithLocale(<BillingPage />);

    // «Мӯҳлати санҷишӣ» ду бор дар DOM аст (нишонаи ҳолат + корти рақам),
    // бинобар ин рақам аз худи КОРТ хонда мешавад.
    const cards = await screen.findAllByText(t("saas.trial.title"));
    const card = cards[cards.length - 1]?.closest("section, div");
    expect(card?.textContent).toContain("9");
    expect(card?.textContent).toContain(t("saas.unit.day"));
  });
});

// =============================================================================
// Муқоисаи планҳо
// =============================================================================

describe("saas · муқоисаи планҳо", () => {
  const PLANS = [
    makePlan({
      id: "p-starter",
      code: "starter",
      name: "Оғозӣ",
      monthly_price: "490.00",
      sort_order: 0,
      // Плани пасттар: 5 корбар ва 2 лоиҳа — ҳарду камтар аз истифодаи ҷорӣ.
      limits: { users: 5, projects: 2, units: 100, storage_bytes: 2048, api_requests_month: 1000, custom_domains: 0 },
    }),
    makePlan(),
  ];

  /** `over_limits` МАҲЗ аз сервер меояд — ниг. сарлавҳаи `plans/page.tsx`. */
  const DOWNGRADE_PREVIEW: SaasPlanChangePreview = {
    current_plan_code: "professional",
    new_plan_code: "starter",
    direction: "downgrade",
    blocked: true,
    over_limits: [
      { resource: "users", current: 8, limit: 5 },
      { resource: "projects", current: 3, limit: 2 },
    ],
    proration: "none",
    effective: "immediate",
  };

  const UPGRADE_PREVIEW: SaasPlanChangePreview = {
    current_plan_code: "starter",
    new_plan_code: "professional",
    direction: "upgrade",
    blocked: false,
    over_limits: [],
    proration: "none",
    effective: "immediate",
  };

  function setup(options: {
    preview?: SaasPlanChangePreview;
    changePlan?: (body: unknown, key?: string) => Promise<Subscription>;
    permissions?: readonly string[];
    /** Плани ҶОРӢ — `PlanCard` тугмаи плани ҷориро баста мемонад. */
    currentPlan?: string;
  } = {}) {
    const planChangePreview = vi.fn(async () => options.preview ?? DOWNGRADE_PREVIEW);
    const changePlan =
      options.changePlan ?? vi.fn(async () => makeSubscription({ plan_code: "starter" }));
    auth.state = makeSaasAuth({
      permissions: options.permissions ?? ["subscription.view", "subscription.change"],
      saas: {
        plans: { list: async () => PLANS },
        subscription: {
          current: async () =>
            makeSubscription(
              options.currentPlan === undefined ? {} : { plan_code: options.currentPlan }
            ),
          planChangePreview,
          changePlan,
        },
      },
    });
    return { planChangePreview, changePlan };
  }

  /** Диалогро барои плани додашуда мекушояд. */
  async function openPlan(
    user: ReturnType<typeof userEvent.setup>,
    code: string
  ): Promise<HTMLElement> {
    await screen.findAllByTestId("saas-plan-price");
    const card = document.querySelector(`[data-plan="${code}"]`);
    await user.click(within(card as HTMLElement).getByRole("button"));
    return screen.findByRole("dialog");
  }

  it("нархро ҳамчун сатри ХОМ нигоҳ медорад (ҳеҷ `parseFloat`)", async () => {
    setup();
    renderWithLocale(<PlansPage />);

    const prices = await screen.findAllByTestId("saas-plan-price");
    expect(prices.map((node) => node.getAttribute("data-price"))).toContain("1250.10");
  });

  it("плани ҶОРИРО нишонаи МАТНӢ медиҳад, на танҳо ранг", async () => {
    setup();
    renderWithLocale(<PlansPage />);

    await screen.findAllByTestId("saas-plan-price");
    const professional = document.querySelector('[data-plan="professional"]');
    expect(professional?.getAttribute("data-current")).toBe("true");
    expect(screen.getByText(t("saas.plan.current"))).toBeInTheDocument();
  });

  it("пасткунӣ рӯйхати `over_limits`-и СЕРВЕРРО нишон медиҳад", async () => {
    const { planChangePreview } = setup();
    const user = userEvent.setup();
    renderWithLocale(<PlansPage />);

    await openPlan(user, "starter");
    await waitFor(() => expect(planChangePreview).toHaveBeenCalledWith("starter"));

    const overLimits = await screen.findByTestId("downgrade-over-limits");
    expect(overLimits.querySelector('[data-over-limit="users"]')).not.toBeNull();
    expect(overLimits.querySelector('[data-over-limit="projects"]')).not.toBeNull();
    // `units` дар ҷавоби сервер нест — саҳифа онро ихтироъ намекунад.
    expect(overLimits.querySelector('[data-over-limit="units"]')).toBeNull();
    // Муҳимтарин ҷумла: маълумот нест намешавад.
    expect(within(overLimits).getByText(t("saas.usage.overLimitHint"))).toBeInTheDocument();
    // Ва ном ба ҷои коди хом.
    expect(overLimits.textContent).toContain(t("saas.limits.users.name"));
  });

  it("`blocked` тугмаро мебандад, то дарвозаи `force` кушода нашавад", async () => {
    const { changePlan } = setup();
    const user = userEvent.setup();
    renderWithLocale(<PlansPage />);

    const dialog = await openPlan(user, "starter");
    await screen.findByTestId("downgrade-over-limits");

    const confirm = within(dialog).getByRole("button", {
      name: t("saas.common.action.downgrade"),
    });
    expect(confirm).toBeDisabled();

    // Дарвозаи ОШКОРИ §12 — на байрақи пинҳон.
    await user.click(screen.getByTestId("downgrade-force"));
    expect(confirm).toBeEnabled();
    expect(changePlan).not.toHaveBeenCalled();
  });

  it("`expected_version` ва `force`-ро ба сервер мефиристад", async () => {
    const changePlan = vi.fn(async () => makeSubscription({ plan_code: "starter" }));
    setup({ changePlan });
    const user = userEvent.setup();
    renderWithLocale(<PlansPage />);

    const dialog = await openPlan(user, "starter");
    await screen.findByTestId("downgrade-over-limits");
    await user.click(screen.getByTestId("downgrade-force"));
    await user.click(
      within(dialog).getByRole("button", { name: t("saas.common.action.downgrade") })
    );

    await waitFor(() => expect(changePlan).toHaveBeenCalled());
    const call = changePlan.mock.calls[0] as [unknown, string | undefined] | undefined;
    const body = call?.[0];
    const key = call?.[1];
    // `row_version`-и ҳамон ҷавоби `current/` — бе он дархост 400 мегирифт.
    expect(body).toMatchObject({ plan_code: "starter", expected_version: 7, force: true });
    // Дархости ПУЛ бе калиди идемпотентӣ такрори молиявӣ месохт.
    expect(typeof key).toBe("string");
    expect(key).not.toBe("");
  });

  it("такмили план ягон `over_limits` намедиҳад", async () => {
    // Плани ҷорӣ `starter` аст — вагарна тугмаи корти `professional`
    // ҳамчун «плани ҷорӣ» баста мемонад ва диалог умуман кушода намешавад.
    setup({ preview: UPGRADE_PREVIEW, currentPlan: "starter" });
    const user = userEvent.setup();
    renderWithLocale(<PlansPage />);

    const dialog = await openPlan(user, "professional");
    await within(dialog).findByText(new RegExp(t("saas.subscription.changedAt")));
    expect(screen.queryByTestId("downgrade-over-limits")).toBeNull();
    expect(
      within(dialog).getByRole("button", { name: t("saas.common.action.upgrade") })
    ).toBeEnabled();
  });

  it("бе иҷозати `subscription.change` тугмаи корт баста аст", async () => {
    setup({ permissions: ["subscription.view"] });
    renderWithLocale(<PlansPage />);

    await screen.findAllByTestId("saas-plan-price");
    const starter = document.querySelector('[data-plan="starter"]');
    expect(within(starter as HTMLElement).getByRole("button")).toBeDisabled();
  });
});
