"use client";

// Муқоисаи объектҳои интихобшуда.
//
// Барои ин ҷадвал ба ҷои `CrmDataTable` ҷадвали худӣ гирифта шудааст ва сабаби
// он сохтории муқоиса аст: сатрҳо МАЙДОНҲОанд, сутунҳо ОБЪЕКТҲО. `CrmDataTable`
// баръакс кор мекунад (сатр = объект), ва «чаппа кардани» он ҳам сортировка ва
// ҳам fallback-и мобилиро бемаъно мекард.
//
// Дар экрани танг ҷадвал ба тарафҳо ҳаракат мекунад (`overflow-x`), вале сутуни
// АВВАЛ (номи майдон) часпида мемонад — вагарна корбар қиматро мебинад, ки
// намедонад он чист.

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { statusLabel } from "@buildhub/i18n";
import type { CrmMatchedUnit } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmCurrency, CrmDecimal, CrmEmptyState, crmColors, panelStyle } from "../shared/components";
import { MatchScore } from "./MatchScore";
import { labelled } from "./reasons";
import { displayPrice, inventoryEnumLabel, type UnitLookups } from "./unitFacts";

export interface MatchCompareProps {
  /** Объектҳои интихобшуда бо ҳамон тартибе, ки корбар онҳоро илова кардааст. */
  matches: readonly CrmMatchedUnit[];
  lookups: UnitLookups;
  maxItems: number;
  onClear: () => void;
  style?: CSSProperties;
}

const cellStyle: CSSProperties = {
  padding: "8px 12px",
  borderBottom: `1px solid ${crmColors.border}`,
  fontSize: 13,
  verticalAlign: "top",
  whiteSpace: "nowrap",
};

const headerCellStyle: CSSProperties = {
  ...cellStyle,
  position: "sticky",
  insetInlineStart: 0,
  background: crmColors.surfaceMuted,
  fontWeight: 600,
  textAlign: "start",
  zIndex: 1,
};

export function MatchCompare({ matches, lookups, maxItems, onClear, style }: MatchCompareProps) {
  const { locale, t } = useLocale();

  const rows: ReadonlyArray<{ key: string; label: string; render: (m: CrmMatchedUnit) => ReactNode }> =
    [
      {
        key: "score",
        label: t("crm.matching.results.score"),
        render: (m) => <MatchScore score={m.score} compact />,
      },
      {
        key: "project",
        label: t("crm.matching.unit.project"),
        render: (m) => lookups.projectName(m.unit.project),
      },
      {
        key: "building",
        label: t("crm.matching.unit.building"),
        render: (m) => lookups.buildingName(m.unit.building),
      },
      {
        key: "area",
        label: t("crm.matching.unit.area"),
        render: (m) => (
          <CrmDecimal value={m.unit.total_area} digits={2} unit={t("crm.matching.unit.areaUnit")} />
        ),
      },
      { key: "rooms", label: t("crm.matching.unit.rooms"), render: (m) => m.unit.rooms },
      { key: "floor", label: t("crm.matching.unit.floor"), render: (m) => m.unit.floor_number },
      {
        key: "finishing",
        label: t("crm.matching.unit.finishing"),
        render: (m) => inventoryEnumLabel(locale, "finishing", m.unit.finishing_type, t),
      },
      {
        key: "view",
        label: t("crm.matching.unit.view"),
        render: (m) => inventoryEnumLabel(locale, "viewType", m.unit.view_type, t),
      },
      {
        key: "price",
        label: t("crm.matching.unit.price"),
        render: (m) => (
          <CrmCurrency value={displayPrice(m.unit)} currency={m.unit.currency} bold />
        ),
      },
      {
        key: "pricePerM2",
        label: t("crm.matching.unit.pricePerM2"),
        render: (m) => <CrmCurrency value={m.unit.price_per_m2} currency={m.unit.currency} />,
      },
      {
        key: "status",
        label: t("crm.matching.unit.status"),
        render: (m) => statusLabel(locale, m.unit.status),
      },
      {
        key: "mismatched",
        label: t("crm.matching.results.mismatched"),
        render: (m) => m.mismatched_reasons.length,
      },
    ];

  return (
    <section
      className="stack"
      aria-labelledby="crm-match-compare-title"
      style={{ ...panelStyle, gap: 12, ...style }}
    >
      <div className="row" style={{ justifyContent: "space-between", gap: 12 }}>
        <div className="stack" style={{ gap: 2 }}>
          <h2 id="crm-match-compare-title" style={{ margin: 0, fontSize: 16 }}>
            {t("crm.matching.compare.title")}
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("crm.matching.compare.hint")}{" "}
            {labelled(t("crm.matching.compare.limit"), maxItems)}
          </p>
        </div>
        {matches.length === 0 ? null : (
          <button
            type="button"
            onClick={onClear}
            style={{
              padding: "6px 12px",
              borderRadius: 8,
              border: `1px solid ${crmColors.borderStrong}`,
              background: crmColors.surface,
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            {t("crm.matching.compare.clear")}
          </button>
        )}
      </div>

      {matches.length === 0 ? (
        <CrmEmptyState
          compact
          title={t("crm.matching.compare.empty")}
          hint={t("crm.matching.compare.emptyHint")}
        />
      ) : (
        <div style={{ overflowX: "auto", maxWidth: "100%" }}>
          <table style={{ borderCollapse: "collapse", minWidth: "100%" }}>
            <caption style={{ textAlign: "start", padding: "0 0 8px", fontSize: 12 }}>
              {labelled(t("crm.matching.compare.selected"), matches.length)}
            </caption>
            <thead>
              <tr>
                <th scope="col" style={headerCellStyle}>
                  {t("crm.matching.unit.number")}
                </th>
                {matches.map((match) => (
                  <th key={match.unit.id} scope="col" style={{ ...cellStyle, textAlign: "start" }}>
                    <Link href={`/units/${match.unit.id}`} className="crm-focusable">
                      {match.unit.label === "" ? match.unit.number : match.unit.label}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <th scope="row" style={headerCellStyle}>
                    {row.label}
                  </th>
                  {matches.map((match) => (
                    <td key={match.unit.id} style={cellStyle}>
                      {row.render(match)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default MatchCompare;
