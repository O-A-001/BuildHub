// Тестҳои саҳифаи ФЕҲРИСТ (Phase 13).
//
// Чор даъвои асосӣ:
//
//   1. ҳар сатр ба саҳифаи ДОМЕНИ худ истинод медиҳад — на ба саҳифаи дохилии
//      маркази ҳуҷҷат. Ин муҳимтарин даъвои меъмории мавҷ аст: агар рӯзе касе
//      `/documents/{id}` созад, ин тест СУРХ мешавад;
//   2. филтр дархостро иваз мекунад ва саҳифаро ба 1 бармегардонад;
//   3. пагинатсия саҳифаи серверро мефиристад;
//   4. бе `document.register_view` саҳифа гейт мешавад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { callArgs } from "../../../components/__tests__/_harness/stubs";
import RegistryPage from "../../../(protected)/documents/page";
import {
  ALL_DOCUMENT_PERMISSIONS,
  apiError,
  makeDocumentsAuth,
  makeEntry,
  makeKindCatalog,
  paginated,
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
  return renderWithLocale(<RegistryPage />);
}

beforeEach(() => {
  resetNavigation("/documents");
});

afterEach(() => {
  auth.state = null;
});

describe("феҳристи ҳуҷҷат · истинод ба домен", () => {
  it("ҳар сатр ба роҳи ДОМЕН мебарад, на ба саҳифаи дохилии марказ", async () => {
    const list = vi.fn(async () =>
      paginated([
        makeEntry({
          id: "idx-1",
          kind: "construction_document",
          module: "construction",
          object_id: "cd-1",
          url: "/construction/documents/cd-1",
          title: "Нақшаи меъморӣ",
        }),
      ])
    );
    mount({ registry: { kinds: async () => makeKindCatalog(), list } });

    const link = await screen.findByTestId("documents-row-link");
    expect(link).toHaveAttribute("href", "/construction/documents/cd-1");
    // Ҳеҷ истинод ба `/documents/<id>` вуҷуд НАДОРАД — маркази ҳуҷҷат саҳифаи
    // детали худро намесозад.
    expect(link.getAttribute("href")).not.toMatch(/^\/documents\//);
  });

  it("сатри БЕ роҳ истинод намегирад ва матни возеҳ мебарад", async () => {
    mount({
      registry: {
        kinds: async () => makeKindCatalog(),
        list: async () => paginated([makeEntry({ url: "" })]),
      },
    });

    await screen.findByText(t("documents.registry.noLink"));
    expect(screen.queryByTestId("documents-row-link")).toBeNull();
  });

  it("хабари ошкор дар бораи индекс ва набудани саҳифаи детал ҳаст", async () => {
    mount({
      registry: {
        kinds: async () => makeKindCatalog(),
        list: async () => paginated([makeEntry()]),
      },
    });

    const notice = await screen.findByTestId("documents-index-notice");
    expect(notice).toHaveTextContent(t("documents.registry.indexNotice"));
    expect(notice).toHaveTextContent(t("documents.registry.detailsLiveInModule"));
  });
});

describe("феҳристи ҳуҷҷат · филтрҳо", () => {
  it("филтри навъ аз каталоги СЕРВЕР сохта мешавад ва дархостро иваз мекунад", async () => {
    const list = vi.fn(async () => paginated([makeEntry()]));
    mount({ registry: { kinds: async () => makeKindCatalog(), list } });

    await screen.findByTestId("documents-row-link");
    const select = await screen.findByLabelText(t("documents.registry.filter.kind"));
    // Каталог чор навъ дорад + банди «Ҳама».
    expect(select.querySelectorAll("option")).toHaveLength(5);

    await userEvent.selectOptions(select, "supplier_contract");

    await waitFor(() => {
      const last = callArgs(list, list.mock.calls.length - 1)[0] as Record<string, unknown>;
      expect(last.kind).toBe("supplier_contract");
    });
  });

  it("ҳар тағйири филтр саҳифаро ба 1 бармегардонад", async () => {
    const list = vi.fn(async () => paginated([makeEntry()], 200));
    mount({ registry: { kinds: async () => makeKindCatalog(), list } });

    await screen.findByTestId("documents-row-link");

    // Ба саҳифаи дуюм меравем…
    await userEvent.click(screen.getByRole("button", { name: t("documents.common.next") }));
    await waitFor(() => {
      const last = callArgs(list, list.mock.calls.length - 1)[0] as Record<string, unknown>;
      expect(last.page).toBe(2);
    });

    // …ва филтрро иваз мекунем: саҳифа бояд ба 1 баргардад, вагарна корбар
    // рӯйхати «холӣ»-ро мебинад, дар ҳоле ки натиҷа дар саҳифаи якум ҳаст.
    await userEvent.selectOptions(
      screen.getByLabelText(t("documents.registry.filter.module")),
      "properties"
    );
    await waitFor(() => {
      const last = callArgs(list, list.mock.calls.length - 1)[0] as Record<string, unknown>;
      expect(last.page).toBe(1);
      expect(last.module).toBe("properties");
    });
  });

  it("«танҳо махфӣ» ҳамчун булӣ мефиристад ва панел `data-hydrated` дорад", async () => {
    const list = vi.fn(async () => paginated([makeEntry()]));
    const { container } = mount({
      registry: { kinds: async () => makeKindCatalog(), list },
    });

    await screen.findByTestId("documents-row-link");
    // Бе `data-hydrated` тести E2E ба майдони ҳанӯз hydration нашуда менавишт.
    await waitFor(() => {
      expect(container.querySelector("details")).toHaveAttribute("data-hydrated", "true");
    });

    await userEvent.click(screen.getByLabelText(t("documents.registry.filter.confidentialOnly")));
    await waitFor(() => {
      const last = callArgs(list, list.mock.calls.length - 1)[0] as Record<string, unknown>;
      expect(last.is_confidential).toBe(true);
    });
  });

  it("«Филтрҳои фаъол: N» МАТН аст, на танҳо ранг", async () => {
    const list = vi.fn(async () => paginated([makeEntry()]));
    mount({ registry: { kinds: async () => makeKindCatalog(), list } });

    await screen.findByTestId("documents-row-link");
    await userEvent.selectOptions(
      screen.getByLabelText(t("documents.registry.filter.module")),
      "properties"
    );

    await screen.findByText(`${t("documents.common.activeFilters")}: 1`);
  });
});

describe("феҳристи ҳуҷҷат · ҳолатҳои канорӣ", () => {
  it("нокомии каталог саҳифаро НАМЕШИКАНАД — ҷадвал кор мекунад", async () => {
    mount({
      registry: {
        kinds: async () => {
          throw apiError(500, "internal_error");
        },
        list: async () => paginated([makeEntry()]),
      },
    });

    await screen.findByTestId("documents-kinds-error");
    // Ҷадвал ҳамоно ҳаст.
    expect(await screen.findByTestId("documents-row-link")).toBeInTheDocument();
  });

  it("бе иҷозат саҳифа гейт мешавад ва коди лозимиро мегӯяд", async () => {
    const list = vi.fn(async () => paginated([makeEntry()]));
    mount({ registry: { kinds: async () => [], list } }, []);

    await screen.findByText(t("documents.common.forbidden"));
    expect(screen.getByText("document.register_view")).toBeInTheDocument();
    // Ҳеҷ дархост нарафт — гейт ПЕШ аз view кор мекунад.
    expect(list).not.toHaveBeenCalled();
  });
});
