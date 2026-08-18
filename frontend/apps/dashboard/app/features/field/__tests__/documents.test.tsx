// Тестҳои экрани «Ҳуҷҷатҳо».
//
// Даъвои марказӣ — талаботи ошкори §15.11: нақшаи ТАСДИҚНАШУДА набояд дар
// майдон ҳамчун «нақшаи охирин» намояд. Ин ҷо он бо СЕ қабат баста мешавад:
//
//   1. рӯйхати ҳолатҳои иҷозатдодашуда `draft`-ро надорад (қимати собит);
//   2. ҳар дархост ҳолати БЕХАТАРро ошкоро мефиристад — «ҳамаро деҳ» ҳеҷ гоҳ
//      фиристода намешавад;
//   3. агар сервер ба ҳар ҳол сатри `draft` баргардонад (масалан филтри он
//      иваз шуда бошад), экран онро НАМЕНАМОЯД.

import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import type {
  ConstructionDocumentListItem,
  DocumentTransmittalListItem,
  Project,
} from "@buildhub/types";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState, paginated } from "../../../components/__tests__/_harness/stubs";
import type { ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  DOCUMENTS_VIEW_PERMISSION,
  FIELD_DOCUMENT_STATUSES,
  FieldDocumentsView,
} from "../views/documents-view";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function makeDocument(
  overrides: Partial<ConstructionDocumentListItem> = {}
): ConstructionDocumentListItem {
  return {
    id: "cd-1",
    project: "p-1",
    document_number: "AR-101",
    title: "Нақшаи ошёнаи якум",
    doc_type: "drawing",
    discipline: "architectural",
    status: "issued",
    confidentiality: "internal",
    current_revision: "rev-1",
    current_revision_code: "C",
    effective_date: "2026-08-01",
    archived_at: null,
    updated_at: "2026-08-10T00:00:00Z",
    row_version: 3,
    ...overrides,
  } as ConstructionDocumentListItem;
}

function makeTransmittal(
  overrides: Partial<DocumentTransmittalListItem> = {}
): DocumentTransmittalListItem {
  return {
    id: "tr-1",
    project: "p-1",
    transmittal_number: "TR-0007",
    subject: "Нақшаҳои ошёнаи якум",
    purpose: "for_construction",
    status: "issued",
    due_date: "2026-08-20",
    issued_at: "2026-08-11T00:00:00Z",
    acknowledged_at: null,
    updated_at: "2026-08-11T00:00:00Z",
    row_version: 6,
    ...overrides,
  } as DocumentTransmittalListItem;
}

interface Stubs {
  list: ReturnType<typeof vi.fn>;
  transmittals: ReturnType<typeof vi.fn>;
  acknowledge: ReturnType<typeof vi.fn>;
  downloadUrl: ReturnType<typeof vi.fn>;
}

function mount(
  options: {
    documents?: ConstructionDocumentListItem[];
    transmittals?: DocumentTransmittalListItem[];
  } = {}
): Stubs {
  const { documents = [makeDocument()], transmittals = [makeTransmittal()] } = options;

  const stubs: Stubs = {
    list: vi.fn(async () => paginated(documents)),
    transmittals: vi.fn(async () => paginated(transmittals)),
    acknowledge: vi.fn(async () => makeTransmittal({ status: "acknowledged" })),
    downloadUrl: vi.fn(async () => ({ url: "https://files.example/x.pdf", expires_in: 300 })),
  };

  const client = {
    projects: vi.fn(async () => paginated([{ id: "p-1", name: "Tower A" } as Project])),
    construction: {
      documents: { list: stubs.list, revisionDownloadUrl: stubs.downloadUrl },
      transmittals: { list: stubs.transmittals, acknowledge: stubs.acknowledge },
    },
  };

  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: [DOCUMENTS_VIEW_PERMISSION],
  });

  renderWithLocale(<FieldDocumentsView />);
  return stubs;
}

async function pickProject(): Promise<void> {
  await userEvent.selectOptions(await screen.findByTestId("field-project-picker"), "p-1");
}

// =============================================================================
// 1. `draft` — се қабати муҳофизат
// =============================================================================

