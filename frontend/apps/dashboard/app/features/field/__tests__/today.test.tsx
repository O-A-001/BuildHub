// Тестҳои экрани «ИМРӮЗ».
//
// Даъвои марказӣ: бахше, ки корбар иҷозати он надорад, на танҳо ПИНҲОН
// намешавад — вай умуман кашида НАМЕШАВАД. Дархости бахши мамнӯъ 403 мегирифт
// ва экран ба корбари муқаррарӣ хатои сурх нишон медод, гӯё чизе шикастааст.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { FIELD_PERMISSIONS } from "../shared/constants";
import {
  FIELD_TODAY_SECTION_DEFS,
  FieldTodayView,
  visibleTodaySections,
} from "../views/today-view";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

/** Ҳамон ду мокест, ки тест месанҷад — на тамоми `ApiClient`. */
interface TodayStub {
  tasksList: ReturnType<typeof vi.fn>;
  unreadCount: ReturnType<typeof vi.fn>;
}

function mount(options: { permissions?: readonly string[]; unread?: number | null } = {}) {
  const { permissions = Object.values(FIELD_PERMISSIONS), unread = 3 } = options;

  const tasksList = vi.fn(async (params: { overdue?: boolean }) => ({
    count: params.overdue === true ? 2 : 11,
    next: null,
    previous: null,
    results: [],
  }));
  const unreadCount = vi.fn(async () => unread);

  const client = {
    construction: { tasks: { list: tasksList } },
    notifications: { unreadCount },
  };

  // `ApiClient` майдонҳои private дорад — объекти оддӣ ба он мувофиқ шуда
  // наметавонад. Cast маҳз дар ЯК ҷо ҷамъ шудааст (ҳамон қоидаи `stubs.ts`).
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: [...permissions],
  });
  const view = renderWithLocale(<FieldTodayView />);
  return { ...view, stub: { tasksList, unreadCount } satisfies TodayStub };
}

beforeEach(() => {
  resetNavigation("/field/today");
  auth.state = null;
});

// =============================================================================
// 1. Реестр (функсияи СОФ)
// =============================================================================

describe("имрӯз · реестри бахшҳо", () => {
  it("бахши бе иҷозат дар рӯйхат нест", () => {
    const only = visibleTodaySections((code) => code === FIELD_PERMISSIONS.tasks);
    expect(only.map((section) => section.code)).toEqual(["tasks"]);
  });

  it("бахши бе манбаи дастрас ҳатто ба соҳиби иҷозат нишон дода намешавад", () => {
    // «Смена» ҳозир аз телефон гирифта намешавад (сабаб дар сарлавҳаи
    // `today-view.tsx`). Ба ҷои рақами тахминӣ — набудани бахш.
    const shift = FIELD_TODAY_SECTION_DEFS.find((section) => section.code === "shift");
    expect(shift?.reachable).toBe(false);
    expect(visibleTodaySections(() => true).map((section) => section.code)).toEqual([
      "tasks",
      "notifications",
    ]);
  });
});

// =============================================================================
// 2. Экран
// =============================================================================

describe("имрӯз · экран", () => {
  it("рақамҳо аз `count`-и СЕРВЕР меоянд, на аз шумориши маҳаллӣ", async () => {
    const { stub } = mount();

    expect(await screen.findByTestId("field-today-section-tasks")).toBeInTheDocument();
    expect(screen.getByTestId("field-today-tasks-total")).toHaveTextContent("11");
    expect(screen.getByTestId("field-today-tasks-overdue")).toHaveTextContent("2");
    expect(screen.getByTestId("field-today-notifications-unread")).toHaveTextContent("3");

    // «Аз они ман» филтри СЕРВЕРӢ аст: бе он телефон тамоми лоиҳаро мекашид.
    expect(stub.tasksList).toHaveBeenCalledTimes(2);
    const [mine] = stub.tasksList.mock.calls[0] as unknown as [{ assigned_to_me?: boolean }];
    expect(mine.assigned_to_me).toBe(true);
    const [late] = stub.tasksList.mock.calls[1] as unknown as [{ overdue?: boolean }];
    expect(late.overdue).toBe(true);
  });

  it("бе иҷозати сохтмон бахши вазифаҳо УМУМАН кашида намешавад", async () => {
    const { stub } = mount({ permissions: [FIELD_PERMISSIONS.notifications] });

    await screen.findByTestId("field-today-section-notifications");
    expect(screen.queryByTestId("field-today-section-tasks")).toBeNull();
    // Ва — муҳимтараш — ҳеҷ дархост нарафт. Бе ин санҷиш «пинҳон кардан» танҳо
    // зоҳирӣ мешуд ва сервер ҳамоно 403 медод.
    expect(stub.tasksList).not.toHaveBeenCalled();
  });

  it("бе иҷозати огоҳинома бахши он нест", async () => {
    const { stub } = mount({ permissions: [FIELD_PERMISSIONS.tasks] });

    await screen.findByTestId("field-today-section-tasks");
    expect(screen.queryByTestId("field-today-section-notifications")).toBeNull();
    expect(stub.unreadCount).not.toHaveBeenCalled();
  });

  it("бе ягон иҷозат матни ҳолати холӣ меояд, на хато", async () => {
    mount({ permissions: [] });
    expect(await screen.findByText(t("field.today.empty"))).toBeInTheDocument();
  });

  it("рақами номаълум СИФР намешавад", async () => {
    // `unreadCount` барои «сервер шуморида наметавонад» `null` медиҳад. Сифри
    // дурӯғ бадтар аз набудани рақам аст (§42).
    mount({ unread: null });
    await waitFor(() =>
      expect(screen.queryByTestId("field-today-notifications-unread")).toBeNull()
    );
    expect(screen.getAllByText(t("field.today.sectionError")).length).toBeGreaterThan(0);
  });
});
