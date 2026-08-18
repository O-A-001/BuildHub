// Тестҳои саҳифаи `/construction/analytics`.
//
// ҲАФТ САМТ:
//   1. ДАСТРАСӢ — бе `construction.view` ҳеҷ дархост намеравад;
//   2. ЯК БАХШ = ЯК ДАРХОСТ — кушодани саҳифа ҳашт endpoint-ро якбора намезанад;
//   3. БАХШ ДАР URL — пайванди «ин рақамҳоро бинед» кор мекунад;
//   4. ЭХОи ФИЛТРҲО — майдони `filters`-и ҷавоб ҳамчун ТАТБИҚШУДА нишон дода
//      мешавад (дарси Phase 4.5), на ҳамчун рӯйхати вариантҳо;
//   5. СОДИРОТ — файли CSV матни хатарнокро ҳамчун ФОРМУЛА намегузорад;
//   6. ҲЕҶ КАЛИДИ ХОМ дар DOM-и render-шуда (тӯри «браузерӣ»-и калид);
//   7. МИҚЁСИ РАҚАМ — нисбати 0..1 ва фоизи 0..100 омехта намешаванд.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  makeConstructionClient,
  makeDefectAnalytics,
  makeProject,
  makeSummary,
  type RouteHandler,
  type TestConstructionHttp,
} from "../../../../features/construction/docs/__tests__/_support";
import { DOCS_MESSAGES } from "../../../../features/construction/docs/messages";
import AnalyticsPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);
const dt = (key: string): string => DOCS_MESSAGES.tg[key] ?? key;

const SUMMARY = "/construction/analytics/summary/";
const DEFECTS = "/construction/analytics/defects/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestConstructionHttp {
  const handlers: Record<string, RouteHandler> = {
    [SUMMARY]: () => makeSummary(),
    [DEFECTS]: () => makeDefectAnalytics(),
    ...options.handlers,
  };
  const { client, http } = makeConstructionClient(handlers, [makeProject()]);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["construction.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/construction/analytics");
  auth.state = null;
});

describe("дастрасӣ", () => {
  it("бе иҷозат ҳеҷ дархости таҳлил намеравад", async () => {
    const http = setup({ permissions: [] });
    renderWithLocale(<AnalyticsPage />);

    expect(await screen.findByText(t("construction.common.forbiddenTitle"))).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });
});

describe("бахшҳо", () => {
  it("кушодани саҳифа ТАНҲО ҷамъбастро мехонад", async () => {
    const http = setup({});
    renderWithLocale(<AnalyticsPage />);

    await screen.findByText("42.50");
    const analyticsCalls = http.requests.filter((request) =>
      request.path.startsWith("/construction/analytics/")
    );
    expect(analyticsCalls).toHaveLength(1);
    expect(analyticsCalls[0]?.path).toBe(SUMMARY);
  });

  it("гузариш ба бахши дигар онро дар URL мегузорад ва ҳамон endpoint-ро мехонад", async () => {
    const http = setup({});
    renderWithLocale(<AnalyticsPage />);
    await screen.findByText("42.50");

    await userEvent.click(screen.getByRole("button", { name: t("construction.common.navDefects") }));

    await waitFor(() => {
      expect(currentUrl()).toContain("section=defects");
    });
    await waitFor(() => {
      expect(http.last(DEFECTS)).toBeDefined();
    });
  });
});

