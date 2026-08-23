"use client";

// Контейнери филтрҳои МАРКАЗИ ҲУҶҶАТ: `<details>` бо аломати `data-hydrated` ва
// toolbar-и ҲАМЕША НАМОЁН.
//
// *** ЧАРО `data-hydrated` ҲАТМӢ АСТ ***
// Ин камбудии ВОҚЕИИ CI-и фазаҳои қаблӣ буд. `<details>` бе JavaScript кушода
// мешавад, бинобар ин тести E2E фавран ба майдон менависад — вале ҳанӯз як
// React-и hydration нашуда он ҷост, ва ҳангоми hydration React қимати
// воридшударо бо қимати props иваз мекунад. Матн гум мешуд ва тест «мисли
// тасодуф» меафтод. Ҳоло тест интизори `[data-hydrated="true"]` мешавад.
//
// *** ЧАРО МАЙДОНИ ҶУСТУҶӮ БЕРУН АЗ `<details>` АСТ ***
// Ҷустуҷӯ амали АСОСИИ саҳифаи `/documents/search` мебошад. Пинҳон кардани он
// дар акордеони пӯшида маънои онро дошт, ки корбар барои ҳар ҷустуҷӯ ду клик
// мекунад — ва аксарият фикр мекарданд, ки саҳифа умуман ҷустуҷӯ надорад.
// Аз ин рӯ `toolbar` ҲАМЕША намоён аст ва танҳо филтрҳои иловагӣ пӯшида
// мешаванд.
//
// *** ЧАРО ШУМОРАИ ФИЛТРҲО ҲАМ МАТН АСТ ***
// §28: ҳолат ҳеҷ гоҳ танҳо бо ранг. Нишонаи норинҷии «филтр ҳаст» бе рақам ва
// бе матн барои корбари даркнокунандаи ранг ноаён мемонад. Барои ҳамин нишона
// ҲАМЕША «Филтрҳои фаъол: N»-ро менависад, ва `<summary>` дар `aria-label`
// ҳамон рақамро такрор мекунад.

import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Button, IconFilter, bhColors, bhRadius } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { DOCUMENT_TONES, badgeStyle, useDocumentStyles } from "./styles";
import { hydratedAttribute, useHydrated } from "./primitives";

export interface DocumentFiltersProps {
  /** Майдонҳои филтр. */
  children: ReactNode;
  /** Матни `<summary>`; пешфарз — `documents.common.filters`. */
  summary?: string;
  /** Шумораи филтрҳои ФАЪОЛ (аз `useDocumentList().activeFilterCount`). */
  activeCount?: number;
  /** Агар дода шавад, тугмаи «Филтрҳоро тоза кардан» пайдо мешавад. */
  onClear?: () => void;
  /** Блоки ҲАМЕША намоён (одатан майдони ҷустуҷӯ) — берун аз `<details>`. */
  toolbar?: ReactNode;
  /** Тугмаҳои иловагӣ дар поёни панел. */
  actions?: ReactNode;
  /** Ҳолати ибтидоии кушода. */
  defaultOpen?: boolean;
  disabled?: boolean;
  id?: string;
  style?: CSSProperties;
}

export function DocumentFilters({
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
}: DocumentFiltersProps) {
  const { t } = useLocale();
  const generatedId = useId();
  const regionId = id ?? `documents-filters-${generatedId}`;

  const [open, setOpen] = useState(defaultOpen);
  const hydrated = useHydrated();
  useDocumentStyles();

  const hasActive = activeCount > 0;
  const summaryText = summary ?? t("documents.common.filters");
  const activeText = `${t("documents.common.activeFilters")}: ${activeCount}`;

  return (
    <section
      aria-label={t("documents.common.filters")}
      className="stack"
      style={{ gap: 10, ...style }}
    >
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
          border: `1px solid ${bhColors.border}`,
          borderRadius: bhRadius.lg,
          background: bhColors.surfaceMuted,
          padding: "10px 14px",
        }}
      >
        <summary
          className="bhd-focusable"
          // Матни ҳамроҳшуда: бе он screen reader танҳо «Филтрҳо» мешунид ва
          // намедонист, ки чанд филтр фаъол аст.
          aria-label={hasActive ? `${summaryText}. ${activeText}` : summaryText}
          style={{
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            minHeight: 24,
            fontSize: 13,
            fontWeight: 600,
            color: bhColors.textStrong,
          }}
        >
          <span style={{ display: "inline-flex", color: bhColors.textMuted }}>
            <IconFilter size={16} />
          </span>
          <span>{summaryText}</span>
          {hasActive ? (
            <span
              style={{
                ...badgeStyle,
                background: DOCUMENT_TONES.accent.background,
                color: DOCUMENT_TONES.accent.color,
                borderColor: DOCUMENT_TONES.accent.border,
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
                <Button
                  variant="ghost"
                  size="sm"
                  className="bhd-focusable"
                  onClick={onClear}
                  disabled={disabled || !hasActive}
                >
                  {t("documents.common.clearFilters")}
                </Button>
              ) : null}
              {actions}
            </div>
          ) : null}
        </div>
      </details>
    </section>
  );
}

export default DocumentFilters;
