// Тестҳои саҳифаи содирот (`app/(protected)/crm/exports/page.tsx`).
//
// Чор самт:
//   1. ГЕЙТҲО — рӯйхати домен-ҳо маҳз аз `EXPORT_GATES` меояд, ва домени
//      дуиҷозата бе иҷозати ДУЮМ намоён намешавад;
//   2. ФИЛТРҲО — суроғаи саҳифа (`?f.<калид>=`) онҳоро пеш мекунад, ва рӯйхати
//      иҷозатдодашуда аз ХАТОИ СЕРВЕР гирифта мешавад, на аз рӯйхати сахткодшуда;
//   3. БОРГИРИИ ХУСУСӢ — истиноди имзошуда render НАМЕШАВАД ва мӯҳлаташ
//      гузашта умуман пурсида намешавад;
//   4. ҲОЛАТҲО — job-и нотайёр, ноком ва мӯҳлаташ гузашта тугмаи боргирӣ
//      надоранд.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import {
  makeCrmHttp,
  makeExportJob,
  paginated,
  type CrmHttpRoutes,
  type HttpRecorder,
} from "../../../../features/crm/imports/__tests__/_support";
import CrmExportsPage from "../page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

/** Иҷозатҳое, ки ҳамаи шаш доменро мекушоянд. */
const ALL_GATES = [
  "crm_contact.export",
  "crm_lead.export",
  "reservation.export",
  "crm_opportunity.view",
  "crm_activity.view",
  "crm_showing.view",
];

function setup(routes: CrmHttpRoutes, permissions: readonly string[] = ALL_GATES): HttpRecorder {
  const { crm, calls } = makeCrmHttp(routes);
  auth.state = makeAuthState({ client: { crm }, permissions });
  return calls;
}

function baseRoutes(extra: CrmHttpRoutes = {}): CrmHttpRoutes {
  return {
    getList: (path) =>
      path === "/crm/exports/" ? Promise.resolve(paginated([makeExportJob()])) : undefined,
    ...extra,
  };
}

/**
 * `<select>`-и домени ФОРМА.
 *
 * Дар саҳифа ду майдони ҳамном ҳаст (форма ва филтри таърих), бинобар ин
 * ҷустуҷӯ дар дохили худи форма мегузарад — маҳз барои ҳамин форма `aria-label`
 * дорад.
 */
async function findTargetSelect(): Promise<HTMLElement> {
  const form = await screen.findByRole("form", { name: t("crm.imports.export.title") });
  return within(form).getByLabelText(new RegExp(t("crm.imports.export.target")));
}

/** Хатои 400-и сервер бо рӯйхати филтрҳои иҷозатдодашуда. */
function unknownFilterError(): ApiClientError {
  return new ApiClientError(400, {
    code: "validation_error",
    message: "Филтри номаълум барои ин target.",
    details: { field: "filters", unknown: ["bad"], allowed: ["status", "assigned_to"] },
    request_id: "req-1",
  });
}

beforeEach(() => {
  resetNavigation("/crm/exports");
});

afterEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

describe("CrmExportsPage gates", () => {
  it("offers every domain the gates allow", async () => {
    setup(baseRoutes());

    renderWithLocale(<CrmExportsPage />);

    const select = await findTargetSelect();
    expect(
      within(select).getByRole("option", { name: t("crm.imports.export.target.reservations") })
    ).toBeInTheDocument();
  });

  it("hides a two-permission domain when only one code is granted", async () => {
    // `opportunities` ҳам `crm_opportunity.view` ва ҳам `crm_lead.export` мехоҳад.
    setup(baseRoutes(), ["crm_lead.export", "crm_contact.export"]);

    renderWithLocale(<CrmExportsPage />);

    const select = await findTargetSelect();
    expect(
      within(select).queryByRole("option", { name: t("crm.imports.export.target.opportunities") })
    ).toBeNull();
    expect(
      within(select).getByRole("option", { name: t("crm.imports.export.target.leads") })
    ).toBeInTheDocument();
  });

  it("blocks the page without any export gate", async () => {
    setup({}, []);

    renderWithLocale(<CrmExportsPage />);

    expect(await screen.findByText(t("crm.permissions.cannotExport"))).toBeInTheDocument();
  });
});

