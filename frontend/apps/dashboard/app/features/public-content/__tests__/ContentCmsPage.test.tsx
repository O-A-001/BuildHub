import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState } from "../../../components/__tests__/_harness/stubs";
import { ContentCmsPage } from "../ContentCmsPage";
import { resolveContentApi } from "../api";
import type {
  PublicContentApi,
  PublicContentCategoryDto,
  PublicContentPageDto,
} from "../types";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const FULL = [
  "public_site.view",
  "public_site.manage",
  "public_site.preview",
  "public_site.publish",
];
const t = (key: string) => translate("tg", key);

function makePage(overrides: Partial<PublicContentPageDto> = {}): PublicContentPageDto {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    public_id: "22222222-2222-2222-2222-222222222222",
    content_type: "news",
    slug: "sokhtmoni-nav",
    status: "draft",
    category: null,
    display_order: 0,
    is_featured: false,
    cover_image: null,
    og_image: null,
    publish_at: null,
    unpublish_at: null,
    published_at: null,
    promo_starts_at: null,
    promo_ends_at: null,
    promo_badge: "",
    banner_placement: "",
    banner_link_url: "",
    row_version: 3,
    publish_blockers: [],
    translations: [
      {
        locale: "tg",
        title: "Бинои нав",
        summary: "",
        body_html: "<p>Матн</p>",
        seo_title: "",
        seo_description: "",
        cta_label: "",
        cta_url: "",
        image_alt: "",
        row_version: 1,
      },
    ],
    ...overrides,
  };
}

function makeApi(
  pages: PublicContentPageDto[] = [makePage()],
  categories: PublicContentCategoryDto[] = [],
) {
  // Ҳар mock бо навъи ОШКОРО эълон мешавад: бе он `mock.calls` навъи `[]`
  // мегирад ва тест наметавонад далели дархостро санҷад.
  const api = {
    pages: {
      list: vi.fn<PublicContentApi["pages"]["list"]>(async () => pages),
      get: vi.fn<PublicContentApi["pages"]["get"]>(async () => pages[0]!),
      create: vi.fn<PublicContentApi["pages"]["create"]>(async () => pages[0]!),
      update: vi.fn<PublicContentApi["pages"]["update"]>(async () => pages[0]!),
      remove: vi.fn<PublicContentApi["pages"]["remove"]>(async () => undefined),
      preview: vi.fn<PublicContentApi["pages"]["preview"]>(async () => ({
        token: "tok-123",
        expires_in: 900,
      })),
      publish: vi.fn<PublicContentApi["pages"]["publish"]>(async () => pages[0]!),
      unpublish: vi.fn<PublicContentApi["pages"]["unpublish"]>(async () => pages[0]!),
      reorder: vi.fn<PublicContentApi["pages"]["reorder"]>(async () => pages),
    },
    categories: {
      list: vi.fn<PublicContentApi["categories"]["list"]>(async () => categories),
      create: vi.fn<PublicContentApi["categories"]["create"]>(async () => categories[0]!),
      update: vi.fn<PublicContentApi["categories"]["update"]>(async () => categories[0]!),
      remove: vi.fn<PublicContentApi["categories"]["remove"]>(async () => undefined),
    },
  };
  return api;
}

type ApiStub = ReturnType<typeof makeApi>;

function renderPage(api: PublicContentApi | null, permissions = FULL) {
  auth.state = makeAuthState({ permissions });
  return renderWithLocale(<ContentCmsPage api={api} />);
}

describe("resolveContentApi", () => {
  it("returns null while the api-client adapter is not wired", () => {
    expect(resolveContentApi({})).toBeNull();
    expect(resolveContentApi(null)).toBeNull();
  });

  it("returns the adapter once it exists", () => {
    const api = makeApi();
    expect(resolveContentApi({ publicContent: api })).toBe(api);
  });
});

