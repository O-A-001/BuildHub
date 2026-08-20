// Шаблони рӯйхати санҷиши супоридан — `/settings/handover`.
//
// *** КАМБУДИИ ВОҚЕӢ, КИ ИН ФАЙЛ МЕБАНДАД ***
// `HandoverChecklistTemplate` ТАНҲО аз `seed_portal` сохта мешуд: на endpoint,
// на экран. Дар ҳар ширкати ВОҚЕӢ `POST …/checklist/` бо 201 ҷавоб медод ва
// рӯйхати ХОЛӢ месохт — санҷиши супоридан маънои худро гум мекард.
//
// *** ЧАРО ҲАМОН SEAM-и ШАБАКА ***
// `makePortalClient` худи `createCustomerPortalApi`-ро мегирад, бинобар ин
// тест роҳи ВОҚЕИИ `/customers/handover-templates/`-ро месанҷад: агар компонент
// ба роҳи дигар равад, `createTestPortalHttp` хатои ошкоро мепартояд.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import { customersText } from "../../../../features/customers/shared/labels";
import {
  ROUTES,
  makeHandoverPolicy,
  makeHandoverTemplate,
  makeHandoverTemplateItem,
  makePortalClient,
  paginated,
  type RouteHandler,
  type TestCustomerPortalHttp,
} from "../../../../features/customers/shared/__tests__/_support";
import HandoverSettingsPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const ct = (key: string): string => customersText("tg", key);

/** Иҷозати пурра: хониш + идораи супоридан. */
const FULL = ["customers.view", "customers.manage_handover"];
/** Танҳо хониш — ҳамон корманде, ки бояд САБАБро бинад, вале тағйир надиҳад. */
const READ_ONLY = ["customers.view"];

const WALLS = makeHandoverTemplateItem({ id: "tpi-walls", key: "walls", title: "Деворҳо", sort_order: 1 });
const KEYS = makeHandoverTemplateItem({ id: "tpi-keys", key: "keys", title: "Калидҳо", sort_order: 2 });

function baseHandlers(templates: unknown[]): Record<string, RouteHandler> {
  return {
    [ROUTES.handoverPolicy]: () => makeHandoverPolicy(),
    [ROUTES.handoverTemplates]: () => paginated(templates),
  };
}

