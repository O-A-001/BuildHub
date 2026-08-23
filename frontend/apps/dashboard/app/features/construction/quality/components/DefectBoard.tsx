"use client";

// Тахтаи нуқс (kanban) — намуди ИЛОВАГИИ ҳамон рӯйхат.
//
// *** ЧАРО ТАХТА КАШОЛА (drag&drop) НАДОРАД ***
// Гузариши ҳолати нуқс қоидаҳои сахт дорад: `assign` масъул мехоҳад, `resolve`
// далели «баъд» Ё шарҳ, `reopen` сабаби ҳатмӣ, `verify` иҷозати
// `construction.approve`. Кашолаи оддӣ ин ҳамаро пинҳон мекард ва ҳар партоиш
// 422 медод. Тахта ҷои НАМОИШ аст; амал дар саҳифаи нуқс, дар назди майдонҳои
// худ иҷро мешавад.
//
// *** ЧАРО СУТУНҲО МАҲДУДАНД ***
// `verified`, `rejected` ва `cancelled` ҳолатҳои ХОТИМАВӢанд: сутуни онҳо ҳар
// моҳ дарозтар мешуд ва тахта хонданашаванда мегашт. Онҳо дар ҷадвал бо филтри
// ҳолат дида мешаванд (`?status=verified`).

import Link from "next/link";
import type { CSSProperties } from "react";
import { useLocale } from "../../../../locale";
import {
  ConstructionEmptyState,
  ConstructionPriorityBadge,
  constructionColors,
} from "../../shared";
import type { ConstructionDefectListItem } from "@buildhub/types";
import { DEFECT_BOARD_COLUMNS, QUALITY_NAMESPACES, qualityRoutes } from "../constants";

export interface DefectBoardProps {
  rows: readonly ConstructionDefectListItem[];
  /** Оё сатр «мӯҳлаташ гузашта» аст — ҳисоби он дар саҳифа мемонад. */
  isOverdue: (row: ConstructionDefectListItem) => boolean;
  loading?: boolean;
  style?: CSSProperties;
}

/**
 * Сатрҳоро аз рӯи ҳолат тақсим мекунад.
 *
 * Ҳолати НОШИНОС (масалан ҳолати нави backend) ба сутуни охирин намеафтад ва
 * умуман нишон дода намешавад — вагарна нуқси `cancelled` дар сутуни «ҳал шуд»
 * пайдо мешуд ва прораб онро кори тайёр мешумурд. Шумораи умумӣ дар сарлавҳаи
 * саҳифа аз `count`-и сервер гирифта мешавад, бинобар ин фарқ ноаён намемонад.
 */
export function groupByStatus(
  rows: readonly ConstructionDefectListItem[]
): Record<string, ConstructionDefectListItem[]> {
  const groups: Record<string, ConstructionDefectListItem[]> = {};
  for (const status of DEFECT_BOARD_COLUMNS) groups[status] = [];
  for (const row of rows) {
    const bucket = groups[row.status];
    if (bucket !== undefined) bucket.push(row);
  }
  return groups;
}

export function DefectBoard({ rows, isOverdue, loading = false, style }: DefectBoardProps) {
  const { t } = useLocale();
  const groups = groupByStatus(rows);

  if (!loading && rows.length === 0) {
    return (
      <ConstructionEmptyState
        variant="noResults"
        title={t("construction.defects.emptyTitle")}
        hint={t("construction.defects.emptyHint")}
      />
    );
  }

  return (
    <div className="bhq-board" style={style}>
      {DEFECT_BOARD_COLUMNS.map((status) => {
        const items = groups[status] ?? [];
        return (
          <section
            key={status}
            className="bhq-board-column"
            aria-label={`${t(`${QUALITY_NAMESPACES.defectStatus}.${status}`)} (${items.length})`}
          >
            <h3
              style={{
                margin: "0 0 10px",
                fontSize: 12,
                fontWeight: 600,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                color: constructionColors.textMuted,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
              }}
            >
              <span>{t(`${QUALITY_NAMESPACES.defectStatus}.${status}`)}</span>
              <span
                style={{
                  fontVariantNumeric: "tabular-nums",
                  background: constructionColors.surfaceSunken,
                  color: constructionColors.textStrong,
                  borderRadius: 999,
                  padding: "0 8px",
                  lineHeight: "20px",
                  letterSpacing: 0,
                }}
              >
                {items.length}
              </span>
            </h3>
            {items.length === 0 ? (
              <p style={{ margin: 0, fontSize: 12, color: constructionColors.textMuted }}>
                {t("construction.common.none")}
              </p>
            ) : (
              items.map((row) => (
                <Link
                  key={row.id}
                  href={qualityRoutes.defect(row.id)}
                  className="bhq-board-card bhc-focusable"
                >
                  <span
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 8,
                      fontSize: 12,
                      color: constructionColors.textMuted,
                    }}
                  >
                    <span style={{ fontVariantNumeric: "tabular-nums" }}>{row.short_code}</span>
                    {isOverdue(row) ? (
                      <span style={{ color: constructionColors.danger, fontWeight: 600 }}>
                        {t("construction.defects.overdueBadge")}
                      </span>
                    ) : null}
                  </span>
                  <span style={{ display: "block", fontWeight: 600, margin: "4px 0" }}>
                    {row.title}
                  </span>
                  <span style={{ display: "block", fontSize: 12, color: constructionColors.textMuted }}>
                    {row.location_label === "" ? t("construction.common.notSet") : row.location_label}
                  </span>
                  <span style={{ display: "inline-flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                    <ConstructionPriorityBadge
                      code={row.severity}
                      namespace={QUALITY_NAMESPACES.defectSeverity}
                    />
                    {row.reopened_count > 0 ? (
                      <ConstructionPriorityBadge
                        label={`${t("construction.defects.reopenedBadge")} ×${row.reopened_count}`}
                        tone="warning"
                      />
                    ) : null}
                  </span>
                </Link>
              ))
            )}
          </section>
        );
      })}
    </div>
  );
}
