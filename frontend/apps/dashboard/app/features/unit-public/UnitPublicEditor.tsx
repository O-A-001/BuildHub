"use client";

// Муҳаррири профили оммавии объект (Phase 4.5, §42).
//
// ҚОИДАҲО:
// * ҳеҷ қоидаи бизнес ин ҷо такрор намешавад — валидатсияи нашр, mapping-и
//   ҳолат ва immutability-и slug дар backend мемонанд; UI танҳо натиҷаро
//   нишон медиҳад;
// * `is_public`/`publication_status` танҳо тавассути publish/unpublish иваз
//   мешаванд — PATCH онҳоро қабул намекунад;
// * ҳар mutation `expected_version` мефиристад; 409 -> диалог ва reload;
// * ҳеҷ маълумоти дохилӣ (муштарӣ, банд, агент, таърихи нарх) ин ҷо намеояд —
//   payload-и `unit_internal_payload` онҳоро надорад.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { createFilesApi } from "@buildhub/api-client/src/files";
import {
  UNIT_PUBLIC_VISIBILITY_FIELDS,
  type UnitPublicProfileDto,
  type UnitPublicProfileUpdateBody,
  type UnitPublicTranslationDto,
  type UnitPublicVisibilityField,
} from "@buildhub/api-client";
import { formatDateTime } from "@buildhub/i18n";
import {
  PUBLIC_SITE_LOCALES,
  type PublicSiteLocale,
  type UnitFeatureValue,
  type UnitMedia,
} from "@buildhub/types";

import { Badge, EmptyState, IconLock, PageHeader, Panel } from "@buildhub/ui";
import { useLocale } from "../../locale";
import { cmsPanel, usePublicSiteStyles } from "../website-settings/styles";
import { pathSlugUrl, subdomainUrl } from "../website-settings/form";
import { UnitPublicDetailLink } from "./UnitPublicDetailLink";
import {
  apiErrorText,
  emptyUnitTranslation,
  isStaleVersionError,
  normalizeUnitProfile,
  publishBlockersOf,
} from "./helpers";

const panel: React.CSSProperties = cmsPanel;
const field: React.CSSProperties = { display: "grid", gap: 6, minWidth: 0 };
const grid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
  gap: 14,
};

/** Форматҳои тасвир, ки backend барои медиаи оммавӣ қабул мекунад. */
const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/avif,image/gif";

type ImageField = "cover_image" | "floor_plan_image";

/** Қимати хусусият барои намоиш (тип аз API — boolean/сатр/адад/null). */
function featureText(
  value: UnitFeatureValue["value"],
  yes: string,
  no: string,
): string {
  if (value === null) return "";
  if (typeof value === "boolean") return value ? yes : no;
  return String(value);
}

