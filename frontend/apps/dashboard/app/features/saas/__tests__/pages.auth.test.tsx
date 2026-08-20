// Саҳифаҳои ОММАВИИ занҷири ҳисоб (Phase 19).
//
// Ҳар се саҳифаи ин файл камбудии P0 буданд — на «нопурра», балки НАБУДА:
//
//   * `/accept-invitation` — `POST /invitations/accept/` пурра кор мекард
//     (AllowAny, throttle, `@idempotent`), вале дар frontend на саҳифа буд ва
//     на методи api-client. Даъватшуда токенро мегирифт ва бо он ҳеҷ кор
//     карда наметавонист;
//   * `/reset-password` — саҳифаи барқарорсозӣ ТАНҲО дар портали муштарӣ
//     вуҷуд дошт ва дар `/login` ҳатто линке набуд, ки ҷараёнро оғоз кунад;
//   * `/security` — `2fa/setup|confirm|disable` пурра кор мекарданд, вале
//     ҳеҷ даъваткунанда надоштанд, дар ҳоле ки консоли платформа TOTP-и
//     тасдиқшударо ҲАТМӢ мекунад.
//
// Ҳамаи матнҳо аз луғат гирифта мешаванд (`translate("tg", …)`): муқоиса бо
// сатри сахткодшуда рӯзи тағйири матн сурх мешуд ва ҳеҷ камбудии воқеиро
// нишон намедод.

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
import AcceptInvitationPage from "../../../accept-invitation/page";
import ResetPasswordPage from "../../../reset-password/page";
import AccountSecurityPage from "../../../security/page";
import LoginPage from "../../../login/page";
import { apiError, makeSaasAuth } from "./_pageSupport";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const SLOW = 20_000;

/** `AuthState` бо методҳои РЕШАИ `ApiClient` (на домени `saas`). */
function authWithClient(client: Record<string, unknown>): AuthState {
  const base = makeSaasAuth();
  const merged = { ...(base.client as unknown as object), ...client };
  return { ...base, client: merged as unknown as AuthState["client"] };
}

beforeEach(() => {
  resetNavigation("/");
});

afterEach(() => {
  auth.state = null;
});

