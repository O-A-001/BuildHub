// Саҳифаи барқарорсозии парол: роҳи ВОҚЕИИ транспорт + матни i18n.
//
// *** ЧАРО ИН ҶО `renderPortal` ИСТИФОДА НАМЕШАВАД ***
// Ёвари муштарак дарахтро дар `CustomerAuthProvider` мепечонад ва он ҳангоми
// mount `POST /portal/auth/refresh/` мефиристад. Барои ҳар экрани ДОХИЛИ
// кабинет ин дуруст аст, вале маҳз ин ҷо он савол мекушт: «оё саҳифаи
// барқарорсозӣ ба қабати сессия даст мерасонад ё не». Он бояд НАРАСОНАД —
// корбар меҳмон аст ва ҳар дархости иловагӣ ба сессия хатари паҳншавии
// токен мебуд. Бинобар ин ин ҷо танҳо `LocaleProvider` печонида мешавад ва
// тест ошкоро талаб мекунад, ки ҳеҷ роҳи `/portal/` ва ҳеҷ `Authorization`
// нарафтааст.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import ResetPasswordPage from "../page";
import { LocaleProvider } from "../../locale";
import {
  apiError,
  installFetch,
  type InstalledFetch,
} from "../../components/__tests__/_harness/portalFetch";
import { resetNavigation } from "../../components/__tests__/_harness/nextNavigation";

const t = (key: string): string => translate("tg", key);

const REQUEST_PATH = "/auth/password/reset/";
const CONFIRM_PATH = "/auth/password/reset/confirm/";

/** Ҷавоби ЯГОНАИ backend — новобаста аз он ки чунин почта ҳаст ё не. */
const SAME_ANSWER = {
  status: 200,
  body: { detail: "Агар ин e-mail дар система бошад, дастури барқарорсозии парол фиристода шуд." },
};

const CID = "aaaaaaaa-1111-4222-8333-444444444444";
const TOKEN = "raw-reset-token";

function renderReset() {
  return render(
    <LocaleProvider>
      <ResetPasswordPage />
    </LocaleProvider>
  );
}

/**
 * Дархостҳои `.../auth/password/reset/` (БЕ `confirm/`).
 *
 * Муқоисаи оддии `endsWith(REQUEST_PATH)` кор намекунад: роҳи `confirm` низ
 * бо ҳамон сатр ОҒОЗ мешавад ва ҳар санҷиши «дархост рафт?» ҳарду зинаро
 * якҷоя мешумурд.
 */
function requestCalls(http: InstalledFetch) {
  return http.calls.filter((call) => call.url.endsWith(REQUEST_PATH));
}

function confirmCalls(http: InstalledFetch) {
  return http.calls.filter((call) => call.url.endsWith(CONFIRM_PATH));
}

