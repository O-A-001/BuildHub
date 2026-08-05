"use client";

// Нишонаи ҳолат — компоненти ПУРРА презентатсионӣ (§28: матн ҳамеша render
// мешавад; нуқтаи ранга танҳо такрори визуалӣ аст ва `aria-hidden`).

import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../../locale";
import {
  EQUIPMENT_STATUS_TONES,
  EQUIPMENT_TONES,
  badgeStyle,
  toneFromMap,
  type EquipmentTone,
} from "../styles";

export interface EquipmentStatusBadgeProps {
  /** Матни тайёри намоиш; афзалияти аввал. */
  label?: string;
  /** Калиди i18n — вақте истифода мешавад, ки `label` набошад. */
  labelKey?: string;
  /** Коди мошинии ҳолат (`available`, `in_progress`, …). */
  code?: string | null;
  /**
   * Namespace-и i18n барои калиди пешфарз: `equipment.status`,
   * `equipment.assignmentStatus`, `equipment.maintenanceStatus` ва ғ. —
   * як код дар ду гурӯҳ метавонад маънои гуногун дошта бошад.
   */
  namespace?: string;
  tone?: EquipmentTone;
  withDot?: boolean;
  title?: string;
  suffix?: ReactNode;
  style?: CSSProperties;
}

export function EquipmentStatusBadge({
  label,
  labelKey,
  code,
  namespace = "equipment.status",
  tone,
  withDot = true,
  title,
  suffix,
  style,
}: EquipmentStatusBadgeProps) {
  const { t } = useLocale();

  const resolvedTone = tone ?? toneFromMap(EQUIPMENT_STATUS_TONES, code);
  const palette = EQUIPMENT_TONES[resolvedTone];

  const key = labelKey ?? (code ? `${namespace}.${code}` : null);
  const text = label ?? (key ? t(key) : t("equipment.common.unknown"));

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
            width: 8,
            height: 8,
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

export default EquipmentStatusBadge;
