"use client";

// Контейнери филтрҳо: `<details>` бо аломати `data-hydrated` — ҳамон дарси
// Phase 2/5 (React ҳангоми hydration қимати воридшударо иваз мекунад).
//
// §28: шумораи филтрҳои фаъол ҲАМЕША матн аст, на танҳо нишонаи ранга.

import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { IconFilter } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { EQUIPMENT_TONES, badgeStyle, useEquipmentSharedStyles } from "../styles";
import { hydratedAttribute, useHydrated } from "./primitives";

export interface EquipmentFiltersProps {
  children: ReactNode;
  summary?: string;
  /** Шумораи филтрҳои фаъол (аз `useEquipmentList().activeFilterCount`). */
  activeCount?: number;
  onClear?: () => void;
  /** Блоки ҳамеша намоён (одатан ҷустуҷӯ) — берун аз `<details>`. */
  toolbar?: ReactNode;
  actions?: ReactNode;
  defaultOpen?: boolean;
  disabled?: boolean;
  id?: string;
  style?: CSSProperties;
}

export function EquipmentFilters({
  children,
  summary,
  activeCount = 0,
  onClear,
  toolbar,
  actions,
  defaultOpen = false,
  disabled = false,
  id,
  style,
}: EquipmentFiltersProps) {
  const { t } = useLocale();
  useEquipmentSharedStyles();
  const generatedId = useId();
  const regionId = id ?? `equipment-filters-${generatedId}`;

  const [open, setOpen] = useState(defaultOpen);
  const hydrated = useHydrated();

  const hasActive = activeCount > 0;
  const summaryText = summary ?? t("equipment.common.filters");
  const activeText = `${t("equipment.common.activeFilters")}: ${activeCount}`;

  return (
    <section aria-label={t("equipment.common.filters")} className="stack" style={{ gap: 10, ...style }}>
      {toolbar ? (
        <div className="row" style={{ gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
          {toolbar}
        </div>
      ) : null}

      <details
        id={regionId}
        className="bhe-filters"
        data-hydrated={hydratedAttribute(hydrated)}
        data-active-filters={activeCount}
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary
          className="bhe-focusable"
          aria-label={hasActive ? `${summaryText}. ${activeText}` : summaryText}
        >
          <IconFilter size={16} />
          <span>{summaryText}</span>
          {hasActive ? (
            <span
              aria-hidden="true"
              style={{
                ...badgeStyle,
                background: EQUIPMENT_TONES.accent.background,
                color: EQUIPMENT_TONES.accent.color,
                borderColor: EQUIPMENT_TONES.accent.border,
              }}
            >
              {activeText}
            </span>
          ) : null}
        </summary>

        <div className="stack" style={{ gap: 12, paddingTop: 12 }}>
          <div className="bhe-grid-3">{children}</div>

          {onClear || actions ? (
            <div className="row" style={{ gap: 8 }}>
              {onClear ? (
                <button
                  type="button"
                  className="bh-btn bhe-focusable"
                  data-variant="ghost"
                  data-size="sm"
                  onClick={onClear}
                  disabled={disabled || !hasActive}
                >
                  {t("equipment.common.clearFilters")}
                </button>
              ) : null}
              {actions}
            </div>
          ) : null}
        </div>
      </details>
    </section>
  );
}

export default EquipmentFilters;
