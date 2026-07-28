// Тестҳои саҳифаи рӯйхати ФАЪОЛИЯТҲО.
//
// Чор самти асосӣ:
//   1. ҳолатҳои рӯйхат (боркунӣ / сатрҳо / хато / холӣ);
//   2. ФИЛТРҲОИ СЕРВЕРӢ — ҳар филтр бояд бо КАЛИДИ ДУРУСТ ба `list` бирасад ва
//      дар URL монад;
//   3. НАМУДҲО — «Вазифаҳои ман», «Имрӯз», «Мӯҳлат гузашт» ва ғ.;
//   4. ИҶОЗАТҲО — тугмаи «Фаъолияти нав» танҳо бо `crm_activity.create`.
//
// Ҳеҷ компоненти домен mock карда намешавад: сарҳади дубл танҳо `ApiClient` ва
// `useAuth` аст.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import type { CrmActivityFilters } from "@buildhub/types";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { callArgs } from "../../../../components/__tests__/_harness/stubs";
import {
  currentUrl,
  resetNavigation,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  makeActivityRow,
  makeCrmAuthState,
  makeMe,
  page,
  resetCrmCaches,
} from "../../../../features/crm/activities/__tests__/_support";
import ActivitiesRoute from "../page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const ALL_PERMISSIONS = [
  "crm_activity.view",
  "crm_activity.create",
  "crm_note.view",
  "crm_note.create",
];

/** Рӯйхати даъватҳои `list` — барои санҷиши калидҳои филтр. */
type ListCalls = CrmActivityFilters[];

function setup(
  options: {
    rows?: ReturnType<typeof makeActivityRow>[];
    permissions?: readonly string[];
    listImpl?: (params: CrmActivityFilters) => Promise<unknown>;
  } = {}
): ListCalls {
  const calls: ListCalls = [];
  const rows = options.rows ?? [makeActivityRow()];
  const list = (params: CrmActivityFilters) => {
    calls.push(params);
    return options.listImpl ? options.listImpl(params) : Promise.resolve(page(rows));
  };
  auth.state = makeCrmAuthState(
    { activities: { list } },
    { permissions: options.permissions ?? ALL_PERMISSIONS, me: makeMe() }
  );
  return calls;
}

/** Охирин даъвати `list` — ҳамон чизе, ки корбар воқеан дархост кард. */
function lastCall(calls: ListCalls): CrmActivityFilters {
  const call = calls[calls.length - 1];
  if (call === undefined) throw new Error("`list` ҳеҷ гоҳ даъват нашуд");
  return call;
}

beforeEach(() => {
  resetNavigation("/crm/activities");
  resetCrmCaches();
});

afterEach(() => {
  auth.state = null;
});

