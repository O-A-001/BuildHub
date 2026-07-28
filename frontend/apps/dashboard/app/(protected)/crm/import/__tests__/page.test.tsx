// Тестҳои саҳифаи воридот (`app/(protected)/crm/import/page.tsx`).
//
// Чор самт:
//   1. ҶАРАЁНИ ПУРРА — файл -> пешнамоиш -> харита -> стратегия -> тасдиқ ->
//      пешрафт -> натиҷа, ва ҳар қадам ба роҳи ВОҚЕИИ backend меравад;
//   2. ВАЛИДАТСИЯИ ХАРИТА — бе сутуни шиносоӣ ва бо майдони такрорӣ тугмаи
//      тасдиқ баста мемонад (сервер онҳоро бо 400 рад мекард);
//   3. ОГОҲИҲО — хатари формулаи Excel ва хулосаи дубликат;
//   4. ИҶОЗАТҲО — бе ҳеҷ рамзи воридот саҳифа умуман кушода намешавад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type { CrmImportJob } from "@buildhub/types";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import {
  makeCrmHttp,
  makeImportJob,
  makeImportListItem,
  paginated,
  type CrmHttpRoutes,
  type HttpRecorder,
} from "../../../../features/crm/imports/__tests__/_support";
import CrmImportPage from "../page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const BOTH_IMPORTS = ["crm_contact.import", "crm_lead.import"];

function setup(
  routes: CrmHttpRoutes,
  permissions: readonly string[] = BOTH_IMPORTS
): HttpRecorder {
  const { crm, calls } = makeCrmHttp(routes);
  auth.state = makeAuthState({ client: { crm }, permissions });
  return calls;
}

/** Роҳҳои базавӣ: рӯйхати таърих ҳамеша ҷавоб медиҳад. */
function baseRoutes(extra: CrmHttpRoutes = {}): CrmHttpRoutes {
  return {
    getList: (path) =>
      path === "/crm/imports/" ? Promise.resolve(paginated([makeImportListItem()])) : undefined,
    ...extra,
  };
}

/**
 * Қимати ҳисобкунаки натиҷа аз рӯи номи он.
 *
 * Рақамҳо дар саҳифа такрор мешаванд (ҳам дар ҳисобкунакҳо ва ҳам дар ҷадвали
 * таърих), бинобар ин ҷустуҷӯи «матни 3» ҷавоби чандмаъно медиҳад — қимат маҳз
 * аз ҷуфти `<dt>/<dd>`-и худаш гирифта мешавад.
 */
function counterValue(label: string): string {
  const term = screen.getByText(label);
  const value = term.parentElement?.querySelector("dd");
  if (value === null || value === undefined) throw new Error(`ҳисобкунак ёфт нашуд: ${label}`);
  return value.textContent ?? "";
}

/** Файли CSV-и сохта. */
function csvFile(name = "contacts.csv"): File {
  return new File(["ном,телефон\nКарим,+992900000001\n"], name, { type: "text/csv" });
}

beforeEach(() => {
  resetNavigation("/crm/import");
});

afterEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

describe("CrmImportPage upload", () => {
  it("sends the file as multipart and asks for the preview right away", async () => {
    const user = userEvent.setup();
    const calls = setup(
      baseRoutes({
        upload: () => Promise.resolve(makeImportJob({ status: "uploaded", preview: {} })),
        post: (path) =>
          path === "/crm/imports/imp-1/preview/" ? Promise.resolve(makeImportJob()) : undefined,
      })
    );

    renderWithLocale(<CrmImportPage />);

    await user.click(screen.getByRole("radio", { name: t("crm.imports.target.leads") }));
    await user.upload(screen.getByLabelText(/Файли манбаъ/), csvFile());
    await user.click(screen.getByRole("button", { name: t("crm.imports.uploadFile") }));

    await waitFor(() => expect(calls.upload).toHaveLength(1));
    expect(calls.upload[0]?.path).toBe("/crm/imports/");
    expect(calls.upload[0]?.form?.get("target")).toBe("leads");
    expect(calls.upload[0]?.form?.get("file")).toBeInstanceOf(File);

    // Пешнамоиш худкор пас аз боркунӣ меравад — корбар тугмаи иловагӣ намезанад.
    await waitFor(() => expect(calls.post[0]?.path).toBe("/crm/imports/imp-1/preview/"));
    expect(
      await screen.findByRole("heading", { name: t("crm.imports.preview") })
    ).toBeInTheDocument();
  });

  it("only offers the targets the user may import", async () => {
    setup(baseRoutes(), ["crm_lead.import"]);

    renderWithLocale(<CrmImportPage />);

    expect(
      await screen.findByRole("radio", { name: t("crm.imports.target.leads") })
    ).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: t("crm.imports.target.contacts") })).toBeNull();
  });

  it("blocks the whole page without any import permission", async () => {
    setup({}, []);

    renderWithLocale(<CrmImportPage />);

    expect(await screen.findByText(t("crm.permissions.cannotImport"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("crm.imports.uploadFile") })).toBeNull();
  });
});

