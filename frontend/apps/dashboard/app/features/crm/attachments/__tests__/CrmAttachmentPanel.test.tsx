// Тестҳои панели замимаҳо.
//
// Се самти асосӣ:
//   1. ҚАРОРДОДИ ШАБАКА — филтри рӯйхат аз пайванд сохта мешавад, ва ҳар амал
//      ба роҳи ВОҚЕӢ бо `expected_version` меравад (API-и ҳақиқӣ болои `CrmHttp`-и
//      сохта кор мекунад);
//   2. МАҲДУДКУНИИ ИҶОЗАТҲО — боркунӣ, боркашӣ ва бойгонӣ ҳар кадом рамзи худро
//      мехоҳанд;
//   3. БЕХАТАРӢ — URL-и имзошуда ҳеҷ гоҳ render намешавад ва истиноди
//      мӯҳлаташ гузашта такрор кушода намешавад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type { CrmAttachment, Paginated } from "@buildhub/types";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import {
  makeAttachment,
  makeCrmHttp,
  paginated,
  type CrmHttpRoutes,
  type HttpRecorder,
} from "../../imports/__tests__/_support";
import { CrmAttachmentPanel } from "../CrmAttachmentPanel";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const ALL_PERMISSIONS = [
  "crm_attachment.view",
  "crm_attachment.upload",
  "crm_attachment.download",
  "crm_attachment.archive",
];

/** Панелро бо маҷмӯи додашудаи роҳҳо ва иҷозатҳо месозад. */
function setup(
  routes: CrmHttpRoutes,
  permissions: readonly string[] = ALL_PERMISSIONS
): HttpRecorder {
  const { crm, calls } = makeCrmHttp(routes);
  auth.state = makeAuthState({ client: { crm }, permissions });
  return calls;
}

/** Рӯйхати як сатра. */
function listOf(...rows: CrmAttachment[]): () => Promise<Paginated<CrmAttachment>> {
  return () => Promise.resolve(paginated(rows));
}

beforeEach(() => {
  resetNavigation("/crm/contacts/c-1");
});

afterEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

describe("CrmAttachmentPanel list", () => {
  it("builds the list filter from the link and shows the rows", async () => {
    const calls = setup({ getList: listOf(makeAttachment()) });

    renderWithLocale(<CrmAttachmentPanel target={{ contact: "c-1" }} />);

    expect(await screen.findByText("passport.pdf")).toBeInTheDocument();
    const [first] = calls.getList;
    expect(first?.path).toBe("/crm/attachments/");
    expect(first?.params).toMatchObject({ contact: "c-1", page: 1 });
    // Бе интихоби корбар сатрҳои бойгонишуда пурсида намешаванд.
    expect(first?.params?.include_archived).toBeUndefined();
  });

  it("uses the reservation query name for a reservation link", async () => {
    const calls = setup({ getList: listOf() });

    renderWithLocale(<CrmAttachmentPanel target={{ reservation_id: "r-9" }} />);

    await waitFor(() => expect(calls.getList.length).toBeGreaterThan(0));
    // `reservation_id`-и модел дар query `reservation` ном дорад.
    expect(calls.getList[0]?.params).toMatchObject({ reservation: "r-9" });
  });

  it("refuses to list anything when no link was given", async () => {
    const calls = setup({});

    renderWithLocale(<CrmAttachmentPanel target={{}} />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    // Филтри холӣ маънои «ҳамаи замимаҳои ширкат»-ро медод — дархост набояд равад.
    expect(calls.getList).toHaveLength(0);
  });

  it("marks a confidential and an archived attachment", async () => {
    setup({
      getList: listOf(
        makeAttachment({ id: "a-1", is_confidential: true }),
        makeAttachment({ id: "a-2", original_filename: "old.pdf", archived_at: "2026-07-02T00:00:00Z" })
      ),
    });

    renderWithLocale(<CrmAttachmentPanel target={{ contact: "c-1" }} />);

    expect(await screen.findByText(t("crm.files.confidential"))).toBeInTheDocument();
    expect(screen.getByText(t("crm.files.archived"))).toBeInTheDocument();
  });

  it("asks the server for archived rows once the toggle is on", async () => {
    const user = userEvent.setup();
    const calls = setup({ getList: listOf(makeAttachment()) });

    renderWithLocale(<CrmAttachmentPanel target={{ contact: "c-1" }} />);
    await screen.findByText("passport.pdf");

    await user.click(screen.getByRole("checkbox", { name: t("crm.files.includeArchived") }));

    await waitFor(() =>
      expect(calls.getList.at(-1)?.params).toMatchObject({ include_archived: true })
    );
  });
});

describe("CrmAttachmentPanel download", () => {
  it("opens the signed url without ever rendering it", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const calls = setup({
      getList: listOf(makeAttachment()),
      post: () => Promise.resolve({ url: "https://minio.test/signed?sig=abc", expires_in: 300 }),
    });

    renderWithLocale(<CrmAttachmentPanel target={{ contact: "c-1" }} />);
    await screen.findByText("passport.pdf");

    await user.click(screen.getByRole("button", { name: t("crm.files.download") }));

    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    expect(open.mock.calls[0]?.[0]).toBe("https://minio.test/signed?sig=abc");
    expect(calls.post[0]?.path).toBe("/crm/attachments/att-1/download-url/");
    // Истиноди имзошуда набояд дар DOM монад.
    expect(document.body.innerHTML).not.toContain("sig=abc");
  });

  it("refuses to reopen a link whose signature has expired", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    setup({
      getList: listOf(makeAttachment()),
      // Имзо ҳамон лаҳза кӯҳна мешавад.
      post: () => Promise.resolve({ url: "https://minio.test/signed", expires_in: 0 }),
    });

    renderWithLocale(<CrmAttachmentPanel target={{ contact: "c-1" }} />);
    await screen.findByText("passport.pdf");

    await user.click(screen.getByRole("button", { name: t("crm.files.download") }));
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));

    await user.click(await screen.findByRole("button", { name: t("crm.common.open") }));

    expect(await screen.findByText(new RegExp(t("crm.files.linkExpired")))).toBeInTheDocument();
    // Даъвати дуюм рух надод — истиноди кӯҳна 403 медод.
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("hides the download button without the download permission", async () => {
    setup({ getList: listOf(makeAttachment()) }, ["crm_attachment.view"]);

    renderWithLocale(<CrmAttachmentPanel target={{ contact: "c-1" }} />);
    await screen.findByText("passport.pdf");

    expect(screen.queryByRole("button", { name: t("crm.files.download") })).toBeNull();
    expect(screen.getByText(t("crm.permissions.cannotUpload"))).toBeInTheDocument();
  });
});

