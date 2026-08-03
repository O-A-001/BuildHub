"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import {
  LANDING_SECTION_TYPES,
  PUBLIC_SITE_LOCALES,
  type LandingFeaturedOption,
  type LandingPageDto,
  type LandingPageTranslationBody,
  type LandingSectionCreateBody,
  type LandingSectionDto,
  type LandingSectionTranslationBody,
  type LandingSectionType,
  type PublicSiteLocale,
  type PublicSiteSettingsDto,
  type UUID,
} from "@buildhub/types";

import { useLocale } from "../../locale";

const panel: React.CSSProperties = {
  border: "1px solid #e2e8f0",
  borderRadius: 12,
  background: "#fff",
  padding: 18,
};
const field: React.CSSProperties = {
  display: "grid",
  gap: 5,
  marginBottom: 12,
};
const input: React.CSSProperties = {
  width: "100%",
  minHeight: 40,
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  padding: "8px 10px",
};

const DEFAULT_LAYOUT: Record<LandingSectionType, string> = {
  hero: "text-left-image-right",
  company_intro: "image-right",
  featured_projects: "grid",
  featured_apartments: "grid",
  statistics: "cards",
  advantages: "grid",
  testimonials: "grid",
  partners: "grid",
  contact_preview: "split",
  cta: "band",
};
const LAYOUTS: Record<LandingSectionType, readonly string[]> = {
  hero: ["text-left-image-right", "centered", "full-background"],
  company_intro: ["image-left", "image-right", "text-only"],
  featured_projects: ["grid", "cards"],
  featured_apartments: ["grid", "cards"],
  statistics: ["cards", "band"],
  advantages: ["grid", "icon-list"],
  testimonials: ["grid", "carousel"],
  partners: ["grid", "logo-row"],
  contact_preview: ["split", "compact"],
  cta: ["band", "split"],
};

function defaultSettings(type: LandingSectionType): Record<string, unknown> {
  if (type === "featured_projects") {
    return { schema_version: 1, mode: "manual", limit: 6, sort: "newest" };
  }
  if (type === "featured_apartments") {
    return {
      schema_version: 1,
      mode: "manual",
      limit: 6,
      sort: "newest",
      show_price: true,
      show_area: true,
      show_status: true,
    };
  }
  if (type === "statistics")
    return { schema_version: 1, mode: "derived", items: [] };
  if (type === "advantages") return { schema_version: 1, items: [] };
  if (type === "hero") return { schema_version: 1, show_summary: false };
  return { schema_version: 1 };
}

function emptyTranslations(): LandingSectionTranslationBody[] {
  return PUBLIC_SITE_LOCALES.map((locale) => ({
    locale,
    eyebrow: "",
    title: "",
    subtitle: "",
    body: "",
    primary_cta_label: "",
    secondary_cta_label: "",
    image_alt: "",
    items: [],
  }));
}

interface EditorState {
  id: string | null;
  expectedVersion: number | null;
  sectionType: LandingSectionType;
  enabled: boolean;
  layout: string;
  background: string;
  anchor: string;
  image: string;
  settingsText: string;
  itemTexts: Record<PublicSiteLocale, string>;
  selectedIds: UUID[];
  translations: LandingSectionTranslationBody[];
}

interface PageEditorState {
  expectedVersion: number;
  ogImage: string;
  translations: LandingPageTranslationBody[];
}

function newEditor(type: LandingSectionType = "hero"): EditorState {
  return {
    id: null,
    expectedVersion: null,
    sectionType: type,
    enabled: true,
    layout: DEFAULT_LAYOUT[type],
    background: "default",
    anchor: "",
    image: "",
    settingsText: JSON.stringify(defaultSettings(type), null, 2),
    itemTexts: { tg: "[]", ru: "[]", en: "[]" },
    selectedIds: [],
    translations: emptyTranslations(),
  };
}

