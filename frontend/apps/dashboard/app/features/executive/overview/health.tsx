"use client";

// Намоиши САЛОМАТИИ лоиҳа (§28, §29, §91, §138).
//
// *** ҲЕҶ SCORE-И BLACK-BOX ***
// Backend рейтинги 0–100 намедиҳад ва ин ҷо низ сохта намешавад. Ҳар лоиҳа
// ШАШ ченаки мустақил дорад, ҳар ченак ҷазои худро (`points`) ва САБАБИ
// тарҷумашудаи худро (`reason_key`) нишон медиҳад. Роҳбар бояд битавонад
// бипурсад «чаро сурх?» ва ҷавоби матнӣ бигирад.
//
// *** РАНГ ЯГОНА ҲОМИЛИ МАЪНО НЕСТ (§28) ***
// Ҳар ҳолат ҳамеша бо МАТН низ нишон дода мешавад (`ExecutiveStatusBadge`
// матнро ҳамеша render мекунад), ва ҷазо ҳамчун рақам дар паҳлӯи он меистад.

import Link from "next/link";
import type { ReactNode } from "react";
import type {
  ExecutiveHealthCounts,
  ExecutiveHealthDimension,
  ExecutiveProjectHealth,
  ExecutiveProjectListRow,
} from "@buildhub/types";
import { IconWarning, bhRadius } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_NAMESPACES,
  EXECUTIVE_TONES,
  ExecutiveStatusBadge,
  HEALTH_TONES,
  countText,
  executiveColors,
  panelStyle,
  toneFromMap,
  useExecutiveSharedStyles,
} from "../shared";
import { executiveRoutes } from "./routes";

/** Оҳанги ҳолати ЯК ченак (`good|warning|critical|unknown`). */
const DIMENSION_TONES: Readonly<Record<string, "success" | "warning" | "danger" | "muted">> = {
  good: "success",
  warning: "warning",
  critical: "danger",
  unknown: "muted",
};

/**
 * Матни ҳолати ЧЕНАК.
 *
 * Луғати `executive.healthStatus.*` ин ҷо кор НАМЕКУНАД: он ҳолати УМУМИИ
 * лоиҳаро (`healthy|watch|at_risk|critical`) ном мебарад, ҳол он ки ченак
 * луғати дигар дорад (`good|warning|critical|unknown`). Омехта кардани онҳо
 * ба badge-и «Номаълум» дар назди ҳар ченаки солим мебурд.
 */
const DIMENSION_STATUS_KEYS: Readonly<Record<string, string>> = {
  good: "executive.targetStatus.good",
  warning: "executive.targetStatus.warning",
  critical: "executive.targetStatus.critical",
  unknown: "executive.common.unknown",
};

// =============================================================================
// 1. Тақсими саломатии портфел
// =============================================================================

export interface HealthDistributionProps {
  counts: ExecutiveHealthCounts;
  total: number;
}

/**
 * Чор ҳолати саломатӣ бо шумора — ЯК навори ҷамъшуда + афсона.
 *
 * `health_counts`-и backend ҳар чор калидро ҲАМЕША медиҳад (ҳатто бо сифр),
 * бинобар ин ин ҷо ҳеҷ калиди «нопадид» нест ва сохтори блок устувор мемонад.
 *
 * Навор `aria-hidden` аст: маълумоти расмӣ афсона бо нишонаи матнӣ ва рақам
 * аст (§28). Фоизи паҳно танҳо ГЕОМЕТРИЯ аст ва ба корбар нишон дода
 * намешавад.
 */
