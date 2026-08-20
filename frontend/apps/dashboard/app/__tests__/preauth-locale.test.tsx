// Ҳар экрани ТО-ВУРУД бояд интихобкунандаи забон дошта бошад.
//
// *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД ***
// Интихобкунанда ТАНҲО дар `/login` ва `/signup` буд. Экранҳои `/field/login`,
// `/reset-password` ва `/accept-invitation` ҳеҷ роҳи иваз кардани забон
// надоштанд — ҳол он ки маҳз онҳо аз ИСТИНОДИ ПОЧТА кушода мешаванд, вақте ки
// корбар ҳанӯз ҳеҷ профил надорад, ки забонашро эълон кунад. Корбари русзабон
// саҳифаи «Пароли нав»-ро бо забони пешфарзи тоҷикӣ мехонд ва ҳалқаи баста
// мегирифт: барои иваз кардани забон бояд аввал ворид мешуд, вале барои ворид
// шудан ҳамон саҳифаро хондан лозим буд.
//
// Ин ҷо ҳам ҲУЗУР ва ҳам КОР санҷида мешавад: клик ба тугма матни экранро
// воқеан ба забони дигар мегардонад — бе ҳеҷ сессия ва бе ҳеҷ дархост.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { LOCALES, translate } from "@buildhub/i18n";

import { renderWithLocale } from "../components/__tests__/_harness/render";
import { resetNavigation } from "../components/__tests__/_harness/nextNavigation";
import { makeAuthState } from "../components/__tests__/_harness/stubs";
import LoginPage from "../login/page";
import FieldLoginPage from "../(field)/field/login/page";
import ResetPasswordPage from "../reset-password/page";
import AcceptInvitationPage from "../accept-invitation/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const SCREENS: Array<[string, string, () => React.ReactElement]> = [
  ["/login", "login-locale-switcher", () => <LoginPage />],
  ["/field/login", "field-login-locale-switcher", () => <FieldLoginPage />],
  ["/reset-password", "reset-locale-switcher", () => <ResetPasswordPage />],
  ["/accept-invitation", "accept-locale-switcher", () => <AcceptInvitationPage />],
];

beforeEach(() => {
  resetNavigation("/login");
  auth.state = makeAuthState({ permissions: [] });
});

describe("экранҳои то-вуруд: интихобкунандаи забон", () => {
  for (const [route, testId, render] of SCREENS) {
    it(`${route} интихобкунандаи забонро бо ҲАР СЕ забон нишон медиҳад`, async () => {
      renderWithLocale(render());

      const group = (await screen.findAllByTestId(testId))[0];
      expect(group).toBeDefined();
      // Ҳамон рӯйхати ЯГОНА, на ду тугмаи сахткодшуда: забони чорум ин ҷоро
      // худ ба худ мегирад.
      for (const code of LOCALES) {
        expect(
          within(group as HTMLElement).getByRole("button", {
            name: translate("tg", `locale.${code}`),
          })
        ).toBeInTheDocument();
      }
    });

    it(`${route}: клик забони саҳифаро БЕ сессия иваз мекунад`, async () => {
      const user = userEvent.setup();
      renderWithLocale(render(), { locale: "tg" });

      const group = (await screen.findAllByTestId(testId))[0] as HTMLElement;
      const russian = within(group).getByRole("button", {
        name: translate("tg", "locale.ru"),
      });
      expect(russian).toHaveAttribute("aria-pressed", "false");

      await user.click(russian);

      // Худи тугма акнун «фишурда» аст ва ин ҳолат аз `useLocale()` меояд —
      // яъне тамоми дарахти зер аллакай русӣ render шудааст.
      const after = (await screen.findAllByTestId(testId))[0] as HTMLElement;
      expect(
        within(after).getByRole("button", { name: translate("ru", "locale.ru") })
      ).toHaveAttribute("aria-pressed", "true");
      expect(
        within(after).getByRole("button", { name: translate("ru", "locale.tg") })
      ).toHaveAttribute("aria-pressed", "false");
      // Интихоб дар ҳамин браузер боқӣ мемонад (`app/locale.tsx::writeStorage`).
      expect(window.localStorage.getItem("bh.locale")).toBe("ru");
    });
  }

  it("гурӯҳ номи дастрас дорад (на танҳо се тугмаи бе ном)", async () => {
    renderWithLocale(<LoginPage />);
    const group = await screen.findByRole("group", {
      name: translate("tg", "nav.language"),
    });
    expect(group).toBeInTheDocument();
  });
});
