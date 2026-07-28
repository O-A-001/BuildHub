// Тестҳои саҳифаи рӯйхати НАМОИШҲО.
//
// Се самти асосӣ:
//   1. рӯйхат ва филтрҳои СЕРВЕРӢ (калидҳои дуруст + URL);
//   2. сохтани намоиш — тамос ва объект ҲАТМианд;
//   3. ОГОҲИҲОИ ҷавоб (`warnings[]`) ҳатман намоён мешаванд — маҳз аз он ҷо
//      бархӯрди ҷадвал ва сиёсати ҳолати объект мерасанд.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import type { CrmShowingFilters } from "@buildhub/types";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { callArgs } from "../../../../components/__tests__/_harness/stubs";
import {
  currentUrl,
  resetNavigation,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  makeCrmAuthState,
  makeMe,
  makeShowing,
  makeShowingRow,
  page,
  resetCrmCaches,
  withWarnings,
} from "../../../../features/crm/activities/__tests__/_support";
import ShowingsRoute from "../page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const ALL = ["crm_showing.view", "crm_showing.create"];

function setup(
  options: {
    rows?: ReturnType<typeof makeShowingRow>[];
    permissions?: readonly string[];
    showings?: Record<string, unknown>;
    contacts?: Record<string, unknown>;
    leads?: Record<string, unknown>;
    root?: Record<string, unknown>;
  } = {}
): CrmShowingFilters[] {
  const calls: CrmShowingFilters[] = [];
  auth.state = makeCrmAuthState(
    {
      showings: {
        list: (params: CrmShowingFilters) => {
          calls.push(params);
          return Promise.resolve(page(options.rows ?? [makeShowingRow()]));
        },
        ...options.showings,
      },
      contacts: options.contacts ?? {},
      leads: options.leads ?? {},
      root: options.root ?? {},
    },
    { permissions: options.permissions ?? ALL, me: makeMe() }
  );
  return calls;
}

function lastCall(calls: CrmShowingFilters[]): CrmShowingFilters {
  const call = calls[calls.length - 1];
  if (call === undefined) throw new Error("`list` ҳеҷ гоҳ даъват нашуд");
  return call;
}

beforeEach(() => {
  resetNavigation("/crm/showings");
  resetCrmCaches();
});

afterEach(() => {
  auth.state = null;
});

