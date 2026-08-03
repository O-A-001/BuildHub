"use client";

// Нишонаи афзалият ва вазнинӣ (`priority` ва `severity`-и backend).
//
// Мисли `ConstructionStatusBadge`, ҳеҷ enum ва ҳеҷ матни сахткодшуда надорад.
//
// *** §28: ДАРАҶА ҲЕҶ ГОҲ ТАНҲО ВИЗУАЛӢ ***
// Нишондиҳандаи се хат `aria-hidden` аст. Худи дараҷа ҲАМЕША ҳамчун матн
// меояд, ва барои корбари screen reader ҷумлаи ошкорои «дараҷаи N аз 3»
// (`construction.common.levelOf`) илова мешавад — вагарна «Баланд» ва «Ниҳоят
// баланд» дар садо фарқ намекарданд, вақте домен онҳоро як хел тарҷума кунад.

import type { CSSProperties } from "react";
import { useLocale } from "../../../../locale";
import {
  CONSTRUCTION_PRIORITY_TONES,
  CONSTRUCTION_TONES,
  badgeStyle,
  srOnly,
  toneFromMap,
  type ConstructionTone,
} from "../styles";

/** Чанд хат аз се хат пур карда шавад — танҳо визуалӣ. */
const TONE_LEVEL: Readonly<Record<ConstructionTone, number>> = {
  muted: 1,
  neutral: 1,
  info: 2,
  accent: 2,
  success: 2,
  warning: 3,
  danger: 3,
};

export const PRIORITY_LEVEL_MAX = 3;

export interface ConstructionPriorityBadgeProps {
  /** Матни тайёри намоиш. Афзалияти аввал. */
  label?: string;
  /** Калиди i18n — вақте истифода мешавад, ки `label` набошад. */
  labelKey?: string;
  /** Коди мошинӣ (`urgent`, `critical`, `minor`, …). */
  code?: string | null;
  /**
   * Namespace-и калиди пешфарз. Пешфарз `construction.priority`; барои
   * `severity`-и нуқс ё банди санҷиш домен `construction.severity` медиҳад.
   */
  namespace?: string;
  /** Оҳанги ошкоро; харитаи пешфарзро бекор мекунад. */
  tone?: ConstructionTone;
  /** Нишондиҳандаи дараҷа (се хат) нишон дода шавад. */
  withLevel?: boolean;
  title?: string;
  style?: CSSProperties;
}

export function ConstructionPriorityBadge({
  label,
  labelKey,
  code,
  namespace = "construction.priority",
  tone,
  withLevel = true,
  title,
  style,
}: ConstructionPriorityBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? toneFromMap(CONSTRUCTION_PRIORITY_TONES, code, "muted");
  const palette = CONSTRUCTION_TONES[resolvedTone];
  const level = TONE_LEVEL[resolvedTone];

  const key = labelKey ?? (code ? `${namespace}.${code}` : null);
  const text = label ?? (key ? t(key) : t("construction.common.unknown"));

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
      data-level={level}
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
      {withLevel ? (
        <span style={srOnly}>
          {t("construction.common.levelOf")} {level}/{PRIORITY_LEVEL_MAX}
        </span>
      ) : null}
    </span>
  );
}

export default ConstructionPriorityBadge;
