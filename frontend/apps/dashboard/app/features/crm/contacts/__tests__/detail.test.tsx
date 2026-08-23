// Тестҳои саҳифаи тафсилоти контакт.
//
// Санҷида мешавад:
//   1. 404 ҳамчун ҳолати ФАҲМО коркард мешавад, на ҳамчун хатои системавӣ;
//   2. бойгонӣ `expected_version`-ро мебарад ва 409 диалоги ихтилофро мекушояд;
//   3. тугмаҳо аз рӯи иҷозат пинҳон мешаванд;
//   4. tab-и «Lead-ҳо» маълумоти ВОҚЕИИ `/crm/leads/?contact=<id>`-ро мегирад;
//   5. дар ҳолати ниқоб огоҳии дахлдор нишон дода мешавад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  apiError,
  contactDetail,
  leadListItem,
  page,
  renderCrm,
  resetCrmCaches,
  setupCrm,
  type RecordedCall,
} from "./_support";
import ContactDetailPage from "../../../../(protected)/crm/contacts/[contactId]/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function findCall(calls: readonly RecordedCall[], path: string): RecordedCall | undefined {
  return [...calls].reverse().find((call) => call.path === path);
}

beforeEach(() => {
  resetNavigation("/crm/contacts/c-1");
  setTestParams({ contactId: "c-1" });
  resetCrmCaches();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("Саҳифаи тафсилоти контакт", () => {
  it("маълумоти асосиро нишон медиҳад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [{ method: "GET", path: "/crm/contacts/c-1/", respond: () => contactDetail() }],
    });
    auth.state = state;

    renderCrm(<ContactDetailPage />);

    expect(await screen.findByRole("heading", { name: "Алиев Карим" })).toBeInTheDocument();
    expect(screen.getByText("992446006161")).toBeInTheDocument();
  });

  it("404-ро ҳамчун «ёфт нашуд» бо роҳи бозгашт нишон медиҳад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [
        {
          method: "GET",
          path: "/crm/contacts/c-1/",
          respond: () => {
            throw apiError(404, "not_found");
          },
        },
      ],
    });
    auth.state = state;

    renderCrm(<ContactDetailPage />);

    expect(await screen.findByText(t("crm.contacts.notFound"))).toBeInTheDocument();
    // Истиноди бозгашти сарлавҳа акнун ҳамон номи дастрасро дорад (тирча икон
    // шуд, на матн) — роҳи бозгашт МАҲЗ дар дохили ҳолати «ёфт нашуд» санҷида мешавад.
    expect(
      within(requireNotFound()).getByRole("link", { name: t("crm.contacts.backToList") })
    ).toBeInTheDocument();
  });

  it("огоҳии ниқоби маълумоти ҳассосро нишон медиҳад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [
        {
          method: "GET",
          path: "/crm/contacts/c-1/",
          respond: () => contactDetail({ sensitive_masked: true, primary_phone: "+992•••••6161" }),
        },
      ],
    });
    auth.state = state;

    renderCrm(<ContactDetailPage />);

    expect(await screen.findByText(t("crm.permissions.sensitiveHiddenHint"))).toBeInTheDocument();
  });

  it("бе иҷозат тугмаҳои таҳрир, бойгонӣ ва муттаҳидсозӣ нестанд", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [{ method: "GET", path: "/crm/contacts/c-1/", respond: () => contactDetail() }],
    });
    auth.state = state;

    renderCrm(<ContactDetailPage />);
    await screen.findByRole("heading", { name: "Алиев Карим" });

    expect(screen.queryByRole("link", { name: t("crm.common.edit") })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("crm.common.archive") })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("crm.contacts.merge.start") })
    ).not.toBeInTheDocument();
  });

  it("бойгонӣ `expected_version` ва сабабро мефиристад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.view", "crm_contact.archive"],
      routes: [
        { method: "GET", path: "/crm/contacts/c-1/", respond: () => contactDetail({ row_version: 3 }) },
        {
          method: "POST",
          path: "/crm/contacts/c-1/archive/",
          respond: () => contactDetail({ row_version: 4, archived_at: "2026-06-01T00:00:00Z" }),
        },
      ],
    });
    auth.state = state;

    renderCrm(<ContactDetailPage />);
    await screen.findByRole("heading", { name: "Алиев Карим" });

    await userEvent.click(screen.getByRole("button", { name: t("crm.common.archive") }));
    const dialog = await screen.findByRole("dialog", { name: t("crm.contacts.archive.title") });
    await userEvent.type(within(dialog).getByLabelText(t("crm.common.reason")), "дубликат");
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.archive") }));

    await waitFor(() =>
      expect(findCall(calls, "/crm/contacts/c-1/archive/")?.body).toMatchObject({
        expected_version: 3,
        reason: "дубликат",
      })
    );
  });

  it("409 ҳангоми бойгонӣ диалоги ихтилофро мекушояд", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.view", "crm_contact.archive"],
      routes: [
        { method: "GET", path: "/crm/contacts/c-1/", respond: () => contactDetail() },
        {
          method: "POST",
          path: "/crm/contacts/c-1/archive/",
          respond: () => {
            throw apiError(409, "stale_version", { expected: 3, current: 5 });
          },
        },
      ],
    });
    auth.state = state;

    renderCrm(<ContactDetailPage />);
    await screen.findByRole("heading", { name: "Алиев Карим" });

    await userEvent.click(screen.getByRole("button", { name: t("crm.common.archive") }));
    const dialog = await screen.findByRole("dialog", { name: t("crm.contacts.archive.title") });
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.archive") }));

    const conflict = await screen.findByRole("dialog", { name: t("crm.errors.title") });
    expect(within(conflict).getByText(t("crm.errors.stale_version"))).toBeInTheDocument();
  });

  it("tab-и «Lead-ҳо» маълумотро бо филтри `contact` мегирад", async () => {
    // `resetNavigation` сегментҳои динамикиро низ тоза мекунад — онҳо баъд аз
    // иваз кардани суроға аз нав гузошта мешаванд.
    resetNavigation("/crm/contacts/c-1?tab=leads");
    setTestParams({ contactId: "c-1" });
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.view", "crm_lead.view"],
      routes: [
        { method: "GET", path: "/crm/contacts/c-1/", respond: () => contactDetail() },
        { method: "GET", path: "/crm/leads/", respond: () => page([leadListItem()]) },
      ],
    });
    auth.state = state;

    renderCrm(<ContactDetailPage />);

    expect(await screen.findByText("Хонаи семоҳа")).toBeInTheDocument();
    const leadCall = calls.find((call) => call.path === "/crm/leads/");
    expect(leadCall?.params).toMatchObject({ contact: "c-1" });
  });
});

/** Блоки «ёфт нашуд» (`CrmErrorState` бо `data-variant="notFound"`). */
function requireNotFound(): HTMLElement {
  const node = document.querySelector('[data-variant="notFound"]');
  if (!(node instanceof HTMLElement)) throw new Error("ҳолати «ёфт нашуд» render нашуд");
  return node;
}
