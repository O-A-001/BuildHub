// Саҳифаи ТАНЗИМОТи огоҳинома (Phase 14).
//
// *** ИН ФАЙЛ МУҲИМТАРИНИ ҲАМАИ МАВҶ АСТ ***
// Он ЯГОНА ҷоест, ки чекбокси ваъдадиҳандаро манъ мекунад. Камбудии воқеӣ:
// портал ва dashboard қуттии «SMS»-и ФАЪОЛ нишон медоданд, backend қиматро
// содиқона нигоҳ медошт, вале `ConsoleSmsAdapter` танҳо як сатри log менавишт —
// муштарӣ ҳеҷ гоҳ ҳеҷ SMS намегирифт. Тестҳои поён талаб мекунанд:
//
//   * канали `is_demo` ҒАЙРИФАЪОЛ бошад ВА сабаби матнӣ дошта бошад;
//   * реестри НОТАСДИҚ (сарҳад ҳанӯз вуҷуд надорад) ҳамаи каналҳои беруниро
//     ғайрифаъол кунад — гумони хушбинона манъ аст;
//   * ранг ягона аломат набошад (§28) — сабаб ҳамеша МАТН аст.

import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  NotificationSettingsView,
  channelState,
  channelStateHintKey,
  isChannelSelectable,
} from "../views/settings-view";
import {
  makeChannel,
  makeFallbackRegistry,
  makeNotificationsAuth,
  makePreference,
  makeResolvedRegistry,
} from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

afterEach(() => {
  auth.state = null;
});

const ALL = ["notification.view", "notification.manage_preferences"];

// =============================================================================
// 1. Мантиқи СОФ
// =============================================================================

describe("танзимот · ҳолати канал (мантиқи соф)", () => {
  it("канали НАМОИШӢ ҳеҷ гоҳ интихобшаванда нест", () => {
    const sms = makeChannel({
      code: "sms",
      is_available: false,
      is_demo: true,
    });
    expect(channelState(sms, true)).toBe("demo");
    expect(isChannelSelectable(channelState(sms, true))).toBe(false);
  });

  it("канали намоишии `is_available: true` низ интихобшаванда НЕСТ", () => {
    // Дар `DEBUG` почтаи консолӣ ҳарду байрақро `true` мегирад (Mailpit).
    // Барои МАЪМУР он «кор мекунад», барои ҚАРОРИ UI — не: мактуб ба муштарӣ
    // намеравад. `is_demo` ҳамеша бартарӣ дорад.
    const email = makeChannel({
      code: "email",
      is_available: true,
      is_demo: true,
    });
    expect(channelState(email, true)).toBe("demo");
    expect(isChannelSelectable(channelState(email, true))).toBe(false);
  });

  it("реестри НОТАСДИҚ каналҳои беруниро «номаълум» мекунад, на «хомӯш»", () => {
    const email = makeChannel({
      code: "email",
      is_available: false,
      is_demo: true,
    });
    expect(channelState(email, false)).toBe("unknown");
    expect(channelStateHintKey(channelState(email, false))).toBe(
      "notifications.channels.unknownHint",
    );
    // `in_app` истисно аст ва ин тахмин нест: он ба ҳеҷ provider вобаста
    // нест ва худи ҳамин саҳифа далели кор кардани он мебошад.
    expect(channelState(makeChannel({ code: "in_app" }), false)).toBe(
      "available",
    );
  });

  it("се сабаби ғайрифаъолӣ се калиди ҶУДО доранд", () => {
    const keys = new Set([
      channelStateHintKey("demo"),
      channelStateHintKey("unavailable"),
      channelStateHintKey("unknown"),
    ]);
    expect(keys.size).toBe(3);
    expect(channelStateHintKey("available")).toBe("");
  });
});

// =============================================================================
// 2. Рендери воқеӣ — чекбокси ваъдадиҳанда МАНЪ
// =============================================================================

