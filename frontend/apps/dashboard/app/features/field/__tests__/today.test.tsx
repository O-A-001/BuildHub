// Тестҳои экрани «ИМРӮЗ».
//
// Ду даъвои марказӣ:
//   1. Экран ЯК дархост мефиристад (`GET /field/today/`), на чанд дархост ба
//      API-и домен. Дар шабакаи сайт фарқи он воқеист.
//   2. Манбаи ҳақиқат рӯйхати `sections`-и ҶАВОБ аст. Иҷозати маҳаллӣ плани
//      обунаи ширкатро НАМЕДОНАД, бинобар ин бахши нахаридашуда ҳатто ба
//      соҳиби иҷозат нишон дода намешавад — ва ин қарори СЕРВЕР аст.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import {
  FIELD_TODAY_PERMISSION,
  FIELD_TODAY_SECTIONS,
  FIELD_TODAY_SECTION_DEFS,
  FieldTodayView,
  presentTodaySections,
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

/** Ҳамаи ҳашт коди иҷозат, ки реестр номбар мекунад. */
const ALL_PERMISSIONS = FIELD_TODAY_SECTION_DEFS.map((section) => section.permission);

/**
 * Ҷавоби ПУРРАи `today/` — ҳамон шакли `FieldTodaySerializer`.
 *
 * Ҳар бахш рақами ХУДРО дорад, то тест «11»-и вазифаро аз «11»-и нуқс фарқ
 * кунад: рақами такрорӣ хатои харитаро пинҳон мекард.
 */
function makeToday(overrides: Record<string, unknown> = {}) {
  return {
    date: "2026-08-19",
    generated_at: "2026-08-19T06:00:00Z",
    timezone: "Asia/Dushanbe",
    sections: [...FIELD_TODAY_SECTIONS],
    shift: {
      worker_id: "w-1",
      checked_in: true,
      shift: {
        id: "sh-1",
        status: "planned",
        planned_start: "2026-08-19T02:00:00Z",
        planned_end: "2026-08-19T12:00:00Z",
        template_name: "Рӯзона",
        project_id: "p-1",
        project_code: "TWR",
        project_name: "Tower A",
      },
      attendance: null,
    },
    tasks: { total: 11, overdue: 2, items: [] },
    inspections: { total: 4, items: [] },
    defects: { total: 6, overdue: 1, items: [] },
    deliveries: { total: 3, items: [] },
    equipment: { total: 5, overdue: 0, items: [] },
    notifications: { unread: 7 },
    approvals: { total: 8, overdue: 2, items: [] },
    ...overrides,
  };
}

function mount(
  options: { permissions?: readonly string[]; payload?: Record<string, unknown> } = {}
) {
  const { permissions = ALL_PERMISSIONS, payload = makeToday() } = options;

  const today = vi.fn(async () => payload);
  const client = { field: { today } };

  // `ApiClient` майдонҳои private дорад — объекти оддӣ ба он мувофиқ шуда
  // наметавонад. Cast маҳз дар ЯК ҷо ҷамъ шудааст (ҳамон қоидаи `stubs.ts`).
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: [...permissions],
  });
  const view = renderWithLocale(<FieldTodayView />);
  return { ...view, today };
}

beforeEach(() => {
  resetNavigation("/field/today");
  auth.state = null;
});

// =============================================================================
// 1. Реестр (функсияҳои СОФ)
// =============================================================================

describe("имрӯз · реестри бахшҳо", () => {
  it("ҳар ҳашт бахши `services_today.SECTION_CODES` дар реестр ҳаст", () => {
    // Рӯйхат ДАСТӢ навишта шудааст: агар он аз худи реестр сохта мешуд, тест
    // ҳамеша сабз мешуд ва бахши фаромӯшшударо ҳеҷ гоҳ ошкор намекард.
    expect(FIELD_TODAY_SECTION_DEFS.map((section) => section.code)).toEqual([
      "shift",
      "tasks",
      "inspections",
      "defects",
      "deliveries",
      "equipment",
      "notifications",
      "approvals",
    ]);
  });

  it("бахши бе иҷозат дар рӯйхати тахминӣ нест", () => {
    const only = visibleTodaySections((code) => code === "notification.view");
    expect(only.map((section) => section.code)).toEqual(["notifications"]);
  });

  it("ҳақиқат рӯйхати `sections`-и ҷавоб аст, на иҷозати маҳаллӣ", () => {
    // Плани обунаи ширкат аз мизоҷ маълум нест: корбар метавонад
    // `warehouse.view` дошта бошад, вале ширкат модули анборро НАХАРИДА
    // бошад. Он гоҳ сервер бахшро УМУМАН намедиҳад.
    const present = presentTodaySections({ sections: ["tasks", "notifications"] });
    expect(present.map((section) => section.code)).toEqual(["tasks", "notifications"]);
  });

  it("бахши барои PWA экран надошта пайванд НАМЕГИРАД", () => {
    // `item.url`-и сабади тасдиқ ба саҳифаи МИЗИ КОРӢ ишора мекунад ва дар
    // режими `standalone` барномаро тарк мекард.
    const approvals = FIELD_TODAY_SECTION_DEFS.find((section) => section.code === "approvals");
    expect(approvals?.route).toBeNull();
  });
});