describe("ContentCmsPage", () => {
  it("refuses to render anything without the view permission", () => {
    renderPage(makeApi(), []);
    expect(screen.getByText(t("publicContent.deniedTitle"))).toBeInTheDocument();
  });

  it("loads pages and categories for the selected type", async () => {
    const api = makeApi();
    renderPage(api);
    await waitFor(() => expect(api.pages.list).toHaveBeenCalledWith({ content_type: "news" }));
    expect(api.categories.list).toHaveBeenCalledWith({ content_type: "news" });
  });

  it("shows a localised error instead of silence when the adapter is missing", async () => {
    renderPage(null);
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(t("publicContent.loadFailed")),
    );
  });

  it("never claims the section is empty when loading failed", async () => {
    // «Ҳанӯз ҳеҷ чиз нест» ҳангоми хато дурӯғ аст: муҳаррир метавонад
    // хулоса барорад, ки мазмун нест, ва нусхаи дуюми ҳамон хабарро созад.
    renderPage(null);
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.queryByText(t("publicContent.empty.title"))).not.toBeInTheDocument();
  });

  it("cannot open the editor while the adapter is missing", async () => {
    // Бе ин шарт саҳифа муҳаррирро мекушод ва «Сабт» ХОМӮШОНА кор намекард.
    renderPage(null);
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(
      screen.getByRole("button", { name: t("publicContent.action.create") }),
    ).toBeDisabled();
  });

  it("shows the localised empty state, not a blank table", async () => {
    renderPage(makeApi([]));
    await waitFor(() =>
      expect(screen.getByText(t("publicContent.empty.title"))).toBeInTheDocument(),
    );
  });

  it("switches the content type and reloads", async () => {
    const api = makeApi();
    renderPage(api);
    await waitFor(() => expect(api.pages.list).toHaveBeenCalled());
    await userEvent.click(screen.getByRole("button", { name: t("publicContent.type.blog") }));
    await waitFor(() =>
      expect(api.pages.list).toHaveBeenCalledWith({ content_type: "blog" }),
    );
  });

  it("never renders a raw enum for the status", async () => {
    renderPage(makeApi([makePage({ status: "unpublished" })]));
    await waitFor(() =>
      expect(screen.getByText(t("publicContent.status.unpublished"))).toBeInTheDocument(),
    );
    expect(screen.queryByText("unpublished")).toBeNull();
  });

  it("localises every publish blocker code", async () => {
    renderPage(
      makeApi([makePage({ publish_blockers: ["site_not_published", "title_required"] })]),
    );
    await waitFor(() =>
      expect(
        screen.getByText(
          `${t("publicContent.blocker.site_not_published")}; ${t(
            "publicContent.blocker.title_required",
          )}`,
        ),
      ).toBeInTheDocument(),
    );
  });

  it("disables publish while a blocker is present", async () => {
    renderPage(makeApi([makePage({ publish_blockers: ["title_required"] })]));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: t("publicContent.action.publish") })).toBeDisabled(),
    );
  });

  it("publishes with the current row version", async () => {
    const api = makeApi();
    renderPage(api);
    await waitFor(() => expect(api.pages.list).toHaveBeenCalled());
    await userEvent.click(screen.getByRole("button", { name: t("publicContent.action.publish") }));
    await waitFor(() =>
      expect(api.pages.publish).toHaveBeenCalledWith(makePage().id, 3),
    );
  });

  it("offers unpublish for a published row", async () => {
    const api = makeApi([makePage({ status: "published" })]);
    renderPage(api);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: t("publicContent.action.unpublish") }),
      ).toBeInTheDocument(),
    );
  });

  it("copies the preview token instead of putting it into the URL", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const api = makeApi();
    renderPage(api);
    await waitFor(() => expect(api.pages.list).toHaveBeenCalled());
    await userEvent.click(screen.getByRole("button", { name: t("publicContent.action.preview") }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("tok-123"));
    expect(window.location.search).not.toContain("tok-123");
  });

  it("creates a page with the selected content type", async () => {
    const api = makeApi();
    renderPage(api);
    await waitFor(() => expect(api.pages.list).toHaveBeenCalled());
    await userEvent.click(screen.getByRole("button", { name: t("publicContent.action.create") }));
    await userEvent.type(
      screen.getByLabelText(t("publicContent.field.slug")),
      "khabari-nav",
    );
    await userEvent.type(screen.getByLabelText(t("publicContent.field.title")), "Сарлавҳа");
    await userEvent.click(screen.getByRole("button", { name: t("common.save") }));
    await waitFor(() => expect(api.pages.create).toHaveBeenCalled());
    const body = api.pages.create.mock.calls[0]![0];
    expect(body?.content_type).toBe("news");
    expect(body?.slug).toBe("khabari-nav");
    expect(body?.translations?.[0]?.title).toBe("Сарлавҳа");
  });

  it("sends the expected version when updating", async () => {
    const api = makeApi();
    renderPage(api);
    await waitFor(() => expect(api.pages.list).toHaveBeenCalled());
    await userEvent.click(screen.getByRole("button", { name: t("publicContent.action.edit") }));
    await userEvent.click(screen.getByRole("button", { name: t("common.save") }));
    await waitFor(() => expect(api.pages.update).toHaveBeenCalled());
    expect(api.pages.update.mock.calls[0]![2]).toBe(3);
  });

  it("locks the slug of a published page", async () => {
    renderPage(makeApi([makePage({ status: "published" })]));
    await waitFor(() => expect(screen.getByRole("button", { name: t("publicContent.action.edit") })).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: t("publicContent.action.edit") }));
    expect(screen.getByLabelText(t("publicContent.field.slug"))).toBeDisabled();
  });

  it("never sends promotion fields for a news item", async () => {
    const api = makeApi();
    renderPage(api);
    await waitFor(() => expect(api.pages.list).toHaveBeenCalled());
    await userEvent.click(screen.getByRole("button", { name: t("publicContent.action.edit") }));
    await userEvent.click(screen.getByRole("button", { name: t("common.save") }));
    await waitFor(() => expect(api.pages.update).toHaveBeenCalled());
    const body = api.pages.update.mock.calls[0]![1] as Record<string, unknown>;
    expect(body).not.toHaveProperty("promo_badge");
    expect(body).not.toHaveProperty("banner_placement");
  });

  it("reorders by sending the full id list", async () => {
    const second = makePage({
      id: "33333333-3333-3333-3333-333333333333",
      slug: "duyum",
      display_order: 1,
    });
    const api = makeApi([makePage(), second]);
    renderPage(api);
    await waitFor(() => expect(api.pages.list).toHaveBeenCalled());
    await userEvent.click(
      screen.getByRole("button", { name: `${t("publicContent.action.moveUp")}: duyum` }),
    );
    await waitFor(() => expect(api.pages.reorder).toHaveBeenCalled());
    expect(api.pages.reorder.mock.calls[0]![1]).toEqual([second.id, makePage().id]);
  });

  it("hides write actions from a view-only user", async () => {
    renderPage(makeApi(), ["public_site.view"]);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: t("publicContent.action.create") })).toBeDisabled(),
    );
    expect(screen.getByRole("button", { name: t("publicContent.action.publish") })).toBeDisabled();
    expect(screen.getByRole("button", { name: t("publicContent.action.preview") })).toBeDisabled();
  });
});
