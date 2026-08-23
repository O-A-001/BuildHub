"use client";

// Ҳолати холӣ. Ду ҳолати ТАМОМАН ФАРҚКУНАНДА вуҷуд дорад ва онҳо набояд як хел
// бошанд:
//   * `empty`     — ҳанӯз ҳеҷ сатр сохта нашудааст -> «Сатри аввалро созед»;
//   * `noResults` — сатр ҳаст, вале филтр ҳеҷ чиз нагузошт -> «Филтрро суст
//     кунед».
// Бо як матни ягона корбар филтри фаъолро намедид ва фикр мекард, ки маълумот
// гум шудааст.
//
// Намуд: аломати икон дар мураббаи фурӯрафта (44px; 32px дар `compact`), унвони
// 15px/600, изоҳи 13px ва амали мавҷуда. Иконаи пешфарз аз рӯи `variant`
// интихоб мешавад — қуттии холӣ барои «ҳанӯз нест», айнак барои «ёфт нашуд» —
// ва ҳамеша ороишист: маъно аз матн меояд.

import type { CSSProperties, ReactNode } from "react";
import { IconInbox, IconSearch } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { crmColors } from "./styles";

export type CrmEmptyVariant = "empty" | "noResults";

export interface CrmEmptyStateProps {
  variant?: CrmEmptyVariant;
  /** Сарлавҳаи ошкоро; пешфарз аз рӯи `variant` интихоб мешавад. */
  title?: string;
  /** Тавзеҳи ошкоро; пешфарз аз рӯи `variant` интихоб мешавад. */
  hint?: string;
  /** Тугмаи амал (масалан «Сохтан») — компонент онро худаш намесозад. */
  action?: ReactNode;
  /** Ороиши визуалӣ; ҳамеша `aria-hidden`. Пешфарз — икон аз рӯи `variant`. */
  icon?: ReactNode;
  /** Дар ҷадвал ҷои камтар мегирад. */
  compact?: boolean;
  style?: CSSProperties;
}

export function CrmEmptyState({
  variant = "empty",
  title,
  hint,
  action,
  icon,
  compact = false,
  style,
}: CrmEmptyStateProps) {
  const { t } = useLocale();

  const resolvedTitle =
    title ?? t(variant === "noResults" ? "crm.common.noResults" : "crm.common.emptyTitle");
  const resolvedHint =
    hint ?? t(variant === "noResults" ? "crm.common.noResultsHint" : "crm.common.emptyHint");
  const markSize = compact ? 32 : 44;
  const mark =
    icon ??
    (variant === "noResults" ? (
      <IconSearch size={compact ? 16 : 20} />
    ) : (
      <IconInbox size={compact ? 16 : 20} />
    ));

  return (
    <div
      className="stack"
      data-variant={variant}
      style={{
        gap: 8,
        justifyItems: "center",
        textAlign: "center",
        padding: compact ? "20px 12px" : "40px 16px",
        color: crmColors.textMuted,
        ...style,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: markSize,
          height: markSize,
          borderRadius: 8,
          display: "grid",
          placeItems: "center",
          background: crmColors.surfaceSunken,
          color: crmColors.textMuted,
          fontSize: compact ? 18 : 24,
          lineHeight: 1,
        }}
      >
        {mark}
      </span>
      <p style={{ margin: 0, fontSize: compact ? 14 : 15, fontWeight: 600, color: crmColors.text }}>
        {resolvedTitle}
      </p>
      <p style={{ margin: 0, maxWidth: 420, fontSize: 13, color: crmColors.textMuted }}>
        {resolvedHint}
      </p>
      {action ? <div className="row" style={{ justifyContent: "center", marginTop: 4 }}>{action}</div> : null}
    </div>
  );
}

export default CrmEmptyState;
