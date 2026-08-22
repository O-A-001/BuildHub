// Экранҳои ТО-ВУРУДи портали муштарӣ бояд интихобкунандаи забон дошта бошанд.
//
// *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД ***
// Интихобкунанда ТАНҲО дар `(portal)/layout.tsx` буд — ПАСИ вуруд. Харидор ба
// портал аз ИСТИНОДИ ПОЧТА меояд (`/activate`, `/reset-password`) ё ба `/login`
// мезанад, ва дар ҳеҷ кадоме аз онҳо роҳи иваз кардани забон надошт. Ҳалқаи
// баста: барои дидани интихобкунанда бояд ворид мешуд, барои ворид шудан бояд
// саҳифаи нофаҳморо мехонд.
//
// Ин экрани МУШТАРӢ аст — ҷое, ки корбар аз ҳама камтар омодагӣ дорад.

import React from "react";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { LOCALES, translate } from "@buildhub/i18n";
import LoginPage from "../../login/page";
import ActivatePage from "../../activate/page";
import ResetPasswordPage from "../../reset-password/page";
import { resetNavigation, setTestLocation } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/portalFetch";
import { renderPortal } from "./_harness/render";

/** Ҷавобҳои «сессия нест» — ҳолати оддии экрани то-вуруд. */
const NO_SESSION = { "/portal/auth/refresh/": apiError(401, "customer_not_found") };

const SCREENS: Array<[string, string, () => React.ReactElement]> = [
  ["/login", "portal-login-locale-switcher", () => <LoginPage />],
  ["/activate", "portal-activate-locale-switcher", () => <ActivatePage />],
  ["/reset-password", "portal-reset-locale-switcher", () => <ResetPasswordPage />],
];

describe("портал: интихобкунандаи забон дар экранҳои то-вуруд", () => {
  beforeEach(() => {
    resetNavigation("/login");
    installFetch(NO_SESSION);
  });

  for (const [route, testId, render] of SCREENS) {
    it(`${route} интихобкунандаи забонро бо ҲАР СЕ забон нишон медиҳад`, async () => {
      setTestLocation(`${route}?token=e2e-token`);
      renderPortal(render());

      const select = (await screen.findAllByTestId(testId))[0] as HTMLSelectElement;
      for (const code of LOCALES) {
        expect(
          within(select).getByRole("option", {
            name: translate("tg", `customerPortal.common.language.${code}`),
          })
        ).toBeInTheDocument();
      }
    });

    it(`${route}: интихоб забони саҳифаро БЕ сессия иваз мекунад`, async () => {
      const user = userEvent.setup();
      setTestLocation(`${route}?token=e2e-token`);
      renderPortal(render());

      const select = (await screen.findAllByTestId(testId))[0] as HTMLSelectElement;
      expect(select.value).toBe("tg");

      await user.selectOptions(select, "ru");

      // Тамоми дарахт акнун русӣ render шудааст — тамғаи худи интихобкунанда
      // низ (он аз ҳамон `useLocale()` мегирад).
      expect(
        await screen.findByText(translate("ru", "customerPortal.common.language.label"))
      ).toBeInTheDocument();
      // Интихоб дар ҳамин браузер боқӣ мемонад (`app/locale.tsx`).
      expect(window.localStorage.getItem("bh.locale")).toBe("ru");
    });
  }
});
