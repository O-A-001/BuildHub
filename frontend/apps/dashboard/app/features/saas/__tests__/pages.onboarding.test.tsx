// Тестҳои саҳифаи ОҒОЗИ КОР (`app/(protected)/onboarding/page.tsx`).
//
// Ду доми воқеӣ:
//   1. `onboarding_step_invalid` (422) — саҳифа бояд САБАБИ мошинии
//      `details.reason`-ро ба матни фаҳмо табдил диҳад, на паёми умумии
//      «дархост қабул нашуд»;
//   2. тугмаи «Анҷом» бе қадамҳои ҲАТМӢ ғайрифаъол аст — вагарна корбар
//      ҳамеша 422-и такрориро мегирифт ва сабабро намедид.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import OnboardingPage from "../../../(protected)/onboarding/page";
import {
  apiError,
  makeOnboardingState,
  makeOnboardingStep,
  makeSaasAuth,
} from "./_pageSupport";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const PERMS = ["company.manage"];

beforeEach(() => {
  resetNavigation("/onboarding");
});

afterEach(() => {
  auth.state = null;
});

describe("saas · онбординг: гейт ва пешрафт", () => {
  it("бе иҷозати `company.manage` дастрасӣ манъ аст", async () => {
    auth.state = makeSaasAuth({ permissions: [], saas: { onboarding: { state: async () => makeOnboardingState() } } });
    renderWithLocale(<OnboardingPage />);

    expect(await screen.findByText(t("saas.common.forbidden"))).toBeInTheDocument();
  });

  it("«2 аз 8»-ро аз ҷавоби сервер мегирад", async () => {
    auth.state = makeSaasAuth({
      permissions: PERMS,
      saas: { onboarding: { state: async () => makeOnboardingState() } },
    });
    renderWithLocale(<OnboardingPage />);

    const progress = await screen.findByTestId("onboarding-progress");
    expect(progress).toHaveTextContent("2");
    expect(progress).toHaveTextContent("8");
    // Навор ҳудуди ВОҚЕИРО эълон мекунад (8), на 100.
    expect(screen.getByRole("progressbar", { name: t("saas.onboarding.progress") })).toHaveAttribute(
      "aria-valuemax",
      "8"
    );
  });

  it("номи ҳар қадамро тарҷума мекунад — ҳеҷ коди хом дар DOM", async () => {
    auth.state = makeSaasAuth({
      permissions: PERMS,
      saas: { onboarding: { state: async () => makeOnboardingState() } },
    });
    renderWithLocale(<OnboardingPage />);

    await screen.findByTestId("onboarding-progress");
    // Ҳашт рамзи backend ҳеҷ гоҳ ҳамчун матн намебароянд.
    for (const code of [
      "company_profile",
      "branding",
      "regional",
      "invite_team",
      "first_project",
      "modules",
      "website",
      "finish",
    ]) {
      expect(screen.queryByText(code)).toBeNull();
      expect(screen.getByText(t(`saas.onboardingStep.${code}`))).toBeInTheDocument();
    }
  });
});

describe("saas · онбординг: тугмаи «Анҷом»", () => {
  it("бе қадамҳои ҲАТМӢ ғайрифаъол аст", async () => {
    auth.state = makeSaasAuth({
      permissions: PERMS,
      saas: { onboarding: { state: async () => makeOnboardingState() } },
    });
    renderWithLocale(<OnboardingPage />);

    expect(await screen.findByTestId("onboarding-finish")).toBeDisabled();
    // Ва сабаб ошкоро номбар мешавад.
    expect(screen.getByText(new RegExp(t("saas.onboarding.finishBlocked")))).toBeInTheDocument();
  });

  it("вақте ҳамаи қадамҳои ҳатмӣ қонеъ шаванд, фаъол мешавад", async () => {
    const state = makeOnboardingState({
      steps: makeOnboardingState().steps.map((step) =>
        step.required ? { ...step, satisfied: true } : step
      ),
    });
    auth.state = makeSaasAuth({
      permissions: PERMS,
      saas: { onboarding: { state: async () => state } },
    });
    renderWithLocale(<OnboardingPage />);

    expect(await screen.findByTestId("onboarding-finish")).toBeEnabled();
  });
});

describe("saas · онбординг: қоидаҳои қадам", () => {
  it("тугмаи «Иҷро шуд» бе `satisfied` ғайрифаъол аст", async () => {
    auth.state = makeSaasAuth({
      permissions: PERMS,
      saas: { onboarding: { state: async () => makeOnboardingState() } },
    });
    renderWithLocale(<OnboardingPage />);

    // `first_project` дар fixture `satisfied: false` дорад.
    expect(await screen.findByTestId("onboarding-complete-first_project")).toBeDisabled();
    // `regional` бошад қонеъ шудааст.
    expect(screen.getByTestId("onboarding-complete-regional")).toBeEnabled();
  });

  it("тугмаи «Гузаштан» танҳо барои қадами ҒАЙРИҲАТМӢ вуҷуд дорад", async () => {
    auth.state = makeSaasAuth({
      permissions: PERMS,
      saas: { onboarding: { state: async () => makeOnboardingState() } },
    });
    renderWithLocale(<OnboardingPage />);

    await screen.findByTestId("onboarding-progress");
    expect(screen.getByTestId("onboarding-skip-website")).toBeInTheDocument();
    // Қадами ҳатмӣ 422 `step_is_required` мегирифт — тугма умуман нест.
    expect(screen.queryByTestId("onboarding-skip-first_project")).toBeNull();
  });

  it("`onboarding_step_invalid` сабаби ВОҚЕИРО нишон медиҳад", async () => {
    const completeStep = vi.fn(async () => {
      throw apiError(422, "onboarding_step_invalid", {
        details: { step: "regional", reason: "completion_check_failed" },
      });
    });
    auth.state = makeSaasAuth({
      permissions: PERMS,
      saas: {
        onboarding: {
          state: async () =>
            makeOnboardingState({
              steps: [makeOnboardingStep({ code: "regional", order: 3, satisfied: true })],
            }),
          completeStep,
        },
      },
    });
    const user = userEvent.setup();
    renderWithLocale(<OnboardingPage />);

    await user.click(await screen.findByTestId("onboarding-complete-regional"));

    await waitFor(() => expect(completeStep).toHaveBeenCalledWith("regional"));
    // Маҳз САБАБ, на паёми умумии сервер.
    expect(
      await screen.findByText(t("saas.onboarding.reason.completion_check_failed"))
    ).toBeInTheDocument();
    expect(screen.queryByText("completion_check_failed")).toBeNull();
  });
});
