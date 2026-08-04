"use client";

// Ҷамъбасти аудити як сатр: кӣ сохт, кӣ навсозӣ кард, кадом версия.
//
// Ҳамаи моделҳои модули сохтмон аз `TenantOwnedModel` + `VersionedModel`
// меоянд, бинобар ин ҳар сатр ҳамон маҷмӯи майдонҳоро дорад: `created_by`,
// `updated_by`, `created_at`, `updated_at`, `row_version`, `archived_at`.
//
// *** ЧАРО `row_version` НАМОЁН АСТ ***
// Ҳангоми 409 `stale_version` савол ҳамеша як аст: «версияи ман чанд буд ва
// дар сервер чанд аст?». Бе рақами намоён дастгирӣ ҷавоб дода наметавонад.
// Рақам `user-select: all` мегирад, то бо як клик нусхабардорӣ шавад.
//
// *** ЧАРО `<dl>`, НА ҶАДВАЛ ***
// Ин ҷуфтҳои «ном -> қимат» мебошанд, на матритса. Screen reader `<dl>`-ро
// ҳамчун рӯйхати таърифҳо мехонад ва ҳар қиматро бо номи он мепайвандад;
// ҷадвали як-сатра ҳамон чизро бадтар мекард.

import type { CSSProperties, ReactNode } from "react";
import { formatDateTime } from "@buildhub/i18n";
import { useLocale } from "../../../../locale";
import { constructionColors } from "../styles";

export interface ConstructionAuditSummaryProps {
  createdAt?: string | null;
  updatedAt?: string | null;
  /** Номи ТАЙЁР; агар танҳо ID маълум бошад, саҳифа онро худаш ҳал мекунад. */
  createdByName?: string | null;
  updatedByName?: string | null;
  /** `row_version` — қимате, ки ба `expected_version` меравад. */
  rowVersion?: number | null;
  /** `archived_at` — агар пур бошад, сатр бойгонӣ шудааст. */
  archivedAt?: string | null;
  /** Сатрҳои иловагӣ (масалан «Тасдиқ кард», «Санҷид»). */
  extra?: ReactNode;
  /** Реҷаи танг: як сатри уфуқӣ, барои сарлавҳаи саҳифа. */
  compact?: boolean;
  label?: string;
  style?: CSSProperties;
}

export function ConstructionAuditSummary({
  createdAt,
  updatedAt,
  createdByName,
  updatedByName,
  rowVersion,
  archivedAt,
  extra,
  compact = false,
  label,
  style,
}: ConstructionAuditSummaryProps) {
  const { locale, t } = useLocale();

  const unknown = t("construction.common.unknown");
  const regionLabel = label ?? t("construction.audit.title");

  const row = (term: string, value: ReactNode, testId?: string) => (
    <div
      data-testid={testId}
      className={compact ? "row" : "stack"}
      style={compact ? { gap: 4 } : { gap: 2 }}
    >
      <dt style={{ margin: 0, fontSize: 12, color: constructionColors.textMuted }}>{term}</dt>
      <dd style={{ margin: 0, fontSize: 13 }}>{value}</dd>
    </div>
  );

  const when = (iso: string | null | undefined): ReactNode =>
    iso ? <time dateTime={iso}>{formatDateTime(locale, iso)}</time> : <span>{unknown}</span>;

  const who = (name: string | null | undefined): ReactNode =>
    name && name !== "" ? name : t("construction.audit.systemActor");

  return (
    <section aria-label={regionLabel} style={style}>
      <dl
        className={compact ? "row" : "stack"}
        style={
          compact
            ? { margin: 0, gap: 16, flexWrap: "wrap", fontSize: 12 }
            : { margin: 0, gap: 8 }
        }
      >
        {row(
          t("construction.audit.created"),
          <>
            {when(createdAt)}
            {" · "}
            {who(createdByName)}
          </>,
          "construction-audit-created"
        )}

        {row(
          t("construction.audit.updated"),
          <>
            {when(updatedAt)}
            {" · "}
            {who(updatedByName)}
          </>,
          "construction-audit-updated"
        )}

        {rowVersion === null || rowVersion === undefined
          ? null
          : row(
              t("construction.audit.version"),
              <code style={{ userSelect: "all" }}>{rowVersion}</code>,
              "construction-audit-version"
            )}

        {archivedAt
          ? row(
              t("construction.audit.archived"),
              // Матни ошкоро, на танҳо сана: бойгонӣ ҳолати МУҲИМ аст ва
              // набояд танҳо аз рӯи «сана ҳаст/нест» фаҳмида шавад (§28).
              <>
                {t("construction.audit.archivedYes")} · {when(archivedAt)}
              </>,
              "construction-audit-archived"
            )
          : null}

        {extra}
      </dl>
    </section>
  );
}

export default ConstructionAuditSummary;
