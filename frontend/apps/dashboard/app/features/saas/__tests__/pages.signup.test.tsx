// Тестҳои саҳифаи БАҚАЙДГИРӢ (`app/signup/page.tsx`).
//
// Чор доми воқеӣ, ки маҳз ин ҷо баста мешаванд:
//   1. рӯйхати планҳо аз СЕРВЕР меояд (ҳеҷ рӯйхати сахткодшуда);
//   2. `Idempotency-Key` дар дархост ҲАСТ ва ҳангоми ТАКРОРИ ҳамон маълумот
//      ҳамон мемонад — вале пас аз ислоҳи маълумот НАВ мешавад (қоидаи
//      `_hash_request`-и backend);
//   3. хатои «email банд» дар қадами ДУРУСТ пайдо мешавад;
//   4. қадам дар URL мемонад — навсозии саҳифа пешрафтро гум намекунад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
  setTestLocation,
} from "../../../components/__tests__/_harness/nextNavigation";
import SignupPage from "../../../signup/page";
import { apiError, makePlan, makeSaasAuth } from "./_pageSupport";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

/**
 * Мӯҳлати ҶУДО барои ин файл.
 *
 * Ҳар тест панҷ қадами формаро бо даҳҳо амали `userEvent` мегузарад. Дар
 * иҷрои ЯКҶОЯИ тамоми suite (2500+ тест) пешфарзи 5 сония баъзан намерасад —
 * ва ин ноустувории МУҲИТ аст, на маҳсулот: ҳамон тестҳо дар иҷрои алоҳида
 * ҳамеша сабзанд. Мӯҳлати ошкор аз «баъзан сурх»-и бемаънӣ беҳтар аст.
 */
const SLOW = 20_000;

const PLANS = [
  makePlan({ id: "p-starter", code: "starter", name: "Оғоз", monthly_price: "490.00", sort_order: 0 }),
  makePlan(),
];

beforeEach(() => {
  resetNavigation("/signup");
});

afterEach(() => {
  auth.state = null;
});

/** Се қадами аввалро пур мекунад ва ба қадами «План» мебарояд. */
async function fillToPlan(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(screen.getByLabelText(/Ном/), "Соҳиб");
  await user.type(screen.getByLabelText(/Почтаи электронӣ/), "owner@example.com");
  await user.type(screen.getByLabelText(/Парол/), "Parol!12345");
  await user.click(screen.getByRole("button", { name: t("saas.signup.action.next") }));

  await user.type(await screen.findByLabelText(/Номи ширкат/), "Сохтмон");
  await user.click(screen.getByRole("button", { name: t("saas.signup.action.next") }));

  await user.type(await screen.findByLabelText(/Суроғаи корфазо/), "sokhtmon");
  await user.click(screen.getByRole("button", { name: t("saas.signup.action.next") }));
}

describe("saas · бақайдгирӣ: каталоги планҳо", () => {
  it("планҳоро аз API мегирад — ҳеҷ рӯйхати сахткодшуда", async () => {
    const list = vi.fn(async () => PLANS);
    auth.state = makeSaasAuth({ saas: { plans: { list } } });
    const user = userEvent.setup();

    renderWithLocale(<SignupPage />);
    await fillToPlan(user);

    expect(list).toHaveBeenCalledTimes(1);
    // Кортҳо МАҲЗ аз ҷавоби сервер меоянд: `data-plan` рамзи ҳар планро
    // нигоҳ медорад ва бо ном (ки аз луғат меояд) омехта намешавад.
    await screen.findAllByTestId("saas-plan-price");
    const codes = [...document.querySelectorAll("[data-plan]")].map((node) =>
      node.getAttribute("data-plan")
    );
    expect(codes).toEqual(["starter", "professional"]);
    // Ва номи ҳар план матни ТАРҶУМАШУДА аст, на коди хом.
    expect(screen.getByRole("region", { name: t("saas.plan.starter") })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: t("saas.plan.professional") })).toBeInTheDocument();
  }, SLOW);

  it("нархро ҳамчун сатри ХОМ нигоҳ медорад (ҳеҷ `parseFloat`)", async () => {
    auth.state = makeSaasAuth({ saas: { plans: { list: async () => PLANS } } });
    const user = userEvent.setup();

    renderWithLocale(<SignupPage />);
    await fillToPlan(user);

    const prices = await screen.findAllByTestId("saas-plan-price");
    // `parseFloat("1250.10")` -> `1250.1`: садяк ГУМ мешавад. Сатр бетағйир.
    expect(prices.map((node) => node.getAttribute("data-price"))).toContain("1250.10");
  }, SLOW);

  it("ҳолати холии каталогро аз хатои шабака ҷудо мекунад", async () => {
    auth.state = makeSaasAuth({ saas: { plans: { list: async () => [] } } });
    const user = userEvent.setup();

    renderWithLocale(<SignupPage />);
    await fillToPlan(user);

    expect(await screen.findByText(t("saas.signup.error.plansEmpty"))).toBeInTheDocument();
  }, SLOW);
});

