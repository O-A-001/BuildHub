// Саҳифаи РӮЙХАТи огоҳиномаҳо (Phase 14): филтр, саҳифабандӣ ва хондани як банд.
//
// *** ЧАРО ФИЛТР ҶОИ МАРКАЗИИ ИН ФАЙЛ АСТ ***
// `NotificationViewSet` на `filterset_fields` дорад ва на `search_fields`, ва
// DRF параметри ношиносро ХОМӮШОНА мепартояд. Тестҳои поён ду ҳолати ҶУДОРО
// сабт мекунанд:
//
//   * сарҳад филтрро НАМЕХОНАД -> баннери ошкор пайдо мешавад ва филтр ба
//     сатрҳои саҳифаи ҷорӣ татбиқ мешавад;
//   * сарҳад филтрро МЕХОНАД  -> ҳеҷ баннер нест ва ҳеҷ филтри маҳаллӣ.
//
// Рӯзи васл шудани `filterset_fields` шохаи дуюм худ ба худ фаъол мешавад ва
// ҳеҷ сатри саҳифа иваз намешавад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { setTestLocation } from "../../../components/__tests__/_harness/nextNavigation";
import { NotificationListView, applyLocalFilter, notificationTarget } from "../views/list-view";
import { resetUnreadCount } from "../shared/unreadStore";
import { makeNotification, makeNotificationsAuth, paginated } from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const ROWS = [
  makeNotification({ id: "n-1", status: "unread", title: "Хабари як" }),
  makeNotification({
    id: "n-2",
    status: "read",
    title: "Хабари ду",
    type: "crm.activity.completed",
    data: {},
  }),
];

beforeEach(() => {
  resetUnreadCount();
  setTestLocation("/notifications");
});

afterEach(() => {
  auth.state = null;
});

// =============================================================================
// 1. Функсияҳои СОФ
// =============================================================================

describe("рӯйхат · мантиқи соф", () => {
  it("филтри маҳаллӣ ҳам ҳолат ва ҳам навъро месанҷад", () => {
    expect(applyLocalFilter(ROWS, { status: "unread", type: "" }).map((row) => row.id)).toEqual([
      "n-1",
    ]);
    // Навъҳо иерархиянд — муқоиса бо `includes`, на бо баробарии қатъӣ.
    expect(applyLocalFilter(ROWS, { status: "", type: "crm." }).map((row) => row.id)).toEqual([
      "n-2",
    ]);
    expect(applyLocalFilter(ROWS, { status: "", type: "" })).toHaveLength(2);
  });

  it("ҳадаф танҳо аз `data.url`-и СЕРВЕР истинод месозад", () => {
    // Мизоҷ роҳи домениро ХУДАШ намесозад — ҳамон қоидаи `DocumentIndexEntry.url`.
    expect(notificationTarget({ url: "/construction/documents/doc-1" })).toEqual({
      kind: "link",
      href: "/construction/documents/doc-1",
    });
    // Танҳо ID бошад — МАТН, на истиноди сохта.
    expect(notificationTarget({ document_id: "doc-1" })).toEqual({
      kind: "id",
      key: "document_id",
      value: "doc-1",
    });
    // `request_id` ва `dedup_key` ҳадаф НЕСТАНД — рӯйхати калидҳо ошкор аст.
    expect(notificationTarget({ request_id: "req-1", dedup_key: "k" })).toBeNull();
    expect(notificationTarget({})).toBeNull();
  });
});

// =============================================================================
// 2. Филтр ва саҳифабандӣ
// =============================================================================

