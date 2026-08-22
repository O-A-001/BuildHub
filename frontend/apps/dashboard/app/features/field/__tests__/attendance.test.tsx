// Тестҳои экрани «Ҳозирӣ».
//
// Ду даъвои ин файл муҳимтарин даъвоҳои тамоми мавҷанд ва ҳарду ба РОСТҚАВЛӢ
// тааллуқ доранд, на ба намуд:
//
//   1. Бе `workforce.manage_attendance` тугмаи қайд УМУМАН render намешавад ва
//      корбар сабабро мехонад. Тугмаи мурда дар ин экран ба сабти корвақт ва
//      аз он ҷо ба маош мерасад.
//   2. Дар ҳеҷ ҷои модул матни «GPS», «радиус» ё «геолокатсия» нест. Backend
//      ҳеҷ координата надорад ва ҳар чунин калима ваъдаи дурӯғ мебуд.

import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LOCALES, fieldMessages, translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import type {
  AttendanceRecord,
  Project,
  ProjectRoster,
  WorkerAssignment,
  WorkShift,
} from "@buildhub/types";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState, paginated } from "../../../components/__tests__/_harness/stubs";
import type { ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  ATTENDANCE_MANAGE_PERMISSION,
  FieldAttendanceView,
} from "../views/attendance-view";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const VIEW_PERMISSION = "workforce.view_attendance";

function makeProjectRow(): Project {
  return {
    id: "p-1",
    name: "Tower A",
    code: "TWR-A",
    status: "active",
    project_type: "residential",
    city: "Dushanbe",
    currency: "TJS",
    is_active: true,
    archived_at: null,
    buildings_count: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    row_version: 1,
  } as Project;
}

function makeAssignment(overrides: Partial<WorkerAssignment> = {}): WorkerAssignment {
  return {
    id: "wa-1",
    worker: "w-1",
    worker_display: "Аҳмад Раҳимов",
    worker_number: "WRK-000001",
    project: "p-1",
    building: null,
    wbs_node: null,
    task: null,
    location: null,
    trade: null,
    trade_code: null,
    start_date: "2026-08-01",
    end_date: null,
    supervisor: null,
    status: "active",
    allocation_percent: 100,
    created_by: null,
    updated_by: null,
    archived_at: null,
    created_at: "2026-08-01T00:00:00Z",
    updated_at: "2026-08-01T00:00:00Z",
    row_version: 1,
  } as WorkerAssignment;
}

function makeRecord(overrides: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    id: "ar-1",
    worker: "w-1",
    worker_number: "WRK-000001",
    worker_display: "Аҳмад Раҳимов",
    project: "p-1",
    shift: null,
    shift_name: null,
    date: "2026-08-15",
    check_in: "2026-08-15T03:12:00Z",
    check_out: null,
    worked_minutes: 120,
    break_minutes: 0,
    late_minutes: 12,
    early_leave_minutes: 0,
    overtime_minutes: 0,
    status: "late",
    source: "supervisor",
    created_by: null,
    updated_by: null,
    archived_at: null,
    created_at: "2026-08-15T03:12:00Z",
    updated_at: "2026-08-15T03:12:00Z",
    row_version: 1,
    ...overrides,
  } as AttendanceRecord;
}

function makeShift(overrides: Partial<WorkShift> = {}): WorkShift {
  return {
    id: "sh-1",
    worker: "w-1",
    worker_number: "WRK-000001",
    worker_display: "Аҳмад Раҳимов",
    team: null,
    team_code: null,
    team_name: null,
    project: "p-1",
    template: "tpl-1",
    template_name: "Басти рӯзонаи QA",
    date: "2026-08-15",
    planned_start: "2026-08-15T03:00:00Z",
    planned_end: "2026-08-15T12:00:00Z",
    status: "planned",
    created_by: null,
    updated_by: null,
    archived_at: null,
    created_at: "2026-08-15T00:00:00Z",
    updated_at: "2026-08-15T00:00:00Z",
    row_version: 1,
    ...overrides,
  } as WorkShift;
}

interface Stubs {
  today: ReturnType<typeof vi.fn>;
  shifts: ReturnType<typeof vi.fn>;
  roster: ReturnType<typeof vi.fn>;
  checkIn: ReturnType<typeof vi.fn>;
  checkOut: ReturnType<typeof vi.fn>;
  evaluate: ReturnType<typeof vi.fn>;
}