describe("saas · бақайдгирӣ: қадам дар URL", () => {
  it("қадамро дар `?step=` нигоҳ медорад", async () => {
    auth.state = makeSaasAuth({ saas: { plans: { list: async () => PLANS } } });
    const user = userEvent.setup();

    renderWithLocale(<SignupPage />);
    await user.type(screen.getByLabelText(/Ном/), "Соҳиб");
    await user.type(screen.getByLabelText(/Почтаи электронӣ/), "owner@example.com");
    await user.type(screen.getByLabelText(/Парол/), "Parol!12345");
    await user.click(screen.getByRole("button", { name: t("saas.signup.action.next") }));

    await screen.findByLabelText(/Номи ширкат/);
    expect(currentUrl()).toBe("/signup?step=company");
  }, SLOW);

  it("қадами URL-ро ҳангоми боркунӣ барқарор мекунад", async () => {
    // Маҳз ҳамин ҳолати «навсозии саҳифа»: корбар дар қадами корфазо буд.
    setTestLocation("/signup?step=workspace");
    auth.state = makeSaasAuth({ saas: { plans: { list: async () => PLANS } } });

    renderWithLocale(<SignupPage />);

    expect(await screen.findByLabelText(/Суроғаи корфазо/)).toBeInTheDocument();
  }, SLOW);
});

describe("saas · бақайдгирӣ: `Idempotency-Key`", () => {
  it("калидро мефиристад ва ҳангоми ТАКРОРИ ҳамон маълумот онро нигоҳ медорад", async () => {
    const signup = vi
      .fn<(body: unknown, key: string) => Promise<unknown>>()
      // Ду бори аввал шабака меафтад — маҳз ҳолати retry.
      .mockRejectedValueOnce(apiError(503, "internal_error"))
      .mockRejectedValueOnce(apiError(503, "internal_error"));

    auth.state = makeSaasAuth({ saas: { plans: { list: async () => PLANS }, signup: { signup } } });
    const user = userEvent.setup();

    renderWithLocale(<SignupPage />);
    await fillToPlan(user);
    await user.click(await screen.findByRole("button", { name: t("saas.signup.action.next") }));

    const submit = await screen.findByRole("button", { name: t("saas.signup.action.submit") });
    await user.click(submit);
    await waitFor(() => expect(signup).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: t("saas.signup.action.submit") }));
    await waitFor(() => expect(signup).toHaveBeenCalledTimes(2));

    const firstKey = signup.mock.calls[0]?.[1];
    const secondKey = signup.mock.calls[1]?.[1];
    expect(typeof firstKey).toBe("string");
    expect(firstKey).not.toBe("");
    // Ҳамон бадан -> ҳамон калид: вагарна ду tenant-и пурра сохта мешуд.
    expect(secondKey).toBe(firstKey);
  }, SLOW);

  it("пас аз ИСЛОҲИ маълумот калиди НАВ мегирад", async () => {
    // Доми дуюм: `_hash_request` баданро hash мекунад ва «ҳамон калид +
    // бадани дигар» 409 `idempotency_key_conflict` мегирад.
    const signup = vi
      .fn<(body: unknown, key: string) => Promise<unknown>>()
      .mockRejectedValue(apiError(409, "signup_slug_taken"));

    auth.state = makeSaasAuth({ saas: { plans: { list: async () => PLANS }, signup: { signup } } });
    const user = userEvent.setup();

    renderWithLocale(<SignupPage />);
    await fillToPlan(user);
    await user.click(await screen.findByRole("button", { name: t("saas.signup.action.next") }));
    await user.click(await screen.findByRole("button", { name: t("saas.signup.action.submit") }));

    // Сервер моро ба қадами «Корфазо» бурд — slug-ро ислоҳ мекунем.
    const slug = await screen.findByLabelText(/Суроғаи корфазо/);
    await user.type(slug, "-2");
    await user.click(screen.getByRole("button", { name: t("saas.signup.action.next") }));
    await user.click(await screen.findByRole("button", { name: t("saas.signup.action.next") }));
    await user.click(await screen.findByRole("button", { name: t("saas.signup.action.submit") }));

    await waitFor(() => expect(signup).toHaveBeenCalledTimes(2));
    expect(signup.mock.calls[1]?.[1]).not.toBe(signup.mock.calls[0]?.[1]);
  }, SLOW);
});

