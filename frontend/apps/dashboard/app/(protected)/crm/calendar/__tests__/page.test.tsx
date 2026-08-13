// Тестҳои саҳифаи ТАҚВИМ.
//
// Панҷ фарзияи асосӣ:
//   1. МИНТАҚАИ ВАҚТ АЗ ШИРКАТ — фосилаи дархост ва тақсими рӯзҳо маҳз дар он
//      ҳисоб мешаванд; агар минтақаи ширкат дастрас набошад, тақвим кор мекунад
//      ва ОШКОРО мегӯяд, ки минтақаи браузер гирифта шуд;
//   2. се намуд (рӯз / ҳафта / моҳ) фосилаи ГУНОГУН мефиристанд;
//   3. фаъолият ва намоиш ду қабати ҶУДО мебошанд ва иҷозати ҷудо доранд;
//   4. ҳамдигарпӯшӣ аломати ошкоро дорад;
//   5. шабака бо клавиатура идора мешавад (тирчаҳо + Enter).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import type { CrmActivityFilters, CrmShowingFilters } from "@buildhub/types";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  TEST_TIME_ZONE,
  makeActivityRow,
  makeCrmAuthState,
  makeMe,
  makeShowingRow,
  page,
  resetCrmCaches,
} from "../../../../features/crm/activities/__tests__/_support";
import CalendarRoute from "../page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const BOTH = ["crm_activity.view", "crm_showing.view"];

interface CalendarCalls {
  activities: CrmActivityFilters[];
  showings: CrmShowingFilters[];
}

function setup(
  options: {
    activityRows?: ReturnType<typeof makeActivityRow>[];
    showingRows?: ReturnType<typeof makeShowingRow>[];
    permissions?: readonly string[];
    timezone?: (() => Promise<{ timezone: string }>) | null;
  } = {}
): CalendarCalls {
  const calls: CalendarCalls = { activities: [], showings: [] };
  const activities: Record<string, unknown> = {
    list: (params: CrmActivityFilters) => {
      calls.activities.push(params);
      return Promise.resolve(page(options.activityRows ?? []));
    },
  };
  if (options.timezone === null) {
    activities.calendarSettings = () => Promise.reject(new Error("forbidden"));
  } else if (options.timezone !== undefined) {
    activities.calendarSettings = options.timezone;
  }

  auth.state = makeCrmAuthState(
    {
      activities,
      showings: {
        list: (params: CrmShowingFilters) => {
          calls.showings.push(params);
          return Promise.resolve(page(options.showingRows ?? []));
        },
      },
    },
    { permissions: options.permissions ?? BOTH, me: makeMe() }
  );
  return calls;
}

beforeEach(() => {
  resetNavigation("/crm/calendar?day=2026-07-29");
  resetCrmCaches();
});

afterEach(() => {
  auth.state = null;
});

describe("тақвим: минтақаи вақт", () => {
  it("минтақаи ШИРКАТро мегирад ва онро эълон мекунад", async () => {
    setup();
    renderWithLocale(<CalendarRoute />);

    expect(
      await screen.findByText(
        new RegExp(t("crm.activities.calendar.timezoneCompany"))
      )
    ).toBeInTheDocument();
    expect(screen.getByText(new RegExp(TEST_TIME_ZONE))).toBeInTheDocument();
  });

  it("агар минтақаи ширкат дастрас набошад, ОШКОРО ба минтақаи браузер мегузарад", async () => {
    setup({ timezone: null });
    renderWithLocale(<CalendarRoute />);

    // Матни пурра қавс дорад — дар `RegExp` он метазнак мешавад, бинобар ин
    // танҳо қисми оғозаш ҷустуҷӯ мешавад.
    expect(await screen.findByText(/Минтақаи вақти браузер/)).toBeInTheDocument();
  });

  it("марзи фосиларо дар минтақаи ширкат ҳисоб мекунад, на дар UTC", async () => {
    const calls = setup();
    resetNavigation("/crm/calendar?day=2026-07-29&mode=day");
    renderWithLocale(<CalendarRoute />);

    await waitFor(() => expect(calls.activities.length).toBeGreaterThan(0));
    const last = calls.activities[calls.activities.length - 1];
    // Нимишаби 29-уми Душанбе = 28-ум соати 19:00 UTC.
    expect(last?.scheduled_after).toBe("2026-07-28T19:00:00.000Z");
    expect(last?.scheduled_before).toBe("2026-07-29T18:59:59.000Z");
  });
});