function editorFrom(section: LandingSectionDto): EditorState {
  const byLocale = new Map(
    section.translations.map((translation) => [
      translation.locale,
      translation,
    ]),
  );
  return {
    id: section.id,
    expectedVersion: section.row_version,
    sectionType: section.section_type,
    enabled: section.is_enabled,
    layout: section.layout_variant || DEFAULT_LAYOUT[section.section_type],
    background: section.background_variant,
    anchor: section.anchor_id,
    image: section.image ?? "",
    settingsText: JSON.stringify(section.settings, null, 2),
    itemTexts: Object.fromEntries(
      PUBLIC_SITE_LOCALES.map((locale) => [
        locale,
        JSON.stringify(byLocale.get(locale)?.items ?? [], null, 2),
      ]),
    ) as Record<PublicSiteLocale, string>,
    selectedIds:
      section.section_type === "featured_projects"
        ? section.featured_project_ids
        : section.section_type === "featured_apartments"
          ? section.featured_unit_ids
          : section.section_type === "testimonials"
            ? section.testimonial_ids
            : section.section_type === "partners"
              ? section.partner_ids
              : [],
    translations: PUBLIC_SITE_LOCALES.map((locale) => ({
      locale,
      eyebrow: byLocale.get(locale)?.eyebrow ?? "",
      title: byLocale.get(locale)?.title ?? "",
      subtitle: byLocale.get(locale)?.subtitle ?? "",
      body: byLocale.get(locale)?.body ?? "",
      primary_cta_label: byLocale.get(locale)?.primary_cta_label ?? "",
      secondary_cta_label: byLocale.get(locale)?.secondary_cta_label ?? "",
      image_alt: byLocale.get(locale)?.image_alt ?? "",
      items: byLocale.get(locale)?.items ?? [],
    })),
  };
}

function pageEditorFrom(page: LandingPageDto): PageEditorState {
  const byLocale = new Map(
    page.translations.map((translation) => [translation.locale, translation]),
  );
  return {
    expectedVersion: page.row_version,
    ogImage: page.og_image ?? "",
    translations: PUBLIC_SITE_LOCALES.map((locale) => ({
      locale,
      title: byLocale.get(locale)?.title ?? (locale === "tg" ? page.title : ""),
      seo_title: byLocale.get(locale)?.seo_title ?? "",
      seo_description: byLocale.get(locale)?.seo_description ?? "",
    })),
  };
}

function selectorKind(
  type: LandingSectionType,
): "projects" | "apartments" | "testimonials" | "partners" | null {
  if (type === "featured_projects") return "projects";
  if (type === "featured_apartments") return "apartments";
  if (type === "testimonials") return "testimonials";
  if (type === "partners") return "partners";
  return null;
}

