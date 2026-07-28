// Тестҳои саҳифаи «Файлҳо»-и контакт.
//
// Камбудии асосие, ки ин ҷо баста мешавад: саҳифа қаблан ТАНҲО файлҳои маҳз
// дар ҳамин сессия боршударо нишон медод. Ҳоло он `CrmAttachmentPanel`-ро
// истифода мебарад ва рӯйхати ВОҚЕИИ `GET /crm/attachments/?contact=<id>`-ро
// мегирад — яъне ҳуҷҷати дирӯза баъди навсозии саҳифа дар ҷои худ мемонад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type { CrmAttachment } from "@buildhub/types";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  contactDetail,
  page as paginated,
  renderCrm,
  resetCrmCaches,
  setupCrm,
  type CrmRoute,
  type RecordedCall,
} from "./_support";
import ContactFilesPage from "../../../../(protected)/crm/contacts/[contactId]/files/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const CONTACT_PATH = "/crm/contacts/c-1/";
const ATTACHMENTS_PATH = "/crm/attachments/";

function attachment(overrides: Partial<CrmAttachment> = {}): CrmAttachment {
  return {
    id: "att-1",
    attachment_type: "customer_document",
    is_confidential: false,
    title: "",
    note: "",
    contact: "c-1",
    lead: null,
    opportunity: null,
    activity: null,
    showing: null,
    reservation_id: null,
    file: "file-1",
    original_filename: "shartnoma.pdf",
    content_type: "application/pdf",
    size: 2048,
    file_status: "ready",
    archived_at: null,
    created_by: null,
    created_at: "2026-05-01T10:00:00Z",
    updated_at: "2026-05-01T10:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

function open(options: { permissions?: readonly string[]; routes?: CrmRoute[] } = {}): {
  calls: RecordedCall[];
} {
  const { permissions = ["crm_contact.view", "crm_attachment.view"], routes = [] } = options;
  resetNavigation("/crm/contacts/c-1/files");
  setTestParams({ contactId: "c-1" });

  const { auth: state, calls } = setupCrm({
    permissions,
    routes: [
      { method: "GET", path: CONTACT_PATH, respond: () => contactDetail() },
      ...routes,
    ],
  });
  auth.state = state;

  renderCrm(<ContactFilesPage />);
  return { calls };
}

beforeEach(() => {
  resetNavigation("/crm/contacts/c-1/files");
  setTestParams({ contactId: "c-1" });
  resetCrmCaches();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("Саҳифаи файлҳои контакт", () => {
  it("замимаҳои ҚАБЛИРО бо филтри `contact` мегирад ва нишон медиҳад", async () => {
    const { calls } = open({
      routes: [
        {
          method: "GET",
          path: ATTACHMENTS_PATH,
          respond: () => paginated([attachment()]),
        },
      ],
    });

    expect(await screen.findByText("shartnoma.pdf")).toBeInTheDocument();

    const call = calls.find((item) => item.path === ATTACHMENTS_PATH);
    expect(call?.params).toMatchObject({ contact: "c-1", page: 1, page_size: 10 });
  });

  it("рӯйхати навъҳо ба ҳуҷҷатҳои маънодори контакт маҳдуд аст", async () => {
    open({
      routes: [
        { method: "GET", path: ATTACHMENTS_PATH, respond: () => paginated([]) },
      ],
    });

    const select = await screen.findByLabelText(t("crm.files.type"));
    const values = [...select.querySelectorAll("option")].map((option) => option.value);

    expect(values).toEqual([
      "identity_reference",
      "customer_document",
      "application",
      "photo",
      "other",
    ]);
    // Навъҳои домени дигар набояд дар шакли контакт бошанд.
    expect(values).not.toContain("reservation_form");
  });

  it("ҳолати холиро нишон медиҳад", async () => {
    open({
      routes: [
        { method: "GET", path: ATTACHMENTS_PATH, respond: () => paginated([]) },
      ],
    });

    expect(await screen.findByText(t("crm.files.empty"))).toBeInTheDocument();
  });

  it("бе `crm_attachment.view` рӯйхат дархост намешавад", async () => {
    const { calls } = open({
      permissions: ["crm_contact.view"],
      routes: [
        {
          method: "GET",
          path: ATTACHMENTS_PATH,
          respond: () => paginated([attachment()]),
        },
      ],
    });

    expect(await screen.findByText(t("crm.permissions.denied"))).toBeInTheDocument();
    expect(calls.filter((item) => item.path === ATTACHMENTS_PATH)).toHaveLength(0);
  });
});