describe("saas · бақайдгирӣ: хатоҳо ба қадами дуруст мебаранд", () => {
  it("`signup_email_taken` -> қадами «Ҳисоб» бо паёми фаҳмо", async () => {
    const signup = vi.fn(async () => {
      throw apiError(409, "signup_email_taken");
    });
    auth.state = makeSaasAuth({ saas: { plans: { list: async () => PLANS }, signup: { signup } } });
    const user = userEvent.setup();

    renderWithLocale(<SignupPage />);
    await fillToPlan(user);
    await user.click(await screen.findByRole("button", { name: t("saas.signup.action.next") }));
    await user.click(await screen.findByRole("button", { name: t("saas.signup.action.submit") }));

    // Қадам иваз шуд — маҳз он ҷое, ки майдони email аст. Суроға `?step=` -ро
    // намегирад, зеро `account` ҳамон қадами ПЕШФАРЗ аст ва `useQueryState`
    // қимати пешфарзро аз query ҳазф мекунад.
    expect(await screen.findByLabelText(/Почтаи электронӣ/)).toBeInTheDocument();
    expect(currentUrl()).toBe("/signup");
    const message = await screen.findAllByText(t("saas.signup.error.signup_email_taken"));
    expect(message.length).toBeGreaterThan(0);
    // Ва ҳеҷ коди хом дар DOM нест.
    expect(screen.queryByText("signup_email_taken")).toBeNull();
  }, SLOW);

  it("`signup_slug_taken` -> қадами «Корфазо»", async () => {
    const signup = vi.fn(async () => {
      throw apiError(409, "signup_slug_taken");
    });
    auth.state = makeSaasAuth({ saas: { plans: { list: async () => PLANS }, signup: { signup } } });
    const user = userEvent.setup();

    renderWithLocale(<SignupPage />);
    await fillToPlan(user);
    await user.click(await screen.findByRole("button", { name: t("saas.signup.action.next") }));
    await user.click(await screen.findByRole("button", { name: t("saas.signup.action.submit") }));

    await waitFor(() => expect(currentUrl()).toBe("/signup?step=workspace"));
    expect(
      (await screen.findAllByText(t("saas.signup.error.signup_slug_taken"))).length
    ).toBeGreaterThan(0);
  }, SLOW);
});

