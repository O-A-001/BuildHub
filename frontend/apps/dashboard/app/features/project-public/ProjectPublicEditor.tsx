"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { createFilesApi } from "@buildhub/api-client/src/files";
import {
  PUBLIC_SITE_LOCALES,
  type ProjectAmenityDto,
  type ProjectPublicDocumentDto,
  type ProjectPublicGalleryItemDto,
  type ProjectPublicProfileDto,
  type ProjectPublicProfileUpdateBody,
  type ProjectPublicTranslationDto,
  type PublicSiteLocale,
} from "@buildhub/types";

import { Badge, PageHeader } from "@buildhub/ui";
import { useLocale } from "../../locale";
import { cmsPanel, usePublicSiteStyles } from "../website-settings/styles";

const panel: React.CSSProperties = cmsPanel;
const field: React.CSSProperties = { display: "grid", gap: 6, minWidth: 0 };
const grid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
  gap: 14,
};

const copy = {
  tg: {
    title: "Саҳифаи оммавии лоиҳа",
    save: "Нигоҳ доштан",
    preview: "Preview",
    publish: "Нашр кардан",
    unpublish: "Аз нашр гирифтан",
    content: "Мазмун",
    visibility: "Намоиш",
    media: "Медиа",
    gallery: "Галерея",
    amenities: "Имкониятҳо",
    documents: "Ҳуҷҷатҳои оммавӣ",
    add: "Илова",
    remove: "Ҳазф",
    uploading: "Бор шуда истодааст…",
    saved: "Тағйирот нигоҳ дошта шуд",
    slug: "Public slug",
    featured: "Лоиҳаи барҷаста",
    order: "Тартиби намоиш",
    progress: "Пешрафт",
    stage: "Марҳила",
    price: "Нархи ибтидоии дастӣ",
    cover: "Cover",
    hero: "Hero",
    og: "OG image",
  },
  ru: {
    title: "Публичная страница проекта",
    save: "Сохранить",
    preview: "Preview",
    publish: "Опубликовать",
    unpublish: "Снять с публикации",
    content: "Контент",
    visibility: "Видимость",
    media: "Медиа",
    gallery: "Галерея",
    amenities: "Удобства",
    documents: "Публичные документы",
    add: "Добавить",
    remove: "Удалить",
    uploading: "Загрузка…",
    saved: "Изменения сохранены",
    slug: "Public slug",
    featured: "Избранный проект",
    order: "Порядок",
    progress: "Прогресс",
    stage: "Этап",
    price: "Начальная цена вручную",
    cover: "Cover",
    hero: "Hero",
    og: "OG image",
  },
  en: {
    title: "Public project page",
    save: "Save",
    preview: "Preview",
    publish: "Publish",
    unpublish: "Unpublish",
    content: "Content",
    visibility: "Visibility",
    media: "Media",
    gallery: "Gallery",
    amenities: "Amenities",
    documents: "Public documents",
    add: "Add",
    remove: "Remove",
    uploading: "Uploading…",
    saved: "Changes saved",
    slug: "Public slug",
    featured: "Featured project",
    order: "Display order",
    progress: "Progress",
    stage: "Stage",
    price: "Manual starting price",
    cover: "Cover",
    hero: "Hero",
    og: "OG image",
  },
} as const;

const emptyTranslation = (
  locale: PublicSiteLocale,
): ProjectPublicTranslationDto => ({
  locale,
  title: "",
  short_description: "",
  full_description: "",
  location_label: "",
  status_label: "",
  hero_eyebrow: "",
  cta_label: "",
  seo_title: "",
  seo_description: "",
  image_alt: "",
});

function normalizeProfile(
  profile: ProjectPublicProfileDto,
): ProjectPublicProfileDto {
  const translations = PUBLIC_SITE_LOCALES.map(
    (locale) =>
      profile.translations.find((row) => row.locale === locale) ??
      emptyTranslation(locale),
  );
  return { ...profile, translations };
}

