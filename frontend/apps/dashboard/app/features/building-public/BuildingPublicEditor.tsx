"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { createFilesApi } from "@buildhub/api-client/src/files";
import {
  PUBLIC_SITE_LOCALES,
  type BuildingAmenityDto,
  type BuildingPublicDocumentDto,
  type BuildingPublicGalleryItemDto,
  type BuildingPublicProfileDto,
  type BuildingPublicProfileUpdateBody,
  type BuildingPublicTranslationDto,
  type FloorPublicProfileDto,
  type FloorPublicTranslationDto,
  type PublicSiteLocale,
} from "@buildhub/types";

import { Badge, PageHeader } from "@buildhub/ui";
import { useLocale } from "../../locale";
import { cmsPanel, usePublicSiteStyles } from "../website-settings/styles";

const panel: React.CSSProperties = cmsPanel;
const field: React.CSSProperties = { display: "grid", gap: 6, minWidth: 0 };
const grid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
  gap: 14,
};

const copy = {
  tg: {
    title: "Саҳифаи оммавии бино",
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
    floors: "Ошёнаҳои оммавӣ",
    add: "Илова",
    remove: "Ҳазф",
    saved: "Тағйирот нигоҳ дошта шуд",
    selected: "Интихобшуда",
    bulkPublish: "Нашри интихобшуда",
    bulkHide: "Пинҳон кардани интихобшуда",
    floorPlan: "Нақшаи ошёна",
  },
  ru: {
    title: "Публичная страница здания",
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
    floors: "Публичные этажи",
    add: "Добавить",
    remove: "Удалить",
    saved: "Изменения сохранены",
    selected: "Выбрано",
    bulkPublish: "Опубликовать выбранные",
    bulkHide: "Скрыть выбранные",
    floorPlan: "План этажа",
  },
  en: {
    title: "Public building page",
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
    floors: "Public floors",
    add: "Add",
    remove: "Remove",
    saved: "Changes saved",
    selected: "Selected",
    bulkPublish: "Publish selected",
    bulkHide: "Hide selected",
    floorPlan: "Floor plan",
  },
} as const;

function emptyBuildingTranslation(
  locale: PublicSiteLocale,
): BuildingPublicTranslationDto {
  return {
    locale,
    title: "",
    short_description: "",
    full_description: "",
    public_location: "",
    stage_label: "",
    status_label: "",
    cta_label: "",
    seo_title: "",
    seo_description: "",
    image_alt: "",
  };
}

function emptyFloorTranslation(
  locale: PublicSiteLocale,
): FloorPublicTranslationDto {
  return {
    locale,
    public_label: "",
    plan_alt: "",
    seo_title: "",
    seo_description: "",
  };
}

function normalizeFloor(floor: FloorPublicProfileDto): FloorPublicProfileDto {
  return {
    ...floor,
    translations: PUBLIC_SITE_LOCALES.map(
      (locale) =>
        floor.translations.find((row) => row.locale === locale) ??
        emptyFloorTranslation(locale),
    ),
  };
}

function normalizeProfile(
  profile: BuildingPublicProfileDto,
): BuildingPublicProfileDto {
  return {
    ...profile,
    translations: PUBLIC_SITE_LOCALES.map(
      (locale) =>
        profile.translations.find((row) => row.locale === locale) ??
        emptyBuildingTranslation(locale),
    ),
    floors: profile.floors.map(normalizeFloor),
  };
}

function updateBody(
  profile: BuildingPublicProfileDto,
): BuildingPublicProfileUpdateBody {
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
    show_progress: profile.show_progress,
    show_completion_date: profile.show_completion_date,
    show_floors: profile.show_floors,
    show_available_units: profile.show_available_units,
    show_prices: profile.show_prices,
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
    floors: profile.floors.map((floor) => ({
      floor: floor.floor,
      expected_version: floor.row_version,
      public_identifier: floor.public_identifier,
      is_visible: floor.is_visible,
      display_order: Number(floor.display_order),
      plan_image: floor.plan_image,
      show_unit_numbers: floor.show_unit_numbers,
      show_prices: floor.show_prices,
      show_statuses: floor.show_statuses,
      show_areas: floor.show_areas,
      translations: floor.translations,
    })),
  } as BuildingPublicProfileUpdateBody;
}