describe("танзимот · чекбокси ваъдадиҳанда манъ аст", () => {
  it("канали `is_demo` ғайрифаъол аст ВА сабаби матнӣ дорад", async () => {
    auth.state = makeNotificationsAuth({
      permissions: ALL,
      notifications: {
        channels: async () => makeResolvedRegistry(),
        preferences: {
          list: async () => [makePreference({ sms_enabled: true })],
        },
      },
    });
    renderWithLocale(<NotificationSettingsView />);

    const sms = await screen.findByLabelText(
      t("notifications.channel.sms.name"),
    );
    expect(sms).toBeDisabled();
    // Ҳатто агар дар база `sms_enabled: true` бошад — қуттӣ ХОМӮШ аст: он ба
    // саволи «оё ман SMS мегирам?» ҷавоб медиҳад, на «дар ҷадвал чӣ навишта
    // шудааст». Ҷавоби рост «не» аст.
    expect(sms).not.toBeChecked();
    // §28: сабаб ҲАМЕША матн аст, на танҳо ранги хокистарӣ.
    expect(
      screen.getByTestId("notifications-channel-reason-sms"),
    ).toHaveTextContent(t("notifications.channels.demoHint"));
  });

  it("канали ТАСДИҚШУДА фаъол мемонад — гейт умумӣ нашудааст", async () => {
    auth.state = makeNotificationsAuth({
      permissions: ALL,
      notifications: {
        channels: async () => makeResolvedRegistry(),
        preferences: { list: async () => [makePreference()] },
      },
    });
    renderWithLocale(<NotificationSettingsView />);

    const email = await screen.findByLabelText(
      t("notifications.channel.email.name"),
    );
    expect(email).toBeEnabled();
    expect(email).toBeChecked();
    expect(
      screen.queryByTestId("notifications-channel-reason-email"),
    ).toBeNull();
  });

  it("бе реестри сервер ҳамаи каналҳои берунӣ ғайрифаъоланд ва баннер мебарояд", async () => {
    // Ҳолати ҶОРИИ лоиҳа: `GET /notifications/channels/` вуҷуд надорад.
    auth.state = makeNotificationsAuth({
      permissions: ALL,
      notifications: {
        channels: async () => makeFallbackRegistry(),
        preferences: {
          list: async () => [makePreference({ email_enabled: true })],
        },
      },
    });
    renderWithLocale(<NotificationSettingsView />);

    expect(
      await screen.findByTestId("notifications-channel-registry-unknown"),
    ).toBeInTheDocument();
    for (const code of ["email", "sms"]) {
      const box = screen.getByLabelText(
        t(`notifications.channel.${code}.name`),
      );
      expect(box).toBeDisabled();
      expect(box).not.toBeChecked();
      expect(
        screen.getByTestId(`notifications-channel-reason-${code}`),
      ).toHaveTextContent(t("notifications.channels.unknownHint"));
    }
    // `in_app` ҳамоно кор мекунад — саҳифа пурра хомӯш нашудааст.
    expect(
      screen.getByLabelText(t("notifications.channel.in_app.name")),
    ).toBeEnabled();
  });

  it("бе иҷозати `manage_preferences` ҳеҷ қуттӣ ва тугма кушода нест", async () => {
    auth.state = makeNotificationsAuth({
      permissions: ["notification.view"],
      notifications: {
        channels: async () => makeResolvedRegistry(),
        preferences: { list: async () => [makePreference()] },
      },
    });
    renderWithLocale(<NotificationSettingsView />);

    expect(
      await screen.findByTestId("notifications-settings-readonly"),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(t("notifications.channel.email.name")),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: t("notifications.settings.save") }),
    ).toBeDisabled();
  });
});

// =============================================================================
// 3. Нигоҳдорӣ
// =============================================================================

describe("танзимот · нигоҳдорӣ", () => {
  it("сатри `*`-ро upsert мекунад ва тирезаи хомӯшро `null` мефиристад", async () => {
    const user = userEvent.setup();
    const upsert = vi.fn(async () => makePreference());
    auth.state = makeNotificationsAuth({
      permissions: ALL,
      notifications: {
        channels: async () => makeResolvedRegistry(),
        preferences: { list: async () => [makePreference()], upsert },
      },
    });
    renderWithLocale(<NotificationSettingsView />);

    const email = await screen.findByLabelText(
      t("notifications.channel.email.name"),
    );
    await user.click(email);
    await user.click(
      screen.getByRole("button", { name: t("notifications.settings.save") }),
    );

    await waitFor(() =>
      expect(upsert).toHaveBeenCalledWith({
        // Соатҳои хомӯшӣ маҳз дар сатри «ҳамагонӣ» нигоҳ дошта мешаванд —
        // ҳамон қарордоди `services_gate.QUIET_HOURS_EVENT_TYPE`.
        event_type: "*",
        in_app_enabled: true,
        email_enabled: false,
        sms_enabled: false,
        // `null` = «тирезаро бекор кун»; бе он корбар онро ҳеҷ гоҳ хомӯш карда
        // наметавонист.
        quiet_hours_start: null,
        quiet_hours_end: null,
      }),
    );
  });
});