function updateBody(
  profile: ProjectPublicProfileDto,
): ProjectPublicProfileUpdateBody {
  return {
    public_slug: profile.public_slug,
    is_featured: profile.is_featured,
    display_order: Number(profile.display_order),
    cover_image: profile.cover_image,
    hero_image: profile.hero_image,
    og_image: profile.og_image,
    public_progress: Number(profile.public_progress),
    public_stage: profile.public_stage,
    progress_updated_at: profile.progress_updated_at,
    starting_price_override: profile.starting_price_override || null,
    show_starting_price: profile.show_starting_price,
    show_available_units: profile.show_available_units,
    show_progress: profile.show_progress,
    show_completion_date: profile.show_completion_date,
    show_location: profile.show_location,
    show_buildings: profile.show_buildings,
    show_documents: profile.show_documents,
    show_amenities: profile.show_amenities,
    translations: profile.translations,
    gallery: profile.gallery.map(
      ({ id: _id, filename: _filename, ...row }) => row,
    ),
    amenities: profile.amenities.map(({ id: _id, ...row }) => row),
    documents: profile.documents.map(
      ({ id: _id, filename: _filename, ...row }) => row,
    ),
  };
}

function message(error: unknown): string {
  if (error && typeof error === "object" && "message" in error)
    return String(error.message);
  return "Request failed";
}

