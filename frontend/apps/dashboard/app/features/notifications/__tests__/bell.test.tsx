// Зангӯлаи қабати умумӣ (Phase 14) — рақам ҲАМЕША аз сервер.
//
// Ду камбудии ВОҚЕӢ, ки маҳз ин тестҳо мебанданд:
//
//   1. Шумориши МАҲАЛЛӢ. Рӯйхат саҳифабандӣ шудааст ва «дарозии массиви
//      сатрҳо» танҳо саҳифаи аввалро мешумурд (§42). Тест талаб мекунад, ки
//      рақам маҳз аз `unreadCount()` ояд ва пас аз амал АЗ НАВ аз сервер
//      хонда шавад — на дар мизоҷ кам карда шавад.
//
//   2. Рақами ДУРӮҒ. Сарҳади рӯйхат филтри `status`-ро намехонад, бинобар ин
//      `unreadCount()` метавонад `null` диҳад. Дар он ҳолат нишона умуман
//      набояд пайдо шавад: «0» ба корбар мегуфт «ҳама чиз хонда шуд» ва ӯ
//      дигар ба саҳифа намерафт.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { NotificationBell } from "../views/bell";
import { resetUnreadCount, setUnreadCount } from "../shared/unreadStore";
import { makeNotificationsAuth } from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

beforeEach(() => {
  // Анбор МОДУЛИСТ ва байни ду тест зинда мемонад — бе тозакунӣ тести дуюм
  // рақами тести якумро мерос мегирифт.
  resetUnreadCount();
});

afterEach(() => {
  auth.state = null;
});

describe("зангӯла · рақам аз СЕРВЕР", () => {
  it("рақами `unreadCount()`-ро нишон медиҳад", async () => {
    auth.state = makeNotificationsAuth({
      notifications: { unreadCount: async () => 3 },
    });
    renderWithLocale(<NotificationBell />);

    const link = await screen.findByRole("link");
    await waitFor(() => expect(link).toHaveAttribute("data-unread", "3"));
    expect(link).toHaveAccessibleName(
      `${t("notifications.nav.bell")}. ${t("notifications.nav.bellUnread")}: 3`,
    );
  });

  it("рақам аз ДАРОЗИИ РӮЙХАТ сохта намешавад", async () => {
    // Дубл `list`-ро умуман надорад: агар зангӯла сатрҳоро мешумурд, тест бо
    // хатои возеҳи «list is not a function» меафтод.
    const unreadCount = vi.fn(async () => 7);
    auth.state = makeNotificationsAuth({ notifications: { unreadCount } });
    renderWithLocale(<NotificationBell />);

    await waitFor(() => expect(unreadCount).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("link")).toHaveAttribute("data-unread", "7");
  });

  it("бо сифр нишона нест, вале истинод мемонад", async () => {
    auth.state = makeNotificationsAuth({
      notifications: { unreadCount: async () => 0 },
    });
    renderWithLocale(<NotificationBell />);

    const link = await screen.findByRole("link");
    await waitFor(() => expect(link).toHaveAttribute("data-unread", "0"));
    expect(link).toHaveAccessibleName(t("notifications.nav.bell"));
    expect(link.querySelector(".bhm-bell-count")).toBeNull();
  });
});

describe("зангӯла · ҳолати «намедонем»", () => {
  it("`null` рақамро ПИНҲОН мекунад ва сабабро мегӯяд", async () => {
    // Маҳз ҳолати ҶОРИИ backend: филтри `status` кор намекунад, бинобар ин
    // шумориши нохонда имконнопазир аст.
    auth.state = makeNotificationsAuth({
      notifications: { unreadCount: async () => null },
    });
    renderWithLocale(<NotificationBell />);

    const link = await screen.findByRole("link");
    await waitFor(() => expect(link).toHaveAttribute("data-unread", "unknown"));
    expect(link.querySelector(".bhm-bell-count")).toBeNull();
    expect(link).toHaveAccessibleName(
      `${t("notifications.nav.bell")}. ${t("notifications.nav.bellUnknown")}`,
    );
  });

  it("хатои шабака зангӯларо намешиканад ва рақамро пинҳон мекунад", async () => {
    auth.state = makeNotificationsAuth({
      notifications: {
        unreadCount: async () => {
          throw new TypeError("network down");
        },
      },
    });
    renderWithLocale(<NotificationBell />);

    const link = await screen.findByRole("link");
    await waitFor(() => expect(link).toHaveAttribute("data-unread", "unknown"));
  });
});

describe("зангӯла · пас аз «ҳамаро хондан»", () => {
  it("рақам АЗ НАВ аз сервер хонда мешавад ва сифр мешавад", async () => {
    // Ҳолати воқеӣ: саҳифаи рӯйхат пас аз амал `unreadCount()`-ро аз нав
    // мехонад ва анборро нав мекунад. Зангӯла ҳеҷ ҳисоби худӣ надорад — вай
    // танҳо анборро мебинад.
    let count = 4;
    auth.state = makeNotificationsAuth({
      notifications: { unreadCount: async () => count },
    });
    renderWithLocale(<NotificationBell />);

    const link = await screen.findByRole("link");
    await waitFor(() => expect(link).toHaveAttribute("data-unread", "4"));

    // Сервер акнун сифр мегӯяд — ҳамон чизе, ки пас аз `markAllRead` рух
    // медиҳад. Анбор аз ҶАВОБИ СЕРВЕР навсозӣ мешавад, на аз ҳисоби мизоҷ.
    count = 0;
    setUnreadCount(await auth.state.client.notifications.unreadCount());

    await waitFor(() => expect(link).toHaveAttribute("data-unread", "0"));
    expect(link.querySelector(".bhm-bell-count")).toBeNull();
  });
});