function setup(
  options: { permissions?: readonly string[]; handlers?: Record<string, RouteHandler> } = {}
): TestCustomerPortalHttp {
  const { client, http } = makePortalClient({
    ...baseHandlers([makeHandoverTemplate({ items: [WALLS, KEYS] })]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? FULL,
  });
  return http;
}

beforeEach(() => {
  auth.state = null;
  resetNavigation("/settings/handover");
});

describe("шаблони рӯйхати санҷиш", () => {
  it("шаблон ва бандҳои он аз роҳи ВОҚЕӢ хонда мешаванд", async () => {
    const http = setup();
    renderWithLocale(<HandoverSettingsPage />);

    // Ном ДУ бор render мешавад: дар сатри ҷадвал ва дар сарлавҳаи панели
    // бандҳо — интихобшуда ҳамон шаблон аст.
    expect(await screen.findAllByText("Рӯйхати стандартӣ")).toHaveLength(2);
    expect(screen.getByText("STD")).toBeInTheDocument();
    // Доираи ШИРКАТ (`project: null`) матни ХОСИ худро дорад, на «—».
    expect(screen.getByText(ct("customers.handoverTemplate.scope.company"))).toBeInTheDocument();
    expect(screen.getByText(ct("customers.handoverTemplate.state.default"))).toBeInTheDocument();

    // Бандҳо бо ҳамон тартибе, ки сервер дод.
    expect(screen.getByText("Деворҳо")).toBeInTheDocument();
    expect(screen.getByText("Калидҳо")).toBeInTheDocument();

    expect(http.last(ROUTES.handoverTemplates)?.method).toBe("getList");
  });

  it("«шаблон нест» матни ХОСИ домен дорад, на рӯйхати холии хомӯш", async () => {
    setup({ handlers: { [ROUTES.handoverTemplates]: () => paginated([]) } });
    renderWithLocale(<HandoverSettingsPage />);

    expect(await screen.findByText(ct("customers.handoverTemplate.empty"))).toBeInTheDocument();
    // Маҳз ин ҷумла сабаби камбудии аслиро мегӯяд.
    expect(screen.getByText(ct("customers.handoverTemplate.emptyHint"))).toBeInTheDocument();
    // Ва он аз «шаблон ҳаст, вале банд надорад» ФАРҚ мекунад.
    expect(screen.queryByText(ct("customers.handoverTemplate.items.empty"))).toBeNull();
  });

  it("«шаблон ҳаст, вале банд надорад» матни ДИГАР дорад", async () => {
    setup({
      handlers: {
        [ROUTES.handoverTemplates]: () =>
          paginated([makeHandoverTemplate({ items: [], items_count: 0 })]),
      },
    });
    renderWithLocale(<HandoverSettingsPage />);

    expect(
      await screen.findByText(ct("customers.handoverTemplate.items.empty"))
    ).toBeInTheDocument();
    expect(screen.getByText(ct("customers.handoverTemplate.items.emptyHint"))).toBeInTheDocument();
    // Ду ҳолат ҳеҷ гоҳ як матн намедиҳанд.
    expect(screen.queryByText(ct("customers.handoverTemplate.empty"))).toBeNull();
  });

  it("шаблони нав ба роҳи ВОҚЕӢ бо баданаш фиристода мешавад", async () => {
    const user = userEvent.setup();
    const http = setup({
      handlers: {
        [ROUTES.handoverTemplates]: (request) =>
          request.method === "post"
            ? makeHandoverTemplate({ id: "tpl-new", name: "Нав", code: "NEW" })
            : paginated([makeHandoverTemplate({ items: [WALLS, KEYS] })]),
      },
    });
    renderWithLocale(<HandoverSettingsPage />);

    await user.click(await screen.findByRole("button", { name: ct("customers.handoverTemplate.action.create") }));

    await user.type(
      await screen.findByLabelText(new RegExp(ct("customers.handoverTemplate.field.name"))),
      "Нав"
    );
    await user.type(
      screen.getByLabelText(new RegExp(`^${ct("customers.handoverTemplate.field.code")}`)),
      "NEW"
    );

    const dialog = screen.getByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: ct("customers.handoverTemplate.action.create") })
    );

    const posted = http.requests.filter(
      (request) => request.path === ROUTES.handoverTemplates && request.method === "post"
    );
    expect(posted).toHaveLength(1);
    expect(posted[0]?.body).toMatchObject({ name: "Нав", code: "NEW", is_default: false });
  });

  it("reorder ҲАР ду бандро бо `expected_version`-и ХУДашон мефиристад", async () => {
    const user = userEvent.setup();
    const http = setup({
      handlers: {
        [ROUTES.handoverTemplateReorder("tpl-1")]: () =>
          makeHandoverTemplate({ items: [KEYS, WALLS] }),
      },
    });
    renderWithLocale(<HandoverSettingsPage />);

    // «Боло» барои банди ДУЮМ — яъне «Калидҳо» ба ҷои 1 мебарояд.
    await user.click(
      await screen.findByRole("button", {
        name: `${ct("customers.handoverTemplate.action.up")}: Калидҳо`,
      })
    );

    const sent = http.last(ROUTES.handoverTemplateReorder("tpl-1"));
    expect(sent?.method).toBe("post");
    expect(sent?.body).toEqual({
      items: [
        { item: "tpi-keys", sort_order: 1, expected_version: KEYS.row_version },
        { item: "tpi-walls", sort_order: 2, expected_version: WALLS.row_version },
      ],
    });
  });

  it("«боло» барои банди ЯКУМ ва «поён» барои ОХИРИН баста мемонанд", async () => {
    setup();
    renderWithLocale(<HandoverSettingsPage />);

    const upFirst = await screen.findByRole("button", {
      name: `${ct("customers.handoverTemplate.action.up")}: Деворҳо`,
    });
    const downLast = screen.getByRole("button", {
      name: `${ct("customers.handoverTemplate.action.down")}: Калидҳо`,
    });
    expect(upFirst).toBeDisabled();
    expect(downLast).toBeDisabled();
  });

  it("бойгонӣ тасдиқ мехоҳад ва баъд роҳи `archive/`-ро бо версия мезанад", async () => {
    const user = userEvent.setup();
    const http = setup({
      handlers: {
        [ROUTES.handoverTemplateArchive("tpl-1")]: () =>
          makeHandoverTemplate({ is_default: false, is_active: false, archived_at: "2026-08-20T00:00:00Z" }),
      },
    });
    renderWithLocale(<HandoverSettingsPage />);

    await user.click(
      await screen.findByRole("button", { name: ct("customers.handoverTemplate.action.archive") })
    );

    const dialog = await screen.findByRole("dialog");
    // Матни диалог маҳз он чизро мегӯяд, ки бойгонӣ БА рӯйхатҳои мавҷуда
    // намекунад — маҳз ҳамин саволи аввалини корбар аст.
    expect(
      within(dialog).getByText(ct("customers.handoverTemplate.dialog.archiveHint"))
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: ct("customers.handoverTemplate.action.archive") })
    );

    const sent = http.last(ROUTES.handoverTemplateArchive("tpl-1"));
    expect(sent?.method).toBe("post");
    expect(sent?.body).toMatchObject({ expected_version: 3 });
  });

  it("бе `customers.manage_handover` ҳамаи тугмаҳои навишт баста мемонанд", async () => {
    setup({ permissions: READ_ONLY });
    renderWithLocale(<HandoverSettingsPage />);

    expect(await screen.findByText(ct("customers.handoverTemplate.readOnly"))).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: ct("customers.handoverTemplate.action.create") })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: ct("customers.handoverTemplate.action.archive") })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: ct("customers.handoverTemplate.action.addItem") })
    ).toBeDisabled();
  });
});
