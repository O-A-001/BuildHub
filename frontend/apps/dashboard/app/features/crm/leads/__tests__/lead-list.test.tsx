// Тестҳои саҳифаи рӯйхати lead-ҳо + санҷиши ЯГОНАИ i18n.
//
// Санҷиши i18n қасдан ин ҷост, на дар як файли ҷудогона: он ба матни ВОҚЕИИ
// саҳифаи пуркардашуда такя мекунад. Ду чиз тафтиш мешавад:
//   * дар экран ҳеҷ КАЛИДИ тарҷуманашуда (`crm.<namespace>.<...>`) нест;
//   * дар экран ҳеҷ КОДИ ХОМИ enum (`new`, `normal`, `warm`) нест — ҳамааш аз
//     `useCrmDictionaries().label(...)` мегузарад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import {
  currentUrl,
  resetNavigation,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  leadListItem,
  page,
  renderCrm,
  resetCrmCaches,
  setupCrm,
  type RecordedCall,
} from "../../contacts/__tests__/_support";
import LeadsPage from "../../../../(protected)/crm/leads/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function lastListCall(calls: readonly RecordedCall[]): RecordedCall | undefined {
  return [...calls].reverse().find((call) => call.path === "/crm/leads/" && call.method === "GET");
}

beforeEach(() => {
  resetNavigation("/crm/leads");
  resetCrmCaches();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("Саҳифаи рӯйхати lead-ҳо", () => {
  it("сатрҳоро бо номҳои намоишии сервер месозад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [{ method: "GET", path: "/crm/leads/", respond: () => page([leadListItem()]) }],
    });
    auth.state = state;

    renderCrm(<LeadsPage />);

    expect(await screen.findByText("Хонаи семоҳа")).toBeInTheDocument();
    // Ном ва манбаъ аз ҳамон ҷавоби рӯйхат — дархости иловагӣ нест.
    expect(screen.getByRole("link", { name: "Алиев Карим" })).toHaveAttribute(
      "href",
      "/crm/contacts/c-1"
    );
    // «Instagram» ҳам дар ҷадвал ва ҳам дар `<option>`-и филтр ҳаст — ҷустуҷӯ ба
    // ҷадвал маҳдуд мешавад.
    const table = screen.getByRole("table", { name: t("crm.leads.title") });
    expect(within(table).getByText("Instagram")).toBeInTheDocument();
  });

  it("филтри ҳолат ба API мерасад ва дар URL мемонад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [{ method: "GET", path: "/crm/leads/", respond: () => page([leadListItem()]) }],
    });
    auth.state = state;

    renderCrm(<LeadsPage />);
    await screen.findByText("Хонаи семоҳа");
    await waitFor(() =>
      expect(screen.getByLabelText(t("crm.leads.filter.status"))).toBeInTheDocument()
    );

    await userEvent.selectOptions(screen.getByLabelText(t("crm.leads.filter.status")), "qualified");

    await waitFor(() => expect(currentUrl()).toContain("status=qualified"));
    await waitFor(() =>
      expect(lastListCall(calls)?.params).toMatchObject({ status: "qualified", page: 1 })
    );
  });

  it("буҷаи нодурустро ба сервер намефиристад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [{ method: "GET", path: "/crm/leads/", respond: () => page([leadListItem()]) }],
    });
    auth.state = state;

    renderCrm(<LeadsPage />);
    await screen.findByText("Хонаи семоҳа");

    await userEvent.type(screen.getByLabelText(t("crm.leads.filter.budgetMin")), "abc");

    await waitFor(() => expect(currentUrl()).toContain("budget_min=abc"));
    expect(lastListCall(calls)?.params).not.toHaveProperty("budget_min");
  });

  it("филтри манбаъ ID-и луғатро мефиристад, на код", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [{ method: "GET", path: "/crm/leads/", respond: () => page([leadListItem()]) }],
    });
    auth.state = state;

    renderCrm(<LeadsPage />);
    await screen.findByText("Хонаи семоҳа");
    await waitFor(() =>
      expect(
        within(screen.getByLabelText(t("crm.leads.filter.source"))).getAllByRole("option").length
      ).toBeGreaterThan(1)
    );

    await userEvent.selectOptions(screen.getByLabelText(t("crm.leads.filter.source")), "src-1");

    await waitFor(() => expect(lastListCall(calls)?.params).toMatchObject({ source: "src-1" }));
  });

  it("тугмаи «Lead-и нав» бе иҷозати `create` нест", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_lead.view"],
      routes: [{ method: "GET", path: "/crm/leads/", respond: () => page([leadListItem()]) }],
    });
    auth.state = state;

    renderCrm(<LeadsPage />);
    await screen.findByText("Хонаи семоҳа");

    expect(screen.queryByRole("link", { name: t("crm.leads.new") })).not.toBeInTheDocument();
  });

  it("бе иҷозати `view` саҳифа ҳолати «дастрасӣ нест» медиҳад", () => {
    const { auth: state } = setupCrm({ permissions: [] });
    auth.state = state;

    renderCrm(<LeadsPage />);

    expect(screen.getByText(t("crm.permissions.deniedTitle"))).toBeInTheDocument();
    expect(screen.getByText("crm_lead.view")).toBeInTheDocument();
  });
});

describe("i18n ва enum", () => {
  it("дар экран ҳеҷ калиди тарҷуманашуда ва ҳеҷ коди хоми enum нест", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_lead.view", "crm_lead.create"],
      routes: [{ method: "GET", path: "/crm/leads/", respond: () => page([leadListItem()]) }],
    });
    auth.state = state;

    const { container } = renderCrm(<LeadsPage />);
    await screen.findByText("Хонаи семоҳа");
    // Луғатҳо асинхронианд — интизори он ки ҷадвал матни ҳолатро гирад.
    const table = screen.getByRole("table", { name: t("crm.leads.title") });
    await waitFor(() => expect(within(table).getByText("Нав")).toBeInTheDocument());

    const text = container.textContent ?? "";

    // Калиди i18n ҳеҷ гоҳ ба экран намеафтад.
    expect(text).not.toMatch(/crm\.[a-z]+\.[a-zA-Z]/);

    // Коди хоми enum низ не: сатри ҷадвал ба ҷои `new`/`normal`/`warm` матни
    // луғатро нишон медиҳад.
    const tableText = table.textContent ?? "";
    expect(tableText).toContain("Нав");
    expect(tableText).toContain("Муқаррарӣ");
    expect(tableText).toContain("Гарм");
    expect(tableText).not.toMatch(/\bnormal\b/);
    expect(tableText).not.toMatch(/\bwarm\b/);
  });
});
