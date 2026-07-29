// Тестҳои панели ЁДДОШТҲО.
//
// Се фарзияи асосӣ:
//   1. рӯйхат танҳо ПЕШНАМОИШ мегирад; матни пурра бо дархости ОШКОРОи
//      `detail` меояд;
//   2. ёддошт append-only аст — «таҳрир» ревизияи НАВ месозад ва
//      `expected_version` мефиристад;
//   3. ҳар амал иҷозати худро дорад (`crm_note.create`/`revise`/`archive`).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import type { CrmNote, CrmNoteListItem } from "@buildhub/types";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { callArgs } from "../../../../components/__tests__/_harness/stubs";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { NotesPanel } from "../NotesPanel";
import { TEST_TIME_ZONE, makeCrmAuthState, makeMe, page, resetCrmCaches } from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const ALL = ["crm_note.view", "crm_note.create", "crm_note.revise", "crm_note.archive"];

function noteRow(overrides: Partial<CrmNoteListItem> = {}): CrmNoteListItem {
  return {
    id: "note-1",
    contact: "contact-1",
    lead: null,
    opportunity: null,
    reservation_id: null,
    body_preview: "Мизоҷ дар бораи нарх пурсид",
    is_private: false,
    is_current: true,
    supersedes: null,
    created_by: "user-1",
    created_at: "2026-07-20T05:00:00Z",
    row_version: 4,
    ...overrides,
  };
}

function fullNote(overrides: Partial<CrmNote> = {}): CrmNote {
  return {
    id: "note-1",
    contact: "contact-1",
    lead: null,
    opportunity: null,
    reservation_id: null,
    body: "Матни пурраи ёддошт бо ҳамаи тафсилот",
    is_private: false,
    supersedes: null,
    is_current: true,
    created_by: "user-1",
    updated_by: "user-1",
    created_at: "2026-07-20T05:00:00Z",
    updated_at: "2026-07-20T05:00:00Z",
    row_version: 4,
    ...overrides,
  };
}

function setup(
  notes: Record<string, unknown>,
  permissions: readonly string[] = ALL
): void {
  auth.state = makeCrmAuthState(
    { activities: { notes: { list: () => Promise.resolve(page([noteRow()])), ...notes } } },
    { permissions, me: makeMe() }
  );
}

beforeEach(() => {
  resetNavigation("/crm/activities");
  resetCrmCaches();
});

afterEach(() => {
  auth.state = null;
});

describe("панели ёддоштҳо", () => {
  it("пешнамоишро нишон медиҳад ва матни пурраро танҳо бо дархости алоҳида мегирад", async () => {
    const get = vi.fn(() => Promise.resolve(fullNote()));
    setup({ get });

    renderWithLocale(<NotesPanel timeZone={TEST_TIME_ZONE} />);

    expect(await screen.findByText("Мизоҷ дар бораи нарх пурсид")).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: t("crm.common.actions") }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: t("crm.activities.notes.openFull") })
    );

    expect(
      await screen.findByText("Матни пурраи ёддошт бо ҳамаи тафсилот")
    ).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("note-1");
  });

  it("ёддошти нав бе матн дархост НАМЕФИРИСТАД", async () => {
    const create = vi.fn(() => Promise.resolve(fullNote()));
    setup({ create });

    renderWithLocale(<NotesPanel timeZone={TEST_TIME_ZONE} />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.activities.notes.create") })
    );

    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.create") }));

    expect(create).not.toHaveBeenCalled();
    expect(
      await within(dialog).findByText(t("crm.activities.notes.error.bodyRequired"))
    ).toBeInTheDocument();
  });

  it("ёддошти навро бо пайванди объекти волид месозад", async () => {
    const create = vi.fn(() => Promise.resolve(fullNote()));
    setup({ create });

    renderWithLocale(<NotesPanel timeZone={TEST_TIME_ZONE} lead="lead-9" />);
    await userEvent.click(
      await screen.findByRole("button", { name: t("crm.activities.notes.create") })
    );

    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText(new RegExp(t("crm.activities.notes.body"))),
      "Ёддошти нав"
    );
    await userEvent.click(within(dialog).getByRole("button", { name: t("crm.common.create") }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(callArgs(create)[0]).toMatchObject({ body: "Ёддошти нав", lead: "lead-9" });
  });

  it("ревизия матни ПУРРАро мегирад ва `expected_version` мефиристад", async () => {
    const get = vi.fn(() => Promise.resolve(fullNote()));
    const revise = vi.fn(() => Promise.resolve(fullNote({ id: "note-2", supersedes: "note-1" })));
    setup({ get, revise });

    renderWithLocale(<NotesPanel timeZone={TEST_TIME_ZONE} />);
    await screen.findByText("Мизоҷ дар бораи нарх пурсид");

    await userEvent.click(screen.getByRole("button", { name: t("crm.common.actions") }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: t("crm.activities.notes.revise") })
    );

    const dialog = await screen.findByRole("dialog");
    const body = within(dialog).getByLabelText(new RegExp(t("crm.activities.notes.body")));
    await waitFor(() =>
      expect(body).toHaveValue("Матни пурраи ёддошт бо ҳамаи тафсилот")
    );

    await userEvent.clear(body);
    await userEvent.type(body, "Матни ислоҳшуда");
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("crm.activities.notes.revise") })
    );

    await waitFor(() => expect(revise).toHaveBeenCalledTimes(1));
    const call = callArgs(revise);
    expect(call[0]).toBe("note-1");
    expect(call[1]).toMatchObject({ body: "Матни ислоҳшуда" });
    expect(call[2]).toBe(4);
  });

  it("бе `crm_note.view` панел умуман render намешавад", async () => {
    setup({}, []);
    renderWithLocale(<NotesPanel timeZone={TEST_TIME_ZONE} />);

    expect(await screen.findByText(t("crm.permissions.deniedTitle"))).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("crm.activities.notes.create") })
    ).toBeNull();
  });

  it("бе `crm_note.create` тугмаи сохтан нест", async () => {
    setup({}, ["crm_note.view"]);
    renderWithLocale(<NotesPanel timeZone={TEST_TIME_ZONE} />);

    await screen.findByText("Мизоҷ дар бораи нарх пурсид");
    expect(
      screen.queryByRole("button", { name: t("crm.activities.notes.create") })
    ).toBeNull();
  });
});
