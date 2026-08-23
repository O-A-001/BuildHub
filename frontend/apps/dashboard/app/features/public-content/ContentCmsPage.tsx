"use client";

// Саҳифаи «Мазмуни сайти оммавӣ» (Phase 4.12).
//
// Масъулият: рӯйхат бо навъ, сохтан/таҳрир бо тарҷумаҳо, ҷадвал, SEO, медиа,
// тартиб, пешнамоиш, нашр ва аз нашр гирифтан.
//
// ҚОИДАҲО:
//   1. Ҳеҷ қоидаи домен ин ҷо такрор намешавад. Тозакунии HTML, валидатсияи
//      нашр ва ҷадвал дар backend мемонанд; саҳифа танҳо рамзи `publish_blockers`
//      -ро локализатсия мекунад.
//   2. Ҳар mutation бо `expected_version` меравад — 409 маънои «касе дигар
//      таҳрир кард» дорад ва саҳифа маълумотро аз нав мегирад.
//   3. Ҳеҷ enum-и хом дар UI: ҳар навъ, ҳолат ва рамзи монеа калиди i18n дорад.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";

import {
  Badge,
  Button,
  EmptyState,
  IconAdd,
  IconDown,
  IconInbox,
  IconLock,
  IconUp,
  PageHeader,
  Panel,
  bhColors,
  type BhTone,
} from "@buildhub/ui";
import { useLocale } from "../../locale";
import { cmsPanel, usePublicSiteStyles } from "../website-settings/styles";

import { resolveContentApi } from "./api";
import {
  PUBLIC_BANNER_PLACEMENTS,
  PUBLIC_CONTENT_TYPES,
  type PublicBannerPlacement,
  type PublicContentApi,
  type PublicContentCategoryDto,
  type PublicContentPageDto,
  type PublicContentTranslationBody,
  type PublicContentType,
} from "./types";

const LOCALES = ["tg", "ru", "en"] as const;
type ContentLocale = (typeof LOCALES)[number];

const panel: React.CSSProperties = cmsPanel;
const field: React.CSSProperties = { display: "grid", gap: 6, marginBottom: 12, minWidth: 0 };

/** Оҳанги ҳолати саҳифа — матни ҳолат ҳамеша дар плейт ҳаст. */
const STATUS_TONES: Readonly<Record<string, BhTone>> = {
  draft: "neutral",
  scheduled: "info",
  published: "success",
  unpublished: "warning",
  archived: "muted",
};

/** Ҳолати муҳаррир — маҳз ҳамон майдонҳое, ки API қабул мекунад. */
interface EditorState {
  id: string | null;
  rowVersion: number;
  contentType: PublicContentType;
  slug: string;
  status: string;
  category: string;
  displayOrder: number;
  isFeatured: boolean;
  coverImage: string;
  ogImage: string;
  publishAt: string;
  unpublishAt: string;
  promoStartsAt: string;
  promoEndsAt: string;
  promoBadge: string;
  bannerPlacement: PublicBannerPlacement | "";
  bannerLinkUrl: string;
  translations: Record<ContentLocale, PublicContentTranslationBody>;
}

function emptyTranslations(): Record<ContentLocale, PublicContentTranslationBody> {
  return {
    tg: { locale: "tg" },
    ru: { locale: "ru" },
    en: { locale: "en" },
  };
}

