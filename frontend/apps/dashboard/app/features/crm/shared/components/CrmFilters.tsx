"use client";

// Контейнери филтрҳо: `<details>` бо аломати `data-hydrated`.
//
// *** ЧАРО `data-hydrated` ҲАТМӢ АСТ ***
// Ин камбудии ВОҚЕИИ CI-и Phase 2 буд. `<details>` бе JavaScript кушода
// мешавад, бинобар ин тести E2E фавран ба майдон менависад — вале ҳанӯз як
// React-и hydration нашуда он ҷост, ва ҳангоми hydration React қимати
// воридшударо бо қимати props иваз мекунад. Матн гум мешуд ва тест «мисли
// тасодуф» меафтод. Ҳоло тест интизори `[data-hydrated="true"]` мешавад ва
// баъд менависад.
//
// `data-hydrated` МАҲЗ дар `useEffect` гузошта мешавад: он танҳо баъди
// hydration иҷро мешавад, ва HTML-и сервер ҳамеша `"false"`-ро дорад.
//
// Компонент худи майдонҳоро НАМЕСОЗАД: онҳо `children` мебошанд. Барои ҷуфти
// «label + input» `LabeledField`-и мавҷуда (`app/components/unit/ui`) истифода
// шавад — UI kit-и дуюм сохта намешавад.

import { useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { IconFilter } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { BADGE_TONES, badgeStyle, crmColors, useCrmSharedStyles } from "./styles";

export interface CrmFiltersProps {
  /** Майдонҳои филтр. */
  children: ReactNode;
  /** Матни `<summary>`; пешфарз — `crm.common.filters`. */
  summary?: string;
  /** Шумораи филтрҳои ФАЪОЛ — дар нишонаи паҳлӯи `<summary>` намоён мешавад. */
  activeCount?: number;
  /** Агар дода шавад, тугмаи «Филтрҳоро тоза кардан» пайдо мешавад. */
  onClear?: () => void;
  /** Блоки ҳамеша намоён (одатан `CrmSearchInput`) — берун аз `<details>`. */
  toolbar?: ReactNode;
  /** Тугмаҳои иловагӣ дар поёни панел (масалан «Содирот»). */
  actions?: ReactNode;
  /** Ҳолати ибтидоии кушода. */
  defaultOpen?: boolean;
  disabled?: boolean;
  id?: string;
  style?: CSSProperties;
}

export function CrmFilters({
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
}: CrmFiltersProps) {
  const { t } = useLocale();
  useCrmSharedStyles();
  const generatedId = useId();
  const regionId = id ?? `crm-filters-${generatedId}`;

  const [open, setOpen] = useState(defaultOpen);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const hasActive = activeCount > 0;

  return (
    <section
      aria-label={t("crm.common.filters")}
      className="stack"
      style={{ gap: 10, ...style }}
    >
      {toolbar ? (
        <div className="row" style={{ gap: 10, alignItems: "flex-end" }}>
          {toolbar}
        </div>
      ) : null}

      <details
        id={regionId}
        className="crm-filters"
        data-hydrated={hydrated ? "true" : "false"}
        data-active-filters={activeCount}
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
        style={{
          border: `1px solid ${crmColors.border}`,
          borderRadius: 8,
          background: crmColors.surfaceMuted,
          padding: "8px 12px",
        }}
      >
        <summary className="crm-focusable">
          <IconFilter size={16} />
          <span>{summary ?? t("crm.common.filters")}</span>
          {hasActive ? (
            <span
              style={{
                ...badgeStyle,
                background: BADGE_TONES.accent.background,
                color: BADGE_TONES.accent.color,
                borderColor: BADGE_TONES.accent.border,
              }}
            >
              {t("crm.common.activeFilters")}: {activeCount}
            </span>
          ) : null}
        </summary>

        <div className="stack" style={{ gap: 12, paddingTop: 12 }}>
          <div className="row" style={{ alignItems: "flex-start", gap: 12 }}>
            {children}
          </div>

          {onClear || actions ? (
            <div className="row" style={{ gap: 8 }}>
              {onClear ? (
                <button
                  type="button"
                  className="bh-btn crm-focusable"
                  data-variant="ghost"
                  data-size="sm"
                  onClick={onClear}
                  disabled={disabled || !hasActive}
                >
                  {t("crm.common.clearFilters")}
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

export default CrmFilters;