// ===========================================================================
// 1. Қабули даъват
// ===========================================================================
describe("saas · қабули даъват", () => {
  it("токенро аз `?token=` мегирад ва бо `Idempotency-Key` мефиристад", async () => {
    const accept = vi.fn(async () => ({ membership_id: "m-1", company_id: "c-1" }));
    auth.state = makeSaasAuth({ saas: { members: { accept } } as never });
    setTestLocation("/accept-invitation?token=raw-token-1");
    const user = userEvent.setup();

    renderWithLocale(<AcceptInvitationPage />);

    await user.type(screen.getByLabelText(/Ном/), "Аҳмад");
    await user.type(screen.getByLabelText(/^Парол/), "N3w-Str0ng-Passw0rd!");
    await user.type(screen.getByLabelText(/Такрори парол/), "N3w-Str0ng-Passw0rd!");
    await act(async () => {
      await user.click(screen.getByTestId("accept-submit"));
    });

    await waitFor(() => expect(accept).toHaveBeenCalledTimes(1));
    const [body, key] = accept.mock.calls[0] as unknown as [Record<string, unknown>, string];
    expect(body.token).toBe("raw-token-1");
    expect(body.first_name).toBe("Аҳмад");
    // `@idempotent("invitation_accept")` бе `required=False` аст: бе сарлавҳа
    // сервер ФАВРАН 400 `idempotency_key_missing` медиҳад.
    expect(typeof key).toBe("string");
    expect(key.length).toBeGreaterThan(0);

    // Ҳеҷ гузариши ХУДКОР: қабул сессия НАМЕДИҲАД, бинобар ин корбар ошкоро
    // ба вуруд меравад.
    expect(await screen.findByTestId("accept-success")).toHaveTextContent(
      t("saas.members.accept.success")
    );
    expect(currentUrl()).toBe("/accept-invitation?token=raw-token-1");
  }, SLOW);

  it("`invitation_expired` матни ҶУДО мегирад, на «нодуруст»", async () => {
    const accept = vi.fn(async () => {
      throw apiError(409, "invitation_expired");
    });
    auth.state = makeSaasAuth({ saas: { members: { accept } } as never });
    setTestLocation("/accept-invitation?token=raw-token-2");
    const user = userEvent.setup();

    renderWithLocale(<AcceptInvitationPage />);
    await user.type(screen.getByLabelText(/Ном/), "Аҳмад");
    await user.type(screen.getByLabelText(/^Парол/), "N3w-Str0ng-Passw0rd!");
    await user.type(screen.getByLabelText(/Такрори парол/), "N3w-Str0ng-Passw0rd!");
    await act(async () => {
      await user.click(screen.getByTestId("accept-submit"));
    });

    expect(await screen.findByTestId("accept-error")).toHaveTextContent(
      t("saas.members.accept.error.invitation_expired")
    );
    // Ду коди ҷудо -> ду матни ҷудо; вагарна корбар намедонист, ки гуноҳи ӯ
    // нест ва танҳо даъвати нав лозим аст.
    expect(t("saas.members.accept.error.invitation_expired")).not.toBe(
      t("saas.members.accept.error.invitation_invalid")
    );
    expect(screen.queryByText("invitation_expired")).toBeNull();
  }, SLOW);

  it("ба ҳисоби МАВҶУД парол намепурсад ва онро намефиристад", async () => {
    // 【ХАТОИ ВОҚЕӢ, КИ ИН ТЕСТ МЕБАНДАД】Дар стеки зинда чен карда шуд:
    //     қабул бо пароли НАВ   -> 201 «шумо ҳамроҳ шудед»
    //     вуруд бо пароли НАВ   -> 401
    //     вуруд бо пароли КӮҲНА -> 200
    // Яъне формаи ҳатман пароли ҳатмиро талабкунанда чизе мегирифт, ки
    // backend хомӯшона мепартофт.
    const accept = vi
      .fn()
      .mockRejectedValueOnce(apiError(409, "invitation_account_exists"))
      .mockResolvedValueOnce({ membership_id: "m-9", company_id: "c-9" });
    auth.state = makeSaasAuth({ saas: { members: { accept } } as never });
    setTestLocation("/accept-invitation?token=raw-token-9");
    const user = userEvent.setup();

    renderWithLocale(<AcceptInvitationPage />);
    await user.type(screen.getByLabelText(/Ном/), "Аҳмад");
    await user.type(screen.getByLabelText(/^Парол/), "N3w-Str0ng-Passw0rd!");
    await user.type(screen.getByLabelText(/Такрори парол/), "N3w-Str0ng-Passw0rd!");
    await act(async () => {
      await user.click(screen.getByTestId("accept-submit"));
    });

    // 409 хато НЕСТ, балки маълумот: майдонҳо мераванд ва сабаб гуфта мешавад.
    expect(await screen.findByTestId("accept-existing-account")).toHaveTextContent(
      t("saas.members.accept.existing.notice")
    );
    expect(screen.queryByTestId("accept-error")).toBeNull();
    expect(screen.queryByLabelText(/^Парол/)).toBeNull();
    expect(screen.queryByLabelText(/Такрори парол/)).toBeNull();

    await act(async () => {
      await user.click(screen.getByTestId("accept-submit"));
    });

    await waitFor(() => expect(accept).toHaveBeenCalledTimes(2));
    const [second] = accept.mock.calls[1] as unknown as [Record<string, unknown>, string];
    // Дархости дуюм ТАНҲО токен дорад: на парол ва на ном — профил ба ҳамаи
    // ширкатҳои ҳамон одам тааллуқ дорад.
    expect(second).toEqual({ token: "raw-token-9" });

    // Матни муваффақият низ дигар аст: «бо пароли ҲАМЕШАГИИ худ ворид шавед».
    expect(await screen.findByTestId("accept-success")).toBeInTheDocument();
    expect(
      screen.getByText(t("saas.members.accept.existing.successHint"))
    ).toBeInTheDocument();
    expect(t("saas.members.accept.existing.successHint")).not.toBe(
      t("saas.members.accept.successHint")
    );
  }, SLOW);

  it("бе токен формаро умуман намефиристад", async () => {
    const accept = vi.fn(async () => ({ membership_id: "m-1", company_id: "c-1" }));
    auth.state = makeSaasAuth({ saas: { members: { accept } } as never });
    setTestLocation("/accept-invitation");
    const user = userEvent.setup();

    renderWithLocale(<AcceptInvitationPage />);

    expect(await screen.findByTestId("accept-no-token")).toHaveTextContent(
      t("saas.members.accept.error.missingToken")
    );
    await user.click(screen.getByTestId("accept-submit"));
    expect(accept).not.toHaveBeenCalled();
  }, SLOW);
});

