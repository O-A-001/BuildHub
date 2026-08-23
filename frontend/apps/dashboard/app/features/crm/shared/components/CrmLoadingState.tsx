"use client";

// Ҳолати боркунӣ: скелет + эълони `aria-live`.
//
// ЧАРО `aria-live`: скелет танҳо ЧАШМӢ аст (`aria-hidden`), ва бе матни зинда
// корбари screen reader пас аз пахши «Ҷустуҷӯ» ҳеҷ чиз намешунид — саҳифа
// «хомӯш» мешуд. Барои ҳамин ҳар ҳолати боркунӣ як `role="status"`-и ноаён
// дорад, ки `crm.common.loading`-ро эълон мекунад.

import type { CSSProperties } from "react";
import { useLocale } from "../../../../locale";
import { crmColors, panelStyle, useCrmSharedStyles } from "./styles";

export interface CrmSkeletonProps {
  /** Бари сатр: рақам (px) ё сатри CSS (`"60%"`). */
  width?: number | string;
  height?: number;
  style?: CSSProperties;
}

/** Як хати скелет. Ҳамеша `aria-hidden` — матни воқеӣ дар `role="status"` аст. */
export function CrmSkeleton({ width = "100%", height = 12, style }: CrmSkeletonProps) {
  useCrmSharedStyles();
  return (
    <span className="crm-skeleton" aria-hidden="true" style={{ width, height, ...style }} />
  );
}

export type CrmLoadingVariant = "block" | "inline" | "panel";

export interface CrmLoadingStateProps {
  /** Матни эълон; пешфарз — `crm.common.loading`. */
  label?: string;
  /** Шумораи хатҳои скелет (танҳо барои `block`/`panel`). */
  rows?: number;
  variant?: CrmLoadingVariant;
  style?: CSSProperties;
}

export function CrmLoadingState({
  label,
  rows = 3,
  variant = "block",
  style,
}: CrmLoadingStateProps) {
  const { t } = useLocale();
  useCrmSharedStyles();

  const text = label ?? t("crm.common.loading");
  const count = Math.max(1, rows);

  if (variant === "inline") {
    return (
      <span className="row" role="status" aria-live="polite" style={{ gap: 8, ...style }}>
        <CrmSkeleton width={80} />
        <span style={{ fontSize: 13, color: crmColors.textMuted }}>{text}</span>
      </span>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="stack"
      style={{ gap: 12, ...(variant === "panel" ? panelStyle : null), ...style }}
    >
      {Array.from({ length: count }, (_unused, index) => (
        <CrmSkeleton key={index} width={index === count - 1 ? "60%" : "100%"} height={14} />
      ))}
      <span style={{ fontSize: 12, color: crmColors.textMuted }}>{text}</span>
    </div>
  );
}

export default CrmLoadingState;
