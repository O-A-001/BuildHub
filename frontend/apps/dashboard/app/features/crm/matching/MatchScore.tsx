"use client";

// Холи мутобиқат — намоиши ЯКХЕЛА дар корт, ҷадвал ва муқоиса.
//
// Хол аз сервер меояд ва ҳеҷ гоҳ дар клиент ҳисоб намешавад. Ин компонент
// ҳатто «сатҳи мувофиқат» (баланд/миёна/паст) намесозад: он ҳадди буриш мебуд,
// яъне қоидаи домен дар frontend. Ба ҷои он рақами хом бо тавзеҳи «аз 100»
// нишон дода мешавад — ҳамон чизе, ки сервер мегӯяд, бе тафсир.
//
// ДАСТРАСӢ: `<meter>` истифода намешавад, зеро дастгирии он дар screen reader-ҳо
// нобаробар аст. Ба ҷои он `role="img"` бо `aria-label`-и матнӣ гузошта шудааст:
// корбари screen reader «72 аз 100»-ро мешунавад, на «72».

import type { CSSProperties } from "react";
import { useLocale } from "../../../locale";
import { crmColors } from "../shared/components";
import { labelled } from "./reasons";

export interface MatchScoreProps {
  /** 0..100 — маҳз он чи сервер додааст. */
  score: number;
  /** Намуди фишурда барои ҳуҷайраи ҷадвал. */
  compact?: boolean;
  style?: CSSProperties;
}

/** Ҳиссаи пуршуда, 0..1 — танҳо барои дарозии хати визуалӣ. */
function fraction(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(100, score)) / 100;
}

export function MatchScore({ score, compact = false, style }: MatchScoreProps) {
  const { t } = useLocale();

  // «Хол: 63 / 100» — рақам ва ҳудуд дар матн, то screen reader маънои онро
  // фаҳмонад, на танҳо рақами танҳоро хонад.
  const label = labelled(t("crm.matching.results.score"), `${score} / 100`);
  const width = `${(fraction(score) * 100).toFixed(0)}%`;

  return (
    <div
      className="stack"
      role="img"
      aria-label={label}
      data-score={score}
      style={{ gap: 4, minWidth: compact ? 96 : 132, ...style }}
    >
      <div className="row" style={{ gap: 6, alignItems: "baseline" }}>
        <span
          style={{
            fontSize: compact ? 18 : 24,
            fontWeight: 700,
            lineHeight: 1,
            fontVariantNumeric: "tabular-nums",
            color: crmColors.text,
          }}
        >
          {score}
        </span>
        <span aria-hidden="true" style={{ fontSize: 12, color: crmColors.textMuted }}>
          / 100
        </span>
      </div>
      <span
        aria-hidden="true"
        style={{
          display: "block",
          height: 6,
          borderRadius: 999,
          background: crmColors.border,
          overflow: "hidden",
        }}
      >
        <span
          style={{
            display: "block",
            height: "100%",
            width,
            background: crmColors.accent,
          }}
        />
      </span>
    </div>
  );
}

export default MatchScore;