export function HealthDistribution({ counts, total }: HealthDistributionProps) {
  const { t, locale } = useLocale();
  useExecutiveSharedStyles();
  const order: (keyof ExecutiveHealthCounts)[] = ["healthy", "watch", "at_risk", "critical"];
  const sum = order.reduce((acc, status) => acc + (counts[status] ?? 0), 0);

  return (
    <section className="stack" style={{ ...panelStyle, gap: 14 }} aria-labelledby="bhx-health-dist">
      <div
        className="row"
        style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}
      >
        <div className="stack" style={{ gap: 2, minWidth: 0 }}>
          <h2 id="bhx-health-dist" className="bhx-section-title">
            {t("executive.dashboard.healthDistribution")}
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("executive.dashboard.healthDistributionHint")}
          </p>
        </div>
        <p
          className="muted"
          style={{ margin: 0, fontSize: 12, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}
        >
          {`${t("executive.dashboard.projectsTotal")}: ${countText(locale, total)}`}
        </p>
      </div>

      <div className="bhx-stack-bar" aria-hidden="true">
        {order.map((status) => {
          const count = counts[status] ?? 0;
          if (count <= 0 || sum <= 0) return null;
          return (
            <span
              key={status}
              style={{
                width: `${(count / sum) * 100}%`,
                background: EXECUTIVE_TONES[toneFromMap(HEALTH_TONES, status)].dot,
              }}
            />
          );
        })}
      </div>

      <ul className="bhx-chart-legend" style={{ gap: 18 }}>
        {order.map((status) => (
          <li key={status} className="row" style={{ gap: 8, alignItems: "center" }}>
            <ExecutiveStatusBadge
              code={status}
              namespace={EXECUTIVE_NAMESPACES.healthStatus}
              toneMap={HEALTH_TONES}
            />
            <span
              data-testid={`executive-health-count-${status}`}
              style={{
                fontSize: 16,
                fontWeight: 700,
                fontVariantNumeric: "tabular-nums",
                color: executiveColors.text,
              }}
            >
              {countText(locale, counts[status] ?? 0)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// =============================================================================
// 2. Рӯйхати ченакҳо (§29)
// =============================================================================

export interface HealthDimensionListProps {
  dimensions: readonly ExecutiveHealthDimension[];
  blocking: readonly string[];
}

export function HealthDimensionList({ dimensions, blocking }: HealthDimensionListProps) {
  const { t, locale } = useLocale();
  const blockingSet = new Set(blocking);

  return (
    <ul className="stack" style={{ listStyle: "none", margin: 0, padding: 0, gap: 8 }}>
      {dimensions.map((dimension) => {
        const tone = toneFromMap(DIMENSION_TONES, dimension.status, "neutral");
        const reason = t(dimension.reason_key);
        return (
          <li
            key={dimension.code}
            data-testid={`executive-dimension-${dimension.code}`}
            data-status={dimension.status}
            className="stack"
            style={{
              gap: 4,
              padding: "8px 12px",
              borderRadius: bhRadius.lg,
              border: `1px solid ${executiveColors.border}`,
              borderLeft: `3px solid ${EXECUTIVE_TONES[tone].dot}`,
              background: executiveColors.surface,
            }}
          >
            <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <strong style={{ fontSize: 13 }}>
                {t(`${EXECUTIVE_NAMESPACES.healthMetric}.${dimension.code}`)}
              </strong>
              <ExecutiveStatusBadge
                code={dimension.status}
                tone={tone}
                labelKey={DIMENSION_STATUS_KEYS[dimension.status] ?? "executive.common.unknown"}
              />
              {/* Ҷазо ҳамчун РАҚАМ — ҷамъи онҳо худи `score` аст. */}
              <span
                className="muted"
                style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}
                data-testid={`executive-dimension-points-${dimension.code}`}
              >
                {`${t("executive.health.points")}: ${countText(locale, dimension.points)}`}
              </span>
              {blockingSet.has(dimension.code) ? (
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    fontSize: 12,
                    color: executiveColors.danger,
                    fontWeight: 600,
                  }}
                >
                  <IconWarning size={14} />
                  {t("executive.health.blocking")}
                </span>
              ) : null}
            </div>
            {/* Сабаб бо МАТН — ранг такрори визуалист, на маънои ягона. */}
            <span style={{ fontSize: 13 }}>{reason}</span>
          </li>
        );
      })}
    </ul>
  );
}

// =============================================================================
// 3. Блоки пурраи саломатии як лоиҳа
// =============================================================================

export interface HealthPanelProps {
  health: ExecutiveProjectHealth;
  /** Сарлавҳаи ихтиёрӣ (дар корти рӯйхат лозим нест). */
  title?: string;
  footer?: ReactNode;
}

export function HealthPanel({ health, title, footer }: HealthPanelProps) {
  const { t, locale } = useLocale();

  return (
    <section className="stack" style={{ ...panelStyle, gap: 12 }}>
      {title === undefined ? null : <h2 className="bhx-section-title">{title}</h2>}

      <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <ExecutiveStatusBadge
          code={health.status}
          namespace={EXECUTIVE_NAMESPACES.healthStatus}
          toneMap={HEALTH_TONES}
        />
        {/* Ҳолати СИСТЕМАВӢ ҳеҷ гоҳ пинҳон намешавад (§138). */}
        <span className="muted" style={{ fontSize: 12 }}>
          {`${t("executive.health.systemStatus")}: `}
        </span>
        <ExecutiveStatusBadge
          code={health.system_status}
          namespace={EXECUTIVE_NAMESPACES.healthStatus}
          toneMap={HEALTH_TONES}
        />
        <span
          className="muted"
          style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}
          data-testid="executive-health-score"
        >
          {`${t("executive.health.score")}: ${countText(locale, health.score)}`}
        </span>
      </div>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("executive.health.scoreExplained")}
      </p>

      {health.override === null ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("executive.health.noOverride")}
        </p>
      ) : (
        <div
          className="stack"
          data-testid="executive-health-override"
          style={{ gap: 4, fontSize: 13 }}
        >
          <strong>{t("executive.health.override")}</strong>
          <span>{`${t("executive.health.overrideReason")}: ${health.override.reason}`}</span>
        </div>
      )}

      <HealthDimensionList
        dimensions={health.dimensions}
        blocking={health.blocking_dimensions}
      />
      {footer}
    </section>
  );
}

