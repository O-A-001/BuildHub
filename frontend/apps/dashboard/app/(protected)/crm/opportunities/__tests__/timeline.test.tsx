// Тестҳои саҳифаи лентаи рӯйдодҳои deal.
//
// Ду чизи муҳим:
//   1. лента ЯК дархост ба `/crm/timeline/` бо филтри `opportunity` мефиристад
//      — на панҷ дархост ба панҷ домени ҳамсоя;
//   2. рӯйдоди объектҳои МАРБУТ (намоиш, банд, фаъолият) низ ба лента меафтад
//      ва истиноди дурусти худро мегирад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type { TimelineEvent } from "@buildhub/types";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../../../features/crm/shared/hooks";
import OpportunityTimelinePage from "../[opportunityId]/timeline/page";
import { legacyStubs, makeCrmHttp, paginated, type HttpRecorder } from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

const TIMELINE_PATH = "/crm/timeline/";

function makeEvent(overrides: Partial<TimelineEvent> = {}): TimelineEvent {
  return {
    event_type: "opportunity.stage_changed",
    occurred_at: "2026-07-20T10:00:00Z",
    actor: { id: "user-1", display_name: "Собир Ализода" },
    subject: { type: "opportunity", id: "op-1" },
    summary: "Марҳила иваз шуд",
    metadata: {},
    ...overrides,
  };
}

function setup(pages: TimelineEvent[][], hasNext = false): HttpRecorder {
  let index = 0;
  const { crm, calls } = makeCrmHttp({
    getList: (path) => {
      if (path !== TIMELINE_PATH) return undefined;
      const page = pages[index] ?? [];
      index += 1;
      return Promise.resolve(paginated(page, page.length, hasNext ? "next" : null));
    },
  });
  auth.state = makeAuthState({
    client: { crm, ...legacyStubs() },
    permissions: ["crm_opportunity.view"],
  });
  return calls;
}

describe("OpportunityTimelinePage", () => {
  beforeEach(() => {
    resetNavigation("/crm/opportunities/op-1/timeline");
    setTestParams({ opportunityId: "op-1" });
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("ЯК дархост бо филтри `opportunity` мефиристад", async () => {
    const calls = setup([[makeEvent()]]);

    renderWithLocale(<OpportunityTimelinePage />);

    await screen.findByText(tg("crm.timeline.event.opportunity.stage_changed"));

    const timelineCalls = calls.getList.filter((call) => call.path === TIMELINE_PATH);
    expect(timelineCalls).toHaveLength(1);
    expect(timelineCalls[0]?.params?.opportunity).toBe("op-1");
  });

  it("рӯйдоди объекти МАРБУТро бо истиноди худ нишон медиҳад", async () => {
    setup([
      [
        makeEvent({
          event_type: "showing.completed",
          subject: { type: "showing", id: "sh-9" },
          summary: "Намоиш анҷом ёфт",
        }),
      ],
    ]);

    renderWithLocale(<OpportunityTimelinePage />);

    const link = await screen.findByRole("link", { name: /Намоиш|showing/i });
    expect(link).toHaveAttribute("href", "/crm/showings/sh-9");
  });

  it("ҳолати холиро бо матни домен нишон медиҳад", async () => {
    setup([[]]);

    renderWithLocale(<OpportunityTimelinePage />);

    expect(await screen.findByText(tg("crm.opportunities.timelineEmpty"))).toBeInTheDocument();
  });

  it("тугмаи «боз бор кардан» саҳифаи навбатиро мегирад", async () => {
    const calls = setup(
      [[makeEvent({ summary: "Аввалин" })], [makeEvent({ summary: "Аввалин" })]],
      true
    );

    renderWithLocale(<OpportunityTimelinePage />);

    const more = await screen.findByRole("button", { name: tg("crm.timeline.loadMore") });
    await userEvent.click(more);

    await waitFor(() =>
      expect(calls.getList.filter((call) => call.path === TIMELINE_PATH).length).toBeGreaterThan(1)
    );
  });
});
