// Соатҳои хомӯшӣ (Phase 14) — мантиқи соф ва тирезаи АЗ НИМИШАБ ГУЗАРАНДА.
//
// *** ЧАРО ИН ФАЙЛ ҶУДОСТ ***
// Тирезаи `22:00–07:00` (яъне `start > end`) ҳолати МУҚАРРАРИИ корбар аст ва
// маҳз он ҳолатест, ки муқоисаи соддалавҳонаи `start <= now < end` ҲЕҶ ГОҲ
// рост намеояд. Backend инро дар docstring-и `in_quiet_window` ҳамчун «хатои
// классикӣ» ҳуҷҷат мекунад; ин ҷо мизоҷ ҳамон ду шохаро такрор мекунад ва
// тест ҳарду серо мебандад.

import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { NotificationSettingsView } from "../views/settings-view";
import {
  inQuietWindow,
  isQuietWindowSavable,
  parseTimeOfDay,
  quietWindowState,
  quietWindowText,
  timeInputValue,
} from "../shared/constants";
import {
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
const ALL = ["notification.view", "notification.manage_preferences"];

/** `HH:MM` -> дақиқаҳо; танҳо барои хондани худи тест. */
const at = (value: string): number => parseTimeOfDay(value) as number;

afterEach(() => {
  auth.state = null;
});

// =============================================================================
// 1. Таҳлили вақт
// =============================================================================

describe("соатҳои хомӯшӣ · таҳлили вақт", () => {
  it("ҳарду шакли сервер ва браузерро мефаҳмад", () => {
    // DRF `TimeField` `HH:MM:SS` медиҳад, `<input type="time">` — `HH:MM`.
    expect(parseTimeOfDay("22:00:00")).toBe(22 * 60);
    expect(parseTimeOfDay("22:00")).toBe(22 * 60);
    expect(timeInputValue("07:30:00")).toBe("07:30");
    expect(timeInputValue(null)).toBe("");
    expect(timeInputValue("")).toBe("");
  });

  it("вақти нодурустро рад мекунад, на ба сифр мебарад", () => {
    // Сифри хомӯш «00:00» месохт — яъне тирезаи ВОҚЕИИ нимишаб аз хатои
    // воридкунӣ.
    expect(parseTimeOfDay("25:00")).toBeNull();
    expect(parseTimeOfDay("12:75")).toBeNull();
    expect(parseTimeOfDay("шаб")).toBeNull();
  });
});

// =============================================================================
// 2. Ҳолати тиреза
// =============================================================================

describe("соатҳои хомӯшӣ · ҳолати тиреза", () => {
  it("ҳарду майдони холӣ = тиреза НЕСТ, на хато", () => {
    expect(quietWindowState(null, null)).toBe("disabled");
    expect(isQuietWindowSavable("disabled")).toBe(true);
  });

  it("як канори холӣ рад мешавад — ҳамон қоидаи serializer", () => {
    // «Аз 22:00 то кай?» маънои муайян надорад ва сатри нимпур хомӯшона
    // ҳамчун «тиреза нест» кор мекард.
    expect(quietWindowState("22:00", null)).toBe("incomplete");
    expect(quietWindowState(null, "07:00")).toBe("incomplete");
    expect(isQuietWindowSavable("incomplete")).toBe(false);
  });

  it("тирезаи шабонарӯзӣ манъ аст", () => {
    // `start == end` маънои «ҳеҷ гоҳ нафирист»-ро дошт ва як хатои воридкунӣ
    // ҳамаи паёмҳои корбарро абадӣ мебаст.
    expect(quietWindowState("22:00", "22:00")).toBe("equal");
    expect(isQuietWindowSavable("equal")).toBe(false);
  });

  it("ду тирезаи ДУРУСТ аз ҳам ҷудо мешаванд", () => {
    expect(quietWindowState("13:00", "14:00")).toBe("sameDay");
    expect(quietWindowState("22:00", "07:00")).toBe("overnight");
    expect(isQuietWindowSavable("sameDay")).toBe(true);
    expect(isQuietWindowSavable("overnight")).toBe(true);
  });

  it("матни тиреза ҳарду канорро нишон медиҳад", () => {
    expect(quietWindowText("22:00:00", "07:00:00")).toBe("22:00 – 07:00");
    expect(quietWindowText(null, "07:00")).toBe("");
  });
});

// =============================================================================
// 3. Дохилшавӣ ба тиреза — нусхаи `in_quiet_window`
// =============================================================================

describe("соатҳои хомӯшӣ · тирезаи АЗ НИМИШАБ ГУЗАРАНДА", () => {
  it("тирезаи муқаррарии як рӯз", () => {
    expect(inQuietWindow(at("13:30"), "13:00", "14:00")).toBe(true);
    expect(inQuietWindow(at("12:59"), "13:00", "14:00")).toBe(false);
    // Фосила НИМКУШОДА аст: лаҳзаи маҳз `end` аллакай БЕРУН аст, вагарна
    // `defer_until` ба худи ҳамон лаҳза мерасид ва паём боз ба тиреза меафтод.
    expect(inQuietWindow(at("14:00"), "13:00", "14:00")).toBe(false);
    expect(inQuietWindow(at("13:00"), "13:00", "14:00")).toBe(true);
  });

  it("тирезаи `22:00–07:00` ШАБРО мепӯшонад, на рӯзро", () => {
    // Маҳз ин ҷо муқоисаи соддалавҳона мешикаст ва соатҳои хомӯшӣ хомӯшона
    // кор намекарданд.
    expect(inQuietWindow(at("23:30"), "22:00", "07:00")).toBe(true);
    expect(inQuietWindow(at("02:00"), "22:00", "07:00")).toBe(true);
    expect(inQuietWindow(at("06:59"), "22:00", "07:00")).toBe(true);
    expect(inQuietWindow(at("22:00"), "22:00", "07:00")).toBe(true);
    // Рӯз БЕРУН аст.
    expect(inQuietWindow(at("07:00"), "22:00", "07:00")).toBe(false);
    expect(inQuietWindow(at("12:00"), "22:00", "07:00")).toBe(false);
    expect(inQuietWindow(at("21:59"), "22:00", "07:00")).toBe(false);
  });

  it("тирезаи нопурра ё шабонарӯзӣ ҳеҷ гоҳ намегирад", () => {
    expect(inQuietWindow(at("23:00"), "22:00", null)).toBe(false);
    expect(inQuietWindow(at("23:00"), "22:00", "22:00")).toBe(false);
  });
});

// =============================================================================
// 4. Сохтани тиреза дар саҳифа
// =============================================================================

describe("соатҳои хомӯшӣ · сохтани тиреза дар саҳифа", () => {
  it("тирезаи аз нимишаб гузаранда сохта мешавад ва ОШКОРО эълон мегардад", async () => {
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

    await user.click(
      await screen.findByLabelText(t("notifications.quietHours.enable")),
    );

    const start = screen.getByLabelText(t("notifications.quietHours.start"));
    const end = screen.getByLabelText(t("notifications.quietHours.end"));
    await user.clear(start);
    await user.type(start, "22:00");
    await user.clear(end);
    await user.type(end, "07:00");

    const preview = await screen.findByTestId("notifications-quiet-window");
    await waitFor(() =>
      expect(preview).toHaveAttribute("data-window", "overnight"),
    );
    // Пешнамоиш камбудии классикиро мебандад: корбар мебинад, ки тиреза
    // ШАБРО мепӯшонад, на «аз 22 то 7-и ҳамон рӯз» (яъне ҳеҷ вақт).
    expect(preview).toHaveTextContent("22:00 – 07:00");
    expect(
      screen.getByText(new RegExp(t("notifications.quietHours.overnight"))),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: t("notifications.settings.save") }),
    );
    await waitFor(() =>
      expect(upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          quiet_hours_start: "22:00",
          quiet_hours_end: "07:00",
        }),
      ),
    );
  });

  it("тирезаи ШАБОНАРӮЗӢ нигоҳ дошта намешавад ва сабабро мегӯяд", async () => {
    const user = userEvent.setup();
    const upsert = vi.fn(async () => makePreference());
    auth.state = makeNotificationsAuth({
      permissions: ALL,
      notifications: {
        channels: async () => makeResolvedRegistry(),
        preferences: {
          list: async () =>
            // Тирезаи мавҷуда — ҳамон шакли `HH:MM:SS`-и DRF.
            [
              makePreference({
                quiet_hours_start: "22:00:00",
                quiet_hours_end: "07:00:00",
              }),
            ],
          upsert,
        },
      },
    });
    renderWithLocale(<NotificationSettingsView />);

    const end = await screen.findByLabelText(t("notifications.quietHours.end"));
    await user.clear(end);
    await user.type(end, "22:00");

    await waitFor(() =>
      expect(screen.getByTestId("notifications-quiet-window")).toHaveAttribute(
        "data-window",
        "equal",
      ),
    );
    expect(
      screen.getByText(t("notifications.quietHours.equal")),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("notifications.settings.save") }),
    ).toBeDisabled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("тирезаи мавҷуда аз сервер бе сония ба майдон меафтад", async () => {
    auth.state = makeNotificationsAuth({
      permissions: ALL,
      notifications: {
        channels: async () => makeResolvedRegistry(),
        preferences: {
          list: async () => [
            makePreference({
              quiet_hours_start: "23:15:00",
              quiet_hours_end: "06:45:00",
            }),
          ],
        },
      },
    });
    renderWithLocale(<NotificationSettingsView />);

    // `HH:MM:SS` дар `<input type="time">`-и Firefox майдонро ХОЛӢ мегузошт.
    expect(
      await screen.findByLabelText(t("notifications.quietHours.start")),
    ).toHaveValue("23:15");
    expect(
      screen.getByLabelText(t("notifications.quietHours.end")),
    ).toHaveValue("06:45");
  });
});
