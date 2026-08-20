// Филтри «Амал» ва тамғаи локализатсияшуда дар журнали аудити ПЛАТФОРМА.
//
// *** КАМБУДИИ ВОҚЕӢ, КИ ИН ФАЙЛ МЕБАНДАД ***
// `PlatformAuditView.action` мутобиқати ДАҚИҚ ва ҲАРФҲАССОС мекунад
// (`queryset.filter(action=action)`), вале UI майдони матни ОЗОД дошт.
// Ченкунӣ дар пойгоҳи зинда: `crm_contact.created` → 1 544 сатр; `crm_contact`
// → 0; `CRM_CONTACT.CREATED` → 0. Ҳар се «200 OK» буданд ва ҳеҷ паём набуд —
// оператор рӯйхати холиро ҳамчун «чунин рӯйдод набуд» мехонд.
//
// Сутуни «Амал» низ рамзи хом нишон медод. Сарлавҳаи файли саҳифа онро
// ошкоро ҳимоя мекард («луғати нопурра бадтар аз набудани он») — ва он вақт
// ҳақ буд. `auditActionLabel` fallback-и сеқабата дорад, пас ҳолати «нисфи
// сатрҳо тарҷума» дигар вуҷуд надорад.
//
// Файли ҷудо аз `consoleLists.test.tsx`: он се рӯйхати консолро аз рӯи
// САҲИФАБАНДӢ ва UUID месанҷад, ин ҷо бошад мавзӯъ ЛУҒАТ ва қимати филтр аст.

import React from "react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { auditActionLabel, auditModuleName, translate } from "@buildhub/i18n";
import type { AuditActionOption } from "@buildhub/types";
import AuditPage from "../../(platform)/audit/page";
import { resetNavigation } from "./_harness/nextNavigation";
import {
  installFetch,
  page,
  platformSession,
  type FakeRoutes,
  type InstalledFetch,
} from "./_harness/platformFetch";
import { fakeAuditEvent, fakeCompanyRow, fakeDashboard, renderPlatform } from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

const ACTIONS_PATH = "/platform/audit/actions/";

function option(over: Partial<AuditActionOption>): AuditActionOption {
  const code = over.code ?? "platform.login";
  return {
    code,
    label_key: `audit.action.${code}`,
    object_key: "audit.object.platform",
    verb_key: "audit.verb.login",
    module: "platform",
    module_label_key: "audit.module.platform",
    known: true,
    count: 5,
    ...over,
  };
}

/** Каталоги пешфарз — ду модул, то гурӯҳбандӣ низ санҷида шавад. */
const CATALOG: AuditActionOption[] = [
  option({
    code: "auth.login",
    module: "access",
    module_label_key: "audit.module.access",
    object_key: "audit.object.auth",
    count: 40,
  }),
  option({ code: "platform.company_suspended", verb_key: "audit.verb.company_suspended" }),
  option({
    code: "crm_contact.created",
    module: "crm",
    module_label_key: "audit.module.crm",
    object_key: "audit.object.crm_contact",
    verb_key: "audit.verb.created",
    count: 7,
  }),
];

function mount(routes: FakeRoutes = {}): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    "/platform/companies/": page([fakeCompanyRow()]),
    "/platform/audit/": page([fakeAuditEvent()]),
    [ACTIONS_PATH]: { status: 200, body: CATALOG },
    ...routes,
  });
  renderPlatform(<AuditPage />);
  return fetchState;
}

async function firstBodyRow(): Promise<HTMLElement> {
  return waitFor(() => {
    const row = document.querySelector("tbody tr");
    if (row === null) throw new Error("ҷадвал ҳанӯз сатр надорад");
    return row as HTMLElement;
  });
}

function lastQuery(fetchState: InstalledFetch, path: string): URLSearchParams {
  const calls = fetchState
    .matching(path)
    .filter((call) => call.method === "GET" && !call.url.includes("actions/"));
  const last = calls[calls.length - 1];
  if (last === undefined) throw new Error(`ҳеҷ дархости GET ба ${path} нарафт`);
  return new URLSearchParams(last.url.split("?")[1] ?? "");
}

