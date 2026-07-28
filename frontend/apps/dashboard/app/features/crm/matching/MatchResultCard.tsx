"use client";

// Корти як мутобиқат: хол + маълумоти объект + сабабҳо + амалҳо.
//
// ТАМОМИ ДАСТРАСИИ АМАЛҲО АЗ СЕРВЕР МЕОЯД. `can_create_interest` ва
// `can_create_hold` ҳам иҷозати корбар ва ҳам ҳолати воқеиро (таваҷҷуҳи фаъоли
// ҳамин lead, банди фаъоли объект, ҳолати объект) ба ҳисоб мегиранд. Клиент
// онҳоро на такрор мекунад ва на «беҳтар» мекунад: тугма ё фаъол аст, ё бо
// тавзеҳи сабаб хомӯш мемонад — вале ҳеҷ гоҳ бе шарҳ нопадид намешавад,
// вагарна агент фикр мекунад, ки барнома вайрон шудааст.
//
// Истиноди «намоиш» ва «банди муваққатӣ» ба саҳифаҳои доменҳои ҳамсоя
// мебаранд. Роҳҳо ва иҷозатҳои онҳо аз РЕЕСТРИ навигатсия гирифта мешаванд
// (`findCrmNavItem`), на аз сатрҳои сахткодшуда — ҳамин тавр ҳеҷ коди иҷозат
// дар ин файл ихтироъ намешавад.

import type { CSSProperties } from "react";
import Link from "next/link";
import type { CrmMatchedUnit, UUID } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmStatusBadge, crmColors, panelStyle } from "../shared/components";
import { MatchReasons } from "./MatchReasons";
import { MatchScore } from "./MatchScore";
import { MatchUnitFacts } from "./MatchUnitFacts";
import { labelled } from "./reasons";
import type { UnitLookups } from "./unitFacts";

export interface MatchResultCardProps {
  match: CrmMatchedUnit;
  lookups: UnitLookups;
  /** Оё ин объект дар рӯйхати муқоиса аст? */
  compared: boolean;
  /** `false` ҳангоми пур шудани ҳудуди муқоиса — тугма хомӯш мешавад. */
  canCompare: boolean;
  onToggleCompare: (unitId: UUID) => void;
  onAddInterest: (match: CrmMatchedUnit) => void;
  /** `null` = корбар ба бахши намоишҳо дастрасӣ надорад. */
  showingHref: string | null;
  /** `null` = корбар ба бахши бандҳо дастрасӣ надорад. */
  holdHref: string | null;
  style?: CSSProperties;
}

/** Тугмаи оддии сатр — ҳамон намуд дар ҳамаи амалҳои корт. */
const actionButtonStyle: CSSProperties = {
  padding: "6px 12px",
  borderRadius: 8,
  border: `1px solid ${crmColors.borderStrong}`,
  background: crmColors.surface,
  fontSize: 13,
  cursor: "pointer",
};

export function MatchResultCard({
  match,
  lookups,
  compared,
  canCompare,
  onToggleCompare,
  onAddInterest,
  showingHref,
  holdHref,
  style,
}: MatchResultCardProps) {
  const { t } = useLocale();
  const { unit } = match;

  const title = unit.label === "" ? unit.number : unit.label;
  const reasonsLabel = labelled(t("crm.matching.results.reasonsFor"), title);

  const compareDisabled = !compared && !canCompare;
  const interestDisabled = !match.can_create_interest;

  return (
    <article
      data-testid={`crm-match-unit-${unit.id}`}
      data-unit-id={unit.id}
      data-score={match.score}
      aria-label={title}
      className="stack"
      style={{ ...panelStyle, gap: 16, padding: 16, ...style }}
    >
      <header className="row" style={{ justifyContent: "space-between", gap: 12 }}>
        <div className="stack" style={{ gap: 6, minWidth: 0 }}>
          <div className="row" style={{ gap: 8, alignItems: "center" }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>{title}</h3>
            <CrmStatusBadge code={unit.status} labelKey={`status.${unit.status}`} />
          </div>
          <Link href={`/units/${unit.id}`} className="crm-focusable" style={{ fontSize: 13 }}>
            {t("crm.matching.unit.open")}
          </Link>
        </div>
        <MatchScore score={match.score} />
      </header>

      <MatchUnitFacts unit={unit} lookups={lookups} />

      <MatchReasons
        matched={match.matched_reasons}
        mismatched={match.mismatched_reasons}
        groupLabel={reasonsLabel}
      />

      <footer className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          data-testid="crm-action-create-interest"
          onClick={() => onAddInterest(match)}
          disabled={interestDisabled}
          title={interestDisabled ? t("crm.matching.action.addInterestBlocked") : undefined}
          style={{
            ...actionButtonStyle,
            background: interestDisabled ? crmColors.surfaceMuted : crmColors.accent,
            color: interestDisabled ? crmColors.textMuted : "#ffffff",
            borderColor: interestDisabled ? crmColors.border : crmColors.accent,
            cursor: interestDisabled ? "not-allowed" : "pointer",
          }}
        >
          {t("crm.matching.action.addInterest")}
        </button>

        {showingHref === null ? null : (
          <Link
            href={showingHref}
            className="crm-focusable"
            data-testid="crm-action-create-showing"
            style={actionButtonStyle}
          >
            {t("crm.matching.action.scheduleShowing")}
          </Link>
        )}

        {/* Тугмаи хомӯш бо тавзеҳ, на нопадид: агент бояд бидонад, ки амал
            вуҷуд дорад, вале ҳоло дастрас нест. */}
        {holdHref === null || !match.can_create_hold ? (
          <button
            type="button"
            disabled
            data-testid="crm-action-create-hold"
            title={t("crm.matching.action.createHoldBlocked")}
            style={{ ...actionButtonStyle, color: crmColors.textMuted, cursor: "not-allowed" }}
          >
            {t("crm.matching.action.createHold")}
          </button>
        ) : (
          <Link
            href={holdHref}
            className="crm-focusable"
            data-testid="crm-action-create-hold"
            style={actionButtonStyle}
          >
            {t("crm.matching.action.createHold")}
          </Link>
        )}

        <button
          type="button"
          onClick={() => onToggleCompare(unit.id)}
          disabled={compareDisabled}
          aria-pressed={compared}
          title={compareDisabled ? t("crm.matching.compare.full") : undefined}
          style={{
            ...actionButtonStyle,
            marginInlineStart: "auto",
            background: compared ? crmColors.surfaceMuted : crmColors.surface,
            cursor: compareDisabled ? "not-allowed" : "pointer",
          }}
        >
          {compared ? t("crm.matching.action.compareRemove") : t("crm.matching.action.compareAdd")}
        </button>
      </footer>
    </article>
  );
}

export default MatchResultCard;