// ===========================================================================
// 2. Барқарорсозии пароли КОРМАНД
// ===========================================================================
describe("saas · барқарорсозии пароли корманд", () => {
  it("дар саҳифаи вуруд линки барқарорсозӣ ҳаст", async () => {
    auth.state = makeSaasAuth();
    setTestLocation("/login");

    renderWithLocale(<LoginPage />);

    const link = await screen.findByTestId("login-forgot-password");
    expect(link).toHaveTextContent(t("auth.forgotPassword"));
    expect(link).toHaveAttribute("href", "/reset-password");
  }, SLOW);

  it("зинаи 1 ҳеҷ гоҳ намегӯяд «нома фиристода шуд» — танҳо «агар…»", async () => {
    const requestPasswordReset = vi.fn(async () => ({ detail: "ok" }));
    auth.state = authWithClient({ requestPasswordReset });
    setTestLocation("/reset-password");
    const user = userEvent.setup();

    renderWithLocale(<ResetPasswordPage />);
    await user.type(screen.getByTestId("reset-email"), "staff@example.com");
    await act(async () => {
      await user.click(screen.getByRole("button", { name: t("auth.reset.request.submit") }));
    });

    await waitFor(() => expect(requestPasswordReset).toHaveBeenCalledWith("staff@example.com"));
    const sent = await screen.findByTestId("reset-sent");
    expect(sent).toHaveTextContent(t("auth.reset.request.sent"));
    // Матн бояд ШАРТӢ бошад: сервер барои почтаи мавҷуда ва мавҷуднабуда ЯК
    // ҷавоб медиҳад ва UI набояд онро ошкор кунад.
    expect(t("auth.reset.request.sent").startsWith("Агар")).toBe(true);
  }, SLOW);

  it("зинаи 2 аз `?cid=&token=` кушода мешавад ва паролро мегузорад", async () => {
    const confirmPasswordReset = vi.fn(async () => ({ detail: "ok" }));
    auth.state = authWithClient({ confirmPasswordReset });
    setTestLocation("/reset-password?cid=ch-1&token=tok-1");
    const user = userEvent.setup();

    renderWithLocale(<ResetPasswordPage />);
    await user.type(screen.getByTestId("reset-password"), "N3w-Str0ng-Passw0rd!");
    await user.type(screen.getByTestId("reset-password-confirm"), "N3w-Str0ng-Passw0rd!");
    await act(async () => {
      await user.click(screen.getByRole("button", { name: t("auth.reset.confirm.submit") }));
    });

    await waitFor(() =>
      expect(confirmPasswordReset).toHaveBeenCalledWith("ch-1", "tok-1", "N3w-Str0ng-Passw0rd!")
    );
    expect(await screen.findByTestId("reset-done")).toHaveTextContent(
      t("auth.reset.confirm.success")
    );
    // Ҳеҷ гузариши худкор: тасдиқи барқарорсозӣ сессия НАМЕДИҲАД.
    expect(currentUrl()).toBe("/reset-password?cid=ch-1&token=tok-1");
  }, SLOW);

  it("`otp_expired` роҳи баромадро мегӯяд, на коди хом", async () => {
    const confirmPasswordReset = vi.fn(async () => {
      throw apiError(401, "otp_expired");
    });
    auth.state = authWithClient({ confirmPasswordReset });
    setTestLocation("/reset-password?cid=ch-1&token=tok-1");
    const user = userEvent.setup();

    renderWithLocale(<ResetPasswordPage />);
    await user.type(screen.getByTestId("reset-password"), "N3w-Str0ng-Passw0rd!");
    await user.type(screen.getByTestId("reset-password-confirm"), "N3w-Str0ng-Passw0rd!");
    await act(async () => {
      await user.click(screen.getByRole("button", { name: t("auth.reset.confirm.submit") }));
    });

    expect(await screen.findByTestId("reset-error")).toHaveTextContent(
      t("auth.reset.confirm.error.linkExpired")
    );
    expect(screen.queryByText("otp_expired")).toBeNull();
  }, SLOW);
});