function editorFrom(page: PublicContentPageDto | null, type: PublicContentType): EditorState {
  const translations = emptyTranslations();
  for (const row of page?.translations ?? []) {
    if ((LOCALES as readonly string[]).includes(row.locale)) {
      translations[row.locale as ContentLocale] = {
        locale: row.locale,
        title: row.title,
        summary: row.summary,
        body_html: row.body_html,
        seo_title: row.seo_title,
        seo_description: row.seo_description,
        cta_label: row.cta_label,
        cta_url: row.cta_url,
        image_alt: row.image_alt,
      };
    }
  }
  return {
    id: page?.id ?? null,
    rowVersion: page?.row_version ?? 0,
    contentType: page?.content_type ?? type,
    slug: page?.slug ?? "",
    status: page?.status ?? "draft",
    category: page?.category ?? "",
    displayOrder: page?.display_order ?? 0,
    isFeatured: page?.is_featured ?? false,
    coverImage: page?.cover_image ?? "",
    ogImage: page?.og_image ?? "",
    publishAt: page?.publish_at?.slice(0, 16) ?? "",
    unpublishAt: page?.unpublish_at?.slice(0, 16) ?? "",
    promoStartsAt: page?.promo_starts_at?.slice(0, 16) ?? "",
    promoEndsAt: page?.promo_ends_at?.slice(0, 16) ?? "",
    promoBadge: page?.promo_badge ?? "",
    bannerPlacement: page?.banner_placement ?? "",
    bannerLinkUrl: page?.banner_link_url ?? "",
    translations,
  };
}