describe("ҳуҷҷатҳои майдонӣ · ҳолати тасдиқнашуда", () => {
  it("рӯйхати ҳолатҳо ҳеҷ ҳолати тасдиқнашударо надорад", () => {
    for (const forbidden of ["draft", "under_review", "rejected", "superseded", "archived"]) {
      expect(FIELD_DOCUMENT_STATUSES).not.toContain(forbidden);
    }
    expect([...FIELD_DOCUMENT_STATUSES]).toEqual(["issued", "approved"]);
  });

  it("ҳар дархост ҳолати бехатарро ошкоро мефиристад", async () => {
    const stubs = mount();
    await pickProject();

    await waitFor(() => expect(stubs.list).toHaveBeenCalled());
    for (const [params] of stubs.list.mock.calls as [Record<string, unknown>][]) {
      expect(params.status).toBeDefined();
      expect(FIELD_DOCUMENT_STATUSES).toContain(params.status);
    }
  });

  it("интихоби `draft` дар экран УМУМАН нест", async () => {
    mount();
    await pickProject();

    const group = await screen.findByTestId("field-documents-status");
    expect(group.querySelectorAll("button")).toHaveLength(2);
    expect(group).not.toHaveTextContent(translate("tg", "construction.documentStatus.draft"));
  });

  it("сатри `draft`-и баргардондаи сервер дар рӯйхат НАМЕНАМОЯД", async () => {
    // Ҳолати «сервер филтрро надид»: DRF параметри ношиносро хомӯшона
    // мепартояд, бинобар ин ин ҳолат воқеист, на назариявӣ.
    mount({
      documents: [
        makeDocument({ id: "cd-draft", title: "Нақшаи корӣ", status: "draft" }),
        makeDocument({ id: "cd-issued", title: "Нақшаи додашуда", status: "issued" }),
      ],
    });
    await pickProject();

    const list = await screen.findByTestId("field-documents-list");
    await waitFor(() => expect(list).toHaveTextContent("Нақшаи додашуда"));
    expect(list).not.toHaveTextContent("Нақшаи корӣ");
  });

  it("матни ошкор мегӯяд, ки танҳо ҳуҷҷатҳои додашуда нишон дода мешаванд", async () => {
    mount();
    const panel = await screen.findByTestId("field-documents-released");
    expect(panel).toHaveTextContent(t("field.documents.releasedHint"));
  });
});

// =============================================================================
// 2. Боркашӣ
// =============================================================================

describe("ҳуҷҷатҳои майдонӣ · боркашӣ", () => {
  it("истинод аз СЕРВЕР меояд ва пеш аз он ҳеҷ роҳ сохта намешавад", async () => {
    const stubs = mount();
    await pickProject();

    await userEvent.click(
      await screen.findByRole("button", { name: t("field.documents.download") })
    );

    await waitFor(() => expect(stubs.downloadUrl).toHaveBeenCalledWith("cd-1", "rev-1"));

    const link = await screen.findByRole("link", { name: t("field.common.action.open") });
    expect(link).toHaveAttribute("href", "https://files.example/x.pdf");
    expect(screen.getByText(t("field.documents.downloadHint"))).toBeInTheDocument();
  });

  it("ҳуҷҷати бе ревизия тугмаи боркашӣ НАДОРАД", async () => {
    mount({ documents: [makeDocument({ current_revision: null })] });
    await pickProject();

    const list = await screen.findByTestId("field-documents-list");
    await waitFor(() => expect(list).toHaveTextContent(t("field.documents.revisionNone")));
    expect(screen.queryByRole("button", { name: t("field.documents.download") })).toBeNull();
  });
});

// =============================================================================
// 3. Тасдиқи шиносоӣ
// =============================================================================

describe("ҳуҷҷатҳои майдонӣ · тасдиқи шиносоӣ", () => {
  it("тасдиқ бо `expected_version`-и сервер меравад", async () => {
    const stubs = mount();
    await pickProject();

    await userEvent.click(
      await screen.findByRole("button", { name: t("field.documents.acknowledge") })
    );

    await waitFor(() => expect(stubs.acknowledge).toHaveBeenCalledWith("tr-1", 6));
  });

  it("сатри аллакай тасдиқшуда тугма надорад", async () => {
    mount({
      transmittals: [
        makeTransmittal({ status: "acknowledged", acknowledged_at: "2026-08-12T00:00:00Z" }),
      ],
    });
    await pickProject();

    await waitFor(() => {
      expect(screen.getByText(t("field.documents.acknowledged"))).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: t("field.documents.acknowledge") })).toBeNull();
  });

  it("конфликти 409 диалоги ошкор мекушояд, на хатои хом", async () => {
    const stubs = mount();

    // `isFieldConflict` аз рӯи `instanceof ApiClientError` кор мекунад —
    // объекти «ба он монанд» аз санҷиш намегузарад ва тест хатои воқеиро
    // пинҳон мекард. Аз ин рӯ ин ҷо худи синфи ҳақиқӣ истифода мешавад.
    const { ApiClientError } = await import("@buildhub/api-client");
    stubs.acknowledge.mockRejectedValueOnce(
      new ApiClientError(409, {
        code: "stale_version",
        message: "stale",
        request_id: "req-1",
        details: null,
      })
    );

    await pickProject();
    await userEvent.click(
      await screen.findByRole("button", { name: t("field.documents.acknowledge") })
    );

    const banner = await screen.findByTestId("field-documents-conflict");
    expect(banner).toHaveTextContent(t("field.documents.conflict"));
    expect(banner).toHaveTextContent(translate("tg", "field.errors.stale_version"));
  });
});
