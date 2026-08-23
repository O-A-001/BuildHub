"use client";

// Корти як метрика: сарлавҳа, қимат, таъриф ва аломати «давра / ҳозира».
//
// СЕ ҚАРОРИ ТАРРОҲӢ
// -----------------
// 1. **Таъриф ҲАМЕША НАМОЁН аст, на танҳо дар tooltip.** `title` дар дастгоҳи
//    ламсӣ умуман кушода намешавад ва screen reader-ҳо онро ноустувор мехонанд.
//    Барои ҳамин матни таъриф зери қимат ҳамчун матни оддӣ меистад ВА ҳамзамон
//    ба `title` дода мешавад — ҳарду роҳ кор мекунад.
// 2. **Аломати «давра» ё «ҳозира».** Ҷавоби `summary` ду навъи рақамро омехта
//    мекунад; бе аломат корбар давраро иваз мекунад ва фикр мекунад, ки саҳифа
//    вайрон шуд. Аломат ҳам ранг дорад ва ҳам МАТН — ранг ягона манбаи маъно
//    нест. Ҳамон оҳанг тасмаи 3px-и чапи кортро ранг мекунад.
// 3. **Қимат ҳамчун `ReactNode`.** Маблағ бояд аз `CrmCurrency` гузарад
//    (`BigInt`, бе гум шудани дақиқӣ), шумора — аз `formatCount`. Корт худаш
//    ҳеҷ чизро формат намекунад ва ҳеҷ гоҳ `Number(...)` намезанад.

import type { CSSProperties, ReactNode } from "react";
import { bhFont, numericStyle } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { BADGE_TONES, badgeStyle, crmColors, panelStyle } from "../shared/components";
import { metricGridStyle } from "./styles";

/** Метрика ба кадом савол ҷавоб медиҳад: ба давра ё ба лаҳзаи ҳозира. */
export type MetricKind = "period" | "snapshot";

export interface MetricCardProps {
  label: string;
  /** Таърифи метрика (аз i18n) — ҳам намоён, ҳам дар `title`. */
  hint: string;
  value: ReactNode;
  kind?: MetricKind;
  /** Тугма ё истиноди амал (масалан «lead-ҳои бе масъулро таъин кунед»). */
  action?: ReactNode;
  style?: CSSProperties;
}

export function MetricCard({ label, hint, value, kind = "period", action, style }: MetricCardProps) {
  const { t } = useLocale();
  const tone = kind === "snapshot" ? BADGE_TONES.warning : BADGE_TONES.neutral;
  const badgeText = t(kind === "snapshot" ? "crm.analytics.snapshotBadge" : "crm.analytics.periodBadge");

  return (
    <div
      className="stack"
      data-metric-kind={kind}
      style={{
        ...panelStyle,
        padding: "16px 18px",
        gap: 6,
        borderLeft: `3px solid ${kind === "snapshot" ? tone.dot : crmColors.accent}`,
        minWidth: 0,
        ...style,
      }}
    >
      <div className="row" style={{ justifyContent: "space-between", gap: 8, alignItems: "center" }}>
        {/*
          `title` маҳз ба НОМИ метрика баста мешавад, на ба тамоми корт: ҳамон
          матн дар поён намоён аст, ва tooltip дар сатҳи корт баъзе screen
          reader-ҳоро маҷбур мекард, ки таърифро ду бор хонанд.
        */}
        <span
          title={hint}
          style={{
            fontSize: 12,
            fontWeight: 600,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            color: crmColors.textMuted,
            minWidth: 0,
            overflowWrap: "anywhere",
          }}
        >
          {label}
        </span>
        <span
          style={{
            ...badgeStyle,
            background: tone.background,
            color: tone.color,
            borderColor: tone.border,
            flex: "0 0 auto",
          }}
        >
          {badgeText}
        </span>
      </div>

      <div
        style={{
          ...numericStyle,
          fontSize: bhFont.size.kpi,
          fontWeight: 700,
          lineHeight: 1.1,
          letterSpacing: "-0.02em",
          color: crmColors.text,
          overflowWrap: "anywhere",
          whiteSpace: "normal",
        }}
      >
        {value}
      </div>

      <p style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>{hint}</p>

      {action ? <div className="row">{action}</div> : null}
    </div>
  );
}

/** Тӯри кортҳо — бе media query, `auto-fit` худаш мутобиқ мешавад. */
export function MetricGrid({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ ...metricGridStyle, ...style }}>{children}</div>;
}

export default MetricCard;