describe("рӯйхати намоишҳо", () => {
  it("сатрҳоро бо матни намоишии сервер нишон медиҳад", async () => {
    setup({
      rows: [
        makeShowingRow({ id: "s-1", unit_number: "101", project_name: "Tower A" }),
        makeShowingRow({ id: "s-2", unit_number: "202", contact_name: "Сино", project_name: "Tower B" }),
      ],
    });

    renderWithLocale(<ShowingsRoute />);

    expect(await screen.findByRole("link", { name: "101" })).toBeInTheDocument();
    expect(screen.getByText("Tower A")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Сино" })).toBeInTheDocument();
  });

  it("ҳолатро бо калиди `status` мефиристад ва дар URL мемонад", async () => {
    const calls = setup();
    renderWithLocale(<ShowingsRoute />);
    await screen.findByRole("table");

    const select = await screen.findByLabelText(t("crm.showings.filter.status"));
    await userEvent.selectOptions(select, "confirmed");

    await waitFor(() => expect(lastCall(calls).status).toBe("confirmed"));
    expect(currentUrl()).toContain("status=confirmed");
  });

  it("филтри «танҳо пешистода» ба boolean табдил меёбад", async () => {
    const calls = setup();
    renderWithLocale(<ShowingsRoute />);
    await screen.findByRole("table");

    await userEvent.click(screen.getByLabelText(t("crm.showings.filter.upcoming")));

    await waitFor(() => expect(lastCall(calls).upcoming).toBe(true));
  });

  it("санаро ба лаҳзаи минтақаи ШИРКАТ табдил медиҳад", async () => {
    const calls = setup();
    renderWithLocale(<ShowingsRoute />);
    await screen.findByRole("table");

    await userEvent.type(
      screen.getByLabelText(t("crm.showings.filter.dateFrom")),
      "2026-07-29"
    );

    await waitFor(() =>
      expect(lastCall(calls).scheduled_after).toBe("2026-07-28T19:00:00.000Z")
    );
  });

  it("бе `crm_showing.create` тугмаи сохтан нест", async () => {
    setup({ permissions: ["crm_showing.view"] });
    renderWithLocale(<ShowingsRoute />);
    await screen.findByRole("table");

    expect(screen.queryByRole("button", { name: t("crm.showings.action.create") })).toBeNull();
  });

  it("бе `crm_showing.view` мазмун нишон дода намешавад", async () => {
    setup({ permissions: [] });
    renderWithLocale(<ShowingsRoute />);

    expect(await screen.findByText(t("crm.permissions.deniedTitle"))).toBeInTheDocument();
  });
});

describe("сохтани намоиш", () => {
  it("бе тамос ва объект дархост НАМЕФИРИСТАД", async () => {
    const create = vi.fn(() => Promise.resolve(withWarnings(makeShowing())));
    setup({ showings: { create } });

    renderWithLocale(<ShowingsRoute />);
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: t("crm.showings.action.create") }));

    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.create") }));

    expect(create).not.toHaveBeenCalled();
    expect(
      await within(dialog).findByText(t("crm.showings.error.contactRequired"))
    ).toBeInTheDocument();
    expect(within(dialog).getByText(t("crm.showings.error.unitRequired"))).toBeInTheDocument();
  });

  it("бо тамос, объект ва вақт дархости ВОҚЕИРО мефиристад", async () => {
    const create = vi.fn(() => Promise.resolve(withWarnings(makeShowing())));
    setup({
      showings: {
        create,
        lookups: {
          contacts: () =>
            Promise.resolve(
              page([{ id: "contact-7", display_name: "Фирӯза Раҳимова", contact_type: "person" }])
            ),
          leads: () => Promise.resolve(page([])),
          opportunities: () => Promise.resolve(page([])),
        },
      },
      root: {
        listUnits: () =>
          Promise.resolve(page([{ id: "unit-7", number: "707", label: "Кунҷӣ" }])),
      },
    });

    renderWithLocale(<ShowingsRoute />);
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: t("crm.showings.action.create") }));

    const dialog = await screen.findByRole("dialog");

    await userEvent.type(
      within(dialog).getByRole("combobox", { name: new RegExp(t("crm.showings.field.contact")) }),
      "Фир"
    );
    await userEvent.click(await within(dialog).findByRole("option", { name: /Фирӯза/ }));

    await userEvent.type(
      within(dialog).getByRole("combobox", { name: new RegExp(t("crm.showings.field.unit")) }),
      "707"
    );
    await userEvent.click(await within(dialog).findByRole("option", { name: /707/ }));

    const start = within(dialog).getByLabelText(
      new RegExp(t("crm.showings.field.scheduledStart"))
    );
    const end = within(dialog).getByLabelText(new RegExp(t("crm.showings.field.scheduledEnd")));
    await userEvent.type(start, "2026-07-29T10:00");
    await userEvent.type(end, "2026-07-29T11:00");

    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.create") }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(callArgs(create)[0]).toMatchObject({
      contact: "contact-7",
      unit: "unit-7",
      // 10:00 дар Душанбе = 05:00 UTC.
      scheduled_start: "2026-07-29T05:00:00.000Z",
    });
  });

  it("огоҳиҳои ҷавобро ОШКОРО нишон медиҳад", async () => {
    const create = vi.fn(() =>
      Promise.resolve(
        withWarnings(makeShowing(), [
          { code: "agent_schedule_overlap", message: "матни хоми сервер" },
        ])
      )
    );
    setup({
      showings: {
        create,
        lookups: {
          contacts: () =>
            Promise.resolve(page([{ id: "c-1", display_name: "Фирӯза", contact_type: "person" }])),
          leads: () => Promise.resolve(page([])),
          opportunities: () => Promise.resolve(page([])),
        },
      },
      root: {
        listUnits: () => Promise.resolve(page([{ id: "u-1", number: "101", label: "" }])),
      },
    });

    renderWithLocale(<ShowingsRoute />);
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: t("crm.showings.action.create") }));

    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByRole("combobox", { name: new RegExp(t("crm.showings.field.contact")) }),
      "Фир"
    );
    await userEvent.click(await within(dialog).findByRole("option", { name: /Фирӯза/ }));
    await userEvent.type(
      within(dialog).getByRole("combobox", { name: new RegExp(t("crm.showings.field.unit")) }),
      "101"
    );
    await userEvent.click(await within(dialog).findByRole("option", { name: /101/ }));
    await userEvent.type(
      within(dialog).getByLabelText(new RegExp(t("crm.showings.field.scheduledStart"))),
      "2026-07-29T10:00"
    );
    await userEvent.type(
      within(dialog).getByLabelText(new RegExp(t("crm.showings.field.scheduledEnd"))),
      "2026-07-29T11:00"
    );
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.create") }));

    // Матни ТАРҶУМАШУДА, на матни хоми сервер.
    expect(
      await screen.findByText(t("crm.showings.warning.agent_schedule_overlap"))
    ).toBeInTheDocument();
    expect(screen.queryByText("матни хоми сервер")).toBeNull();
  });
});