export function HomepageCmsPage() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const canView = hasPermission("public_site.view");
  const canManage = hasPermission("public_site.manage");
  const canPreview = hasPermission("public_site.preview");
  const canPublish = hasPermission("public_site.publish");

  const [page, setPage] = useState<LandingPageDto | null>(null);
  const [site, setSite] = useState<PublicSiteSettingsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [pageEditor, setPageEditor] = useState<PageEditorState | null>(null);
  const [pageLocale, setPageLocale] = useState<PublicSiteLocale>("tg");
  const [editorLocale, setEditorLocale] = useState<PublicSiteLocale>("tg");
  const [featuredOptions, setFeaturedOptions] = useState<
    LandingFeaturedOption[]
  >([]);
  const [uploading, setUploading] = useState(false);
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    if (!canView) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [nextPage, nextSite] = await Promise.all([
        client.publicSite.homepage.get(),
        client.publicSite.settings.get(),
      ]);
      setPage(nextPage);
      setPageEditor(pageEditorFrom(nextPage));
      setSite(nextSite);
    } catch {
      setError(t("landingCms.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [canView, client, t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const editorSectionType = editor?.sectionType;

  useEffect(() => {
    const kind = editorSectionType ? selectorKind(editorSectionType) : null;
    if (!kind) {
      setFeaturedOptions([]);
      return;
    }
    let active = true;
    void client.publicSite.homepageSections.options(kind).then(
      ({ results }) => {
        if (active) setFeaturedOptions(results);
      },
      () => {
        if (active) setFeaturedOptions([]);
      },
    );
    return () => {
      active = false;
    };
  }, [client, editorSectionType]);

  const sortedSections = useMemo(
    () => [...(page?.sections ?? [])].sort((a, b) => a.position - b.position),
    [page],
  );
  const currentTranslation = editor?.translations.find(
    (translation) => translation.locale === editorLocale,
  );
  const currentPageTranslation = pageEditor?.translations.find(
    (translation) => translation.locale === pageLocale,
  );

  const mutateTranslation = (patch: Partial<LandingSectionTranslationBody>) => {
    if (!editor) return;
    setEditor({
      ...editor,
      translations: editor.translations.map((translation) =>
        translation.locale === editorLocale
          ? { ...translation, ...patch }
          : translation,
      ),
    });
    setDirty(true);
  };

  const mutatePageTranslation = (
    patch: Partial<LandingPageTranslationBody>,
  ) => {
    if (!pageEditor) return;
    setPageEditor({
      ...pageEditor,
      translations: pageEditor.translations.map((translation) =>
        translation.locale === pageLocale
          ? { ...translation, ...patch }
          : translation,
      ),
    });
    setDirty(true);
  };

  const savePage = async () => {
    if (!pageEditor) return;
    setBusy(true);
    setError(null);
    try {
      const next = await client.publicSite.homepage.update(
        {
          og_image: pageEditor.ogImage ? pageEditor.ogImage : null,
          translations: pageEditor.translations,
        },
        pageEditor.expectedVersion,
      );
      setPage(next);
      setPageEditor(pageEditorFrom(next));
      setDirty(false);
      setNotice(t("landingCms.saved"));
    } catch (caught) {
      setError(
        caught instanceof ApiClientError && caught.status === 409
          ? t("landingCms.stale")
          : t("landingCms.validation"),
      );
    } finally {
      setBusy(false);
    }
  };

  const uploadPublicImage = async (file: File, target: "page" | "section") => {
    setUploading(true);
    setError(null);
    try {
      const { createFilesApi } = await import("@buildhub/api-client/src/files");
      const uploaded = await createFilesApi().uploadFile(file, {
        category: "public-site",
        isPrivate: false,
      });
      if (target === "page" && pageEditor) {
        setPageEditor({ ...pageEditor, ogImage: uploaded.id });
      } else if (target === "section" && editor) {
        setEditor({ ...editor, image: uploaded.id });
      }
      setDirty(true);
    } catch {
      setError(t("landingCms.uploadFailed"));
    } finally {
      setUploading(false);
    }
  };

  const saveSection = async () => {
    if (!editor) return;
    setBusy(true);
    setError(null);
    try {
      const settings = JSON.parse(editor.settingsText) as Record<
        string,
        unknown
      >;
      const translations = editor.translations.map((translation) => ({
        ...translation,
        items: JSON.parse(editor.itemTexts[translation.locale]) as Array<
          Record<string, string>
        >,
      }));
      const body: LandingSectionCreateBody = {
        section_type: editor.sectionType,
        is_enabled: editor.enabled,
        layout_variant: editor.layout,
        background_variant: editor.background,
        anchor_id: editor.anchor,
        settings,
        image: editor.image ? editor.image : null,
        translations,
      };
      const kind = selectorKind(editor.sectionType);
      if (kind === "projects") body.featured_project_ids = editor.selectedIds;
      if (kind === "apartments") body.featured_unit_ids = editor.selectedIds;
      if (kind === "testimonials") body.testimonial_ids = editor.selectedIds;
      if (kind === "partners") body.partner_ids = editor.selectedIds;
      if (editor.id && editor.expectedVersion) {
        await client.publicSite.homepageSections.update(
          editor.id,
          body,
          editor.expectedVersion,
        );
      } else {
        await client.publicSite.homepageSections.create(body);
      }
      const fresh = await client.publicSite.homepage.get();
      setPage(fresh);
      setPageEditor(pageEditorFrom(fresh));
      setEditor(null);
      setDirty(false);
      setNotice(t("landingCms.saved"));
    } catch (caught) {
      if (caught instanceof SyntaxError) setError(t("landingCms.validation"));
      else if (caught instanceof ApiClientError && caught.status === 409) {
        setError(t("landingCms.stale"));
      } else setError(t("landingCms.validation"));
    } finally {
      setBusy(false);
    }
  };

  const reorder = async (index: number, offset: -1 | 1) => {
    if (!page) return;
    const target = index + offset;
    if (target < 0 || target >= sortedSections.length) return;
    const next = [...sortedSections];
    [next[index], next[target]] = [next[target]!, next[index]!];
    setBusy(true);
    try {
      const updated = await client.publicSite.homepage.reorder(
        next.map((section) => section.id),
        page.row_version,
      );
      setPage(updated);
      setPageEditor(pageEditorFrom(updated));
    } catch {
      setError(t("landingCms.stale"));
    } finally {
      setBusy(false);
    }
  };

  const duplicate = async (id: string) => {
    setBusy(true);
    try {
      await client.publicSite.homepageSections.duplicate(id);
      const fresh = await client.publicSite.homepage.get();
      setPage(fresh);
      setPageEditor(pageEditorFrom(fresh));
    } catch {
      setError(t("landingCms.validation"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm(t("landingCms.deleteConfirm"))) return;
    setBusy(true);
    try {
      await client.publicSite.homepageSections.remove(id);
      const fresh = await client.publicSite.homepage.get();
      setPage(fresh);
      setPageEditor(pageEditorFrom(fresh));
    } catch {
      setError(t("landingCms.validation"));
    } finally {
      setBusy(false);
    }
  };

  const preview = async () => {
    if (!site) return;
    setBusy(true);
    try {
      const issued = await client.publicSite.homepage.preview();
      const slug = site.path_slug;
      const path = slug
        ? `/c/${encodeURIComponent(slug)}/${locale}`
        : `/${locale}`;
      window.open(
        `${window.location.origin}${path}?preview_token=${encodeURIComponent(issued.token)}`,
        "_blank",
        "noopener,noreferrer",
      );
    } catch {
      setError(t("landingCms.validation"));
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    if (!page) return;
    setBusy(true);
    setError(null);
    try {
      const next =
        page.status === "published"
          ? await client.publicSite.homepage.unpublish(page.row_version)
          : await client.publicSite.homepage.publish(page.row_version);
      setPage(next);
      setPageEditor(pageEditorFrom(next));
    } catch (caught) {
      setError(
        caught instanceof ApiClientError && caught.status === 409
          ? t("landingCms.stale")
          : t("landingCms.validation"),
      );
    } finally {
      setBusy(false);
    }
  };

  if (!canView)
    return (
      <section style={panel}>
        <h1>{t("landingCms.title")}</h1>
        <p>{t("landingCms.denied")}</p>
      </section>
    );
  if (loading) return <p>{t("landingCms.loading")}</p>;
  if (!page) return <p role="alert">{error ?? t("landingCms.loadFailed")}</p>;

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <header
        style={{
          ...panel,
          display: "flex",
          gap: 16,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <div>
          <Link href="/settings/website">← {t("landingCms.back")}</Link>
          <h1 style={{ marginBottom: 4 }}>{t("landingCms.title")}</h1>
          <p style={{ margin: 0 }}>{t("landingCms.hint")}</p>
        </div>
        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          {canPreview ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void preview()}
            >
              {t("landingCms.preview")}
            </button>
          ) : null}
          {canPublish ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void publish()}
            >
              {t(
                page.status === "published"
                  ? "landingCms.unpublish"
                  : "landingCms.publish",
              )}
            </button>
          ) : null}
        </div>
        <div
          style={{ width: "100%", display: "flex", gap: 18, flexWrap: "wrap" }}
        >
          <span>
            {t("landingCms.status")}:{" "}
            <strong>{t(`landingCms.status.${page.status}`)}</strong>
          </span>
          {page.published_at ? (
            <span>
              {t("landingCms.lastPublished")}:{" "}
              {new Intl.DateTimeFormat(locale).format(
                new Date(page.published_at),
              )}
            </span>
          ) : null}
        </div>
      </header>

      {error ? (
        <p role="alert" style={{ color: "#b91c1c", ...panel }}>
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" style={{ color: "#166534", ...panel }}>
          {notice}
        </p>
      ) : null}

      {canManage && pageEditor && currentPageTranslation ? (
        <section style={panel} aria-labelledby="homepage-seo-heading">
          <h2 id="homepage-seo-heading">{t("landingCms.pageSeo")}</h2>
          <div
            role="tablist"
            aria-label={t("landingCms.locale")}
            style={{ display: "flex", gap: 6, margin: "12px 0" }}
          >
            {PUBLIC_SITE_LOCALES.map((code) => (
              <button
                key={code}
                type="button"
                role="tab"
                aria-selected={pageLocale === code}
                onClick={() => setPageLocale(code)}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: 12,
            }}
          >
            <label style={field}>
              <span>{t("landingCms.sectionTitle")}</span>
              <input
                style={input}
                value={currentPageTranslation.title ?? ""}
                onChange={(event) =>
                  mutatePageTranslation({ title: event.target.value })
                }
              />
            </label>
            <label style={field}>
              <span>{t("landingCms.seoTitle")}</span>
              <input
                style={input}
                value={currentPageTranslation.seo_title ?? ""}
                onChange={(event) =>
                  mutatePageTranslation({ seo_title: event.target.value })
                }
              />
            </label>
          </div>
          <label style={field}>
            <span>{t("landingCms.seoDescription")}</span>
            <textarea
              style={{ ...input, minHeight: 90 }}
              value={currentPageTranslation.seo_description ?? ""}
              onChange={(event) =>
                mutatePageTranslation({ seo_description: event.target.value })
              }
            />
          </label>
          <label style={field}>
            <span>{t("landingCms.ogImage")}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif,image/svg+xml"
              disabled={uploading || busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void uploadPublicImage(file, "page");
              }}
            />
            {pageEditor.ogImage ? <small>{pageEditor.ogImage}</small> : null}
          </label>
          <button
            type="button"
            disabled={busy || uploading}
            onClick={() => void savePage()}
          >
            {t("landingCms.save")}
          </button>
        </section>
      ) : null}

      <section style={panel} aria-label={t("landingCms.title")}>
        {sortedSections.length === 0 ? (
          <p>{t("landingCms.empty")}</p>
        ) : (
          <ol
            style={{
              listStyle: "none",
              padding: 0,
              margin: 0,
              display: "grid",
              gap: 10,
            }}
          >
            {sortedSections.map((section, index) => (
              <li
                key={section.id}
                style={{
                  border: "1px solid #e2e8f0",
                  borderRadius: 10,
                  padding: 14,
                  display: "flex",
                  gap: 12,
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <span aria-hidden="true" style={{ fontWeight: 800 }}>
                  {index + 1}
                </span>
                <div style={{ minWidth: 190, flex: 1 }}>
                  <strong>
                    {t(`landingCms.type.${section.section_type}`)}
                  </strong>
                  <div style={{ fontSize: 13, opacity: 0.7 }}>
                    {t(`landingCms.status.${section.status}`)} ·{" "}
                    {section.is_enabled ? t("landingCms.enable") : "—"}
                  </div>
                  <div
                    style={{ display: "flex", gap: 5, marginTop: 5 }}
                    aria-label={t("landingCms.completeness")}
                  >
                    {PUBLIC_SITE_LOCALES.map((code) => {
                      const translated = section.translations.find(
                        (item) => item.locale === code,
                      );
                      const complete = Boolean(
                        translated?.title || translated?.body,
                      );
                      return (
                        <span
                          key={code}
                          title={t(
                            complete
                              ? "landingCms.complete"
                              : "landingCms.missing",
                          )}
                          style={{
                            fontSize: 11,
                            padding: "2px 5px",
                            borderRadius: 999,
                            background: complete ? "#dcfce7" : "#fee2e2",
                          }}
                        >
                          {code.toUpperCase()}
                        </span>
                      );
                    })}
                  </div>
                </div>
                {canManage ? (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      disabled={busy || index === 0}
                      aria-label={`${t("landingCms.moveUp")}: ${index + 1}`}
                      onClick={() => void reorder(index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={busy || index === sortedSections.length - 1}
                      aria-label={`${t("landingCms.moveDown")}: ${index + 1}`}
                      onClick={() => void reorder(index, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEditor(editorFrom(section));
                        setEditorLocale(site?.default_locale ?? "tg");
                        setDirty(false);
                      }}
                    >
                      {t("landingCms.edit")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void duplicate(section.id)}
                    >
                      {t("landingCms.duplicate")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void remove(section.id)}
                    >
                      {t("landingCms.delete")}
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        )}
        {canManage ? (
          <button
            type="button"
            style={{ marginTop: 16 }}
            onClick={() => {
              setEditor(newEditor());
              setEditorLocale(site?.default_locale ?? "tg");
              setDirty(false);
            }}
          >
            {t("landingCms.add")}
          </button>
        ) : null}
      </section>

      {editor && currentTranslation ? (
        <section
          style={panel}
          aria-label={editor.id ? t("landingCms.edit") : t("landingCms.add")}
        >
          <h2>{editor.id ? t("landingCms.edit") : t("landingCms.add")}</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 14,
            }}
          >
            <label style={field}>
              <span>{t("landingCms.type")}</span>
              <select
                style={input}
                value={editor.sectionType}
                disabled={Boolean(editor.id)}
                onChange={(event) => {
                  const type = event.target.value as LandingSectionType;
                  setEditor({
                    ...editor,
                    sectionType: type,
                    layout: DEFAULT_LAYOUT[type],
                    settingsText: JSON.stringify(
                      defaultSettings(type),
                      null,
                      2,
                    ),
                    selectedIds: [],
                  });
                  setDirty(true);
                }}
              >
                {LANDING_SECTION_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`landingCms.type.${type}`)}
                  </option>
                ))}
              </select>
            </label>
            <label style={field}>
              <span>{t("landingCms.layout")}</span>
              <select
                style={input}
                value={editor.layout}
                onChange={(event) => {
                  setEditor({ ...editor, layout: event.target.value });
                  setDirty(true);
                }}
              >
                {LAYOUTS[editor.sectionType].map((layout) => (
                  <option key={layout} value={layout}>
                    {layout}
                  </option>
                ))}
              </select>
            </label>
            <label style={field}>
              <span>{t("landingCms.background")}</span>
              <select
                style={input}
                value={editor.background}
                onChange={(event) => {
                  setEditor({ ...editor, background: event.target.value });
                  setDirty(true);
                }}
              >
                {["default", "surface", "primary", "dark"].map((background) => (
                  <option key={background} value={background}>
                    {background}
                  </option>
                ))}
              </select>
            </label>
            <label style={field}>
              <span>{t("landingCms.anchor")}</span>
              <input
                style={input}
                value={editor.anchor}
                onChange={(event) => {
                  setEditor({ ...editor, anchor: event.target.value });
                  setDirty(true);
                }}
              />
            </label>
            <label style={{ ...field, alignContent: "center" }}>
              <span>
                <input
                  type="checkbox"
                  checked={editor.enabled}
                  onChange={(event) => {
                    setEditor({ ...editor, enabled: event.target.checked });
                    setDirty(true);
                  }}
                />{" "}
                {t("landingCms.enable")}
              </span>
            </label>
          </div>

          <label style={field}>
            <span>{t("landingCms.image")}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif,image/svg+xml"
              disabled={uploading || busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void uploadPublicImage(file, "section");
              }}
            />
            {editor.image ? (
              <span>
                <small>{editor.image}</small>{" "}
                <button
                  type="button"
                  onClick={() => {
                    setEditor({ ...editor, image: "" });
                    setDirty(true);
                  }}
                >
                  {t("landingCms.delete")}
                </button>
              </span>
            ) : null}
          </label>

          {selectorKind(editor.sectionType) ? (
            <label style={field}>
              <span>{t("landingCms.selectedItems")}</span>
              <select
                multiple
                size={Math.min(8, Math.max(3, featuredOptions.length))}
                style={{ ...input, minHeight: 110 }}
                value={editor.selectedIds}
                onChange={(event) => {
                  setEditor({
                    ...editor,
                    selectedIds: Array.from(
                      event.currentTarget.selectedOptions,
                      (option) => option.value,
                    ),
                  });
                  setDirty(true);
                }}
              >
                {featuredOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                    {option.status ? ` · ${option.status}` : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div
            role="tablist"
            aria-label={t("landingCms.locale")}
            style={{ display: "flex", gap: 6, margin: "12px 0" }}
          >
            {PUBLIC_SITE_LOCALES.map((code) => (
              <button
                key={code}
                type="button"
                role="tab"
                aria-selected={editorLocale === code}
                onClick={() => setEditorLocale(code)}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: 12,
            }}
          >
            <label style={field}>
              <span>{t("landingCms.eyebrow")}</span>
              <input
                style={input}
                value={currentTranslation.eyebrow ?? ""}
                onChange={(event) =>
                  mutateTranslation({ eyebrow: event.target.value })
                }
              />
            </label>
            <label style={field}>
              <span>{t("landingCms.sectionTitle")}</span>
              <input
                style={input}
                value={currentTranslation.title ?? ""}
                onChange={(event) =>
                  mutateTranslation({ title: event.target.value })
                }
              />
            </label>
            <label style={field}>
              <span>{t("landingCms.subtitle")}</span>
              <input
                style={input}
                value={currentTranslation.subtitle ?? ""}
                onChange={(event) =>
                  mutateTranslation({ subtitle: event.target.value })
                }
              />
            </label>
            <label style={field}>
              <span>{t("landingCms.imageAlt")}</span>
              <input
                style={input}
                value={currentTranslation.image_alt ?? ""}
                onChange={(event) =>
                  mutateTranslation({ image_alt: event.target.value })
                }
              />
            </label>
            <label style={field}>
              <span>{t("landingCms.primaryCta")}</span>
              <input
                style={input}
                value={currentTranslation.primary_cta_label ?? ""}
                onChange={(event) =>
                  mutateTranslation({ primary_cta_label: event.target.value })
                }
              />
            </label>
            <label style={field}>
              <span>{t("landingCms.secondaryCta")}</span>
              <input
                style={input}
                value={currentTranslation.secondary_cta_label ?? ""}
                onChange={(event) =>
                  mutateTranslation({ secondary_cta_label: event.target.value })
                }
              />
            </label>
          </div>
          <label style={field}>
            <span>{t("landingCms.body")}</span>
            <textarea
              style={{ ...input, minHeight: 110 }}
              value={currentTranslation.body ?? ""}
              onChange={(event) =>
                mutateTranslation({ body: event.target.value })
              }
            />
          </label>
          {editor.sectionType === "statistics" ||
          editor.sectionType === "advantages" ? (
            <label style={field}>
              <span>{t("landingCms.translatedItems")}</span>
              <textarea
                style={{ ...input, minHeight: 130, fontFamily: "monospace" }}
                value={editor.itemTexts[editorLocale]}
                onChange={(event) => {
                  setEditor({
                    ...editor,
                    itemTexts: {
                      ...editor.itemTexts,
                      [editorLocale]: event.target.value,
                    },
                  });
                  setDirty(true);
                }}
              />
            </label>
          ) : null}
          <label style={field}>
            <span>{t("landingCms.settings")}</span>
            <textarea
              style={{ ...input, minHeight: 160, fontFamily: "monospace" }}
              value={editor.settingsText}
              onChange={(event) => {
                setEditor({ ...editor, settingsText: event.target.value });
                setDirty(true);
              }}
            />
            <small>{t("landingCms.settingsHelp")}</small>
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveSection()}
            >
              {t("landingCms.save")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setEditor(null);
                setDirty(false);
              }}
            >
              {t("landingCms.cancel")}
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
