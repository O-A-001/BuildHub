// Саҳифаи идоракунии офисҳо (Phase 4.13).
//
// Чиро маҳз ин файл мебандад:
//
// 1. **Иҷозатҳо ҷудоанд.** Дидан ≠ таҳрир ≠ нашр; тугмаи иҷозатнадошта
//    УМУМАН render намешавад.
// 2. **Ҳар mutation `expected_version` мефиристад** — 409 огоҳии ошкоро
//    медиҳад, на бознависии хомӯшона.
// 3. **Ҳолати нашр тавассути PATCH ҳаракат намекунад** — танҳо
//    `publish`/`unpublish`.
// 4. **Монеаҳои нашр ҳамчун МАТН нишон дода мешаванд**, на ҳамчун рамзи
//    техникии backend.
// 5. **Тартиб рӯйхати ПУРРАро мефиристад** — қисман backend-ро мешиканад.

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@buildhub/api-client";
import type { OfficeDto } from "@buildhub/api-client/src/office-settings";
import type { AuthState } from "@buildhub/auth";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState } from "../../../components/__tests__/_harness/stubs";
import { OfficeSettingsPage } from "../OfficeSettingsPage";
import { resolveT } from "../messages";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = resolveT("tg");

const VIEW = ["public_site.view"];
const MANAGE = [...VIEW, "public_site.manage"];
const FULL = [...MANAGE, "public_site.publish"];

function makeOffice(overrides: Partial<OfficeDto> = {}): OfficeDto {
  return {
    public_id: "33333333-3333-4333-8333-333333333333",
    name: "Офиси Душанбе",
    office_type: "head",
    address: "к. Рӯдакӣ 55",
    city: "Душанбе",
    district: "",
    region: "",
    country: "Тоҷикистон",
    postal_code: "",
    latitude: "38.560000",
    longitude: "68.787000",
    phones: ["+992900000000"],
    emails: ["info@example.tj"],
    working_hours: [{ day: 0, is_closed: false, opens: "09:00", closes: "18:00" }],
    display_order: 0,
    is_primary: true,
    publication_status: "draft",
    is_public: false,
    published_at: null,
    row_version: 3,
    translations: {},
    publish_blockers: ["default_locale_title_required"],
    show_map: true,
    show_phones: true,
    show_emails: true,
    show_working_hours: true,
    ...overrides,
  };
}

interface ApiStub {
  list: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
  setTranslations: ReturnType<typeof vi.fn>;
  reorder: ReturnType<typeof vi.fn>;
  publish: ReturnType<typeof vi.fn>;
  unpublish: ReturnType<typeof vi.fn>;
}

function setAuth(offices: OfficeDto[] = [makeOffice()], permissions = FULL): ApiStub {
  const api: ApiStub = {
    list: vi.fn().mockResolvedValue({ count: offices.length, results: offices }),
    create: vi.fn().mockResolvedValue(offices[0] ?? makeOffice()),
    update: vi.fn().mockResolvedValue(offices[0] ?? makeOffice()),
    remove: vi.fn().mockResolvedValue(undefined),
    setTranslations: vi.fn().mockResolvedValue(offices[0] ?? makeOffice()),
    reorder: vi.fn().mockResolvedValue({ count: offices.length, results: offices }),
    publish: vi.fn().mockResolvedValue(offices[0] ?? makeOffice()),
    unpublish: vi.fn().mockResolvedValue(offices[0] ?? makeOffice()),
  };
  auth.state = makeAuthState({
    client: { publicSite: { offices: api } } as never,
    permissions,
  });
  return api;
}

afterEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

/**
 * Аргументҳои даъвати № `index` — бо санҷиши ошкоро.
 *
 * `mock.calls[i]` дар `noUncheckedIndexedAccess` навъи `| undefined` дорад, ва
 * `!`-и хомӯшона хатои воқеиро («даъват умуман нашуд») ба `TypeError`-и
 * номафҳум табдил медод.
 */
function argsOf(fn: ReturnType<typeof vi.fn>, index = 0): unknown[] {
  const found = fn.mock.calls[index];
  if (!found) throw new Error(`даъвати №${index} рух надод`);
  return found as unknown[];
}

/** Тартиби даъват — барои санҷиши «аввал офис, баъд тарҷума». */
function orderOf(fn: ReturnType<typeof vi.fn>, index = 0): number {
  const value = fn.mock.invocationCallOrder[index];
  if (value === undefined) throw new Error(`даъвати №${index} рух надод`);
  return value;
}