describe("CrmExportsPage create", () => {
  it("sends the chosen domain, format and filters", async () => {
    const user = userEvent.setup();
    const calls = setup(
      baseRoutes({ post: () => Promise.resolve(makeExportJob({ status: "pending" })) })
    );

    renderWithLocale(<CrmExportsPage />);

    const select = await findTargetSelect();
    await user.selectOptions(select, "contacts");
    await user.click(screen.getByRole("radio", { name: t("crm.imports.export.format.xlsx") }));

    await user.click(screen.getByRole("button", { name: t("crm.imports.export.addFilter") }));
    await user.type(screen.getByLabelText(t("crm.imports.export.filterKey")), "is_active");
    await user.type(screen.getByLabelText(t("crm.imports.export.filterValue")), "true");

    await user.click(screen.getByRole("button", { name: t("crm.imports.export.create") }));

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/crm/exports/");
    expect(calls.post[0]?.body).toEqual({
      target: "contacts",
      format: "xlsx",
      filters: { is_active: "true" },
    });
  });

  it("takes the filters from the page address", async () => {
    resetNavigation("/crm/exports?export=leads&f.status=new&f.assigned_to=u-1&page=2");
    const user = userEvent.setup();
    const calls = setup(
      baseRoutes({ post: () => Promise.resolve(makeExportJob({ status: "pending" })) })
    );

    renderWithLocale(<CrmExportsPage />);

    expect(await screen.findByText(t("crm.imports.export.fromCurrentView"))).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: t("crm.imports.export.create") }));

    await waitFor(() => expect(calls.post).toHaveLength(1));
    // `page` бе префикси `f.` филтр НЕСТ ва набояд ба сервер равад.
    expect(calls.post[0]?.body).toEqual({
      target: "leads",
      format: "csv",
      filters: { status: "new", assigned_to: "u-1" },
    });
  });

  it("shows the allowed filter list the server returned", async () => {
    const user = userEvent.setup();
    setup(baseRoutes({ post: () => Promise.reject(unknownFilterError()) }));

    renderWithLocale(<CrmExportsPage />);

    await user.click(
      await screen.findByRole("button", { name: t("crm.imports.export.addFilter") })
    );
    await user.type(screen.getByLabelText(t("crm.imports.export.filterKey")), "bad");
    await user.click(screen.getByRole("button", { name: t("crm.imports.export.create") }));

    // Рӯйхат аз ҷавоби сервер меояд — дар frontend ҳеҷ рӯйхати сахткодшуда нест.
    expect(
      await screen.findByText(new RegExp(`${t("crm.imports.export.allowedFilters")}.*status`))
    ).toBeInTheDocument();
  });

  it("warns that masked columns depend on a permission", async () => {
    setup(baseRoutes(), ["crm_contact.export", "crm_lead.export"]);

    renderWithLocale(<CrmExportsPage />);

    // Бе `crm_contact.view_sensitive` телефон ва почта ниқоб мешаванд.
    expect(await screen.findByText(t("crm.imports.export.sensitiveHidden"))).toBeInTheDocument();
  });
});

describe("CrmExportsPage download", () => {
  it("asks for a fresh signed url and never renders it", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const calls = setup(
      baseRoutes({
        post: (path) =>
          path === "/crm/exports/exp-1/download-url/"
            ? Promise.resolve({ url: "https://minio.test/export?sig=xyz", expires_in: 300 })
            : undefined,
      })
    );

    renderWithLocale(<CrmExportsPage />);

    await user.click(await screen.findByRole("button", { name: t("crm.imports.export.download") }));

    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    expect(calls.post[0]?.path).toBe("/crm/exports/exp-1/download-url/");
    expect(document.body.innerHTML).not.toContain("sig=xyz");
  });

  it("never asks for a link once the file has expired", async () => {
    const calls = setup(
      baseRoutes({
        getList: (path) =>
          path === "/crm/exports/"
            ? Promise.resolve(
                paginated([makeExportJob({ expires_at: "2020-01-01T00:00:00Z" })])
              )
            : undefined,
      })
    );

    renderWithLocale(<CrmExportsPage />);

    expect(await screen.findByText(t("crm.imports.export.expiredHint"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("crm.imports.export.download") })).toBeNull();
    expect(calls.post).toHaveLength(0);
  });

  it("says the file is not ready yet while the worker runs", async () => {
    setup(
      baseRoutes({
        getList: (path) =>
          path === "/crm/exports/"
            ? Promise.resolve(paginated([makeExportJob({ status: "processing" })]))
            : undefined,
      })
    );

    renderWithLocale(<CrmExportsPage />);

    expect(await screen.findByText(t("crm.imports.export.notReadyHint"))).toBeInTheDocument();
  });

  it("keeps the status filter in the url", async () => {
    const user = userEvent.setup();
    const calls = setup(baseRoutes());

    renderWithLocale(<CrmExportsPage />);
    await screen.findByRole("button", { name: t("crm.imports.export.download") });

    await user.selectOptions(
      screen.getByLabelText(t("crm.imports.export.status")),
      "completed"
    );

    await waitFor(() =>
      expect(calls.getList.at(-1)?.params).toMatchObject({ status: "completed" })
    );
  });
});
