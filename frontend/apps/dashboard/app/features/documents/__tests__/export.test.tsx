// Тестҳои СОДИРОТи CSV дар саҳифаи феҳрист (Phase 13, W3-A).
//
// Чор даъвои асосӣ:
//
//   1. бе `document.export` тугма УМУМАН вуҷуд надорад — тугмаи ҳамеша
//      403-диҳанда банди «мурда»-и §132 аст;
//   2. содирот ҲАМОН филтрҳои саҳифаро мефиристад (бо номҳои кӯтоҳи
//      `parse_filters`, на `document_date__gte`);
//   3. буридан ошкоро эълон мешавад — ва он гоҳ ҳам, ки сарлавҳаҳо НАРАСИДАНД
//      (`CORS_EXPOSE_HEADERS` дар танзимот нест) ва ягона манбаъ САТРИ
//      ОХИРини худи CSV мебошад;
//   4. `429` паёми ҶУДО мегирад — такрори фаврӣ ҳамон 429-ро медиҳад.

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
  makeDocumentsAuth,
  makeEntry,
  makeExportResult,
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

/** Бе `document.export`, вале бо ҳуқуқи хондани феҳрист. */
const READ_ONLY = ["document.register_view"] as const;

function mount(
  documents: DocumentsClientStub,
  permissions: readonly string[] = ALL_DOCUMENT_PERMISSIONS
) {
  auth.state = makeDocumentsAuth({ permissions, documents });
  return renderWithLocale(<RegistryPage />);
}

function listStub() {
  return { list: async () => paginated([makeEntry()]) };
}

beforeEach(() => {
  resetNavigation("/documents");
});

afterEach(() => {
  auth.state = null;
});

describe("содирот · гейти иҷозат", () => {
  it("бе `document.export` тугма УМУМАН нест", async () => {
    const runExport = vi.fn(async () => makeExportResult());
    mount({ registry: { ...listStub(), export: runExport } }, READ_ONLY);

    await screen.findByTestId("documents-row-link");
    expect(screen.queryByTestId("documents-export-button")).toBeNull();
    expect(screen.queryByTestId("documents-export")).toBeNull();
    expect(runExport).not.toHaveBeenCalled();
  });

  it("бо иҷозат тугма ҳаст ва огоҳии ҲАДДИ САТР ҳамеша намоён аст", async () => {
    mount({ registry: { ...listStub(), export: async () => makeExportResult() } });

    await screen.findByTestId("documents-export-button");
    // Огоҳии ПЕШАКӢ — корбар набояд буриданро пас аз кушодани Excel кашф кунад.
    expect(screen.getByText(t("documents.export.limitNotice"))).toBeInTheDocument();
  });
});

describe("содирот · филтрҳо", () => {
  it("ҳамон филтрҳои саҳифа бо номҳои КӮТОҲ мераванд", async () => {
    const runExport = vi.fn(async () => makeExportResult());
    mount({ registry: { ...listStub(), export: runExport } });

    await screen.findByTestId("documents-row-link");
    await userEvent.selectOptions(
      screen.getByLabelText(t("documents.registry.filter.module")),
      "properties"
    );
    await userEvent.click(screen.getByLabelText(t("documents.registry.filter.confidentialOnly")));

    await userEvent.click(screen.getByTestId("documents-export-button"));
    await waitFor(() => expect(runExport).toHaveBeenCalled());

    const params = callArgs(runExport, runExport.mock.calls.length - 1)[0] as Record<
      string,
      unknown
    >;
    expect(params.module).toBe("properties");
    expect(params.is_confidential).toBe(true);
    // `parse_filters` ҳарду навиштро мефаҳмад, вале мизоҷ ЯКеро мефиристад.
    expect(params).not.toHaveProperty("document_date__gte");
  });
});

describe("содирот · буридан", () => {
  it("буридан огоҳии ошкор мегирад, на «ҳамааш содир шуд»", async () => {
    mount({
      registry: { ...listStub(), export: async () => makeExportResult({ truncated: true }) },
    });

    await userEvent.click(await screen.findByTestId("documents-export-button"));

    const banner = await screen.findByTestId("documents-export-truncated");
    expect(banner).toHaveTextContent(t("documents.export.truncatedWarning"));
    expect(banner).toHaveTextContent(t("documents.export.truncatedHint"));
    // Хабари «омода шуд» дар ҳолати буридан НАМЕБАРОЯД.
    expect(screen.queryByTestId("documents-export-ready")).toBeNull();
  });

  it("бе сарлавҳаҳо (cross-origin) маркери CSV ҳамоно буриданро эълон мекунад", async () => {
    // `CORS_EXPOSE_HEADERS` дар танзимот нест — `X-Export-*` ба JS намерасад.
    // Ягона манбаъ сатри охирини худи файл аст, ва он КОФИСТ.
    mount({
      registry: {
        ...listStub(),
        export: async () => makeExportResult({ truncated: true, headersVisible: false }),
      },
    });

    await userEvent.click(await screen.findByTestId("documents-export-button"));

    const banner = await screen.findByTestId("documents-export-truncated");
    expect(banner).toHaveTextContent(t("documents.export.truncatedWarning"));
    // Рақамҳо аз ХУДИ маркер меоянд — ва матн инро ошкоро мегӯяд.
    expect(banner).toHaveTextContent("1");
    expect(banner).toHaveTextContent("5");
    expect(screen.getByTestId("documents-export-no-headers")).toHaveTextContent(
      t("documents.export.headersUnavailable")
    );
  });

  it("файли ПУРРА тасдиқи оддӣ мегирад ва ҳеҷ огоҳӣ надорад", async () => {
    mount({ registry: { ...listStub(), export: async () => makeExportResult() } });

    await userEvent.click(await screen.findByTestId("documents-export-button"));

    await screen.findByTestId("documents-export-ready");
    expect(screen.queryByTestId("documents-export-truncated")).toBeNull();
    expect(screen.queryByTestId("documents-export-no-headers")).toBeNull();
  });
});

describe("содирот · 429", () => {
  it("паёми ҶУДОи throttle мегирад, на «хато рух дод»", async () => {
    mount({
      registry: {
        ...listStub(),
        export: async () => {
          throw throttledError();
        },
      },
    });

    await userEvent.click(await screen.findByTestId("documents-export-button"));

    const banner = await screen.findByTestId("documents-export-error");
    expect(banner).toHaveTextContent(t("documents.export.throttled"));
    expect(banner).not.toHaveTextContent(t("documents.export.failed"));
  });
});
