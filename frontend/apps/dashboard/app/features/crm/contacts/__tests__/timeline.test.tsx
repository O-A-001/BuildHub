// Тестҳои хронологияи контакт.
//
// Ду чизи ҳалкунанда:
//   1. лента аз `GET /crm/timeline/` бо филтри `contact` меояд — backend
//      endpoint-и «timeline-и контакт» надорад, ва такрори роҳ дар саҳифа
//      мамнӯъ аст;
//   2. «Рӯйдодҳои қаблӣ» саҳифаи навбатиро ИЛОВА мекунад, на иваз — вагарна
//      корбар сатрҳои дидаашро гум мекард.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import type { TimelineEvent } from "@buildhub/types";
import { translate } from "@buildhub/i18n";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  contactDetail,
  page,
  renderCrm,
  resetCrmCaches,
  setupCrm,
  type RecordedCall,
} from "./_support";
import ContactTimelinePage from "../../../../(protected)/crm/contacts/[contactId]/timeline/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function event(overrides: Partial<TimelineEvent> = {}): TimelineEvent {
  return {
    event_type: "lead.created",
    occurred_at: "2026-05-02T10:00:00Z",
    actor: { id: "u-1", display_name: "Собиров Ф." },
    subject: { type: "lead", id: "l-1" },
    summary: "Lead сохта шуд",
    metadata: {},
    ...overrides,
  };
}

function timelineCalls(calls: readonly RecordedCall[]): RecordedCall[] {
  return calls.filter((call) => call.path === "/crm/timeline/");
}

beforeEach(() => {
  resetNavigation("/crm/contacts/c-1/timeline");
  setTestParams({ contactId: "c-1" });
  resetCrmCaches();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("Хронологияи контакт", () => {
  it("лентаро бо филтри `contact` мегирад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [
        { method: "GET", path: "/crm/contacts/c-1/", respond: () => contactDetail() },
        { method: "GET", path: "/crm/timeline/", respond: () => page([event()]) },
      ],
    });
    auth.state = state;

    renderCrm(<ContactTimelinePage />);

    expect(await screen.findByText("Lead сохта шуд")).toBeInTheDocument();
    expect(timelineCalls(calls)[0]?.params).toMatchObject({ contact: "c-1", page: 1 });
  });

  it("ҳолати холиро бо матни i18n нишон медиҳад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [
        { method: "GET", path: "/crm/contacts/c-1/", respond: () => contactDetail() },
        { method: "GET", path: "/crm/timeline/", respond: () => page([]) },
      ],
    });
    auth.state = state;

    renderCrm(<ContactTimelinePage />);

    expect(await screen.findByText(t("crm.contacts.timeline.empty"))).toBeInTheDocument();
  });

  it("«Рӯйдодҳои қаблӣ» сатрҳоро ИЛОВА мекунад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.view"],
      routes: [
        { method: "GET", path: "/crm/contacts/c-1/", respond: () => contactDetail() },
        {
          method: "GET",
          path: "/crm/timeline/",
          respond: ({ params }) =>
            params.page === 1
              ? page([event({ summary: "Рӯйдоди аввал" })], 2, "next")
              : page([event({ summary: "Рӯйдоди дуюм" })], 2),
        },
      ],
    });
    auth.state = state;

    renderCrm(<ContactTimelinePage />);
    await screen.findByText("Рӯйдоди аввал");

    await userEvent.click(screen.getByRole("button", { name: t("crm.timeline.loadMore") }));

    await waitFor(() => expect(screen.getByText("Рӯйдоди дуюм")).toBeInTheDocument());
    // Сатри аввал ҶОЙ дар экран мемонад — маҳз ҳамин фарқи «илова» аз «иваз».
    expect(screen.getByText("Рӯйдоди аввал")).toBeInTheDocument();
    expect(timelineCalls(calls).map((call) => call.params?.page)).toEqual([1, 2]);
  });
});