describe("permissions", () => {
  it("refuses to render anything without the view permission", () => {
    setAuth([makeOffice()], []);
    renderWithLocale(<OfficeSettingsPage />);
    expect(screen.getByText(t("officeSettings.deniedTitle"))).toBeInTheDocument();
  });

  it("shows the list but no edit button for a view-only member", async () => {
    setAuth([makeOffice()], VIEW);
    renderWithLocale(<OfficeSettingsPage />);
    expect(await screen.findByText("Офиси Душанбе")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("officeSettings.action.edit") }),
    ).not.toBeInTheDocument();
  });

  it("hides the publish button from a member without the publish permission", async () => {
    setAuth([makeOffice()], MANAGE);
    renderWithLocale(<OfficeSettingsPage />);
    await screen.findByText("Офиси Душанбе");
    expect(
      screen.queryByRole("button", { name: t("officeSettings.action.publish") }),
    ).not.toBeInTheDocument();
  });

  it("shows the publish button to a member who may publish", async () => {
    setAuth();
    renderWithLocale(<OfficeSettingsPage />);
    expect(
      await screen.findByRole("button", { name: t("officeSettings.action.publish") }),
    ).toBeInTheDocument();
  });
});

describe("list rendering", () => {
  it("shows an explicit empty state instead of a blank page", async () => {
    setAuth([]);
    renderWithLocale(<OfficeSettingsPage />);
    expect(await screen.findByText(t("officeSettings.empty"))).toBeInTheDocument();
  });

  it("translates the publication status instead of showing the raw token", async () => {
    setAuth();
    renderWithLocale(<OfficeSettingsPage />);
    expect(await screen.findByText(t("officeSettings.status.draft"))).toBeInTheDocument();
    expect(screen.queryByText("draft")).not.toBeInTheDocument();
  });

  it("translates every publish blocker code into a sentence", async () => {
    setAuth();
    renderWithLocale(<OfficeSettingsPage />);
    expect(
      await screen.findByText(t("officeSettings.blocker.default_locale_title_required")),
    ).toBeInTheDocument();
    expect(screen.queryByText("default_locale_title_required")).not.toBeInTheDocument();
  });

  it("translates the office type instead of showing the enum value", async () => {
    setAuth();
    renderWithLocale(<OfficeSettingsPage />);
    expect(await screen.findByText(t("public.contact.officeType.head"))).toBeInTheDocument();
  });

  it("marks the primary office", async () => {
    setAuth();
    renderWithLocale(<OfficeSettingsPage />);
    expect(await screen.findByText(t("officeSettings.primaryBadge"))).toBeInTheDocument();
  });
});

describe("publication", () => {
  it("publishes with the current row_version", async () => {
    const api = setAuth();
    const user = userEvent.setup();
    renderWithLocale(<OfficeSettingsPage />);

    await user.click(await screen.findByRole("button", { name: t("officeSettings.action.publish") }));

    await waitFor(() => expect(api.publish).toHaveBeenCalled());
    expect(api.publish).toHaveBeenCalledWith("33333333-3333-4333-8333-333333333333", 3);
  });

  it("unpublishes a published office instead of publishing it again", async () => {
    const api = setAuth([makeOffice({ publication_status: "published", is_public: true })]);
    const user = userEvent.setup();
    renderWithLocale(<OfficeSettingsPage />);

    await user.click(
      await screen.findByRole("button", { name: t("officeSettings.action.unpublish") }),
    );

    await waitFor(() => expect(api.unpublish).toHaveBeenCalled());
    expect(api.publish).not.toHaveBeenCalled();
  });

  it("surfaces a stale-version conflict instead of silently overwriting", async () => {
    const api = setAuth();
    api.publish.mockRejectedValue(
      new ApiClientError(409, {
        code: "stale_version",
        message: "stale",
        details: null,
        request_id: "r",
      }),
    );
    const user = userEvent.setup();
    renderWithLocale(<OfficeSettingsPage />);

    await user.click(await screen.findByRole("button", { name: t("officeSettings.action.publish") }));

    expect(await screen.findByRole("alert")).toHaveTextContent(t("officeSettings.error.stale"));
  });
});