describe("филтри «Амал»-и консоли платформа", () => {
  beforeEach(() => {
    resetNavigation("/audit");
  });

  it("ИНТИХОБГАР аст, на майдони матн", async () => {
    mount();
    const field = await screen.findByLabelText(tg("platform.audit.filter.action"));
    expect(field.tagName).toBe("SELECT");
  });

  it("рӯйхат аз сарҳади ПЛАТФОРМА меояд, на аз сарҳади tenant", async () => {
    const fetchState = mount();
    await firstBodyRow();

    // `/audit-events/actions/`-и кормандӣ дарвозаи ширкат мехоҳад ва оператори
    // платформа ширкати ҷорӣ надорад — он ҷо 403 мегирифт.
    expect(fetchState.matching(ACTIONS_PATH).length).toBeGreaterThan(0);
    expect(fetchState.matching("/audit-events/actions/").length).toBe(0);
  });

  it("ҚИМАТ коди КАНОНИКӢ мемонад, танҳо ТАМҒА тарҷума мешавад", async () => {
    mount();
    const field = await screen.findByLabelText(tg("platform.audit.filter.action"));

    const item = (await within(field).findByRole("option", {
      name: auditActionLabel("tg", "platform.company_suspended"),
    })) as HTMLOptionElement;

    expect(item.value).toBe("platform.company_suspended");
    expect(item.textContent).toBe("Ширкат дар платформа боздошта шуд");
    // КОНТРОЛИ МАНФӢ: тамға ва қимат бояд ФАРҚ кунанд.
    expect(item.textContent).not.toBe(item.value);
  });

  it("бандҳо бо модул гурӯҳбандӣ мешаванд — бо тартиби ОМАДАНИ сарҳад", async () => {
    mount();
    const field = await screen.findByLabelText(tg("platform.audit.filter.action"));

    await waitFor(() => {
      expect(field.querySelectorAll("optgroup").length).toBe(3);
    });
    const labels = Array.from(field.querySelectorAll("optgroup")).map((node) =>
      node.getAttribute("label")
    );
    expect(labels).toEqual([
      auditModuleName("tg", "access"),
      auditModuleName("tg", "platform"),
      auditModuleName("tg", "crm"),
    ]);
  });

  it("интихоб маҳз ҳамон кодро ба query мефиристад", async () => {
    const fetchState = mount();
    const field = await screen.findByLabelText(tg("platform.audit.filter.action"));
    await waitFor(() => {
      expect(within(field).getAllByRole("option").length).toBeGreaterThan(1);
    });

    const user = userEvent.setup();
    await user.selectOptions(field, "crm_contact.created");

    await waitFor(() => {
      expect(lastQuery(fetchState, "/platform/audit/").get("action")).toBe(
        "crm_contact.created"
      );
    });
  });

  it("нокомии каталог саҳифаро НАМЕКУШАД", async () => {
    mount({ [ACTIONS_PATH]: { status: 403, body: {} } });

    // Журнал ҳамоно кор мекунад ва филтр банди «Ҳама»-ро дорад.
    await firstBodyRow();
    const field = await screen.findByLabelText(tg("platform.audit.filter.action"));
    expect(
      within(field).getByRole("option", { name: tg("platform.common.all") })
    ).toBeInTheDocument();
  });

  it("филтри аз URL омада, ки дар каталог НЕСТ, гум намешавад", async () => {
    // Бе банди иловагӣ браузер ба «Ҳама» мепарид ва филтри оператор хомӯшона
    // мемурд, дар ҳоле ки URL ҳанӯз онро дошт.
    resetNavigation("/audit?action=legacy_thing.done");
    mount({ "/platform/audit/": page([]) });

    const field = (await screen.findByLabelText(
      tg("platform.audit.filter.action")
    )) as HTMLSelectElement;
    await waitFor(() => expect(field.value).toBe("legacy_thing.done"));
    expect(
      within(field).getByRole("option", { name: "Legacy thing done" })
    ).toBeInTheDocument();
  });
});

describe("тамғаи амал дар ҷадвали консол", () => {
  beforeEach(() => {
    resetNavigation("/audit");
  });

  it("сутуни «Амал» ибораи пурраро нишон медиҳад, на рамзи хом", async () => {
    mount({
      "/platform/audit/": page([fakeAuditEvent({ action: "platform.company_suspended" })]),
    });
    const row = await firstBodyRow();

    expect(row).toHaveTextContent("Ширкат дар платформа боздошта шуд");
    // Рамзи каноникӣ дар `title` мемонад — оператор бояд онро нусхабардорӣ
    // карда тавонад.
    const cell = within(row).getByText("Ширкат дар платформа боздошта шуд");
    expect(cell).toHaveAttribute("title", "platform.company_suspended");
  });

  it("коди домени БЕГОНА низ матн мегирад — луғат дигар нопурра нест", async () => {
    // Маҳз ин ҳолат сабаби қарори пешин буд: дар паҳлӯи `platform.*` кодҳои
    // `purchase_order.*`, `construction_task.*` ва даҳҳои дигар меистанд.
    mount({
      "/platform/audit/": page([fakeAuditEvent({ action: "construction_task.commented" })]),
    });
    const row = await firstBodyRow();

    expect(row).toHaveTextContent("Ба вазифаи сохтмон шарҳ навишта шуд");
  });

  it("коди ТАМОМАН номаълум матни фаҳмо мегирад, на калиди i18n", async () => {
    mount({
      "/platform/audit/": page([fakeAuditEvent({ action: "zzz_widget.exploded" })]),
    });
    const row = await firstBodyRow();

    expect(row).toHaveTextContent("Zzz widget exploded");
    expect(row).not.toHaveTextContent("audit.action.zzz_widget.exploded");
    // КОНТРОЛИ МАНФӢ: татбиқи соддалавҳона бо `t()` маҳз калидро медод.
    expect(tg("audit.action.zzz_widget.exploded")).toBe("audit.action.zzz_widget.exploded");
  });

  it("ҳар `td` ҳамоно `data-label` дорад (реҷаи кортии телефон)", async () => {
    mount();
    await firstBodyRow();

    const cells = Array.from(document.querySelectorAll("tbody td"));
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.filter((cell) => !cell.hasAttribute("data-label"))).toEqual([]);
  });
});