describe("рӯйхати фаъолиятҳо: ҳолатҳо", () => {
  it("сатрҳои серверро бо матни намоишии он нишон медиҳад", async () => {
    setup({
      rows: [
        makeActivityRow({ id: "a-1", subject: "Занги аввал", contact_name: "Фирӯза" }),
        makeActivityRow({ id: "a-2", subject: "Вохӯрӣ", assigned_to_name: "Сино" }),
      ],
    });

    renderWithLocale(<ActivitiesRoute />);

    expect(await screen.findByRole("link", { name: "Занги аввал" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Вохӯрӣ" })).toBeInTheDocument();
    expect(screen.getByText("Сино")).toBeInTheDocument();
  });

  it("фаъолияти бе мавзӯъро бо матни ҷойгузин нишон медиҳад", async () => {
    setup({ rows: [makeActivityRow({ subject: "" })] });
    renderWithLocale(<ActivitiesRoute />);
    expect(
      await screen.findByRole("link", { name: t("crm.activities.untitled") })
    ).toBeInTheDocument();
  });

  it("нишони «мӯҳлат гузашт»-ро аз СЕРВЕР мегирад, на аз соати браузер", async () => {
    setup({
      rows: [
        makeActivityRow({ id: "a-1", is_overdue: true }),
        makeActivityRow({ id: "a-2", is_overdue: false, subject: "Дуюм" }),
      ],
    });

    renderWithLocale(<ActivitiesRoute />);

    await screen.findByRole("link", { name: "Дуюм" });
    // Ҷустуҷӯ дар ҶАДВАЛ маҳдуд мешавад: танбаи намуди «Мӯҳлат гузашт» ҳамон
    // матнро дорад ва берун аз ҷадвал меистад.
    const table = screen.getByRole("table");
    expect(within(table).getAllByText(t("crm.activities.badge.overdue"))).toHaveLength(1);
  });

  it("нишони «шахсӣ»-ро танҳо барои сатри шахсӣ мегузорад", async () => {
    setup({ rows: [makeActivityRow({ is_private: true })] });
    renderWithLocale(<ActivitiesRoute />);
    expect(await screen.findByText(t("crm.activities.badge.private"))).toBeInTheDocument();
  });

  it("ҳолати холии ФИЛТРШУДА матни дигар дорад", async () => {
    setup({ rows: [] });
    resetNavigation("/crm/activities?status=completed");

    renderWithLocale(<ActivitiesRoute />);

    expect(
      await screen.findByText(t("crm.activities.empty.filteredTitle"))
    ).toBeInTheDocument();
  });

  it("хатои серверро бо матни маҳаллисозишуда нишон медиҳад", async () => {
    setup({
      listImpl: () =>
        Promise.reject(
          new ApiClientError(500, {
            code: "internal_error",
            message: "boom",
            details: null,
            request_id: "req-1",
          })
        ),
    });

    renderWithLocale(<ActivitiesRoute />);

    expect(await screen.findByText(t("crm.errors.internal_error"))).toBeInTheDocument();
  });
});

describe("рӯйхати фаъолиятҳо: филтрҳо", () => {
  it("ҳолатро бо калиди `status` мефиристад ва дар URL нигоҳ медорад", async () => {
    const calls = setup();
    renderWithLocale(<ActivitiesRoute />);
    await screen.findByRole("table");

    const select = await screen.findByLabelText(t("crm.activities.filter.status"));
    await userEvent.selectOptions(select, "completed");

    await waitFor(() => expect(lastCall(calls).status).toBe("completed"));
    expect(currentUrl()).toContain("status=completed");
  });

  it("навъи фаъолиятро аз ЛУҒАТ мегирад ва бо `activity_type` мефиристад", async () => {
    const calls = setup();
    renderWithLocale(<ActivitiesRoute />);
    await screen.findByRole("table");

    const select = await screen.findByLabelText(t("crm.activities.filter.type"));
    // Матн аз луғати ширкат меояд, на аз i18n.
    await waitFor(() => expect(within(select).getByText("Занг")).toBeInTheDocument());
    // Қимат UUID-и сатри луғат аст, на коди он: филтри backend аз рӯи FK кор
    // мекунад (`filterset_fields`), ва код 400 медод.
    await userEvent.selectOptions(select, "type-1");

    await waitFor(() => expect(lastCall(calls).activity_type).toBe("type-1"));
  });

  it("санаро ба ЛАҲЗАИ минтақаи ширкат табдил медиҳад", async () => {
    const calls = setup();
    renderWithLocale(<ActivitiesRoute />);
    await screen.findByRole("table");

    const from = await screen.findByLabelText(t("crm.activities.filter.dateFrom"));
    await userEvent.type(from, "2026-07-29");

    await waitFor(() =>
      expect(lastCall(calls).scheduled_after).toBe("2026-07-28T19:00:00.000Z")
    );
  });

  it("матни ҷустуҷӯро баъди таъхир мефиристад", async () => {
    const calls = setup();
    renderWithLocale(<ActivitiesRoute />);
    await screen.findByRole("table");

    await userEvent.type(screen.getByRole("searchbox"), "занг");

    await waitFor(() => expect(lastCall(calls).search).toBe("занг"), { timeout: 2000 });
  });

  it("«Филтрҳоро тоза кардан» ҳамаро бармегардонад", async () => {
    const calls = setup();
    resetNavigation("/crm/activities?status=completed");
    renderWithLocale(<ActivitiesRoute />);
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: t("crm.common.clearFilters") }));

    await waitFor(() => expect(lastCall(calls).status).toBeUndefined());
  });
});