// =============================================================================
// 4. Корти саломатии лоиҳа дар рӯйхат (§91)
// =============================================================================

export interface ProjectHealthCardProps {
  row: ExecutiveProjectListRow;
}

export function ProjectHealthCard({ row }: ProjectHealthCardProps) {
  const { t, locale } = useLocale();
  const tone = toneFromMap(HEALTH_TONES, row.health.status);

  return (
    <article
      data-testid={`executive-project-card-${row.project_id}`}
      className="stack"
      style={{
        ...panelStyle,
        padding: "12px 14px",
        gap: 6,
        borderLeft: `3px solid ${EXECUTIVE_TONES[tone].dot}`,
      }}
    >
      <div
        className="row"
        style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "flex-start" }}
      >
        <Link
          href={executiveRoutes.project(row.project_id)}
          className="bhx-focusable"
          style={{ fontWeight: 600, color: executiveColors.text, minWidth: 0, overflowWrap: "anywhere" }}
        >
          {`${row.project_code} — ${row.project_name}`}
        </Link>
        <ExecutiveStatusBadge
          code={row.health.status}
          namespace={EXECUTIVE_NAMESPACES.healthStatus}
          toneMap={HEALTH_TONES}
        />
      </div>

      <span className="muted" style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
        {`${t("executive.health.score")}: ${countText(locale, row.health.score)}`}
      </span>

      {row.health.blocking_dimensions.length === 0 ? null : (
        <span
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 4,
            fontSize: 12,
            color: executiveColors.danger,
          }}
        >
          <span style={{ flex: "0 0 auto", display: "inline-flex", marginTop: 1 }}>
            <IconWarning size={14} />
          </span>
          <span>
            {`${t("executive.health.blocking")}: ${row.health.blocking_dimensions
              .map((code) => t(`${EXECUTIVE_NAMESPACES.healthMetric}.${code}`))
              .join(", ")}`}
          </span>
        </span>
      )}
    </article>
  );
}