function mount(
  options: {
    permissions?: readonly string[];
    records?: AttendanceRecord[];
    shifts?: WorkShift[];
  } = {}
): Stubs {
  const { permissions = [VIEW_PERMISSION], records = [makeRecord()], shifts = [] } = options;

  const stubs: Stubs = {
    today: vi.fn(async () => ({ date: "2026-08-15", results: records })),
    shifts: vi.fn(async () => paginated(shifts)),
    roster: vi.fn(
      async (): Promise<ProjectRoster> => ({
        project_id: "p-1",
        workers: [makeAssignment()],
        teams: [],
      })
    ),
    checkIn: vi.fn(async () => makeRecord()),
    checkOut: vi.fn(async () => makeRecord({ check_out: "2026-08-15T12:00:00Z" })),
    evaluate: vi.fn(async () => ({
      worker_id: "w-1",
      project_id: "p-1",
      allowed: false,
      blocked: [{ code: "induction_missing", kind: "induction" }],
      warnings: [],
    })),
  };

  const client = {
    projects: vi.fn(async () => paginated([makeProjectRow()])),
    workforce: {
      attendance: { today: stubs.today, checkIn: stubs.checkIn, checkOut: stubs.checkOut },
      shifts: { list: stubs.shifts },
      roster: { get: stubs.roster },
      siteAccess: { evaluate: stubs.evaluate },
    },
  };

  auth.state = {
    ...makeAuthState({ client: client as unknown as ClientStub, permissions }),
    me: {
      user: { id: "u-1", full_name: "Прораб" },
      companies: [],
      permissions: [...permissions],
      current_company_id: "company-1",
    } as unknown as AuthState["me"],
  };

  renderWithLocale(<FieldAttendanceView />);
  return stubs;
}

// =============================================================================
// 1. Гейти НАВИШТ
// =============================================================================

describe("ҳозирии майдонӣ · иҷозати қайд", () => {
  it("бе `manage_attendance` тугмаи қайд УМУМАН нест ва сабаб фаҳмо аст", async () => {
    mount({ permissions: [VIEW_PERMISSION] });

    await waitFor(() => {
      expect(screen.getByTestId("field-attendance-no-manage")).toBeInTheDocument();
    });

    // На тугмаи фаъол ва на тугмаи «баста» — амале, ки иҷозат нест, дар экран
    // ҲЕҶ ГУНА нишона надорад.
    expect(
      screen.queryByRole("button", { name: t("field.attendance.checkInAction") })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("field.attendance.checkOutAction") })
    ).toBeNull();

    // Сабаб ҳам ба забони одам, ҳам бо коди дақиқ барои админ.
    expect(screen.getByText(t("field.attendance.noManage"))).toBeInTheDocument();
    expect(screen.getByText(t("field.attendance.noManageHint"))).toBeInTheDocument();
    expect(screen.getByText(ATTENDANCE_MANAGE_PERMISSION)).toBeInTheDocument();
  });

  it("бе иҷозат бригада умуман кашида НАМЕШАВАД", async () => {
    const stubs = mount({ permissions: [VIEW_PERMISSION] });
    await waitFor(() => expect(stubs.today).toHaveBeenCalled());
    expect(stubs.roster).not.toHaveBeenCalled();
  });

  it("бо `manage_attendance` тугмаи қайд пайдо мешавад", async () => {
    mount({ permissions: [VIEW_PERMISSION, ATTENDANCE_MANAGE_PERMISSION], records: [] });

    const picker = await screen.findByTestId("field-project-picker");
    await userEvent.selectOptions(picker, "p-1");

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: t("field.attendance.checkInAction") })
      ).toBeInTheDocument();
    });
    expect(screen.queryByTestId("field-attendance-no-manage")).toBeNull();
  });

  it("`check-in` вақти телефонро НАМЕФИРИСТАД — `at` дар бадан нест", async () => {
    const stubs = mount({
      permissions: [VIEW_PERMISSION, ATTENDANCE_MANAGE_PERMISSION],
      records: [],
    });

    const picker = await screen.findByTestId("field-project-picker");
    await userEvent.selectOptions(picker, "p-1");

    const button = await screen.findByRole("button", {
      name: t("field.attendance.checkInAction"),
    });
    await userEvent.click(button);

    await waitFor(() => expect(stubs.checkIn).toHaveBeenCalledTimes(1));
    const body = stubs.checkIn.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body).toEqual({ worker: "w-1", project: "p-1", source: "supervisor" });
    expect(Object.keys(body)).not.toContain("at");
  });

  it("сатри дорои check-in тугмаи «Оғози кор»-ро такрор НАМЕКУНАД", async () => {
    mount({
      permissions: [VIEW_PERMISSION, ATTENDANCE_MANAGE_PERMISSION],
      records: [makeRecord()],
    });

    const picker = await screen.findByTestId("field-project-picker");
    await userEvent.selectOptions(picker, "p-1");

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: t("field.attendance.checkOutAction") })
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("button", { name: t("field.attendance.checkInAction") })
    ).toBeNull();
  });
});

