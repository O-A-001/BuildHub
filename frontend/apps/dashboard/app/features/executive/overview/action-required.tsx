"use client";

// «Имрӯз диққати шумо лозим» (§26, §27).
//
// *** ҲЕҶ РЕЙТИНГИ ПИНҲОНӢ ***
// Тартиби бандҳо аз СЕРВЕР меояд ва формулаи он ОШКОР аст:
// `priority = severity_weight × impact_weight × overdue_age_factor`.
// Ҳар се зарбкунанда дар `priority_inputs` бармегардад ва ин ҷо ҳамчун
// шарҳи хондашаванда нишон дода мешавад — роҳбар метавонад бипурсад «чаро
// ин банд аввал аст?» ва ҷавоби рақамӣ бигирад.
//
// *** ҲЕҶ КОДИ ХОМ (§127) ***
// `reason_key` калиди i18n аст (`executive.action.<код>`). Агар тарҷума
// набошад, `t()` ХУДИ калидро бармегардонад — маҳз ҳамон ҳолате, ки тест
// онро мебандад. Аз ин рӯ `actionReasonText` fallback-и ошкор дорад.

import Link from "next/link";
import type { ExecutiveActionItem } from "@buildhub/types";
import { IconChevronRight } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_TONES,
  ExecutiveEmptyState,
  ExecutiveStatusBadge,
  countText,
  decimalText,
  executiveColors,
  panelStyle,
  toneFromMap,
  useExecutiveSharedStyles,
} from "../shared";
import { sourceLinkHref } from "./routes";

/** Оҳанги шиддат — ҳамон луғати `SEVERITY_WEIGHTS`-и backend. */
const SEVERITY_TONES: Readonly<Record<string, "danger" | "warning" | "info" | "muted">> = {
  critical: "danger",
  high: "warning",
  medium: "info",
  low: "muted",
};

/** Матни сабаб; калиди ҳалнашуда ба матни умумӣ меафтад, на ба коди хом. */
export function actionReasonText(t: (key: string) => string, item: ExecutiveActionItem): string {
  const translated = t(item.reason_key);
  if (translated !== item.reason_key) return translated;
  const byCode = t(`executive.action.${item.code}`);
  if (byCode !== `executive.action.${item.code}`) return byCode;
  return t("executive.common.unknown");
}

export interface ActionRequiredPanelProps {
  items: readonly ExecutiveActionItem[];
}

export function ActionRequiredPanel({ items }: ActionRequiredPanelProps) {
  const { t, locale } = useLocale();
  useExecutiveSharedStyles();

  return (
    <section
      className="stack"
      style={{ ...panelStyle, padding: 0, gap: 0, overflow: "hidden" }}
      aria-labelledby="bhx-action-required"
    >
      <div
        className="row"
        style={{
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
          padding: "16px 18px 12px",
          borderBottom: `1px solid ${executiveColors.border}`,
        }}
      >
        <div className="stack" style={{ gap: 2, minWidth: 0 }}>
          <h2 id="bhx-action-required" className="bhx-section-title">
            {t("executive.dashboard.actionRequired")}
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("executive.dashboard.actionRequiredHint")}
          </p>
        </div>
        {items.length === 0 ? null : (
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: executiveColors.textMuted,
              fontVariantNumeric: "tabular-nums",
              whiteSpace: "nowrap",
            }}
          >
            {countText(locale, items.length)}
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <ExecutiveEmptyState
          compact
          title={t("executive.dashboard.actionRequiredEmpty")}
          hint=""
        />
      ) : (
        <ol className="bhx-list">
          {items.map((item) => {
            const href = sourceLinkHref(item.source_link);
            const tone = toneFromMap(SEVERITY_TONES, item.severity, "neutral");
            const reason = actionReasonText(t, item);
            return (
              <li
                key={`${item.code}:${item.project_id}`}
                data-testid={`executive-action-${item.code}`}
                data-severity={item.severity}
                className="stack"
                style={{
                  gap: 6,
                  padding: "10px 16px",
                  boxShadow: `inset 3px 0 0 0 ${EXECUTIVE_TONES[tone].dot}`,
                }}
              >
                <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <ExecutiveStatusBadge
                    code={item.severity}
                    namespace="executive.severity"
                    toneMap={SEVERITY_TONES}
                  />
                  <strong style={{ fontSize: 14, color: executiveColors.text }}>{reason}</strong>
                  <span className="muted" style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
                    {`${t("executive.dashboard.occurrences")}: ${countText(locale, item.count)}`}
                  </span>
                </div>

                <div className="row" style={{ gap: 10, flexWrap: "wrap", fontSize: 13 }}>
                  {href === null ? (
                    <span>{`${item.project_code} — ${item.project_name}`}</span>
                  ) : (
                    <Link
                      href={href}
                      className="bhx-focusable"
                      style={{ display: "inline-flex", alignItems: "center", gap: 2 }}
                    >
                      {`${item.project_code} — ${item.project_name}`}
                      <IconChevronRight size={14} />
                    </Link>
                  )}
                  <span className="muted">
                    {`${t("executive.dashboard.impactWeight")}: ${t(
                      `executive.impact.${item.impact}`
                    )}`}
                  </span>
                </div>

                {/* §27 — формулаи ОШКОР, на «модели ҳушманд». */}
                <details style={{ fontSize: 12, color: executiveColors.textMuted }}>
                  <summary
                    className="bhx-focusable"
                    style={{ cursor: "pointer", fontVariantNumeric: "tabular-nums" }}
                  >
                    {`${t("executive.dashboard.priority")}: ${decimalText(
                      locale,
                      item.priority,
                      4
                    )}`}
                  </summary>
                  <ul style={{ margin: "6px 0 0", paddingInlineStart: 18 }}>
                    <li>
                      {`${t("executive.dashboard.severityWeight")}: ${decimalText(
                        locale,
                        item.priority_inputs.severity_weight,
                        2
                      )}`}
                    </li>
                    <li>
                      {`${t("executive.dashboard.impactWeight")}: ${decimalText(
                        locale,
                        item.priority_inputs.impact_weight,
                        2
                      )}`}
                    </li>
                    <li>
                      {`${t("executive.dashboard.ageFactor")}: ${decimalText(
                        locale,
                        item.priority_inputs.overdue_age_factor,
                        2
                      )}`}
                    </li>
                    <li>
                      {`${t("executive.dashboard.overdueDays")}: ${countText(
                        locale,
                        item.priority_inputs.overdue_days
                      )}`}
                    </li>
                  </ul>
                  <p style={{ margin: "6px 0 0" }}>{t("executive.dashboard.priorityHint")}</p>
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