describe("editing", () => {
  it("sends no publication field in the update body", async () => {
    const api = setAuth();
    const user = userEvent.setup();
    renderWithLocale(<OfficeSettingsPage />);

    await user.click(await screen.findByRole("button", { name: t("officeSettings.action.edit") }));
    await user.click(screen.getByRole("button", { name: t("officeSettings.action.save") }));

    await waitFor(() => expect(api.update).toHaveBeenCalled());
    const body = argsOf(api.update)[1] as Record<string, unknown>;
    expect(body).not.toHaveProperty("publication_status");
    expect(body).not.toHaveProperty("is_public");
  });

  it("sends the row_version of the edited office", async () => {
    const api = setAuth();
    const user = userEvent.setup();
    renderWithLocale(<OfficeSettingsPage />);

    await user.click(await screen.findByRole("button", { name: t("officeSettings.action.edit") }));
    await user.click(screen.getByRole("button", { name: t("officeSettings.action.save") }));

    await waitFor(() => expect(api.update).toHaveBeenCalled());
    expect(argsOf(api.update)[2]).toBe(3);
  });

  it("splits the multi-line phone field into an array", async () => {
    const api = setAuth();
    const user = userEvent.setup();
    renderWithLocale(<OfficeSettingsPage />);

    await user.click(await screen.findByRole("button", { name: t("officeSettings.action.edit") }));
    const phones = screen.getByLabelText(t("officeSettings.field.phones"));
    await user.clear(phones);
    await user.type(phones, "+992900000000\n+992444444444");
    await user.click(screen.getByRole("button", { name: t("officeSettings.action.save") }));

    await waitFor(() => expect(api.update).toHaveBeenCalled());
    const body = argsOf(api.update)[1] as Record<string, unknown>;
    expect(body.phones).toEqual(["+992900000000", "+992444444444"]);
  });

  it("creates a new office through create(), never through update()", async () => {
    const api = setAuth([]);
    const user = userEvent.setup();
    renderWithLocale(<OfficeSettingsPage />);

    await user.click(await screen.findByRole("button", { name: t("officeSettings.action.create") }));
    await user.type(screen.getByLabelText(t("officeSettings.field.name")), "Офиси нав");
    await user.click(screen.getByRole("button", { name: t("officeSettings.action.save") }));

    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.update).not.toHaveBeenCalled();
  });

  it("saves the translation of the active locale after the office itself", async () => {
    const api = setAuth();
    const user = userEvent.setup();
    renderWithLocale(<OfficeSettingsPage />);

    await user.click(await screen.findByRole("button", { name: t("officeSettings.action.edit") }));
    await user.type(
      screen.getByLabelText(t("officeSettings.translations.name")),
      "Дафтари марказӣ",
    );
    await user.click(screen.getByRole("button", { name: t("officeSettings.action.save") }));

    await waitFor(() => expect(api.setTranslations).toHaveBeenCalled());
    const [, payload] = argsOf(api.setTranslations);
    expect((payload as { translations: Record<string, unknown> }).translations.tg).toMatchObject({
      title: "Дафтари марказӣ",
    });
    expect(orderOf(api.update)).toBeLessThan(orderOf(api.setTranslations));
  });
});

describe("ordering", () => {
  it("sends the COMPLETE order, not only the moved row", async () => {
    const first = makeOffice({ public_id: "a", name: "A", is_primary: false });
    const second = makeOffice({ public_id: "b", name: "B", is_primary: false });
    const api = setAuth([first, second]);
    const user = userEvent.setup();
    renderWithLocale(<OfficeSettingsPage />);

    await screen.findByText("A");
    const [moveDown] = screen.getAllByRole("button", { name: t("officeSettings.action.moveDown") });
    await user.click(moveDown as HTMLElement);

    await waitFor(() => expect(api.reorder).toHaveBeenCalled());
    expect(api.reorder).toHaveBeenCalledWith(["b", "a"]);
  });

  it("disables the up arrow on the first row", async () => {
    setAuth([
      makeOffice({ public_id: "a", name: "A", is_primary: false }),
      makeOffice({ public_id: "b", name: "B", is_primary: false }),
    ]);
    renderWithLocale(<OfficeSettingsPage />);

    await screen.findByText("A");
    const [moveUp] = screen.getAllByRole("button", { name: t("officeSettings.action.moveUp") });
    expect(moveUp).toBeDisabled();
  });
});

describe("failures", () => {
  it("shows a load error instead of an empty list", async () => {
    const api = setAuth();
    api.list.mockRejectedValue(
      new ApiClientError(500, {
        code: "internal_error",
        message: "boom",
        details: null,
        request_id: "r",
      }),
    );
    renderWithLocale(<OfficeSettingsPage />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("reports a refused delete of a published office", async () => {
    const api = setAuth([makeOffice({ publication_status: "published", is_public: true })]);
    api.remove.mockRejectedValue(
      new ApiClientError(409, {
        code: "conflict",
        message: "published",
        details: null,
        request_id: "r",
      }),
    );
    const user = userEvent.setup();
    renderWithLocale(<OfficeSettingsPage />);

    await user.click(await screen.findByRole("button", { name: t("officeSettings.action.delete") }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});
