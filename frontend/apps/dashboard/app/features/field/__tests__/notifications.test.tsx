// Тестҳои экрани «Огоҳиномаҳо».
//
// Даъвои марказӣ — РОСТҚАВЛИИ рақам ва тугма:
//   * рақами хонданашудаҳо аз СЕРВЕР меояд (`unreadCount()`), ва вақте сервер
//     онро дода наметавонад, экран «0»-и сохта наменависад;
//   * тугма «ҳамаро» ваъда намедиҳад — сарҳади `read-all/` дар ин домен
//     вуҷуд надорад ва мизоҷ сатрҳои саҳифаро якто-якто мехонад;
//   * филтри «Хонданашуда» танҳо он вақт пайдо мешавад, ки сервер онро ВОҚЕАН
//     дастгирӣ кунад.

import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import type { Notification } from "@buildhub/types";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  makeAuthState,
  paginated,
} from "../../../components/__tests__/_harness/stubs";
import type { ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  FieldNotificationsView,
  NOTIFICATIONS_VIEW_PERMISSION,
  notificationContext,
} from "../views/notifications-view";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function makeNotification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: "n-1",
    type: "construction.task_assigned",
    title: "Ба шумо вазифа таъин шуд",
    body: "Девори ошёнаи 3",
    data: { task_id: "task-77" },
    status: "unread",
    is_read: false,
    read_at: null,
    created_at: "2026-08-15T04:00:00Z",
    ...overrides,
  } as Notification;
}

interface Stubs {
  list: ReturnType<typeof vi.fn>;
  unreadCount: ReturnType<typeof vi.fn>;
  read: ReturnType<typeof vi.fn>;
  markAllRead: ReturnType<typeof vi.fn>;
}

function mount(
  options: {
    rows?: Notification[];
    counts?: (number | null)[];
  } = {},
): Stubs {
  const { rows = [makeNotification()], counts = [3] } = options;

  let countCall = 0;
  const stubs: Stubs = {
    list: vi.fn(async () => paginated(rows)),
    unreadCount: vi.fn(async () => {
      const value = counts[Math.min(countCall, counts.length - 1)] ?? null;
      countCall += 1;
      return value;
    }),
    read: vi.fn(async () =>
      makeNotification({ is_read: true, status: "read" }),
    ),
    markAllRead: vi.fn(async (ids: readonly string[]) => ({
      marked: ids.length,
      skipped: 0,
    })),
  };

  const client = { notifications: stubs };

  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: [NOTIFICATIONS_VIEW_PERMISSION],
  });

  renderWithLocale(<FieldNotificationsView />);
  return stubs;
}

// =============================================================================
// 1. Рақами хонданашудаҳо
// =============================================================================

describe("огоҳиномаи майдонӣ · ҳисоби хонданашудаҳо", () => {
  it("рақам аз СЕРВЕР меояд ва ҳамон ҷо render мешавад", async () => {
    const stubs = mount({ counts: [3] });

    const badge = await screen.findByTestId("field-notifications-unread-count");
    expect(badge).toHaveTextContent("3");
    expect(stubs.unreadCount).toHaveBeenCalled();
  });

  it("вақте сервер рақам надиҳад, «0»-и сохта НАМЕНАВИСАД", async () => {
    mount({ counts: [null] });

    await waitFor(() => {
      expect(
        screen.getByText(t("field.notifications.countUnknown")),
      ).toBeInTheDocument();
    });
    expect(screen.queryByTestId("field-notifications-unread-count")).toBeNull();
    expect(
      screen.getByText(t("field.notifications.countUnknownHint")),
    ).toBeInTheDocument();
  });

  it("«хондашуда кардани саҳифа» рақамро аз нав аз сервер мегирад ва он сифр мешавад", async () => {
    const stubs = mount({ counts: [3, 0] });

    const badge = await screen.findByTestId("field-notifications-unread-count");
    expect(badge).toHaveTextContent("3");

    await userEvent.click(
      await screen.findByTestId("field-notifications-mark-page"),
    );

    await waitFor(() =>
      expect(stubs.markAllRead).toHaveBeenCalledWith(["n-1"]),
    );
    await waitFor(() => {
      expect(
        screen.getByTestId("field-notifications-unread-count"),
      ).toHaveTextContent("0");
    });
  });
});