// ===========================================================================
// 3. Танзими 2FA
// ===========================================================================
describe("saas · танзими 2FA", () => {
  it("сирр ва `otpauth://`-ро нишон медиҳад, баъд рамзҳои барқарорсозиро", async () => {
    const setupTotp = vi.fn(async () => ({
      secret: "JBSWY3DPEHPK3PXP",
      provisioning_uri: "otpauth://totp/BuildHub:owner@example.com?secret=JBSWY3DPEHPK3PXP",
    }));
    const confirmTotp = vi.fn(async () => ({ recovery_codes: ["1111111111", "2222222222"] }));
    auth.state = authWithClient({ setupTotp, confirmTotp, disableTotp: vi.fn() });
    setTestLocation("/security");
    const user = userEvent.setup();

    renderWithLocale(<AccountSecurityPage />);

    await act(async () => {
      await user.click(await screen.findByTestId("twofactor-start"));
    });
    // Парол ҳангоми насби АВВАЛИН фиристода НАМЕШАВАД: сатри холӣ ба
    // `check_password("")` мерафт ва серверро бе сабаб рад мекунонд.
    await waitFor(() => expect(setupTotp).toHaveBeenCalledWith(undefined));
    expect(await screen.findByTestId("twofactor-secret")).toHaveTextContent("JBSWY3DPEHPK3PXP");
    expect(screen.getByTestId("twofactor-uri")).toHaveTextContent("otpauth://totp/BuildHub");

    await user.type(screen.getByLabelText(/Рамзи шашрақама/), "123456");
    await act(async () => {
      await user.click(screen.getByTestId("twofactor-confirm"));
    });

    await waitFor(() => expect(confirmTotp).toHaveBeenCalledWith("123456"));
    const recovery = await screen.findByTestId("twofactor-recovery");
    expect(recovery).toHaveTextContent("1111111111");
    expect(recovery).toHaveTextContent(t("saas.security.recoveryHint"));
    // Сирр аз экран бардошта мешавад: он аллакай ФАЪОЛ шуд.
    expect(screen.queryByTestId("twofactor-secret")).toBeNull();
  }, SLOW);

  it("пароли нодуруст ҳангоми ИВАЗИ дастгоҳ матни худро мегирад", async () => {
    const setupTotp = vi.fn(async () => {
      throw apiError(401, "invalid_credentials");
    });
    auth.state = authWithClient({ setupTotp, confirmTotp: vi.fn(), disableTotp: vi.fn() });
    setTestLocation("/security");
    const user = userEvent.setup();

    renderWithLocale(<AccountSecurityPage />);
    // ДУ майдон ҳамон нишонаро доранд («Пароли ҷорӣ»: иваз ва хомӯш) —
    // интихоб бо `data-testid` меравад, вагарна тест худаш номуайян мешуд.
    await user.type(await screen.findByTestId("twofactor-setup-password"), "wrong-password");
    await act(async () => {
      await user.click(screen.getByTestId("twofactor-start"));
    });

    await waitFor(() => expect(setupTotp).toHaveBeenCalledWith("wrong-password"));
    expect(await screen.findByTestId("twofactor-error")).toHaveTextContent(
      t("saas.security.error.invalid_credentials")
    );
    expect(screen.queryByText("invalid_credentials")).toBeNull();
  }, SLOW);

  it("хомӯш кардан бе парол дархост намефиристад", async () => {
    const disableTotp = vi.fn(async () => ({ detail: "ok" }));
    auth.state = authWithClient({ setupTotp: vi.fn(), confirmTotp: vi.fn(), disableTotp });
    setTestLocation("/security");
    const user = userEvent.setup();

    renderWithLocale(<AccountSecurityPage />);
    await act(async () => {
      await user.click(await screen.findByTestId("twofactor-disable"));
    });

    expect(disableTotp).not.toHaveBeenCalled();
    expect(await screen.findByTestId("twofactor-error")).toHaveTextContent(
      t("saas.security.error.required")
    );
  }, SLOW);
});

