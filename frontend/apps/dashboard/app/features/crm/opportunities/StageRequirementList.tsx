"use client";

// Рӯйхати талаботи ИҶРОНАШУДАИ марҳила — компоненти пурра презентатсионӣ.
//
// Ҳамон рӯйхат дар се ҷо истифода мешавад: панели «марҳилаҳои дастрас»-и
// саҳифаи deal, диалоги тағйири марҳила ва диалоги хатои тахтаи Kanban.
// Барои ҳамин он ин ҷо як маротиба навишта шудааст.

import type { CSSProperties } from "react";
import { hasTranslation } from "@buildhub/i18n";
import type { OpportunityStageRequirement } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { crmColors } from "../shared/components";
import { requirementLabelKey } from "./requirements";

export interface StageRequirementListProps {
  missing: readonly OpportunityStageRequirement[];
  /** Матн ҳангоми холӣ будани рӯйхат; агар набошад, чизе render намешавад. */
  emptyLabel?: string;
  style?: CSSProperties;
}

export function StageRequirementList({ missing, emptyLabel, style }: StageRequirementListProps) {
  const { locale, t } = useLocale();

  if (missing.length === 0) {
    if (emptyLabel === undefined) return null;
    return (
      <p style={{ margin: 0, color: crmColors.textMuted, fontSize: 13, ...style }}>{emptyLabel}</p>
    );
  }

  return (
    <ul
      style={{
        margin: 0,
        paddingInlineStart: 20,
        display: "flex",
        flexDirection: "column",
        gap: 6,
        fontSize: 13,
        color: crmColors.text,
        ...style,
      }}
    >
      {missing.map((item) => {
        const key = requirementLabelKey(item.requirement);
        // Матни мо -> матни сервер -> худи код. Марҳилаи охирин ҳеҷ гоҳ ба
        // корбар намерасад, вале сатри холӣ низ ҳеҷ гоҳ намерасад.
        const label = hasTranslation(locale, key)
          ? t(key)
          : item.message.trim() !== ""
            ? item.message
            : item.requirement;
        return (
          <li key={item.requirement}>
            <span>{label}</span>
            {item.overridable === true ? (
              <span
                style={{ display: "block", color: crmColors.textMuted, fontSize: 12 }}
              >
                {t("crm.opportunities.requirementOverrideHint")}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export default StageRequirementList;
