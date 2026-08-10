// Тестҳои `/workforce/shifts`: render-и басти шабона ва bulk-schedule-и
// идемпотентӣ (created/skipped).

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import {
  makeAuthState,
  type ClientStub,
} from "../../../../components/__tests__/_harness/stubs";
import {
  makeBulkResult,
  makeShift,
  makeShiftTemplate,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../../features/workforce/operations/__tests__/_support";
import ShiftsPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const SHIFTS = "/workforce/shifts/";
const TEMPLATES = "/workforce/shift-templates/";
const BULK = "/workforce/shifts/bulk-schedule/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [SHIFTS]: () =>
      paginated([
        makeShift({
          template: "tpl-night",
          template_name: "Шабона",
          planned_start: "2026-08-10T20:00:00+05:00",
          planned_end: "2026-08-11T05:00:00+05:00",
        }),
      ]),
    [TEMPLATES]: () =>
      paginated([
        makeShiftTemplate({
          id: "tpl-night",
          name: "Шабона",
          start_time: "20:00:00",
          end_time: "05:00:00",
          crosses_midnight: true,
        }),
      ]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? [
      "workforce.view_attendance",
      "workforce.manage_attendance",
    ],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/shifts");
  auth.state = null;
});

describe("басти шабона", () => {
  it("нишонаи «басти шабона» дар сатр render мешавад — сана санаи ОҒОЗ аст", async () => {
    setup({});
    renderWithLocale(<ShiftsPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.shifts.title") });

    // Нишона дар сатри баст + сарлавҳаи сутуни ҷадвали қолибҳо + қимати «Ҳа».
    await waitFor(() => {
      expect(
        screen.getAllByText(t("workforce.shiftTemplates.crossesMidnight")).length
      ).toBeGreaterThanOrEqual(2);
    });
    // Санаи баст — рӯзи ОҒОЗ (2026-08-10), гарчанде check-out фардо аст.
    expect(screen.getAllByText("2026-08-10").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Шабона").length).toBeGreaterThanOrEqual(1);
  });

  it("бе manage_attendance тугмаҳои сохтан нестанд", async () => {
    setup({ permissions: ["workforce.view_attendance"] });
    renderWithLocale(<ShiftsPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.shifts.title") });

    expect(screen.queryByRole("button", { name: t("workforce.shifts.new") })).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("workforce.shifts.bulkSchedule") })
    ).toBeNull();
  });
});

describe("bulk-schedule", () => {
  it("санаҳо ва ҳадафҳо ба сервер мераванд; created/skipped бо сабаб нишон дода мешавад", async () => {
    const http = setup({
      handlers: { [BULK]: () => makeBulkResult() },
    });
    renderWithLocale(<ShiftsPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.shifts.title") });

    await userEvent.click(
      screen.getByRole("button", { name: t("workforce.shifts.bulkSchedule") })
    );

    // «Лоиҳа» ҳам дар филтр ҳаст — майдонҳо дар дохили ДИАЛОГ ҷуста мешаванд.
    const dialogElement = document.querySelector("dialog");
    if (dialogElement === null) throw new Error("диалог кушода нест");
    const dialog = within(dialogElement as HTMLElement);

    await userEvent.type(
      dialog.getByLabelText(new RegExp(t("workforce.teams.singular"))),
      "team-1"
    );
    await userEvent.type(
      dialog.getByLabelText(new RegExp(t("workforce.common.field.project"))),
      "prj-1"
    );
    await userEvent.selectOptions(
      dialog.getByLabelText(new RegExp(t("workforce.shiftTemplates.title"))),
      "tpl-night"
    );
    await userEvent.type(
      dialog.getByLabelText(new RegExp(t("workforce.shifts.bulkDates"))),
      "2026-08-10, 2026-08-11"
    );

    await userEvent.click(
      dialog.getByRole("button", { name: t("workforce.common.action.create") })
    );

    await waitFor(() => {
      expect(http.last(BULK)?.body).toMatchObject({
        team: "team-1",
        project: "prj-1",
        template: "tpl-night",
        dates: ["2026-08-10", "2026-08-11"],
      });
    });

    // Идемпотентӣ: слоти банд skip мешавад, на хато.
    expect(
      await screen.findByText(`${t("workforce.shifts.bulkCreated")}: 2`)
    ).toBeInTheDocument();
    expect(screen.getByText(`${t("workforce.shifts.bulkSkipped")}: 1`)).toBeInTheDocument();
    expect(screen.getByText(/busy/)).toBeInTheDocument();
  });
});