describe("тақвим: намудҳо", () => {
  it("намуди рӯз як рӯз, ҳафта ҳафт рӯз ва моҳ 42 рӯз мегирад", async () => {
    const calls = setup();
    resetNavigation("/crm/calendar?day=2026-07-29&mode=month");
    renderWithLocale(<CalendarRoute />);

    await waitFor(() => expect(calls.activities.length).toBeGreaterThan(0));
    const month = calls.activities[calls.activities.length - 1];
    // Шабакаи моҳ аз душанбеи ҳафтаи аввал сар мешавад: 2026-06-29.
    expect(month?.scheduled_after).toBe("2026-06-28T19:00:00.000Z");

    await userEvent.click(
      screen.getByRole("button", { name: t("crm.activities.calendar.view.week") })
    );
    await waitFor(() => {
      const week = calls.activities[calls.activities.length - 1];
      expect(week?.scheduled_after).toBe("2026-07-26T19:00:00.000Z");
    });
    expect(currentUrl()).toContain("mode=week");
  });

  it("шабакаи моҳ 42 катак дорад", async () => {
    setup();
    resetNavigation("/crm/calendar?day=2026-07-29&mode=month");
    renderWithLocale(<CalendarRoute />);

    const grid = await screen.findByRole("grid", {
      name: t("crm.activities.calendar.grid"),
    });
    expect(within(grid).getAllByRole("gridcell")).toHaveLength(42);
  });

  it("намуди `agenda` рӯйхати рӯзҳоро медиҳад, на шабака", async () => {
    setup({ activityRows: [makeActivityRow()] });
    resetNavigation("/crm/calendar?day=2026-07-28&mode=agenda");
    renderWithLocale(<CalendarRoute />);

    await screen.findByRole("link", { name: /Занги аввал/ });
    expect(screen.queryByRole("grid")).toBeNull();
  });
});

describe("тақвим: қабатҳо ва иҷозатҳо", () => {
  it("фаъолият ва намоишро бо фарқи ВИЗУАЛӢ нишон медиҳад", async () => {
    setup({
      activityRows: [makeActivityRow({ subject: "Занги субҳ" })],
      showingRows: [makeShowingRow({ unit_number: "101" })],
    });
    resetNavigation("/crm/calendar?day=2026-07-28&mode=agenda");
    renderWithLocale(<CalendarRoute />);

    expect(await screen.findByRole("link", { name: /Занги субҳ/ })).toBeInTheDocument();
    const showing = await screen.findByRole("link", { name: /101/ });
    expect(
      within(showing).getAllByText(t("crm.activities.calendar.legend.showing")).length
    ).toBeGreaterThan(0);
  });

  it("бе `crm_showing.view` қабати намоишҳо умуман дархост намешавад", async () => {
    const calls = setup({ permissions: ["crm_activity.view"] });
    renderWithLocale(<CalendarRoute />);

    await waitFor(() => expect(calls.activities.length).toBeGreaterThan(0));
    expect(calls.showings).toHaveLength(0);
    expect(
      screen.getByText(t("crm.activities.calendar.noAccessShowings"))
    ).toBeInTheDocument();
  });

  it("бе ҳеҷ иҷозати CRM мазмун нишон дода намешавад", async () => {
    setup({ permissions: [] });
    renderWithLocale(<CalendarRoute />);

    expect(await screen.findByText(t("crm.permissions.deniedTitle"))).toBeInTheDocument();
  });
});

describe("тақвим: рӯзи интихобшуда ҳамеша дар шабака аст", () => {
  // *** БОГИ BASELINE ***
  // Саҳифа рӯзи интихобшударо `useState(todayKey)` мегирифт, вале шабака аз
  // ЛАНГАРи URL сохта мешавад. Вақте имрӯз берун аз шабака мемонд
  // (`?day=2026-07-29`, ва имрӯз аллакай моҳи август), ҳеҷ катак
  // `tabIndex=0`/`aria-pressed="true"` намегирифт ва тамоми навигатсияи
  // клавиатура мешикаст. Ин тестҳо вақтро САХТ мебанданд — вагарна натиҷа аз
  // рӯзи иҷрои CI вобаста мешуд.
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Танҳо `Date` сохта мешавад: `setTimeout`-и воқеӣ ба `waitFor` лозим аст. */
  function freezeToday(iso: string): void {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(iso));
  }

  it("имрӯзи БЕРУН аз шабака интихобро вайрон намекунад", async () => {
    // Шабакаи июли 2026: 2026-06-29 … 2026-08-09. Имрӯз берун аз он аст.
    freezeToday("2026-08-20T06:00:00Z");
    setup();
    resetNavigation("/crm/calendar?day=2026-07-29&mode=month");
    renderWithLocale(<CalendarRoute />);

    const grid = await screen.findByRole("grid", {
      name: t("crm.activities.calendar.grid"),
    });
    const cells = within(grid).getAllByRole("button");
    const pressed = cells.filter((node) => node.getAttribute("aria-pressed") === "true");
    const focusable = cells.filter((node) => node.getAttribute("tabindex") === "0");

    expect(pressed).toHaveLength(1);
    expect(focusable).toHaveLength(1);
    expect(pressed[0]).toBe(focusable[0]);
    // Катаки 31-ум = 2026-07-29 (шабака аз 2026-06-29 сар мешавад).
    expect(cells.indexOf(pressed[0] as HTMLElement)).toBe(30);
  });

  it("бе рӯзи URL имрӯзро интихоб мекунад", async () => {
    freezeToday("2026-07-20T06:00:00Z");
    setup();
    resetNavigation("/crm/calendar?mode=month");
    renderWithLocale(<CalendarRoute />);

    const grid = await screen.findByRole("grid", {
      name: t("crm.activities.calendar.grid"),
    });
    const pressed = within(grid)
      .getAllByRole("button")
      .filter((node) => node.getAttribute("aria-pressed") === "true");
    expect(pressed).toHaveLength(1);
    // Ҳамон катак «имрӯз» ҳам ҳисоб мешавад.
    expect(pressed[0]?.getAttribute("data-today")).toBe("true");
  });
});

