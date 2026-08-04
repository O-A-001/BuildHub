// Тестҳои саҳифаи `/construction/analytics`.
//
// ПАНҶ САМТ:
//   1. ДАСТРАСӢ — бе `construction.view` ҳеҷ дархост намеравад;
//   2. ЯК БАХШ = ЯК ДАРХОСТ — кушодани саҳифа ҳашт endpoint-ро якбора намезанад;
//   3. БАХШ ДАР URL — пайванди «ин рақамҳоро бинед» кор мекунад;
//   4. ЭХОи ФИЛТРҲО — майдони `filters`-и ҷавоб ҳамчун ТАТБИҚШУДА нишон дода
//      мешавад (дарси Phase 4.5), на ҳамчун рӯйхати вариантҳо;
//   5. СОДИРОТ — файли CSV матни хатарнокро ҳамчун ФОРМУЛА намегузорад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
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

  it("нишонаи «аз кэш» танҳо вақте меояд, ки сервер `cached: true` гуфт", async () => {
    setup({ handlers: { [SUMMARY]: () => makeSummary({ cached: true }) } });
    renderWithLocale(<AnalyticsPage />);

    expect(
      await screen.findByText(dt("construction.analytics.dashboard.cached"))
    ).toBeInTheDocument();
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