/** Job-и `ready`-ро мустақим мекушояд — қадами боркунӣ такрор намешавад. */
async function openReadyJob(
  calls: HttpRecorder,
  user: ReturnType<typeof userEvent.setup>
): Promise<void> {
  await user.click(await screen.findByRole("button", { name: t("crm.imports.openJob") }));
  await waitFor(() => expect(calls.get.some((call) => call.path === "/crm/imports/imp-1/")).toBe(true));
}

describe("CrmImportPage mapping", () => {
  it("seeds the mapping from the server suggestion", async () => {
    const user = userEvent.setup();
    const calls = setup(
      baseRoutes({ get: () => Promise.resolve(makeImportJob()) })
    );

    renderWithLocale(<CrmImportPage />);
    await openReadyJob(calls, user);

    const phone = await screen.findByLabelText("телефон");
    expect(phone).toHaveValue("primary_phone");
    // Сутуне, ки сервер нашинохт, ба «ворид накардан» мемонад.
    expect(screen.getByLabelText("ном")).toHaveValue("");
  });

  it("keeps confirm disabled until an identity column is mapped", async () => {
    const user = userEvent.setup();
    const calls = setup(
      baseRoutes({
        get: () =>
          Promise.resolve(
            makeImportJob({
              preview: {
                headers: ["ном"],
                rows: [{ "ном": "Карим" }],
                suggested_mapping: { columns: {} },
                duplicates: { analyzed: false, reason: "missing_identity_column" },
              },
            })
          ),
      })
    );

    renderWithLocale(<CrmImportPage />);
    await openReadyJob(calls, user);

    expect(await screen.findByText(new RegExp(t("crm.imports.identityRequired")))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("crm.imports.confirm") })).toBeDisabled();
    expect(screen.getByText(t("crm.imports.duplicatesNotAnalyzed"))).toBeInTheDocument();

    // Пас аз интихоби телефон тугма кушода мешавад.
    await user.selectOptions(screen.getByLabelText("ном"), "primary_phone");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: t("crm.imports.confirm") })).toBeEnabled()
    );
  });

  it("refuses a mapping that binds one field to two columns", async () => {
    const user = userEvent.setup();
    const calls = setup(baseRoutes({ get: () => Promise.resolve(makeImportJob()) }));

    renderWithLocale(<CrmImportPage />);
    await openReadyJob(calls, user);

    await user.selectOptions(await screen.findByLabelText("ном"), "primary_phone");

    expect((await screen.findAllByText(t("crm.imports.duplicateField"))).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: t("crm.imports.confirm") })).toBeDisabled();
  });

  it("warns about values Excel would read as a formula", async () => {
    const user = userEvent.setup();
    const calls = setup(
      baseRoutes({
        get: () =>
          Promise.resolve(
            makeImportJob({
              preview: {
                headers: ["телефон", "эзоҳ", "шаҳр"],
                rows: [{ "телефон": "+992900000001", "эзоҳ": "=1+1", "шаҳр": "Душанбе" }],
                suggested_mapping: { columns: { "телефон": "primary_phone" } },
              },
            })
          ),
      })
    );

    renderWithLocale(<CrmImportPage />);
    await openReadyJob(calls, user);

    const note = await screen.findByRole("note");
    expect(within(note).getByText(t("crm.imports.formulaWarning"))).toBeInTheDocument();
    // Ҳам `=` ва ҳам `+` хатарноканд (`_DANGEROUS_PREFIXES`-и backend), вале
    // сутуни бехатар номбар намешавад.
    expect(within(note).getByText("телефон, эзоҳ")).toBeInTheDocument();
  });
});

