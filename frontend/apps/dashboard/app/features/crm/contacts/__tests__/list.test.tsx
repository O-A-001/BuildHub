// Тестҳои саҳифаи рӯйхати контактҳо.
//
// Чор самт:
//   1. ҲОЛАТҲО — боркунӣ (скелет), сатрҳо, холӣ, хато;
//   2. ФИЛТРҲО — ҳар филтр бояд ба API бо КАЛИДИ ДУРУСТИ `ContactFilter` бирасад
//      ва дар URL нигоҳ дошта шавад;
//   3. ИҶОЗАТҲО — тугмаи «Контакти нав» танҳо бо `crm_contact.create`, ва
//      саҳифаи пурра танҳо бо `crm_contact.view`;
//   4. I18N — ҳеҷ калиди тарҷуманашуда ва ҳеҷ enum-и хом дар экран.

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
  apiError,
  contactListItem,
  page,
  renderCrm,
  resetCrmCaches,
  setupCrm,
  type RecordedCall,
} from "./_support";
import ContactsPage from "../../../../(protected)/crm/contacts/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

/** Дархости охирини рӯйхати контактҳо. */
function lastListCall(calls: readonly RecordedCall[]): RecordedCall | undefined {
  return [...calls].reverse().find((call) => call.path === "/crm/contacts/" && call.method === "GET");
}

beforeEach(() => {
  resetNavigation("/crm/contacts");
  resetCrmCaches();
});

afterEach(() => {
  // `auth.state` ҚАСДАН тоза намешавад. Саҳифа hook-ҳои хонишро ПЕШ аз гейти
  // иҷозат даъват мекунад, бинобар ин дархост ҳатто дар ҳолати «дастрасӣ нест»
  // сар мезанад; агар state-ро дарҳол тоза мекардем, render-и охирини React
  // «auth stub is not configured» медод ва тест бо хатои бегона меафтод. Ҳар
  // тест худаш state-ро аз нав мегузорад.
  vi.clearAllMocks();
});

describe("Саҳифаи рӯйхати контактҳо", () => {
  it("сатрҳоро бо номҳои НАМОИШИИ сервер нишон медиҳад ва enum-и хом надорад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.view", "crm_contact.create"],
      routes: [
        {
          method: "GET",
          path: "/crm/contacts/",
          respond: () => page([contactListItem({ is_vip: true })]),
        },
      ],
    });
    auth.state = state;

    renderCrm(<ContactsPage />);

    expect(await screen.findByText("Алиев Карим")).toBeInTheDocument();
    // Номи масъул аз худи ҷавоби рӯйхат меояд — дархости иловагӣ нест.
    expect(screen.getByText("Собиров Ф.")).toBeInTheDocument();

    // `contact_type` тавассути луғат тарҷума мешавад, на ҳамчун коди хом.
    // Ҷустуҷӯ дар доираи ҶАДВАЛ маҳдуд мешавад: ҳамон матн дар `<option>`-и
    // филтр низ ҳаст ва ҷустуҷӯи глобалӣ ду унсур меёфт.
    const table = screen.getByRole("table", { name: t("crm.contacts.title") });
    await waitFor(() => expect(within(table).getByText("Шахс")).toBeInTheDocument());
    expect(within(table).queryByText("person")).not.toBeInTheDocument();
    expect(within(table).getByText(t("crm.contacts.flag.vip"))).toBeInTheDocument();
  });

  it("ҳолати холиро бо матни i18n нишон медиҳад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [{ method: "GET", path: "/crm/contacts/", respond: () => page([]) }],
    });
    auth.state = state;

    renderCrm(<ContactsPage />);

    expect(await screen.findByText(t("crm.contacts.empty.title"))).toBeInTheDocument();
  });

  it("хатои серверро бо тугмаи такрор нишон медиҳад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [
        {
          method: "GET",
          path: "/crm/contacts/",
          respond: () => {
            throw apiError(500, "server_error");
          },
        },
      ],
    });
    auth.state = state;

    renderCrm(<ContactsPage />);

    expect(await screen.findByText(t("crm.errors.unknown"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("crm.common.retry") })).toBeInTheDocument();
  });

  it("филтри навъ ба API мерасад ва дар URL мемонад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [{ method: "GET", path: "/crm/contacts/", respond: () => page([contactListItem()]) }],
    });
    auth.state = state;

    renderCrm(<ContactsPage />);
    await screen.findByText("Алиев Карим");
    await waitFor(() => expect(screen.getByLabelText(t("crm.contacts.filter.type"))).toBeInTheDocument());

    await userEvent.selectOptions(screen.getByLabelText(t("crm.contacts.filter.type")), "company");

    await waitFor(() => expect(currentUrl()).toContain("contact_type=company"));
    await waitFor(() => {
      expect(lastListCall(calls)?.params).toMatchObject({ contact_type: "company", page: 1 });
    });
  });

  it("филтри мантиқӣ се ҳолат дорад ва `true`-ро ҳамчун boolean мефиристад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [{ method: "GET", path: "/crm/contacts/", respond: () => page([contactListItem()]) }],
    });
    auth.state = state;

    renderCrm(<ContactsPage />);
    await screen.findByText("Алиев Карим");

    await userEvent.selectOptions(screen.getByLabelText(t("crm.contacts.filter.vip")), "true");

    await waitFor(() => {
      expect(lastListCall(calls)?.params).toMatchObject({ is_vip: true });
    });
  });

  it("санаро ба ISO-и ПУРРА табдил медиҳад (вагарна backend 400 медиҳад)", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [{ method: "GET", path: "/crm/contacts/", respond: () => page([contactListItem()]) }],
    });
    auth.state = state;

    renderCrm(<ContactsPage />);
    await screen.findByText("Алиев Карим");

    const input = screen.getByLabelText(t("crm.contacts.filter.createdBefore"));
    await userEvent.type(input, "2026-05-20");

    await waitFor(() => {
      expect(lastListCall(calls)?.params).toMatchObject({ created_before: "2026-05-20T23:59:59" });
    });
  });

  it("сортировка ба `ordering`-и DRF табдил меёбад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [{ method: "GET", path: "/crm/contacts/", respond: () => page([contactListItem()]) }],
    });
    auth.state = state;

    renderCrm(<ContactsPage />);
    await screen.findByText("Алиев Карим");

    const header = screen.getByRole("columnheader", { name: new RegExp(t("crm.contacts.column.name")) });
    await userEvent.click(within(header).getByRole("button"));

    await waitFor(() => {
      expect(lastListCall(calls)?.params).toMatchObject({ ordering: "display_name" });
    });
  });

  it("тугмаи «Контакти нав» бе иҷозати `create` нест", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [{ method: "GET", path: "/crm/contacts/", respond: () => page([contactListItem()]) }],
    });
    auth.state = state;

    renderCrm(<ContactsPage />);
    await screen.findByText("Алиев Карим");

    expect(screen.queryByRole("link", { name: t("crm.contacts.new") })).not.toBeInTheDocument();
  });

  it("бе иҷозати `view` ҳолати «дастрасӣ нест»-и фаҳмо нишон дода мешавад", async () => {
    const { auth: state } = setupCrm({ permissions: [] });
    auth.state = state;

    renderCrm(<ContactsPage />);

    expect(screen.getByText(t("crm.permissions.deniedTitle"))).toBeInTheDocument();
    expect(screen.getByText("crm_contact.view")).toBeInTheDocument();
  });
});
