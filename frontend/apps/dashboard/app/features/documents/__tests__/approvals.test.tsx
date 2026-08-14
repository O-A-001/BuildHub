// Тестҳои саҳифаи САБАДи тасдиқ (Phase 13).
//
// Чор даъвои асосӣ:
//
//   1. банди ДЕЛЕГАТӢ «аз номи кӣ»-ро НИШОН медиҳад — ин муҳимтарин фарқи
//      сабад аст ва бе он корбар намедонад, ки ба ҷои каси дигар имзо мегузорад;
//   2. §132: набудани амал → ИСТИНОД ба саҳифаи домен, на тугмаи қалбакӣ;
//   3. навъе, ки рад НАДОРАД (`project_contract`), тугмаи «Рад» намегирад;
//   4. `expected_version` ТАНҲО он ҷо меравад, ки навъ онро талаб мекунад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { callArgs } from "../../../components/__tests__/_harness/stubs";
import ApprovalsPage from "../../../(protected)/documents/approvals/page";
import {
  ALL_DOCUMENT_PERMISSIONS,
  makeDocumentsAuth,
  makeInbox,
  makeInboxItem,
  type DocumentsClientStub,
} from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function mount(
  documents: DocumentsClientStub,
  permissions: readonly string[] = ALL_DOCUMENT_PERMISSIONS
) {
  auth.state = makeDocumentsAuth({ permissions, documents });
  return renderWithLocale(<ApprovalsPage />);
}

beforeEach(() => {
  resetNavigation("/documents/approvals");
});

afterEach(() => {
  auth.state = null;
});

describe("сабади тасдиқ · делегатсия", () => {
  it("банди делегатӣ «аз номи кӣ»-ро нишон медиҳад", async () => {
    mount({
      approvals: {
        inbox: async () =>
          makeInbox([
            makeInboxItem({
              on_behalf_of: {
                membership_id: "m-9",
                user_id: "u-9",
                display_name: "Далер Назаров",
              },
            }),
          ]),
      },
    });

    const cell = await screen.findByText(
      `${t("documents.approvals.onBehalfOf")}: Далер Назаров`
    );
    expect(cell).toHaveAttribute("data-delegated", "1");
  });

  it("банди ХУДӢ матни ошкори «супориши худи шумо»-ро мегирад", async () => {
    mount({ approvals: { inbox: async () => makeInbox([makeInboxItem({ on_behalf_of: null })]) } });

    const cell = await screen.findByText(t("documents.approvals.own"));
    expect(cell).toHaveAttribute("data-delegated", "0");
  });
});

describe("сабади тасдиқ · §132 — банди мурда манъ аст", () => {
  it("бе иҷозати қарор ТАНҲО истинод ва матни возеҳ мемонад", async () => {
    mount({
      approvals: {
        inbox: async () =>
          makeInbox([
            makeInboxItem({
              can_decide: false,
              available_decisions: [],
              decision_endpoint: null,
            }),
          ]),
      },
    });

    const link = await screen.findByTestId("documents-approval-link");
    expect(link).toHaveAttribute("href", "/procurement/requests/doc-1");
    expect(screen.getByText(t("documents.approvals.noAction"))).toBeInTheDocument();
    // Тугмаи қалбакии «Тасдиқ», ки ҳамеша 403 медод, вуҷуд НАДОРАД.
    expect(screen.queryByRole("button", { name: t("documents.approvals.approve") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("documents.approvals.reject") })).toBeNull();
  });

  it("навъи бе РАД тугмаи «Рад» намегирад ва сабабро мегӯяд", async () => {
    // `project_contract` дар домени молия функсияи `reject` НАДОРАД — backend
    // барои он `available_decisions=["approved"]` медиҳад.
    mount({
      approvals: {
        inbox: async () =>
          makeInbox([
            makeInboxItem({
              kind: "project_contract",
              module: "finance",
              can_decide: true,
              available_decisions: ["approved"],
            }),
          ]),
      },
    });

    await screen.findByRole("button", { name: t("documents.approvals.approve") });
    expect(screen.queryByRole("button", { name: t("documents.approvals.reject") })).toBeNull();
    expect(screen.getByText(t("documents.approvals.rejectUnavailable"))).toBeInTheDocument();
  });
});