describe("saas · бақайдгирӣ: муваффақият ва тасдиқи почта", () => {
  // *** ЧАРО ИН ТЕСТ ИВАЗ ШУД (Phase 19) ***
  //
  // Нусхаи пешин `/onboarding`-ро талаб мекунад ва маҳз ҳамин рафтор камбудии
  // P0 буд: `InvitationCreateView` бо `require_verified_email` оғоз мешавад,
  // яъне то тасдиқи почта ширкати НАВ ҳеҷ касро даъват карда наметавонад — ва
  // роҳбали бақайдгирӣ рамзи фиристодашударо ҲЕҶ ГОҲ намепурсид. Ҳоло пас аз
  // сохтани ширкат қадами ШАШУМ кушода мешавад, ва `/onboarding` як клик
  // дуртар — вале ихтиёрӣ — мемонад (дарвоза МУЛОИМ аст).
  it("пас аз сохтани ширкат қадами тасдиқи почтаро мекушояд", async () => {
    const selectCompany = vi.fn(async () => undefined);
    const signup = vi.fn(async () => ({
      access: "a",
      csrf_token: "c",
      company: { id: "company-9", name: "Сохтмон", slug: "sokhtmon" },
    }));
    const verifyEmail = vi.fn(async () => ({ detail: "ok" }));
    const resendVerification = vi.fn(async () => ({ detail: "ok" }));

    auth.state = makeSaasAuth({
      saas: {
        plans: { list: async () => PLANS },
        signup: { signup, verifyEmail, resendVerification },
      },
      selectCompany,
    });
    const user = userEvent.setup();

    renderWithLocale(<SignupPage />);
    await fillToPlan(user);
    await user.click(await screen.findByRole("button", { name: t("saas.signup.action.next") }));
    await act(async () => {
      await user.click(screen.getByRole("button", { name: t("saas.signup.action.submit") }));
    });

    await waitFor(() => expect(selectCompany).toHaveBeenCalledWith("company-9"));
    // Қадам дар URL мемонад — навсозии саҳифа корбарро ба формаи пуркардашуда
    // барнамегардонад (он ҷо ӯ `signup_email_taken` мегирифт).
    await waitFor(() => expect(currentUrl()).toBe("/signup?step=verify"));

    // Почтаи ҳисоб дар экран аст ва ТАҲРИРШАВАНДА нест: ҳисоб маҳз бо ҳамин
    // суроға сохта шуд.
    expect(await screen.findByTestId("verify-email-target")).toHaveTextContent(
      "owner@example.com"
    );
    expect(screen.queryByLabelText(/Почтаи электронӣ/)).toBeNull();
  }, SLOW);

  it("рамзро ба `verifyEmail` мефиристад ва натиҷаро эълон мекунад", async () => {
    const verifyEmail = vi.fn(async () => ({ detail: "ok" }));
    auth.state = makeSaasAuth({
      saas: {
        plans: { list: async () => PLANS },
        signup: {
          signup: async () => ({
            access: "a",
            csrf_token: "c",
            company: { id: "company-9", name: "Сохтмон", slug: "sokhtmon" },
          }),
          verifyEmail,
          resendVerification: async () => ({ detail: "ok" }),
        },
      },
    });
    const user = userEvent.setup();

    renderWithLocale(<SignupPage />);
    await fillToPlan(user);
    await user.click(await screen.findByRole("button", { name: t("saas.signup.action.next") }));
    await act(async () => {
      await user.click(screen.getByRole("button", { name: t("saas.signup.action.submit") }));
    });
    await screen.findByTestId("verify-panel");

    await user.type(screen.getByLabelText(/Рамзи тасдиқ/), "123456");
    await act(async () => {
      await user.click(screen.getByTestId("verify-submit"));
    });

    // `code`, на `token`: backend ҳарду номро бо ҳамон `code_hash` муқоиса
    // мекунад ва ду роҳи ҷудо дар мизоҷ ду ҷои хатои эҳтимолӣ месохт.
    await waitFor(() =>
      expect(verifyEmail).toHaveBeenCalledWith({ email: "owner@example.com", code: "123456" })
    );
    expect(await screen.findByTestId("verify-done")).toHaveTextContent(
      t("saas.signup.verify.success")
    );
  }, SLOW);

  it("хатои сервер матни ҚАДАМИ навбатиро медиҳад, на коди хом", async () => {
    const verifyEmail = vi.fn(async () => {
      throw apiError(410, "email_verification_expired");
    });
    const resendVerification = vi.fn(async () => ({ detail: "ok" }));
    auth.state = makeSaasAuth({
      saas: {
        plans: { list: async () => PLANS },
        signup: {
          signup: async () => ({
            access: "a",
            csrf_token: "c",
            company: { id: "company-9", name: "Сохтмон", slug: "sokhtmon" },
          }),
          verifyEmail,
          resendVerification,
        },
      },
    });
    const user = userEvent.setup();

    renderWithLocale(<SignupPage />);
    await fillToPlan(user);
    await user.click(await screen.findByRole("button", { name: t("saas.signup.action.next") }));
    await act(async () => {
      await user.click(screen.getByRole("button", { name: t("saas.signup.action.submit") }));
    });
    await screen.findByTestId("verify-panel");

    await user.type(screen.getByLabelText(/Рамзи тасдиқ/), "000000");
    await act(async () => {
      await user.click(screen.getByTestId("verify-submit"));
    });

    expect(await screen.findByTestId("verify-error")).toHaveTextContent(
      t("saas.signup.verify.error.email_verification_expired")
    );
    expect(screen.queryByText("email_verification_expired")).toBeNull();

    // Роҳи баромад ҲАМОН ҷост, ки хато: тугмаи «аз нав фиристед».
    await act(async () => {
      await user.click(screen.getByTestId("verify-resend"));
    });
    await waitFor(() =>
      expect(resendVerification).toHaveBeenCalledWith({ email: "owner@example.com" })
    );
    // Матн набояд мавҷудияти ҳисобро тасдиқ кунад — ҳамон қоидаи backend.
    expect(await screen.findByTestId("verify-resent")).toHaveTextContent(
      t("saas.signup.verify.resent")
    );
  }, SLOW);

  it("«баъдтар» ҳамоно ба `/onboarding` мебарад — дарвоза МУЛОИМ аст", async () => {
    auth.state = makeSaasAuth({
      saas: {
        plans: { list: async () => PLANS },
        signup: {
          signup: async () => ({
            access: "a",
            csrf_token: "c",
            company: { id: "company-9", name: "Сохтмон", slug: "sokhtmon" },
          }),
          verifyEmail: async () => ({ detail: "ok" }),
          resendVerification: async () => ({ detail: "ok" }),
        },
      },
    });
    const user = userEvent.setup();

    renderWithLocale(<SignupPage />);
    await fillToPlan(user);
    await user.click(await screen.findByRole("button", { name: t("saas.signup.action.next") }));
    await act(async () => {
      await user.click(screen.getByRole("button", { name: t("saas.signup.action.submit") }));
    });
    await screen.findByTestId("verify-panel");

    await act(async () => {
      await user.click(screen.getByTestId("verify-later"));
    });
    await waitFor(() => expect(currentUrl()).toBe("/onboarding"));
  }, SLOW);
});