// =============================================================================
// 2. Филтр — қарордоди СЕРВЕР
// =============================================================================
//
// Пештар ин ҷо ду ҳолат буд, зеро мизоҷ сарҳадро бо дархости САНҶИШӢ
// мепурсид. Он санҷиш бардошта шуд: сарҳад `?status=`-ро воқеан мехонад ва
// қарордод бо тести backend баста аст. Иловатан ҳамон санҷиш дар ҳар кушодан
// як `400`-и беҳуда дар console мемонд ва боркунии рӯйхатро ба ҷавоби худ
// БАНД мекард (чени §20).

describe("огоҳиномаи майдонӣ · филтр", () => {
  it("интихоби «Хонданашуда» ба дархост меравад", async () => {
    const stubs = mount();

    await userEvent.click(
      await screen.findByRole("button", {
        name: t("field.notifications.unread"),
      }),
    );

    await waitFor(() => {
      const withStatus = stubs.list.mock.calls
        .map(([params]) => params as Record<string, unknown>)
        .find((params) => params.status === "unread");
      expect(withStatus).toBeDefined();
    });
  });

  it("аввалин боркунӣ БЕ ҳеҷ дархости санҷишӣ мешавад", async () => {
    // Регрессияи мустақим ба ёфтаи §20: як кушодан = як дархости рӯйхат,
    // ва он ҳеҷ қимати санҷишӣ надорад.
    const stubs = mount();

    await screen.findByTestId("field-notifications-filter");
    expect(stubs.list).toHaveBeenCalledTimes(1);
    const [params] = stubs.list.mock.calls[0] as [Record<string, unknown>];
    expect(params.status).toBeUndefined();
  });
});

// =============================================================================
// 3. Хондан ва матни ростқавлона
// =============================================================================

describe("огоҳиномаи майдонӣ · хондан", () => {
  it("тугмаи «хондам» танҳо дар сатри хонданашуда ҳаст", async () => {
    mount({
      rows: [makeNotification({ id: "n-2", is_read: true, status: "read" })],
    });

    await waitFor(() => {
      expect(
        screen.getByTestId("field-notifications-list"),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("button", { name: t("field.notifications.markRead") }),
    ).toBeNull();
    expect(screen.queryByTestId("field-notifications-mark-page")).toBeNull();
  });

  it("як сатр хондашуда мешавад ва рӯйхат аз нав хонда мешавад", async () => {
    const stubs = mount();

    await userEvent.click(
      await screen.findByRole("button", {
        name: t("field.notifications.markRead"),
      }),
    );

    await waitFor(() => expect(stubs.read).toHaveBeenCalledWith("n-1"));
    await waitFor(() =>
      expect(stubs.list.mock.calls.length).toBeGreaterThan(1),
    );
  });

  it("матни тугма «ҳамаро» ваъда намедиҳад — танҳо саҳифаи ҷориро", () => {
    // Сарҳади `read-all/` дар домени кормандӣ вуҷуд надорад ва
    // `markAllRead(ids)` ҳалқаи мизоҷист. Ин тест матни ваъдаро мебандад.
    for (const locale of ["tg", "ru", "en"] as const) {
      const label = translate(locale, "field.notifications.markPage");
      expect(label).not.toMatch(/^Ҳама$|^Все$|^All$/);
      expect(label.length).toBeGreaterThan(10);
    }
  });
});

// =============================================================================
// 4. Манбаи хабар — БЕ роҳи сохта
// =============================================================================

describe("огоҳиномаи майдонӣ · манбаъ", () => {
  it("`data` ҳамчун матн нишон дода мешавад ва ҳеҷ истинод сохта намешавад", async () => {
    mount();

    const list = await screen.findByTestId("field-notifications-list");
    await waitFor(() => expect(list).toHaveTextContent("task-77"));
    expect(list).toHaveTextContent(t("field.notifications.sourceNoLink"));
    expect(list.querySelectorAll("a")).toHaveLength(0);
  });

  it("`notificationContext` танҳо қиматҳои скалярӣ мегирад ва ҳадди худро дорад", () => {
    expect(
      notificationContext({
        task_id: "t-1",
        count: 5,
        nested: { a: 1 },
        list: [1, 2],
        empty: "",
        extra: "x",
        more: "y",
      }),
    ).toEqual([
      ["task_id", "t-1"],
      ["count", "5"],
      ["extra", "x"],
    ]);
  });
});
