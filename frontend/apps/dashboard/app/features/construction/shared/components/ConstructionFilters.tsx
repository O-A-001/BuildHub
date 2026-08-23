"use client";

// Контейнери филтрҳо: `<details>` бо аломати `data-hydrated`.
//
// *** ЧАРО `data-hydrated` ҲАТМӢ АСТ ***
// Ин камбудии ВОҚЕИИ CI-и Phase 2 буд. `<details>` бе JavaScript кушода
// мешавад, бинобар ин тести E2E фавран ба майдон менависад — вале ҳанӯз як
// React-и hydration нашуда он ҷост, ва ҳангоми hydration React қимати
// воридшударо бо қимати props иваз мекунад. Матн гум мешуд ва тест «мисли
// тасодуф» меафтод. Ҳоло тест интизори `[data-hydrated="true"]` мешавад.
//
// *** ЧАРО ШУМОРАИ ФИЛТРҲО ҲАМ МАТН АСТ ***
// §28: ҳолат ҳеҷ гоҳ танҳо бо ранг. Нишонаи кабуди «филтр ҳаст» бе рақам ва бе
// матн барои корбари даркнокунандаи ранг ноаён мемонд. Барои ҳамин нишона
// ҲАМЕША «Филтрҳои фаъол: N»-ро менависад, ва `<summary>` дар `aria-label`
// ҳамон рақамро такрор мекунад.
//
// Компонент худи майдонҳоро НАМЕСОЗАД: онҳо `children` мебошанд. Барои ҷуфти
// «label + control» `ConstructionField`-и ҳамсоя истифода шавад.

import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { IconChevronDown, IconFilter, bhRadius } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import {
  CONSTRUCTION_TONES,
  badgeStyle,
  constructionColors,
  useConstructionSharedStyles,
} from "../styles";
import { hydratedAttribute, useHydrated } from "./primitives";

export interface ConstructionFiltersProps {
  /** Майдонҳои филтр. */
  children: ReactNode;
  /** Матни `<summary>`; пешфарз — `construction.common.filters`. */
  summary?: string;
  /** Шумораи филтрҳои ФАЪОЛ (аз `useConstructionList().activeFilterCount`). */
  activeCount?: number;
  /** Агар дода шавад, тугмаи «Филтрҳоро тоза кардан» пайдо мешавад. */
  onClear?: () => void;
  /** Блоки ҳамеша намоён (одатан майдони ҷустуҷӯ) — берун аз `<details>`. */
  toolbar?: ReactNode;
  /** Тугмаҳои иловагӣ дар поёни панел (масалан «Содирот»). */
  actions?: ReactNode;
  /** Ҳолати ибтидоии кушода. */
  defaultOpen?: boolean;
  disabled?: boolean;
  id?: string;
  style?: CSSProperties;
}

export function ConstructionFilters({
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
}: ConstructionFiltersProps) {
  const { t } = useLocale();
  useConstructionSharedStyles();
  const generatedId = useId();
  const regionId = id ?? `construction-filters-${generatedId}`;

  const [open, setOpen] = useState(defaultOpen);
  const hydrated = useHydrated();

  const hasActive = activeCount > 0;
  const summaryText = summary ?? t("construction.common.filters");
  const activeText = `${t("construction.common.activeFilters")}: ${activeCount}`;

  return (
    <section aria-label={t("construction.common.filters")} className="stack" style={{ gap: 10, ...style }}>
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
          border: `1px solid ${constructionColors.border}`,
          borderRadius: bhRadius.lg,
          background: open ? constructionColors.surface : constructionColors.surfaceMuted,
          padding: "0 14px",
        }}
      >
        <summary
          className="bhc-focusable"
          // Матни ҳамроҳшуда: бе он screen reader танҳо «Филтрҳо» мешунид ва
          // намедонист, ки чанд филтр фаъол аст.
          aria-label={hasActive ? `${summaryText}. ${activeText}` : summaryText}
          style={{
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            minHeight: 40,
            fontSize: 13,
            color: constructionColors.textStrong,
          }}
        >
          <span style={{ display: "inline-flex", color: constructionColors.textMuted }}>
            <IconFilter size={16} />
          </span>
          <span style={{ fontWeight: 600 }}>{summaryText}</span>
          {hasActive ? (
            <span
              aria-hidden="true"
              style={{
                ...badgeStyle,
                background: CONSTRUCTION_TONES.accent.background,
                color: CONSTRUCTION_TONES.accent.color,
                borderColor: CONSTRUCTION_TONES.accent.border,
              }}
            >
              {activeText}
            </span>
          ) : null}
          <span
            style={{
              marginLeft: "auto",
              display: "inline-flex",
              color: constructionColors.textMuted,
              transform: open ? "rotate(180deg)" : undefined,
            }}
          >
            <IconChevronDown size={16} />
          </span>
        </summary>

        <div
          className="stack"
          style={{ gap: 12, padding: "4px 0 14px", borderTop: `1px solid ${constructionColors.border}` }}
        >
          <div className="row" style={{ alignItems: "flex-start", gap: 12, flexWrap: "wrap", paddingTop: 10 }}>
            {children}
          </div>

          {onClear || actions ? (
            <div className="row" style={{ gap: 8 }}>
              {onClear ? (
                <button
                  type="button"
                  className="bh-btn"
                  data-variant="ghost"
                  onClick={onClear}
                  disabled={disabled || !hasActive}
                >
                  {t("construction.common.clearFilters")}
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

export default ConstructionFilters;