describe("рӯйхати фаъолиятҳо: намудҳо", () => {
  it("намуди «Вазифаҳои ман» иҷрокунандаро аз корбари ҷорӣ мегирад", async () => {
    const calls = setup();
    renderWithLocale(<ActivitiesRoute />);
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: t("crm.activities.view.mine") }));

    await waitFor(() => expect(lastCall(calls).assigned_to).toBe("user-1"));
    expect(currentUrl()).toContain("view=mine");
  });

  it("намуди «Мӯҳлат гузашт» филтри серверии `overdue`-ро мегузорад", async () => {
    const calls = setup();
    renderWithLocale(<ActivitiesRoute />);
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: t("crm.activities.view.overdue") }));

    await waitFor(() => expect(lastCall(calls).overdue).toBe(true));
  });

  it("намуди фаъол бо `aria-pressed` эълон мешавад", async () => {
    setup();
    resetNavigation("/crm/activities?view=today");
    renderWithLocale(<ActivitiesRoute />);
    await screen.findByRole("table");

    const active = screen.getByRole("button", { name: t("crm.activities.view.today") });
    expect(active).toHaveAttribute("aria-pressed", "true");
  });
});

describe("рӯйхати фаъолиятҳо: иҷозатҳо", () => {
  it("бе `crm_activity.view` мазмун умуман нишон дода намешавад", async () => {
    setup({ permissions: [] });

    renderWithLocale(<ActivitiesRoute />);

    expect(await screen.findByText(t("crm.permissions.deniedTitle"))).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("тугмаи «Фаъолияти нав» бе `crm_activity.create` нест", async () => {
    setup({ permissions: ["crm_activity.view"] });

    renderWithLocale(<ActivitiesRoute />);
    await screen.findByRole("table");

    expect(
      screen.queryByRole("button", { name: t("crm.activities.action.create") })
    ).toBeNull();
  });
});

describe("сохтани фаъолият", () => {
  it("формаро бо навъи ҲАТМӢ мекушояд ва бе он дархост намефиристад", async () => {
    const create = vi.fn(() => Promise.resolve(makeActivityRow()));
    const calls: ListCalls = [];
    auth.state = makeCrmAuthState(
      {
        activities: {
          list: (params: CrmActivityFilters) => {
            calls.push(params);
            return Promise.resolve(page([makeActivityRow()]));
          },
          create,
        },
      },
      { permissions: ALL_PERMISSIONS, me: makeMe() }
    );

    renderWithLocale(<ActivitiesRoute />);
    await screen.findByRole("table");

    await userEvent.click(
      screen.getByRole("button", { name: t("crm.activities.action.create") })
    );

    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.create") }));

    expect(create).not.toHaveBeenCalled();
    expect(
      await within(dialog).findByText(t("crm.activities.error.typeRequired"))
    ).toBeInTheDocument();
  });

  it("бо навъи интихобшуда дархости ВОҚЕИИ сохтанро мефиристад", async () => {
    const create = vi.fn(() => Promise.resolve(makeActivityRow()));
    auth.state = makeCrmAuthState(
      {
        activities: {
          list: () => Promise.resolve(page([makeActivityRow()])),
          create,
        },
      },
      { permissions: ALL_PERMISSIONS, me: makeMe() }
    );

    renderWithLocale(<ActivitiesRoute />);
    await screen.findByRole("table");
    await userEvent.click(
      screen.getByRole("button", { name: t("crm.activities.action.create") })
    );

    const dialog = await screen.findByRole("dialog");
    const type = within(dialog).getByLabelText(new RegExp(t("crm.activities.field.type")));
    await waitFor(() => expect(within(type).getByText("Занг")).toBeInTheDocument());
    await userEvent.selectOptions(type, "type-1");
    await userEvent.type(
      within(dialog).getByLabelText(t("crm.activities.field.subject")),
      "Занги санҷишӣ"
    );
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.create") }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    // `callArgs` аз harness: `vi.fn(() => …)` ҳамчун функсияи БЕ аргумент тип
    // мешавад ва `mock.calls[0][0]` дар TypeScript хато медиҳад.
    expect(callArgs(create)[0]).toMatchObject({
      // UUID-и сатр, на коди он.
      activity_type: "type-1",
      subject: "Занги санҷишӣ",
    });
  });
});