// =============================================================================
// 2. ЯК дархост
// =============================================================================

describe("имрӯз · як дархост", () => {
  it("ҳамаи ҳашт бахш аз ЯК даъвати `field.today()` меоянд", async () => {
    const { today } = mount();

    await screen.findByTestId("field-today-section-tasks");
    for (const code of FIELD_TODAY_SECTIONS) {
      expect(screen.getByTestId(`field-today-section-${code}`)).toBeInTheDocument();
    }
    // Маҳз ЯК дархост — на се ва на ҳашт.
    expect(today).toHaveBeenCalledTimes(1);
    expect(today).toHaveBeenCalledWith();
  });

  it("рақами ҳар бахш ба ҷои ХУДАШ мерасад", async () => {
    mount();

    expect(await screen.findByTestId("field-today-tasks-total")).toHaveTextContent("11");
    expect(screen.getByTestId("field-today-tasks-overdue")).toHaveTextContent("2");
    expect(screen.getByTestId("field-today-inspections-total")).toHaveTextContent("4");
    expect(screen.getByTestId("field-today-defects-total")).toHaveTextContent("6");
    expect(screen.getByTestId("field-today-defects-overdue")).toHaveTextContent("1");
    expect(screen.getByTestId("field-today-deliveries-total")).toHaveTextContent("3");
    expect(screen.getByTestId("field-today-equipment-total")).toHaveTextContent("5");
    expect(screen.getByTestId("field-today-notifications-unread")).toHaveTextContent("7");
    expect(screen.getByTestId("field-today-approvals-total")).toHaveTextContent("8");
  });

  it("бахши СМЕНА воқеан меояд ва лоиҳаро номбар мекунад", async () => {
    // Ин бахш то ин мавҷ УМУМАН имконнопазир буд: «кадом сатр аз они ман» аз
    // мизоҷ ҳисоб намешуд (`WorkerViewSet` филтри `user` надорад). Ҳоло онро
    // сервер мебандад.
    mount();
    expect(await screen.findByTestId("field-today-shift-project")).toHaveTextContent("Tower A");
    expect(screen.getByText(t("field.today.shift.checkedIn"))).toBeInTheDocument();
  });
});

// =============================================================================
// 3. Дарвозаҳо
// =============================================================================

describe("имрӯз · дарвозаҳо", () => {
  it("бахши дар `sections` набуда УМУМАН render намешавад", async () => {
    mount({
      payload: makeToday({
        sections: ["tasks", "notifications"],
        // Бахшҳои дигар дар ҷавоб нестанд — маҳз ҳамон тавре, ки сервер
        // барои корбари бе иҷозат ё ширкати бе план медиҳад.
        shift: undefined,
        inspections: undefined,
        defects: undefined,
        deliveries: undefined,
        equipment: undefined,
        approvals: undefined,
      }),
    });

    await screen.findByTestId("field-today-section-tasks");
    expect(screen.getByTestId("field-today-section-notifications")).toBeInTheDocument();
    expect(screen.queryByTestId("field-today-section-shift")).toBeNull();
    expect(screen.queryByTestId("field-today-section-defects")).toBeNull();
  });

  it("бе иҷозати дарвозаи endpoint дархост УМУМАН намеравад", async () => {
    // `FieldTodayView.VIEW_PERMISSION` дар backend `construction.view` аст.
    // Бе он ҷавоб кафолатан 403 буд — ва экран ба корбари муқаррарӣ хатои
    // сурхи бемаъно нишон медод.
    const { today } = mount({ permissions: ["notification.view"] });

    expect(await screen.findByText(t("field.today.noAccess"))).toBeInTheDocument();
    expect(today).not.toHaveBeenCalled();
  });

  it("коди дарвоза ҳамон `construction.view`-и backend аст", () => {
    expect(FIELD_TODAY_PERMISSION).toBe("construction.view");
  });

  it("рӯйхати холии `sections` матни ҳолати холӣ медиҳад, на хато", async () => {
    mount({ payload: makeToday({ sections: [] }) });
    expect(await screen.findByText(t("field.today.empty"))).toBeInTheDocument();
  });

  it("афтидани дархост хатои фаҳмо медиҳад ва рақами сохта намесозад", async () => {
    const today = vi.fn(async () => {
      throw new Error("boom");
    });
    auth.state = makeAuthState({
      client: { field: { today } } as unknown as ClientStub,
      permissions: [...ALL_PERMISSIONS],
    });
    renderWithLocale(<FieldTodayView />);

    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.queryByTestId("field-today-tasks-total")).toBeNull();
  });
});
