"use client";

// Контейнери филтрҳо: `<details>` бо аломати `data-hydrated` — ҳамон дарси
// Phase 2/5 (React ҳангоми hydration қимати воридшударо иваз мекунад).
//
// §28: шумораи филтрҳои фаъол ҲАМЕША матн аст, на танҳо нишонаи ранга.

import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../../locale";
import { EQUIPMENT_TONES, badgeStyle, equipmentColors } from "../styles";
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
        data-hydrated={hydratedAttribute(hydrated)}
        data-active-filters={activeCount}
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
        style={{
          border: `1px solid ${equipmentColors.border}`,
          borderRadius: 10,
          background: equipmentColors.surface,
          padding: "8px 12px",
        }}
      >
        <summary
          className="bhe-focusable"
          aria-label={hasActive ? `${summaryText}. ${activeText}` : summaryText}
          style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}
        >
          <span style={{ fontWeight: 600 }}>{summaryText}</span>
          {hasActive ? (
            <span
              aria-hidden="true"
              style={{
                ...badgeStyle,
                background: EQUIPMENT_TONES.info.background,
                color: EQUIPMENT_TONES.info.color,
                borderColor: EQUIPMENT_TONES.info.border,
              }}
            >
              {activeText}
            </span>
          ) : null}
        </summary>

        <div className="stack" style={{ gap: 12, paddingTop: 12 }}>
          <div className="row" style={{ alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
            {children}
          </div>

          {onClear || actions ? (
            <div className="row" style={{ gap: 8 }}>
              {onClear ? (
                <button
                  type="button"
                  className="bhe-focusable"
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