// =============================================================================
// 2. Санҷиши дастрасӣ — ОГОҲКУНАНДА, на дарвоза
// =============================================================================

describe("ҳозирии майдонӣ · дастрасии майдон", () => {
  it("натиҷаи санҷиш ошкоро мегӯяд, ки қайдро НАМЕБАНДАД", async () => {
    const stubs = mount({
      permissions: [VIEW_PERMISSION, ATTENDANCE_MANAGE_PERMISSION],
      records: [],
    });

    const picker = await screen.findByTestId("field-project-picker");
    await userEvent.selectOptions(picker, "p-1");

    await userEvent.click(
      await screen.findByRole("button", { name: t("field.attendance.accessCheck") })
    );

    await waitFor(() => expect(stubs.evaluate).toHaveBeenCalledWith({
      worker: "w-1",
      project: "p-1",
    }));

    const panel = await screen.findByTestId("field-attendance-access");
    expect(panel).toHaveTextContent(t("field.attendance.accessAdvisory"));
    expect(panel).toHaveTextContent(translate("tg", "workforce.accessBlock.induction_missing"));

    // Монеа ҳаст, вале тугмаи қайд ҳамоно ҷои худро дорад: сервер онро
    // намебандад ва экран набояд бандад.
    expect(
      screen.getByRole("button", { name: t("field.attendance.checkInAction") })
    ).toBeInTheDocument();
  });
});

// =============================================================================
// 3. МУҲИМТАРИН: ҳеҷ ваъдаи ҷойгиршавӣ
// =============================================================================

