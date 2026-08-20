// Экрани ВУРУДи консол бояд интихобкунандаи забон дошта бошад.
//
// *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД ***
// Интихобкунанда ТАНҲО дар `(platform)/layout.tsx` буд — ПАСИ вуруд. Вале маҳз
// саҳифаи `/platform/login` матнҳои нозуктаринро дорад: «рамзи TOTP», «шумо
// ҳақ надоред» (404-и қасдан) ва хатоҳои вуруд. Админи НАВи платформа ҳанӯз
// ҳеҷ профил надорад, ки забонашро эълон кунад, ва то ворид шудан роҳи
// ивазкунӣ надошт.

import React from "react";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { LOCALES, translate } from "@buildhub/i18n";
import LoginPage from "../../login/page";
import { resetNavigation } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/platformFetch";
import { renderPlatform } from "./_harness/render";

/** Сессияи набуда: `refresh` 401 медиҳад ва провайдер ба ҳолати меҳмон меафтад. */
const GUEST = { "/platform/auth/refresh/": apiError(401, "authentication_required") };

describe("консол: интихобкунандаи забон дар экрани вуруд", () => {
  beforeEach(() => {
    resetNavigation("/login");
    installFetch(GUEST);
  });

  it("ҳар СЕ забонро нишон медиҳад", async () => {
    renderPlatform(<LoginPage />);

    const select = (await screen.findByTestId(
      "platform-login-locale-switcher"
    )) as HTMLSelectElement;
    for (const code of LOCALES) {
      expect(
        within(select).getByRole("option", {
          name: translate("tg", `platform.common.language.${code}`),
        })
      ).toBeInTheDocument();
    }
  });

  it("интихоб забони саҳифаро БЕ сессия иваз мекунад", async () => {
    const user = userEvent.setup();
    renderPlatform(<LoginPage />);

    const select = (await screen.findByTestId(
      "platform-login-locale-switcher"
    )) as HTMLSelectElement;
    expect(select.value).toBe("tg");

    await user.selectOptions(select, "ru");

    expect(
      await screen.findByRole("heading", { name: translate("ru", "platform.auth.login.title") })
    ).toBeInTheDocument();
    expect(window.localStorage.getItem("bh.locale")).toBe("ru");
  });
});