describe("тақвим: ҳамдигарпӯшӣ ва клавиатура", () => {
  it("ду рӯйдоди ҳамдигарпӯшро ОШКОРО қайд мекунад", async () => {
    setup({
      activityRows: [
        makeActivityRow({
          id: "a-1",
          subject: "Якум",
          scheduled_start: "2026-07-28T05:00:00Z",
          scheduled_end: "2026-07-28T06:30:00Z",
        }),
        makeActivityRow({
          id: "a-2",
          subject: "Дуюм",
          scheduled_start: "2026-07-28T06:00:00Z",
          scheduled_end: "2026-07-28T07:00:00Z",
        }),
      ],
    });
    resetNavigation("/crm/calendar?day=2026-07-28&mode=agenda");
    renderWithLocale(<CalendarRoute />);

    await screen.findByRole("link", { name: /Якум/ });
    expect(screen.getAllByText(t("crm.activities.calendar.overlap"))).toHaveLength(2);
  });

  it("вохӯриҳои ПАЙИҲАМ ҳамдигарпӯш ҳисоб намешаванд", async () => {
    setup({
      activityRows: [
        makeActivityRow({
          id: "a-1",
          subject: "Якум",
          scheduled_start: "2026-07-28T05:00:00Z",
          scheduled_end: "2026-07-28T06:00:00Z",
        }),
        makeActivityRow({
          id: "a-2",
          subject: "Дуюм",
          scheduled_start: "2026-07-28T06:00:00Z",
          scheduled_end: "2026-07-28T07:00:00Z",
        }),
      ],
    });
    resetNavigation("/crm/calendar?day=2026-07-28&mode=agenda");
    renderWithLocale(<CalendarRoute />);

    await screen.findByRole("link", { name: /Якум/ });
    expect(screen.queryByText(t("crm.activities.calendar.overlap"))).toBeNull();
  });

  it("дар шабака танҳо ЯК катак `tabIndex=0` дорад", async () => {
    setup();
    resetNavigation("/crm/calendar?day=2026-07-29&mode=month");
    renderWithLocale(<CalendarRoute />);

    const grid = await screen.findByRole("grid", {
      name: t("crm.activities.calendar.grid"),
    });
    const focusable = within(grid)
      .getAllByRole("button")
      .filter((node) => node.getAttribute("tabindex") === "0");
    expect(focusable).toHaveLength(1);
  });

  it("бо тирчаҳо фокус байни рӯзҳо ҳаракат мекунад", async () => {
    setup();
    resetNavigation("/crm/calendar?day=2026-07-29&mode=month");
    renderWithLocale(<CalendarRoute />);

    const grid = await screen.findByRole("grid", {
      name: t("crm.activities.calendar.grid"),
    });
    const selected = within(grid)
      .getAllByRole("button")
      .find((node) => node.getAttribute("aria-pressed") === "true");
    expect(selected).toBeDefined();
    if (selected === undefined) throw new Error("катаки интихобшуда ёфт нашуд");

    selected.focus();
    await userEvent.keyboard("{ArrowRight}");

    await waitFor(() => {
      const next = within(grid)
        .getAllByRole("button")
        .find((node) => node.getAttribute("aria-pressed") === "true");
      expect(next).not.toBe(selected);
    });
  });

  it("Enter рӯзро мекушояд ва намудро ба «рӯз» мегардонад", async () => {
    setup();
    resetNavigation("/crm/calendar?day=2026-07-29&mode=month");
    renderWithLocale(<CalendarRoute />);

    const grid = await screen.findByRole("grid", {
      name: t("crm.activities.calendar.grid"),
    });
    const selected = within(grid)
      .getAllByRole("button")
      .find((node) => node.getAttribute("aria-pressed") === "true");
    if (selected === undefined) throw new Error("катаки интихобшуда ёфт нашуд");

    selected.focus();
    await userEvent.keyboard("{Enter}");

    await waitFor(() => expect(currentUrl()).toContain("mode=day"));
  });
});