describe("сабади тасдиқ · қарор", () => {
  it("тасдиқ БЕ `expected_version` меравад, агар навъ онро талаб накунад", async () => {
    const decide = vi.fn(async () => ({}));
    mount({
      approvals: {
        inbox: async () => makeInbox([makeInboxItem({ needs_expected_version: false })]),
        decide,
      },
    });

    await userEvent.click(
      await screen.findByRole("button", { name: t("documents.approvals.approve") })
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("documents.approvals.approve") })
    );

    await waitFor(() => expect(decide).toHaveBeenCalled());
    const args = callArgs(decide);
    expect(args[0]).toBe("purchase_request");
    expect(args[1]).toBe("doc-1");
    const body = args[2] as Record<string, unknown>;
    expect(body.decision).toBe("approved");
    expect(body).not.toHaveProperty("expected_version");
  });

  it("`construction_document` version-и сатрро мефиристад", async () => {
    const decide = vi.fn(async () => ({}));
    mount({
      approvals: {
        inbox: async () =>
          makeInbox([
            makeInboxItem({
              kind: "construction_document",
              module: "construction",
              needs_expected_version: true,
              row_version: 11,
              url: "/construction/documents/doc-1",
            }),
          ]),
        decide,
      },
    });

    await userEvent.click(
      await screen.findByRole("button", { name: t("documents.approvals.approve") })
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("documents.approvals.approve") })
    );

    await waitFor(() => expect(decide).toHaveBeenCalled());
    const body = callArgs(decide)[2] as Record<string, unknown>;
    expect(body.expected_version).toBe(11);
  });

  it("рад БЕ сабаб қабул намешавад", async () => {
    const decide = vi.fn(async () => ({}));
    mount({ approvals: { inbox: async () => makeInbox([makeInboxItem()]), decide } });

    await userEvent.click(
      await screen.findByRole("button", { name: t("documents.approvals.reject") })
    );
    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: t("documents.approvals.reject") });
    expect(confirm).toBeDisabled();
    expect(
      within(dialog).getByText(t("documents.approvals.decideReasonRequired"))
    ).toBeInTheDocument();
    expect(decide).not.toHaveBeenCalled();
  });
});

describe("сабади тасдиқ · ҳолати холӣ ва гейт", () => {
  it("сабади холӣ матни ошкор мегирад", async () => {
    mount({ approvals: { inbox: async () => makeInbox([]) } });
    await screen.findByText(t("documents.approvals.empty"));
  });

  it("бе `approval.inbox_view` саҳифа гейт мешавад", async () => {
    const inbox = vi.fn(async () => makeInbox([]));
    mount({ approvals: { inbox } }, []);

    await screen.findByText(t("documents.common.forbidden"));
    expect(screen.getByText("approval.inbox_view")).toBeInTheDocument();
    expect(inbox).not.toHaveBeenCalled();
  });
});

// =============================================================================
// Филтри навъ — `GET /documents/approval-kinds/` (W3-A)
// =============================================================================

describe("сабади тасдиқ · филтри навъ аз реестри расмӣ", () => {
  it("рӯйхат аз КАТАЛОГ пур мешавад, на аз бандҳои ҷавоб", async () => {
    // Даъвои асосӣ: навъе, ки ҲОЗИР як банд ҳам надорад, ҳамоно дар филтр
    // ҳаст. То W3-A рӯйхат аз худи `items` сохта мешуд ва пас аз татбиқи
    // филтр ба ЯК банд танг мешуд — филтр худашро мехӯрд.
    mount({
      approvals: {
        inbox: async () => makeInbox([makeInboxItem({ kind: "purchase_request" })]),
      },
    });

    const select = await screen.findByLabelText(t("documents.approvals.filter.kind"));
    const options = [...select.querySelectorAll("option")].map((node) => node.value);
    // Каталоги санҷишӣ чор навъ дорад, вале яке `can_view: false` аст.
    expect(options).toContain("purchase_request");
    expect(options).toContain("construction_document");
    expect(options).toContain("customer_contract");
  });

  it("навъи `can_view: false` ба филтр НАМЕАФТАД", async () => {
    // Интихоби он ҳамеша рӯйхати холӣ медод ва корбар инро камбудӣ мешумурд.
    mount({ approvals: { inbox: async () => makeInbox([makeInboxItem()]) } });

    const select = await screen.findByLabelText(t("documents.approvals.filter.kind"));
    const options = [...select.querySelectorAll("option")].map((node) => node.value);
    expect(options).not.toContain("vendor_invoice");
  });

  it("интихоби навъ ба дархости сабад меафтад", async () => {
    const inbox = vi.fn(async () => makeInbox([makeInboxItem()]));
    mount({ approvals: { inbox } });

    await screen.findByLabelText(t("documents.approvals.filter.kind"));
    await userEvent.selectOptions(
      screen.getByLabelText(t("documents.approvals.filter.kind")),
      "construction_document"
    );

    await waitFor(() => {
      const last = callArgs(inbox, inbox.mock.calls.length - 1)[0] as Record<string, unknown>;
      expect(last.kind).toBe("construction_document");
    });
  });
});
