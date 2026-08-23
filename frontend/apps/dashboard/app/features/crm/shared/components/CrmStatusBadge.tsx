"use client";

// Нишонаи ҳолат — компоненти ПУРРА презентатсионӣ.
//
// ҚОИДАИ АСОСӢ: ин ҷо ҳеҷ enum нест. Матн аз берун меояд:
//   1. `label` — матни ТАЙЁР (масалан `label`-и `/crm/meta/statuses/`);
//   2. `labelKey` — калиди i18n, агар домен калиди худро дошта бошад;
//   3. агар ҳеҷ яке набошад — `crm.common.unknown`, то коди хоми backend
//      (`converted_to_contract`) ҳеҷ гоҳ ба корбар нарасад.
//
// Ранг низ аз коди backend ҳисоб НАМЕШАВАД: он ё аз `tone`-и ошкоро меояд, ё
// аз харитаи токени `STATUS_TONES`, ки коди ношиносро ба «neutral» мебарад.

import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../../locale";
import { BADGE_TONES, STATUS_TONES, badgeStyle, toneFromMap, type BadgeTone } from "./styles";

export interface CrmStatusBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Калиди i18n — вақте истифода мешавад, ки `label` набошад. */
  labelKey?: string;
  /** Коди мошинии ҳолат — ТАНҲО барои интихоби оҳанги пешфарз ва `title`. */
  code?: string | null;
  /** Оҳанги ошкоро; харитаи пешфарзро бекор мекунад. */
  tone?: BadgeTone;
  /** Нуқтаи ранга дар аввали нишона. */
  withDot?: boolean;
  /** Тавзеҳи иловагӣ (`title`), масалан сабаби ҳолат. */
  title?: string;
  /** Унсури иловагӣ дар охири нишона (масалан рақам). */
  suffix?: ReactNode;
  style?: CSSProperties;
}

export function CrmStatusBadge({
  label,
  labelKey,
  code,
  tone,
  withDot = true,
  title,
  suffix,
  style,
}: CrmStatusBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? toneFromMap(STATUS_TONES, code);
  const palette = BADGE_TONES[resolvedTone];
  const text = label ?? (labelKey ? t(labelKey) : t("crm.common.unknown"));

  return (
    <span
      style={{
        ...badgeStyle,
        background: palette.background,
        color: palette.color,
        borderColor: palette.border,
        ...style,
      }}
      title={title}
      data-tone={resolvedTone}
      data-code={code ?? undefined}
    >
      {withDot ? (
        <span
          aria-hidden="true"
          style={{
            width: 6,
            height: 6,
            borderRadius: 999,
            background: palette.dot,
            flex: "0 0 auto",
          }}
        />
      ) : null}
      <span>{text}</span>
      {suffix}
    </span>
  );
}

export default CrmStatusBadge;