/** `datetime-local` → ISO ё `null`; қимати вайрон ҳеҷ гоҳ фиристода намешавад. */
function toIso(value: string): string | null {
  if (value.trim() === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function bodyFrom(editor: EditorState) {
  const promotion = editor.contentType === "promotion";
  const banner = editor.contentType === "banner";
  return {
    slug: editor.slug.trim().toLowerCase(),
    category: editor.category || null,
    display_order: editor.displayOrder,
    is_featured: editor.isFeatured,
    cover_image: editor.coverImage || null,
    og_image: editor.ogImage || null,
    publish_at: toIso(editor.publishAt),
    unpublish_at: toIso(editor.unpublishAt),
    // Майдони «бегона» умуман фиристода намешавад: backend онро бо навъ
    // мебандад ва ҳар қимати иловагӣ 400 медиҳад.
    ...(promotion
      ? {
          promo_starts_at: toIso(editor.promoStartsAt),
          promo_ends_at: toIso(editor.promoEndsAt),
          promo_badge: editor.promoBadge,
        }
      : {}),
    ...(banner
      ? {
          banner_placement: editor.bannerPlacement,
          banner_link_url: editor.bannerLinkUrl,
        }
      : {}),
    translations: LOCALES.map((locale) => editor.translations[locale]).filter(
      (row) => (row.title ?? "") !== "" || (row.body_html ?? "") !== "",
    ),
  };
}

export interface ContentCmsPageProps {
  /** Тазриқи API барои тест; дар маҳсулот аз `useAuth().client` ҳал мешавад. */
  api?: PublicContentApi | null;
}

export function ContentCmsPage({ api: injected }: ContentCmsPageProps = {}) {
  usePublicSiteStyles();
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const api = useMemo(
    () => injected ?? resolveContentApi(client),
    [injected, client],
  );

  const canView = hasPermission("public_site.view");
  const canManage = hasPermission("public_site.manage");
  const canPreview = hasPermission("public_site.preview");
  const canPublish = hasPermission("public_site.publish");

  const [type, setType] = useState<PublicContentType>("news");
  const [pages, setPages] = useState<PublicContentPageDto[]>([]);
  const [categories, setCategories] = useState<PublicContentCategoryDto[]>([]);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [editorLocale, setEditorLocale] = useState<ContentLocale>("tg");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canView) {
      setLoading(false);
      return;
    }
    if (api === null) {
      setLoading(false);
      setError(t("publicContent.loadFailed"));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [nextPages, nextCategories] = await Promise.all([
        api.pages.list({ content_type: type }),
        api.categories.list({ content_type: type }),
      ]);
      setPages(nextPages);
      setCategories(nextCategories);
    } catch {
      setError(t("publicContent.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [api, canView, t, type]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = useCallback(
    async (action: () => Promise<unknown>, message: string) => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        await action();
        setNotice(message);
        await load();
        return true;
      } catch (caught) {
        const code = (caught as { code?: string } | null)?.code;
        setError(code ? t(`error.${code}`) : t("publicContent.loadFailed"));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [load, t],
  );

  const save = useCallback(async () => {
    if (!editor || api === null) return;
    const body = bodyFrom(editor);
    const ok = await run(async () => {
      if (editor.id === null) {
        await api.pages.create({ content_type: editor.contentType, ...body });
      } else {
        await api.pages.update(editor.id, body, editor.rowVersion);
      }
    }, t("publicContent.saved"));
    if (ok) setEditor(null);
  }, [api, editor, run, t]);

  const preview = useCallback(
    async (page: PublicContentPageDto) => {
      if (api === null) return;
      await run(async () => {
        const token = await api.pages.preview(page.id);
        // Токен ба clipboard меравад, на ба URL-и саҳифа: он кӯтоҳмуддат аст
        // ва набояд дар таърихи браузер ё log-и proxy монад.
        await navigator.clipboard?.writeText(token.token);
      }, t("publicContent.previewCopied"));
    },
    [api, run, t],
  );

  const move = useCallback(
    async (page: PublicContentPageDto, delta: number) => {
      if (api === null) return;
      const ids = pages.map((row) => row.id);
      const from = ids.indexOf(page.id);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= ids.length) return;
      const next = [...ids];
      const moved = next.splice(from, 1)[0];
      if (moved === undefined) return;
      next.splice(to, 0, moved);
      await run(() => api.pages.reorder(type, next), t("publicContent.saved"));
    },
    [api, pages, run, t, type],
  );

  if (!canView) {
    return (
      <div className="stack">
        <PageHeader title={t("publicContent.title")} />
        <Panel>
          <EmptyState
            icon={<IconLock size={22} />}
            title={t("publicContent.deniedTitle")}
            hint={t("publicContent.deniedText")}
          />
        </Panel>
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHeader
        title={t("publicContent.title")}
        subtitle={t("publicContent.subtitle")}
        actions={
          <Button
            variant="primary"
            icon={<IconAdd size={16} />}
            // `api === null` = adapter умуман васл нашудааст. Бе ин шарт
            // муҳаррир метавонист муҳаррирро кушояд, ҳамаи майдонҳоро пур
            // кунад ва «Сабт»-ро занад — `save()` ХОМӮШОНА бармегашт ва кор
            // гум мешуд. Хатои вазъият аллакай дар боло нишон дода шудааст.
            disabled={!canManage || busy || api === null}
            onClick={() => setEditor(editorFrom(null, type))}
          >
            {t("publicContent.action.create")}
          </Button>
        }
      />

      {/* Навъи мазмун — тугмаҳои aria-pressed; интихобшуда графити пур аст. */}
      <nav aria-label={t("publicContent.title")} className="bhcms-toolbar">
        {PUBLIC_CONTENT_TYPES.map((value) => (
          <Button
            key={value}
            variant={type === value ? "dark" : "secondary"}
            size="sm"
            onClick={() => {
              setType(value);
              setEditor(null);
            }}
            aria-pressed={type === value}
          >
            {t(`publicContent.type.${value}`)}
          </Button>
        ))}
      </nav>

      {error ? (
        <p role="alert" className="bhcms-note" data-kind="danger" style={{ fontWeight: 600 }}>
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="bhcms-note" data-kind="success" style={{ fontWeight: 600 }}>
          {notice}
        </p>
      ) : null}

      <section style={panel}>
        {loading ? (
          <p role="status" className="muted" style={{ margin: 0 }}>
            {t("common.loading")}
          </p>
        ) : pages.length === 0 && error !== null ? (
          // Ҳолати «холӣ» ҳангоми ХАТО дурӯғ мебуд: «ҳанӯз ҳеҷ чиз нест» ба
          // муҳаррир мегӯяд, ки мазмун вуҷуд надорад, ҳол он ки он танҳо бор
          // НАШУД — ва муҳаррир метавонист нусхаи дуюми ҳамон хабарро созад.
          // Худи хато дар боло бо `role="alert"` истодааст.
          null
        ) : pages.length === 0 ? (
          <EmptyState
            icon={<IconInbox size={22} />}
            title={t("publicContent.empty.title")}
            hint={t("publicContent.empty.text")}
          />
        ) : (
          <div className="bhcms-table-wrap">
            <table className="bhcms-table">
              <caption className="sr-only">{t("publicContent.title")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("publicContent.field.title")}</th>
                  <th scope="col">{t("publicContent.field.slug")}</th>
                  <th scope="col">{t("publicContent.status")}</th>
                  <th scope="col">{t("publicContent.blockers")}</th>
                  <th scope="col" style={{ textAlign: "end" }}>
                    {t("publicContent.action.edit")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {pages.map((page) => (
                  <tr key={page.id}>
                    <td>
                      <CellLabel>{t("publicContent.field.title")}</CellLabel>
                      <strong>{page.translations[0]?.title || page.slug}</strong>
                    </td>
                    <td>
                      <CellLabel>{t("publicContent.field.slug")}</CellLabel>
                      <code>{page.slug}</code>
                    </td>
                    <td>
                      <CellLabel>{t("publicContent.status")}</CellLabel>
                      <Badge tone={STATUS_TONES[page.status] ?? "neutral"} withDot>
                        {t(`publicContent.status.${page.status}`)}
                      </Badge>
                    </td>
                    <td>
                      <CellLabel>{t("publicContent.blockers")}</CellLabel>
                      <span style={{ color: bhColors.textMuted }}>
                        {page.publish_blockers.length === 0
                          ? "—"
                          : page.publish_blockers
                              .map((code) => t(`publicContent.blocker.${code}`))
                              .join("; ")}
                      </span>
                    </td>
                    <td>
                      <CellLabel>{t("publicContent.action.edit")}</CellLabel>
                      <span className="bhcms-toolbar" style={{ justifyContent: "flex-end" }}>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!canManage || busy}
                          onClick={() => setEditor(editorFrom(page, type))}
                        >
                          {t("publicContent.action.edit")}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          iconOnly
                          icon={<IconUp size={16} />}
                          disabled={!canManage || busy}
                          onClick={() => void move(page, -1)}
                          aria-label={`${t("publicContent.action.moveUp")}: ${page.slug}`}
                        />
                        <Button
                          variant="secondary"
                          size="sm"
                          iconOnly
                          icon={<IconDown size={16} />}
                          disabled={!canManage || busy}
                          onClick={() => void move(page, 1)}
                          aria-label={`${t("publicContent.action.moveDown")}: ${page.slug}`}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={!canPreview || busy}
                          onClick={() => void preview(page)}
                        >
                          {t("publicContent.action.preview")}
                        </Button>
                        {page.status === "published" ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={!canPublish || busy}
                            onClick={() =>
                              void run(
                                () => api!.pages.unpublish(page.id, page.row_version),
                                t("publicContent.unpublished"),
                              )
                            }
                          >
                            {t("publicContent.action.unpublish")}
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={!canPublish || busy || page.publish_blockers.length > 0}
                            onClick={() =>
                              void run(
                                () => api!.pages.publish(page.id, page.row_version),
                                t("publicContent.published"),
                              )
                            }
                          >
                            {t("publicContent.action.publish")}
                          </Button>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editor ? (
        <form
          style={panel}
          aria-label={t("publicContent.action.edit")}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="bhcms-field" style={field}>
            {/* Ишора БЕРУН аз `<label>` аст: матни дохили label ба номи
                дастрасии майдон меафтад, ва «Slug Пас аз нашр иваз намешавад»
                номи бемаънӣ мешуд. `aria-describedby` маҳз барои ҳамин аст. */}
            <label htmlFor="content-slug">{t("publicContent.field.slug")}</label>
            <input
              id="content-slug"
              aria-describedby="content-slug-hint"
              value={editor.slug}
              // Slug пас аз нашр ТАҒЙИРНОПАЗИР аст (backend 409 медиҳад);
              // майдон ҳамон ҷо ғайрифаъол мешавад, то корбар хатои беҳуда
              // нагирад.
              disabled={editor.status === "published"}
              onChange={(event) =>
                setEditor({ ...editor, slug: event.currentTarget.value })
              }
            />
            <small id="content-slug-hint">{t("publicContent.field.slugHint")}</small>
          </div>

          {categories.length > 0 ? (
            <label className="bhcms-field" style={field}>
              <span>{t("publicContent.field.category")}</span>
              <select
                value={editor.category}
                onChange={(event) =>
                  setEditor({ ...editor, category: event.currentTarget.value })
                }
              >
                <option value="">—</option>
                {categories.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name_tg || row.name_ru || row.name_en || row.slug}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="bhcms-check" style={{ marginBottom: 12 }}>
            <span>{t("publicContent.field.isFeatured")}</span>
            <input
              type="checkbox"
              checked={editor.isFeatured}
              onChange={(event) =>
                setEditor({ ...editor, isFeatured: event.currentTarget.checked })
              }
            />
          </label>

          <label className="bhcms-field" style={field}>
            <span>{t("publicContent.field.coverImage")}</span>
            <input
              value={editor.coverImage}
              onChange={(event) =>
                setEditor({ ...editor, coverImage: event.currentTarget.value })
              }
            />
          </label>

          <fieldset className="bhcms-fieldset" style={{ marginBottom: 12 }}>
            <legend>{t("publicContent.schedule")}</legend>
            <label className="bhcms-field" style={field}>
              <span>{t("publicContent.field.publishAt")}</span>
              <input
                type="datetime-local"
                value={editor.publishAt}
                onChange={(event) =>
                  setEditor({ ...editor, publishAt: event.currentTarget.value })
                }
              />
            </label>
            <label className="bhcms-field" style={field}>
              <span>{t("publicContent.field.unpublishAt")}</span>
              <input
                type="datetime-local"
                value={editor.unpublishAt}
                onChange={(event) =>
                  setEditor({ ...editor, unpublishAt: event.currentTarget.value })
                }
              />
            </label>
            <small>{t("publicContent.schedule.hint")}</small>
          </fieldset>

          {editor.contentType === "promotion" ? (
            <fieldset className="bhcms-fieldset" style={{ marginBottom: 12 }}>
              <legend>{t("publicContent.type.promotion")}</legend>
              <label className="bhcms-field" style={field}>
                <span>{t("publicContent.field.promoBadge")}</span>
                <input
                  value={editor.promoBadge}
                  onChange={(event) =>
                    setEditor({ ...editor, promoBadge: event.currentTarget.value })
                  }
                />
              </label>
              <label className="bhcms-field" style={field}>
                <span>{t("publicContent.field.promoStartsAt")}</span>
                <input
                  type="datetime-local"
                  value={editor.promoStartsAt}
                  onChange={(event) =>
                    setEditor({ ...editor, promoStartsAt: event.currentTarget.value })
                  }
                />
              </label>
              <label className="bhcms-field" style={field}>
                <span>{t("publicContent.field.promoEndsAt")}</span>
                <input
                  type="datetime-local"
                  value={editor.promoEndsAt}
                  onChange={(event) =>
                    setEditor({ ...editor, promoEndsAt: event.currentTarget.value })
                  }
                />
              </label>
            </fieldset>
          ) : null}

          {editor.contentType === "banner" ? (
            <fieldset className="bhcms-fieldset" style={{ marginBottom: 12 }}>
              <legend>{t("publicContent.type.banner")}</legend>
              <label className="bhcms-field" style={field}>
                <span>{t("publicContent.field.bannerPlacement")}</span>
                <select
                  value={editor.bannerPlacement}
                  onChange={(event) =>
                    setEditor({
                      ...editor,
                      bannerPlacement: event.currentTarget.value as PublicBannerPlacement,
                    })
                  }
                >
                  <option value="">—</option>
                  {PUBLIC_BANNER_PLACEMENTS.map((placement) => (
                    <option key={placement} value={placement}>
                      {t(`publicContent.placement.${placement}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="bhcms-field" style={field}>
                <span>{t("publicContent.field.bannerLinkUrl")}</span>
                <input
                  value={editor.bannerLinkUrl}
                  onChange={(event) =>
                    setEditor({ ...editor, bannerLinkUrl: event.currentTarget.value })
                  }
                />
              </label>
            </fieldset>
          ) : null}

          <fieldset className="bhcms-fieldset" style={{ marginBottom: 12 }}>
            <legend>{t("publicContent.translations")}</legend>
            <div role="tablist" aria-label={t("publicContent.translations")} className="bhcms-tabs">
              {LOCALES.map((locale) => (
                <button
                  key={locale}
                  type="button"
                  role="tab"
                  className="bhcms-tab"
                  aria-selected={editorLocale === locale}
                  onClick={() => setEditorLocale(locale)}
                >
                  {t(`locale.${locale}`)}
                </button>
              ))}
            </div>
            <label className="bhcms-field" style={field}>
              <span>{t("publicContent.field.title")}</span>
              <input
                value={editor.translations[editorLocale].title ?? ""}
                onChange={(event) =>
                  setEditor({
                    ...editor,
                    translations: {
                      ...editor.translations,
                      [editorLocale]: {
                        ...editor.translations[editorLocale],
                        title: event.currentTarget.value,
                      },
                    },
                  })
                }
              />
            </label>
            <label className="bhcms-field" style={field}>
              <span>{t("publicContent.field.summary")}</span>
              <input
                value={editor.translations[editorLocale].summary ?? ""}
                onChange={(event) =>
                  setEditor({
                    ...editor,
                    translations: {
                      ...editor.translations,
                      [editorLocale]: {
                        ...editor.translations[editorLocale],
                        summary: event.currentTarget.value,
                      },
                    },
                  })
                }
              />
            </label>
            <label className="bhcms-field" style={field}>
              <span>{t("publicContent.field.body")}</span>
              <textarea
                style={{ minHeight: 180 }}
                value={editor.translations[editorLocale].body_html ?? ""}
                onChange={(event) =>
                  setEditor({
                    ...editor,
                    translations: {
                      ...editor.translations,
                      [editorLocale]: {
                        ...editor.translations[editorLocale],
                        body_html: event.currentTarget.value,
                      },
                    },
                  })
                }
              />
            </label>
            <label className="bhcms-field" style={field}>
              <span>{t("publicContent.field.seoTitle")}</span>
              <input
                value={editor.translations[editorLocale].seo_title ?? ""}
                onChange={(event) =>
                  setEditor({
                    ...editor,
                    translations: {
                      ...editor.translations,
                      [editorLocale]: {
                        ...editor.translations[editorLocale],
                        seo_title: event.currentTarget.value,
                      },
                    },
                  })
                }
              />
            </label>
            <label className="bhcms-field" style={field}>
              <span>{t("publicContent.field.seoDescription")}</span>
              <input
                value={editor.translations[editorLocale].seo_description ?? ""}
                onChange={(event) =>
                  setEditor({
                    ...editor,
                    translations: {
                      ...editor.translations,
                      [editorLocale]: {
                        ...editor.translations[editorLocale],
                        seo_description: event.currentTarget.value,
                      },
                    },
                  })
                }
              />
            </label>
            <small>{t("publicContent.translations.hint")}</small>
          </fieldset>

          <div className="bhcms-toolbar">
            <Button type="submit" variant="secondary" disabled={!canManage || busy}>
              {t("common.save")}
            </Button>
            <Button variant="ghost" onClick={() => setEditor(null)} disabled={busy}>
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

/** Тамғаи ячейка барои намуди КОРТӢ (≤720px); дар миз пинҳон аст. */
function CellLabel({ children }: { children: string }) {
  return (
    <span className="bhcms-cell-label" aria-hidden="true">
      {children}
    </span>
  );
}
