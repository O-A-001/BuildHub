"use client";

// Галереяи далелҳо (сурат, ҳуҷҷат, варақаи ченкунӣ).
//
// *** ЧАРО ИН ҶО ҲЕҶ `<img src="...">`-и МУСТАҚИМ НЕСТ ***
// Ҳамаи serializer-ҳои далели backend URL-и файлро ҚАСДАН намедиҳанд. Шарҳи
// худи backend (`serializers_defect.py`): «Гузоштани URL-и имзошуда дар ҳар
// ҷавоби рӯйхат маънои онро дошт, ки истиноди кӯтоҳумр ба log, ба таърихи
// браузер ва ба screenshot мерафт — бе ягон сабти "кӣ кай гирифт"». Бинобар ин
// боркашӣ ҲАМЕША аз `POST …/download/` мегузарад ва компонент танҳо
// `onDownload(item)` даъват мекунад. Агар саҳифа URL-и кӯтоҳумрро аллакай
// гирифта бошад, он метавонад онро тавассути `previewUrl` диҳад.
//
// *** ШАКЛИ ВУРУД — `ConstructionEvidenceItem`, НА САТРИ ХОМ ***
// Чор serializer-и далел чор номи гуногун барои ҳамон майдонҳо доранд
// (`file_name`/`original_filename`/`filename`, `file_size`/`size`,
// `captured_at`/`taken_at`). Табдил дар `contracts.ts` аст — ниг. шарҳи он
// файл. Ин ҷо танҳо шакли НОРМАЛИЗОНИДАШУДА қабул мешавад, бинобар ин домени
// нав наметавонад «хомӯшона» майдони нодурустро диҳад.
//
// *** §28 ***
// Ҳолати файл (`pending`/`ready`/`failed`) ҳеҷ гоҳ танҳо бо ранг нест: ҳар
// корт нишонаи МАТНӢ дорад ва тугмаи боркашӣ барои файли омоданашуда баста
// мешавад бо сабаби ошкоро.

import type { CSSProperties } from "react";
import { formatDate } from "@buildhub/i18n";
import { IconDownload, IconPhoto, bhRadius } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import type { ConstructionEvidenceItem } from "../contracts";
import { constructionColors, useConstructionSharedStyles } from "../styles";
import { ConstructionEmptyState, ConstructionLoadingState } from "./primitives";
import { ConstructionStatusBadge } from "./ConstructionStatusBadge";

/** Ҳолати файл, ки маънои «омода» дорад (`apps.files.models.FileObject`). */
export const EVIDENCE_READY_STATUS = "ready";