describe("reset password — зинаи 1 (дархости истинод)", () => {
  let http: InstalledFetch;

  beforeEach(() => {
    resetNavigation("/reset-password");
  });

  it("формаи дархостро бо матни портал нишон медиҳад", async () => {
    http = installFetch({});
    renderReset();

    expect(
      await screen.findByRole("heading", {
        name: t("customerPortal.auth.reset.request.title"),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(t("customerPortal.auth.reset.request.email"))
    ).toBeInTheDocument();
    expect(requestCalls(http)).toEqual([]);
  });

  it("формаи холиро намефиристад", async () => {
    http = installFetch({});
    const user = userEvent.setup();
    renderReset();

    await user.click(
      await screen.findByRole("button", { name: t("customerPortal.auth.reset.request.submit") })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      t("customerPortal.auth.reset.request.error.required")
    );
    expect(requestCalls(http)).toEqual([]);
  });

  it("ба `/auth/password/reset/` мезанад ва ҷавоби НЕЙТРАЛӢ нишон медиҳад", async () => {
    http = installFetch({ [REQUEST_PATH]: SAME_ANSWER });
    const user = userEvent.setup();
    renderReset();

    await user.type(
      await screen.findByLabelText(t("customerPortal.auth.reset.request.email")),
      "real@example.com"
    );
    await user.click(
      screen.getByRole("button", { name: t("customerPortal.auth.reset.request.submit") })
    );

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent(t("customerPortal.auth.reset.request.sent"));

    const call = requestCalls(http)[0];
    expect(call?.method).toBe("POST");
    expect(call?.body).toEqual({ email: "real@example.com" });
  });

  it("сессияи порталро тамоман даст намерасонад", async () => {
    http = installFetch({ [REQUEST_PATH]: SAME_ANSWER });
    const user = userEvent.setup();
    renderReset();

    await user.type(
      await screen.findByLabelText(t("customerPortal.auth.reset.request.email")),
      "real@example.com"
    );
    await user.click(
      screen.getByRole("button", { name: t("customerPortal.auth.reset.request.submit") })
    );
    await screen.findByRole("status");

    // Ҳеҷ refresh, ҳеҷ `/portal/…` — ва ҳеҷ сарлавҳаи `Authorization`.
    expect(http.calls.some((call) => call.url.includes("/portal/"))).toBe(false);
    const init = http.mock.mock.calls[0]?.[1] as RequestInit | undefined;
    const headers = new Headers(init?.headers);
    expect(headers.has("Authorization")).toBe(false);
  });

  it("ҳадди суръатро ба матни фаҳмо табдил медиҳад", async () => {
    http = installFetch({ [REQUEST_PATH]: apiError(429, "rate_limited") });
    const user = userEvent.setup();
    renderReset();

    await user.type(
      await screen.findByLabelText(t("customerPortal.auth.reset.request.email")),
      "real@example.com"
    );
    await user.click(
      screen.getByRole("button", { name: t("customerPortal.auth.reset.request.submit") })
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t("customerPortal.auth.reset.request.error.rateLimited"));
    expect(alert.textContent).not.toContain("rate_limited");
  });
});

describe("reset password — зинаи 2 (пароли нав)", () => {
  let http: InstalledFetch;

  beforeEach(() => {
    resetNavigation(`/reset-password?cid=${CID}&token=${TOKEN}`);
  });

  it("бо истиноди пурра формаи пароли навро мекушояд", async () => {
    http = installFetch({});
    renderReset();

    expect(
      await screen.findByRole("heading", {
        name: t("customerPortal.auth.reset.confirm.title"),
      })
    ).toBeInTheDocument();
    // Формаи зинаи 1 ин ҷо набояд бошад.
    expect(
      screen.queryByLabelText(t("customerPortal.auth.reset.request.email"))
    ).not.toBeInTheDocument();
    expect(http.calls).toEqual([]);
  });

  it("паролҳои номувофиқро бе дархост рад мекунад", async () => {
    http = installFetch({});
    const user = userEvent.setup();
    renderReset();

    await user.type(
      await screen.findByLabelText(t("customerPortal.auth.reset.confirm.password")),
      "N3w-Str0ng-Passw0rd!"
    );
    await user.type(
      screen.getByLabelText(t("customerPortal.auth.reset.confirm.passwordConfirm")),
      "something-else"
    );
    await user.click(
      screen.getByRole("button", { name: t("customerPortal.auth.reset.confirm.submit") })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      t("customerPortal.auth.reset.confirm.error.mismatch")
    );
    expect(confirmCalls(http)).toEqual([]);
  });

  it("`cid`/`token`-и истинодро ба backend мефиристад ва сессияи нав НАМЕГИРАД", async () => {
    http = installFetch({
      [CONFIRM_PATH]: { status: 200, body: { detail: "Парол иваз шуд." } },
    });
    const user = userEvent.setup();
    renderReset();

    await user.type(
      await screen.findByLabelText(t("customerPortal.auth.reset.confirm.password")),
      "N3w-Str0ng-Passw0rd!"
    );
    await user.type(
      screen.getByLabelText(t("customerPortal.auth.reset.confirm.passwordConfirm")),
      "N3w-Str0ng-Passw0rd!"
    );
    await user.click(
      screen.getByRole("button", { name: t("customerPortal.auth.reset.confirm.submit") })
    );

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        t("customerPortal.auth.reset.confirm.success")
      );
    });

    const call = confirmCalls(http)[0];
    expect(call?.method).toBe("POST");
    expect(call?.body).toEqual({
      challenge_id: CID,
      token: TOKEN,
      new_password: "N3w-Str0ng-Passw0rd!",
    });
    // Ҳеҷ гузариш ба кабинет ва ҳеҷ дархости профил: тасдиқ сессия намедиҳад.
    expect(http.calls.some((call) => call.url.includes("/portal/"))).toBe(false);
  });

  it.each([
    ["otp_invalid", "customerPortal.auth.reset.confirm.error.linkInvalid"],
    ["otp_expired", "customerPortal.auth.reset.confirm.error.linkExpired"],
    ["otp_blocked", "customerPortal.auth.reset.confirm.error.linkBlocked"],
    ["validation_error", "customerPortal.auth.reset.confirm.error.weakPassword"],
  ])("коди `%s`-ро ба қадами навбатии фаҳмо табдил медиҳад", async (code, key) => {
    http = installFetch({ [CONFIRM_PATH]: apiError(401, code) });
    const user = userEvent.setup();
    renderReset();

    await user.type(
      await screen.findByLabelText(t("customerPortal.auth.reset.confirm.password")),
      "N3w-Str0ng-Passw0rd!"
    );
    await user.type(
      screen.getByLabelText(t("customerPortal.auth.reset.confirm.passwordConfirm")),
      "N3w-Str0ng-Passw0rd!"
    );
    await user.click(
      screen.getByRole("button", { name: t("customerPortal.auth.reset.confirm.submit") })
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t(key));
    expect(alert.textContent).not.toContain(code);
  });
});

describe("reset password — истиноди нопурра", () => {
  it("бо танҳо `token` (бе `cid`) корбарро дар давр намемонад", async () => {
    resetNavigation(`/reset-password?token=${TOKEN}`);
    installFetch({});
    renderReset();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      t("customerPortal.auth.reset.confirm.error.missingLink")
    );
  });
});