export function UnitPublicEditor({ unitId }: { unitId: string }) {
  usePublicSiteStyles();
  const renderLink = (href: string, children: React.ReactNode, className?: string) => (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
  const { client, hasPermission } = useAuth();
  const { locale, t } = useLocale();
  const files = useMemo(() => createFilesApi(), []);

  const [profile, setProfile] = useState<UnitPublicProfileDto | null>(null);
  const [media, setMedia] = useState<UnitMedia[]>([]);
  const [features, setFeatures] = useState<UnitFeatureValue[]>([]);
  const [activeLocale, setActiveLocale] = useState<PublicSiteLocale>("tg");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [blockers, setBlockers] = useState<string[]>([]);
  const [stale, setStale] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [publicSiteBase, setPublicSiteBase] = useState("");

  const canView = hasPermission("units.public_view_config");
  const canManage = hasPermission("units.public_manage");
  const canMedia = hasPermission("units.public_media_manage");
  const canUpload = canMedia && hasPermission("file.upload");
  const canPreview = hasPermission("units.public_preview");
  const canPublish = hasPermission("units.public_publish");

  const handle = useCallback(
    (raised: unknown) => {
      if (isStaleVersionError(raised)) {
        setStale(true);
        return;
      }
      setError(apiErrorText(locale, raised, t("common.unknownError")));
    },
    [locale, t],
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      const next = await client.unitPublic.get(unitId);
      setProfile(normalizeUnitProfile(next));
      setBlockers(next.publish_blockers ?? []);
      setDirty(false);
      setStale(false);
    } catch (raised) {
      setError(apiErrorText(locale, raised, t("unitPublic.loadFailed")));
    }
  }, [client, unitId, locale, t]);

  useEffect(() => {
    if (!canView) return;
    void load();
  }, [canView, load]);

  // Базаи сайти оммавӣ барои истиноди саҳифаи тафсилот (Phase 4.6).
  //
  // Ин дархост ЁРИРАСОН аст: агар ноком шавад, истинод намоиш дода намешавад
  // ва муҳаррир пурра кор мекунад. Домени custom қасдан истифода намешавад —
  // он метавонад тасдиқнашуда бошад ва истиноди мурда медод.
  useEffect(() => {
    if (!canView) return;
    let alive = true;
    void (async () => {
      try {
        const settings = await client.publicSite.settings.get();
        if (!alive) return;
        setPublicSiteBase(
          (subdomainUrl(settings.subdomain) || pathSlugUrl(settings.path_slug)).replace(
            /\/+$/,
            "",
          ),
        );
      } catch {
        if (alive) setPublicSiteBase("");
      }
    })();
    return () => {
      alive = false;
    };
  }, [canView, client]);

  // Медиаи объект ва хусусиятҳо ЁРИРАСОНанд: агар онҳо бор нашаванд, муҳаррир
  // бояд кор кунад — бинобар ин хато танҳо ин блокҳоро холӣ мемонад.
  useEffect(() => {
    if (!canView) return;
    let alive = true;
    const collect = async () => {
      try {
        const page = await client.unitMedia({ unit: unitId, page_size: 100 });
        if (alive) setMedia(page.results);
      } catch {
        if (alive) setMedia([]);
      }
      try {
        const rows = await client.unitFeatures(unitId);
        if (alive) setFeatures(rows);
      } catch {
        if (alive) setFeatures([]);
      }
    };
    void collect();
    return () => {
      alive = false;
    };
  }, [canView, client, unitId]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const patch = (values: Partial<UnitPublicProfileDto>) => {
    setProfile((current) => (current ? { ...current, ...values } : current));
    setDirty(true);
    setNotice(null);
  };

  const patchTranslation = (values: Partial<UnitPublicTranslationDto>) => {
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
      const body: UnitPublicProfileUpdateBody = {
        public_title: profile.public_title,
        is_featured: profile.is_featured,
        display_order: Number(profile.display_order),
        cover_image: profile.cover_image,
        floor_plan_image: profile.floor_plan_image,
        translations: profile.translations,
      };
      // Slug баъди нашр тағйирнопазир аст — онро тамоман намефиристем, то
      // нигоҳдории оддӣ хатои `UNIT_SLUG_IMMUTABLE` нагирад.
      if (profile.publication_status !== "published") {
        body.public_slug = profile.public_slug;
      }
      for (const name of UNIT_PUBLIC_VISIBILITY_FIELDS) {
        body[name] = profile[name];
      }
      const next = await client.unitPublic.update(
        unitId,
        body,
        profile.row_version,
      );
      setProfile(normalizeUnitProfile(next));
      setBlockers(next.publish_blockers ?? []);
      setDirty(false);
      setNotice(t("unitPublic.saved"));
    } catch (raised) {
      handle(raised);
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setBlockers([]);
    try {
      const next = await client.unitPublic.publish(unitId, profile.row_version);
      setProfile(normalizeUnitProfile(next));
      setDirty(false);
      setNotice(t("unitPublic.publishedNotice"));
    } catch (raised) {
      setBlockers(publishBlockersOf(raised));
      handle(raised);
    } finally {
      setBusy(false);
    }
  };

  const unpublish = async () => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setConfirmUnpublish(false);
    try {
      const next = await client.unitPublic.unpublish(
        unitId,
        profile.row_version,
      );
      setProfile(normalizeUnitProfile(next));
      setDirty(false);
      setNotice(t("unitPublic.unpublishedNotice"));
    } catch (raised) {
      handle(raised);
    } finally {
      setBusy(false);
    }
  };

  const preview = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await client.unitPublic.preview(unitId);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (raised) {
      handle(raised);
    } finally {
      setBusy(false);
    }
  };

  const upload = async (target: ImageField, file: File) => {
    setBusy(true);
    setError(null);
    try {
      const uploaded = await files.uploadFile(file, {
        category: "public-units",
        isPrivate: false,
      });
      patch({ [target]: uploaded.id });
    } catch (raised) {
      handle(raised);
    } finally {
      setBusy(false);
    }
  };

  if (!canView) {
    return (
      <div className="stack">
        <PageHeader title={t("unitPublic.title")} />
        <Panel>
          <EmptyState
            icon={<IconLock size={22} />}
            title={t("unitPublic.deniedTitle")}
            hint={t("unitPublic.deniedText")}
          />
        </Panel>
      </div>
    );
  }

  if (!profile) {
    return error ? (
      <p className="error bhcms-note" role="alert" data-kind="danger">
        {error}
      </p>
    ) : (
      <p role="status" className="muted">
        {t("common.loading")}
      </p>
    );
  }

  const translation =
    profile.translations.find((row) => row.locale === activeLocale) ??
    emptyUnitTranslation(activeLocale);
  const published = profile.publication_status === "published";
  const mediaOptions = media.filter((row) => Boolean(row.file));

  const imageRow = (target: ImageField, label: string) => (
    <div className="stack" style={{ gap: 8, minWidth: 0 }} key={target}>
      <label className="bhcms-field" style={field}>
        <span>{label}</span>
        <select
          disabled={!canMedia || busy}
          value={profile[target] ?? ""}
          onChange={(event) =>
            patch({
              [target]: event.target.value === "" ? null : event.target.value,
            })
          }
        >
          <option value="">{t("unitPublic.media.none")}</option>
          {mediaOptions.map((row) => (
            <option key={row.id} value={row.file}>
              {row.caption || row.original_filename || row.file}
            </option>
          ))}
        </select>
      </label>
      <label className="bhcms-field" style={field}>
        <span>{`${t("unitPublic.media.upload")} — ${label}`}</span>
        <input
          type="file"
          accept={IMAGE_ACCEPT}
          disabled={!canUpload || busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(target, file);
          }}
        />
      </label>
      <small className="muted">
        {profile[target] ?? t("unitPublic.media.none")}
      </small>
    </div>
  );

  return (
    <div className="stack">
      <PageHeader
        title={t("unitPublic.title")}
        backHref={`/units/${unitId}`}
        backLabel={t("unitPublic.backToUnit")}
        renderLink={renderLink}
        badges={
          <Badge tone={published ? "success" : "neutral"} withDot>
            {t(`unitPublic.status.${profile.publication_status}`)}
          </Badge>
        }
        meta={
          <>
            <span>
              {t("unitPublic.publicationStatus")}:{" "}
              {t(`unitPublic.status.${profile.publication_status}`)} ·{" "}
              {t("unitPublic.publicStatus")}:{" "}
              {t(`unitPublic.publicStatus.${profile.public_status}`)} ·{" "}
              {t("unitPublic.version")} {profile.row_version}
            </span>
            <span>
              {t("unitPublic.isPublic")}:{" "}
              {profile.is_public ? t("common.yes") : t("common.no")} ·{" "}
              {t("unitPublic.isPublicHint")}
            </span>
            {profile.published_at ? (
              <span>
                {t("unitPublic.publishedAt")}:{" "}
                {formatDateTime(locale, profile.published_at)}
              </span>
            ) : null}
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
              {t("unitPublic.preview")}
            </button>
          ) : null}
          {canPublish ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="outline"
              disabled={busy || dirty}
              onClick={() => {
                if (published) setConfirmUnpublish(true);
                else void publish();
              }}
            >
              {published ? t("unitPublic.unpublish") : t("unitPublic.publish")}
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
              {t("unitPublic.save")}
            </button>
          ) : null}

          </>
        }
      />
      <UnitPublicDetailLink
        slug={profile.public_slug}
        published={published}
        publicSiteBase={publicSiteBase}
        locale={locale}
        t={t}
      />

      {canManage && dirty ? (
        <p className="bhcms-note" data-kind="info">
          {t("unitPublic.saveFirst")}
        </p>
      ) : null}

      {stale ? (
        <section
          style={{ ...panel, borderLeft: "3px solid var(--bh-danger)" }}
          className="stack"
          role="alertdialog"
          aria-label={t("unitPublic.stale.title")}
        >
          <h2 className="bhcms-section-title">{t("unitPublic.stale.title")}</h2>
          <p>{t("unitPublic.stale.text")}</p>
          <button type="button" className="bh-btn" data-variant="primary" onClick={() => void load()}>
            {t("unitPublic.stale.reload")}
          </button>
        </section>
      ) : null}

      {confirmUnpublish ? (
        <section
          style={{ ...panel, borderLeft: "3px solid var(--bh-danger)" }}
          className="stack"
          role="alertdialog"
          aria-label={t("unitPublic.unpublish")}
        >
          <p>{t("unitPublic.unpublishConfirm")}</p>
          <div className="row">
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              disabled={busy}
              onClick={() => void unpublish()}
            >
              {t("common.confirm")}
            </button>
            <button type="button" className="bh-btn" data-variant="secondary" onClick={() => setConfirmUnpublish(false)}>
              {t("common.cancel")}
            </button>
          </div>
        </section>
      ) : null}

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

      {blockers.length > 0 ? (
        <section
          style={{ ...panel, borderLeft: "3px solid var(--bh-warning)" }}
          className="stack"
          aria-label={t("unitPublic.blockers.title")}
        >
          <h2 className="bhcms-section-title">{t("unitPublic.blockers.title")}</h2>
          <ul>
            {blockers.map((code) => (
              <li key={code}>{t(`unitPublic.blocker.${code}`)}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section style={panel} className="stack">
        <h2 className="bhcms-section-title">{t("unitPublic.section.content")}</h2>
        <div style={grid}>
          <div style={field}>
            <label className="bhcms-field" style={field}>
              <span>{t("unitPublic.field.publicSlug")}</span>
              <input
                disabled={!canManage || published}
                value={profile.public_slug}
                onChange={(event) => patch({ public_slug: event.target.value })}
              />
            </label>
            <small className="muted">
              {t("unitPublic.field.publicSlugLocked")}
            </small>
          </div>
          <div style={field}>
            <label className="bhcms-field" style={field}>
              <span>{t("unitPublic.field.publicTitle")}</span>
              <input
                disabled={!canManage}
                value={profile.public_title}
                onChange={(event) =>
                  patch({ public_title: event.target.value })
                }
              />
            </label>
            <small className="muted">
              {t("unitPublic.field.publicTitleHint")}
            </small>
          </div>
          <label className="bhcms-field" style={field}>
            {t("unitPublic.field.displayOrder")}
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
          <label className="bhcms-check">
            <input
              type="checkbox"
              disabled={!canManage}
              checked={profile.is_featured}
              onChange={(event) => patch({ is_featured: event.target.checked })}
            />
            {t("unitPublic.field.isFeatured")}
          </label>
        </div>
      </section>

      <section style={panel} className="stack">
        <h2 className="bhcms-section-title">{t("unitPublic.section.text")}</h2>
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
              {t(`locale.${code}`)}
            </button>
          ))}
        </div>
        <div style={{ ...grid, marginTop: 16 }}>
          <label className="bhcms-field" style={field}>
            {t("unitPublic.field.publicTitle")} {t(`locale.${activeLocale}`)}
            <input
              disabled={!canManage}
              value={translation.public_title}
              onChange={(event) =>
                patchTranslation({ public_title: event.target.value })
              }
            />
          </label>
          <label className="bhcms-field" style={{ ...field, gridColumn: "1 / -1" }}>
            {t("unitPublic.field.shortDescription")}{" "}
            {t(`locale.${activeLocale}`)}
            <textarea
              rows={3}
              disabled={!canManage}
              value={translation.short_description}
              onChange={(event) =>
                patchTranslation({ short_description: event.target.value })
              }
            />
          </label>
        </div>
      </section>

      <section style={panel} className="stack">
        <h2 className="bhcms-section-title">{t("unitPublic.section.visibility")}</h2>
        <div style={grid}>
          {UNIT_PUBLIC_VISIBILITY_FIELDS.map(
            (name: UnitPublicVisibilityField) => (
              <label key={name} className="bhcms-check">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={profile[name]}
                  onChange={(event) => patch({ [name]: event.target.checked })}
                />
                {t(`unitPublic.show.${name}`)}
              </label>
            ),
          )}
        </div>
      </section>

      <section style={panel} className="stack">
        <h2 className="bhcms-section-title">{t("unitPublic.section.media")}</h2>
        <p className="muted">{t("unitPublic.media.hint")}</p>
        <div style={grid}>
          {imageRow("cover_image", t("unitPublic.field.coverImage"))}
          {imageRow("floor_plan_image", t("unitPublic.field.floorPlanImage"))}
        </div>
        <div className="row">
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            disabled={!canMedia || busy}
            onClick={() => patch({ cover_image: null, floor_plan_image: null })}
          >
            {t("unitPublic.media.clear")}
          </button>
        </div>
      </section>

      <section style={panel} className="stack">
        <h2 className="bhcms-section-title">{t("unitPublic.section.features")}</h2>
        <p className="muted">{t("unitPublic.features.hint")}</p>
        {profile.show_features ? null : (
          <p className="muted">{t("unitPublic.features.hidden")}</p>
        )}
        {features.length === 0 ? (
          <p className="muted">{t("unitPublic.features.empty")}</p>
        ) : (
          <ul>
            {features.map((row) => (
              <li key={row.id}>
                {row.feature_name}:{" "}
                {featureText(row.value, t("common.yes"), t("common.no"))}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