// --- контексти тайёр аз домени ҳамсоя ----------------------------------------
//
// Намоиши нав саҳифаи ҷудогона надорад: экрани интихоби объект бо `?create=1`
// ба ҳамин рӯйхат мебарад ва интизор аст, ки диалог АЛЛАКАЙ пур бошад. Бе ин
// пайваст тугмаи «Таъини намоиш» корбарро ба ҷадвали холӣ мепартофт.

describe("намоиши нав аз контексти URL", () => {
  const CONTEXT_URL =
    "/crm/showings?unit=unit-7&contact=contact-7&lead=lead-7&create=1";

  function contextStubs(): {
    contacts: Record<string, unknown>;
    leads: Record<string, unknown>;
    root: Record<string, unknown>;
  } {
    return {
      contacts: {
        get: vi.fn(() =>
          Promise.resolve({ id: "contact-7", display_name: "Фирӯза Раҳимова" })
        ),
      },
      leads: { get: vi.fn(() => Promise.resolve({ id: "lead-7", title: "Оилаи Раҳимов" })) },
      root: {
        getUnit: vi.fn(() => Promise.resolve({ id: "unit-7", number: "707", label: "Кунҷӣ" })),
      },
    };
  }

  it("диалогро КУШОДА ва бо ном пур мекунад", async () => {
    resetNavigation(CONTEXT_URL);
    const stubs = contextStubs();
    setup({ ...stubs });

    renderWithLocale(<ShowingsRoute />);

    // Диалог бе ягон пахш кушода мешавад — маҳз ин чиз истинодро «амал»
    // мегардонад, на «рӯйхати филтршуда».
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("Фирӯза Раҳимова")).toBeInTheDocument();
    expect(within(dialog).getByText("707")).toBeInTheDocument();
    expect(within(dialog).getByText("Оилаи Раҳимов")).toBeInTheDocument();
  });

  it("ҳамон ID-ҳо ба дархости сохтан мераванд", async () => {
    resetNavigation(CONTEXT_URL);
    const create = vi.fn(() => Promise.resolve(withWarnings(makeShowing())));
    const stubs = contextStubs();
    setup({ ...stubs, showings: { create } });

    renderWithLocale(<ShowingsRoute />);
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("Фирӯза Раҳимова");

    await userEvent.type(
      within(dialog).getByLabelText(new RegExp(t("crm.showings.field.scheduledStart"))),
      "2026-07-29T10:00"
    );
    await userEvent.type(
      within(dialog).getByLabelText(new RegExp(t("crm.showings.field.scheduledEnd"))),
      "2026-07-29T11:00"
    );
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.create") }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(callArgs(create)[0]).toMatchObject({
      contact: "contact-7",
      unit: "unit-7",
      lead: "lead-7",
    });
  });

  it("ҳамон параметрҳо рӯйхатро низ филтр мекунанд", async () => {
    resetNavigation(CONTEXT_URL);
    const stubs = contextStubs();
    const calls = setup({ ...stubs });

    renderWithLocale(<ShowingsRoute />);
    await screen.findByRole("dialog");

    // Як истинод ДУ корро мекунад: диалогро пур мекунад ва ҷадвали зериро ба
    // ҳамон объект/тамос мебандад — баъди сохтан сатри нав фавран дида мешавад.
    expect(lastCall(calls)).toMatchObject({
      unit: "unit-7",
      contact: "contact-7",
      lead: "lead-7",
    });
  });

  it("бе `create=1` диалог кушода намешавад", async () => {
    resetNavigation("/crm/showings?unit=unit-7&contact=contact-7");
    const stubs = contextStubs();
    setup({ ...stubs });

    renderWithLocale(<ShowingsRoute />);
    await screen.findByRole("table");

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
