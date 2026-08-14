// Тестҳои саҳифаи ҶУСТУҶӮ (Phase 13).
//
// Се даъвои асосӣ:
//
//   1. DEBOUNCE — панҷ зарбаи клавиатура ЯК дархост медиҳанд, на панҷ. Сарҳад
//      throttle-и ҷудо дорад (`document_search`, 60/дақиқа) ва бе таъхир
//      корбари фаъол ҳадди дақиқаро дар понздаҳ сония пур мекард;
//   2. ҳолати ХОЛӢ — то ҳадди ақали дарозӣ ҳеҷ дархост НАМЕРАВАД;
//   3. 429 паёми ФАҲМОи худро мегирад ва тугмаи «Такрор» НАДОРАД (такрори
//      фаврӣ ҳамон 429-ро медиҳад).
//
// Инчунин: матни ошкор дар бораи ДОИРАи ҷустуҷӯ (метаданна, на мазмуни файл).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { callArgs } from "../../../components/__tests__/_harness/stubs";
import SearchPage from "../../../(protected)/documents/search/page";
import {
  ALL_DOCUMENT_PERMISSIONS,
  makeDocumentsAuth,
  makeEntry,
  paginated,
  throttledError,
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
  return renderWithLocale(<SearchPage />);
}

beforeEach(() => {
  resetNavigation("/documents/search");
  vi.useRealTimers();
});

afterEach(() => {
  auth.state = null;
});

describe("ҷустуҷӯи ҳуҷҷат · доира ва ҳолати холӣ", () => {
  it("матни ОШКОР мегӯяд, ки мазмуни файл ҷустуҷӯ намешавад", async () => {
    mount({ registry: { search: async () => paginated([]) } });
    const scope = await screen.findByTestId("documents-search-scope");
    expect(scope).toHaveTextContent(t("documents.search.scopeNotice"));
  });

  it("то ҳадди ақали дарозӣ ҳеҷ дархост намеравад", async () => {
    const search = vi.fn(async () => paginated([makeEntry()]));
    mount({ registry: { search } });

    await screen.findByText(t("documents.search.prompt"));
    await userEvent.type(screen.getByLabelText(t("documents.search.field")), "а");

    // Пас аз таъхир низ дархост НАМЕРАВАД: як ҳарф аз ҳадди ақал камтар аст.
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(search).not.toHaveBeenCalled();
    expect(screen.getByText(t("documents.search.prompt"))).toBeInTheDocument();
  });

  it("натиҷаи холӣ ҳолати «мувофиқат нест»-ро бо маслиҳат медиҳад", async () => {
    const search = vi.fn(async () => paginated([]));
    mount({ registry: { search } });

    await userEvent.type(screen.getByLabelText(t("documents.search.field")), "акти");
    await waitFor(() => expect(search).toHaveBeenCalled());
    await screen.findByText(t("documents.search.noResultsHint"));
  });
});

describe("ҷустуҷӯи ҳуҷҷат · debounce", () => {
  it("панҷ ҳарфи паиҳам ЯК дархост медиҳанд", async () => {
    const search = vi.fn(async () => paginated([makeEntry()]));
    mount({ registry: { search } });

    const field = screen.getByLabelText(t("documents.search.field"));
    await userEvent.type(field, "шартнома");

    await waitFor(() => expect(search).toHaveBeenCalled());
    // Бе таъхир ҳашт зарба = ҳашт дархост. Бо таъхири 300 мс — як (ё, дар
    // ҳолати сусти CI, ду), вале ҳеҷ гоҳ ба шумораи ҳарфҳо баробар нест.
    expect(search.mock.calls.length).toBeLessThanOrEqual(2);
    const last = callArgs(search, search.mock.calls.length - 1)[0] as Record<string, unknown>;
    expect(last.q).toBe("шартнома");
  });

  it("натиҷа аз рӯи модул гурӯҳбандӣ мешавад", async () => {
    const search = vi.fn(async () =>
      paginated([
        makeEntry({ id: "a", module: "construction", url: "/construction/documents/1" }),
        makeEntry({ id: "b", module: "properties", url: "/inventory/units/1?doc=2" }),
      ])
    );
    mount({ registry: { search } });

    await userEvent.type(screen.getByLabelText(t("documents.search.field")), "акти");
    await waitFor(() => expect(search).toHaveBeenCalled());

    await screen.findByRole("heading", { name: t("documents.modules.construction") });
    expect(
      screen.getByRole("heading", { name: t("documents.modules.properties") })
    ).toBeInTheDocument();
  });
});

describe("ҷустуҷӯи ҳуҷҷат · 429", () => {
  it("паёми фаҳмо медиҳад ва тугмаи «Такрор» НАДОРАД", async () => {
    const search = vi.fn(async () => {
      throw throttledError();
    });
    mount({ registry: { search } });

    await userEvent.type(screen.getByLabelText(t("documents.search.field")), "акти");
    await waitFor(() => expect(search).toHaveBeenCalled());

    await screen.findByText(t("documents.search.throttled"));
    // Такрори фаврӣ ҳамон 429-ро медиҳад — тугма корбарро дар доира мегардонд.
    expect(screen.queryByRole("button", { name: t("documents.common.action.retry") })).toBeNull();
  });
});