describe("ҳозирии майдонӣ · ҳеҷ ваъдаи ҷойгиршавӣ", () => {
  /**
   * Калимаҳое, ки backend онҳоро ТАЪМИН КАРДА НАМЕТАВОНАД.
   *
   * `AttendanceRecord` ва `AttendanceCheckInSerializer` ҳеҷ майдони координата
   * надоранд. Ҳар яке аз ин калимаҳо дар экран ба корбар мефаҳмонд, ки система
   * ҷои ӯро медонад — ва ҳамон бовар рӯзи баҳс дар бораи корвақт мешиканад.
   */
  const FORBIDDEN = [
    /GPS/i,
    /геолокатсия/i,
    /геолокаци/i,
    /geoloc/i,
    /geofence/i,
    /радиус/i,
    /\bradius\b/i,
    /координат/i,
    /coordinate/i,
  ];

  it("дар экран ҳеҷ калимаи ҷойгиршавӣ нест", async () => {
    mount({ permissions: [VIEW_PERMISSION, ATTENDANCE_MANAGE_PERMISSION] });
    await waitFor(() => expect(screen.getByTestId("field-attendance-today")).toBeInTheDocument());

    const text = document.body.textContent ?? "";
    for (const pattern of FORBIDDEN) expect(pattern.test(text)).toBe(false);
  });

  it("дар ЛУҒАТИ тамоми модул низ ҳеҷ калимаи ҷойгиршавӣ нест", () => {
    // Тести экран танҳо матни render-шударо мебинад. Луғат метавонад калидеро
    // нигоҳ дорад, ки ҳанӯз ҷои худро наёфтааст — ва рӯзе касе онро мегузорад.
    const bad: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(fieldMessages[locale])) {
        if (FORBIDDEN.some((pattern) => pattern.test(value))) bad.push(`${locale}: ${key}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("матни манбаи вақт ҳаст ва он серверро номбар мекунад", async () => {
    mount({ permissions: [VIEW_PERMISSION] });
    expect(await screen.findByText(t("field.attendance.serverTime"))).toBeInTheDocument();
  });
});

// =============================================================================
// 4. НОМИ БАСТ — ҲЕҶ ГОҲ UUID
// =============================================================================
//
// *** ЧАРО ИН БЛОК ВУҶУД ДОРАД ***
// Дар санҷиши ЗИНДА бо маълумоти ВОҚЕИИ ширкат экран маҳз ҳамин сатрро чоп
// мекард:
//
//     Смена: ead5e969-e528-4403-a277-6b3f54b8e009
//
// `AttendanceRecord.shift` калиди бегона аст ва серверайзери
// `/workforce/attendance/today/` барои он ҳеҷ майдони намоиш намедиҳад. Экран
// онро бе тарҷума ба коргар медод. Тестҳои зерин ҳарду ҳолатро мебанданд: ном
// ҳаст -> ном, ном нест -> матни фаҳмо, вале ҲАРГИЗ на UUID.

describe("ҳозирии майдонӣ · номи баст", () => {
  const SHIFT_ID = "ead5e969-e528-4403-a277-6b3f54b8e009";

  // 【ЧАРО ИН ТЕСТҲО МЕХАНИЗМИ ХУДРО ИВАЗ КАРДАНД】
  // Ният ҳамон аст: коргар набояд UUID бинад. Танҳо МАНБАИ ном тағйир ёфт.
  // Нусхаи аввал номро бо дархости ИЛОВАГӢ ба `shifts/` мегирифт, зеро
  // `AttendanceRecordSerializer` ҳеҷ майдони намоиш надошт. Сипас сабаби
  // решагӣ дар backend ислоҳ шуд — `shift_name` пайдо шуд ва queryset-и
  // `today` `select_related("shift__template")` гирифт. Дархости иловагӣ
  // қарзи мизоҷ буд ва бартараф шуд; ин ҷо он дигар интизор намешавад.
  it("ба ҷои UUID номи шаблони бастро нишон медиҳад", async () => {
    const stubs = mount({
      records: [makeRecord({ shift: SHIFT_ID, shift_name: "Басти рӯзонаи QA-164616" })],
    });

    await waitFor(() => {
      expect(screen.getByText(/Басти рӯзонаи QA/)).toBeInTheDocument();
    });

    // Ном аз худи сатр меояд — ҳеҷ дархости иловагӣ намеравад.
    expect(stubs.shifts).not.toHaveBeenCalled();

    // Ва UUID дар ҳеҷ ҷои экран нест.
    expect(screen.queryByText(new RegExp(SHIFT_ID))).toBeNull();
  });

  it("бе номи шаблон матни фаҳмо медиҳад, на UUID", async () => {
    // Шаблони беном ҳолати ВОҚЕӢ аст: сервер он гоҳ `null` медиҳад.
    mount({ records: [makeRecord({ shift: SHIFT_ID, shift_name: null })] });

    await waitFor(() => {
      expect(screen.getAllByText(new RegExp(t("field.attendance.shiftNone"))).length).toBeGreaterThan(0);
    });
    expect(screen.queryByText(new RegExp(SHIFT_ID))).toBeNull();
  });

  it("номи аз фосила иборат низ ба матни фаҳмо мегузарад", async () => {
    // Сервер метавонад сатри холии буришнашуда диҳад; он аз UUID беҳтар нест.
    mount({ records: [makeRecord({ shift: SHIFT_ID, shift_name: "   " })] });

    await waitFor(() => {
      expect(screen.getAllByText(new RegExp(t("field.attendance.shiftNone"))).length).toBeGreaterThan(0);
    });
  });

  it("барои номи баст ҳеҷ дархости иловагӣ намеравад", async () => {
    // Дархости бефоида дар шабакаи заифи объект гарон аст.
    const stubs = mount({ records: [makeRecord({ shift: null })] });
    await waitFor(() => {
      expect(screen.getByTestId("field-attendance-today")).toBeInTheDocument();
    });
    expect(stubs.shifts).not.toHaveBeenCalled();
  });
});