describe("рӯйхат · филтр", () => {
  it("бе дастгирии сервер баннери ошкор мебарояд ва филтр МАҲАЛЛӢ кор мекунад", async () => {
    const user = userEvent.setup();
    auth.state = makeNotificationsAuth({
      permissions: ["notification.view"],
      notifications: {
        list: async () => paginated(ROWS),
        unreadCount: async () => null,
        filterCapability: async () => "unsupported",
      },
    });
    renderWithLocale(<NotificationListView />);

    // Бе филтр ҳеҷ баннер нест — он садои беҳуда мебуд.
    expect(await screen.findByText("Хабари як")).toBeInTheDocument();
    expect(screen.queryByTestId("notifications-server-filter-missing")).toBeNull();

    await user.selectOptions(
      screen.getByLabelText(t("notifications.list.filter.status")),
      "unread"
    );

    expect(await screen.findByTestId("notifications-server-filter-missing")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Хабари ду")).toBeNull());
    expect(screen.getByText("Хабари як")).toBeInTheDocument();
  });

  it("бо дастгирии сервер ҳеҷ баннер нест ва ҳеҷ филтри маҳаллӣ", async () => {
    const user = userEvent.setup();
    const list = vi.fn(async (params?: unknown) => {
      const status = (params as { status?: string } | undefined)?.status;
      return paginated(status === "unread" ? [ROWS[0]!] : ROWS);
    });
    auth.state = makeNotificationsAuth({
      permissions: ["notification.view"],
      notifications: { list, unreadCount: async () => 1, filterCapability: async () => "supported" },
    });
    renderWithLocale(<NotificationListView />);

    expect(await screen.findByText("Хабари як")).toBeInTheDocument();
    await user.selectOptions(
      screen.getByLabelText(t("notifications.list.filter.status")),
      "unread"
    );

    await waitFor(() => expect(screen.queryByText("Хабари ду")).toBeNull());
    expect(screen.queryByTestId("notifications-server-filter-missing")).toBeNull();
    // Филтр ҲАМЕША ба сервер меравад — рӯзи васл шудани он ҳеҷ чиз иваз намешавад.
    await waitFor(() =>
      expect(list.mock.calls.some(([params]) => (params as { status?: string })?.status === "unread")).toBe(
        true
      )
    );
  });

  it("саҳифабандӣ `page`-и навро ба сервер мефиристад", async () => {
    const user = userEvent.setup();
    // Параметр ошкоро эълон мешавад: `vi.fn(async () => …)` даъватҳоро ҳамчун
    // кортежи ХОЛӢ тип мекунад ва `calls[0][0]` дар `tsc` хато медиҳад.
    const list = vi.fn(async (_params?: unknown) => paginated(ROWS, 60));
    auth.state = makeNotificationsAuth({
      permissions: ["notification.view"],
      notifications: { list, unreadCount: async () => null },
    });
    renderWithLocale(<NotificationListView />);

    expect(await screen.findByText("Хабари як")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: t("notifications.common.next") }));

    await waitFor(() =>
      expect(
        list.mock.calls.some((call) => (call[0] as { page?: number } | undefined)?.page === 2)
      ).toBe(true)
    );
  });
});

// =============================================================================
// 3. Хондани як банд
// =============================================================================

describe("рӯйхат · хондан", () => {
  it("як бандро хондашуда мекунад ва рақами зангӯларо АЗ СЕРВЕР нав мекунад", async () => {
    const user = userEvent.setup();
    const read = vi.fn(async (id: string) => makeNotification({ id, status: "read" }));
    const unreadCount = vi.fn(async () => 1);
    auth.state = makeNotificationsAuth({
      permissions: ["notification.view"],
      notifications: { list: async () => paginated(ROWS), read, unreadCount },
    });
    renderWithLocale(<NotificationListView />);

    const row = await screen.findByText("Хабари як");
    const cell = row.closest("tr");
    expect(cell).not.toBeNull();
    await user.click(
      within(cell as HTMLElement).getByRole("button", { name: t("notifications.list.action.read") })
    );

    await waitFor(() => expect(read).toHaveBeenCalledWith("n-1"));
    // Рақам ДАР МИЗОҶ кам карда намешавад — вай аз нав пурсида мешавад.
    await waitFor(() => expect(unreadCount.mock.calls.length).toBeGreaterThan(1));
  });

  it("«ҳамаро хондан» танҳо сатрҳои НОХОНДАи саҳифаро мефиристад", async () => {
    const user = userEvent.setup();
    const markAllRead = vi.fn(async (ids: readonly string[]) => ({
      marked: ids.length,
      skipped: 0,
    }));
    auth.state = makeNotificationsAuth({
      permissions: ["notification.view"],
      notifications: { list: async () => paginated(ROWS), markAllRead, unreadCount: async () => 1 },
    });
    renderWithLocale(<NotificationListView />);

    expect(await screen.findByText("Хабари як")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: t("notifications.list.action.readAll") })
    );

    // `n-2` аллакай хонда шудааст — вай ба ҳалқа намеафтад.
    await waitFor(() => expect(markAllRead).toHaveBeenCalledWith(["n-1"]));
    expect(await screen.findByText(t("notifications.list.readAllDone"))).toBeInTheDocument();
  });

  it("ҳадди амал ошкоро эълон мешавад, на хомӯшона", async () => {
    const user = userEvent.setup();
    auth.state = makeNotificationsAuth({
      permissions: ["notification.view"],
      notifications: {
        list: async () => paginated(ROWS),
        markAllRead: async () => ({ marked: 1, skipped: 40 }),
        unreadCount: async () => 41,
      },
    });
    renderWithLocale(<NotificationListView />);

    expect(await screen.findByText("Хабари як")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: t("notifications.list.action.readAll") }));

    expect(await screen.findByText(t("notifications.list.readAllPartial"))).toBeInTheDocument();
  });
});