export function ProjectPublicEditor({ projectId }: { projectId: string }) {
  usePublicSiteStyles();
  const renderLink = (href: string, children: React.ReactNode, className?: string) => (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
  const { client, hasPermission } = useAuth();
  const { locale } = useLocale();
  const t = copy[locale];
  const files = useMemo(() => createFilesApi(), []);
  const [profile, setProfile] = useState<ProjectPublicProfileDto | null>(null);
  const [activeLocale, setActiveLocale] = useState<PublicSiteLocale>("tg");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const canManage = hasPermission("projects.public_manage");
  const canMedia =
    hasPermission("projects.public_media_manage") &&
    hasPermission("file.upload");
  const canDocuments =
    hasPermission("projects.public_document_manage") &&
    hasPermission("file.upload");
  const canPreview = hasPermission("projects.public_preview");
  const canPublish = hasPermission("projects.public_publish");

  const load = useCallback(async () => {
    setError(null);
    try {
      setProfile(
        normalizeProfile(await client.publicSite.projects.get(projectId)),
      );
      setDirty(false);
    } catch (caught) {
      setError(message(caught));
    }
  }, [client, projectId]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const patch = (values: Partial<ProjectPublicProfileDto>) => {
    setProfile((current) => (current ? { ...current, ...values } : current));
    setDirty(true);
  };
  const patchTranslation = (values: Partial<ProjectPublicTranslationDto>) => {
    if (!profile) return;
    patch({
      translations: profile.translations.map((row) =>
        row.locale === activeLocale ? { ...row, ...values } : row,
      ),
    });
  };

  const save = async () => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setProfile(
        normalizeProfile(
          await client.publicSite.projects.update(
            projectId,
            updateBody(profile),
            profile.row_version,
          ),
        ),
      );
      setDirty(false);
      setNotice(t.saved);
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  };
  const publication = async () => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated =
        profile.publication_status === "published"
          ? await client.publicSite.projects.unpublish(
              projectId,
              profile.row_version,
            )
          : await client.publicSite.projects.publish(
              projectId,
              profile.row_version,
            );
      setProfile(normalizeProfile(updated));
      setDirty(false);
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  };
  const preview = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await client.publicSite.projects.preview(projectId);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  };
  const uploadImage = async (
    file: File,
    target: "cover_image" | "hero_image" | "og_image" | "gallery",
  ) => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    try {
      const uploaded = await files.uploadFile(file, {
        category: "public-projects",
        isPrivate: false,
      });
      if (target === "gallery") {
        const row: ProjectPublicGalleryItemDto = {
          file: uploaded.id,
          filename: uploaded.original_filename,
          sort_order: profile.gallery.length,
          caption_tg: "",
          caption_ru: "",
          caption_en: "",
          alt_tg: "",
          alt_ru: "",
          alt_en: "",
        };
        patch({ gallery: [...profile.gallery, row] });
      } else patch({ [target]: uploaded.id });
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  };
  const uploadDocument = async (file: File) => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    try {
      const uploaded = await files.uploadFile(file, {
        category: "public-project-documents",
        isPrivate: false,
      });
      const row: ProjectPublicDocumentDto = {
        file: uploaded.id,
        filename: uploaded.original_filename,
        document_type: "brochure",
        locale: "",
        title_tg: uploaded.original_filename,
        title_ru: "",
        title_en: "",
        sort_order: profile.documents.length,
        is_public: true,
      };
      patch({ documents: [...profile.documents, row] });
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  };

  if (!profile)
    return (
      <div className="stack">
        {error ? (
          <p className="error bhcms-note" role="alert" data-kind="danger">
            {error}
          </p>
        ) : (
          <p role="status" className="muted">
            Loading…
          </p>
        )}
      </div>
    );
  const translation =
    profile.translations.find((row) => row.locale === activeLocale) ??
    emptyTranslation(activeLocale);
  const galleryAltKey = `alt_${activeLocale}` as "alt_tg" | "alt_ru" | "alt_en";
  const galleryCaptionKey = `caption_${activeLocale}` as
    | "caption_tg"
    | "caption_ru"
    | "caption_en";
  const amenityTitleKey = `title_${activeLocale}` as
    | "title_tg"
    | "title_ru"
    | "title_en";
  const amenityDescriptionKey = `description_${activeLocale}` as
    | "description_tg"
    | "description_ru"
    | "description_en";
  const documentTitleKey = `title_${activeLocale}` as
    | "title_tg"
    | "title_ru"
    | "title_en";
  const toggles: Array<keyof ProjectPublicProfileDto> = [
    "show_starting_price",
    "show_available_units",
    "show_progress",
    "show_completion_date",
    "show_location",
    "show_buildings",
    "show_documents",
    "show_amenities",
  ];
  return (
    <div className="stack">
      <PageHeader
        title={t.title}
        backHref={`/projects/${projectId}`}
        backLabel="Project"
        renderLink={renderLink}
        meta={
          <>
            <Badge tone={profile.publication_status === "published" ? "success" : "neutral"} withDot>
              {profile.publication_status}
            </Badge>
            <span>v{profile.row_version}</span>
          </>
        }
        actions={
          <>

          {canPreview ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              disabled={busy}
              onClick={() => void preview()}
            >
              {t.preview}
            </button>
          ) : null}
          {canPublish ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="outline"
              disabled={busy || dirty}
              onClick={() => void publication()}
            >
              {profile.publication_status === "published"
                ? t.unpublish
                : t.publish}
            </button>
          ) : null}
          {canManage ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="primary"
              disabled={busy || !dirty}
              onClick={() => void save()}
            >
              {t.save}
            </button>
          ) : null}

          </>
        }
      />
      {error ? (
        <p className="error bhcms-note" role="alert" data-kind="danger" style={{ fontWeight: 600 }}>
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="bhcms-note" data-kind="success" style={{ fontWeight: 600 }}>
          {notice}
        </p>
      ) : null}

      <section style={panel} className="stack">
        <h2 className="bhcms-section-title">{t.content}</h2>
        <div style={grid}>
          <label className="bhcms-field" style={field}>
            {t.slug}
            <input
              disabled={
                !canManage || profile.publication_status === "published"
              }
              value={profile.public_slug}
              onChange={(e) => patch({ public_slug: e.target.value })}
            />
          </label>
          <label className="bhcms-field" style={field}>
            {t.order}
            <input
              type="number"
              min={0}
              disabled={!canManage}
              value={profile.display_order}
              onChange={(e) => patch({ display_order: Number(e.target.value) })}
            />
          </label>
          <label className="bhcms-field" style={field}>
            {t.progress}
            <input
              type="number"
              min={0}
              max={100}
              disabled={!canManage}
              value={profile.public_progress}
              onChange={(e) =>
                patch({ public_progress: Number(e.target.value) })
              }
            />
          </label>
          <label className="bhcms-field" style={field}>
            {t.stage}
            <input
              disabled={!canManage}
              value={profile.public_stage}
              onChange={(e) => patch({ public_stage: e.target.value })}
            />
          </label>
          <label className="bhcms-field" style={field}>
            {t.price}
            <input
              inputMode="decimal"
              disabled={!canManage}
              value={profile.starting_price_override ?? ""}
              onChange={(e) =>
                patch({ starting_price_override: e.target.value || null })
              }
            />
          </label>
          <label className="bhcms-check">
            <input
              type="checkbox"
              disabled={!canManage}
              checked={profile.is_featured}
              onChange={(e) => patch({ is_featured: e.target.checked })}
            />
            {t.featured}
          </label>
        </div>
      </section>

      <section style={panel} className="stack">
        <div role="tablist" className="bhcms-tabs">
          {PUBLIC_SITE_LOCALES.map((code) => (
            <button
              type="button"
              role="tab"
              className="bhcms-tab"
              aria-selected={activeLocale === code}
              key={code}
              onClick={() => setActiveLocale(code)}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
        <div style={{ ...grid, marginTop: 16 }}>
          <label className="bhcms-field" style={field}>
            Title
            <input
              maxLength={255}
              disabled={!canManage}
              value={translation.title}
              onChange={(e) => patchTranslation({ title: e.target.value })}
            />
          </label>
          <label className="bhcms-field" style={field}>
            Location
            <input
              disabled={!canManage}
              value={translation.location_label}
              onChange={(e) =>
                patchTranslation({ location_label: e.target.value })
              }
            />
          </label>
          <label className="bhcms-field" style={field}>
            Status label
            <input
              disabled={!canManage}
              value={translation.status_label}
              onChange={(e) =>
                patchTranslation({ status_label: e.target.value })
              }
            />
          </label>
          <label className="bhcms-field" style={field}>
            CTA
            <input
              disabled={!canManage}
              value={translation.cta_label}
              onChange={(e) => patchTranslation({ cta_label: e.target.value })}
            />
          </label>
          <label className="bhcms-field" style={{ ...field, gridColumn: "1 / -1" }}>
            Short description
            <textarea
              rows={3}
              disabled={!canManage}
              value={translation.short_description}
              onChange={(e) =>
                patchTranslation({ short_description: e.target.value })
              }
            />
          </label>
          <label className="bhcms-field" style={{ ...field, gridColumn: "1 / -1" }}>
            Full description
            <textarea
              rows={8}
              disabled={!canManage}
              value={translation.full_description}
              onChange={(e) =>
                patchTranslation({ full_description: e.target.value })
              }
            />
          </label>
          <label className="bhcms-field" style={field}>
            SEO title
            <input
              maxLength={70}
              disabled={!canManage}
              value={translation.seo_title}
              onChange={(e) => patchTranslation({ seo_title: e.target.value })}
            />
          </label>
          <label className="bhcms-field" style={field}>
            Image alt
            <input
              disabled={!canManage}
              value={translation.image_alt}
              onChange={(e) => patchTranslation({ image_alt: e.target.value })}
            />
          </label>
          <label className="bhcms-field" style={{ ...field, gridColumn: "1 / -1" }}>
            SEO description
            <textarea
              rows={3}
              maxLength={180}
              disabled={!canManage}
              value={translation.seo_description}
              onChange={(e) =>
                patchTranslation({ seo_description: e.target.value })
              }
            />
          </label>
        </div>
      </section>

      <section style={panel} className="stack">
        <h2 className="bhcms-section-title">{t.visibility}</h2>
        <div style={grid}>
          {toggles.map((name) => (
            <label key={name} className="bhcms-check">
              <input
                type="checkbox"
                disabled={!canManage}
                checked={Boolean(profile[name])}
                onChange={(e) => patch({ [name]: e.target.checked })}
              />
              {name.replaceAll("_", " ")}
            </label>
          ))}
        </div>
      </section>

      <section style={panel} className="stack">
        <h2 className="bhcms-section-title">{t.media}</h2>
        <div style={grid}>
          {(["cover_image", "hero_image", "og_image"] as const).map(
            (target) => (
              <label className="bhcms-field" style={field} key={target}>
                {target === "cover_image"
                  ? t.cover
                  : target === "hero_image"
                    ? t.hero
                    : t.og}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  disabled={!canMedia || busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadImage(file, target);
                  }}
                />
                <small>{profile[target] ?? "—"}</small>
              </label>
            ),
          )}
        </div>
      </section>

      <section style={panel} className="stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 className="bhcms-section-title">{t.gallery}</h2>
          <label>
            <span className="pub-visually-hidden">{t.add}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif"
              disabled={!canMedia || busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadImage(file, "gallery");
              }}
            />
          </label>
        </div>
        <ol>
          {profile.gallery.map((row, index) => (
            <li
              key={`${row.file}-${index}`}
              style={{ ...grid, padding: 12, border: "1px solid var(--bh-border)", borderRadius: 8, background: "var(--bh-surface)" }}
            >
              <span>
                {index + 1}. {row.filename ?? row.file}
              </span>
              <label className="bhcms-field" style={field}>
                Alt {activeLocale.toUpperCase()}
                <input
                  disabled={!canMedia}
                  value={row[galleryAltKey]}
                  onChange={(e) =>
                    patch({
                      gallery: profile.gallery.map((item, i) =>
                        i === index
                          ? { ...item, [galleryAltKey]: e.target.value }
                          : item,
                      ),
                    })
                  }
                />
              </label>
              <label className="bhcms-field" style={field}>
                Caption {activeLocale.toUpperCase()}
                <input
                  disabled={!canMedia}
                  value={row[galleryCaptionKey]}
                  onChange={(e) =>
                    patch({
                      gallery: profile.gallery.map((item, i) =>
                        i === index
                          ? { ...item, [galleryCaptionKey]: e.target.value }
                          : item,
                      ),
                    })
                  }
                />
              </label>
              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                disabled={!canMedia}
                onClick={() =>
                  patch({
                    gallery: profile.gallery
                      .filter((_, i) => i !== index)
                      .map((item, i) => ({ ...item, sort_order: i })),
                  })
                }
              >
                {t.remove}
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section style={panel} className="stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 className="bhcms-section-title">{t.amenities}</h2>
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            disabled={!canManage}
            onClick={() => {
              const row: ProjectAmenityDto = {
                key: `amenity-${profile.amenities.length + 1}`,
                icon: "parking",
                category: "",
                title_tg: "",
                title_ru: "",
                title_en: "",
                description_tg: "",
                description_ru: "",
                description_en: "",
                sort_order: profile.amenities.length,
                is_visible: true,
              };
              patch({ amenities: [...profile.amenities, row] });
            }}
          >
            {t.add}
          </button>
        </div>
        <div className="stack">
          {profile.amenities.map((row, index) => (
            <div key={`${row.key}-${index}`} style={grid}>
              <label className="bhcms-field" style={field}>
                Key
                <input
                  disabled={!canManage}
                  value={row.key}
                  onChange={(e) =>
                    patch({
                      amenities: profile.amenities.map((item, i) =>
                        i === index ? { ...item, key: e.target.value } : item,
                      ),
                    })
                  }
                />
              </label>
              <label className="bhcms-field" style={field}>
                Icon
                <select
                  disabled={!canManage}
                  value={row.icon}
                  onChange={(e) =>
                    patch({
                      amenities: profile.amenities.map((item, i) =>
                        i === index ? { ...item, icon: e.target.value } : item,
                      ),
                    })
                  }
                >
                  {[
                    "parking",
                    "playground",
                    "security",
                    "elevator",
                    "heating",
                    "green",
                    "gym",
                    "school",
                    "shop",
                    "cctv",
                  ].map((icon) => (
                    <option key={icon}>{icon}</option>
                  ))}
                </select>
              </label>
              <label className="bhcms-field" style={field}>
                Title {activeLocale.toUpperCase()}
                <input
                  disabled={!canManage}
                  value={row[amenityTitleKey]}
                  onChange={(e) =>
                    patch({
                      amenities: profile.amenities.map((item, i) =>
                        i === index
                          ? { ...item, [amenityTitleKey]: e.target.value }
                          : item,
                      ),
                    })
                  }
                />
              </label>
              <label className="bhcms-field" style={field}>
                Description {activeLocale.toUpperCase()}
                <input
                  disabled={!canManage}
                  value={row[amenityDescriptionKey]}
                  onChange={(e) =>
                    patch({
                      amenities: profile.amenities.map((item, i) =>
                        i === index
                          ? { ...item, [amenityDescriptionKey]: e.target.value }
                          : item,
                      ),
                    })
                  }
                />
              </label>
              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                disabled={!canManage}
                onClick={() =>
                  patch({
                    amenities: profile.amenities.filter((_, i) => i !== index),
                  })
                }
              >
                {t.remove}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section style={panel} className="stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 className="bhcms-section-title">{t.documents}</h2>
          <input
            type="file"
            accept="application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            disabled={!canDocuments || busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void uploadDocument(file);
            }}
          />
        </div>
        <ul>
          {profile.documents.map((row, index) => (
            <li
              key={`${row.file}-${index}`}
              style={{ ...grid, padding: 12, border: "1px solid var(--bh-border)", borderRadius: 8, background: "var(--bh-surface)" }}
            >
              <span>{row.filename ?? row.file}</span>
              <label className="bhcms-field" style={field}>
                Title {activeLocale.toUpperCase()}
                <input
                  disabled={!canDocuments}
                  value={row[documentTitleKey]}
                  onChange={(e) =>
                    patch({
                      documents: profile.documents.map((item, i) =>
                        i === index
                          ? { ...item, [documentTitleKey]: e.target.value }
                          : item,
                      ),
                    })
                  }
                />
              </label>
              <label className="bhcms-field" style={field}>
                Type
                <select
                  disabled={!canDocuments}
                  value={row.document_type}
                  onChange={(e) =>
                    patch({
                      documents: profile.documents.map((item, i) =>
                        i === index
                          ? { ...item, document_type: e.target.value }
                          : item,
                      ),
                    })
                  }
                >
                  {[
                    "brochure",
                    "floor_plan",
                    "presentation",
                    "permit_summary",
                    "price_list",
                    "other",
                  ].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label className="bhcms-check">
                <input
                    type="checkbox"
                  disabled={!canDocuments}
                  checked={row.is_public}
                  onChange={(e) =>
                    patch({
                      documents: profile.documents.map((item, i) =>
                        i === index
                          ? { ...item, is_public: e.target.checked }
                          : item,
                      ),
                    })
                  }
                />
                Public
              </label>
              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                disabled={!canDocuments}
                onClick={() =>
                  patch({
                    documents: profile.documents.filter((_, i) => i !== index),
                  })
                }
              >
                {t.remove}
              </button>
            </li>
          ))}
        </ul>
      </section>
      {busy ? <p role="status">{t.uploading}</p> : null}
    </div>
  );
}