describe("CrmAttachmentPanel archive", () => {
  it("archives with the row version the server returned", async () => {
    const user = userEvent.setup();
    const calls = setup({
      getList: listOf(makeAttachment({ row_version: 7 })),
      post: () => Promise.resolve(makeAttachment({ row_version: 8, archived_at: "2026-07-05T00:00:00Z" })),
    });

    renderWithLocale(<CrmAttachmentPanel target={{ contact: "c-1" }} />);
    await screen.findByText("passport.pdf");

    await user.click(screen.getByRole("button", { name: t("crm.files.archive") }));
    const dialog = await screen.findByRole("dialog", { hidden: true });
    await user.click(within(dialog).getByRole("button", { name: t("crm.files.archive") }));

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/crm/attachments/att-1/archive/");
    // Optimistic locking: версия аз ҷавоби охирини сервер меояд, на аз ҳисоб.
    expect(calls.post[0]?.body).toEqual({ expected_version: 7 });

    // Сатр дар ҷои худ нав мешавад — дархости такрории рӯйхат лозим нест.
    expect(await screen.findByText(t("crm.files.archived"))).toBeInTheDocument();
  });

  it("offers restore for an archived row", async () => {
    const user = userEvent.setup();
    const calls = setup({
      getList: listOf(makeAttachment({ archived_at: "2026-07-02T00:00:00Z" })),
      post: () => Promise.resolve(makeAttachment({ row_version: 4 })),
    });

    renderWithLocale(<CrmAttachmentPanel target={{ contact: "c-1" }} />);
    await screen.findByText("passport.pdf");

    await user.click(screen.getByRole("button", { name: t("crm.files.restore") }));
    const dialog = await screen.findByRole("dialog", { hidden: true });
    await user.click(within(dialog).getByRole("button", { name: t("crm.files.restore") }));

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/crm/attachments/att-1/restore/");
  });

  it("hides archive controls without the archive permission", async () => {
    setup({ getList: listOf(makeAttachment()) }, ["crm_attachment.view", "crm_attachment.download"]);

    renderWithLocale(<CrmAttachmentPanel target={{ contact: "c-1" }} />);
    await screen.findByText("passport.pdf");

    expect(screen.queryByRole("button", { name: t("crm.files.archive") })).toBeNull();
  });
});

describe("CrmAttachmentPanel permissions", () => {
  it("shows the guard instead of the panel without the view permission", async () => {
    setup({}, []);

    renderWithLocale(<CrmAttachmentPanel target={{ contact: "c-1" }} />);

    expect(await screen.findByText(t("crm.permissions.deniedTitle"))).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows the uploader for a user who may upload", async () => {
    setup({ getList: listOf() });

    renderWithLocale(<CrmAttachmentPanel target={{ contact: "c-1" }} />);

    expect(await screen.findByText(t("crm.files.upload"))).toBeInTheDocument();
    // Навъи замима аз i18n меояд, на ҳамчун коди хом.
    expect(screen.getByRole("option", { name: t("crm.files.type.photo") })).toBeInTheDocument();
  });
});