function message(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    return String(error.message);
  }
  return "Request failed";
}

export function BuildingPublicEditor({ buildingId }: { buildingId: string }) {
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
  const [profile, setProfile] = useState<BuildingPublicProfileDto | null>(null);
  const [activeLocale, setActiveLocale] = useState<PublicSiteLocale>("tg");
  const [selectedFloors, setSelectedFloors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canManage = hasPermission("buildings.public_manage");
  const canMedia =
    hasPermission("buildings.public_media_manage") &&
    hasPermission("file.upload");
  const canDocuments =
    hasPermission("buildings.public_document_manage") &&
    hasPermission("file.upload");
  const canPreview = hasPermission("buildings.public_preview");
  const canPublish = hasPermission("buildings.public_publish");
  const canManageFloors = hasPermission("floors.public_manage");
  const canPublishFloors = hasPermission("floors.public_publish");

  const load = useCallback(async () => {
    setError(null);
    try {
      setProfile(
        normalizeProfile(await client.publicSite.buildings.get(buildingId)),
      );
      setDirty(false);
    } catch (caught) {
      setError(message(caught));
    }
  }, [buildingId, client]);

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

  const patch = (values: Partial<BuildingPublicProfileDto>) => {
    setProfile((current) => (current ? { ...current, ...values } : current));
    setDirty(true);
  };
  const patchTranslation = (values: Partial<BuildingPublicTranslationDto>) => {
    if (!profile) return;
    patch({
      translations: profile.translations.map((row) =>
        row.locale === activeLocale ? { ...row, ...values } : row,
      ),
    });
  };
  const patchFloor = (
    floorId: string,
    values: Partial<FloorPublicProfileDto>,
  ) => {
    if (!profile) return;
    patch({
      floors: profile.floors.map((row) =>
        row.floor === floorId ? { ...row, ...values } : row,
      ),
    });
  };
  const patchFloorTranslation = (
    floorId: string,
    values: Partial<FloorPublicTranslationDto>,
  ) => {
    const floor = profile?.floors.find((row) => row.floor === floorId);
    if (!floor) return;
    patchFloor(floorId, {
      translations: floor.translations.map((row) =>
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
          await client.publicSite.buildings.update(
            buildingId,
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
    try {
      const result =
        profile.publication_status === "published"
          ? await client.publicSite.buildings.unpublish(
              buildingId,
              profile.row_version,
            )
          : await client.publicSite.buildings.publish(
              buildingId,
              profile.row_version,
            );
      setProfile(normalizeProfile(result));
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
      const result = await client.publicSite.buildings.preview(buildingId);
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
        category: "public-buildings",
        isPrivate: false,
      });
      if (target === "gallery") {
        const row: BuildingPublicGalleryItemDto = {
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
      } else {
        patch({ [target]: uploaded.id });
      }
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
        category: "public-building-documents",
        isPrivate: false,
      });
      const row: BuildingPublicDocumentDto = {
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

  const uploadFloorPlan = async (floorId: string, file: File) => {
    setBusy(true);
    setError(null);
    try {
      const uploaded = await files.uploadFile(file, {
        category: "public-floor-plans",
        isPrivate: false,
      });
      patchFloor(floorId, { plan_image: uploaded.id });
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  };

  const floorPublication = async (floor: FloorPublicProfileDto) => {
    setBusy(true);
    setError(null);
    try {
      const result =
        floor.publication_status === "published"
          ? await client.publicSite.floors.unpublish(
              floor.floor,
              floor.row_version,
            )
          : await client.publicSite.floors.publish(
              floor.floor,
              floor.row_version,
            );
      patchFloor(floor.floor, normalizeFloor(result));
      setDirty(false);
      await load();
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  };

  const floorPreview = async (floorId: string) => {
    setBusy(true);
    setError(null);
    try {
      const result = await client.publicSite.floors.preview(floorId);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  };

  const bulkFloors = async (action: "publish" | "hide") => {
    if (!profile || !selectedFloors.length) return;
    setBusy(true);
    setError(null);
    try {
      const selected = profile.floors.filter((row) =>
        selectedFloors.includes(row.floor),
      );
      const result = await client.publicSite.buildings.bulkFloors(
        buildingId,
        action,
        selected.map((row) => ({
          floor: row.floor,
          expected_version: row.row_version,
        })),
      );
      patch({ floors: result.map(normalizeFloor) });
      setSelectedFloors([]);
      setDirty(false);
      await load();
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  };

  if (!profile) {
    return error ? (
      <p className="error" role="alert">
        {error}
      </p>
    ) : (
      <p>Loading…</p>
    );
  }

  const translation =
    profile.translations.find((row) => row.locale === activeLocale) ??
    emptyBuildingTranslation(activeLocale);
  const localized = <T extends string>(prefix: T) =>
    `${prefix}_${activeLocale}` as `${T}_${PublicSiteLocale}`;
  const galleryAltKey = localized("alt");
  const galleryCaptionKey = localized("caption");
  const amenityTitleKey = localized("title");
  const amenityDescriptionKey = localized("description");
  const documentTitleKey = localized("title");
  const toggles: Array<keyof BuildingPublicProfileDto> = [
    "show_progress",
    "show_completion_date",
    "show_floors",
    "show_available_units",
    "show_prices",
    "show_documents",
    "show_amenities",
  ];

  return (
    <div className="stack">
      <PageHeader
        title={t.title}
        backHref={`/buildings/${buildingId}`}
        backLabel="Building"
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
            Public slug
            <input
              disabled={
                !canManage || profile.publication_status === "published"
              }
              value={profile.public_slug}
              onChange={(event) => patch({ public_slug: event.target.value })}
            />
          </label>
          <label className="bhcms-field" style={field}>
            Display order
            <input
              type="number"
              min={0}
              disabled={!canManage}
              value={profile.display_order}
              onChange={(event) =>
                patch({ display_order: Number(event.target.value) })
              }
            />
          </label>
          <label className="bhcms-field" style={field}>
            Progress
            <input
              type="number"
              min={0}
              max={100}
              disabled={!canManage}
              value={profile.public_progress}
              onChange={(event) =>
                patch({ public_progress: Number(event.target.value) })
              }
            />
          </label>
          <label className="bhcms-field" style={field}>
            Stage
            <input
              disabled={!canManage}
              value={profile.public_stage}
              onChange={(event) => patch({ public_stage: event.target.value })}
            />
          </label>
          <label className="bhcms-check">
            <input
              type="checkbox"
              disabled={!canManage}
              checked={profile.is_featured}
              onChange={(event) => patch({ is_featured: event.target.checked })}
            />
            Featured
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
          {(
            [
              ["title", "Title"],
              ["public_location", "Location"],
              ["status_label", "Status label"],
              ["stage_label", "Stage label"],
              ["cta_label", "CTA label"],
              ["seo_title", "SEO title"],
              ["image_alt", "Image alt"],
            ] as const
          ).map(([name, label]) => (
            <label className="bhcms-field" style={field} key={name}>
              {label}
              <input
                disabled={!canManage}
                value={translation[name]}
                onChange={(event) =>
                  patchTranslation({ [name]: event.target.value })
                }
              />
            </label>
          ))}
          {(
            [
              ["short_description", "Short description", 3],
              ["full_description", "Full description", 7],
              ["seo_description", "SEO description", 3],
            ] as const
          ).map(([name, label, rows]) => (
            <label className="bhcms-field" style={{ ...field, gridColumn: "1 / -1" }} key={name}>
              {label}
              <textarea
                rows={rows}
                disabled={!canManage}
                value={translation[name]}
                onChange={(event) =>
                  patchTranslation({ [name]: event.target.value })
                }
              />
            </label>
          ))}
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
                onChange={(event) => patch({ [name]: event.target.checked })}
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
                {target.replaceAll("_", " ")}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  disabled={!canMedia || busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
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
          <input
            type="file"
            aria-label={t.add}
            accept="image/png,image/jpeg,image/webp,image/avif"
            disabled={!canMedia || busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadImage(file, "gallery");
            }}
          />
        </div>
        <ol>
          {profile.gallery.map((row, index) => (
            <li key={`${row.file}-${index}`} style={{ ...grid, padding: 12, border: "1px solid var(--bh-border)", borderRadius: 8, background: "var(--bh-surface)" }}>
              <span>{row.filename ?? row.file}</span>
              <label className="bhcms-field" style={field}>
                Alt {activeLocale.toUpperCase()}
                <input
                  disabled={!canMedia}
                  value={row[galleryAltKey]}
                  onChange={(event) =>
                    patch({
                      gallery: profile.gallery.map((item, itemIndex) =>
                        itemIndex === index
                          ? {
                              ...item,
                              [galleryAltKey]: event.target.value,
                            }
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
                  onChange={(event) =>
                    patch({
                      gallery: profile.gallery.map((item, itemIndex) =>
                        itemIndex === index
                          ? {
                              ...item,
                              [galleryCaptionKey]: event.target.value,
                            }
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
                      .filter((_, itemIndex) => itemIndex !== index)
                      .map((item, itemIndex) => ({
                        ...item,
                        sort_order: itemIndex,
                      })),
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
              const row: BuildingAmenityDto = {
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
        <ol>
          {profile.amenities.map((row, index) => (
            <li key={`${row.key}-${index}`} style={{ ...grid, padding: 12, border: "1px solid var(--bh-border)", borderRadius: 8, background: "var(--bh-surface)" }}>
              <label className="bhcms-field" style={field}>
                Key
                <input
                  disabled={!canManage}
                  value={row.key}
                  onChange={(event) =>
                    patch({
                      amenities: profile.amenities.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, key: event.target.value }
                          : item,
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
                  onChange={(event) =>
                    patch({
                      amenities: profile.amenities.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, icon: event.target.value }
                          : item,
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
                    "accessibility",
                    "storage",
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
                  onChange={(event) =>
                    patch({
                      amenities: profile.amenities.map((item, itemIndex) =>
                        itemIndex === index
                          ? {
                              ...item,
                              [amenityTitleKey]: event.target.value,
                            }
                          : item,
                      ),
                    })
                  }
                />
              </label>
              <label className="bhcms-field" style={field}>
                Description
                <input
                  disabled={!canManage}
                  value={row[amenityDescriptionKey]}
                  onChange={(event) =>
                    patch({
                      amenities: profile.amenities.map((item, itemIndex) =>
                        itemIndex === index
                          ? {
                              ...item,
                              [amenityDescriptionKey]: event.target.value,
                            }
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
                    amenities: profile.amenities.filter(
                      (_, itemIndex) => itemIndex !== index,
                    ),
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
          <h2 className="bhcms-section-title">{t.documents}</h2>
          <input
            type="file"
            aria-label={t.add}
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
            disabled={!canDocuments || busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadDocument(file);
            }}
          />
        </div>
        <ol>
          {profile.documents.map((row, index) => (
            <li key={`${row.file}-${index}`} style={{ ...grid, padding: 12, border: "1px solid var(--bh-border)", borderRadius: 8, background: "var(--bh-surface)" }}>
              <span>{row.filename ?? row.file}</span>
              <label className="bhcms-field" style={field}>
                Type
                <select
                  disabled={!canDocuments}
                  value={row.document_type}
                  onChange={(event) =>
                    patch({
                      documents: profile.documents.map((item, itemIndex) =>
                        itemIndex === index
                          ? {
                              ...item,
                              document_type: event.target.value,
                            }
                          : item,
                      ),
                    })
                  }
                >
                  {[
                    "brochure",
                    "building_plan",
                    "technical_overview",
                    "permit_summary",
                    "price_list",
                    "presentation",
                    "other",
                  ].map((kind) => (
                    <option key={kind}>{kind}</option>
                  ))}
                </select>
              </label>
              <label className="bhcms-field" style={field}>
                Title {activeLocale.toUpperCase()}
                <input
                  disabled={!canDocuments}
                  value={row[documentTitleKey]}
                  onChange={(event) =>
                    patch({
                      documents: profile.documents.map((item, itemIndex) =>
                        itemIndex === index
                          ? {
                              ...item,
                              [documentTitleKey]: event.target.value,
                            }
                          : item,
                      ),
                    })
                  }
                />
              </label>
              <label className="bhcms-check">
                <input
                  type="checkbox"
                  disabled={!canDocuments}
                  checked={row.is_public}
                  onChange={(event) =>
                    patch({
                      documents: profile.documents.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, is_public: event.target.checked }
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
                    documents: profile.documents.filter(
                      (_, itemIndex) => itemIndex !== index,
                    ),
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
          <div>
            <h2 className="bhcms-section-title">{t.floors}</h2>
            <p>
              {t.selected}: {selectedFloors.length}
            </p>
          </div>
          <div className="row">
            {canPublishFloors ? (
              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                disabled={busy || dirty || !selectedFloors.length}
                onClick={() => void bulkFloors("publish")}
              >
                {t.bulkPublish}
              </button>
            ) : null}
            {canManageFloors ? (
              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                disabled={busy || dirty || !selectedFloors.length}
                onClick={() => void bulkFloors("hide")}
              >
                {t.bulkHide}
              </button>
            ) : null}
          </div>
        </div>
        <div className="stack">
          {profile.floors.map((floor) => {
            const floorTranslation =
              floor.translations.find((row) => row.locale === activeLocale) ??
              emptyFloorTranslation(activeLocale);
            return (
              <article key={floor.floor} style={{ ...panel, padding: 14 }} className="stack">
                <header
                  className="row"
                  style={{ justifyContent: "space-between" }}
                >
                  <label className="bhcms-check">
                    <input
                      type="checkbox"
                      checked={selectedFloors.includes(floor.floor)}
                      onChange={(event) =>
                        setSelectedFloors((current) =>
                          event.target.checked
                            ? [...current, floor.floor]
                            : current.filter((id) => id !== floor.floor),
                        )
                      }
                    />
                    <strong>
                      {floorTranslation.public_label || floor.public_identifier}
                    </strong>
                  </label>
                  <div className="row">
                    <span>
                      {floor.publication_status} · v{floor.row_version}
                    </span>
                    {canPreview ? (
                      <button
                        type="button"
                        className="bh-btn"
                        data-variant="secondary"
                        disabled={busy}
                        onClick={() => void floorPreview(floor.floor)}
                      >
                        {t.preview}
                      </button>
                    ) : null}
                    {canPublishFloors ? (
                      <button
                        type="button"
                        className="bh-btn"
                        data-variant="secondary"
                        disabled={busy || dirty}
                        onClick={() => void floorPublication(floor)}
                      >
                        {floor.publication_status === "published"
                          ? t.unpublish
                          : t.publish}
                      </button>
                    ) : null}
                  </div>
                </header>
                <div style={{ ...grid, marginTop: 14 }}>
                  <label className="bhcms-field" style={field}>
                    Public identifier
                    <input
                      disabled={
                        !canManageFloors ||
                        floor.publication_status === "published"
                      }
                      value={floor.public_identifier}
                      onChange={(event) =>
                        patchFloor(floor.floor, {
                          public_identifier: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label className="bhcms-field" style={field}>
                    Display order
                    <input
                      type="number"
                      disabled={!canManageFloors}
                      value={floor.display_order}
                      onChange={(event) =>
                        patchFloor(floor.floor, {
                          display_order: Number(event.target.value),
                        })
                      }
                    />
                  </label>
                  <label className="bhcms-field" style={field}>
                    Label {activeLocale.toUpperCase()}
                    <input
                      disabled={!canManageFloors}
                      value={floorTranslation.public_label}
                      onChange={(event) =>
                        patchFloorTranslation(floor.floor, {
                          public_label: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label className="bhcms-field" style={field}>
                    Plan alt {activeLocale.toUpperCase()}
                    <input
                      disabled={!canManageFloors}
                      value={floorTranslation.plan_alt}
                      onChange={(event) =>
                        patchFloorTranslation(floor.floor, {
                          plan_alt: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label className="bhcms-field" style={field}>
                    {t.floorPlan}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/avif"
                      disabled={!canMedia || busy}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void uploadFloorPlan(floor.floor, file);
                      }}
                    />
                    <small>{floor.plan_image ?? "—"}</small>
                  </label>
                  {(
                    [
                      "is_visible",
                      "show_unit_numbers",
                      "show_prices",
                      "show_statuses",
                      "show_areas",
                    ] as const
                  ).map((name) => (
                    <label key={name} className="bhcms-check">
                      <input
                        type="checkbox"
                        disabled={!canManageFloors}
                        checked={floor[name]}
                        onChange={(event) =>
                          patchFloor(floor.floor, {
                            [name]: event.target.checked,
                          })
                        }
                      />
                      {name.replaceAll("_", " ")}
                    </label>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