/** Ҳаҷм бо байт -> матни хондашаванда. Пеши 1024, на 1000 (қоидаи storage). */
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${kilobytes.toFixed(kilobytes < 10 ? 1 : 0)} KB`;
  const megabytes = kilobytes / 1024;
  if (megabytes < 1024) return `${megabytes.toFixed(megabytes < 10 ? 1 : 0)} MB`;
  return `${(megabytes / 1024).toFixed(1)} GB`;
}

/** Оё ин файли сурат аст? Танҳо аз рӯи `content_type` — на аз рӯи васеъшавӣ. */
export function isImageEvidence(item: ConstructionEvidenceItem): boolean {
  return item.contentType.startsWith("image/");
}

export interface ConstructionEvidenceGalleryProps {
  items: readonly ConstructionEvidenceItem[];
  loading?: boolean;
  /**
   * Боркашӣ. Компонент ҳеҷ URL намесозад — саҳифа `POST …/download/`-ро
   * даъват мекунад ва худаш равзанаро мекушояд.
   */
  onDownload?: (item: ConstructionEvidenceItem) => void;
  /** Хориҷ кардани далел (агар корбар иҷозат дошта бошад). */
  onRemove?: (item: ConstructionEvidenceItem) => void;
  /**
   * URL-и КӮТОҲУМРи пешнамоиш, агар саҳифа онро аллакай гирифта бошад.
   *
   * `null` бармегардонед, агар URL нест — он гоҳ корт нишонаи матнӣ мегирад.
   */
  previewUrl?: (item: ConstructionEvidenceItem) => string | null;
  /** Namespace-и i18n барои `kind` (`construction.evidenceKind` пешфарз). */
  kindNamespace?: string;
  emptyTitle?: string;
  emptyHint?: string;
  /** Номи минтақа барои screen reader. */
  label?: string;
  style?: CSSProperties;
}

export function ConstructionEvidenceGallery({
  items,
  loading = false,
  onDownload,
  onRemove,
  previewUrl,
  kindNamespace = "construction.evidenceKind",
  emptyTitle,
  emptyHint,
  label,
  style,
}: ConstructionEvidenceGalleryProps) {
  const { locale, t } = useLocale();
  useConstructionSharedStyles();

  const regionLabel = label ?? t("construction.evidence.title");

  if (loading && items.length === 0) {
    return (
      <section aria-label={regionLabel} style={style}>
        <ConstructionLoadingState rows={2} />
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section aria-label={regionLabel} style={style}>
        <ConstructionEmptyState
          compact
          title={emptyTitle ?? t("construction.evidence.empty")}
          hint={emptyHint ?? t("construction.evidence.emptyHint")}
        />
      </section>
    );
  }

  return (
    <section aria-label={regionLabel} style={style}>
      <ul
        style={{
          listStyle: "none",
          margin: 0,
          padding: 0,
          display: "grid",
          gap: 12,
          gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
        }}
      >
        {items.map((item) => {
          const ready = item.fileStatus === EVIDENCE_READY_STATUS;
          const name = item.fileName === "" ? t("construction.evidence.unnamed") : item.fileName;
          const url = previewUrl ? previewUrl(item) : null;
          const size = formatFileSize(item.size);

          return (
            <li
              key={item.id}
              data-file-status={item.fileStatus}
              data-kind={item.kind || undefined}
              className="stack"
              style={{
                gap: 6,
                border: `1px solid ${constructionColors.border}`,
                borderRadius: bhRadius.lg,
                padding: 12,
                background: constructionColors.surface,
                minWidth: 0,
              }}
            >
              {url && isImageEvidence(item) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={url}
                  // `alt` аз сарлавҳа меояд, агар бошад; вагарна номи файл.
                  // Сатри холӣ ин ҷо НОДУРУСТ мебуд: сурат мазмуни маънодор
                  // аст, на ороиш.
                  alt={item.caption === "" ? name : item.caption}
                  style={{
                    width: "100%",
                    height: 120,
                    objectFit: "cover",
                    borderRadius: bhRadius.md,
                    background: constructionColors.surfaceSunken,
                  }}
                />
              ) : (
                // Ҷойгоҳи бе пешнамоиш: ҳамон баландӣ, то кортҳо ҳамсаф монанд.
                <span
                  aria-hidden="true"
                  style={{
                    display: "grid",
                    placeItems: "center",
                    height: 72,
                    borderRadius: bhRadius.md,
                    background: constructionColors.surfaceSunken,
                    color: constructionColors.textSubtle,
                  }}
                >
                  <IconPhoto size={22} />
                </span>
              )}

              <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                {item.kind === "" ? null : (
                  <ConstructionStatusBadge
                    code={item.kind}
                    namespace={kindNamespace}
                    withDot={false}
                    tone="neutral"
                  />
                )}
                {ready ? null : (
                  <ConstructionStatusBadge
                    code={item.fileStatus}
                    namespace="construction.fileStatus"
                    tone="warning"
                  />
                )}
              </div>

              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, wordBreak: "break-word" }}>
                {name}
              </p>

              {item.caption === "" ? null : (
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                  {item.caption}
                </p>
              )}

              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                {size === "" ? null : <span>{size}</span>}
                {size !== "" && item.capturedAt ? " · " : null}
                {item.capturedAt ? (
                  <time dateTime={item.capturedAt}>{formatDate(locale, item.capturedAt)}</time>
                ) : null}
              </p>

              <div className="row" style={{ gap: 8 }}>
                {onDownload ? (
                  <button
                    type="button"
                    className="bh-btn"
                    data-variant="secondary"
                    data-size="sm"
                    disabled={!ready}
                    onClick={() => onDownload(item)}
                    // Номи дастрас номи ФАЙЛРО дар бар мегирад: дар галерея
                    // даҳҳо тугмаи «Боргирӣ» мешавад ва бе ин корбари screen
                    // reader онҳоро фарқ карда наметавонист.
                    aria-label={`${t("construction.common.download")}: ${name}`}
                  >
                    <IconDownload size={14} />
                    {t("construction.common.download")}
                  </button>
                ) : null}
                {onRemove ? (
                  <button
                    type="button"
                    className="bh-btn"
                    data-variant="ghost"
                    data-size="sm"
                    onClick={() => onRemove(item)}
                    aria-label={`${t("construction.common.remove")}: ${name}`}
                  >
                    {t("construction.common.remove")}
                  </button>
                ) : null}
              </div>

              {ready ? null : (
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                  {t("construction.evidence.notReady")}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default ConstructionEvidenceGallery;