describe("CrmImportPage confirm", () => {
  it("sends the canonical mapping and the chosen duplicate strategy", async () => {
    const user = userEvent.setup();
    const calls = setup(
      baseRoutes({
        get: () => Promise.resolve(makeImportJob()),
        post: (path) =>
          path === "/crm/imports/imp-1/confirm/"
            ? Promise.resolve(makeImportJob({ status: "processing", progress: 40, processed_rows: 1 }))
            : undefined,
      })
    );

    renderWithLocale(<CrmImportPage />);
    await openReadyJob(calls, user);

    await user.click(
      await screen.findByRole("radio", { name: t("crm.imports.strategy.update_existing") })
    );
    await user.click(screen.getByRole("button", { name: t("crm.imports.confirm") }));

    const dialog = await screen.findByRole("dialog", { hidden: true });
    await user.click(within(dialog).getByRole("button", { name: t("crm.imports.confirm") }));

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/crm/imports/imp-1/confirm/");
    expect(calls.post[0]?.body).toEqual({
      column_mapping: { columns: { "телефон": "primary_phone" }, overwrite: [] },
      duplicate_strategy: "update_existing",
    });

    // Ҳолати нав аз ҷавоби ҳамон дархост меояд — пешрафт фавран намоён аст.
    expect(await screen.findByText(t("crm.imports.progress"))).toBeInTheDocument();
  });

  it("cancels a job that has not started yet", async () => {
    const user = userEvent.setup();
    const calls = setup(
      baseRoutes({
        get: () => Promise.resolve(makeImportJob()),
        post: (path) =>
          path === "/crm/imports/imp-1/cancel/"
            ? Promise.resolve(makeImportJob({ status: "cancelled" }))
            : undefined,
      })
    );

    renderWithLocale(<CrmImportPage />);
    await openReadyJob(calls, user);

    await user.click(await screen.findByRole("button", { name: t("crm.imports.cancelJob") }));
    const dialog = await screen.findByRole("dialog", { hidden: true });
    await user.click(within(dialog).getByRole("button", { name: t("crm.imports.cancelJob") }));

    await waitFor(() => expect(calls.post[0]?.path).toBe("/crm/imports/imp-1/cancel/"));
    expect(await screen.findByText(t("crm.imports.status.cancelled"))).toBeInTheDocument();
  });
});

describe("CrmImportPage result", () => {
  it("shows the counters and downloads the error file", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const finished: CrmImportJob = makeImportJob({
      status: "completed_with_errors",
      created: 5,
      updated: 2,
      skipped: 1,
      failed: 3,
      errors_file: "file-err",
    });
    const calls = setup(
      baseRoutes({
        get: (path) => {
          if (path === "/crm/imports/imp-1/") return Promise.resolve(finished);
          if (path === "/crm/imports/imp-1/errors/") {
            return Promise.resolve({ url: "https://minio.test/errors.csv", expires_in: 300 });
          }
          return undefined;
        },
      })
    );

    renderWithLocale(<CrmImportPage />);
    await openReadyJob(calls, user);

    expect(await screen.findByText(t("crm.imports.status.completed_with_errors"))).toBeInTheDocument();
    expect(counterValue(t("crm.imports.createdRows"))).toBe("5");
    expect(counterValue(t("crm.imports.failedRows"))).toBe("3");

    await user.click(screen.getByRole("button", { name: t("crm.imports.downloadErrors") }));

    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    expect(open.mock.calls[0]?.[0]).toBe("https://minio.test/errors.csv");
  });

  it("says so when the job produced no error file", async () => {
    const user = userEvent.setup();
    const calls = setup(
      baseRoutes({ get: () => Promise.resolve(makeImportJob({ status: "completed" })) })
    );

    renderWithLocale(<CrmImportPage />);
    await openReadyJob(calls, user);

    expect(await screen.findByText(t("crm.imports.noErrorsFile"))).toBeInTheDocument();
  });
});

describe("CrmImportPage history", () => {
  it("keeps the status filter in the url and sends it to the api", async () => {
    const user = userEvent.setup();
    const calls = setup(baseRoutes());

    renderWithLocale(<CrmImportPage />);
    await screen.findByRole("button", { name: t("crm.imports.openJob") });

    const filters = screen.getAllByRole("combobox");
    const statusFilter = filters[0];
    if (statusFilter === undefined) throw new Error("филтри ҳолат ёфт нашуд");
    await user.selectOptions(statusFilter, "processing");

    await waitFor(() =>
      expect(calls.getList.at(-1)?.params).toMatchObject({ status: "processing" })
    );
  });
});
