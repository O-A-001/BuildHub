// Навигатсияи МАРКАЗИ ОГОҲИНОМА (Phase 14) — реестр ва гейти ЗАНГӮЛА.
//
// *** ЧАРО ГЕЙТИ ЗАНГӮЛА ХАВФНОКТАР АЗ ГЕЙТИ БАНДИ МЕНЮ АСТ ***
// Банди меню танҳо як истинод аст: бе иҷозат он намоён нест ва ҳамин. Зангӯла
// бошад ДАРХОСТ мефиристад ва дар қабати УМУМӢ меистад — яъне дар ҲАР саҳифаи
// барнома. Агар гейт кор намекард, корбари бе `notification.view` дар ҳар
// кушодани ҳар саҳифа як 403 мегирифт: на як хатои алоҳида, балки хатои
// доимии тамоми маҳсул.

import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  NOTIFICATIONS_HOME,
  NOTIFICATION_NAV_ITEMS,
  hasAnyNotificationPermission,
  showNotificationSettings,
  showNotificationsBell,
  visibleNotificationNavItems,
} from "../navigation";
import {
  NOTIFICATION_PERMISSIONS,
  notificationRoutes,
} from "../shared/constants";
import { NotificationBell } from "../views/bell";
import { resetUnreadCount } from "../shared/unreadStore";
import { makeNotificationsAuth } from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);
const allow =
  (...codes: string[]) =>
  (code: string) =>
    codes.includes(code);

afterEach(() => {
  // *** ЧАРО `auth.state` ИН ҶО ТОЗА КАРДА НАМЕШАВАД ***
  // Зангӯла дархости асинхронӣ мефиристад. Агар `auth.state` пеш аз `cleanup()`
  // -и RTL ба `null` бирасад, ҳалли ваъдаи `unreadCount()` анборро нав мекунад,
  // компоненти ҳанӯз mount-шуда аз нав render мешавад ва `useAuth()` мепартояд
  // — хатои НОБАСТАи берун аз тест. Ҳар тест худаш `auth.state`-ро мегузорад,
  // бинобар ин тозакунӣ ҳеҷ чиз намедиҳад.
  resetUnreadCount();
});

// =============================================================================
// 1. Реестр
// =============================================================================

describe("навигатсия · реестр", () => {
  it("ҳар банд ТАНҲО `labelKey` дорад — ҳеҷ матни сахткодшуда", () => {
    for (const item of NOTIFICATION_NAV_ITEMS) {
      expect(item.labelKey.startsWith("notifications.")).toBe(true);
      // Калид бояд ВОҚЕАН тарҷума дошта бошад, вагарна корбар худи калидро
      // мебинад (§127).
      expect(t(item.labelKey)).not.toBe(item.labelKey);
    }
  });

  it("роҳҳо аз ҷадвали ЯГОНА меоянд", () => {
    expect(NOTIFICATIONS_HOME).toBe(notificationRoutes.list);
    expect(NOTIFICATION_NAV_ITEMS.map((item) => item.href)).toEqual([
      notificationRoutes.list,
      notificationRoutes.settings,
      notificationRoutes.announcement,
    ]);
  });

  it("бе иҷозат ҳеҷ банд намоён нест", () => {
    expect(visibleNotificationNavItems(() => false)).toEqual([]);
    expect(hasAnyNotificationPermission(() => false)).toBe(false);
  });

  it("бо `notification.view` ду банди огоҳинома намоёнанд, вале партия НЕ", () => {
    // Банди сеюм иҷозати ОИЛАИ дигар дорад (`message.send_bulk`). Агар он бо
    // ҳамон `notification.view` кушода мешуд, ҳар корманд тугмаи «Эълон ба
    // харидорон»-ро медид ва он танҳо ба 403 мебурд.
    const has = allow(NOTIFICATION_PERMISSIONS.view);
    expect(visibleNotificationNavItems(has).map((item) => item.href)).toEqual([
      notificationRoutes.list,
      notificationRoutes.settings,
    ]);
    expect(showNotificationSettings(has)).toBe(true);
  });

  it("бо `message.send_bulk` ТАНҲО банди эълон намоён аст", () => {
    // Маркетологи бе `notification.view` ҳам бояд роҳи вуруд дошта бошад:
    // саҳифаи партия ба «огоҳиномаҳои ман» вобаста нест.
    const has = allow(NOTIFICATION_PERMISSIONS.sendBulk);
    expect(visibleNotificationNavItems(has).map((item) => item.href)).toEqual([
      notificationRoutes.announcement,
    ]);
    expect(hasAnyNotificationPermission(has)).toBe(true);
    // Вале зангӯла НЕ: он `notification.view`-и ХУДРО талаб мекунад ва дар ҳар
    // саҳифаи барнома дархост мефиристад.
    expect(showNotificationsBell(has)).toBe(false);
  });
});

// =============================================================================
// 2. Гейти зангӯла
// =============================================================================

describe("навигатсия · гейти зангӯла", () => {
  it("бе `notification.view` зангӯла НЕСТ", () => {
    expect(showNotificationsBell(() => false)).toBe(false);
    // Иҷозати дигари ҳамон домен низ дарро намекушояд: сарҳад маҳз
    // `notification.view`-ро талаб мекунад.
    expect(
      showNotificationsBell(allow(NOTIFICATION_PERMISSIONS.managePreferences)),
    ).toBe(false);
  });

  it("бо `notification.view` зангӯла ҳаст", () => {
    expect(showNotificationsBell(allow(NOTIFICATION_PERMISSIONS.view))).toBe(
      true,
    );
  });

  it("гейти ПЛАН вуҷуд надорад — аргументи дуюм натиҷаро иваз намекунад", () => {
    // Огоҳинома ҳастаи маҳсул аст ва `views.py` `RequiresFeature` эълон
    // намекунад. Аргумент қабул мешавад, то имзо бо `showDocumentsNav` як
    // хел бошад ва хонанда бубинад, ки гейт ҚАСДАН нест.
    const has = allow(NOTIFICATION_PERMISSIONS.view);
    expect(showNotificationsBell(has, () => false)).toBe(true);
    expect(showNotificationsBell(has, () => true)).toBe(true);
  });

  it("гейт ДАРХОСТРО низ мебандад, на танҳо намоишро", async () => {
    // Ҳамон тавре ки `(protected)/layout.tsx` мекунад: компонент танҳо он гоҳ
    // mount мешавад, ки гейт иҷозат диҳад. Бе он ҳар саҳифаи барнома як
    // дархости 403-мегирифта мефиристод.
    const unreadCount = vi.fn(async () => 2);
    auth.state = makeNotificationsAuth({ notifications: { unreadCount } });

    const has = () => false;
    renderWithLocale(
      <>{showNotificationsBell(has) ? <NotificationBell /> : null}</>,
    );

    expect(screen.queryByRole("link")).toBeNull();
    expect(unreadCount).not.toHaveBeenCalled();
  });

  it("бо иҷозат зангӯла ҳам render мешавад, ҳам дархост мефиристад", async () => {
    const unreadCount = vi.fn(async () => 2);
    auth.state = makeNotificationsAuth({ notifications: { unreadCount } });

    const has = allow(NOTIFICATION_PERMISSIONS.view);
    renderWithLocale(
      <>{showNotificationsBell(has) ? <NotificationBell /> : null}</>,
    );

    expect(await screen.findByRole("link")).toHaveAttribute(
      "href",
      NOTIFICATIONS_HOME,
    );
    await waitFor(() => expect(unreadCount).toHaveBeenCalledTimes(1));
  });
});