describe("эхои филтрҳои ТАТБИҚШУДА", () => {
  it("майдони `filters`-и ҷавоб ҳамчун «филтрҳои татбиқшуда» намоён аст", async () => {
    setup({
      handlers: {
        [SUMMARY]: () =>
          makeSummary({
            filters: {
              project: "project-1",
              building: null,
              phase: null,
              work_package: null,
              manager: null,
              status: null,
              severity: null,
            },
          }),
      },
    });
    renderWithLocale(<AnalyticsPage />);

    const region = await screen.findByRole("region", {
      name: dt("construction.analytics.dashboard.appliedFilters"),
    });
    // Маҳз қимате, ки СЕРВЕР татбиқ кард — на он чизе, ки корбар интихоб кард.
    expect(region.textContent).toContain("project-1");
  });

  it("барчаспи филтр номи ХОНДАШАВАНДА медиҳад, на `work_package`-и хом", async () => {
    // Блоки «Филтрҳои татбиқшуда» номи МАЙДОНИ API-ро рост render мекард ва
    // корбари тоҷик дар экран `work_package: —` медид. Ин ҷо талаб карда
    // мешавад, ки ҳар калиди эхо матни маҳаллисозишударо гирад.
    setup({
      handlers: {
        [SUMMARY]: () =>
          makeSummary({
            filters: {
              project: null,
              building: null,
              phase: null,
              work_package: "wp-1",
              manager: null,
              status: null,
              severity: null,
            },
          }),
      },
    });
    renderWithLocale(<AnalyticsPage />);

    const region = await screen.findByRole("region", {
      name: dt("construction.analytics.dashboard.appliedFilters"),
    });
    const text = region.textContent ?? "";
    // Қимат ҳамоно хом мемонад (ID-и сервер), вале НОМ тарҷума мешавад.
    expect(text).toContain("wp-1");
    for (const key of [
      "project",
      "building",
      "phase",
      "work_package",
      "manager",
      "status",
      "severity",
    ]) {
      expect(text, key).not.toContain(key);
    }
    expect(text).toContain(t("construction.nodeType.work_package"));
    expect(text).toContain(t("construction.common.project"));
    expect(text).toContain(t("construction.common.severity"));
  });

  it("нишонаи «аз кэш» танҳо вақте меояд, ки сервер `cached: true` гуфт", async () => {
    setup({ handlers: { [SUMMARY]: () => makeSummary({ cached: true }) } });
    renderWithLocale(<AnalyticsPage />);

    expect(
      await screen.findByText(dt("construction.analytics.dashboard.cached"))
    ).toBeInTheDocument();
  });
});

describe("ҳеҷ калиди хом ба DOM намерасад", () => {
  // *** ЧАРО ТӮРИ ДУЮМ ЛОЗИМ АСТ ***
  // `docs/__tests__/messages.test.ts` сарчашмаро мехонад ва танҳо `dt("…")`-ро
  // мегирифт. Барчаспи `t("construction.severity")` (калиди НОМАВҶУД, зеро
  // танҳо `construction.severity.low` ва ғ. ҳастанд) аз он тӯр гузашт ва дар
  // экран ҳамчун матни хом менишаст — вале ТАНҲО баъди кушодани `<details>`-и
  // «Филтрҳо». Ин ҷо DOM-и ВОҚЕИИ render-шуда санҷида мешавад.
  it("DOM-и саҳифа ҳеҷ матни `construction.`-и хом надорад", async () => {
    setup({});
    const { container } = renderWithLocale(<AnalyticsPage />);
    await screen.findByText("42.50");

    const raw = (container.textContent ?? "").match(/construction\.[A-Za-z][A-Za-z0-9_.]*/g);
    expect(raw, `калиди хом дар экран: ${JSON.stringify(raw)}`).toBeNull();
  });

  it("майдонҳои филтр барчаспи ҳақиқӣ доранд", async () => {
    setup({});
    renderWithLocale(<AnalyticsPage />);
    await screen.findByText("42.50");

    for (const label of Array.from(document.querySelectorAll("label"))) {
      expect(label.textContent ?? "", "барчаспи филтр").not.toMatch(/^construction\./);
    }
    // Маҳз ҳамон майдоне, ки QA дар браузер хом дид.
    expect(screen.getByLabelText(t("construction.common.severity"))).toHaveAttribute(
      "id",
      "analytics-severity"
    );
  });
});