// ===========================================================================
// 4. Иваз кардани парол ва бастани сессияҳо
// ===========================================================================
//
// Ҳарду сарҳад аз Phase 1 кор мекунанд ва то Phase 19 СИФР даъваткунанда
// доштанд: корманд паролашро иваз карда наметавонист (маҷбур буд ҷараёни
// «фаромӯш кардам»-ро аз почта гузарад) ва пас аз гум шудани дастгоҳ ҳеҷ
// роҳи бастани сессияҳои бегона надошт.
describe("saas · пароли ҳисоб ва сессияҳо", () => {
  it("паролро иваз мекунад ва сессияи ҶОРИРО низ мебандад", async () => {
    const changePassword = vi.fn(async () => ({ detail: "ok" }));
    const logout = vi.fn(async () => undefined);
    const base = makeSaasAuth();
    auth.state = {
      ...base,
      logout,
      client: { ...(base.client as unknown as object), changePassword } as unknown as
        AuthState["client"],
    };
    setTestLocation("/security");
    const user = userEvent.setup();

    renderWithLocale(<AccountSecurityPage />);
    await user.type(await screen.findByTestId("account-old-password"), "Old-Passw0rd!");
    await user.type(screen.getByTestId("account-new-password"), "N3w-Str0ng-Passw0rd!");
    await user.type(screen.getByTestId("account-new-password-confirm"), "N3w-Str0ng-Passw0rd!");
    await act(async () => {
      await user.click(screen.getByTestId("account-change-password"));
    });

    await waitFor(() =>
      expect(changePassword).toHaveBeenCalledWith("Old-Passw0rd!", "N3w-Str0ng-Passw0rd!")
    );
    // `services.change_password` ҳамаи сессияҳоро мебандад — ҳамроҳи ҷорӣ.
    // Бе ин ду сатр корбар дар саҳифаи «зинда»-и бо токени мурда мемонд.
    await waitFor(() => expect(logout).toHaveBeenCalled());
    await waitFor(() => expect(currentUrl()).toBe("/login"));
  }, SLOW);

  it("`invalid_password` ва пароли суст матни ҶУДО мегиранд", async () => {
    const changePassword = vi.fn(async () => {
      throw apiError(400, "invalid_password");
    });
    const base = makeSaasAuth();
    auth.state = {
      ...base,
      client: { ...(base.client as unknown as object), changePassword } as unknown as
        AuthState["client"],
    };
    setTestLocation("/security");
    const user = userEvent.setup();

    renderWithLocale(<AccountSecurityPage />);
    await user.type(await screen.findByTestId("account-old-password"), "wrong");
    await user.type(screen.getByTestId("account-new-password"), "N3w-Str0ng-Passw0rd!");
    await user.type(screen.getByTestId("account-new-password-confirm"), "N3w-Str0ng-Passw0rd!");
    await act(async () => {
      await user.click(screen.getByTestId("account-change-password"));
    });

    expect(await screen.findByTestId("account-password-error")).toHaveTextContent(
      t("saas.security.error.invalid_password")
    );
    // Ду ҳолати ҷудо -> ду ҷумла: вагарна корбар намедонист, кадом майдонро
    // ислоҳ кунад.
    expect(t("saas.security.error.invalid_password")).not.toBe(
      t("saas.security.error.weakPassword")
    );
  }, SLOW);

  it("«бастани ҳамаи сессияҳо» худи ҳамин дастгоҳро низ мебарорад", async () => {
    const logoutAll = vi.fn(async () => ({ revoked: 3 }));
    const logout = vi.fn(async () => undefined);
    const base = makeSaasAuth();
    auth.state = {
      ...base,
      logout,
      client: { ...(base.client as unknown as object), logoutAll } as unknown as
        AuthState["client"],
    };
    setTestLocation("/security");
    const user = userEvent.setup();

    renderWithLocale(<AccountSecurityPage />);
    await act(async () => {
      await user.click(await screen.findByTestId("account-logout-all"));
    });

    await waitFor(() => expect(logoutAll).toHaveBeenCalled());
    await waitFor(() => expect(logout).toHaveBeenCalled());
    await waitFor(() => expect(currentUrl()).toBe("/login"));
  }, SLOW);
});
