"use client";

// Нишонаи афзалият/ҳарорати lead.
//
// Мисли `CrmStatusBadge`, ҳеҷ enum ва ҳеҷ матни сахткодшуда надорад: матн аз
// `label`/`labelKey` меояд, ранг аз харитаи токени `PRIORITY_TONES`.
//
// Фарқи он аз нишонаи ҳолат — нишондиҳандаи ВИЗУАЛИИ дараҷа (се хат). Дараҷа
// на аз коди backend, балки аз худи оҳанг ҳисоб мешавад, то коди ношинос ҳеҷ
// гоҳ ба хатои иҷро наорад.

import type { CSSProperties } from "react";
import { useLocale } from "../../../../locale";
import { BADGE_TONES, PRIORITY_TONES, badgeStyle, toneFromMap, type BadgeTone } from "./styles";

/** Чанд хат аз се хат пур карда шавад — танҳо визуалӣ. */
const TONE_LEVEL: Readonly<Record<BadgeTone, number>> = {
  muted: 1,
  neutral: 1,
  info: 2,
  accent: 2,
  success: 2,
  warning: 3,
  danger: 3,
};

export interface CrmPriorityBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Калиди i18n — вақте истифода мешавад, ки `label` набошад. */
  labelKey?: string;
  /** Коди мошинӣ (`high`, `hot`, ...) — танҳо барои оҳанги пешфарз. */
  code?: string | null;
  /** Оҳанги ошкоро; харитаи пешфарзро бекор мекунад. */
  tone?: BadgeTone;
  /** Нишондиҳандаи дараҷа (се хат) нишон дода шавад. */
  withLevel?: boolean;
  title?: string;
  style?: CSSProperties;
}

export function CrmPriorityBadge({
  label,
  labelKey,
  code,
  tone,
  withLevel = true,
  title,
  style,
}: CrmPriorityBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? toneFromMap(PRIORITY_TONES, code, "muted");
  const palette = BADGE_TONES[resolvedTone];
  const level = TONE_LEVEL[resolvedTone];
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
      {withLevel ? (
        <span
          aria-hidden="true"
          style={{ display: "inline-flex", alignItems: "flex-end", gap: 2, height: 12 }}
        >
          {[1, 2, 3].map((bar) => (
            <span
              key={bar}
              style={{
                width: 3,
                height: 4 * bar,
                borderRadius: 1,
                background: bar <= level ? palette.dot : palette.border,
              }}
            />
          ))}
        </span>
      ) : null}
      <span>{text}</span>
    </span>
  );
}

export default CrmPriorityBadge;