describe("миқёси рақам: нисбат ва фоиз омехта намешаванд", () => {
  // *** ЧАРО ИН ТЕСТ ФИКСТУРАИ «ҲАҚИҚӢ» МЕГИРАД ***
  // `services_analytics._rate()` ҳиссаи 0..1 бо ЧОР рақам медиҳад
  // (`"0.5000"`), `_amount()` бошад фоизи 0..100 бо ДУ рақам (`"38.84"`).
  // Фикстураи кӯҳна ҳарду-ро 0..100 мекард ва маҳз барои ҳамин тест хатои
  // «Ҳиссаи иҷро 1.0000 %»-ро надида буд.
  const REAL_SHAPE = {
    progress: {
      projects: 3,
      planned: "38.84",
      actual: "39.10",
      variance: "-3.40",
      at_risk_projects: 1,
    },
    schedule: {
      milestones_total: 15,
      achieved: 4,
      missed: 1,
      at_risk: 2,
      completion_rate: "1.0000",
    },
    tasks: {
      total: 120,
      open: 45,
      overdue: 7,
      blocked: 3,
      completed: 60,
      completion_rate: "0.5000",
    },
    inspections: { total: 30, passed: 24, failed: 4, pass_rate: "0.1479" },
  };

  /**
   * Матни катаки метрика аз рӯи барчаспи он, дар дохили гурӯҳи додашуда.
   *
   * Гурӯҳ ҳатмист: «Ҳиссаи иҷро» ҳам дар «Ҷадвал», ҳам дар «Вазифаҳо» ҳаст ва
   * ҷустуҷӯи саросарӣ ду унсур меёфт.
   */
  function metricValue(groupLabel: string, label: string): string {
    const group = screen.getByRole("region", { name: groupLabel });
    const term = within(group).getByText(label);
    const value = term.parentElement?.querySelector("dd");
    return (value?.textContent ?? "").replace(/\s+/g, " ").trim();
  }

  it("нисбати 0..1 ба фоиз табдил меёбад, фоизи тайёр даст нахӯрда мемонад", async () => {
    setup({ handlers: { [SUMMARY]: () => makeSummary(REAL_SHAPE) } });
    renderWithLocale(<AnalyticsPage />);
    await screen.findByText("38.84");

    const unit = dt("construction.analytics.unit.percent");
    const rate = dt("construction.analytics.metric.completionRate");
    // `_amount` — аллакай 0..100, набояд ×100 шавад.
    expect(
      metricValue(t("construction.common.navProgress"), t("construction.common.planned"))
    ).toBe(`38.84 ${unit}`);
    // `_rate` — 0..1, бояд ×100 шавад.
    expect(metricValue(t("construction.common.navSchedule"), rate)).toBe(`100.00 ${unit}`);
    expect(metricValue(t("construction.common.navTasks"), rate)).toBe(`50.00 ${unit}`);
    expect(
      metricValue(
        t("construction.common.navInspections"),
        dt("construction.analytics.metric.passRate")
      )
    ).toBe(`14.79 ${unit}`);
    // Ҳеҷ ҷо рақами хоми нисбат намемонад.
    const screenText = document.body.textContent ?? "";
    expect(screenText).not.toContain("0.1479");
    expect(screenText).not.toContain("1.0000");
  });

  it("CSV ҳамон рақамеро мебарорад, ки дар экран аст", async () => {
    setup({ handlers: { [SUMMARY]: () => makeSummary(REAL_SHAPE) } });

    const blobs: Blob[] = [];
    const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return "blob:test";
    }) as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn() as unknown as typeof URL.revokeObjectURL;

    try {
      renderWithLocale(<AnalyticsPage />);
      await screen.findByText("38.84");
      await userEvent.click(
        screen.getByRole("button", { name: dt("construction.analytics.dashboard.exportCsv") })
      );
      await waitFor(() => expect(blobs).toHaveLength(1));
      const text = await blobs[0]!.text();

      expect(text).toContain("38.84");
      expect(text).toContain("14.79");
      expect(text).toContain("100.00");
      expect(text).not.toContain("0.1479");
    } finally {
      URL.createObjectURL = original.create;
      URL.revokeObjectURL = original.revoke;
    }
  });
});

describe("содироти CSV", () => {
  it("матни бо `=` сарро ҳамчун формула намегузорад", async () => {
    // Номи категория аз пойгоҳ меояд ва метавонад матни бегона бошад. Ин ҷо
    // худи МАТНИ САРЛАВҲА хатарнок карда мешавад: тарҷума ҳам ба CSV меафтад.
    setup({});

    const blobs: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return "blob:test";
    });
    const original = {
      create: URL.createObjectURL,
      revoke: URL.revokeObjectURL,
    };
    URL.createObjectURL = createObjectURL as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn() as unknown as typeof URL.revokeObjectURL;

    try {
      renderWithLocale(<AnalyticsPage />);
      await screen.findByText("42.50");

      await userEvent.click(
        screen.getByRole("button", { name: dt("construction.analytics.dashboard.exportCsv") })
      );

      await waitFor(() => expect(blobs).toHaveLength(1));
      const text = await blobs[0]!.text();

      // `variance` дар фикстура `-3.40` аст — маҳз ҳамон катаки хатарнок.
      expect(text).toContain("\"'-3.40\"");
      // Ва ҳеҷ катаки хом бо `-` сар намешавад.
      for (const line of text.split("\r\n")) {
        for (const cell of line.split(",")) {
          expect(/^[=+\-@]/.test(cell)).toBe(false);
        }
      }
    } finally {
      URL.createObjectURL = original.create;
      URL.revokeObjectURL = original.revoke;
    }
  });
});
